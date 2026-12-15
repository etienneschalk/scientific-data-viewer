# Commands

This page lists every command of Scientific Data Viewer: its title in the Command Palette, its id, where it appears and when, and the Getting Started walkthrough that runs some of them. It is for users who prefer the keyboard or want to bind their own shortcuts.

The extension contributes **31 commands** (`contributes.commands` in `package.json`). In the Command Palette (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>, <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> on macOS) each title is shown after its category: type `Scientific Data Viewer` to list them.

## All commands

"Palette" says when the command is listed in the Command Palette. A command hidden from the palette still runs from the places in the last column.

| Command Palette title                                                    | Command id                                           | Palette                            | Also in                                                                                                 |
| ------------------------------------------------------------------------ | ---------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Scientific Data Viewer: Open Scientific Data Viewer                      | `scientificDataViewer.openViewer`                    | always                             | Explorer context menu of supported files                                                                |
| Scientific Data Viewer: Open Scientific Data Viewer for Selection        | `scientificDataViewer.openViewerMultiple`            | hidden                             | Explorer context menu of supported files                                                                |
| Scientific Data Viewer: Open Scientific Data Viewer (Folder)             | `scientificDataViewer.openViewerFolder`              | always                             | Explorer context menu of every folder                                                                   |
| Scientific Data Viewer: Open as Kerchunk / virtual Zarr                  | `scientificDataViewer.openAsKerchunk`                | always                             | Explorer context menu of `.json`, `.parquet`, `.parq` files                                             |
| Scientific Data Viewer: Open Remote Dataset (Zarr URL)...                | `scientificDataViewer.openRemoteDataset`             | always                             | link icon in the title bar of the **Remote Data (Zarr)** view; link of the empty view                   |
| Scientific Data Viewer: Add STAC Catalog...                              | `scientificDataViewer.remote.addCatalog`             | always                             | `+` in the title bar of the **Remote Data (Zarr)** view; link of the empty view                         |
| Scientific Data Viewer: Refresh Remote Data                              | `scientificDataViewer.remote.refresh`                | always                             | circular arrow in the title bar of the **Remote Data (Zarr)** view                                      |
| Scientific Data Viewer: Search Items...                                  | `scientificDataViewer.remote.search`                 | hidden                             | magnifier and context menu of a STAC API collection in the **Remote Data (Zarr)** view                  |
| Scientific Data Viewer: Advanced Search...                               | `scientificDataViewer.remote.advancedSearch`         | hidden                             | funnel and context menu of a STAC API collection in the **Remote Data (Zarr)** view                     |
| Scientific Data Viewer: Edit Search...                                   | `scientificDataViewer.remote.editSearch`             | hidden                             | pencil and context menu of the results of an advanced search                                            |
| Scientific Data Viewer: Copy Search as Python                            | `scientificDataViewer.remote.copySearchPython`       | hidden                             | context menu of the results of an advanced search                                                       |
| Scientific Data Viewer: Copy Search as curl                              | `scientificDataViewer.remote.copySearchCurl`         | hidden                             | context menu of the results of an advanced search                                                       |
| Scientific Data Viewer: Copy URL                                         | `scientificDataViewer.remote.copyUrl`                | hidden                             | context menu of the rows of the **Remote Data (Zarr)** view that have a URL                             |
| Scientific Data Viewer: Open Remote Zarr Asset                           | `scientificDataViewer.remote.openAsset`              | hidden                             | click on a Zarr asset or a **Recent** entry of the **Remote Data (Zarr)** view                          |
| Scientific Data Viewer: Load More                                        | `scientificDataViewer.remote.loadMore`               | hidden                             | click on **Load more…** in the **Remote Data (Zarr)** view                                              |
| Scientific Data Viewer: Add Credentials for a Remote Store...            | `scientificDataViewer.remote.addCredentials`         | always                             | `...` menu of the **Remote Data (Zarr)** view; **Add credentials** on the error page of a refused store |
| Scientific Data Viewer: Remove Credentials for a Remote Store...         | `scientificDataViewer.remote.removeCredentials`      | always                             | `...` menu of the **Remote Data (Zarr)** view                                                           |
| Scientific Data Viewer: Export Webview Content                           | `scientificDataViewer.exportWebview`                 | when a viewer is the active editor | export button of the viewer header                                                                      |
| Scientific Data Viewer: Expand All                                       | `scientificDataViewer.expandAll`                     | hidden                             | title bar of the **Scientific Data Structure** outline                                                  |
| Scientific Data Viewer: Open Sample File                                 | `scientificDataViewer.openSampleFile`                | always                             | walkthrough steps 2 and 3                                                                               |
| Scientific Data Viewer: Open Getting Started Walkthrough                 | `scientificDataViewer.openWalkthrough`               | always                             |                                                                                                         |
| Scientific Data Viewer: Set Up Extension-Managed Python Environment (uv) | `scientificDataViewer.setUpExtensionOwnEnvironment`  | always                             | walkthrough step 1                                                                                      |
| Scientific Data Viewer: Use My Own Python Interpreter                    | `scientificDataViewer.selectPythonInterpreter`       | always                             | walkthrough step 1                                                                                      |
| Scientific Data Viewer: Manage Extension Virtual Environment             | `scientificDataViewer.manageExtensionOwnEnvironment` | always                             |                                                                                                         |
| Scientific Data Viewer: Refresh Python Environment                       | `scientificDataViewer.refreshPythonEnvironment`      | always                             |                                                                                                         |
| Scientific Data Viewer: Install Python Packages                          | `scientificDataViewer.python.installPackages`        | hidden                             | install links of the viewer's error panel and plot errors                                               |
| Scientific Data Viewer: Run Healthcheck                                  | `scientificDataViewer.healthcheck`                   | always                             | status bar item `SDV ...`, walkthrough step 1                                                           |
| Scientific Data Viewer: Show Extension Logs                              | `scientificDataViewer.showLogs`                      | always                             | link in the viewer's error panel                                                                        |
| Scientific Data Viewer: Show Settings                                    | `scientificDataViewer.showSettings`                  | always                             | link in the viewer's error panel, walkthrough step 4                                                    |
| Scientific Data Viewer: Open Developer Tools                             | `scientificDataViewer.openDeveloperTools`            | always                             |                                                                                                         |
| Scientific Data Viewer: Toggle Dev Mode                                  | `scientificDataViewer.toggleDevMode`                 | always                             |                                                                                                         |

No command is placed in the editor title bar or in the editor context menu, and the extension contributes no keyboard shortcut. The title bars of the **Scientific Data Structure** outline and of the **Remote Data (Zarr)** view have their own buttons. See [Keyboard shortcuts](#keyboard-shortcuts) to add your own.

## Open files

These commands open a file in a viewer tab. Clicking a supported file in the Explorer also opens it, without any command; every way to open a file is described in [Opening files](opening-files.md).

| Command                                       | What it does                                                                                                                                                                                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open Scientific Data Viewer**               | From the Command Palette: a file picker opens, filtered on the supported file types; you can select several files, each opens in its own tab. From the Explorer context menu: opens the file you right-clicked. |
| **Open Scientific Data Viewer for Selection** | Explorer context menu only: opens every selected file or folder, each in its own tab.                                                                                                                           |
| **Open Scientific Data Viewer (Folder)**      | From the Command Palette: a folder picker (several folders allowed). From the Explorer context menu: the folder you right-clicked. For Zarr stores kept as folders.                                             |
| **Open as Kerchunk / virtual Zarr**           | Experimental. Opens a Kerchunk reference file (JSON or Parquet) as a virtual Zarr store. From the Command Palette, the picker is filtered on `json`, `parquet`, `parq`. Needs the `kerchunk` Python package.    |

Where the Explorer context menu items appear, in plain words:

- **Open Scientific Data Viewer** and **Open Scientific Data Viewer for Selection**: on files whose extension is `.nc`, `.nc4`, `.netcdf`, `.cdf`, `.h5`, `.hdf5`, `.zarr`, `.zip`, `.grib`, `.grib2`, `.grb`, `.grb2`, `.tif`, `.tiff`, `.geotiff`, `.jp2` or `.jpeg2000`.
- **Open Scientific Data Viewer (Folder)**: on every folder. A menu cannot look inside a folder, and a Zarr store is recognized by its metadata files (`zarr.json`, `.zgroup`), not by its name.
- **Open as Kerchunk / virtual Zarr**: on `.json`, `.parquet` and `.parq` files. Ordinary JSON files keep their usual editor.

When a file is already open in a viewer, these commands bring that tab to the front instead of opening a second one, unless the setting [`scientificDataViewer.allowMultipleTabsForSameFile`](settings.md#scientificdataviewerallowmultipletabsforsamefile) is on.

## Remote data

These commands open Zarr stores that stay on a server, and manage the **Remote Data (Zarr)** view of the **Scientific Data Viewer** side bar (its icon in the Activity Bar). The task is described in [Remote data](remote-data.md).

| Command                                            | What it does                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open Remote Dataset (Zarr URL)...**              | Asks for the URL of a Zarr store (`https://`, `http://`, `s3://`, `gs://`) and opens it in a viewer tab. The box starts with the clipboard when it holds a URL. A store already open comes to the front. The store is added to **Recent**. See [Open a store by URL](remote-data.md#open-a-store-by-url).                                                                                      |
| **Add STAC Catalog...**                            | Asks for the URL of a STAC API or a static `catalog.json`, then a name, and adds them to `scientificDataViewer.remote.catalogs` in your user settings. See [Add or remove a catalog](remote-data.md#add-or-remove-a-catalog).                                                                                                                                                                  |
| **Refresh Remote Data**                            | Forgets what the view loaded and loads the catalogs again. Use it after a network error (`Could not load: ...`).                                                                                                                                                                                                                                                                               |
| **Search Items...**                                | Searches the items of a collection of a STAC API: period, area (`west,south,east,north`) and order (most recent or least cloudy first). Runs from the magnifier of the collection row or its context menu. See [Search a collection](remote-data.md#search-a-collection).                                                                                                                      |
| **Advanced Search...**                             | Opens a tab to search a collection with a form (period, box or polygon, filters on the collection's properties, sort) and the CQL2 text filter it writes, editable both ways. Only for catalogs that take CQL2 text filters (EOPF); for the others it says `<catalog> does not take CQL2 text filters: use Search Items... instead`. See [Advanced Search](remote-data.md#advanced-search).    |
| **Edit Search...**                                 | On the results of an advanced search: opens the tab of their collection with their query.                                                                                                                                                                                                                                                                                                      |
| **Copy Search as Python**, **Copy Search as curl** | On the results of an advanced search: copies the same query as pystac-client code or as a curl command.                                                                                                                                                                                                                                                                                        |
| **Copy URL**                                       | Context menu of a catalog, collection, item, asset or **Recent** entry: copies its URL and says `Copied: <URL>`.                                                                                                                                                                                                                                                                               |
| **Open Remote Zarr Asset**, **Load More**          | Internal: run by a click on a Zarr asset or a **Recent** entry, and on **Load more…**. Not in the Command Palette.                                                                                                                                                                                                                                                                             |
| **Add Credentials for a Remote Store...**          | Asks for a bucket (`s3://bucket`, `gs://bucket`) or a server (`https://host`), then a token, a user and password, or S3 access keys, and saves them in the secret storage of VS Code. From the **Add credentials** button of an error page, the target is that of the tab's store, and the tab reloads once they are saved. See [Stores behind a login](remote-data.md#stores-behind-a-login). |
| **Remove Credentials for a Remote Store...**       | Lists the targets with saved credentials and deletes the one you pick.                                                                                                                                                                                                                                                                                                                         |

## The viewer and its outline

| Command                    | What it does                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Export Webview Content** | Saves the active viewer as a self-contained HTML file (a save dialog asks where). Listed in the Command Palette only while a viewer is the active editor: a tab of the Scientific Data Viewer, or a file open in one of its eight editors (NetCDF, CDF, HDF5, Zarr, GRIB, GeoTIFF, JPEG-2000, Kerchunk). Same as the export button of the viewer header: see [Export the page](exploring-data.md#export-the-page). |
| **Expand All**             | Button with the expand icon in the title bar of the **Scientific Data Structure** outline (Scientific Data Viewer side bar). Opens every entry of the outline. Shown only when `scientificDataViewer.outlineEnabled` is on. The title bar also has VS Code's own **Collapse All** button.                                                                                                                          |

## Python environment

The viewer reads files with xarray in Python. [Python environment](python-environment.md) explains how the interpreter is chosen; these commands act on it.

| Command                                              | What it does                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Set Up Extension-Managed Python Environment (uv)** | Creates the extension's own environment with [uv](https://docs.astral.sh/uv/getting-started/installation/) if there is none (Python 3.13 and every package the viewer uses; it can take a few minutes, with a progress notification), then turns on `scientificDataViewer.python.useExtensionOwnEnvironment`. An existing environment is reused.                                |
| **Use My Own Python Interpreter**                    | Opens **Python: Select Interpreter** of the Python extension. If `scientificDataViewer.python.overridePythonInterpreter` is set, it opens that setting instead (it wins over any selection). If the extension's own environment was on, it is turned off first (the environment stays on disk). Without the Python extension, it opens the `overridePythonInterpreter` setting. |
| **Manage Extension Virtual Environment**             | A menu for the extension's own environment. Without one: **Create** or **Cancel**. With one: **Update Packages**, **Recreate** (delete and rebuild from scratch, for a broken environment), **Delete**, **Open in Explorer** (its folder in the system file manager), **Information** (details in a new editor tab), **Cancel**.                                                |
| **Refresh Python Environment**                       | Looks for the interpreter again, checks its packages, then reloads the viewers that show an error. Ends with the message `Python environment refreshed!`. Useful after installing packages outside VS Code.                                                                                                                                                                     |
| **Install Python Packages**                          | Not in the Command Palette: it needs a list of packages. The viewer runs it from its install links (for example **Install xarray**, **Install matplotlib**) and installs them in the interpreter in use.                                                                                                                                                                        |
| **Run Healthcheck**                                  | Checks the Python environment, the packages, the configuration, the open viewers (and those showing an error) and the memory use, and opens the report as an untitled Markdown file (`SDV-Healthcheck-<time>.md`). The status bar item `SDV <source>` (bottom right; a check mark, a cross or a question mark for ready, not ready, not checked yet) runs it on click.          |

## Diagnostics and development

| Command                  | What it does                                                                                                                                                                                                                                                                |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Show Extension Logs**  | Opens the **Output** panel on the channel **Scientific Data Viewer**: what the extension and its Python processes did. Lines starting with `[uv]` are about the extension's own environment. Attach these logs to a bug report (see [Troubleshooting](troubleshooting.md)). |
| **Show Settings**        | Opens the Settings editor filtered on `scientificDataViewer` (see [Settings](settings.md)).                                                                                                                                                                                 |
| **Open Developer Tools** | Opens the developer tools of the webview (VS Code command `workbench.action.webview.openDeveloperTools`): the console of the viewer page.                                                                                                                                   |
| **Toggle Dev Mode**      | Switches `scientificDataViewer.devMode` in your user settings and says the new state, for example `Dev Mode enabled. Extension logs and developer tools will open automatically when opening scientific data files.`                                                        |

## Getting Started walkthrough

The walkthrough **Get Started with Scientific Data Viewer** (id `gettingStarted`) leads a new user from Python setup to a first plot with a sample file shipped with the extension. Open it with **Scientific Data Viewer: Open Getting Started Walkthrough**, or with **Help: Welcome** and then the list of walkthroughs. VS Code ticks each step when its goal is reached. The tutorial [Getting started](getting-started.md) follows the same path with more explanations.

| Step                        | Buttons and links                                                                                                                                                                                  | Ticked when                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| 1. **Set up Python**        | **Let the Extension Manage Python (uv)** (runs **Set Up Extension-Managed Python Environment (uv)**), **Use My Own Interpreter** (runs **Use My Own Python Interpreter**), **Run the healthcheck** | the viewer finds a Python interpreter with xarray |
| 2. **Open the sample file** | **Open Sample File**                                                                                                                                                                               | the command **Open Sample File** runs             |
| 3. **Explore and plot**     | **Open Sample File**                                                                                                                                                                               | your first plot is drawn                          |
| 4. **Learn more**           | **Show Settings**, **Open the Documentation** (the README on GitHub)                                                                                                                               | the step is opened                                |

**Open Sample File** copies `sample_climate.nc` (about 40 KB, synthetic CF data: monthly temperature maps of 2020, their global mean and a `stations` group) to the extension's storage folder, then opens the copy in the NetCDF viewer. Plots you save from it are written next to the copy, not in the extension's install folder.

## Keyboard shortcuts

The extension defines no shortcut. To add one, run **Preferences: Open Keyboard Shortcuts**, search for `Scientific Data Viewer`, and set a key on the command. Or add an entry to `keybindings.json` (**Preferences: Open Keyboard Shortcuts (JSON)**), with a `when` clause if the command needs an open viewer:

```json
[
  {
    "key": "ctrl+alt+e",
    "command": "scientificDataViewer.exportWebview",
    "when": "activeCustomEditorId == 'netcdfEditor'"
  },
  {
    "key": "ctrl+alt+o",
    "command": "scientificDataViewer.openViewer"
  }
]
```

The custom editor ids are `netcdfEditor`, `cdfEditor`, `hdf5Editor`, `zarrEditor`, `gribEditor`, `geotiffEditor`, `jp2Editor` and `kerchunkEditor`. A viewer opened by a command (not by a click in the Explorer), and every remote store, is a webview panel instead: its `when` clause is `activeWebviewPanelId == 'scientificDataViewer.defaultWebviewPanel'`.

Keys that work inside a viewer, without any setting:

| Key                          | Where                           | Effect                                                                      |
| ---------------------------- | ------------------------------- | --------------------------------------------------------------------------- |
| <kbd>Ctrl</kbd>+<kbd>F</kbd> | anywhere in the viewer          | find text in the page                                                       |
| <kbd>Enter</kbd>             | a text box of the plot settings | plot (same as the **Create Plot** or **Plot group** button of the settings) |
| <kbd>Escape</kbd>            | the plot settings               | close them                                                                  |

The outline uses one more command id, `scientificDataViewer.scrollToHeader`, to scroll the viewer when you click an entry. It is not a contributed command and is not listed in the Command Palette.
