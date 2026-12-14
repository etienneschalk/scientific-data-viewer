# Frontend internals

Checked against version 0.14.1 (2026-12-12).

Reference for changing the TypeScript side: the extension host (`src/`, except `src/python/`) and the webview (`src/panel/webview/`). Every claim names its file and symbol. Messages and their payloads are in [protocols](protocols.md), the file list in [codebase map](codebase-map.md), interpreter selection and the uv environment in [Python environments](../developer/python-environments.md), the backend in [backend internals](backend-internals.md). The guided tour for humans is [extension host](../developer/extension-host.md) and [webview](../developer/webview.md).

## Build units and import boundaries

| Unit       | Sources                                     | Built by                                                                            | Output                                          | Types                                                                   |
| ---------- | ------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------- |
| Host       | `src/**/*.ts` except `src/panel/webview/`   | `tsc -p ./` (root `tsconfig.json`: CommonJS, ES2021, excludes `src/panel/webview`)  | `out/src/**/*.js`, entry `out/src/extension.js` | Node + `vscode`                                                         |
| Webview    | `src/panel/webview/**/*.ts` + `src/shared/` | esbuild, `scripts/build-webview.mjs` (entry `main.ts`, `iife`, `browser`, `es2021`) | `out/webview/webview.js` (one file)             | `src/panel/webview/tsconfig.json`: DOM, `strict`, `noEmit`, `types: []` |
| Stylesheet | `src/panel/webview/styles.css`              | not built                                                                           | read as is (`WEBVIEW_STYLESHEET`)               |                                                                         |

`npm run compile` = `build:webview && tsc -p ./ && tsc -p src/panel/webview`. `npm run watch` runs esbuild in watch mode and, with `--with-tsc`, `tsc -watch -p ./`. esbuild defines `__SUPPORTED_EXTENSIONS__` from `contributes.languages[].extensions` of `package.json` plus `.zip` (`util.ts` `SUPPORTED_EXTENSIONS`, shown in the error panel).

Import rules (checked with grep at 0.14.1):

- `src/shared/*.ts` import nothing.
- The webview imports only `src/panel/webview/` and `src/shared/`. No `vscode`, no host module, no `MessageTypes.ts`.
- The host never imports `src/panel/webview/`. It shares `src/shared/ids.ts` (`HeaderExtractor`), `icons.ts` (`HTMLGenerator`), `time.ts` (`HTMLGenerator`), `plotLayout.ts` and `flags.ts` (types).
- No runtime npm dependency: `package.json` has no `dependencies` field; the webview bundle is self-contained and the host uses only Node and `vscode`.

### Values written on both sides

The boundary has no shared protocol types, so these must change together:

| Value                      | Host                                                                                                                                     | Webview                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Request names and payloads | `Requests` in `src/panel/communication/MessageTypes.ts`, handlers in `UIController.setupMessageHandlers`                                 | methods of `WebviewMessageBus` in `bus.ts` (typed by hand)  |
| Event names                | `Events` in `MessageTypes.ts`                                                                                                            | `setupMessageHandlers` in `main.ts`                         |
| Commands the page may run  | `WEBVIEW_ALLOWED_COMMANDS` in `UIController.ts` (`showLogs`, `showSettings`, `python.installPackages`, prefixed `scientificDataViewer.`) | `COMMAND_*` constants in `errors.ts`                        |
| Plot timeout bounds        | `getPlotTimeoutMs` in `config.ts` (default 20000, below 1000 → default, cap 600000)                                                      | `clampPlotTimeout` in `util.ts` (same rule)                 |
| Element ids of the page    | `HeaderExtractor` (outline targets)                                                                                                      | `render/*.ts` (both call `joinId` from `src/shared/ids.ts`) |
| Default plot file name     | `UIController.handleSavePlotAs` (`sdv-plots/<file>/<group parts>/<var>_<ts>.png`)                                                        | `generateDefaultFileName` in `util.ts` (Save, Open)         |

## Host

### Objects and lifetimes

| Object                                                                      | Created in                                                              | Lifetime  | Disposed by                        |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------- | ---------------------------------- |
| `Logger` (static)                                                           | `activate` (`Logger.initialize`)                                        | extension | `deactivate`                       |
| `ErrorBoundary` (singleton)                                                 | first `getInstance()`; global handler set in `activate`                 | extension | `deactivate`                       |
| `PythonManager`, `ExtensionVirtualEnvironmentManager(+UI)`, `DataProcessor` | `activate`                                                              | extension | `deactivate` → `abortAllProcesses` |
| `OutlineProvider` + tree view                                               | `activate`, only if `getOutlineEnabled()` at activation                 | extension | context subscriptions              |
| `ScientificDataEditorProvider`                                              | `activate`, one instance for all `getCustomEditorViewTypes()`           | extension | context subscriptions              |
| `DataViewerPanel`                                                           | `createOrReveal` (commands) or `createFromWebviewPanel` (custom editor) | one tab   | `onDidDispose` → `disposePanel`    |
| `UIController`, host `MessageBus`                                           | `DataViewerPanel` constructor                                           | one tab   | `UIController.dispose`             |

### `DataViewerPanel` (`src/DataViewerPanel.ts`)

Static state: `_panels: Map<number, DataViewerPanel>` (key = panel id), `_createdCount` (ids start at 1, never reused), `_dataProcessor` (`requireDataProcessor` throws when unset), `_outlineProvider`, `_extensionUri`.

| Symbol                                                  | Behaviour                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createOrReveal(uri, ...)`                              | When `allowMultipleTabsForSameFile` is off, reveals the panel whose `uri.toString()` matches (the query, e.g. `openAs=kerchunk`, is part of the match). Else `createWebviewPanel` with view type `scientificDataViewer.defaultWebviewPanel`, title = file base name, `iconPath`, `webviewPanelOptions` (`enableFindWidget`, `retainContextWhenHidden`). |
| `createFromWebviewPanel`                                | Used by the custom editor: sets `webview.options` (`getWebviewOptions`: `enableScripts`, `localResourceRoots` = `media`, `out`, `src/panel/webview`) and wraps the given panel.                                                                                                                                                                         |
| constructor                                             | Creates `UIController(id, webview, onError → _hasError = true, onSuccess → false, dataProcessor, onOutlineUpdate → updateOutline + notifyPanelActive, extensionUri)`, calls `setHtml`, starts `loadFile` without awaiting it, then `handleDevMode` (shows logs; opens the webview developer tools after 1000 ms).                                       |
| `onDidChangeViewState`                                  | When visible: `notifyPanelActive` → `switchToPanel` if the outline has cached headers for this id, else `updateOutline` if data is loaded.                                                                                                                                                                                                              |
| `disposePanel`                                          | Sets `_isDisposed` first, `removePanel`, `OutlineProvider.disposeForPanel`, `UIController.dispose`, `webviewPanel.dispose`, own disposables.                                                                                                                                                                                                            |
| `getActivePanel`                                        | The active panel, else the first visible one. Used by commands (refresh, export, outline).                                                                                                                                                                                                                                                              |
| `refreshPanelsWithErrors`                               | Reloads every panel with `_hasError` (called by `refreshPython` in `extension.ts`).                                                                                                                                                                                                                                                                     |
| `emitCommandScrollToHeader`, `emitCommandExportWebview` | Forward the outline click / export command as events.                                                                                                                                                                                                                                                                                                   |

### `UIController` (`src/panel/UIController.ts`)

State: `id`, `messageBus`, `errorBoundary`, `fileUri`, `dataInfo`, `lastLoadTime`, `disposed`, `rawMode` (Reopen raw, this panel only, never saved), `loadSequence`, `runningOperations: Set<string>`, `infoRunCounter`. The constructor registers an `ErrorBoundary` component handler named `UIController-<id>` that emits the `error` event (`message`, `details` = the suggestion or a generic text, `errorType`).

| Request            | Method                   | Notes                                                                                                                                                                                                                                                                                                                       |
| ------------------ | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createPlot`       | `handleCreatePlot`       | Adds the `operationId` to `runningOperations`, calls `DataProcessor.createPlot` with `openFileOptions`; a backend `error` throws `Data processing error: ...`. Sets the context key `scientificDataViewer.plotCreated`. Returns `{plotData, layout, appliedSlices}` from `plot_data`, `plot_layout`, `applied_isel_kwargs`. |
| `abortPlot`        | `handleAbortPlot`        | `DataProcessor.abortOperation(id)`; `success: false` when no such run.                                                                                                                                                                                                                                                      |
| `savePlot`         | `handleSavePlot`         | Writes under the data file's folder, `fileName` from the webview; then `showFileActionDialog` (Open File / Open in Browser / Reveal in Explorer), not awaited so the response is not blocked (issue #101).                                                                                                                  |
| `savePlotAs`       | `handleSavePlotAs`       | Save dialog with the default path above, PNG filter. Cancel → `{success: false, cancelled: true}`.                                                                                                                                                                                                                          |
| `openPlot`         | `handleOpenPlot`         | Writes to `os.tmpdir()`, opens with `vscode.open` beside; falls back to `openExternal`.                                                                                                                                                                                                                                     |
| `refresh`          | `refresh`                | `loadFile(fileUri)` again.                                                                                                                                                                                                                                                                                                  |
| `setRawMode`       | `setRawMode`             | Sets `rawMode`, then `refresh`.                                                                                                                                                                                                                                                                                             |
| `showNotification` | `handleShowNotification` | info / warning / error notification.                                                                                                                                                                                                                                                                                        |
| `executeCommand`   | `handleExecuteCommand`   | Rejects any command outside `WEBVIEW_ALLOWED_COMMANDS`.                                                                                                                                                                                                                                                                     |
| `exportWebview`    | `handleExportWebview`    | Checks the content before the dialog; default `<base>_webview_<ts>.html`; `ThemeManager.applyThemeToWebviewContent`, then `HTMLGenerator.inlineWebviewAssets`.                                                                                                                                                              |

`resolveWebviewFileName(baseDir, fileName)` guards every file name that comes from the webview: it rejects empty names, absolute paths (POSIX and win32) and any `..` segment.

`loadFile(uri)`:

1. `++loadSequence`; `isStale()` = disposed or a newer load started. A stale result or error is dropped (logged at debug level).
2. `fetchDataInfo`: waits for `PythonManager` initialization, fails without an interpreter, `workspace.fs.stat` for the size limit (setting `maxFileSize`, files only: directories such as Zarr stores are not checked), operation id `info-<panel id>-<n>` in `runningOperations`, `DataProcessor.getDataInfo`. A JSON `error` becomes `BackendLoadError(error, suggestion, error_type)`.
3. Emits `dataLoaded` `{data: {currentFile, dataInfo, lastLoadTime}, python: {pythonPath}, extension: {extensionConfig: getExtensionConfigForWebview()}}`, then the success and outline callbacks.
4. On error: error callback, then `ErrorBoundary.handleError` with `component: UIController-<id>`, `operation: 'loadFile'` → the component handler emits `error` to the page.

`dispose`: `disposed = true`, aborts every id in `runningOperations` (plots and the info run), unregisters the component handler, disposes the bus.

`openFileOptions`: `convertBandsToVariables` only for `.tif`, `.tiff`, `.geotiff` (`GEOTIFF_EXTENSIONS`) when the setting is on; `raw` from `rawMode`. The same options go to info and plot runs.

### Host message bus (`src/panel/communication/MessageBus.ts`)

`handle(command, handler)` stores one handler per command; `emit(event, payload)` posts an event. Incoming messages are filtered by `isRequestMessage`. An unknown command answers `success: false`, `Unknown command: <name>`; a handler that throws answers `success: false` with the error message. After `dispose`, nothing is posted; a failed `postMessage` (panel closed) is logged at debug level.

### Page skeleton and assets (`src/panel/HTMLGenerator.ts`, `WebviewAssets.ts`)

`generateMainHTML(devMode, lastLoadTime, panelId, assetOptions?, showLoadTimeInLocalTime)`:

- With `assetOptions` (real panels): CSP `default-src 'none'; img-src <cspSource> data:; style-src <cspSource> 'unsafe-inline'; font-src <cspSource>; script-src <cspSource>`, stylesheet and script loaded by `asWebviewUri`; in dev mode a `?v=<Date.now()>` cache buster.
- Without (tests): stylesheet and script inlined (`<style id="scientific-data-viewer-style">`, `</script` escaped), no CSP.
- `inlineWebviewAssets(html, devMode)` (export): removes the CSP meta, replaces the `styles.css` link and the `webview.js` script by inline copies. Replacement uses functions so `$` in the bundle is kept.
- Fixed ids the webview relies on: `loading`, `error`, `content`, `header-controls` buttons (`refreshButton`, `exportWebviewButton`, `expandAllButton`, `collapseAllButton`, `createAllPlotsButton`, `cancelAllPlotsButton`, `saveAllPlotsButton`, `resetAllPlotsButton`), `top-level-title`, `filePathCode`, `fileInfo`, `group-info-container`, `openReport`, `pythonPath`, `extensionConfig`, `showVersions`, section ids `section-file-information`, `section-html-representation`, `section-text-representation`, `section-html-representation-for-groups`, `section-text-representation-for-groups`, `section-troubleshooting`.

`readWebviewAsset(segments, devMode)` reads from `EXTENSION_ROOT` (`__dirname/../../..`), caches by path unless dev mode, returns `''` and logs on failure. Paths: `WEBVIEW_STYLESHEET` = `src/panel/webview/styles.css`, `WEBVIEW_SCRIPT` = `out/webview/webview.js` (both listed in `.vscodeignore`).

### Export theme (`src/panel/ThemeManager.ts`)

`applyThemeToWebviewContent(html, themeName)` returns the HTML unchanged (with a warning) when it has no `<html>` tag. Otherwise it merges into `<html style>`: `FONT_FALLBACK_DECLARATIONS`, the `--vscode-*` variables already on the captured page, and the variables of a built-in color set (`getThemeColorSet`: default dark+, default light+, solarized dark, solarized light, high contrast dark, high contrast light; names lower-cased). `applyThemeKindToBody` replaces the `vscode-light|dark|high-contrast|high-contrast-light` classes of `<body>` by `vscode-dark` or `vscode-light` (`getThemeMode`: the name contains `dark`), removes `data-theme`, sets `data-vscode-theme-kind`, `-name`, `-id`.

### Outline (`src/outline/`)

`HeaderExtractor.createDynamicDataViewerHeaders(dataInfo)` builds the tree: fixed sections (File Information, the four representation sections, Data Groups, Troubleshooting), one child per group under the two "for groups" sections and under Data Groups, then per group Dimensions, Coordinates, Variables, Attributes (nested `attr` ids when `nestedAttributesView` is on). Every id comes from `joinId`, the same parts as the webview (`data-group`, group, `variable` / `coordinate` / `dimension`, name, section).

`OutlineProvider` keeps `headersToPanelId: Map<panelId, HeaderItem[]>` and `expandedStates: Map<panelId, Set<id>>`. `updateHeaders(panelId, headers)` caches and shows; `switchToPanel(id)` shows the cached tree and restores the expanded items 100 ms later (`revealInOrder`, sequential, one retry); every `refresh` increments `treeGeneration` and a restore stops when it changed; `switchToPanel` without cached headers clears the view; `disposeForPanel` clears the cache and, if that panel is shown, the view. Tree item ids (`generateUniqueId`): `<panel id>-<level>-<sanitizeLabel(label)>` (non-alphanumerics to `_`, 50 characters), then `-<header id>`, and a `simpleHash` of the label when the sanitized label is `unnamed` or shorter than 3 characters. Clicking an item runs `scientificDataViewer.scrollToHeader` → `DataViewerPanel.emitCommandScrollToHeader` → webview `doScrollToHeader`.

### Common modules (`src/common/`)

| Module                  | Symbols                                                                                                                                                             | Edge cases                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `config.ts`             | every `get*` setting reader, `CMD_*` ids, `OUTLINE_TREE_VIEW_ID`, `getExtensionConfigForWebview`                                                                    | Reads clamp or fall back: `plotTimeoutMs` (see above), `netcdfEngineOrder` (unknown names dropped, duplicates removed, missing engines appended), `facetgridFigsize` (2 numbers ≥ 0.1, else `null`), decoding choices (unknown → first choice). `overridePythonInterpreter` and `engineBackendKwargs` read `inspect().globalValue` only (machine-scoped, never workspace). `getMatplotlibStyle` falls back to `dark_background` for Dark / High Contrast themes. Only `HealthcheckManager.ts` and `src/python/officialPythonExtensionApiUtils.ts` call `getConfiguration` elsewhere. |
| `Logger.ts`             | `initialize`, `debug/info/warn/error`, `show`, `dispose`                                                                                                            | Line format `<ISO> [<LEVEL padded to 8>] [T<threadId>] <message>`. `SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS=1` writes to stderr only (tests).                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `ErrorBoundary.ts`      | `getInstance`, `registerHandler`, `unregisterHandler`, `registerGlobalHandler`, `handleError`, `wrapAsync`, `getErrorHistory`                                       | Order: component handler, then global handler, then `defaultErrorHandler` (notification with Show Details / Report Issue). History capped at 100. No `process.on` hooks: the extension host is shared with other extensions.                                                                                                                                                                                                                                                                                                                                                         |
| `runProcess.ts`         | `runProcess`, `formatCommandForDisplay`                                                                                                                             | The only `spawn` in `src/`; `shell: false`, stdin ignored, `windowsHide`. Abort: SIGTERM, then SIGKILL after `KILL_GRACE_MS` = 1000. A signal already aborted resolves `{aborted: true}` without spawning. Resolves on `close`; rejects only on `error` (e.g. ENOENT).                                                                                                                                                                                                                                                                                                               |
| `PerformanceTimer.ts`   | `mark`, `finish`                                                                                                                                                    | Debug lines `[trace] <label>: +N ms (total M ms)`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `HealthcheckManager.ts` | `runHealthcheck`                                                                                                                                                    | 8 checks; panes > 10 warn; heap > 500 MB warn; errors of the last 24 h warn; report in an untitled `SDV-Healthcheck-<ts>.md` with the whole configuration as JSON.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `vscodeutils.ts`        | notifications (OK / Show Logs / Show Settings), `getCustomEditorViewTypes`, `getShowDialogFilters`, `setContextKey`, `CONTEXT_PYTHON_READY`, `CONTEXT_PLOT_CREATED` |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

`src/StatusBarItem.ts`: text `$(question)` / `$(check)` / `$(x)` + `SDV <source>`, click runs the healthcheck. `src/onboarding/sampleFile.ts`: copies `media/samples/sample_climate.nc` to `globalStorageUri/samples/` and opens it with the `netcdfEditor` view type. `src/onboarding/walkthrough.ts`: `selectPythonInterpreter` (runs `python.setInterpreter`), `openWalkthrough` (`workbench.action.openWalkthrough`, `<publisher>.<name>#gettingStarted`).

## Webview

### Modules

| Module                      | Responsibility                                                                                            | Main symbols                                                                                                                                                                                                                                                                                     | Module state                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `main.ts`                   | entry, event dispatch, header buttons, scroll to header, Expand / Collapse All, copy, Refresh, Reopen raw | `initialize`, `handleDocumentClick`, `BUTTON_HANDLERS`, `PLOT_ACTIONS`, `ACTIONS`, `SETTINGS_ACTIONS`, `setupEventListeners`, `setupMessageHandlers`, `doScrollToHeader`, `setAllDetailsOpen`, `showDegradedModeIndicator`                                                                       | none                                                                                                                    |
| `bus.ts`                    | requests, responses, events                                                                               | `WebviewMessageBus`, `messageBus`                                                                                                                                                                                                                                                                | `pendingRequests`, `eventListeners`                                                                                     |
| `state.ts`                  | page-wide state                                                                                           | `globalState` (`currentDatasetFilePath`, `plotTimeoutMs` = 20000), `activePlotOperations`, `plotAllState` (`running`, `cancelled`)                                                                                                                                                               | itself                                                                                                                  |
| `render/dataInfo.ts`        | page from `dataLoaded`                                                                                    | `displayAll`, `displayDataInfo`, `renderFileInformation`, `renderRawModeButton`, `renderGroup`, `renderGroupPlotSection`, `configureExpandAll`                                                                                                                                                   | none                                                                                                                    |
| `render/variables.ts`       | variable cards, attributes, flags                                                                         | `renderDataVariable`, `renderCoordinateVariable`, `renderVariableDetails`, `renderPlotControls`, `renderAttributesTree`, `renderKeyValueItems`, `renderFlags`, `renderGroupDimensions`                                                                                                           | none                                                                                                                    |
| `render/representations.ts` | xarray repr, Troubleshooting, timestamp                                                                   | `displayHtmlRepresentation`, `displayTextRepresentation`, `decodingModeText`, `formatOpenReport`, `displayOpenReport`, `displayShowVersions`, `displayPythonPath`, `displayExtensionConfig`, `displayTimestamp`                                                                                  | none                                                                                                                    |
| `render/plotLayout.ts`      | line under a plot                                                                                         | `renderPlotLayout`                                                                                                                                                                                                                                                                               | none                                                                                                                    |
| `plotParams.ts`             | table of parameters, controls, parsing                                                                    | `PLOT_PARAMETERS`, `PLOT_PARAMETER_BY_KEY`, `LAYOUT_ROLE_PARAMETERS`, `renderPlotParameters`, `readPlotParameterTexts`, `parsePlotParameter`, `validatePlotParameterInput`, `syncColWrapAutoCheckbox`                                                                                            | none                                                                                                                    |
| `plotSettings.ts`           | model, levels, resolution, request                                                                        | `setPlotModel`, `scopeChain`, `updateLevelSettings`, `clearLevelSettings`, `inheritedSettings`, `settingSource`, `effectiveSettings`, `plotRequestFor`, `onPlotSettingsChange`                                                                                                                   | `model`, `store`, `listeners`                                                                                           |
| `plotEditor.ts`             | editor, summaries                                                                                         | `openPlotEditor`, `closePlotEditor`, `togglePlotEditor`, `editSetting`, `selectEditorTab`, `resetEditorBlock`, `plotFromEditor`, `handlePlotEditorEvent`, `handlePlotEditorKey`, `renderSettingsSummary`, `refreshSettingsSummaries`                                                             | `current`, `replacing`, `renderedSummaries` (WeakMap)                                                                   |
| `changedFields.ts`          | outline of set fields                                                                                     | `refreshChangedFields`, `handleChangedFieldEvent`                                                                                                                                                                                                                                                | none                                                                                                                    |
| `dimensionSlices.ts`        | slice boxes and slider                                                                                    | `renderDimensionSliceFields`, `sliceValueFromTexts`, `sliceDisplay`, `readSliceTexts`, `handleDimensionSliceEvent`, `initDimensionSliceRows`                                                                                                                                                     | none                                                                                                                    |
| `plotActions.ts`            | plot lifecycle                                                                                            | `createVariablePlot`, `cancelVariablePlot`, `handleCreateAllPlots`, `handlePlotGroup`, `handleCancelAllPlots`, `resetVariablePlot`, `handleResetAllPlots`, `saveVariablePlot`, `handleSaveAllPlots`, `saveVariablePlotAs`, `openVariablePlot`, `refreshStalePlots`, `hidePlotControlsForBrowser` | `runningPlots` (WeakMap controls → op id), `cancelledPlotOperations` (Set), `plottedWith` (Map controls → request JSON) |
| `errors.ts`                 | error panel, host commands                                                                                | `displayGlobalError`, `hideGlobalError`, `executeShowLogsCommand`, `executeShowSettingsCommand`, `executeInstallPackagesCommand`                                                                                                                                                                 | none                                                                                                                    |
| `export.ts`                 | capture for export                                                                                        | `captureWebviewContent`, `handleExportWebview`                                                                                                                                                                                                                                                   | none                                                                                                                    |
| `theme.ts`                  | High Contrast dark fix for the xarray repr                                                                | `watchThemeKind`                                                                                                                                                                                                                                                                                 | MutationObserver                                                                                                        |
| `util.ts`                   | escaping and helpers                                                                                      | `escapeHtml`, `escapeHtmlMultiline`, `formatFileSize` (base 1024), `attributeValueStrings`, `sanitizePathSegment`, `generateDefaultFileName`, `setMultilineText`, `findByData`, `clampPlotTimeout`, `uniqueId`                                                                                   | `uniqueIdCounter`                                                                                                       |

The page never calls `vscode.getState` / `setState`. All state lives as long as the page; `retainContextWhenHidden` keeps it while the tab is hidden. Closing the tab loses the plot settings.

### Start-up and dispatch

Importing `bus.ts` runs `createMessageBus`: `acquireVsCodeApi()` if it exists, else `new WebviewMessageBus(null)` (degraded mode). At the end of `main.ts`, `setupMessageHandlers` runs at once when not degraded (the script tag is the last child of `<body>`), then `initialize` on `DOMContentLoaded` or at once if the document is already parsed.

`handleDocumentClick` order: `.text-copy-button` → `button[id]` in `BUTTON_HANDLERS` → closest `[data-action]` (`<a>` gets `preventDefault`). For a `data-action` inside `.variable-plot-controls`, `PLOT_ACTIONS` wins; in degraded mode only `reset-plot` runs. `SETTINGS_ACTIONS` never run in degraded mode. `ACTIONS` last.

`change` handlers in order: `syncColWrapAutoCheckbox` (only `.plot-col-wrap-auto`), `handleDimensionSliceEvent`, `validatePlotParameterInput`, `handleChangedFieldEvent`, `handlePlotEditorEvent`. `input`: the same without the col_wrap one. `keydown`: `handlePlotEditorKey`. The store is written last because slice handlers rewrite other boxes.

### Requests (`bus.ts`)

`sendRequest(command, payload, {timeout = 60000, onTimeout, timeoutMessage})` posts `{id, timestamp, type: 'request', command, payload}`; ids are random base-36 + time. On timeout the pending entry is deleted, `onTimeout` runs (errors logged), and the promise rejects; a late response logs `Received response for unknown request`. Event listener exceptions are caught and logged per listener.

| Method                                                                   | Timeout                                                                                                            |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `createPlot(payload, timeoutMs)`                                         | `clampPlotTimeout(timeoutMs)`; `onTimeout` sends `abortPlot(operationId)`; message says the backend was terminated |
| `abortPlot`                                                              | 5000 ms                                                                                                            |
| `savePlot`, `openPlot`, `showNotification`                               | 60000 ms (default)                                                                                                 |
| `savePlotAs`, `refresh`, `setRawMode`, `exportWebview`, `executeCommand` | none (`null`): dialogs, backend loads, package installs                                                            |

### Rendering pipeline

`displayAll(state)` → `displayDataInfo(dataInfo, currentFile, extensionConfig)`:

1. No data → `displayGlobalError('No data available')`; `data.error` → `displayGlobalError(error)`; stop.
2. `globalState.plotTimeoutMs = clampPlotTimeout(config.plotTimeoutMs)`; `configureExpandAll(expandAllIncludesXarrayEncoding)`; `globalState.currentDatasetFilePath`.
3. `hideGlobalError`, `closePlotEditor`, `setPlotModel(data)`.
4. `#filePathCode` text, `#fileInfo` HTML (`renderFileInformation`: size, format, engines, Decoding line with `renderRawModeButton`).
5. Groups = `Object.keys(dimensions_flattened)` when `dimensions_flattened`, `coordinates_flattened`, `variables_flattened` are all present; `#group-info-container.innerHTML` = all `renderGroup` outputs; `refreshSettingsSummaries(container)`; first `<details>` opened. No groups → "No data available".
6. Hide `#loading`, show `#content`.

Then, if no error: the four representations (`displayHtmlRepresentation` / `displayTextRepresentation`, normal and per group), `displayShowVersions`, `displayOpenReport`; always `displayPythonPath`, `displayExtensionConfig`, `displayTimestamp`.

The container is rewritten on each load; plot images, open editors and `<details>` states are lost on Refresh, the settings store is not.

Element ids (`joinId`: `[^a-zA-Z0-9_]` → `-`, parts joined by `___`):

| Element          | Parts                                                                                                          |
| ---------------- | -------------------------------------------------------------------------------------------------------------- |
| group card       | `data-group`, group                                                                                            |
| group section    | `data-group`, group, `dimensions` / `coordinates` / `variables` / `attributes` / `encoding`                    |
| variable card    | `data-group`, group, `variable` or `coordinate`, name                                                          |
| variable section | card parts + `attributes` / `flags` / `encoding` / `plot`                                                      |
| per-group repr   | prefix id, group; text `<pre>`: `groupTextRepresentation`, group                                               |
| editor controls  | `plot-setting-<key>` (`plotSettingId`), `plot-slice-<joinId(dim)>`: unique because one editor exists at a time |

Sanitizing can make two ids equal (`a.b` and `a-b`). `displayTextRepresentation` fills the per-group `<pre>` blocks in order instead of by id for that reason; `getElementById` elsewhere returns the first match.

Escaping rules: every file-derived string goes through `escapeHtml` or `textContent` / `setMultilineText`. Exception by design: `displayHtmlRepresentation` inserts xarray's `_repr_html_` as is. Never put a file-derived value in a CSS selector: `findByData(root, selector, key, value)` compares `dataset` in JavaScript; `PLOT_PARAMETERS` keys (constants) are the only values interpolated in selectors. Flag colors from the file are used only when `isSafeFlagColor` (`src/shared/flags.ts`) accepts them. Layout roles from the backend are looked up with `hasOwnProperty` (`renderPlotLayout`).

### Plot settings resolution

Model (`setPlotModel`, each `dataLoaded`): `model.variables` keyed by variable path (`dataVariablePath`: `/name` in `/`, `<group>/<name>` elsewhere) with `group`, `dims` (name → size from `shape`) and `flagRelated` (`flags` present, or an `ancillary_variables` attribute); `model.groups` with `dims` (union over the group and its subgroups, largest size), `flagRelated` (any variable in the subtree) and its own `variables`.

Levels: `ScopeKey` = `v:<variable path>` or `g:<group path>`. `scopeChain(key)`:

- variable: `[v:path, g:<its group>, g:<parent>, ..., g:/]`
- group: `[g:path, g:<parent>, ..., g:/]`

`groupAncestors` keeps only groups present in the model (all of them when the model is empty), so a missing intermediate group is skipped, never invented.

Store: `Map<ScopeKey, LevelSettings>`, `LevelSettings = {params: RawParams, slices: Record<dim, [start, stop, step]>}`. `saveLevel` drops empty texts and empty slices and deletes a level with nothing left, then calls every listener. `updateLevelSettings(key, patch)` merges (keys absent from the patch are kept); `clearLevelSettings(key, 'params' | 'slices' | undefined)`.

Resolution, for a key with chain `C`:

```text
param p      = first level L in C with store[L].params[p].trim() != ''        (else unset)
slice of dim = first level L in C with any of store[L].slices[dim] non-empty  (else unset)
sliced dims  = union of the slice keys of every level in C, sorted
```

`plotRequestFor(variablePath)` returns `{options, invalid}`:

- `options.variable`, `options.dimensionSlices` = `sliceValueFromTexts` of the resolved slice of every sliced dim of the chain, including dims the variable does not have (a group slice). The backend drops those with a note (`python/sdv_backend/plotting/selection.py`).
- each parameter: resolved text → `parsePlotParameter`; an error goes to `invalid` as `<scopeTitle(level)>: <message>`; an unset `bool` gets its `default`; other unset parameters are absent.
- `createVariablePlot` then `compactPlotPayload` drops `undefined`, `null`, `''` and empty objects.

`inheritedSettings(chain, i)` resolves on `chain.slice(i + 1)`: what an empty control of level `i` falls back to, with `scopeSourceLabel` (`variable`, `file`, `group /a`). `effectiveSettings(key)` lists the slices (for a variable, only its own dims) then the parameters in table order, each with its source level: the summary content. `settingSource(key, {param | dimension})` gives the level that sets one value (summary and layout clicks).

Parameter kinds (`PLOT_PARAMETERS`, 22 entries): `dimension` (select of `scopeDimensions`, an unknown stored value is kept as an extra option), `bool` (select `''` / `true` / `false`), `choice` (select), `int`, `float`, `text` (text inputs), `colWrap` (number box + "auto" checkbox stored as the text `auto`). `numberError`: not finite (with a hint when the text has a comma), not an integer ≥ `min` (int, colWrap; default min 1), ≤ 0 when `positive` (size, aspect). vmin / vmax accept any finite number.

### Editor lifecycle (`plotEditor.ts`)

- Host = closest `[data-settings-scope]`: a variable `.variable-plot-controls` or a group `.group-plot-section`. It holds `.plot-settings-button`, `.plot-settings-summary`, `.plot-editor-host`.
- `openPlotEditor(host, active?, focus?)`: closes the editor of another host; creates `<div class="plot-editor" role="region">` once; `current = {host, element, chain, active}` (`active` defaults to the host's own level, or is ignored when not in the chain); `revealHost` opens every enclosing `<details>`; `renderEditor`; `focusSetting` (focus, `scrollIntoView`, `plot-field--focus` for 1600 ms).
- `renderEditor`: tabs (`role="tab"`, `aria-selected`, badge = `countLevelSettings`), hint, slice block (or "No dimensions."), parameter block (Flags fieldset only if `scopeHasFlags(active)`), footer. Writes `innerHTML` inside `withoutCapture`, then `initDimensionSliceRows`, `validatePlotParameterInput` on every `.plot-input` (wrong stored numbers are outlined again), `refreshChangedFields`.
- `handlePlotEditorEvent`: ignored when no editor, while `replacing`, outside the editor or outside a `.plot-field`; else `updateLevelSettings(active, {params: readPlotParameterTexts, slices: readSliceTexts})` and re-renders only the tabs (the focused control is not replaced).
- `handlePlotEditorKey`: ignores IME composition; Escape closes and focuses the Settings button; Enter in a text input dispatches `change` (so the store has the value) then `plotFromEditor`, which clicks the host's Create Plot or Plot group button.
- `closePlotEditor` removes the element inside `withoutCapture` (Chrome fires `change` on a focused input when it is removed) and resets `aria-expanded`. `displayDataInfo` calls it at each load.
- Summaries: listener registered in `initialize` → `refreshSettingsSummaries()` and `refreshStalePlots()` after every store change. A summary is rewritten only when its HTML differs from `renderedSummaries`. Chips carry `data-scope` (source level) and `data-focus-param` or `data-focus-dimension`; `settings-chip--here` when set at the host's own level.

### Slices (`dimensionSlices.ts`)

`sliceValueFromTexts([start, stop, step])`: all empty → `undefined`; start only (stop empty) → integer index (or the text when not an integer, step ignored); else `"start:stop"` or `"start:stop:step"`. The slider (two `input[type=range]`, inclusive indices 0..size-1) is rendered only for size > 1; `syncBoxesFromHandles` rewrites only the box whose index changed; `syncHandlesFromBoxes` maps negative values to positive positions and clamps beyond the size on the slider only. A negative step disables the slider (`slice-range--disabled`); stop ≤ start marks the stop box `aria-invalid`. `spreadSliceText` splits a pasted `a:b:c` over the boxes from the one typed in; `5:` puts the size in stop and selects it.

### Plot lifecycle (`plotActions.ts`)

`createVariablePlot(controls)` returns `'success' | 'error' | 'cancelled'`:

1. `plotRequestFor`; `invalid` non-empty → error "Invalid plot parameters, nothing was plotted" with the list; `'error'`.
2. `operationId = plot-<Date.now()>-<7 random base-36 chars>`; add to `activePlotOperations` and `runningPlots`; Create Plot disabled, Cancel shown; loading message.
3. `messageBus.createPlot({...compact options, operationId}, globalState.plotTimeoutMs)`.
4. If the id is in `cancelledPlotOperations` meanwhile → `'cancelled'`, result ignored.
5. `displayVariablePlot`: `plotData` must start with `iVBOR` (PNG base64) or the plot shows "Error creating plot: Python script failed". With an image, `plottedWith.set(controls, JSON of the compact options)`.
6. `finally`: remove the id from both sets; clear `runningPlots` only if it still holds this id.

`refreshStalePlots` compares, for each entry of `plottedWith`, the stored JSON with `JSON.stringify(compactPlotPayload(plotRequestFor(...).options))` and toggles `.plot-stale-note`; entries whose element left the page (`isConnected` false) are deleted.

`markPlotCancelled` shows "Plot cancelled." immediately; `cancelVariablePlot` then sends `abortPlot`. `plotMany(candidates, label)`: returns at once in degraded mode or when `plotAllState.running` (Plot all and Plot group exclude each other; `updatePlotAllUI` disables both); skips variables in `runningPlots`; `processWithConcurrencyLimit(..., 5)`; queued items see `plotAllState.cancelled` and are counted as cancelled; final notification `<label>: N successful, M failed, K cancelled` (warning if any failed; none when cancelled with no success). `handleCancelAllPlots` sets `plotAllState.cancelled`, marks every running plot cancelled, aborts every id with `Promise.allSettled`, notifies `Cancelled: N process(es) aborted`. `handlePlotGroup` takes the variables whose `variableGroup` equals the host's `data-group` (not subgroups).

Save / Save all / Save As / Open read the base64 from the shown `<img>` (`plotImageData`); without an image they show "No plot to save / open". Save all saves sequentially. Errors with "Matplotlib is not installed" get an Install matplotlib button (`data-action="install-packages" data-packages="matplotlib"`).

### Degraded mode and export

| Aspect        | Code                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Detection     | `typeof acquireVsCodeApi !== 'function'` or it throws → `WebviewMessageBus(null)`, `isDegradedMode`                                                                                                                                                                                                                                                                                      |
| Requests      | reject `Command '<x>' not available in degraded mode`                                                                                                                                                                                                                                                                                                                                    |
| UI            | `showDegradedModeIndicator`: "Browser Mode" in `#top-level-title`; hides `refreshButton`, `exportWebviewButton`, `createAllPlotsButton`, `resetAllPlotsButton`, `saveAllPlotsButton`, `[data-action="set-raw-mode"]`; `hidePlotControlsForBrowser`: variable Plot sections without image or message hidden, `.plot-controls-row` and `.plot-actions` hidden elsewhere, group rows hidden |
| Still working | copy buttons, Expand / Collapse All (`data-include-encoding` stored on the button), `<details>`                                                                                                                                                                                                                                                                                          |
| Capture       | `captureWebviewContent`: clone of `documentElement`, `.plot-editor` removed, `.plot-settings-button[aria-expanded=false]`; `null` on failure → error panel                                                                                                                                                                                                                               |

Pages exported before 0.13 lack `.plot-layout` (`PlotParts.layout` may be `null`).

### Stylesheet rules (`styles.css`)

| Rule                                                                                                                                        | Where                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Colors only from `--vscode-*`; hex / `rgba` only as `var()` fallbacks and pre-`color-mix` fallbacks                                         | `:root`, everywhere (no test enforces it)                                                                                                                              |
| Derived surfaces with `color-mix()`                                                                                                         | `@supports (color: color-mix(in srgb, red 50%, blue))` block; the `:root` values before it serve VS Code < 1.77                                                        |
| `--sdv-changed: var(--vscode-focusBorder)`                                                                                                  | `.plot-field--changed` (1 px outline, ` •` after the name), `.plot-layout-item--user`; not `inputOption.activeBorder` (near the background in the 2026 default themes) |
| High Contrast: `--sdv-border: var(--vscode-contrastBorder)`, no surfaces; 2 px outline on changed fields; `box-shadow` on user layout items | `body.vscode-high-contrast`, `body.vscode-high-contrast-light`                                                                                                         |
| `color-scheme` dark / light                                                                                                                 | from the body theme class                                                                                                                                              |
| Sticky header (`--sdv-header-height: 40px`) and top-level section titles                                                                    | `.header`, section summaries                                                                                                                                           |
| Small widths                                                                                                                                | ≤ 480 px stacked variable summary, icon-only header buttons; ≤ 600 px no timestamp; ≤ 380 px no version                                                                |
| `prefers-reduced-motion`                                                                                                                    | no transitions or animations                                                                                                                                           |
| Icons                                                                                                                                       | inline SVG `ICONS` (`src/shared/icons.ts`, `class="sdv-icon"`, `viewBox="0 0 16 16"`, `currentColor`); no emoji in rendered markup (console messages contain some)     |

## Constants

| Constant                     | Value                              | Where                                                        |
| ---------------------------- | ---------------------------------- | ------------------------------------------------------------ |
| Default request timeout      | 60000 ms                           | `bus.ts` `sendRequest`                                       |
| `abortPlot` timeout          | 5000 ms                            | `bus.ts`                                                     |
| Plot timeout                 | 20000 ms default, ≥ 1000, ≤ 600000 | `config.ts` `getPlotTimeoutMs`, `util.ts` `clampPlotTimeout` |
| `getDataInfo` timeout (host) | 5 min (`DATA_INFO_TIMEOUT_MS`)     | `src/python/DataProcessor.ts`                                |
| Plot concurrency             | 5                                  | `plotActions.ts` `plotMany`                                  |
| Scroll offset / highlight    | 80 px / 3000 ms                    | `main.ts` `doScrollToHeader`                                 |
| Copy feedback                | 2000 ms                            | `main.ts` `handleTextCopy`                                   |
| Focus flash                  | 1600 ms                            | `plotEditor.ts` `focusSetting`                               |
| Outline restore delay        | 100 ms                             | `OutlineProvider.switchToPanel`                              |
| Dev tools delay              | 1000 ms                            | `DataViewerPanel.handleDevMode`                              |
| Kill grace                   | 1000 ms                            | `runProcess.ts` `KILL_GRACE_MS`                              |
| Error history                | 100                                | `ErrorBoundary`                                              |

## Findings at 0.14.1

- The outline node "Data Groups" has the id `section-data-groups` (`HeaderExtractor.createDataViewerHeaders`), but the page has no element with that id (`HTMLGenerator.generateDimensionsAndVariables` renders `#group-info-container` without a section wrapper). A click on that node logs `Header not found` in the webview console and does not scroll. Its children (`data-group___<group>`) work. Found by reading the code; not reproduced in a live VS Code.
- `bus.ts` repeats the request list of `MessageTypes.ts` by hand; a renamed request compiles on both sides and fails at run time with `Unknown command`.
- No test checks the "theme colors only" or "no emoji" rules of the stylesheet and markup; `webviewExport.test.ts` checks only that the live page has a CSP and no inline script or handler.

## Tests by module

All in `test/suite/` (mocha `tdd`, run inside VS Code by `npm test`; inventory and traps in [testing reference](testing-reference.md#extension-tests-test)).

| Module                                         | Test file (tests)                                                                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extension.ts`                                 | `extension.test.ts` (27), `integration.test.ts` (12)                                                                                                                      |
| `DataViewerPanel.ts`                           | `dataViewerPanel.test.ts` (10)                                                                                                                                            |
| `UIController.ts`                              | `ui/UIController.test.ts` (19, some parameterized)                                                                                                                        |
| `HTMLGenerator.ts`                             | `ui/HTMLGenerator.test.ts` (16)                                                                                                                                           |
| `WebviewAssets.ts`                             | `ui/WebviewAssets.test.ts` (6)                                                                                                                                            |
| `ThemeManager.ts`, export, CSP                 | `ui/webviewExport.test.ts` (19)                                                                                                                                           |
| webview bundle (all modules)                   | `ui/webviewScript.test.ts` (51): jsdom, `HTMLGenerator.generateMainHTML(false, null, 1)` with the bundle inlined, fake `acquireVsCodeApi`; needs `out/webview/webview.js` |
| `MessageBus.ts`                                | `communication/MessageBus.test.ts` (7)                                                                                                                                    |
| `config.ts`                                    | `config.test.ts` (16)                                                                                                                                                     |
| `Logger.ts`                                    | `logger.test.ts` (19)                                                                                                                                                     |
| `ErrorBoundary.ts`                             | `error/ErrorBoundary.test.ts` (6)                                                                                                                                         |
| `runProcess.ts`                                | `common/runProcess.test.ts` (7)                                                                                                                                           |
| `PerformanceTimer.ts`, `HealthcheckManager.ts` | `common/PerformanceTimer.test.ts` (2), `common/HealthcheckManager.test.ts` (2)                                                                                            |
| `outline/`                                     | `outline/HeaderExtractor.test.ts` (10), `outline/OutlineProvider.test.ts` (21)                                                                                            |
| `onboarding/`                                  | `onboarding/sampleFile.test.ts` (3), `onboarding/selectPythonInterpreter.test.ts` (7), `onboarding/walkthrough.test.ts` (8)                                               |
| `shared/time.ts`                               | `shared/time.test.ts` (2)                                                                                                                                                 |

Webview behaviours and the `webviewScript.test.ts` test that covers each (names verbatim):

| Behaviour                       | Test                                                                                         |
| ------------------------------- | -------------------------------------------------------------------------------------------- |
| escaping of file-derived names  | `renders file-derived names as text, never as markup`                                        |
| no inline handlers              | `escapes error messages and uses no inline handlers`                                         |
| level resolution in the request | `createPlot sends the settings of every level: the nearest one wins`                         |
| group levels                    | `groups: settings flow from the file to the groups and their subgroups`                      |
| editor built on demand          | `the settings editor is built when opened, one at a time`                                    |
| summaries                       | `summaries name each setting and its level; a click opens it`                                |
| settings survive Refresh        | `settings are kept through Refresh, the editor is closed`                                    |
| `withoutCapture`                | `Reset is not undone by the change event of a box removed while focused`                     |
| plot timeout                    | `plot timeout aborts the backend and shows the error`                                        |
| Plot all skips running plots    | `Plot All does not start a second plot of a variable already plotting`                       |
| Cancel / Cancel all             | `Cancel stops the plot of one variable`, `Cancel All marks every running plot as cancelled`  |
| Plot group                      | `Plot group plots the variables of its group only`                                           |
| stale note                      | `a plot says when its settings changed after it was made`                                    |
| layout line click               | `an item under the plot opens the settings on its field`                                     |
| export capture                  | `export keeps cards, sections and the settings summaries, not the editor`                    |
| allowlisted commands            | `troubleshooting links post allowed commands`                                                |
| Reopen raw                      | `File Information shows the decoding mode; Reopen raw posts setRawMode, hidden in a browser` |

The webview in a real Chromium with the real backend: `scripts/qa/webview/` ([testing reference](testing-reference.md#webview-qa-scriptsqawebview)).
