# Testing

This page lists every test layer of the project: what it checks, how to run it, how long it takes and where its outputs go. It ends with the checks to run before a commit, before a pull request and before a release. It assumes the setup of [setup](setup.md) (Node 22 through nvm, the `.venv`, `npm run compile`).

The file-by-file inventory (every test file, every QA script, known flaky cases) is in [testing reference for agents](../agents/testing-reference.md); the environment traps of each command are in [tooling for agents](../agents/tooling.md).

## Overview

| Layer                          | Command                                                           | Duration                        | Needs                               | Outputs                                      |
| ------------------------------ | ----------------------------------------------------------------- | ------------------------------- | ----------------------------------- | -------------------------------------------- |
| Python unit tests              | `.venv/bin/python -m pytest python/tests`                         | not measured                    | `.venv`                             | none                                         |
| Remote stores, offline         | `.venv/bin/python -m pytest python/tests/test_remote.py`          | not measured                    | `.venv` (fsspec, aiohttp, obstore)  | none                                         |
| Extension tests                | `env -u ELECTRON_RUN_AS_NODE npm test`                            | about 1 min, 434 tests (0.15.0) | compiled `out/`, a display          | `.vscode-test/` (VS Code download)           |
| Static checks                  | `pre-commit run --all-files`                                      | not measured                    | Node 22, pre-commit                 | fixes written to the files                   |
| Golden snapshots               | `.venv/bin/python python/tools/golden_snapshots.py check`         | not measured                    | sample data, recorded snapshots     | `artefacts/golden/`                          |
| Plot gallery                   | `.venv/bin/python python/non_regression_test_plot.py`             | not measured                    | sample data                         | `artefacts/non-regression-plots/v<version>/` |
| Backend vs last release        | `scripts/qa/backend/diff_info.py`, `diff_plot.py`, `diff_scen.py` | not measured                    | baseline checkout, QA fixtures      | `artefacts/qa/backend/`                      |
| Webview in headless Chromium   | `node scripts/qa/webview/run-all.mjs`                             | about 5 min                     | compiled `out/`, Chrome or Chromium | `artefacts/qa/webview/`                      |
| End-to-end suites in VS Code   | `env -u ELECTRON_RUN_AS_NODE node scripts/qa/e2e/runner.cjs all`  | about 10 min                    | compiled `out/`, a display          | `artefacts/qa/e2e/runs/all/`                 |
| Getting Started walkthrough    | `env -u ELECTRON_RUN_AS_NODE node scripts/qa/e2e/walkthrough.cjs` | about 5 min (warm uv cache)     | uv, network, a display              | `artefacts/qa/e2e/walkthrough/`              |
| Migration and failed rebuilds  | `scripts/upgrade-sandbox.sh`                                      | 93 to 136 s per run             | uv, a display, two `.vsix`          | sandbox folder                               |
| Screenshots                    | `npm run screenshots`                                             | about 20 s                      | Chrome or Chromium                  | `artefacts/screenshots/v<major.minor>/`      |
| Demo video                     | `node scripts/demo-video/record.mjs`, then `montage.py`           | about 1 min with `--skip-setup` | uv, network                         | `artefacts/demo-video/`                      |
| Stores behind a login, live    | `.venv/bin/python scripts/qa/remote/live_credentials.py`          | not measured                    | network, the test credentials file  | `artefacts/qa/remote/live-credentials/`      |
| Screenshot tour of remote data | `record.mjs --scenario scripts/demo-video/remote-tour.mjs`        | about 3 min                     | network                             | `artefacts/remote-tour/shots/`               |
| Cockpit tour                   | `record.mjs --scenario scripts/demo-video/cockpit-tour.mjs`       | about 1 min                     | no network                          | `artefacts/cockpit-tour/shots/`              |
| Slide decks                    | `.venv/bin/python scripts/slides/build.py`                        | about 1 s (after the tour)      | the tour's screenshots              | `artefacts/slides/<deck>/`                   |
| Everything, with a verdict     | `./paranoia.sh --quick` / `--standard` / `--full`                 | about 5 / 20 / 45 min           | all of the above                    | `artefacts/paranoia/<date-time>/`            |

Durations come from the scripts' own notes and past runs on a laptop; "not measured" means no run recorded one.

## Python unit tests

`python/tests/` holds pytest tests of the backend package `python/sdv_backend/` and of the sample generators (`python/sample_data/`): CLI errors and option parsing, format detection (Zarr, COG, Kerchunk), opening and decoding, datetime handling, the plot layout, drawing, log scale, colormaps, CF flags, JSON serialization, remote stores served by a local HTTP server ([Remote stores](#remote-stores)), and the shipped sample `media/samples/sample_climate.nc`. The tests build their own data in temporary folders: they do not need `artefacts/sample-data/`.

```bash
.venv/bin/python -m pytest python/tests                      # everything (448 tests at 0.15.0)
.venv/bin/python -m pytest python/tests/test_flags.py -k hide  # one file, some tests
```

The configuration is in `python/pyproject.toml`. Tests that need an optional package (rasterio, kerchunk, seaborn, zarr 3) skip when it is missing. Run them after any change under `python/`.

The backend must also run on Python 3.10 with xarray 2024.10. No script checks this: for a change in the backend, run the test files it touches once in such an environment, as the release notes of 0.14.0 record for `test_flags.py`, `test_decoding.py`, `test_plot_norm.py` and `test_colormaps.py`. Zarr needs more (Python 3.11, xarray 2025.3): the command for the remote tests is in [Remote stores](#remote-stores).

## Extension tests (`npm test`)

`test/suite/` holds mocha tests (TDD interface: `suite` / `test`) that run inside a real VS Code started by `@vscode/test-electron`. They cover configuration, the Python manager and the extension's own environment, the data processor and its CLI arguments, the message bus, `UIController`, the HTML generator and export, the outline, onboarding, the Remote Data view and the credentials, and the webview script itself, which runs in jsdom (`test/suite/ui/webviewScript.test.ts` loads the compiled `out/webview/webview.js`).

```bash
source ~/.nvm/nvm.sh && nvm use
npm run compile
env -u ELECTRON_RUN_AS_NODE npm test
```

- `npm test` runs `out/test/runTest.js` and does not compile: always run `npm run compile` first.
- The runner loads every `**/*.test.js` under `out/test/`. A test file you deleted or renamed in `test/` still runs from its old compiled copy: delete that copy from `out/test/`.
- From the VS Code integrated terminal, `env -u ELECTRON_RUN_AS_NODE` is required (otherwise: `bad option: --disable-extensions`, exit code 9). Without a display, use `xvfb-run -a`.
- The launch configuration **Extension Tests** runs the same tests under the debugger.

Run them after any change under `src/` or `test/`.

## Static checks

`pre-commit run --all-files` runs every hook of `.pre-commit-config.yaml`: prettier (TS, JS, JSON, Markdown), eslint, `npm run typecheck` (extension host and webview), ruff and ruff-format (Python), the architecture diagrams' version stamp, file checks (whitespace, YAML, JSON, merge markers, files over 1000 KB) and detect-secrets. The hooks run on the staged files at each `git commit`. Hooks that rewrite files (prettier, eslint `--fix`, ruff) make the commit fail: add the rewritten files and commit again.

Three generated or checked documents have their own commands:

```bash
.venv/bin/python scripts/architecture/generate.py --check     # docs/architecture/ matches the code
python scripts/generate_readme.py --no-timestamp              # README.md from package.json + docs/documentation.json
.venv/bin/python scripts/paranoia/checks.py docs              # links, anchors and repository paths of docs/
```

The `docs` check reads `docs/README.md`, `docs/user/`, `docs/developer/` and `docs/agents/`: every relative link and anchor must resolve, and every path written in backticks under a tracked top-level folder must exist. Run it after moving or renaming a file, or after editing these pages.

## Golden snapshots

`python/tools/golden_snapshots.py` runs the backend CLI on the files of `artefacts/sample-data/` and stores its normalized JSON output (plot images as SHA-256 hashes) in `artefacts/golden/`. Record on a commit you trust, change the code, then check: any change of output is listed with a diff.

```bash
.venv/bin/python python/tools/golden_snapshots.py record
.venv/bin/python python/tools/golden_snapshots.py check            # -k <substring> filters cases; --ignore-png after a matplotlib upgrade
```

Use it before and after a refactoring of the backend. The snapshots are local (`artefacts/` is git-ignored): on a fresh clone, `paranoia.sh` records them with the backend of the last release instead.

## Plot gallery

`python/non_regression_test_plot.py` draws the plot cases of issue #117 and later plot controls (log scale, `seaborn:` colormaps...) from `artefacts/sample-data/hs-issue-0117.nc` into `artefacts/non-regression-plots/v<version>/`, with `summary.md` showing each image next to its xarray code. Nothing is compared automatically here: open `summary.md` and look. The same cases are compared with the last release by `diff_scen.py` (scenarios `i117_*`).

## Backend compared with the last release

The scripts of `scripts/qa/backend/` run the backend of a baseline checkout (usually the last release tag) and of the working tree with the same interpreter, so every difference comes from the code. They use the sample data and the hostile QA fixtures (HTML in names, odd dtypes, broken files...).

```bash
.venv/bin/python scripts/qa/fixtures/make_fixtures.py   # -> artefacts/qa/fixtures/
scripts/qa/backend/make_baseline.sh v0.14.0             # git worktree in artefacts/qa/baseline
.venv/bin/python scripts/qa/backend/diff_info.py        # structure shown by the viewer, file by file
.venv/bin/python scripts/qa/backend/diff_plot.py        # every variable plotted by both, images compared
.venv/bin/python scripts/qa/backend/diff_scen.py        # 101 plot-option scenarios
scripts/qa/backend/make_baseline.sh --remove
```

Each case gets a tag: `SAME`, `DIFF` (both plot, images differ), `FIXED?`, `REGRESSION?` (worked before, fails now: the only failing tag), `FLAKY?`, `BOTH-ERR`, `ERR-CHANGED`. Start with the Markdown reports `plots/plots.md` and `scenarios/scenarios.md`, which show old and new images side by side. How to read them: [`scripts/qa/README.md`](../../scripts/qa/README.md).

Run them for a change in the backend's output (plotting, layout, decoding) before a pull request.

## Webview in headless Chromium

`scripts/qa/webview/` serves the real page (HTMLGenerator markup, Content-Security-Policy, compiled bundle, `styles.css`) to headless Chromium with a host shim that runs the real backend. Scenarios type and drag like a user: injection through every hostile fixture, plot settings editor, dimension slices, Reset, Cancel and Cancel All.

```bash
npm run compile
node scripts/qa/webview/run-all.mjs        # render, controls, cancel (102 checks at 0.14.0)
```

Each check prints `PASS` or `FAIL`; screenshots and exported pages go to `artefacts/qa/webview/`. Run it for a change in the webview before a pull request. It finds Chrome through `CHROME_PATH`, else Playwright's Chromium, else an installed Chrome, Chromium or Edge.

## End-to-end suites in VS Code

`scripts/qa/e2e/suite/` holds mocha suites (S1 to S11) that run inside a real VS Code with a scratch profile. They reach the live extension modules, send webview requests through the real message bus, stub the save and open dialogs and check Python processes with `ps`. Most of them record observations in `results.json` instead of asserting: read it when a behaviour changes.

```bash
env -u ELECTRON_RUN_AS_NODE node scripts/qa/e2e/runner.cjs all
```

A VS Code window opens on your display. Results: `artefacts/qa/e2e/runs/all/results.json` and `extension.log`.

## Getting Started walkthrough

`scripts/qa/e2e/walkthrough.cjs` plays five ways a new user can reach a first plot (W1 to W5: uv, an interpreter without packages, no uv, the Python extension installed before or during the session), each in a fresh VS Code profile. Unlike the suites above, these scenarios assert, stop at their first failure and are killed after `SDV_WALKTHROUGH_LIMIT_S` (1200 s by default). Report: `artefacts/qa/e2e/walkthrough/REPORT.md`. Run it after a change to the walkthrough, onboarding or Python environment code.

## Migration and failed rebuilds

`scripts/upgrade-sandbox.sh` installs an old `.vsix`, creates its uv environment in a throw-away VS Code profile, updates to a new `.vsix` and checks that the environment is rebuilt or kept as `ENVIRONMENT_REVISION` says, that the viewer still opens the file and that `settings.json` is unchanged. `--scenario offline` and `--scenario interrupted` check that a failed or interrupted rebuild keeps the previous environment. Run it before releasing a change to the uv environment; see [release](release.md) and [Python environments](python-environments.md).

## Screenshots

`npm run screenshots` takes full-page screenshots of the real page in six VS Code themes and eight scenarios into `artefacts/screenshots/v<major.minor>/<theme>/`, with an `index.html` gallery. `-- --file <path or URL>` shoots another file, or a remote store. Compare the folder with the previous version's after a UI change. Details: [`docs/SCREENSHOTS.md`](../SCREENSHOTS.md).

## Demo video

`scripts/demo-video/` films a new user's first minute in a fresh, offscreen VS Code (no display needed) and edits it into `artefacts/demo-video/scientific-data-viewer-demo.mp4`. It checks nothing, but a failed recording shows that a user path broke. Details: [`scripts/demo-video/README.md`](../../scripts/demo-video/README.md).

## Remote stores

Remote data (0.15.0) is tested offline first; the network is only needed for the live checks at the end.

**Python, offline.** `python/tests/test_remote.py` (37 tests) serves Zarr stores written in `tmp_path` from a local HTTP server in a thread (fixture `serve`). Its handler, `_ObjectStoreHandler`, behaves like an object store: no directory listing, and options to answer 403 instead of 404 for a missing key (S3-compatible stores), refuse every key (a private store), ask for a Planetary Computer `sig` (HTTP 409 without it), ask for an `Authorization` header (401 without it), check an AWS Signature V4 computed again on the server side (403 with a wrong key), or redirect every request to another server. The tests cover Zarr v2 and v3, metadata document URLs, 403 as absent, the error messages, the estimate and the budget (refusal before reading, cheaper plots, overview levels, read backstop), Planetary Computer signing, credentials read for their target only, a token not sent to the host a redirect goes to, S3 keys with and without obstore, and the CLI. The whole file is skipped without `fsspec` and `aiohttp`; the two S3 tests without `obstore`.

The oldest stack where Zarr works, for a change in `remote.py` (Python 3.11, xarray 2025.6.1, zarr 3.0.8):

```bash
cd python && uv run --no-project --python 3.11 --with "xarray==2025.6.1" --with "zarr==3.0.8" \
  --with fsspec --with aiohttp --with pytest --with matplotlib --with "numpy<2.3" --with "pandas<2.3" \
  python -m pytest tests/test_remote.py -q
```

**TypeScript, offline** (`npm test`): `test/suite/remote/stac.test.ts` (Zarr assets, group and array nodes, search body, area check, private hosts, redirects), `test/suite/remote/RemoteDataView.test.ts` (the tree with a fake `FetchJson` over the recorded STAC documents of `test/suite/remote/fixtures.ts`), `test/suite/remote/credentials.test.ts` (targets as in Python, the environment of a run, replace and remove), `test/suite/common/remote.test.ts` (URL check, location given to the backend, save folder); plus remote cases in `test/suite/dataProcessor.test.ts` (budget flag, credentials in the environment of a remote run only) and `test/suite/ui/webviewScript.test.ts` (size next to Create Plot, Add credentials button, scroll to a group). 22 tests in `test/suite/remote/` in 0.15.0.

**A store behind a login, on this machine.** `scripts/qa/remote/private_store.py` serves a small Zarr store at `http://127.0.0.1:8765/ocean.zarr` behind the test token the script prints (`--user NAME`: a user and password instead). Open it with **Open Remote Dataset (Zarr URL)...**, then **Add credentials**: no account needed. Test plan M21 and the tour use it.

**Live checks, with the network:**

- `.venv/bin/python scripts/qa/remote/live_credentials.py` checks the maintainer's private stores, read from `~/.config/sdv-dev/test-credentials.env` (outside the repository; variables in the script's docstring), through the backend CLI as the extension runs it: refused anonymously, opened with the credentials, refused with a wrong secret, the secret in no output. Report in `artefacts/qa/remote/live-credentials/`. Exit 125 (skipped) without the file; never run in CI. Paranoia step `remote-live` (`--full`).
- The manual test plan `docs/v0.15/MANUAL_TEST_PLAN_0.15.0.md` runs every feature on real public stores and catalogs (EOPF, Copernicus Marine, ERA5, GFS, Planetary Computer).
- The screenshot tour plays the remote features in a fresh VS Code on the real catalogs (about 3.5 minutes, 34 screenshots in `artefacts/remote-tour/shots/`); it fails if the test token shows in the viewer, or if the Advanced Search loses a box. Details: [`scripts/demo-video/README.md`](../../scripts/demo-video/README.md#remote-tourmjs-screenshots-of-the-remote-features).

```bash
env -u ELECTRON_RUN_AS_NODE node scripts/demo-video/record.mjs --skip-setup \
    --scenario scripts/demo-video/remote-tour.mjs --out artefacts/remote-tour
```

- The Cockpit (0.16.0) has its own tour, offline, about 1 minute: the check at first show, a tile, Copy Diagnostics pasted without a path, the status bar focusing the view, a broken file lighting the Viewers lamp; 5 screenshots in `artefacts/cockpit-tour/shots/`, paranoia step `cockpit` (`--full`). Details: [`scripts/demo-video/README.md`](../../scripts/demo-video/README.md#cockpit-tourmjs-the-cockpit-in-a-real-vs-code).

- The slide decks of the releases and designs are in git, their pictures are not: `scripts/slides/<deck>/index.html` (remote Zarr, cockpit), with the shared `deck.css` and `deck.js`. `.venv/bin/python scripts/slides/build.py` writes them to `artefacts/slides/` with the tour's screenshots (`<img src="shots/...">`) and the pictures of `basemap_check.py --remote` (`src="basemap/..."`), and exits 1 when one is missing. Paranoia extra `slides` (`--full-with-extras`) runs the tour, the basemap check and the build.
- `npm run screenshots -- --file <URL>` takes the viewer screenshots of a remote store, with the extension's download budget.
- `scripts/prototypes/basemap_check.py` plots 3 sample files with the basemap (and 4 live stores with `--remote`) and fails when the layout line does not name the expected CRS.
- `scripts/prototypes/remote_zarr.py`, the exploration behind the design, reads the catalogs only without arguments (about 5 s: the paranoia step `prototypes`); `--full` measures every store (about 5 minutes). Output in `artefacts/prototypes/remote_zarr/`.

## Paranoia: every check in one run

`./paranoia.sh` runs the layers above in order, each step with a time limit, and writes a readiness report. It publishes, tags and commits nothing.

```bash
./paranoia.sh --quick              # npm audit, release documents, docs links, pre-commit, build, package, pytest, npm test (~5 min)
./paranoia.sh                      # + golden snapshots, backend and webview vs the last release, CI status (~20 min)
./paranoia.sh --full               # + e2e suites, walkthrough, stores behind a login (live), migration, failed rebuilds, screenshots (~45 min)
./paranoia.sh --full-with-extras   # + the demo video and the slide decks (~55 min)
./paranoia.sh --list               # step ids; then --only a,b or --skip a,b
```

The script loads nvm's Node 22 and unsets `ELECTRON_RUN_AS_NODE` itself. Every run writes `artefacts/paranoia/<date-time>/` (`artefacts/paranoia/latest` points to the last one): `REPORT.md`, one log per step in `logs/`, the `.vsix` it built and the QA outputs. The verdict at the top of the report is one of:

| Verdict              | Meaning                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------- |
| `NOT READY`          | a check failed                                                                                                |
| `NOT FULLY VERIFIED` | nothing failed, but the profile is not `--full` (or `--full-with-extras`) or a step was skipped               |
| `READY AFTER REVIEW` | nothing failed; warnings for a person to judge (plots that look different from the last release, for example) |
| `READY`              | every check passed                                                                                            |

Without `~/.config/sdv-dev/test-credentials.env`, the `remote-live` step is listed as `EXTRA` (optional), which does not lower the verdict; with the file, it is a check like the others. A step marked `SKIP` would keep every full run at `NOT FULLY VERIFIED` (`verdict` in `scripts/paranoia/checks.py`), on the CI too.

When pre-commit hooks would rewrite files, the run saves the fix as `pre-commit.patch` in the run folder and leaves your files as they were. Full description of every step: [`docs/DEVELOPMENT.md`](../DEVELOPMENT.md#paranoia-every-check-before-a-release).

## Continuous integration

| Workflow                              | When                                                                                                                                                                                                  | What                                                                                                                                                                                                                                                        |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/pr-validation.yml` | each pull request to `main` or `develop`, each push to them                                                                                                                                           | on Ubuntu and Windows, Node 22, Python 3.13: `pre-commit run --all-files`, pytest (Ubuntu only, pinned `requirements-dev.txt`), `npm run compile`, `npm test` under a virtual display, `npm run package`, `npm audit --audit-level=moderate` (20 min limit) |
| `.github/workflows/paranoia.yml`      | the label `paranoia` on a pull request (full profile, again at each push), **Actions > Paranoia > Run workflow** (`quick`, `standard` or `full`), and every Monday at 03:00 UTC on the default branch | `./paranoia.sh` on Ubuntu 24.04 with Xvfb and Graphviz; `REPORT.md` on the run's summary page, logs and the `.vsix` in the run's artifact (kept 14 days)                                                                                                    |

On GitHub, the paranoia profiles take longer than locally: about 10 min (`quick`), 35 min (`standard`) and 75 min (`full`).

## What to run when

**Before a commit.** The commit hooks run the static checks on the staged files. Also run the tests of what you changed:

1. Python change: `.venv/bin/python -m pytest python/tests` (or the test files of the module).
2. TypeScript change: `npm run compile`, then `env -u ELECTRON_RUN_AS_NODE npm test`.
3. A module added, moved or renamed, a webview message or a function named in a diagram flow: `.venv/bin/python scripts/architecture/generate.py --check`.
4. A setting or command changed in `package.json`, or `docs/documentation.json` changed: `python scripts/generate_readme.py --no-timestamp`.
5. A file moved or renamed, or a page of `docs/` edited: `.venv/bin/python scripts/paranoia/checks.py docs`.
6. Remote data changed: `python/tests/test_remote.py` and `test/suite/remote/` run with the steps above; for `remote.py`, also the oldest Zarr stack ([Remote stores](#remote-stores)).

**Before a pull request.**

1. `./paranoia.sh --quick` (about 5 min): the same checks as the CI on Linux, plus the release documents and the package contents.
2. Backend output changed: the default profile (`./paranoia.sh`) compares it with the last release; look at the reports of the `qa-plot` and `qa-scen` steps.
3. Webview changed: `node scripts/qa/webview/run-all.mjs` (part of the default profile) and `npm run screenshots`.
4. Check the CI of the pull request, Windows included.

**Before a release.**

1. `./paranoia.sh --full` locally, or the `paranoia` label on the release pull request: only a full run can give `READY`.
2. Read every warning of the report, and the sections "Not run" and "Not covered by this script".
3. The manual test plan of the version (`docs/v<major.minor>/`), then the steps of [release](release.md). For 0.15.0, the test plan and the screenshot tour are the only runs on real public stores, and `live_credentials.py` the only one on real private stores.
