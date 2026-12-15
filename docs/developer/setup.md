# Development setup

This tutorial takes a new contributor from a fresh clone to a debugging session (F5) and a first passing run of both test suites. Follow it once, in order; each step says what you should see.

The commands are written for Linux and macOS. The CI also builds and tests on Windows, but `paranoia.sh` and the QA harnesses are written for Linux.

## What you need

| Tool     | Version                                       | Used for                                                       |
| -------- | --------------------------------------------- | -------------------------------------------------------------- |
| git      | any recent                                    | clone, hooks, worktrees                                        |
| VS Code  | recent stable (the extension needs `^1.74.0`) | F5 debugging                                                   |
| nvm      | any                                           | installs the Node of `.nvmrc`                                  |
| Node     | 22 (`.nvmrc`; `engines.node` is `>=22.0.0`)   | build, tests, prettier, eslint                                 |
| Python   | 3.13                                          | the development environment `.venv`                            |
| uv       | optional                                      | QA harnesses, walkthrough and demo video, `paranoia.sh --full` |
| Graphviz | optional (`dot`)                              | regenerating `docs/architecture/`                              |

Python 3.13 is only for development. The backend you change must still run on Python 3.10+ with xarray 2024.10 or newer, because users run it with their own interpreters (see [conventions](conventions.md)).

## 1. Clone the repository

```bash
git clone https://github.com/etienneschalk/scientific-data-viewer.git
cd scientific-data-viewer
```

Expected: a folder with `package.json`, `src/`, `python/`, `test/`. Every command below runs from this folder.

## 2. Install Node 22

```bash
source ~/.nvm/nvm.sh
nvm install        # reads .nvmrc: 22
nvm use
nvm alias default 22
node -v
```

Expected: `node -v` prints `v22.` followed by a minor version.

Run `source ~/.nvm/nvm.sh && nvm use` in every new shell before any `npm`, `npx`, `node`, `pre-commit` or `git commit` command (the commit hooks run prettier and eslint). With an older system Node, the commands fail with errors such as `prettier requires at least version 14 of Node` or `Module.createRequire is not a function`.

The `nvm alias default 22` line is for F5: the `compile` task of `.vscode/tasks.json` runs in an interactive bash (`bash -ic`), which loads `~/.bashrc` and so nvm's default Node, not the one of `.nvmrc`.

## 3. Install the npm packages

```bash
npm ci
```

Expected: a `node_modules/` folder and no error. `npm ci` installs the exact versions of `package-lock.json`, as the CI does. The extension has no runtime npm dependency: everything in `devDependencies` is for building, linting, testing and packaging.

## 4. Create the Python development environment

```bash
python3.13 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python --version
```

Expected: `Python 3.13.x`. `requirements-dev.txt` pins every package (xarray, the engines, matplotlib, seaborn, `fsspec`, `aiohttp` and `obstore` for remote stores, pytest, pre-commit...) so that a run gives the same result on every machine. Without `aiohttp`, pytest skips the whole `python/tests/test_remote.py`. `paranoia.sh`, `publish.sh` and the CI use the same file. This `.venv` is the environment of the development tools; it is not the environment the extension creates for its users (that one is unpinned, see [Python environments](python-environments.md)).

`setup.sh` at the repository root runs steps 3, 4, 6, 7, 9 and 10 in one go (with `npm install`), plus the plot gallery of `python/non_regression_test_plot.py`. It stops at the first failing command, except pytest and the gallery. Following the steps by hand once shows you what each one does.

## 5. Install the commit hooks

```bash
.venv/bin/pre-commit install
```

Expected: `pre-commit installed at .git/hooks/pre-commit`. From now on, `git commit` runs prettier, eslint, the TypeScript type check, ruff, ruff-format, file checks and detect-secrets on the staged files (`.pre-commit-config.yaml`). On its first run, pre-commit downloads the pinned tools into `~/.cache/pre-commit`.

Format files through pre-commit (`pre-commit run --files <paths>`), never with a `ruff` or `prettier` found on your PATH: their versions differ from the pinned ones and format differently.

## 6. Build

```bash
npm run compile
```

Expected: esbuild prints the size of `out/webview/webview.js`, then `tsc` finishes without output. Check that `out/src/extension.js`, `out/webview/webview.js` and `out/test/runTest.js` exist.

`npm run compile` runs three things: `scripts/build-webview.mjs` (esbuild bundles `src/panel/webview/main.ts` into `out/webview/webview.js`), `tsc -p ./` (extension host and tests into `out/`), and `tsc -p src/panel/webview` (type check of the webview, no output). During development, `npm run watch` rebuilds the bundle and runs `tsc -watch` on each change.

## 7. Create the sample data

```bash
.venv/bin/python python/create_sample_data.py
```

Expected: `artefacts/sample-data/` holds files such as `sample_data.nc`, `sample_data.h5`, `sample_zarr_v3_sharded.zarr`, `sample_data.grib`, `sample_data.tif`, `sample_cf_flags.nc` and some deliberately broken files (`broken_file.nc`...). The data is seeded: every machine gets the same values. Existing files are kept; `--overwrite` regenerates them.

`artefacts/` is git-ignored. Every development script writes its outputs there, never at the repository root.

## 8. Run the extension with F5

1. Open the repository folder in VS Code (`code .`).
2. Open **Run and Debug** and choose the launch configuration **Run Extension** (`.vscode/launch.json`), then press F5.
3. The task `compile` runs first, then a second window opens, titled **[Extension Development Host]**. It runs the extension from `out/`.
4. In that window, open the command palette and run **Preferences: Open User Settings (JSON)**. Add the path of the development environment, written in full:

   ```json
   "scientificDataViewer.python.overridePythonInterpreter": "/path/to/scientific-data-viewer/.venv/bin/python"
   ```

   This setting is machine-scoped and read from user settings only. It also applies to your normal VS Code window: remove it when you stop developing. The other ways to give the extension a Python (its own uv environment, the Python extension) are described in [Python environments](python-environments.md).

5. Open `artefacts/sample-data/sample_data.nc` (**File > Open File...**).

Expected: the file opens in the viewer (not as text), shows File Information, dimensions and variables. Open a variable, then click **Create Plot** in its Plot section: a plot image appears.

To debug, set breakpoints in `src/**/*.ts` before F5: they are hit in the first window. Logs: run **Scientific Data Viewer: Show Extension Logs** in the development window. The webview runs in its own browser context: run **Developer: Open Webview Developer Tools** to see its console. After a change, stop the session and press F5 again (the `compile` task rebuilds), or keep `npm run watch` running and use **Developer: Reload Window** in the development window.

## 9. Run the Python tests

```bash
.venv/bin/python -m pytest python/tests
```

Expected: about 440 tests pass (448 collected at version 0.15.0). A few tests are skipped when an optional package is missing; with `requirements-dev.txt` nothing should be skipped for that reason. The pytest configuration is in `python/pyproject.toml` (`testpaths`, `pythonpath`), which is why the command works from the repository root. These tests do not need `artefacts/sample-data/`: they write their own files in temporary folders.

## 10. Run the extension tests

```bash
source ~/.nvm/nvm.sh && nvm use
npm run compile
env -u ELECTRON_RUN_AS_NODE npm test
```

Expected: a VS Code window opens and closes by itself, and the terminal ends with about 400 passing tests (409 recorded for version 0.15.0) and no failing one. The first run downloads VS Code into `.vscode-test/` (git-ignored); a run takes about 1 minute after that.

Three things to know:

- `npm test` does not compile: it runs `out/test/runTest.js` as it is. Run `npm run compile` after every change, or the tests run old code (the jsdom tests of the webview also load the compiled `out/webview/webview.js`).
- The integrated terminal of VS Code exports `ELECTRON_RUN_AS_NODE=1`. Without `env -u ELECTRON_RUN_AS_NODE`, the test VS Code starts as plain Node and the run stops at once with `bad option: --disable-extensions` and exit code 9.
- The tests need a display. On a machine without one, run them under Xvfb (`xvfb-run -a npm test`), as the CI does.

You can also start these tests from VS Code: launch configuration **Extension Tests**, which compiles first and lets you debug a test.

## 11. Before your first commit

Read [testing](testing.md) for the test layers and which ones to run before a commit, a pull request and a release, and [conventions](conventions.md) for the commit rules (changelog and PR summary updates, `artefacts/`, generated files).

## Working in a git worktree

Some contributors (and coding agents) work in a git worktree, for example `.claude/worktrees/<name>`. Four differences from a normal clone:

- A worktree has no `node_modules/` of its own. Node finds the main checkout's packages by walking up the parent folders, so `npm run compile` and `npm test` work. Scripts that load a package by an explicit path under `<repo>/node_modules` do not: `scripts/qa/e2e/runner.cjs`, `scripts/qa/e2e/suite/index.cjs` and `scripts/demo-video/lib/vscode.mjs`.
- `vsce package` fails its `npm list` check (`ELSPROBLEMS`): use `npx vsce package --no-dependencies --out <file>`.
- The test runner downloads VS Code into the worktree's `.vscode-test/`. Link the main checkout's folder instead, and delete the link after the run: `.gitignore` has `.vscode-test/`, which matches a folder, not a link.
- Links shown to the VS Code window of the main checkout must start with `.claude/worktrees/<name>/`.

The exact commands are in [tooling for agents](../agents/tooling.md).
