"""Stop only descendants of the launcher process whose identity studio.ps1 checked."""
import sys

import psutil

try:
    root = psutil.Process(int(sys.argv[1]))
    children = root.children(recursive=True)
except psutil.NoSuchProcess:
    # The foreground supervisor stops the peer as soon as one service exits.
    sys.exit(0)
for process in reversed(children):
    try:
        if process.name() != "conhost.exe":
            process.terminate()
    except psutil.NoSuchProcess:
        pass
try:
    root.terminate()
except psutil.NoSuchProcess:
    pass
