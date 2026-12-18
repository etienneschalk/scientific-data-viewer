# Extension host

How the TypeScript code that runs in VS Code's extension host works: activation, commands, the viewer panels, the page skeleton, settings, logging, errors, processes, the outline, the onboarding, the Remote Data view and the credentials of remote stores. For contributors; the place of each module in the whole system is in [architecture](architecture.md), the webview side in [webview](webview.md), and the exhaustive reference for agents in [frontend internals](../agents/frontend-internals.md).

## Activation

VS Code loads `out/src/extension.js` when a supported language is opened (activation events `onLanguage:netcdf`, `onLanguage:cdf`, `onLanguage:hdf5`, `onLanguage:grib`, `onLanguage:geotiff`, `onLanguage:jp2`, `onLanguage:kerchunk`, `onLanguage:zarr-zip`) or when one of its commands or editors is used. `activate` in `src/extension.ts` then runs, in this order:

1. Stores `package.json` (`setPackageJson`) and the extension URI (`DataViewerPanel.setExtensionUri`), creates the Output channel (`Logger.initialize`) and registers the global error handler of `ErrorBoundary` (an error notification).
2. Prepares the webview options shared by every panel: `enableScripts: true` and `localResourceRoots` limited to `media/`, `out/` and `src/panel/webview/`; `enableFindWidget: true` and `retainContextWhenHidden: true` for the panel.
3. Creates the status bar item, then the managers: `ExtensionVirtualEnvironmentManager` (in `context.globalStorageUri`), `PythonManager`, `ExtensionVirtualEnvironmentManagerUI`, a `CredentialStore` over `context.secrets`, and `DataProcessor` (with the `PythonManager` and the `CredentialStore`). The `DataProcessor` is handed to `DataViewerPanel.setDataProcessor`; the `PythonManager` is kept for `deactivate`.
4. Starts `refreshPython` without waiting for it: `PythonManager.forceInitialize()`, then the status bar update, then `DataViewerPanel.refreshPanelsWithErrors()`. If the extension's own environment is enabled but not used, `reportOwnEnvironmentNotUsed` tells the user why.
5. Registers one `ScientificDataEditorProvider` for every `viewType` of `contributes.customEditors` (8), with `supportsMultipleEditorsPerDocument: true` so Split Editor works.
6. Creates the outline view `scientificDataViewer.outline` when `outlineEnabled` is on (read at activation only).
7. Registers the 19 commands of `extension.ts`, then the Remote Data view with its 7 commands (`registerRemoteDataView`) the 2 credential commands (`registerCredentialCommands`) and the Cockpit view with its 2 commands (`registerCockpit`, 0.16.0): 30 commands, 29 of them contributed in `package.json`. Then the listeners described below.

`deactivate` aborts every running Python process (`PythonManager.abortAllProcesses`), clears the panel registry, disposes `ErrorBoundary` and closes the Output channel.

Why the panels wait for Python: `PythonManager.waitForInitialization()` returns the promise of the run in flight. Both entry points (the custom editor and the commands) await it before they create a panel, so the first load never starts before the interpreter is chosen. If initialisation fails, the panel is created anyway and shows the error.

## Commands

Every handler of `extension.ts` is a small function (`commandHandler...`); the remote commands are registered by their own modules (see [Remote Data view](#remote-data-view) and [Credentials of remote stores](#credentials-of-remote-stores)). Titles, menus and keybindings are listed for users in [commands](../user/commands.md).

| Command id                                                                                   | Handler                                       | What it does                                                                                                                                                  |
| -------------------------------------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scientificDataViewer.openViewer`                                                            | `commandHandlerOpenWithDialog`                | Opens the given URI (Explorer menu), or the files picked in an open dialog filtered on the file extensions of `package.json`.                                 |
| `scientificDataViewer.openViewerMultiple`                                                    | `commandHandlerOpenViewerMultiple`            | Opens every selected URI of the Explorer, one tab each.                                                                                                       |
| `scientificDataViewer.openViewerFolder`                                                      | `commandHandlerOpenWithDialog`                | Same, with a folder dialog (Zarr stores).                                                                                                                     |
| `scientificDataViewer.openAsKerchunk`                                                        | `commandHandlerOpenWithDialog`                | Adds the query `openAs=kerchunk` to the URI (`withKerchunkOpenQuery`), so a `.json` / `.parquet` reference file opens as a virtual Zarr store in its own tab. |
| `scientificDataViewer.refreshPythonEnvironment`                                              | `commandHandlerRefreshPythonEnvironment`      | Runs `refreshPython`.                                                                                                                                         |
| `scientificDataViewer.showLogs`                                                              | `commandHandlerShowLogs`                      | `Logger.show()`.                                                                                                                                              |
| `scientificDataViewer.showSettings`                                                          | `commandHandlerShowSettings`                  | Opens the Settings editor filtered on `scientificDataViewer`.                                                                                                 |
| `scientificDataViewer.openDeveloperTools`                                                    | `commandHandlerOpenDeveloperTools`            | `workbench.action.webview.openDeveloperTools`.                                                                                                                |
| `scientificDataViewer.scrollToHeader`                                                        | `commandHandlerScrollToHeader`                | Internal (not in `package.json`): run by an outline item; asks the panel shown in the outline to scroll.                                                      |
| `scientificDataViewer.expandAll`                                                             | `commandHandlerExpandAll`                     | Expands every outline item.                                                                                                                                   |
| `scientificDataViewer.python.installPackages`                                                | `commandHandlerPythonInstallPackages`         | `PythonManager.installPackages(packages)`, then `refreshPython`. Also run from the webview's install links.                                                   |
| `scientificDataViewer.manageExtensionOwnEnvironment`                                         | `commandHandlerManageExtensionOwnEnvironment` | Quick pick of `ExtensionVirtualEnvironmentManagerUI.manage`: Update Packages, Recreate, Delete, Open in Explorer, Information.                                |
| `scientificDataViewer.exportWebview`                                                         | `commandHandlerExportWebview`                 | Asks the active panel's page to export itself (see [Export](#export-and-the-themes)).                                                                         |
| `scientificDataViewer.toggleDevMode`                                                         | `commandHandlerToggleDevMode`                 | Flips `devMode` in the user settings.                                                                                                                         |
| `scientificDataViewer.healthcheck`                                                           | `commandHandlerHealthcheck`                   | `runHealthcheck`, then opens the Markdown report.                                                                                                             |
| `scientificDataViewer.openSampleFile`                                                        | `commandHandlerOpenSampleFile`                | `openSampleFile` (see [Onboarding](#onboarding)).                                                                                                             |
| `scientificDataViewer.setUpExtensionOwnEnvironment`                                          | inline                                        | `ExtensionVirtualEnvironmentManagerUI.setUp()`: create the uv environment if there is none, then turn the setting on.                                         |
| `scientificDataViewer.selectPythonInterpreter`                                               | inline                                        | `selectPythonInterpreter()`.                                                                                                                                  |
| `scientificDataViewer.openWalkthrough`                                                       | inline                                        | `openWalkthrough(context.extension.id)`.                                                                                                                      |
| `scientificDataViewer.openRemoteDataset`                                                     | `registerRemoteDataView`                      | `promptRemoteDatasetUri`, then adds the URL to Recent and opens it in a panel.                                                                                |
| `scientificDataViewer.remote.openAsset`                                                      | `registerRemoteDataView`                      | Internal (hidden from the Command Palette): a click on a Zarr asset or a Recent entry; opens `RemoteDataProvider.assetUri` (or the URL given).                |
| `scientificDataViewer.remote.search`                                                         | `registerRemoteDataView`                      | Magnifier of a STAC API collection: period, area, order, then `RemoteDataProvider.search`. Hidden from the Command Palette.                                   |
| `scientificDataViewer.remote.advancedSearch`                                                 | `registerRemoteDataView`                      | Funnel of a STAC API collection: `openAdvanced` opens its search tab (see [Advanced Search](#advanced-search)). Hidden from the Command Palette.              |
| `scientificDataViewer.remote.editSearch`                                                     | `registerRemoteDataView`                      | Pencil of the results of an advanced search or of a saved search: their tab, filled with their form. Hidden.                                                  |
| `scientificDataViewer.remote.copySearchPython`, `scientificDataViewer.remote.copySearchCurl` | `registerRemoteDataView`                      | Context menu of the results of an advanced search or of a saved search: `copyText` of their request. Hidden.                                                  |
| `scientificDataViewer.remote.saveSearch`                                                     | `registerRemoteDataView`                      | Disk icon of the results of an advanced search: asks a name, `RemoteDataProvider.saveSearch`. Hidden.                                                         |
| `scientificDataViewer.remote.removeSavedSearch`                                              | `registerRemoteDataView`                      | Trash icon of a saved search: modal confirmation, `removeSavedSearch`. Hidden.                                                                                |
| `scientificDataViewer.remote.filter`                                                         | `registerRemoteDataView`                      | Filter icon of a catalog: an input box whose text filters the catalog's rows live (`setFilter`); Escape restores the filter before. Hidden.                   |
| `scientificDataViewer.remote.loadMore`                                                       | `registerRemoteDataView`                      | Internal: the **Load more…** node, next page of items or collections.                                                                                         |
| `scientificDataViewer.remote.copyUrl`                                                        | `registerRemoteDataView`                      | Context menu of a node with a URL: copies it. Hidden from the Command Palette.                                                                                |
| `scientificDataViewer.remote.addCatalog`                                                     | `registerRemoteDataView`                      | Asks a URL and a name, appends them to `remote.catalogs` in the user settings (`addRemoteCatalog`).                                                           |
| `scientificDataViewer.remote.refresh`                                                        | `registerRemoteDataView`                      | `RemoteDataProvider.refresh`: forgets every loaded node.                                                                                                      |
| `scientificDataViewer.remote.addCredentials`                                                 | `registerCredentialCommands`                  | `promptAddCredentials(store, location?)`. Also run from the webview's Add credentials button (see [`UIController`](#uicontroller-the-logic-of-one-panel)).    |
| `scientificDataViewer.remote.removeCredentials`                                              | `registerCredentialCommands`                  | `promptRemoveCredentials`: quick pick of the saved targets.                                                                                                   |
| `scientificDataViewer.copyDiagnostics`                                                       | `registerCockpit`                             | Copies `diagnosticsText` (versions, engines, lit lamps; home `~`, paths `<path>`, URLs `<url>`); runs the cockpit's package check first if it never ran.      |
| `scientificDataViewer.cockpit.refresh`                                                       | `registerCockpit`                             | Hidden from the palette; the circular arrow of the Cockpit title: `CockpitViewProvider.check`.                                                                |

## Listeners

| Event                                                                                                                                                                    | Reaction                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workspace.onDidChangeConfiguration`, `scientificDataViewer.*`                                                                                                           | Logs the change. When `python.overridePythonInterpreter` or `python.useExtensionOwnEnvironment` changed (one or both), runs `refreshPython` once; after a change of the second, `reportOwnEnvironmentNotUsed`. Other settings are read at their next use (next load or plot); open tabs are not reloaded. |
| `workspace.onDidChangeConfiguration`, `python.condaPath`, `python.venvPath`, `python.terminal.activateEnvironment`, `python.terminal.activateEnvInCurrentTerminal`       | `refreshPython`.                                                                                                                                                                                                                                                                                          |
| `workspace.onDidChangeWorkspaceFolders`                                                                                                                                  | `refreshPython`.                                                                                                                                                                                                                                                                                          |
| Python extension: active environment changed, extension installed, enabled or removed                                                                                    | `followPythonExtensionInterpreter` (in `officialPythonExtensionApiUtils.ts`) calls `refreshPython`.                                                                                                                                                                                                       |
| `workspace.onDidChangeConfiguration`, `scientificDataViewer.remote.catalogs`                                                                                             | `RemoteDataProvider.refresh` (registered by `registerRemoteDataView`).                                                                                                                                                                                                                                    |
| `PythonManager.onDidChangeRuns`, `DataViewerPanel.onDidChangePanels`, `ErrorBoundary.onDidRecordError`, `context.secrets.onDidChange`, `scientificDataViewer.*` settings | `CockpitViewProvider.update`: the cockpit's state and badge (nothing before the view was shown). `PythonManager.onDidChangeEnvironment` at the end of an initialisation: `CockpitViewProvider.check` (the package check), if the view was shown.                                                          |
| `workspace.onDidOpenTextDocument` with a supported extension, in dev mode                                                                                                | Opens the logs and the developer tools.                                                                                                                                                                                                                                                                   |

`refreshPython` ends with `DataViewerPanel.refreshPanelsWithErrors()`: a tab whose load failed (for example because no interpreter had xarray) loads again as soon as the environment changes.

## Opening a file

There are three entry points, and they meet in `DataViewerPanel.createFromWebviewPanel`:

- **Custom editor.** Double-click in the Explorer, Open With, or `vscode.openWith`. `ScientificDataEditorProvider` is a `CustomReadonlyEditorProvider`: `openCustomDocument` returns a bare `{ uri, dispose }` (the extension never reads the file), and `resolveCustomEditor` waits for Python, then wraps the webview panel VS Code created. VS Code decides whether the tab already exists.
- **Commands.** `waitThenCreateOrRevealPanel` waits for Python, then calls `DataViewerPanel.createOrReveal`. When `allowMultipleTabsForSameFile` is off (default), an open panel whose URI string is the same is revealed instead. The whole URI is compared, query included, so a file opened with Open as Kerchunk gets its own tab next to the plain view. Otherwise a new panel of view type `scientificDataViewer.defaultWebviewPanel` is created, titled with the file name, with the extension icon.
- **Remote stores.** Open Remote Dataset (Zarr URL)... and the Zarr assets of the Remote Data view call the same `createOrReveal` with a URI whose scheme is `https`, `http`, `s3`, `gs` or `gcs` (`isRemoteUri` in `src/common/remote.ts`). The fragment of such a URI names a group to reveal; panels are compared without it, so an open store is revealed and scrolled to the group (`revealGroup`), and a new panel scrolls there after its first successful load (`_pendingGroup`). A remote tab, like every command-opened tab, is not restored after a window reload.

## `DataViewerPanel`: one tab

`DataViewerPanel` (in `src/DataViewerPanel.ts`) owns one tab. Its static side keeps every open panel in a `Map` by id (`_createdCount` gives ids 1, 2, 3...), plus the shared `DataProcessor`, `OutlineProvider` and extension URI.

Creation (private constructor, called by `createFromWebviewPanel`):

1. Builds a `UIController` with three callbacks: an error sets `_hasError` (the panel is then refreshed by `refreshPanelsWithErrors`), a success clears it, and a finished load rebuilds the outline (`updateOutline`, `notifyPanelActive`).
2. `setHtml()` writes the page skeleton; `loadFile(uri)` starts the first load (not awaited: errors are shown in the page).
3. In dev mode, opens the logs at once and the developer tools after 1 second.
4. Listens to `onDidChangeViewState` (a panel that becomes visible shows its own outline) and `onDidDispose`.

Disposal (`disposePanel`) sets `_isDisposed` first: `_webviewPanel.dispose()` fires `onDidDispose` again, and a step that throws must not leave a half-disposed panel in the map. It then removes the panel from the map, drops its outline (`disposeForPanel`), disposes the `UIController` (which aborts its Python runs) and the listeners.

`getActivePanel` returns the focused panel, else the first visible one (with split editors several are visible); Export Webview Content uses it.

## `UIController`: the logic of one panel

`src/panel/UIController.ts` holds what a tab knows: the file URI (with its query), the last `DataInfoResult`, the load time, `rawMode`, and the ids of its running backend operations.

**Loading.** `loadFile` numbers each load (`loadSequence`). `fetchDataInfo` waits for Python, refuses a missing interpreter, checks the size limit with `workspace.fs.stat` (`checkFileSize`; files only: a Zarr directory reports the size of its entry, not of its data; skipped for a remote store, whose plots have a download budget instead), and runs `DataProcessor.getDataInfo` under the operation id `info-<panel>-<n>`. A backend error becomes a `BackendLoadError`, which keeps the backend's `suggestion` and `error_type`. When the result arrives, a load that is no longer the latest one, or a panel that was closed meanwhile, changes nothing. Otherwise the host emits `dataLoaded` with three parts: `data` (file path, or the URL of a remote store from `datasetLocation`; data info, load time), `python` (interpreter path) and `extension` (`getExtensionConfigForWebview()`, plus `remoteMaxDownloadMB` for a remote store only: the webview shows the size of each plot when it is set). A failed load goes to `ErrorBoundary.handleError`, whose handler for this panel emits the `error` event.

**Requests.** `setupMessageHandlers` registers one handler per request of the protocol; payloads and results are in [protocols](../agents/protocols.md). Points worth knowing:

- `createPlot` adds the request's `operationId` to the panel's running operations, so closing the tab aborts it, and sets the context key `scientificDataViewer.plotCreated` that ticks the walkthrough step.
- `savePlot` writes below the data file's folder and `openPlot` below the temp folder; both pass the webview's relative file name through `resolveWebviewFileName`. `savePlotAs` proposes `sdv-plots/<file name>/<group>/<variable>_<timestamp>.png` next to the data file. A remote store has no folder: `requireCurrentFile` returns `remoteSaveBase(uri)`, the store's name in the first workspace folder, else in the home folder, so its plots and exports go there.
- After a save or an export, `showFileActionDialog` offers Open File, Open in Browser and Reveal in Explorer. It is not awaited: the notification can stay open longer than the webview's request timeout (Issue #101).
- `setRawMode` ("Reopen raw" / "Reopen decoded") sets `rawMode` and reloads. The mode belongs to this tab only, is kept through Refresh, is never saved, and applies to loads and plots alike (`openFileOptions`).
- `executeCommand` runs only the commands of `WEBVIEW_ALLOWED_COMMANDS`. For `scientificDataViewer.remote.addCredentials`, `handleExecuteCommand` drops the webview's arguments, passes the panel's own store (`datasetLocation`) to the prompt, and calls `refresh` when credentials were saved.
- `convertBandsToVariables` is sent only for `.tif`, `.tiff` and `.geotiff` files.

`dispose` marks the controller disposed, aborts every running operation of the panel, unregisters its `ErrorBoundary` handler and disposes its `MessageBus`.

## Message bus

`MessageBus` (in `src/panel/communication/MessageBus.ts`) is the host end of the channel. `handle(command, handler)` registers an async handler, typed by the `Requests` map; `emit(event, payload)` posts an event, typed by the `Events` map. For each incoming request it answers once: the handler's value with `success: true`, the thrown error's message with `success: false`, or `Unknown command: <name>`. Messages that are not requests (`isRequestMessage`) are ignored. After `dispose` nothing is posted, and a failed `postMessage` (tab closed during a long plot) is only logged at debug level. To add a message, see [recipes](recipes.md).

## Page skeleton and Content-Security-Policy

`HTMLGenerator.generateMainHTML(devMode, lastLoadTime, panelId, assetOptions, useLocalTime)` returns the static page: header and toolbar, loading and error blocks, the main sections (File Information, the four xarray representation sections, the group container, Troubleshooting) and the script tag. Everything inside the sections is filled by the webview script. Icons come from `ICONS` in `src/shared/icons.ts`, the load time from `formatLoadTime` in `src/shared/time.ts`.

With `assetOptions` (the live webview), the page links `styles.css` and `out/webview/webview.js` through `webview.asWebviewUri` and carries this policy (`getContentSecurityPolicy`):

```text
default-src 'none'; img-src <cspSource> data:; style-src <cspSource> 'unsafe-inline'; font-src <cspSource>; script-src <cspSource>
```

Only the extension's own script and stylesheet load; plots are `data:` PNGs; inline styles are allowed for the xarray HTML repr (its `<style>` blocks and CSS-only toggles); inline scripts, event handlers and network requests are not. In dev mode the asset URLs get a `?v=<time>` cache buster and the title shows the panel id.

Without `assetOptions` (tests in jsdom, documents built outside a webview), the stylesheet and script are inlined; a `</script` inside the code is escaped. `WebviewAssets.readWebviewAsset` reads both files from the extension folder and caches them; dev mode re-reads them on each call so an edit shows after a reload. A missing file gives `''` and a console error.

## Export and the themes

Export Webview Content (toolbar button or command) produces a standalone HTML file:

1. The command calls `emitCommandExportWebview`, which emits `exportWebviewCommandEvent`; the toolbar button starts directly in the webview.
2. The webview captures `document.documentElement.outerHTML` without the open settings editor and sends it in an `exportWebview` request.
3. `handleExportWebview` checks the content before the save dialog (default name `<file>_webview_<timestamp>.html`, next to the data file).
4. `ThemeManager.applyThemeToWebviewContent(html, webviewExportTheme)` keeps the live `--vscode-*` variables from the `<html>` tag, adds font fallbacks, and with `webviewExportTheme` set to one of Default Dark+, Default Light+, Solarized Dark, Solarized Light, High Contrast Dark, High Contrast Light (case ignored) overrides 19 colors and rewrites the theme kind class and `data-vscode-theme-*` attributes of `<body>`, so the xarray repr follows. An unknown theme name keeps the live colors and logs a warning.
5. `HTMLGenerator.inlineWebviewAssets` drops the CSP (it would block the inlined script in a browser) and inlines the stylesheet and the script. In a browser the page runs in degraded mode: see [webview](webview.md#degraded-mode-exported-pages).

## Settings: `src/common/config.ts`

Every `scientificDataViewer.*` setting is read through a getter of `config.ts` at the moment it is needed; no value is cached, so a change applies at the next load or plot. The file also holds the command ids (`CMD_*`), the outline view id and the panel view type. Getters validate what users can type:

| Getter                                                   | Validation                                                                                                                                                                                   |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getMaxSize`                                             | 0, negative or not a number means the default, 1000000000000 MB (no limit).                                                                                                                  |
| `getPlotTimeoutMs`                                       | Below 1000 or not a number: 20000; capped at 600000. The webview applies the same rule (`clampPlotTimeout`).                                                                                 |
| `getNetcdfEngineOrder`                                   | Keeps `netcdf4`, `h5netcdf`, `scipy` only, without duplicates, then appends the missing ones.                                                                                                |
| `getFacetgridFigsize`                                    | Exactly two finite numbers, each at least 0.1, else `null`.                                                                                                                                  |
| `getDecodingSettings`                                    | An unknown choice falls back to `default`.                                                                                                                                                   |
| `getOverridePythonInterpreter`, `getEngineBackendKwargs` | Machine-scoped: read from the user settings only (`inspect(...).globalValue`). `engineBackendKwargs` keeps only non-empty objects per engine; the allowed keys are decided by the backend.   |
| `getRemoteCatalogs`                                      | Machine-scoped: the user value (`globalValue`), else the default list. Keeps entries with a string `name` and an `http://` or `https://` `url`. `addRemoteCatalog` writes the user settings. |
| `getRemoteMaxDownloadMB`                                 | Not a finite number above 0: 64.                                                                                                                                                             |

`getExtensionConfigForWebview` builds the plain object sent in each `dataLoaded` (display flags, plot timeout, decoding choices...). `updateUseExtensionOwnEnvironment` and `updateDevMode` write to the user settings, which works without an open folder. Adding a setting: [recipes](recipes.md).

## Logger, errors and timing

- **`Logger`** (`src/common/Logger.ts`) is static. `info`, `warn`, `error`, `debug` all reach the Output channel "Scientific Data Viewer" (there is no level filter) and the console; with `SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS=1` they go to stderr instead of the console. A disposed channel is ignored.
- **`ErrorBoundary`** (`src/common/ErrorBoundary.ts`) is a singleton. `handleError(error, context)` records the error (last 100), logs it, then calls the handler registered for `context.component`; if there is none or it throws, the global handler; then a default notification with Show Details and Report Issue. Each `UIController` registers `UIController-<id>` and unregisters it on dispose. It installs no process-wide hook: the extension host runs other extensions too.
- **`PerformanceTimer`** (`src/common/PerformanceTimer.ts`) logs the time between marks of one trace: `mark(label)`, `finish(label)`.

## Running processes: `runProcess`

`runProcess(command, args, options)` in `src/common/runProcess.ts` is the only place that spawns. It never uses a shell, ignores stdin, decodes stdout and stderr as UTF-8 streams with `TextDecoder` (a character split between two chunks stays whole; never `setEncoding`, which uses the `string_decoder` module all extensions share, broken once by another one), and resolves with `{ code, signal, stdout, stderr, timedOut, aborted }` whatever the exit code. It rejects only when the program cannot start (`ENOENT`). `timeoutMs` and `signal` stop the process with SIGTERM, then SIGKILL after 1 second. `formatCommandForDisplay` quotes a command for the logs only.

The Python side of it (`PythonManager.executePythonFile`, `parseScriptResult`, the environment passed to scripts and its `extraEnv`, interpreter selection) is explained in [Python environments](python-environments.md); the CLI flags built by `DataProcessor` are listed in [protocols](../agents/protocols.md).

## Healthcheck and status bar

`runHealthcheck` (`src/common/HealthcheckManager.ts`) checks 8 components (Panes, Panes with Error, Python Environment, Dependencies, Supported Formats, Configuration, Error Boundary, Memory Usage) with one package check of the interpreter, and gives an overall status: `error` if any component is in error, `warning` if any is in warning. Warnings include more than 10 open panes, more than 500 MB of heap in the extension host, and errors recorded in the last 24 hours. `openHealthcheckReport` opens the report as an untitled Markdown document `SDV-Healthcheck-<timestamp>.md`, with the whole `scientificDataViewer` configuration at the end.

`updateStatusBarItem` (`src/StatusBarItem.ts`) shows `SDV <source>` (`override`, `own-uv-env`, `python-extension`, `system`) with a question mark before the first initialisation, a check when xarray is found, a cross otherwise. A click runs the healthcheck.

## Outline

The view "Scientific Data Structure" (`scientificDataViewer.outline`) shows the sections of the visible viewer tab. Since 0.15.0 it lives in the extension's own view container, `scientificDataViewer` (Activity Bar icon `media/icon_viridis_bold_monochromatic.svg`), with the Remote Data view below it; it was in the Explorer before.

- `HeaderExtractor.createDynamicDataViewerHeaders(dataInfo)` builds the tree: the fixed sections (`top-level-title`, `section-file-information`, the four representation sections, `section-data-groups`, `section-troubleshooting`), then under Data Groups each group with its Dimensions, Coordinates, Variables (each variable with its Attributes and Xarray Encoding), Attributes and Xarray Encoding. Every Attributes and Xarray Encoding section is a flat list, or a tree when `nestedAttributesView` is on (`createKeyValueSection`, the same ids as `renderEntries` in the webview). Groups follow the order of `dimensions_flattened`, which the backend sorts when `orderGroupsAlphabetically` is on.
- Every header id is built with `joinId` from `src/shared/ids.ts`, the same function the webview uses for its element ids, so a click lands on the right element.
- `OutlineProvider` keeps the headers and the expanded items per panel id, shows those of the visible panel (`switchToPanel`), and clears the view when the shown panel closes. Expand All reveals items one at a time, parents first, and tries the failed ones once more, because hundreds of parallel `reveal()` calls make VS Code fail.
- A click on an item runs `scientificDataViewer.scrollToHeader`; the panel emits `scrollToHeaderCommandEvent`, and the webview opens every enclosing `<details>`, scrolls to the element and highlights it for 3 seconds.

## Onboarding

- `src/onboarding/sampleFile.ts`: `openSampleFile` copies `media/samples/sample_climate.nc` to `<globalStorage>/samples/sample_climate.nc` when the copy is missing or different, then opens it with `vscode.openWith` in `netcdfEditor`. The copy exists because saving a plot writes next to the data file, and the install folder can be read-only and is replaced at each update.
- `src/onboarding/walkthrough.ts`: `selectPythonInterpreter` is the "Use My Own Interpreter" button. The interpreter priority is override, then own environment, then the Python extension, so it opens the override setting when one is set, turns `useExtensionOwnEnvironment` off when it is on (the environment stays on disk), then opens Python: Select Interpreter, or the override setting when the Python extension is missing or fails. `openWalkthrough` opens `<extension id>#gettingStarted`.
- Two context keys tick walkthrough steps: `scientificDataViewer.pythonReady`, set by `PythonManager` after each initialisation, and `scientificDataViewer.plotCreated`, set by `UIController` after the first plot.

## Remote Data view

The **Remote Data (Zarr)** view (`scientificDataViewer.remoteData`, in the `scientificDataViewer` view container, below the outline) browses STAC catalogs down to their Zarr stores. It runs in the extension host, without Python, so it works before an interpreter is ready. Nothing is requested until a catalog is unfolded.

- **Tree** (`RemoteDataProvider` in `src/remote/RemoteDataView.ts`): a Recent node first when it has entries, then one node per catalog of `getRemoteCatalogs()`. A STAC API (`isStacApi`: `conformsTo` names item search, or the landing page has a `data` link) lists its collections, then 20 items per page (`limit=20`) with a **Load more…** node that follows the `next` link, GET or POST. A static catalog lists its `child` and `item` links. An item lists its Zarr assets first (`zarrAssets`: any media type containing `zarr`), with their kind (store, group, array), then the other assets in grey, which do not open. The children of a node stay in memory until **Refresh** or a change of `remote.catalogs`. A failed request becomes a "Could not load: ..." node and a warning in the log.
- **Opening an asset.** EOPF lists nodes inside a product, but only the product root has consolidated metadata. `zarrAssets` takes as root the Zarr asset whose URL starts the others', tells a group from an array by `zarr:node_type`, else by the `dataset` role, and keeps the group to reveal (an array reveals the group that holds it). `assetUri` returns the root's URL with that group as fragment. It refuses a scheme the viewer cannot open (the `abfs://` assets of Planetary Computer, through `remoteUrlError`) and a private host linked from a public catalog.
- **Search** (magnifier of an API collection, `scientificDataViewer.remote.search`): a period (`SEARCH_PERIODS`: last 7, 30 or 365 days, any date), an area `west,south,east,north` checked while typing (`bboxError`) and an order (most recent or least cloudy first). `searchBody` builds the body posted to the API's `search` link; the results node is put first under the collection. Its last step also offers **Refine in Advanced Search...** when the catalog takes CQL2 text.
- **Tooltips**: the date and cloud cover of an item in its row (`itemDescription`), its platform, instruments and product type in its tooltip; collections, items and Zarr assets also show the STAC datacube extension (`datacubeLines`: dimensions with extent, step and unit, then up to 10 variables), appended as plain text (`appendText`).
- **Recent**: the last 10 stores opened, from the view or by URL, without fragment, in `globalState` under the key `scientificDataViewer.remote.recent` (`addRecent`). Only the Recent node is redrawn, so what is expanded below the catalogs stays.
- **HTTP** (`fetchJson` in `src/remote/stac.ts`): Node's `http` / `https` modules, which VS Code's proxy support covers, not `fetch`; header `User-Agent: scientific-data-viewer`; 30 s per request, 20 MB per document, 5 redirects. A redirect from a public host to a private one is refused (`redirectRefusal`), and `RemoteDataProvider.get` refuses a private host linked from a catalog that is not itself on one (`isPrivateHost`). Tests pass their own `FetchJson`.

The catalog list is the setting `scientificDataViewer.remote.catalogs` (default: the ESA EOPF Sentinel Zarr Samples STAC API and the Copernicus Marine static catalog). It is machine-scoped, and `getRemoteCatalogs` reads the user value only: a cloned repository cannot choose the URLs VS Code requests. **Add STAC Catalog...** appends to it in the user settings. The design and its choices: [§ 10.3 of REMOTE_ZARR.md](../design/REMOTE_ZARR.md#103-p2-as-implemented-0150).

## Advanced Search

A search tab per collection (`src/remote/searchPanel.ts`, design in [REMOTE_SEARCH.md](../design/REMOTE_SEARCH.md)), for catalogs whose landing page lists the CQL2 text conformance class (`isCql2TextApi` in `src/remote/stac.ts`).

- **Opening.** `RemoteDataProvider.searchTarget` checks the cached landing page, finds the collection's queryables (link rel `http://www.opengis.net/def/rel/ogc/1.0/queryables`, else `queryables`, else `<collection>/queryables`; read once per collection, `{}` on failure) and maps their JSON-schema types (`queryableTypes`). `openSearchPanel` keeps one panel per collection in a map: a second call reveals it, and sends `setForm` only when a form is given (**Edit Search...**, **Refine in Advanced Search...**).
- **The page** is the second esbuild bundle, `out/webview/search.js` (`searchPage.ts`, with the map `searchMap.ts` and the coastlines `worldOutline.ts`), loaded with the viewer's stylesheet (`WEBVIEW_STYLESHEET`) under a CSP that allows that script, that stylesheet and inline styles only (`searchPageHtml`); both folders are its `localResourceRoots`. Its messages are in [protocols](../agents/protocols.md#advanced-search-page-messages). Catalog titles and server messages are set as text.
- **The request.** `searchUrl` (`src/shared/cql2.ts`) builds `GET <search link>?collections=…&limit=…&filter-lang=cql2-text&filter=…&sortby=…`, the filter on one line (EOPF answers HTTP 500 to a line break). URLs above 8000 characters are refused before sending. `searchByUrl` runs it like the quick search; the results node keeps the request and form (`SavedSearch`) for Edit Search and the copy commands, and its `next` links are GET links, so **Load more…** sends no body.
- **Saved searches.** `saveSearch` stores a `StoredSearch` (name, catalog and collection URLs, form, request, `fromForm`) in `globalState` under `scientificDataViewer.remote.savedSearches`; the same name in the same catalog replaces. `fromForm` is true when the text is the one `toCql2Text` writes for the form: `savedRequest` then writes the text again when the search runs, so a relative period stays relative. A catalog with saved searches gets a **Saved Searches** node first; unfolding an entry runs `runSaved` (GET through `searchTarget` and `searchUrl`).
- **Filter...** keeps a text per catalog node in `filters` (cleared by `refresh`). `getChildren` passes the children through `filtered`: a row is kept when `nodeName` (title and id of a collection or item, title or last two path segments of a link, key and title of an asset) holds the text, case ignored; rows without a name (Saved Searches, Load more, messages) always stay. The catalog's description becomes `filter: <text> · <shown> of <all>`.
- **Errors**: `fetchJson` adds the first line of a JSON error's `description` (or `detail`, `message`) to the HTTP error, so a CQL2 syntax error shows the parser's message in the tab.

## Credentials of remote stores

`src/remote/credentials.ts` keeps the credentials of stores behind a login ([§ 10.5 of REMOTE_ZARR.md](../design/REMOTE_ZARR.md#105-credentials-p4-0150)).

- **Target.** Credentials belong to one bucket (`s3://bucket`, `gs://bucket`) or one server (`https://host[:port]`), lowercased, without user info or path: `credentialTarget(url)`, the same rule as `credential_target` in `remote.py`. `gcs://` counts as `gs://`. One set per target; saving again replaces it.
- **Kinds** (`CredentialKind`): `token` (sent as `Authorization: Bearer`), `basic` (user and password, HTTP Basic), `s3` (access key id, secret access key, optional region). An `s3://` target takes S3 keys only, a `gs://` target a token only; an `https://` target any of the three (S3 keys then mean an S3-compatible service at that address). An `http://` target on another machine takes S3 keys only (`cleartextAllowed`, the same rule as `cleartext_allowed` in `remote.py`): a token or a password would cross the network in clear text.
- **Storage.** `CredentialStore` keeps one JSON map by target in VS Code's `SecretStorage` (the OS keychain) under the key `scientificDataViewer.remoteCredentials`. Unreadable content reads as no credentials.
- **Prompts.** `promptAddCredentials(store, location?)` asks the target (prefilled from `location`), the kind when several apply, then the fields, secrets in password boxes. It logs the target and the kind, never a value. `promptRemoveCredentials` lists the saved targets.
- **A run.** `DataProcessor.environmentFor(uri)` calls `CredentialStore.environmentFor(datasetLocation(uri))` for a remote store: `{ SDV_REMOTE_CREDENTIALS: <JSON of that target's set> }`, or nothing. `PythonManager.executePythonFile` adds it to the run's environment (`extraEnv`), never to the arguments, which the log shows. A local file or a store of another target gets nothing.
- **From the error page.** The webview's **Add credentials** button runs the same command through `executeCommand`; `UIController` passes the panel's store and reloads the panel after a save.

Not built: credentials for catalog requests (the view calls catalogs anonymously), tokens that refresh. Never built, by the maintainer's decision (2026-12-15, safety first): reading the profiles and files of other tools (`~/.aws/credentials`, `.netrc`, `gcloud`).

## Tests

The mocha tests in `test/suite/` run inside VS Code (`npm test`); how to run them is in [testing](testing.md).

| Module                                                                            | Tests                                                                                                |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `extension.ts`, `package.json` contributions                                      | `test/suite/extension.test.ts`                                                                       |
| `DataViewerPanel`                                                                 | `test/suite/dataViewerPanel.test.ts`, `test/suite/integration.test.ts`                               |
| `UIController`, `resolveWebviewFileName`                                          | `test/suite/ui/UIController.test.ts`                                                                 |
| `MessageBus`                                                                      | `test/suite/communication/MessageBus.test.ts`                                                        |
| `HTMLGenerator`                                                                   | `test/suite/ui/HTMLGenerator.test.ts`; CSP and inlining in `test/suite/ui/webviewExport.test.ts`     |
| `WebviewAssets`                                                                   | `test/suite/ui/WebviewAssets.test.ts`                                                                |
| `ThemeManager`                                                                    | `test/suite/ui/webviewExport.test.ts`                                                                |
| `config.ts`                                                                       | `test/suite/config.test.ts`                                                                          |
| `Logger`, `ErrorBoundary`, `PerformanceTimer`, `runProcess`, `HealthcheckManager` | `test/suite/logger.test.ts`, `test/suite/error/ErrorBoundary.test.ts`, `test/suite/common/*.test.ts` |
| `DataProcessor`                                                                   | `test/suite/dataProcessor.test.ts`, `test/suite/python/displayFeatureFlags.test.ts`                  |
| `HeaderExtractor`, `OutlineProvider`                                              | `test/suite/outline/*.test.ts`                                                                       |
| Onboarding                                                                        | `test/suite/onboarding/*.test.ts`                                                                    |
| `src/common/remote.ts`                                                            | `test/suite/common/remote.test.ts`                                                                   |
| `stac.ts`, `RemoteDataView.ts` (with a fake `FetchJson`), `credentials.ts`        | `test/suite/remote/*.test.ts`, recorded STAC documents in `test/suite/remote/fixtures.ts`            |
