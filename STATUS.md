# RestoreLab status

27 December 2026

The Python CLI writes a lap through HTTP, creates a backup, stops the service and removes the original temporary save. It checks files after recovery and queries the race in a fresh process on loopback. All inputs are synthetic.

The English and German site compares the three [recorded runs](docs/samples/service.json) on a shared time scale. It also checks three sample ZIPs in browser memory. The track map reads coordinates, connections, surfaces and lap count from the selected save. A missing road file leaves the checkpoints in place. The dashed guide comes from the clean archive. File details stay open when switching samples.

## Verification

- Windows, Python 3.12.6. All 22 tests passed, including write and read over HTTP, process shutdown, invalid grid and route rejection, and the three restore outcomes. The file demo also detected the missing road and the modified lap count.
- The latest backup preserved 81,050 ms after restart and exited 0. The older backup matched all five file hashes but returned 83,420 ms and exited 1. The incomplete backup matched four files, blocked startup and exited 1.
- Node.js 24.15.0. All 12 tests and the application syntax check passed, including the track geometry, map marks and shared time scale. Regenerating the ZIPs, manifest and HTTP drill results produced no Git diff.
- Local Chrome with Playwright covered both views, three cases each, English and German at 16 viewport widths from 320 to 1440 pixels. Checks included keyboard access to file details, command copying, navigation and reload. The downloaded ZIP matched the selected sample. A failed ZIP or report request left the other exercise usable.
- The two views were also checked in Edge at 390 × 844 and 1440 × 900 with both system colour preferences and reduced motion. The site uses one light theme with a dark plot. Physical phones and screen readers remain untested.
- [English instructions](README.md#develop-and-test) and [German instructions](README.de.md#entwickeln-und-testen) reproduce the checks. The [CI workflow](.github/workflows/checks.yml) is configured for Windows and Ubuntu with Python 3.11 and Node.js 22. Check [the runs](https://github.com/Onur160903/RestoreLab/actions/workflows/checks.yml) for results on each remote revision.

## Scope and next test

The restart drill runs only the bundled synthetic scenario. The general ZIP check compares paths and contents against a trusted reference and never launches code from an archive. The service exercise uses one writer, a quiet backup interval and a clean shutdown. Production games, concurrent updates and power loss remain untested.

The older backup experiment shows why the time of a save matters. A small follow-up would record a sequence number for each acknowledged lap and replay two updates between backups. The test should report exactly how many updates the older save lacks. This would give operators a lost-progress count even when the best lap stays the same.
