"""Files an outside agent names: checked exactly as given, resolved once, and opened later only as that same file.

An agent may import only a file inside the library folder. The path is refused unless it is a plain full path (no
spaces around it, no `..`, no `~`, no `name:` or `name,` prefix that a media opener would read as a protocol). Its real
path must be inside the library, it must be a regular file with one name (a hard link could live anywhere), and its
identity (device, inode, size and both change times) is recorded before the person is asked. The window then reads it through
`open_checked`, which opens it without following a link and refuses anything that is no longer the recorded file."""
import os
import re
import stat
from dataclasses import dataclass
from pathlib import Path

NOFOLLOW = getattr(os, "O_NOFOLLOW", 0)
NOFOLLOW_ANY = getattr(os, "O_NOFOLLOW_ANY", 0)
CLOEXEC = getattr(os, "O_CLOEXEC", 0)
PROTOCOL = re.compile(r"[A-Za-z0-9+.-]+[:,]")
DRIVE = re.compile(r"[A-Za-z]:\\")


class BadPath(ValueError):
    pass


@dataclass(frozen=True)
class Checked:
    path: str
    dev: int
    ino: int
    size: int
    mtime_ns: int = 0
    ctime_ns: int = 0

    def same(self, st: os.stat_result) -> bool:
        # an inode freed by a delete is often handed to the next new file, so the size and both times are compared too
        return (st.st_dev, st.st_ino, st.st_size, st.st_mtime_ns, st.st_ctime_ns) == (self.dev, self.ino, self.size, self.mtime_ns, self.ctime_ns)


def real(path) -> Path:
    return Path(os.path.realpath(path))


def exact(raw, field: str = "path") -> Path:
    """The argument exactly as the agent gave it; nothing is stripped, expanded or guessed."""
    if not isinstance(raw, str) or not raw:
        raise BadPath(f"{field} must be a full path, such as /Users/me/Movies/Library/clip.mp4.")
    if raw != raw.strip() or any(ord(ch) < 32 or ord(ch) == 127 for ch in raw):
        raise BadPath(f"{field} must be a plain full path, with no spaces or control characters around or in it.")
    if PROTOCOL.match(raw) and not DRIVE.match(raw):
        raise BadPath(f"{field} must be a plain full path, not an address with a protocol.")
    p = Path(raw)
    if not p.is_absolute():
        raise BadPath(f"{field} must be a full path; {raw} is not one.")
    if ".." in raw.replace("\\", "/").split("/"):
        raise BadPath(f"{field} must be a plain full path with no '..' in it.")
    return p


def inside(path, folder) -> bool:
    try:
        real(path).relative_to(real(folder))
        return True
    except ValueError:
        return False


def check(path: Path, folder: Path) -> Checked:
    """Resolves once and records the file's identity; raises BadPath when it is outside the folder or not one plain file."""
    target = real(path)
    if not inside(target, folder):
        raise BadPath(f"{path} is outside the library folder ({folder}); agents may import only files inside it. Copy the file there first.")
    try:
        st = os.lstat(target)
    except OSError:
        raise BadPath(f"There is no file at {path}.") from None
    if not stat.S_ISREG(st.st_mode):
        raise BadPath(f"{path} is not a plain file.")
    if st.st_nlink > 1:
        raise BadPath(f"{path} has more than one name (a hard link), so FormMorpheus cannot tell where it lives. Copy it into the library folder instead.")
    return Checked(str(target), st.st_dev, st.st_ino, st.st_size, st.st_mtime_ns, st.st_ctime_ns)


F_GETPATH = 50
MAXPATHLEN = 1024


def fd_path(fd: int) -> str | None:
    """Where an open file really is (O_NOFOLLOW covers only the last part of a path; a folder swapped for a link
    between the check and the open shows up here). None where the system cannot say."""
    try:
        if os.path.isdir("/proc/self/fd"):
            return os.readlink(f"/proc/self/fd/{fd}")
        if os.uname().sysname == "Darwin":
            import fcntl

            raw = fcntl.fcntl(fd, F_GETPATH, bytes(MAXPATHLEN))
            return raw.split(b"\0", 1)[0].decode("utf-8", "surrogateescape")
    except (OSError, AttributeError, ValueError):
        return None
    return None


def open_checked(record: Checked, folder: Path) -> int:
    """An fd on exactly the recorded file, or OSError. The fd's own identity is compared, not the name's."""
    if not inside(record.path, folder):
        raise PermissionError("The file is no longer inside the library folder.")
    # macOS refuses a link anywhere in the path (it rejects both flags together); elsewhere the last part only, and fd_path covers the rest
    fd = os.open(record.path, os.O_RDONLY | (NOFOLLOW_ANY or NOFOLLOW) | CLOEXEC)
    try:
        st = os.fstat(fd)
        if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or not record.same(st):
            raise PermissionError("The file changed after the person was asked.")
        opened = fd_path(fd)
        if opened is not None and not inside(opened, folder):
            raise PermissionError("The file's folder changed after the person was asked.")
    except BaseException:
        os.close(fd)
        raise
    return fd
