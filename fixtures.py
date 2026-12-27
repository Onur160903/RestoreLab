"""Rebuild the tiny fictional racing server backups used by both demos."""

import hashlib
import json
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo


FILES = {
    "config/server.ini": b"[race]\ntrack=quarry\nlaps=3\nweather=dry\n",
    "progress/records.csv": b"car,lap_ms\n04,83420\n12,85080\n",
    "race/grid.json": b'{"track":"quarry","start":["04","12"]}\n',
    "world/checkpoints.csv": b"id,x_m,y_m\nA,0,0\nB,200,40\nC,80,240\n",
    "world/roads.csv": b"from,to,surface\nA,B,asphalt\nB,C,gravel\nC,A,asphalt\n",
}


def build(output: Path) -> None:
    """Write three deterministic stored ZIPs and a separate known-good manifest."""
    output.mkdir(parents=True, exist_ok=True)
    hashes = {name: hashlib.sha256(data).hexdigest() for name, data in FILES.items()}
    manifest = json.dumps({"version": 1, "files": hashes}, indent=2)
    (output / "manifest.json").write_bytes((manifest + "\n").encode("utf-8"))

    for scenario in ("clean", "missing", "changed"):
        with ZipFile(output / f"{scenario}.zip", "w", compression=ZIP_STORED) as archive:
            for name, data in sorted(FILES.items()):
                if scenario == "missing" and name == "world/roads.csv":
                    continue
                if scenario == "changed" and name == "config/server.ini":
                    data = data.replace(b"laps=3", b"laps=8")
                info = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
                info.create_system = 3  # Fixed Unix metadata, also on Windows.
                info.external_attr = 0o100644 << 16
                archive.writestr(info, data)


def build_service_reports(output: Path) -> None:
    """Capture only synthetic race state, with no machine paths, ports or timings."""
    from restorelab import SERVICE_CASES, service_drill

    reports = {case: service_drill(case) for case in SERVICE_CASES}
    encoded = json.dumps(reports, sort_keys=True, indent=2)
    (output / "service.json").write_bytes((encoded + "\n").encode())


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--service", action="store_true", help="Also run the local HTTP drills")
    args = parser.parse_args()
    samples = Path(__file__).resolve().parent / "docs" / "samples"
    build(samples)
    if args.service:
        build_service_reports(samples)
