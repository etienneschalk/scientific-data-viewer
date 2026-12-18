# v0.16.0 — Manual test plan

About 45 minutes. v0.16 adds the **Cockpit** view ([design](../design/COCKPIT.md), [user guide](../user/cockpit.md)): M1 its first show, M2 its buttons, M3 to M6 each kind of lit lamp, M7 Running and Stop (package installs too), M8 Copy Diagnostics and the status bar, M9 a narrow or short side bar and the themes, M10 the switch between the extension's uv environment and your own interpreter, M11 **Install** on a Python installed by uv. Each step says what to do and what you should see. Write the result in the [results sheet](#results-sheet) at the end.

Only M6 and M7 need the internet. M10 and M11 change which interpreter the extension uses: do them last, and set your usual interpreter back afterwards.

## Before you start

1. Install the build under test: `npm run package`, then **Extensions > … > Install from VSIX** with `artefacts/vsix-releases/scientific-data-viewer-0.16.0.vsix` (or press F5 from the repository).
2. A Python interpreter with every package (the extension's own environment, or your own after **Install**), and a second one **without `cfgrib`** for M3 (`python -m venv ~/sdv-no-cfgrib && ~/sdv-no-cfgrib/bin/pip install xarray matplotlib netCDF4 h5netcdf scipy zarr rioxarray cdflib`).
3. Internet access for M6 and M7 (remote catalogs and stores).
4. Open a folder in VS Code (**File > Open Folder**, any folder).
5. For M10 and M11: [uv](https://docs.astral.sh/uv/getting-started/installation/) on the `PATH` of VS Code.
6. This build comes after 0.15.0 (remote Zarr stores), whose test plan is [`MANUAL_TEST_PLAN_0.15.0.md`](../v0.15/MANUAL_TEST_PLAN_0.15.0.md).

Where to look:

- **The Cockpit** is the first view of the extension's side bar: click the Scientific Data Viewer icon in the Activity Bar (far left). From top to bottom: six **lamps**, two **readouts** (the interpreter, then xarray and the engines), five rows of **buttons**, and **Running** while something runs.
- **A lamp's tooltip** (hover it) gives its state, the details (e.g. the formats you cannot open) and, when it is lit, `Click: <what the click does>`.
- **The badge**: the number of lit lamps is drawn on the extension's icon in the Activity Bar, not on the view title.
- **The view title bar** (mouse over the view): the circular arrow is **Check Again**; the `...` menu has **Run Healthcheck** and **Copy Diagnostics**.
- **Show Extension Logs** (command palette, or the **Logs** button) shows what the extension did, e.g. the package check and its result.

## M1 — First show, lamps dark

1. Reload the window (**Developer: Reload Window**) with the Explorer shown, not the extension's side bar.
2. Click the extension's icon in the Activity Bar.
   - **Cockpit** is the first view, above **Remote Data (Zarr)**.
   - Six lamps in a row: Python, Packages, Formats, Viewers, Errors, Remote. For a moment Packages and Formats pulse (the check runs), the second readout says `Checking the packages...`.
   - Then every lamp is dark (grey). Readouts: `Python 3.x.y · uv environment, revision 4` (or `· override setting`, `· Python extension`, `· system Python`) and `xarray 2026.x.y · 7 of 7 engines · just now`.
   - The extension's icon in the Activity Bar has no number.
   - The dark lamp icons are grey with even strokes: no brighter dot where two lines cross (look at the globe of Remote and the corners of Packages).
3. Hover the readouts: the tooltip is the interpreter path, the home folder written `~`.
4. Wait two minutes: the second readout ends with `· 2 min ago`.

## M2 — Buttons

1. Five rows: **Open** (File, Folder, Zarr URL, Sample), **Python** (Python, Install, Refresh, uv env), **Diagnose** (Health, Logs, DevTools, Copy), **Remote** (Catalog, Keys, Reload), **Settings** (Settings, Dev mode, Guide). Each tooltip says what its button does.
2. **Sample**: the sample file opens in the viewer.
3. **Zarr URL**: the input box of **Open Remote Dataset (Zarr URL)...** opens. Press Escape.
4. **Health**: the full healthcheck report opens, as before from the status bar.
5. **Dev mode** (a wrench): the button turns blue (on); click again: back to grey. **Settings** shows `scientificDataViewer.devMode` changing with it.
6. **Keys**: saves credentials for a store (or press Escape). With credentials saved, the Keys button shows their number in its corner.
7. **Guide**: the Getting Started walkthrough opens.

## M3 — Packages and Formats lamps, Install

1. **Python** button, choose the interpreter without `cfgrib` (or set `scientificDataViewer.python.overridePythonInterpreter` to it).
   - The Python lamp pulses while the environment changes, then Packages and Formats light **amber**. The extension's icon in the Activity Bar shows **2**; click the Explorer icon: the number stays on the extension's icon.
   - Second readout: `… · 6 of 7 engines`.
   - Tooltip of Formats: `GRIB: cfgrib engine (cfgrib missing)` and `Click: Install Python Packages: cfgrib`.
2. Click the Packages lamp: a confirmation `Install cfgrib into ~/sdv-no-cfgrib/bin/python?`. Click **Cancel**: nothing is installed.
3. Click the **Install** button: the same confirmation. Click **Install**: cfgrib is installed, then the check runs again by itself and both lamps go dark.
4. Set the interpreter back to the complete one.

## M4 — Python lamp red

1. Set `scientificDataViewer.python.overridePythonInterpreter` to `/nonexistent/python`.
   - The Python lamp turns **red**; its tooltip gives the reason. Without any interpreter, Packages and Formats are dark (`Not checked: no Python interpreter`) and the first readout says `No Python interpreter`.
2. Click the Python lamp: the Getting Started walkthrough opens.
3. Clear the setting: the lamp goes dark after the environment is set up again.

## M5 — Viewers and Errors lamps

1. Create a file `broken.nc` holding the text `not a netcdf file` and open it with the viewer.
   - The viewer shows its error page. Viewers lights **amber** (`1 of 1 viewer open with an error`); Errors lights amber too if the error was recorded (`1 error in the last 24 h`).
   - A lit lamp has an amber icon with a soft round light behind it, drawn whole: no light cut at the icon's edges or half drawn.
   - The tooltip of Errors ends with `Click: Run Healthcheck (lists the errors)`.
2. Click another editor tab, then the Viewers lamp: the `broken.nc` tab comes to the front.
3. Close it: Viewers goes dark. Errors stays lit for 24 hours; its click opens the healthcheck report, whose Error History lists the `broken.nc` error.

## M6 — Remote lamp

1. In the user `settings.json`, set `"scientificDataViewer.remote.catalogs": []`.
   - Remote lights **amber**: `No STAC catalog in scientificDataViewer.remote.catalogs`.
2. Click it: the input box of **Add STAC Catalog...** opens. Press Escape and remove the setting: the lamp goes dark.

## M7 — Running and Stop

1. Open **ERA5** (`gs://gcp-public-data-arco-era5/ar/1959-2022-full_37-1h-0p25deg-chunk-1.zarr-v2`) with **Zarr URL**. While it opens, **Running** appears under the buttons: `info  1959-2022-full_37-1h-0p25deg-chunk-1.zarr-v2` with its age in seconds, and the Viewers lamp pulses.
2. Plot `2m_temperature` with the dimension slice `time = 0`. While it runs: `plot  2m_temperature · 1959-…zarr-v2`.
3. Click **Stop** on that row: the row goes away and the plot stops without an image. With two runs listed, **Stop all** stops both.
4. Hover a row: its tooltip is the store name, never the full URL.
5. In an interpreter of yours where a package is missing (M3), click the lit Packages lamp and confirm: while it installs, **Running** shows `install  cfgrib` (the packages) with its age and no Stop button; its tooltip says it cannot be stopped. The row goes when the install ends.

## M8 — Copy Diagnostics and the status bar

1. Click **Copy** (Diagnose row), then **File > New Text File** and paste.
   - Lines: `Scientific Data Viewer 0.16.0`, `VS Code … · <platform> <arch>`, the Python readout, `xarray … · engines: …`, `Lamps lit: none` (or the lit lamps), `Viewers: N open, M with an error`, `Errors: N in the last 24 h`.
   - No path, no URL, no file name, no credential target.
2. Do the same from the command palette: **Scientific Data Viewer: Copy Diagnostics**.
3. Click the Explorer icon, then the status bar item `✓ SDV …` (bottom right): the extension's side bar comes back with the cockpit.
4. Cockpit title bar: the circular arrow (**Check Again**) runs the check again (the lamps pulse a moment); its `...` menu has **Run Healthcheck** and **Copy Diagnostics**.

## M9 — Narrow side bar and themes

1. Drag the side bar to its narrowest: the group names and button labels go, the icons stay; the lamps wrap on two rows of three.
2. Back at the default width, every label is whole: `Packages`, `Formats`, `Dev mode`, `DIAGNOSE`, `SETTINGS`.
3. Make the cockpit short: drag the border between **Cockpit** and **Remote Data (Zarr)** up until the buttons no longer fit. A scroll bar appears on the right; the lamps and buttons keep their place and width (the room of the scroll bar is kept even when nothing scrolls). Collapse the view and open it again: nothing jumps.
4. Switch to a light theme, then a high contrast theme: lamps, readouts and buttons follow the theme colors; the dark lamps stay readable.

## M10 — From the uv environment to your own interpreter and back

Needs the extension's uv environment set up and in use (first readout `uv environment`).

1. Click **Python** (Python row) and pick another interpreter. The message says the uv environment is no longer used and has a **Use It Again** button. The first readout changes.
2. Click **uv env**: the menu title is `Extension Environment (uv): not in use` and its first item is **Use This Environment**. Pick it: the first readout says `uv environment` again.
3. Click **uv env** again: the title is `... in use` and the first item is **Use My Own Interpreter Instead**; it opens **Python: Select Interpreter**. Press Escape.
4. Click **Python** again, then **Use It Again** on the message: back to `uv environment`.
5. Set `scientificDataViewer.python.overridePythonInterpreter` in your user settings to a Python path, then **uv env** > **Use This Environment**: a warning says the override takes precedence. **Clear Override**: the setting is empty again and the readout says `uv environment`.

## M11 — Install on a Python installed by uv

1. Install a Python with uv (`uv python install 3.13`) and select it in **Python: Select Interpreter** (on Linux: `~/.local/bin/python3.13`, or the path `uv python find 3.13` prints).
2. If a package is missing, the Packages lamp lights: click it and confirm. Otherwise run **Scientific Data Viewer: Install Python Packages** from a viewer's missing-package message.
3. An error message says the interpreter is managed by uv or by the system (PEP 668), with **Use the Extension Environment (uv)** and **Select Another Interpreter**. Nothing was installed into that Python.
4. **Use the Extension Environment (uv)**: the environment is created if needed, the first readout says `uv environment`, the lamps go dark.

## Results sheet

| Step | Result (OK / KO + note) | Tester / date |
| ---- | ----------------------- | ------------- |
| M1   |                         |               |
| M2   |                         |               |
| M3   |                         |               |
| M4   |                         |               |
| M5   |                         |               |
| M6   |                         |               |
| M7   |                         |               |
| M8   |                         |               |
| M9   |                         |               |
| M10  |                         |               |
| M11  |                         |               |
