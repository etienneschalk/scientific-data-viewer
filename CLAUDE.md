# CLAUDE.md

VSCode extension (`eschalk0.scientific-data-viewer`) for inspecting scientific data files (NetCDF, CDF, HDF5, Zarr incl. zipped, GRIB, GeoTIFF/COG, JPEG-2000, Kerchunk). A TypeScript frontend shells out to Python scripts that use xarray to extract metadata and render plots.

**Knowledge base: [`docs/agents/README.md`](docs/agents/README.md)** — codebase map, protocols (messages, CLI flags, JSON), host / webview / backend internals, invariants, tooling traps, test inventory, pitfalls, history and open threads. Read the pages for your task before non-trivial work; update them in the same commit when a change makes them stale (table in its § Keeping this knowledge base true). Docs for humans: `docs/user/`, `docs/developer/` (hub `docs/README.md`).

## Commands

**Always run `source ~/.nvm/nvm.sh && nvm use` (Node 22, from `.nvmrc`) in the same shell command before any Node-related command** (`npm`, `npx`, `node`, `pre-commit`, `git commit` — its hooks run prettier / eslint). The system Node can be too old (e.g. v10): commands then fail with errors like `prettier requires at least version 14 of Node` or `Module.createRequire is not a function`.

```bash
npm install                 # deps (Node >= 22)
npm run compile             # esbuild webview bundle (out/webview/webview.js) + tsc -> out/ (entry: out/src/extension.js)
npm run watch               # incremental webview bundle + tsc
npm run typecheck           # tsc --noEmit for the extension host and the webview
npm run lint                # eslint --fix on src/
npm test                    # VSCode integration tests (mocha via @vscode/test-electron, out/test/runTest.js); needs a display (CI uses Xvfb)
npm run package             # build .vsix with vsce -> artefacts/vsix-releases/
pytest python/tests         # Python-side tests (need xarray etc. installed)
python python/tools/golden_snapshots.py check   # backend JSON vs snapshots in artefacts/golden/ (record first)
pre-commit run --all-files  # prettier, eslint, tsc --noEmit, ruff, ruff-format, detect-secrets...
npm run screenshots         # full-page viewer screenshots -> artefacts/screenshots/v<major.minor>/<theme>/ (scripts/screenshots/, docs/SCREENSHOTS.md)
node scripts/demo-video/record.mjs [--skip-setup]   # demo video footage: fresh VS Code offscreen (no display), uv set up, plots (scripts/demo-video/README.md)
uv run --no-project --with pillow --with imageio-ffmpeg python scripts/demo-video/montage.py   # edit it -> artefacts/demo-video/scientific-data-viewer-demo.mp4
python python/create_sample_data.py [--overwrite]   # create artefacts/sample-data/ (generators in python/sample_data/)
python python/create_sample_data.py --bundled-sample [--check]   # rewrite / check the shipped media/samples/sample_climate.nc (walkthrough sample)
python python/non_regression_test_plot.py   # plot gallery -> artefacts/non-regression-plots/v<version>/
.venv/bin/python scripts/prototypes/cf_flags.py   # exploration behind a proposal -> artefacts/prototypes/<name>/
scripts/release-vsix.sh 0.12.1      # rebuild an old release's .vsix from its tag -> artefacts/vsix-releases/
python scripts/generate_readme.py --no-timestamp   # regenerate README.md (Node 22 for its prettier pass; paranoia `readme` fails on a timestamp)
.venv/bin/python scripts/architecture/generate.py [--check]   # regenerate docs/architecture/ diagrams (Graphviz) / check they match the code
.venv/bin/python scripts/qa/fixtures/make_fixtures.py   # QA: hostile files -> artefacts/qa/fixtures (scripts/qa/README.md)
.venv/bin/python scripts/qa/backend/diff_info.py        # QA: backend vs baseline checkout (make_baseline.sh <ref>); also diff_plot.py, diff_scen.py
node scripts/qa/webview/run-all.mjs                     # QA: real webview in headless Chromium, real backend
env -u ELECTRON_RUN_AS_NODE node scripts/qa/e2e/runner.cjs all   # QA: suites in a real VS Code
env -u ELECTRON_RUN_AS_NODE node scripts/qa/e2e/walkthrough.cjs   # QA: Getting Started walkthrough, every path to a first plot in a fresh VS Code (uv, network)
./publish.sh [--dry-run] [--pre-release]   # from main: checks, build, tests, release date, package, tag, both marketplaces (docs/PUBLISHING.md)
./paranoia.sh [--quick|--full|--full-with-extras]   # all of the above + package audit -> artefacts/paranoia/latest/REPORT.md (readiness verdict); extras (demo video) are not checks
# On GitHub: label a PR `paranoia`, or Actions > Paranoia > Run workflow (.github/workflows/paranoia.yml)
.venv/bin/pip install -r requirements-dev.txt   # development Python packages (pinned; used by the CI paranoia run)
```

## Architecture

- `src/extension.ts` — activation, command registration.
- `src/ScientificDataEditorProvider.ts` — custom editor for supported file types; `src/DataViewerPanel.ts` — webview panel lifecycle.
- `src/panel/` — `UIController` (per-panel logic, answers webview requests); `communication/MessageTypes` (protocol: `Requests` / `Events` maps) + `MessageBus` (host side: `handle` / `emit`); `HTMLGenerator` (page skeleton with CSP), `WebviewAssets`, `ThemeManager`.
- `src/panel/webview/` — webview front-end in TypeScript (own `tsconfig.json`, DOM types), bundled by `scripts/build-webview.mjs` (esbuild) into `out/webview/webview.js`; `plotParams.ts` is the single table of plot controls; `plotSettings.ts` keeps the plot settings of each level (variable → group → parent groups → whole file `/`; the nearest level that sets a value wins) as control text, so `plotEditor.ts` builds the settings editor only when a Settings button is clicked (one at a time) and fills the summaries; `changedFields.ts` outlines the fields set at the level shown; `styles.css` uses only `--vscode-*` theme colors. `src/shared/ids.ts` (`joinId`) is shared with the outline; `src/shared/icons.ts` (inline SVG line icons, no emoji in the UI) with `HTMLGenerator`.
- `src/python/` — `PythonManager` (interpreter selection via the official Python extension API, subprocess execution/abort), `ExtensionVirtualEnvironmentManager` (extension-owned uv/venv; reused across sessions, deleted and rebuilt when `ENVIRONMENT_REVISION` increases), `DataProcessor` (builds CLI args and runs the scripts in `python/`; created in `extension.ts` and passed to `DataViewerPanel`).
- `src/outline/` — document outline (headers) for the viewer.
- `src/onboarding/` — Getting Started walkthrough (`contributes.walkthroughs`, step media in `media/walkthrough/`): `sampleFile` (copies `media/samples/sample_climate.nc` to `globalStorageUri`, opens it in `netcdfEditor`), `walkthrough` (select interpreter, open the walkthrough).
- `src/common/` — config access, Logger, ErrorBoundary, `runProcess` (spawn without a shell — never use `shell: true`), PerformanceTimer, Healthcheck.
- `python/sdv_backend/` — the Python backend package: `cli` (argparse → `InfoOptions`/`PlotOptions`), `results` (JSON contract), `environment/` (packages, engines), `formats/` (detection), `opening` (`OpenedData`, engine and `decode_times` fallbacks, `OpenReport` = Troubleshooting > How this file was opened), `decoding` (decoders / `backend_kwargs` per engine with their source; allowlist of the user setting `engineBackendKwargs`, machine-scoped and read from user settings only — never widen it to keys that write, reach the network or take credentials), `info/` (`get_file_info`), `plotting/` (`create_plot`: selection, `layout.resolve_layout` — user choices kept, the rest automatic, see `docs/PLOTTING.md` —, `draw`, `colormaps` (`seaborn:` names, seaborn optional and imported lazily), `norm` (log scale), render). Dependencies flow `cli → info/plotting → opening → formats → environment`.
- `python/get_data_info.py` — thin entry point the extension spawns (= `python -m sdv_backend`); prints one JSON line consumed by `DataProcessor`.
- `python/tests/` — pytest tests for the Python backend.
- `test/suite/` — TS mocha tests mirroring `src/` layout.

## Conventions / gotchas

- **README.md is auto-generated** from `package.json` + `docs/documentation.json` — edit those and run `scripts/generate_readme.py --no-timestamp`, never README.md directly.
- **`docs/architecture/` is generated** by `scripts/architecture/generate.py` — never edit it by hand. After adding / moving / renaming a module, a webview protocol message or a function named in a flow, run `generate.py --check`, fix what it reports in `scripts/architecture/` (layers, refs, notes, flows), then regenerate and commit (see `docs/DEVELOPMENT.md` § Architecture diagrams).
- New settings/commands go in `package.json` `contributes` and are read through `src/common/config.ts`.
- **The `.vsix` holds the strict minimum**: `.vscodeignore` excludes everything (`**`) and names each runtime file (`package.json`, README, LICENSE, three icons, `out/src/**/*.js` without source maps, `out/webview/webview.js`, `src/panel/webview/styles.css`, `python/get_data_info.py`, `check_package_availability.py`, `sdv_backend/**/*.py`, walkthrough media `media/walkthrough/*.md`, sample `media/samples/sample_climate.nc`). A new file read at runtime must be added there, else the `.vsix` breaks while F5 still works; anything else is never packaged. `vscode:prepublish` deletes `out/` before compiling, so compiled files of deleted sources cannot ship. vsce applies `!` patterns whatever their order. Check with `npx vsce ls` (86 files).
- Python code: ruff (config in `pyproject.toml`), double quotes. Develop with Python 3.13 (`.venv`, uv env), but the backend must keep running on **Python 3.10+ with xarray ≥ 2024.10** (users' own interpreters: ruff `target-version = "py310"`, gates in `get_data_info.py` / `check_package_availability.py`, `MIN_XARRAY_VERSION` in `sdv_backend/_bootstrap.py`); `xarray>=2026.4.0` (`ALL_REQUIREMENTS`) is only for the extension's own environment.
- Releases: bump `package.json` version (its commit regenerates `docs/architecture/`, stamped with the version: pre-commit hook `architecture-version`; add the files and commit again), update `CHANGELOG.md` (heading `## [<ver>] - UNRELEASED`: `publish.sh` writes the date of publishing, the links to that section and README.md, and commits them; never write a date by hand), add `docs/RELEASE_NOTES_<ver>.md` (stays in `docs/`: `publish.sh` and the README generator read it there; see `docs/PUBLISHING.md`, `publish.sh`). Merge the release branch into `main` before publishing: `publish.sh` runs from `main` with a clean tree, builds and tests, then tags `v<ver>` and publishes the same `.vsix` to both marketplaces (`--dry-run` first). Global Azure DevOps PATs are being retired (Marketplace login: `docs/PUBLISHING.md` § Marketplace authentication). Run `scripts/upgrade-sandbox.sh` before releasing a change to the uv environment. `./paranoia.sh --full` runs every automated check (upgrade sandbox included) and writes the readiness report; add a step there when you add a check script.
- **Python requirements of the uv env** live in `ALL_REQUIREMENTS` (`src/python/ExtensionVirtualEnvironmentManager.ts`); pins on indirect dependencies that are not imported (e.g. `eccodeslib<2.48`, exit crash with pyproj) go in `ENVIRONMENT_CONSTRAINTS`. When a release needs existing envs changed, bump `ENVIRONMENT_REVISION` there: users with `useExtensionOwnEnvironment` get their env deleted and rebuilt once at next start (state in `sdv-environment.json` in the env folder; the old env is kept in `python-environment.previous` and restored if the rebuild fails). Python-extension / override interpreters are never rebuilt or deleted (only an **Install** click installs into them).
- **Document every finished task (traceability)**: before ending a task, update the docs of the release in progress — `CHANGELOG.md` (Keep a Changelog sections; bold title + explanation + nested **Files** / **Tests** bullets), `docs/RELEASE_NOTES_<ver>.md` (TL;DR, rationale, upgrade notes, numbered manual verification steps, known limitations, summary table) and `docs/v<major.minor>/PR_SUMMARY_<ver>.md` (tables, testing commands, commit list as subjects only — no hashes, they change on rebase; with the other working docs of the release: `GETTING_STARTED.md` hub, manual / upgrade test plans) — plus any developer doc whose instructions the change makes stale (`docs/DEVELOPMENT.md`, this file). Leave the planning docs of `docs/v0.13/` (`README`, `TO_IMPLEMENT`, `TO_REMOVE`, `OUT_OF_SCOPE`, `PHASES`) and past release entries as historical records.
- **Every commit adds its own subject to the commit list** of `docs/v<major.minor>/PR_SUMMARY_<ver>.md` (§ Commits, numbered, oldest → newest), in the same commit: the list holds subjects only, so a commit can name itself and the list never lags. Write the subject exactly as in `git commit -m` (prettier may escape `*` / `_`; `paranoia.sh` unescapes them and warns about missing subjects).
- **Every output of a development script goes to `artefacts/`** (git-ignored): sample data, golden snapshots, non-regression plots, screenshots, QA and paranoia runs, `.vsix` packages (`artefacts/vsix-releases/`; `scripts/release-vsix.sh <version>` rebuilds an old release from its tag). Never write to the repository root; a new script follows the same rule and gets a `paranoia.sh` step. One exception: `create_sample_data.py --bundled-sample` rewrites the committed, shipped `media/samples/sample_climate.nc` (pytest checks it matches its generator, `sample_data/onboarding.py`).
- Format with `pre-commit run --files <paths>` (pinned ruff/prettier), not tools from PATH; prettier needs Node 22 (`nvm use`).
- **Maintained docs** (`docs/README.md`, `docs/user/`, `docs/developer/`, `docs/agents/`): plain GitHub Markdown, no build. `python scripts/paranoia/checks.py docs` (paranoia step `docs`) fails on a broken relative link, anchor or repository path in backticks: after moving or renaming a file, fix the pages it lists; write paths that no longer exist without backticks.
- More docs: `docs/DEVELOPMENT.md`, `docs/PLOTTING.md`, `CONTRIBUTING.md`.
