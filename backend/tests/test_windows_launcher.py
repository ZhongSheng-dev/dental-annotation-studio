import ctypes
import http.client
import json
import os
from pathlib import Path
import runpy
import socket
import subprocess
import sys
import time

import psutil
import pytest

pytestmark = pytest.mark.skipif(sys.platform != "win32", reason="Windows Job Objects")
SCRIPT = Path(__file__).resolve().parents[2] / "scripts/run_studio.py"


def test_job_layout():
    if ctypes.sizeof(ctypes.c_void_p) == 8:
        definitions = runpy.run_path(str(SCRIPT))
        assert [ctypes.sizeof(definitions[k]) for k in (
            "JOBOBJECT_BASIC_LIMIT_INFORMATION", "IO_COUNTERS",
            "JOBOBJECT_EXTENDED_LIMIT_INFORMATION")] == [64, 48, 144]


def listening(port):
    with socket.socket() as sock:
        sock.settimeout(.15)
        return sock.connect_ex(("127.0.0.1", port)) == 0


@pytest.mark.parametrize("kill_owner", [False, True], ids=["launcher", "job-owner"])
def test_abrupt_close(tmp_path, kill_owner):
    with socket.socket() as a, socket.socket() as b:
        for sock in (a, b):
            sock.bind(("127.0.0.1", 0))
        ports = [sock.getsockname()[1] for sock in (a, b)]
    logs = tmp_path / "logs"
    processes = []
    launcher = subprocess.Popen([
        sys.executable, "-B", str(SCRIPT), "--no-browser",
        "--backend-port", str(ports[0]), "--frontend-port", str(ports[1])
    ], env=dict(os.environ, DATA_DIR=str(tmp_path)), stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT)
    try:
        deadline = time.monotonic() + 130
        while time.monotonic() < deadline:
            if launcher.poll() is not None:
                pytest.fail(launcher.stdout.read().decode("utf8", "replace"))
            if all(map(listening, ports)):
                try:
                    for port in ports:
                        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=1)
                        try:
                            conn.request("GET", "/api/v1/health")
                            response = conn.getresponse()
                            if response.status != 200 or json.loads(response.read())["status"] != "ok":
                                break
                        finally:
                            conn.close()
                    else:
                        break
                except (OSError, http.client.HTTPException):
                    pass
            time.sleep(.1)
        else:
            pytest.fail("Studio startup timed out")

        for service in ("backend", "frontend"):
            record = json.loads((logs / f"{service}.json").read_bytes())
            root = psutil.Process(record["id"])
            processes.extend([root, *root.children(recursive=True)])
        # A venv redirector can sit between Popen and the Job handle owner.
        owner = processes[0].parent()
        assert owner.pid == launcher.pid or owner.ppid() == launcher.pid
        if kill_owner:
            owner.kill()
        else:
            launcher.kill()
        deadline = time.monotonic() + 5
        launcher.wait(timeout=5)
        while time.monotonic() < deadline:
            if not any(p.is_running() for p in processes) and not any(map(listening, ports)):
                break
            time.sleep(.05)
        assert not [p for p in processes if p.is_running()]
        assert not [port for port in ports if listening(port)]
    finally:
        launcher.kill()
        launcher.wait()
        for process in processes:
            if process.is_running():
                process.kill()
