"""Small atomic user-owned stores. Cross-process locks protect individual edits."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import tempfile
import threading

_LOCK = threading.RLock()


def state_root():
    return Path(os.environ.get("DSH_KLINE_STATE_DIR") or Path.home() / ".cache" / "dsh_kline").expanduser()


@contextmanager
def locked_file(path, *, blocking=True):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with open(path, "a+b") as handle:
        if os.name == "nt":
            import msvcrt
            if handle.tell() == 0: handle.write(b"0"); handle.flush()
            handle.seek(0)
            msvcrt.locking(handle.fileno(), msvcrt.LK_LOCK if blocking else msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX | (0 if blocking else fcntl.LOCK_NB))
        try:
            yield
        finally:
            if os.name == "nt":
                handle.seek(0); msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(handle, fcntl.LOCK_UN)


def transaction(name, callback):
    path = state_root() / name
    with _LOCK, locked_file(path.with_suffix(".lock")):
        try:
            state = json.loads(path.read_text(encoding="utf-8"))
            if not isinstance(state, dict): raise ValueError("invalid store")
        except FileNotFoundError:
            state = {"version": 1}
        # Corruption is an error, never permission to replace the user's file.
        result, changed = callback(state)
        if changed:
            fd, temp = tempfile.mkstemp(prefix=".kline-", dir=path.parent)
            try:
                with os.fdopen(fd, "w", encoding="utf-8") as handle:
                    json.dump(state, handle, ensure_ascii=False, allow_nan=False)
                    handle.flush(); os.fsync(handle.fileno())
                os.replace(temp, path)
            finally:
                if os.path.exists(temp): os.unlink(temp)
        return result
