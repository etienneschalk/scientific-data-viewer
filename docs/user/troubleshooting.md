# Troubleshooting

This page lists the messages the extension shows, their cause and the fix, and explains where to find more information: the logs, the Troubleshooting section of the viewer and the health check. The last section says what to attach to a bug report.

## First checks

1. Look at the status bar item `SDV <source>`. A cross means the interpreter cannot be used: see [Python environment](#python-environment).
2. Read the error in the viewer. The message names the cause in most cases (a missing package, a file that is too large, a format that is not supported).
3. Open the logs: [Read the logs](#read-the-logs).
4. Run **Scientific Data Viewer: Refresh Python Environment**, then close and reopen the file.

## Read the logs

The extension writes its logs to the Output channel named `Scientific Data Viewer`. Open it with **Scientific Data Viewer: Show Extension Logs**, or with **View** → **Output** and `Scientific Data Viewer` in the list at the right of the panel. The **Check VSCode Output panel** link of the error page opens it too.

Each line starts with the time (UTC, ISO 8601) and the level (`INFO`, `WARN`, `ERROR`, `DEBUG`). Every level is written: there is no setting to change the log level. Useful lines:

| Lines containing             | What they show                                                                                                                          |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `Full command (copy-paste):` | The exact command run for each request: interpreter, script and arguments. Run it in a terminal to reproduce a problem outside VS Code. |
| `[Python]`                   | The log of the Python backend (its standard error), including the Python traceback of a failure.                                        |
| `[uv]`                       | The creation, rebuild and update of the extension's own environment, and the output of uv.                                              |
| `ERROR`                      | Failures.                                                                                                                               |

`scientificDataViewer.devMode` opens the logs and the webview developer tools each time a file is opened. It is meant for development.

## The Troubleshooting section of the viewer

The last section of each viewer page, **Troubleshooting**, holds four blocks, each with a **Copy** button:

| Block                               | Content                                                                                                                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **How this file was opened**        | The engine and the xarray function used, the `Decoding` state, and the call itself, with each keyword commented with its source (`viewer default`, `setting`, `time fallback`, `raw mode`...). Then notes (settings that did not apply) and `Engines that failed first:` with their errors. |
| **Python Interpreter Path**         | The interpreter that ran the backend.                                                                                                                                                                                                                                                       |
| **Extension Configuration**         | The settings of the extension.                                                                                                                                                                                                                                                              |
| **Show xarray version information** | The output of `xarray.show_versions()` in that interpreter: Python, xarray, numpy, netCDF4, h5netcdf, zarr and other versions.                                                                                                                                                              |

For example, for the walkthrough sample:

```text
Engine: netcdf4 (xarray.open_datatree)
Decoding: CF decoded

xarray.open_datatree(
    '<path of the file>',
    engine='netcdf4',
)

Each keyword is commented with its source. Decoders not in the call keep the engine default.
```

Copy the call into a Python session to open the file the same way, outside the viewer.

When no engine can open the file, the error page replaces the viewer and this section is not shown. The errors of each engine are then in the logs.

## Run the health check

**Scientific Data Viewer: Run Healthcheck** (or a click on the status bar item) opens a Markdown report in a new untitled tab, `SDV-Healthcheck-<time>.md`, and shows `Healthcheck completed - Found <N> issue(s). See report for details.` when it finds problems. The report has these parts: system information (VS Code version, platform, Node.js version), the Python environment (status, source, interpreter path), the status of each component (open viewers, Python environment, packages, supported formats, configuration, memory), errors and warnings found, recent errors, recommendations, and the full configuration of the extension.

## Python environment

| Message                                                                                                                                                         | Cause                                                                                                           | Fix                                                                                                                                                       |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Python path not found. Please configure Python interpreter first.`                                                                                             | No interpreter was found by any source.                                                                         | Run **Scientific Data Viewer: Set Up Extension-Managed Python Environment (uv)**, or install the Python extension and run **Python: Select Interpreter**. |
| `Python environment not ready: missing core packages in <path>: xarray. Install them with: pip install ...`                                                     | The interpreter in use has no xarray.                                                                           | Click **Install xarray** on the error page, run the `pip install` command shown in that interpreter, or choose another interpreter.                       |
| `Python environment not ready: the interpreter <path> could not be used: Python interpreter not found at: <path>. ...`                                          | The interpreter path does not exist (often an old `overridePythonInterpreter` value, or a deleted environment). | Fix or clear `scientificDataViewer.python.overridePythonInterpreter`, or select another interpreter.                                                      |
| `... Package availability check failed: Python 3.10 or newer is required by Scientific Data Viewer (this interpreter is Python <version>: <path>)`              | The interpreter is older than Python 3.10.                                                                      | Choose an interpreter with Python 3.10 or newer, or use the extension's own environment (Python 3.13).                                                    |
| `xarray <version> is too old for Scientific Data Viewer (xarray >= 2024.10 is required, 2026.4 or newer is recommended). ...`                                   | The interpreter has an xarray older than 2024.10.                                                               | `pip install -U "xarray>=2026.4.0" "zarr>=3"` in that interpreter, or turn on `scientificDataViewer.python.useExtensionOwnEnvironment`.                   |
| `Failed to create extension environment: uv is not installed. Please install uv from https://docs.astral.sh/uv/getting-started/installation/ and try again.`    | The extension's own environment is turned on and uv is not on the `PATH` of VS Code.                            | Install uv (the **Install uv** button opens its installation page), restart VS Code, then run the set up command again.                                   |
| `The extension's own environment could not be set up: <reason>. Another interpreter is used for now; ...`                                                       | Creating or rebuilding the environment failed (network, disk, uv error).                                        | Read the `[uv]` lines of the logs, then **Manage Extension Virtual Environment** → **Recreate**.                                                          |
| `Scientific Data Viewer: the Python environment could not be rebuilt (are you offline?). The previous environment is used for now; ...`                         | After an extension update, the rebuild of the environment failed. The previous one is used.                     | Nothing to do: the rebuild is tried again at the next start. To do it now, **Manage Extension Virtual Environment** → **Recreate** while online.          |
| `The extension's own environment is enabled, but scientificDataViewer.python.overridePythonInterpreter is set and takes precedence. ...`                        | Both settings are set; the override wins.                                                                       | Clear `overridePythonInterpreter` in your user settings.                                                                                                  |
| `scientificDataViewer.python.useExtensionOwnEnvironment is set to <value> in the workspace settings, which take precedence over the user setting just written.` | The workspace `.vscode/settings.json` sets this setting.                                                        | Remove it from the workspace settings, or change it there.                                                                                                |
| `Failed to install packages: <error>`                                                                                                                           | `pip install` (or `uv pip install`) failed. The logs give the pip output.                                       | Install the package from a terminal in that interpreter. For a permission error, use `pip install --user`, or a virtual environment.                      |

The order in which interpreters are chosen, and how to change it, is in [Python environment](python-environment.md#which-interpreter-is-used).

## A file does not open

When a file cannot be opened, the viewer shows an error page: `Error`, then `Message:`, `Details:` and `Error Type:`, then **General Troubleshooting Steps**, with links to install the package of each format (**Install xarray**, **Install matplotlib**, **Install netCDF4, h5netcdf and scipy**, **Install zarr**, **Install cfgrib**, **Install rioxarray**, **Install cdflib**, **Install kerchunk**), to open the settings and to open the logs. After an install, the viewers that showed an error are loaded again.

| Message                                                                                             | Cause                                                                                                 | Fix                                                                                                                                                                                                                                              |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Missing dependencies for <format> files: <packages>`                                               | No engine of this format is installed in the interpreter. The details give the `pip install` command. | Click the **Install** link of the format, or run the command in that interpreter. See [Packages per format](python-environment.md#packages-per-format).                                                                                          |
| `Unsupported file format: <extension>`                                                              | The file name has an extension the viewer does not read.                                              | See [Supported formats](formats.md#how-the-format-is-chosen).                                                                                                                                                                                    |
| `Unsupported file format: no extension`                                                             | A folder that holds no Zarr metadata (`zarr.json`, `.zgroup`, `.zarray`, `.zmetadata`).               | Open the folder of the store itself, not its parent.                                                                                                                                                                                             |
| `This ZIP archive is not a Zarr store (no zarr.json or .zgroup found).`                             | A `.zip` file without a Zarr store inside.                                                            | Only ZIP files holding a Zarr store can be opened.                                                                                                                                                                                               |
| `This JSON file is not a Kerchunk / virtual Zarr reference (expected a mapping with a 'refs' key).` | A JSON file opened as Kerchunk that is not a Kerchunk reference file.                                 | Open Kerchunk reference files only. The other Kerchunk messages (`This file is not valid JSON Kerchunk references: ...`, `Kerchunk 'refs' must be a JSON object.`, `This Kerchunk reference file has no Zarr metadata ...`) have the same cause. |
| `File too large (<size>MB). Maximum allowed: <limit>MB`                                             | The file is larger than `scientificDataViewer.maxFileSize`.                                           | Raise the setting (link **Extension Settings** on the error page).                                                                                                                                                                               |
| `Python script timed out after 300000 ms and was stopped.`                                          | Reading the structure took more than 5 minutes (very many groups or variables, slow network drive).   | Copy the file to a local disk. This limit has no setting.                                                                                                                                                                                        |
| `Python script returned no output (expected JSON). See the extension logs for details.`             | The Python process stopped before it answered.                                                        | Read the `[Python]` lines and the `Python script exited with code` line of the logs.                                                                                                                                                             |
| `free(): invalid pointer` or `double free or corruption` (GRIB and TIFF files)                      | eccodes 2.48 or newer and `pyproj` in the same interpreter crash Python at exit.                      | Run `pip install "eccodeslib<2.48"` in your interpreter. The extension's own environment already has this pin.                                                                                                                                   |
| Another message, with the details `Check if the file is corrupted or in an unsupported format`      | xarray or the engine failed on this file.                                                             | Try another engine (`scientificDataViewer.netcdfEngineOrder`), read the Python traceback in the logs, and open the file in Python with the call of **How this file was opened**.                                                                 |

Opening a file in Python with xarray gives the same result as the viewer when you use the same interpreter and the same call. This is the fastest way to tell an extension problem from a file or package problem.

## Plots fail

A plot error is shown in place of the plot, with a **Copy** button. Errors from the backend start with `Error creating plot: Data processing error:`.

| Message                                                                                                                            | Cause                                                                                 | Fix                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `Matplotlib is not installed. Install it and retry.`                                                                               | The interpreter has no matplotlib.                                                    | Click **Install matplotlib** next to the message, then plot again.         |
| `Plot request timeout: The plot generation took too long (>20s). ...` or `Python script timed out after 20000 ms and was stopped.` | The plot took longer than `scientificDataViewer.plotTimeoutMs` (20000 ms by default). | Plot less data (dimension slices), fewer panels, or raise `plotTimeoutMs`. |
| `No data to plot: dimension(s) <names> are empty after selection. ...`                                                             | The dimension slices select nothing.                                                  | Change the slices in the plot settings.                                    |
| `Invalid dimension slice: ...`                                                                                                     | A slice is not written as `start:stop:step` or an index.                              | Fix the slice. See [Plotting](plotting.md).                                |
| `cmap=seaborn:<name>: needs the seaborn package: ...`                                                                              | A `seaborn:` colormap and no seaborn in the interpreter.                              | `pip install seaborn`, or use the extension's own environment.             |
| `Plot cancelled.`                                                                                                                  | You clicked **Cancel** next to the plot, or **Cancel all**.                           | Nothing to fix.                                                            |

**Plot all** runs at most 5 plots at the same time; the others wait. More about plot errors and limits: [Plotting](plotting.md).

## Values look wrong

- **Scaled, masked or packed values**: compare with **Reopen raw** in **File Information**, which shows the stored values. Read **How this file was opened** to see which decoders were on and why. See [Decoded and raw values](opening-files.md#decoded-and-raw-values).
- **Times shown as numbers**: the `Decoding` line says `degraded`, and **How this file was opened** gives the error after `Time decoding turned off after:`. The time units of the file cannot be decoded by xarray.
- **GeoTIFF values are integers and nodata is not masked**: this is the default for rasters. Set `scientificDataViewer.decoding.maskAndScale` to `on`.
- **A setting has no effect**: click **Refresh** in the viewer header, then read the notes of **How this file was opened**; a setting that did not apply is listed there with the reason.

## After an extension update

If the extension stopped working after an update, try these steps in order:

1. Read the logs ([Read the logs](#read-the-logs)). Lines with `[uv]` describe the extension's own environment.
2. If you use the extension's own environment: **Manage Extension Virtual Environment** → **Recreate**. The previous environment is kept if the rebuild fails.
3. Use another interpreter for now: turn off `scientificDataViewer.python.useExtensionOwnEnvironment`, or set `scientificDataViewer.python.overridePythonInterpreter`.
4. Close VS Code and delete the `python-environment` folder of the extension's storage ([where it lives](python-environment.md#where-it-lives)). It is created again at the next start when the setting is on.
5. Go back to the previous version: in the Extensions view, click the gear of Scientific Data Viewer → **Install Specific Version...**, and report the issue.

## Report a bug

Open a [bug report](https://github.com/etienneschalk/scientific-data-viewer/issues/new?template=bug_report.yml). Other templates: [question](https://github.com/etienneschalk/scientific-data-viewer/issues/new?template=question.yml), [feature request](https://github.com/etienneschalk/scientific-data-viewer/issues/new?template=feature_request.yml).

Attach what you can of this list:

1. The extension version (Extensions view), the VS Code version (**Help** → **About**) and your operating system.
2. The steps to reproduce the problem, what you expected and what happened.
3. The error message (use its **Copy** button).
4. The blocks of the **Troubleshooting** section: **How this file was opened**, **Python Interpreter Path**, **Extension Configuration** and **Show xarray version information**.
5. The logs around the failure, from the `Scientific Data Viewer` Output channel.
6. The health check report.
7. If you can share it, a small file that shows the problem, or the output of `ncdump -h` (or of `print(ds)` in xarray) for its structure.

> [!WARNING]
> The logs, the health check report and the Troubleshooting blocks contain the paths of your files and interpreters, which often include your user name and project names. Read them and replace what you do not want to publish before you post them.
