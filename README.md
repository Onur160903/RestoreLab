# RestoreLab

[Try the browser demo](https://onur160903.github.io/RestoreLab/?case=changed&lang=en) · [Deutsch](https://onur160903.github.io/RestoreLab/?case=changed&lang=de) · [Windows and Linux checks](https://github.com/Onur160903/RestoreLab/actions/workflows/checks.yml)

Two backups of a racing game are both 769 bytes. One starts a three-lap race, the other starts an eight-lap race. Can you tell them apart?

Open **Backup C**, expand `config/server.ini`, then switch to **Backup A**. The settings file is 39 bytes in both copies. Comparing its SHA-256 checksum with a separate record of the original catches the change.

[![RestoreLab identifies the changed settings file and four matches](./restorelab.png)](https://onur160903.github.io/RestoreLab/?case=changed&lang=en)

## Run a restore drill

With Git and Python 3.11 or newer, run the following in a terminal. No packages to install.

```sh
git clone https://github.com/Onur160903/RestoreLab.git
cd RestoreLab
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
node --test test_engine.mjs
python -B fixtures.py
git diff --exit-code -- docs/samples
python -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [the local demo](http://127.0.0.1:8080/). The browser reads the bundled, uncompressed sample ZIPs in memory using Web Crypto. It accepts no uploads. Use the Python CLI for a restore to disk. The sample generator writes only the demo fixtures under `docs/samples` when run from the command line.

The demo bundles [Manrope](docs/fonts/OFL.txt) via Fontsource under the SIL Open Font License 1.1.
