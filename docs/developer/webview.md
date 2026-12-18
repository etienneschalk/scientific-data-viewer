# Webview

How the viewer page works: the bundle, the entry point, the message bus, the rendering of the data, the plot settings (levels, editor, summaries), the size of a remote plot, plotting, the stylesheet and the HTML export. For contributors; the host side is in [extension host](extension-host.md), the place of the webview in the system in [architecture](architecture.md), and the exhaustive reference for agents in [frontend internals](../agents/frontend-internals.md).

## Build

The webview code is TypeScript in `src/panel/webview/`, bundled by esbuild into one classic script, `out/webview/webview.js` (`scripts/build-webview.mjs`: entry `main.ts`, `format: 'iife'`, `platform: 'browser'`, `target: 'es2021'`). It must stay one file: an exported HTML page inlines it. The same build writes a second bundle, `out/webview/search.js` (entry `searchPage.ts`): the Advanced Search tab of the Remote Data view, a separate page with its own small message set (see [Advanced Search](extension-host.md#advanced-search)); it shares no module with the viewer but `src/shared/cql2.ts` and `src/shared/icons.ts`, and adds the map (`searchMap.ts`) and the coastlines (`worldOutline.ts`, written by `scripts/world_outline.py`). It loads the same `styles.css` and uses its classes (`.header`, `.plot-editor`, `.plot-controls-subsection`, `.plot-field`, `.slice-boxes`, `.slice-range`), so a change to those classes shows in both pages. A third bundle, `out/webview/cockpit.js` (entry `cockpit.ts`, 0.16.0), is the page of the Cockpit view: it shares `src/shared/cockpit.ts` (control table, message types) with `src/cockpit/` and `icons.ts`, loads the same `styles.css` and uses its own `ck-` classes. The build also defines `__SUPPORTED_EXTENSIONS__` from `contributes.languages` of `package.json` plus `.zip`; the error panel lists them (`SUPPORTED_EXTENSIONS` in `util.ts`).

```bash
npm run compile   # build:webview, then tsc for the host, then tsc -p src/panel/webview (type check only)
npm run watch     # esbuild in watch mode, plus tsc -watch for the host
```

The folder has its own `tsconfig.json`: DOM types, `strict`, `noEmit`, `types: []` (no Node, no `vscode`). The root `tsconfig.json` excludes `src/panel/webview`. The stylesheet is not bundled: the page loads `src/panel/webview/styles.css` as is (`WEBVIEW_STYLESHEET` in `src/panel/WebviewAssets.ts`).

The bundles import only their own modules and `src/shared/` (`icons.ts`, `ids.ts`, `time.ts`, `plotLayout.ts`, `flags.ts`, `cql2.ts`), which import nothing. It never imports `vscode` or a host module, so the message protocol is the only contract with the host. A side effect: a few values are written on both sides and must change together, for example the four command ids of `errors.ts` (the host allows them in `WEBVIEW_ALLOWED_COMMANDS`), the plot timeout bounds (`clampPlotTimeout` in `util.ts`, `getPlotTimeoutMs` in `config.ts`), and the estimate of a remote plot (`plotEstimate` in `plotSettings.ts` and `estimate_bytes` in `python/sdv_backend/remote.py`, `sizeText` in `plotEditor.ts` and `_size_text` in the same file).

## Start-up: `main.ts`

Importing `bus.ts` creates the single `messageBus`. While the page is in VS Code, `main.ts` registers the event handlers at once: the script tag is the last element of `<body>`, so the page exists, and no host event can be missed before `DOMContentLoaded`. `initialize` then:

1. Starts `watchThemeKind` (`theme.ts`).
2. Installs one delegated listener per event type on `document`: `click`, `change`, `input`, `keydown`.
3. In a browser, switches to [degraded mode](#degraded-mode-exported-pages); in VS Code, subscribes to every change of the plot settings to refresh the summaries and the "Settings changed" notes (`onPlotSettingsChange`).

| Host event                   | Webview function                                                                                                                         |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `dataLoaded`                 | `displayAll` (`render/dataInfo.ts`)                                                                                                      |
| `error`                      | `displayGlobalError` (`errors.ts`)                                                                                                       |
| `scrollToHeaderCommandEvent` | `doScrollToHeader`: opens every enclosing `<details>` and, for a group, its card; scrolls 80 px above the element, highlights it for 3 s |
| `exportWebviewCommandEvent`  | `handleExportWebview` (`export.ts`)                                                                                                      |

### One listener, no inline handlers

The CSP forbids inline event handlers, so no element has an `onclick`. `handleDocumentClick` looks, in this order, for a `.text-copy-button` (copies the text of the element named in `data-target-id`), a header button by id (`BUTTON_HANDLERS`: `refreshButton`, `expandAllButton`, `collapseAllButton`, `exportWebviewButton`, `createAllPlotsButton`, `cancelAllPlotsButton`, `resetAllPlotsButton`, `saveAllPlotsButton`), then the closest `[data-action]`:

| `data-action`                                                                                | Where                                                 | Function                                           |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------- |
| `create-plot`, `cancel-plot`, `reset-plot`, `save-plot`, `save-plot-as`, `open-plot`         | inside a `.variable-plot-controls`                    | `PLOT_ACTIONS` in `main.ts` → `plotActions.ts`     |
| `open-settings`, `edit-setting`, `editor-tab`, `editor-reset`, `editor-close`, `editor-plot` | Settings buttons, summary chips, layout items, editor | `SETTINGS_ACTIONS` → `plotEditor.ts`               |
| `show-logs`, `show-settings`, `install-packages`, `add-credentials`                          | error panel and plot errors                           | `errors.ts` (commands run on the host)             |
| `set-raw-mode`                                                                               | File Information                                      | Reopen raw / Reopen decoded (`setRawMode` request) |
| `plot-group`                                                                                 | group Plot section                                    | `handlePlotGroup`                                  |

New dynamic elements get a `data-action` and an entry in one of these tables; never an inline handler.

The `change` and `input` listeners call, in order: the col_wrap "auto" checkbox (`syncColWrapAutoCheckbox`), the slice boxes and slider (`handleDimensionSliceEvent`), the number check (`validatePlotParameterInput`), the changed-field outline (`handleChangedFieldEvent`) and the settings store (`handlePlotEditorEvent`). The last two come last because the first ones can rewrite other controls.

## Talking to the host: `bus.ts`

`WebviewMessageBus` is the only module that calls `acquireVsCodeApi`; the others import `messageBus`. `sendRequest(command, payload, options)` posts `{type: 'request', id, timestamp, command, payload}` and returns a promise settled by the response with the same id. Each request has a timeout, 60 s by default; `null` means none, for requests whose duration depends on the user or on a long backend run: `refresh`, `setRawMode`, `savePlotAs`, `exportWebview`, `executeCommand`. `abortPlot` waits 5 s. `createPlot(payload, timeoutMs)` uses the plot timeout from the settings and, when it fires, sends `abortPlot` so the Python process stops. A response that arrives after its timeout is ignored with a console warning. The message list is in [protocols](../agents/protocols.md).

## Degraded mode: exported pages

An exported HTML file opened in a browser runs the same script without `acquireVsCodeApi`. The bus is then created with `null`, `isDegradedMode` is true, every request rejects and no host event handler is registered. `showDegradedModeIndicator` adds a "Browser Mode" label to the title and hides Refresh, Export, Plot all, Clear all, Save all and the Reopen raw / Reopen decoded link. `hidePlotControlsForBrowser` hides the Plot section of every variable without a plot or a message, and the buttons of the others; group Plot sections keep only their settings summary. Clicks on plot actions (except Reset), and on every settings action, do nothing. Copy buttons, Expand All and Collapse All still work.

The export (`captureWebviewContent` in `export.ts`) clones the page as shown, removes the settings editor and sets `aria-expanded="false"` on the Settings buttons: the editor is the only form on the page, and the summaries are the record of the settings used. The host then inlines the script and stylesheet and writes the theme colors into the file (see [extension host](extension-host.md#export-and-the-themes)).

## Rendering the page

The host writes the skeleton (`HTMLGenerator`); the webview fills it from each `dataLoaded` payload. `displayAll(state)`:

1. `displayDataInfo`: shows the error panel instead when the data has an `error`. Otherwise stores the plot timeout and the file path in `globalState`, records on the Expand All button whether it opens Xarray Encoding sections, hides the error panel, closes the settings editor, rebuilds the plot model (`setPlotModel`), fills the file path and File Information (size, format, engines, Decoding line with Reopen raw / Reopen decoded; a remote store shows its URL, the format "Zarr (remote)" and no size), and renders one card per group in the order of `dimensions_flattened`. The first group card is open.
2. Fills the four xarray representation sections, the Troubleshooting blocks (How this file was opened, Python Interpreter Path, Extension Configuration, Show xarray version information) and the "Loaded:" time.

The whole group container is rewritten at each load; there is no diffing. The plot settings are not part of the page: they live in `plotSettings.ts` and survive the rewrite (see [Plot settings](#plot-settings)).

**Group card** (`renderGroup` in `render/dataInfo.ts`): title `Group: <name>` with counts, then the sections Plot (only when the group or a subgroup has a data variable), Dimensions, Coordinates, Variables, Attributes, and Xarray Encoding (closed, only when reported).

**Variable card** (`renderVariableDetails` in `render/variables.ts`): a summary row (name, dimensions, dtype, shape, size or "Empty") that opens the card, then the small value when the backend sent one, and the sections Attributes (open), Flags (open, CF flag variables only, `renderFlags`), Xarray Encoding (closed) and, for data variables, Plot. The Plot section element is the `.variable-plot-controls`; it carries `data-variable` (the variable path, `/name` in the root group) and `data-settings-scope`.

**Element ids** come from `joinId(parts)` in `src/shared/ids.ts`: every character outside `[a-zA-Z0-9_]` becomes `-`, parts are joined with `___`. The outline (`HeaderExtractor`) builds the same ids, which is how a click in the outline finds its element. Examples: `data-group___-___variable___temperature` for the card of `temperature` in `/`, then `...___attributes`, `...___plot`.

**Escaping.** Every value from the file goes through `escapeHtml` (attributes and text) or `textContent`. The only HTML inserted as is is xarray's own repr (`displayHtmlRepresentation`): xarray escapes the data in it, and it uses only inline `<style>` and CSS-only toggles, which the CSP allows. Attribute values are shown with `attributeValueStrings`: strings as is, numeric arrays like numpy prints them (`[0.1, nan, inf]`), other values as JSON. A file-derived value is never put in a CSS selector: `findByData` compares `data-*` attributes in JavaScript.

**Expand All / Collapse All** (`setAllDetailsOpen` in `main.ts`) open or close every `<details>`, except that Expand All leaves `.xarray-encoding-section` closed unless `expandAllIncludesXarrayEncoding` is on. The choice is stored on the button (`data-include-encoding`), so an exported page keeps it.

## Plot settings

Every plot control is optional: an empty field means "let the backend choose". Settings belong to a level: a data variable, a group (and its subgroups), or the whole file (the root group `/`). The principle and the backend side are in [PLOTTING.md](../PLOTTING.md#in-the-webview-from-the-settings-to-the-request); the diagram is [Plot parameters, from the controls to the request](../architecture/README.md#7-plot-parameters-from-the-controls-to-the-request).

![Plot parameters, from the controls to the request](../architecture/svg/plot-parameters.svg)

### The table: `plotParams.ts`

`PLOT_PARAMETERS` is the single list of plot parameters. Each entry gives the key of the `createPlot` payload, the label (the xarray name), a hint, a kind (`dimension`, `bool`, `int`, `float`, `text`, `colWrap`, `choice`), the fieldset (Facets, Axes, Color, Flags, Figure), the tooltip and, depending on the kind, a default, a minimum, a placeholder or the choices. The editor controls, their reading, their check and the request are all built from it. The Flags fieldset is shown only for a CF flag variable or a variable with `ancillary_variables`.

Values are kept as the text of their control (`RawParams`, `''` = not set), so the editor can be removed and rebuilt without losing anything, a wrongly typed number included. `parsePlotParameter` turns a text into the value sent; `validatePlotParameterInput` outlines a wrong number while typing (`aria-invalid`, custom validity, the reason in the tooltip). Adding a parameter also needs a CLI flag and backend support: [recipes](recipes.md).

### Levels and which one wins: `plotSettings.ts`

- **Model.** `setPlotModel(dataInfo)`, at each load, records the groups, the data variables, their dimensions and sizes, and for each variable its chunk grid and stored item size from its xarray encoding (`encoding.chunks`, `encoding.dtype`). A group's dimensions include those of its subgroups (largest size).
- **Levels.** A level is a `ScopeKey`: `v:<variable path>` or `g:<group path>`. `scopeChain(key)` lists the levels that apply to a key: the variable, its group, then each parent group up to `/`.
- **Store.** A `Map` from level to `LevelSettings` (`params`: control texts; `slices`: the three box texts per dimension). Empty values are not stored; a level with nothing set is deleted. Every change calls the listeners (`onPlotSettingsChange`).
- **Resolution.** For each parameter and for each dimension slice separately, the first level of the chain that sets it wins. Example: `cmap=magma` on the whole file and `cmap=viridis` on group `/ocean` give viridis to every variable of `/ocean` and its subgroups, magma to the others.
- **Request.** `plotRequestFor(variablePath)` builds the `createPlot` options: the resolved values, `dimensionSlices` for every sliced dimension of the chain, and every `bool` parameter (its default when no level sets it). A number typed wrong at the winning level is returned in `invalid` and blocks the plot with a message that names the level.
- **Lifetime.** The store lives as long as the tab: it survives Refresh and Reopen raw, and is lost when the tab closes. Nothing is written to disk.

### The editor and the summaries: `plotEditor.ts`

Each Plot section (variable or group) is a host: an element with `data-settings-scope`, a Settings button, a summary and an empty `.plot-editor-host`. Only one editor exists at a time; it is built when a Settings button is clicked and removed when closed, so a file with hundreds of variables never holds hundreds of sets of controls.

- **Tabs** are the levels of the host's chain: This variable, Group `/a`, ..., Whole file, each with a badge counting the values it sets. A tab shows the controls of its level; an empty control shows in grey what it falls back to (`inheritedSettings`: the value of a level to its right, and where it comes from), else "auto" or the default.
- **Blocks**: Dimension slices `isel` and Plot parameters `plot`, each with its own Reset button that clears that block at the level shown. The footer has Create Plot (Plot group for a group host), Close, and the keys Enter (store and plot) and Escape (close).
- **Storing.** Every `input` / `change` in the editor stores the controls of the level shown (`updateLevelSettings`). While the editor's content is replaced or removed, nothing is stored (`withoutCapture`): Chrome fires `change` on a focused box as it is removed, which would put back values a Reset had cleared.
- **Summaries.** `renderSettingsSummary` lists, under each Plot button row, every setting that applies with the level that sets it ("Settings: all automatic" when none). A chip, or an item of the layout line under a plot, opens the editor on the level that sets it with the focus on its field (`editSetting`). `refreshSettingsSummaries` rewrites a summary only when its HTML changed.

### Changed fields and slices

`changedFields.ts` adds `plot-field--changed` to every `.plot-field` that holds a value at the level shown (a non-empty text or select, a checked col_wrap "auto"), so the outlines show exactly what this level sets.

`dimensionSlices.ts` renders, per dimension, three boxes (start : stop : step) and a two-handle slider kept in sync both ways. The value sent is nothing when the boxes are empty, an integer index when only start is set, else the string `start:stop[:step]` (Python slice rules, stop excluded, negative values count from the end). Typing or pasting `0:24:2` in one box spreads it over the three; `5:` puts the dimension size in the stop box, since an empty stop means an index. A negative step disables the slider, and a stop at or before start is outlined in red. The slider is hidden for dimensions of size 1.

### What a plot reads (remote stores)

For a remote store, a note after each variable's Create Plot button gives the size of the chunks the plot would read, before anything is read: `Reads at most 6.7 MB`, or `Reads about 302.0 MB, above the 64.0 MB budget` in the warning color when the backend's download budget would refuse it. The webview computes it alone: no request, no Python process.

- `plotEstimate(variablePath)` in `plotSettings.ts` multiplies, per dimension, the number of chunks the resolved slice touches (`chunksTouched`) by the chunk length, then by the stored item size. It is the rule of `estimate_bytes` in `python/sdv_backend/remote.py`, rewritten with Python's slice rules: negative indices count from the end, steps, out-of-range bounds clamped. If the two disagree, the note says a plot fits and the backend refuses it, or the reverse.
- `refreshPlotEstimates` in `plotEditor.ts` writes the `.plot-estimate` span of every Plot section (`.plot-estimate--over` above the budget). It runs after each load and at every change of the plot settings, so it follows the Dimension slices fields as they are typed.
- The budget comes from `remoteMaxDownloadMB`, which the host adds to the extension config of `dataLoaded` for remote stores only (`globalState.remoteMaxDownloadMB`). A new value of the setting reaches the note at the next load; the plot itself uses the new value at once.
- Hidden for local files, for a variable without a chunk grid, when `showXarrayEncodingAttributes` is off (no encoding is sent) and while a slice is invalid. Sizes are in powers of 1000, like the backend's messages.

## Plotting: `plotActions.ts`

`createVariablePlot(controls)`:

1. `plotRequestFor` builds the options; invalid numbers stop here with an error under the variable.
2. A new `operationId` (`plot-<time>-<random>`) is added to the request and to `activePlotOperations`; Create Plot is disabled and Cancel shown; the card and its Plot section open.
3. `messageBus.createPlot` waits for the response. A result whose operation was cancelled meanwhile is ignored. A PNG (base64 starting with `iVBOR`) is shown as a `data:image/png` image, with the layout line under it (`render/plotLayout.ts`: the plot kind, each slice and role, outlined when the user set it, notes for choices that could not be used). Anything else is an error message with a Copy button, and an Install matplotlib button when matplotlib is missing.
4. The request sent is remembered per plot (`plottedWith`). When the settings that apply change later, the note "Settings changed: plot again to apply them" appears (`refreshStalePlots`).

Cancel (`cancelVariablePlot`) shows the plot as cancelled at once and sends `abortPlot`. Plot all (`handleCreateAllPlots`) and Plot group (`handlePlotGroup`, only the group's own variables, not its subgroups) go through `plotMany`: at most 5 plots at a time so that cancel requests still get through, variables already plotting are skipped, and a notification counts successes, failures and cancellations. Cancel all stops the queue and aborts every running plot. Save writes `sdv-plots/<data file>/<group>/<variable>_<timestamp>.png` next to the data file through the host (`generateDefaultFileName`); Save As opens a save dialog on the host; Open writes the PNG to the temp folder and opens it in VS Code. Reset and Clear all remove the plots and keep the settings.

## Errors in the page: `errors.ts`

`displayGlobalError(message, details, errorType)` fills the `#error` panel (all text escaped), hides `#loading`, `#content` and the toolbar (`#header-controls`), and adds the troubleshooting list: the Getting Started wiki page, Extension Settings (`data-action="show-settings"`), one install link per format (`data-action="install-packages"`, `data-packages`; remote Zarr: `fsspec` and `aiohttp`, and `obstore` for S3 keys), Add credentials for a store behind a login (`data-action="add-credentials"`), the Output panel (`show-logs`) and the issue tracker. When the error type is `RemoteOpenError` and the suggestion names Add credentials (a store that refused anonymous access, or the saved credentials), an **Add credentials** button also appears under the message. It runs `scientificDataViewer.remote.addCredentials` without arguments (`executeAddCredentialsCommand`); the host asks for the credentials of the panel's store and reloads the panel once they are saved. `hideGlobalError` clears it and shows the toolbar again at the next successful load. Plot errors stay under their variable.

## Styles: `styles.css`

- **Theme colors only.** Colors come from the `--vscode-*` variables VS Code sets on the page. `:root` defines `--sdv-*` tokens for spacing, radii and control height, and a few derived surfaces (`--sdv-border`, `--sdv-surface`, `--sdv-highlight`...). The `@supports (color: color-mix(...))` block mixes them from theme colors; the `:root` values before it are the fallbacks for VS Code older than 1.77 (no `color-mix()`). Hex values appear only as fallbacks inside `var()`. `--sdv-changed` (the outline of changed fields and of user items in the layout line) is `--vscode-focusBorder`, visible in every default theme.
- **High Contrast.** `body.vscode-high-contrast` and `body.vscode-high-contrast-light` get explicit borders (`--vscode-contrastBorder`) and no tinted surfaces; changed fields get a 2 px outline, since every border already has the contrast color. `theme.ts` sets `data-theme="dark"` on `<body>` in High Contrast dark (and follows theme changes with a `MutationObserver`) because the xarray repr switches to its dark palette only on `vscode-dark` or `data-theme="dark"`.
- **Layout.** The header toolbar is sticky; the top-level section titles stick under it (`--sdv-header-height: 40px`). Every `<details>` gets a VS Code style twistie. Below 480 px wide the variable summary stacks and header buttons show only their icon; below 600 px the load time is hidden, below 380 px the version. `prefers-reduced-motion` removes transitions.
- **Shared with the Advanced Search page**, which adds only its own parts in an inline style (`STYLE` in `searchPage.ts`). `textarea` and `input[type='date']` are styled with the other fields for that page.
- **No emoji.** Icons are inline SVG from `ICONS` in `src/shared/icons.ts` (`.sdv-icon`, 16 px line icons drawn with `currentColor`), shared with the host's `HTMLGenerator`. An image or font file would need a CSP exception.

## State

`state.ts` holds the small page-wide state: `globalState` (current file path or URL, plot timeout, download budget of a remote store), `activePlotOperations` (for Cancel all) and `plotAllState` (Plot all running, cancelled). Other state lives at module level where it is used: the plot model, the settings store and its listeners in `plotSettings.ts`; the open editor in `plotEditor.ts`; the running, cancelled and plotted requests in `plotActions.ts`. The page does not use `getState` / `setState`: everything lives as long as the page, which VS Code keeps while the tab is hidden (`retainContextWhenHidden`).

## Tests

`test/suite/ui/webviewScript.test.ts` runs the real page in jsdom: `HTMLGenerator.generateMainHTML(false, null, 1)` with the bundle inlined, and a fake `acquireVsCodeApi` that records what the page posts. It reads `out/webview/webview.js`, so run `npm run compile` first. It covers rendering and escaping, the variable and group cards, CF flags, the plot settings levels, editor and summaries, slices, plotting, cancelling, timeouts, Plot all / Plot group, Expand All, the export, and for remote stores the size next to Create Plot (budget, no chunk grid, negative index, step, negative step, index out of range, local file), the Add credentials button and the scroll to a group's card. `test/suite/ui/webviewExport.test.ts` covers the CSP of the live page, the inlining and the theme rewrite. The webview in a real Chromium with the real backend: `node scripts/qa/webview/run-all.mjs` (see [testing](testing.md)).
