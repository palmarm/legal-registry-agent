"""Linux-only, process-local orphan reaping; no Docker, root or Python packages."""
import ctypes
import json
import os
import pathlib
import signal
import subprocess
import sys
import time

if not sys.platform.startswith("linux") or ctypes.CDLL(None, use_errno=True).prctl(36, 1, 0, 0, 0) != 0:
    raise RuntimeError("Process integration requires Linux /proc and PR_SET_CHILD_SUBREAPER")
root = pathlib.Path(sys.argv[1])
code = 1
reaped = []
emergency = []
try:
    # This supervisor owns only this case and its descendants.
    result = subprocess.run(sys.argv[2:], timeout=30, start_new_session=True)
    code = result.returncode
finally:
    deadline = time.monotonic() + 5
    while True:
        try:
            pid, status = os.waitpid(-1, os.WNOHANG)
            if pid:
                reaped.append({"pid": pid, "signal": os.WTERMSIG(status) if os.WIFSIGNALED(status) else None})
                continue
        except ChildProcessError:
            break
        # Independent emergency cleanup: only children adopted by THIS subreaper.
        children = pathlib.Path(f"/proc/self/task/{os.getpid()}/children").read_text().split()
        for child in children:
            try:
                fields = pathlib.Path(f"/proc/{child}/stat").read_text().rsplit(") ", 1)[1].split()
                if int(fields[1]) == os.getpid() and fields[0] not in ("Z", "X"):
                    os.kill(int(child), signal.SIGKILL)
                    emergency.append(int(child))
            except ProcessLookupError:
                pass
            except FileNotFoundError:
                pass
        if time.monotonic() > deadline:
            raise RuntimeError("Fixture reaping deadline exceeded")
        time.sleep(.01)
    (root / "supervision.json").write_text(json.dumps({"reaped": reaped, "emergencyKilled": emergency, "remainingChildren": False}))
sys.exit(code)
