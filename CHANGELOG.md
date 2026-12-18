# Changelog

All notable changes to the Scientific Data Viewer VSCode extension will be documented in this file.

<!-- The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), -->

<!-- and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html). -->

## [0.16.0] - UNRELEASED

### Added

- **Cockpit** ([#152](https://github.com/etienneschalk/scientific-data-viewer/issues/152); design [`docs/design/COCKPIT.md`](docs/design/COCKPIT.md)): a new view, first in the extension's side bar, where the state of the extension and its common commands sit together. Six warning lamps (Python, Packages, Formats, Viewers, Errors, Remote) stay dark while all is well and light amber or red when something needs you; their tooltip says why, and a click on a lit lamp runs its fix (set up Python, install the missing packages after a confirmation naming them and the interpreter, show the viewer with an error, run the healthcheck that lists the recent errors, add a STAC catalog). The extension's icon in the Activity Bar shows the number of lit lamps, so it is seen while another side bar is open. Two lines of readouts: Python version and where the interpreter comes from, xarray version, engines found and the age of the check. The common commands as icon tiles, one row per group: Open (file, folder, Zarr URL, sample), Python (interpreter, install, refresh, uv environment), Diagnose (full healthcheck, logs, developer tools, Copy Diagnostics), Remote (add catalog, credentials with their count, reload) and Settings (settings, dev mode switch, Getting Started). **Running** lists the info and plot runs in progress, with their age, **Stop** and **Stop all**, and the package installs (without Stop: pip stopped halfway can leave a broken environment). The icon of a dark lamp is drawn in a solid color, the whole icon then made translucent: the theme's dimmed color has alpha, which made the strokes brighter where they cross. The check (one Python process, the package check of the healthcheck) runs the first time the view shows, then after each change of environment: never at start, never on a timer. Below 240 px wide, the group names and labels go and the icons stay. The page names only what was clicked; the host runs the commands of its own table, stops only the runs it lists and reads each lamp's action from its own state.
  - **Files**: `src/cockpit/CockpitView.ts` (new: `CockpitViewProvider`, `registerCockpit`, the page HTML under a CSP without inline code), `src/cockpit/state.ts` (new, pure: lamps, readouts, Running, Copy Diagnostics text), `src/shared/cockpit.ts` (new: control table, message types), `src/panel/webview/cockpit.ts` (new page, bundled into `out/webview/cockpit.js`), `src/shared/icons.ts` (14 icons), `src/panel/webview/styles.css` (cockpit section), `src/python/PythonManager.ts` (`checkPackages`, `runningOperations`, `onDidChangeEnvironment`, `onDidChangeRuns`), `src/DataViewerPanel.ts` (`onDidChangePanels`, `reveal`), `src/common/ErrorBoundary.ts` (`onDidRecordError`), `src/common/HealthcheckManager.ts` (the report keeps its package check), `src/extension.ts`, `src/common/config.ts`, `package.json` (view, commands, menus), `.vscodeignore` (`out/webview/cockpit.js`: 102 files), `scripts/build-webview.mjs`, `scripts/architecture/graphs.py`
  - **Tests**: `test/suite/cockpit/state.test.ts` (each lamp rule, readouts, Running by name only, installs listed without Stop, Stop all limited to info and plot runs, Copy Diagnostics without paths, URLs, file names or credential targets), `test/suite/cockpit/CockpitView.test.ts` (the page in jsdom: lamps, readouts and runs as text, what each click posts; the host: no check before the view shows, controls off the table ignored, Install asks first, Stop limited to listed runs), `scripts/demo-video/cockpit-tour.mjs` (real VS Code: the check at first show, a tile opening the sample, Copy Diagnostics pasted without a path, the status bar focusing the view, a broken `.nc` lighting Viewers and the Activity Bar badge; paranoia step `cockpit`)
- **Copy Diagnostics** (command **Scientific Data Viewer: Copy Diagnostics**, also a cockpit tile and in the cockpit's `...` menu): copies the extension, VS Code, Python, xarray and engine versions, the platform and the lit lamps, for an issue. Paths become `<path>`, URLs `<url>`, the home folder `~`; file names and credential targets are left out.
  - **Files**: `src/cockpit/state.ts` (`diagnosticsText`, `redact`), `src/cockpit/CockpitView.ts`
  - **Tests**: `test/suite/cockpit/state.test.ts`
- **Back to the extension's environment in one click**: **Manage Extension Virtual Environment** (also the cockpit's **uv env** button) now starts with **Use This Environment** when another interpreter is in use: it turns `scientificDataViewer.python.useExtensionOwnEnvironment` on again. When the environment is in use, the first item is **Use My Own Interpreter Instead** (runs **Use My Own Python Interpreter**). The menu title says which one is used. Before, the menu could update, rebuild or delete the environment but not switch to it: going back after **Use My Own Python Interpreter** meant editing the setting by hand. The message shown when **Use My Own Python Interpreter** turns the environment off now has a **Use It Again** button. `overridePythonInterpreter` still wins over both: when it is set, **Use This Environment** (and **Set Up Extension-Managed Python Environment (uv)**) says so and offers **Clear Override**.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManagerUI.ts` (`manage`, `setUp`), `src/onboarding/walkthrough.ts`, `src/common/config.ts` (`clearOverridePythonInterpreter`)
  - **Tests**: `test/suite/python/manageExtensionEnvironment.test.ts` (new: first item and title by the interpreter in use, the override cleared), `test/suite/onboarding/selectPythonInterpreter.test.ts` (Use It Again)

### Changed

- **The status bar item opens the cockpit**: a click on `✓ SDV …` focuses the Cockpit view instead of running the full healthcheck. **Run Healthcheck** stays in the command palette, on the Health tile and in the cockpit's `...` menu.
  - **Files**: `src/StatusBarItem.ts`
- **The package check reports versions**: `check_package_availability.py` adds the Python version (`_python`) and the version of each package found (`_versions`) to its answer, read by the cockpit's readouts and Copy Diagnostics. Older callers read only the booleans.
  - **Files**: `python/check_package_availability.py`, `src/python/PythonManager.ts` (`checkPackages`)
  - **Tests**: `python/tests/test_python_version_check.py`, `test/suite/common/HealthcheckManager.test.ts`

### Fixed

- **Python runs work when the extension host's streams are broken**: in one VS Code 1.150.0 window, every Python run failed with `Failed to execute Python script: StringDecoder is not a constructor`, and Git, Ruff, GitLens and Copilot logged the same error. All extensions share one extension host: Node's streams there had taken a broken `string_decoder` export when they were first loaded (the cause was not found; the same VS Code with only this extension works), so every `setEncoding` threw. `runProcess` now decodes stdout and stderr with `TextDecoder` in streaming mode, which does not use that module; a character split between two chunks still stays whole. Reloading the window also clears it.
  - **Files**: `src/common/runProcess.ts` (`readText`)
  - **Tests**: `test/suite/common/runProcess.test.ts` (output read while every `setEncoding` throws; it fails on the previous code with the same error)
- **Install on a Python installed by uv or by the system says what to do**: such an interpreter is marked externally managed (PEP 668), and pip refuses to install into it (`error: externally-managed-environment`). **Install** (cockpit, viewer, command palette) showed pip's raw output. It now says that this interpreter cannot take packages, with two buttons: **Use the Extension Environment (uv)** (creates it if needed and switches to it) and **Select Another Interpreter** (for a virtual environment of yours). The refusal is never bypassed (`--break-system-packages` could break that Python). uv's own refusal (`is externally managed`, for an interpreter without pip) gets the same message.
  - **Files**: `src/python/PythonManager.ts` (`ExternallyManagedError`), `src/extension.ts` (install command)
  - **Tests**: `test/suite/pythonManager.test.ts` (a fake interpreter that answers like the pip of a uv-installed Python)

## [0.15.0] - UNRELEASED

### Added

- **Remote Zarr stores, opened by URL** (phase P1 of [`docs/design/REMOTE_ZARR.md`](docs/design/REMOTE_ZARR.md)): the new command **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...** asks for the URL of a public Zarr store (`https://`, `http://`, `s3://`, `gs://`; the box starts with the clipboard when it holds one) and opens it in the viewer like a local file: groups, variables, attributes, encoding, plots. Nothing is downloaded but the metadata and the chunks a plot needs. Tested on ESA EOPF Sentinel-1/2/3 products, Copernicus Marine, ARCO ERA5, Pangeo CMIP6, dynamical.org GFS, AWS MUR SST and NWM. Anonymous `s3://` and `gs://` objects are plain HTTPS, so every store is read through fsspec's HTTP file system: no cloud SDK, no credentials. What it takes care of, each measured on real stores: no default indexes at opening (xarray ≥ 2025.7.1: MUR SST opened in 31 s and 1,297 requests, 0.8 s and 6 now); the min / max of datetime variables are not loaded for a remote store (27 s for the MUR SST time axis, and not shown in the viewer); `s3://` goes to the bucket's region (AWS answers 500 on chunks of a us-west-2 bucket through the global endpoint); an HTTP 403 for a key that does not exist (S3-compatible stores without public listing: Copernicus Marine) reads as "absent". Errors name what to do: host unreachable (proxy: `HTTPS_PROXY`), private store (HTTP 401 / 403 / 409: public data only), no store at the URL, and a store without consolidated metadata, which xarray opens as an empty tree without error. File Information shows the URL and "Zarr (remote)", no size; plots and exports of a remote store are saved in the first workspace folder (else the home folder). Catalogs: see the Remote Data view below. Not in this release: Planetary Computer signing, authentication, a restore of remote tabs after a window reload.
  - **Files**: `python/sdv_backend/remote.py` (new: `RemoteUrl`, `remote_open_location`, `explain_remote_open_error`, `check_remote_tree`, `public_https_url`, `s3_bucket_region`, `remote_format_info`, store wrapper), `python/sdv_backend/cli.py` (`parse_location`, `--max-download-mb`), `formats/detect.py`, `opening.py` (`_open_remote`: the store goes through `_open_with_engine`, so the decoding settings, **Reopen raw** and **How this file was opened** apply to remote stores), `info/extract.py` (`fileSize` None, no datetime ranges, error suggestions), `results.py`, `plotting/api.py`; `src/common/remote.ts` (new: `isRemoteUri`, `datasetLocation`, `remoteUrlError`, `remoteSaveBase`, `promptRemoteDatasetUri`), `src/extension.ts`, `src/common/config.ts`, `src/python/DataProcessor.ts` (URL to the backend, remote plots get at least 60 s), `src/panel/UIController.ts` (no size check, save folder), `src/types.ts`, `package.json` (command, setting, version), `docs/documentation.json`, `README.md`, `scripts/architecture/graphs.py`, `docs/architecture/`
  - **Tests**: `python/tests/test_remote.py` (a local HTTP server stands in for object stores: Zarr v2 and v3, a metadata document URL, 403 for missing keys, a private store, no store, no consolidated metadata, an unreachable host, URL forms; also run on Python 3.11 + xarray 2025.6.1 / 2025.3.1 + zarr 3.0.8), `test/suite/common/remote.test.ts` (URL validation, location given to the backend, save folder); the backend CLI on the real stores of the design (`docs/v0.15/MANUAL_TEST_PLAN_0.15.0.md`)
- **Remote Data view: browse STAC catalogs down to their Zarr stores** (phase P2 of the design): a new **Remote Data (Zarr)** view, in the extension's own side bar (see Changed), lists the catalogs of the new setting `scientificDataViewer.remote.catalogs` (by default the ESA EOPF Sentinel Zarr Samples STAC API and the Copernicus Marine static catalog). Expand a catalog to its collections, a collection to its items (20 per page, **Load more…** for the next page), an item to its assets: Zarr assets first, with their kind (store, group, array), then the other assets in grey (a zip, a thumbnail: not opened). Items show their date and cloud cover; their tooltip the platform, instrument and product type. Click a Zarr asset to open it in the viewer. EOPF lists nodes inside a product (`…zarr/measurements/reflectance/r10m`, even single arrays), but only the product root has consolidated metadata: a group or array asset opens the whole product and scrolls the viewer to its group, unfolded (an already open product is focused and scrolled). A group clicked in the **Data Structure** outline now unfolds the same way. The magnifier of a STAC API collection searches its items: period (last 7 / 30 / 365 days, any date), area (`west,south,east,north`, checked while typing) and order (most recent or least cloudy first); the results come first under the collection. **Copy URL** on every node, **Add STAC Catalog...** and **Refresh** in the view's title bar, next to **Open Remote Dataset (Zarr URL)...**. A **Recent** node keeps the last 10 remote stores opened, from the view or by URL. Browsing needs no Python: the extension host requests the catalogs (VS Code's proxy settings apply; 30 s time limit, 20 MB per document). The setting is machine-scoped and read from the user settings only, so a cloned repository cannot choose the URLs VS Code requests; a public catalog's links to this machine or a private network (localhost, 10.x, 172.16-31.x, 192.168.x, 169.254.x, IPv6 local) are not followed, nor redirects from a public host to a private one.
  - **Files**: `src/remote/stac.ts` (new: JSON client, Zarr assets of an item, search body, private hosts), `src/remote/RemoteDataView.ts` (new: tree provider, commands; **Open Remote Dataset (Zarr URL)...** moved here from `src/extension.ts` to fill Recent), `src/common/config.ts` (`getRemoteCatalogs`, `addRemoteCatalog`), `src/common/remote.ts` (the fragment of a remote URI names the group to reveal, it is not sent to the backend), `src/DataViewerPanel.ts` (`revealGroup`; a store already open is matched without the fragment), `src/panel/webview/main.ts` (`doScrollToHeader` unfolds a group's card), `src/extension.ts`, `package.json` (view, welcome, commands, menus, setting), `docs/documentation.json`, `README.md`, `scripts/architecture/graphs.py`, `docs/architecture/`
  - **Tests**: `test/suite/remote/stac.test.ts` (both Zarr media types, group / array nodes open their product at a group, Zarr v3 `zarr:node_type`, STAC API or static catalog, item description, area check, search body, private hosts, redirects to a private host), `test/suite/remote/RemoteDataView.test.ts` (with a fake HTTP client: API catalog to collections, items and assets with **Load more…**; static catalog; asset URI with its group; a public catalog's private link not followed; search results first; Recent keeps the open search; an `abfs://` store refused with the reason), `test/suite/ui/webviewScript.test.ts` (scrolling to a group opens its card); the tour below on the real catalogs
- **Download budget of a remote plot**: before reading, the backend adds up the chunks a plot needs, uncompressed in the stored dtype (an upper bound of the download), with the dimension slices applied. Above the new setting `scientificDataViewer.remote.maxDownloadMB` (default 64 MB) the plot is refused at once, with the size and the chunk shape: "This plot would read about 442.7 MB of data, above the download budget of 64.0 MB. The chunks of temperature_2m hold 1 x 105 x 121 x 121 values (init_time, lead_time, latitude, longitude)…". It also stops the automatic layout from drawing one panel per step of a long time axis on a remote store (ERA5 without a slice: 2.3 TB, refused in 1.3 s; the plot process was still creating panels after 10 minutes, at 2.6 GB). A second check counts the bytes actually downloaded and stops a read past the budget (coordinates the estimate does not cover).
  - **Files**: `python/sdv_backend/remote.py` (`download_budget_refusal`, `DownloadBudgetExceeded`), `python/sdv_backend/plotting/api.py`, `src/python/DataProcessor.ts`, `src/common/config.ts` (`getRemoteMaxDownloadMB`), `package.json`
  - **Tests**: `python/tests/test_remote.py` (chunks touched by an index, a slice with a step, the stored dtype; refusal before reading; the read backstop; the CLI option), `test/suite/dataProcessor.test.ts` (`--max-download-mb` for a remote store only)

- **A refused plot lists the cheaper plots that fit the budget** (phase P3 of the design): the refusal of the download budget now ends with the plots of the same data that fit, each with its size, in the syntax of the Dimension slices fields: one map of the last two dimensions (the others at their first selected index); one series along each other dimension, and along a dimension set to one index whose chunks are longer (a map of it reads chunk-many maps); the largest window of whole chunks centred in the selection; the same variable in the sibling groups, largest first (the other resolutions of an EOPF product; the levels of the GeoZarr `multiscales` pyramid of an EOPF v3 product, `r60m` down to `r720m`, are sibling groups too). Each is estimated like the plot asked, from the chunk grid, and listed only if it fits. On the real stores: ERA5 `2m_temperature` without a slice offers `time = 0` (one map, 4.2 MB); one map of GFS `temperature_2m` (442.7 MB) offers the series along `lead_time` (12.3 MB) and a 363 x 363 window (55.3 MB); an EOPF Sentinel-2 10 m band (302.0 MB) offers a 4096 x 6144 window (50.3 MB, plotted in 6 s) and the 60 m band (6.7 MB). When one chunk alone is above the budget (MUR SST, CMIP6), the refusal says so instead of advising a slice. The values are typed by hand (no button); a store at another URL (Copernicus Marine `downsampled4`) is not looked for.
  - **Files**: `python/sdv_backend/remote.py` (`estimate_bytes`, `same_variable_elsewhere`, `_cheaper_plots`, `_window`), `python/sdv_backend/plotting/api.py`
  - **Tests**: `python/tests/test_remote.py` (a series and a window on a forecast cube, the series of a dimension set to one index, the same variable at another resolution, overview levels finest first, a chunk above the budget, sibling groups, a refused plot over HTTP naming the coarser group)

- **Microsoft Planetary Computer stores open** (phase P3 of the design): its data is in Azure Blob Storage accounts that refuse anonymous reads (HTTP 409), and Planetary Computer gives anyone a read token for one account and container (valid about 45 minutes). For a `*.blob.core.windows.net` store that refuses an anonymous request, the backend now asks `https://planetarycomputer.microsoft.com/api/sas/v1/token/<account>/<container>` and sends the token, as query parameters, to that store only. A public Azure store asks nothing; a container Planetary Computer does not know keeps the HTTP 409 refusal. The token is shown nowhere: Troubleshooting > How this file was opened says `# remote store (fsspec HTTP, Planetary Computer token)`. Daymet annual Hawaii: info in 3.2 s, a map in 2.3 s. Its STAC API is the third default catalog of the Remote Data view (`remote.catalogs`, decided on 2026-12-16: no login is needed): its **zarr-https** assets open; the **zarr-abfs** ones are still refused. README and the description of `remote.catalogs` updated, with the cheaper plots of the budget.
  - **Files**: `python/sdv_backend/remote.py` (`planetary_computer_params`, `remote_open_location`), `docs/documentation.json`, `package.json`, `README.md`
  - **Tests**: `python/tests/test_remote.py` (a local server answering 409 without the signature and a local token endpoint: the token asked only after a refusal and decoded, info and plot of a signed store with no token in the open report, a container the endpoint does not know, Azure host parsing)

- **What a catalog declares, before opening** (phase P3 of the design): the tooltips of the Remote Data view show the STAC datacube extension of a collection, an item and its Zarr assets: the dimensions with extent, step and unit (`time 2022-06-01 to 2026-12-21 (P1D), latitude -80 to 90 (step 0.08333)`), then up to 10 data variables with label and unit (`Variables (3): deptho (Sea floor depth below geoid, m), …`). Copernicus Marine declares it on its items, Planetary Computer on its collections; EOPF does not. Shown as text: the catalog's markdown is not rendered.
  - **Files**: `src/remote/stac.ts` (`datacubeLines`), `src/remote/RemoteDataView.ts`, `docs/documentation.json`, `README.md`
  - **Tests**: `test/suite/remote/stac.test.ts` (Copernicus Marine and Planetary Computer shapes, 10 variables at most, coordinates left out, malformed fields ignored), `test/suite/remote/RemoteDataView.test.ts` (the tooltip of a Zarr asset of a static catalog)

- **What a plot reads, next to Create Plot** (phase P3 of the design): for a remote store, each variable's **Create Plot** button is followed by the size of the chunks the plot touches, with its dimension slices, before anything is read: `Reads at most 6.7 MB`, or `Reads about 302.0 MB, above the 64.0 MB budget` in the warning color when the download budget would refuse it. It changes as you type in the Dimension slices fields; a new value of the budget setting reaches it at the next load (**Refresh**), like the other viewer settings (the plot uses the new value at once). The webview computes it from the chunk grid and stored dtype of the variable's encoding, already in the info result, with the backend's rule (whole chunks, uncompressed, Python slice semantics): no request, no Python process. Hidden for local files, for a variable without a chunk grid, when `showXarrayEncodingAttributes` is off (no encoding sent) and while a slice is invalid. Copernicus Marine `static`: `deptho` reads about 83.9 MB, `mask` 2.1 GB.
  - **Files**: `src/panel/webview/plotSettings.ts` (`plotEstimate`, chunk grid and item size kept in the plot model), `src/panel/webview/plotEditor.ts` (`refreshPlotEstimates`), `src/panel/webview/render/variables.ts`, `render/dataInfo.ts`, `main.ts`, `state.ts`, `styles.css`, `src/panel/UIController.ts` (the budget sent with the data, remote stores only), `scripts/screenshots/take-screenshots.mjs` (idem for `--file <URL>`)
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (above the budget, a variable without a chunk grid, a negative index, a step, a negative step, an index out of range, a local file)
- **Stores behind a login: tokens, user and password, S3 keys** (phase P4 of the design, § 10.5): the new commands **Scientific Data Viewer: Add Credentials for a Remote Store...** and **Remove Credentials for a Remote Store...** (also in the `...` menu of the Remote Data view) save credentials for one bucket (`s3://bucket`, `gs://bucket`) or one server (`https://host[:port]`): a token (`Authorization: Bearer`), a user and password (HTTP Basic), or S3 access keys with an optional region. They are kept in VS Code's secret storage (the OS keychain), never in the settings, and a backend run gets those of its own store only, in the environment variable `SDV_REMOTE_CREDENTIALS` (never on the command line, in the logs, the open report or an exported page). A token is sent to its server only: aiohttp drops it when the store redirects to another host. S3 keys sign the requests through obstore (AWS for `s3://`, any S3-compatible service for `https://host/bucket/...`, path style), so `obstore` joins the extension's own environment (same `ENVIRONMENT_REVISION` 4, not released yet). A store that refuses anonymous access now says how to save credentials for it, with an **Add credentials** button under the message (also in the troubleshooting list) that asks for the credentials of the panel's store and reloads it; refused credentials are named as such, with the same button to replace them. The open report says `credentials of <target>`, never their value.
  - **Files**: `src/remote/credentials.ts` (new: `credentialTarget`, `CredentialStore`, the two prompts), `src/python/DataProcessor.ts`, `src/python/PythonManager.ts` (extra environment of a run), `src/extension.ts`, `src/panel/UIController.ts` (command allowed from the webview, with the panel's store), `src/panel/webview/errors.ts`, `src/panel/webview/main.ts`, `src/shared/icons.ts` (`key`), `src/common/remote.ts`, `src/python/ExtensionVirtualEnvironmentManager.ts` (`obstore`), `python/sdv_backend/remote.py` (`Credentials`, `credential_target`, `credentials_for`, `_authorization`, `_s3_store`, `_http_status`), `python/sdv_backend/cli.py`, `package.json`, `media/walkthrough/setup-python.md`, `requirements-dev.txt` (`obstore`, and `aiohttp`: without it the CI paranoia run skipped all of `test_remote.py`), `docs/documentation.json`, `README.md`
  - **Tests**: `python/tests/test_remote.py` (targets; credentials read for their target only, secret left out of `repr`; a local server asking for a token or a user and password: info, plot and open report; wrong credentials named; no token sent to the host a store redirects to; a local server checking AWS Signature V4: the right keys open the store, a wrong secret is refused; S3 keys without obstore, or with zarr-python before 3.0.7 (no `zarr.storage.ObjectStore`), each named; the CLI reads the variable and never prints the secret), `test/suite/remote/credentials.test.ts` (targets as in Python, the environment of a run for its target only, replace and remove, unreadable saved credentials), `test/suite/dataProcessor.test.ts` (credentials in the environment of a remote run, not of a local one), `test/suite/ui/webviewScript.test.ts` (the button under the message of a refused store only), `test/suite/common/remote.test.ts` (a URL with a user and password refused)
- **Design and prototype of remote data access** (development): [`docs/design/REMOTE_ZARR.md`](docs/design/REMOTE_ZARR.md) (public catalogs that list Zarr stores, how STAC describes them, measurements on 13 public stores, findings, plan in phases) and `scripts/prototypes/remote_zarr.py` (output in `artefacts/prototypes/remote_zarr/`). Without arguments it reads the catalogs only (about 5 s, what the paranoia step `prototypes` runs); `--full` measures every store (about 5 minutes).
  - **Files**: `docs/design/REMOTE_ZARR.md`, `scripts/prototypes/remote_zarr.py`, `docs/DEVELOPMENT.md`, `CLAUDE.md`
- **Advanced Search of a STAC collection** (phase S1 of [`docs/design/REMOTE_SEARCH.md`](docs/design/REMOTE_SEARCH.md)): the funnel of a collection row in the Remote Data view (or **Advanced Search...** in its context menu) opens a tab **Search: <collection>**, one per collection. A form (the last N days or a date range, the whole world, a box (longitude `west : east` and latitude `south : north`, each with a two-handle slider), or a polygon pasted as GeoJSON or WKT, filter rows on the properties the collection lists in its queryables, sort and page size) writes a CQL2 text filter below it, and the text can be edited by hand: what the form can show fills the form, the rest (`OR`, `NOT`, functions) is listed under **Other conditions** and kept. A name that is not a queryable gets a warning, since the catalog would silently return nothing. **Search** sends `GET /search` with `filter-lang=cql2-text` and puts the results first under the collection, like the quick search; their row has **Edit Search...**, **Copy Search as Python** (pystac-client) and **Copy Search as curl**. The quick search keeps its three steps and offers **Refine in Advanced Search...** at the last one. Only for catalogs that take CQL2 text filters (EOPF, Planetary Computer). Checked on the live EOPF catalog in a real VS Code: cloud cover below 10 %, tile `T32TLP` and an `OR` condition, last 30 days, gave 8 items. What EOPF answers shaped the request: a box is written as a `POLYGON` and there is no `between` (EOPF returns 0 items for `BBOX` and `BETWEEN`, without an error), and the filter is sent on one line (a line break gives HTTP 500). An HTTP error of a catalog now carries the first line of its message (the CQL2 parser says where it stopped).
  - **Files**: `src/shared/cql2.ts` (new), `src/panel/webview/searchPage.ts` (new, bundled as `out/webview/search.js`), `src/remote/searchPanel.ts` (new), `src/remote/RemoteDataView.ts`, `src/remote/stac.ts` (`isCql2TextApi`, `queryableTypes`, server message in HTTP errors), `scripts/build-webview.mjs` (second entry point), `.vscodeignore` (`!out/webview/search.js`: 95 packaged files), `package.json` (4 commands, 31 in all, and their menus), `scripts/architecture/` (modules placed, both bundles named)
  - **Tests**: `test/suite/shared/cql2.test.ts` (10: the text written and read back, round trip, other conditions, unknown properties, polygons, the box check, GET URL, Python and curl), `test/suite/remote/searchPage.test.ts` (6: the page in jsdom), 3 in `RemoteDataView.test.ts` (advanced search by GET, saved results, Load more, copy; a catalog without CQL2; the label), 2 in `stac.test.ts`; `npm test` 430 passing; a one-off run in a real VS Code on the live EOPF catalog (screenshots in `artefacts/search-check/`, not committed)
- **Saved searches, and Filter... on a catalog** (phase S2 of [`docs/design/REMOTE_SEARCH.md`](docs/design/REMOTE_SEARCH.md)): **Save Search...** (disk icon of the results of an advanced search) asks for a name and keeps the query under **Saved Searches**, the first row of its catalog, in VS Code's global state like **Recent**. Unfolding a saved search runs it again by GET. A period set in the form stays relative: the saved search keeps the form and writes its text again when it runs, so `last 30 days` moves with the date; a text edited by hand is sent as it was saved. The same name replaces a saved search; **Remove Saved Search** (trash icon) asks first; **Edit Search...** and **Copy Search as Python / curl** work on it too. **Filter...** (filter icon of a catalog row) keeps the rows of its first level whose title or id holds the text, case ignored, as it is typed; the catalog row says `filter: medsea · 26 of 364`, **Escape** puts back the filter before, **Refresh** clears it. It replaces the advice to use VS Code's find box for trees (<kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>F</kbd>), whose filter mode hides no row in this view. Checked in a real VS Code on the live catalogs: a box over the south of France saved as `South of France, last 30 days` ran again when unfolded; `medsea` on Copernicus Marine left 26 of 364 products.
  - **Files**: `src/remote/RemoteDataView.ts` (`StoredSearch`, `savedRequest`, the saved search nodes, filters, `nodeName`), `package.json` (3 commands, 34 in all, and their menus), `scripts/demo-video/lib/director.mjs` (arrow keys for `press`: `ArrowRight` threw, also in the tour's fallback)
  - **Tests**: 2 in `test/suite/remote/RemoteDataView.test.ts` (a saved search: first under its catalog, the same name replaces, run by GET when unfolded with its period written again, a hand-edited text sent as saved, removed; **Filter...**: rows kept, the catalog's description, cleared)
- **A map in the Advanced Search** (phase S3 of [`docs/design/REMOTE_SEARCH.md`](docs/design/REMOTE_SEARCH.md)): under the area, the world's coastlines (Natural Earth 1:110m, public domain, one SVG path of 27.5 kB in the page's bundle: no tile server, no request, no change to the Content Security Policy) with the area of the form, however it was entered. **Draw box** drags a box; **Draw polygon** takes the corners one click at a time (double-click, <kbd>Enter</kbd> or a click on the first corner closes it, <kbd>Backspace</kbd> removes the last corner, <kbd>Escape</kbd> cancels); **Move** pans; the wheel, **+** / **−** zoom around the mouse, **Fit** shows the area. The longitude and latitude under the mouse show above the map. Going from **Box** to **Polygon** and back now keeps both (the box went back to the whole world).
  - **Files**: `src/panel/webview/searchMap.ts` (new), `src/panel/webview/worldOutline.ts` (new, generated), `scripts/world_outline.py` (new: writes it from the Natural Earth shapefile, no dependency), `src/panel/webview/searchPage.ts`
  - **Tests**: 2 in `test/suite/remote/searchPage.test.ts` (box, polygon, box: each comes back; the map draws a box and a polygon, zooms with the wheel and shows the area of the form); a one-off run in a real VS Code on the live EOPF catalog (a box dragged, wheel zoom, a polygon by clicks, Box again, Search)
- **The Advanced Search looks like the plot settings** (phase S4 of [`docs/design/REMOTE_SEARCH.md`](docs/design/REMOTE_SEARCH.md)): the tab loads the viewer's stylesheet and uses its parts: the header of the viewer, one card like the plot settings editor, a block per part (**Period** `datetime`, **Area** `geometry`, **Filters** `queryables`, **Sort** `sortby`, **CQL2 filter**) with its hint, fields with their name and hint above, the kinds of period and area as tabs, and Search / Copy as Python / Copy as curl in the footer. The box is two fields with a two-handle slider each, like the **Dimension slices**, instead of four number fields and four sliders; a handle stops 0.1° before the other one.
  - **Files**: `src/panel/webview/searchPage.ts`, `src/panel/webview/searchMap.ts`, `src/remote/searchPanel.ts` (the stylesheet in the page and in its local resource roots, `style-src` of the webview), `src/panel/webview/styles.css` (textarea and date fields styled like the other inputs)
  - **Tests**: `test/suite/remote/searchPage.test.ts` (a handle stops before the other one, the slider fills between its handles); `npm test` 434 passing; a one-off run in a real VS Code (the stylesheet loaded, both handles dragged with the mouse; screenshots in `artefacts/search-check/s4/`, not committed)
- **Design of a richer catalog search** (development; its phases S1 to S4 are the four entries above): [`docs/design/REMOTE_SEARCH.md`](docs/design/REMOTE_SEARCH.md). A search panel in an editor tab whose form (dates, a box with sliders or a pasted polygon, filters on the collection's queryables, sort) and CQL2 text filter follow each other both ways (conditions the form has no field for stay in the text), sent as `GET /search`; the quick search offers **Refine in Advanced Search...** at its last step; Copy as Python (pystac-client) and curl; saved searches; a name filter for static catalogs; an offline map to draw the area. Based on requests to the live EOPF API (CQL2 text works over GET, not in a POST body; an unknown property returns no item and no error). The maintainer's decisions of 2026-12-15 are in its § 8.
  - **Files**: `docs/design/REMOTE_SEARCH.md` (new), `docs/agents/open-threads.md`
- **A local store behind a login, and a live check of private stores** (development): `scripts/qa/remote/private_store.py` serves a small Zarr store at `http://127.0.0.1:8765/ocean.zarr`, on this machine only, behind a test token (or a user and password), so the credentials can be tried without an account (test plan M21, screenshot tour). `scripts/qa/remote/live_credentials.py` checks real private stores with the maintainer's test credentials (`~/.config/sdv-dev/test-credentials.env`, outside the repository): refused anonymously, opened with the credentials, refused with a wrong secret, the secret in no output; report in `artefacts/qa/remote/live-credentials/`. Without the file it does not run, and the step is listed as optional (`EXTRA`), so it does not lower the verdict of a full run; never run in CI; new `paranoia.sh` step `remote-live` (`--full`). The VS Code of the demo video and the tour now keeps its secrets in its throwaway profile (`--password-store=basic`), never in the OS keyring of the machine.
  - **Files**: `scripts/qa/remote/private_store.py` (new), `scripts/qa/remote/live_credentials.py` (new), `scripts/qa/README.md`, `paranoia.sh`, `scripts/demo-video/lib/vscode.mjs`, `CLAUDE.md`, `docs/DEVELOPMENT.md`; the **Add credentials** button under the message: `src/panel/webview/errors.ts`, `test/suite/ui/webviewScript.test.ts`
  - **Tests**: `live_credentials.py` against `private_store.py` (token, then user and password: 5 checks passed each); without the file: exit 125, step `EXTRA` (`paranoia.sh --only remote-live`)
- **Remote data in the user, developer and agent guides** (the guides of this release, see below): a new user page, `docs/user/remote-data.md` (open a store by URL, the Remote Data view and its catalogs, search, Recent, the download budget and its cheaper plots, stores behind a login, Planetary Computer, proxies, limits), and the remote side of every page that it touches: commands, settings, troubleshooting (errors of remote stores and what to do), how it works (what is sent where, where credentials are kept), the extension host (the view, the credentials, the 60 s plot time limit), the webview, the Python backend (`remote.py`: stores, budget, cheaper plots, Planetary Computer, credentials, errors), testing (the local private store, the live check) and the agent knowledge base (codebase map, protocols, internals, invariants, pitfalls, open threads).
  - **Files**: `docs/user/remote-data.md` (new), `docs/user/*.md`, `docs/developer/*.md`, `docs/agents/*.md`, `docs/README.md`; `package.json` (the description of `remote.catalogs` still said that stores behind a login are refused), `README.md` (regenerated)
  - **Tests**: `python scripts/paranoia/checks.py docs` (36 pages: links, anchors and repository paths resolve); the facts were read from the code, and the counts from test runs of this branch
- **Screenshot tour of the remote features** (development): `record.mjs --skip-setup --scenario scripts/demo-video/remote-tour.mjs --out artefacts/remote-tour` plays a second storyboard in a fresh VS Code, like the demo video, on the real catalogs and stores (network, about 3 minutes): the Remote Data view, a search, a product opened at a group, plots, a refusal of the download budget with its cheaper plots, the size next to Create Plot following the slices, ERA5, a Planetary Computer store and its open report, the overview levels of an EOPF v3 product, Copernicus Marine and the dimensions its catalog declares, Recent, a private store, a local store behind a login opened with **Add credentials** (`scripts/qa/remote/private_store.py`), the Advanced Search of an EOPF collection (a box dragged on the map, a polygon, the CQL2 text and Other conditions, the results, the menu of a search, a saved search) and **Filter...** on Copernicus Marine. 34 screenshots in `artefacts/remote-tour/shots/` (the last, 2026-12-17: the Footprint section), for the release slides. `record.mjs` takes the storyboard to play with the new option `--scenario` (default `scenario.mjs`).
  - **Files**: `scripts/demo-video/remote-tour.mjs` (new), `scripts/demo-video/record.mjs`, `scripts/demo-video/README.md`
  - **Tests**: the tour itself (a full run on 2026-12-15, 33 screenshots checked by eye; it fails if the token shows in the viewer, or if Box does not bring back the box drawn before a polygon)
- **Documentation in three parts** (`docs/README.md` hub): a **user guide** (`docs/user/`: getting started, Python setup, opening files, exploring, plotting, troubleshooting, settings, commands, formats, how it works), a **developer guide** (`docs/developer/`: setup, architecture, extension host, webview, Python backend, Python environments, testing, recipes, release, conventions) and a **knowledge base for coding agents** (`docs/agents/`: codebase map, protocols, frontend and backend internals, invariants, tooling, test inventory, pitfalls, history, open threads, glossary). Plain Markdown read on GitHub, no build. Organized by the reader's need (tutorial, how-to, reference, explanation: the Diátaxis framework); the architecture page follows the ARCHITECTURE.md pattern (codemap, invariants, boundaries); `CLAUDE.md` stays short and points to the knowledge base. The knowledge base also holds what past work sessions taught: decisions and their reasons, rejected approaches, pitfalls with their fixes. The existing documents stay where they are and are linked; `docs/QUICKSTART.md` and `docs/TECHNICAL_ARCHITECTURE.md` are marked as superseded in the hub. Places where the older docs or the code disagree with what the new pages describe are listed in `docs/agents/open-threads.md`, not fixed in this release.
  - **Files**: `docs/README.md`, `docs/user/*.md`, `docs/developer/*.md`, `docs/agents/*.md`, `CLAUDE.md`
- **Docs check** (development): `python scripts/paranoia/checks.py docs`, paranoia step `docs` (`--quick`), fails when a relative link, a heading anchor or a repository path written in backticks in `docs/README.md`, `docs/user/`, `docs/developer/` or `docs/agents/` does not resolve, so a moved or renamed file cannot leave the docs stale.
  - **Files**: `scripts/paranoia/checks.py` (`cmd_docs`, `doc_problems`, `heading_anchors`), `paranoia.sh` (step `docs`)
  - **Tests**: the 36 pages pass; a test page with a broken link, a wrong anchor and a missing path got the three reported, while pytest node ids (`file.py::test`) and line anchors (`file.ts#L10`) of real files pass
- **The changelog ships in the `.vsix`**: the Changelog tab of the Open VSX page was empty (the Marketplace page and the extension view of VS Code had none either), because the `.vscodeignore` allowlist named `README.md` but not `CHANGELOG.md`. The package now holds it (one more file, about 86 KB); `vsce` rewrites its relative links to GitHub, as for the README. Versions already published stay without a changelog: a published version cannot be changed.
  - **Files**: `.vscodeignore`, `CLAUDE.md`
  - **Tests**: `vsce ls` lists `CHANGELOG.md` (92 files); in a packaged `.vsix`, `extension/changelog.md` is present, `extension.vsixmanifest` declares it as `Microsoft.VisualStudio.Services.Content.Changelog`, and no relative link is left

- **Basemap over map plots** ([#151](https://github.com/etienneschalk/scientific-data-viewer/issues/151)): coastlines and country borders drawn over a map, so a product picked in a large collection shows where it is. They are Natural Earth 1:50m lines (public domain) shipped in the extension (`basemap_lines.npz`, 152 kB): no cartopy, no download, they work offline. The axes are recognised from CF `units` / `standard_name` (longitude / latitude, also 0 to 360), from a declared CRS (CF `grid_mapping`, a GeoTIFF's `spatial_ref`, `proj:code` / `proj:epsg` / `proj:wkt2` of the group or a parent, the `stac_discovery` properties of EOPF products; reprojected with pyproj, which rioxarray brings), else guessed from the names `lon` / `lat`. A CRS in degrees over axes in metres is skipped (the root of an EOPF v3 product says EPSG:4326 above bands in UTM). New plot control **basemap** (Axes): `auto` by default, `off` removes it; the layout line says what was used (`lon/lat`, `EPSG:32632`, `lon/lat (guessed)`, `off`). Facets get it too.
  - **Files**: `python/sdv_backend/plotting/basemap.py`, `basemap_lines.npz`, `scripts/basemap_lines.py`, `plotting/api.py`, `layout.py` (role `basemap`), `options.py`, `cli.py` (`--basemap auto|off`), `src/panel/webview/plotParams.ts`, `src/types.ts`, `src/python/DataProcessor.ts`, `src/shared/plotLayout.ts`, `.vscodeignore` (97 files)
  - **Tests**: `python/tests/test_basemap.py` (10: CF lon/lat, 0 to 360, off, CF grid mapping in UTM, the EOPF root EPSG:4326 skipped, a guess, no pyproj needed without a CRS, a CRS without pyproj, `create_plot`, line plots); `dataProcessor.test.ts`, `webviewScript.test.ts`; checked on EOPF v2.7 and v3 Sentinel-2 products (EPSG:32632), Daymet Hawaii (Lambert conformal) and the sample files; 12 golden plot snapshots change by the `basemap` item and the image only
- **Footprint of a STAC Item** ([#151](https://github.com/etienneschalk/scientific-data-viewer/issues/151), part 3): a group whose attributes hold a STAC Item gets a **Footprint (STAC)** section, after **Plot**: one line with the Item's id, date and extent, and the world map of the Advanced Search (offline coastlines, drag and wheel, no drawing tools) with the footprint drawn, 20° wide around it. Every EOPF product has one at its root (`stac_discovery`). An Item is an object with `type: "Feature"` and a `stac_version`: the attributes themselves, an attribute's object, or JSON text (NetCDF). Its GeoJSON geometry (Polygon, MultiPolygon) comes first, then its `bbox` (split in two when it crosses the antimeridian): EOPF publishes `bbox` with west and east swapped. The map styles move from the search page to `styles.css`.
  - **Files**: `src/shared/stacFootprint.ts`, `src/panel/webview/render/footprint.ts`, `render/dataInfo.ts`, `searchMap.ts` (read-only mode, `showRings`, minimum fit width), `searchPage.ts`, `styles.css`, `scripts/demo-video/remote-tour.mjs` (shot 34), `scripts/architecture/graphs.py`
  - **Tests**: `test/suite/shared/stacFootprint.test.ts` (5: EOPF geometry before its wrong bbox, the attributes or JSON text, MultiPolygon, bbox and antimeridian, not an Item); `webviewScript.test.ts` (the section, its map, no drawing tools, a hostile id shown as text); the tour's shot 34 on a live EOPF v3 product

- **Design of a cockpit** ([#152](https://github.com/etienneschalk/scientific-data-viewer/issues/152); development, nothing built): [`docs/design/COCKPIT.md`](docs/design/COCKPIT.md). A **Cockpit** view first in the extension's side bar, where its state and common actions sit together: six warning lamps (Python, Packages, Formats, Viewers, Errors, Remote) that stay dark while all is well and light amber or red from the components of `runHealthcheck`, a click on a lit lamp running its fix; two lines of readouts (interpreter, Python and xarray versions, engines, age of the last check); the common commands as icon tiles, one row per group (Open, Python, Diagnose, Remote, Settings), all existing but **Copy Diagnostics** (a text for an issue, without paths or URLs); the Python runs in progress with **Stop** and **Stop all**. A `WebviewView` whose page sends only command ids from a fixed list. Three phases, about 4 days, for **0.16.0**; the maintainer's decisions of 2026-12-17 in its § 10 (status bar click focuses the cockpit, lamps off when all is well, the check run lazily at first show, Copy Diagnostics without paths or URLs, the name Cockpit). Mockups in its slides (`scripts/slides/cockpit/`).
  - **Files**: `docs/design/COCKPIT.md` (new), `docs/agents/open-threads.md`, `docs/v0.15/PR_SUMMARY_0.15.0.md`

- **Slide decks in git** (development): the decks of the remote data (0.15.0) and of the cockpit design were local files; they are now `scripts/slides/remote-zarr/index.html` and `scripts/slides/cockpit/index.html`, with their shared look and navigation in `deck.css` and `deck.js`. Their pictures stay out of git (8.5 MB of screenshots, made again at each tour): `.venv/bin/python scripts/slides/build.py` writes the decks to `artefacts/slides/<deck>/` with the remote tour's screenshots and the pictures of `basemap_check.py --remote`, and exits 1 when one is missing. Paranoia extra `slides` (`--full-with-extras`): the tour, the basemap check, then the build. The decks no longer take <kbd>F</kbd> for full screen (the browser has <kbd>F11</kbd>), and keys with <kbd>Ctrl</kbd>, <kbd>Alt</kbd> or <kbd>Cmd</kbd> go to the browser, so <kbd>Ctrl</kbd>+<kbd>F</kbd> finds text again.
  - **Files**: `scripts/slides/` (new: `build.py`, `deck.css`, `deck.js`, `remote-zarr/index.html`, `cockpit/index.html`, `cockpit/mock.css`, `cockpit/mock.js`), `paranoia.sh` (step `slides`), `CLAUDE.md`, `docs/DEVELOPMENT.md`, `docs/developer/testing.md`, `docs/agents/tooling.md`, `docs/agents/testing-reference.md`, `docs/agents/codebase-map.md`, `scripts/demo-video/README.md`, `docs/design/COCKPIT.md`

### Changed

- **The extension has its own icon in the Activity Bar**: its side bar holds the **Scientific Data Structure** outline (moved from the Explorer) and the **Remote Data (Zarr)** view, both open, so the Explorer keeps VS Code's own views only. The view ids do not change (`scientificDataViewer.outline`, `scientificDataViewer.remoteData`): `scientificDataViewer.outline.focus` opens the new side bar. A view dragged back to the Explorer stays there (VS Code keeps the layout). The icon is the monochrome one of the editor tabs, already in the `.vsix`. Open question 4 of the remote design is answered.
  - **Files**: `package.json` (`viewsContainers.activitybar`, `views.scientificDataViewer`, setting descriptions), `scripts/demo-video/remote-tour.mjs` (opens the side bar from its icon), `scripts/qa/e2e/suite/s7_outline.test.cjs`, `media/walkthrough/explore-and-plot.md`
  - **Tests**: `npm test` (the views are registered by their ids, unchanged); in a real VS Code: the remote tour
- **Nested attributes view for variables, coordinates and every Xarray Encoding section**: with `scientificDataViewer.nestedAttributesView` on (the default), the attributes of coordinates and data variables, and the Xarray Encoding entries of groups and variables, show as the same collapsible tree as group attributes. Every variable of an EOPF Sentinel product has an `_eopf_attrs` object, shown before as one long JSON line; `preferred_chunks` in the encoding is an object too. Off: flat rows, as before. The outline follows, with the tree's ids (`…/attributes/attr/<key>`, `…/encoding/attr/<key>`), so its entries still scroll the page to them.
  - **Files**: `src/panel/webview/render/variables.ts` (`renderEntries`: tree or flat rows, for every Attributes and Xarray Encoding section), `src/panel/webview/render/dataInfo.ts`, `src/outline/HeaderExtractor.ts` (`createKeyValueSection` takes `nested`; group attributes use it too), `package.json` (setting description)
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (nested view: attributes and encoding of variables and groups are trees too, with the outline ids), `test/suite/outline/HeaderExtractor.test.ts` (nested attributes view: variable attributes and every encoding too)
- **`fsspec` and `aiohttp` join the extension's own environment**: they read remote stores. `ENVIRONMENT_REVISION` goes from 3 to 4: an existing extension environment is rebuilt once, at the next start (`useExtensionOwnEnvironment` users only; one rebuild also covers 0.14's seaborn for an environment of 0.13.x). Users of their own interpreter who open a remote store without them get "Missing dependencies for Zarr (remote) files: fsspec, aiohttp", and the troubleshooting list of the error page has a new **Install fsspec and aiohttp** link. The Getting Started page lists them.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts` (`ALL_REQUIREMENTS`, `ENVIRONMENT_REVISION`), `src/panel/webview/errors.ts`, `media/walkthrough/setup-python.md`
  - **Tests**: `test/suite/python/extensionEnvironmentUpdate.test.ts` (`v0.14 revision 3 environments are updated (fsspec, aiohttp)`), `test/suite/onboarding/walkthrough.test.ts` and `python/tests/test_walkthrough_packages.py` (the page names every package, the remote ones included), `test/suite/ui/webviewScript.test.ts` (the link asks to install `fsspec`, `aiohttp`)
- **Zarr states its floor: Python 3.11, zarr-python 3, xarray 2025.3**: xarray before 2025.3 cannot open a Zarr store with zarr-python 3: it failed with `'NoneType' object has no attribute 'read_only'` (xarray 2024.10 and 2025.1.2 with zarr 3.0.8; 2025.3.0 works), for local and remote stores alike, although the backend's floor is xarray 2024.10. With such an xarray the zarr engine is now reported missing: `Missing dependencies for Zarr v3 files: xarray>=2025.3`, suggestion `pip install xarray>=2025.3`. Other formats keep the 2024.10 floor. zarr-python 3 needs Python 3.11 (3.0.0 to 3.0.7 are yanked); the docs say so.
  - **Files**: `python/sdv_backend/environment/packages.py` (`ENGINE_MINIMUM_XARRAY`, `xarray_requirement_of`), `python/sdv_backend/environment/engines.py`, `CLAUDE.md`, `docs/DEVELOPMENT.md`, `media/walkthrough/setup-python.md`, `docs/documentation.json` (prerequisites), `README.md`
  - **Tests**: `python/tests/test_package_requirements.py` (xarray 2024.10 / 2025.1.2: zarr engine missing with `xarray>=2025.3`, NetCDF unchanged; 2025.3.0 / 2026.7.0: available); the backend CLI on Python 3.11 + xarray 2025.1.2 + zarr 3.0.8 (a local Zarr v3 store and ERA5: the message above)
- **`npm run screenshots -- --file <URL>`** (development): the screenshot tool also takes the URL of a remote store, with the download budget of the extension.
  - **Files**: `scripts/screenshots/take-screenshots.mjs`
  - **Tests**: `node scripts/screenshots/take-screenshots.mjs --file <EOPF product URL> --theme dark-modern --scenario overview`

### Removed

- **The v0.13 screenshots** (`media/screenshots/v0.13-*.png`, 4 files): the README shows the v0.14 ones since 0.14.0. They were kept until 0.14.0 replaced the 0.13.1 Marketplace page, whose README still pointed at them.
  - **Files**: `media/screenshots/`

### Fixed

- **A plot of a remote store was stopped after 20 s, not 60 s**: `DataProcessor` gives remote plots at least 60 s (`REMOTE_MIN_PLOT_TIMEOUT_MS`), since their time includes the download, but the viewer page timed the request with `plotTimeoutMs` (20 s by default) and aborted the plot when its own timer fired. The page of a remote store now gets the same minimum. Found while documenting the feature.
  - **Files**: `src/panel/UIController.ts`
  - **Tests**: `test/suite/ui/UIController.test.ts` (a remote store gets the budget and the 60 s limit in the page config, a local file keeps 20 s)

- **The copied open call of Troubleshooting > How this file was opened is valid Python again** when its location carries a comment: a Kerchunk reference (`'refs.json'  # references, target paths made absolute`) and now a remote store (`'https://…'  # remote store (fsspec HTTP)`) put their comma inside the comment, so the pasted snippet did not run. The comma now comes before the comment.
  - **Files**: `python/sdv_backend/decoding.py` (`format_open_call`)
  - **Tests**: `python/tests/test_decoding.py` (`test_format_open_call_keeps_a_location_comment_after_its_comma`), `python/tests/test_remote.py` (the call of a remote store compiles)
- **`publish.sh` packaged in 46 s instead of 4.5 s** (development): it ran the global `vsce` when one was installed. The global vsce 4.1.0 brings its own `minimatch` 10.2.6, which spends 43 of the 48 s of a CPU profile turning `.vscodeignore` patterns into regular expressions, once per file of the project folder (160,000 files with `artefacts/`, 540,000 before cleaning it: several minutes). The project's vsce, same version, uses `minimatch` 11 (`overrides` in `package.json`) and takes 4.5 s; paranoia's `package` step already used it (`npm run package`). `publish.sh` now runs `./node_modules/.bin/vsce` first, then a global vsce, then `npx`; the same command checks the Marketplace login and publishes.
  - **Files**: `publish.sh`, `docs/PUBLISHING.md`
  - **Tests**: `vsce package` timed with each install; `./node_modules/.bin/vsce verify-pat eschalk0` succeeds; `bash -n publish.sh`

### Security

Found by a security review of the remote stores and their credentials before the release (2026-12-15).

- **Saved credentials stay out of plot errors and logs**: when a chunk read failed during a plot (HTTP 401, 429, 5xx, too many redirects), the plot error and the log line printed `repr()` of aiohttp's error, which holds the request headers: the `Authorization` header of a saved token or user and password went to the Output channel, the error shown under the plot (with its Copy button) and an exported page. `RemoteStore.get` now turns that error into `RemoteReadError` (status and URL only, so no Planetary Computer signature either). As a backstop, the Python process replaces the secrets of the run (`keep_secret`) in every log line and in its error JSON (`redact`), and reads `SDV_REMOTE_CREDENTIALS` once, then removes it from its environment.
  - **Files**: `python/sdv_backend/remote.py`, `python/sdv_backend/_bootstrap.py`, `python/sdv_backend/cli.py`
  - **Tests**: `python/tests/test_remote.py` (`test_a_failed_chunk_read_keeps_the_credentials_out_of_the_error`, `test_secrets_are_redacted_from_messages_and_json`, the variable removed after reading); end to end, the CLI plotting a store behind a token whose chunks answer 503: the token is in neither stdout nor stderr
- **`~/.netrc` passwords are not sent**: proxy support set aiohttp's `trust_env`, which also makes it send the user and password of `~/.netrc` to the hosts named there, after every redirect and over `http://` too (with a `default` entry, to any store). The backend now points `NETRC` to an empty file before reading a store, so only the credentials saved in the extension are sent.
  - **Files**: `python/sdv_backend/remote.py`
  - **Tests**: `test_netrc_passwords_are_not_sent` (a redirect between two local servers, a netrc `default` entry: no `Authorization` received)
- **A token or a password goes over `http://` to this machine only**: they would cross the network in clear text. For an `http://` server on another machine, **Add Credentials** offers S3 keys only (they sign the requests; the secret key is not sent), and the backend ignores a token or a password saved before for such a server.
  - **Files**: `src/remote/credentials.ts` (`cleartextAllowed`, `kindsFor`), `python/sdv_backend/remote.py` (`cleartext_allowed`)
  - **Tests**: `test/suite/remote/credentials.test.ts`, `test_a_token_or_password_goes_over_http_to_this_machine_only`
- **The Remote Data view's address checks**: a public catalog could still make VS Code request a local address written as IPv6 (`http://[::ffff:127.0.0.1]/`, which `URL` writes `[::ffff:7f00:1]`) or `[::]`; both now count as private. A catalog's search body (a POST) is sent to the catalog's own host only: `loadMore` refuses a `next` link with a body on another host, and `fetchJson` no longer follows a redirect of a POST to another host. A URL from **Recent** goes through the checks of the URL box again. Host names that resolve to a private address are still not detected (no DNS lookup).
  - **Files**: `src/remote/stac.ts` (`isPrivateHost`, `fetchJson`), `src/remote/RemoteDataView.ts` (`loadMore`, `remote.openAsset`)
  - **Tests**: `test/suite/remote/stac.test.ts` (IPv6 forms; a local server that redirects a search: the other host receives nothing), `test/suite/remote/RemoteDataView.test.ts`

## [0.14.0] - 2026-12-11

### Added

- **Troubleshooting > How this file was opened**: a new first entry of the Troubleshooting section (end of the viewer, with a **Copy** button) shows the engine, the function (`xarray.open_datatree`, `xarray.open_dataset`, `cdflib.xarray.cdf_to_xarray`) and a Python snippet reproducing the open call, each keyword commented with its source: `viewer default`, `setting`, `time fallback`, `raw mode`, `setting convertBandsToVariables`, `viewer (ZIP store)`. Below it: the error that triggered the time fallback, notes (settings that do not apply to this engine, ignored `engineBackendKwargs` keys, raster time handling) and the engines that failed before the one that opened the file. The backend returns it as `open_report` (`OpenReport`, with `OpenKwarg` / `EngineFailure`) in the info result.
  - **Files**: `python/sdv_backend/results.py`, `python/sdv_backend/decoding.py` (`format_open_call`), `python/sdv_backend/opening.py`, `python/sdv_backend/info/extract.py`, `src/types.ts`, `src/panel/HTMLGenerator.ts`, `src/panel/webview/render/representations.ts` (`formatOpenReport`, `displayOpenReport`), `src/panel/webview/render/dataInfo.ts`
  - **Tests**: `python/tests/test_decoding.py` (snippet), `python/tests/test_decode_times_fallback.py`, `test/suite/ui/webviewScript.test.ts` (report text, file-derived text escaped)
- **Reopen raw / Reopen decoded**: File Information shows **Decoding:** `CF decoded`, `degraded (decode_times=False, decode_timedelta=False)` or `raw (no CF decoding)`, with a link to reload the file without any CF decoding (no `_FillValue` masking, no `scale_factor` / `add_offset`, no time or coordinate decoding, no character concatenation) and back. The mode belongs to the panel: plots and **Refresh** use it, it is never saved, and a new tab opens decoded. An exported page opened in a browser hides the link (it could not reload anything there; found in manual test plan M8). New webview request `setRawMode`.
  - **Files**: `src/panel/communication/MessageTypes.ts`, `src/panel/UIController.ts` (`rawMode`, `setRawMode`, `openFileOptions`), `src/python/DataProcessor.ts` (`OpenFileOptions` replaces the `convertBandsToVariables` boolean argument of `getDataInfo` / `createPlot`), `src/panel/webview/bus.ts`, `src/panel/webview/main.ts` (`set-raw-mode` action), `src/panel/webview/render/dataInfo.ts` (`renderRawModeButton`), `python/sdv_backend/cli.py` (`--raw`), `scripts/architecture/content.py`, `docs/architecture/` (regenerated)
  - **Tests**: `test/suite/ui/UIController.test.ts` (raw reaches info and plots, kept by Refresh, undone by Reopen decoded), `test/suite/ui/webviewScript.test.ts` (link posts `setRawMode`), `python/tests/test_decode_times_fallback.py` (raw keeps packed `int16` values)
- **Decoding settings**: `scientificDataViewer.decoding.maskAndScale`, `.decodeTimes`, `.decodeCoords` (`coordinates` / `all` / `off`) and `.useCftime`, each `default` (nothing passed, the engine decides) unless set. They apply to info and plots alike, are passed only to engines that take them (xarray raises a `TypeError` otherwise; the report says when one does not apply), and map to cdflib's `to_datetime` / `fillval_to_nan` for NASA CDF. `decodeTimes: off` also turns `decode_timedelta` off. New backend flags `--mask-and-scale`, `--decode-times`, `--decode-coords`, `--use-cftime`.
  - **Files**: `package.json`, `src/common/config.ts` (`getDecodingSettings`, in `getExtensionConfigForWebview`), `src/python/DataProcessor.ts` (`pushDecodingCliArgs`), `python/sdv_backend/decoding.py` (`DecodingOptions`, `resolve_open_kwargs`), `python/sdv_backend/cli.py`, `python/sdv_backend/info/options.py`, `python/sdv_backend/plotting/options.py`, `python/sdv_backend/plotting/api.py`, `docs/documentation.json`, `README.md` (regenerated)
  - **Tests**: `python/tests/test_decoding.py` (precedence, engine filtering, CLI parsing), `test/suite/dataProcessor.test.ts` (flags for info and plot), `test/suite/config.test.ts` (defaults, unknown value)
- **`scientificDataViewer.engineBackendKwargs`**: extra `backend_kwargs` per engine, e.g. `{"h5netcdf": {"phony_dims": "sort"}}` or `{"cfgrib": {"filter_by_keys": {...}}}`, replacing the hard-coded table (`ENGINE_BACKEND_KWARGS`). Only an allowlist of keys that change how a file is read is honoured (`USER_BACKEND_KWARGS_ALLOWED`: `netcdf4` `auto_complex`; `h5netcdf` `phony_dims`, `invalid_netcdf`, `decode_vlen_strings`; `scipy` `mmap`; `zarr` `consolidated`, `zarr_format`, `use_zarr_fill_value_as_mask`; ten `cfgrib` keys; `rasterio` `parse_coordinates`, `masked`, `default_name`), checked again against the installed engine; other keys, keys the viewer sets for the file (`indexpath`, a ZIP store's `consolidated` / `group`) and decoders are ignored and listed in the report. The `package.json` schema gives completion and validation per engine.
  - **Files**: `package.json`, `src/common/config.ts` (`getEngineBackendKwargs`), `src/python/DataProcessor.ts`, `python/sdv_backend/decoding.py`, `python/sdv_backend/cli.py` (`--engine-backend-kwargs`)
  - **Tests**: `python/tests/test_decoding.py` (allowlist, reserved keys, keys unknown to the installed engine, bad JSON shapes), `test/suite/config.test.ts` (shape filtering, machine scope)
- **Sample data**: `broken_datetime_packed_variable.nc` (broken time units next to a packed `int16` variable with `_FillValue`) and `sample_geotiff_time_bands.tif` (bands tagged as a time axis the way GDAL writes NetCDF to GeoTIFF).
  - **Files**: `python/sample_data/netcdf.py`, `python/sample_data/geotiff.py`, `python/sample_data/main.py`
- **CF flag variables plotted by meaning** (phase P1 of [`docs/v0.14/CF_FLAGS_PROPOSAL.md`](docs/v0.14/CF_FLAGS_PROPOSAL.md)): a variable with `flag_values` and `flag_meanings` (CF § 3.5: land cover classes, quality levels, status codes) is drawn with one color per meaning instead of a continuous colormap of arbitrary codes. Images get a colorbar naming each class with its code and share of the values with data (`210 water (14%)`), shared by facets; no data is transparent. 1D variables are drawn as steps with the meanings on the y-axis, points colored by meaning. Where a histogram was drawn (single value, `bins` set, too many dimensions), one bar per meaning shows its share. Colors: the `cmap` you set, else the file's `flag_colors` (non-CF attribute of ESA CCI Land Cover) when it has one valid color per meaning, else a qualitative palette (`tab10`, `tab20`, more beyond 20). Codes not declared in `flag_values` are drawn as one more class, `other`, with a note; above 20 meanings only those present in the data are listed. `vmin` / `vmax` / `robust` are ignored with a note; `bins` gives the bars, and a note says its number does not apply (`bins=10: drawn as one bar per meaning (…)`). The plot layout line gets an automatic item `flags flag_values, 8 meanings, colors: flag_colors`. Rationale: reward producers who describe their masks with the CF attributes; the plain plot made `10, 20, 190, 210` look like a continuous field.
  - **Files**: `python/sdv_backend/flags.py` (new: `read_flag_spec`, `FlagSpec`, `Flag.test`), `python/sdv_backend/plotting/flags.py` (new: `prepare_flag_plot`, palette, drawing), `python/sdv_backend/plotting/api.py`, `draw.py`, `layout.py` (kind `bars`, role `flags`), `options.py` (`use_flags`), `python/sdv_backend/cli.py` (`--no-flags`), `src/shared/plotLayout.ts`, `docs/PLOTTING.md`
  - **Tests**: `python/tests/test_flags.py` (CF 3.5 examples incl. 3.8, unusable specs, signed and uint64 masks, `flag_colors`, raw reading on netcdf4 / h5netcdf / zarr, categories, fill code shown as a meaning, decoded floats, many classes, `cmap`, colorbar labels, facets, steps, bars, `create_plot` notes); also run on Python 3.10 with xarray 2024.10 and matplotlib 3.9
- **CF bit flags drawn by meaning** (phase P2 of the proposal): a variable with `flag_masks` (independent bits, e.g. cloud / cloud shadow / snow) or `flag_masks` with `flag_values` (bit fields holding a state, CF example 3.8) is no longer plotted as sums of powers of two. Each flag gets an entry of a new dimension `flag`, holding its color where it is set and grey `not set` elsewhere; a mask repeated in `flag_masks` is one entry whose states have one color each (`bits 2-3 = 4 offline mode`). The layout engine places `flag` like any free dimension: one panel per flag for a map (`flag = cloud (bit 0)`; one row per flag and one column per time for maps over time), an image with one row per flag along the x-axis for 1D data (the block plot of ARM ACT), and bars of the share of the points where each flag is set for a single point, `bins` or too many dimensions. The colorbar names each flag with its bits and share (`bit 63 cloud (71%)`). Bits set in the data but in no `flag_masks` are counted in a note; above 20 flags, only those set somewhere are drawn; above 50 million points (one copy of the data per flag), the last flags are left out with a note. Rationale: a quality-flag variable is read flag by flag; a colormap of `13 = 8 + 4 + 1` says nothing.
  - **Files**: `python/sdv_backend/plotting/flags.py` (`flag_fields`, `_prepare_fields`, block plot ticks, facet titles), `python/sdv_backend/plotting/api.py` (bits no longer excluded), `python/sdv_backend/flags.py` (`as_code`, `dtype_bits` public), `python/sample_data/flags.py` (docstring), `docs/PLOTTING.md`
  - **Tests**: `python/tests/test_flags.py` (one entry per flag, uint64 bits 62 / 63, fields of CF 3.8, undeclared bits, signed bit 7, many bits, data limit, dimension name clash, panels with full titles, row per flag over time, block plot, single point and `bins` as bars, `create_plot` on the three bit variables); also run on Python 3.10 with xarray 2024.10
- **Flags controls: draw meanings by name, combine bit flags** (phase P3): a new **Flags** fieldset in the plot controls (global and group, empty = automatic, as the others) holds the **flags** checkbox and two new controls. **flag_select** names the meanings to draw, separated by commas (case, `_`, `-` and spaces ignored: `Cloud shadow` is `cloud_shadow`): for `flag_values` the chosen classes keep their color and the others merge into one grey category `the 6 other meanings`; for bit flags only the panels holding them are drawn (states of a field not chosen are drawn as `not set or not selected`). **flag_combine** (`any`, `all`, `none`; empty: one panel per flag) folds the chosen bit flags, or all of them, into one map with two categories: `cloud OR cloud shadow` / `none of them`, `cloud AND cloud shadow`, or `none of cloud, cloud shadow` (the clear points) / `at least one of them`. Names that match no meaning are noted; a selection that matches nothing is ignored with a note; `flag_combine` on `flag_values` is ignored with a note (exclusive codes). The layout line's `flags` item gets the selection (`selected: urban, water`, `any: cloud, cloud shadow`) and is then marked as set by the user. The proposal's `flag_display` control is the **flags** checkbox of P1. Rationale: the usual question about a quality flag is "where is it cloudy or shadowed", one map, not four.
  - **Files**: `python/sdv_backend/flags.py` (`FlagSpec.match`, `normalize_meaning`, `parse_flag_names`), `python/sdv_backend/plotting/flags.py` (`FlagChoice`, `_prepare_combined`, `flags_set`, `combined_labels`), `python/sdv_backend/plotting/api.py`, `python/sdv_backend/plotting/options.py` (`flag_select`, `flag_combine`), `python/sdv_backend/cli.py` (`--flag-select`, `--flag-combine`), `src/panel/webview/plotParams.ts` (fieldset **Flags**, control kind `choice`), `src/types.ts`, `src/python/DataProcessor.ts`, `docs/documentation.json`, `README.md`
  - **Tests**: `python/tests/test_flags.py` (name matching, values highlighted, unknown names, bit panels kept, one state of a field, `any` / `all` / `none`, combination of every flag, `flag_combine` on values, two-color drawing, CLI parsing); `test/suite/ui/webviewScript.test.ts` (Flags controls: options, group over global, changed outline, Reset); `test/suite/dataProcessor.test.ts` (`--flag-select`, `--flag-combine`, `--hide-flags`)
- **Hide the points a quality flag marks** (phase P4, `ancillary_variables`): **hide_flags** (Flags fieldset, CLI `--hide-flags`) names meanings; plotting a data variable then hides (NaN) the points where a flag variable named in its `ancillary_variables` has one of them set: `sst` with `hide_flags = cloud, bad data` hides the points where `pixel_flags` has `cloud` or `quality_level` is `bad_data`. The flag variables are read raw when decoding changed them, sliced as the variable, and broadcast along its other dimensions (a 2D land mask hides the same points at every time); one whose dimensions are not the variable's is skipped with a note. The layout line gets an item `hide_flags  cloud (pixel_flags); bad data (quality_level)` and a note counts the values hidden (`1420 of 4050 values hidden (35%)`). When nothing applies (no `ancillary_variables`, no such meaning, a variable missing from the group), a note says why. Rationale: masking a geophysical variable with its quality flags is what users of Sentinel-3 or CCI products do by hand in every notebook.
  - **Files**: `python/sdv_backend/plotting/flags.py` (`hide_flagged`, `HiddenPoints`), `python/sdv_backend/plotting/api.py` (`_hide_flags`, `raw_group`), `python/sdv_backend/plotting/layout.py` (role `hide_flags`), `python/sdv_backend/plotting/options.py` (`hide_flags`), `python/sdv_backend/cli.py`, `src/shared/plotLayout.ts`, `python/sample_data/flags.py` (`sst` with `ancillary_variables`)
  - **Tests**: `python/tests/test_flags.py` (layout item and note, the right points hidden, 2D mask over time, another shape refused, notes when nothing applies, slices followed)
- **Flag codes read raw**: when xarray's `mask_and_scale` turned a flag variable into floats (an integer with a `_FillValue`), the plot opens the file again with `mask_and_scale={name: False}` for that variable only (netcdf4, h5netcdf, scipy, zarr; checked down to xarray 2024.10), with the tab's other decoding choices (`decoding.*` settings, time fallback): `resolve_open_kwargs(raw_variables=...)` sets it, source `flag codes read raw`. With **Reopen raw** or `decoding.maskAndScale: off` the codes are already raw and the file is not read twice. The fill value and `valid_range` then mark the points without data, except a code that is also a declared meaning (`127 = not_measured` is shown as a class, it vanished before). Other engines keep the decoded values, NaN marking no data. The float conversion also loses the low bits of `uint64` masks (Sentinel-3 `wqsf`): `(1 << 63) | 2` reads back as `2**63`.
  - **Files**: `python/sdv_backend/decoding.py` (`raw_variables`, `ENGINES_WITH_PER_VARIABLE_DECODING`, `SOURCE_FLAGS`), `python/sdv_backend/opening.py` (`raw_variables` passed through), `python/sdv_backend/plotting/api.py` (`_reopen_raw`)
  - **Tests**: `python/tests/test_flags.py` (`test_raw_variables_keep_their_codes`, `test_raw_variables_on_zarr`, `test_fill_code_declared_as_meaning_is_shown`, `test_raw_reopen_keeps_the_decoding_settings`), `python/tests/test_decoding.py` (`test_raw_variables_read_without_mask_and_scale`)
- **Flags section in File Information**: each variable with flag attributes gets a **Flags** section (open, with the count of meanings): the kind (`flag_values`, `flag_masks`, both), one row per meaning with its value, mask and bits (`bits 2-3`), a swatch of its `flag_colors` color, and why the flags cannot be used for plots when they are inconsistent (e.g. `questionable: value 1 has bits outside its mask 2, it can never match`). Values and masks are sent as text: a `uint64` mask does not fit in a JavaScript number. Colors reach the page only when they are hex codes or color names (checked in the backend and again in the webview).
  - **Files**: `python/sdv_backend/results.py` (`VariableInfo.flags`), `python/sdv_backend/info/variables.py`, `src/shared/flags.ts` (new), `src/types.ts`, `src/panel/webview/render/variables.ts` (`renderFlags`), `src/panel/webview/styles.css`
  - **Tests**: `python/tests/test_flags.py` (`test_variable_info_lists_the_flags`), `test/suite/ui/webviewScript.test.ts` (values with swatches, uint64 mask, mixed with a problem, unsafe color dropped, file-derived text escaped)
- **`flags` plot control** (Color, default on): unchecked, a flag variable is plotted as plain numbers, as before 0.14. Global and group scopes like the other checkboxes; sent as `useFlags`, CLI `--no-flags`.
  - **Files**: `src/panel/webview/plotParams.ts`, `src/types.ts` (`PlotOptions.useFlags`), `src/python/DataProcessor.ts`
  - **Tests**: `test/suite/dataProcessor.test.ts` (`--no-flags`), `test/suite/ui/webviewScript.test.ts` (payload `useFlags`), `python/tests/test_flags.py` (`test_create_plot_without_flags`)
- **Sample file of CF flag variables**: `artefacts/sample-data/sample_cf_flags.nc` (`create_sample_data.py`): land cover with `flag_colors` and a fill value, 37 LCCS classes, GHRSST-like quality levels along time, a 1D status whose fill value is also a meaning (plus an undeclared code), bit masks, `uint64` masks with a fill value, CF example 3.8, and four broken specs.
  - **Files**: `python/sample_data/flags.py` (new, `build_cf_flags_dataset` also used by the tests), `python/sample_data/main.py`
- **Prototype scripts** (development): `scripts/prototypes/cf_flags.py` draws the proposed plots in plain matplotlib into `artefacts/prototypes/cf_flags/`; `paranoia.sh` step `prototypes` (quick) checks that every `scripts/prototypes/*.py` still runs.
  - **Files**: `scripts/prototypes/cf_flags.py`, `paranoia.sh`, `docs/DEVELOPMENT.md`, `CLAUDE.md`
- **Log color scale: the `norm` plot control** ([`docs/v0.14/FEATURE_LOG_COLOR_SCALE.md`](docs/v0.14/FEATURE_LOG_COLOR_SCALE.md)): a select in the Color fieldset, `linear` (default, nothing passed) or `log` (CLI `--norm log`), global and group scopes. An image (imshow / pcolormesh, facets included) is drawn with a `LogNorm` built from the values above 0: colors follow `log10(value)`, one colorbar with log ticks labelled in data units, `vmin` / `vmax` typed in data units. A line gets a log scale on the axis of its values (`yscale`, or `xscale` when the variable is drawn along `y`). Values ≤ 0 are not drawn (transparent, a gap in a line) and counted in a note (`norm=log: 14 of 239 values ≤ 0 not shown (5.9%)`); with no value above 0 the plot stays linear with a note; a `vmin` / `vmax` ≤ 0 is ignored with a note; `robust` takes the 2nd / 98th percentiles of the values above 0; `center=False` keeps xarray from picking a diverging colormap for data of both signs. Histograms, bars, dates and CF flag variables ignore it with a note. The layout line gets an item `norm log, 0.001 to 12.5` (set by you); `applied_plot_kwargs` holds the norm as text (`"LogNorm(vmin=0.001, vmax=12.5)"`), the object goes to xarray only. Rationale: variables over several orders of magnitude (chlorophyll, precipitation, counts) look empty on a linear scale, and a log scale keeps the colorbar, the limits and the units in data values, unlike `log10(data)`.
  - **Files**: `python/sdv_backend/plotting/norm.py` (new: `apply_norm`), `python/sdv_backend/plotting/kwargs.py` (`PlotKwargsBundle.objects`, `with_kwargs`, `for_call`), `python/sdv_backend/plotting/api.py`, `python/sdv_backend/plotting/draw.py`, `python/sdv_backend/plotting/options.py` (`PlotOptions.norm`), `python/sdv_backend/plotting/layout.py` (role `norm`), `python/sdv_backend/cli.py` (`--norm`), `src/panel/webview/plotParams.ts`, `src/types.ts` (`PlotOptions.norm`), `src/python/DataProcessor.ts`, `src/shared/plotLayout.ts`
  - **Tests**: `python/tests/test_plot_norm.py` (new: image, facets with one norm, notes, user limits, robust, linear fallback, no diverging colormap, integers, constant field, pcolormesh, line y / x axis, hue, histogram, dates, flag variable, CLI), `test/suite/ui/webviewScript.test.ts` (select, payload, group over global, outline, reset), `test/suite/dataProcessor.test.ts` (`--norm`), `scripts/qa/webview/controls.mjs`, golden case `plot__norm_log`, gallery case `26_norm_log`
- **seaborn colormaps in `cmap`** ([`docs/v0.14/FEATURE_SEABORN_COLORMAPS.md`](docs/v0.14/FEATURE_SEABORN_COLORMAPS.md)): `seaborn:<name>` is anything `seaborn.color_palette(<name>, as_cmap=True)` accepts: `seaborn:rocket`, `seaborn:mako_r`, `seaborn:icefire`, palette strings (`seaborn:light:seagreen`, `seaborn:blend:#7AB,#EDA`, `seaborn:ch:s=.25,rot=-.25`; only the first colon is the prefix), qualitative palettes as a stepped colormap. Names without the prefix are matplotlib colormaps, as before. The name is resolved before the file is read; seaborn is imported only for a `seaborn:` name; a missing seaborn or an unknown name gives a one-line error that says what to do (`cmap=seaborn:rocket: needs the seaborn package: install it ... or use the extension's own environment`). CF flag variables take their colors from it too. `applied_plot_kwargs` keeps the name. The `cmap` placeholder and tooltip mention the prefix. Rationale: rocket, mako, flare, crest are the colormaps of many papers' seaborn figures.
  - **Files**: `python/sdv_backend/plotting/colormaps.py` (new: `resolve_cmap`, `get_colormap`, `ColormapError`), `python/sdv_backend/plotting/api.py`, `python/sdv_backend/plotting/kwargs.py`, `python/sdv_backend/plotting/flags.py` (`_palette`), `python/sdv_backend/cli.py` (`--cmap` help), `src/panel/webview/plotParams.ts`, `src/types.ts`
  - **Tests**: `python/tests/test_colormaps.py` (new: prefix, matplotlib names untouched, seaborn names and palette strings, unknown and empty names, seaborn missing, facets, line / histogram still ignore it, flag colors, no seaborn import without the prefix, rcParams unchanged; seaborn tests skipped without seaborn), `scripts/qa/webview/controls.mjs`, golden case `plot__cmap_seaborn`, gallery case `27_cmap_seaborn_rocket`
- **Sample file for the log scale**: `artefacts/sample-data/sample_log_scale.nc` (`create_sample_data.py`), one variable per case of the log scale: lognormal chlorophyll over six orders of magnitude with land (NaN) and exact zeros (facets), a 1D particle count with a zero, a field of both signs, a field with no value above 0; `uint16` photon counts with many zeros; rain bands with storm cores and a dry area (`robust`); values from 1e-12 to 1e-6 and from 1e14 to 1e17 (colorbar labels); `+inf`, `-inf` and NaN rows; a constant field (vmin = vmax); a profile along `depth` (with `y = depth`, a log x-axis); chlorophyll packed in `int32` with `scale_factor` and `_FillValue` (decoded, or raw with `maskAndScale` off: the fill values counted as ≤ 0); a CF flag variable, booleans and a histogram (log scale ignored with a note). Each variable's `long_name` says what it tests.
  - **Files**: `python/sample_data/log_scale.py` (new), `python/sample_data/main.py`
  - **Tests**: `python/tests/test_log_scale_sample.py` (new: the file as `create_sample_data.py` writes it, same seed; each variable reaches its case: plot kind, layout item, note, colorbar arrows; the packed variable raw), also on Python 3.10 / xarray 2024.10; every variable plotted with `--norm log` and the images looked at
- **Demo video, filmed and edited by a script** (development): `scripts/demo-video/` makes `artefacts/demo-video/scientific-data-viewer-demo.mp4` (1920 × 1080, about 1 min 30 s), a new user's first minute. It shows **Set up Python** from the Getting Started walkthrough (the extension's uv environment, a first install with its downloads, sped up when it takes more than 5 s), the sample NetCDF opened from the Explorer, File Information, attributes, a faceted plot, a time series, then a time slice and a colormap. `record.mjs` installs the packaged extension in a fresh profile and starts a real VS Code offscreen (Ozone headless: no window, no display needed). `scenario.mjs` drives it like a user over the DevTools protocol (mouse paths, shortcuts, typing, the viewer webview) and films it with `Page.startScreencast`. `montage.py` (Pillow, ffmpeg from `imageio-ffmpeg` via `uv run`, no project dependency) adds title and end cards, cursor, click ripples, shortcut key caps, captions, eased zooms and fast-forwards. A watchdog in its own process kills the run's processes when the recorder exits or passes its time limit. `paranoia.sh` step `demo-video` makes the video from the release package, only with the new profile **`--full-with-extras`**: the video is useful before a release but checks nothing, so `--full` lists it as `EXTRA` (not run) and can still conclude `READY`.
  - **Files**: `scripts/demo-video/` (new: `record.mjs`, `scenario.mjs`, `montage.py`, `README.md`, `lib/cdp.mjs`, `lib/vscode.mjs`, `lib/director.mjs`, `lib/watchdog.mjs`), `paranoia.sh` (profile `full-with-extras`), `scripts/paranoia/checks.py` (status `EXTRA`, verdict), `docs/DEVELOPMENT.md`, `CLAUDE.md`
  - **Tests**: full recording and montage on VS Code 1.147.0, cold uv cache; `record.mjs --skip-setup` + `montage.py --sheet` while editing the storyboard; no VS Code process left after a success, a failed step (screenshot `recording/failure.png`) or a crash of the recorder; `paranoia.sh --list`; a `--full` run with every check skipped reports `demo-video` as `EXTRA` under _Not run_; `verdict()` with `EXTRA` rows: `READY` / `READY AFTER REVIEW` for `full`, unchanged for the other profiles

### Changed

- **Time fallback turns off time decoding only**: when CF time units cannot be decoded (`unable to decode time units`, issue #136), the file is reopened with `decode_times=False` and `decode_timedelta=False` instead of `decode_cf=False`. Masking, `scale_factor` / `add_offset` and coordinate decoding keep working on every other variable; before, one bad `units` attribute left the whole file packed and unmasked. The info result's `decode_cf_degraded` boolean is replaced by `open_report.degraded_decoders`.
  - **Files**: `python/sdv_backend/opening.py`, `python/sdv_backend/decoding.py` (`TIME_FALLBACK_DECODERS`), `python/sdv_backend/results.py`, `src/types.ts`, `src/panel/webview/render/dataInfo.ts`
  - **Tests**: `python/tests/test_decode_times_fallback.py` (renamed from `test_decode_cf_fallback.py`; the packed variable is unpacked after the fallback)
- **Raster times decoded as `datetime64`**: rioxarray always decodes times as cftime objects. Standard-calendar time coordinates of GeoTIFF / JPEG-2000 files are now converted to `datetime64`, like NetCDF ones (date axes, dimension labels), unless `decoding.useCftime` is `on`. With `convertBandsToVariables` on (default, and honoured), each band stays a separate variable, so a band axis described by `NETCDF_DIM_*` tags is not built: the report says so and how to get it. The rasterio default `mask_and_scale=False` moved from the backend-kwargs table to the viewer's default decoders, so `decoding.maskAndScale: on` can override it.
  - **Files**: `python/sdv_backend/opening.py` (`_cftime_to_datetime64`, `_rasterio_notes`), `python/sdv_backend/decoding.py` (`VIEWER_DEFAULT_DECODERS`, `ENGINE_FIXED_DECODERS`: rioxarray only takes `decode_coords="all"`)
  - **Tests**: `python/tests/test_decoding.py` (datetime64, cftime kept with `useCftime`, bands honoured and explained, raw)
- **The flags checkbox moved to a Flags fieldset** of the plot controls (it was under Color), with **flag_select**, **flag_combine** and **hide_flags**.
  - **Files**: `src/panel/webview/plotParams.ts`
- **Backend JSON**: data variables of the info result get `flags` (`FlagSpec.to_json()`, `null` without flag attributes); the plot layout gets the kind `bars` and the roles `flags` and `hide_flags`. Golden snapshots recorded with 0.13 differ on `flags`: record them again.
  - **Files**: `python/sdv_backend/results.py`, `python/sdv_backend/plotting/layout.py`, `src/shared/plotLayout.ts`, `scripts/architecture/graphs.py`, `docs/architecture/` (regenerated)
- **Backend JSON (log scale)**: the plot layout gets the role `norm` (`log, 0.001 to 12.5` or `log (y axis)`), and `applied_plot_kwargs` the keys `norm` (text), `center`, `extend`, `xscale` / `yscale` when the log scale is used.
  - **Files**: `python/sdv_backend/plotting/layout.py`, `src/shared/plotLayout.ts`
- **seaborn in the extension's own environment**: `seaborn` is added to `ALL_REQUIREMENTS` and `ENVIRONMENT_REVISION` goes from 2 to 3: an environment created by an earlier release is deleted and rebuilt once at the next start (the previous one is kept and restored if the rebuild fails). seaborn is listed with the optional packages (healthcheck, walkthrough page, README); interpreters chosen by the user are never modified and do not need it. `requirements-dev.txt` pins `seaborn==0.13.2`.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts`, `media/walkthrough/setup-python.md`, `docs/documentation.json`, `scripts/generate_readme.py`, `README.md` (regenerated), `requirements-dev.txt`
  - **Tests**: `test/suite/python/extensionEnvironmentUpdate.test.ts` (`v0.13 revision 2 environments are updated (seaborn)`), `test/suite/onboarding/walkthrough.test.ts` (the walkthrough names every requirement), `test/suite/common/HealthcheckManager.test.ts`
- **Plot settings: one editor, three levels (UI remake)**: the _Global Plot Controls_ section and the _Group Plot Controls_ block of every group are replaced by one **settings editor**, opened by a **Settings** button next to **Create Plot** (a variable) or in the new **Plot** section of each group card (first section). Its tabs are the levels whose settings apply: **This variable**, **Group /a** (and its parent groups), **Whole file** (the root group, the former global level). For each parameter and each dimension slice, the nearest level that sets it wins; an empty control shows in grey what it falls back to (`magma (file)`, `true (default)`). New: settings **per variable**; settings of a group apply to its **subgroups**; slices merge **dimension by dimension** (0.13: a group's slices replaced every global slice). The editor is built when opened and removed when closed, one at a time: no plot control is built in advance (0.13 built ~20 parameters plus three boxes and a slider per dimension, for the global block and every group). True / false parameters are selects (empty = fall back, `true`, `false`) instead of three-state checkboxes. The **Flags** fieldset is shown only where flags apply (a variable with CF flags or `ancillary_variables`, or a group holding one). Under each Plot button, a **summary** lists every setting that applies with the level that sets it (`time 0:6 file`, `vmax 10 variable`); a click opens the editor on that level and field, as does a click on an item of the **layout line under a plot**. A plot says _Settings changed: plot again to apply them_ when a setting that applies to it changed. **Plot all**, **Cancel all**, **Save all plots** and **Clear all plots** move to the sticky header; each group gets **Plot group** (its own data variables). **Enter** in a box plots, **Escape** closes the editor. Settings live as long as the tab and survive **Refresh**. The HTML export keeps the summaries and leaves the editor out. The createPlot request is unchanged (same fields, bools always sent). Rationale: the two blocks of the same controls were confusing (which one wins), far from the variable (scrolling between the controls, the button and the image), and could not set one variable apart. Design: [`docs/v0.14/FEATURE_PLOT_SETTINGS_UI.md`](docs/v0.14/FEATURE_PLOT_SETTINGS_UI.md).
  - **Files**: `src/panel/webview/plotSettings.ts` (new: levels, store, resolution, summaries), `src/panel/webview/plotEditor.ts` (new: editor, tabs, keys, summaries; `withoutCapture` ignores the `change` Chrome fires on a focused box being removed, which put back the values a Reset had cleared), `src/panel/webview/plotParams.ts` (no element ids; controls rendered for one level from stored text; `parsePlotParameter`; numbers typed in text boxes; `LAYOUT_ROLE_PARAMETERS`), `src/panel/webview/dimensionSlices.ts` (rendered from stored text, `readSliceTexts`, `sliceValueFromTexts`, `initDimensionSliceRows`), `src/panel/webview/changedFields.ts` (outline = set at the level shown), `src/panel/webview/plotActions.ts` (`plotRequestFor`, `handlePlotGroup`, `refreshStalePlots`), `src/panel/webview/render/plotLayout.ts` (items are buttons), `src/panel/webview/render/variables.ts`, `src/panel/webview/render/dataInfo.ts` (group **Plot** section), `src/panel/webview/main.ts`, `src/panel/webview/export.ts` (editor left out; the unused form-state copy removed), `src/panel/webview/styles.css`, `src/panel/HTMLGenerator.ts` (header plot toolbar, `generatePlottingSections` removed), `src/shared/icons.ts` (`play`, `save`, `trash`, `close`), `src/outline/HeaderExtractor.ts` (no _Global Plot Controls_ entry), `scripts/architecture/` and `docs/architecture/` (regenerated), `scripts/screenshots/take-screenshots.mjs` (scenario `plot-settings`), `scripts/demo-video/scenario.mjs`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (nearest level wins; one editor at a time, none built in advance; Enter / Escape; group tree with per-dimension slices and tab counts; summaries and their clicks; settings kept through Refresh; Flags fieldset only where flags apply; norm, flags, true / false and wrong numbers per level; Reset per block and level; Reset not undone by Chrome's `change` on removal; Plot group; "settings changed"; layout items open their field; export keeps summaries, not the editor; hostile names in tabs and summaries), `scripts/qa/webview/controls.mjs` (the same in real Chromium with the real backend: 38 checks), `scripts/qa/webview/render.mjs` (every editor opened on hostile files; header buttons at every width), `scripts/qa/webview/harness.mjs` (clearing a box fires `input`)

- **Expand All leaves the Xarray Encoding sections closed**: **Expand All** (viewer header) opens every section but the **Xarray Encoding** ones of groups, coordinates and variables, which are long and filled the page; one opened by hand stays open, and **Collapse All** still closes everything. The new setting **`scientificDataViewer.expandAllIncludesXarrayEncoding`** (default `false`) makes Expand All open them too; it applies at the next load or **Refresh**. The page records the choice on the Expand All button (`data-include-encoding`, tooltip `Expand All Sections (except Xarray Encoding)`), so an exported HTML page behaves the same in a browser.
  - **Files**: `package.json`, `src/common/config.ts` (`getExpandAllIncludesXarrayEncoding`, in `getExtensionConfigForWebview`), `src/panel/webview/main.ts` (`setAllDetailsOpen`), `src/panel/webview/render/dataInfo.ts` (`configureExpandAll`; group encoding section marked), `src/panel/webview/render/variables.ts` (variable and coordinate encoding sections marked `.xarray-encoding-section`), `src/panel/HTMLGenerator.ts` (default tooltip), `docs/documentation.json`, `README.md` (regenerated)
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (left closed by default, one opened by hand stays open, Collapse All closes them; opened with the setting; an exported page keeps either choice), `test/suite/config.test.ts` (default `false`, passed to the webview)

### Removed

- **The log warning about an interpreter override set in a workspace**: since 0.13.1, the extension was meant to log `Ignoring scientificDataViewer.python.overridePythonInterpreter = … from the workspace settings` when a workspace `.vscode/settings.json` set it. It never showed: the setting is machine-scoped, and VS Code does not give the extension workspace values of machine settings (found in manual test plan M9). The override is still read from user settings only; VS Code greys out the workspace value.
  - **Files**: `src/common/config.ts`, `src/python/PythonManager.ts`
  - **Tests**: `test/suite/config.test.ts`

- **Settings `globalDimensionSlices` and `groupDimensionSlices`**: they showed or hid the global and group blocks of plot controls, which no longer exist. A value left in `settings.json` is ignored (VS Code greys it out as unknown).
  - **Files**: `package.json`, `src/common/config.ts`, `docs/documentation.json`, `README.md` (regenerated)
  - **Tests**: `test/suite/config.test.ts`

### Fixed

- **Time fallback had no effect on Kerchunk references**: xarray does not forward `decode_cf` to the kerchunk engine, so the retry reopened them decoded and failed again. Decoders are now passed one by one, which kerchunk forwards to `open_zarr`; raw mode works on Kerchunk too.
  - **Files**: `python/sdv_backend/opening.py`, `python/sdv_backend/decoding.py`
- **Invalid CF flags in `sample_many_encoding.nc`**: seven QC variables declared `flag_values = 0, 1, 2, 3` with `flag_masks = 1, 2, 4, 8`, which can never match (`3 & 4 != 3`). They are status codes: `flag_masks` removed. The `humidity` variable keeps its inconsistent flags on purpose (a continuous variable): the viewer shows why they are not used.
  - **Files**: `python/sample_data/netcdf_encoding.py`
  - **Tests**: `python/tests/test_flags.py` (`test_many_encoding_samples_are_valid_cf_after_the_fix`)

- **`pre-commit run --all-files` ran out of memory** (development; `paranoia.sh` step `pre-commit`): pre-commit starts one process per CPU for a hook that takes file names. On a 20-CPU machine, Prettier 4.0.0-alpha.8 ran as about 20 processes of about 1 GB each at once (13.4 GB in the kernel's report); with the other programs open, the system killed the VS Code window, and the paranoia run started from it. Prettier and ESLint now run as one process each (`require_serial: true`): the Prettier pass on every file peaks at 2.4 GB and takes 2.7 s; ESLint 310 MB, 1 s.
  - **Files**: `.pre-commit-config.yaml`
- **A CF flag variable plotted with a gradient `cmap` had every class in one color** (manual test plan M28 step 4): with `cmap` = `viridis` or `seaborn:rocket`, the classes took the first colors of the 256-color map, nearly the same dark color. The first colors are now taken only from qualitative maps (fewer than 256 colors: `tab10`, `Set2`, `seaborn:deep`); a gradient is sampled from end to end.
  - **Files**: `python/sdv_backend/plotting/flags.py`
  - **Tests**: `python/tests/test_flags.py` (`test_gradient_cmap_spans_its_colors`)

- **`paranoia.sh` found npm audit advisories only after 20 minutes** (development): the `npm-audit` step ran near the end of the default profile, so a new advisory, which fails the CI, showed up after a run that had otherwise passed, and the run had to be done again after `npm audit fix`. It is now the third step and part of `--quick`, and its warning says what to do (`npm audit fix`, commit, run again). It does not fix anything itself: a run checks the commit as it is.
  - **Files**: `paranoia.sh`, `docs/DEVELOPMENT.md`

- **VS Code ran out of file watchers in this repository** (development): VS Code watches every folder of the open project (one Linux inotify watch per folder), and the generated folders `artefacts/` (about 27,000 folders), `.vscode-test/` (22,000: 13 downloaded VS Code versions) and `.venv/` (3,200) used 55,000 of the 65,536 watches allowed. The VS Code started by `npm test` then failed at once with `ENOSPC: System limit for number of file watchers reached`. The workspace settings exclude these folders from watching (`files.watcherExclude`); a window reload applies it.
  - **Files**: `.vscode/settings.json`

### Security

- **npm audit advisories on development packages** (development): `npm audit fix` updates `cross-spawn` (critical), `minimatch`, `ws` (high) and `glob` (moderate) within their ranges, in `package-lock.json` only. None of them ships in the `.vsix`, but the CI fails on any advisory.
  - **Files**: `package-lock.json`

- **`engineBackendKwargs` is read from user settings only**: it is machine-scoped (`"scope": "machine"`), so VS Code ignores it in a workspace `.vscode/settings.json`, and the extension reads only its global value as well. A cloned repository cannot pass keywords to xarray (writing modes, `storage_options`, drivers, credentials); the backend allowlist is a second barrier.
  - **Files**: `package.json`, `src/common/config.ts`, `python/sdv_backend/decoding.py`
  - **Tests**: `test/suite/config.test.ts`, `python/tests/test_decoding.py`

### Documentation

- **v0.14 documents**: release notes `docs/RELEASE_NOTES_0.14.0.md`; `docs/v0.14/` hub (`GETTING_STARTED.md`), pull request summary (`PR_SUMMARY_0.14.0.md`) and manual test plan (`MANUAL_TEST_PLAN_0.14.0.md`). `docs/DEVELOPMENT.md` (backend module table), `CLAUDE.md`, `docs/documentation.json` (feature, settings group, troubleshooting entry), `README.md` (regenerated), `docs/architecture/` (regenerated: `decoding` and `flags` packages, `setRawMode` request).
- **CF flags folded into 0.14**: the flags work was written for 0.15 (branch `eschalk/v0.15-cf-flags`, from 0.13.0) and cherry-picked onto this branch; its documents are merged into the 0.14 ones: release notes (sections on CF flags), manual test plan (M10-M24), hub (risks 7-12), pull request summary, and the design moved to `docs/v0.14/CF_FLAGS_PROPOSAL.md`. `docs/PLOTTING.md` § CF flag variables.
- **Log color scale and seaborn colormaps implemented**: `docs/v0.14/FEATURE_LOG_COLOR_SCALE.md` and `FEATURE_SEABORN_COLORMAPS.md` marked implemented, with the answers to their open questions; `docs/PLOTTING.md` § Colormaps and § Log scale; manual test plan M25-M30; `scripts/qa/README.md` (the webview QA needs seaborn in its interpreter).
- **README screenshots of v0.14** (the Marketplace page): the hero, the overview and the map show the v0.14 page (plot buttons in the header, **Settings** next to **Create Plot**, summaries); the plot controls image, which showed the removed _Group Plot Controls_, is replaced by the settings editor of a variable; a new image shows a CF flag variable (`land_cover`) with its Flags table and its map drawn by meaning. The v0.13 images stay until 0.14 is published (the 0.13.1 Marketplace page loads them from the default branch).
  - **Files**: `media/screenshots/v0.14-*.png` (new), `docs/documentation.json`, `README.md` (regenerated), `docs/SCREENSHOTS.md` (§ README images: how they are made)
- **Plot settings UI remake**: design note `docs/v0.14/FEATURE_PLOT_SETTINGS_UI.md`; manual test plan M31-M38 (written for a tester who does not read code) and every earlier step moved from the global / group blocks to the editor; release notes § Plot settings; `docs/PLOTTING.md` § From the controls to the request; `docs/SCREENSHOTS.md` (scenario 08 `plot-settings`); `docs/documentation.json` (Data Structure, Dimension Slices, levels) and `README.md` (regenerated); `docs/TECHNICAL_ARCHITECTURE.md`, `docs/DEVELOPMENT.md`, `CLAUDE.md` (webview modules). Demo video recorded again (step 6 tunes `tas` through **Settings**; 88 s, 8.9 MB): its length updated in the release notes, `docs/DEVELOPMENT.md`, `scripts/demo-video/README.md` and the PR summary.

## [0.13.1] - 2026-11-20

### Fixed

- **Items "set by you" in the plot layout line get the `•` of the changed controls**: the plot layout line outlined the items set in the plot controls (dimension slices, `col_wrap`, `x`…) in the theme's `focusBorder` color, but no other mark told them apart from the automatic ones. In themes where that color is close to the other borders (High Contrast, some third-party themes), "set by you" and "automatic" items looked the same. They now end with the same `•`, in the same color, as a plot control changed from its default, and the legend reads `outlined •: set by you · others: automatic`. The dot is a CSS `::after`, so the item's text (and its copy) is unchanged.
  - **Files**: `src/panel/webview/styles.css`, `src/panel/webview/render/plotLayout.ts`, `docs/PLOTTING.md`, `docs/SCREENSHOTS.md`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (the legend shows the marker); `npm run screenshots -- --scenario changed-controls` in the 2026 Dark / Light themes (dot after `time 0:6` and `col_wrap 3`, not after the automatic items)

- **Upgrade sandbox: a failed offline rebuild no longer fails on the state file it restores** (development): `scripts/upgrade-sandbox.sh --scenario offline` checked that no `sdv-environment.json` was left after a failed rebuild. That holds only when upgrading from a release before 0.13, which had no state file. When the release does not change the uv environment, `paranoia.sh` upgrades from the release itself with `--bump-new`: the failed rebuild correctly restores the previous environment with its state file, whose lower revision still asks for the rebuild, and the check failed (paranoia run of 0.13.1, `upgrade` step). The check now accepts no state file, or the state file of before the upgrade, unchanged.
  - **Files**: `scripts/upgrade-sandbox.sh`
  - **Tests**: `scripts/upgrade-sandbox.sh --old <0.13.1.vsix> --new <0.13.1.vsix> --bump-new --scenario offline`
- **Architecture diagrams follow the version** (development): `docs/architecture/` shows the version of `package.json`, and the 0.13.1 bump left it at v0.13.0, so the paranoia `architecture` step failed (regenerated diagrams differ from the committed ones). The diagrams are regenerated for 0.13.1, and a new pre-commit hook, `architecture-version`, runs `generate.py --if-version-changed` when `package.json` is committed: it regenerates the diagrams when the version differs from their stamp (the commit then stops on the modified files, to add) and does nothing otherwise, without Graphviz.
  - **Files**: `.pre-commit-config.yaml`, `scripts/architecture/generate.py` (`--if-version-changed`, `stamped_version`), `docs/architecture/` (regenerated), `docs/DEVELOPMENT.md`, `docs/PUBLISHING.md`, `CLAUDE.md`
  - **Tests**: `pre-commit run architecture-version --files package.json` with the version raised to 0.13.2 (diagrams regenerated, only the three version stamps change; hook fails on the modified files, passes when run again), then restored (regenerated back, no diff); with matching versions it passes and writes nothing

- **`publish.sh` commits the release date at the first try** (development): the release date step appended its commit to the PR summary list with two spaces after the number (`6.  docs: ...`); prettier rewrote it to one in the pre-commit hook of the commit, so the commit failed and left the date staged (publishing 0.13.1). The item now has one space, the files are formatted (`pre-commit run`) before they are staged, and a failed commit says how to finish and run `publish.sh` again (a heading dated today is accepted).
  - **Files**: `publish.sh`
  - **Tests**: prettier rewrites `6.  docs: ...` and fails the hook, leaves `6. docs: ...` unchanged; `bash -n publish.sh`

### Security

- **`python.overridePythonInterpreter` is read from user settings only**: it names the program the extension runs, and any scope could set it, so a repository's `.vscode/settings.json` could make the extension execute a file of the repository as soon as a data file was opened. The setting is now machine-scoped and the extension reads only its global (user, or remote machine) value; a workspace value is ignored and logged as a warning. Its description no longer suggests a relative `.venv/bin/python`; a per-project interpreter is chosen with **Python: Select Interpreter** (Python extension), which VS Code guards with workspace trust.
  - **Files**: `package.json`, `src/common/config.ts` (`getOverridePythonInterpreter`, `getIgnoredWorkspaceOverridePythonInterpreter`), `src/python/PythonManager.ts`, `README.md` (regenerated)
  - **Tests**: `test/suite/config.test.ts` (machine scope; workspace and workspace-folder values ignored, user value read and trimmed)

## [0.13.0] - 2026-11-18

### Added

- **Getting Started walkthrough**: `contributes.walkthroughs` (`gettingStarted`, shown by VS Code on the Welcome page after installation; no popup added) takes a new user from install to a first plot without data of their own. Steps: **Set up Python** (one-click extension-managed uv environment, or own interpreter, with the package list and a healthcheck link), **Open the sample file**, **Explore and plot** (groups, attributes, **Create Plot**, **Plot parameters**, **Dimension slices**), **Learn more** (formats, commands, settings, docs). Each step has a Markdown page and is checked when its goal is reached, not when a button is clicked: **Set up Python** when the viewer finds a Python with xarray (context key `scientificDataViewer.pythonReady`, set by `PythonManager` after each interpreter resolution), **Open the sample file** on its command, **Explore and plot** after the first successful plot (`scientificDataViewer.plotCreated`, set by `UIController`), **Learn more** when selected. The **Set up Python** page lists the packages per format, `kerchunk` included (not in the extension-managed environment: the viewer's **Install** button adds it). Rationale: `useExtensionOwnEnvironment` defaults to off, so a user without xarray hit an error before seeing anything, and there was no file to try.
  - **Files**: `package.json`, `media/walkthrough/*.md`, `src/onboarding/walkthrough.ts`, `src/extension.ts`, `src/common/config.ts`, `src/common/vscodeutils.ts` (`CONTEXT_PYTHON_READY`, `CONTEXT_PLOT_CREATED`, `setContextKey`), `src/python/PythonManager.ts`, `src/panel/UIController.ts`, `.vscodeignore`
  - **Tests**: `test/suite/onboarding/walkthrough.test.ts` (media exist and are packaged, every `command:` link / `onCommand` / `onSettingChanged` / `onContext` names a contributed command, setting or context key the extension sets, the Python and plot steps are ticked by their context keys only, the Python step lists every `ALL_REQUIREMENTS` package, commands registered), `python/tests/test_walkthrough_packages.py` (the Python step names every package of the backend's engines, `kerchunk` included)
- **Bundled sample file**: `media/samples/sample_climate.nc` (40 KB, 13 KB once deflated in the `.vsix`; NetCDF-4, CF-1.8), synthetic monthly near-surface air temperature `tas(time, lat, lon)` on a 10° grid for 2020 (int16 packing with 0.1 K precision + zlib; variables under 256 values stored contiguous), its global mean `tas_global_mean(time)`, a land area fraction `sftlf(lat, lon)` and a `/stations` group (`tas(station, time)`, CF `timeSeries`). **Scientific Data Viewer: Open Sample File** copies it to `globalStorageUri/samples/` (when missing or different) and opens it in `netcdfEditor`: the viewer never writes to the data file, but **Save** writes plots next to it, which must not happen in the (possibly read-only) install folder. Generated reproducibly by `python/sample_data/onboarding.py` (fixed seed and `history` date, explicit encodings); `python python/create_sample_data.py --bundled-sample [--check]` rewrites / checks the committed copy (compared by decoded content: the bytes record the netCDF-C / HDF5 versions). Size kept small because it ships in every `.vsix`: a first version (5° grid, two years, 0.01 K) weighed 120 KB, 78 KB deflated, 7 % of the package; the HDF5 metadata (about 30 KB) deflates to 4 KB, so the data decides. Also produced in `artefacts/sample-data/` by `create_sample_data.py`.
  - **Files**: `python/sample_data/onboarding.py`, `python/sample_data/main.py`, `media/samples/sample_climate.nc`, `src/onboarding/sampleFile.ts`, `scripts/paranoia/checks.py` (sample required in the `.vsix`)
  - **Tests**: `python/tests/test_onboarding_sample.py` (byte-identical regeneration, committed copy up to date, expected variables / attributes / encodings, opens as a DataTree, backend `get_file_info`), `test/suite/onboarding/sampleFile.test.ts` (copy, identical copy kept, changed copy replaced)
- **Onboarding commands**: **Set Up Extension-Managed Python Environment (uv)** (`scientificDataViewer.setUpExtensionOwnEnvironment`: creates the uv environment if there is none, then turns on `useExtensionOwnEnvironment`; an existing environment is reused), **Use My Own Python Interpreter** (`scientificDataViewer.selectPythonInterpreter`: _Python: Select Interpreter_, or the `overridePythonInterpreter` setting without the Python extension; the Python extension is looked up among the installed extensions at each click and activated, so one installed after VS Code started is found (its commands only exist once it is activated); the interpreter is chosen by priority, override then own environment then Python extension, so it first turns off `useExtensionOwnEnvironment` (the environment is kept; warning when a workspace setting keeps it on), and when `overridePythonInterpreter` is set it opens that setting instead, naming the interpreter that wins), **Open Sample File** (`scientificDataViewer.openSampleFile`), **Open Getting Started Walkthrough** (`scientificDataViewer.openWalkthrough`).
  - **Files**: `package.json`, `src/extension.ts`, `src/python/ExtensionVirtualEnvironmentManagerUI.ts`, `src/onboarding/`
  - **Tests**: `test/suite/onboarding/selectPythonInterpreter.test.ts` (Python extension selection, Python extension installed after the first click, activation failure, own environment turned off first, workspace warning, override shown instead, setting without the Python extension)
- **Walkthrough scenarios in a fresh VS Code (paranoia step `walkthrough`)**: `scripts/qa/e2e/walkthrough.cjs` runs every path a new user can take from install to a first plot of the walkthrough's sample, each in a fresh VS Code profile (no interpreter preset, empty global storage), and asserts the plot and the walkthrough checkmarks (context keys recorded from `setContextKey`). **W1** extension-managed Python (uv), sample opened before the set up (the error page recovers by itself), button clicked twice (reused), then _Use My Own Interpreter_ with and without an override; **W2** an interpreter with no packages, the viewer's **Install** buttons followed until the plot works; **W3** uv not on `PATH`; **W4** Python extension installed before start (_Python: Select Interpreter_, choice through its API); **W5** Python extension installed while VS Code runs (fails on the code before `followPythonExtensionInterpreter`). Each ends with the plots of "Explore and plot" and a **Save** next to the sample copy. `runner.cjs` gets `--fresh`, `--with-extensions`, `--install-extension <id>` (exit 4: could not run) and `--hide-uv`. No window is left open: a scenario stops at its first failure, webview requests have time limits, and a run past `SDV_WALKTHROUGH_LIMIT_S` (1200 s) has its VS Code process tree killed and is reported `TIMEOUT`. In `paranoia.sh --full` (28 steps); report in `artefacts/qa/e2e/walkthrough/REPORT.md`.
  - **Files**: `scripts/qa/e2e/walkthrough.cjs`, `scripts/qa/e2e/walkthrough/` (`wt.cjs`, `w1_uv`, `w2_install_buttons`, `w3_no_uv`, `w4_python_extension`, `w5_python_extension_later`), `scripts/qa/e2e/runner.cjs`, `paranoia.sh`, `scripts/qa/README.md`, `docs/DEVELOPMENT.md`, `CLAUDE.md`
- **xarray 2026 / zarr 3 stack (P0.1)**: Extension uv environment and install hints pin **`xarray>=2026.4.0`** and **`zarr>=3`** together. `check_package_is_usable()` rejects importable but too-old **zarr 2.x**; missing-package strings use `zarr>=3`. **`h5netcdf>=1.8`** pinned in the isolated env for filter metadata support.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/PythonManager.ts`, `python/sdv_backend/`, `python/tests/test_package_requirements.py`
- **Zarr stores without `.zarr` suffix (P0.2)**: Detect v2/v3 stores via `zarr.json`, `.zgroup`, `.zarray`, `.zmetadata` regardless of directory name. **`resolve_store_path`** opens the parent store when a metadata file is clicked. Explorer **Open (Folder)** remains on all folders (Zarr cannot be sniffed in `when` clauses).
  - **Files**: `python/sdv_backend/`, `package.json`, `python/tests/test_zarr_store_detection.py`
- **Zarr v3 encoding metadata (P0.4)**: When **`showXarrayEncodingAttributes`** is on, Zarr v3 **codecs**, **shards**, and related encoding appear in the variable's **Xarray Encoding** section (see _Xarray encoding in its own section_ under Changed). Format label distinguishes **Zarr v2** vs **Zarr v3** (and **(ZIP)** when applicable). Codec dataclasses serialized via `_describe_codec()` at collection time (`asdict()` would otherwise turn them into bare config dicts before encoding).
  - **Files**: `python/sdv_backend/`, `python/tests/test_zarr_store_detection.py`
- **Zarr ZipStore (P0.3)**: Open `.zip` archives whose contents include a Zarr store (root or nested prefix) via `zarr.storage.ZipStore`. Non-Zarr ZIP → clear **ValueError**, not a missing-package error. Prefix detection uses `removeprefix("./")` (not `lstrip`, which broke `.zgroup`).
  - **Files**: `python/sdv_backend/`, `package.json`, `python/tests/test_zarr_store_detection.py`
- **Plot `col_wrap='auto'` (P0.5)**: xarray 2026.04+ **`col_wrap='auto'`** in plot controls (Global and Group): **auto** checkbox disables the numeric input; Python omits the kwarg with a warning on older xarray.
  - **Files**: `python/sdv_backend/`, `python/tests/test_col_wrap.py`, `src/panel/webview/plotParams.ts`, `src/python/DataProcessor.ts`, `docs/documentation.json`
- **NetCDF engine order (P1.1)**: Setting **`scientificDataViewer.netcdfEngineOrder`** (default `netcdf4`, `h5netcdf`, `scipy`) controls try-order for **`.nc` / `.nc4` / `.netcdf` only**; NASA **`.cdf`** unchanged (`cdflib`).
  - **Files**: `python/sdv_backend/`, `python/tests/test_netcdf_datatree_quality.py`, `src/common/config.ts`, `src/python/DataProcessor.ts`, `package.json`
- **HDF5 filter metadata (P1.2)**: For NetCDF4/HDF5 variables, the compression keys of the xarray encoding (`zlib`, `complevel`, `shuffle`, `fletcher32`…) are shown with both the netcdf4 and h5netcdf engines when **`showXarrayEncodingAttributes`** is on. They first appeared a second time as `__xarray_encoding.filters.*`; that copy was dropped when the encoding got its own section.
  - **Files**: `python/sdv_backend/`, `python/tests/test_netcdf_datatree_quality.py`
- **Inherited DataTree coordinates (P1.3)**: Setting **`scientificDataViewer.showInheritedCoordinates`** (default **on**). Flattening uses **`DataTree.to_dataset(inherit='all_coords')`**; inherited coords tagged with **`inherited_from`** attribute. Plotting uses the same inherit mode for DataTree nodes.
  - **Files**: `python/sdv_backend/`, `python/tests/test_netcdf_datatree_quality.py`, `python/sample_data/` (`sample_zarr_inherited_coords.zarr`), `src/common/config.ts`, `src/python/DataProcessor.ts`, `package.json`, `docs/documentation.json`
- **Kerchunk / virtual Zarr (P1.5, experimental)**: Custom editor for **`*.kerchunk.json`** and **`*.ref.json`**. Command and context menu **Open as Kerchunk / virtual Zarr** on `.json` / `.parquet` / `.parq` (query flag `openAs=kerchunk`). **`kerchunk`** xarray engine; JSON validated for a **`refs`** object before open. **Not** in default uv **`ALL_REQUIREMENTS`** — user installs `pip install kerchunk`.
  - **Files**: `python/sdv_backend/`, `python/tests/test_kerchunk_references.py`, `src/extension.ts`, `src/common/config.ts`, `src/python/DataProcessor.ts`, `package.json`, `docs/documentation.json`, `test/suite/extension.test.ts`
- **Cloud Optimized GeoTIFF label (P2.3)**: After successful **rasterio** open, File Information shows **Cloud Optimized GeoTIFF (COG)** when GDAL reports **`LAYOUT=COG`** (profile or `IMAGE_STRUCTURE` tags) or tiled GeoTIFF with overviews; otherwise **GeoTIFF**.
  - **Files**: `python/sdv_backend/`, `python/tests/test_cog_detection.py`, `docs/documentation.json`
- **FacetGrid panel size (P2.7)**: Setting **`scientificDataViewer.facetgridFigsize`** (`[width, height]` inches) passed to plot subprocess as **`xr.set_options(facetgrid_figsize=...)`** for faceted plots.
  - **Files**: `python/sdv_backend/`, `python/tests/test_facetgrid_figsize.py`, `src/common/config.ts`, `src/python/DataProcessor.ts`, `package.json`, `docs/documentation.json`
- **Cancel button for a single plot**: while a variable's plot is being created, a **Cancel** button (stop icon, error style like **Cancel All**) appears next to **Create Plot**, which is disabled until the plot ends. Clicking it aborts that variable's Python process only (`abortPlot` with its operation id) and shows **Plot cancelled.** at once in a neutral callout, instead of waiting for the "Process was aborted…" error. The response of a cancelled operation is ignored, so a plot that finishes just before the abort reaches the process does not appear afterwards. **Cancel All** goes through the same path: every running variable shows **Plot cancelled.** instead of the abort error. In **Plot All**, a plot cancelled on its own counts as cancelled in the summary notification, not as failed. The `.cancel-button` style now applies to both buttons.
  - **Files**: `src/panel/webview/plotActions.ts` (`cancelVariablePlot`, `createVariablePlot` returns `'success' | 'error' | 'cancelled'`), `src/panel/webview/render/variables.ts`, `src/panel/webview/main.ts` (`cancel-plot` action), `src/panel/webview/styles.css`, `scripts/architecture/content.py`, `docs/architecture/` (regenerated)
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (Cancel shown while running, sends `abortPlot` with the plot's operation id, shows **Plot cancelled.**, ignores the late response; Cancel All marks running plots as cancelled)
- **Load time in local time**: the **Loaded:** timestamp at the top right of the viewer used to be always in UTC (`2026-10-29T13:03:12.345Z`). New setting **`scientificDataViewer.showLoadTimeInLocalTime`** (default **on**) shows it in the local time zone of the viewer, still ISO 8601 with the UTC offset (`2026-10-29T14:03:12.345+01:00`); turn it off to get UTC back. Read at each load, so a change applies at the next **Refresh**. The webview formats the time itself, so with a remote host (SSH, WSL, containers) it is the time zone of the machine running VS Code, not of the remote. Formatting is shared by the webview and `HTMLGenerator` (`formatLoadTime` in `src/shared/time.ts`).
  - **Files**: `src/shared/time.ts`, `src/common/config.ts` (`getShowLoadTimeInLocalTime`, in `getExtensionConfigForWebview`), `src/panel/webview/render/representations.ts` (`displayTimestamp`), `src/panel/webview/render/dataInfo.ts`, `src/panel/HTMLGenerator.ts`, `src/panel/UIController.ts`, `package.json`, `docs/documentation.json`, `README.md` (regenerated), `scripts/architecture/graphs.py`, `docs/architecture/` (regenerated)
  - **Tests**: `test/suite/shared/time.test.ts`, `test/suite/ui/webviewScript.test.ts` (local by default, UTC when disabled), `test/suite/ui/HTMLGenerator.test.ts`, `test/suite/config.test.ts` (getter, webview config, `package.json` default)
- **v0.13 planning documentation**: `docs/v0.13/` (README, TO_IMPLEMENT, TO_REMOVE, OUT_OF_SCOPE, PHASES).
  - **Release notes**: `docs/RELEASE_NOTES_0.13.0.md`
  - **Pull request summary**: `docs/v0.13/PR_SUMMARY_0.13.0.md`
  - **Manual test plan**: `docs/v0.13/MANUAL_TEST_PLAN_0.13.0.md` (step-by-step validation of every v0.13 feature for non-expert testers, with a results sheet)
- **Viewer screenshots (`npm run screenshots`)**: saves full-page screenshots of the viewer to `screenshots/v<major.minor>/<theme>/NN-<scenario>.png` (git-ignored) with an `index.html` gallery. Four built-in VS Code themes (Dark Modern, Light Modern, High Contrast, High Contrast Light) and six scenarios (overview, every section expanded, plots, plot error, error page, 420 px width). The page is the real one: `HTMLGenerator` markup, compiled webview bundle and stylesheet. It is fed by the real Python backend with the extension's CLI arguments and default settings, on a small seeded NetCDF fixture so versions can be compared. Theme variables are recorded from a real VS Code by `capture-themes.mjs` (through `@vscode/test-electron`) and committed. No npm dependency: headless Chrome / Chromium / Edge is driven over the DevTools protocol with Node 22's WebSocket. Options: `--theme`, `--scenario`, `--setting key=value`, `--file`, `--python`, `--chrome`, `--width`, `--scale`, `--out`, `--skip-compile`.
  - **Files**: `scripts/screenshots/` (`take-screenshots.mjs`, `capture-themes.mjs`, `themes.mjs`, `themes/*.json`, `theme-capture-extension/`, `make_fixture.py`), `package.json` (`screenshots` script), `.gitignore`, `.vscodeignore`, `docs/SCREENSHOTS.md` (technical note), `docs/DEVELOPMENT.md`, `CLAUDE.md`
- **Architecture diagrams generated from the code (`docs/architecture/`)**: for contributors, 11 figures (processes and their boundaries, extension host modules, webview bundle, opening a file, creating and cancelling a plot, plot parameters, plot layout decision, interpreter choice, extension-owned uv environment, backend packages, backend pipelines) and the webview protocol tables. They come as a `README.md` rendered by GitHub, with standalone SVG files that follow the light or dark color scheme, and as one page, `architecture.html`. `python scripts/architecture/generate.py` writes them: Graphviz lays out the module graphs from the import statements; the protocol tables are read from `MessageTypes.ts`; the version, counts and timeouts shown come from `package.json` and the code's constants; the flows are drawn by `figures.py`. The output is deterministic. `--check` (no Graphviz needed) fails when a module is not placed in the diagrams, when a symbol named by a figure or the text no longer exists, or when the protocol notes no longer match `MessageTypes.ts`. Excluded from the `.vsix`.
  - **Files**: `scripts/architecture/` (`generate.py`, `codebase.py`, `graphs.py`, `figures.py`, `content.py`, `diagram.css`, `page.css`), `docs/architecture/` (generated), `.vscodeignore`, `docs/DEVELOPMENT.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `CLAUDE.md`
  - **Tests**: `generate.py --check` passes and reports injected drift (unplaced module, missing module, renamed symbol, missing protocol note); byte-identical output on a second run; SVG files parse as XML and render in light and dark; pre-commit leaves the generated `README.md` unchanged
- **v0.13 sample data generators** (now in `python/sample_data/`): unsuffixed Zarr v3 directory, sharded Zarr v3, Zarr v3 ZIP, gzip NetCDF (filters), COG GeoTIFF, Kerchunk reference JSON (`sample_data.kerchunk.json`).
- **Automatic rebuild of the extension's own uv environment**: when **`useExtensionOwnEnvironment`** is on, a new extension version that requires different packages **deletes the environment and creates it again from scratch** once at startup (progress notification), instead of asking users to run **Manage Extension Virtual Environment → Update**. A rebuild rather than an in-place upgrade, because packages left over by older versions can break the environment (an in-place `--upgrade` keeps them). The need is declared by `ENVIRONMENT_REVISION` in `ExtensionVirtualEnvironmentManager` (**2** in v0.13: the new pins, then the `eccodeslib` pin below); a change of the requirement or constraint list also triggers it. The installed revision and requirements are recorded in `sdv-environment.json` inside the environment folder; environments without it (created by ≤ v0.12) are rebuilt. The previous environment is moved to `python-environment.previous` while the new one is created: if the rebuild fails (offline, uv missing…), it is moved back and used, and the rebuild is retried at the next start; if VS Code is closed during the rebuild, the next start restores it first. The same rebuild is available as **Manage Extension Virtual Environment → Recreate**. At startup, when the extension's own environment cannot be used, an error now says why (it used to fall back to another interpreter silently). Python-extension and override interpreters are not touched: updating them stays the user's responsibility.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/ExtensionVirtualEnvironmentManagerUI.ts`, `src/python/PythonManager.ts`, `src/extension.ts`, `docs/documentation.json`, `docs/PUBLISHING.md`
  - **Tests**: `test/suite/python/extensionEnvironmentUpdate.test.ts` (rebuild, restore after failure, missing uv, interrupted rebuild); end-to-end upgrade from v0.12.1 in a throw-away VS Code profile with `scripts/upgrade-sandbox.sh`
- **Upgrade test script** `scripts/upgrade-sandbox.sh`: installs an old release in a throw-away VS Code profile, lets it create its environment, then starts the new build and checks the rebuilt environment (state file, nothing left from the old one, `eccodeslib` pin, backend on sample files). Scenarios `normal`, `offline` (failed rebuild keeps the old environment) and `interrupted` (VS Code killed during the rebuild).
  - **Files**: `scripts/upgrade-sandbox.sh`, `docs/v0.13/UPGRADE_TEST_PLAN.md`
- **v0.13 getting-started hub** `docs/v0.13/GETTING_STARTED.md`: where to start reviewing, testing and releasing v0.13; the v0.13 working documents (PR summary, manual test plan, code review list) moved to `docs/v0.13/`.
- **Golden snapshot harness**: `python/tools/golden_snapshots.py record|check` runs the backend CLI on local `sample-data/` files (info and plot cases, incl. v0.13 formats) and compares normalized JSON output, plot PNGs by hash with a frozen clock. Snapshots live in git-ignored `python/.golden/`.
  - **Files**: `python/tools/golden_snapshots.py`, `python/tools/_frozen_clock_entry.py`, `.gitignore`
- **Sample data `--overwrite` / `--disposable` flags**: `python python/create_sample_data.py --overwrite` regenerates existing files through an empty staging directory, leaving files no generator produces untouched; `--disposable` creates the deletion-test files.
  - **Files**: `python/sample_data/main.py`, `python/create_sample_data.py`, `docs/DEVELOPMENT.md`
- **Dimension slices: start / stop / step boxes and a two-handle slider**: each dimension's slice was one text box. It is now three boxes joined into one control, **start : stop : step** (rounded outer corners, colons in the gutters), with a slider below whose two handles set start and stop; the step is never touched by the slider. Boxes and slider stay in sync both ways. Start with an empty stop selects a single index, also when a step is typed (the step is then struck through: ignored); otherwise the boxes form `start:stop[:step]`, stop excluded. Dragging one handle rewrites only its own box: a box keeps its text (negative, empty) while the index it stands for does not change; both boxes change when the handles cross, or when an index becomes a range. Handles on top of each other give an index (stop emptied); handles at both ends with an empty start clear the selection. Typing or pasting a whole slice (`0:24:2`) in a box spreads it over the boxes and moves the focus, so `1:5` can be typed in one go; an open slice after a start (`5:`, `5::2`) gets the dimension size as stop, keeping its Python meaning ("to the end"), selected so that typing replaces it. Negative start / stop count from the end: the handles show their positive position, the text is kept until its own handle moves; values beyond the dimension are clamped on the slider only. A negative step disables the slider (a reversed slice cannot be shown); a stop at or before start (empty selection) outlines the stop box in red; non-integer input too. Dimensions of size 1 have no slider. The value sent to the backend is unchanged (an index or a `start:stop:step` string); the start box keeps the historical element id (`dim-slice-<dim>`, `group-dim-<group>-<dim>`); stop / step / handles get `-stop`, `-step`, `-from`, `-to`.
  - **Files**: `src/panel/webview/dimensionSlices.ts` (new: render, read, reset, two-way sync), `src/panel/webview/plotParams.ts`, `src/panel/webview/main.ts`, `src/panel/webview/render/dataInfo.ts`, `src/panel/HTMLGenerator.ts`, `src/panel/webview/styles.css`, `docs/documentation.json`, `README.md`, `docs/architecture/` (regenerated)
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (slice spread over the boxes, index vs slice, boxes → slider, one handle rewrites one box, crossing handles, index with an ignored step, open slice after a start, negative values, reversed step, empty selection, whole dimension, Reset); real mouse drags in headless Chromium (one handle keeps a negative start; overlapped handles pulled apart and brought back with a step)

- **QA harnesses (`scripts/qa/`)**: the tools of the v0.13.0 QA campaign, kept to run again before a release (nothing ships in the `.vsix`). `fixtures/make_fixtures.py` writes ~60 hostile or degenerate files (HTML / script payloads in every name and value, unicode and `-`-leading names, `inf` / `nan` / huge attributes, odd dtypes, cftime, broken files, Zarr in every packaging, Kerchunk references, a slow dataset). `backend/` runs a baseline checkout (`make_baseline.sh v0.12.1`) and the working tree with the same interpreter: `diff_info.py` (structural diff of `info`), `diff_plot.py` (every variable, pixel comparison), `diff_scen.py` (~80 plot-option scenarios). `webview/` drives the real page (real CSP, compiled bundle, VS Code theme variables) in headless Chromium with real keyboard and mouse input, the backend running through the extension's compiled `buildCreatePlotCliArgs` / `runProcess` / `parseScriptResult`. `e2e/` runs mocha suites inside a real VS Code against the live `DataViewerPanel` / `UIController` / `MessageBus`. Outputs go to the git-ignored `.qa/`.
  - **Files**: `scripts/qa/` (`README.md`, `fixtures/`, `backend/`, `webview/`, `e2e/`), `.gitignore`, `docs/DEVELOPMENT.md`, `CLAUDE.md`
- **`paranoia.sh`: every automated check before a release, and a readiness report**: one command runs the checks that were spread over `publish.sh`, `pre-commit`, `npm test`, `pytest`, the golden snapshots, `generate.py --check`, the QA harnesses and the upgrade sandbox, in three profiles (`--quick` ~5 min, default ~20 min, `--full` ~45 min with the e2e suites, the three upgrade scenarios and the screenshots). It writes `.qa/paranoia/<date-time>/REPORT.md`: a verdict (`NOT READY`, `NOT FULLY VERIFIED`, `READY AFTER REVIEW`, `READY`, only a full run can be ready), a table of the 28 checks with links to their logs, the end of the log of each failure or warning, the files to look at (plot differences, screenshots, e2e observations) and what is left to check by hand. It adds checks of what users install rather than of the working tree: the `.vsix` is built in the run folder and audited (runtime files present, every relative `require()` resolves, nothing leaked, diff with the previous release), its Python backend answers `info` / `plot` from outside the repository, and the e2e suites and the upgrade sandbox run on it. Also new: the version is above the Marketplace and Open VSX ones and not tagged elsewhere, the relative links of README / CHANGELOG / release documents resolve, a change of the uv environment since the last release requires the upgrade sandbox, a plot that worked in the last release and fails now fails the run. Nothing is published, tagged or committed, and the working tree is left as it was: fixes of the pre-commit hooks go to a patch. It also lists the commits missing from the commit list of the PR summary, for information only (that list always lags one commit behind the commit that updates it). Its first runs found two committed planning documents that `pre-commit --all-files` (so the CI) reformats, 9 `npm audit` findings that fail the CI, and `publish.sh` crashing on an old system `python3`; all fixed (see below).
  - **Files**: `paranoia.sh` (new), `scripts/paranoia/checks.py` (new: release documents, uv environment change, `.vsix` audit, packaged backend smoke test, triage of `diff_info.py`, report), `docs/DEVELOPMENT.md`, `CLAUDE.md`, `docs/v0.13/GETTING_STARTED.md`
  - **Tests**: `./paranoia.sh --quick`, the default profile and `--full` on this branch (verdicts and findings as expected); `--only`, `--skip`, `--list`, interrupted run; a check failing on purpose is reported with its log
- **`paranoia.sh` on GitHub Actions (`.github/workflows/paranoia.yml`)**: the readiness checks run on an Ubuntu runner, so nothing opens on the developer's screen and an editor crash cannot stop them. Started by the `paranoia` label on a pull request (full profile), by hand (**Run workflow**: `quick`, `standard`, `full`) or every Monday on the default branch (full: new releases of the uv environment's packages can break users with no change in the repository). The verdict and `REPORT.md` are written to the run's summary page; logs, plot differences, screenshots and the `.vsix` are uploaded as an artifact (sandboxes and checkouts left out, and the files named after the hostile QA fixtures, `has?question.nc`, `C:x.png`…, whose names artifacts refuse: the first CI run's upload failed on them). The development packages are listed and pinned in the new `requirements-dev.txt` (the versions of the local `.venv`), so a CI run does not change when a package is released. For CI, `paranoia.sh` changes in three places: the `ci` step passes inside GitHub Actions instead of looking for itself; the `golden` step, when there are no local snapshots, records them with the backend of the merge-base with `main` (a temporary worktree; `golden_snapshots.py --golden-dir`, and the reference checkout's paths written `<REPO>`) and checks HEAD against them in the same run; `upgrade-sandbox.sh` starts VS Code with `--no-sandbox`, like `npm test`, because Ubuntu 24.04 runners block Chromium's sandbox. `upgrade-sandbox.sh` also loads the Node of `.nvmrc` itself and stops if it cannot read the new release's requirements: started from a shell with the system Node (v10), it read none and expected a rebuild where the environment had to be kept. Not covered in CI: Windows and macOS. The first run on GitHub (everything else passed, migration and upgrade included) found checks that depended on the developer's machine: the webview check of the Kerchunk sample expected an error page, which only appears when `kerchunk` is missing from the backend interpreter (the extension's uv environment locally, the `.venv` that has it in CI) — it now expects a load when `kerchunk` is installed and the error page otherwise; the e2e suite S8 counted the Python processes left 4 s after closing 15 loading viewers, but closing aborts plots, not metadata loads, which end on their own, and on a 4-core runner they take longer — it now waits up to 60 s for them to end (a leak is a process that never ends); `openWith` of the e2e suites gave up after 30 s when the viewer panel, created once Python is initialised, was slow to appear, then failed with a `TypeError` — it now waits 120 s and says which file had no panel. `REPORT.md` now lists each failed check with its evidence (`FAIL` lines of the QA harnesses, mocha failures) above the end of the log, and the artifact leaves out the files named after hostile fixtures. The second run then showed the root of those differences: in CI the QA harnesses ran the backend with the development `.venv` (pinned, with `kerchunk`), not with what users get. Without an extension environment (CI, fresh machine) and without `SDV_PYTHON`, the `env` step now builds `artefacts/backend-env` the way the extension builds its own: uv, Python 3.13, `ALL_REQUIREMENTS` + `ENVIRONMENT_CONSTRAINTS` read from `ExtensionVirtualEnvironmentManager.ts` (`checks.py requirements`), unpinned; rebuilt when they change (seconds with the uv cache). The e2e suite S2 checks its precondition (a backend interpreter without `kerchunk`) and says so, and closes its viewers after each test, so that one failure no longer leaves a viewer that the next test reveals instead of opening a new one (which made it wait 120 s).
  - **Files**: `.github/workflows/paranoia.yml` (new), `requirements-dev.txt` (new), `paranoia.sh`, `scripts/paranoia/checks.py` (failed checks in the report), `scripts/upgrade-sandbox.sh`, `scripts/qa/webview/render.mjs`, `scripts/qa/e2e/suite/helpers.cjs`, `scripts/qa/e2e/suite/s8_multi.test.cjs`, `scripts/qa/e2e/suite/s2_kerchunk.test.cjs`, `python/tools/golden_snapshots.py`, `docs/DEVELOPMENT.md`, `docs/GITHUB_ACTIONS_SETUP.md`, `CLAUDE.md`
  - **Tests**: a fresh `.venv` from `requirements-dev.txt` (resolves and imports in seconds) used as both interpreters, with `GITHUB_ACTIONS=true` and no display: every step without a display passes, `ci` passes, golden in reference mode against the merge-base (worktree removed afterwards); golden against HEAD itself: 81 cases, 0 failing. `upgrade-sandbox.sh` with `--no-sandbox`, started with the system Node v10 on the PATH: same release, environment kept, 14/14 checks. After the first GitHub run: `render.mjs` 44/44 with the `.venv` (kerchunk) and with the extension's uv environment (no kerchunk); e2e S2 + S8 19/19. After the second: `artefacts/backend-env` built with no extension environment (no `kerchunk`, latest xarray); S2 12/12 with it, and with the `.venv` the precondition message instead of a cascade. The workflow itself has not run on GitHub yet: it needs a push, then the `paranoia` label
- **One folder for everything development scripts write: `artefacts/` (git-ignored); `paranoia.sh` runs every script**: outputs were spread over the repository: `sample-data/` (with the non-regression plots inside), `screenshots/`, `.qa/`, `python/.golden/` and `.vsix` files at the root. They now all go to `artefacts/`: `sample-data/`, `golden/`, `non-regression-plots/v<version>/`, `screenshots/`, `qa/`, `paranoia/<run>/` and `vsix-releases/` (`npm run package`, `publish.sh`). The sample generators write there whatever the current directory. Golden snapshots write the sample folder as `<SAMPLES>/…` (also the relative path cfgrib records), so they no longer depend on its location; existing ones are migrated by that rewrite. Old releases are reproducible: `scripts/release-vsix.sh <version>` rebuilds a release's `.vsix` from its git tag in a temporary worktree, with its own lockfile and vsce (falls back to the Open VSX download); the rebuilt 0.12.1 has the same runtime files as the published one, without the `.pytest_cache/`, `.ruff_cache/` and two stale compiled modules the published one picked up from the working tree. `paranoia.sh` now runs every development script: the sample data is regenerated on each run (`--overwrite --disposable`, 6 s), the non-regression plot gallery is a step (`non-regression`), the architecture diagrams are regenerated with Graphviz and compared with the committed ones, and the migration / upgrade steps rebuild the releases they need (from 0.12.1 on: `PARANOIA_MIGRATION_MIN`). Sample files that tests used but no generator made any more are generated again: `hs-issue-0117.nc`, a seeded synthetic stand-in shaped like the wave-height crop of issue #117 (24 hourly maps, 300 × 250 rotated grid, land as NaN), used by `non_regression_test_plot.py`, and `sample_data_many_groups_light.nc` / `_x5.nc` (28 / 140 groups; generator restored from v0.12.0, with the fixed creation date). The golden case of `broken_file.safe` is dropped (SAFE was removed in 0.13).
  - **Files**: `.gitignore`, `package.json` (`package`), `publish.sh`, `paranoia.sh`, `scripts/paranoia/checks.py`, `scripts/release-vsix.sh` (new), `scripts/upgrade-sandbox.sh`, `scripts/qa/` (`qa_common.py`, `make_fixtures.py`, `make_baseline.sh`, `paths.cjs`, `harness.mjs`, README), `scripts/screenshots/take-screenshots.mjs`, `python/sample_data/` (`main.py`, `waves.py` new, `netcdf_groups.py`), `python/non_regression_test_plot.py`, `python/tools/golden_snapshots.py`, `setup.sh`, `.vscode/tasks.json`, notebooks, `docs/DEVELOPMENT.md` (§ Where outputs go), `CLAUDE.md`, current docs (paths)
  - **Tests**: sample data created from another directory; golden snapshots after the move: same result as before (only the 21 known plot cases differ; the two regenerated inputs re-recorded after checking that only their creation date changed); `release-vsix.sh 0.12.1` compared with the Open VSX package; `./paranoia.sh --full` from an emptied `artefacts/` (sample data and the 0.12.1 package recreated): every step passed or warned as expected except the e2e suite S8, which opens the disposable files, now generated by the sample-data step (`--disposable`); the full run after that fix is still to be done
- **Migration test from any release to any other, played as a user (`upgrade-sandbox.sh`, `paranoia.sh` step `migration`)**: the upgrade sandbox was written for v0.12.1 → v0.13.0. It now takes any pair of releases and works out from what is on disk whether the environment must be **rebuilt** (no state file, a lower `ENVIRONMENT_REVISION`, other requirements) or **kept** (same revision and requirements, or a downgrade), by the rule of `getUpdateReason`, and checks it: rebuild → old environment deleted (a file left in it is gone), new one at the new revision, no backup folder; keep → environment and state file untouched, nothing rebuilt. In both cases it checks what the user gets: the viewer shows the data file (`load complete`), with the extension's own environment; every requirement and constraint of the new release is installed; the user's `settings.json` (own environment, plot style, bands, size limit, and `globalTimeControls`, removed in 0.13) is unchanged. `--bump-new` raises the revision of the new release by one, as the next release that needs a rebuild would; `--expect rebuild|keep` pins the outcome. The new `migration` step of `paranoia.sh --full` runs it from the last patch of every older minor release (0.5.0 … 0.12.1, `PARANOIA_MIGRATION_FROM` to choose), then release → same release (must keep) and release → same release with the revision raised (must rebuild): a release that forgets to bump the counter, or bumps it without effect, fails. The `upgrade` step keeps the failure modes (`offline`, `interrupted`). An old release that cannot create its environment on the machine is reported as not tested (exit code 3), not as a failure.
  - **Files**: `scripts/upgrade-sandbox.sh`, `paranoia.sh`, `docs/v0.13/UPGRADE_TEST_PLAN.md`, `docs/DEVELOPMENT.md`, `docs/v0.13/GETTING_STARTED.md`
  - **Tests**: `./paranoia.sh --only package,sample-data,migration` (10 migrations); `upgrade-sandbox.sh` by hand for v0.12.1 → 0.13.0 (rebuild), 0.13.0 → 0.13.0 (keep), 0.13.0 → 0.13.0 with the revision raised (rebuild); a package that never rebuilds, on purpose, fails 3 checks within seconds
- **Findings of the first `paranoia.sh` runs fixed**: `publish.sh` ran `scripts/generate_readme.py` with the system `python3`, which crashes on Python 3.8 (`zip(strict=True)`); it now uses the repository `.venv` (`PYTHON=<path>` to override, `python3` when there is no `.venv`) for the README check and the Python version check. `npm audit fix` updates the lockfile only (undici, markdown-it, qs, serialize-javascript: 9 findings, 5 high; development dependencies, not in the `.vsix`) so the `npm audit` step of the CI passes. `docs/v0.13/OUT_OF_SCOPE.md` and `TO_REMOVE.md` formatted by prettier (tables and emphasis only, no wording change), so `pre-commit --all-files` passes. The commit list of the PR summary rebuilt from `git log` (4 missing commits, duplicated numbers). `scripts/upgrade-sandbox.sh --scenario interrupted` always timed out: `wait_for_log` used `grep -q`, which stops at the first match, so `cat` got SIGPIPE and, with `pipefail`, the line counted as missing; that scenario waits for a line early in the long verbose uv log. `grep` now reads the whole log. The test _only the latest load updates the panel_ (`UIController.test.ts`) timed out now and then: both loads await `fs.stat` before reaching the stubbed processor, the two stats can resolve in either order, and the test then resolved the wrong load and waited forever; the second load now starts once the first one is pending.
  - **Files**: `publish.sh`, `scripts/upgrade-sandbox.sh`, `test/suite/ui/UIController.test.ts`, `package-lock.json`, `docs/v0.13/OUT_OF_SCOPE.md`, `docs/v0.13/TO_REMOVE.md`, `docs/v0.13/PR_SUMMARY_0.13.0.md`
  - **Tests**: `./paranoia.sh --full` (`pre-commit`, `npm-audit`, `npm-test`, e2e suites with the updated lockfile)
- **Findings of the `paranoia.sh` run of 2026-10-31 fixed; every wait has a time limit**: the `interrupted` upgrade scenario counted on a slow install (`UV_NO_CACHE=1`), but uv installed everything in 3 s, VS Code was killed after the rebuild and the check of `python-environment.previous` failed; the scenario now points uv at a local package index that accepts connections and never answers, so the install is still running at the kill on any machine. The next start then waited for a log line that could not come while a VS Code CLI call that never returned blocked the run for 90 min, until Ctrl+C. Every `code` call of the sandbox now has a 60 s limit, `wait_for_log` counts wall-clock time (600 s), each sandbox run is stopped after 900 s, and each paranoia step has a limit (5th field of `STEPS`, about 4x its duration in that run, 5 min at least; `--list` shows them): a watchdog stops the processes of a step that reaches it and the step fails. The eccodes variables of the shell are recorded in `logs/env.log`, and when the backend is the extension's own environment (or `artefacts/backend-env`) the harnesses run it without `ECCODES_DEFINITION_PATH`, as the extension does (see **Fixed**). `npm audit fix` applied the non-breaking updates of the development dependencies (`@vscode/vsce` 3.9.2 with its `glob` / `minimatch`, …); the 17 moderate findings left needed major upgrades (next entry).
  - **Files**: `paranoia.sh` (`watchdog`, `descendants`, `SANDBOX_LIMIT_S`, `as_own_environment`), `scripts/upgrade-sandbox.sh` (`start_silent_index`, `CLI_TIMEOUT_S`), `package-lock.json`, `docs/DEVELOPMENT.md`, `docs/v0.13/UPGRADE_TEST_PLAN.md`
  - **Tests**: `upgrade-sandbox.sh --scenario interrupted` from 0.12.1 (every check passes, 97 s); uv against the silent index still waiting after 15 s; watchdog on a hung pipeline (stopped at its limit, step goes on, no process left) and on a quick step (untouched); `./paranoia.sh --only env,package,vsix,vsix-backend` with the eccodes variables of the shell (PASS, variables in `env.log`); `npm test` 313 passing; `npx vsce ls` 72 files
- **`npm audit` clean: development dependencies on their current major versions**: the 17 moderate findings left by `npm audit fix` came from two advisories, `minimatch` < 11.0.1 (denial of service through glob patterns) and `glob` 9 to 14.0.1 (cancellation ignored), pulled in by eslint 8, `@typescript-eslint` 5, mocha 11, `glob` 10 and `@vscode/vsce` 3. Even the latest eslint, typescript-eslint, mocha and vsce still ask for `minimatch` 10 or `glob` 13, so upgrading alone does not fix them: eslint 10 (flat config `eslint.config.mjs` replaces `.eslintrc.js`, same rules; `no-var-requires`, deprecated, becomes `no-require-imports`; unused catch variables and unused `eslint-disable` comments are still not reported, as before), the `typescript-eslint` package 8 (replaces `@typescript-eslint/parser` and `-plugin` 5), mocha 12, `glob` 14 and `@vscode/vsce` 4, plus `overrides` that force `minimatch` 11 and `glob` 14 on every dependency. Development only: nothing of `node_modules` is in the `.vsix`. Needs Node 22.12+ (mocha 12; `.nvmrc` and the CI use the latest 22).
  - **Files**: `package.json` (`devDependencies`, `overrides`), `package-lock.json`, `eslint.config.mjs` (new), `.eslintrc.js` (removed), `test/suite/ui/webviewScript.test.ts`, `scripts/screenshots/theme-capture-extension/index.js` (directive renamed), `docs/PRE_COMMIT_SETUP.md`
  - **Tests**: `npm audit` 0 vulnerabilities; eslint on `src/` and `test/`: the same 44 warnings, same lines and rules, as eslint 8; `pre-commit run --all-files` clean; `npm test` 313 passing (mocha 12, `glob` 14); e2e suite `s1_open` 74 passing; `npm run package` (vsce 4, `.vscodeignore` through `minimatch` 11): the same 74 entries as the `.vsix` of 2026-10-31, `vsce ls` 72 files
- **`paranoia.sh` keeps the machine awake**: the `--full` run of 2026-11-02 failed one e2e test (_openAsKerchunk + plot_, S9) because the laptop suspended for 4 min 40 s in the middle of a plot. Python and VS Code were frozen; on resume the plot finished, but mocha measures a test with the wall clock and reported its 180 s timeout (the extension's 20 s plot timeout did not fire: Node timers do not count suspended time). The script now runs under `systemd-inhibit --what=idle:sleep` when a logind inhibitor can be taken (desktop Linux), so idle suspend waits for the end of the run; closing the lid still suspends. `logs/env.log` says whether sleep is blocked.
  - **Files**: `paranoia.sh`, `docs/DEVELOPMENT.md`
  - **Tests**: `systemd-inhibit --list` shows the `paranoia.sh` block lock during a run; `logs/env.log` reports it; `./paranoia.sh --only env,package,vsix,qa-fixtures,qa-e2e` (e2e suites pass)
- **Golden snapshots compared with the last release, options it lacks handled**: without local snapshots the `golden` step of `paranoia.sh` recorded them with the merge-base with `main`, whose backend rejects `--netcdf-engine-order` (new in 0.13, passed to every `info` case as the extension does): argparse exited with code 2 and no output, so 54 snapshots were empty and every diff showed the whole new output as additions. The step now records with the last release tag (`--baseline`, `PARANOIA_GOLDEN_REF` to choose; the merge-base moved with `main`). `golden_snapshots.py` reruns a case without the options the reference reports as unknown, with their values, when they are only defaults of the extension (`reference_dropped_arguments` in the snapshot, noted on its `FAIL` line), and records it as not comparable when they are what the case tests (`N/A`, not failing; counted in the summary line).
  - **Files**: `python/tools/golden_snapshots.py` (`Case.own`, `_without`, `run_case`), `paranoia.sh` (`step_golden`), `.github/workflows/paranoia.yml` (step name), `docs/DEVELOPMENT.md`
  - **Tests**: `./paranoia.sh --only golden` against v0.12.1: 50 `info` cases recorded without `--netcdf-engine-order`, 4 `N/A` (`noinherit` ×2, `h5first`, `facet_figsize`), 4 OK, 73 differing with real changes (encoding out of the attributes, `plot_layout`, …); `record` then `check` with the current backend: 81 cases, 0 failing, no marker in the snapshots
- **Plot comparisons with the last release: a Markdown report to look at, the log explained**: the logs of `qa-plot` and `qa-scen` list a tag and two statuses per case, hard to read (`DIFF False`: both versions plot, but the images have different sizes, so pixels cannot be compared), and the images of `qa-scen` were in a folder of 119 PNG files without their context; `qa-plot` saved none. Both now write a Markdown report next to the images (`scripts/qa/backend/plot_report.py`): sections by tag, most worrying first (regressions, drawn differently sorted by the share of differing pixels, other image size, error message changed, fixed, same error, identical), each case with file, variable, options, both statuses with image sizes, full error messages and the old / new images side by side; identical cases are only listed. `diff_plot.py` saves the images of the plots that are not identical (`plots/<file>__<variable>-<hash>.{old,new}.png`, the name cut at 80 characters; identical pairs would weigh ~100 MB in the CI artifact). The warning of the `paranoia.sh` step names the report, and `REPORT.md` links it. `scripts/qa/README.md` § Reading the results explains the log format, statuses and tags. Error messages are kept whole (they were cut at 300 characters, so a message starting with a hostile name of 300 `x` lost its end; now its middle is cut beyond 2000 characters), and the report shows a run of 20 or more times the same character as its start and length (`xxxxxxxx…[300 times 'x']`), in messages and case names. The logs are unchanged (`paranoia.sh` counts their tags).
  - **Files**: `scripts/qa/backend/plot_report.py` (new), `scripts/qa/backend/diff_plot.py`, `scripts/qa/backend/diff_scen.py`, `paranoia.sh` (`plot_tags`, `step_qa_plot`, `step_qa_scen`), `scripts/qa/README.md`, `docs/DEVELOPMENT.md`
  - **Tests**: `./paranoia.sh --only qa-fixtures,qa-baseline,qa-info,qa-plot,qa-scen` against v0.12.1: both reports written, every image link resolves, the same tag counts as the logs
- **Random plot cases no longer fail `qa-plot` / `qa-scen`: `FLAKY?`**: a full run failed `qa-plot` with one regression, `unicode_names.nc :: /xxx…` (a 300-character name), that was luck: netCDF-C reads names longer than 256 bytes with junk bytes (`read_hdf5_obj`, release notes, Known limitations), so v0.12.1 failed 5 times out of 8 and the current backend 3 out of 8 on the same command, and the earlier runs had it `SAME`. A case first tagged `REGRESSION?` or `FIXED?` is now run 4 more times (`settle`, `RETRIES` in `diff_plot.py`, used by `diff_scen.py` too); if any run gives other statuses it is `FLAKY?`, a warning, with its own section in the reports. An issue for netCDF-C is prepared (not part of the repository).
  - **Files**: `scripts/qa/backend/diff_plot.py`, `scripts/qa/backend/diff_scen.py`, `scripts/qa/backend/plot_report.py`, `paranoia.sh` (`plot_tags`), `scripts/qa/README.md`
  - **Tests**: `settle` on stubbed reruns (flaky, real regression, untouched tags); `./paranoia.sh --only qa-fixtures,qa-baseline,qa-info,qa-plot,qa-scen`
- **QA report and fix tracker**: `docs/v0.13/REVIEWS_0.13.0.md` § QA pass (method, findings with proof, the fix of each finding, what was verified).
- **The `.vsix` holds the strict minimum**: `.vscodeignore` was a deny-list with allow-lists inside `src/` and `python/` only, so any new top-level file or folder was packaged by default (the git-ignored `.qa/` of the QA harnesses was, and its dangling-symlink fixture broke `vsce package`). It now excludes everything and names each runtime file: `package.json`, README, LICENSE, the two icons, `out/src/**/*.js`, `out/webview/webview.js`, `src/panel/webview/styles.css` and the Python backend. Source maps are no longer shipped (they point to TypeScript sources that are not packaged), and `vscode:prepublish` deletes `out/` before compiling, so the compiled files of deleted sources cannot ship. 100 → 70 files, 1.09 → 1.05 MB (72 files at release, after later additions to the backend).
  - **Files**: `.vscodeignore`, `package.json` (`vscode:prepublish`), `CLAUDE.md`
  - **Tests**: `npx vsce ls` before / after: only the 30 `.js.map` files removed; a file planted in `out/src/` is not packaged; the unpacked `.vsix` passes the VS Code suites `s1`, `s3`, `s10` (119 tests, backend run from the package)
- **`publish.sh --pre-release`: publish to the pre-release channel of both marketplaces**: v0.13 rebuilds the uv environment of every `useExtensionOwnEnvironment` user at first start, which can only be fully tested on real machines; publishing it first as a pre-release lets the users who chose **Switch to Pre-Release Version** get it before everyone else. The flag packages the `.vsix` with `vsce package --pre-release` (it writes `Microsoft.VisualStudio.Code.PreRelease` into the manifest) as `artefacts/vsix-releases/<name>-<version>-pre-release.vsix`, so it is never confused with a stable package, then publishes that same file to the VS Code Marketplace (`vsce publish --pre-release --packagePath`) and Open VSX (`ovsx publish … --pre-release`). Without the flag nothing changes. It refuses a version with a semver suffix (`0.13.0-rc.1`: both marketplaces reject it), and before publishing it warns that the version number is used up: the stable release that follows needs a higher one (e.g. 0.13.1). The summary suggests `gh release create … --prerelease`.
  - **Files**: `publish.sh`, `docs/PUBLISHING.md`, `docs/v0.13/GETTING_STARTED.md`
  - **Tests**: `bash -n publish.sh`; `./publish.sh --help`; `vsce package --pre-release` (vsce 4.1.0) gives a `.vsix` whose manifest has `Microsoft.VisualStudio.Code.PreRelease = true` (74 entries: the 72 files + manifest + content types); vsce refuses `publish --pre-release` on a package not built that way (`publish.js`), so both flags go together; not published for real
- **Zipped Zarr `*.zarr.zip` opens on click**: like `*.kerchunk.json`, a file named `*.zarr.zip` now opens in the viewer from the Explorer (double click, or Enter), in the **Zarr Data Viewer** editor; it used to need a right click → **Open Scientific Data Viewer**. A bare `.zip` is not claimed, so ordinary archives keep their usual editor: it still opens from the right-click menu, as before (the backend looks inside the archive in both cases). A new `zarr-zip` language (alias **Zarr (ZIP)**) adds `*.zarr.zip` to the file picker of **Open Scientific Data Viewer**. Its language icon does not show in the Explorer with the default icon theme (Seti): the theme maps the `zip` extension, and an icon theme's file-extension mapping takes precedence over a language icon (`*.kerchunk.json` gets the viewer's icon because Seti maps JSON by language id, not by extension). Only a full file icon theme could change it, not worth it; themes without a `zip` mapping show the viewer's icon. The README format table shows one **Zarr (ZIP)** row, `.zarr.zip, .zip` (the generator now merges a `formatTableOverrides` entry into the language row of the same name instead of skipping it).
  - **Files**: `package.json` (`zarrEditor` selector `*.zarr.zip`, `zarr-zip` language, `onLanguage:zarr-zip`), `src/extension.ts` (open dialog filter), `scripts/generate_readme.py`, `docs/documentation.json`, `README.md` (regenerated)
  - **Tests**: `test/suite/extension.test.ts` (Zarr editor handles `*.zarr.zip`, not `*.zip`); `python/tests/test_supported_extensions.py` (`*.zarr.zip` maps to the backend's `.zarr`); `scripts/qa/e2e/suite/s1_open.test.cjs`: in a real VS Code, `vscode.open` picks `zarrEditor` for `*.zarr.zip`, `kerchunkEditor` for `*.kerchunk.json` / `*.ref.json`, and no viewer for a bare `.zip` or a plain `.json`; the new archives open with `openWith` and **Open Scientific Data Viewer**
- **Kerchunk install link on the error page**: the troubleshooting list of the error page offers **Install kerchunk** next to the other formats' packages (Kerchunk is not in the extension's uv environment). The Zarr item says it covers `.zarr.zip` and `.zip`.
  - **Files**: `src/panel/webview/errors.ts`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (the link posts `installPackages` with `['kerchunk']`; `.zarr.zip` is in the supported formats list)
- **Kerchunk and zipped Zarr sample data to try**: `python python/create_sample_data.py` now also writes, in `artefacts/sample-data/`:
  - `kerchunk/`: three daily NetCDF4 files `sst_2024-01-0{1,2,3}.nc` (4 × 6-hourly global SST fields each) and references to them: `sst_2024-01-01.kerchunk.json` (one file), `sst_3days.kerchunk.json` (the three files combined along `time` with `MultiZarrToZarr`: one virtual dataset of 12 time steps that reads three files), the same as `sst_3days.ref.json` (other double-click name) and `sst_3days_refs.json` (plain `.json`: opens only with **Open as Kerchunk / virtual Zarr**), and `sst_2024-01-01_inline.kerchunk.json` (every chunk inlined in the JSON: opens without the NetCDF files). Targets are relative paths, so the folder can be moved. Every file has the same time units, otherwise the combined time axis would collapse to 4 steps. Skipped when `kerchunk` is not installed.
  - `sample_zarr_v3.zip`: the same archive as `sample_zarr_v3.zarr.zip` (Zarr v3 under a prefix), with a bare `.zip` name; `sample_zarr_v2_root.zarr.zip` and `sample_zarr_v2_root.zip`: a Zarr v2 store at the root of the archive (2-D `wind_speed` map).
  - The ZIP writing is shared by the archives (`_zip_store`); `sample_zarr_v3.zarr.zip` is byte-identical to before (golden snapshots unchanged).
  - **Files**: `python/sample_data/kerchunk.py` (`create_sample_kerchunk_collection`), `python/sample_data/zarr.py` (`create_sample_zarr_v3_zip_archive_plain_zip`, `create_sample_zarr_v2_zip_archives`), `python/sample_data/main.py`
  - **Tests**: each new file opened and plotted through the backend CLI (`sst_3days.ref.json` at time step 11 reads the third file; the inline reference still plots once copied alone to another folder); `scripts/qa/e2e/suite/s1_open.test.cjs` and `s2_kerchunk.test.cjs` open them in a real VS Code, and plot `sst_3days_refs.json` (**Open as Kerchunk**) at time step 11 (S1 + S2: 102 passing)

### Changed

- **Release procedure (`publish.sh`)**: publishes from `main` with a clean tree; nothing is committed, tagged or pushed before `npm ci`, lint, compile and tests pass; the tag `v<version>` is created and pushed after packaging, then the same `.vsix` goes to both marketplaces (`vsce publish --packagePath`, was a second build); `ELECTRON_RUN_AS_NODE` unset before `npm test`; vsce 4 required and the Marketplace token checked (`vsce verify-pat`). The CHANGELOG heading stays `UNRELEASED` until `publish.sh` writes the day of publishing, with the links to that section, the README and the PR summary commit list, in one commit. `paranoia.sh` warns about commits missing from the PR summary commit list (each commit now adds its own subject) and about a CHANGELOG date other than today. `docs/PUBLISHING.md` rewritten around `publish.sh`, with the retirement of global Azure DevOps PATs (1 December 2026 in the VS Code docs, 27 January 2027 in the Azure DevOps blog) and its sources.
  - **Files**: `publish.sh`, `scripts/paranoia/checks.py`, `docs/PUBLISHING.md`, `CLAUDE.md`, `docs/v0.13/GETTING_STARTED.md`, `docs/v0.13/UPGRADE_TEST_PLAN.md`, `docs/RELEASE_NOTES_0.13.0.md`, `docs/v0.13/PHASES.md`, `README.md`
  - **Tests**: `./publish.sh --dry-run --skip-tests`; `scripts/paranoia/checks.py release 0.13.0 --base main`; release-date step in a throw-away clone; `./paranoia.sh --full` on 2026-11-13 (commit _fix(publish): tag after build and tests…_): `npm test` 348 passing, pytest 235 passed, e2e suites, walkthrough W1–W5, migration and failed / interrupted rebuilds from v0.12.1 passing, `.vsix` 80 files; differences from v0.12.1 (golden, info, plots, scenarios) as in the previous runs, plus the new `sample_climate.nc`; one failure, pre-commit, caused by a file edited during the run (fixed by the next commit)
- **Environment creation progress**: creating the extension environment (**Manage Extension Virtual Environment** → Create, or the walkthrough) shows a progress notification; it can take a few minutes.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManagerUI.ts`
- **Walkthrough docs**: README _Getting Started Walkthrough_ section and feature (from `docs/documentation.json`), commands table; `docs/DEVELOPMENT.md` (regenerating the bundled sample, manual checklist); `CLAUDE.md` (`src/onboarding/`, `.vsix` allow-list, `vsce ls` 79 files); architecture diagrams place `src/onboarding/`.
  - **Files**: `docs/documentation.json`, `README.md`, `docs/DEVELOPMENT.md`, `CLAUDE.md`, `scripts/architecture/graphs.py`, `scripts/architecture/content.py`, `docs/architecture/`
- **Marketplace listing**: the extension is easier to find and its page shows the current viewer. **Display name** `Scientific Data Viewer – NetCDF, Zarr, HDF5, GRIB, GeoTIFF` (the Marketplace search weighs the display name most; a search for "netcdf" ranked the extension about 10th, behind older viewers with "NetCDF" in their name). **Description** starts with what the extension does instead of "A VSCode extension for…". **Keywords** from 12 to the maximum of 30 (formats: `nc`, `netcdf4`, `h5`, `grib2`, `cog`, `jpeg2000`, `cdf`, `kerchunk`, `datatree`; domains: `climate`, `weather`, `earth-observation`, `remote-sensing`, `oceanography`, `meteorology`, `copernicus`, `era5`, `cmip`; no Sentinel / EOPF keyword while they are not supported). **Category** "Other" removed. **`galleryBanner`** added. **README**: short title `Scientific Data Viewer for VS Code` (`header.title` in `documentation.json`, the generator no longer uses the long display name), new tagline, a full-width **hero image** (faceted temperature plot, `header.hero`), and the five **v0.3.0 screenshots** replaced by four v0.13 crops of `npm run screenshots` (gallery thumbnails 400 px instead of 200 px). The UI keeps the short name: the output channel, the viewer title and outline, the status bar, error messages and the healthcheck use the new constant **`PRODUCT_NAME`** (`getDisplayName()` renamed **`getProductName()`**) instead of `package.json` `displayName`. The extension id (`eschalk0.scientific-data-viewer`) does not change, so installs and settings are kept.
  - **Files**: `package.json`, `src/common/vscodeutils.ts`, `src/extension.ts`, `src/StatusBarItem.ts`, `src/common/Logger.ts`, `src/common/ErrorBoundary.ts`, `src/common/HealthcheckManager.ts`, `src/panel/HTMLGenerator.ts`, `src/outline/HeaderExtractor.ts`, `scripts/generate_readme.py` (`header.title`, `header.hero`, per-item `width`), `docs/documentation.json`, `README.md` (regenerated), `media/screenshots/v0.13-*.png` (new), `media/screenshots/*-0.3.0.png` (removed), `docs/SCREENSHOTS.md`
  - **Tests**: `test/suite/extension.test.ts` (`displayName` starts with `PRODUCT_NAME`; at most 30 keywords)

- **New icon**: three tapered comets turning around a core, in one colour, `#21918C` (the middle of the viridis colormap). The old Marketplace icon (glowing cyan-to-violet ring, corner boxes, bar charts, dots) blurred into a dark square at the sizes VS Code shows it (16–48 px) and did not match the file icons (a teal glyph of another design). The new design is the same in the three places it appears: the **Marketplace / Extensions view icon** (`media/icon.png`, 512 px, transparent background; was 750 px on a dark square), its source (`media/icon.svg`), the **editor tab icon** of the viewer (custom editors and panel: `media/icon_viridis_bold_monochromatic.svg`, same motif with heavier strokes so it stays readable at 16 px), and the **file explorer icon** of every supported format (new `media/icon_file_explorer.svg`: the tab icon moved right, so it stays clear of the explorer's indent guide line: VS Code draws file icons close to that line, and the centred motif seemed to stick to it; its 2 px margin on each side at 16 px becomes 4 px on the left and 0 on the right). One colour on a transparent background reads on light and dark themes (contrast about 3.9:1 on white, 3.8:1 on the dark gallery banner). The existing file names are kept (`src/extension.ts` and the custom editors unchanged); the languages point to the new explorer icon, which `.vscodeignore` ships (`npx vsce ls`: 79 → 80 files). The paranoia package check missed icons written `./media/…` in `package.json` (all of them): it now checks that they are packaged. The SVGs state the geometry (head radius, tail angle, taper) in a comment, so the icon can be redrawn.
  - **Files**: `media/icon.png`, `media/icon.svg`, `media/icon_viridis_bold_monochromatic.svg`, `media/icon_file_explorer.svg` (new), `package.json` (language icons), `.vscodeignore`, `scripts/paranoia/checks.py`, `CLAUDE.md` (three icons, 80 files)
  - **Tests**: `test/suite/extension.test.ts` (the Marketplace icon is a square PNG of at least 128 px; every language and custom editor icon exists, is an SVG and uses `#21918C` only); `scripts/paranoia/checks.py vsix` (80 files, nothing missing); manual test plan T40

- **Plots keep the automatic layout when one control is set**: the automatic plot was all or nothing. Setting any dimension slice or layout control (row, col, col_wrap, x, y, hue, size, aspect) switched to a "user layout" built from the user's values only, so slicing `lat` of `root_data(time, lat, lon)` in `sample_data_multiple_groups.nc` gave a histogram instead of one map per time step. Now `resolve_layout` keeps every role the user set and fills the others from the free dimensions (hue → lines, two dimensions or more → image, one → line; empty axes take the last free dimensions; the rest become col, or row and col; col_wrap and figure size get defaults). Dimension slices and the time range only select data. Size-1 dimensions not chosen are taken at index 0. User choices that cannot be used (absent dimension, same dimension in two roles, col_wrap without column facets, too many dimensions) are dropped with a note instead of silently. With no control set, plots are unchanged. Each choice is reported as `user` or `auto` in the new `plot_layout` field of the plot result; `applied_isel_kwargs` reports slices as `5:15`; the `createPlot` request answers `{plotData, layout, appliedSlices}`. Images of a user layout use `imshow` like the automatic ones (`pcolormesh` for non-dimension coordinate axes).
  - **Files**: `python/sdv_backend/plotting/layout.py` (new: `resolve_layout`, `PlotLayout`), `python/sdv_backend/plotting/draw.py` (one call per kind), `python/sdv_backend/plotting/kwargs.py` (`PlotKwargsBundle.for_kind`; `draws_color_mesh` removed), `python/sdv_backend/plotting/options.py` (`has_user_layout` removed), `python/sdv_backend/plotting/api.py`, `python/sdv_backend/results.py`, `src/shared/plotLayout.ts` (new), `src/types.ts`, `src/panel/communication/MessageTypes.ts`, `src/panel/UIController.ts`, `src/panel/webview/bus.ts`, `scripts/qa/` (harness and e2e read the new response)
  - **Tests**: `python/tests/test_plot_layout.py` (new), `python/tests/test_plot_drawing.py`, `python/tests/test_col_wrap.py`, `test/suite/ui/UIController.test.ts`, `test/suite/communication/MessageBus.test.ts`; sampled sweep of 1,750 option combinations over 7 shapes
- **Changed plot controls are outlined, and each plot shows its layout**: a time-range, dimension-slice or plot-parameter field that differs from its default is outlined, with a dot after its name (a group checkbox showing the dash and time bounds prefilled with the full range count as defaults); Reset clears the outlines and exported HTML keeps them. Under each plot, a line shows the plot kind, then every slice and role with its value: the items set by the user are outlined the same way, the others were chosen automatically; notes list the choices that could not be used. The plot parameters hint says empty fields are chosen automatically.
  - **Files**: `src/panel/webview/changedFields.ts` (new), `src/panel/webview/render/plotLayout.ts` (new), `src/panel/webview/plotActions.ts`, `src/panel/webview/timeControls.ts` (`data-baseline` of prefilled bounds), `src/panel/webview/main.ts`, `src/panel/webview/render/dataInfo.ts`, `src/panel/webview/render/variables.ts`, `src/panel/webview/styles.css`, `src/panel/HTMLGenerator.ts`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (outlines set, cleared, Reset, group checkbox, prefilled time range; layout line with user and automatic items, escaped notes, cleared by Reset); `node scripts/qa/webview/run-all.mjs` passes
- **How a plot is made (`docs/PLOTTING.md`, new)**: explains the whole plotting mechanism: what the webview sends, the changed outline, the backend layout decision step by step with examples, the xarray call and style options per plot kind, the result JSON, known limitations. Two new generated diagrams: _Plot parameters, from the controls to the request_ and _Plot layout decision in the backend_.
  - **Files**: `docs/PLOTTING.md`, `scripts/architecture/graphs.py` (`plot_parameters_dot`, `plot_layout_dot`), `scripts/architecture/content.py`, `scripts/architecture/generate.py`, `scripts/architecture/figures.py`, `docs/architecture/` (generated), `docs/documentation.json` and generated `README.md`, `docs/DEVELOPMENT.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `CLAUDE.md`

- **DataTree flattening documentation**: README / exploring-data prose now describes **`DataTree.to_dataset(inherit='all_coords')`** instead of bare **`to_dict()`** for per-group views.
  - **Files**: `docs/documentation.json`, generated `README.md`
- **Supported formats table**: Adds **Kerchunk** row (`*.kerchunk.json`, `*.ref.json`); GeoTIFF row unchanged (COG is a runtime label).
  - **Files**: `package.json`, `docs/documentation.json`, `README.md`

- **Python backend split into the `sdv_backend` package**: the 3,700-line `python/get_data_info.py` becomes `python/sdv_backend/` (`cli`, `results`, `serialization`, `environment/`, `formats/`, `opening`, `info/`, `plotting/`), with one-way imports `cli → info/plotting → opening → formats → environment`. Code was moved verbatim, then `create_plot` (~540 → ~110 lines) and `get_file_info` were decomposed; they take `PlotOptions` / `InfoOptions` dataclasses. `OpenedData` (in `opening.py`) wraps the DataTree / dict-of-Datasets duality for both modes. `python/get_data_info.py` remains a thin entry point, so the TypeScript side is unchanged; `python -m sdv_backend` also works. Golden snapshots were identical before and after.
  - **Files**: `python/sdv_backend/**`, `python/get_data_info.py`, `python/non_regression_test_plot.py`, `docs/DEVELOPMENT.md`, `CLAUDE.md`
- **Python tests moved** to `python/tests/` with `python/pyproject.toml` (package metadata, pytest config); run `pytest python/tests`.
  - **Files**: `python/tests/**`, `python/pyproject.toml`, `setup.sh`
- **Sample generators split into the `sample_data` package**: the 6,000-line `python/create_sample_data.py` becomes one module per format family under `python/sample_data/`; `main.py` is table-driven and a failing generator no longer stops the others. Generation is reproducible (numpy seeded per generator, fixed creation timestamps and ZIP entry dates). The package is now linted by ruff.
  - **Files**: `python/sample_data/**`, `python/create_sample_data.py`, `.pre-commit-config.yaml`, `python/tests/test_compound_dtype_sample.py`
- **GitHub issue templates: every field optional**: bug report, feature request and question forms no longer require any field or checkbox, and their intros say so, so that filing an issue does not feel like paperwork.
  - **Files**: `.github/ISSUE_TEMPLATE/bug_report.yml`, `.github/ISSUE_TEMPLATE/feature_request.yml`, `.github/ISSUE_TEMPLATE/question.yml`
- **VSIX contents**: nested `__pycache__`, `python/tests/`, `python/tools/`, `python/.golden/` and pytest caches are excluded.
  - **Files**: `.vscodeignore`
- **Webview channel simplified (code review)**: `MessageBus` is now a ~100-line host-side channel (`handle(command, fn)` for webview requests, `emit(event, payload)` for events) typed by one `Requests` and one `Events` map in `MessageTypes.ts`. The unused host→webview request path, event listeners, convenience methods, 17 unused payload interfaces and the `getDataInfo` / `getCurrentFilePath` / `updateHeaders` handlers are gone, as are the `uiStateChanged` / `pythonEnvironmentChanged` events. The Redux-like `StateManager` (undo history, validation, 7 never-dispatched actions) is replaced by three fields on `UIController`; a file load now posts one `dataLoaded` message instead of ~9 full-state broadcasts (each carrying the HTML representations). Load errors take one path (ErrorBoundary → `error` event) and keep the backend's suggestion and error type.
  - **Files**: `src/panel/communication/MessageBus.ts`, `src/panel/communication/MessageTypes.ts`, `src/panel/UIController.ts`, `src/panel/state/AppState.ts` (deleted), `src/DataViewerPanel.ts`
  - **Tests**: `test/suite/communication/MessageBus.test.ts`, `test/suite/ui/UIController.test.ts` (rewritten to drive the controller through the channel); `test/suite/state/AppState.test.ts` and 10 placeholder `assert.ok(true)` tests in `dataViewerPanel.test.ts` removed
- **Plot options passed as one object**: the 24 positional plot parameters (webview → `UIController` → `DataProcessor`) are one `PlotOptions` object; CLI arguments are built by `buildCreatePlotCliArgs` (mirrors `buildGetDataInfoCliArgs`). `DataProcessor` is no longer a singleton: `extension.ts` creates it and hands it to `DataViewerPanel` / `UIController`. `getDataInfo` now rejects on subprocess failure (with the real message) instead of returning `null`, and has a 5-minute timeout.
  - **Files**: `src/types.ts`, `src/python/DataProcessor.ts`, `src/panel/UIController.ts`, `src/DataViewerPanel.ts`, `src/extension.ts`
  - **Tests**: `test/suite/dataProcessor.test.ts` (`buildCreatePlotCliArgs`), `test/suite/integration.test.ts`, `test/suite/datetimeEdgeCases.test.ts`
- **Webview rewritten as TypeScript modules**: the 4,000-line `webview-script.js` is split into `src/panel/webview/` (`main`, `bus`, `state`, `util`, `plotParams`, `timeControls`, `plotActions`, `export`, `errors`, `render/*`) with its own `tsconfig.json` (DOM, strict), bundled by **esbuild** into `out/webview/webview.js` (`npm run compile` / `watch`; new `npm run typecheck`). One `PLOT_PARAMETERS` table drives render / read / reset / merge for both global and group plot controls (~600 duplicated lines removed); one `resolvePlotOptions` serves single and "Plot All"; the `globalTimeControlsState` DOM mirror is gone. The supported-extensions list in error pages is generated from `package.json` (now includes Kerchunk). `CSSGenerator` / `JavaScriptGenerator` merged into `WebviewAssets`. `joinId` shared with the outline through `src/shared/ids.ts`.
  - **Files**: `src/panel/webview/**`, `scripts/build-webview.mjs`, `src/panel/WebviewAssets.ts`, `src/panel/HTMLGenerator.ts`, `src/shared/ids.ts`, `src/outline/HeaderExtractor.ts`, `package.json` (esbuild devDependency), `tsconfig.json`, `tsconfig.pre-commit.json`, `.pre-commit-config.yaml`, `.vscodeignore`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (real bundle in jsdom), `test/suite/ui/WebviewAssets.test.ts`, `test/suite/ui/webviewExport.test.ts`
- **Group plot overrides apply field by field**: an empty group field or a group checkbox left at its default now falls back to the global value; previously any non-default group setting made all group checkboxes win. Group dimension slices still replace the global ones when set.
  - **Files**: `src/panel/webview/plotParams.ts`, `src/panel/webview/plotActions.ts`
- **Subprocesses without a shell**: every `uv` / Python spawn goes through `src/common/runProcess.ts` (no shell, timeout and abort with SIGTERM → SIGKILL), replacing ~9 copy-pasted wrappers; `quoteIfNeeded` is gone.
  - **Files**: `src/common/runProcess.ts`, `src/python/PythonManager.ts`, `src/python/ExtensionVirtualEnvironmentManager.ts`
  - **Tests**: `test/suite/common/runProcess.test.ts`
- **Healthcheck simplified** (1,184 → ~700 lines, plain functions instead of a singleton): one Python package check feeds both Dependencies and Supported Formats; package lists derive from `ALL_REQUIREMENTS`; uv detection reuses the environment manager. The always-passing **Logging System** section and the duplicate **Performance** section are removed.
  - **Files**: `src/common/HealthcheckManager.ts`, `src/extension.ts`
  - **Tests**: `test/suite/common/HealthcheckManager.test.ts`
- **Python plot drawing as plain functions**: the strategy classes, registries and dispatcher (`plotting/strategies/`, `dispatcher.py`, ~580 lines) are replaced by `plotting/draw.py`; identical `*_imshow_merged_kw` helpers collapsed into `imshow_kwargs()`; engine tables in `opening.py` / `engines.py` simplified; ZIP member listing cached (one open per run instead of three). Plot PNGs are byte-identical (non-regression gallery).
  - **Files**: `python/sdv_backend/plotting/draw.py`, `python/sdv_backend/plotting/kwargs.py`, `python/sdv_backend/plotting/api.py`, `python/sdv_backend/opening.py`, `python/sdv_backend/environment/engines.py`, `python/sdv_backend/formats/zarr.py`
  - **Tests**: `python/tests/test_plot_drawing.py`, `python/tests/test_opening.py`
- **Numeric attributes are JSON numbers**: numpy scalars and arrays in attributes (e.g. `_FillValue`, `valid_range`, `flag_values`) are now sent as numbers / arrays instead of strings such as `"[0. 2.]"`; `inf` / `nan` stay text.
  - **Files**: `python/sdv_backend/serialization.py`
  - **Tests**: `python/tests/test_serialization.py`
- **Datetime variables detected by dtype only**: the time selector lists `datetime64` and cftime variables; the name heuristic (`t`, `time`, `date`… with any `units`) is gone, so e.g. ERA5/GRIB temperature `t` (K) no longer appears with nonsense ranges.
  - **Files**: `python/sdv_backend/info/variables.py`, `python/sdv_backend/info/extract.py`
  - **Tests**: `python/tests/test_datetime_edge_cases.py`
- **Developer docs**: `docs/TECHNICAL_ARCHITECTURE.md` rewritten to describe the actual architecture (it described components that never existed); `docs/DEVELOPMENT.md`, `CLAUDE.md` updated; code review tracking list in `docs/v0.13/REVIEWS_0.13.0.md` § Code review.
- **Dependencies**: unused runtime dependency `axios` removed; `jsdom` (tests only) moved to `devDependencies`; build scripts excluded from the VSIX.
  - **Files**: `package.json`, `package-lock.json`, `.vscodeignore`
- **Modernised viewer styling**: the stylesheet is rewritten to look like current VS Code (Settings editor, sidebar panes) instead of a plain web page. Rounded cards for variables, plot panels and code blocks; wider gutters and a centred 960 px column; a sticky header toolbar with icon buttons (SVG line icons in the theme's icon color, replacing the 🖼️ 📁 📂 🔄 emoji); VS Code-style twisties on every collapsible section; sub-sections (Dimensions, Variables…) as uppercase pane headers; one consistent style for every input, select and checkbox (some plot inputs were white in dark themes); secondary buttons for plot actions; error and plot-error callouts; keybinding-style `<kbd>`; a loading spinner. Colors still come only from the active theme (`--vscode-*` variables; derived surfaces use `color-mix()` with flat fallbacks for VS Code < 1.77, explicit contrast borders in high-contrast themes). Copy buttons read **Copy** / **Copied** instead of `📋 Copy`. Element ids, classes and the outline are unchanged.
  - **Files**: `src/panel/webview/styles.css`, `src/panel/HTMLGenerator.ts`, `src/panel/webview/main.ts`, `src/panel/webview/plotActions.ts`, `src/panel/webview/render/representations.ts`, `docs/documentation.json`, generated `README.md`
  - **Tests**: existing suite (290 passing); visual check of dark, light, narrow, scrolled, plot and error states in headless Chromium
- **Line icons instead of emoji everywhere in the viewer**: ⚠️ Plot All, 🛑 Cancel All, 🎮 install / settings / logs links, 🔗 external links (now an external-link mark after the text), ❌ Error, 💡 troubleshooting and 🌐 Browser Mode use the same inline SVG line icons as the toolbar, drawn in the text color of their container. The icon set moves to `src/shared/icons.ts`, shared by `HTMLGenerator` and the webview bundle. The error page rules are scoped to `#error`: they also matched plot errors (class `error`) and added a 16 px margin under them.
  - **Files**: `src/shared/icons.ts`, `src/panel/HTMLGenerator.ts`, `src/panel/webview/errors.ts`, `src/panel/webview/plotActions.ts`, `src/panel/webview/main.ts`, `src/panel/webview/styles.css`
  - **Tests**: existing suite (290 passing); every theme checked with `npm run screenshots`

- **Xarray encoding in its own section; variable cards with collapsible sections**: the xarray encoding no longer shows up among the attributes as `__xarray_encoding.*` entries. Groups, coordinates and variables get an **Xarray Encoding** section, collapsed by default, with the plain keys (`dtype`, `_FillValue`, `chunks`, `zlib`, `compressors`…). A variable is now one card made of its summary row (name, dims, dtype, shape, size) and up to three sections: **Attributes** (open by default), **Xarray Encoding** (collapsed) and, for data variables, **Plot** (open). Each section has a pane-style header with an entry count and collapses on its own; clicking the summary row shows or hides the whole card (the Plot section included, which used to stay visible), and each section keeps its own state when the card is opened again. Cards start collapsed, so a group reads as a one-line-per-variable list. Creating a plot (one variable or **Plot All**) opens the card and its Plot section so the result is seen; groups keep the state the user chose. Group sections (Dimensions, Coordinates, Variables, Attributes, Xarray Encoding) show their entry count as a badge. Empty sections are not shown for variables. The Outline lists **Xarray Encoding (n)** under groups, coordinates and variables, with the webview's ids. Backend JSON: `VariableInfo` / `CoordinateInfo` get `encoding`, `FileInfoResult` gets `encoding_flattened`; `attributes` / `attributes_flattened` now hold only the attributes. The duplicated `__xarray_encoding.filters.*` entries are gone (the same keys are in the encoding). The setting `showXarrayEncodingAttributes` keeps its name and now shows or hides the encoding sections.
  - **Files**: `python/sdv_backend/info/encoding.py` (`collect_attributes`, `collect_encoding`), `python/sdv_backend/info/variables.py`, `python/sdv_backend/info/extract.py`, `python/sdv_backend/results.py`, `python/sdv_backend/info/options.py`, `python/sdv_backend/cli.py`, `src/panel/webview/render/variables.ts`, `src/panel/webview/render/dataInfo.ts`, `src/panel/webview/plotActions.ts`, `src/panel/webview/styles.css`, `src/outline/HeaderExtractor.ts`, `src/types.ts`, `package.json` (setting description), `docs/documentation.json`, `README.md`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (card sections and default states, encoding ids, group encoding section, plot opens the card), `test/suite/outline/HeaderExtractor.test.ts` (encoding headers and ids), `python/tests/test_display_feature_flags.py`, `python/tests/test_zarr_store_detection.py`, `python/tests/test_netcdf_datatree_quality.py` (compression keys with netcdf4 and h5netcdf), `python/tests/test_compound_dtype_sample.py`; checked with `npm run screenshots`

- **Groups as cards, like the variables**: each group is one bordered card instead of a title followed by detached sections. Its header row (group name, then "3 dimensions · 3 coordinates · 3 variables") stays pinned under the toolbar while scrolling the group, tinted but opaque, with a divider under it; below it, **Group Plot Controls**, **Dimensions**, **Coordinates**, **Variables**, **Attributes** and **Xarray Encoding** are sections separated by hairlines, with the same pane headers, hover and indentation as the sections of a variable card. Inside the card, the dimensions and the group plot control panels lose their own box (no box in a box). The counts in the header tell what a collapsed group holds. Section ids are unchanged (now on the section `<details>`), so the outline and plotting work as before. `overflow: clip` rounds the card without breaking the sticky header.
  - **Files**: `src/panel/webview/render/dataInfo.ts` (`renderGroupSection`), `src/panel/webview/styles.css`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (group card header counts, section order, ids and default states); checked with `npm run screenshots` (dark, light, 420 px) and a one-off scrolled capture (sticky header)

- **Plot controls laid out as aligned fields**: the Global and Group Plot Controls were a flow of `label: input` pairs of different widths, headings in three styles, checkboxes after their label and a box per panel. Now every block (**Time range**, **Dimension slices** `isel`, **Plot parameters** `plot`) has the same heading, a one-line hint and its own **Reset** button, and blocks are divided by hairlines. Each parameter is a field (xarray name in the editor font, a short hint, the control below it at full width) in a grid whose columns line up across blocks. Plot parameters are sorted in four fieldsets: **Facets** (row, col, col_wrap), **Axes** (x, y, hue, xincrease, yincrease), **Color** (vmin, vmax, cmap, robust, add_colorbar), **Figure** (size, aspect, bins, add_legend). The global controls are one card; in a group card, the controls draw no box of their own. **Reset** next to Dimension slices now clears only the slices (it used to clear the plot parameters too); the new **Reset** next to Plot parameters clears them. Placeholders say `auto` for vmin / vmax. Element ids, `data-param` / `data-time` attributes and the plot request are unchanged. The `row` / `width` fields of the plot-parameter table become `group` / `hint`.
  - **Files**: `src/panel/webview/plotParams.ts` (`PLOT_PARAMETERS`, `renderPlotParameters`, `renderDimensionSliceInputs`), `src/panel/webview/render/dataInfo.ts`, `src/panel/HTMLGenerator.ts`, `src/panel/webview/main.ts` (`clear-plot-controls` resets its block), `src/panel/webview/styles.css`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (each Reset clears its own block); checked with screenshots of the plot controls (dark, light, 420 px)

- **Group checkboxes can override the global ones both ways**: a group checkbox (xincrease, yincrease, robust, add_colorbar, add_legend) starts at "use the global value", shown as a dash (indeterminate). Clicking it gives the group its own value; **Reset** goes back to the global value. Before, a group checkbox left at its default always deferred to the global one, so a group could not turn add_colorbar back on when it was off globally, while the box showed it checked. The state survives the HTML export (`data-inherit`). The group hint now says that checkboxes showing a dash use the global values.
  - **Files**: `src/panel/webview/plotParams.ts` (`setInherited`, `showInheritedCheckboxes`, `handleInheritedCheckboxChange`, `mergePlotControls`), `src/panel/webview/render/dataInfo.ts`, `src/panel/webview/main.ts`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (global value until clicked, override, back to global after Reset; kept by the export); `scripts/qa/webview/controls.mjs`
- **Numbers typed wrong in the plot parameters are reported**: `vmin = 1,5`, `size = -3` or `bins = 0` used to be dropped silently and the plot made without them. The field is now outlined in red as you type (with the reason in its tooltip, e.g. "use a dot as decimal separator"), and **Create Plot** shows "Invalid plot parameters, nothing was plotted" with each field instead of plotting. A wrong global value only counts when the group does not override it.
  - **Files**: `src/panel/webview/plotParams.ts` (`validatePlotParameterInput`, `invalidPlotParameters`), `src/panel/webview/plotActions.ts` (`invalidPlotOptions`), `src/panel/webview/main.ts`, `src/panel/webview/styles.css`
  - **Tests**: `test/suite/ui/webviewScript.test.ts`; `scripts/qa/webview/controls.mjs`
- **Numeric array attributes read like numpy**: `[0.1, nan, inf]` and `[0, 2]` instead of the JSON text `[0.1,"nan","inf"]` / `[0,2]` (attributes and Xarray Encoding).
  - **Files**: `src/panel/webview/util.ts` (`attributeValueStrings`)
  - **Tests**: `test/suite/ui/webviewScript.test.ts`
- **`maxFileSize` of 0 or less means no limit**, instead of refusing every file ("Maximum allowed: 0MB"); the schema now rejects it (`exclusiveMinimum: 0`). The limit is documented as applying to files only: a Zarr directory is not size-checked (its reported size was that of the directory entry, so the check was meaningless).
  - **Files**: `src/common/config.ts` (`getMaxSize`), `src/panel/UIController.ts`, `package.json`, `README.md` (regenerated)
  - **Tests**: `test/suite/config.test.ts`, `test/suite/ui/UIController.test.ts`

- **GitHub Actions on Node.js 24**: the runs showed _"Node.js 20 is deprecated. The following actions target Node.js 20 but are being forced to run on Node.js 24"_. GitHub runners now run every JavaScript action on Node 24 and will drop Node 20; the action majors in use were built for Node 20. They move to the current majors, which declare `node24`: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/setup-python@v7`, `actions/cache@v6`, `actions/upload-artifact@v7`, `astral-sh/setup-uv@v10.3.3` (an exact version: setup-uv publishes no major tag since v8.0.0, and the first run failed with _"unable to find version `v10`"_; none of their breaking changes touches the inputs used here). `pr-validation.yml` no longer uses `pre-commit/action@v3.0.1`, whose latest release still calls `actions/cache@v4`: it caches `~/.cache/pre-commit` with `actions/cache@v6` and runs `pre-commit run --show-diff-on-failure --all-files` itself (pre-commit was already installed by the previous step). The maintainer declined the `actions/cache` bump (pre-commit/action#241, #243, PRs #242, #244: a warning only, the runner uses Node 24 anyway), so the old step stays in the workflow, commented out, to restore once a release uses a Node 24 `actions/cache`.
  - **Files**: `.github/workflows/paranoia.yml`, `.github/workflows/pr-validation.yml`, `docs/GITHUB_ACTIONS_SETUP.md`
  - **Tests**: next CI run (no Node 20 annotation on the summary page)
- **One document for the reviews of the release**: `docs/v0.13/CODE_REVIEW_TODO.md` (fully checked), `QA_REPORT_0.13.0.md` and `QA_FIXES_0.13.0.md` (the same 14 findings, all fixed) are merged into `docs/v0.13/REVIEWS_0.13.0.md`: § Code review, § QA pass (the findings table gains a "Fixed" column, the fix list follows the findings), § Release review. Links in the CHANGELOG, release notes, PR summary, `GETTING_STARTED.md` and `scripts/qa/README.md` point to it.
  - **Files**: `docs/v0.13/REVIEWS_0.13.0.md` (new), the three merged files (deleted), and the files above
- **Upgrade test described once**: the release notes §15 (now manual test plan T15) repeated the by-hand steps of manual test plan B19 (simulated old environment, offline rebuild, Recreate); they now link to B19 and B20. `UPGRADE_TEST_PLAN.md` (automated script, results, support playbook) and the manual test plan (by-hand steps) are the two sources; `GETTING_STARTED.md` § 2 and B20 only link to them.
  - **Files**: `docs/RELEASE_NOTES_0.13.0.md`
- **Release notes for users, test steps in the test plan**: the release notes carried a 530-line technical verification guide (§0–§35) for reviewers next to the user-facing notes. It is now **Part E** of `docs/v0.13/MANUAL_TEST_PLAN_0.13.0.md` (steps T0–T35, same content), so every test step of the release is in one document; the release notes (about 1,090 → 560 lines) link to it. References to "§N" in the PR summary, `GETTING_STARTED.md`, `REVIEWS_0.13.0.md` and the webview QA scenario `render.mjs` now say "T*N*".
  - **Files**: `docs/RELEASE_NOTES_0.13.0.md`, `docs/v0.13/MANUAL_TEST_PLAN_0.13.0.md`, `docs/v0.13/PR_SUMMARY_0.13.0.md`, `docs/v0.13/GETTING_STARTED.md`, `docs/v0.13/REVIEWS_0.13.0.md`, `scripts/qa/webview/render.mjs` (message text)
- **One comparison of the backend with the last release in `paranoia.sh`** (tooling): without local snapshots, the `golden` step checked out the last release in a worktree of its own, while `qa-baseline` checked out the same release again for the QA diffs. `qa-baseline` now runs first and `golden` records its snapshots with that checkout (`PARANOIA_GOLDEN_REF` is gone: `--baseline <ref>` chooses the release for both). The `non-regression` step only drew the issue #117 plot gallery, with no comparison: `diff_scen.py` now imports its cases (`all_cases`, the single source) and compares them with the last release as `i117_*` scenarios, so the step is removed; the gallery script stays for a visual check (`setup.sh`).
  - **Files**: `paranoia.sh` (`step_golden`, step order, `step_non_regression` removed), `scripts/qa/backend/diff_scen.py` (`issue_117_scenarios`), `python/non_regression_test_plot.py` (`all_cases`), `.github/workflows/paranoia.yml`, `docs/DEVELOPMENT.md`, `scripts/qa/README.md`, `docs/RELEASE_NOTES_0.13.0.md`
  - **Tests**: `./paranoia.sh --only qa-baseline,golden` (82 cases recorded with v0.12.1 in the shared checkout, 4 not comparable, worktree removed at the end); `diff_scen.py i117_*` against v0.12.1: 22 cases plot in both versions, 10 identical, 12 drawn at another size (0.13 layout), no regression
- **One headless Chrome module for the scripts** (tooling): the viewer screenshots and the webview QA harness each had their own Chrome finder and DevTools Protocol client. Both now use `scripts/lib/chrome.mjs` (`findChrome`, `Browser`); the QA harness gains the screenshot script's wider search (Chrome / Chromium / Edge on the PATH and in their install folders, macOS and Windows Playwright caches) and its start timeout, and keeps scrollbars (its layout checks measure them).
  - **Files**: `scripts/lib/chrome.mjs` (new), `scripts/screenshots/take-screenshots.mjs`, `scripts/qa/webview/harness.mjs`, `docs/SCREENSHOTS.md`, `scripts/qa/README.md`
  - **Tests**: `node scripts/qa/webview/run-all.mjs` (47 + 30 + 17 checks pass); `take-screenshots.mjs --theme dark-modern --scenario overview`
- **Format list of the backend checked against `package.json`** (planning item TO_REMOVE R5, left open): `SupportedExtensionType` (`python/sdv_backend/types.py`) now says it must match the file name patterns of the custom editors (and why `.kerchunk`, suffix-less Zarr and ZIP are special), and a test fails when they drift apart, as the stale `.safe` format once did.
  - **Files**: `python/sdv_backend/types.py` (comment)
  - **Tests**: `python/tests/test_supported_extensions.py` (new)
- **Release review documented**: release notes § Release review (why, what changed, how it was checked) and upgrade note on the removed `defaultView` setting; manual test plan T36 (the user-visible fixes by hand); PR summary § Release review; the review tracker folded into `REVIEWS_0.13.0.md` § Release review (one document for every review pass); the paranoia step count (27) updated.
  - **Files**: `docs/RELEASE_NOTES_0.13.0.md`, `docs/v0.13/MANUAL_TEST_PLAN_0.13.0.md`, `docs/v0.13/PR_SUMMARY_0.13.0.md`, `docs/v0.13/REVIEWS_0.13.0.md`, `docs/v0.13/GETTING_STARTED.md`, `docs/v0.13/RELEASE_REVIEW_0.13.0.md` (merged, deleted)

### Removed

- **Stale Sentinel-1 SAFE support claims (Phase 0)**: **`.safe`** removed from explorer context menu filters, `package.json` keywords, Python **`SupportedExtensionType`**, sample generator hooks, and webview comments. Historical CHANGELOG entries for v0.5 SAFE removal are unchanged.
  - **Files**: `package.json`, `python/sdv_backend/`, `python/sample_data/`, `test/suite/extension.test.ts`
- **Dead code found in the code review**: `isPlotOperationActive`, `getActiveOperations`, `ATTEMPT_CREATING_EXTENSION_OWN_UV_ENVIRONMENT`, duplicate `DataInfoResult` / `DataInfoError` declarations and fields Python never sends (`format`, `format_info.is_supported`), unused `package-types.ts` types, `HeaderExtractor.extractHeaders` (needed `DOMParser`, absent in the extension host), `ErrorBoundary.wrapSync` / `getErrorCount` / `clearErrorHistory`, `PerformanceTimer.getMarks`, non-existent Python-extension API fallbacks, unreachable UI cases; webview dead handlers and listeners; unused CSS (`.variable-item`, `.dimension-item`, `.variable-row`, `.plot-progress`); Python pre-DataTree branches, `ComplexEncoder` dead branches, unreachable colormap branches, duplicate `XR_OPTIONS`. `h5py` is no longer listed as an xarray engine (it is not one).
  - **Files**: see `docs/v0.13/REVIEWS_0.13.0.md` § Code review, items D1–D9
- **Plot type selector ("Auto (Recommended)")**: the drop-down next to each variable's **Create Plot** button had a single option, `auto`, and the backend rejected any other value, so it is removed end to end: the `<select>` in the webview, the `plotType` field of the plot request, the `plot_type` positional argument of `get_data_info.py plot` (now `plot <file> <variable> [flags]`) and `PlotOptions.plot_type`. Plots are unchanged: xarray still picks the plot from the variable's shape. Plot error messages no longer end with `plot_type='auto'`. The golden snapshot case `plot__histogram` (unsupported plot type) is dropped.
  - **Files**: `src/panel/webview/render/variables.ts`, `src/panel/webview/plotActions.ts`, `src/types.ts`, `src/python/DataProcessor.ts`, `python/sdv_backend/cli.py`, `python/sdv_backend/plotting/options.py`, `python/sdv_backend/plotting/api.py`, `python/tools/golden_snapshots.py`, `python/non_regression_test_plot.py`
  - **Tests**: `test/suite/dataProcessor.test.ts` (argv without plot type), `test/suite/datetimeEdgeCases.test.ts`, `test/suite/integration.test.ts`, `test/suite/ui/webviewScript.test.ts`, `python/tests/test_dimension_slices_and_small_value.py`; 290 TS / 165 Python passing, golden snapshots 82 / 0 failing

- **Time Controls (Global and Group)**: the **Time range** block of the Global and Group Plot Controls (datetime variable, start / end) is removed, with its settings **`scientificDataViewer.globalTimeControls`** and **`scientificDataViewer.groupTimeControls`**. It has been off by default since v0.9, was little tested, and overlaps with **Dimension Slices**, which subset any dimension, time included (`0:24:2`); the plot controls now focus on the generic ones. A label-based selection (`sel`) for every coordinate can come later, once defined. Removing the settings is safe: VS Code does not fail on unknown keys, a value left in `settings.json` is only greyed out as _Unknown Configuration Setting_ and ignored (no `deprecationMessage` kept, since the setting no longer does anything). The Python backend is unchanged: `--datetime-variable` / `--start-datetime` / `--end-datetime` and the `datetime_variables` field of the info JSON stay available from the command line, so the feature can come back without backend work.
  - **Files**: `package.json`, `src/common/config.ts`, `src/panel/HTMLGenerator.ts`, `src/panel/webview/timeControls.ts` (deleted), `src/panel/webview/main.ts`, `src/panel/webview/plotActions.ts`, `src/panel/webview/render/dataInfo.ts`, `src/panel/webview/state.ts`, `src/panel/webview/changedFields.ts` (`data-baseline` gone), `src/panel/webview/styles.css`, `src/types.ts` / `src/python/DataProcessor.ts` (datetime fields of `PlotOptions`), `scripts/qa/` (`webview/time.mjs` deleted), `scripts/architecture/`, `docs/documentation.json`, `docs/PLOTTING.md`, README
  - **Tests**: `test/suite/datetimeEdgeCases.test.ts` (deleted), `test/suite/config.test.ts`, `test/suite/dataProcessor.test.ts`, `test/suite/ui/webviewScript.test.ts` (no time controls even when the file has datetime variables); 310 passing
- **Stale and historical docs**: `docs/ARCHITECTURE_IMPROVEMENTS.md` and `docs/Current State of the project - April 2026.md` described code removed in 0.13 (`CSSGenerator`, `webview-script.js`, the single-file backend); `docs/suggestions-20260317` and `docs/test-extension.md` were unreferenced notes; three scratch notebooks of `python/` and the unreferenced `ensure.sh` are deleted. Past PR summaries, the 0.7.0 release checklist, the Time Controls proposal and two implementation reports move to `docs/archive/` (with a README). The release review also fixed the 0.13.0 date, the duplicate §25 / §26 of the release notes verification guide (now §0–§35), the `.vsix` file count (72) and the size figures of `GETTING_STARTED.md`.
  - **Files**: `docs/archive/`, `docs/RELEASE_NOTES_0.13.0.md`, `docs/v0.13/GETTING_STARTED.md`, `docs/v0.13/PR_SUMMARY_0.13.0.md`, `docs/v0.13/PHASES.md`, `docs/v0.13/QA_FIXES_0.13.0.md`, `python/tests/test_datetime_edge_cases.py` (docstring)
- **Unused setting `scientificDataViewer.defaultView` and dead code**: the setting was declared "currently unused" and never read (a value left in `settings.json` is now shown as unknown, with no effect either way). Also removed: `DataViewerPanel.getExtensionUri` and `getPanelsWithErrorsCount` (no callers), `isPlotParameterSet` (inlined; its first parameter was unused), and two stale TODO comments (tab counter in dev mode, `getVersion` everywhere).
  - **Files**: `package.json`, `docs/documentation.json` / README, `src/DataViewerPanel.ts`, `src/common/vscodeutils.ts`, `src/panel/webview/plotParams.ts`, `docs/v0.13/GETTING_STARTED.md` (loose ends)
  - **Tests**: `test/suite/extension.test.ts` (no `defaultView` checks)
- **`onFileSystem:*` activation events**: the five `onFileSystem:netcdf` / `zarr` / `grib` / `geotiff` / `jp2` entries could never fire (they need a file system provider for that URI scheme, which the extension does not register). The `onLanguage:*` entries stay; custom editors and commands activate the extension implicitly.
  - **Files**: `package.json` (`activationEvents`)
  - **Tests**: `test/suite/extension.test.ts` (asserts no `onFileSystem:` event instead of only logging)
- **Unused development dependencies**: `husky` and `lint-staged` (no `.husky/`, no lint-staged config, no `prepare` script: pre-commit does this job) and `@types/glob` (glob 14 ships its own types).
  - **Files**: `package.json`, `package-lock.json`

### Fixed

- **Changed plot controls looked unchanged in the 2026 themes**: the outline and `•` of a plot control changed from its default, and the outline of the items set by the user in the plot layout line, used the theme color `inputOption.activeBorder`. The **2026 Dark** and **2026 Light** themes, the defaults of new VS Code profiles since 1.145, set it close to the background (`#2A2B2C` on `#121314`, `#F0F1F2` on white), so the changes looked grey and the layout line showed no item "set by you". The color is now `focusBorder`, blue in every default theme (orange in High Contrast). In the two High Contrast themes, where every border already has the contrast color, the changed outline is twice as thick. Found in the manual test of the Getting Started walkthrough (T39 step 6) in a fresh profile.
  - **Files**: `src/panel/webview/styles.css` (`--sdv-changed`, high-contrast rules)
  - **Tests**: screenshots in 2026 Dark / 2026 Light added (`scripts/screenshots/themes.mjs`, `themes/2026-dark.json`, `themes/2026-light.json` recorded with VS Code 1.145.2; `capture-themes.mjs --theme` records only some themes) and a `changed-controls` scenario (`take-screenshots.mjs`: slice and col_wrap changed, plot with its layout line), checked in the six themes; `npm test` (348 passing); manual test plan B30 / T39 step 6 in 2026 Dark
  - **Docs**: `docs/SCREENSHOTS.md`, `docs/DEVELOPMENT.md`

- **Python extension installed while VS Code runs**: the interpreter selected in the Python extension was followed only if the Python extension was there when this extension started; installed later (for example from the Getting Started walkthrough), its interpreter changes were ignored until VS Code restarted. `followPythonExtensionInterpreter` sets up the listener at once when the Python extension is there, otherwise when `vscode.extensions.onDidChange` shows it installed or enabled, and refreshes the Python environment then (and when it is removed or disabled).
  - **Files**: `src/python/officialPythonExtensionApiUtils.ts` (`getPythonExtension`, `followPythonExtensionInterpreter`), `src/extension.ts`, `scripts/architecture/content.py`, `docs/architecture/` (regenerated)
  - **Tests**: `test/suite/python/followPythonExtensionInterpreter.test.ts` (listener at once, after a later install with a refresh, dropped and set up again after removal and reinstall, nothing after dispose)
- **Screenshots without plots**: `npm run screenshots` showed "Error creating plot: Python script failed" for every variable of the `plots` scenario since the plot layout report: its local server still replied with the bare PNG string, while the webview now expects `{ plotData, layout, appliedSlices }` (the shape `UIController` returns, already used by the webview QA harness).
  - **Files**: `scripts/screenshots/take-screenshots.mjs`

- **Windows CI: `savePlot` and sample-file tests compared two spellings of the same path**: the tests _savePlot writes next to the data file_ and _prepareSampleFile copies the sample to the global storage_ expected `path.join(os.tmpdir(), …)` (`C:\…`) while the extension returns `vscode.Uri.file(…).fsPath`, in which VS Code writes the Windows drive letter in lower case (`c:\…`). The tests now build the expected path the same way (`asFsPath` in the sample-file suite, also for _getBundledSampleUri_, which passed only because the checkout path already starts with `d:\`); the extension was right.
  - **Files**: `test/suite/ui/UIController.test.ts`, `test/suite/onboarding/sampleFile.test.ts`
  - **Tests**: `npm test` (310 passing on Linux); the Windows job of `pr-validation.yml`

- **Exported HTML: slice sliders still moved, empty selection lost its outline, Reset still active**: the export freezes the controls (values copied into attributes, inputs read-only, checkboxes and selects disabled), but `readonly` does not apply to sliders, so their handles could still be dragged in the exported page and rewrite the frozen boxes; they are now disabled (same look, no grab cursor). The red outline of an empty selection (stop at or before start) came from the custom validity, which is not part of the HTML: it now also sets `aria-invalid="true"`, kept by the export (and read by screen readers). The **Reset** buttons of the plot controls are hidden in the exported page, which they could otherwise clear. Checked: cards and sections open / closed, slice boxes, slider positions and highlight, struck-through ignored step, `col_wrap` disabled by **auto** all survive the export.
  - **Files**: `src/panel/webview/export.ts`, `src/panel/webview/dimensionSlices.ts`, `src/panel/webview/main.ts` (degraded mode), `src/panel/webview/styles.css`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (export reopened in degraded mode: section states, slice values, handles and highlight, ignored step, col_wrap auto, read-only boxes, disabled sliders, no Reset; empty-selection outline kept)
- **vmin / vmax ignored on most user plots; robust crashed 1D plots**: as soon as a dimension slice, a facet or x / y / hue was set without a `cmap`, the plot went through xarray's generic `DataArray.plot()`, and the plot options stripped `vmin`, `vmax`, `cmap` and `add_colorbar` from that call (they are rejected by line and histogram artists), so the image did not change. They are now kept whenever xarray draws a 2D color mesh: two dimensions left once size-1 dimensions are squeezed and row / col / hue set aside, without hue (`draws_color_mesh`, same rule as xarray). Unchecking **add_colorbar** now works there too. `robust` joins these color options: it was passed to line plots, where it raised `Line2D.set() got an unexpected keyword argument 'robust'`; on lines and histograms the ignored options are now logged instead.
  - **Files**: `python/sdv_backend/plotting/kwargs.py` (`COLOR_MESH_KEYS`, `draws_color_mesh`, `generic_kwargs(color_mesh=...)`), `python/sdv_backend/plotting/draw.py`
  - **Tests**: `python/tests/test_plot_drawing.py` (vmin / vmax on a user-layout mesh and on facets, add_colorbar off, color options ignored on lines without error, `draws_color_mesh` cases incl. squeezed size-1 dimension and hue); frozen-clock PNG comparison through the CLI (slice, facets, `0:1` slice, 1D + robust, hue lines); golden plot snapshots unchanged
- **Content jumped left when the data loaded**: the loading page is shorter than the panel, so it has no scrollbar. Once the file information appears, the page almost always becomes taller than the panel and a vertical scrollbar appears. The scrollbar made the page narrower, so the centred column (new in the styling refresh) moved left by half the scrollbar's width. `scrollbar-gutter: stable` on `html` now always keeps that space free: it stays empty while the page is short, and no empty scrollbar track is drawn the way `overflow-y: scroll` would draw one.
  - **Files**: `src/panel/webview/styles.css`
  - **Tests**: manual (release notes step 21.12)

- **Colon of group attributes placed next to the value**: with the nested attributes view, the group **Attributes** section drew the `:` after the 180 px name column, so it sat next to the value, while variable attributes and every Xarray Encoding section put it right after the name. The tree now renders the colon inside the name, like the flat rows.
  - **Files**: `src/panel/webview/render/variables.ts`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (renders nested attributes as a tree)

- **xarray older than 2024.10 ended in an `AttributeError`**: with an old xarray in the selected interpreter (Python extension or override), the backend crashed while importing (`module 'xarray' has no attribute 'DataTree'`; v0.12 crashed the same way). It now prints a JSON error the extension shows: the xarray version found, the minimum (2024.10, 2026.4+ recommended) and the `pip install -U "xarray>=2026.4.0" "zarr>=3"` command. Checked against v0.12.1 with xarray 2024.6 (both crash before, message now) and xarray 2025.1 / zarr 2 (NetCDF, HDF5 and plots work in both; Zarr v3 stores now say `zarr>=3` is missing instead of a `FileNotFoundError`).
  - **Files**: `python/sdv_backend/_bootstrap.py`
  - **Tests**: `python/tests/test_cli_errors.py`

- **Extension uv environment rebuilt at every start**: an existing environment was never marked as initialized, so each VS Code session ran `uv venv --clear` and reinstalled every package — slow, and when offline the old environment was already deleted before the reinstall failed. Existing environments are now reused (and upgraded only when required, see above). Manual **Update Packages** now also reports a failure when uv is missing instead of silently succeeding.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/PythonManager.ts`
- **Unsupported plot type crashed the backend**: `create_plot` validated `plot_type` before detecting the file format, so the error handler hit `UnboundLocalError` and printed no JSON. It now returns a JSON error; CLI help no longer advertises `line` / `histogram`.
  - **Files**: `python/sdv_backend/plotting/api.py`, `python/sdv_backend/cli.py`
- **Empty plot selections**: a datetime range or dimension slice selecting no values failed in xarray (`ZeroDivisionError` on an empty facet grid). The error now names the empty dimensions and the time range / slices.
  - **Files**: `python/sdv_backend/plotting/selection.py`, `python/sdv_backend/plotting/api.py`
  - **Tests**: `python/tests/test_empty_selection.py`
- **Files left open on plot errors**: opened datasets are now closed on every path (`contextlib.closing(OpenedData)`).
  - **Files**: `python/sdv_backend/opening.py`, `python/sdv_backend/plotting/api.py`, `python/sdv_backend/info/extract.py`
- **Kerchunk plots failed with relative references**: chunk targets such as `"sample_data.nc"` were resolved against the Python process working directory instead of the reference file's folder, so reading data (plots) failed with `ReferenceNotReachable` while File Information still worked. JSON references are now loaded with relative targets resolved against their folder.
  - **Files**: `python/sdv_backend/formats/kerchunk.py`, `python/sdv_backend/opening.py`, `python/tools/golden_snapshots.py`
  - **Tests**: `python/tests/test_kerchunk_references.py`
- **Sample generation aborted at `sample_data.geotiff`**: GDAL cannot infer a driver from the `.geotiff` extension, and the abort skipped every later generator (all v0.13 fixtures). The file is written with `driver="GTiff"`.
  - **Files**: `python/sample_data/geotiff.py`

- **GRIB / GeoTIFF files crashed the Python backend (`free(): invalid pointer`, `double free or corruption`)**: the extension's uv environment installs the latest `eccodeslib` (the binary wheel of the ECMWF eccodes library, pulled in by `cfgrib`). Releases **2.48 and later** abort the Python process at exit when `pyproj` (pulled in by `rioxarray`) is imported after eccodes, which xarray does when it loads its backends: `import eccodes, pyproj` alone reproduces it (`import pyproj, eccodes` does not). The backend printed its JSON, then died with exit code 134, so the extension reported a failure for every file once both libraries were loaded — visibly on GRIB and TIFF files. Recreating the environment did not help, since it installs the same latest release. The environment now pins **`eccodeslib<2.48`** (2.47.3.23, verified with eccodes 2.50, cfgrib 0.9.15, pyproj 3.8, rioxarray 0.23) through a separate `ENVIRONMENT_CONSTRAINTS` list — applied to every uv install into the extension's own environment (including **Install packages**), not to the package checks, and never to Python-extension or override interpreters. `ENVIRONMENT_REVISION` is bumped to **2**, so environments that already got the bad release are rebuilt once at the next start. Users of their own interpreter can run `pip install "eccodeslib<2.48"`.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts`
  - **Tests**: `test/suite/python/extensionEnvironmentUpdate.test.ts`
- **uv received no version pins (shell redirection)**: `uv pip install` was spawned with `shell: true` and unquoted requirements, so the shell read `xarray>=2026.4.0` as a redirection: uv got `pip install xarray zarr …` and files named `=2026.4.0`, `=3`, `=1.8` were created in the working directory.
  - **Files**: `src/common/runProcess.ts`, `src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/PythonManager.ts`
  - **Tests**: `test/suite/common/runProcess.test.ts`, `test/suite/python/extensionEnvironmentUpdate.test.ts`
- **"Open as Kerchunk / virtual Zarr" opened the file as plain JSON**: the `openAs=kerchunk` query was dropped when the panel rebuilt the URI from its path, so `--open-as-kerchunk` was never passed; the panel de-duplication also re-focused the plain view. The panel now keeps the URI, and a Kerchunk view is distinct from the plain one.
  - **Files**: `src/DataViewerPanel.ts`, `src/panel/UIController.ts`
  - **Tests**: `test/suite/ui/UIController.test.ts`, `test/suite/dataViewerPanel.test.ts`
- **Other extensions' crashes reported as ours**: `ErrorBoundary` hooked `process.on('uncaughtException')` in the shared extension host, so errors of other extensions popped up as "Scientific Data Viewer Error" and counted in the healthcheck. Removed. Panel error handlers are also unregistered when a panel closes (they kept closed panels in memory).
  - **Files**: `src/common/ErrorBoundary.ts`, `src/panel/UIController.ts`
  - **Tests**: `test/suite/error/ErrorBoundary.test.ts`, `test/suite/ui/UIController.test.ts`
- **"File too large" message** printed the limit in bytes with an `MB` suffix (e.g. "Maximum allowed: 524288000MB").
  - **Files**: `src/panel/UIController.ts`
- **Saving / exporting on Windows**: plot save, Save As and webview export split paths on `/`, so on Windows plots were written at the drive root and default names were wrong; Save As defaulted to `/sdv-plots/…` (filesystem root) on every OS. Paths now use `path` and default next to the data file.
  - **Files**: `src/panel/UIController.ts`, `src/panel/webview/plotActions.ts`
- **False "Request timeout" after saving a plot**: Save / Save As waited for the "Plot saved" notification to be dismissed, so after 60 s the webview reported a failure although the file was written, and **Save All Plots** stopped at the first one.
  - **Files**: `src/panel/UIController.ts`
- **Concurrent Python (re)initialisation**: refreshes overlapping during startup could run two initialisations, two `uv pip install` or `uv venv --clear` at once, and leave `ready` reflecting a half-validated state. Initialisation is single-flight (a request during a run queues one more run); environment create / upgrade / delete are serialised; the `onDidEnvironmentsChanged` listener (wrong event name, never fired) is removed.
  - **Files**: `src/python/PythonManager.ts`, `src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/officialPythonExtensionApiUtils.ts`
  - **Tests**: `test/suite/pythonManager.test.ts`
- **"Install packages" failed in the extension's uv environment** (no pip in uv venvs): it now uses `uv pip install --python <env>` there, and falls back to uv when another interpreter has no pip.
  - **Files**: `src/python/PythonManager.ts`
- **Misleading environment messages**: enabling `useExtensionOwnEnvironment` showed "uv is not installed" whenever the environment was not used, including when `overridePythonInterpreter` takes precedence or the install failed for another reason. The Manage UI wrote the setting at Workspace level (failing with no folder open and then reporting a successful creation as failed).
  - **Files**: `src/extension.ts`, `src/common/config.ts`, `src/python/ExtensionVirtualEnvironmentManagerUI.ts`
- **Stale interpreter state**: when no interpreter is found, the previous path and source were kept (status bar could say "ready"); a failed upgrade marked an unusable environment as initialised. Package checks have a 60 s timeout; a backend printing non-JSON output is now an error instead of a raw string.
  - **Files**: `src/python/PythonManager.ts`, `src/python/ExtensionVirtualEnvironmentManager.ts`
- **Outline**: links to group attributes did nothing in the default nested attributes view (id mismatch with the webview); the outline stayed visible after closing its panel; `reveal()` rejections were unhandled; the tree view was never disposed. The healthcheck report no longer opens twice.
  - **Files**: `src/outline/HeaderExtractor.ts`, `src/outline/OutlineProvider.ts`, `src/extension.ts`, `src/common/HealthcheckManager.ts`
  - **Tests**: `test/suite/outline/HeaderExtractor.test.ts`, `test/suite/outline/OutlineProvider.test.ts`
- **Webview bugs**: a file without groups crashed the display (undefined `contentContainer`); group time-range text inputs were ignored and the group datetime select did not prefill its range; after Refresh a stale datetime variable stayed applied; HTML strings appeared as literal text in empty sections; timed-out plot requests stayed in the pending map.
  - **Files**: `src/panel/webview/**`
  - **Tests**: `test/suite/ui/webviewScript.test.ts`
- **Backend printed no JSON for corrupt or missing files**: only `ImportError` was caught while opening; any other exception ended in a traceback with empty stdout, shown as a generic "file might be corrupted". Errors are now returned with type and suggestion, and `cli.main` has a last-resort JSON error.
  - **Files**: `python/sdv_backend/info/extract.py`, `python/sdv_backend/cli.py`
  - **Tests**: `python/tests/test_cli_errors.py`
- **A single `inf` attribute made a file unopenable** (`Out of range float values are not JSON compliant`); NaN inside tuples crashed too.
  - **Files**: `python/sdv_backend/serialization.py`
  - **Tests**: `python/tests/test_serialization.py`
- **Time filter broke plots of variables without that dimension**: with a global datetime variable selected, plotting e.g. a static `mask(lat)` or a 0-d variable failed with `KeyError`. The filter is applied only to variables sharing the time dimension (with a warning otherwise). A root datetime variable is also found when plotting group variables.
  - **Files**: `python/sdv_backend/plotting/selection.py`
  - **Tests**: `python/tests/test_datetime_filtering.py`
- **Time ranges**: one missing value made min/max `NaT`; cftime calendars (`noleap`, `360_day`…) are now detected and get ISO min/max, and plot filtering works in their calendar.
  - **Files**: `python/sdv_backend/info/extract.py`, `python/sdv_backend/info/variables.py`, `python/sdv_backend/plotting/selection.py`
  - **Tests**: `python/tests/test_datetime_edge_cases.py`, `python/tests/test_datetime_filtering.py`
- **Every 2D plot drawn with equal aspect**: `set_aspect("equal")` was applied even to `(time, station)` arrays, rendering them as slivers; it is now only used when both dimensions are spatial.
  - **Files**: `python/sdv_backend/plotting/draw.py`
  - **Tests**: `python/tests/test_plot_drawing.py`
- **scipy-opened NetCDF3 files** fell into a broken fallback (scipy has no `open_datatree`); unknown extensions reported "Missing dependencies for Unknown files" instead of "Unsupported file format".
  - **Files**: `python/sdv_backend/opening.py`, `python/sdv_backend/environment/engines.py`, `python/sdv_backend/info/extract.py`
  - **Tests**: `python/tests/test_opening.py`, `python/tests/test_cli_errors.py`
- **Contributor docs shipped in the `.vsix`**: the `*.md` rule of `.vscodeignore` only matched files at the root (vsce does not match nested paths with it), so the 48 files of `docs/` (release notes since 0.3, PR summaries, planning docs, `documentation.json`) and `.pytest_cache/README.md` were packaged. `docs/` is now excluded and Markdown files are excluded at any depth; `README.md` stays. Nothing reads `docs/` at runtime, and vsce rewrites the README's relative links to the GitHub repository.
  - **Files**: `.vscodeignore`
  - **Tests**: `npx vsce ls` lists 203 files instead of 252: the 49 removed are `docs/**` and `.pytest_cache/README.md`, nothing else changes
- **Development files shipped in the `.vsix`**: the package also carried the TypeScript sources of the extension host (it runs the compiled `out/`), tool caches (`.ruff_cache/`, `.pytest_cache/`), `.github/`, repository scripts and configs (`*.sh`, `tsconfig*.json`, `pyproject.toml`, pre-commit and secrets baselines), the sample data generators, notebooks and test scripts of `python/`, unused icon sources and the README screenshots (vsce rewrites their links to GitHub). `.vscodeignore` now lists what ships from `src/` (only `src/panel/webview/styles.css`, loaded at runtime) and `python/` (`get_data_info.py`, `check_package_availability.py`, the `sdv_backend` `.py` files); vsce applies `!` patterns whatever their order, which is why the old `!media/**` kept every media file and why the backend negation names `.py` files (no `__pycache__`). The `.vsix` goes from 203 files / 2.5 MB to 100 files / 1.1 MB; the QA pass then made `.vscodeignore` a full allow-list (see below), 72 files at release.
  - **Files**: `.vscodeignore`
  - **Tests**: `npx vsce ls` before / after: nothing added, only the files above removed; from the unpacked `.vsix`, all 71 relative `require`s of `out/src` resolve, the icons, `styles.css`, `webview.js` and Python scripts are present, and `get_data_info.py` info and plot (`sample_data.nc`, `/temperature`, `time=0`) and `check_package_availability.py` run

- **vmin / vmax of magnitude below 1e-6 or from 1e21 broke the plot** (QA 1): JavaScript writes them in exponent notation (`-1e-7`), and argparse took `--vmin -1e-7` for an option without its value: the backend exited with `argument --vmin: expected one argument` and no JSON. Same for any value starting with `-`: a dimension named `-x` as x / y / hue / row / col, a `matplotlibStyle` of `-x` (QA 6). The CLI now joins each value option with the token after it (`--vmin=-1e-7`) before parsing, so every caller (extension, copy-paste command, scripts) is covered. Already in v0.12.
  - **Files**: `python/sdv_backend/cli.py` (`parse_cli_args`)
  - **Tests**: `python/tests/test_cli_option_values.py`; `scripts/qa/backend/diff_scen.py` (`vmin_neg_sci`), `scripts/qa/e2e/suite/s3_plots.test.cjs`
- **`NaN` / `inf` shown as `np.float64(nan)` / `np.float64(inf)`** (QA 3): non-finite floats were written with `repr()`, and `np.float64` is a `float` subclass. Every xarray-written float variable showed `_FillValue : np.float64(nan)` in its Xarray Encoding (18 of the 55 sample files; v0.12 showed `nan`), and `valid_max = inf` read `np.float64(inf)`. They now read `nan`, `inf`, `-inf`.
  - **Files**: `python/sdv_backend/serialization.py` (`sanitize_non_finite`)
  - **Tests**: `python/tests/test_serialization.py`; `scripts/qa/webview/render.mjs` (`attr_zoo.nc`)
- **Closing a viewer while it loaded** (QA 2, 5, 7, 9): the load went on after the panel was closed and then rebuilt the Explorer outline for the closed file (15 quick open / close cycles left 16 cached outlines), or, for a broken file, showed an error notification for a tab that no longer existed. A load superseded by a later one (Refresh after a settings change) could also finish last and overwrite it. `UIController` now ignores a load that ends after its panel is closed or after a newer load started. Closing a viewer also aborts its running plots, which used to run until the plot timeout (up to 10 minutes).
  - **Files**: `src/panel/UIController.ts` (`loadFile`, `handleCreatePlot`, `dispose`)
  - **Tests**: `test/suite/ui/UIController.test.ts` (load ending after dispose, only the latest load counts, dispose aborts plots); `scripts/qa/e2e/suite/s8_multi.test.cjs`, `s3_plots.test.cjs`
- **Export Webview Content exported the wrong viewer in a split** (QA 8): it took the first visible viewer, not the focused one. Already in v0.12.
  - **Files**: `src/DataViewerPanel.ts` (`getActivePanel`)
  - **Tests**: `test/suite/dataViewerPanel.test.ts`; `scripts/qa/e2e/suite/s11_active.test.cjs`
- **Plot All plotted a variable a second time when its plot was already running** (QA 4): two processes for one variable; **Cancel** then stopped only the second one, and the first one later replaced "Plot cancelled." with its result or a timeout error. Plot All now leaves running variables alone.
  - **Files**: `src/panel/webview/plotActions.ts` (`handleCreateAllPlots`)
  - **Tests**: `test/suite/ui/webviewScript.test.ts`; `scripts/qa/webview/cancel.mjs`
- **Kerchunk error messages** (QA 12): an invalid JSON reference file said "no 'refs' mapping" (the precise reason was computed, then replaced); a reference file without Zarr metadata (empty `refs`) failed with `GroupNotFoundError … ReferenceFileSystem`; a reference to a missing data file failed to plot with an empty `ReferenceNotReachable()`. They now say "not valid JSON: …", "no Zarr metadata … nothing to open" and `ReferenceNotReachable: Reference "v/0" failed to fetch target …/gone.bin`. Exceptions whose `repr` carries no message are described by their text.
  - **Files**: `python/sdv_backend/formats/kerchunk.py`, `python/sdv_backend/info/extract.py`, `python/sdv_backend/plotting/api.py` (`describe_exception`)
  - **Tests**: `python/tests/test_kerchunk_references.py`
- **Header toolbar over the version badge below 380 px** (QA 13): the title now gives way (the badge is hidden below 380 px) and the four buttons keep their place.
  - **Files**: `src/panel/webview/styles.css`
  - **Tests**: `scripts/qa/webview/render.mjs` (320, 360, 420, 600, 1000 px)
- **`facetgridFigsize` below its 0.1-inch minimum** was passed to xarray (a tiny image); it is now ignored like other invalid values (QA 14).
  - **Files**: `src/common/config.ts` (`getFacetgridFigsize`)
  - **Tests**: `test/suite/config.test.ts`
- **Outline Expand All could leave an item collapsed** (QA O1): it started one `reveal()` per expandable item at once, and VS Code rejected many of them ("Cannot resolve tree item", 28 on `sample_zarr_arborescence.zarr`). Most rejected items were drawn expanded anyway (the outline returns saved items as expanded), but a nested group of `xss_groups.nc` stayed collapsed. Items are now revealed one at a time, parents first, a failed reveal is retried once after the others, and a refresh of the tree stops the sequence. Checked by recording what VS Code draws (`getTreeItem`): no item left collapsed on any QA file; the reveals still rejected (`sample_data_multiple_groups.nc`) are drawn expanded.
  - **Files**: `src/outline/OutlineProvider.ts` (`revealInOrder`, `revealExpanded`)
  - **Tests**: `test/suite/outline/OutlineProvider.test.ts` (one reveal at a time, parents first; rejected reveal retried once); `scripts/qa/e2e/suite/s7_outline.test.cjs` (fails only when an item is not drawn expanded)
- **Export with no captured page** (QA H2): when the webview could not capture its content, the save dialog opened and the export then failed. It now fails at once, with a message.
  - **Files**: `src/panel/UIController.ts` (`handleExportWebview`), `src/panel/webview/export.ts`
  - **Tests**: `test/suite/ui/UIController.test.ts`
- **"Python environment not ready" said why** (QA H3, H4): the message did not tell a missing interpreter from one without xarray. It now says which: `the interpreter /x/python could not be used: Python interpreter not found …`, `missing core packages in /x/python: xarray. Install them with: pip install …`, or `Python 3.10 or newer is required … (this interpreter is Python 3.8.10)`. A Python older than 3.10 used to crash the package check with `TypeError: 'type' object is not subscriptable` (also in v0.12): `check_package_availability.py` no longer evaluates annotations and both scripts check the version first.
  - **Files**: `src/python/PythonManager.ts` (`corePackagesIssue`, `notReadyReason`), `src/python/DataProcessor.ts`, `src/common/ErrorBoundary.ts`, `python/check_package_availability.py`, `python/get_data_info.py`, `scripts/architecture/graphs.py`, `docs/architecture/` (regenerated)
  - **Tests**: `python/tests/test_python_version_check.py`, `test/suite/dataProcessor.test.ts`, `test/suite/integration.test.ts`; `scripts/qa/e2e/suite/s9_interp.test.cjs`
- **GRIB files unreadable with the extension's own environment when `ECCODES_DEFINITION_PATH` is set** (`paranoia.sh` run of 2026-10-31): a shell that names the definitions of a system eccodes (2.31 here) passed them to the uv environment, whose eccodes (2.47) then failed to decode every message (`DecodingError: Decoding invalid`), and the viewer said `No valid message found … Check if the file is corrupted`. The extension no longer passes `ECCODES_DEFINITION_PATH` to its own environment (its eccodes uses the definitions it ships) and says so once in the log; interpreters chosen by the user (override, Python extension, system) keep it.
  - **Files**: `src/python/PythonManager.ts` (`pythonScriptEnvironment`)
  - **Tests**: `test/suite/pythonManager.test.ts` (dropped for the own environment whatever its case, kept for the other sources); `scripts/upgrade-sandbox.sh --scenario interrupted` with `ECCODES_DEFINITION_PATH` set: the backend opens `sample_data.grib`
- **Plot options that could not be used gave no sign of it** (review of the `paranoia.sh` run of 2026-11-03, none a regression from v0.12.1): a slice on a dimension the variable does not have was skipped silently (`x` / `col` on a missing dimension already had a note); `vmin` above `vmax` was passed as is; an unknown `matplotlibStyle` fell back to the default style with a log line only; the line drawn against a datetime variable (command line `--datetime-variable`) was rebuilt without the variable's attributes and scalar coordinates, so its y-axis read `precipitation` instead of `Monthly Precipitation [mm]` and its title lost the sliced indexes. Each case now leaves a note under the plot (`Slice on depth ignored: not a dimension of this variable (dimensions: …)`, `vmin=5 is above vmax=1: the two are swapped`, `Style 'doesnotexist' not found: default style used …`), vmin / vmax are swapped, and the datetime line keeps its label and title. `PlotOptions.style` defaults to `""` (matplotlib's default, like the command line) instead of `"auto"`, which matplotlib does not know. `docs/PLOTTING.md` lists these notes and the missing limit on automatic facets (365 panels for `sample_data.nc :: /temperature`).
  - **Files**: `python/sdv_backend/plotting/api.py` (`_build_plot_kwargs`), `selection.py` (`ignored_slice_notes`), `render.py` (`setup_pyplot` returns a note), `draw.py` (`_with_datetime_dimension`), `options.py`, `docs/PLOTTING.md`
  - **Tests**: `python/tests/test_plot_notes.py` (new: each note, none on a line or a known style), `test_plot_drawing.py` (label and title of the datetime line)
- **High contrast themes: unreadable code blocks, light xarray repr, light plots**: in **High Contrast Light**, the file path and the text representations were white on light gray. VS Code inverts `textPreformat` in high contrast (white on dark blue in HC light, black on white in HC dark), and the blocks paired its foreground with the `textCodeBlock` background (`#F2F2F2` in HC light, black in HC dark, so black on black there). In high contrast the blocks now use the editor text color; other themes are unchanged. In **High Contrast Dark**, the xarray HTML repr stayed light: it switches to dark on `body.vscode-dark` or `body[data-theme="dark"]`, and VS Code only tags that theme `vscode-high-contrast`. The webview now sets `data-theme="dark"` there and follows theme changes without a reload. The HTML export drops the attribute when it retags the body for the export theme. Plots also used the light matplotlib style in HC dark: the automatic style (empty `matplotlibStyle`) is now `dark_background` for it, as for dark themes.
  - **Files**: `src/panel/webview/styles.css`, `src/panel/webview/theme.ts` (new, `watchThemeKind`), `src/panel/webview/main.ts`, `src/panel/ThemeManager.ts` (`applyThemeKindToBody`), `src/common/vscodeutils.ts` (`detectVSCodeTheme`), `docs/architecture/` (regenerated: new `theme` webview module)
  - **Tests**: `test/suite/ui/webviewExport.test.ts` (data-theme dropped from a light export); QA webview harness in the four captured themes (colors of the file path, text repr and xarray repr; live switch HC dark → HC light → HC dark)
- **Variable row without its size for a dimension of length 0**: a variable over an empty dimension (`measurement(obs)` with `obs: 0`, or `flag(time, obs)`) has a size of 0 bytes. The webview tested the size as a boolean, so 0 dropped the size column altogether and the row's columns no longer lined up with the other rows. The column is now always present and reads **Empty** when the size is 0 (or missing). The backend already reported `size_bytes: 0`. New sample `sample_data_empty_dimension.nc` (1-D and 2-D variables and a coordinate over `obs` of length 0, one non-empty variable for comparison), also in the golden snapshots.
  - **Files**: `src/panel/webview/render/variables.ts` (`renderVariableDetails`), `python/sample_data/netcdf.py` (`create_sample_netcdf_empty_dimension`), `python/sample_data/main.py`, `python/tools/golden_snapshots.py`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (0-byte variable and coordinate read `Empty`, every row keeps its five columns); `python/tests/test_empty_dimension_sample.py` (new: the sample reports `size_bytes: 0`); `scripts/qa/webview/render.mjs` (real backend and webview on the sample: `Empty` shown, five columns and sizes aligned on every row; screenshot `ui_empty_dimension.png`), run by the `qa-webview` step of `paranoia.sh`
- **"Request timeout" on long webview requests**: every webview request gave up after 60 s, so a **Refresh** that waits for Python setup and a long info run, a package install from an error message, or a **Save As** / **Export** dialog left open more than a minute showed "Request timeout" while the work then completed. These requests now wait for the extension's answer (it always answers); plots keep their configurable timeout.
  - **Files**: `src/panel/webview/bus.ts`
  - **Tests**: `test/suite/ui/webviewScript.test.ts` (refresh arms no request timeout)
- **Package install during an environment rebuild**: installing a missing package from the viewer (own uv environment) ran at once, while create / update / recreate / delete wait for each other, so an install clicked during **Manage → Recreate** could write into the folder being replaced. It now waits for the operation in progress.
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts` (`installIntoOwnEnvironment`), `src/python/PythonManager.ts`
  - **Tests**: `test/suite/python/extensionEnvironmentUpdate.test.ts` (install waits for a recreate), `test/suite/pythonManager.test.ts`
- **Info runs left running after VS Code closes the extension**: deactivation aborted only the processes started with an operation ID (plots); an info run (up to 5 minutes on a slow file) kept running. Every backend run is now tracked and stopped.
  - **Files**: `src/python/PythonManager.ts`, `src/extension.ts`
  - **Tests**: `test/suite/pythonManager.test.ts` (`abortAllProcesses` stops a run without operation ID)
- **Panel disposal robustness**: the "disposed" flag was set at the end of the disposal, so a step that threw left the panel marked alive and a later dispose event ran everything again; the `onDidDispose` subscription itself was never disposed. The flag is now set first and the subscription is tracked with the panel's other disposables.
  - **Files**: `src/DataViewerPanel.ts`
  - **Tests**: `test/suite/dataViewerPanel.test.ts` (disposal runs once even when a step throws)
- **Both interpreter settings changed at once**: when one settings change touched both `overridePythonInterpreter` and `useExtensionOwnEnvironment` (e.g. `settings.json` edited by hand), only the first was logged, and the "own environment not used" report of the second was skipped. Both are now logged, the interpreter is refreshed once, then the report runs.
  - **Files**: `src/extension.ts` (`handlerOnDidChangeConfiguration`)
  - **Tests**: none automated (module-private handler); manual: change both settings in `settings.json` in one save and check the two log lines
- **Cancelled Export answered "success"**: closing the **Export** save dialog answered `success: true` with an error text, while **Save As** answered `success: false` and the webview recognised it by comparing the message. Both now answer `{ success: false, cancelled: true }`, and the webview shows no error for a cancelled dialog.
  - **Files**: `src/panel/communication/MessageTypes.ts` (`SaveResult.cancelled`), `src/panel/UIController.ts`, `src/panel/webview/export.ts`, `src/panel/webview/plotActions.ts`
  - **Tests**: `test/suite/ui/UIController.test.ts` (cancelled Export and Save As)
- **Broken non-ASCII characters in process output**: the output of Python, uv and pip was decoded chunk by chunk, so a UTF-8 character split between two chunks (e.g. in a non-ASCII file path of an error message) became "��" in logs and error messages. The streams are now decoded as UTF-8 streams.
  - **Files**: `src/common/runProcess.ts`
  - **Tests**: `test/suite/common/runProcess.test.ts` (character split between two chunks)
- **Plot error hidden by `UnboundLocalError`**: if file format detection raised, the error handler of `create_plot` used the format info before it was assigned, so the user saw `UnboundLocalError` instead of the real error. A placeholder format info (extension of the file, no engines) is now set before detection.
  - **Files**: `python/sdv_backend/plotting/api.py`
  - **Tests**: `python/tests/test_empty_selection.py` (`test_format_detection_error_is_reported`)
- **Missing `.zip` reported as "not a Zarr store"**: a `.zip` that no longer exists (deleted or moved while its tab stayed open) said "This ZIP archive is not a Zarr store". It now gives the same `FileNotFoundError` as any other missing file.
  - **Files**: `python/sdv_backend/info/extract.py`
  - **Tests**: `python/tests/test_zarr_store_detection.py` (`test_missing_zip_is_reported_as_missing`)
- **CI runs on pushes cancelled each other**: the concurrency group of `pr-validation.yml` was `pr-<PR number>`, empty on push events, so a push to `main` cancelled a run in progress on `develop` and vice versa. It now falls back to the ref (as `paranoia.yml` does). The workflow also declares read-only `contents` permissions.
  - **Files**: `.github/workflows/pr-validation.yml`
- **Pull requests did not run the Python tests**: `pr-validation.yml` ran pre-commit, the VS Code tests, packaging and the audit, but `pytest python/tests` only ran in paranoia (label or weekly). It now runs on the Linux job, with the pinned `requirements-dev.txt`.
  - **Files**: `.github/workflows/pr-validation.yml`, `docs/GITHUB_ACTIONS_SETUP.md`
- **`setup.sh` used the global Python**: it installed packages with the global `pip3`, ran two single test files with the global `python3`, and created no `.venv`, while `paranoia.sh`, `publish.sh` and the docs say the `.venv` comes from it. It now creates `.venv` (if missing), installs the pinned `requirements-dev.txt` and runs sample data, plots and the whole `python/tests` with it. `DEVELOPMENT.md` and `QUICKSTART.md` give the same commands.
  - **Files**: `setup.sh`, `docs/DEVELOPMENT.md`, `docs/QUICKSTART.md`
  - **Tests**: `bash -n setup.sh`; not run end to end in the review (it would reinstall the existing `.venv`)
- **Closing a tab left its file load running**: closing a viewer aborted its plots but not the info run of a file still loading (it had no operation ID), so `get_data_info.py` went on for up to 5 minutes (`DATA_INFO_TIMEOUT_MS`) and its result was discarded. Each load now gets an operation ID (`info-<panel>-<n>`), tracked with the panel's plots and aborted on dispose; `DataProcessor.abortPlot` is renamed `abortOperation` (the webview's `abortPlot` message is unchanged).
  - **Files**: `src/panel/UIController.ts` (`runningOperations`), `src/python/DataProcessor.ts` (`getDataInfo` operation ID, `abortOperation`)
  - **Tests**: `test/suite/ui/UIController.test.ts` (closing during a load aborts the info run), `test/suite/pythonManager.test.ts` (a real slow process started through `getDataInfo` is killed by `abortOperation`)
- **README regenerated without a timestamp**: the README was regenerated during the release review without `--no-timestamp`, so the `readme` step of `paranoia.sh` (CI) failed on the "Generated on" line. Regenerated with `--no-timestamp`; `CLAUDE.md`, `PUBLISHING.md` and `GETTING_STARTED.md` now give the command with the flag (the cause: `CLAUDE.md` gave it without).
  - **Files**: `README.md`, `CLAUDE.md`, `docs/PUBLISHING.md`, `docs/v0.13/GETTING_STARTED.md`
  - **Tests**: `./paranoia.sh --only readme` passes
- **Group and variable names could not be selected**: the styling refresh gave every collapsible title (`details > summary`) `user-select: none`. Group cards, variable rows (name, dims, dtype, size), section titles and attribute tree keys are all `<summary>` rows, so their text could no longer be highlighted and copied. The rule is removed: the text of every title can be selected again (a plain click still folds / unfolds).
  - **Files**: `src/panel/webview/styles.css`
  - **Tests**: `test/suite/ui/WebviewAssets.test.ts` (the stylesheet never contains `user-select: none`)
- **Paranoia e2e failed once kerchunk was installed in the extension's environment**: the first Kerchunk test of the e2e suite S2 (clean error without `kerchunk`, then interpreter switch) ran on the backend interpreter of the QA harnesses, the extension's own environment when it exists. After **Install kerchunk** on the error page (new in this release) put `kerchunk` there, `qa-e2e` failed on its precondition. The test now has its own interpreter, `SDV_NO_KERCHUNK_PYTHON`: `paranoia.sh` passes the backend interpreter when it has no `kerchunk`, else builds or reuses `artefacts/backend-env` (like the extension's environment, rebuilt if `kerchunk` ever gets in). The extension's environment is never modified.
  - **Files**: `paranoia.sh` (`build_backend_env`, `no_kerchunk_python`), `scripts/qa/e2e/paths.cjs`, `scripts/qa/e2e/suite/helpers.cjs`, `scripts/qa/e2e/suite/s2_kerchunk.test.cjs`, `scripts/qa/e2e/runner.cjs`, `scripts/qa/README.md`, `docs/DEVELOPMENT.md`
  - **Tests**: `./paranoia.sh --only env,compile,package,qa-e2e` with `kerchunk` in the extension's environment

### Security

- **HTML injection from file metadata**: variable, coordinate, dimension and group names, dims strings and error messages were inserted into the webview with `innerHTML` unescaped, and the webview could ask the extension to run **any** VS Code command with any arguments (`executeCommand`) — a crafted NetCDF/Zarr variable name could run commands when the file was opened. All file-derived values are now escaped (xarray's own HTML repr excepted), names are no longer used in CSS selectors, the page has a **Content-Security-Policy** (no inline scripts or `onclick` handlers), the host only runs the three commands the webview needs, and plot file names from the webview must be relative paths without `..`.
  - **Files**: `src/panel/webview/**`, `src/panel/HTMLGenerator.ts`, `src/panel/UIController.ts`
  - **Tests**: `test/suite/ui/webviewScript.test.ts`, `test/suite/ui/webviewExport.test.ts`, `test/suite/ui/UIController.test.ts`

- **Package install arguments from the webview** (QA H1): the allowlisted install command passed whatever the webview sent to `pip install` / `uv pip install`, options included (`--index-url http://…`). Only exploitable with script execution in the webview, which the CSP and escaping prevent; each package must now be a requirement specifier (`name`, `name[extra]`, version constraints), else nothing runs.
  - **Files**: `src/python/PythonManager.ts` (`isRequirementSpecifier`, `installPackages`)
  - **Tests**: `test/suite/pythonManager.test.ts`

### Upgrade / breaking notes

- **Requires zarr-python ≥ 3** when using **xarray ≥ 2026.4.0**. Users on **zarr 2.x** must upgrade (`pip install "zarr>=3"`) or pin an older xarray — the extension surfaces **`zarr>=3`** in missing-package messages.
- **Extension uv environment** (`useExtensionOwnEnvironment`) is **deleted and rebuilt automatically** once at the first start of v0.13 (new pins: xarray, zarr, h5netcdf, eccodeslib); this needs network access and takes a few minutes. Users of the Python extension's interpreter or `overridePythonInterpreter` must upgrade those packages themselves.
- **Kerchunk** is opt-in (`pip install kerchunk`); ordinary JSON editors are unaffected.
- **Python imports**: code importing from `get_data_info` must use the `sdv_backend` modules; `create_plot` / `get_file_info` take `PlotOptions` / `InfoOptions`. The CLI (`python/get_data_info.py info|plot ...`) and its JSON output are unchanged.
- **Webview protocol**: requests `getDataInfo`, `getCurrentFilePath`, `updateHeaders` and events `uiStateChanged`, `pythonEnvironmentChanged` are removed; `executeCommand` only accepts the extension's show-logs / show-settings / install-packages commands. Only matters for code that drove the webview directly.
- **JSON output**: numeric attributes are numbers / arrays instead of strings; the xarray encoding moves from `__xarray_encoding.*` keys of `attributes` to `encoding` (variables, coordinates) and `encoding_flattened` (groups); `datetime_variables` only lists real datetime variables; `h5py` no longer appears in `available_engines`.
- **Time Controls removed**: settings `globalTimeControls` / `groupTimeControls` are gone (a value left in `settings.json` is ignored); subset time with **Dimension Slices** (`0:24:2`).
- **Building from source** requires `npm run compile` (now also bundles the webview with esbuild); the webview source is `src/panel/webview/*.ts`.
- Apart from the removals above, existing plot flows keep the same webview messages; new CLI flags (`--netcdf-engine-order`, `--open-as-kerchunk`, `--facetgrid-figsize`, etc.) are additive.

### Not shipped (see `docs/v0.13/OUT_OF_SCOPE.md`)

- pyfive last-resort HDF5 reader (P1.4), OME-Zarr (P2.1), Sentinel SAFE re-implementation (P2.2), HDF4 `.hdf` (P2.4), NWB/FITS, STAC/OPeNDAP, Icechunk UX, Dask/expression arrays.

## [0.12.1] - 2026-09-14

### Fixed

- **Export Webview Content — unstyled output**: Exported HTML was rendered without any styling (default serif font on a white background) and ignored `webviewExportTheme`. Since v0.12.0 the webview loads its CSS/JS over `asWebviewUri` (`vscode-resource`) URLs, which resolve to nothing outside VS Code, and `ThemeManager` still looked for the now-absent `<style id="scientific-data-viewer-style">` anchor to inject theme variables. The export now inlines `styles.css` and `webview-script.js` before writing the file.
  - **Files**: `src/panel/HTMLGenerator.ts`, `src/panel/ThemeManager.ts`, `src/panel/UIController.ts`
  - **Tests**: `test/suite/ui/webviewExport.test.ts`
  - **Release notes**: `docs/RELEASE_NOTES_0.12.1.md`
- **Export Webview Content — dropped theme variables**: The exporter discarded the `<html>` inline style holding VS Code's `--vscode-*` custom properties and replaced it with a hardcoded set of 19 colors. Every other variable — including the sizes VS Code added with its size registry — was lost. The captured variables are now carried over and the selected export theme is merged on top of them.
  - **Files**: `src/panel/ThemeManager.ts`
- **Export Webview Content — theme kind rewriting**: The `vscode-dark` / `vscode-light` swap used quoted string replacement over the whole document. It missed `<body>` tags carrying extra classes (`vscode-reduce-motion`, `vscode-using-screen-reader`) and left `vscode-high-contrast` untouched. The theme kind class and `data-vscode-theme-*` attributes are now rewritten on the `<body>` tag only, so the xarray repr follows the exported theme.
  - **Files**: `src/panel/ThemeManager.ts`

## [0.12.0] - 2026-07-01

### Added

- **README generator**: `scripts/generate_readme.py` builds `README.md` from `package.json` (commands, settings, languages, version) and prose in `docs/documentation.json` (features, usage, troubleshooting). Settings tables use each setting’s `markdownDescription` (fallback `description`) from the manifest. Regenerate with `python scripts/generate_readme.py --no-timestamp` before commit/publish; banner records generation time unless `--no-timestamp` is passed.
  - **Files**: `scripts/generate_readme.py`, `docs/documentation.json`, `README.md`
- **NASA CDF as its own language**: `.cdf` files use language id `cdf` and custom editor `cdfEditor` instead of sharing the NetCDF language/editor, matching `cdflib` handling in `get_data_info.py`.
  - **Files**: `package.json`, `src/extension.ts`, `test/suite/extension.test.ts`
- **Extension virtual environment — package visibility and verbose uv logging**: Information view lists installed package versions (`name: version`) via `uv pip list --format=json`. Package updates pass `--upgrade` to `uv pip install`. uv commands run with `-v`; the output channel logs the full command, streamed stdout/stderr, versions before/after install or upgrade, and outdated required packages (`uv pip list --outdated`).
  - **Files**: `src/python/ExtensionVirtualEnvironmentManager.ts`, `src/python/ExtensionVirtualEnvironmentManagerUI.ts`
- **Sample data**: `sample-data/unordered_groups.nc` (unordered dimension groups for Issue #140 / `orderGroupsAlphabetically` testing).
  - **Files**: `python/create_sample_data.py`
- **Issue #131** (focused scope): Observability and lighter defaults without persistent worker, lazy reprs, or metadata cache.
  - **Performance logging**: `PerformanceTimer` logs stage timings (`⏱️`) across the load path — `setHtml`, Python init, `getDataInfo`, `python-exec`, `postMessage`. Check the **Scientific Data Viewer** output channel.
  - **Outline toggle**: `scientificDataViewer.outlineEnabled` (default **on**); Explorer pane hidden via `package.json` `when` clause when disabled (no empty pane / data-provider error). **Reload the window** after toggling.
  - **Issue #140 — Order groups alphabetically**: `scientificDataViewer.orderGroupsAlphabetically` (default **on**). When off, multi-group DataTree paths keep file order instead of alphabetical sort.
  - **Show xarray encoding attributes**: `scientificDataViewer.showXarrayEncodingAttributes` (default **on**). When off, omits `__xarray_encoding.*` entries from group, coordinate, and variable attribute tables.
  - **External webview assets**: Webview JS and CSS loaded via `asWebviewUri` from `src/panel/webview/` instead of inlined in every panel HTML document (~174 KB). Dev mode appends a cache-buster query param. Falls back to inline when `asWebviewUri` is unavailable (e.g. unit tests).
  - **Release notes**: `docs/RELEASE_NOTES_0.12.0.md`; linked from `README.md`.
  - **Files**: `src/common/PerformanceTimer.ts`, `src/python/PythonManager.ts`, `src/python/DataProcessor.ts`, `src/panel/UIController.ts`, `src/panel/HTMLGenerator.ts`, `src/DataViewerPanel.ts`, `src/common/config.ts`, `package.json`, `docs/RELEASE_NOTES_0.12.0.md`
  - **Tests**: `test/suite/common/PerformanceTimer.test.ts`, `test/suite/python/displayFeatureFlags.test.ts`, `config.test.ts`, `python/test_display_feature_flags.py`

### Changed

- **Outline group order**: Explorer outline group headers follow the same order as the webview Data Groups table (`dimensions_flattened`), including when `scientificDataViewer.orderGroupsAlphabetically` is toggled.
  - **Files**: `src/outline/HeaderExtractor.ts`, `test/suite/outline/HeaderExtractor.test.ts`
- **Settings documentation**: Removed `settingNotes` from `docs/documentation.json`; enriched `markdownDescription` in `package.json` for settings that lacked detail (e.g. `globalDimensionSlices`, `groupDimensionSlices`, plot controls).
- **`outlineEnabled` setting**: Description states that a **window reload** is required after toggling (sidebar pane and tree provider register at activation).
- **`getExtensionConfigForWebview()`**: Exposes `outlineEnabled` to the webview.
- **`HTMLGenerator`**: Serves external `<link>` / `<script src>` when the webview supports `asWebviewUri`; `localResourceRoots` includes `src/panel/webview`.

### Fixed

- **Outline refresh on panel activation**: After data reload or settings change, activating a viewer panel rebuilds the outline from fresh `dataInfo` instead of only switching cached headers.
  - **Files**: `src/DataViewerPanel.ts`
- **Healthcheck — open panes**: Zero open Scientific Data Viewer panes is reported as **healthy** (informational), not a warning.
  - **Files**: `src/common/HealthcheckManager.ts`

## [0.11.2] - 2026-06-18

### Added

- **Issue #136**: Degraded mode when CF time decoding fails. `open_datatree` / `open_dataset` first use `decode_cf=True`; on `unable to decode time units`, the extension retries with `decode_cf=False` so NetCDF files with invalid datetime `units` still open.
  - **Files**: `python/get_data_info.py`, `src/panel/webview/webview-script.js`, `src/types.ts`
  - **UI**: File Information shows `Mode: degraded (decode_cf=False)` when the fallback was used.
  - **Sample data**: `python/create_sample_data.py` adds `sample-data/broken_datetime_variable.nc` for manual testing.
- **Issue #137**: Escape HTML in flat attribute displays (`renderGroupAttributes`, `renderVariableAttributes`) via existing `escapeHtml()` so values such as compound-dtype `__xarray_encoding.dtype` strings (with `<i4`, `<f4`, etc.) are not truncated by the browser.
  - **Sample data**: `sample-data/compound_dtype_variable.nc` (NumPy structured-array pets example).
  - **Files**: `src/panel/webview/webview-script.js`, `python/create_sample_data.py`, `python/test_compound_dtype_sample.py`

## [0.11.1] - 2026-04-07

### Fixed

- **`add_legend` on generic `DataArray.plot`**: When the UI or CLI enabled `add_legend` and parameters such as **`col_wrap`** forced the user-provided **`slices_only`** path, kwargs were passed to xarray’s generic `.plot()`, which can route to **`pcolormesh`** (`QuadMesh`). Matplotlib rejects **`add_legend`** there ([issue #134](https://github.com/etienneschalk/scientific-data-viewer/issues/134)). The dispatcher now strips **`add_legend`** unless **`hue`** is set, matching the existing **`plot.imshow`** guard.
  - **Files**: `python/get_data_info.py`
- **Non-regression**: Case **25** in `python/non_regression_test_plot.py` covers **`col_wrap` + `add_legend`** on a **3D** subset without **`cmap`**.

## [0.11.0] - 2026-03-24

### Breaking

- **Python 3.10+ required** to run and parse checked-in **`python/*.py`** scripts after Ruff **pyupgrade** fixes (**UP006** PEP 585: `list[...]` / `dict[...]` instead of `typing.List` / `Dict`; **UP007** PEP 604: `X | Y` instead of `Union` / `Optional`). Older interpreters cannot parse PEP 604 union syntax in source. **`pyproject.toml`** `target-version` is now **`py310`**. See [Ruff UP006](https://docs.astral.sh/ruff/rules/non-pep585-annotation/) and [UP007](https://docs.astral.sh/ruff/rules/non-pep604-annotation-union/) and **v0.11.0 release notes**.

### Added

- **Plot kwargs** (Python `create_plot`, CLI, extension passthrough): **`vmin`**, **`vmax`**, **`add_colorbar`** (default true; CLI `--no-add-colorbar`), **`add_legend`** (default false; CLI `--add-legend`). Colorbar/legend/vlim apply only on compatible xarray paths; histograms use a restricted kwarg set; `add_legend` is not passed to `plot.imshow` without `hue`.
  - **Files**: `python/get_data_info.py`, `src/python/DataProcessor.ts`, `src/panel/UIController.ts`
- **Webview plot controls** for those kwargs: **vmin** / **vmax** inputs on the **cmap** row; **add_colorbar** and **add_legend** checkboxes on the same row as **xincrease** / **yincrease** / **robust** (defaults: colorbar on, **add_legend on** in the UI to mirror typical xarray `plot` defaults on supported plot kinds; Python CLI still omits `--add-legend` unless passed). Global and **group** plot sections stay in sync; inheritance matches other plot parameters (group overrides when the group section is in use). **col_wrap** and **bins** control widths were halved for a tighter layout. **Files**: `src/panel/HTMLGenerator.ts`, `src/panel/webview/webview-script.js`, `src/panel/webview/styles.css`, `src/panel/communication/MessageTypes.ts`
- **`python/non_regression_test_plot.py`**: Visual regression cases for Issue #117 (00–06), extras (10–18), and vlim/legend (20–24); writes `summary.txt` + `summary.md` under `sample-data/non_regression_test_plot/v<version>/` (version from `package.json`).
- **`setup.sh`**: Runs the non-regression plot script after `create_sample_data.py` (non-fatal on failure).
- **Plot API analysis tooling/docs**: Added `python/generate_xarray_plot_design_doc.py` (AST parser for xarray `dataarray_plot.py`) plus `docs/XARRAY_PLOT_GUI_DESIGN.md` (data-only) and `docs/XARRAY_PLOT_GUI_DESIGN_llm_interpretation.md` (design suggestions). This is the baseline for maintainable Plot UI improvements aligned with xarray API evolution.

### Changed

- **Plotting architecture** (`python/get_data_info.py`): `PlotKwargsBundle`, `XarrayPlotDispatcher`, strategy registries for user-provided and auto plot branches; histograms use **`hist_kwargs()`** so non-hist keys are not passed to `plot.hist`.
- **Python typing (Ruff `--unsafe-fixes`)**: Modernized annotations across `python/` (PEP 585/604). **`create_sample_data.py`**: optional **zarr** / **rioxarray** checks use `importlib.util.find_spec` / `importlib.import_module` instead of unused imports; removed dead assignments surfaced by Ruff; hyphen-minus in docstrings/comments (RUF002/RUF003). **Notebooks** under `python/`: minor lint-driven edits (e.g. `print` instead of bare display expressions).

### Fixed

- **robust** (and other imshow-only kwargs) are merged into **every** `DataArray.plot.imshow(...)` path; previously some imshow calls omitted them so the rendered image did not match logs.

## [0.10.1] - 2026-03-18

### Added

- **Issue #126**: Configurable timeout for matplotlib plot generation.
  - **Problem**: The plot timeout was hardcoded; users could not wait longer for expensive plots (e.g. large datasets) without manually slicing first.
  - **Solution**: New setting `scientificDataViewer.plotTimeoutMs` (milliseconds, default 20000, min 1000, max 600000). The same value is used for the webview client timeout (when the UI shows "timed out" and sends abort) and the server-side timeout (when the backend kills the Python process), so behaviour is consistent. Increase the value (e.g. 120000 for 2 minutes) when you want a quicklook on huge data without slicing.
  - **Files modified**: src/common/config.ts (`PLOT_TIMEOUT_MS`, `getPlotTimeoutMs()`, `getExtensionConfigForWebview()` includes `plotTimeoutMs`), package.json (new setting), src/panel/UIController.ts (pass `getPlotTimeoutMs()` to DataProcessor.createPlot), src/panel/webview/webview-script.js (globalState.plotTimeoutMs from config, passed to createPlot; effective timeout clamped and used for abort).

### Fixed

- **Issue #101**: Webview export could put the pane into an error state ("Request timeout: exportWebview") when the user did not click any button on the "Webview content exported successfully" popup. The handler was awaiting the file-action dialog, so the response to the webview was delayed until the user chose Open/Reveal or the popup was dismissed; if the user ignored the popup, the webview request eventually timed out. The handler now returns success to the webview immediately after writing the file and shows the notification without awaiting it, so ignoring the popup no longer causes a timeout error. **Files modified**: src/panel/UIController.ts (handleExportWebview: call showFileActionDialog without await, .catch for logging).

- **Issue #128**: Colormap (cmap) from Group Plot Controls and Global Plot Controls was ignored; plots always used the default (e.g. viridis).
  - **Cause**: In the user-provided plot branch (when dimension slices, facet row/col, or other plot params are set), the backend used `_kwargs_for_plot()` which strips `cmap` and only called generic `var.plot()`, never `var.plot.imshow()`, so the selected cmap was never applied.
  - **Solution**: In the user-provided branch, when the variable is 2D+ and a cmap is set, the backend now calls `var.plot.imshow()` with the chosen cmap (and aspect/size/col_wrap as needed) so the colormap from group or global controls is applied. Auto-plot branch was already correct.
  - **Files modified**: python/get_data_info.py (user-provided branch uses plot.imshow with \_imshow_kw/\_plot_imshow_kw when 2D+ and cmap set; col_wrap passed through; logging improved), src/python/DataProcessor.ts (log colormap sent when creating plot).

### Changed

- **Logging**: Plot and extension logs now reflect actual cmap usage: Python logs when cmap is applied via `plot.imshow()`, which colormap is used in the auto branch, and DataProcessor logs the colormap sent to the backend when creating a plot.

## [0.10.0] - 2026-03-17

### Added

- **Issue #120**: Collapsible nested attributes view for Zarr and other formats
  - **Problem**: Zarr (and similar formats) store attributes in JSON (e.g. `.zattrs`). The SDV view showed only one level of attributes; nested structures were hard to read.
  - **Solution**: New optional **Nested Attributes View** (feature flag `scientificDataViewer.nestedAttributesView`, default `false`). When enabled, group attributes are rendered as an expandable/collapsible tree so users can browse the full nested structure. Supports nested objects and arrays.
  - **Files modified**:
    - src/common/config.ts — `NESTED_ATTRIBUTES_VIEW`, `getNestedAttributesView()`, `getExtensionConfigForWebview()` so the webview receives a plain config object with all feature flags
    - package.json — new setting `scientificDataViewer.nestedAttributesView`, version 0.10.0
    - src/panel/UIController.ts — use `getExtensionConfigForWebview()` in `handleGetExtensionConfig()`
    - src/panel/webview/webview-script.js — `renderAttributesTree()`, and in `renderGroup()` use tree when `nestedAttributesView` is true
    - src/panel/webview/styles.css — `.attributes-tree-node`, `.attribute-tree-summary`, `.attributes-tree-children` for tree styling
  - **Test data**: python/create_sample_data.py — `create_sample_zarr_deeply_nested_attributes()` creates `sample_zarr_deeply_nested_attrs.zarr` with 5–10 levels of nested `.zattrs` for regression and manual testing.
  - **Upstream**: Release notes document the need for improved representation of nested attributes in xarray; users may open or support a feature request on the xarray project.

### Changed

- Extension config sent to the webview is now a plain object built via `getExtensionConfigForWebview()` (including `nestedAttributesView`) instead of the raw WorkspaceConfiguration, so the webview reliably receives all feature flags.

## [0.9.0] - 2026-03-09

### Changed

- **Time Controls disabled by default:** The former **Global Time Controls** and **Group Time Controls** (datetime variable select, start/end time) are now **off by default**. Use the new **Dimension Slices** feature instead to subset by index or slice (including time dimensions) via `isel()`; it is data-agnostic and easier to maintain. You can re-enable Time Controls in settings (`scientificDataViewer.globalTimeControls`, `scientificDataViewer.groupTimeControls`) if you prefer the datetime start/end UI.

### Added

- **Issue #102**: Scalar and small array values are now computed and displayed for variables and coordinates
  - **Problem**: Small variables (e.g. single-value time coordinates after interpolation) showed only shape/dtype/size, not the actual value
  - **Solution**: When a variable or coordinate is at or below 1000 bytes (`SMALL_VARIABLE_BYTES`), its values are loaded and shown in the UI (truncated to 500 chars)
  - **Files Modified**:
    - python/get_data_info.py - `VariableInfo`/`CoordinateInfo` optional `display_value`, `_format_small_value()`, `create_variable_info`/`create_coord_info` set `display_value` when under threshold
    - src/types.ts - optional `display_value` on variable/coordinate items
    - src/panel/webview/webview-script.js - render `display_value` in variable/coordinate details; src/panel/webview/styles.css - `.variable-display-value` styling

- **Issue #117**: Select and slice dimensions in the UI before plotting (xarray-style isel and faceting)
  - **Problem**: Users could not subset data by dimension index/slice or create faceted plots from the UI
  - **Solution**: New "Dimension Slices" section in plot controls: one text input per dimension (Python slice syntax, e.g. `0:24:2`, `100:120`, or `130`), plus Facet row/Facet col, **col_wrap** (positive integer), **x, y, hue** dropdowns, **x increase / y increase** checkboxes, **Aspect / Size** inputs, **Robust** checkbox, and **cmap** text input. Slices are applied as `var.isel(...)` before time filtering and plotting; row/col override default faceting dimensions for 3D/4D plots; col_wrap, x/y/hue and other options map to [xarray plot kwargs](https://docs.xarray.dev/en/latest/user-guide/plotting.html). The section includes a link to the xarray plotting guide.
  - **Files Modified**:
    - src/panel/communication/MessageTypes.ts - `CreatePlotRequest`: `dimensionSlices`, `facetRow`, `facetCol`, `colWrap`, `plotX`, `plotY`, `plotHue`, `xincrease`, `yincrease`, `aspect`, `size`, `robust`, `cmap`
    - python/get_data_info.py - `_parse_dimension_slice_spec`, `_parse_dimension_slices`, `create_plot()` args and isel application, CLI `--dimension-slices` (JSON), `--facet-row`, `--facet-col`, `--col-wrap`, `--plot-x`, `--plot-y`, `--plot-hue`, `--xincrease`, `--yincrease`, `--aspect`, `--size`, `--robust`, `--cmap`
    - src/python/DataProcessor.ts, src/panel/UIController.ts - pass through new params
    - src/panel/HTMLGenerator.ts - Dimension Slices section (incl. link to xarray plotting); src/panel/webview/webview-script.js - `populateDimensionSlices`, `getDimensionSlicesState`, createPlot payload; src/panel/webview/styles.css - dimension-slices-section styling
  - **Experimental**: The improved plotting experience (Dimension Slices, faceting, and related options) is still experimental. Feedback on bugs or inconsistent behaviour is welcome.
  - **Why global and per-group, not per-variable:** Plot parameters (dimension slices, facet row/col, x/y/hue, etc.) are scoped at **global** and **per-group** level to avoid overloading the UI. We assume that within a group you often want to use the same dimension selection for several variables; per-variable plot parameters may be added in a later release only if the need is clearly felt.
  - **Global vs. group inheritance:** Per-field inheritance: for each plot parameter, group value when set (non-empty), else global, so the two can be mixed. Empty/"None" in group selectors falls back to global. Only **dimension slices** are atomic (whole group set or whole global).

  - **Future**: Additional plotting options (e.g. line-plot specifics, step plots, colormap) may be added in later releases based on the [xarray plotting guide](https://docs.xarray.dev/en/latest/user-guide/plotting.html); not included in this release to avoid overloading the UI.

- **Issue #121**: Log full executable command for copy-paste
  - _Note: Finally implemented in 0.8.2_
  - **Problem**: When debugging (e.g. package check on Windows), users had to manually reconstruct the full command from separate log lines
  - **Solution**: Extension now logs a single copy-pasteable command line when executing a Python script (e.g. package check or get_data_info)
  - **Files Modified**:
    - src/python/PythonManager.ts - In `executePythonFileUnchecked()`, log `🐍 📜 Full command (copy-paste): <pythonPath> <scriptPath> <args...>` on one line

### Fixed

- **Issue #125**: File path bug when path contains spaces
  - **Problem**: Opening a supported file (e.g. NetCDF) from a path with spaces caused the extension to pass literal double quotes to get_data_info.py. Python then saw the file extension as `.nc"` instead of `.nc`, leading to "Missing dependencies for Unknown files".
  - **Solution**: Stopped wrapping file paths and other arguments in quotes when calling the Python script. The extension uses `child_process.spawn` with `shell: false`, so arguments are passed as an array and the OS handles spaces; adding quotes made the quote characters part of the path string.
  - **Files Modified**: src/python/DataProcessor.ts - removed quoteIfNeeded() for filePath, scriptPath, and all plot/option arguments passed to get_data_info.py

## [0.8.2] - 2026-03-05

### Added

- **Debug**: Full executed command line is now logged when running Python scripts (e.g. package check), so it can be copy-pasted to reproduce issues locally
  - **Files Modified**: src/python/PythonManager.ts

### Fixed

- **Issue #118** (root cause): Package availability check and Python script stdout/stderr broken on Windows since v0.8.0
  - **Where it was introduced**: In v0.8.0, [PR #110](https://github.com/etienneschalk/scientific-data-viewer/pull/110) (Issue #97 – kill Python on plot timeout) added `detached: true` to the spawn options so the process group could be killed with `process.kill(-pid)`. On Windows, Node.js does not connect a detached child’s stdout/stderr to the parent’s pipes, so the extension received empty output for any script (package check, getDataInfo, and plots). See e.g. [Node.js spawn detached breaks pipe capture on Windows](https://github.com/openclaw/openclaw/issues/18739).
  - **Why get_data_info seemed to work**: getDataInfo only runs when the extension is “ready,” which requires the package check to have succeeded first. On Windows the package check failed (empty stdout), so the env never became ready and getDataInfo was never called in the failing scenario.
  - **Solution**: Spawn Python with `shell: false` so the child process is the Python executable directly (no shell in between). Then (1) stdout/stderr are always captured on all platforms; (2) we never use `detached`, so the Windows pipe issue is avoided; (3) on timeout/abort we kill the single child with `childProcess.kill('SIGTERM')`, which still satisfies Issue #97 (no orphan Python process). No regression for the plot-timeout kill behavior.
  - **Additional hardening**: Windows fallback interpreter order now tries `python` before `python3` to avoid the Windows Store stub; package-check script uses line-buffered stdout and top-level try/except with `_error` JSON on exception; extension sets `PYTHONUNBUFFERED=1` and logs stderr when stdout is empty.
  - **Files Modified**:
    - src/python/PythonManager.ts – spawn with `shell: false`, no `detached`; abort via `childProcess.kill()`; Windows commonPaths order; stderr log when stdout empty
    - python/check_package_availability.py – line buffering, try/except and `_error` payload

- **CI**: Extension debug/info logs from the test child process are now visible in the test (and CI) log. The test runner passes `SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS=1` into the spawned VS Code process; the Logger writes all levels to stderr when that is set (and skips the console fallback so INFO and above are not duplicated), so the test runner forwards them once and they appear in the job output.
  - **Files Modified**:
    - test/runTest.ts – `extensionTestsEnv: { SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS: '1' }`, plus `--no-sandbox` and `--disable-gpu` in launchArgs
    - src/common/Logger.ts – when env var set, write only to `process.stderr` (skip console) so child logs are visible in CI without duplication

### Files changed since main (0.8.2 release)

| File                                   | Modification                                                                                                                                                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/pr-validation.yml`  | CI matrix: added `windows-latest`; job name includes `matrix.os` and Node version; `fail-fast: false`; separate steps for Linux vs Windows (virtual display setup, run tests).                                              |
| `CHANGELOG.md`                         | New 0.8.2 section: Added (debug command line, CI verbose logs), Fixed (Issue #118), and this file list.                                                                                                                     |
| `README.md`                            | Version set to 0.8.2; added known-issue callout for Windows uv; renumbered “Common issues” (1→2, 2→3, …).                                                                                                                   |
| `docs/RELEASE_NOTES_0.8.2.md`          | New file: release notes for 0.8.2 (Windows fix, CI debug logs).                                                                                                                                                             |
| `package.json`                         | Version 0.8.1 → 0.8.2.                                                                                                                                                                                                      |
| `package-lock.json`                    | Version 0.8.1 → 0.8.2.                                                                                                                                                                                                      |
| `python/check_package_availability.py` | `_log()` helper; line-buffered stdout/stderr; try/except with JSON `_error` on exception; DEBUG/INFO logging; type hints.                                                                                                   |
| `src/common/Logger.ts`                 | When `SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS=1`, write only to `process.stderr` (skip console) so test/CI shows extension logs once, no duplication.                                                                           |
| `src/python/PythonManager.ts`          | Spawn Python with `shell: false`, no `detached`; log full command line; abort via `childProcess.kill()`; Windows `commonPaths` try `python` before `python3`; log stderr when stdout empty; PID check and cleanup in abort. |
| `test/runTest.ts`                      | `launchArgs`: add `--no-sandbox`, `--disable-gpu`; `extensionTestsEnv`: set `SCIENTIFIC_DATA_VIEWER_VERBOSE_LOGS=1` so child emits logs to stderr.                                                                          |

## [0.8.1] - 2026-02-25

### Added

- **Issue #116**: Support for `.grb2` file extension (GRIB2 format)
  - **Problem**: Users with `.grb2` files could not load them in the viewer; only `.grib`, `.grib2`, and `.grb` were recognized
  - **Solution**: Added `.grb2` to all GRIB-related contributions (context menus, language, custom editor selector), webview supported extensions, and Python backend format/engine mapping
  - **Files Modified**:
    - package.json - Menus, languages.grib.extensions, customEditors.gribEditor.selector
    - src/panel/webview/webview-script.js - SUPPORTED_EXTENSIONS_HARDOCDED
    - python/get_data_info.py - SUPPORTED_EXTENSIONS, SupportedExtensionType, FORMAT_ENGINE_MAP, FORMAT_DISPLAY_NAMES

### Fixed

- **Issue #115**: Extension failed to initialize when "use own environment" (uv) was enabled and a previous install had left an existing uv env in globalStorage (e.g. after uninstall then reinstall)
  - **Problem**: `uv venv` failed with "A virtual environment already exists at ... Use `--clear` to replace it", blocking creation of the extension's virtual environment
  - **Solution**: Pass `--clear` when creating the virtual environment with `uv venv` so an existing env at the same path is replaced instead of causing failure
  - **Files Modified**:
    - src/python/ExtensionVirtualEnvironmentManager.ts - Added `--clear` to `uv venv` arguments in `uvCreateVirtualEnvironment()`

### Attempted to fix

- **Issue #118**: Package availability check could fail on Windows when using the extension's own (uv) environment, with "Invalid response format" and "Missing core packages"
  - **Problem**: When Node spawns the Python package-check script and reads its stdout via a pipe, Windows uses full buffering for the pipe. The script's small JSON output could stay in the buffer and not be flushed before the process exited, so the parent received empty or incomplete stdout and JSON parsing failed.
  - **Solution**: (1) In the package-check script, use `print(..., flush=True)` so stdout is flushed to the pipe immediately on Windows. (2) Added debug logging of the raw package-check result to simplify diagnosis if issues persist.
  - **Files Modified**:
    - python/check_package_availability.py - `print(json.dumps(availability), flush=True)`
    - src/python/PythonManager.ts - debug/error logging for package check result

## [0.8.0] - 2025-12-11

### Added

- **Publishing Script**: New `publish.sh` script for manual extension publishing to both VS Code Marketplace and Open VSX Registry
  - **Version Consistency Checks**: Validates CHANGELOG entry, release notes file, git branch, and git tag
  - **Automatic CHANGELOG Date Update**: Replaces `UNRELEASED` with current date and offers to commit the change
  - **Git Tag Management**: Offers to create and push version tag with user confirmation
  - **Environment Validation**: Checks Node.js 22+ and Python 3.13+ versions before publishing
  - **Dual Marketplace Publishing**: Publishes to both VS Code Marketplace (via `vsce`) and Open VSX (via `ovsx`)
  - **Dry-run Mode**: Test the publishing process without actually publishing (`--dry-run`)
  - **Files Added**:
    - publish.sh - Manual publishing script with comprehensive checks
    - docs/DRAFT_AUTOMATED_PUBLISHING.md - Documentation for future GitHub Actions automated publishing

### Fixed

- **Issue #99**: Fixed "Format: Unknown" always shown in the File Information section
  - **Root Cause**: The webview was looking for `data.format` which was never set by the Python backend; the format name is stored in `format_info.display_name`
  - **Solution**: Updated `renderFileInformation()` to use `format_info.display_name` as fallback when `format` is not set
  - **Files Modified**:
    - src/panel/webview/webview-script.js - Use format_info.display_name for format display

- **Issue #103**: Fixed hardcoded viridis colormap preventing xarray from using appropriate colormaps
  - **Problem**: All plots used hardcoded `cmap="viridis"`, which is inappropriate for diverging data (e.g., data centered around zero)
  - **Solution**: Removed hardcoded colormap parameter to let xarray automatically determine the appropriate colormap based on data characteristics
  - **Files Modified**:
    - python/get_data_info.py - Removed `cmap="viridis"` from all plot.imshow() calls

- **Issue #108**: Fixed attributes being truncated in text representations
  - **Root Cause**: xarray display options had `display_expand_attrs=False` and `display_expand_data=False` applied to text representations, causing attributes and data to show only counts (e.g., `Attributes: (3)`) instead of actual values
  - **Solution**: Updated `XR_TEXT_OPTIONS` to use `display_expand_attrs=True` and `display_expand_data=True` for text representations, ensuring full attribute and data display
  - **HTML Unaffected**: HTML representations retain collapsed attributes since users can interactively expand them
  - **Files Modified**:
    - python/get_data_info.py - Fixed xarray display options for text representations

- **Issue #97**: Fixed resource-intensive plotting processes that timeout but are not killed
  - **Problem**: When plotting large datasets, the request would timeout in the webview but the Python process continued running indefinitely, consuming system resources
  - **Solution**: Implemented two-layer timeout architecture with proper process termination
  - **Features Added**:
    - **Process Tracking**: PythonManager now tracks active processes with unique operation IDs
    - **Process Group Killing**: Uses `detached: true` and negative PID to kill entire process groups, ensuring both shell and Python child processes are terminated
    - **Client-side Timeout (15s)**: Webview timeout provides quick user feedback and sends abort request
    - **Server-side Timeout (20s)**: Safety net that kills processes even if the user closes the tab before client timeout fires
    - **Cancel All Button**: New button appears during Plot All operations, showing count of active operations
    - **Concurrency Limiting**: Plot All now processes max 5 plots simultaneously, leaving resources for cancel operations
    - **Cancellation Flag**: Queued plots are skipped when Cancel All is clicked
  - **Files Modified**:
    - src/python/PythonManager.ts - Process tracking, server-side timeout, abortProcess(), abortAllProcesses()
    - src/python/DataProcessor.ts - Added timeout parameter to createPlot()
    - src/panel/UIController.ts - Added abortPlot message handler
    - src/panel/webview/webview-script.js - Client-side timeout, Cancel All button, concurrency limiting
    - src/panel/HTMLGenerator.ts - Cancel All button HTML
    - src/panel/webview/styles.css - Cancel button styling
    - python/create_sample_data.py - Added large 4D NetCDF test file generator

## [0.7.0] - 2025-12-04

### Added

- **Timestamp Variable Selection and Time Range Filtering**: Comprehensive support for datetime variable selection and time-based filtering (Issue #106)
  - **Automatic Datetime Detection**: Multi-method detection including datetime64 dtype, CF-convention time coordinates, standard_name attributes, and common variable names
  - **Time Range Filtering**: Filter data by specifying start and end datetime values
  - **Monotonicity Handling**: Intelligently handles monotonic increasing, decreasing, and non-monotonic datetime sequences
  - **Cross-Group Support**: Works with datetime variables in different groups than the plotted variable
  - **Min/Max Pre-filling**: Automatically pre-fills time range inputs with min/max values from detected datetime variables
  - **Dual Input Methods**: Native HTML5 datetime-local picker and text input for pasting dates
  - **Bidirectional Binding**: Text and datetime-local inputs stay synchronized
  - **Smart Visibility**: Time controls automatically hide when no datetime variables are found
  - **Files Modified**:
    - python/get_data_info.py - Added datetime detection, monotonicity checking, and time filtering logic
    - src/types.ts - Updated DataInfoResult and CreatePlotRequest interfaces
    - src/python/DataProcessor.ts - Added datetime parameters to createPlot method
    - src/panel/UIController.ts - Added datetime parameter handling
    - src/panel/communication/MessageBus.ts - Updated createPlot signature
    - src/panel/HTMLGenerator.ts - Added time controls UI section
    - src/panel/webview/webview-script.js - Added time controls state management and event handlers
    - src/panel/webview/styles.css - Added time controls styling
    - python/create_sample_data.py - Added sample CDF file with unordered time variable
- **Comprehensive Test Suite**: 27 Python unit tests covering all 16 identified edge cases
  - python/test_datetime_edge_cases.py - Complete test coverage for datetime functionality
  - test/suite/datetimeEdgeCases.test.ts - TypeScript integration tests
  - setup.sh - Integrated Python datetime tests into setup process

### Enhanced

- **Plot Titles**: Conditional suptitle includes start/end time information only when datetime filtering is actually used
- **X-Axis Display**: Full date and time information displayed on x-axis instead of just hours
- **Error Handling**: Comprehensive error handling for all edge cases (invalid datetimes, missing variables, shape mismatches, etc.)
- **Variable Name Handling**: Correctly handles variable names containing dots (e.g., "temperature.hourly")

### Fixed

- **Issue #106**: Implemented timestamp variable selection and time range filtering
- **Timezone Issues**: Fixed timezone conversion problems in datetime input handling
- **Variable Name Parsing**: Fixed issue with variable names containing dots being truncated (changed from `.stem` to `.name`)
- **Cross-Group Variables**: Fixed handling of datetime variables from different groups
- **Monotonicity**: Fixed filtering for monotonic decreasing and non-monotonic datetime sequences
- **Python 3.8 Compatibility**: Changed `str | None` to `Optional[str]` for Python 3.8 support

### Technical Improvements

- **Monotonicity Detection**: Uses pandas Index methods (`is_monotonic_increasing`, `is_monotonic_decreasing`) for efficient checking
- **Filtering Strategy**:
  - Monotonic increasing: Uses `xarray.sel()` with slice notation
  - Monotonic decreasing: Automatically swaps start/end times
  - Non-monotonic: Falls back to boolean indexing
- **Timezone Preservation**: All datetime conversions preserve local time without unexpected timezone shifts
- **Comprehensive Edge Case Handling**: 16 edge cases identified and handled robustly

## [0.6.0] - 2025-12-02

### Added

- **NASA CDF Format Support**: Full support for NASA's Common Data Format (.cdf files)
  - **cdflib Integration**: Uses `cdflib` library for reading and writing CDF files
  - **Format Distinction**: Clear separation between CDF (NASA) and NetCDF formats in all documentation and error messages
  - **Dedicated Engine**: Added `cdflib` as a dedicated engine for `.cdf` file extension
  - **Special Handling**: CDF files are processed using `cdflib.xarray.cdf_to_xarray()` for seamless xarray integration
  - **Sample Data Generation**: Updated sample data creation to use `cdflib` for authentic CDF files
  - **Troubleshooting Support**: Added CDF-specific installation instructions in error messages
  - **Files Modified**:
    - python/get_data_info.py - Added cdflib engine and special handling for CDF files
    - python/create_sample_data.py - Updated to generate CDF files using cdflib
    - src/panel/webview/webview-script.js - Added cdflib installation option in troubleshooting section
    - README.md - Updated format table to distinguish CDF from NetCDF
    - docs/RELEASE_NOTES_0.6.0.md - Comprehensive documentation of CDF support
- **Pre-commit Configuration**: Comprehensive code quality and formatting automation
- **GitHub Actions Workflow**: Streamlined CI/CD pipeline with `pr-validation.yml`
  - **Comprehensive Validation**: Single workflow covering all quality checks
  - **Node.js 22 Support**: Updated to current LTS version
  - **Python 3.13 Support**: Latest Python version for testing
  - **Virtual Display Testing**: Xvfb integration for headless testing
  - **Security Auditing**: npm audit integration for dependency security
  - **Concurrency Control**: Prevents multiple runs of same PR validation
- **TypeScript Configuration**: Enhanced build configuration
  - **Pre-commit TypeScript Config**: Separate `tsconfig.pre-commit.json` for faster type checking
  - **Improved Formatting**: Better code organization and formatting standards

### Enhanced

- **Format Support**: Added NASA CDF format to supported formats list
- **Error Handling**: Improved error messages and troubleshooting guidance for CDF files
- **Documentation**: Updated all documentation to clearly distinguish CDF from NetCDF
- **Developer Experience**: Streamlined development workflow with automated quality checks
- **Code Quality**: Consistent formatting and linting across TypeScript and Python codebases
- **CI/CD Pipeline**: Faster, more reliable continuous integration with comprehensive validation
- **Security**: Automated secret detection and dependency security auditing

### Fixed

- **Issue #104**: Fixed support for CDF files
- **Format Confusion**: Resolved confusion between CDF and NetCDF formats in documentation and error messages

### Technical Improvements

- **ESLint Migration**: Migrated from `.eslintrc.json` to `.eslintrc.js` for better configuration flexibility
- **Pre-commit Hooks**: Comprehensive pre-commit configuration with 10+ quality checks
- **Workflow Optimization**: Single workflow replacing multiple separate CI jobs
- **Type Safety**: Enhanced TypeScript configuration with separate pre-commit type checking
- **Engine Architecture**: Enhanced engine selection logic to support format-specific engines (cdflib for CDF)

## [0.5.0] - 2025-01-08

### Added

- **Export Webview Content**: Complete data viewer content export as self-contained HTML reports
  - **Export Button**: Added export button (🖼️) to header controls in data viewer panel
  - **Command Palette Integration**: "Scientific Data Viewer: Export Webview Content" command
  - **Self-contained Reports**: Generated HTML includes embedded CSS and JavaScript for standalone viewing: "Browser Mode". Copy, Expand All and Collapse All buttons works in this mode.
  - **Complete Data Export**: Includes all visualizations, data tables, metadata, and technical information
  - **Professional Layout**: Clean, professional report layout with copy buttons for easy data extraction
  - **File Management**: Proper file naming with timestamps and save dialog with options to open or reveal files
  - **Use Cases**: Share data analysis results, create documentation, archive sessions, generate reports
  - **Files Modified**:
    - src/common/config.ts - Added CMD_EXPORT_WEBVIEW constant
    - package.json - Added command definition and menu integration
    - src/panel/HTMLGenerator.ts - Added webview export button (🖼️)
    - src/panel/UIController.ts - Added webview export functionality and content capture
    - src/DataViewerPanel.ts - Added exportWebview() method
    - src/extension.ts - Added command handler
    - src/panel/webview/webview-script.js - Added content capture functionality
- **Dev Mode Toggle Command**: Quick access to enable/disable dev mode without navigating settings
  - **Command Palette Integration**: "Scientific Data Viewer: Toggle Dev Mode" command
  - **Global Setting Update**: Updates user's global dev mode setting
  - **User Feedback**: Clear messages about dev mode state changes
  - **Developer Experience**: Significantly improves workflow when switching between development and usage
  - **Files Modified**:
    - src/common/config.ts - Added updateDevMode function and CMD_TOGGLE_DEV_MODE constant
    - package.json - Added command definition and menu integration
    - src/extension.ts - Added command handler with proper error handling
- **Package Availability Detection**: New Python script for efficient package checking
  - **Dedicated Script**: `python/check_package_availability.py` for checking multiple packages at once
  - **JSON Output**: Returns structured availability data for better integration
  - **Performance**: Optimized package detection with single Python process execution (instead of calling N times a script for N dependencies)
  - **Error Handling**: Robust error handling for package availability checks
- **GeoTIFF Band-to-Variables Conversion**: Improved multi-band GeoTIFF file handling
  - **Configuration Option**: `scientificDataViewer.convertBandsToVariables` boolean setting (enabled by default)
  - **Better Readability**: Converts 3D DataArrays with band dimension to separate 2D variables
  - **Improved Plotting**: Each band treated as individual variable with appropriate color scales
  - **Supported Formats**: Works with .tif, .tiff, and .geotiff files
  - **Clean Implementation**: Uses rioxarray's built-in [`band_as_variable`](https://corteva.github.io/rioxarray/html/rioxarray.html#rioxarray.open_rasterio) parameter
  - **User-Friendly**: Simple on/off configuration for all GeoTIFF formats
  - **Backward Compatible**: Existing functionality preserved when disabled
  - **Files Modified**:
    - package.json - Added configuration option
    - src/common/config.ts - Added getter function
    - src/python/DataProcessor.ts - Updated to pass configuration
    - src/panel/UIController.ts - Added configuration logic
    - python/get_data_info.py - Implemented band conversion
    - python/create_sample_data.py - Added test data creation

### Enhanced

- **User Experience**: Improved data sharing and documentation capabilities
- **Professional Workflow**: Better integration with research and documentation workflows
- **Package Management**: Improved package detection and installation workflow
  - **Fine-grained Control**: Differentiate between core packages (xarray) and optional packages (matplotlib)
  - **Better Error Messages**: More specific error messages for missing packages
  - **Help Buttons**: Added install buttons for missing packages directly in error messages
  - **More Command Quoting**: Improved command quoting for better avoidance of space-related issues when calling commands in package installation

### Technical Improvements

- **Code Organization**: Added export functionality to UIController with comprehensive HTML generation
- **Error Handling**: Robust error handling for export operations with user-friendly feedback
- **Testing**: Added test coverage for export functionality
- **Python Script Optimization**: Enhanced Python script structure and error handling
  - **Structured Responses**: Better structured response format for plot creation and data info
  - **Error Wrapping**: Improved error message wrapping and handling
  - **Type Safety**: Enhanced type definitions for better TypeScript integration
  - **Test Updates**: Updated test mocks to match new response structures

### Removed

- **Configuration Settings**:
  - `scientificDataViewer.currentlyInUseInterpreter`: Currently active Python interpreter path (read-only, updated automatically)
    - Reason: It was not actually used, nor necessary, as python interpreter resolution is performed live.
- **Sentinel-1 SAFE Support**: Removed untested Sentinel-1 SAFE (.safe) format support
  - **Reason**: Was never tested and implementing it would be a nice-to-have for later
  - **Cleanup**: Removed related dependencies and sample data generation
  - **Documentation**: Updated RFCs to reflect removal

## [0.4.0] - 2025-10-06

### Added

- **Extension Virtual Environment**: Semi-standalone virtual environment stored in VSCode extension storage
  - **uv Required**: Only works if `uv` is installed on the system
  - **Python 3.13**: Uses uv to install and use Python 3.13 for latest features and performance
  - **Isolated Storage**: Stored in VSCode's extension storage space
  - **Fallback Support**: Falls back to Python extension behavior if uv is not available
  - **Management Commands**: Create, manage, update, and delete extension environment
  - **Status Display**: Shows extension environment status and creation tool in status bar
- **Virtual Environment Management Command**:
  - `Manage Extension Virtual Environment`: Create, update, delete extension environment
- **Configuration Settings**:
  - `scientificDataViewer.overridePythonInterpreter`: Override Python interpreter path (takes precedence over all other options)
  - `scientificDataViewer.python.useExtensionOwnEnvironment`: Activate the use extension's own virtual environment with `uv`
  - `scientificDataViewer.currentlyInUseInterpreter`: Currently active Python interpreter path (read-only, updated automatically)
- **Split View**:
  - Works for files opened via the file explorer, because the webviewPanel is reused (`ScientificDataEditorProvider`)
  - Does not work with files/dirs opened via command nor context menu, because the webviewPanel is created from scratch

### Enhanced

- **Enhanced Status Bar**: Shows virtual environment type and interpreter information

### Removed

- Plotting Capabilities extension feature flag (always on)

### Technical Improvements

- Refactor zones of the code.

### Known Bugs

- Data Structure TreeView is not shown for manually created Webviews in Cursor. See when clause of `scientificDataViewer.outline`.
  - When VSCode doc: https://code.visualstudio.com/api/references/when-clause-contexts
  - Related: https://forum.cursor.com/t/webview-panels-and-commands-not-supported-in-cursor-breaks-extensions/115748

### Fixed

## [0.3.0] - 2025-10-03

### Added

- **Enhanced Data Structure Navigation**: Improved outline view functionality
  - Attributes display for coordinates and variables in outline
  - Granular highlighting for individual attributes with precise navigation
- **Comprehensive DataTree Support**: Full support for hierarchical data structures with group-specific sections
  - Group-specific coordinates, variables, and attributes display
  - Flattened dimensions support for nested datatree groups
  - Enhanced plotting capabilities for nested variables
  - Backward compatibility with regular datasets
- **Advanced Plotting System**: Per-variable plotting capabilities
  - Individual plot controls for each variable
  - Multiple simultaneous plots support
  - Per-variable plot actions (Reset, Save, Save As, Open)
  - Global plot operations (Plot All, Reset All Plots, Save All Plots)
  - Enhanced plot management with VSCode notifications
- **Export and Visualization Features**: Complete visualization export capabilities
  - Save plot functionality with file dialog integration
  - "Save Plot As" with smart filename generation
  - Open plot in new tab with external app fallback
  - PNG export support with configurable resolution
  - VSCode-native file operations and notifications
- **Stress Testing Support**: Comprehensive testing infrastructure for large datasets
  - Test data generator for 100+ variables and attributes
  - Enhanced text representation with size limits
- **Modular Architecture**: Complete UI architecture overhaul
  - Split monolithic DataViewerPanel into focused generator classes
  - HTMLGenerator, CSSGenerator, and JavaScriptGenerator modules
  - Centralized state management with Redux-like pattern
  - Type-safe communication system with MessageBus
  - Component-based UI system with lifecycle management
  - Error boundary system for robust error handling
  - Note: The codebase can still be improved, and the need for an UI framework emerges.

### Enhanced

- **User Interface Improvements**: Better visual feedback and navigation
  - Simplified highlighting with improved visual layout
  - Better icon positioning and spacing in outline view
  - Enhanced scroll functionality with sticky header offset
  - Tree view navigation
- **User Experience**: Improved interface and workflow
  - Per-variable plot controls with intuitive positioning
  - Responsive design (for window resize)
  - Event delegation for efficient dynamic content handling
  - Non-blocking notifications and better error feedback (eg for installing packages)
- **Performance**: Performance improvements
  - Parallelized plot generation with progress tracking
  - Efficient event handling for multiple plot instances
  - Optimized text representation for large datasets
- **Code Quality**: Major architectural improvements
  - 72% reduction in main panel code (1,500+ to ~420 lines)
  - Separation of concerns between UI and business logic
  - Type-safe message system with timeout handling
  - Comprehensive error recovery mechanisms
- **DataTree Integration**: Enhanced hierarchical data support
  - Group-specific sections for coordinates, variables, and attributes
  - Flattened dimensions display for nested structures
  - Enhanced plotting with full variable paths (group/variable)

### Technical Improvements

- **Code Quality**: Enhanced implementation details
  - Simplified Data Structure view for xarray HTML and Text representations
  - Enhanced HeaderExtractor with attributes display for coordinates and variables
  - Improved plotting strategy and 2D classic plotting support
- **Architecture Refactoring**: Complete modularization of UI components
  - HTMLGenerator: Centralized HTML generation utilities
  - CSSGenerator: Modular CSS organization and styling
  - JavaScriptGenerator: Client-side code generation
  - UIController: Separated UI logic from business logic
  - MessageBus: Type-safe communication system
- **State Management**: Centralized, immutable state updates
  - Redux-like pattern for state management
  - Type-safe request/response pattern
  - Component-specific and global error recovery
  - Validation and error handling throughout
  - Note: The current state management system is not used fully.
  - Note: Plot generation is independent of current state management.
- **Error Handling**: Robust error management system
  - Error boundary system for component isolation
  - Per-variable error messages and recovery
  - VSCode integration for user notifications
  - Graceful fallback mechanisms
- **Testing Infrastructure**: Enhanced stress testing capabilities
  - Sample data generator for 100+ variables
  - Performance testing with large datasets
  - Text representation optimization
  - Memory usage monitoring

### Fixed

- **Data Structure Tree View**: Resolved loading issues
  - Fixed data structure tree view not loading for right-click opened files
  - Fixed tree view scrolling for attributes with details elements
  - Fixed treeview navigation with proper IDs for TXT and HTML group representations
  - Improved timing issues in DataViewerPanel constructor
- **Plot Controls**: Resolved issues with grayed-out plot buttons
- **Layout Issues**: Fixed broken variable display structure
- **Event Handling**: Corrected event listener setup for dynamic content
- **Alert Usage**: Replaced all alert() calls with VSCode notifications
- **UI Elements**: Hidden useless divs and removed unnecessary code
- **Display Issues**: Various display fixes for better visual presentation

## [0.2.0] - 2025-09-14

### Added

- **Comprehensive Format Support**: Full support for all xarray-compatible scientific data formats
  - **GRIB/GRIB2**: Complete support with proper eccodes integration
  - **GeoTIFF**: Enhanced support with improved error handling
  - **JPEG2000**: Support for .jp2 and .jpeg2000 files
  - **Sentinel-1 SAFE**: Support for .safe files (UNTESTED)
  - **Enhanced Zarr**: Improved support for complex nested Zarr xarray-compatible datasets
  - **DataTree Support**: Better handling of hierarchical data structures
- **Comprehensive Test Suite**: Complete unit test coverage for all core components
  - DataProcessor tests with mock Python environment and error handling scenarios
  - DataViewerPanel tests with webview panel management and data processing
  - Logger tests with output channel management and log level handling
  - PythonManager tests with extension API integration and environment detection
  - Integration tests for component interaction and concurrent operations
- **Enhanced Sample Data Generator**: Comprehensive test data creation for all supported formats
  - GRIB file creation using eccodes
  - GeoTIFF generation with proper metadata
  - Multi-format sample data for testing
- **Open VSX Publishing Support**: Extension now available in Cursor, VSCodium, and other editors
  - New `openvsx-publish` npm script
  - Comprehensive publishing documentation
  - Cross-platform editor compatibility

### Enhanced

- **Logging System**: Complete overhaul with emoji-based visual indicators
  - Meaningful emojis for all log messages
  - Improved error tracking and debugging
  - Better initialization sequence logging
- **Error Handling**: Streamlined and more robust error management
  - Better dependency notification system
  - Improved Python environment error recovery
  - Enhanced user feedback for missing dependencies
- **WebView Rendering**: Simplified and more efficient data display
  - Better DataTree support for hierarchical data
  - Improved HTML generation for complex datasets
  - Always-visible Dimensions and Variables sections
- **Python Environment Management**: Reduced core dependencies
  - Removed numpy requirement from core package
  - Simplified dependency handling
  - Better Python path detection

### Technical Improvements

- **Code Refactoring**: Major API simplification and cleanup
  - Removed unused methods (getDataSlice, getVariableList, etc.)
  - Streamlined data processing pipeline
  - Better separation of concerns
- **Test Infrastructure**: Robust testing framework with proper mocking and cleanup
  - Enhanced test coverage for edge cases and error scenarios
  - Improved test isolation and cleanup procedures
  - Mock implementations for VSCode API dependencies
  - Comprehensive error handling validation in test scenarios
- **Documentation**: Enhanced RFC documentation and implementation tracking
  - RFC #001 marked as fully implemented
  - Comprehensive implementation summaries
  - Better status tracking for features

### Fixed

- **GRIB File Creation**: Resolved bugs in GRIB file generation
- **Dependency Handling**: Improved missing dependency notifications
- **Data Processing**: Removed duplicate getData calls
- **Test Suite**: Repaired and enhanced all test cases

## [0.1.0] - 2025-09-13

### Added

- **Custom Editors**: Direct file opening with dedicated NetCDF and HDF5 editors
- **Advanced Python Integration**: Automatic Python environment detection via Python extension API
- **Command Palette Integration**: Multiple commands for data viewer operations
- **Real-time Configuration**: Immediate application of setting changes without restart
- **Status Bar Integration**: Shows current Python interpreter status
- **Comprehensive Logging**: Detailed logging system for debugging and monitoring
- **Error Handling**: Robust error handling with user-friendly messages
- **Experimental Features**: Configurable experimental features with clear warnings
- **Multi-format Support**: Support for NetCDF (.nc, .netcdf), Zarr (.zarr), and HDF5 (.h5, .hdf5) files
- **Interactive Data Exploration**: Browse file structure, dimensions, variables, and attributes
- **Enhanced Variable Information**: View variable dimension names, data types, shapes, and memory usage
- **Data Visualization**: Create plots and visualizations directly in VSCode (experimental)
- **File Tree Integration**: Right-click on supported files in the explorer to open them
- **Human-readable File Sizes**: Display file and variable sizes in appropriate units (B, kB, MB, GB, TB)
- **Python Environment Management**: Automatic Python package installation and validation
- **Real-time File Watching**: Auto-refresh when files change
- **Comprehensive Documentation**: Complete documentation and testing setup

### Technical Details

- Built with TypeScript and VSCode Extension API
- Uses xarray for scientific data processing
- Integrates with VSCode Python extension for environment management
- Webview-based data visualization interface
- Support for large file handling with configurable limits
- Custom editor providers for direct file opening
- Real-time configuration management
- Comprehensive error handling and logging

### Configuration Options

- `scientificDataViewer.autoRefresh`: Automatically refresh data when files change
- `scientificDataViewer.maxFileSize`: Maximum file size (MB) to load automatically
- `scientificDataViewer.defaultView`: Default view mode
- `scientificDataViewer.allowMultipleTabsForSameFile`: Allow multiple tabs for same file **(Experimental)**

### Available Commands

- **Open Scientific Data Viewer**: Open a file in the data viewer
- **Refresh Python Environment**: Manually refresh the Python environment
- **Show Extension Logs**: View detailed extension logs
- **Show Settings**: Open Scientific Data Viewer settings

### Known Issues

- Large files (>500MB) may take time to load
- Some complex NetCDF files may not display all attributes correctly
- Plot generation may fail for very large datasets (experimental feature)
- Experimental features may cause unexpected behavior

### Future Enhancements

- Support for additional file formats (GRIB, TIFF, etc.)
- Enhanced visualization options (3D plots, animations)
- Data export functionality
- Performance improvements for large files
- Additional experimental features
- Unit test coverage improvements
