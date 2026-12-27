# RestoreLab

[Try the restart check](https://onur160903.github.io/RestoreLab/?lang=en#service) · [Check a ZIP](https://onur160903.github.io/RestoreLab/?case=changed&lang=en) · [Deutsche Anleitung](README.de.md) · [Windows and Linux checks](https://github.com/Onur160903/RestoreLab/actions/workflows/checks.yml)

**All five files match. The service answers HTTP 200. The player's new record is gone.** RestoreLab shows how that happens with a small racing game save. It checks which files survived a restore, then asks a new process to read the race back.

[![After an older backup is restored, the record slips from 81.050 to 83.420 seconds](./restart.png)](https://onur160903.github.io/RestoreLab/?lang=en#service)

## Restart the race service

Open **Older**, then **Latest** in the [restart check](https://onur160903.github.io/RestoreLab/?lang=en#service). Both archives match their own reference. Only one includes the lap the service acknowledged just before shutdown.

Read the top marker as the last confirmed lap and the bottom marker as the restored one. The scale stays at 80–84 seconds across the three examples. The older save adds **2.370 seconds**. The latest one puts both markers at 81.050 seconds. **Incomplete** has no second marker because the service could not restart.

The browser shows [recorded results](docs/samples/service.json) from the Python drill. **Run locally** provides commands for the selected case. To try all three, use Git and Python 3.11 or newer. No packages to install.

```sh
git clone https://github.com/Onur160903/RestoreLab.git
cd RestoreLab
python restorelab.py service
```

| Case | Files | Best lap before shutdown | After recovery | Exit |
| --- | --- | --- | --- | --- |
| [Latest](https://onur160903.github.io/RestoreLab/?lang=en&run=current#service) | 5/5 | 81.050 s | 81.050 s | 0 |
| [Older](https://onur160903.github.io/RestoreLab/?lang=en&run=stale#service) | 5/5 | 81.050 s | 83.420 s | 1 |
| [Incomplete](https://onur160903.github.io/RestoreLab/?lang=en&run=missing#service) | 4/5 | 81.050 s | Restart blocked | 1 |

Run either fault separately. Both intentionally exit with code 1. Add `--json` to see the full race state in milliseconds.

```sh
python restorelab.py service --case stale
python restorelab.py service --case missing
```

1. A temporary process reads five synthetic files. It listens on an operating-system-assigned port on `127.0.0.1`. The client sends car 04's lap to `POST /records` and confirms the update with `GET /race`.
2. With the writer idle, the drill records file hashes separately and creates a ZIP. The older case does this **before** the update. The incomplete case leaves out `world/roads.csv`.
3. The first process stops and its temporary save is removed. RestoreLab extracts the ZIP into a new directory and checks its contents against the hashes from the backup time. A mismatch prevents startup.
4. A new process reads the restored save. The client compares the track, weather, lap count, checkpoint order and both cars' records with the last acknowledged state. The processes and temporary files are cleaned up automatically.

The service accepts only the built-in scenario. The exercise assumes a single writer and a clean shutdown. It does not test a production game server, crash durability or concurrent writes.

## Run a restore drill

Two backups of a racing game are both 769 bytes. One starts a three-lap race, the other starts an eight-lap race. Open [Backup C](https://onur160903.github.io/RestoreLab/?case=changed&lang=en), expand `config/server.ini`, then switch to **Backup A**. The settings file is 39 bytes in both copies. Comparing its SHA-256 checksum with a separate record of the original catches the change.

[![RestoreLab identifies the changed settings file and four matches](./restorelab.png)](https://onur160903.github.io/RestoreLab/?case=changed&lang=en)

The selected file stays open as you compare archives. Switch to [Backup B](https://onur160903.github.io/RestoreLab/?case=missing&lang=en) and expand `world/roads.csv`. The map reads checkpoint positions in metres and the lap count from that ZIP. Orange crosses mark all three missing links using the original route as a dashed guide. In an intact save the dotted section from B to C is gravel.

From the repository root, run the file checks on disk.

```sh
python restorelab.py demo
```

The Python tool builds three synthetic ZIPs, restores each into a fresh temporary directory, reads back the files, and removes the temporary copies. The demo exits successfully when it detects both deliberate faults.

| Sample | Expected result | Why |
| --- | --- | --- |
| [A](docs/samples/clean.zip) | PASS · 5/5 | Every file matches. |
| [B](docs/samples/missing.zip) | FAIL · 4/5 | The checkpoints exist but `world/roads.csv` is missing. |
| [C](docs/samples/changed.zip) | FAIL · 4/5 | One byte in `config/server.ini` changed. |

## Check your own backup

1. Start with a **known-good, stable folder**. Record its file hashes before backing it up. Choose a new manifest path outside the folder and keep the manifest separately.
2. ZIP the **contents** of the folder so that paths in the archive start at the same level as those in the manifest.
3. Compare the restored files. Keep the originals until you have also tested the application that uses them.

For a folder named `race-save` and an archive named `race-save.zip`, run step one before creating the ZIP and the second command afterwards.

```sh
python restorelab.py manifest race-save baseline.json
python restorelab.py check race-save.zip baseline.json --json
```

Try the same check on the included sample.

```sh
python restorelab.py check docs/samples/clean.zip docs/samples/manifest.json --json
```

The check reports the number of matches, missing, changed and extra paths, and elapsed restore and scan time. Exit codes are **0** for a match, **1** for differences and **2** for an input or processing error.

Use small, trusted archives only. The CLI accepts unencrypted stored or deflated ZIPs up to 72 MiB, 64 MiB of file contents, 1,000 entries including directories and a 1 MiB manifest. Paths may have up to 12 components and 160 UTF-8 bytes. Links and conflicting paths are unsupported. The tool checks file names and contents. A pass says nothing about empty directories, permissions, service startup or whether the reference was authentic.

## Develop and test

Run from the repository root with Python 3.11+ and Node.js 22+.

```sh
python -B -m unittest -v
python -B restorelab.py demo
python -B restorelab.py service
node --check docs/app.mjs
node --test test_engine.mjs test_service.mjs
python -B fixtures.py --service
git diff --exit-code -- docs/samples
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [the local file check](http://127.0.0.1:8080/) or [the restart comparison](http://127.0.0.1:8080/?lang=en#service). The browser reads the bundled, uncompressed sample ZIPs in memory using Web Crypto. It accepts no uploads. The sample generator writes the ZIPs and manifest under `docs/samples`. With `--service` it also runs the three local HTTP drills and regenerates `service.json`. Stop the local site with Ctrl+C.

The demo serves [Archivo](docs/fonts/OFL-archivo.txt) and [IBM Plex Mono](docs/fonts/OFL-ibm-plex-mono.txt) locally under the SIL Open Font License 1.1.
