# Scientific Data Viewer v0.16.0 Release Notes

**TL;DR** — A **Cockpit** at the top of the extension's side bar: warning lamps that light up only when something needs you, the versions in two lines, the common commands as icon buttons, and the Python runs in progress with a Stop button.

- **Warning lamps**: Python, Packages, Formats, Viewers, Errors, Remote. Dark while all is well; amber or red when something is wrong, with the reason in the tooltip. Click a lit lamp to fix it: set up Python, install the missing packages (after a confirmation), show the viewer with an error, list the recent errors (healthcheck), add a STAC catalog. The extension's icon in the Activity Bar shows the number of lit lamps, so it is seen while another side bar is open.
- **Readouts**: the Python version and where the interpreter comes from, the xarray version, how many engines are installed, and when this was checked.
- **Icon buttons**, one row per group: Open, Python, Diagnose, Remote, Settings. Every one runs a command that already exists, but **Copy Diagnostics**.
- **Running**: the info and plot runs in progress, with their age, **Stop** and **Stop all**; package installs too, without Stop.
- **Copy Diagnostics**: versions, platform and lit lamps for a bug report, without paths, URLs or file names.
- The status bar item `✓ SDV …` now opens the cockpit. **Run Healthcheck** is still in the command palette and on the cockpit's **Health** button.
- **Back to the uv environment from its menu**: **Manage Extension Virtual Environment** (the cockpit's **uv env** button) starts with **Use This Environment** when another interpreter is used, and the message after **Use My Own Python Interpreter** has **Use It Again**. Before, switching back meant editing a setting.
- **Fixed**: `Failed to execute Python script: StringDecoder is not a constructor`, seen once in VS Code 1.150.0 together with the same error in Git, Ruff and GitLens. The extension no longer depends on the part of Node that was broken; reloading the window also clears it.
- **Fixed**: **Install** on a Python installed by uv or by the system (marked externally managed, PEP 668) showed pip's refusal as is. It now explains it and offers the extension's uv environment or another interpreter.
- How to use it: [Cockpit](user/cockpit.md) in the user guide.

## Rationale

### Why a cockpit

The extension had 34 commands, a status bar item and a healthcheck report, but no place that shows its state at a glance. The usual questions (which Python is used? is zarr installed? why did this file fail?) took a trip to the command palette or the logs. The cockpit puts the answers and the commands that act on them in one view, like the dashboard of a car: lamps that stay dark until something is wrong, and the controls under your hand. The design, with the alternatives weighed and the maintainer's decisions of 2026-12-17: [`docs/design/COCKPIT.md`](design/COCKPIT.md).

### Why the lamps are off when all is well

Six green lamps say nothing and train the eye to ignore the view. A lamp lights only when there is something to do, so one lit lamp stands out, and the count on the extension's icon in the Activity Bar is the number of things to look at.

### When it checks

The Packages and Formats lamps need one Python process (the package check of the healthcheck). It runs the first time the view shows, then after each change of environment (another interpreter, an install, a rebuild of the extension's environment). Never at start and never on a timer: a user who never opens the side bar pays nothing. The other lamps follow what the extension already knows, at once. **Check Again** (the circular arrow on the view title) runs the check by hand.

### What the page may ask

The cockpit is a webview. Its page only names what was clicked: a button, a lamp or a run. The extension runs only the commands of its own table, reads the action of a lamp from its own state, and stops only the runs it lists (never a package check or an install). Text from the extension (messages, file names) is drawn as text, never as HTML. The page has no inline script and loads nothing from the network.

### Copy Diagnostics

A bug report needs versions, not a home folder or the URL of a private store. The text writes the home folder `~`, replaces any other path with `<path>` and any URL with `<url>`, gives only the number of viewers, and leaves out credential targets.

## Upgrade notes

- **A new view, Cockpit**, first in the Scientific Data Viewer side bar (the extension's icon in the Activity Bar), above **Remote Data (Zarr)** and **Scientific Data Structure**. Fold it, drag it elsewhere or hide it (right-click its title > **Hide**) like any view; VS Code remembers.
- **The status bar item opens the cockpit** instead of running the full healthcheck. Run the healthcheck from the command palette (**Scientific Data Viewer: Run Healthcheck**), the **Health** button, or the cockpit's `...` menu.
- New command **Scientific Data Viewer: Copy Diagnostics**.
- **Manage Extension Virtual Environment** has a new first item: **Use This Environment**, or **Use My Own Interpreter Instead** when the environment is already used.
- No new setting. The extension's own environment is not rebuilt (same `ENVIRONMENT_REVISION`).

## Manual verification

The full procedure: [`docs/v0.16/MANUAL_TEST_PLAN_0.16.0.md`](v0.16/MANUAL_TEST_PLAN_0.16.0.md). In short:

1. Click the extension's icon in the Activity Bar: **Cockpit** is the first view. After a few seconds the second readout says `xarray … · N of 7 engines · just now`. With all packages installed, every lamp is dark.
2. Click **Sample** (Open row): the sample file opens in the viewer.
3. Click **Copy** (Diagnose row), then paste in a new file: versions and lamps, no path, no file name.
4. Click the Explorer icon, then the status bar item `✓ SDV …`: the cockpit comes back.
5. Select an interpreter without `cfgrib` (**Python** button): Packages and Formats light amber, the extension's icon in the Activity Bar shows `2`. Click the Packages lamp: a confirmation names `cfgrib` and the interpreter.
6. Start a plot that takes several seconds (a remote store, M7 of the test plan): **Running** shows `plot  <variable> · <store>` with its age; **Stop** ends it.
7. With the extension's uv environment in use, click **Python** and pick an interpreter: the message says the environment is no longer used. Click **uv env**: the menu says `not in use` and starts with **Use This Environment**. Pick it: the first readout says `uv environment` again.
8. Select a Python installed by uv (`uv python install 3.13`, then that interpreter in **Python: Select Interpreter**), then click the lit Packages lamp and confirm: the message says the interpreter is managed by uv or by the system, with **Use the Extension Environment (uv)** and **Select Another Interpreter**.

## Known limitations

- The lamps of Packages and Formats are only as fresh as the last check. A package installed from a terminal shows after **Check Again** or the next change of environment.
- **Running** lists the runs of the viewers (info and plot) and the package installs. An install has no Stop: pip stopped halfway can leave a broken environment. A package check or a rebuild of the extension's environment shows as a pulsing Python lamp, not under Running.
- The cockpit learns that an interpreter refuses installs only when pip refuses: the Packages lamp still offers **Install** for it.
- The narrow layout (icons only) starts below 240 px of page width, not from the side bar's own width.
- The cockpit's slides (`scripts/slides/cockpit/`) still show the mockups of the design, not screenshots of the built view (those are in `artefacts/cockpit-tour/shots/` after the paranoia step `cockpit`).

## Summary of changes

| Area        | Change                                                                                                                                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Added**   | **Cockpit** view: six warning lamps, readouts, 18 icon buttons in 5 groups, Running with Stop / Stop all, badge with the lit lamps (`src/cockpit/`, `src/panel/webview/cockpit.ts`)                          |
| **Added**   | Command **Copy Diagnostics**: versions and lit lamps without paths, URLs, file names or credential targets                                                                                                   |
| **Added**   | **Use This Environment** / **Use My Own Interpreter Instead** first in Manage Extension Virtual Environment, **Use It Again** after Use My Own Python Interpreter, **Clear Override** when the override wins |
| **Added**   | Check Again on the view title; Run Healthcheck and Copy Diagnostics in its `...` menu                                                                                                                        |
| **Added**   | `scripts/demo-video/cockpit-tour.mjs`: the cockpit in a real VS Code, 5 screenshots; paranoia step `cockpit`                                                                                                 |
| **Changed** | The status bar item focuses the cockpit (it ran the healthcheck)                                                                                                                                             |
| **Changed** | `check_package_availability.py` also reports the Python version and the package versions                                                                                                                     |
| **Fixed**   | Python runs no longer fail with `StringDecoder is not a constructor` when another extension broke the shared extension host's streams (`runProcess` decodes with `TextDecoder`)                              |
| **Fixed**   | **Install** on an externally managed Python (PEP 668: installed by uv or the system) explains the refusal and offers the uv environment or another interpreter (`ExternallyManagedError`)                    |
