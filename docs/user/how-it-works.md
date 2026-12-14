# How it works

This page explains what the extension runs on your machine, what it sends over the network, which files it writes and which security choices it makes. It describes version 0.14.1; each statement comes from the code of that version.

## Three parts

![Three processes: the webview, the extension host and one Python process per request](../architecture/svg/processes.svg)

The extension runs in three parts:

- **The viewer page** is a webview: a sandboxed web page inside VS Code. It shows the file and the plots. It cannot read files or start programs; it sends requests to the extension host and receives the answers.
- **The extension host** is the Node.js process where VS Code runs extensions. It chooses the Python interpreter, starts the Python process for each request and passes the answers back to the page.
- **The Python backend** is a short-lived process started for each request: once to read the structure of the file (`info`), once per plot (`plot`). It runs `python/get_data_info.py` from the extension folder with the chosen interpreter, opens the file with xarray, prints one line of JSON on its standard output and exits. Its log goes to standard error, which the extension copies to the Output channel.

Opening a file starts one `info` process. **Create Plot** starts one `plot` process, which returns the image as a PNG. A plot that takes longer than `scientificDataViewer.plotTimeoutMs` (default 20000 ms), or that you cancel, is stopped: the process gets `SIGTERM`, then `SIGKILL` 1 second later. Closing a tab stops the processes of that tab.

The page never receives the arrays of the file: only the text and HTML of the structure, the small values and the PNG images.

## Why Python and xarray

Scientific formats need libraries that exist in Python and not in Node.js: netCDF-C, HDF5, eccodes, GDAL. xarray gives one interface over all of them, and the viewer shows the same objects you get in a Python session. The **How this file was opened** block of the viewer gives the xarray call, so you can open the file the same way in your own code.

## What uses the network

The extension itself makes no network request. Network access happens only through the programs it starts, in these cases:

| When                                                                                                       | Program                   | What it downloads                                                                                     |
| ---------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------- |
| You set up the extension's own environment, or turn on `useExtensionOwnEnvironment` without an environment | uv                        | Python 3.13 (`uv python install 3.13`, unless uv already has it) and the packages of the environment. |
| At start, when a new extension version needs a rebuild of its environment                                  | uv                        | The same.                                                                                             |
| **Manage Extension Virtual Environment** → **Update Packages** or **Recreate**                             | uv                        | Package metadata (`uv pip list --outdated`) and newer packages.                                       |
| You click an **Install** link or button                                                                    | pip or uv                 | The package named on the button.                                                                      |
| You open Kerchunk references that point to remote files                                                    | Python (kerchunk, fsspec) | The chunks read from those files.                                                                     |

uv and pip use their own configuration and package index, and the environment variables of VS Code (including proxy variables). The extension does not change them.

Links in the viewer, in the error page and in notifications (uv installation page, GitHub issues, Getting Started wiki) open in your browser only when you click them.

The Python extension (`ms-python.python`), when installed, is a separate extension with its own network use.

## No telemetry

The extension collects no usage data and sends nothing about you, your files or your machine. It contains no telemetry module and has no runtime npm dependencies: it uses only the VS Code API and Node.js built-in modules. Bug reports are sent only by you, through the GitHub issue templates.

## Files it writes

| What                                   | Where                                                                                                                                          | When                                                                                                                                                  |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| The extension's own Python environment | `python-environment` in the extension's global storage, with `sdv-environment.json` inside, and `python-environment.previous` during a rebuild | Set up, rebuild, **Update Packages**, **Recreate**, **Install** links when it is in use.                                                              |
| The walkthrough sample                 | `samples/sample_climate.nc` in the extension's global storage                                                                                  | **Open Sample File**, when the copy is missing or differs.                                                                                            |
| Saved plots                            | `sdv-plots/<data file name>/<variable>_<YYYY-MM-DDTHH-MM-SS>.png`, next to the data file                                                       | **Save** or **Save all plots** in the viewer.                                                                                                         |
| Plots saved elsewhere                  | The path you choose (proposed: the same `sdv-plots` folder)                                                                                    | **Save As...**                                                                                                                                        |
| Plots opened in an image tab           | The same relative name, in the temporary folder of your system                                                                                 | **Open** next to a plot.                                                                                                                              |
| Exported page                          | The path you choose (proposed: `<data file name>_webview_<time>.html` next to the data file)                                                   | **Export Webview Content**.                                                                                                                           |
| Settings                               | Your user settings                                                                                                                             | The environment commands change `scientificDataViewer.python.useExtensionOwnEnvironment`; **Toggle Dev Mode** changes `scientificDataViewer.devMode`. |

The global storage folder is `~/.config/Code/User/globalStorage/eschalk0.scientific-data-viewer/` on Linux; other systems are listed in [Python environment](python-environment.md#where-it-lives). uv keeps its own cache and Python installations in its own folders.

The Python backend opens data files for reading and does not write next to them: plots are drawn in memory, ZIP archives are read in place, and cfgrib is told not to write `.idx` index files (`indexpath=""`). The Python libraries can keep their own caches (matplotlib's font cache, for example), as they do outside VS Code.

An exported page is a standalone HTML file that holds the structure, attributes, small values and plots shown in the viewer, and the paths of the file. Check its content before you share it.

## Security choices

- **No shell.** Every program (Python, uv, pip) is started with an argument list, without a shell. File names with spaces or special characters are passed as they are and cannot run other commands.
- **A closed page.** The viewer page has a Content Security Policy that blocks every source except the extension's own script, style and font files, and inline images (the plots). It loads nothing from the internet.
- **Three commands from the page.** The page can ask the extension host to run only three commands: show the logs, show the settings, and install packages. The package names are checked first: only plain requirement strings such as `zarr>=3` are accepted, never pip options.
- **Saved files stay where expected.** The file names sent by the page for saved plots are checked: no absolute path, no `..`.
- **Interpreter and engine options from your user settings only.** `scientificDataViewer.python.overridePythonInterpreter` chooses the program the extension runs, and `scientificDataViewer.engineBackendKwargs` passes options to the libraries that read files. Both are machine-scoped and read from your user settings only. A workspace `.vscode/settings.json`, which comes with a cloned repository, cannot set them.
- **A short list of engine options.** `engineBackendKwargs` accepts only the keys listed in [Extra engine options](opening-files.md#extra-engine-options-enginebackendkwargs). Keys that write files, reach the network or take credentials (`mode`, `storage_options`, `lock`, `indexpath`...) are refused and reported.
- **Your interpreters are not changed silently.** The extension installs packages into an interpreter of yours only when you click an **Install** link or button. It never rebuilds or upgrades an interpreter it did not create.

## Limits and timeouts

| What                            | Limit                                                                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Reading the structure of a file | 5 minutes, then the process is stopped (no setting).                                                                               |
| One plot                        | `scientificDataViewer.plotTimeoutMs`, default 20000 ms (from 1000 to 600000).                                                      |
| **Plot all**                    | 5 plots at the same time.                                                                                                          |
| File size                       | `scientificDataViewer.maxFileSize` (MB); folders are not checked.                                                                  |
| Values read when a file opens   | Variables up to `scientificDataViewer.smallVariableBytes` (default 1000 bytes), and date variables for their first and last dates. |
| Package check of an interpreter | 60 seconds.                                                                                                                        |

The rest of the data is read only when you plot, and only the selected part.

## Compatibility

| Item                            | Requirement                                                                                                                                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VS Code                         | 1.74 or newer. Also published on Open VSX for editors based on VS Code.                                                                                          |
| Your own Python interpreter     | Python 3.10 or newer, xarray 2024.10 or newer (2026.4 or newer recommended).                                                                                     |
| The extension's own environment | Python 3.13, `xarray>=2026.4.0`, `zarr>=3`, `h5netcdf>=1.8` and the other packages listed in [Packages it contains](python-environment.md#packages-it-contains). |
| uv                              | Any version on the `PATH` of VS Code, to create the extension's own environment.                                                                                 |
| Operating systems               | Linux, macOS and Windows. The Getting Started walkthrough was tested on Linux only.                                                                              |

The way the code is organised is described for contributors in [Architecture](../developer/architecture.md).
