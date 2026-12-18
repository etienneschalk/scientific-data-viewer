# Python environments

How the extension chooses the Python interpreter that runs the backend, how it builds and upgrades its own uv environment, and how to test a change to that environment. For contributors; the user-side view is in [the user guide](../user/python-environment.md).

## Overview

Two classes in `src/python/` own this:

- `PythonManager` picks one interpreter per VS Code window, checks that it can run the backend, runs the Python scripts and stops them;
- `ExtensionVirtualEnvironmentManager` creates, upgrades, repairs and deletes the extension's own environment, built with uv. `ExtensionVirtualEnvironmentManagerUI` puts its actions in front of the user.

`PythonManager` is created in `activate` (`src/extension.ts`) with the environment manager, and passed to `DataProcessor`, which builds the command lines of the backend (see [Python backend](python-backend.md)).

## How the interpreter is chosen

`PythonManager.selectInterpreter` tries four sources and keeps the first one that gives an interpreter. The source is recorded as an `EnvironmentSource` (`src/types.ts`).

| Order | Source (`EnvironmentSource`) | Condition                                                      | How the path is found                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `override`                   | `scientificDataViewer.python.overridePythonInterpreter` is set | The setting, read from the user settings only (`getOverridePythonInterpreter` reads `globalValue`; the setting is also `"scope": "machine"`). A cloned repository cannot choose the program the extension runs.                                                                          |
| 2     | `own-uv-env`                 | `scientificDataViewer.python.useExtensionOwnEnvironment` is on | `prepareOwnEnvironment`: reuse the existing environment (rebuilt first if this version requires it), else create it. When that fails, the reason is kept in `ownEnvironmentIssue` and the next source is tried.                                                                          |
| 3     | `python-extension`           | The Python extension (`ms-python.python`) gives an interpreter | `getPythonInterpreterFromPythonExtension` (`officialPythonExtensionApiUtils.ts`): the API's `environments.getActiveEnvironmentPath()`, resolved to an executable with `resolveEnvironment` (a conda path can be a folder). Without the API: the `python.defaultInterpreterPath` setting. |
| 4     | `system`                     | One of the common commands answers `--version`                 | `python3`, `python`, `/usr/bin/python3`, `/usr/local/bin/python3`. On Windows `python`, `python3`, `py`, then `C:\Python313\python.exe` down to `C:\Python39\python.exe` (`python` first to avoid the Microsoft Store stub).                                                             |

![Choosing the Python interpreter](../architecture/svg/interpreter.svg)

The diagram (generated, see [docs/architecture](../architecture/README.md#9-choosing-the-python-interpreter)) shows the same decision with its failure paths.

Then `corePackagesIssue` runs `python/check_package_availability.py` in that interpreter with every package name of `CORE_PACKAGES`, `PLOT_PACKAGES` and `EXTENDED_PACKAGES` (60 s timeout). The interpreter is ready when every core package is found; today `CORE_PACKAGES` is `['xarray']`. Otherwise `notReadyReason` says why ("missing core packages in ...", or "the interpreter ... could not be used: ..." when the script fails or the interpreter is older than Python 3.10). The `DataProcessor` methods refuse to run with "Python environment not ready: <reason>". The context key `CONTEXT_PYTHON_READY` follows `PythonManager.ready`.

When `useExtensionOwnEnvironment` is on but another interpreter is used, `reportOwnEnvironmentNotUsed` (`src/extension.ts`) tells the user why, at startup and when the setting is turned on: the override takes precedence, uv is not installed (with a link to the uv installation page), or the environment could not be set up.

### When the choice runs again

`refreshPython` (`src/extension.ts`) calls `PythonManager.forceInitialize`, updates the status bar and reloads the panels that showed an error. It runs:

- at activation;
- when `overridePythonInterpreter` or `useExtensionOwnEnvironment` changes;
- when `python.condaPath`, `python.venvPath`, `python.terminal.activateEnvironment` or `python.terminal.activateEnvInCurrentTerminal` changes;
- when workspace folders are added or removed;
- when the Python extension reports another active interpreter (`onDidChangeActiveEnvironmentPath`);
- when the Python extension is installed, enabled, disabled or removed while VS Code runs (`followPythonExtensionInterpreter` watches `vscode.extensions.onDidChange`);
- from the commands "Refresh Python Environment" and "Install Python Packages", and after the Manage actions.

`forceInitialize` is single-flight. A call made while a run is in flight queues one more run after it (several calls share that one run), and only the latest run commits its result: a slow, outdated run never overwrites a newer one. Panels wait for the run in flight (`waitForInitialization`) before they spawn the backend, so a file opened at startup does not race the interpreter choice.

## Running a script

`PythonManager.executePythonFile` runs a script with the chosen interpreter through `runProcess` (`src/common/runProcess.ts`):

- no shell (`shell: false`): every argument reaches Python unchanged, so there is no quoting and no injection;
- stdin ignored, stdout and stderr collected as UTF-8 streams;
- the working directory is not set: it is the extension host's, never the data file's folder;
- every run is tracked in `_activeProcesses` with an `AbortController`, under its operation id (plots) or an internal id, so `abortProcess` stops one plot and `abortAllProcesses` (called by `deactivate`) stops everything;
- stopping means SIGTERM, then SIGKILL after 1 s (`KILL_GRACE_MS`).

| Run                                           | Timeout                                                                                                |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `info`                                        | 5 min (`DATA_INFO_TIMEOUT_MS` in `DataProcessor.ts`), no setting                                       |
| `plot`                                        | `scientificDataViewer.plotTimeoutMs`, default 20000 ms, read as 1000 to 600000 ms (`getPlotTimeoutMs`) |
| package check                                 | 60 s (`PACKAGE_CHECK_TIMEOUT_MS`)                                                                      |
| `python --version`, `python -m pip --version` | 15 s (`PROBE_TIMEOUT_MS`)                                                                              |

The output is turned into a value or an Error by `parseScriptResult`; the JSON contract is described in [Python backend](python-backend.md#the-results-json-contract).

### Environment variables given to the scripts

`pythonScriptEnvironment` builds the environment of every backend run:

- the extension host's whole environment, so a variable set in the shell or session that started VS Code reaches the scripts;
- `PYTHONUNBUFFERED=1`;
- for the extension's own environment only, `ECCODES_DEFINITION_PATH` is removed (the key is matched case-insensitively for Windows);
- the `extraEnv` of the call, added last. `DataProcessor` passes it for remote stores only: `SDV_REMOTE_CREDENTIALS`, the saved credentials of the store's target (see [extension host](extension-host.md#credentials-of-remote-stores)). They travel in the environment because the command line is written to the log.

The eccodes library used by cfgrib reads its message definitions from `ECCODES_DEFINITION_PATH` when it is set. The own environment installs eccodes as a wheel (`eccodeslib`) that ships its own definitions; definitions of another eccodes version, for example a system install named in the user's shell profile, make every GRIB message fail to decode ("No valid message found"). The user's own interpreters keep the variable, because it may be what makes their eccodes work. When the variable is set and dropped, the log says so after each interpreter choice.

## The extension-owned uv environment

With `useExtensionOwnEnvironment` on, the extension uses an environment it builds itself. It is the recommended setup: the user only needs uv.

### Where uv comes from

The extension never installs uv. `isUvAvailable` runs `uv --version` from the `PATH` (10 s timeout). Without uv, creating the environment throws `UvNotAvailableError`, the own environment is skipped, and the user gets a message with the installation page `https://docs.astral.sh/uv/getting-started/installation/` (`UV_INSTALLATION_URL`).

Every uv call goes through `runUv`, which adds `-v` and logs each output line with the prefix `[uv]` in the extension's Output channel. Package installs have no timeout.

### The environment folder

The environment lives in the extension's global storage: `<globalStorageUri>/python-environment/` (`ENV_FOLDER_NAME`). With the default VS Code profile on Linux this is `~/.config/Code/User/globalStorage/eschalk0.scientific-data-viewer/python-environment/`. The interpreter is `bin/python` in it, `Scripts\python.exe` on Windows. The Manage command's Information action shows both paths.

The folder holds:

| Entry                                                                      | Content                                                     |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| the virtual environment                                                    | created by `uv venv`                                        |
| `sdv-environment.json`                                                     | the state file: revision and requirements it was built with |
| `python-environment.previous/` (next to the folder, only during a rebuild) | the previous environment, kept until the new one works      |

### Creation

`ExtensionVirtualEnvironmentManager.create` runs, in order:

1. `uv python install 3.13` (`PYTHON_VERSION`; a failure is only logged, the next step decides);
2. `uv venv --clear --python 3.13 <env folder>`;
3. `uv pip install --python <env interpreter> <ALL_REQUIREMENTS> <ENVIRONMENT_CONSTRAINTS>`;
4. write `sdv-environment.json`.

The requirements, in `src/python/ExtensionVirtualEnvironmentManager.ts`:

```ts
export const ALL_REQUIREMENTS: readonly string[] = [
  'xarray>=2026.4.0',
  'matplotlib',
  'netCDF4',
  'h5netcdf>=1.8',
  'zarr>=3',
  'h5py',
  'scipy',
  'cfgrib',
  'rioxarray',
  'cdflib',
  'seaborn',
  'fsspec',
  'aiohttp',
  'obstore',
];
export const ENVIRONMENT_CONSTRAINTS: readonly string[] = ['eccodeslib<2.48'];
```

`ALL_REQUIREMENTS` is the single source of the package lists used elsewhere: `CORE_PACKAGES` (`xarray`), `PLOT_PACKAGES` (`matplotlib`) and `EXTENDED_PACKAGES` (the others, without version specifiers) drive the readiness check, the healthcheck and the install hints (`formatPipInstallCommand`). Package names double as import names, which holds for every entry. `kerchunk` is not in the list: Kerchunk references need it installed by the user. `fsspec` and `aiohttp` read remote Zarr stores over HTTP; `obstore` signs the requests of a store opened with S3 keys. Users of their own interpreter who open a remote store without them get "Missing dependencies for Zarr (remote) files: fsspec, aiohttp" and an install link on the error page.

`ENVIRONMENT_CONSTRAINTS` pins indirect dependencies the extension does not import. `eccodeslib` 2.48 and later crash the Python process at exit ("free(): invalid pointer") when pyproj (pulled by rioxarray) is imported after eccodes, which xarray does when it loads its backends: every file failed to open. The constraints are added to every uv install into the own environment, never to other interpreters.

### Revision and state file

`sdv-environment.json` records what the environment was built with:

```json
{
  "revision": 4,
  "requirements": [
    "xarray>=2026.4.0",
    "matplotlib",
    "...",
    "obstore",
    "eccodeslib<2.48"
  ],
  "updatedAt": "2026-12-14T09:30:00.000Z"
}
```

`getUpdateReason` compares it with the running extension:

| On disk                                                                     | Decision        |
| --------------------------------------------------------------------------- | --------------- |
| No state file (environment made before 0.13)                                | rebuild         |
| `revision` lower than `ENVIRONMENT_REVISION`                                | rebuild         |
| `revision` higher (an older extension after a downgrade)                    | keep, untouched |
| Same revision, other requirements or constraints (compared as sorted lists) | rebuild         |
| Same revision, same requirements                                            | keep            |

`ENVIRONMENT_REVISION` is 4 in 0.15.0. Its history is in the code comment: 1 (0.13.0, `xarray>=2026.4.0`, `zarr>=3`, `h5netcdf>=1.8`), 2 (0.13.0, `eccodeslib<2.48`), 3 (0.14.0, `seaborn`), 4 (0.15.0, `fsspec`, `aiohttp`, `obstore`). One rebuild also covers the seaborn of 0.14 for an environment of 0.13.x. Bump it when existing environments must be rebuilt although the requirement strings did not change (a broken package release, for example). Changing `ALL_REQUIREMENTS` or `ENVIRONMENT_CONSTRAINTS` triggers the rebuild on its own. Release steps: [release](release.md).

A rebuild deletes and recreates the environment instead of upgrading it in place: an in-place upgrade can keep broken leftovers of older versions.

### Startup with an existing environment

![The extension-owned uv environment](../architecture/svg/environment.svg)

The diagram (generated, see [docs/architecture](../architecture/README.md#10-the-extension-owned-uv-environment)) shows the states below.

1. The constructor runs `restoreInterruptedRecreation` first. If `python-environment.previous/` exists, a rebuild was interrupted (VS Code closed during it). When the new folder has a state file, the rebuild had finished: the backup is deleted. Otherwise the half-built folder is deleted and the backup put back, so the rebuild is retried.
2. `prepareExistingExtensionEnvironment` (`PythonManager`): when `getUpdateReason` is null, `prepareExisting` marks the environment ready, with no process started. Otherwise a progress notification "rebuilding its Python environment for this new version" covers `prepareExisting`, which calls `recreateEnvironment`:
   1. move the environment to `python-environment.previous/`;
   2. create a new one (the four creation steps);
   3. on success, delete the backup;
   4. on failure (offline, uv missing...), delete the new folder and move the backup back. The previous environment stays in use if its interpreter can still `import xarray` (30 s timeout); the user gets a warning that names the Manage command. The state file is written only on success, so the rebuild is tried again at the next start.
3. If the environment is still not ready, `create` builds a new one; if that fails too, `PythonManager` falls back to the Python extension's interpreter and records `ownEnvironmentIssue`.

Every operation that changes the folder (create, recreate, update, prepare, delete, install) goes through one promise queue (`serialize`). Startup, a settings change and the Manage command never install into the same folder at the same time.

### The Manage command and the walkthrough

"Scientific Data Viewer: Manage Extension Virtual Environment" (`scientificDataViewer.manageExtensionOwnEnvironment`) opens a quick pick:

| Action                                                | Effect                                                                                                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use This Environment / Use My Own Interpreter Instead | first item, by `getUseExtensionOwnEnvironment() && !getOverridePythonInterpreter()`: `setUp` (with an override set: a warning with Clear Override, `clearOverridePythonInterpreter`) / `scientificDataViewer.selectPythonInterpreter` |
| Create (no environment yet)                           | `create`, then turn `useExtensionOwnEnvironment` on in the user settings                                                                                                                                                              |
| Update Packages                                       | `uv pip install --upgrade` of the requirements, then a new state file                                                                                                                                                                 |
| Recreate                                              | the rebuild above, with the backup restored on failure                                                                                                                                                                                |
| Delete                                                | after a confirmation, delete the folder and turn the setting off                                                                                                                                                                      |
| Open in Explorer                                      | reveal the folder in the system file manager                                                                                                                                                                                          |
| Information                                           | a Markdown tab with the paths, uv and Python version, installed versions of each requirement, last update                                                                                                                             |

The Getting Started walkthrough uses two commands: "Set Up Extension-Managed Python Environment (uv)" (`scientificDataViewer.setUpExtensionOwnEnvironment`, `ExtensionVirtualEnvironmentManagerUI.setUp`: create the environment if needed and turn the setting on) and "Use My Own Python Interpreter" (`scientificDataViewer.selectPythonInterpreter`, `src/onboarding/walkthrough.ts`: turns the own environment off, keeps it on disk, and opens "Python: Select Interpreter", or the override setting when the Python extension is missing; its message has **Use It Again**, which runs the set-up command). Both write the user settings; a workspace value still wins, and the user is warned when it does.

## Installing packages into an interpreter

The command "Install Python Packages" (`scientificDataViewer.python.installPackages`, `PythonManager.installPackages`) installs packages into the current interpreter when the user asks for it, for example with the install button of a "Missing dependencies" error in the viewer. The webview may run this command, so every argument must pass `isRequirementSpecifier` (a package name, optional extras and version constraints, never an option such as `--index-url`).

| Current interpreter                      | Install command                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| own environment                          | `uv pip install --python <env interpreter> <packages> <constraints>`, queued with the other environment operations (`installIntoOwnEnvironment`) |
| any other, with pip                      | `<python> -m pip install <packages>`                                                                                                             |
| any other, without pip, uv on the `PATH` | `uv pip install --python <python> <packages>` (no constraints)                                                                                   |

When pip or uv refuses because the interpreter is marked externally managed (PEP 668: Pythons installed by uv or by the system), `installPackages` throws `ExternallyManagedError` and the command offers **Use the Extension Environment (uv)** (`setUpExtensionOwnEnvironment`) or **Select Another Interpreter** (`selectPythonInterpreter`). Never pass `--break-system-packages`.

The Python environment is refreshed afterwards. This explicit user action is the only way the extension changes an interpreter it does not own. Interpreters from the Python extension or from `overridePythonInterpreter` are never rebuilt or deleted: `ENVIRONMENT_REVISION`, the state file and the backup logic only apply to `python-environment/`.

## Testing a change to the uv environment

Unit tests (mocha, `npm test`) cover the pieces without uv: `test/suite/python/extensionEnvironmentUpdate.test.ts` (update reasons, rebuild and restore), `test/suite/pythonManager.test.ts` (script environment, result parsing, requirement specifiers), `test/suite/python/followPythonExtensionInterpreter.test.ts` and `test/suite/common/runProcess.test.ts`.

The real migration is played by `scripts/upgrade-sandbox.sh`, in a throw-away VS Code profile (your profile, extensions and environment are not touched):

1. it unpacks an old and a new `.vsix` and loads each as a development extension (same extension id, so the same storage folder, as a Marketplace update keeps it);
2. the old release, with `useExtensionOwnEnvironment` on and a few user settings, opens `artefacts/sample-data/sample_data.nc` and creates its environment;
3. the new release opens the file again; the script predicts `rebuild` or `keep` with the rule of `getUpdateReason`;
4. it checks the outcome: old environment gone and new revision recorded, or environment and state file untouched; no backup folder left; the viewer loaded the file with the own environment; every requirement and constraint of the new release is installed; the user's `settings.json` is unchanged; the backend opens `sample_data.nc`, `sample_data.grib`, `sample_data_cog.tif` and `sample_data.cdf` without `ECCODES_DEFINITION_PATH`.

```bash
scripts/upgrade-sandbox.sh                       # 0.12.1 -> current version
scripts/upgrade-sandbox.sh --old artefacts/vsix-releases/scientific-data-viewer-0.14.0.vsix --expect rebuild   # 0.15.0: revision 3 -> 4
scripts/upgrade-sandbox.sh --old artefacts/vsix-releases/scientific-data-viewer-0.14.0.vsix --scenario offline
scripts/upgrade-sandbox.sh --old artefacts/vsix-releases/scientific-data-viewer-0.14.0.vsix --bump-new --expect rebuild
```

| Option                                         | Meaning                                                                                                                                                                                                                                                    |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--old <vsix>`                                 | release to upgrade from (default `artefacts/vsix-releases/scientific-data-viewer-0.12.1.vsix`; `scripts/release-vsix.sh` rebuilds old ones)                                                                                                                |
| `--new <vsix>`                                 | release to upgrade to (default: the current version, built with `npm run package` when missing)                                                                                                                                                            |
| `--bump-new`                                   | raise `ENVIRONMENT_REVISION` of the new release by one, as the next release that needs a rebuild would                                                                                                                                                     |
| `--expect rebuild\|keep`                       | fail unless the rule predicts this outcome                                                                                                                                                                                                                 |
| `--scenario normal\|offline\|interrupted`      | `offline`: the rebuild cannot reach a package index, the old environment must be kept, then a normal start must rebuild; `interrupted`: VS Code is killed during the install, the next start must restore and rebuild (both need an upgrade that rebuilds) |
| `--dir <path>`, `--keep-open`, `--code <path>` | sandbox folder, leave the new version open, VS Code CLI to use                                                                                                                                                                                             |

Exit codes: 0 all checks passed, 1 a check failed, 3 the old release could not create its environment on this machine (not tested). It needs VS Code, uv, Node 22, a display and `artefacts/sample-data/`; Linux and macOS only, and the VS Code windows it opens must stay open. A run took 93 to 136 s with a warm uv cache.

Run it before releasing any change to `ALL_REQUIREMENTS`, `ENVIRONMENT_CONSTRAINTS` or `ENVIRONMENT_REVISION`. `./paranoia.sh --full` runs it for you: the `migration` step upgrades from the last patch of every minor release since 0.12.1 plus two synthetic cases (same release: keep; raised revision: rebuild), and the `upgrade` step plays the `offline` and `interrupted` scenarios. See [testing](testing.md).
