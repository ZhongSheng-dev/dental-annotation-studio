"""Stop only descendants of the launcher process whose identity studio.ps1 checked."""
import sys

import psutil

root = psutil.Process(int(sys.argv[1]))
children = root.children(recursive=True)
for process in reversed(children):
    try:
        if process.name() != "conhost.exe":
            process.terminate()
    except psutil.NoSuchProcess:
        pass
if root.is_running():
    root.terminate()
