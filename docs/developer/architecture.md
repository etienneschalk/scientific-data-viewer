# Architecture

How Scientific Data Viewer is built: the processes, where the code for each job lives, the rules the code keeps, and the concerns that cross module borders. For contributors who know TypeScript or Python; the generated diagrams are in [docs/architecture/](../architecture/README.md).

## Bird's-eye view

A scientist opens a NetCDF, CDF, HDF5, Zarr, GRIB, GeoTIFF, JPEG-2000 or Kerchunk file in VS Code and wants to see its structure (groups, dimensions, coordinates, variables, attributes) and quick plots without writing code. The extension does not read any data format itself. xarray, in the user's Python or in an environment the extension creates with uv, opens the file; the extension shows what xarray reports and the PNG plots matplotlib draws.

Three processes take part:

| Process                  | Code                                                                                                          | Lifetime                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Extension host (Node.js) | `src/` except `src/panel/webview/`, compiled by `tsc` to `out/src/` (entry `out/src/extension.js`)            | The VS Code window. Shared with every other extension.                              |
| Webview (sandboxed page) | `src/panel/webview/*.ts`, bundled by esbuild to `out/webview/webview.js`, plus `src/panel/webview/styles.css` | One page per viewer tab, kept alive while hidden (`retainContextWhenHidden: true`). |
| Python backend           | `python/get_data_info.py` and the package `python/sdv_backend/`                                               | One short-lived process per load or plot. Nothing stays resident.                   |

![Three processes, two boundaries](../architecture/svg/processes.svg)

They talk across two boundaries:

1. **Webview and host: the webview protocol.** JSON objects posted with `postMessage`. The webview sends requests (`{type: 'request', id, command, payload}`) and gets exactly one response per request id (`{type: 'response', requestId, success, payload?, error?}`). The host never sends requests; it emits events (`{type: 'event', event, payload}`), for example `dataLoaded` after each load. Both maps are typed in `src/panel/communication/MessageTypes.ts` (`Requests`, `Events`); the host side is `MessageBus`, the webview side is `WebviewMessageBus` in `src/panel/webview/bus.ts`. Every message is listed in [protocols](../agents/protocols.md).
2. **Host and Python: one command line in, one JSON line out.** `DataProcessor` turns the settings and the plot request into argv (`buildGetDataInfoCliArgs`, `buildCreatePlotCliArgs`). `PythonManager.executePythonFile` runs `<interpreter> python/get_data_info.py info|plot <file> [flags]` through `runProcess`, without a shell. The script prints one JSON line on stdout, `{"result": {...}}` or `{"error": ...}`, and exits. Its log lines go to stderr and are copied to the extension's Output channel. Settings reach Python only as CLI flags: the backend reads no VS Code configuration.

### Life of a file, in five steps

1. VS Code activates the extension (activation events `onLanguage:*` for the supported languages). `activate` in `src/extension.ts` creates `PythonManager` and `DataProcessor`, starts the interpreter selection, and registers one `ScientificDataEditorProvider` for the 8 custom editor view types of `package.json`.
2. When a file opens, `ScientificDataEditorProvider.resolveCustomEditor` waits for `PythonManager.waitForInitialization()`, then wraps the editor's webview in a `DataViewerPanel`. Commands such as Open Scientific Data Viewer go through `DataViewerPanel.createOrReveal` instead.
3. The panel's `UIController` writes the page skeleton (`HTMLGenerator.generateMainHTML`) and calls `loadFile`, which runs the `info` subcommand.
4. The host emits `dataLoaded` with the backend result; `displayAll` in `src/panel/webview/render/dataInfo.ts` renders the page, and `HeaderExtractor` builds the outline tree.
5. A click on Create Plot sends a `createPlot` request with an `operationId`. The host runs the `plot` subcommand and answers with a base64 PNG and the layout the backend chose; the webview shows it as a `data:` image.

The diagrams [Opening a file](../architecture/README.md#5-opening-a-file) and [Creating and cancelling a plot](../architecture/README.md#6-creating-and-cancelling-a-plot) draw these two flows step by step.

## Codemap

Where to look for the code that does a given job. Names, not links: search for them. The full file list is in [codebase map](../agents/codebase-map.md).

### Extension host: `src/`

![Extension host modules](../architecture/svg/host-modules.svg)

- **`src/extension.ts`**: `activate` / `deactivate`. Creates the managers, registers the 19 commands (18 contributed in `package.json`, plus the internal `scientificDataViewer.scrollToHeader` used by the outline), the custom editors, the outline view and the listeners for configuration, workspace folders and the Python extension. Details in [extension host](extension-host.md).
- **`src/ScientificDataEditorProvider.ts`**: the read-only custom editor. One provider serves the 8 view types (`netcdfEditor`, `cdfEditor`, `hdf5Editor`, `zarrEditor`, `gribEditor`, `geotiffEditor`, `jp2Editor`, `kerchunkEditor`).
- **`src/DataViewerPanel.ts`**: one object per viewer tab, kept in a static map by panel id. Opens or reveals tabs, keeps the outline in step with the visible tab, disposes everything when the tab closes.
- **`src/panel/UIController.ts`**: the logic of one panel. Loads the file, answers every webview request (plot, abort, save, open, export, refresh, Reopen raw, notifications, allowlisted commands), tracks the backend runs of the panel.
- **`src/panel/communication/`**: `MessageTypes.ts` (the protocol types) and `MessageBus.ts` (`handle(command, handler)`, `emit(event, payload)`).
- **`src/panel/HTMLGenerator.ts`, `src/panel/WebviewAssets.ts`, `src/panel/ThemeManager.ts`**: the page skeleton with its Content-Security-Policy, reading the bundled script and stylesheet, and the theme rewrite of exported HTML.
- **`src/python/DataProcessor.ts`**: the argv builders and the two backend calls (`getDataInfo`, `createPlot`), plus `abortOperation`.
- **`src/python/PythonManager.ts`**: which interpreter to use (override setting, then the extension's own uv environment, then the Python extension's interpreter, then `python3` / `python` on the PATH), the core package check, every Python subprocess, abort, and `parseScriptResult`.
- **`src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/ExtensionVirtualEnvironmentManagerUI.ts`, `src/python/officialPythonExtensionApiUtils.ts`**: the uv environment and its management menu, and the bridge to the official Python extension. See [Python environments](python-environments.md).
- **`src/outline/`**: `HeaderExtractor` turns the data info into a tree of headers; `OutlineProvider` shows it in the Explorer view "Scientific Data Structure".
- **`src/onboarding/`**: the Getting Started walkthrough commands (`openSampleFile`, `selectPythonInterpreter`, `openWalkthrough`).
- **`src/common/`**: `config.ts` (every setting getter, command ids), `Logger`, `ErrorBoundary`, `runProcess`, `PerformanceTimer`, `HealthcheckManager`, `vscodeutils` (notifications with Show Logs, package.json access, context keys).
- **`src/StatusBarItem.ts`, `src/types.ts`, `src/package-types.ts`**: the status bar item (`SDV <source>`, click runs the healthcheck), the backend JSON types, the typed parts of `package.json`.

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
- **`sdv_backend/cli.py`**: argparse for `info` and `plot`, prints the JSON line. **`results.py`**: the result and error dataclasses. **`opening.py`**: `open_datatree_with_fallback`, `OpenedData`, the engine and `decode_times` fallbacks, `OpenReport`. **`decoding.py`**: decoders and `backend_kwargs`, with the allowlist of `engineBackendKwargs`. **`formats/`**: format detection, Zarr, Kerchunk, GeoTIFF. **`environment/`**: packages and engines. **`info/`**: `get_file_info`. **`plotting/`**: `create_plot`, layout, drawing, colormaps, log scale, flags. **`flags.py`**: CF flag parsing. **`_bootstrap.py`**: logging to stderr, the xarray version gate.

Details in [Python backend](python-backend.md) and [PLOTTING.md](../PLOTTING.md).

## Invariants

Rules the code keeps today. Each was checked in the code of 0.14.1; break one only on purpose. The list of hard rules with their history is in [invariants](../agents/invariants.md).

- **No shell.** The only `spawn` call in `src/` is in `src/common/runProcess.ts`, with `shell: false`. Python, pip and uv all run through `runProcess`; arguments reach the program unchanged, so file names never need quoting. `formatCommandForDisplay` only formats log lines.
- **The webview never reads files and never reaches the network.** Data arrives only in the `dataLoaded` event; plots arrive as base64 PNG in responses. The CSP starts with `default-src 'none'` and has no `connect-src`. Every file is written by the host (`savePlot`, `openPlot`, `exportWebview`), and file names coming from the webview pass `resolveWebviewFileName`, which rejects absolute paths and `..` segments.
- **The webview runs only three commands.** `executeCommand` requests are checked against `WEBVIEW_ALLOWED_COMMANDS` in `UIController.ts`: `scientificDataViewer.showLogs`, `scientificDataViewer.showSettings`, `scientificDataViewer.python.installPackages`. `PythonManager.installPackages` accepts only requirement specifiers (`isRequirementSpecifier`), never pip or uv options.
- **No inline script and no inline event handler.** The CSP allows scripts only from the extension (`script-src` = `webview.cspSource`); every click goes through the delegated listener of `main.ts`. Inline styles stay allowed because the xarray HTML repr needs them.
- **File content is escaped before it becomes HTML.** Names, attributes, error messages and dimension names go through `escapeHtml` or `textContent`. The one exception is xarray's own HTML repr (`displayHtmlRepresentation`), which xarray escapes. File-derived values are compared in JavaScript (`findByData`), never put in a CSS selector.
- **No hard-coded colors.** Every color in `styles.css` is a `--vscode-*` theme variable or is derived from one with `color-mix()`. Hex and `rgba()` values appear only as fallbacks inside `var(--vscode-x, ...)` and in the tokens for webviews without `color-mix()`. The one color taken from outside the theme is a CF flag swatch, from the file's `flag_colors`, accepted only if `isSafeFlagColor` matches.
- **No emoji in the rendered page.** Icons are inline SVG from `src/shared/icons.ts`, colored with the text color. Emoji remain in log lines, the webview's developer console, the healthcheck report and some host notifications.
- **Settings are read in `src/common/config.ts`.** Behavior depends only on its getters. The two other `getConfiguration` calls are the healthcheck report, which dumps the whole `scientificDataViewer` section, and the fallback to the Python extension's `python.defaultInterpreterPath`. The webview reads no settings: it gets `getExtensionConfigForWebview()` in each `dataLoaded`.
- **Machine-scoped settings come from user settings only.** `python.overridePythonInterpreter` and `engineBackendKwargs` are read with `inspect(...).globalValue`, so a cloned repository cannot choose the program the extension runs or the keywords passed to xarray.
- **The host never opens data.** It only calls `stat` (size limit) and passes the path to Python. The one file it copies is the bundled sample (`prepareSampleFile`).
- **The webview bundle depends only on itself and `src/shared/`.** No `vscode` import, no import from the host modules, so the message protocol is the only runtime contract between the two sides.
- **No process-wide error hooks.** `ErrorBoundary` handles only errors passed to it; it never listens to `uncaughtException`, because the extension host is shared with other extensions.
- **Backend dependencies flow one way:** `cli → info / plotting → opening → formats → environment`. `plotting` also imports `info.datatree` and `info.variables` (one sideways edge); `results`, `types`, `_bootstrap`, `decoding`, `flags` and `serialization` are leaves used at several levels.
- **No runtime npm dependency.** The `.vsix` ships compiled code only; see [conventions](conventions.md) for the packaged file list.

## Cross-cutting concerns

### Errors

A failed load is caught in `UIController.loadFile` and passed to `ErrorBoundary.handleError` with the panel's component name (`UIController-<id>`). The panel registered a handler under that name; it emits the `error` event, and the webview's `displayGlobalError` shows the message, the backend suggestion and the error type with a list of troubleshooting links. Backend errors keep their `suggestion` and `error_type` through `BackendLoadError`. A failed request (plot, save, export) becomes a response with `success: false`; the webview shows the message next to the variable. An error without a component handler goes to the global handler set in `activate` (a VS Code error notification). `ErrorBoundary` keeps the last 100 errors for the healthcheck report.

On the Python side, expected failures (file cannot be opened, variable cannot be plotted) are JSON `{"error": {...}}` with exit code 0. Unexpected exceptions still print `{"error": "<Type>: <message>"}` and exit 1. `parseScriptResult` turns a timeout, an abort, a non-zero exit or output that is not JSON into an `Error` with a readable message; it also tries the last stdout line when a library printed something before the JSON.

### Logging

`Logger` (static) writes every level to the Output channel "Scientific Data Viewer" as `<ISO time> [    INFO] [T0] message` (level padded to 8 characters, thread id), and to the console. With `SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS=1` (set by the test runner) it writes to stderr instead of the console. Every Python script run is logged as a command line you can paste in a terminal (`formatCommandForDisplay`). Python logs to stderr as `<time> - LEVEL - message`; `forwardPythonLogs` copies these lines to the Logger at the same level. The command Show Extension Logs opens the channel; Toggle Dev Mode opens it, with the webview developer tools, each time a data file opens.

### Cancellation, abort and timeouts

Each backend run is tracked in `PythonManager` with its own `AbortController`, under the request's operation id (`plot-...` from the webview, `info-<panel>-<n>` for loads) or an internal key. Aborting stops the process with SIGTERM, then SIGKILL after 1 second (`KILL_GRACE_MS` in `runProcess.ts`). Cancel and Cancel all in the webview send `abortPlot` and show the plot as cancelled at once; the late response is ignored. Closing a tab aborts the runs of its panel (`UIController.dispose`); `deactivate` aborts every run (`abortAllProcesses`).

| Limit              | Value                                                                           | Where                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plot               | `scientificDataViewer.plotTimeoutMs`, default 20000 ms, clamped to 1000..600000 | Host kills the process (`DataProcessor.createPlot`); the webview request times out at the same value and sends `abortPlot` (`WebviewMessageBus.createPlot`). |
| Info (load)        | 5 minutes, no setting                                                           | `DATA_INFO_TIMEOUT_MS` in `DataProcessor.ts`                                                                                                                 |
| Package check      | 60 s                                                                            | `PACKAGE_CHECK_TIMEOUT_MS` in `PythonManager.ts`                                                                                                             |
| `--version` probes | 15 s                                                                            | `PROBE_TIMEOUT_MS` in `PythonManager.ts`                                                                                                                     |
| Webview requests   | 60 s by default; none for refresh, Reopen raw, Save As, export and commands     | `RequestOptions.timeout` in `bus.ts`                                                                                                                         |

### Theming

The page has no colors of its own: `styles.css` uses the `--vscode-*` variables VS Code injects, and VS Code updates them when the theme changes, without a reload. `theme.ts` sets `data-theme="dark"` in High Contrast dark so that the xarray repr uses its dark palette. Plots follow the theme through the matplotlib style: `getMatplotlibStyle` returns the `matplotlibStyle` setting, else `dark_background` for dark and High Contrast themes, else `default`. Exported HTML keeps the live theme variables, or takes the colors of `webviewExportTheme` (`ThemeManager.applyThemeToWebviewContent`).

### Security

The rules are listed in [Invariants](#invariants): no shell, CSP without inline scripts or network, escaping of file content, three allowlisted commands, file names checked by the host, machine-scoped settings read from user settings only. The backend adds an allowlist of the keys accepted in `engineBackendKwargs` (`sdv_backend/decoding.py`): keys that write, reach the network or take credentials are never accepted.

### Performance

- One process per request costs a Python start and the xarray import each time; in exchange nothing stays in memory between requests, and a crash ends only that request.
- `PerformanceTimer` writes `[trace] label: +N ms (total M ms)` lines to the log for the load path (traces `load:<file>`, `getDataInfo`, `python-exec:<script>`, `setHtml:<panel>`).
- `retainContextWhenHidden: true` keeps a hidden tab's page, so switching tabs never reloads the file.
- The webview builds the plot settings editor only when a Settings button is clicked, one at a time; summaries are rewritten only when their HTML changes. Plot all and Plot group run 5 plots at a time.
- `maxFileSize` defaults to 1000000000000 MB (no limit in practice) and applies to files, not to directory stores such as Zarr.
- The backend loads values only for variables smaller than `smallVariableBytes` (default 1000 bytes, 0 turns it off) and cuts their text at `smallValueDisplayMaxLen` characters; see [Python backend](python-backend.md).

## Diagrams

`docs/architecture/` is generated from the code by `scripts/architecture/generate.py`: never edit it by hand. Its [README](../architecture/README.md) has 11 diagrams with explanations: processes, protocol, host modules, webview bundle, opening a file, plotting and cancelling, plot parameters, plot layout, interpreter choice, uv environment, backend packages and pipelines. After adding, moving or renaming a module, a protocol message or a function named in a flow, run `.venv/bin/python scripts/architecture/generate.py --check`.
