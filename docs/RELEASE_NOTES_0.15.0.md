# Scientific Data Viewer v0.15.0 Release Notes

**TL;DR** — Find public Zarr data in STAC catalogs, open it by a click or by its URL, and look inside it without downloading it.

- **Remote Data (Zarr) view**, in the extension's own side bar (a new icon in the Activity Bar, with the **Scientific Data Structure** outline, which leaves the Explorer): public STAC catalogs (ESA EOPF Sentinel products, Copernicus Marine and Microsoft Planetary Computer by default), down to their collections, items and Zarr stores. Search a collection by date, area and cloud cover, or open its **Advanced Search** tab: a form (date range, a box or a polygon drawn on an offline world map or typed, filters on any property the catalog lists, sort) and the CQL2 text filter it writes, which you can also edit by hand; the results go to the tree, a search can be saved and run again, and the query can be copied as Python or curl. **Filter...** finds a product of a catalog by name. Hover a store to see the dimensions and variables its catalog declares; click it to open it.
- **Open Remote Dataset (Zarr URL)...**: a new command takes an `https://`, `s3://` or `gs://` URL and opens the store in the viewer, like a local file: groups, variables, attributes, encoding, plots. It works on ESA's new EOPF Sentinel products, Copernicus Marine, ERA5 on Google Cloud, CMIP6, NOAA GFS, AWS open data and Microsoft Planetary Computer (signed with its anonymous read tokens).
- **Stores behind a login**: **Add Credentials for a Remote Store...** saves a token, a user and password, or S3 access keys for one bucket or one server, in VS Code's secret storage. They are sent to that bucket or server only.
- **Download budget**: before a plot of a remote store, the viewer adds up the chunks the plot needs. Above `scientificDataViewer.remote.maxDownloadMB` (64 MB) the plot is refused at once, with the size and the reason, instead of downloading hundreds of MB, and with the cheaper plots that fit: one map, one series, a window, the same band at a coarser resolution. The size also shows next to **Create Plot** before you click, and follows the dimension slices you type.
- **Footprint of a STAC Item**: a group whose attributes hold a STAC Item (the root of every EOPF product, in `stac_discovery`) gets a **Footprint (STAC)** section: where the data is, on a world map, offline.
- **Coastlines and borders over maps**: a plot whose axes are longitude / latitude, or carry a declared CRS (EOPF products, GeoTIFF, CF grid mappings), gets Natural Earth coastlines and country borders, offline. The plot control **basemap** turns them `off`.
- **Nested attributes of variables**: with `scientificDataViewer.nestedAttributesView` on (the default), the attributes of variables and coordinates, and every Xarray Encoding section, show as a tree, like group attributes already did. Every variable of an EOPF Sentinel product has such an attribute (`_eopf_attrs`).
- The extension's own Python environment gains `fsspec`, `aiohttp` and `obstore`, and is rebuilt once at the first start.
- **Documentation in three parts**: a user guide, a developer guide and a knowledge base for coding agents ([`docs/README.md`](README.md)). The extension pages (Open VSX, Marketplace, VS Code) get a Changelog tab.
- How to use it, step by step: [Remote data](user/remote-data.md) in the user guide.

## Rationale

### Why remote Zarr

ESA is moving the Sentinel products to Zarr (EOPF), and much climate and weather data is already published as public Zarr stores: ERA5 and CMIP6 on Google Cloud, Copernicus Marine's ARCO layer, NOAA forecasts on AWS. These stores are meant to be read in place: a user who wants to know what a product holds should not download gigabytes first. No VS Code tool opened them; web viewers exist, but they do not decode the data with xarray, and they are not in the editor.

[`docs/design/REMOTE_ZARR.md`](design/REMOTE_ZARR.md) surveys the public catalogs and measures 13 public stores. 0.15 builds its first two phases: open one store by URL (P1), and browse STAC catalogs down to their stores (P2).

### Why a catalog view

A URL is hard to find: an EOPF Sentinel-2 product is `https://data.eodc.eu/collections/EOPF_ZARR/products/cpm_v270/S02MSIL2A/2026/10/29/S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr`. Users find data through catalogs, and the public ones speak STAC: the EOPF STAC API (16 collections, a search endpoint) and Copernicus Marine's static catalog (364 products; each dataset published as several Zarr stores, cut by time, by area, or downsampled). The view walks both kinds the same way: catalog, collection, item, assets.

Three choices come from the real catalogs:

- **A node inside a product opens the product.** EOPF items list the product root and nodes inside it (`…zarr/measurements/reflectance/r10m`, even single bands). Only the root has consolidated metadata: a node opened alone shows nothing. So a group or band asset opens the whole product and scrolls the viewer to its group.
- **Browsing needs no Python.** The extension host requests the catalogs itself (Node's HTTPS client, so VS Code's proxy settings apply). Expanding a node is one request; Python starts only when a store is opened.
- **Search: quick, then advanced.** A STAC API answers a search by date, area and cloud cover; the quick search asks for these with presets (last 7 / 30 / 365 days, least cloudy first). The Advanced Search adds what users asked for next: a date range, a polygon, any property of the collection (snow cover, sun elevation, a Sentinel-2 tile in the item id), as one query shown two ways, a form and its CQL2 text. The text is the standard filter language of STAC APIs, so a query can be checked, edited by hand, and reused in a notebook (Copy as Python). EOPF's answers decided the details: CQL2 text goes by GET, on one line, with boxes written as polygons, because other forms return no item or an error (design and measurements: `docs/design/REMOTE_SEARCH.md`). The map draws the area on Natural Earth coastlines shipped in the page (27.5 kB), not on map tiles: tiles would tell a tile server which area the user looks at and need a dependency and a wider Content Security Policy. The tab uses the viewer's stylesheet and the parts of the plot settings editor (blocks, fields, two-handle sliders), so both look and work alike.

### What the extension may request

The catalog list is a URL list that VS Code requests on its own, so it follows the rule of `engineBackendKwargs`: `scientificDataViewer.remote.catalogs` is machine-scoped and read from the user settings only. A repository you clone cannot add a catalog through its `.vscode/settings.json`. And a public catalog cannot send VS Code to this machine or its local network: links and redirects from a public host to `localhost`, `10.x`, `172.16-31.x`, `192.168.x`, `169.254.x` (cloud metadata) or local IPv6 addresses are not followed. A catalog you add on such an address may link inside it.

One request goes to a third party: Microsoft Planetary Computer keeps its data in Azure storage accounts that refuse anonymous reads, and gives anyone a read token for one account and container. When a store on `*.blob.core.windows.net` refuses an anonymous request, the Python side asks Planetary Computer for that token (the request names the account and the container), and sends it to that store only. A public Azure store asks nothing. The token is valid about 45 minutes and is shown nowhere.

### Credentials

Much of the data worth looking at needs a login: a team's own bucket, CDSE's S3 endpoint, DestinE's Earth Data Hub, NASA Earthdata. Without credentials, the viewer stopped at "refused anonymous access". 0.15 takes them, with the smallest surface that still covers these services:

- **Saved by hand, for one target.** **Add Credentials for a Remote Store...** (Command Palette, the `...` menu of the Remote Data view, or the **Add credentials** link of the error page) asks for a bucket (`s3://bucket`, `gs://bucket`) or a server (`https://host`), then a token, a user and password, or S3 access keys. The extension never reads the files of other tools (`~/.aws/credentials`, `.netrc`): it sends only what you gave it.
- **Kept in VS Code's secret storage** (the OS keychain), never in `settings.json`. A Python run gets the credentials of its own store only, in an environment variable: never on its command line, in the logs, the open report (it says `credentials of https://host`) or an exported page.
- **Sent to that target only.** A token goes in the `Authorization` header of the store's requests; when a store redirects to another host (a CDN), aiohttp drops it. Catalogs never bring credentials, and the Remote Data view still calls catalogs anonymously.
- **S3 keys sign the requests** (AWS Signature V4) through `obstore`, the Rust object-store client: for AWS (`s3://bucket/...`) and for S3-compatible services at an `https://` address (CDSE, MinIO: `https://host/bucket/...`).

A store that refuses anonymous access now says which target to save credentials for; refused credentials are named as such, with how to replace them.

A security review of these paths before the release (2026-12-15) led to four changes. A failed chunk read during a plot no longer puts the token or the password in the plot error and the log: aiohttp's error holds the request headers, and the plot error printed it whole. Every log line and error message of the Python process now goes through a redaction of the secrets of the run, whatever path they take. aiohttp no longer sends the passwords of `~/.netrc` (it did, because proxy support turned on its `trust_env`). A token or a password goes over `http://` to this machine only. And a catalog can no longer reach a local address written as IPv6 (`[::ffff:127.0.0.1]`), nor send a search body to another host than its own.

### How it reads them

Anonymous `s3://` and `gs://` objects are plain HTTPS, so every store is read through fsspec's HTTP file system: no AWS or Google SDK. Only stores with saved S3 keys go through `obstore`. What changes from a local file, each measured on real stores:

- **No default indexes at opening** (xarray 2025.7.1 and later): xarray otherwise reads every 1D coordinate to build its indexes. Opening AWS MUR SST took 31 seconds and 1,297 requests; it now takes under a second and 6 requests. The viewer selects by position, so it needs no index.
- **No min / max of datetime variables** for a remote store: reading the time axis of MUR SST in full took 27 seconds, and the viewer does not show these values.
- **The bucket's region for `s3://`**: through the global AWS endpoint, chunk reads of a us-west-2 bucket failed with HTTP 500.
- **403 means "absent"**: object stores without public listing (Copernicus Marine) answer 403 for a file that does not exist, both for the Zarr version probe and for chunks never written (over land). A store is reported private only when no metadata answers at all.

### Why a download budget

How much one plot downloads depends on how the store is cut into chunks, by orders of magnitude. One map of NOAA GFS reads 442 MB, because the store is cut into blocks of 105 forecast steps; a time series at one point reads 12 MB. Copernicus Marine publishes the same variable twice: a map costs about 50 MB in one copy and 4.7 GB in the other.

The chunk grid is in the metadata, so the size of a plot is known before reading: each chunk the selection touches, uncompressed. That is an upper bound; compression makes the real download smaller. Above the budget, the plot is refused with the size and the chunk shape, so the user knows which dimension to slice. A second check counts the bytes actually received and stops a read that passes the budget anyway.

A refusal also lists the plots of the same data that fit, each with its size, in the syntax of the Dimension slices fields: one map of the last two dimensions, one series along each of the others, the largest window of whole chunks centred in the selection, and the same variable in the sibling groups, largest first (the 20 m and 60 m bands of an EOPF product, the overview levels of an EOPF v3 product down to 720 m). They come from the same chunk grid, so they cost nothing to compute. On GFS the series along the forecast steps (12 MB) is offered next to a 363 x 363 window (55 MB); on a Sentinel-2 10 m band (302 MB), a 4096 x 6144 window (50 MB) and the 60 m band (7 MB).

The same estimate shows next to **Create Plot** before any click (`Reads at most 6.7 MB`, or `Reads about 302.0 MB, above the 64.0 MB budget` in the warning color), and changes as the dimension slices are typed. The chunk grid and the stored dtype are already in the encoding the viewer received, so the webview computes it with the backend's rule: no request and no Python process per keystroke, where the design first planned an `estimate` mode of the backend.

The budget also stops a known limitation of the automatic layout on remote stores: a 3D variable without a slice gets one panel per step of its first dimension (`docs/PLOTTING.md`). On ERA5 that is 552,264 panels; the estimate (2.3 TB) refuses it in about a second.

### Changelog in the package

Open VSX, the Marketplace and the extension view of VS Code read the changelog from the `.vsix`, not from the repository. The `.vscodeignore` allowlist named `README.md` but not `CHANGELOG.md`, so the Changelog tab of the Open VSX page was empty and the other two had none. `!CHANGELOG.md` adds it: one more file in the package, about 86 KB. `vsce` rewrites the relative links of the changelog to GitHub, as for the README.

### Documentation for users, developers and agents

The remote data of this release is in these guides too, with its own user page (`docs/user/remote-data.md`).

The README was the only user documentation, and the developer docs had grown by accretion (`docs/DEVELOPMENT.md`, `docs/QUICKSTART.md`, `docs/TECHNICAL_ARCHITECTURE.md`), partly stale. The new docs are plain Markdown read on GitHub, without a documentation build, in three folders:

- `docs/user/`: for scientists using the extension, sorted by need: a tutorial (getting started), how-to guides (Python setup, opening, exploring, plotting, troubleshooting), reference (settings, commands, formats) and an explanation (how it works). This is the Diátaxis split; each page has one purpose.
- `docs/developer/`: for contributors: setup tutorial, architecture (codemap, boundaries, invariants: the ARCHITECTURE.md pattern), one page per part of the code, testing, recipes for common changes, release, conventions.
- `docs/agents/`: an exhaustive knowledge base for coding agents: every file, every message, CLI flag and JSON field, the internals, the invariants with their reasons, the tooling traps, the test inventory, and what past work sessions taught (decisions, rejected approaches, pitfalls, open threads). `CLAUDE.md` stays the short file loaded in every session and points to it.

The existing documents stay where they are, because scripts, the changelog and the release notes link to them. To keep the new docs true, a new check (`checks.py docs`, paranoia step `docs`) fails on a broken link, anchor or repository path, and `CLAUDE.md` asks agents to update the knowledge base in the same commit as the change.

### v0.13 screenshots

The README shows the v0.14 screenshots since 0.14.0. The four `media/screenshots/v0.13-*.png` files were kept until 0.14.0 was published, because the 0.13.1 page on the Marketplace loaded them from the repository. 0.14.0 replaced that page, so nothing uses them any more.

### `publish.sh` and the global `vsce`

`publish.sh` used the global `vsce` when one was installed. For 0.14.0, packaging took 46 s with it, and several minutes before `artefacts/` was cleaned. A CPU profile puts 43 of 48 s in `minimatch`: `vsce` checks each file of the project folder against the `.vscodeignore` patterns, and the `minimatch` 10.2.6 of the global install rebuilds a regular expression each time. `.vscodeignore` decides what goes into the package, not which files `vsce` reads, so `artefacts/`, `.vscode-test/` and `.venv/` are all checked.

The project's `vsce` is the same version (4.1.0) but runs with `minimatch` 11, forced by the `overrides` of `package.json`. It packages in 4.5 s. Paranoia's `package` step already used it (`npm run package`).

`publish.sh` now picks `./node_modules/.bin/vsce` first, then a global `vsce`, then `npx @vscode/vsce`. The same command checks the Marketplace login (`verify-pat`) and publishes: the project's `vsce` reads the login saved by `vsce login`.

## Upgrade notes

- **The extension's own environment is rebuilt once** (`scientificDataViewer.python.useExtensionOwnEnvironment` on): `fsspec`, `aiohttp` and `obstore` join its requirements, and `ENVIRONMENT_REVISION` goes from 3 to 4: the environment is rebuilt at the next start (a few minutes, with a progress notification). An environment still at revision 2 (0.13.x) is rebuilt only once, for both 0.14's seaborn and these.
- **Your own interpreter** needs `pip install fsspec aiohttp` for remote stores only. Without them, opening one shows `Missing dependencies for Zarr (remote) files: fsspec, aiohttp`; the error page has an **Install fsspec and aiohttp** link. S3 keys also need `pip install obstore` (link on the error page too) and zarr-python 3.0.7 or later; tokens and passwords do not.
- New settings: `scientificDataViewer.remote.maxDownloadMB` (default 64) and `scientificDataViewer.remote.catalogs` (user settings only; default: EOPF and Copernicus Marine).
- **A new icon in the Activity Bar**: the extension's side bar. It holds the **Scientific Data Structure** outline, which is no longer in the Explorer, and the new **Remote Data (Zarr)** view, which requests nothing until you unfold a catalog. Right-click a view title > **Hide** to hide it; drag a view onto the Explorer icon to have it there again.
- Variable and coordinate attributes, and the Xarray Encoding sections, are now trees when `scientificDataViewer.nestedAttributesView` is on (the default). Set it to `false` for the flat rows of 0.14.
- A plot of a remote store gets at least 60 s, whatever `scientificDataViewer.plotTimeoutMs` says: its time includes the download.
- A token or a password is sent over `http://` to this machine only (`localhost`, `127.x.x.x`, `::1`). For another `http://` server, only S3 keys can be saved; credentials already saved for such a server are ignored, with a warning in the log. Use `https://`.
- Maps of local files get coastlines and borders when their axes are georeferenced (the layout line says `basemap`). Set the plot control **basemap** to `off` at the **Whole file** level to plot without them.
- Nothing else changes for local files.

## Manual verification

The full procedure, on real public datasets: [`docs/v0.15/MANUAL_TEST_PLAN_0.15.0.md`](v0.15/MANUAL_TEST_PLAN_0.15.0.md). In short:

1. **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...** with an EOPF Sentinel-2 product URL: the product opens in about 5 seconds; **Format: Zarr (remote)**; 19 groups with variables.
2. **Create Plot** on `/measurements/reflectance/r60m/b04`: a map of the coast near Nice in a few seconds.
3. **Create Plot** on `/measurements/reflectance/r10m/b04`: refused at once, `This plot would read about 302.0 MB of data, above the download budget of 64.0 MB…`, then **Cheaper plots within the budget**: a window `y = 4096:8192, x = 2048:8192` (50.3 MB) and `/measurements/reflectance/r60m/b04` (6.7 MB).
4. ERA5 (`gs://…`): `2m_temperature` with the slice `time` = `0` gives a world map; without a slice, the plot is refused (2.3 TB), and the refusal offers `time = 0 (one map of (latitude, longitude)): about 4.2 MB`.
5. A private store (`s3://veda-data-store/…`): `… refused anonymous access (HTTP 403) …`, with a suggestion.
6. The Scientific Data Viewer icon of the Activity Bar > **Remote Data (Zarr)** > **ESA EOPF Sentinel Zarr Samples** > **Sentinel-2 Level-2A**: 20 products with date and cloud cover, then **Load more…**.
7. The magnifier on **Sentinel-2 Level-2A**: last 365 days, area `6.9,43.5,7.2,43.75`, least cloudy first: a **Search · …** node first, with products over Nice.
8. Unfold a product, click **SR_10m**: the whole product opens, scrolled to the group `/measurements/reflectance/r10m`.
9. **Copernicus Marine** > **GLOBAL_ANALYSISFORECAST_PHY_001_024** > **Statics (bathymetry)** > **downsampled4**: the store opens; `deptho` plots a world bathymetry map.
10. **Recent** lists the stores opened (by a click or by URL).
11. In the EOPF product of step 1, next to **Create Plot** of `r10m/b04`: `Reads about 302.0 MB, above the 64.0 MB budget`; of `r60m/b04`: `Reads at most 6.7 MB`. In the **Settings** of `r10m/b04`, type `y` `4096` : `8192`, `x` `2048` : `8192`: the note becomes `Reads at most 50.3 MB`.
12. Hover **static** (step 9's item): `Dimensions: latitude -80 to 90 (step 0.08333), …` and `Variables (3): deptho (Sea floor depth below geoid, m), …`.
13. Open `https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr` (Planetary Computer): it opens in about 3 seconds, signed; `tmax` with `time` = `0` plots a map of Hawaii.
14. A store behind a login (yours, or the local one of `scripts/qa/remote/private_store.py`): open it, click **Add credentials** under the message, enter the token or keys: the panel reloads and shows the store; Troubleshooting > How this file was opened says `credentials of <target>`, not the secret. **Remove Credentials for a Remote Store...**, then **Refresh**: refused again.
15. `npx vsce ls | grep CHANGELOG`: `CHANGELOG.md` is listed (95 files).
16. `ls media/screenshots/`: no `v0.13-*.png` file. `grep -rn "v0.13-" README.md docs/documentation.json` finds nothing.
17. `./publish.sh --dry-run`: the tools check prints `vsce: 4.1.0 (./node_modules/.bin/vsce)`, and **Creating .vsix package...** takes a few seconds.
18. After publishing, the README on the Marketplace and Open VSX pages shows every image, and the Changelog tab shows the 0.15.0 section with working links (<https://open-vsx.org/extension/eschalk0/scientific-data-viewer/changes>).
19. Open `docs/README.md` on GitHub (branch of the release): the three guides and every link render; the diagrams and screenshots show. `.venv/bin/python scripts/paranoia/checks.py docs` prints `SUMMARY: links, anchors and repository paths of ... pages resolve`.
20. In the EOPF product of step 1, card **Group: /measurements/reflectance/r60m**, open `b04`: **Attributes** shows `_eopf_attrs` as a branch; click it: `add_offset`, `coordinates`, `dimensions`, `dtype`, `fill_value`, `long_name`... **Xarray Encoding** shows `preferred_chunks` as a branch. In the outline, `b04 (float64)` > **Attributes** > `_eopf_attrs` has children; click one: the page scrolls to it. With `scientificDataViewer.nestedAttributesView` set to `false` and **Refresh**: one flat row `_eopf_attrs : {…}`.
21. The funnel on **Sentinel-2 Level-2A** (step 6): a tab **Search: Sentinel-2 Level-2A** opens, with `datetime >= TIMESTAMP('…')` (30 days ago) in the CQL2 filter. **+ Add filter**, `eo:cloud_cover` `<` `10`: the text gets `AND eo:cloud_cover < 10`. Add `AND (eo:snow_cover < 1 OR view:sun_elevation > 20)` at the end of the text: that condition shows under **Other conditions**. **Search**: a **Search · datetime >= …** node first under the collection, and `… items, in the Remote Data view.` under the buttons. Right-click that node > **Copy Search as Python**: pystac-client code with `filter_lang="cql2-text"` and `method="GET"`.
22. In the same tab, **Area** > **Box**: two fields, **longitude** and **latitude**, each with a two-handle slider. Drag the west handle to the right past the east one: it stops just before it. On the map, **Draw box**, drag over the south of France: the fields and the text follow, and the tool is **Move** again. **Polygon**, **Draw polygon**, click four corners, double-click: the text has `POLYGON((…))`. **Box** again: the box of the south of France is back.
23. **Search**, then the disk icon of the results node: name it `South of France`. **Saved Searches** shows first under **ESA EOPF Sentinel Zarr Samples**; unfold `South of France`: it runs and lists items. Its trash icon asks, then removes it.
24. The filter icon of **Copernicus Marine**, type `medsea`: 26 products stay, the catalog row says `filter: medsea · 26 of 364`. **Escape**: every product is back.
25. Step 2's map of `r60m/b04`: a coastline along the sea and the France–Italy border (dashed); the layout line says `basemap EPSG:32632`. In its **Settings**, **basemap** `off`, **Create Plot**: no lines, `basemap off` outlined. Open `artefacts/sample-data/sample_climate.nc`, plot `tas`: the world's coastlines, `basemap lon/lat`.
26. Open the EOPF product of step 1, card **Group: /**: a **Footprint (STAC)** section after **Plot** says `The geometry of the STAC Item in the attribute stac_discovery (…)` with longitude 6.53° to 7.89°, latitude 43.24° to 44.25°, and a map 20° wide with the tile drawn over Nice. Wheel and drag move the map; there are no drawing tools. A group without STAC attributes (`/measurements`) has no such section.

## Known limitations

- **Credentials are typed in the extension**, one set per bucket or server: no AWS profiles, `.netrc` or `gcloud` login. Tokens that expire (DestinE, CDSE: minutes to hours) are pasted again when refused. A private STAC catalog cannot be browsed. Tested against local servers only (a token, a password, S3 Signature V4), not yet against AWS, CDSE or DestinE. An `http://` target gets its credentials in clear: use `https://` except for local test servers.
- Microsoft Planetary Computer is signed because its tokens are anonymous. Its catalog is listed by default, but most of its about 140 collections hold other formats (use **Filter...**), and its `abfs://` assets are refused (open the `zarr-https` one).
- **Search only on STAC APIs**, by date, area and cloud cover. A static catalog (Copernicus Marine) is browsed, not searched: **Filter...** matches the names of its first level of rows only, not dates or areas. The Advanced Search works only on catalogs that take CQL2 text filters (EOPF and Planetary Computer do). A box across the 180th meridian must be drawn or pasted as a polygon. The map is plate carrée with 1:110m coastlines, enough to draw a region, not to place a point to the kilometre (type or paste it), and it does not show the footprints of the results. Saved searches live in VS Code's global state on this machine (not Settings Sync), and a filter is lost at **Refresh**.
- **No preview of an item before it is opened** (thumbnail, footprint on a map): the footprint shows only once the product is open, in the **Footprint (STAC)** section of its root group. The tooltip shows its date, cloud cover, platform and product type, and the dimensions and variables its catalog declares (Copernicus Marine, Planetary Computer; EOPF declares none).
- **Private addresses are told by the URL only**: a public host name that resolves to a private address is not detected.
- **Recent is per machine**: it lives in VS Code's global state, not in Settings Sync.
- **Remote tabs are closed** when VS Code closes or the window reloads, and do not come back at the next start, like the other tabs opened by a command: reopen the store from **Recent**. A later release restores them (a webview serializer, with a setting to keep today's behaviour).
- **Consolidated metadata is needed.** Object stores do not list their files to anonymous HTTP clients, so a store without consolidated metadata shows nothing; the viewer says so.
- **Cheaper plots are listed, not applied**: type them in the Dimension slices fields, or plot the other group. Stores at another URL (Copernicus Marine publishes `downsampled4` next to `static`) are not proposed, nor overview levels that are not sibling groups.
- **The size next to Create Plot needs the encoding**: it is hidden when `scientificDataViewer.showXarrayEncodingAttributes` is off, and for a variable without a chunk grid. Like the refusal, it is the uncompressed size of whole chunks (an upper bound). It compares with the budget of the last load: after changing `remote.maxDownloadMB`, click **Refresh** (the plot itself uses the new value at once).
- **The basemap is lines only**: Natural Earth 1:50m coastlines and borders, coarse at the scale of a few km, no land or ocean fill, no rivers. Axes without CF units, a CRS or the names `lon` / `lat` get none.
- **Every plot reopens the store** (one Python process per request): 0.2 to 2 seconds per plot, on top of the download.
- **Zarr needs Python 3.11, zarr-python 3 and xarray 2025.3 or later**, for local and remote stores alike: older xarray releases cannot open a Zarr store with zarr-python 3. This predates 0.15; 0.15 states it. With an older xarray, a Zarr store now shows `Missing dependencies for Zarr v3 files: xarray>=2025.3` (`pip install xarray>=2025.3`) instead of `'NoneType' object has no attribute 'read_only'`.
- 0.14.0 and older versions keep an empty Changelog tab on Open VSX: a published version cannot be changed.
- On a fresh clone, `publish.sh` checks the tools before `npm ci`, so it can still fall back to a global `vsce`. Run `npm ci` once first.
- The older documents (`docs/DEVELOPMENT.md`, `docs/PLOTTING.md`, `CONTRIBUTING.md`, the README, the walkthrough text...) are not updated. Writing the new docs against the code found places where they, and a few parts of the code, disagree: the list is in `docs/agents/open-threads.md` § Found while writing these docs (2026-12-12), left for later releases.

## Summary of changes

| Area            | Change                                                                                                                                                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Added**       | Command **Open Remote Dataset (Zarr URL)...**: public Zarr stores over `https://`, `s3://`, `gs://` (`remote.py`, `src/common/remote.ts`)                                                                                         |
| **Added**       | **Remote Data (Zarr)** view: STAC catalogs, collections, items, Zarr assets; search; Recent; setting `remote.catalogs` (`src/remote/`)                                                                                            |
| **Added**       | Download budget of remote plots, setting `scientificDataViewer.remote.maxDownloadMB` (64 MB): estimate before reading, read backstop                                                                                              |
| **Added**       | A refused plot lists cheaper plots that fit: one map, one series, a window of whole chunks, the same variable in a sibling group                                                                                                  |
| **Added**       | Microsoft Planetary Computer stores open, signed with its anonymous read tokens (asked only after Azure refused, sent to that store only)                                                                                         |
| **Added**       | Tooltips of the Remote Data view: the dimensions and variables a catalog declares (STAC datacube extension)                                                                                                                       |
| **Added**       | Next to **Create Plot** of a remote store: what the plot reads, above the budget or not, computed in the webview as the slices are typed                                                                                          |
| **Added**       | Credentials for stores behind a login: token, user and password, S3 keys; VS Code secret storage; sent to their bucket or server only                                                                                             |
| **Added**       | **Advanced Search** of a STAC collection: form and CQL2 text both ways, GET request, Edit Search, Copy Search as Python / curl, Refine from the quick search (`src/shared/cql2.ts`, `src/remote/searchPanel.ts`, `searchPage.ts`) |
| **Added**       | Saved searches (run again when unfolded, a relative period stays relative) and **Filter...** on a catalog (`RemoteDataView.ts`, 3 commands)                                                                                       |
| **Added**       | Map in the Advanced Search: offline Natural Earth coastlines, draw a box or a polygon, pan and zoom (`searchMap.ts`, `worldOutline.ts`, `scripts/world_outline.py`)                                                               |
| **Added**       | Basemap over maps: Natural Earth coastlines and borders, offline; CRS from CF, `spatial_ref`, `proj:code`, EOPF STAC; control **basemap** (`plotting/basemap.py`)                                                                 |
| **Added**       | **Footprint (STAC)** section of a group holding a STAC Item: its geometry (else bbox) on the offline world map (`shared/stacFootprint.ts`, `render/footprint.ts`)                                                                 |
| **Added**       | `CHANGELOG.md` in the `.vsix` (Changelog tab)                                                                                                                                                                                     |
| **Changed**     | The Advanced Search uses the viewer's stylesheet and the parts of the plot settings editor; the box is two fields with two-handle sliders                                                                                         |
| **Changed**     | The extension's own Activity Bar icon and side bar: the outline (from the Explorer) and the Remote Data view                                                                                                                      |
| **Changed**     | Nested attributes view also for variable and coordinate attributes and every Xarray Encoding section; the outline follows                                                                                                         |
| **Changed**     | `fsspec`, `aiohttp`, `obstore` in the extension's own environment (rebuilt once); install link on the error page; Getting Started page                                                                                            |
| **Changed**     | Zarr states its floor (Python 3.11, zarr-python 3, xarray 2025.3): older xarray reported as missing, not an AttributeError                                                                                                        |
| **Removed**     | `media/screenshots/v0.13-*.png` (4 files)                                                                                                                                                                                         |
| **Fixed**       | A plot of a remote store is no longer stopped by the viewer page after 20 s: the page waits 60 s, like the host                                                                                                                   |
| **Security**    | Secrets kept out of plot errors and logs (`RemoteReadError`, redaction); no `~/.netrc` passwords; tokens and passwords over `http://` to this machine only; catalog address check and search bodies tightened                     |
| **Docs**        | User guide, developer guide, agents knowledge base (`docs/user`, `docs/developer`, `docs/agents`), with the remote data (`docs/user/remote-data.md`); check `docs`                                                                |
| **Docs**        | README (feature, usage section, setting), `docs/DEVELOPMENT.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/architecture/`                                                                                                           |
| **Development** | `publish.sh` uses the project's `vsce` first (4.5 s, not 46 s)                                                                                                                                                                    |
| **Development** | Design and prototype (`docs/design/REMOTE_ZARR.md`, `scripts/prototypes/remote_zarr.py`); `npm run screenshots -- --file <URL>`                                                                                                   |
| **Development** | Design of a richer catalog search (`docs/design/REMOTE_SEARCH.md`); its phases S1 to S4 are built                                                                                                                                 |
| **Development** | `record.mjs --scenario`: `remote-tour.mjs` takes the screenshots of the feature in a real VS Code (`artefacts/remote-tour/shots/`)                                                                                                |
| **Development** | `scripts/qa/remote/`: a local store behind a test token; a live check of private stores with the maintainer's credentials (`paranoia.sh --full`)                                                                                  |
