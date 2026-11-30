# Scientific Data Viewer v0.16.0 Release Notes

**TL;DR** — Open a public Zarr store by its URL, and look inside it without downloading it.

- **Open Remote Dataset (Zarr URL)...**: a new command takes an `https://`, `s3://` or `gs://` URL and opens the store in the viewer, like a local file: groups, variables, attributes, encoding, plots. It works on ESA's new EOPF Sentinel products, Copernicus Marine, ERA5 on Google Cloud, CMIP6, NOAA GFS and AWS open data. Public data only.
- **Download budget**: before a plot of a remote store, the viewer adds up the chunks the plot needs. Above `scientificDataViewer.remote.maxDownloadMB` (64 MB) the plot is refused at once, with the size and the reason, instead of downloading hundreds of MB.
- The extension's own Python environment gains `fsspec` and `aiohttp`, and is rebuilt once at the first start.

## Rationale

### Why remote Zarr

ESA is moving the Sentinel products to Zarr (EOPF), and much climate and weather data is already published as public Zarr stores: ERA5 and CMIP6 on Google Cloud, Copernicus Marine's ARCO layer, NOAA forecasts on AWS. These stores are meant to be read in place: a user who wants to know what a product holds should not download gigabytes first. No VS Code tool opened them; web viewers exist, but they do not decode the data with xarray, and they are not in the editor.

[`docs/design/REMOTE_ZARR.md`](design/REMOTE_ZARR.md) surveys the public catalogs and measures 13 public stores. 0.16 builds its first phase: open one store by URL.

### How it reads them

Anonymous `s3://` and `gs://` objects are plain HTTPS, so every store is read through fsspec's HTTP file system: no AWS or Google SDK, no credentials. What changes from a local file, each measured on real stores:

- **No default indexes at opening** (xarray 2025.7.1 and later): xarray otherwise reads every 1D coordinate to build its indexes. Opening AWS MUR SST took 31 seconds and 1,297 requests; it now takes under a second and 6 requests. The viewer selects by position, so it needs no index.
- **No min / max of datetime variables** for a remote store: reading the time axis of MUR SST in full took 27 seconds, and the viewer does not show these values.
- **The bucket's region for `s3://`**: through the global AWS endpoint, chunk reads of a us-west-2 bucket failed with HTTP 500.
- **403 means "absent"**: object stores without public listing (Copernicus Marine) answer 403 for a file that does not exist, both for the Zarr version probe and for chunks never written (over land). A store is reported private only when no metadata answers at all.

### Why a download budget

How much one plot downloads depends on how the store is cut into chunks, by orders of magnitude. One map of NOAA GFS reads 442 MB, because the store is cut into blocks of 105 forecast steps; a time series at one point reads 12 MB. Copernicus Marine publishes the same variable twice: a map costs about 50 MB in one copy and 4.7 GB in the other.

The chunk grid is in the metadata, so the size of a plot is known before reading: each chunk the selection touches, uncompressed. That is an upper bound; compression makes the real download smaller. Above the budget, the plot is refused with the size and the chunk shape, so the user knows which dimension to slice. A second check counts the bytes actually received and stops a read that passes the budget anyway.

The budget also stops a known limitation of the automatic layout on remote stores: a 3D variable without a slice gets one panel per step of its first dimension (`docs/PLOTTING.md`). On ERA5 that is 552,264 panels; the estimate (2.3 TB) refuses it in about a second.

## Upgrade notes

- **The extension's own environment is rebuilt once** (`scientificDataViewer.python.useExtensionOwnEnvironment` on): `fsspec` and `aiohttp` join its requirements, and `ENVIRONMENT_REVISION` goes from 3 to 4: the environment is rebuilt at the next start (a few minutes, with a progress notification). An environment still at revision 2 (0.13.x) is rebuilt only once, for both 0.14's seaborn and these.
- **Your own interpreter** needs `pip install fsspec aiohttp` for remote stores only. Without them, opening one shows `Missing dependencies for Zarr (remote) files: fsspec, aiohttp`; the error page has an **Install fsspec and aiohttp** link.
- New setting: `scientificDataViewer.remote.maxDownloadMB` (default 64).
- Nothing changes for local files.

## Manual verification

The full procedure, on real public datasets: [`docs/v0.16/MANUAL_TEST_PLAN_0.16.0.md`](v0.16/MANUAL_TEST_PLAN_0.16.0.md). In short:

1. **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...** with an EOPF Sentinel-2 product URL: the product opens in about 5 seconds; **Format: Zarr (remote)**; 19 groups with variables.
2. **Create Plot** on `/measurements/reflectance/r60m/b04`: a map of the coast near Nice in a few seconds.
3. **Create Plot** on `/measurements/reflectance/r10m/b04`: refused at once, `This plot would read about 302.0 MB of data, above the download budget of 64.0 MB…`.
4. ERA5 (`gs://…`): `2m_temperature` with the slice `time` = `0` gives a world map; without a slice, the plot is refused (2.3 TB).
5. A private store (`s3://veda-data-store/…`): `… refused anonymous access (HTTP 403) …`, with a suggestion.

## Known limitations

- **Public data only.** Stores that need a login, a token or a signature are refused with a message (Microsoft Planetary Computer, NASA Earthdata, CDSE). Planned in later phases of the design.
- **No catalog browsing yet.** The URL must be found elsewhere (for EOPF: [the EOPF STAC API](https://stac.core.eopf.eodc.eu), asset **product**). A catalog tree in VS Code is the next phase.
- **Remote tabs are not restored** after a window reload, like the other tabs opened by a command: run the command again.
- **Consolidated metadata is needed.** Object stores do not list their files to anonymous HTTP clients, so a store without consolidated metadata shows nothing; the viewer says so.
- **Plots are refused, not reduced**: the message says what to slice; the viewer does not yet propose a coarser overview level or a cheaper plot.
- **Every plot reopens the store** (one Python process per request): 0.2 to 2 seconds per plot, on top of the download.
- **Zarr needs Python 3.11, zarr-python 3 and xarray 2025.3 or later**, for local and remote stores alike: older xarray releases cannot open a Zarr store with zarr-python 3. This predates 0.16; 0.16 states it. With an older xarray, a Zarr store now shows `Missing dependencies for Zarr v3 files: xarray>=2025.3` (`pip install xarray>=2025.3`) instead of `'NoneType' object has no attribute 'read_only'`.

## Summary of changes

| Area            | Change                                                                                                                                    |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Added**       | Command **Open Remote Dataset (Zarr URL)...**: public Zarr stores over `https://`, `s3://`, `gs://` (`remote.py`, `src/common/remote.ts`) |
| **Added**       | Download budget of remote plots, setting `scientificDataViewer.remote.maxDownloadMB` (64 MB): estimate before reading, read backstop      |
| **Changed**     | `fsspec` and `aiohttp` in the extension's own environment (rebuilt once); install link on the error page; Getting Started page            |
| **Changed**     | Zarr states its floor (Python 3.11, zarr-python 3, xarray 2025.3): older xarray reported as missing, not an AttributeError                |
| **Development** | Design and prototype (`docs/design/REMOTE_ZARR.md`, `scripts/prototypes/remote_zarr.py`); `npm run screenshots -- --file <URL>`           |
| **Docs**        | README (feature, usage section, setting), `docs/DEVELOPMENT.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/architecture/`                   |
