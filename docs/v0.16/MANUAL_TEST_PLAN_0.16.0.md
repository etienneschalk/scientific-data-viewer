# v0.16.0 — Manual test plan

About 45 minutes. v0.16 opens **public Zarr stores by URL** (remote datasets): M1-M10 test it on real public data, M11-M12 the saved files and the Python packages, M13 that local files still behave as before. Each step says what to do and what you should see. Write the result in the [results sheet](#results-sheet) at the end.

Everything here reads public data over the internet. Nothing has to be downloaded beforehand, and no account is needed.

## Before you start

1. Install the build under test: `npm run package`, then **Extensions > … > Install from VSIX** with `artefacts/vsix-releases/scientific-data-viewer-0.16.0.vsix` (or press F5 from the repository).
2. The Python used by the extension needs `fsspec` and `aiohttp`. The extension's own environment (`scientificDataViewer.python.useExtensionOwnEnvironment` on) gets them in its rebuild at the first start of 0.16 (M12). With your own interpreter: `pip install fsspec aiohttp`, or keep it without them for M12 step 2.
3. Internet access. Behind a proxy, start VS Code from a shell where `HTTPS_PROXY` is set (the Python side reads it).
4. Settings at their defaults: `scientificDataViewer.remote.maxDownloadMB` (64), `scientificDataViewer.plotTimeoutMs` (20000).
5. Open a folder in VS Code (**File > Open Folder**, any folder): M11 saves plots there.
6. This build is based on v0.14 (decoding, CF flags, the plot settings editor); its own test plan is [`MANUAL_TEST_PLAN_0.14.0.md`](../v0.14/MANUAL_TEST_PLAN_0.14.0.md).

The demo datasets. Copy a URL from this table each time a step names a dataset:

| Name        | URL                                                                                                                                                         | What it is                                                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **EOPF S2** | `https://data.eodc.eu/collections/EOPF_ZARR/products/cpm_v270/S02MSIL2A/2026/10/29/S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr`       | ESA Sentinel-2 L2A product in the new EOPF Zarr format: 29 October 2026, tile T32TLP (Nice and the coast to the west), 0.02 % cloud    |
| **ERA5**    | `gs://gcp-public-data-arco-era5/ar/1959-2022-full_37-1h-0p25deg-chunk-1.zarr-v2`                                                                            | ECMWF ERA5 reanalysis on Google Cloud, hourly from 1959 to 2022, one map per chunk                                                     |
| **GFS**     | `https://data.dynamical.org/noaa/gfs/forecast/latest.zarr`                                                                                                  | NOAA GFS forecasts published by dynamical.org, Zarr v3 with shards, updated several times a day; chunked for time series, not for maps |
| **CMEMS**   | `https://s3.waw3-1.cloudferro.com/mdl-arco-time-013/arco/GLOBAL_ANALYSISFORECAST_PHY_001_024/cmems_mod_glo_phy_anfc_0.083deg_P1D-m_202406/timeChunked.zarr` | Copernicus Marine global ocean analysis, daily, map-oriented chunks; its server answers 403 for files that do not exist                |
| **MUR SST** | `s3://mur-sst/zarr-v1`                                                                                                                                      | NASA MUR sea surface temperature on AWS (bucket in us-west-2), 0.01° grid                                                              |
| **CMIP6**   | `gs://cmip6/CMIP6/ScenarioMIP/NCAR/CESM2/ssp585/r4i1p1f1/Amon/tas/gn/v20200528`                                                                             | One CMIP6 climate projection (CESM2, SSP5-8.5): monthly near-surface air temperature, 408 months per chunk                             |

The EOPF sample service keeps one year of Sentinel-2 products: **EOPF S2** stays until about the end of October 2027. If it is gone, this prints the URL of the latest product (any one works for M2-M4, but the image differs):

```bash
curl -s "https://stac.core.eopf.eodc.eu/collections/sentinel-2-l2a/items?limit=1" | python3 -c "import json,sys; print(json.load(sys.stdin)['features'][0]['assets']['product']['href'])"
```

Where to look:

- **The command**: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> > **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...**
- **File Information** is the first section of the viewer. Its first line ends with **Decoding: …** and a **Reopen raw** / **Reopen decoded** link.
- **Variables** are in the group cards: open the card (e.g. **Group: /measurements/reflectance/r60m**), then click the row of a variable to open it. Its **PLOT** section has **Create Plot** and **Settings**. The error of a plot shows under these buttons, starting with `Data processing error:`.
- **Dimension slices**: click **Settings** of the variable. A panel opens on the tab **This variable**; under **Dimension slices**, each dimension has three boxes **start : stop : step**. A single index is a number in **start** with **stop** empty. **Reset** next to **Dimension slices** empties them; **Escape** closes the panel.
- **How this file was opened** is the first entry of the **Troubleshooting** section, the last section of the viewer.
- **Show Extension Logs** (command palette) shows what the backend did.

## M1 — The command and its input box

1. Copy the **EOPF S2** URL. Run the command.
2. The box opens with the URL already in it (taken from the clipboard). Under the box: `URL of a public Zarr store: https://, s3:// or gs:// (no login)`.
3. Replace it with `ftp://example.com/store.zarr`: the box shows `"ftp://" is not supported: use https://, http://, s3:// or gs://`, and **Enter** does nothing.
4. Replace it with `/home/me/data.zarr`: `Enter a URL, e.g. https://host/path/store.zarr or s3://bucket/path/store.zarr`.
5. Press **Escape**: nothing opens.
6. Copy some text that is not a URL (e.g. `hello`) and run the command again: the box is empty and shows the ERA5 URL as a grey example.

## M2 — Open a Sentinel-2 product (ESA EOPF)

1. Run the command, paste the **EOPF S2** URL, **Enter**.
2. Within about 5 seconds a tab named `S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr` opens.
3. **File Information**: **File Path** is the URL (**Copy** copies it), **Format: Zarr (remote)**, **Used Engine: zarr**, **Decoding: CF decoded**. There is no **Size**.
4. **Xarray HTML Representation**: a DataTree with `/conditions`, `/measurements`, `/quality`, and `/measurements/reflectance (31)`.
5. **Troubleshooting > How this file was opened**: the call starts with `xarray.open_datatree(` and the URL, followed by `# remote store (fsspec HTTP)`, then `engine='zarr',` and `create_default_indexes=False,  # viewer (remote store)`. **Copy** it, paste it in a Python console with `fsspec` and `aiohttp`: it opens the product.
6. Click **Reopen raw**: **Decoding: raw (no CF decoding)**; in the card **Group: /measurements/reflectance/r60m**, `b04` is `uint16` (it was `float64`). Click **Reopen decoded**.
7. The **Data Structure** view (outline, left) lists the groups. Clicking one scrolls to it.
8. Run the command again with the same URL: the same tab comes to the front, no second tab opens.

## M3 — Plot a Sentinel-2 band

1. In the card **Group: /measurements/reflectance/r60m**, open `b04` (red band, 60 m) and click **Create Plot**.
2. In a few seconds: a 1830 × 1830 map of the coast near Nice, the sea at the bottom right, and a strip without data along the left edge (outside the satellite's swath).
3. In the card **Group: /conditions/mask/l2a_classification/r60m**, **Create Plot** on `scl` (scene classification): values 2 to 11, the sea in one flat color.

## M4 — The download budget refuses a full-resolution band

1. In the card **Group: /measurements/reflectance/r10m**, open `b04` (10 m) and click **Create Plot**.
2. Within 2 seconds, under its buttons: `Data processing error: This plot would read about 302.0 MB of data, above the download budget of 64.0 MB. The chunks of b04 hold 2048 x 2048 values (y, x), and every chunk the selection touches is read in full. Slice the dimensions with large chunks to fewer values (Dimension slices), or raise the setting scientificDataViewer.remote.maxDownloadMB.`
3. It answers at once because nothing is downloaded: the size is computed from the chunk grid before reading.

## M5 — ERA5 on Google Cloud (`gs://`)

1. Open **ERA5**. Card **Group: /**: 31 variables, dimensions `time` (552264), `latitude` (721), `longitude` (1440).
2. Open `2m_temperature`, click **Create Plot** with no slice: refused at once, `This plot would read about 2.3 TB of data`. (Without the budget, the automatic layout would draw one panel per hour.)
3. Click **Settings** of `2m_temperature`, type `0` in the **start** box of `time`, click **Create Plot**: a world map of 2 m temperature, titled `time = 1959-01-01`, in a few seconds.
4. Change `time` to `-1` and click **Create Plot**: the map of `time = 2021-12-31T23:00:00`.
5. Click **Reset** next to **Dimension slices**.

## M6 — GFS forecasts: a series, not a map

1. Open **GFS**. **Format: Zarr (remote)**; variables such as `temperature_2m` with the dimensions `init_time`, `lead_time`, `latitude`, `longitude`.
2. **Settings** of `temperature_2m`: `init_time` start `-1`, `lead_time` start `0`. **Create Plot**: refused, `about 442.7 MB … The chunks of temperature_2m hold 1 x 105 x 121 x 121 values (init_time, lead_time, latitude, longitude)`. The store is cut into blocks of 105 forecast steps: one map reads 105 maps.
3. Keep `init_time` `-1`, empty `lead_time`, set `latitude` `360` and `longitude` `720` (the equator at 180°). **Create Plot**: a line of the temperature along the forecast lead time (up to 209 steps), within 20 seconds. The line can stop early when the latest forecast is still being written.
4. Click **Reset** next to **Dimension slices**.

## M7 — Copernicus Marine (a server that answers 403)

1. Open **CMEMS**. It opens: before 0.16's fix, its 403 answer to a file that does not exist (`zarr.json`) failed the whole opening.
2. **Settings** of `zos` (sea surface height): `time` start `0`. **Create Plot**: a global ocean map, the continents blank.

## M8 — MUR SST on AWS (`s3://`)

1. Open **MUR SST** (`s3://mur-sst/zarr-v1`). It opens within about 10 seconds. (Reading its 6,443-day time axis at opening took 30 seconds; 0.16 does not read it.)
2. **Settings** of `analysed_sst`: `time` start `0`. **Create Plot**: refused, `about 7.1 GB … 5 x 1799 x 3600 values (time, lat, lon)`. This grid has no small version to plot.

## M9 — Raise the budget

1. Open **CMIP6**. **Settings** of `tas`: `time` start `0`. **Create Plot**: refused, `about 90.2 MB of data, above the download budget of 64.0 MB`.
2. Set `scientificDataViewer.remote.maxDownloadMB` to `100`. **Create Plot** again: a world map of near-surface air temperature, `time = 2015-01-15 12:00:00`, in about 5 seconds.
3. Set `maxDownloadMB` back to `64`.

## M10 — Errors you can act on

Open each URL with the command. The viewer shows an error page with a message and a suggestion:

1. `https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr` (Microsoft Planetary Computer): `daymeteuwest.blob.core.windows.net refused anonymous access (HTTP 409) to …`, suggestion `Only public data can be opened: authenticated access is not supported yet. …`.
2. `s3://veda-data-store/oco2-geos-l3-daily/OCO2_GEOS_L3CO2_day.zarr` (NASA VEDA, private): `s3.us-west-2.amazonaws.com refused anonymous access (HTTP 403) to s3://veda-data-store/…` (the server of the bucket's region).
3. `https://data.eodc.eu/collections/EOPF_ZARR/products/does-not-exist.zarr` (a wrong path): `No Zarr store at …: no zarr.json, .zmetadata or .zgroup there.`, suggestion `Check the URL: it must point to the root of the store …`.
4. Turn the network off (Wi-Fi off or cable out). Open **ERA5**: `Cannot reach storage.googleapis.com: …`, suggestion `Check the network connection. Behind a proxy, set HTTPS_PROXY …`. Turn the network back on and click **Refresh** (circular arrow in the header): ERA5 opens.

## M11 — Saving and exporting the plot of a remote store

1. In the **EOPF S2** tab, plot `b04` of `/measurements/reflectance/r60m` again. Click **Save** next to the plot.
2. A notification says `Plot saved successfully: sdv-plots/S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr/measurements/reflectance/r60m/b04_<time>.png`. **Reveal in Explorer**: the file is under the folder you opened (Before you start, step 5), in `sdv-plots/`.
3. Click **Save As...**: the dialog proposes the same folder.
4. Click the **export** icon (arrow down) in the header: the dialog proposes `S2A_…zarr_webview_<time>.html` in the folder you opened. Save it and open it in a browser: the page shows the URL in File Information.
5. In a new window without a folder (**File > New Window**), open **ERA5**, plot `2m_temperature` with `time` = `0` and click **Save**: the file goes under your home folder, in `sdv-plots/`.

## M12 — Python packages

1. **Extension's own environment** (`useExtensionOwnEnvironment` on): at the first start of this build, a notification shows `Scientific Data Viewer: rebuilding its Python environment for this new version (this can take a few minutes)…`, then `Scientific Data Viewer: Python environment rebuilt for this new version.` **Show Extension Logs** contains `Recreating extension virtual environment: environment revision 3 is older than required revision 4` (`revision 2` for an environment of 0.13.x: one rebuild covers both). Then the demos open. Reload the window: no second rebuild.
2. **Your own interpreter without `fsspec` / `aiohttp`**. Create one from the repository folder:

   ```bash
   uv venv artefacts/venv-no-fsspec && uv pip install --python artefacts/venv-no-fsspec/bin/python xarray zarr matplotlib
   ```

   Set `scientificDataViewer.python.overridePythonInterpreter` (user settings) to `<repository>/artefacts/venv-no-fsspec/bin/python` and run **Scientific Data Viewer: Refresh Python Environment**. Open **ERA5**: `Missing dependencies for Zarr (remote) files: fsspec, aiohttp`, suggestion `Install required packages: pip install fsspec aiohttp`. In the troubleshooting list of that page, click **Install fsspec and aiohttp**; when the installation ends, click **Refresh** (circular arrow): ERA5 opens. Remove the override afterwards.

3. **Help > Welcome** > the Scientific Data Viewer walkthrough > **Set up Python**: the package table has a row `Remote Zarr (by URL) | fsspec, aiohttp`.

## M13 — Local files still behave as before

1. Run **Scientific Data Viewer: Open Sample File**. **File Information** shows a **Size**; **Create Plot** on `tas` works.
2. Open a local Zarr store: `artefacts/sample-data/sample_zarr_single_group_from_dataset.zarr` (run `python python/create_sample_data.py` first if `artefacts/sample-data/` is empty) with **Open Scientific Data Viewer (Folder)**. **Format: Zarr v3** (not "remote"); plots work; **Save** writes next to the store.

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
| M12  |                         |               |
| M13  |                         |               |
