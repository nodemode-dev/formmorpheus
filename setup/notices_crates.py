"""The Rust crates of the desktop shell for setup/notices.py: every crate Cargo.lock reaches from the shell's own crate
(all three systems and the build dependencies), with its licence, repository and licence files from the cargo registry
cache. `cargo metadata` is asked only when the caller wants it; otherwise each crate's Cargo.toml in the cache answers,
which reads files and writes nothing. A crate published without a licence file takes the texts vendored in
setup/notices_texts/crates/<name>-<version>/, whose SOURCE.txt names where they came from."""
import glob
import json
import os
import subprocess
import tomllib
from typing import Dict, List, Optional, Tuple

ROOT_CRATE = "formmorpheus"
VENDORED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "notices_texts", "crates")
SOURCE_FILE = "SOURCE.txt"
LICENCE_PREFIXES = ("LICENSE", "LICENCE", "COPYING", "NOTICE", "COPYRIGHT", "UNLICENSE", "AUTHORS")
Crate = Tuple[str, str]


def locked_crates(tauri_dir: str) -> List[Crate]:
    with open(os.path.join(tauri_dir, "Cargo.lock"), "rb") as handle:
        packages = tomllib.load(handle)["package"]
    versions: Dict[str, List[str]] = {}
    for package in packages:
        versions.setdefault(package["name"], []).append(package["version"])
    by_key = {(p["name"], p["version"]): p for p in packages}
    root = next(p for p in packages if p["name"] == ROOT_CRATE)
    seen, queue = set(), [(root["name"], root["version"])]
    while queue:
        key = queue.pop()
        for spec in by_key[key].get("dependencies", []):
            dep = _dependency(spec, versions)
            if dep not in seen:
                seen.add(dep)
                queue.append(dep)
    return sorted(crate for crate in seen if "source" in by_key[crate])


def _dependency(spec: str, versions: Dict[str, List[str]]) -> Crate:
    parts = spec.split(" ")
    if len(parts) >= 2:
        return parts[0], parts[1]
    return parts[0], versions[parts[0]][0]


def cargo_metadata(tauri_dir: str, offline: bool) -> Dict[Crate, dict]:
    cargo = os.environ.get("CARGO", "cargo")
    command = [cargo, "metadata", "--format-version", "1", "--locked"] + (["--offline"] if offline else [])
    try:
        done = subprocess.run(command, cwd=tauri_dir, capture_output=True, text=True, check=True, timeout=900)
    except (OSError, subprocess.SubprocessError):
        return {}
    return {(p["name"], p["version"]): p for p in json.loads(done.stdout)["packages"]}


def _registry_manifest(crate: Crate) -> Optional[str]:
    home = os.environ.get("CARGO_HOME", os.path.join(os.path.expanduser("~"), ".cargo"))
    found = sorted(glob.glob(os.path.join(home, "registry", "src", "*", f"{crate[0]}-{crate[1]}", "Cargo.toml")))
    return found[0] if found else None


def _from_manifest(path: str) -> dict:
    with open(path, "rb") as handle:
        package = tomllib.load(handle).get("package", {})
    return {"license": package.get("license"), "license_file": package.get("license-file"),
            "repository": package.get("repository"), "manifest_path": path}


def describe(crate: Crate, metadata: Dict[Crate, dict]) -> dict:
    meta = metadata.get(crate)
    if meta is None:
        manifest = _registry_manifest(crate)
        meta = _from_manifest(manifest) if manifest else {}
    folder = os.path.dirname(meta["manifest_path"]) if meta.get("manifest_path") else None
    files = _licence_files(folder, meta.get("license_file")) if folder and os.path.isdir(folder) else []
    state = "files" if files else ("no-files" if folder and os.path.isdir(folder) else "missing")
    vendored = vendored_texts(crate) if state == "no-files" else None
    return {
        "licence": meta.get("license") or ("see licence file" if meta.get("license_file") else "unknown here"),
        "source": meta.get("repository") or f"https://crates.io/crates/{crate[0]}/{crate[1]}",
        "files": vendored[0] if vendored else files,
        "state": "vendored" if vendored else state,
        "note": vendored[1] if vendored else "",
    }


def vendored_texts(crate: Crate, root: str = VENDORED) -> Optional[Tuple[List[Tuple[str, str]], str]]:
    """The licence files vendored for a crate published without one, and a note naming where they came from."""
    folder = os.path.join(root, f"{crate[0]}-{crate[1]}")
    source_path = os.path.join(folder, SOURCE_FILE)
    if not os.path.isfile(source_path):
        return None
    with open(source_path, encoding="utf-8") as handle:
        source = handle.read()
    files = []
    for name in sorted(os.listdir(folder)):
        if name != SOURCE_FILE and os.path.isfile(os.path.join(folder, name)):
            with open(os.path.join(folder, name), encoding="utf-8") as handle:
                files.append((name, handle.read()))
    return (files, source_note(source)) if files else None


def source_note(source: str) -> str:
    """One line naming the origin of vendored texts, from the fields of their SOURCE.txt."""
    fields = dict(line.split(": ", 1) for line in source.splitlines() if ": " in line and not line.startswith(" "))
    if "Standard text" in fields:
        return (f"The published crate and its upstream repository carry no licence file; the text below is reconstructed "
                f"from the SPDX {fields.get('Declared licence', 'licence')} text ({fields['Standard text']}).")
    folder = fields.get("Package folder in the repository")
    where = f"{fields.get('Repository', 'its repository')} at {fields.get('Ref', 'an unrecorded ref')}"
    return (f"The published crate carries no licence file; the files below are its upstream licence files from {where}"
            + (f" (crate folder {folder})." if folder else "."))


def _licence_files(folder: str, named: Optional[str]) -> List[Tuple[str, str]]:
    names = sorted(name for name in os.listdir(folder) if name.upper().startswith(LICENCE_PREFIXES)
                   and os.path.isfile(os.path.join(folder, name)))
    if named and named not in names and os.path.isfile(os.path.join(folder, named)):
        names.append(named)
    files = []
    for name in names:
        with open(os.path.join(folder, name), "r", encoding="utf-8", errors="replace") as handle:
            files.append((name, handle.read()))
    return files
