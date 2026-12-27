"""Use only synthetic files in disposable directories."""

import contextlib
import io
import json
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch
import warnings
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

import restorelab as lab


class RestoreTests(unittest.TestCase):
    def setUp(self):
        area = tempfile.TemporaryDirectory()
        self.addCleanup(area.cleanup)
        self.root = Path(area.name)
        self.src = self.root / "source"
        self.archive = self.root / "backup.zip"
        self.manifest = self.root / "expected.json"
        self.files = {"config/server.ini": b"laps=3", "world/Brücke.txt": b"E", "empty": b""}
        for name, data in self.files.items():
            path = self.src / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        self.run_cli(0, "manifest", self.src, self.manifest)

    def run_cli(self, expected, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            status = lab.main(list(map(str, args)))
        self.assertEqual(status, expected, (out.getvalue(), err.getvalue()))
        if expected == 2:
            self.assertTrue(err.getvalue() or out.getvalue())
        return out.getvalue()

    def pack(self, files):
        with ZipFile(self.archive, "w", ZIP_DEFLATED) as archive:
            for name, data in files.items():
                archive.writestr(name, data)

    def check(self, expected):
        return json.loads(self.run_cli(expected, "check", self.archive, self.manifest, "--json"))

    def test_round_trip_with_empty_file_and_directory_markers(self):
        self.pack({**self.files, "config/": b"", "ignored/": b""})
        report = self.check(0)
        self.assertTrue(report["ok"])
        self.assertEqual(report["matched"], 3)
        self.assertGreaterEqual(report["elapsed_ms"], 0)
        self.assertEqual(self.files["config/server.ini"], (self.src / "config/server.ini").read_bytes())

    def test_changed_missing_and_extra(self):
        self.pack({"config/server.ini": b"laps=8", "empty": b"", "bonus": b"x"})
        report = self.check(1)
        self.assertFalse(report["ok"])
        self.assertEqual(report["changed"], ["config/server.ini"])
        self.assertEqual(report["missing"], ["world/Brücke.txt"])
        self.assertEqual(report["extra"], ["bonus"])
        self.assertEqual(report["matched"], 1)

    def test_empty_zip_reports_every_missing_file(self):
        self.pack({})
        self.assertEqual(self.check(1)["missing"], sorted(self.files))

    def test_manifest_location_and_exclusive_write(self):
        before = self.manifest.read_bytes()
        for target in (self.manifest, self.src / "self.json"):
            self.run_cli(2, "manifest", self.src, target)
        self.assertEqual(self.manifest.read_bytes(), before)
        self.assertFalse((self.src / "self.json").exists())

    def test_manifest_requires_files(self):
        empty = self.root / "empty"
        empty.mkdir()
        self.run_cli(2, "manifest", empty, self.root / "empty.json")

    def test_bad_manifest(self):
        self.pack(self.files)
        for invalid in ("{", "null", '{"version":1,"files":{}}',
                        '{"version":1,"version":1,"files":{"a":"' + "a" * 64 + '"}}',
                        '{"version":1,"files":{"a":"invalid"}}',
                        '{"version":true,"files":{"a":"' + "a" * 64 + '"}}',
                        '{"version":1,"files":{"../a":"' + "a" * 64 + '"}}'):
            with self.subTest(invalid=invalid):
                self.manifest.write_text(invalid, encoding="utf-8")
                self.run_cli(2, "check", self.archive, self.manifest)

    def test_invalid_archive(self):
        self.archive.write_bytes(b"not a zip")
        self.assertFalse(self.check(2)["ok"])

    def test_bad_crc(self):
        with ZipFile(self.archive, "w") as archive:
            archive.writestr("a", b"sample")
        self.archive.write_bytes(self.archive.read_bytes().replace(b"sample", b"change"))
        self.assertIn("error", self.check(2))

    def test_unsafe_and_ambiguous_names(self):
        for invalid in ("../escape", "/absolute", "C:/x", "config//x", "NUL.txt",
                        "sub/./x", "end. ", "name:stream", "CON", "a/" * 13 + "b"):
            with self.subTest(invalid=invalid):
                self.pack({invalid: b"a"})
                self.assertIn("error", self.check(2))
        for pair in (("x", "X"), ("a", "a/b"), ("a/b", "a"), ("A/1", "a/2")):
            self.pack(dict.fromkeys(pair, b""))
            self.assertIn("error", self.check(2))

    def test_raw_zip_names_before_platform_normalization(self):
        # Windows ZIP writers otherwise convert backslashes to slashes.
        self.pack({"bad/name": b"x"})
        original = self.archive.read_bytes()
        for name in (b"bad\\name", b"bad\0name"):
            self.archive.write_bytes(original.replace(b"bad/name", name))
            self.assertIn("error", self.check(2))

    def test_duplicate_archive_entry(self):
        with warnings.catch_warnings(), ZipFile(self.archive, "w") as archive:
            warnings.simplefilter("ignore", UserWarning)
            archive.writestr("a", b"first")
            archive.writestr("a", b"second")
        self.assertIn("error", self.check(2))

    def test_link_and_device_entries(self):
        for kind in (stat.S_IFLNK, stat.S_IFCHR, stat.S_IFIFO):
            info = ZipInfo("link")
            info.create_system = 3
            info.external_attr = (kind | 0o777) << 16
            self.pack({info: b"target"})
            self.assertIn("error", self.check(2))

    def test_count_and_size_limits(self):
        self.pack(self.files)
        with patch.object(lab, "MAX_ENTRIES", 2):
            self.assertIn("error", self.check(2))
        with patch.object(lab, "MAX_BYTES", 6):
            self.assertIn("error", self.check(2))
            self.run_cli(2, "manifest", self.src, self.root / "second.json")

    def test_cleanup_even_when_different(self):
        self.pack({"other": b"extra"})
        with patch.object(tempfile, "tempdir", str(self.root)):
            before = set(self.root.iterdir())
            self.check(1)
            self.assertEqual(before, set(self.root.iterdir()))

    def test_demo_runs_all_three_samples(self):
        report = self.run_cli(0, "demo")
        self.assertIn("PASS  5 matched", report)
        self.assertIn("missing: world/roads.csv", report)
        self.assertIn("changed: config/server.ini", report)


if __name__ == "__main__":
    unittest.main()
