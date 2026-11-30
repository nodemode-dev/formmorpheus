"""The Python packages of the frozen engine for setup/notices.py: the names pinned in backend/requirements.txt and what
they require, each with every licence, copying, notice or authors file its distribution carries. A package installed
here is read with importlib.metadata; one pinned for another system only (a Linux or Windows backend) is read from its
wheel when a folder of wheels is given, so one computer can write the whole file."""
import email.parser
import glob
import hashlib
import importlib.metadata as md
import os
import re
import zipfile
from typing import Dict, List, Optional, Set, Tuple

TARGETS = (
    {"sys_platform": "darwin", "platform_system": "Darwin", "os_name": "posix", "python_version": "3.12",
     "platform_python_implementation": "CPython", "implementation_name": "cpython"},
    {"sys_platform": "linux", "platform_system": "Linux", "os_name": "posix", "python_version": "3.12",
     "platform_python_implementation": "CPython", "implementation_name": "cpython"},
    {"sys_platform": "win32", "platform_system": "Windows", "os_name": "nt", "python_version": "3.12",
     "platform_python_implementation": "CPython", "implementation_name": "cpython"},
)
REQUIREMENT = re.compile(r"\s*([A-Za-z0-9._-]+)\s*(?:\[[^\]]*\])?\s*(?:==\s*([^\s;#]+))?")
LICENCE_NAME = re.compile(r"^(licen[cs]e|copying|notice|authors|copyright)", re.IGNORECASE)
LICENCE_DIR = re.compile(r"(^|/)licen[cs]es?/", re.IGNORECASE)
CODE_SUFFIXES = (".py", ".pyc", ".pyi", ".so", ".dylib", ".pyd", ".dll", ".exe")


def norm(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def _ships_somewhere(marker: str) -> bool:
    marker = marker.strip()
    if not marker:
        return True
    try:
        from packaging.markers import Marker
    except ImportError:
        return True
    return any(Marker(marker).evaluate(target) for target in TARGETS)


def requirement_roots(paths: List[str]) -> Dict[str, Optional[str]]:
    """name -> pinned version, for every line that ships on at least one of the three systems."""
    roots: Dict[str, Optional[str]] = {}
    for path in paths:
        with open(path, encoding="utf-8") as handle:
            for line in handle:
                spec, _, marker = line.split("#", 1)[0].partition(";")
                match = REQUIREMENT.match(spec)
                if match and not spec.strip().startswith("-") and _ships_somewhere(marker):
                    roots[norm(match.group(1))] = match.group(2)
    return roots


class Wheel:
    """The parts of a wheel that a notice needs, shaped like an importlib.metadata.Distribution."""

    def __init__(self, path: str) -> None:
        self.path = path
        with zipfile.ZipFile(path) as archive:
            names = archive.namelist()
            info = next(n.split("/", 1)[0] for n in names if n.endswith(".dist-info/METADATA"))
            self.metadata = email.parser.Parser().parsestr(archive.read(f"{info}/METADATA").decode("utf-8", "replace"))
            self.texts = [(n, archive.read(n).decode("utf-8", "replace")) for n in sorted(names)
                          if n.startswith(info + "/") and _is_licence(n)]
        self.version = self.metadata["Version"]
        self.requires = self.metadata.get_all("Requires-Dist") or []


def wheels_in(folder: Optional[str]) -> Dict[str, Wheel]:
    found: Dict[str, Wheel] = {}
    for path in sorted(glob.glob(os.path.join(folder, "*.whl"))) if folder else []:
        wheel = Wheel(path)
        found.setdefault(norm(wheel.metadata["Name"]), wheel)
    return found


def _is_licence(text: str) -> bool:
    text = text.replace("\\", "/")
    base = text.rsplit("/", 1)[-1]
    return not text.endswith(CODE_SUFFIXES) and bool(LICENCE_NAME.match(base) or LICENCE_DIR.search(text))


def _wanted(requirement: str) -> Optional[str]:
    spec, _, marker = requirement.partition(";")
    if "extra" in marker or not _ships_somewhere(marker):
        return None
    match = REQUIREMENT.match(spec)
    return norm(match.group(1)) if match else None


def closure(roots: Dict[str, Optional[str]], wheels: Optional[Dict[str, Wheel]] = None,
            missing: Optional[Set[str]] = None) -> Dict[str, object]:
    """Every distribution the roots reach, installed ones first, then wheels for the rest."""
    found: Dict[str, object] = {}
    queue = list(roots)
    while queue:
        name = queue.pop()
        if name in found:
            continue
        try:
            dist: object = md.distribution(name)
        except md.PackageNotFoundError:
            dist = (wheels or {}).get(name)
            if dist is None:
                if missing is not None:
                    missing.add(name)
                continue
        found[name] = dist
        queue.extend(dep for dep in map(_wanted, getattr(dist, "requires", None) or []) if dep and dep not in found)
    return found


def licence_files(dist: object) -> List[Tuple[str, str]]:
    if isinstance(dist, Wheel):
        texts = dist.texts
    else:
        texts = []
        for path in sorted(dist.files or [], key=str):
            if _is_licence(str(path)):
                try:
                    texts.append((str(path).replace("\\", "/"), dist.locate_file(path).read_text(encoding="utf-8", errors="replace")))
                except OSError:
                    continue
    picked, seen = [], set()
    for name, body in texts:
        digest = hashlib.sha256(body.encode()).hexdigest()
        if digest not in seen:
            seen.add(digest)
            picked.append((name, body))
    return picked


def licence(dist: object) -> str:
    meta = dist.metadata
    for value in (meta.get("License-Expression"), meta.get("License")):
        if value and len(value) < 120 and "\n" not in value.strip():
            return value.strip()
    classifiers = [c.rsplit("::", 1)[-1].strip() for c in meta.get_all("Classifier") or [] if c.startswith("License ::")]
    return ", ".join(classifiers) or "see the licence text"


def source(dist: object) -> str:
    meta = dist.metadata
    urls = [u.split(",", 1)[-1].strip() for u in meta.get_all("Project-URL") or []]
    return meta.get("Home-page") or (urls[0] if urls else f"https://pypi.org/project/{meta['Name']}/")
