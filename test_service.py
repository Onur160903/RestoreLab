"""Exercise the race service on loopback with isolated, on-disk game saves."""

import json
from pathlib import Path
import socket
import tempfile
import unittest

from fixtures import FILES
from race_service import running, request


class RaceServiceTests(unittest.TestCase):
    def setUp(self):
        area = tempfile.TemporaryDirectory()
        self.addCleanup(area.cleanup)
        self.root = Path(area.name)
        for name, data in FILES.items():
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)

    def test_write_read_restart_and_shutdown(self):
        with running(self.root) as port:
            original = request(port)
            self.assertEqual(original["route"], ["A", "B", "C", "A"])
            self.assertEqual(original["laps"], 3)
            self.assertEqual(original["best_ms"]["04"], 83420)
            saved = request(port, {"car": "04", "lap_ms": 81050})
            self.assertEqual(saved, request(port))
            self.assertEqual(saved["best_ms"], {"04": 81050, "12": 85080})
        with socket.socket() as sock:
            sock.settimeout(1)
            self.assertNotEqual(sock.connect_ex(("127.0.0.1", port)), 0)
        self.assertIn(b"04,81050", (self.root / "progress/records.csv").read_bytes())
        with running(self.root) as new_port:
            self.assertEqual(request(new_port), saved)

    def test_bad_laps_leave_the_record_intact(self):
        with running(self.root) as port:
            expected = request(port)
            for entry in [{"car": "99", "lap_ms": 1}, {"car": "04", "lap_ms": -1},
                          {"car": "04", "lap_ms": True}, {"car": "04", "lap_ms": 85000}]:
                with self.assertRaisesRegex(RuntimeError, "400"):
                    request(port, entry)
                self.assertEqual(request(port), expected)

    def test_unknown_checkpoint_prevents_startup(self):
        path = self.root / "world/roads.csv"
        path.write_bytes(path.read_bytes().replace(b"B,C", b"B,Z"))
        with self.assertRaisesRegex(ValueError, "checkpoint"):
            with running(self.root):
                self.fail("service accepted a broken route")

    def test_inconsistent_start_grid_prevents_startup(self):
        path = self.root / "race/grid.json"
        path.write_text(json.dumps({"track": "quarry", "start": ["04"]}), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "grid"):
            with running(self.root):
                self.fail("service accepted a missing car")


if __name__ == "__main__":
    unittest.main()
