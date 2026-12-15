# How it works

This page explains what the extension runs on your machine, what it sends over the network, which files it writes and which security choices it makes. It describes version 0.15.0; each statement comes from the code of that version.

## Three parts

![Three processes: the webview, the extension host and one Python process per request](../architecture/svg/processes.svg)

The extension runs in three parts:

- **The viewer page** is a webview: a sandboxed web page inside VS Code. It shows the file and the plots. It cannot read files or start programs; it sends requests to the extension host and receives the answers.
- **The extension host** is the Node.js process where VS Code runs extensions. It chooses the Python interpreter, starts the Python process for each request and passes the answers back to the page.
- **The Python backend** is a short-lived process started for each request: once to read the structure of the file (`info`), once per plot (`plot`). It runs `python/get_data_info.py` from the extension folder with the chosen interpreter, opens the file with xarray, prints one line of JSON on its standard output and exits. Its log goes to standard error, which the extension copies to the Output channel.

Opening a file starts one `info` process. **Create Plot** starts one `plot` process, which returns the image as a PNG. A plot that takes longer than `scientificDataViewer.plotTimeoutMs` (default 20000 ms), or that you cancel, is stopped: the process gets `SIGTERM`, then `SIGKILL` 1 second later. Closing a tab stops the processes of that tab.

The page never receives the arrays of the file: only the text and HTML of the structure, the small values and the PNG images.

The extension host also runs the **Remote Data (Zarr)** view. It requests the STAC catalogs itself, with the `https` module of Node.js, and needs no Python: Python starts only when a store is opened.

## Why Python and xarray

Scientific formats need libraries that exist in Python and not in Node.js: netCDF-C, HDF5, eccodes, GDAL. xarray gives one interface over all of them, and the viewer shows the same objects you get in a Python session. The **How this file was opened** block of the viewer gives the xarray call, so you can open the file the same way in your own code.

## What uses the network

Network access happens only in these cases:

| When                                                                                                              | Program                                          | What it downloads                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| You unfold a catalog, a collection or an item of the **Remote Data (Zarr)** view, click **Load more…**, or search | the extension host (Node.js)                     | The STAC documents (JSON) of the catalogs of `scientificDataViewer.remote.catalogs`, and of the links they hold: a GET per row, a POST for a search.                                                                                                                               |
| You open a remote store, or plot one                                                                              | Python (fsspec and aiohttp; obstore for S3 keys) | The metadata of the store and the values of its small variables, then the chunks each plot needs, within the [download budget](remote-data.md#the-download-budget). For an `s3://` URL, first a HEAD request to `https://s3.amazonaws.com/<bucket>`, for the region of the bucket. |
| A `*.blob.core.windows.net` store refuses an anonymous request                                                    | Python                                           | A read token from `https://planetarycomputer.microsoft.com/api/sas/v1/token/<account>/<container>`: the request names the account and the container. See [Microsoft Planetary Computer](remote-data.md#microsoft-planetary-computer).                                              |
| You set up the extension's own environment, or turn on `useExtensionOwnEnvironment` without an environment        | uv                                               | Python 3.13 (`uv python install 3.13`, unless uv already has it) and the packages of the environment.                                                                                                                                                                              |
| At start, when a new extension version needs a rebuild of its environment                                         | uv                                               | The same.                                                                                                                                                                                                                                                                          |
| **Manage Extension Virtual Environment** → **Update Packages** or **Recreate**                                    | uv                                               | Package metadata (`uv pip list --outdated`) and newer packages.                                                                                                                                                                                                                    |
| You click an **Install** link or button                                                                           | pip or uv                                        | The package named on the button.                                                                                                                                                                                                                                                   |
| You open Kerchunk references that point to remote files                                                           | Python (kerchunk, fsspec)                        | The chunks read from those files.                                                                                                                                                                                                                                                  |

uv and pip use their own configuration and package index, and the environment variables of VS Code (including proxy variables). The extension does not change them. The same goes for the Python process that reads remote stores (`HTTPS_PROXY`, `NO_PROXY`). The catalog requests of the extension host follow the proxy settings of VS Code. See [Behind a proxy](remote-data.md#behind-a-proxy).

Catalog and store requests carry the header `User-Agent: scientific-data-viewer`, without a version or anything about you. Catalogs are requested without credentials; a store gets the credentials you saved for it, and no other (see [Credentials](#credentials)).

Links in the viewer, in the error page and in notifications (uv installation page, GitHub issues, Getting Started wiki) open in your browser only when you click them.

The Python extension (`ms-python.python`), when installed, is a separate extension with its own network use.

## No telemetry

The extension collects no usage data and sends nothing about you, your files or your machine. It contains no telemetry module and has no runtime npm dependencies: it uses only the VS Code API and Node.js built-in modules. Bug reports are sent only by you, through the GitHub issue templates.

## Files it writes

| What                                   | Where                                                                                                                                              | When                                                                                                                                                                                                                          |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The extension's own Python environment | `python-environment` in the extension's global storage, with `sdv-environment.json` inside, and `python-environment.previous` during a rebuild     | Set up, rebuild, **Update Packages**, **Recreate**, **Install** links when it is in use.                                                                                                                                      |
| The walkthrough sample                 | `samples/sample_climate.nc` in the extension's global storage                                                                                      | **Open Sample File**, when the copy is missing or differs.                                                                                                                                                                    |
| Saved plots                            | `sdv-plots/<data file name>/<group path>/<variable>_<YYYY-MM-DDTHH-MM-SS>.png`, next to the data file                                              | **Save** or **Save all plots** in the viewer.                                                                                                                                                                                 |
| Plots of a remote store                | `sdv-plots/<store name>/<group path>/<variable>_<YYYY-MM-DDTHH-MM-SS>.png`, in the first folder of the workspace, or in your home folder           | **Save** or **Save all plots** in the viewer of a remote store.                                                                                                                                                               |
| Plots saved elsewhere                  | The path you choose (proposed: the same `sdv-plots` folder)                                                                                        | **Save As...**                                                                                                                                                                                                                |
| Plots opened in an image tab           | The same relative name, in the temporary folder of your system                                                                                     | **Open** next to a plot.                                                                                                                                                                                                      |
| Exported page                          | The path you choose (proposed: `<data file name>_webview_<time>.html` next to the data file; for a remote store, in the folder used for its plots) | **Export Webview Content**.                                                                                                                                                                                                   |
| Credentials of remote stores           | The secret storage of VS Code (the keychain of your operating system)                                                                              | **Add Credentials for a Remote Store...**; **Remove Credentials for a Remote Store...** deletes them.                                                                                                                         |
| Recent remote stores (10 at most)      | The global state of VS Code, on this machine                                                                                                       | Each remote store you open.                                                                                                                                                                                                   |
| Settings                               | Your user settings                                                                                                                                 | The environment commands change `scientificDataViewer.python.useExtensionOwnEnvironment`; **Toggle Dev Mode** changes `scientificDataViewer.devMode`; **Add STAC Catalog...** changes `scientificDataViewer.remote.catalogs`. |

The global storage folder is `~/.config/Code/User/globalStorage/eschalk0.scientific-data-viewer/` on Linux; other systems are listed in [Python environment](python-environment.md#where-it-lives). uv keeps its own cache and Python installations in its own folders.

The Python backend opens data files for reading and does not write next to them: plots are drawn in memory, ZIP archives are read in place, remote stores are opened read-only and not copied to disk, and cfgrib is told not to write `.idx` index files (`indexpath=""`). The Python libraries can keep their own caches (matplotlib's font cache, for example), as they do outside VS Code.

An exported page is a standalone HTML file that holds the structure, attributes, small values and plots shown in the viewer, and the path of the file or the URL of the store. Check its content before you share it.

## Credentials

Stores behind a login use credentials you save by hand, one set per bucket (`s3://bucket`, `gs://bucket`) or server (`https://host[:port]`). How to save them: [Stores behind a login](remote-data.md#stores-behind-a-login).

- **Where they are kept.** In the secret storage of VS Code, which uses the keychain of your operating system. Never in `settings.json`, in **Recent**, in the logs, in the open report or in an exported page.
- **How Python gets them.** The extension adds the credentials of one target, the target of the store being read, to the environment of that Python process (the variable `SDV_REMOTE_CREDENTIALS`), never to its command line. A process for a local file, or for a store of another target, gets none. Python checks the target again and ignores credentials of another target.
- **Where they are sent.** A token goes in the header `Authorization: Bearer`, a user and password in HTTP Basic authentication, to the server of the store only: aiohttp drops the header when the store redirects to another host. S3 keys sign the requests (AWS Signature V4, through obstore): the secret key itself is not sent. A token or a password goes over `http://` to this machine only; another `http://` server can get S3 keys only.
- **What is not read.** The extension never reads the files of other tools (`~/.aws/credentials`, `.netrc`, `gcloud` logins), and catalogs never bring credentials. The Python process turns off aiohttp's own reading of `~/.netrc`.
- **What is shown.** **How this file was opened** names the target (`credentials of https://host`), never the secret. A token, password or secret key is masked while you type it.

## Security choices

- **No shell.** Every program (Python, uv, pip) is started with an argument list, without a shell. File names with spaces or special characters are passed as they are and cannot run other commands.
- **A closed page.** The viewer page has a Content Security Policy that blocks every source except the extension's own script, style and font files, and inline images (the plots). It loads nothing from the internet.
- **Four commands from the page.** The page can ask the extension host to run only four commands: show the logs, show the settings, install packages, and add credentials. The package names are checked first: only plain requirement strings such as `zarr>=3` are accepted, never pip options. For credentials, the extension ignores what the page sends: it asks you for the credentials of the tab's own store.
- **Saved files stay where expected.** The file names sent by the page for saved plots are checked: no absolute path, no `..`.
- **Interpreter, engine options and catalogs from your user settings only.** `scientificDataViewer.python.overridePythonInterpreter` chooses the program the extension runs, `scientificDataViewer.engineBackendKwargs` passes options to the libraries that read files, and `scientificDataViewer.remote.catalogs` lists the URLs the Remote Data view requests. All three are machine-scoped and read from your user settings only. A workspace `.vscode/settings.json`, which comes with a cloned repository, cannot set them.
- **Catalogs cannot reach your network.** The links and redirects of a public catalog to `localhost`, `10.x`, `172.16-31.x`, `192.168.x`, `169.254.x` (cloud metadata) or local IPv6 addresses are not followed. A catalog you add on such an address may link inside it. A URL you type yourself may point anywhere, local test servers included. The address is judged from the URL only: a public host name that points to a private address is not detected.
- **No credentials in URLs.** The URL box refuses `user:password@`, which would show in the tab title, **Recent**, the logs and the open report.
- **A short list of engine options.** `engineBackendKwargs` accepts only the keys listed in [Extra engine options](opening-files.md#extra-engine-options-enginebackendkwargs). Keys that write files, reach the network or take credentials (`mode`, `storage_options`, `lock`, `indexpath`...) are refused and reported.
- **Your interpreters are not changed silently.** The extension installs packages into an interpreter of yours only when you click an **Install** link or button. It never rebuilds or upgrades an interpreter it did not create.

## Limits and timeouts

| What                            | Limit                                                                                                                              |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Reading the structure of a file | 5 minutes, then the process is stopped (no setting).                                                                               |
| One plot                        | `scientificDataViewer.plotTimeoutMs`, default 20000 ms (from 1000 to 600000).                                                      |
| **Plot all**                    | 5 plots at the same time.                                                                                                          |
| File size                       | `scientificDataViewer.maxFileSize` (MB); folders and remote stores are not checked.                                                |
| Data read by one remote plot    | `scientificDataViewer.remote.maxDownloadMB`, default 64 MB (10^6 bytes), estimated before reading and counted while reading.       |
| One catalog request             | 30 seconds, 20 MB per document, 5 redirects.                                                                                       |
| Remote Data view                | 20 items per page (**Load more…** for the next page); 10 stores in **Recent**; 10 variables in a tooltip.                          |
| Values read when a file opens   | Variables up to `scientificDataViewer.smallVariableBytes` (default 1000 bytes), and date variables for their first and last dates. |
| Package check of an interpreter | 60 seconds.                                                                                                                        |

The rest of the data is read only when you plot, and only the selected part.

## Compatibility

| Item                            | Requirement                                                                                                                                                                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VS Code                         | 1.74 or newer. Also published on Open VSX for editors based on VS Code.                                                                                                                                                                             |
| Your own Python interpreter     | Python 3.10 or newer, xarray 2024.10 or newer (2026.4 or newer recommended). Zarr: Python 3.11 or newer, zarr-python 3, xarray 2025.3 or newer. Remote stores: also `fsspec` and `aiohttp`; with S3 keys, `obstore` and zarr-python 3.0.7 or newer. |
| The extension's own environment | Python 3.13, `xarray>=2026.4.0`, `zarr>=3`, `h5netcdf>=1.8`, `fsspec`, `aiohttp`, `obstore` and the other packages listed in [Packages it contains](python-environment.md#packages-it-contains).                                                    |
| uv                              | Any version on the `PATH` of VS Code, to create the extension's own environment.                                                                                                                                                                    |
| Operating systems               | Linux, macOS and Windows. The Getting Started walkthrough was tested on Linux only.                                                                                                                                                                 |

The way the code is organised is described for contributors in [Architecture](../developer/architecture.md).
