"""Short-lived HTTP service for RestoreLab's synthetic race only."""

import configparser
from contextlib import contextmanager
import csv
from http.client import HTTPConnection, HTTPException
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import multiprocessing


HOST = "127.0.0.1"


def load_race(root):
    """Rebuild the race from all five files before accepting a request."""
    config = configparser.ConfigParser(interpolation=None)
    config.read_string((root / "config/server.ini").read_text(encoding="utf-8"))
    race = config["race"]
    grid = json.loads((root / "race/grid.json").read_text(encoding="utf-8"))
    if race["track"] != grid["track"] or race.getint("laps") < 1:
        raise ValueError("Invalid track or lap count")

    def rows(name):
        with (root / name).open(encoding="utf-8", newline="") as stream:
            return list(csv.DictReader(stream))

    records = rows("progress/records.csv")
    best = {row["car"]: int(row["lap_ms"]) for row in records}
    if (not best or len(best) != len(records) or min(best.values()) < 1
            or sorted(best) != sorted(grid["start"])):
        raise ValueError("Lap records do not match the starting grid")

    checkpoints = rows("world/checkpoints.csv")
    ids = {row["id"] for row in checkpoints}
    roads = rows("world/roads.csv")
    if len(ids) != len(checkpoints) or len(roads) != len(ids) or not roads:
        raise ValueError("Expected one road per checkpoint")
    route = [roads[0]["from"]]
    for road in roads:
        if road["from"] != route[-1] or road["to"] not in ids:
            raise ValueError("Roads must connect known checkpoints in order")
        route.append(road["to"])
    if route[0] != route[-1] or set(route) != ids:
        raise ValueError("The route must visit every checkpoint and return to the start")
    return {"track": race["track"], "weather": race["weather"], "laps": race.getint("laps"),
            "route": route, "best_ms": best}


class RaceHandler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # Keep the CLI's JSON stream clean.

    def setup(self):
        super().setup()
        self.connection.settimeout(2)

    def send_race(self):
        body = json.dumps(self.server.race).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path != "/race":
            self.send_error(404)
            return
        self.send_race()

    def do_POST(self):
        if self.path != "/records":
            self.send_error(404)
            return
        best = self.server.race["best_ms"]
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if (not 0 < size <= 128 or self.headers.get("Content-Type") != "application/json"
                    or "Origin" in self.headers):
                raise ValueError
            data = json.loads(self.rfile.read(size))
            car, lap = data["car"], data["lap_ms"]
            if type(lap) is not int or not 0 < lap < best[car]:
                raise ValueError
        except (ValueError, KeyError, TypeError):
            self.send_error(400)
            return

        updated = {**best, car: lap}
        target = self.server.records
        staging = target.with_suffix(".tmp")
        with staging.open("x", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream, lineterminator="\n")
            writer.writerow(["car", "lap_ms"])
            writer.writerows(updated.items())
        staging.replace(target)
        self.server.race["best_ms"] = updated
        self.send_race()


def _serve(root, control):
    with control:
        try:
            race = load_race(root)
            httpd = HTTPServer((HOST, 0), RaceHandler)
        except (OSError, ValueError, KeyError, TypeError, configparser.Error, csv.Error) as error:
            control.send((None, str(error)))
            return
        with httpd:
            httpd.race = race
            httpd.records = root / "progress/records.csv"
            httpd.timeout = 0.05
            control.send((httpd.server_port, None))
            # A closed parent pipe also ends the service if the runner exits.
            while True:
                try:
                    if control.poll():
                        break
                except BrokenPipeError:  # Windows signals a closed pipe this way.
                    break
                httpd.handle_request()


@contextmanager
def running(root):
    """Start a new process with no inherited in-memory race state."""
    ctx = multiprocessing.get_context("spawn")
    parent, child = ctx.Pipe()
    process = ctx.Process(target=_serve, args=(root, child), daemon=True)
    process.start()
    child.close()
    try:
        with parent:
            if not parent.poll(10):
                raise TimeoutError("Race service did not start in time")
            port, error = parent.recv()
            if port is None:
                raise ValueError(f"Race service refused to start: {error}")
            yield port
    finally:
        process.join(timeout=3)
        if process.is_alive():
            process.terminate()
            process.join(timeout=3)
            raise RuntimeError("Race service did not stop in time")
        if process.exitcode:
            raise RuntimeError(f"Race service exited with code {process.exitcode}")


def request(port, record=None):
    """Connect directly to loopback, ignoring system HTTP proxy settings."""
    client = HTTPConnection(HOST, port, timeout=3)
    try:
        if record is None:
            client.request("GET", "/race")
        else:
            client.request("POST", "/records", json.dumps(record),
                           {"Content-Type": "application/json"})
        response = client.getresponse()
        if response.status != 200:
            raise RuntimeError(f"Race service returned HTTP {response.status}")
        return json.loads(response.read())
    except HTTPException as error:
        raise RuntimeError("Lost connection to the race service") from error
    finally:
        client.close()
