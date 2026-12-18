# Python environment

The viewer reads files and draws plots in a Python process, with xarray. This page explains which Python interpreter the extension uses, how to set up the extension's own environment or use yours, which packages each format needs, and how to check what is installed.

## Which interpreter is used

Each time the Python environment is refreshed (at start, and after the events listed in [When the interpreter is chosen again](#when-the-interpreter-is-chosen-again)), the extension takes the first source of this list that gives an interpreter:

| Order | Source (shown in the status bar) | Used when                                                                                                                                                                                                            |
| ----- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `override`                       | `scientificDataViewer.python.overridePythonInterpreter` is set in your **user** settings.                                                                                                                            |
| 2     | `own-uv-env`                     | `scientificDataViewer.python.useExtensionOwnEnvironment` is on and the extension's own environment can be used (reused, rebuilt or created with uv).                                                                 |
| 3     | `python-extension`               | The Python extension (`ms-python.python`) has an interpreter selected. Without one, the setting `python.defaultInterpreterPath` is read, if you set it.                                                              |
| 4     | `system`                         | The first command that answers `--version`: `python3`, `python`, `/usr/bin/python3`, `/usr/local/bin/python3` (Windows: `python`, `python3`, `py`, then `C:\Python313\python.exe` down to `C:\Python39\python.exe`). |

![Interpreter selection: override setting, then the extension's own uv environment, then the Python extension's interpreter, then common paths; core packages decide readiness](../architecture/svg/interpreter.svg)

The extension then checks the chosen interpreter. It is **ready** when it runs, is Python 3.10 or newer, and can import `xarray`. Other packages are optional: a missing format engine only matters when you open that format, and matplotlib only when you plot.

An interpreter that is not ready is not skipped: the extension does not try the next source. For example, if the Python extension's interpreter has no xarray, the viewer reports `Python environment not ready: missing core packages in <path>: xarray. Install them with: pip install ...` instead of trying `python3`. Fix the interpreter, or choose another one.

When the extension's own environment is turned on but cannot be used (uv missing, creation failed), the extension uses the next source and tells you why with an error notification. See [Troubleshooting](troubleshooting.md#python-environment).

The backend also checks the xarray version when it runs: xarray 2024.10 or newer is required (2026.4 or newer recommended). An older xarray gives `xarray <version> is too old for Scientific Data Viewer (xarray >= 2024.10 is required, 2026.4 or newer is recommended). ...`.

## The status bar item

The item `SDV <source>` at the right of the status bar shows the source in use (`override`, `own-uv-env`, `python-extension`, `system`) with an icon:

| Icon          | Meaning                                                |
| ------------- | ------------------------------------------------------ |
| check mark    | Ready: the interpreter can import xarray.              |
| cross         | Not ready: no interpreter, or one that cannot be used. |
| question mark | Not checked yet (the extension is still starting).     |

Its tooltip gives the interpreter path. Click it to open the [Cockpit](cockpit.md): its lamps and readouts show the interpreter, the packages and the engines found (since 0.16.0; before, the click ran **Run Healthcheck**).

## Option A: the extension's own environment (recommended)

The extension can create a Python environment that belongs to it, with uv. It is the easiest way to get every package the viewer uses, in versions that work together, without touching your own environments.

### Set it up

Run **Scientific Data Viewer: Set Up Extension-Managed Python Environment (uv)** (`scientificDataViewer.setUpExtensionOwnEnvironment`), or click **Let the Extension Manage Python (uv)** in the Getting Started walkthrough.

[uv](https://docs.astral.sh/uv/getting-started/installation/) must be on the `PATH` of VS Code (the extension runs `uv --version` to find it). The extension does not install uv.

When no environment exists, the command:

1. runs `uv python install 3.13` (uv downloads Python 3.13 unless it already has it);
2. creates the environment with `uv venv --clear --python 3.13 <folder>`;
3. installs the packages with `uv pip install --python <environment python> <packages>` (list below);
4. writes `sdv-environment.json` in the environment folder (revision, requirements, date);
5. turns on `scientificDataViewer.python.useExtensionOwnEnvironment` in your user settings.

A progress notification is shown while it runs; it can take a few minutes. When an environment already exists, the command only turns the setting on: the environment is reused.

Turning on `scientificDataViewer.python.useExtensionOwnEnvironment` by hand has the same effect: at the next refresh, the extension reuses the environment, or creates it if there is none (without a progress notification in that case).

uv is needed to create, rebuild or install into the environment, not to use it: an existing, up-to-date environment works without uv.

### Where it lives

The environment is the folder `python-environment` in the extension's global storage:

| System  | Global storage folder                                                                    |
| ------- | ---------------------------------------------------------------------------------------- |
| Linux   | `~/.config/Code/User/globalStorage/eschalk0.scientific-data-viewer/`                     |
| macOS   | `~/Library/Application Support/Code/User/globalStorage/eschalk0.scientific-data-viewer/` |
| Windows | `%APPDATA%\Code\User\globalStorage\eschalk0.scientific-data-viewer\`                     |

These are the paths of VS Code; other editors use their own folder name instead of `Code`. **Manage Extension Virtual Environment** → **Open in Explorer** opens the folder, whatever the editor.

Its interpreter is `python-environment/bin/python` (Windows: `python-environment\Scripts\python.exe`). The same storage folder holds `samples/sample_climate.nc`, the copy of the walkthrough sample.

uv keeps its own cache and the Python versions it installs in its own folders, outside this one.

### Packages it contains

The environment gets these requirements (`ALL_REQUIREMENTS` in version 0.15.0):

```text
xarray>=2026.4.0 matplotlib netCDF4 h5netcdf>=1.8 zarr>=3 h5py scipy cfgrib rioxarray cdflib seaborn fsspec aiohttp obstore
```

`fsspec` and `aiohttp` read remote Zarr stores over HTTP; `obstore` signs the requests of stores opened with S3 keys (see [Remote data](remote-data.md)). They joined the environment in 0.15.0.

plus the constraint `eccodeslib<2.48`: the eccodes library from 2.48 crashes the Python process at exit when `pyproj` (used by rioxarray) is loaded, which made every file fail to open.

`kerchunk` is not included. To open Kerchunk references, click **Install kerchunk** on the viewer's error page, or install it with **Install** buttons as described in [Install packages into the interpreter](#install-packages-into-the-interpreter).

### Automatic rebuild after an update

Some releases need different packages. Each release declares an environment revision (4 in version 0.15.0, which added `fsspec`, `aiohttp` and `obstore`; 3 in 0.14.x). At start, when `useExtensionOwnEnvironment` is on, the extension compares it with the revision and requirements recorded in `sdv-environment.json`. When they differ, it deletes the environment and creates it again from scratch, once, with the notification `Scientific Data Viewer: rebuilding its Python environment for this new version (this can take a few minutes)…`.

The previous environment is kept as `python-environment.previous` during the rebuild:

- if the rebuild works, the previous one is deleted and you see `Scientific Data Viewer: Python environment rebuilt for this new version.`;
- if it fails (for example offline), the previous one is put back and used, a warning says so, and the rebuild is tried again at the next start;
- if VS Code is closed during the rebuild, the next start puts the previous one back first.

The first start of 0.15.0 rebuilds an environment of 0.14.x once. The logs then contain `Recreating extension virtual environment: environment revision 3 is older than required revision 4`. An environment of 0.13.x (revision 2) is also rebuilt only once, for the packages of both releases.

Interpreters you chose yourself (override, Python extension, system) are never rebuilt or upgraded by the extension.

### Manage it

Run **Scientific Data Viewer: Manage Extension Virtual Environment** (`scientificDataViewer.manageExtensionOwnEnvironment`). Without an environment, it offers **Create** and **Cancel**. With one:

| Item                     | Effect                                                                                                                                                                                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Use This Environment** | First, when another interpreter is used (the menu title says `not in use`): turns `useExtensionOwnEnvironment` on. When the environment is used, the first item is **Use My Own Interpreter Instead**, which runs **Use My Own Python Interpreter**. |
| **Update Packages**      | `uv pip install --upgrade` of the requirements: newer versions within the same requirements. Logs the versions before and after.                                                                                                                     |
| **Recreate**             | Deletes the environment and builds it again from scratch. The previous one is restored if the new one cannot be created. Fixes a broken environment.                                                                                                 |
| **Delete**               | After a confirmation, deletes the folder and turns `useExtensionOwnEnvironment` off.                                                                                                                                                                 |
| **Open in Explorer**     | Opens the environment folder in your file manager.                                                                                                                                                                                                   |
| **Information**          | Opens a Markdown tab with the path, the interpreter, the number of packages installed, the date of the last update and the version of each package.                                                                                                  |
| **Cancel**               | Closes the menu.                                                                                                                                                                                                                                     |

### Stop using it

Turn off `scientificDataViewer.python.useExtensionOwnEnvironment`, or run **Scientific Data Viewer: Use My Own Python Interpreter**. The environment stays on disk. To use it again: **Use It Again** on the message, **Use This Environment** in the Manage menu (the cockpit's **uv env** button), or turn the setting on. `overridePythonInterpreter` wins over all of them: **Use This Environment** then says so and offers **Clear Override**. To free the disk space, use **Delete** in the Manage menu, or close VS Code and delete the `python-environment` folder.

The commands write the setting in your user settings. A value in a workspace `.vscode/settings.json` takes precedence over it: the extension then warns `scientificDataViewer.python.useExtensionOwnEnvironment is set to <value> in the workspace settings, which take precedence over the user setting just written.`

## Option B: your own interpreter

Use an interpreter of yours when you want the viewer to see the same packages as your notebooks, or when you cannot install uv. It needs Python 3.10 or newer and xarray 2024.10 or newer; Zarr stores, local or remote, need Python 3.11 or newer and xarray 2025.3 or newer. To let the extension install missing packages, pick a virtual environment: a Python installed by uv (`uv python install`) or by the system is marked externally managed (PEP 668), and pip refuses to install into it.

**Scientific Data Viewer: Use My Own Python Interpreter** (`scientificDataViewer.selectPythonInterpreter`, the **Use My Own Interpreter** button of the walkthrough) does the following:

1. If `overridePythonInterpreter` is set, it opens that setting and tells you that this interpreter is used: change or clear it there.
2. Otherwise, if `useExtensionOwnEnvironment` is on, it turns it off (the environment is kept).
3. If the Python extension is installed, it opens **Python: Select Interpreter**. If not, it opens the `overridePythonInterpreter` setting.

### With the Python extension

Install the [Python extension](https://marketplace.visualstudio.com/items?itemName=ms-python.python) (`ms-python.python`; on Open VSX: [ms-python/python](https://open-vsx.org/extension/ms-python/python)), then run **Python: Select Interpreter** and pick an environment. The viewer follows the interpreter selected there through the Python extension's API: a new selection is used at once, without a reload. This also works when the Python extension is installed after VS Code started.

This is the way to use a different interpreter per project folder, since the Python extension keeps a selection per workspace.

### With the override setting

Set `scientificDataViewer.python.overridePythonInterpreter` to the full path of a Python executable, in your **user** settings:

```json
{
  "scientificDataViewer.python.overridePythonInterpreter": "~/miniforge3/envs/geo/bin/python"
}
```

Write the real absolute path of your system; the example only shows the form. This setting wins over every other source. It is machine-scoped and read from user settings only: a value in a workspace `.vscode/settings.json` is ignored, so that a cloned repository cannot choose the program the extension runs. For a per-project interpreter, use **Python: Select Interpreter**.

### Without either

With no override, no own environment and no interpreter from the Python extension, the extension tries `python3`, `python` and the common paths listed in [Which interpreter is used](#which-interpreter-is-used).

### Install packages into the interpreter

When a file needs a package that is missing, the viewer's error page names it and offers **Install** links (**Install xarray**, **Install matplotlib**, **Install netCDF4, h5netcdf and scipy**, **Install zarr**, **Install cfgrib**, **Install rioxarray**, **Install cdflib**, **Install kerchunk**, **Install fsspec and aiohttp**, **Install obstore**). A plot that fails because matplotlib is missing shows an **Install matplotlib** button. They install into the interpreter in use:

- the extension's own environment: `uv pip install --python <its python> <package>`, with the `eccodeslib<2.48` constraint;
- another interpreter: `python -m pip install <package>`; when that interpreter has no pip and uv is installed, `uv pip install --python <interpreter> <package>`.

So an **Install** click changes your interpreter. Nothing is installed into your interpreters without such a click. After the install, the extension checks the interpreter again and reloads the viewers that showed an error.

You can also install from a terminal, in the environment of the interpreter shown by the status bar:

```bash
pip install "xarray>=2024.10" matplotlib netCDF4 "h5netcdf>=1.8" h5py scipy "zarr>=3" cfgrib rioxarray cdflib seaborn fsspec aiohttp obstore
```

Keep only the packages of your formats (next section). xarray 2026.4 and newer need zarr-python 3: `pip install "zarr>=3"`. Zarr stores need xarray 2025.3 or newer. If GRIB or GeoTIFF files fail with `free(): invalid pointer` at the end of the run, add `pip install "eccodeslib<2.48"`.

## Packages per format

| Format                    | Packages (any engine of the list is enough)                                                     |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| Required for every format | `xarray` (2024.10 or newer)                                                                     |
| Plots                     | `matplotlib`                                                                                    |
| NetCDF (`.nc`, `.netcdf`) | `netCDF4`, `h5netcdf`, or `scipy` (NetCDF-3 only)                                               |
| NetCDF (`.nc4`), HDF5     | `netCDF4` or `h5netcdf`                                                                         |
| NASA CDF                  | `cdflib`                                                                                        |
| Zarr (folder or ZIP)      | `zarr>=3`, with Python 3.11+ and `xarray>=2025.3`                                               |
| Remote Zarr (by URL)      | `zarr>=3`, `fsspec`, `aiohttp`; also `obstore` and `zarr>=3.0.7` for stores opened with S3 keys |
| GRIB                      | `cfgrib`                                                                                        |
| GeoTIFF, COG, JPEG-2000   | `rioxarray`                                                                                     |
| Kerchunk references       | `kerchunk`                                                                                      |
| `seaborn:` colormaps      | `seaborn`                                                                                       |

A zarr 2.x installation is reported as missing: the viewer needs `zarr>=3`. Details per format: [Supported formats](formats.md).

## Check what is installed

- **Scientific Data Viewer: Run Healthcheck** (`scientificDataViewer.healthcheck`, or the **Health** button of the [Cockpit](cockpit.md)) opens a report in a new tab: the interpreter, its source and status, the core, plotting and extended packages found or missing, the format engines available (7 engines: `netcdf4`, `h5netcdf`, `scipy`, `zarr`, `cfgrib`, `rasterio`, `cdflib`), configuration warnings and recommendations.
- **Manage Extension Virtual Environment** → **Information** lists the version of each package of the extension's own environment.
- In a viewer, **File Information** shows `Available Engines` for the file's format, and **Troubleshooting** at the end of the page shows the **Python Interpreter Path** and the output of `xarray.show_versions()`.
- **Scientific Data Viewer: Show Extension Logs**: lines starting with `[uv]` describe the extension's own environment.

## When the interpreter is chosen again

The extension runs the selection again:

- at start;
- when `overridePythonInterpreter` or `useExtensionOwnEnvironment` changes;
- when `python.condaPath`, `python.venvPath`, `python.terminal.activateEnvironment` or `python.terminal.activateEnvInCurrentTerminal` changes;
- when a folder is added to or removed from the workspace;
- when the interpreter selected in the Python extension changes, or when the Python extension is installed, enabled, disabled or removed;
- after an **Install** click, a **Recreate**, and the set up command;
- when you run **Scientific Data Viewer: Refresh Python Environment** (`scientificDataViewer.refreshPythonEnvironment`): a notification says `Python environment refreshed!`.

After each selection, the viewers that showed an error are loaded again.

## Offline and proxy

- Creating, rebuilding and updating the extension's own environment download Python and packages through uv. Create the environment while online; it then works offline.
- An offline start after an extension update that needs a rebuild keeps the previous environment and tries again at the next start.
- uv and pip are run with the environment variables of the VS Code process and read their own configuration (for uv, its configuration files and `UV_*` variables; for pip, `pip.conf` and `PIP_*` variables). Set proxy variables (`HTTPS_PROXY`...) or a package index there. The extension does not pass VS Code's `http.proxy` setting to them.
- With your own interpreter, nothing is downloaded unless you click an **Install** link.
- Remote Zarr stores are read by the Python process, which uses the same proxy variables (`HTTPS_PROXY`...) of the VS Code process. See [Behind a proxy](remote-data.md#behind-a-proxy).

## Settings and commands

| Setting                                                  | Default | Effect                                                                                 |
| -------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------- |
| `scientificDataViewer.python.overridePythonInterpreter`  | `""`    | Path of the interpreter to use, first in the order. Machine scope, user settings only. |
| `scientificDataViewer.python.useExtensionOwnEnvironment` | `false` | Use (and create if needed) the extension's own uv environment.                         |

| Command title (category Scientific Data Viewer)  | Command id                                           |
| ------------------------------------------------ | ---------------------------------------------------- |
| Set Up Extension-Managed Python Environment (uv) | `scientificDataViewer.setUpExtensionOwnEnvironment`  |
| Use My Own Python Interpreter                    | `scientificDataViewer.selectPythonInterpreter`       |
| Manage Extension Virtual Environment             | `scientificDataViewer.manageExtensionOwnEnvironment` |
| Refresh Python Environment                       | `scientificDataViewer.refreshPythonEnvironment`      |
| Run Healthcheck                                  | `scientificDataViewer.healthcheck`                   |
| Show Extension Logs                              | `scientificDataViewer.showLogs`                      |

The **Install** links run `scientificDataViewer.python.installPackages`, which is not listed in the Command Palette. For contributors, the implementation is described in [Python environments (developer guide)](../developer/python-environments.md).
