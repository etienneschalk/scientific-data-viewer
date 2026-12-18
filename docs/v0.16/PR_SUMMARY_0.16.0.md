# v0.16.0 — Cockpit: warning lamps, readouts and the common commands in the side bar

Branch `eschalk/cockpit`, based on `eschalk/v0.15.0` (0.15.0, not released yet: remote Zarr stores). Issue [#152](https://github.com/etienneschalk/scientific-data-viewer/issues/152).

Design: [COCKPIT.md](../design/COCKPIT.md) (decisions of 2026-12-17 in its § 10). Hub: [GETTING_STARTED.md](./GETTING_STARTED.md). Test plan: [MANUAL_TEST_PLAN_0.16.0.md](./MANUAL_TEST_PLAN_0.16.0.md).

## Summary

| Change              | Effect                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cockpit view        | `scientificDataViewer.cockpit`, a `WebviewView` first in the extension's side bar: 6 lamps, 2 readouts, 18 icon buttons in 5 groups, Running with Stop / Stop all, badge with the number of lit lamps (VS Code draws it on the extension's Activity Bar icon)                                                                                                                                           |
| Lamp rules          | `src/cockpit/state.ts`, pure: Python from the environment info, Packages and Formats from the healthcheck's package check, Viewers / Errors / Remote from what the host holds (panels, error history, catalogs)                                                                                                                                                                                         |
| Lazy check          | The package check runs at the first show of the view, then after each environment change (`PythonManager.onDidChangeEnvironment`); one flight at a time, asked again during a check: once more after it                                                                                                                                                                                                 |
| Page protocol       | Page → host: `ready`, `run{control}`, `lamp{lamp}`, `stop{id?}`; host → page: `state`. The host runs only the commands of `CONTROLS`, reads lamp actions from its own last state, stops only the info / plot runs it lists                                                                                                                                                                              |
| Copy Diagnostics    | New command: versions, platform, lit lamps; home folder `~`, other paths `<path>`, URLs `<url>`, no file names or credential targets                                                                                                                                                                                                                                                                    |
| Status bar          | The click focuses the cockpit (`scientificDataViewer.cockpit.focus`) instead of running the healthcheck                                                                                                                                                                                                                                                                                                 |
| Package check       | `check_package_availability.py` adds `_python` and `_versions`; `PythonManager.checkPackages` returns `{availability, versions, python}`; the healthcheck report keeps it (`packages`)                                                                                                                                                                                                                  |
| Events              | `PythonManager.onDidChangeEnvironment` / `onDidChangeRuns` / `runningOperations()`, `DataViewerPanel.onDidChangePanels` / `reveal()`, `ErrorBoundary.onDidRecordError`                                                                                                                                                                                                                                  |
| Switch to uv        | `ExtensionVirtualEnvironmentManagerUI.manage`: first item **Use This Environment** (`setUp`) or **Use My Own Interpreter Instead** (`scientificDataViewer.selectPythonInterpreter`), by `useExtensionOwnEnvironment` and no override; `setUp` with an override set warns and offers **Clear Override** (`clearOverridePythonInterpreter`); **Use It Again** on the message of `selectPythonInterpreter` |
| Process output      | `runProcess` decodes with `TextDecoder` (`readText`), not `setEncoding`: a VS Code 1.150.0 window had a broken `string_decoder` for every extension (`StringDecoder is not a constructor`)                                                                                                                                                                                                              |
| PEP 668             | `PythonManager.installPackages` throws `ExternallyManagedError` when pip (`externally-managed-environment`) or uv (`is externally managed`) refuses; the install command shows it with **Use the Extension Environment (uv)** / **Select Another Interpreter**, never `--break-system-packages`                                                                                                         |
| Installs in Running | `PythonManager.installPackages` registers an `install` run for its duration (`runningOperations`, `onDidChangeRuns`); `CockpitRun.stoppable` is false for it: no Stop, not in Stop all, not counted by the Viewers lamp. Dark lamp icons: solid color, `opacity` on the SVG                                                                                                                             |
| Packaging           | `out/webview/cockpit.js` (third webview bundle, own `.vscodeignore` pattern): 102 files (98 before: the footprint's `stacFootprint.js` had not been counted)                                                                                                                                                                                                                                            |
| Real VS Code check  | `scripts/demo-video/cockpit-tour.mjs`, paranoia step `cockpit` (full): the check at first show, Sample tile, Copy Diagnostics pasted without a path, status bar focus, a broken file lighting Viewers; 5 screenshots in `artefacts/cockpit-tour/shots/`                                                                                                                                                 |

Checked (2026-12-18): `npm test` 462 passing (15 new in `test/suite/cockpit/`, 4 for the switch to the uv environment, 1 for process output without `setEncoding`, 1 for an externally managed interpreter), pytest 459 passed, the cockpit tour in VS Code 1.147.0 (the labels and group names measured in the page: none cut at a 298 px wide view, 286 px for the body with the scrollbar gutter kept; a broken `.nc` lights Viewers and Errors amber and the Activity Bar icon shows 2). Not checked: a light or high contrast theme, Windows and macOS fonts, a real interpreter without `cfgrib` (M3 of the test plan), Stop on a real long plot (M7).

## Testing

```bash
source ~/.nvm/nvm.sh && nvm use
npm run compile && npm run typecheck && npm run lint
env -u ELECTRON_RUN_AS_NODE npm test
.venv/bin/python -m pytest python/tests -q
.venv/bin/python scripts/architecture/generate.py --check
python scripts/generate_readme.py --no-timestamp     # README up to date
npx vsce ls | wc -l                                   # 102 files, out/webview/cockpit.js included
.venv/bin/python scripts/paranoia/checks.py docs      # links, anchors, repository paths of docs/
# The cockpit in a real VS Code (offline, about 1 minute):
env -u ELECTRON_RUN_AS_NODE node scripts/demo-video/record.mjs --package --skip-setup --scenario scripts/demo-video/cockpit-tour.mjs --out artefacts/cockpit-tour
```

## Commits

1. feat(cockpit): a Cockpit view first in the side bar: warning lamps, readouts, the common commands as icon tiles, runs with Stop (#152)
2. feat(cockpit): the Errors lamp opens the healthcheck, installs listed under Running, dark lamp icons drawn solid
3. fix(cockpit): keep the scrollbar gutter, so a short cockpit that scrolls moves nothing; a full test plan for the cockpit
