# Cockpit

The **Cockpit** is the first view of the extension's side bar (click the Scientific Data Viewer icon in the Activity Bar, or the status bar item `SDV ...`). It shows the state of the extension at a glance and puts its common commands under your hand. Since 0.16.0.

```
 COCKPIT (2)                                       ⟳   ⋯
   Python  Packages  Formats  Viewers  Errors  Remote      <- lamps
   Python 3.13.1 · uv environment, revision 4               <- readouts
   xarray 2026.4.0 · 6 of 7 engines · just now
   OPEN       [File]    [Folder]   [Zarr URL]  [Sample]     <- buttons
   PYTHON     [Python]  [Install]  [Refresh]   [uv env]
   DIAGNOSE   [Health]  [Logs]     [DevTools]  [Copy]
   REMOTE     [Catalog] [Keys]     [Reload]
   SETTINGS   [Settings][Dev mode] [Guide]
   RUNNING                                                  <- only while something runs
   plot  b04 · S2A_MSIL2A_...zarr      12 s   [Stop]
```

## Lamps

The six lamps stay **dark while all is well**. A lamp lights **amber** (warning) or **red** (error) when something needs you, and **pulses** while a check or a set-up runs. Hover a lamp for the reason; click a lit lamp to fix it. The extension's icon in the Activity Bar shows the number of lit lamps, so it is seen while another side bar is open.

| Lamp         | Lights when                                                                                                                        | A click                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Python**   | red: no interpreter, or it cannot run the viewer; amber: the extension's own environment is wanted but another interpreter is used | opens Getting Started; or **Manage Extension Virtual Environment**                   |
| **Packages** | packages are missing in the interpreter in use                                                                                     | asks to install them (the confirmation names them and the interpreter)               |
| **Formats**  | format engines are missing (the tooltip lists the formats you cannot open, e.g. `GRIB: cfgrib engine (cfgrib missing)`)            | asks to install the missing engine packages                                          |
| **Viewers**  | a viewer shows an error, or more than 10 viewers are open; pulses while a file opens or a plot runs                                | shows the viewer with the error                                                      |
| **Errors**   | the extension recorded errors in the last 24 hours, or uses a lot of memory                                                        | **Run Healthcheck**: its Error History lists each error, with its operation and time |
| **Remote**   | `scientificDataViewer.remote.catalogs` lists no catalog                                                                            | **Add STAC Catalog...**                                                              |

Packages and Formats come from one check of the interpreter (one short Python process). It runs the first time the view shows, then after each change of environment (another interpreter, an install, a rebuild of the extension's environment). It never runs at start or on a timer. After installing a package from a terminal, click **Check Again** (the circular arrow on the view title).

## Readouts

The first line: the Python version and where the interpreter comes from (`uv environment` and its revision, `Python extension`, `override setting`, `system Python`; see [Set up Python](python-environment.md)). Hover it for the interpreter path. The second line: the xarray version, the number of format engines installed out of 7, and when they were checked.

## Buttons

Each button runs an existing command; hover it for the command's title.

| Row          | Buttons                                                                                                                                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open**     | **File**, **Folder**, **Zarr URL** ([remote data](remote-data.md)), **Sample** (the walkthrough's sample file)                                                                                                                                                   |
| **Python**   | **Python** (Use My Own Python Interpreter), **Install** (the missing packages, after a confirmation), **Refresh** (Refresh Python Environment), **uv env** (Manage Extension Virtual Environment; its first item, **Use This Environment**, switches back to it) |
| **Diagnose** | **Health** (Run Healthcheck: the full report), **Logs**, **DevTools** (Open Developer Tools), **Copy** (Copy Diagnostics)                                                                                                                                        |
| **Remote**   | **Catalog** (Add STAC Catalog...), **Keys** (Add Credentials for a Remote Store...; the number of stores with saved credentials in its corner), **Reload** (Refresh Remote Data)                                                                                 |
| **Settings** | **Settings**, **Dev mode** (Toggle Dev Mode; blue when on), **Guide** (Getting Started walkthrough)                                                                                                                                                              |

In a narrow side bar (below about 240 px) the row names and labels are hidden and the icons stay.

## Running

While a file opens or a plot is drawn, **Running** lists it under the buttons: `info` or `plot`, the variable and the file or store name (never its path or URL), and its age. **Stop** ends one; **Stop all** ends every run listed. Stopping loses nothing but the wait: open or plot again when you want. A package install is listed too (`install` and the packages), without **Stop**: pip stopped halfway can leave a broken environment.

## Copy Diagnostics

**Copy** (or **Scientific Data Viewer: Copy Diagnostics**, or the `...` menu of the view title) copies a few lines for a bug report: the versions of the extension, VS Code, Python and xarray, the engines found, the platform, the lit lamps, the number of viewers and errors. Your home folder is written `~`, other paths `<path>`, URLs `<url>`; file names and the stores you saved credentials for are left out. Paste them in the issue, with the logs if asked (see [Fix a problem](troubleshooting.md#report-a-bug)).
