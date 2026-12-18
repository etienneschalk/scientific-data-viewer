# Architecture

How Scientific Data Viewer is built: the processes, where the code for each job lives, the rules the code keeps, and the concerns that cross module borders. For contributors who know TypeScript or Python; the generated diagrams are in [docs/architecture/](../architecture/README.md).

## Bird's-eye view

A scientist opens a NetCDF, CDF, HDF5, Zarr, GRIB, GeoTIFF, JPEG-2000 or Kerchunk file in VS Code and wants to see its structure (groups, dimensions, coordinates, variables, attributes) and quick plots without writing code. The extension does not read any data format itself. xarray, in the user's Python or in an environment the extension creates with uv, opens the file; the extension shows what xarray reports and the PNG plots matplotlib draws. Since 0.15.0 the same viewer also shows Zarr stores opened by URL (`https://`, `http://`, `s3://`, `gs://`), which the backend reads over HTTP, and the Remote Data view, in the extension's own side bar, finds such stores in public STAC catalogs.

Three processes take part:

| Process                  | Code                                                                                                          | Lifetime                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Extension host (Node.js) | `src/` except `src/panel/webview/`, compiled by `tsc` to `out/src/` (entry `out/src/extension.js`)            | The VS Code window. Shared with every other extension.                              |
| Webview (sandboxed page) | `src/panel/webview/*.ts`, bundled by esbuild to `out/webview/webview.js`, plus `src/panel/webview/styles.css` | One page per viewer tab, kept alive while hidden (`retainContextWhenHidden: true`). |
| Python backend           | `python/get_data_info.py` and the package `python/sdv_backend/`                                               | One short-lived process per load or plot. Nothing stays resident.                   |

![Three processes, two boundaries](../architecture/svg/processes.svg)

They talk across two boundaries:

1. **Webview and host: the webview protocol.** JSON objects posted with `postMessage`. The webview sends requests (`{type: 'request', id, command, payload}`) and gets exactly one response per request id (`{type: 'response', requestId, success, payload?, error?}`). The host never sends requests; it emits events (`{type: 'event', event, payload}`), for example `dataLoaded` after each load. Both maps are typed in `src/panel/communication/MessageTypes.ts` (`Requests`, `Events`); the host side is `MessageBus`, the webview side is `WebviewMessageBus` in `src/panel/webview/bus.ts`. Every message is listed in [protocols](../agents/protocols.md).
2. **Host and Python: one command line in, one JSON line out.** `DataProcessor` turns the settings and the plot request into argv (`buildGetDataInfoCliArgs`, `buildCreatePlotCliArgs`). `PythonManager.executePythonFile` runs `<interpreter> python/get_data_info.py info|plot <file or URL> [flags]` through `runProcess`, without a shell. The script prints one JSON line on stdout, `{"result": {...}}` or `{"error": ...}`, and exits. Its log lines go to stderr and are copied to the extension's Output channel. Settings reach Python only as CLI flags: the backend reads no VS Code configuration. The one input outside the command line is the environment variable `SDV_REMOTE_CREDENTIALS`, which carries the saved credentials of a remote store: the command line is written to the log, the environment is not.

Two connections reach the network, both outside these boundaries: the backend reads remote stores over HTTP (fsspec and aiohttp, or obstore with S3 keys), and the extension host reads STAC catalog documents for the Remote Data view (`src/remote/stac.ts`, Node's `https` module). The webview reaches nothing.

### Life of a file, in five steps

1. VS Code activates the extension (activation events `onLanguage:*` for the supported languages). `activate` in `src/extension.ts` creates `PythonManager` and `DataProcessor`, starts the interpreter selection, and registers one `ScientificDataEditorProvider` for the 8 custom editor view types of `package.json`.
2. When a file opens, `ScientificDataEditorProvider.resolveCustomEditor` waits for `PythonManager.waitForInitialization()`, then wraps the editor's webview in a `DataViewerPanel`. Commands such as Open Scientific Data Viewer go through `DataViewerPanel.createOrReveal` instead.
3. The panel's `UIController` writes the page skeleton (`HTMLGenerator.generateMainHTML`) and calls `loadFile`, which runs the `info` subcommand.
4. The host emits `dataLoaded` with the backend result; `displayAll` in `src/panel/webview/render/dataInfo.ts` renders the page, and `HeaderExtractor` builds the outline tree.
5. A click on Create Plot sends a `createPlot` request with an `operationId`. The host runs the `plot` subcommand and answers with a base64 PNG and the layout the backend chose; the webview shows it as a `data:` image.

The diagrams [Opening a file](../architecture/README.md#5-opening-a-file) and [Creating and cancelling a plot](../architecture/README.md#6-creating-and-cancelling-a-plot) draw these two flows step by step.

### Life of a remote store

A remote store takes the same five steps, with these differences:

1. **Open Remote Dataset (Zarr URL)...** (`promptRemoteDatasetUri` in `src/common/remote.ts`) or a click on a Zarr asset of the Remote Data view (`RemoteDataProvider.assetUri`) gives a `vscode.Uri` whose scheme is `https`, `http`, `s3`, `gs` or `gcs`. No custom editor and no new location type: the URI is the tab's identity, and `isRemoteUri` tells it from a file. An asset inside a product carries the group to reveal as its fragment (`….zarr#/measurements/reflectance/r10m`).
2. `registerRemoteDataView` puts the URL, without fragment, first in Recent, then calls `DataViewerPanel.createOrReveal` like the other commands. A store already open is matched without the fragment: its tab is revealed and scrolled to the group (`revealGroup`).
3. `UIController.fetchDataInfo` skips the size check. `DataProcessor` passes `datasetLocation(uri)` (the URL without fragment) to the backend, and adds the credentials saved for the store's target to the run's environment (`CredentialStore.environmentFor`).
4. In Python, `cli.parse_location` makes the argument a `RemoteUrl`. `detect_file_format` returns "Zarr (remote)" (`remote_format_info`); `opening._open_remote` gives the store built by `remote_open_location` to the same `_open_with_engine` as a local Zarr store, so decoding settings, Reopen raw and the open report apply. Info runs as for a local store, without file size and without datetime min / max.
5. A plot also gets `--max-download-mb` (setting `remote.maxDownloadMB`). After the slices, `download_budget_refusal` estimates the bytes of the chunks the plot touches and refuses a plot above the budget before reading, with a list of cheaper plots. The webview shows the same estimate next to Create Plot, before the click (`plotEstimate`).

Details: [extension host](extension-host.md#remote-data-view), [webview](webview.md#what-a-plot-reads-remote-stores), [Python backend](python-backend.md#remote-stores), and the design with its measurements: [docs/design/REMOTE_ZARR.md](../design/REMOTE_ZARR.md).

## Codemap

Where to look for the code that does a given job. Names, not links: search for them. The full file list is in [codebase map](../agents/codebase-map.md).

### Extension host: `src/`

![Extension host modules](../architecture/svg/host-modules.svg)

- **`src/extension.ts`**: `activate` / `deactivate`. Creates the managers and the `CredentialStore`, registers 19 commands (18 contributed in `package.json`, plus the internal `scientificDataViewer.scrollToHeader` used by the outline), the custom editors, the outline view and the listeners for configuration, workspace folders and the Python extension. `registerRemoteDataView` and `registerCredentialCommands` add the view and its 9 commands: 28 commands, 27 of them contributed. Details in [extension host](extension-host.md).
- **`src/ScientificDataEditorProvider.ts`**: the read-only custom editor. One provider serves the 8 view types (`netcdfEditor`, `cdfEditor`, `hdf5Editor`, `zarrEditor`, `gribEditor`, `geotiffEditor`, `jp2Editor`, `kerchunkEditor`).
- **`src/DataViewerPanel.ts`**: one object per viewer tab, kept in a static map by panel id. Opens or reveals tabs, keeps the outline in step with the visible tab, disposes everything when the tab closes.
- **`src/panel/UIController.ts`**: the logic of one panel. Loads the file, answers every webview request (plot, abort, save, open, export, refresh, Reopen raw, notifications, allowlisted commands), tracks the backend runs of the panel.
- **`src/panel/communication/`**: `MessageTypes.ts` (the protocol types) and `MessageBus.ts` (`handle(command, handler)`, `emit(event, payload)`).
- **`src/panel/HTMLGenerator.ts`, `src/panel/WebviewAssets.ts`, `src/panel/ThemeManager.ts`**: the page skeleton with its Content-Security-Policy, reading the bundled script and stylesheet, and the theme rewrite of exported HTML.
- **`src/python/DataProcessor.ts`**: the argv builders and the two backend calls (`getDataInfo`, `createPlot`), plus `abortOperation`. For a remote store: the URL as location, `--max-download-mb` on plots, a 60 s minimum plot timeout, and the store's credentials in the run's environment.
- **`src/python/PythonManager.ts`**: which interpreter to use (override setting, then the extension's own uv environment, then the Python extension's interpreter, then `python3` / `python` on the PATH), the core package check, every Python subprocess, abort, and `parseScriptResult`.
- **`src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/ExtensionVirtualEnvironmentManagerUI.ts`, `src/python/officialPythonExtensionApiUtils.ts`**: the uv environment and its management menu, and the bridge to the official Python extension. See [Python environments](python-environments.md).
- **`src/outline/`**: `HeaderExtractor` turns the data info into a tree of headers; `OutlineProvider` shows it in the view "Scientific Data Structure" of the extension's side bar (view container `scientificDataViewer`).
- **`src/onboarding/`**: the Getting Started walkthrough commands (`openSampleFile`, `selectPythonInterpreter`, `openWalkthrough`).
- **`src/common/`**: `config.ts` (every setting getter, command ids), `Logger`, `ErrorBoundary`, `runProcess`, `PerformanceTimer`, `HealthcheckManager`, `vscodeutils` (notifications with Show Logs, package.json access, context keys), `remote.ts` (remote URIs: `isRemoteUri`, `datasetLocation`, `remoteUrlError`, `remoteSaveBase`, `promptRemoteDatasetUri`).
- **`src/remote/`**: the Remote Data (Zarr) view and the credentials. `stac.ts` is a small STAC client on Node's `http` / `https` (`fetchJson`, Zarr assets of an item, search body, `isPrivateHost`, `datacubeLines`); `RemoteDataView.ts` is the tree provider, its commands and Recent (in `globalState`); `credentials.ts` keeps credentials in VS Code's `SecretStorage` (`credentialTarget`, `CredentialStore`, the two prompts). See [extension host](extension-host.md#remote-data-view).
- **`src/cockpit/`**: the Cockpit view (0.16.0), first in the extension's side bar. `state.ts` computes the lamps, readouts and Running from what the host holds (pure); `CockpitView.ts` is the `WebviewViewProvider`: it checks the packages once the view has shown, posts the state on host events, sets the badge and runs only the commands of the control table of `src/shared/cockpit.ts`. Its page is `src/panel/webview/cockpit.ts` (bundle `out/webview/cockpit.js`).
- **`src/StatusBarItem.ts`, `src/types.ts`, `src/package-types.ts`**: the status bar item (`SDV <source>`, click focuses the cockpit), the backend JSON types, the typed parts of `package.json`.

### Webview: `src/panel/webview/`

![Webview bundle](../architecture/svg/webview-modules.svg)

- **`main.ts`**: entry point; one delegated listener per event type (click, change, input, keydown), dispatching on element ids and `data-action` attributes.
- **`bus.ts`**: `WebviewMessageBus`, the only module that calls `acquireVsCodeApi`. Request timeouts, and degraded mode when the page is opened in a browser.
- **`render/`**: `dataInfo.ts` (the whole page from `dataLoaded`), `variables.ts` (variable cards, attributes, CF flags), `representations.ts` (xarray HTML and text repr, Troubleshooting), `plotLayout.ts` (the line under a plot).
- **`plotParams.ts`**: the single table of plot parameters (`PLOT_PARAMETERS`). **`plotSettings.ts`**: the settings of each level and which level wins. **`plotEditor.ts`**: the settings editor, built on demand, and the summaries. **`changedFields.ts`**: outlines the fields set at the level shown. **`dimensionSlices.ts`**: the start / stop / step boxes and the slider.
- **`plotActions.ts`**: Create Plot, Cancel, Plot all, Plot group, Save, Save As, Open, Reset.
- **`errors.ts`, `export.ts`, `state.ts`, `theme.ts`, `util.ts`, `styles.css`**: error panel, HTML export, small shared state, High Contrast fix for the xarray repr, escaping and helpers, the stylesheet.

Details in [webview](webview.md).

### Shared by both sides: `src/shared/`

Pure modules with no imports at all (no DOM, no `vscode`): `ids.ts` (`joinId`, element ids used by the webview and the outline), `icons.ts` (`ICONS`, inline SVG), `time.ts` (`formatLoadTime`), `plotLayout.ts` (`CreatePlotResponse`, `PlotLayoutReport`), `flags.ts` (`FlagsInfo`, `isSafeFlagColor`).

### Python backend: `python/`

![Python backend packages](../architecture/svg/backend-packages.svg)

- **`get_data_info.py`**: the script the host runs. Refuses Python older than 3.10 with a JSON error, puts the package on `sys.path`, calls `sdv_backend.cli.main`.
- **`check_package_availability.py`**: prints which packages an interpreter can import; run by `PythonManager.checkPackagesAvailability`.
- **`sdv_backend/cli.py`**: argparse for `info` and `plot`, prints the JSON line. **`results.py`**: the result and error dataclasses. **`opening.py`**: `open_datatree_with_fallback`, `OpenedData`, the engine and `decode_times` fallbacks, `OpenReport`. **`decoding.py`**: decoders and `backend_kwargs`, with the allowlist of `engineBackendKwargs`. **`formats/`**: format detection, Zarr, Kerchunk, GeoTIFF. **`environment/`**: packages and engines. **`info/`**: `get_file_info`. **`plotting/`**: `create_plot`, layout, drawing, colormaps, log scale, flags. **`flags.py`**: CF flag parsing. **`remote.py`**: remote Zarr stores (`RemoteUrl`, the fsspec HTTP or obstore S3 store, credentials, Planetary Computer tokens, error messages, download budget and cheaper plots). **`_bootstrap.py`**: logging to stderr, the xarray version gate.

Details in [Python backend](python-backend.md) and [PLOTTING.md](../PLOTTING.md).

## Invariants

Rules the code keeps today. Each was checked in the code of 0.15.0 (unreleased); break one only on purpose. The list of hard rules with their history is in [invariants](../agents/invariants.md).

- **No shell.** The only `spawn` call in `src/` is in `src/common/runProcess.ts`, with `shell: false`. Python, pip and uv all run through `runProcess`; arguments reach the program unchanged, so file names never need quoting. `formatCommandForDisplay` only formats log lines.
- **The webview never reads files and never reaches the network.** Data arrives only in the `dataLoaded` event; plots arrive as base64 PNG in responses. The CSP starts with `default-src 'none'` and has no `connect-src`. Every file is written by the host (`savePlot`, `openPlot`, `exportWebview`), and file names coming from the webview pass `resolveWebviewFileName`, which rejects absolute paths and `..` segments.
- **The webview runs only four commands.** `executeCommand` requests are checked against `WEBVIEW_ALLOWED_COMMANDS` in `UIController.ts`: `scientificDataViewer.showLogs`, `scientificDataViewer.showSettings`, `scientificDataViewer.python.installPackages`, `scientificDataViewer.remote.addCredentials`. `PythonManager.installPackages` accepts only requirement specifiers (`isRequirementSpecifier`), never pip or uv options. For Add credentials, `handleExecuteCommand` ignores the webview's arguments, passes the panel's own store, and reloads the panel when credentials were saved.
- **No inline script and no inline event handler.** The CSP allows scripts only from the extension (`script-src` = `webview.cspSource`); every click goes through the delegated listener of `main.ts`. Inline styles stay allowed because the xarray HTML repr needs them.
- **File content is escaped before it becomes HTML.** Names, attributes, error messages and dimension names go through `escapeHtml` or `textContent`. The one exception is xarray's own HTML repr (`displayHtmlRepresentation`), which xarray escapes. File-derived values are compared in JavaScript (`findByData`), never put in a CSS selector.
- **No hard-coded colors.** Every color in `styles.css` is a `--vscode-*` theme variable or is derived from one with `color-mix()`. Hex and `rgba()` values appear only as fallbacks inside `var(--vscode-x, ...)` and in the tokens for webviews without `color-mix()`. The one color taken from outside the theme is a CF flag swatch, from the file's `flag_colors`, accepted only if `isSafeFlagColor` matches.
- **No emoji in the rendered page.** Icons are inline SVG from `src/shared/icons.ts`, colored with the text color. Emoji remain in log lines, the webview's developer console, the healthcheck report and some host notifications.
- **Settings are read in `src/common/config.ts`.** Behavior depends only on its getters. The two other `getConfiguration` calls are the healthcheck report, which dumps the whole `scientificDataViewer` section, and the fallback to the Python extension's `python.defaultInterpreterPath`. The webview reads no settings: it gets `getExtensionConfigForWebview()` in each `dataLoaded`.
- **Machine-scoped settings come from user settings only.** `python.overridePythonInterpreter`, `engineBackendKwargs` and `remote.catalogs` are read with `inspect(...).globalValue` (`remote.catalogs` falls back to its default list), so a cloned repository cannot choose the program the extension runs, the keywords passed to xarray or the URLs VS Code requests.
- **A public catalog never sends VS Code to a private address.** The Remote Data view neither requests nor opens a link to a private host (`isPrivateHost`: `localhost`, 127.x, 10.x, 172.16-31.x, 192.168.x, 169.254.x, 0.x, IPv6 loopback and local ranges) unless the catalog itself is on one (`privateOk`), and `fetchJson` does not follow a redirect from a public host to a private one (`redirectRefusal`). A URL the user types may be private: local test servers are legitimate.
- **Secrets stay in the secret storage.** Saved credentials live in VS Code's `SecretStorage` only (`CredentialStore`, one JSON map under the key `scientificDataViewer.remoteCredentials`): never in settings, `globalState`, a CLI argument, a log line, the open report or an exported page. A remote run gets the set of its own target only (`CredentialStore.environmentFor`), and the backend checks the target again (`credentials_for`). A URL with a user and password is refused (`remoteUrlError`), so none reaches a tab title, Recent or the logs. In Python, `Credentials.secret` is left out of `repr`, and `RemoteUrl` prints as its URL.
- **The host never opens data.** For a local file it only calls `stat` (size limit) and passes the path to Python; for a remote store it passes the URL and requests nothing. The one file it copies is the bundled sample (`prepareSampleFile`). Its only network requests are the STAC documents of the Remote Data view.
- **The webview bundle depends only on itself and `src/shared/`.** No `vscode` import, no import from the host modules, so the message protocol is the only runtime contract between the two sides.
- **No process-wide error hooks.** `ErrorBoundary` handles only errors passed to it; it never listens to `uncaughtException`, because the extension host is shared with other extensions.
- **Backend dependencies flow one way:** `cli → info / plotting → opening → formats → remote → environment`. `plotting` also imports `info.datatree` and `info.variables` (one sideways edge); `results`, `types`, `_bootstrap`, `decoding`, `flags` and `serialization` are leaves used at several levels. `remote` imports zarr, aiohttp and obstore inside the functions that need them, so a local file never needs them.
- **No runtime npm dependency.** The `.vsix` ships compiled code only; see [conventions](conventions.md) for the packaged file list.

## Cross-cutting concerns

### Errors

A failed load is caught in `UIController.loadFile` and passed to `ErrorBoundary.handleError` with the panel's component name (`UIController-<id>`). The panel registered a handler under that name; it emits the `error` event, and the webview's `displayGlobalError` shows the message, the backend suggestion and the error type with a list of troubleshooting links. Backend errors keep their `suggestion` and `error_type` through `BackendLoadError`. A remote store that cannot be opened gives a `RemoteOpenError` with its own suggestion (network, access refused, no store at the URL, no consolidated metadata); when it names Add credentials, the error page shows that button. A failed request (plot, save, export) becomes a response with `success: false`; the webview shows the message next to the variable. An error without a component handler goes to the global handler set in `activate` (a VS Code error notification). `ErrorBoundary` keeps the last 100 errors for the healthcheck report.

On the Python side, expected failures (file cannot be opened, variable cannot be plotted) are JSON `{"error": {...}}` with exit code 0. Unexpected exceptions still print `{"error": "<Type>: <message>"}` and exit 1. `parseScriptResult` turns a timeout, an abort, a non-zero exit or output that is not JSON into an `Error` with a readable message; it also tries the last stdout line when a library printed something before the JSON.

### Logging

`Logger` (static) writes every level to the Output channel "Scientific Data Viewer" as `<ISO time> [    INFO] [T0] message` (level padded to 8 characters, thread id), and to the console. With `SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS=1` (set by the test runner) it writes to stderr instead of the console. Every Python script run is logged as a command line you can paste in a terminal (`formatCommandForDisplay`). Python logs to stderr as `<time> - LEVEL - message`; `forwardPythonLogs` copies these lines to the Logger at the same level. The command Show Extension Logs opens the channel; Toggle Dev Mode opens it, with the webview developer tools, each time a data file opens.

### Cancellation, abort and timeouts

Each backend run is tracked in `PythonManager` with its own `AbortController`, under the request's operation id (`plot-...` from the webview, `info-<panel>-<n>` for loads) or an internal key. Aborting stops the process with SIGTERM, then SIGKILL after 1 second (`KILL_GRACE_MS` in `runProcess.ts`). Cancel and Cancel all in the webview send `abortPlot` and show the plot as cancelled at once; the late response is ignored. Closing a tab aborts the runs of its panel (`UIController.dispose`); `deactivate` aborts every run (`abortAllProcesses`).

| Limit                             | Value                                                                                                | Where                                                                                                                                                                                                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plot                              | `scientificDataViewer.plotTimeoutMs`, default 20000 ms, clamped to 1000..600000                      | Host kills the process (`DataProcessor.createPlot`); the webview request times out at the same value and sends `abortPlot` (`WebviewMessageBus.createPlot`).                                                                         |
| Info (load)                       | 5 minutes, no setting                                                                                | `DATA_INFO_TIMEOUT_MS` in `DataProcessor.ts`                                                                                                                                                                                         |
| Package check                     | 60 s                                                                                                 | `PACKAGE_CHECK_TIMEOUT_MS` in `PythonManager.ts`                                                                                                                                                                                     |
| `--version` probes                | 15 s                                                                                                 | `PROBE_TIMEOUT_MS` in `PythonManager.ts`                                                                                                                                                                                             |
| Webview requests                  | 60 s by default; none for refresh, Reopen raw, Save As, export and commands                          | `RequestOptions.timeout` in `bus.ts`                                                                                                                                                                                                 |
| Plot of a remote store            | at least 60 s, whatever `plotTimeoutMs` says                                                         | `REMOTE_MIN_PLOT_TIMEOUT_MS` in `DataProcessor.ts`. `UIController` sends the same value as `plotTimeoutMs` in the webview config of a remote store, so the webview's timer (which sends `abortPlot`) does not stop the plot earlier. |
| STAC document                     | 30 s, 20 MB, 5 redirects                                                                             | `TIMEOUT_MS`, `MAX_BYTES`, `MAX_REDIRECTS` in `src/remote/stac.ts`                                                                                                                                                                   |
| Backend lookups of a remote store | 30 s each: the region of an S3 bucket, a Planetary Computer token and the anonymous `HEAD` before it | `s3_bucket_region`, `planetary_computer_params`, `_status` in `remote.py`                                                                                                                                                            |

### Theming

The page has no colors of its own: `styles.css` uses the `--vscode-*` variables VS Code injects, and VS Code updates them when the theme changes, without a reload. `theme.ts` sets `data-theme="dark"` in High Contrast dark so that the xarray repr uses its dark palette. Plots follow the theme through the matplotlib style: `getMatplotlibStyle` returns the `matplotlibStyle` setting, else `dark_background` for dark and High Contrast themes, else `default`. Exported HTML keeps the live theme variables, or takes the colors of `webviewExportTheme` (`ThemeManager.applyThemeToWebviewContent`).

### Security

The rules are listed in [Invariants](#invariants): no shell, CSP without inline scripts or network, escaping of file content, three allowlisted commands, file names checked by the host, machine-scoped settings read from user settings only. The backend adds an allowlist of the keys accepted in `engineBackendKwargs` (`sdv_backend/decoding.py`): keys that write, reach the network or take credentials are never accepted.

Remote data adds four rules, all in [Invariants](#invariants) or below: `remote.catalogs` is read from user settings only; a public catalog's links and redirects to private addresses are not followed; credentials stay in the secret storage and go to the run of their own target; a Planetary Computer token is asked only after an Azure store refused an anonymous request, and is sent to that store only (query parameters of its fsspec file system). A bearer token or a user and password is an `Authorization` header of the store's fsspec file system; aiohttp drops it when the store redirects to another host. The design's threat list is in [§ 9 of REMOTE_ZARR.md](../design/REMOTE_ZARR.md#9-security-and-privacy).

### Performance

- One process per request costs a Python start and the xarray import each time; in exchange nothing stays in memory between requests, and a crash ends only that request.
- `PerformanceTimer` writes `[trace] label: +N ms (total M ms)` lines to the log for the load path (traces `load:<file>`, `getDataInfo`, `python-exec:<script>`, `setHtml:<panel>`).
- `retainContextWhenHidden: true` keeps a hidden tab's page, so switching tabs never reloads the file.
- The webview builds the plot settings editor only when a Settings button is clicked, one at a time; summaries are rewritten only when their HTML changes. Plot all and Plot group run 5 plots at a time.
- `maxFileSize` defaults to 1000000000000 MB (no limit in practice) and applies to files, not to directory stores such as Zarr.
- The backend loads values only for variables smaller than `smallVariableBytes` (default 1000 bytes, 0 turns it off) and cuts their text at `smallValueDisplayMaxLen` characters; see [Python backend](python-backend.md).
- Remote stores are opened without default indexes when xarray is 2025.7.1 or newer (`create_default_indexes=False`; AWS MUR SST: 31 s and 1,297 requests before, 0.8 s and 6 after), without the min / max of datetime variables (27 s for the MUR SST time axis), and their plots have a download budget (`remote.maxDownloadMB`, default 64 MB). There is no metadata cache: each load and each plot opens the store again.

## Diagrams

`docs/architecture/` is generated from the code by `scripts/architecture/generate.py`: never edit it by hand. Its [README](../architecture/README.md) has 11 diagrams with explanations: processes, protocol, host modules, webview bundle, opening a file, plotting and cancelling, plot parameters, plot layout, interpreter choice, uv environment, backend packages and pipelines. After adding, moving or renaming a module, a protocol message or a function named in a flow, run `.venv/bin/python scripts/architecture/generate.py --check`.
