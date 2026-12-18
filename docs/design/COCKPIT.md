# Cockpit — design

Status: **built** in **0.16.0** (2026-12-18: phases C1 to C3, § 12); designed and decided 2026-12-17. Issue [#152](https://github.com/etienneschalk/scientific-data-viewer/issues/152) ("Dashboard in own Pane"). The maintainer's decisions of 2026-12-17 are in § 10.

## 0. TL;DR

The extension has its own side bar since 0.15.0 (Activity Bar icon, with the **Remote Data (Zarr)** view and the **Scientific Data Structure** outline). This design adds a third view at its top: the **Cockpit**, a small panel where the state of the extension and its common actions sit in one place, with icons, like the dashboard and the stalk switches of a car.

- **Warning lamps** (one row): Python, Packages, Formats, Viewers, Errors, Remote. Like in a car, a lamp is **off when all is well** and lights up amber or red when something needs the user; a click on a lit lamp runs the action that fixes it (select an interpreter, install the missing packages, show the logs...).
- **Readouts** (two lines): the interpreter and where it comes from, the versions of Python and xarray, the engines found, the age of the last healthcheck.
- **Controls**: the common commands as icon tiles, one row per group: Open, Python, Diagnose, Remote, Settings. Every button runs a command that exists today; the cockpit adds **one** new command (Copy Diagnostics) and no setting.
- **Running**: the Python runs in progress (info, plot) with their age, a **Stop** button each and **Stop all**, shown only while something runs.

A `WebviewView` in the host, about 400 lines of TypeScript plus a page of about 300, no new dependency. Three phases (§ 8), about 4 days in all.

## 1. Why

The extension has 34 commands (`package.json` `contributes.commands`). A user reaches them through five doors, each with a part of them:

| Door                             | What it holds                                                                     | Problem                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Command palette                  | 19 commands, 20 with a viewer active (the others need a tree row or a viewer tab) | You must know the name. "Healthcheck", "Show Extension Logs", "Manage Extension Virtual Environment" are not guessable. |
| Status bar item `✓ SDV <source>` | Click runs the healthcheck; tooltip shows the interpreter path                    | One action. Hidden until the Python environment is refreshed.                                                           |
| Explorer context menu            | Open viewer, open folder, open selection, open as Kerchunk                        | Only on a file.                                                                                                         |
| Remote Data view title and rows  | Open URL, add catalog, refresh, credentials (in `...`), search, filter, copy      | Remote only. Credentials are two clicks deep.                                                                           |
| Getting Started walkthrough      | Sample file, uv environment, own interpreter                                      | Seen once, at the first start.                                                                                          |

The state of the extension is spread the same way: the interpreter in a status bar tooltip, the packages and engines in the healthcheck report (a Markdown file it writes in a new editor), the errors in the Output channel, the open viewers nowhere. When a plot fails, the user does not know where to look first. The healthcheck report answers it, but only once asked, and as a page to read.

## 2. What we have

### 2.1 Commands, grouped as the cockpit would show them

| Group    | Command (title)                                  | Id (`scientificDataViewer.` + )                     | Today in the palette    |
| -------- | ------------------------------------------------ | --------------------------------------------------- | ----------------------- |
| Open     | Open Scientific Data Viewer (file dialog)        | `openViewer`                                        | yes                     |
| Open     | Open Scientific Data Viewer (Folder)             | `openViewerFolder`                                  | yes                     |
| Open     | Open as Kerchunk / virtual Zarr                  | `openAsKerchunk`                                    | yes                     |
| Open     | Open Remote Dataset (Zarr URL)...                | `openRemoteDataset`                                 | yes                     |
| Open     | Open Sample File                                 | `openSampleFile`                                    | yes                     |
| Python   | Use My Own Python Interpreter                    | `selectPythonInterpreter`                           | yes                     |
| Python   | Set Up Extension-Managed Python Environment (uv) | `setUpExtensionOwnEnvironment`                      | yes                     |
| Python   | Manage Extension Virtual Environment             | `manageExtensionOwnEnvironment`                     | yes                     |
| Python   | Install Python Packages                          | `python.installPackages`                            | no                      |
| Python   | Refresh Python Environment                       | `refreshPythonEnvironment`                          | yes                     |
| Diagnose | Run Healthcheck                                  | `healthcheck`                                       | yes                     |
| Diagnose | Show Extension Logs                              | `showLogs`                                          | yes                     |
| Diagnose | Open Developer Tools                             | `openDeveloperTools`                                | yes                     |
| Diagnose | Export Webview Content (active viewer only)      | `exportWebview`                                     | when a viewer is active |
| Remote   | Add STAC Catalog...                              | `remote.addCatalog`                                 | yes                     |
| Remote   | Add / Remove Credentials for a Remote Store...   | `remote.addCredentials`, `remote.removeCredentials` | yes                     |
| Remote   | Refresh Remote Data                              | `remote.refresh`                                    | yes                     |
| Settings | Show Settings                                    | `showSettings`                                      | yes                     |
| Settings | Toggle Dev Mode                                  | `toggleDevMode`                                     | yes                     |
| Settings | Open Getting Started Walkthrough                 | `openWalkthrough`                                   | yes                     |

Not in the cockpit, because they act on a row or a tab, where they already are: `openViewerMultiple`, `expandAll`, the search / filter / copy / save commands of the Remote Data rows, `remote.openAsset`, `remote.loadMore`, `scrollToHeader`.

### 2.2 State the host already holds

| Lamp / readout    | Source (no new code to read it)                                                                                                 | Cost                       |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| Python            | `PythonManager.getCurrentEnvironmentInfo()` (`initialized`, `ready`, `source`, `path`), `notReadyReason`, `ownEnvironmentIssue` | free                       |
| Own environment   | `ExtensionVirtualEnvironmentManager.readEnvironmentState()` (revision), `getLastUpdated()`, `getUpdateReason()`                 | one small file read        |
| Packages, Formats | `runHealthcheck` → `components.dependencies`, `components.supportedFormats` (runs `check_package_availability.py`)              | one Python process, ~1 s   |
| Viewers           | `DataViewerPanel.getPanelCount()`, `getActivePanelCount()`, `getPanelsWithErrors()`                                             | free                       |
| Errors            | `ErrorBoundary.getInstance().getErrorHistory()` (the healthcheck counts the last 24 h)                                          | free                       |
| Remote            | `remote.catalogs` (config), Recent and Saved Searches (`globalState`), `CredentialStore.list()` → targets only                  | free; SecretStorage read   |
| Running           | `PythonManager` active operations (`isOperationActive`, `abortProcess`, `abortAllProcesses`)                                    | free; a list getter to add |
| Dev mode          | `getDevMode()`                                                                                                                  | free                       |

What is missing: change events. None of these classes fires an event when its state changes (the status bar item is updated by `refreshPython` calls spread in `extension.ts`). § 5.2 adds the few needed.

### 2.3 The healthcheck today

`runHealthcheck` checks 8 components (Panes, Panes with Error, Python Environment, Dependencies, Supported Formats, Configuration, Error Boundary, Memory Usage), each `healthy` / `warning` / `error` with a message, and `openHealthcheckReport` writes them in an untitled Markdown editor, with recommendations and the error history. The cockpit **reuses `runHealthcheck` as it is**: its lamps are a view of the same report, and the full report stays one click away. No second health logic.

## 3. The metaphor

| In a car                                      | In the cockpit                                                              |
| --------------------------------------------- | --------------------------------------------------------------------------- |
| Warning lamps, off when all is well           | Six lamps; lit amber (warning) or red (error) only when something needs you |
| Gauges (speed, fuel)                          | Readouts: interpreter, versions, engines, open viewers, last check          |
| Stalk switches ("commodo"), dashboard buttons | Buttons with an icon, grouped by what they act on                           |
| Hazard button                                 | **Stop all** Python runs                                                    |
| Service light → garage                        | A lit lamp's click runs the fix; **Healthcheck** gives the full report      |

"Off when all is well" is the main rule. A row of six green lights tells nothing and is read as decoration after a day; one amber lamp among dark ones is seen at once.

## 4. User experience

### 4.1 Where

A third view of the extension's side bar, **Cockpit**, above **Remote Data (Zarr)** and **Scientific Data Structure**. Open by default, about 320 px tall at VS Code's 13 px font (Running adds about 80 px while something runs); the user can fold it, move it or hide it like any view (VS Code keeps that). Folded, its title still shows a badge with the number of lit lamps (`WebviewView.badge`, VS Code 1.72+; the floor is 1.74).

The status bar item keeps its text (`✓ SDV uv`); its click **focuses the cockpit** instead of running the healthcheck (decision 1).

### 4.2 Layout (side bar about 300 px wide)

```
 COCKPIT (2)                                       ⟳   ⋯
 ───────────────────────────────────────────────────────
   Python  Packages  Formats  Viewers  Errors  Remote      <- lamps; here Packages
     ◯        ●         ●        ◯        ◯       ◯           and Formats lit amber
   Python 3.13.1 · uv environment, revision 4
   xarray 2026.4.0 · 6 of 7 engines · just now
 ───────────────────────────────────────────────────────
   OPEN       [File]    [Folder]   [Zarr URL]  [Sample]     <- icon tiles, the
   PYTHON     [Python]  [Install]  [Refresh]   [uv env]        label under the
   DIAGNOSE   [Health]  [Logs]     [DevTools]  [Copy]          icon, the full
   REMOTE     [Catalog] [Keys 2]   [Reload]                    command title
   SETTINGS   [Settings][Dev mode] [Guide]                     as tooltip
 ───────────────────────────────────────────────────────
   RUNNING (only while something runs)
   plot  b04 · S02MSIL2A_...zarr      12 s   [Stop]
   info  sample_climate.nc             1 s   [Stop]
                                             [Stop all]
```

The slides (§ 11) draw it in the VS Code dark theme, with the other states.

- **Lamps**: an icon and a word under it. Off: the icon in `--vscode-disabledForeground`. Warning: `--vscode-editorWarning-foreground`. Error: `--vscode-editorError-foreground`. Busy (a check or a rebuild in progress): `--vscode-progressBar-background`, pulsing. The tooltip says the message of the healthcheck component (`Missing optional packages: cfgrib`) and what a click does.
- **Readouts**: plain text, `--vscode-descriptionForeground`. The interpreter path is in the tooltip, with the home folder written `~`.
- **Tiles**: the colors of the viewer's secondary buttons (`styles.css`), an icon from `src/shared/icons.ts` (inline SVG, no emoji, no codicon font; the missing ones are added there) and a short label under it (8 characters at most); the full command title is the tooltip. A row of labelled buttons was tried in the slides first: 460 px tall, too much above Remote Data. Narrow side bar (below about 240 px): the group names and labels go, the icons stay (container query on the view's width).
- **Running**: hidden when empty. **Stop all** asks nothing: stopping a run loses nothing but the wait.
- The view title has **Refresh** (runs the healthcheck again) and `...` with **Run Healthcheck (full report)**.

### 4.3 What a lit lamp does when clicked

| Lamp     | Lit when (from the healthcheck component)                                                       | Click                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Python   | not initialized (busy), no interpreter (red), not ready (red), own environment not used (amber) | The walkthrough step **Set up Python**, or the message `reportOwnEnvironmentNotUsed` shows today |
| Packages | core missing (red), optional missing (amber)                                                    | **Install Python Packages** with the missing ones                                                |
| Formats  | no engine (red), some missing (amber)                                                           | The tooltip names the formats lost (GRIB without `cfgrib`); click installs                       |
| Viewers  | a viewer has an error (amber), above 10 open (amber)                                            | Reveals the first viewer with an error                                                           |
| Errors   | errors in the last 24 h (amber)                                                                 | **Show Extension Logs**                                                                          |
| Remote   | no catalog in `remote.catalogs` (amber)                                                         | **Add STAC Catalog...**                                                                          |

The memory and configuration components of the healthcheck get no lamp of their own: when they warn, the **Errors** lamp's tooltip names them and the full report has the details. Six lamps fit a 300 px side bar; eight do not.

### 4.4 When the lamps are computed

- **At the first show of the view** (not at activation: a user who never opens the side bar pays nothing), then after each change of interpreter, each install and each rebuild of the own environment: `runHealthcheck`, one Python process.
- **Free parts at once**, on events: viewers opened or closed, an error recorded, a run started or ended, a setting changed.
- No timer. The **Refresh** button runs the check again.

### 4.5 Copy Diagnostics (the one new command)

`scientificDataViewer.copyDiagnostics` puts on the clipboard a short text to paste in a GitHub issue: extension version, VS Code version, platform, interpreter source, Python and xarray versions, engines found, lamps lit and their messages. It leaves out what the user may not want to publish: no paths (the home folder would name the user), no URL of an open remote store, no catalog URL added by the user, no credential target. The full healthcheck report stays the way to get the paths.

## 5. How it works

### 5.1 Pieces

| Piece                                        | What                                                                                                                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `package.json`                               | View `scientificDataViewer.cockpit`, `"type": "webview"`, first in the `scientificDataViewer` container; command `copyDiagnostics`; view title menu.                     |
| `src/cockpit/CockpitView.ts` (new)           | `WebviewViewProvider`: builds the page (CSP like `HTMLGenerator`), keeps one `CockpitState`, sends it on change, runs the page's allowlisted commands.                   |
| `src/cockpit/state.ts` (new)                 | `cockpitState(sources): CockpitState`: pure, from the healthcheck report and the free sources of § 2.2 to lamps, readouts and the running list. Tested alone.            |
| `src/panel/webview/cockpit.ts` (new)         | The page: draws the state it gets, sends `run` / `stop` / `refresh`. Bundled by `scripts/build-webview.mjs` as `out/webview/cockpit.js`, with the viewer's `styles.css`. |
| `src/python/PythonManager.ts`                | `onDidChangeEnvironment` and `onDidChangeRuns` events (`vscode.EventEmitter`), a `runningOperations()` getter (id, kind, target, start time).                            |
| `src/DataViewerPanel.ts`, `ErrorBoundary.ts` | One `onDidChange` event each (panel added / removed / error; error recorded).                                                                                            |
| `python/check_package_availability.py`       | Also prints the version of each package found (`importlib.metadata.version`), for the readouts.                                                                          |
| `.vscodeignore`                              | `!out/webview/cockpit.js`.                                                                                                                                               |

### 5.2 Protocol

One message each way, kept apart from the viewer's `MessageBus` (the cockpit has no request / answer pair):

- host → page: `{ type: 'state', state: CockpitState }`, the whole state each time (under 2 kB).
- page → host: `{ type: 'run', command: CockpitCommand }`, `{ type: 'stop', id?: string }` (no id: all), `{ type: 'refresh' }`.

`CockpitCommand` is a string union of the command ids of § 2.1 plus the lamp actions; the host checks it against that fixed list and ignores anything else. The page never names a command the host has not listed, and never passes arguments: a lamp's action (which packages to install, which viewer to reveal) is resolved by the host from its own state.

### 5.3 Security

- The page shows no secret and no URL: credentials appear as a count (`Credentials (2)`), their targets only in the tooltip of the Remote lamp, which are bucket or host names the user typed. Never a token.
- No `command:` links, no `enableCommandUris`: a run goes through the allowlist of § 5.2.
- The CSP of the viewer: `default-src 'none'`, scripts by nonce, styles from the extension.
- Copy Diagnostics leaves out paths and URLs (§ 4.5).

## 6. What it does not do

- No plot or file controls: those belong to a viewer tab.
- No settings editor: **Settings** opens VS Code's, filtered on the extension. Dev mode is the one switch, because it is a toggle already.
- No graph of memory or times: a cockpit shows what needs you now, not history. The healthcheck report keeps the error history.
- No second health logic: lamps come from `runHealthcheck` and the free sources (§ 2.3).

## 7. Tests

- `test/suite/cockpit/state.test.ts`: each healthcheck component status → the right lamp and action; the running list; Copy Diagnostics text has no path, URL or credential target (a fixture with a home folder, a remote URL and a credential target).
- `test/suite/cockpit/CockpitView.test.ts`: a `run` with a command off the list does nothing; `stop` aborts the operation named; the state is sent once per change.
- `webviewScript.test.ts`-style test of the page: lamps drawn from a state, buttons send the right message, the narrow layout keeps one button per command.
- The remote tour gets a chapter at its end: the cockpit with all lamps off, then with `cfgrib` hidden (amber Formats).
- Manual test plan of 0.16.0: a step with an interpreter without `zarr` (amber Packages, click installs it), a failing file (amber Viewers, click reveals it), a long remote plot stopped from **Running**.

## 8. Phases

| Phase | What                                                                                                                        | Estimate   |
| ----- | --------------------------------------------------------------------------------------------------------------------------- | ---------- |
| C1    | The view, lamps from the healthcheck at first show, readouts, the button groups, the allowlist, the status bar click, tests | 2 days     |
| C2    | Live updates (the four events), **Running** with Stop and Stop all, the lamp actions of § 4.3, the badge                    | 1–1.5 days |
| C3    | Copy Diagnostics, package versions in the readouts, narrow layout, tour chapter, manual test step, user and developer docs  | 1 day      |

About 4 days. C1 alone is already useful: it is the "all buttons in one place" of the issue. All three were built together (§ 12).

## 9. Release

**0.16.0** (decision 5). Issue #152 asked for it in the 0.15.0 side bar, but building it there would delay 0.15.0 by about 4 days; the remote features do not depend on it. 0.15.0 ships the side bar with its two views; the cockpit becomes its first view in 0.16.0, with its manual test step in the 0.16.0 plan.

## 10. Decisions

Taken by the maintainer on 2026-12-17:

1. **Status bar click**: focuses the cockpit. The healthcheck stays a cockpit button and an entry of its title menu.
2. **Lamps off when all is well** (§ 3): no green lamps.
3. **When the healthcheck runs**: lazily, at the first show of the view, then after each environment change. Never at activation, never on a timer.
4. **Copy Diagnostics**: without paths and URLs (§ 4.5). The full report keeps them.
5. **Release**: 0.16.0, not 0.15.0 (no time before 0.15.0).
6. **Name**: "Cockpit".

## 11. Slides

`scripts/slides/cockpit/index.html` (built by `scripts/slides/build.py` into `artefacts/slides/cockpit/`): the problem, the inventory, mockups of the cockpit in its states (all well, a missing package, a failing viewer, runs in progress, narrow side bar), how it works, the phases and these decisions.

## 12. What was built (0.16.0)

All of §§ 4-7, in one go (branch `eschalk/cockpit`): `src/cockpit/CockpitView.ts` (provider, events, allowlist), `src/cockpit/state.ts` (lamp rules, readouts, Running, Copy Diagnostics), `src/shared/cockpit.ts` (control table, messages), `src/panel/webview/cockpit.ts` (page, third bundle `out/webview/cockpit.js`). Differences from the design, found while building it:

- **Sizes from a real side bar.** At the default width the page gets 298 px (VS Code pads the view): the labels took the mockup's sizes (`0.78em`), the page's own side padding went from 10 to 4 px and the lamps lost their gap and border, so `Packages` and `Dev mode` fit with Linux's wide default font. `cockpit-tour.mjs` logs the labels that are still cut.
- **The scrollbar gutter stays reserved** (`scrollbar-gutter: stable`, as in the viewer): a short cockpit that starts to scroll moves nothing. It costs 12 px of the 298, paid by a group column of `4.3em` (was `4.6em`) and 2 px between buttons (was 3).
- **Lamp labels at `0.74em`** (the buttons keep `0.78em`): at `0.78em`, `Packages` and `Formats` touched.
- **The light of a lit lamp** is a soft disk (radial gradient) behind its icon, not a CSS `drop-shadow` on the SVG: a user saw the shadow badly drawn, which the headless tour never showed. Nothing is left to clip.
- **The Errors lamp opens the healthcheck**, not the logs (§ 4.3 said Show Extension Logs): the report's Error History lists each recorded error with its operation and time, where the logs mix them with everything else. Maintainer's decision of 2026-12-18.
- **A dark lamp's icon is solid, then translucent as a whole** (`color: --vscode-foreground` and `opacity: 0.5` on the SVG): `disabledForeground` has alpha, so strokes painted in it were brighter where they cross (159 against a median of 108 on a grey of 24; now 114 at most).
- **Dev mode is a wrench**: a switch icon looked like a toggle control inside the button, which is the toggle itself.
- **Use This Environment** first in the **uv env** menu (Manage Extension Virtual Environment), and **Use It Again** on the message of **Python**: the cockpit could leave the uv environment in one click but needed a settings edit to come back.
- **Shorter source names** in the first readout (`uv environment`, `Python extension`, `override setting`, `system Python`): the longer names were cut at that width.
- **Check Again** on the view title (command `scientificDataViewer.cockpit.refresh`, hidden from the palette); its `...` menu has **Run Healthcheck** and **Copy Diagnostics**.
- **Running** lists info and plot runs, with Stop, and package installs, without Stop (asked by the maintainer on 2026-12-18: an install can take minutes; pip stopped halfway can leave a broken environment). The package check and rebuilds show as a pulsing lamp, without Stop (Stop of a package check would leave the lamps in a wrong state).
- The narrow layout is a media query on the page width (no container queries in VS Code 1.74's Chromium), as § 4.2 expected.
- **The badge** is drawn by VS Code on the extension's Activity Bar icon, not on the view title (§ 4.1 expected the title): it is seen while the Explorer is open, which serves the same purpose.
- The slides keep the mockups; real screenshots: `artefacts/cockpit-tour/shots/` (paranoia step `cockpit`).
