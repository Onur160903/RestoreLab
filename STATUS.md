# RestoreLab status

27 December 2026

The Python CLI restores small trusted ZIPs to temporary directories. The English and German browser demo checks three synthetic racing game saves in memory. All code needed for the demo is served from this repository.

## Verification

- On Windows with Python 3.12.6, all 15 unit tests passed. The CLI demo recovered five files for A, flagged the missing road data in B and caught the changed lap count in C.
- All six Node.js engine tests passed. Regenerating the three ZIPs and the manifest produced no Git diff.
- Local Chrome checks at eight viewport widths from 320 to 1440 pixels covered both languages, all three cases, file details, the local instructions and a failed ZIP request.
- [Reproduction commands](README.md#develop-and-test) and [CI runs](https://github.com/Onur160903/RestoreLab/actions/workflows/checks.yml) cover the release checks.

## Scope and next test

The browser accepts only bundled examples. The CLI checks paths and file content against a trusted reference. A successful check alone cannot certify that a game server will start. The next experiment is to load a restored synthetic save into a small reader and verify the lap count and checkpoint references.
