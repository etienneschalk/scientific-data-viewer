# 🛠️ Development Guide - Scientific Data Viewer

## 🛠️ Development (original section from README.md)

### ⚡ Quick Start for Developers

1. **Clone and setup**:

   ```bash
   git clone https://github.com/etienneschalk/scientific-data-viewer.git
   cd scientific-data-viewer
   ./setup.sh
   ```

2. **Open in VSCode**:

   ```bash
   code .
   ```

3. **Run extension**:
   - Press `F5` to launch Extension Development Host
   - Test with sample data files

Recommended VSCode extension: [es6-string-html](https://marketplace.visualstudio.com/items?itemName=Tobermory.es6-string-html)

### 🔧 Development Installation

1. **Clone the repository**:

   ```bash
   git clone https://github.com/etienneschalk/scientific-data-viewer.git
   cd scientific-data-viewer
   ```

2. **Install dependencies**:

   ```bash
   npm install
   ```

3. **Compile the extension**:

   ```bash
   npm run compile
   ```

4. **Install Python dependencies** (if not already installed):

   ```bash
   pip install "xarray>=2026.4.0" matplotlib "zarr>=3"
   ```

5. **Open in VSCode**:

   ```bash
   code .
   ```

6. **Run the extension**:
   - Press `F5` to open a new Extension Development Host window
   - Or use <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> and run "Developer: Reload Window"

### 📦 Production Installation

1. **Package the extension**:

   ```bash
   npm run package
   ```

2. **Install the .vsix file**:
   - Open VSCode
   - Go to Extensions view (`Ctrl+Shift+X`)
   - Click the "..." menu and select "Install from VSIX..."
   - Select the generated `.vsix` file (in `artefacts/vsix-releases/`)

### 📜 Python Scripts

The Python backend lives in the `python/sdv_backend/` package. The extension runs it
through the thin `python/get_data_info.py` entry point (equivalent to
`python -m sdv_backend` from the `python/` directory), which prints one JSON line:

```bash
python python/get_data_info.py info artefacts/sample-data/sample_data.nc
python python/get_data_info.py plot artefacts/sample-data/sample_data.nc /temperature --style default
```

| Module                           | Responsibility                                                                                                                                                                                                                                  |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cli.py`                         | Argument parsing, builds `InfoOptions` / `PlotOptions`, prints the JSON envelope                                                                                                                                                                |
| `results.py`, `serialization.py` | Result dataclasses (the JSON contract with the extension) and JSON encoding                                                                                                                                                                     |
| `environment/`                   | Installed packages, xarray engine selection per extension                                                                                                                                                                                       |
| `formats/`                       | Format detection (Zarr incl. zipped, Kerchunk, GeoTIFF/COG)                                                                                                                                                                                     |
| `opening.py`                     | Opening as DataTree or per-group Datasets, engine and `decode_times` fallbacks, `OpenReport` (`OpenedData`)                                                                                                                                     |
| `decoding.py`                    | Which decoders and `backend_kwargs` are passed, and their source (viewer default, setting, time fallback, raw); allowlist of user `backend_kwargs`                                                                                              |
| `remote.py`                      | Remote Zarr stores by URL (`https`, `s3`, `gs`): store over fsspec HTTP (obstore with S3 keys), saved credentials of the store's target, error messages, download budget of plots ([design](./design/REMOTE_ZARR.md))                           |
| `info/`                          | `get_file_info`: reprs, per-group variables/coordinates/attributes, datetime ranges                                                                                                                                                             |
| `plotting/`                      | `create_plot`: variable selection, slicing, datetime filtering, layout (`layout.py`), drawing (`draw.py`), `seaborn:` colormaps (`colormaps.py`), log scale (`norm.py`), CF flags (`flags.py`), PNG rendering; see [PLOTTING.md](./PLOTTING.md) |

Dependencies point one way: `cli → info / plotting → opening → formats → remote → environment`; `decoding` (options and keyword resolution) is used by `cli`, the option classes and `opening`.

Other scripts in `python/`:

- **`create_sample_data.py`**: generates the files in `artefacts/sample-data/`; the generators live in
  the `python/sample_data/` package (one module per format family: `netcdf`, `zarr`, `geotiff`, …).
  `--bundled-sample` instead rewrites the one sample shipped in the `.vsix`,
  `media/samples/sample_climate.nc` (generator: `sample_data/onboarding.py`), and
  `--bundled-sample --check` checks that the committed copy is up to date (also checked by
  `python/tests/test_onboarding_sample.py`)
- **`non_regression_test_plot.py`**: renders a gallery of plot cases for visual checks (issue #117 workflows) from `artefacts/sample-data/hs-issue-0117.nc` into `artefacts/non-regression-plots/v<version>/` (`summary.md`, each plot next to its xarray code); its cases are also compared with the last release by `scripts/qa/backend/diff_scen.py` (`i117_*` scenarios)
- **`tools/golden_snapshots.py`**: records / checks the backend JSON output on `artefacts/sample-data/`
  (`record` before a refactoring, `check` after it)

Exploration scripts behind a feature proposal live in `scripts/prototypes/` (e.g. `cf_flags.py`,
behind `docs/v0.14/CF_FLAGS_PROPOSAL.md`): plain matplotlib, outside the backend, run with
`.venv/bin/python scripts/prototypes/<name>.py`, output in `artefacts/prototypes/<name>/`. The
`prototypes` step of `paranoia.sh` checks that they still run; delete one once its feature is built.

Run the Python tests with `pytest python/tests` (pytest config is in `python/pyproject.toml`).

Disclaimer: most visualization scripts are experimental and can produce unusable plots!

### 🏗️ Building

```bash
# Compile TypeScript and bundle the webview (out/webview/webview.js)
npm run compile

# Watch for changes (webview bundle + extension host)
npm run watch

# Typecheck extension host and webview without emitting
npm run typecheck

# Run tests
npm test

# Lint code
npm run lint
```

### 🧪 Testing

1. **Unit Tests**:

   ```bash
   npm test
   ```

2. **Integration Tests**:
   - Open the extension in development mode
   - Test with sample data files
   - Verify Python integration works correctly

### 🐛 Debugging

1. **Set breakpoints** in your TypeScript code
2. **Press F5** to launch the Extension Development Host
3. **Use the debug console** to inspect variables and step through code

Note: It is recommended to run the task `start-watch-mode` for hot reload with
<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> Tasks: Run Task then `start-watch-mode`.

Note: It is recommended to enable the `scientificDataViewer.devMode` feature flag during development. You can quickly toggle dev mode using the "Scientific Data Viewer: Toggle Dev Mode" command.

**About debugging the error handling**

To get a clean state in the development VSCode instance, uninstall dependencies
to test the full error handling scenarios

```
python -m pip uninstall xarray matplotlib numpy netCDF4 h5py rioxarray cfgrib zarr
```

Then reload the development VSCode instance window: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> Developer: Reload Window

**See the Webview console logs**

<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>: Open Webview Developer Tools

This guide provides detailed instructions for developing, testing, and maintaining the Scientific Data Viewer VSCode extension.

## Prerequisites

### Required Software

- **Node.js 22+** and npm
- **Python 3.13+** with pip (development; the backend itself must keep running on Python 3.10+ with xarray ≥ 2024.10, the floor of users' own interpreters: ruff targets py310; Zarr needs Python 3.11+, zarr-python 3 and xarray ≥ 2025.3, see `ENGINE_MINIMUM_XARRAY` in `environment/packages.py`)
- **VSCode** (latest stable version)
- **Git** for version control

### Required Python Packages

The repository `.venv` holds the pinned development packages (`setup.sh` creates it; `paranoia.sh`, `publish.sh` and CI use the same file):

```bash
python3.13 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
```

## Development Setup

### 1. Clone and Install

```bash
# Clone the repository
git clone https://github.com/etienneschalk/scientific-data-viewer.git
cd scientific-data-viewer

# Install Node.js dependencies
npm install

# Install Python dependencies
pip install "xarray>=2026.4.0" netCDF4 "zarr>=3" h5py numpy matplotlib "h5netcdf>=1.8"
```

### 2. Build the Extension

```bash
# Compile TypeScript and bundle the webview (out/webview/webview.js)
npm run compile

# Watch for changes during development (webview bundle + extension host)
npm run watch
```

### 3. Run in Development Mode

1. Open the project in VSCode: `code .`
2. Press `F5` to launch Extension Development Host
3. Test the extension in the new VSCode window

## Project Architecture

### Core Components

See [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) for the modules of `src/` and how they talk to each other, and the backend section below for `python/sdv_backend/`. Design documents for planned features live in [`docs/design/`](design/) (e.g. [Remote Zarr and STAC browsing](design/REMOTE_ZARR.md), with its exploration script `scripts/prototypes/remote_zarr.py`: needs network, writes to `artefacts/prototypes/remote_zarr/`).

### Data Flow

1. **File Detection**: User opens/clicks on supported file or uses custom editors
2. **Python Integration**: Extension connects to Python environment via Python extension API
3. **Data Processing**: Python scripts process the file using xarray
4. **Visualization**: Webview displays processed data and plots **(experimental)**
5. **Configuration**: Real-time configuration updates and error handling
6. **Logging**: Comprehensive logging throughout the process

### Key Technologies

- **VSCode Extension API**: Core extension functionality, custom editors, webview
- **TypeScript**: Main development language
- **xarray**: Scientific data processing
- **Python subprocess**: Communication with Python environment
- **Webview API**: Data visualization interface
- **Python Extension API**: Integration with VSCode Python extension
- **Configuration API**: Real-time settings management
- **Logging API**: Comprehensive logging and debugging

## Development Workflow

### 1. Making Changes

```bash
# Start watch mode for automatic compilation
npm run watch

# In another terminal, run tests
npm test

# Check code style
npm run lint
```

### 2. Testing

#### Unit Tests

```bash
# Run all tests (inside a VS Code instance; from a VS Code terminal: env -u ELECTRON_RUN_AS_NODE npm test)
npm test
```

#### Integration Testing

1. **Create sample data**:

   ```bash
   # from the repository root; existing files are kept
   python python/create_sample_data.py
   # regenerate everything (files no generator produces are left untouched)
   python python/create_sample_data.py --overwrite
   ```

   Generation is reproducible: random data is seeded per generator and
   timestamps are fixed, so `--overwrite` yields the same data every time.

   The Getting Started walkthrough opens a sample shipped with the extension,
   `media/samples/sample_climate.nc` (committed, listed in `.vscodeignore`). After changing
   its generator (`python/sample_data/onboarding.py`), rewrite it and commit the result:

   ```bash
   python python/create_sample_data.py --bundled-sample          # rewrite media/samples/sample_climate.nc
   python python/create_sample_data.py --bundled-sample --check  # committed copy up to date?
   ```

   The bytes record the netCDF-C / HDF5 versions (`_NCProperties`), so the check compares
   the decoded content of each group, not the bytes. Keep the file small: it ships in every
   `.vsix` (about 40 KB, 13 KB deflated; the tests fail above 64 KB). The data decides the
   deflated size, so keep the grid, the number of months and the precision small.

2. **Test with sample files**:
   - Open sample NetCDF, Zarr, or HDF5 files
   - Verify data loading and visualization
   - Test different file sizes and formats

#### Manual Testing Checklist

- [ ] Extension activates correctly
- [ ] Getting Started walkthrough (_Scientific Data Viewer: Open Getting Started Walkthrough_): every step renders its media, **Open Sample File** opens the sample and plots it
- [ ] Python environment detection works
- [ ] File context menu appears for supported files
- [ ] Data viewer opens and displays file information
- [ ] Variables and dimensions are shown correctly
- [ ] Plot generation works for variables of different dimensionality (1-D, 2-D, 3-D+)
- [ ] Error handling works for invalid files
- [ ] Large files are handled appropriately

#### Where outputs go: `artefacts/`

Everything a development script writes goes to `artefacts/` at the repository root (git-ignored, never packaged), whatever the current directory:

| Folder                                        | Written by                                                                                                                                                 |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `artefacts/sample-data/`                      | `python python/create_sample_data.py [--overwrite]` (seeded: the same files on every machine)                                                              |
| `artefacts/golden/`                           | `python/tools/golden_snapshots.py record` (paths written `<SAMPLES>/…`, `<REPO>/…`)                                                                        |
| `artefacts/non-regression-plots/v<ver>/`      | `python python/non_regression_test_plot.py`                                                                                                                |
| `artefacts/prototypes/<name>/`                | `scripts/prototypes/<name>.py`                                                                                                                             |
| `artefacts/screenshots/v<major.minor>/`       | `npm run screenshots`                                                                                                                                      |
| `artefacts/demo-video/`                       | `scripts/demo-video/record.mjs` (profile, footage) and `montage.py` (`scientific-data-viewer-demo.mp4`)                                                    |
| `artefacts/remote-tour/`, `artefacts/slides/` | `record.mjs --scenario scripts/demo-video/remote-tour.mjs` (screenshots), `scripts/slides/build.py` (slide decks)                                          |
| `artefacts/cockpit-tour/`                     | `record.mjs --scenario scripts/demo-video/cockpit-tour.mjs` (screenshots of the Cockpit)                                                                   |
| `artefacts/qa/`                               | the QA harnesses of `scripts/qa/` (`$SDV_QA_OUT`)                                                                                                          |
| `artefacts/paranoia/<date-time>/`, `latest`   | `./paranoia.sh` (its own QA outputs, package, logs and report)                                                                                             |
| `artefacts/vsix-releases/`                    | `npm run package`, `publish.sh`, and `scripts/release-vsix.sh <version>`, which rebuilds a release from its git tag (Open VSX download if the build fails) |

Deleting `artefacts/` loses nothing that cannot be made again: `./paranoia.sh` regenerates the sample data and rebuilds the old releases it needs; only the golden snapshots must be recorded again (`record` on a known-good commit). A new script that writes files puts them there too.

#### Viewer screenshots

Full technical note: [`SCREENSHOTS.md`](./SCREENSHOTS.md).

`npm run screenshots` saves full-page screenshots of the viewer to `artefacts/screenshots/v<major.minor>/<theme>/` (for example `artefacts/screenshots/v0.13/dark-modern/03-plots.png`), plus an `index.html` gallery. The folder is git-ignored. Run it after a UI change, or before a release to compare with the previous version's folder.

- **What is rendered**: the real page, made of the `HTMLGenerator` markup, the compiled webview bundle and `styles.css`. It is fed by the real Python backend: info and plots run through `python/get_data_info.py` with the extension's CLI arguments and default settings. The page is shown in the built-in VS Code themes (Dark Modern, Light Modern, High Contrast, High Contrast Light, and 2026 Dark / 2026 Light, the defaults of new profiles since VS Code 1.145).
- **Scenarios**: `overview`, `expanded` (every section open), `plots` (every data variable plotted), `plot-error` (out-of-range slice), `error-page` (unreadable file), `narrow` (420 px), `changed-controls` (settings of the whole file, outlined, their summaries and the plot layout line) and `plot-settings` (the settings of a variable: tabs, values of the file in grey). Files are numbered in this order, also when you run only some of them.
- **Data**: a small seeded NetCDF with groups, created by `scripts/screenshots/make_fixture.py` in `artefacts/screenshots/.fixture/`. It is the same for every version, so screenshots can be compared. `--file <path>` shows another file instead.
- **Requirements**: Node 22 (`nvm use`); a Python with xarray, netCDF4 and matplotlib (`--python`, `$SDV_PYTHON`, else `.venv`, else `python3`); Chrome, Chromium or Edge (`--chrome`, `$CHROME_PATH`, else Playwright's Chromium, else the usual install locations). No npm package is added: Chromium is driven over the DevTools protocol with Node's built-in WebSocket.

```bash
npm run screenshots                                   # compile, then all themes and scenarios
npm run screenshots -- --skip-compile --theme dark-modern --scenario plots
npm run screenshots -- --setting nestedAttributesView=false
npm run screenshots -- --scale 2 --width 1280         # sharper images for docs
```

The theme variables come from `scripts/screenshots/themes/*.json`. They were recorded from a real VS Code by `node scripts/screenshots/capture-themes.mjs`, which starts VS Code through `@vscode/test-electron` (like `npm test`, so it needs a display) and switches through the themes listed in `scripts/screenshots/themes.mjs`. Re-run it when VS Code changes its default themes, then commit the JSON files.

#### Demo video

Full note: [`scripts/demo-video/README.md`](../scripts/demo-video/README.md).

`scripts/demo-video/` films a new user's first minute in a real VS Code and edits it into `artefacts/demo-video/scientific-data-viewer-demo.mp4` (1920 × 1080, about 1 min 25 s). The minute covers Python set up from the Getting Started walkthrough (uv), a NetCDF file opened from the Explorer, its structure browsed, then plots made and tuned. VS Code runs offscreen (Ozone headless): no window opens and no display is needed. The packaged extension is installed in a fresh profile under `artefacts/demo-video/run/`, and `scenario.mjs` drives it over the DevTools protocol: mouse, keyboard, viewer webview. `montage.py` adds the title and end cards, cursor, clicks, shortcut key caps, captions and zooms, and speeds up the wait for uv.

```bash
node scripts/demo-video/record.mjs [--skip-setup]     # footage + cues -> artefacts/demo-video/recording/
uv run --no-project --with pillow --with imageio-ffmpeg python scripts/demo-video/montage.py [--sheet] [--gif]
```

`--skip-setup` uses the repository `.venv` and skips the Python chapter: use it while editing the storyboard. `./paranoia.sh --full-with-extras` makes the video from the release package (step `demo-video`, an extra: not run by `--full`).

#### Architecture diagrams

[`docs/architecture/`](./architecture/README.md) holds the architecture diagrams: processes and their boundaries, the webview protocol, the module graphs of the extension host, the webview bundle and the Python backend, the file-opening and plot sequences, the plot parameters and the plot layout decision (explained in [PLOTTING.md](./PLOTTING.md)), the interpreter choice and the uv environment lifecycle. They are generated, never edited by hand, and committed (`README.md` with `svg/*.svg` for GitHub, `architecture.html` to open in a browser). `docs/architecture/` is not packaged in the `.vsix`.

```bash
.venv/bin/python scripts/architecture/generate.py          # regenerate docs/architecture/ (needs Graphviz: apt install graphviz / brew install graphviz)
.venv/bin/python scripts/architecture/generate.py --check  # diagrams still match the code (no Graphviz needed)
```

Run `--check` after adding, moving or renaming a module, a message of the webview protocol, or a function named in a flow; regenerate and commit when it passes. The script needs only the standard library (Python 3.10+).

**A version bump regenerates them automatically.** The diagrams show the version of `package.json`, so the pre-commit hook `architecture-version` (on `package.json`) runs `generate.py --if-version-changed`: when that version differs from the one stamped in `docs/architecture/README.md`, it regenerates everything (Graphviz needed) and the commit stops on the modified files: `git add docs/architecture` and commit again. Otherwise it does nothing, without Graphviz, so the CI's `pre-commit --all-files` is unaffected. If pre-commit built the hook on a Python older than 3.10, the regeneration runs with `.venv`.

- **Computed from the code**: import edges (`src/**/*.ts`, `python/sdv_backend/**/*.py`), the protocol tables (`Requests` / `Events` in `MessageTypes.ts`), the version and editor / command counts (`package.json`), and the timeouts and Python version quoted in the figures (constants in `src/`).
- **Written by hand** in `scripts/architecture/`: the placement of host modules into layers (`graphs.HOST_LAYERS`) and the backend package descriptions (`graphs.PY_PACKAGES`); the two flowcharts (`graphs.py`); the process overview, the sequences and the pipelines (`figures.py`); the text (`content.py`). Each figure and section lists the symbols it names (`*_REFS`, `refs`).
- **What `--check` catches**: a module that is not placed in the diagrams (or a placed one that no longer exists), a named symbol missing from its file, a protocol message without a note in `content.py` (or the reverse). It cannot see a changed order of calls: when you change a flow, update its figure.
- **Styles**: `diagram.css` (colors as tokens, light and dark, embedded in each SVG) and `page.css` (layout of `architecture.html`). Layouts can differ slightly between Graphviz versions; the committed files were made with Graphviz 2.43.

#### QA harnesses

[`scripts/qa/`](../scripts/qa/README.md) holds the tools of the v0.13.0 QA campaign, to run again before a release (outputs in the git-ignored `artefacts/qa/`):

```bash
.venv/bin/python scripts/qa/fixtures/make_fixtures.py   # hostile / degenerate files -> artefacts/qa/fixtures/
scripts/qa/backend/make_baseline.sh v0.12.1             # baseline checkout for the differential tests
.venv/bin/python scripts/qa/backend/diff_info.py        # info: baseline vs working tree, same interpreter
.venv/bin/python scripts/qa/backend/diff_plot.py        # every variable plotted by both, images compared -> plots/plots.md
.venv/bin/python scripts/qa/backend/diff_scen.py        # ~100 plot-option scenarios (incl. the issue #117 gallery cases) -> scenarios/scenarios.md
node scripts/qa/webview/run-all.mjs                     # real page in headless Chromium, real input (Node 22)
env -u ELECTRON_RUN_AS_NODE node scripts/qa/e2e/runner.cjs all   # suites inside a real VS Code
env -u ELECTRON_RUN_AS_NODE node scripts/qa/e2e/walkthrough.cjs   # walkthrough: every path to a first plot, fresh VS Code
.venv/bin/python scripts/qa/remote/private_store.py     # local Zarr store behind a test token (credentials without an account)
.venv/bin/python scripts/qa/remote/live_credentials.py  # private stores, live, with ~/.config/sdv-dev/test-credentials.env (skipped without it)
```

The two plot comparisons write a Markdown report next to their images (old and new side by side, grouped by tag, with options, statuses, sizes and error messages); the README of the folder explains their logs and tags (§ Reading the results: `DIFF False` means the image sizes differ). The webview and e2e harnesses load the compiled `out/` (`npm run compile` first). See the README of the folder for what each scenario covers and the environment variables (`SDV_PYTHON`, `SDV_QA_OUT`, `CHROME_PATH`…).

#### Paranoia: every check before a release

`./paranoia.sh` runs all of the above in one go (release documents, pre-commit, clean build, package, tests, golden snapshots, QA harnesses against the last release, upgrade sandbox, screenshots) and writes a **publication readiness report**, `artefacts/paranoia/<date-time>/REPORT.md` (`artefacts/paranoia/latest` points at the last run). It publishes, tags and commits nothing: `./publish.sh` comes after.

```bash
./paranoia.sh --quick        # npm audit first (the CI fails on it), static checks, build, package, pytest, npm test (~5 min)
./paranoia.sh                # + golden snapshots, backend / webview vs the last release, CI status (~20 min)
./paranoia.sh --full         # + e2e suites on the packaged extension, migration from every release, failed rebuilds, screenshots (~45 min)
./paranoia.sh --full-with-extras   # + extras, which are not checks: the demo video (~50 min)
./paranoia.sh --list         # step ids; --only a,b / --skip a,b; --baseline v0.12.1; -v shows the output
```

- **Verdict**: `NOT READY` (a check failed), `NOT FULLY VERIFIED` (nothing failed, but steps were skipped or the profile is not `--full` / `--full-with-extras`), `READY AFTER REVIEW` (warnings: differences a human must judge, such as plots that look different from the last release), `READY`. Exit code 1 when a check failed.
- **Checks that exist only here**: what the users install, rather than the working tree. The `.vsix` is built in the run folder and audited (every runtime file present, every relative `require()` resolves, nothing leaked); its Python backend is run on sample files from outside the repository; the e2e suites and the upgrade sandbox use it. Also: the version is above the one on the Marketplace and Open VSX and its tag does not exist, the relative links of README / CHANGELOG / release documents resolve, and the uv environment changed since the last release (then the upgrade sandbox must pass). Commits missing from the commit list of the PR summary are listed in the `release` log for information only: that list always lags one commit behind.
- **Everything runs**: the sample data is regenerated (`--overwrite`), so the generators are tested and match the commit; the issue #117 gallery cases are compared with the last release in `qa-scen`; the architecture diagrams are regenerated with Graphviz and must equal the committed ones; the `.vsix` of each older release needed by the migration is rebuilt from its tag when `artefacts/vsix-releases/` does not have it. `capture-themes.mjs` (records VS Code theme colors to commit) and `publish.sh` are not checks and are not run.
- **Extras** (`--full-with-extras`): steps that are useful before a release but check nothing, today the demo video (`demo-video`, [§ Demo video](#demo-video)) and the slide decks (`slides`: the remote tour, `basemap_check.py --remote`, then `scripts/slides/build.py`). Other profiles list them as `EXTRA` (under _Not run_ in the report), and so does `--skip demo-video`; an extra left out never lowers the verdict, so `--full` can still say `READY`. `--only demo-video` runs it alone. Give a new extra the profile `full-with-extras` in `STEPS`.
- **Migration** (`--full`): `scripts/upgrade-sandbox.sh` plays an update from each older release to this one as a user would (settings of their own, a data file opened before and after) and checks that the uv environment is rebuilt or kept as `ENVIRONMENT_REVISION` and the requirements say, that the viewer shows the file with that environment, and that `settings.json` is unchanged. Two synthetic cases pin the counter down: the same release must keep the environment, the same release with its revision raised must rebuild it. See [`UPGRADE_TEST_PLAN.md`](./v0.13/UPGRADE_TEST_PLAN.md).
- **Golden snapshots without local ones**: with `artefacts/golden/` empty (a fresh clone, CI), the `golden` step records the snapshots with the backend of the last release, in the same checkout as the QA diffs (`qa-baseline`, which runs first; `--baseline <ref>` chooses the release for both) and checks HEAD against them, with the same interpreter. The snapshots of the run are in `<run>/golden/` (the output of the release); the diffs, cut after 60 lines per case, in `logs/golden.log`. An older backend rejects the options it does not know: when they are only defaults of the extension (`--netcdf-engine-order`), the case is recorded without them and compared (`FAIL … (recorded without …)` when it differs); when they are what the case tests (`--no-show-inherited-coordinates`, `--facetgrid-figsize`, …), it is `N/A` and does not count as failing. Plot images are compared by hash only: look at the `qa-plot` / `qa-scen` images to see how a plot changed.
- **On GitHub** ([`.github/workflows/paranoia.yml`](../.github/workflows/paranoia.yml)): the same script on an Ubuntu runner, so nothing opens on your screen. Start it with the **`paranoia`** label on a pull request (full profile, again on each push while the label is there), by hand from **Actions → Paranoia → Run workflow** (`quick`, `standard` or `full`; `gh workflow run paranoia.yml -f profile=full --ref <branch>`; only once the workflow is on the default branch), or let the Monday run on the default branch catch new releases of the uv environment's packages. The verdict and `REPORT.md` are on the run's summary page; logs, plot differences, screenshots and the `.vsix` are in its artifact (14 days). The runner gets the development packages from [`requirements-dev.txt`](../requirements-dev.txt) (pinned, so a run does not change when a package is released; the extension's uv environment stays unpinned, as for users), Chrome from the image (`CHROME_PATH`), Xvfb and Graphviz from apt. In CI the `ci` step passes (it is the CI), golden records with the last release tag, and the backend interpreter of the QA harnesses is `artefacts/backend-env`, which the `env` step builds like the extension builds its own environment (uv, Python 3.13, `ALL_REQUIREMENTS` + `ENVIRONMENT_CONSTRAINTS`, unpinned, no `kerchunk`) whenever there is no extension environment and no `SDV_PYTHON`; the `.venv` is for the tooling and the Kerchunk tests. The e2e suite S2 needs a backend without `kerchunk`: when the backend interpreter has it (for example installed in the extension's environment from the error page), the `qa-e2e` step builds or reuses `artefacts/backend-env` for that test (`SDV_NO_KERCHUNK_PYTHON`) and leaves the backend interpreter as it is. Not covered: Windows and macOS (the script is Linux only; `pr-validation.yml` runs `npm test` on Windows). A full run takes about an hour and a quarter.
- **The working tree is left as it was**: when pre-commit hooks reformat files that had no changes, the fixes are saved to `<run>/pre-commit.patch` and the files restored (`git apply` the patch to keep them). QA outputs (fixtures, baseline checkout, images) stay in the run folder; the baseline worktree is removed at the end.
- The helpers are in `scripts/paranoia/checks.py` (standard library only). To add a step: a `step_<id>` function in `paranoia.sh` that calls `fail` / `warn` / `skip` / `note`, and a line in `STEPS` with its time limit in seconds (about 4x its usual duration, 5 min at least): a step that reaches it is stopped (its processes are terminated) and fails, so a hung VS Code cannot block the run. The upgrade sandbox also limits its VS Code CLI calls (60 s), its waits for a log line (600 s) and each of its runs (900 s).
- **eccodes variables**: `logs/env.log` lists the `ECCODES_*` variables of the shell. When the backend is the extension's own environment (or `artefacts/backend-env`), the run drops `ECCODES_DEFINITION_PATH`, as the extension does for its own environment: definitions of another eccodes version make every GRIB message unreadable.
- **Sleep**: the script re-runs itself under `systemd-inhibit --what=idle:sleep` when a logind lock can be taken (`PARANOIA_SLEEP_INHIBITED` marks the inner run), so a desktop does not suspend mid-run: a suspended machine freezes the step, and mocha, which times tests with the wall clock, fails it on resume. Without `systemd-inhibit` (or without a session that may take the lock, as in CI) it runs as is; `logs/env.log` says which.

### 3. Debugging

#### VSCode Debugging

1. **Set breakpoints** in TypeScript files
2. **Press F5** to launch Extension Development Host
3. **Use debug console** to inspect variables
4. **Step through code** using debug controls

#### Python Script Debugging

1. **Log to stderr** in the backend (`python/sdv_backend/`); stdout is reserved for the JSON result
2. **Check VSCode Output panel** for Python output
3. **Use Python debugger** if needed

#### Common Debug Scenarios

- **Python not found**: Check Python path configuration
- **Package missing**: Verify Python package installation
- **File not loading**: Check file permissions and format
- **Plot not generating**: Verify matplotlib installation

## Code Style Guidelines

### TypeScript

- Use **camelCase** for variables and functions
- Use **PascalCase** for classes and interfaces
- Add **JSDoc comments** for public functions
- Use **strict typing** - avoid `any` when possible
- Keep functions **small and focused**

### Python Scripts

- Use **snake_case** for variables and functions
- Add **docstrings** for functions
- Handle **exceptions** gracefully
- Use **type hints** when possible

### File Organization

- **One class per file**
- **Related functionality grouped together**
- **Clear separation of concerns**
- **Consistent naming conventions**

## Testing Strategy

### Unit Tests

- **Test individual functions** in isolation
- **Mock external dependencies** (Python, file system)
- **Test error conditions** and edge cases
- **Aim for high coverage** (>80%)

### Integration Tests

- **Test Python integration** with real Python environment
- **Test file processing** with sample data files
- **Test webview communication** between extension and frontend
- **Test configuration** and settings

### End-to-End Tests

- `scripts/qa/e2e/` (real VS Code) and `scripts/qa/webview/` (real page, real input): see [QA harnesses](#qa-harnesses)
- **Test complete user workflows**
- **Test with various file types and sizes**
- **Test error handling** and recovery
- **Test performance** with large files

## Performance Considerations

### Large File Handling

- **Implement data slicing** for large datasets
- **Use lazy loading** where possible
- **Add progress indicators** for long operations
- **Set configurable file size limits**

### Memory Management

- **Close datasets** after processing
- **Limit data loaded** into memory
- **Use streaming** for very large files
- **Implement garbage collection** strategies

### Python Performance

- **Optimize Python scripts** for speed
- **Use efficient data structures**
- **Minimize data copying**
- **Use parallel processing** when appropriate

## Error Handling

### Extension Errors

- **Catch and log** all errors
- **Provide user-friendly** error messages
- **Implement graceful degradation**
- **Add retry mechanisms** where appropriate

### Python Errors

- **Handle Python script failures**
- **Parse error messages** from Python
- **Provide helpful error context**
- **Suggest solutions** when possible

### File Errors

- **Validate file formats** before processing
- **Handle corrupted files** gracefully
- **Check file permissions**
- **Provide clear error messages**

## Configuration Management

### Settings

- **Use VSCode configuration API**
- **Provide sensible defaults**
- **Validate configuration values**
- **Update settings** when needed

### Python Environment

- **Detect Python installations** automatically
- **Validate Python packages**
- **Handle environment changes**
- **Provide configuration options**

## Documentation

### Code Documentation

- **JSDoc comments** for TypeScript functions
- **Python docstrings** for Python functions
- **README files** for major components
- **Inline comments** for complex logic

### User Documentation

- **README.md** with installation and usage instructions
- **CHANGELOG.md** with version history
- **CONTRIBUTING.md** with contribution guidelines
- **API documentation** for extension API

## Release Process

### Pre-Release

1. **Update version** in package.json
2. Run `npm install`
3. **Update CHANGELOG.md** with new features
4. **Run full test suite**
5. **Test with sample data files**
6. **Update documentation**

### Release

1. **Package extension**: `npm run package`
2. **Test .vsix file** locally
3. **Publish to marketplace**: `npm run publish` and `npm run openvsx-publish`
4. **Create GitHub release**
5. **Update documentation**

### Post-Release

1. **Monitor for issues**
2. **Respond to user feedback**
3. **Plan next release**
4. **Update roadmap**

## Troubleshooting

### Common Issues

#### Extension Not Loading

- Check VSCode version compatibility
- Verify TypeScript compilation
- Check for syntax errors
- Review extension logs

#### Python Integration Issues

- Verify Python installation
- Check package installation
- Validate Python path
- Test Python scripts manually

#### Data Loading Problems

- Check file format support
- Verify file permissions
- Test with sample files
- Review error messages

#### Performance Issues

- Check file size limits
- Monitor memory usage
- Optimize Python scripts
- Consider data slicing

### Getting Help

- **Check logs** in VSCode Output panel
- **Review error messages** carefully
- **Test with sample data** files
- **Search existing issues** on GitHub
- **Create new issue** with detailed information

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md) for detailed contribution guidelines.

### Quick Start

1. Fork the repository
2. Create feature branch
3. Make changes
4. Add tests
5. Submit pull request

## Resources

### VSCode Extension Development

- [VSCode Extension API](https://code.visualstudio.com/api)
- [Extension Samples](https://github.com/Microsoft/vscode-extension-samples)
- [Extension Guidelines](https://code.visualstudio.com/api/extension-guides/overview)

### Scientific Data Processing

- [xarray Documentation](https://xarray.pydata.org/)
- [NetCDF Documentation](https://www.unidata.ucar.edu/software/netcdf/)
- [Zarr Documentation](https://zarr.readthedocs.io/)

### Python Integration

- [Node.js Child Process](https://nodejs.org/api/child_process.html)
- [Python subprocess](https://docs.python.org/3/library/subprocess.html)
