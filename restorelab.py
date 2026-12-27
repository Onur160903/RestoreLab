"""Restore small, trusted ZIP backups in isolation and compare file contents."""

import argparse
from contextlib import contextmanager
import hashlib
import json
from pathlib import Path
import re
import stat
import sys
import tempfile
import time
import unicodedata
import zipfile
import zlib


MAX_ENTRIES = 1_000
MAX_BYTES = 64 * 1024**2
MAX_ARCHIVE = 72 * 1024**2
MAX_MANIFEST = 1024**2
RESERVED = re.compile(r"(CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|(?:COM|LPT)[1-9¹²³])", re.I)


def validate_path(name):
    """Use one unambiguous relative spelling across POSIX and Windows."""
    parts = name.split("/")
    if len(parts) > 12 or len(name.encode("utf-8")) > 160:
        raise ValueError(f"Path exceeds the depth or length limit: {name!r}")
    for part in parts:
        if (not part or part.endswith((" ", "."))
                or any(c in '<>:"\\|?*' or unicodedata.category(c) in {"Cc", "Cf"} for c in part)
                or RESERVED.fullmatch(part.split(".")[0].rstrip())
                or unicodedata.normalize("NFC", part) != part):
            raise ValueError(f"Unsupported path: {name!r}")


class FileTree:
    """Track collisions including implicit parents (for example Data/a and data/b)."""

    def __init__(self):
        self.paths = {}
        self.explicit = set()
        self.total = 0

    def add(self, name, directory=False, size=0):
        validate_path(name)
        if name in self.explicit:
            raise ValueError(f"Duplicate path: {name!r}")
        self.explicit.add(name)
        self.total += size
        if len(self.explicit) > MAX_ENTRIES or self.total > MAX_BYTES:
            raise ValueError("File count or size limit exceeded")
        prefix = ""
        for part in name.split("/"):
            prefix += part
            entry = (prefix, prefix != name or directory)
            if self.paths.setdefault(prefix.casefold(), entry) != entry:
                raise ValueError(f"Conflicting path: {name!r}")
            prefix += "/"


def scan(root):
    """Hash the files read from disk, including those just restored."""
    tree = FileTree()
    result = {}

    def visit(path):
        info = path.lstat()
        if (stat.S_ISLNK(info.st_mode)
                or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
            raise ValueError(f"Links and reparse points are unsupported: {path!s}")
        directory = stat.S_ISDIR(info.st_mode)
        if path != root:
            name = path.relative_to(root).as_posix()
            tree.add(name, directory, 0 if directory else info.st_size)
        if directory:
            for child in path.iterdir():
                visit(child)
        elif path == root or not stat.S_ISREG(info.st_mode) or info.st_nlink > 1:
            raise ValueError(f"Expected a directory containing regular files: {path!s}")
        else:
            with path.open("rb") as stream:
                result[name] = hashlib.file_digest(stream, "sha256").hexdigest()

    visit(root)
    return result


def create_manifest(source, output):
    if output.resolve().is_relative_to(source.resolve()):
        raise ValueError("Choose a manifest path outside the source directory")
    files = scan(source)
    if not files:
        raise ValueError("Cannot create a reference from an empty directory")
    data = json.dumps({"version": 1, "files": files}, sort_keys=True, indent=2, ensure_ascii=False)
    encoded = (data + "\n").encode("utf-8")
    if len(encoded) > MAX_MANIFEST:
        raise ValueError("Manifest too large")
    with output.open("xb") as stream:
        stream.write(encoded)
    return len(files)


def unique_keys(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate JSON key")
    return result


def load_manifest(path):
    if not path.is_file() or path.stat().st_size > MAX_MANIFEST:
        raise ValueError("Expected a manifest file up to 1 MiB")
    obj = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_keys)
    if (not isinstance(obj, dict) or set(obj) != {"version", "files"}
            or type(obj["version"]) is not int or obj["version"] != 1
            or not isinstance(obj["files"], dict) or not obj["files"]):
        raise ValueError("Expected a version 1 manifest with at least one file")
    tree = FileTree()
    for name, digest in obj["files"].items():
        tree.add(name)
        if not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest):
            raise ValueError(f"Invalid SHA-256 reference for {name!r}")
    return obj["files"]


def validate_entries(archive):
    """Check all declared paths, types and size limits before writing anything."""
    tree = FileTree()
    for item in archive.infolist():
        if item.orig_filename != item.filename:
            raise ValueError("Archive contains an ambiguous filename")
        directory = item.is_dir()
        name = item.filename.removesuffix("/")
        tree.add(name, directory, item.file_size)
        kind = stat.S_IFMT(item.external_attr >> 16)
        if (kind not in (0, stat.S_IFDIR if directory else stat.S_IFREG)
                or (directory and item.file_size)
                or (not directory and item.external_attr & 0x10)):
            raise ValueError(f"Unsupported entry type for {name!r}")
        if (item.flag_bits & 1
                or item.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)):
            raise ValueError("Expected unencrypted stored or deflated files")


@contextmanager
def restored(path):
    """Keep the isolated restore alive until the caller finishes checking it."""
    if not path.is_file() or path.stat().st_size > MAX_ARCHIVE:
        raise ValueError("Expected a ZIP file up to 72 MiB")
    with zipfile.ZipFile(path) as archive, tempfile.TemporaryDirectory(prefix="restorelab-") as tmp:
        validate_entries(archive)
        root = Path(tmp)
        for item in archive.infolist():
            if item.is_dir():
                continue
            target = root / item.filename
            target.parent.mkdir(parents=True, exist_ok=True)
            with archive.open(item) as source, target.open("xb") as dest:
                while data := source.read(64 * 1024):
                    dest.write(data)
                if dest.tell() != item.file_size:
                    raise ValueError(f"Restored size mismatch for {item.filename!r}")
        yield root


def restore_and_scan(path):
    with restored(path) as root:
        return scan(root)


def check(archive, manifest):
    expected = load_manifest(manifest)
    start = time.perf_counter()
    actual = restore_and_scan(archive)
    duration = (time.perf_counter() - start) * 1000
    common = expected.keys() & actual.keys()
    return {
        "ok": expected == actual,
        "matched": sum(expected[name] == actual[name] for name in common),
        "missing": sorted(expected.keys() - actual.keys()),
        "extra": sorted(actual.keys() - expected.keys()),
        "changed": sorted(name for name in common if expected[name] != actual[name]),
        "elapsed_ms": round(duration, 3),
    }


def show(report):
    status = "PASS" if report["ok"] else "FAIL"
    print(f"{status}  {report['matched']} matched  {report['elapsed_ms']:.3f} ms")
    for group in ("missing", "changed", "extra"):
        for name in report[group]:
            print(f"  {group}: {name}")


def demo():
    from fixtures import build

    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / "samples"
        build(root)
        for name in ("clean", "missing", "changed"):
            print(f"{name}.zip")
            report = check(root / f"{name}.zip", root / "manifest.json")
            show(report)
            if report["ok"] != (name == "clean") or (name != "clean" and not report[name]):
                print("Unexpected demo result", file=sys.stderr)
                return 1
    print("All three samples behaved as expected.")
    return 0


SERVICE_CASES = ("current", "stale", "missing")


def service_drill(case):
    """Use a real backup, then compare separate HTTP processes across a cold start."""
    from fixtures import FILES
    from race_service import request, running

    if case not in SERVICE_CASES:
        raise ValueError("Unknown race service case")
    with tempfile.TemporaryDirectory(prefix="race-drill-") as work:
        archive = Path(work) / "save.zip"
        manifest = Path(work) / "reference.json"

        def snapshot(source):
            # The single writer is idle between HTTP requests.
            create_manifest(source, manifest)
            with zipfile.ZipFile(archive, "x") as backup:
                for name in sorted(FILES):
                    if case == "missing" and name == "world/roads.csv":
                        continue
                    backup.write(source / name, name)

        with tempfile.TemporaryDirectory(dir=work) as original:
            source = Path(original)
            for name, data in FILES.items():
                target = source / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
            with running(source) as port:
                initial = request(port)
                if case == "stale":
                    snapshot(source)
                posted = request(port, {"car": "04", "lap_ms": 81050})
                before = request(port)
                if (before != posted or before["best_ms"]["04"] != 81050
                        or initial["best_ms"]["04"] <= 81050):
                    raise ValueError("Race service did not save the new record")
                if case != "stale":
                    snapshot(source)

        # Both the first process and its files are gone. Only the ZIP and
        # independent reference remain on disk. Never boot a mismatched copy.
        expected = load_manifest(manifest)
        after = None
        with restored(archive) as recovered:
            actual = scan(recovered)
            if expected == actual:
                with running(recovered) as port:
                    after = request(port)
        return {
            "case": case,
            "files": len(expected),
            "matched": sum(actual.get(name) == digest for name, digest in expected.items()),
            "missing": sorted(expected.keys() - actual.keys()),
            "before": before,
            "after": after,
            "ok": before == after,
        }


def show_service(report):
    print(f"Race service / {report['case']} / loopback HTTP")
    print(f"Before shutdown: car 04 in {report['before']['best_ms']['04']} ms")
    print(f"Restored files: {report['matched']}/{report['files']} match the snapshot")
    if report["after"] is None:
        for path in report["missing"]:
            print(f"  missing: {path}")
        print("FAIL  File check failed. Restart blocked.")
        return
    state = report["after"]
    print(f"After restart: car 04 in {state['best_ms']['04']} ms")
    print(f"GET /race: {state['track']}, {state['laps']} laps, {' -> '.join(state['route'])}")
    print("PASS  Race state recovered." if report["ok"] else "FAIL  Race state changed.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    reference = commands.add_parser("manifest", help="Record a known-good source directory")
    reference.add_argument("source", type=Path)
    reference.add_argument("output", type=Path)
    audit = commands.add_parser("check", help="Restore a ZIP and verify it against a trusted manifest")
    audit.add_argument("archive", type=Path)
    audit.add_argument("manifest", type=Path)
    audit.add_argument("--json", action="store_true", help="Write machine-readable results")
    commands.add_parser("demo", help="Run three synthetic restore drills")
    service = commands.add_parser("service", help="Back up and restart a local race service")
    service.add_argument("--case", choices=SERVICE_CASES, default="current",
                         help="Keep the latest save, an earlier save or an incomplete save")
    service.add_argument("--json", action="store_true", help="Write machine-readable results")
    args = parser.parse_args(argv)
    try:
        if args.command == "demo":
            return demo()
        if args.command == "manifest":
            count = create_manifest(args.source, args.output)
            print(f"Recorded {count} files in {args.output}")
            return 0
        if args.command == "service":
            report = service_drill(args.case)
        else:
            report = check(args.archive, args.manifest)
        if args.json:
            print(json.dumps(report, sort_keys=True))
        elif args.command == "service":
            show_service(report)
        else:
            show(report)
        return 0 if report["ok"] else 1
    except (OSError, ValueError, RuntimeError, EOFError, zipfile.BadZipFile, zlib.error) as error:
        if getattr(args, "json", False):
            print(json.dumps({"ok": False, "error": str(error)}))
        else:
            print(f"RestoreLab: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
