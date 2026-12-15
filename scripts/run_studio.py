"""Foreground Windows supervisor for Dental Annotation Studio."""
import argparse
import ctypes as c
from ctypes.wintypes import BOOL, DWORD, HANDLE
import http.client
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import sys
import time
import webbrowser

import psutil

ROOT = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
HEALTH = "/api/v1/health"
LABEL = {"backend": "後端", "frontend": "前端"}


class JOBOBJECT_BASIC_LIMIT_INFORMATION(c.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", c.c_int64), ("PerJobUserTimeLimit", c.c_int64),
        ("LimitFlags", DWORD), ("MinimumWorkingSetSize", c.c_size_t),
        ("MaximumWorkingSetSize", c.c_size_t), ("ActiveProcessLimit", DWORD),
        ("Affinity", c.c_size_t), ("PriorityClass", DWORD), ("SchedulingClass", DWORD),
    ]


class IO_COUNTERS(c.Structure):
    _fields_ = [(name, c.c_uint64) for name in (
        "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
        "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]


class JOBOBJECT_EXTENDED_LIMIT_INFORMATION(c.Structure):
    _fields_ = [
        ("BasicLimitInformation", JOBOBJECT_BASIC_LIMIT_INFORMATION),
        ("IoInfo", IO_COUNTERS), ("ProcessMemoryLimit", c.c_size_t),
        ("JobMemoryLimit", c.c_size_t), ("PeakProcessMemoryUsed", c.c_size_t),
        ("PeakJobMemoryUsed", c.c_size_t),
    ]


if sys.platform == "win32":
    kernel = c.windll.kernel32
    Handler = c.WINFUNCTYPE(BOOL, DWORD)
    kernel.CreateJobObjectW.restype = HANDLE
    kernel.CreateJobObjectW.argtypes = [c.c_void_p, c.c_wchar_p]
    kernel.SetInformationJobObject.argtypes = [HANDLE, DWORD, c.c_void_p, DWORD]
    kernel.AssignProcessToJobObject.argtypes = [HANDLE, HANDLE]
    kernel.CloseHandle.argtypes = [HANDLE]
    kernel.SetConsoleCtrlHandler.argtypes = [Handler, BOOL]
    kernel.GetProcessTimes.argtypes = [HANDLE] + [c.c_void_p] * 4


def check(result):
    if not result:
        raise c.WinError()
    return result


def ticks(handle):
    # Preserve all 100 ns digits for Get-Process.StartTime.Ticks.
    times = [c.c_uint64() for _ in range(4)]
    check(kernel.GetProcessTimes(handle, *(c.byref(t) for t in times)))
    value = times[0].value
    seconds = value // 10_000_000 - 11644473600
    offset = time.localtime(seconds).tm_gmtoff
    return str(value + 504911232000000000 + offset * 10_000_000)


def get(port, path):
    conn = http.client.HTTPConnection(HOST, port, timeout=1)
    try:
        conn.request("GET", path)
        response = conn.getresponse()
        return response.read(65536) if response.status == 200 else b""
    except (OSError, http.client.HTTPException):
        return b""
    finally:
        conn.close()


def healthy(port, frontend=False):
    if frontend and b"Dental Annotation Studio" not in get(port, "/"):
        return False
    try:
        data = json.loads(get(port, HEALTH))
    except ValueError:
        return False
    return isinstance(data, dict) and all(data.get(k) == v for k, v in
        dict(status="ok", database="ok", host_policy="localhost-only").items())


def occupied(port):
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        try:
            sock.bind((HOST, port))
        except OSError:
            return True
        return False


class Supervisor:
    def __init__(self, logs):
        self.logs = logs
        self.children = {}
        self.records = {}
        self.stopping = False
        self.handler = Handler(self.control)
        # Windows venv python.exe can be a redirector waiting on real Python.
        self.parents = []
        for parent in psutil.Process().parents():
            if parent.name().lower() not in ("python.exe", "cmd.exe"):
                break
            self.parents.append(parent)
            if parent.name().lower() == "cmd.exe":
                break
        self.job = check(kernel.CreateJobObjectW(None, None))

    def setup(self):
        info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
        info.BasicLimitInformation.LimitFlags = 0x2000  # KILL_ON_JOB_CLOSE
        check(kernel.SetInformationJobObject(self.job, 9, c.byref(info), c.sizeof(info)))
        for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGBREAK):
            signal.signal(sig, self.stop)
        check(kernel.SetConsoleCtrlHandler(self.handler, True))

    def stop(self, *_):
        self.stopping = True

    def control(self, event):
        self.stop()
        if event >= 2:  # CTRL_CLOSE_EVENT, logoff or shutdown
            self.remove_records()
            kernel.CloseHandle(self.job)
            os._exit(0)
        return True

    def remove_records(self):
        for path, content in self.records.copy().items():
            try:
                if path.read_bytes() == content:
                    path.unlink()
            except OSError:
                pass

    def close(self):
        try:
            tree = []
            for proc in self.children.values():
                if proc.poll() is None:
                    try:
                        root = psutil.Process(proc.pid)
                        tree.extend([root, *root.children(recursive=True)])
                    except psutil.Error:
                        pass
            for process in reversed(tree):
                try:
                    process.terminate()
                except psutil.Error:
                    pass
            for process in psutil.wait_procs(tree, timeout=1)[1]:
                try:
                    process.kill()
                except psutil.Error:
                    pass
        finally:
            kernel.CloseHandle(self.job)
            self.remove_records()
            kernel.SetConsoleCtrlHandler(self.handler, False)

    def monitor(self):
        if self.stopping or any(not p.is_running() for p in self.parents):
            raise KeyboardInterrupt
        for name, proc in self.children.items():
            if proc.poll() is not None:
                raise RuntimeError(f"{LABEL[name]}意外停止，請查看 {self.logs / name}.err.log")

    def start(self, name, cmd, port, env):
        print(f"正在啟動{LABEL[name]}…", flush=True)
        self.monitor()
        with (self.logs / f"{name}.log").open("wb") as out, (
                self.logs / f"{name}.err.log").open("wb") as err:
            # CREATE_SUSPENDED prevents descendants escaping before assignment.
            proc = subprocess.Popen(cmd, cwd=ROOT / name, env=env, stdin=subprocess.DEVNULL,
                                    stdout=out, stderr=err, creationflags=0x4)
        self.children[name] = proc
        handle = int(proc._handle)
        check(kernel.AssignProcessToJobObject(self.job, handle))
        record = self.logs / f"{name}.json"
        content = json.dumps(dict(id=proc.pid, started=ticks(handle))).encode()
        self.records[record] = content
        record.write_bytes(content)
        psutil.Process(proc.pid).resume()
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            self.monitor()
            if not occupied(port):
                time.sleep(.2)
                continue
            if healthy(port, name == "frontend"):
                self.monitor()
                return
            time.sleep(.2)
        raise RuntimeError(f"{LABEL[name]}啟動逾時，請查看 {self.logs / name}.err.log")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--no-browser", action="store_true")
    for name, default in (("backend", 8000), ("frontend", 5173)):
        parser.add_argument(f"--{name}-port", type=int,
                            default=os.getenv(f"STUDIO_{name.upper()}_PORT", default))
    args = parser.parse_args()
    back, front = args.backend_port, args.frontend_port
    if back == front or not 1 <= min(back, front) <= max(back, front) <= 65535:
        raise RuntimeError("請指定兩個不同的連接埠（1 至 65535）。")
    url = f"http://{HOST}:{front}"
    logs = (ROOT / (os.getenv("DATA_DIR") or "data") / "logs").resolve()
    logs.mkdir(parents=True, exist_ok=True)
    busy = [p for p in (back, front) if occupied(p)]
    if busy:
        if len(busy) == 2 and healthy(back) and healthy(front, True):
            print(f"工作站已在執行中，請保持原視窗開啟。 {url}")
            if not args.no_browser:
                webbrowser.open(url)
            return
        raise RuntimeError(f"連接埠 {', '.join(map(str, busy))} 已被占用或無法使用，請確認後重試。")

    vite = ROOT / "frontend/node_modules/vite/bin/vite.js"
    node = shutil.which("node")
    if node and vite.is_file():
        cmd = [node, str(vite), "--host", HOST, "--port", str(front), "--strictPort"]
    elif npm := shutil.which("npm.cmd"):
        cmd = [npm, "run", "dev", "--", "--port", str(front)]
    else:
        raise RuntimeError("找不到 Node.js，請依 README 安裝前端套件。")
    env = dict(os.environ, DATA_DIR=str(logs.parent), VITE_BACKEND_URL=f"http://{HOST}:{back}")
    studio = Supervisor(logs)
    try:
        studio.setup()
        studio.start("backend", [sys.executable, "-B", "-m", "uvicorn", "app.main:app",
                                 "--host", HOST, "--port", str(back)], back, env)
        studio.start("frontend", cmd, front, env)
        print(f"\n  牙科影像標註工作站已就緒\n  網址：{url}\n  紀錄：{logs}\n")
        print("請保持此視窗開啟；直接關閉此視窗 (按右上角 X) 或按 Ctrl+C，即會自動關閉前後端服務，不會殘留任何背景程式。", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        while True:
            studio.monitor()
            time.sleep(.5)
    except KeyboardInterrupt:
        print("正在關閉工作站…")
    finally:
        studio.close()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except (OSError, RuntimeError, psutil.Error) as exc:
        print(f"工作站啟動或執行失敗：{exc}")
        sys.exit(1)
