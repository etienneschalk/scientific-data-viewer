# v0.15.0 — Manual test plan

About 2 hours. v0.15 opens **public Zarr stores by URL** (remote datasets): M1-M10 test it on real public data, M11-M12 the saved files and the Python packages, M13 that local files still behave as before. M14-M19 test the **Remote Data (Zarr)** view, which finds the stores in public STAC catalogs, M20 a Microsoft Planetary Computer store, which needs a token, M21 a store behind a login, with your own credentials, M22 the Advanced Search of a collection, and M23 saved searches and **Filter...**. Each step says what to do and what you should see. Write the result in the [results sheet](#results-sheet) at the end.

Everything here reads public data over the internet. Nothing has to be downloaded beforehand, and no account is needed, except for M21.

## Before you start

1. Install the build under test: `npm run package`, then **Extensions > … > Install from VSIX** with `artefacts/vsix-releases/scientific-data-viewer-0.15.0.vsix` (or press F5 from the repository).
2. The Python used by the extension needs `fsspec` and `aiohttp`. The extension's own environment (`scientificDataViewer.python.useExtensionOwnEnvironment` on) gets them in its rebuild at the first start of 0.15 (M12). With your own interpreter: `pip install fsspec aiohttp`, or keep it without them for M12 step 2.
3. Internet access. Behind a proxy, start VS Code from a shell where `HTTPS_PROXY` is set (the Python side reads it).
4. Settings at their defaults: `scientificDataViewer.remote.maxDownloadMB` (64), `scientificDataViewer.plotTimeoutMs` (20000).
5. Open a folder in VS Code (**File > Open Folder**, any folder): M11 saves plots there.
6. This build comes after 0.14.0 (decoding, CF flags, the plot settings editor), whose test plan is [`MANUAL_TEST_PLAN_0.14.0.md`](../v0.14/MANUAL_TEST_PLAN_0.14.0.md).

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
- **Variables** are in the group cards: open the card (e.g. **Group: /measurements/reflectance/r60m**), then click the row of a variable to open it. Its **PLOT** section has **Create Plot** and **Settings**. The error of a plot shows under these buttons, starting with `Error creating plot: Data processing error:`.
- **Dimension slices**: click **Settings** of the variable. A panel opens on the tab **This variable**; under **Dimension slices**, each dimension has three boxes **start : stop : step**. A single index is a number in **start** with **stop** empty. **Reset** next to **Dimension slices** empties them; **Escape** closes the panel.
- **How this file was opened** is the first entry of the **Troubleshooting** section, the last section of the viewer.
- **Show Extension Logs** (command palette) shows what the backend did.
- **The Remote Data view** is in the extension's own side bar: click the Scientific Data Viewer icon in the Activity Bar (far left), then **Remote Data (Zarr)**. While a viewer tab is active, the **Scientific Data Structure** outline sits above it. Its title bar shows its buttons when the mouse is over the view: **Open Remote Dataset (Zarr URL)...** (link), **Add STAC Catalog...** (+), **Refresh Remote Data** (circular arrow) and **Collapse All**.

## M1 — The command and its input box

1. Copy the **EOPF S2** URL. Run the command.
2. The box opens with the URL already in it (taken from the clipboard). Under the box: `URL of a Zarr store: https://, s3:// or gs:// (behind a login: Add Credentials for a Remote Store... first)`.
3. Replace it with `ftp://example.com/store.zarr`: the box shows `"ftp://" is not supported: use https://, http://, s3:// or gs://`, and **Enter** does nothing.
4. Replace it with `/home/me/data.zarr`: `Enter a URL, e.g. https://host/path/store.zarr or s3://bucket/path/store.zarr`.
5. Replace it with `https://me:secret@data.example.org/x.zarr`: `Remove the user and password from the URL: save them with "Add Credentials for a Remote Store..." instead`. <!-- pragma: allowlist secret -->
6. Press **Escape**: nothing opens.
7. Copy some text that is not a URL (e.g. `hello`) and run the command again: the box is empty and shows the ERA5 URL as a grey example.

## M2 — Open a Sentinel-2 product (ESA EOPF)

1. Run the command, paste the **EOPF S2** URL, **Enter**.
2. Within about 5 seconds a tab named `S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr` opens.
3. **File Information**: **File Path** is the URL (**Copy** copies it), **Format: Zarr (remote)**, **Used Engine: zarr**, **Decoding: CF decoded**. There is no **Size**.
4. **Xarray HTML Representation**: a DataTree with `/conditions`, `/measurements`, `/quality`, and `/measurements/reflectance (31)`.
5. **Troubleshooting > How this file was opened**: the call starts with `xarray.open_datatree(` and the URL, followed by `# remote store (fsspec HTTP)`, then `engine='zarr',` and `create_default_indexes=False,  # viewer (remote store)`. **Copy** it, paste it in a Python console with `fsspec` and `aiohttp`: it opens the product.
6. Click **Reopen raw**: **Decoding: raw (no CF decoding)**; in the card **Group: /measurements/reflectance/r60m**, `b04` is `uint16` (it was `float64`). Click **Reopen decoded**.
7. The **Scientific Data Structure** view (the outline, in the Scientific Data Viewer side bar, not in the Explorer) lists the groups. Clicking one scrolls to it.
8. In the card **Group: /measurements/reflectance/r60m**, open `b04`: **Attributes** shows `_eopf_attrs` as a branch; click it: `add_offset`, `coordinates`, `dimensions`, `dtype`, `fill_value`, `long_name`... **Xarray Encoding** shows `preferred_chunks` as a branch. In the outline, `b04` > **Attributes** > `_eopf_attrs` has children; click one: the page scrolls to it. Set `scientificDataViewer.nestedAttributesView` to `false`, click **Refresh**: one flat row `_eopf_attrs : {…}`. Set it back to `true`.
9. Run the command again with the same URL: the same tab comes to the front, no second tab opens.

## M3 — Plot a Sentinel-2 band

1. In the card **Group: /measurements/reflectance/r60m**, open `b04` (red band, 60 m) and click **Create Plot**.
2. In a few seconds: a 1830 × 1830 map of the coast near Nice, the sea at the bottom right, and a strip without data along the left edge (outside the satellite's swath). A black coastline with a light halo follows the edge of the sea, and the France–Italy border is dashed (the basemap, M24).
3. In the card **Group: /conditions/mask/l2a_classification/r60m**, **Create Plot** on `scl` (scene classification): values 2 to 11, the sea in one flat color.

## M4 — The download budget refuses a full-resolution band

1. In the card **Group: /measurements/reflectance/r10m**, open `b04` (10 m). Next to **Create Plot**, before any click: `Reads about 302.0 MB, above the 64.0 MB budget`, in the warning color (yellow in the dark themes). In the card **Group: /measurements/reflectance/r60m**, `b04` shows `Reads at most 6.7 MB` in grey. Click **Create Plot** of the 10 m `b04`.
2. Within 2 seconds, under its buttons: `Error creating plot: Data processing error: This plot would read about 302.0 MB of data, above the download budget of 64.0 MB. The chunks of b04 hold 2048 x 2048 values (y, x), and every chunk the selection touches is read in full.`, then on their own lines:
   ```text
   Cheaper plots within the budget:
   - y = 4096:8192, x = 2048:8192 (a window of 4096 x 6144 values): about 50.3 MB
   - /measurements/reflectance/r60m/b04 (the same variable in another group): about 6.7 MB
   Or raise the setting scientificDataViewer.remote.maxDownloadMB.
   ```
3. It answers at once because nothing is downloaded: the size is computed from the chunk grid before reading, and so are the cheaper plots.
4. Click **Settings** of `b04` and type the window: `y` start `4096` stop `8192`, `x` start `2048` stop `8192`. The note next to **Create Plot** follows each box and ends at `Reads at most 50.3 MB`, in grey. **Create Plot**: a map of that part of the tile, in about 6 seconds.
5. Click **Reset** next to **Dimension slices**: the note is back to `Reads about 302.0 MB, above the 64.0 MB budget`.
6. The same product in the newer EOPF format (Zarr v3, GeoZarr overviews), from the collection **Sentinel-2 Level-2A (Zarr3)**: open the **EOPF S2** URL with `cpm_v300` in place of `cpm_v270` (`https://data.eodc.eu/collections/EOPF_ZARR/products/cpm_v300/S02MSIL2A/2026/10/29/S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr`). **Create Plot** on `/measurements/reflectance/r10m/b04`: refused (about 253.8 MB); after the window, the overview levels finest first: `r60m` (8.4 MB), `r120m`, `r360m`, `r720m` (46.2 kB). **Create Plot** on `b04` of **Group: /measurements/reflectance/r720m**: a 152 x 152 map of the coast near Nice in about 2 seconds.

## M5 — ERA5 on Google Cloud (`gs://`)

1. Open **ERA5**. Card **Group: /**: 31 variables, dimensions `time` (552264), `latitude` (721), `longitude` (1440).
2. Open `2m_temperature`, click **Create Plot** with no slice: refused at once, `This plot would read about 2.3 TB of data`, with one cheaper plot: `- time = 0 (one map of (latitude, longitude)): about 4.2 MB`. (Without the budget, the automatic layout would draw one panel per hour.)
3. Click **Settings** of `2m_temperature`, type `0` in the **start** box of `time`, click **Create Plot**: a world map of 2 m temperature, titled `time = 1959-01-01`, in a few seconds.
4. Change `time` to `-1` and click **Create Plot**: the map of `time = 2021-12-31T23:00:00`.
5. Click **Reset** next to **Dimension slices**.

## M6 — GFS forecasts: a series, not a map

1. Open **GFS**. **Format: Zarr (remote)**; variables such as `temperature_2m` with the dimensions `init_time`, `lead_time`, `latitude`, `longitude`.
2. **Settings** of `temperature_2m`: `init_time` start `-1`, `lead_time` start `0`. **Create Plot**: refused, `about 442.7 MB … The chunks of temperature_2m hold 1 x 105 x 121 x 121 values (init_time, lead_time, latitude, longitude)`. The store is cut into blocks of 105 forecast steps: one map reads 105 maps. The refusal offers `- lead_time = 0:209, latitude = 360, longitude = 720 (one series along lead_time): about 12.3 MB` and `- latitude = 121:484, longitude = 484:847 (a window of 363 x 363 values): about 55.3 MB`.
3. Keep `init_time` `-1`, empty `lead_time`, set `latitude` `360` and `longitude` `720` (the equator at 180°, the series offered). **Create Plot**: a line of the temperature along the forecast lead time (up to 209 steps), within 20 seconds. The line can stop early when the latest forecast is still being written.
4. Click **Reset** next to **Dimension slices**.

## M7 — Copernicus Marine (a server that answers 403)

1. Open **CMEMS**. It opens: before 0.15's fix, its 403 answer to a file that does not exist (`zarr.json`) failed the whole opening.
2. **Settings** of `zos` (sea surface height): `time` start `0`. **Create Plot**: a global ocean map, the continents blank.

## M8 — MUR SST on AWS (`s3://`)

1. Open **MUR SST** (`s3://mur-sst/zarr-v1`). It opens within about 10 seconds. (Reading its 6,443-day time axis at opening took 30 seconds; 0.15 does not read it.)
2. **Settings** of `analysed_sst`: `time` start `0`. **Create Plot**: refused, `about 7.1 GB … 5 x 1799 x 3600 values (time, lat, lon)`, then `One chunk alone holds 64.8 MB: no plot of analysed_sst fits the budget.` This grid has no small version to plot.

## M9 — Raise the budget

1. Open **CMIP6**. **Settings** of `tas`: `time` start `0`. **Create Plot**: refused, `about 90.2 MB of data, above the download budget of 64.0 MB`, then `One chunk alone holds 90.2 MB: no plot of tas fits the budget.` (its chunks hold 408 months).
2. Set `scientificDataViewer.remote.maxDownloadMB` to `100`. **Create Plot** again: a world map of near-surface air temperature, `time = 2015-01-15 12:00:00`, in about 5 seconds. The note next to **Create Plot** still compares with 64.0 MB: like the other viewer settings, the budget reaches it at the next load (**Refresh** in the header).
3. Set `maxDownloadMB` back to `64`.

## M10 — Errors you can act on

Open each URL with the command. The viewer shows an error page with a message and a suggestion:

1. `s3://veda-data-store/oco2-geos-l3-daily/OCO2_GEOS_L3CO2_day.zarr` (NASA VEDA, private): `s3.us-west-2.amazonaws.com refused anonymous access (HTTP 403) to s3://veda-data-store/…` (the server of the bucket's region), suggestion `If you have access to it, save credentials for s3://veda-data-store: Add credentials on this page, or …`.
2. `https://data.eodc.eu/collections/EOPF_ZARR/products/does-not-exist.zarr` (a wrong path): `No Zarr store at …: no zarr.json, .zmetadata or .zgroup there.`, suggestion `Check the URL: it must point to the root of the store …`.
3. Turn the network off (Wi-Fi off or cable out). Open **ERA5**: `Cannot reach storage.googleapis.com: …`, suggestion `Check the network connection. Behind a proxy, set HTTPS_PROXY …`. Turn the network back on and click **Refresh** (circular arrow in the header): ERA5 opens.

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

3. **Help > Welcome** > the Scientific Data Viewer walkthrough > **Set up Python**: the package table has a row `Remote Zarr (by URL) | fsspec, aiohttp; obstore with S3 keys`.

## M13 — Local files still behave as before

1. Run **Scientific Data Viewer: Open Sample File**. **File Information** shows a **Size**; **Create Plot** on `tas` works, with the world's coastlines over the map (M24).
2. Open a local Zarr store: `artefacts/sample-data/sample_zarr_single_group_from_dataset.zarr` (run `python python/create_sample_data.py` first if `artefacts/sample-data/` is empty) with **Open Scientific Data Viewer (Folder)**. **Format: Zarr v3** (not "remote"); no `Reads …` note next to **Create Plot**; plots work; **Save** writes next to the store.

## M14 — The Remote Data view: catalogs and collections

1. Click the Scientific Data Viewer icon in the Activity Bar: the side bar shows **Remote Data (Zarr)**, and the Explorer no longer has it, nor the outline. Three catalogs, **ESA EOPF Sentinel Zarr Samples** (`stac.core.eopf.eodc.eu` in grey), **Copernicus Marine** (`stac.marine.copernicus.eu`) and **Microsoft Planetary Computer** (`planetarycomputer.microsoft.com`). If you opened remote stores in M1-M13, a **Recent** node comes first (M19).
2. Unfold **ESA EOPF Sentinel Zarr Samples**: 16 collections, each with its title and its id in grey, from **Sentinel-2 Level-2A** (`sentinel-2-l2a`) to **Sentinel-2 Level-2A (Zarr3)** (`sentinel-2-l2a-zarr3`). Hover one: its title in bold and the start of its description.
3. Hover **Sentinel-2 Level-2A**: a magnifier shows at the right of the row (M16).

## M15 — Items, pages and the assets of a product

1. Unfold **Sentinel-2 Level-2A**: 20 products (`S2…_MSIL2A_…`), the newest first, each with its date and cloud cover in grey (e.g. `2026-12-10 09:13 UTC · 100 % cloud`). The last row is **Load more…**.
2. Click **Load more…**: 20 older products take its place, and a new **Load more…** ends the list.
3. Hover a product: its id, date and cloud cover, `platform: sentinel-2b` (or `2a`, `2c`), `instruments: msi`, `product:type: S02MSIL2A`, and the URL of the item.
4. Unfold a product. In this order: **product: EOPF Product** (`Zarr store`); three groups **SR_10m: Surface Reflectance - 10m** (`group /measurements/reflectance/r10m`), **SR_20m**, **SR_60m**; 16 bands and maps from **AOT_10m: Aerosol optical thickness (AOT)** to **WVP_10m: Water vapour (WVP)** (`array in …`); then, with a plain file icon, **zipped_product: Zipped EOPF Product** (`application/zip`) and **product_metadata: Consolidated Metadata** (`application/json`).
5. Hover **zipped_product**: the tooltip ends with `Not a Zarr store: not opened by the viewer.` Click it: nothing opens.

## M16 — Search a collection

1. Click the magnifier of **Sentinel-2 Level-2A** (or right-click > **Search Items...**).
2. **Acquired in**: `Last 7 days`, `Last 30 days`, `Last 365 days`, `Any date`. Pick **Last 365 days**.
3. **Area: west,south,east,north in degrees (empty: whole world)**. Type `6.9,43.5,7.2`: `Four numbers: west,south,east,north (degrees), e.g. 6.9,43.5,7.2,43.75`, and **Enter** does nothing. Type `6.9,43.5,7.2,43.75` (Nice), **Enter**.
4. **Order**: `Most recent first`, `Least cloudy first`. Pick **Least cloudy first**.
5. A progress bar runs under the view title, then a node **Search · last 365 days · area 6.9,43.5,7.2,43.75 · least cloudy (20+ items)** comes first under **Sentinel-2 Level-2A**, unfolded and selected. Its products are on tile `T32TLP`, the least cloudy first (the first ones under 1 % cloud). Its last row is **Load more…**: click it, 20 more come.
6. Search again: **Any date**, empty area, **Most recent first**. **Search · any date (20+ items)** replaces the first search.
7. Search again: **Last 30 days**, area `6.9,43.5,7.2,43.75`. The **Order** list ends, after a line, with **Refine in Advanced Search...**: pick it. A tab **Search: Sentinel-2 Level-2A** opens (M22) with **Last days** `30` and **Box** chosen, **longitude** `6.9 : 7.2` and **latitude** `43.5 : 43.75`; nothing is searched yet.

## M17 — Open a group or a band: the whole product, at the group

1. Run the search of M16 step 5 again. Unfold its first product and click **SR_10m**. A tab named after the product (`S2…_MSIL2A_….zarr`) opens. When it is loaded, the viewer scrolls to **Group: /measurements/reflectance/r10m**.
2. **Troubleshooting > How this file was opened**: the URL is the product's (it ends with `.zarr`), not the group's.
3. Click **SR_60m**: no new tab; the same tab comes to the front and scrolls to **Group: /measurements/reflectance/r60m**. Click **B04_10m**: the same, at **Group: /measurements/reflectance/r10m**.
4. Click **product**: the same tab comes to the front.
5. Right-click the product row > **Copy URL**: a notification `Copied: https://stac.core.eopf.eodc.eu/collections/sentinel-2-l2a/items/S2…`. Right-click **SR_10m** > **Copy URL**: the URL ends with `.zarr/measurements/reflectance/r10m`.

## M18 — Copernicus Marine: a static catalog

1. Unfold **Copernicus Marine**: 364 products, without magnifier (a static catalog has no search). The first is **GLOBAL_ANALYSISFORECAST_PHY_001_024**.
2. Unfold it: 22 datasets, from **Statics (coordinates)**, **Statics (bathymetry)** to **Sea surface temperature anomaly, monthly**.
3. Unfold **Statics (bathymetry)**: **static: Dataset in Zarr** and **downsampled4: Downsampled dataset (by 4) in Zarr** (`Zarr store`), then **native: Native dataset** (`application/x-netcdf`) and **wmts: OGC Web Map Tile Service (WMTS)** (`application/xml`).
4. Hover **static**: under its URL, what the catalog declares (STAC datacube extension), before opening: `Dimensions: latitude -80 to 90 (step 0.08333), longitude -180 to 179.9 (step 0.08333), elevation -5728 to -0.494 m` and `Variables (3): deptho (Sea floor depth below geoid, m), deptho_lev (Model level number at sea floor, 1), mask (Land-sea mask: 1 = sea ; 0 = land, 1)`.
5. Click **downsampled4**. **Create Plot** on `deptho`: a world map of the sea floor depth, in about 3 seconds.
6. Click **static**. **Create Plot** on `deptho`: refused at once, `This plot would read about 83.9 MB of data, above the download budget of 64.0 MB. The chunks of deptho hold 512 x 1024 values (latitude, longitude), …`. Copernicus Marine publishes the downsampled store for such maps. The refusal offers `- latitude = 0:1536, longitude = 0:4320 (a window of 1536 x 4320 values): about 62.9 MB`, not `downsampled4`: another store is not looked for.

## M19 — Recent, Add STAC Catalog, settings

1. **Recent** is the first node of the view. Unfold it: the stores opened so far, from the view and by URL, the last one first, 10 at most. Each shows the store's name (`downsampled4.zarr`) and its host in grey; hover: the full URL. The product of M17 is listed once, without a group. Click an entry: its tab comes to the front (or it opens).
2. Click **+** (**Add STAC Catalog...**). Type `ftp://x`: `Enter an https:// (or http://) URL`. Type `https://api.explorer.eopf.copernicus.eu/stac` (EOPF Explorer, not a default catalog), **Enter**. The name box proposes `api.explorer.eopf.copernicus.eu`: type `EOPF Explorer`, **Enter**. The catalog comes last in the view; unfold it: 7 collections. **Preferences: Open User Settings (JSON)**: `scientificDataViewer.remote.catalogs` lists the four catalogs (the three defaults, then EOPF Explorer).
3. Unfold **Microsoft Planetary Computer** (a default catalog: no login): about 140 collections. Hover **Daymet Annual Hawaii**: its description, then `Dimensions: x -5802000 to -5519000 (step 1000), y -622000 to -39000 (step -1000), nv 2 values, time 1980-07-01 to 2020-07-01` and `Variables (7): vp (annual average of daily average vapor pressure, Pa), …`. Unfold it (`daymet-annual-hi`): **zarr-abfs** and **zarr-https** (`Zarr store`), then `No item`. Click **zarr-abfs**: an error notification `zarr-abfs: "abfs://" is not supported: use https://, http://, s3:// or gs://`, no tab. Click **zarr-https**: the store opens, signed with a Planetary Computer token (M20).
4. In the folder you opened, create `.vscode/settings.json` with `{"scientificDataViewer.remote.catalogs": [{"name": "From the workspace", "url": "https://example.com/catalog.json"}]}`. Click **Refresh Remote Data**: **From the workspace** does not appear (the setting is read from the user settings only). Delete the file.
5. Delete the **EOPF Explorer** entry from the user settings and save: it leaves the view at once.
6. Turn the network off. Unfold **Copernicus Marine** after a **Refresh Remote Data**: a row `Could not load: …` under it. Turn the network back on, **Refresh Remote Data**: the products come back.

## M20 — Microsoft Planetary Computer: a store that needs a token

1. Open `https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr` with the command. It opens in about 3 seconds: Daymet annual climate of Hawaii, variables `prcp`, `swe`, `tmax`, `tmin`, `vp`, dimensions `time` (41), `y` (584), `x` (284). (Before 0.15 signed it: `daymeteuwest.blob.core.windows.net refused anonymous access (HTTP 409)`.)
2. Troubleshooting > **How this file was opened**: the URL is followed by `# remote store (fsspec HTTP, Planetary Computer token)`. The token itself is shown nowhere.
3. **Settings** of `tmax`: `time` start `0`. **Create Plot**: a map of the Hawaiian islands (yearly mean of the daily maximum temperature), in about 3 seconds.

Not tested by hand: a public catalog whose links or redirects lead to a private address (`localhost`, `192.168.x`, `169.254.169.254`…) is not followed (`test/suite/remote/`).

## M21 — A store behind a login, with your credentials

Without an account, use the local store behind a test token: run `.venv/bin/python scripts/qa/remote/private_store.py` from the repository folder (it prints `Store: http://127.0.0.1:8765/ocean.zarr` and `Credentials: token sdv-local-test-token`), use that URL, pick **Token** in step 3 and type that token. With `--user edh`, the same token is the password of the user `edh` (**User and password**). Steps 1 to 9 then apply, except S3 (step 10). Stop the server with **Ctrl+C** at the end.

With an account on a service with a private Zarr store: an S3 bucket of yours (AWS, or an S3-compatible service such as CDSE or MinIO), or a server that takes a token or a user and password (DestinE Earth Data Hub). Skip the steps you have no credentials for. Never paste a secret in an issue, a chat or a test report.

1. Open your store with the command. The error page says `<host> refused anonymous access (HTTP 401)` (or 403) `to <URL>`, suggestion `If you have access to it, save credentials for <target>: Add credentials on this page, or Scientific Data Viewer: Add Credentials for a Remote Store... (a token, a user and password, or S3 keys)…`. `<target>` is `s3://<bucket>` or `https://<host>`.
2. Click **Add credentials** under the message (the same link is in the troubleshooting list). A box asks for the bucket or server, filled with `<target>`. Press **Enter**.
3. For an `https://` target, pick **Token**, **User and password** or **S3 access keys** (an S3-compatible service: then the URL is `https://<endpoint>/<bucket>/<path>`). An `s3://` target goes straight to S3 keys. Type the values: the token, password or secret key is masked. The S3 region can stay empty (AWS finds the bucket's region; other services use `us-east-1`).
4. A notification says `Credentials saved for <target>, in VS Code's secret storage. They are sent to this server only.` (`bucket` for `s3://`). The panel reloads by itself and shows the store.
5. Troubleshooting > **How this file was opened**: the URL is followed by `# remote store (fsspec HTTP, credentials of <target>)`, or `(obstore S3, credentials of <target>)` for S3 keys. Search the page (**Ctrl+F**) and **Show Extension Logs** for a few characters of the secret: not found.
6. Plot a variable with a slice: it works like a public store, the download budget included.
7. Run **Add Credentials for a Remote Store...** again for the same target with a wrong secret, then click **Refresh**: `<host> refused the credentials saved for <target> (HTTP 403) …` (or 401), suggestion `Check them: … replaces them, Remove Credentials for a Remote Store... deletes them…`.
8. Scientific Data Viewer side bar > **Remote Data (Zarr)** > `...` in the view title > **Remove Credentials for a Remote Store...**: the list shows `<target>` with its kind; pick it. `Credentials removed for <target>.` **Refresh**: refused anonymous access again.
9. Open **ERA5**: it opens as before; its open report says `(fsspec HTTP)`, without credentials.
10. With S3 keys and your own interpreter without `obstore` (the one of M12 step 2): `Opening <URL> with S3 keys needs the Python package obstore.`, and **Install obstore** in the troubleshooting list.

## M22 — Advanced Search of a collection

In the Remote Data view, **ESA EOPF Sentinel Zarr Samples** unfolded (M14). Close the tab of M16 step 7 if it is open.

1. Move the mouse over **Sentinel-2 Level-2A**: a funnel shows next to the magnifier. Click it (or right-click > **Advanced Search...**). A tab **Search: Sentinel-2 Level-2A** opens, `ESA EOPF Sentinel Zarr Samples` at the right of its header. It looks like the plot settings editor of the viewer: one card, a block per part with its name and a hint (**Period** `datetime`, **Area** `geometry`, **Filters** `queryables`, **Sort** `sortby`, **CQL2 filter**), the buttons in its footer. **Period** has the tab **Last days** with `30`, **Area** **Whole world**, **Sort** `datetime` `descending`, page size `20`. The **CQL2 filter** box holds `datetime >= TIMESTAMP('<date 30 days ago>T00:00:00Z')`.
2. **Area** > **Box**: two fields, **longitude** `west : east` and **latitude** `south : north`, each with a two-handle slider. Type `6.9 : 7.2` and `43.5 : 43.75`: the sliders follow, and the text gets `AND S_INTERSECTS(geometry, POLYGON((6.9 43.5, 7.2 43.5, 7.2 43.75, 6.9 43.75, 6.9 43.5)))`. Type `8` as west: `west must be left of east (…)` in red, and **Search** is greyed out. Put `6.9` back. Drag the east handle of the longitude slider to the left past the west one: it stops just before it.
3. **Add filter**: a row with a property list (`id`, `eo:snow_cover`, `eo:cloud_cover`, `view:sun_azimuth`, `view:sun_elevation`). Pick `eo:cloud_cover`, `<`, type `20`: the text gets `AND eo:cloud_cover < 20`. **Sort**: `eo:cloud_cover`, `ascending`.
4. **Search**: `Searching…`, then `<n> items, in the Remote Data view.` A node **Search · datetime >= TIMESTAMP(… (<n> items)** comes first under **Sentinel-2 Level-2A**, unfolded and selected, the least cloudy product first. The tab stays open.
5. In the text, add a line `AND (eo:snow_cover < 1 OR view:sun_elevation > 20)`. Under the box: **Other conditions (text only):** with that condition and a `×`. Change the cloud cover value to `30`: the condition stays at the end of the text. Click its `×`: it leaves the text.
6. Add a line `AND cloudiness < 5`: `Not a queryable of this collection: cloudiness. The catalog would return no item.` Remove the line. Add `AND id LIKE '%T32TLP` (no closing quote): `The text cannot be read (a quote is not closed): the form keeps its last state…`. **Search**: `Search failed: HTTP 500 for …` with the server's parser message. Close the quote.
7. **Area** > **Polygon**, paste `{"type":"Polygon","coordinates":[[[6.9,43.5],[7.2,43.5],[7.2,43.75],[6.9,43.5]]]}`: the text gets the triangle. Paste `nonsense`: a message in red, **Search** greyed out.
8. **Copy as Python**: `Copied as Python (pystac-client).` Paste it in a Python file: `Client.open("https://stac.core.eopf.eodc.eu").search(`, `filter="…"` on one line, `filter_lang="cql2-text"`, `method="GET"`. With pystac-client installed it runs and finds the same products. **Copy as curl**: `curl '<URL>'`; run it in a terminal: a JSON `FeatureCollection`.
9. Open any other tab in the same editor group, then come back to the search tab: the form and the text are as you left them.
10. On the results node of step 4: the pencil (**Edit Search...**) brings the tab back with the query of those results. Right-click > **Copy Search as Python** and **Copy Search as curl**: the query of those results.
11. Unfold **Copernicus Marine**: its products have no funnel (a static catalog has no search; M23 filters it by name).
12. Back in the search tab, the map under **Area** shows the coastlines and the box of step 2. The mouse over the map shows `lon …, lat …` above it. Turn the wheel over Italy: the map zooms around the mouse; drag it: it moves. **Fit**: the box fills the map.
13. **Draw box**, drag a box over Corsica: the box fields and the text follow, and the tool is **Move** again. **Polygon**, then **Draw polygon**: click four corners around Sardinia, then double-click: the text has `POLYGON((…))` with those corners, and the polygon box shows it. Click **Box**: the box over Corsica is back. Click **Polygon**: the Sardinia polygon is back.
14. **Draw polygon**, click two corners, press <kbd>Backspace</kbd>: the last one goes; <kbd>Escape</kbd>: the drawing is cancelled and the area does not change.

## M23 — Saved searches and Filter...

1. Run a search from the tab of M22 (any area). On the results node: the disk icon (**Save Search...**). The box holds the start of the filter; type `Corsica, last 30 days`, **Enter**. **Saved Searches** shows first under **ESA EOPF Sentinel Zarr Samples**, with `Corsica, last 30 days` and `sentinel-2-l2a` next to it. Its tooltip shows the filter.
2. Collapse and unfold `Corsica, last 30 days`: the search runs again and lists products. Right-click it: **Edit Search...** opens the tab with its query; **Copy Search as curl** copies a URL whose period starts 30 days before today.
3. Save another results node under the same name: still one `Corsica, last 30 days`. Its trash icon (**Remove Saved Search**): a confirmation, then it goes; with no saved search left, **Saved Searches** goes too.
4. **Copernicus Marine**: the filter icon of the catalog row (or right-click > **Filter...**). Type `medsea`: the products shrink while you type, to the 26 MEDSEA ones; the catalog row says `filter: medsea · 26 of 364`. **Enter**: the filter stays.
5. **Filter...** again, type `zzz`: `Nothing matches "zzz"`. **Escape**: `medsea` is back. **Filter...**, empty the box, **Enter**: every product is back and the catalog row shows its host again.

## M24 — Coastlines and borders over maps (basemap, issue #151)

1. The map of M3 (`r60m/b04`): the layout line above the image has the item `basemap EPSG:32632`, not outlined (automatic). Hover it: `Chosen automatically...`. The coastline lies on the edge between land and sea within about 1 km (the sea is the flat area at the bottom right).
2. Click the item `basemap`: the plot settings open on the field **basemap** (fieldset **Axes**), empty, showing `auto` in grey. Choose `off`, **Create Plot**: the same map without lines; the item reads `basemap off`, outlined.
3. Set **basemap** back to the empty value (auto) and plot again: the lines are back. Set `off` in the **Whole file** tab: every variable of the product plots without lines.
4. The v3 copy of the product (M4 step 6, `cpm_v300`), `r720m/b04`: `basemap EPSG:32632` again (its root says EPSG:4326, which must be skipped: if the lines are missing or pressed into a corner, it was not).
5. M20's Daymet store (Hawaii), `tmax` with `time` = `0`: `basemap Lambert Conic Conformal (2SP)`; each island has its coastline around it.
6. ERA5 of M5 (`2m_temperature`, `time` = `0`): `basemap lon/lat`, the world's coastlines and borders, longitudes 0 to 360 included (the Americas on the right half).
7. A local GeoTIFF: `artefacts/sample-data/sample_data_cog.tif`, `band_data` with `band` = `0`: `basemap EPSG:4326`. A plot that is not a map (a line, e.g. GFS of M6, or a histogram) has no `basemap` item.
8. In a dark theme and a light theme, the lines stay visible over a dark and a light part of the image (black line, light halo).

## M25 — Footprint of a STAC Item (issue #151, part 3)

1. Open the product of M2 (EOPF, `cpm_v270`). Card **Group: /**: after **Plot**, a section **Footprint (STAC)**, open. Its first line: `The geometry of the STAC Item in the attribute stac_discovery (S02MSIL2A_20261029T102051_0000_A065_TB6E, 2026-10-29T10:20:51.024000Z): longitude 6.53° to 7.89°, latitude 43.24° to 44.25°.`
2. The map below: about 20° wide, the coasts of southern France and northern Italy, the tile drawn as a filled shape over Nice and the Alps (its left edge slanted: the swath). The toolbar has **+**, **−**, **Fit** and the cursor position, no **Draw box** / **Draw polygon**.
3. Wheel over the tile: it zooms in around the pointer; drag: the map moves; **Fit**: back to the first view. Nothing is drawn by a click.
4. Cards of other groups (`/measurements`, `/conditions`...): no **Footprint** section. A local NetCDF file (**Open Sample File**): no section.
5. The v3 copy (`cpm_v300`): the same footprint, Item `S02MSIL2A_20261029T102051_00000_A0065_T34B` (its root also says `proj:code` `EPSG:4326`, which plays no role here).
6. **Expand All** and **Collapse All** open and close the section with the others. **Export** the page (HTML): the exported page shows the section and its map (not tested automatically).
7. Light and High Contrast themes: the coastlines and the footprint stay visible.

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
| M14  |                         |               |
| M15  |                         |               |
| M16  |                         |               |
| M17  |                         |               |
| M18  |                         |               |
| M19  |                         |               |
| M20  |                         |               |
| M21  |                         |               |
| M22  |                         |               |
| M23  |                         |               |
| M24  |                         |               |
| M25  |                         |               |
