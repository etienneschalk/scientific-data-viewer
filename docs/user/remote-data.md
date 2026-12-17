# Remote data

This page explains how to open Zarr stores that stay on a server: find one in a STAC catalog with the **Remote Data (Zarr)** view, or open one by its URL. It also covers the download budget of plots, stores behind a login, Microsoft Planetary Computer, proxies and the limits. Remote data is new in version 0.15.0.

The viewer reads only what it shows: the metadata of the store when it opens, the values of small variables, and the chunks a plot needs. Nothing else is downloaded.

## Before you start

- A Python environment with `fsspec` and `aiohttp`. The extension's own environment has them since 0.15.0: it is rebuilt once at the first start of that version (see [Automatic rebuild after an update](python-environment.md#automatic-rebuild-after-an-update)). With your own interpreter, run `pip install fsspec aiohttp`, or click **Install fsspec and aiohttp** on the error page.
- Zarr needs Python 3.11 or newer, zarr-python 3 and xarray 2025.3 or newer, for local and remote stores alike.
- Stores opened with S3 keys also need `obstore` and zarr-python 3.0.7 or newer (see [Stores behind a login](#stores-behind-a-login)).
- Internet access. Behind a proxy, read [Behind a proxy](#behind-a-proxy) first.

## Open a store by URL

1. Run **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...** from the Command Palette, or click the link icon in the title bar of the **Remote Data (Zarr)** view.
2. Paste the URL of the store. When the clipboard holds a URL, the box starts with it. Otherwise the box is empty and shows the ERA5 URL as an example, in grey.
3. Press <kbd>Enter</kbd>.

You should see a tab named after the last part of the URL (for example `hi.zarr`), with **Loading data...**, then the viewer page, as for a local file: groups, variables, attributes, encoding and plots. Opening takes a few seconds: about 3 s for the Daymet store of Planetary Computer, 5 s for an ESA EOPF Sentinel-2 product, 10 s for NASA MUR SST.

| URL                                                       | Example                                                                                                 | Read from                                                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `https://host/path/store.zarr`, or `http://`              | `https://data.dynamical.org/noaa/gfs/forecast/latest.zarr` (NOAA GFS forecasts)                         | the URL as given                                                                                        |
| `s3://bucket/path`                                        | `s3://mur-sst/zarr-v1` (NASA MUR SST on AWS)                                                            | `https://s3.<region>.amazonaws.com/bucket/path`; the viewer asks AWS for the region of the bucket first |
| `gs://bucket/path`, or `gcs://`                           | `gs://gcp-public-data-arco-era5/ar/1959-2022-full_37-1h-0p25deg-chunk-1.zarr-v2` (ERA5 on Google Cloud) | `https://storage.googleapis.com/bucket/path`                                                            |
| `https://<account>.blob.core.windows.net/<container>/...` | `https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr` (Daymet, on Planetary Computer) | the URL, signed when needed: see [Microsoft Planetary Computer](#microsoft-planetary-computer)          |

Anonymous `s3://` and `gs://` objects are plain HTTPS, so every store is read with the HTTP file system of fsspec: no AWS or Google SDK is needed. The URL points to the root of the store, often a folder whose name ends with `.zarr`. A URL that ends with a metadata document (`/zarr.json`, `/.zmetadata`, `/.zgroup`) opens the store that holds it.

The box checks the URL while you type. <kbd>Enter</kbd> does nothing while it shows one of these messages:

| Message                                                                                                     | Cause                                                                                                                                                                |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"ftp://" is not supported: use https://, http://, s3:// or gs://`                                          | Another scheme (`ftp://`, `abfs://`...).                                                                                                                             |
| `Enter a URL, e.g. https://host/path/store.zarr or s3://bucket/path/store.zarr`                             | Not a URL, for example a local path. Open a local store with **Open Scientific Data Viewer (Folder)** (see [Zarr stores](opening-files.md#zarr-stores)).             |
| `Remove the user and password from the URL: save them with "Add Credentials for a Remote Store..." instead` | A URL with `user:password@`. It would show in the tab title, in **Recent**, in the logs and in the open report. See [Stores behind a login](#stores-behind-a-login). |

Running the command again with a URL that is already open brings its tab to the front, unless [`scientificDataViewer.allowMultipleTabsForSameFile`](settings.md#scientificdataviewerallowmultipletabsforsamefile) is on. Every store you open is added to [Recent](#recent).

### What is different from a local file

- **File Information**: **File Path** is the URL (its **Copy** button copies it), **Format** is `Zarr (remote)`, **Used Engine** is `zarr`, and there is no **Size**. `scientificDataViewer.maxFileSize` does not apply: plots have a [download budget](#the-download-budget) instead.
- **Troubleshooting** > **How this file was opened**: the HTTPS URL the store is read from, followed by `# remote store (fsspec HTTP)`, and the keyword `create_default_indexes=False,  # viewer (remote store)` (xarray 2025.7.1 or newer). Copy the call into a Python session that has `fsspec` and `aiohttp` to open the store the same way. The call holds no token or credentials: a store that needs them is refused there.
- **Opening reads less.** xarray builds no index, so it does not read every 1D coordinate (AWS MUR SST took 31 s and 1,297 requests with indexes, under 1 s and 6 requests without), and date variables are not read in full.
- **Decoding** works as for a local store: the [decoding settings](opening-files.md#decoding-settings), **Reopen raw** and the `zarr` keys of `engineBackendKwargs` apply.
- **Plots** have a [download budget](#the-download-budget), and the download counts in the time limit: `scientificDataViewer.plotTimeoutMs`, but at least 60 s for a remote store. If plots of a slow server stop with `Plot request timeout`, raise that setting above 60000, then click **Refresh**.
- **Saving**: **Save**, **Save As...** and **Export Webview Content** write in the first folder of the workspace, or in your home folder when no folder is open: `sdv-plots/<store name>/<group path>/<variable>_<time>.png` for a plot, `<store name>_webview_<time>.html` for an export.
- **Tabs are closed** when VS Code closes or the window reloads, like the other tabs opened by a command: they do not come back at the next start. Open the store again from [Recent](#recent).

## Find a store in a catalog

[STAC](https://stacspec.org) (SpatioTemporal Asset Catalog) is the format most public catalogs of Earth observation and climate data use. The **Remote Data (Zarr)** view, in the **Scientific Data Viewer** side bar (its icon in the Activity Bar), browses STAC catalogs down to their Zarr stores. Browsing needs no Python: Python starts only when you open a store.

Click the Scientific Data Viewer icon in the Activity Bar (the bar of icons at the far left) to show the view. While a viewer tab is active, the **Scientific Data Structure** outline sits above it. The view requests nothing until you unfold a catalog. If you do not need it, right-click its title and choose **Hide**; drag it onto the Explorer icon if you prefer it there.

Its title bar shows these buttons when the mouse is over the view:

| Button           | What it does                                                                               |
| ---------------- | ------------------------------------------------------------------------------------------ |
| Link icon        | **Open Remote Dataset (Zarr URL)...**                                                      |
| `+`              | **Add STAC Catalog...**, see [Add or remove a catalog](#add-or-remove-a-catalog)           |
| Circular arrow   | **Refresh Remote Data**: loads the catalogs again                                          |
| **Collapse All** | Folds every row                                                                            |
| `...`            | **Add Credentials for a Remote Store...** and **Remove Credentials for a Remote Store...** |

The setting `scientificDataViewer.remote.catalogs` lists three catalogs by default:

| Catalog                            | URL                                                            | Kind           | Content                                                                                                                  |
| ---------------------------------- | -------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **ESA EOPF Sentinel Zarr Samples** | `https://stac.core.eopf.eodc.eu`                               | STAC API       | Sentinel-1, 2 and 3 products in the new EOPF Zarr format, 16 collections. The service keeps one year of products.        |
| **Copernicus Marine**              | `https://stac.marine.copernicus.eu/metadata/catalog.stac.json` | static catalog | 364 ocean products. Each dataset is published as several Zarr stores, cut by time, by area, or at a coarser resolution.  |
| **Microsoft Planetary Computer**   | `https://planetarycomputer.microsoft.com/api/stac/v1`          | STAC API       | About 140 collections; about 13 have Zarr stores (Daymet, gridMET, TerraClimate, CONUS404...), the others other formats. |

### Walk the tree

Unfold a catalog, then a collection, then an item. Each row shows a label, a short text in grey after it, and a tooltip when the mouse is over it:

| Row                           | Label and grey text                                                                | Tooltip                                                                                                                     | Click                                 |
| ----------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Catalog                       | its name, its host                                                                 | its URL                                                                                                                     | unfolds it                            |
| Collection                    | its title, its id                                                                  | the title, the start of the description, and [what the catalog declares](#see-what-a-store-holds-before-opening)            | unfolds it                            |
| Item                          | its id, its date and cloud cover, for example `2026-12-10 09:13 UTC · 100 % cloud` | the id, the date and cloud cover, `platform`, `instruments`, `product:type`, what the catalog declares, the URL of the item | unfolds its assets                    |
| Zarr asset                    | `<key>: <title>`, and `Zarr store`, `group <path>` or `array in <path>`            | its URL, what a click opens, what the catalog declares                                                                      | opens the store                       |
| Other asset (plain file icon) | `<key>: <title>`, and its media type, for example `application/zip`                | its URL and `Not a Zarr store: not opened by the viewer.`                                                                   | nothing                               |
| **Load more…**                |                                                                                    |                                                                                                                             | replaces itself with the next 20 rows |

A STAC API (EOPF) lists 20 items per page, in the order of the catalog, then **Load more…**. A collection also lists its own Zarr assets first, when it has some (Planetary Computer). A static catalog (Copernicus Marine) is walked by its links: products, then datasets, then assets. A row with nothing below it says `No item`, `No asset` or `No child catalog, item or Zarr asset`.

A row that cannot be loaded shows `Could not load: <reason>`, for example `No answer after 30 s: <URL>` or `HTTP 404 for <URL>`. The view keeps what it loaded until you click **Refresh Remote Data**, or until the setting changes: click it after the network comes back.

Right-click a row that has a URL (catalog, collection, item, asset, Recent entry) and choose **Copy URL**: the notification `Copied: <URL>` confirms it.

### Open a store, a group or a band

Click a Zarr asset. A `Zarr store` asset opens as with **Open Remote Dataset (Zarr URL)...**.

Some items also list nodes inside a product. An EOPF Sentinel-2 item lists the product (**product: EOPF Product**), three groups such as **SR_10m: Surface Reflectance - 10m** (`group /measurements/reflectance/r10m`), and single bands such as **B04_10m** (`array in /measurements/reflectance/r10m`). Only the root of an EOPF product has consolidated metadata, so a group opened alone would show nothing. A click on a group or a band opens the whole product, then scrolls the viewer to the group and unfolds its card. When the product is already open, its tab comes to the front and scrolls to the group. **How this file was opened** shows the URL of the product, not the URL of the group.

Assets in `abfs://` (Planetary Computer lists them next to its `zarr-https` assets) are refused with the notification `zarr-abfs: "abfs://" is not supported: use https://, http://, s3:// or gs://`. Open the `zarr-https` asset.

### Search a collection

The collections of a STAC API (EOPF) can be searched:

1. Click the magnifier at the right of the collection row (it shows when the mouse is over the row), or right-click the row and choose **Search Items...**.
2. **Acquired in**: pick `Last 7 days`, `Last 30 days`, `Last 365 days` or `Any date`.
3. **Area: west,south,east,north in degrees (empty: whole world)**: type four numbers, for example `6.9,43.5,7.2,43.75` (Nice), or nothing. The box checks them while you type: `Four numbers: west,south,east,north (degrees), e.g. 6.9,43.5,7.2,43.75`, `South must be below north, both between -90 and 90`, `West and east between -180 and 180`.
4. **Order**: pick `Most recent first` or `Least cloudy first`. The last choice, **Refine in Advanced Search...**, opens the Advanced Search tab with the period and area of steps 2 and 3 instead (catalogs that take CQL2 filters only, see below).

A progress bar runs under the view title. Then a row such as **Search · last 365 days · area 6.9,43.5,7.2,43.75 · least cloudy (20+ items)** comes first under the collection, unfolded and selected. `20+` means there are more pages: **Load more…** ends the list. A new search of the same collection replaces the previous one.

Static catalogs (Copernicus Marine) have no search. To find a product by name, click the filter icon at the right of the catalog row (or right-click it and choose **Filter...**) and type, for example `medsea`: only the rows whose title or id holds the text stay, case ignored, as you type. The catalog row then reads `filter: medsea · 26 of 364`. **Enter** keeps the filter, **Escape** puts back the one before; an empty text, or **Refresh**, shows every row again. **Filter...** works on every catalog, on its first level of rows (its collections or products).

### Advanced Search

Catalogs whose search takes CQL2 text filters (EOPF, Planetary Computer) also have an **Advanced Search**: click the funnel at the right of the collection row, or right-click it and choose **Advanced Search...**. A tab **Search: Sentinel-2 Level-2A** opens, one per collection:

- **Period**: the last N days, or a date range (UTC days, each end optional), or any date.
- **Area**: the whole world, a box, or a polygon. A box has two fields, **longitude** `west : east` and **latitude** `south : north`, each with a two-handle slider like the **Dimension slices** of the plot settings (a handle stops just before the other one). A polygon is pasted as GeoJSON (a `Polygon`, a `Feature`, or the first feature of a `FeatureCollection`) or WKT, for example from geojson.io or QGIS. Going from **Box** to **Polygon** and back keeps both. A box across the 180th meridian is refused: draw it as a polygon, or search each side.
- **Map**, under the area: the world's coastlines (Natural Earth, shipped with the extension: no tile server, no request) and the area of the form, however it was entered. **Draw box**: drag a box. **Draw polygon**: click the corners; double-click, press <kbd>Enter</kbd> or click the first corner to close it; <kbd>Backspace</kbd> removes the last corner, <kbd>Escape</kbd> cancels. **Move**, the tool after each drawing: drag to pan. The mouse wheel or **+** / **−** zoom, **Fit** shows the whole area. The longitude and latitude under the mouse show above the map. A drawn area replaces the box or polygon of the form.
- **Filters**: **Add filter** adds a row: a property of the collection (its queryables: for EOPF Sentinel-2, `eo:cloud_cover`, `eo:snow_cover`, `view:sun_azimuth`, `view:sun_elevation`, `id`), an operator and a value. `like` looks for the text anywhere (`T32TLP` finds the items of that Sentinel-2 tile); `in` takes values separated by commas.
- **Sort** on a property, ascending or descending, and the page size.
- **CQL2 filter**: the text the form writes, the query that is sent. You can edit it: what the form can show fills the form, the rest (an `OR`, a `NOT`, a function) is listed under **Other conditions (text only)**, each with a remove button, and kept when the form changes. A name that is not a property of the collection gets a warning: the catalog would return no item, without an error. While the text cannot be read (a quote or a bracket not closed), the form keeps its last state; **Search** sends the text as it is, and the catalog's error message shows under the buttons.

**Search** puts the results under the collection, like the quick search, as a row such as **Search · eo:cloud_cover < 10 AND id LIKE '%T32TLP%' (8 items)**; the tab stays open to change the query and search again. On that row, the pencil (**Edit Search...**) opens the tab with its query, and the right-click menu has **Copy Search as Python** (pystac-client) and **Copy Search as curl**, the same query for a notebook or a terminal. **Copy as Python** and **Copy as curl** in the tab copy the query as it is in the tab.

**Save Search...** (the disk icon of a results row, or its right-click menu) asks for a name and keeps the query under **Saved Searches**, the first row of its catalog. Unfolding a saved search runs it again. A period set in the form (`last 30 days`) stays relative and moves with the date; a period typed in the text stays as typed. Saving under the same name replaces the search; the trash icon removes it, after a confirmation. Its right-click menu has **Edit Search...**, **Copy Search as Python** and **Copy Search as curl**, like a results row. Saved searches are kept in VS Code's global state, like **Recent**.

### See what a store holds before opening

Some catalogs describe the dimensions and variables of their data (STAC datacube extension). The tooltips of their collections, items and Zarr assets then end with two lines. For **static**, in **Copernicus Marine** > **GLOBAL_ANALYSISFORECAST_PHY_001_024** > **Statics (bathymetry)**:

```text
Dimensions: latitude -80 to 90 (step 0.08333), longitude -180 to 179.9 (step 0.08333), elevation -5728 to -0.494 m
Variables (3): deptho (Sea floor depth below geoid, m), deptho_lev (Model level number at sea floor, 1), mask (Land-sea mask: 1 = sea ; 0 = land, 1)
```

At most 10 variables are listed. Copernicus Marine describes its items, Planetary Computer its collections; EOPF describes nothing. The text is shown as plain text: the markdown of a catalog is not rendered.

Copernicus Marine publishes several stores per dataset, cut for different uses. **static** and **downsampled4** hold the same bathymetry: a map of `deptho` reads 83.9 MB from **static** (refused by the default budget) and plots in about 3 s from **downsampled4**. Choose the store that fits the plot you want.

### Recent

Once you have opened a remote store, the view starts with **Recent**: the last 10 stores opened, from the view or by URL, the last one first. Each row shows the name of the store and its host. The tooltip gives the full URL. A click brings its tab to the front, or opens it. A product opened at a group is listed once, without the group.

**Recent** is kept in the global state of VS Code, on this machine. Settings Sync does not copy it.

### Add or remove a catalog

1. Click **+** in the title bar of the view, or run **Scientific Data Viewer: Add STAC Catalog...**.
2. Type the URL of a STAC API, or of a static `catalog.json`. It must start with `https://` or `http://`; otherwise the box says `Enter an https:// (or http://) URL`.
3. Type the name shown in the view. The box proposes the host of the URL.

The catalog comes last in the view, and is added to `scientificDataViewer.remote.catalogs` in your user settings. To remove a catalog or rename it, edit that setting (**Preferences: Open User Settings (JSON)**): the view follows at once.

```json
{
  "scientificDataViewer.remote.catalogs": [
    {
      "name": "ESA EOPF Sentinel Zarr Samples",
      "url": "https://stac.core.eopf.eodc.eu"
    },
    {
      "name": "Copernicus Marine",
      "url": "https://stac.marine.copernicus.eu/metadata/catalog.stac.json"
    },
    {
      "name": "Microsoft Planetary Computer",
      "url": "https://planetarycomputer.microsoft.com/api/stac/v1"
    },
    {
      "name": "EOPF Explorer",
      "url": "https://api.explorer.eopf.copernicus.eu/stac"
    }
  ]
}
```

The setting is read from your user settings only. A value in a workspace `.vscode/settings.json` is ignored, so a repository you clone cannot make VS Code request its URLs. A public catalog cannot send VS Code to your machine or your local network either: its links and redirects to `localhost`, `10.x`, `172.16-31.x`, `192.168.x`, `169.254.x` or local IPv6 addresses are not followed, and the row says `Could not load: <host> is a private address, linked from the public catalog <name>: not followed`. A catalog that you add on such an address may link inside it.

With an empty list and no recent store, the view shows `No STAC catalog in the setting scientificDataViewer.remote.catalogs.` and two links, **Add STAC Catalog...** and **Open Remote Dataset (Zarr URL)...**.

## The download budget

How much one plot downloads depends on how the store is cut into chunks. zarr reads whole chunks: one value of a chunk costs the whole chunk. One map of NOAA GFS reads 442.7 MB, because each chunk holds 105 forecast steps; a time series at one point of the same store reads 12.3 MB.

Before a plot of a remote store, the viewer adds up the chunks the plot touches, with its dimension slices, uncompressed, in the stored data type. This is an upper bound: compression, and chunks that were never written, make the real download smaller. When the sum is above `scientificDataViewer.remote.maxDownloadMB` (64 MB by default), the plot is refused at once, before anything is downloaded.

Sizes of the budget use powers of 1000: 1 MB is 10^6 bytes.

### The size next to Create Plot

For a remote store, the **Create Plot** button of each variable is followed by what the plot would read, before you click:

- `Reads at most 6.7 MB`, in grey: the plot fits the budget.
- `Reads about 302.0 MB, above the 64.0 MB budget`, in the warning color: the plot will be refused.

The note follows the [dimension slices](plotting.md#dimension-slices) as you type them. The page computes it from the chunk grid and the data type in the encoding of the variable: no request, no Python process.

It is hidden for local files, for a variable without a chunk grid, while a slice is invalid, and when [`showXarrayEncodingAttributes`](settings.md#scientificdataviewershowxarrayencodingattributes) is off (the encoding is then not sent to the page). It compares with the budget of the last load: after changing `remote.maxDownloadMB`, click **Refresh**. The plot itself uses the new value at once.

### When a plot is refused

The refusal shows under the plot buttons, like other plot errors. For the 10 m red band of an EOPF Sentinel-2 product:

```text
Error creating plot: Data processing error: This plot would read about 302.0 MB of data, above the download budget of 64.0 MB. The chunks of b04 hold 2048 x 2048 values (y, x), and every chunk the selection touches is read in full.
Cheaper plots within the budget:
- y = 4096:8192, x = 2048:8192 (a window of 4096 x 6144 values): about 50.3 MB
- /measurements/reflectance/r60m/b04 (the same variable in another group): about 6.7 MB
Or raise the setting scientificDataViewer.remote.maxDownloadMB.
```

The cheaper plots show the same data, each with its size, and are listed only when they fit the budget. The viewer looks for them in this order:

| Cheaper plot                                                                                                                                                                     | Example                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| One map of the last two dimensions, the other dimensions at their first selected index                                                                                           | ERA5 `2m_temperature` without a slice (2.3 TB): `time = 0 (one map of (latitude, longitude)): about 4.2 MB`                       |
| One series along each other dimension, and along a dimension set to one index when its chunks hold more than one step                                                            | GFS `temperature_2m` (442.7 MB): `lead_time = 0:209, latitude = 360, longitude = 720 (one series along lead_time): about 12.3 MB` |
| The largest window of whole chunks, centred in the selection                                                                                                                     | the window of the example above (50.3 MB)                                                                                         |
| The same variable in the sibling groups, largest first: the other resolutions of an EOPF product, and the overview levels of an EOPF product in Zarr v3 (`r60m` down to `r720m`) | `/measurements/reflectance/r60m/b04` (6.7 MB)                                                                                     |

To use one, type it in the **Dimension slices** of the variable (click its **Settings** button): `y = 4096:8192` is **start** `4096` and **stop** `8192` on the line of `y`; `time = 0` is `0` in **start**, with **stop** empty. For a group path, open the card of that group and plot the variable there. No button applies a cheaper plot for you.

When one chunk alone is above the budget, no cheaper plot exists and the refusal says so, for example `One chunk alone holds 64.8 MB: no plot of analysed_sst fits the budget. To plot it, raise the setting scientificDataViewer.remote.maxDownloadMB.` (NASA MUR SST). Raise the budget in your settings:

```json
{
  "scientificDataViewer.remote.maxDownloadMB": 100
}
```

A second check counts the bytes actually received, and stops a plot that passes the budget anyway (for example because of coordinates the estimate does not count): `This plot needs more than 64.0 MB of data (stopped after <size>, at <chunk>). Select fewer values along the dimensions with large chunks (Dimension slices), or raise the setting scientificDataViewer.remote.maxDownloadMB.`

The budget also stops a known limit of the [automatic layout](plotting.md#the-automatic-layout): a variable with 3 dimensions and no slice gets one panel per step of its first dimension. On ERA5 that is 552,264 panels; the budget refuses the plot (2.3 TB) in about 1 second.

## Stores behind a login

Some stores need a login: a bucket of your team, an S3-compatible service, a server that takes a token. Save credentials once for the bucket or the server of the store, then open the store as any other.

### What credentials are saved for

Credentials belong to a **target**, taken from the URL of the store. The target is lowercased and has no path: one set of credentials per bucket or server. Saving again for the same target replaces the previous set.

| Store URL                                | Target                | Kinds offered                                                                                                                            |
| ---------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `s3://bucket/path`                       | `s3://bucket`         | S3 access keys (AWS)                                                                                                                     |
| `gs://bucket/path`                       | `gs://bucket`         | token (an OAuth access token of Google Cloud)                                                                                            |
| `https://host[:port]/path`, or `http://` | `https://host[:port]` | token, user and password, or S3 access keys of an S3-compatible service at this address; over `http://` to another machine, S3 keys only |

| Kind                  | You type                                                                          | Sent as                                                                                     |
| --------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Token**             | the token (masked)                                                                | the header `Authorization: Bearer <token>`                                                  |
| **User and password** | the user, then the password (masked)                                              | HTTP Basic authentication                                                                   |
| **S3 access keys**    | the access key id, the secret access key (masked), then a region (can stay empty) | requests signed with AWS Signature V4, through `obstore`; the secret key itself is not sent |

For S3 keys, an empty region means the region of the bucket on AWS, and `us-east-1` on other services. With an `https://` target, S3 keys are for an S3-compatible service (MinIO for example): the URL of the store is then `https://<endpoint>/<bucket>/<path>`.

### Save credentials

From the error page of a store that refused you:

1. Open the store. The error page says `<host> refused anonymous access (HTTP 401) to <URL>.` (or 403), with the suggestion `If you have access to it, save credentials for <target>: Add credentials on this page, or Scientific Data Viewer: Add Credentials for a Remote Store... (a token, a user and password, or S3 keys). ...`.
2. Click **Add credentials** under the message. The same link is in the troubleshooting list of the page. A box asks for the bucket or server, filled with the target of the store. Press <kbd>Enter</kbd>.
3. For an `https://` target, pick **Token**, **User and password** or **S3 access keys**. An `s3://` target goes straight to S3 keys, a `gs://` target to a token.
4. Type the values. <kbd>Escape</kbd> at any step saves nothing.
5. A notification says `Credentials saved for <target>, in VS Code's secret storage. They are sent to this server only.` (`this bucket` for `s3://` and `gs://`). The tab reloads by itself and shows the store.

You can also save credentials before you open the store: run **Scientific Data Viewer: Add Credentials for a Remote Store...** from the Command Palette, or from the `...` menu of the Remote Data view. Type the target, or paste the URL of the store: the target is taken from it. A tab already open does not reload by itself: click **Refresh** in it.

**Troubleshooting** > **How this file was opened** then shows the URL followed by `# remote store (fsspec HTTP, credentials of <target>)`, or `# remote store (obstore S3, credentials of <target>)` for S3 keys: which credentials were used, never their value.

### Replace or remove credentials

- Credentials that the server refuses (wrong, or expired) give `<host> refused the credentials saved for <target> (HTTP 403) to <URL>.` (or 401), with an **Add credentials** button. Save new ones: they replace the old ones.
- **Scientific Data Viewer: Remove Credentials for a Remote Store...** (Command Palette, or the `...` menu of the Remote Data view) lists the targets with their kind. Pick one: `Credentials removed for <target>.` Without saved credentials, it says `No credentials are saved for remote stores.` Click **Refresh** in an open tab of that store to read it again without them.

### Where they go

- They are kept in the secret storage of VS Code (the keychain of your operating system), never in `settings.json`.
- The Python process that reads a store gets the credentials of that store's target only. They are never on its command line, in the logs, in the open report or in an exported page.
- A token or a password goes to its server only: when the store redirects to another host, the header is dropped.
- The extension never reads the files of other tools (`~/.aws/credentials`, `.netrc`, `gcloud` logins): it sends only what you typed.
- Catalogs are always requested without credentials: a private STAC catalog cannot be browsed.
- A token or a password goes over `http://` to this machine only (`localhost`, `127.x.x.x`, `::1`): it would cross the network in clear text. For another `http://` server, only S3 keys can be saved (they sign the requests; the secret key is not sent). Use `https://`.
- If a request fails while a plot reads a store behind a login, the plot error and the logs name the status and the URL only, never the token or the password.

### Packages for S3 keys

Tokens and passwords need nothing more than `fsspec` and `aiohttp`. S3 keys also need `obstore` (the extension's own environment has it) and zarr-python 3.0.7 or newer. Without them, opening the store says `Opening <URL> with S3 keys needs the Python package obstore.` (the error page has an **Install obstore** link), or `Opening <URL> with S3 keys needs zarr-python 3.0.7 or later.`

### Try it without an account

From a clone of the repository, `scripts/qa/remote/private_store.py` serves a small store on your machine only, behind a test token:

```bash
.venv/bin/python scripts/qa/remote/private_store.py
```

It prints the URL of the store, `http://127.0.0.1:8765/ocean.zarr`, and the test token. Open that URL, click **Add credentials**, pick **Token**, and type the test token the script prints. With `--user <name>`, the same token is the password of that user: pick **User and password**. Stop the server with <kbd>Ctrl</kbd>+<kbd>C</kbd>.

## Microsoft Planetary Computer

Planetary Computer keeps its data in Azure Blob Storage accounts (`*.blob.core.windows.net`) that refuse anonymous reads with HTTP 409. It gives anyone a read token for one account and container, valid about 45 minutes, with no account needed.

When a `*.blob.core.windows.net` store refuses an anonymous request, the viewer asks `https://planetarycomputer.microsoft.com/api/sas/v1/token/<account>/<container>` for a token, and sends it to that store only. Each Python process (the opening, then each plot) asks for its own token, so it does not expire while you work. A public Azure store asks nothing. A container that Planetary Computer does not know keeps the refusal (`... refused anonymous access (HTTP 409) ...`). A store for which you saved credentials gets no Planetary Computer token.

The token is shown nowhere: **How this file was opened** says `# remote store (fsspec HTTP, Planetary Computer token)`.

Example: `https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr` (Daymet annual climate of Hawaii) opens in about 3 seconds. With `time` = `0` in its dimension slices, `tmax` plots a map of the islands.

Its catalog, `https://planetarycomputer.microsoft.com/api/stac/v1`, is listed by default; it needs no account. Most of its collections hold other formats (COG imagery): **Filter...** on its row finds the others (`daymet`, `terraclimate`). Its collections show their Zarr assets first: open **zarr-https**; **zarr-abfs** is refused.

## Behind a proxy

The two halves of the extension reach the network in different ways:

- **Catalogs** (the Remote Data view) are requested by the extension host, with Node.js: the proxy settings of VS Code apply.
- **Stores** are read by Python (fsspec and aiohttp). It reads the proxy variables (`HTTPS_PROXY`, `HTTP_PROXY`, `NO_PROXY`) of the environment VS Code was started from. The extension does not pass the `http.proxy` setting of VS Code to Python: start VS Code from a shell where `HTTPS_PROXY` is set. The S3 region and Planetary Computer token requests use the same variables.

Without the proxy, opening a store fails with `Cannot reach <host>: ...` and the suggestion `Check the network connection. Behind a proxy, set HTTPS_PROXY in the environment VS Code is started from.`

Not tested yet behind a corporate proxy: the catalog requests, and the stores opened with S3 keys (obstore).

## Limits

- **Zarr only, with consolidated metadata.** Object stores do not list their files to anonymous HTTP clients, so a store without consolidated metadata (`.zmetadata`, or `consolidated_metadata` in `zarr.json`) shows nothing: `The store at <URL> shows no variable and no group.` Only the provider can fix it (`zarr.consolidate_metadata`).
- **Every plot opens the store again** (one Python process per request): 0.2 to 2 seconds per plot, on top of the download.
- **Remote tabs are closed** when VS Code closes or the window reloads, and do not come back at the next start: open the store again from **Recent**.
- **Search only on STAC APIs**: by date, area and cloud cover; the Advanced Search, with any property of the collection, only where the catalog takes CQL2 text filters. No preview of an item before it is opened (thumbnail, footprint on a map); once open, its root group shows the footprint ([Footprint section](exploring-data.md#the-footprint-section)).
- **Cheaper plots are listed, not applied.** Stores at another URL (Copernicus Marine's **downsampled4** next to **static**) are not proposed, nor overview levels that are not sibling groups.
- **Credentials are typed in the extension**, one set per bucket or server: no AWS profiles, `.netrc` or `gcloud` login. Tokens that expire (after minutes or hours on some services) must be saved again when the server refuses them. The credentials were tested against local servers only (a token, a password, S3 Signature V4), not against real cloud services, and on Linux only, not with the macOS and Windows keychains.
- **Private addresses are told by the URL only**: a public host name that points to a private address is not detected.
- **Recent is per machine.**
- **No `abfs://` URLs**: open the `zarr-https` asset of Planetary Computer instead.
