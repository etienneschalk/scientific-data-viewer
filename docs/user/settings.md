# Settings

This page lists every setting of Scientific Data Viewer: its id, type, default, allowed values, what it changes and when the change applies. It is for users who want to tune how files are opened, shown and plotted.

The extension has **27 settings**, all under `scientificDataViewer.*` in `package.json` (`contributes.configuration`). In the VS Code Settings editor they all appear under one entry, **Extensions > Scientific Data Viewer**. This page sorts them into the five groups used by the README: General Settings (which also holds the two `remote.*` settings of remote Zarr stores), Virtual Environment Settings, Feature Flags, Display, Decoding (xarray).

## Change a setting

1. Open the Command Palette (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>) and run **Scientific Data Viewer: Show Settings**. The Settings editor opens, filtered on `scientificDataViewer`.
2. Change the value there, or click **Open Settings (JSON)** (icon at the top right of the Settings editor) to edit `settings.json` by hand.
3. Check the "Applies" column of the [summary table](#all-settings-at-a-glance): most settings need a **Refresh** of the open viewers (circular arrow at the top right of the viewer).

Three settings are machine-scoped (`"scope": "machine"`): `scientificDataViewer.python.overridePythonInterpreter`, `scientificDataViewer.engineBackendKwargs` and `scientificDataViewer.remote.catalogs`. The extension reads them from your **user** settings only. A value in a workspace `.vscode/settings.json` (for example in a cloned repository) is ignored, so a repository cannot choose the program the extension runs, the options passed to xarray, or the URLs VS Code requests.

## When a change applies

| Applies                       | Settings                                                                                                                                                                                                                                                                                                                           | What to do                                                                                                                                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Immediately                   | `python.overridePythonInterpreter`, `python.useExtensionOwnEnvironment`, `remote.catalogs`                                                                                                                                                                                                                                         | Nothing. For the Python settings, the extension looks for the interpreter again, and viewers that show an error are reloaded. For `remote.catalogs`, the Remote Data view loads the catalogs again. |
| At the next plot              | `matplotlibStyle`, `facetgridFigsize`, `plotTimeoutMs` and `remote.maxDownloadMB` (see their sections)                                                                                                                                                                                                                             | Click **Create Plot** again.                                                                                                                                                                        |
| At the next load or Refresh   | `maxFileSize`, `convertBandsToVariables`, `smallVariableBytes`, `smallValueDisplayMaxLen`, `nestedAttributesView`, `orderGroupsAlphabetically`, `showXarrayEncodingAttributes`, `expandAllIncludesXarrayEncoding`, `netcdfEngineOrder`, `showInheritedCoordinates`, `showLoadTimeInLocalTime`, `decoding.*`, `engineBackendKwargs` | Click **Refresh** in each open viewer, or close and open the file again.                                                                                                                            |
| At the next opening of a file | `allowMultipleTabsForSameFile`, `devMode`                                                                                                                                                                                                                                                                                          | Open the file again.                                                                                                                                                                                |
| At the next export            | `webviewExportTheme`                                                                                                                                                                                                                                                                                                               | Export again.                                                                                                                                                                                       |
| After a window reload         | `outlineEnabled`                                                                                                                                                                                                                                                                                                                   | Run **Developer: Reload Window**.                                                                                                                                                                   |

Settings that change how the file is opened (`convertBandsToVariables`, `netcdfEngineOrder`, `showInheritedCoordinates`, `decoding.*`, `engineBackendKwargs`) are also read by every plot. Use **Refresh** after changing them, so the page and the next plots describe the same opening of the file.

## All settings at a glance

| Setting                                                                                      | Type                       | Default                            | Group               | Applies             |
| -------------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------- | ------------------- | ------------------- |
| [`maxFileSize`](#scientificdataviewermaxfilesize)                                            | number (MB)                | `1000000000000`                    | General             | next load           |
| [`matplotlibStyle`](#scientificdataviewermatplotlibstyle)                                    | string                     | `""`                               | General             | next plot           |
| [`webviewExportTheme`](#scientificdataviewerwebviewexporttheme)                              | string (enum)              | `""`                               | General             | next export         |
| [`smallVariableBytes`](#scientificdataviewersmallvariablebytes)                              | number (bytes)             | `1000`                             | General             | next load           |
| [`smallValueDisplayMaxLen`](#scientificdataviewersmallvaluedisplaymaxlen)                    | number (characters)        | `500`                              | General             | next load           |
| [`facetgridFigsize`](#scientificdataviewerfacetgridfigsize)                                  | array of 2 numbers         | `[]`                               | General             | next plot           |
| [`plotTimeoutMs`](#scientificdataviewerplottimeoutms)                                        | number (ms)                | `20000`                            | General             | next plot / Refresh |
| [`remote.maxDownloadMB`](#scientificdataviewerremotemaxdownloadmb)                           | number (MB)                | `64`                               | General             | next plot / Refresh |
| [`remote.catalogs`](#scientificdataviewerremotecatalogs)                                     | array of objects (machine) | EOPF and Copernicus Marine         | General             | immediately         |
| [`python.overridePythonInterpreter`](#scientificdataviewerpythonoverridepythoninterpreter)   | string (machine)           | `""`                               | Virtual environment | immediately         |
| [`python.useExtensionOwnEnvironment`](#scientificdataviewerpythonuseextensionownenvironment) | boolean                    | `false`                            | Virtual environment | immediately         |
| [`allowMultipleTabsForSameFile`](#scientificdataviewerallowmultipletabsforsamefile)          | boolean                    | `false`                            | Feature flags       | next opening        |
| [`devMode`](#scientificdataviewerdevmode)                                                    | boolean                    | `false`                            | Feature flags       | next opening        |
| [`convertBandsToVariables`](#scientificdataviewerconvertbandstovariables)                    | boolean                    | `true`                             | Feature flags       | next load           |
| [`outlineEnabled`](#scientificdatavieweroutlineenabled)                                      | boolean                    | `true`                             | Feature flags       | window reload       |
| [`orderGroupsAlphabetically`](#scientificdataviewerordergroupsalphabetically)                | boolean                    | `true`                             | Display             | next load           |
| [`showXarrayEncodingAttributes`](#scientificdataviewershowxarrayencodingattributes)          | boolean                    | `true`                             | Display             | next load           |
| [`expandAllIncludesXarrayEncoding`](#scientificdataviewerexpandallincludesxarrayencoding)    | boolean                    | `false`                            | Display             | next load           |
| [`showInheritedCoordinates`](#scientificdataviewershowinheritedcoordinates)                  | boolean                    | `true`                             | Display             | next load           |
| [`netcdfEngineOrder`](#scientificdataviewernetcdfengineorder)                                | array of strings (enum)    | `["netcdf4", "h5netcdf", "scipy"]` | Display             | next load           |
| [`nestedAttributesView`](#scientificdataviewernestedattributesview)                          | boolean                    | `true`                             | Display             | next load           |
| [`showLoadTimeInLocalTime`](#scientificdataviewershowloadtimeinlocaltime)                    | boolean                    | `true`                             | Display             | next load           |
| [`decoding.maskAndScale`](#scientificdataviewerdecodingmaskandscale)                         | string (enum)              | `"default"`                        | Decoding            | next load           |
| [`decoding.decodeTimes`](#scientificdataviewerdecodingdecodetimes)                           | string (enum)              | `"default"`                        | Decoding            | next load           |
| [`decoding.decodeCoords`](#scientificdataviewerdecodingdecodecoords)                         | string (enum)              | `"default"`                        | Decoding            | next load           |
| [`decoding.useCftime`](#scientificdataviewerdecodingusecftime)                               | string (enum)              | `"default"`                        | Decoding            | next load           |
| [`engineBackendKwargs`](#scientificdataviewerenginebackendkwargs)                            | object (machine)           | `{}`                               | Decoding            | next load           |

The ids in the first column leave out the `scientificDataViewer.` prefix. "Next load" means the next opening of a file, or a **Refresh** of an open viewer.

## General Settings

### `scientificDataViewer.maxFileSize`

Type `number`, default `1000000000000`. Unit: MB, where 1 MB is 1024 × 1024 bytes.

A file larger than this limit is not loaded: the viewer shows the error `File too large (<size>MB). Maximum allowed: <limit>MB`. Directory stores (Zarr folders) and remote stores are not checked. The default (10^12 MB) means no practical limit. The viewer also reads 0 or a negative value as "no limit", but the Settings editor marks such a value as invalid, because the schema asks for a number above 0. Use a large number instead.

```json
{
  "scientificDataViewer.maxFileSize": 2048
}
```

### `scientificDataViewer.matplotlibStyle`

Type `string`, default `""` (empty).

The [matplotlib style](https://matplotlib.org/stable/gallery/style_sheets/style_sheets_reference.html) used for plots. Empty: the style follows the VS Code theme at the time of each plot, `dark_background` for a dark or high contrast dark theme, `default` otherwise. Plots already drawn keep their colors when you switch theme: plot again to redraw them.

Any name of `matplotlib.pyplot.style.available` works, for example `ggplot`, `bmh` or `seaborn-v0_8-whitegrid`. A name matplotlib does not know gives the default style, and the line under the plot shows the note `Style '<name>' not found: default style used (setting scientificDataViewer.matplotlibStyle)`. The name `seaborn`, given as an example in the setting's description, is such a name with recent matplotlib (checked with matplotlib 3.10): use `seaborn-v0_8` instead.

### `scientificDataViewer.webviewExportTheme`

Type `string`, default `""` (empty).

The theme of the HTML file written by **Export Webview Content** (see [Export the page](exploring-data.md#export-the-page)). It does not change the live viewer.

| Value                   | Meaning                       |
| ----------------------- | ----------------------------- |
| `""`                    | Use the current VS Code theme |
| `"Default Dark+"`       | Default Dark+ theme           |
| `"Default Light+"`      | Default Light+ theme          |
| `"Solarized Dark"`      | Solarized Dark theme          |
| `"Solarized Light"`     | Solarized Light theme         |
| `"High Contrast Dark"`  | High Contrast Dark theme      |
| `"High Contrast Light"` | High Contrast Light theme     |

### `scientificDataViewer.smallVariableBytes`

Type `number`, default `1000` (bytes).

A variable or coordinate whose data takes at most this many bytes has its values read when the file loads, and shown at the top of its card, as numpy prints them. 1000 bytes is 125 values in `float64`, 250 in `float32`. Set `0` to turn the feature off: no values are read. Larger values make the loading slower on files with many small variables. See [issue #102](https://github.com/etienneschalk/scientific-data-viewer/issues/102).

### `scientificDataViewer.smallValueDisplayMaxLen`

Type `number`, default `500` (characters).

Maximum length of the values text shown for a small variable. A longer text is cut and ends with `...`. Used only when `smallVariableBytes` is above 0.

### `scientificDataViewer.facetgridFigsize`

Type `array` of 2 numbers, each at least `0.1`, default `[]` (empty).

`[width, height]` in inches, passed to xarray as `set_options(facetgrid_figsize=...)` for **faceted** plots only (plots with `row` or `col` facets). Empty: xarray's default. A value that is not two numbers of at least 0.1 is ignored. Needs xarray 2026.04 or later.

```json
{
  "scientificDataViewer.facetgridFigsize": [4, 3]
}
```

### `scientificDataViewer.plotTimeoutMs`

Type `number`, default `20000` (20 s), minimum `1000` (1 s), maximum `600000` (10 min).

How long a plot may take. When the time is up, the plot is cancelled, its Python process is stopped, and the Plot section shows `Plot request timeout: The plot generation took too long (>20s). The backend process has been terminated. Try selecting a smaller data subset or a simpler plot type.` A value below 1000 is read as 20000; a value above 600000 as 600000.

A plot of a remote store gets at least 60 s, whatever this setting says: its time includes the download.

The extension reads the value at each plot, and the viewer page reads it when it loads. The plot stops at the smaller of the two, so after you **raise** the timeout, click **Refresh** in the open viewers. For a quick look at a large variable, slicing it first (see [Dimension slices](plotting.md#dimension-slices)) is often better than a longer timeout.

```json
{
  "scientificDataViewer.plotTimeoutMs": 120000
}
```

A plot of a remote store also has to download its chunks within this time.

### `scientificDataViewer.remote.maxDownloadMB`

Type `number`, default `64`, above 0. Unit: MB, where 1 MB is 10^6 bytes (not 1024 × 1024, unlike `maxFileSize`).

The download budget of one plot of a remote Zarr store. Before a plot, the viewer adds up the chunks it touches, with its dimension slices, uncompressed: an upper bound of the download. Above this budget, the plot is refused before anything is read, with the size, the chunk shape and the cheaper plots that fit (one map, one series, a window, the same variable at a coarser resolution). A second check stops a plot whose download passes the budget anyway. Local files are not concerned.

Each plot reads the current value. The size shown next to **Create Plot** of a remote store (`Reads at most 6.7 MB`, `Reads about 302.0 MB, above the 64.0 MB budget`) compares with the value read when the page loaded: click **Refresh** after changing it. See [The download budget](remote-data.md#the-download-budget).

```json
{
  "scientificDataViewer.remote.maxDownloadMB": 100
}
```

### `scientificDataViewer.remote.catalogs`

Type `array` of objects `{ "name": ..., "url": ... }`, scope `machine`. The `url` must start with `https://` or `http://`.

The STAC catalogs listed in the **Remote Data (Zarr)** view of the Scientific Data Viewer side bar: a STAC API, or a static `catalog.json`. Read from **user settings only**: the extension requests these URLs, so a workspace `.vscode/settings.json` cannot add one. The view follows a change at once. **Add STAC Catalog...** (the `+` of the view title) adds an entry here; to remove one, edit the setting. See [Find a store in a catalog](remote-data.md#find-a-store-in-a-catalog).

The default lists three public catalogs:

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
    }
  ]
}
```

Credentials for stores behind a login are not settings: they are kept in the secret storage of VS Code (see [Stores behind a login](remote-data.md#stores-behind-a-login)).

## Virtual Environment Settings

Both settings choose the Python interpreter that runs xarray. The order of precedence, the extension's own environment and its management are explained in [Python environment](python-environment.md).

### `scientificDataViewer.python.overridePythonInterpreter`

Type `string`, default `""` (empty), scope `machine`.

Path of a Python interpreter, for example `~/project/.venv/bin/python` on Linux or `C:\venv\Scripts\python.exe` on Windows. When set, it wins over every other source: the extension's own environment and the interpreter of the Python extension. Read from **user settings only**. For an interpreter per project, select it with **Python: Select Interpreter** (Python extension) and leave this setting empty.

```json
{
  "scientificDataViewer.python.overridePythonInterpreter": "/usr/bin/python3"
}
```

### `scientificDataViewer.python.useExtensionOwnEnvironment`

Type `boolean`, default `false`.

`true`: the extension creates and uses its own Python environment (Python 3.13 and every package the viewer uses), stored in the extension's storage folder. Needs [uv](https://docs.astral.sh/uv/getting-started/installation/). Without uv, the setting has no effect and the extension tells you so. **Scientific Data Viewer: Set Up Extension-Managed Python Environment (uv)** creates the environment and turns this setting on in one step (see [Commands](commands.md#python-environment)).

## Feature Flags

### `scientificDataViewer.allowMultipleTabsForSameFile`

Type `boolean`, default `false`. Experimental.

`false`: the **Open Scientific Data Viewer** commands (Command Palette and Explorer context menu) bring an already open viewer of the same file to the front. `true`: each of these commands opens a new tab. Opening a file by a click in the Explorer is handled by VS Code itself and is not changed by this setting. To see one file twice, **View: Split Editor** also works.

### `scientificDataViewer.devMode`

Type `boolean`, default `false`.

For development of the extension. `true`: opening a supported file also runs **Show Extension Logs** and **Open Developer Tools**; new viewer tabs reload their script and stylesheet without cache and show their internal id after the version in the header. **Scientific Data Viewer: Toggle Dev Mode** switches it in your user settings.

### `scientificDataViewer.convertBandsToVariables`

Type `boolean`, default `true`.

GeoTIFF files only (`.tif`, `.tiff`, `.geotiff`). `true`: each band of a multi-band raster becomes its own data variable, so each band gets its own card, color scale and **Create Plot** button. `false`: the raster stays one variable with a `band` dimension. See [Formats](formats.md).

### `scientificDataViewer.outlineEnabled`

Type `boolean`, default `true`.

`true`: the extension builds the **Scientific Data Structure** outline in the Scientific Data Viewer side bar (see [The outline](exploring-data.md#the-outline-scientific-data-structure)). `false`: no outline, slightly faster loads of large files. Run **Developer: Reload Window** after changing it: the outline is registered when the extension starts.

## Display

### `scientificDataViewer.orderGroupsAlphabetically`

Type `boolean`, default `true`.

`true`: the groups of a multi-group file (NetCDF-4, HDF5, Zarr DataTree) are sorted by path in the page and in the outline. `false`: they keep the order of the file. See [issue #140](https://github.com/etienneschalk/scientific-data-viewer/issues/140).

### `scientificDataViewer.showXarrayEncodingAttributes`

Type `boolean`, default `true`.

`true`: groups, coordinates and variables get an **Xarray Encoding** section (closed at first) with their xarray encoding: `_FillValue`, `dtype`, chunks, compression, Zarr codecs... `false`: these sections are not shown.

### `scientificDataViewer.expandAllIncludesXarrayEncoding`

Type `boolean`, default `false`.

`false`: the **Expand All Sections** button of the viewer header opens every section except the **Xarray Encoding** ones, which are long. `true`: it opens them too. An exported HTML page keeps the choice made when it was exported.

### `scientificDataViewer.showInheritedCoordinates`

Type `boolean`, default `true`.

For files with groups (DataTree). `true`: a child group also lists the coordinates of its parent groups (`DataTree.to_dataset(inherit='all_coords')`); each inherited coordinate has an attribute `inherited_from` that names the group it comes from. `false`: a group lists only the coordinates stored in it.

### `scientificDataViewer.netcdfEngineOrder`

Type `array` of unique strings, each `netcdf4`, `h5netcdf` or `scipy`. Default `["netcdf4", "h5netcdf", "scipy"]` (the order of xarray).

The order in which xarray engines are tried for NetCDF files (`.nc`, `.nc4`, `.netcdf`). The first engine that opens the file wins; **File Information** shows it as **Used Engine**. Engines that are not installed are skipped. Engines you leave out of the list are tried after the ones you list, in the default order. NASA CDF (`.cdf`) always uses `cdflib` and is not affected.

```json
{
  "scientificDataViewer.netcdfEngineOrder": ["h5netcdf", "netcdf4"]
}
```

### `scientificDataViewer.nestedAttributesView`

Type `boolean`, default `true`.

`true`: the **Attributes** sections (of groups, coordinates and variables) and the **Xarray Encoding** sections show nested values (for example a Zarr `.zattrs` holding JSON objects) as a tree whose branches open and close; the outline follows. `false`: a flat `name : value` list. Before 0.15.0, only group attributes were shown as a tree. See [issue #120](https://github.com/etienneschalk/scientific-data-viewer/issues/120).

### `scientificDataViewer.showLoadTimeInLocalTime`

Type `boolean`, default `true`.

`true`: the **Loaded:** time at the top right of the viewer is in your local time zone, with its offset, for example `2026-10-29T14:03:12.345+01:00`. `false`: in UTC, for example `2026-10-29T13:03:12.345Z`.

## Decoding (xarray)

These settings choose the CF decoding that xarray applies when it opens a file, for every file. To look at one file without any decoding, use **Reopen raw** in its **File Information** instead (see [Exploring data](exploring-data.md#file-information)). **Troubleshooting > How this file was opened**, at the end of the viewer, shows the xarray call that opened the file, each keyword with its source, and the settings that did not apply. More context: [Opening files](opening-files.md).

### `scientificDataViewer.decoding.maskAndScale`

Type `string`, default `"default"`. xarray [`mask_and_scale`](https://docs.xarray.dev/en/stable/generated/xarray.open_dataset.html).

| Value     | Meaning                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------ |
| `default` | Engine default (on), except GeoTIFF / JPEG-2000: off (raw integer values, nodata kept as an attribute) |
| `on`      | Mask `_FillValue` / nodata with NaN and apply `scale_factor` / `add_offset`                            |
| `off`     | Keep the stored values: no masking, no scaling                                                         |

For NASA CDF (`cdflib`), `on` passes `fillval_to_nan=True`.

### `scientificDataViewer.decoding.decodeTimes`

Type `string`, default `"default"`. xarray [`decode_times`](https://docs.xarray.dev/en/stable/generated/xarray.open_dataset.html).

| Value     | Meaning                                                          |
| --------- | ---------------------------------------------------------------- |
| `default` | Engine default (on)                                              |
| `on`      | Decode CF times (units `days since ...`) into dates              |
| `off`     | Keep times as stored numbers (also turns `decode_timedelta` off) |

When the time units of a file cannot be decoded, the viewer already opens it again with times off, and **File Information** shows **Decoding:** `degraded (...)`. For NASA CDF, `off` passes `to_datetime=False`. Date axes on plots need decoded times.

### `scientificDataViewer.decoding.decodeCoords`

Type `string`, default `"default"`. xarray [`decode_coords`](https://docs.xarray.dev/en/stable/generated/xarray.open_dataset.html).

| Value         | Meaning                                                                    |
| ------------- | -------------------------------------------------------------------------- |
| `default`     | Engine default (`coordinates`)                                             |
| `coordinates` | Variables named in a `coordinates` attribute become coordinates            |
| `all`         | Also variables named in `bounds`, `grid_mapping`, `ancillary_variables`... |
| `off`         | Keep every variable as a data variable                                     |

Not used for GeoTIFF / JPEG-2000 (rioxarray only supports `all`) nor for NASA CDF.

### `scientificDataViewer.decoding.useCftime`

Type `string`, default `"default"`. xarray [`use_cftime`](https://docs.xarray.dev/en/stable/generated/xarray.open_dataset.html).

| Value     | Meaning                                                              |
| --------- | -------------------------------------------------------------------- |
| `default` | Engine default: numpy `datetime64` when possible, `cftime` otherwise |
| `on`      | Always `cftime` objects                                              |
| `off`     | Always numpy `datetime64` (non-standard calendars fail to decode)    |

GeoTIFF / JPEG-2000: rioxarray always decodes times to `cftime`; the viewer converts standard-calendar times to `datetime64` unless this setting is `on`.

### `scientificDataViewer.engineBackendKwargs`

Type `object`, default `{}`, scope `machine`.

Extra `backend_kwargs` passed to `xarray.open_dataset` / `open_datatree`, per engine. Read from **user settings only**. Only the keys of this table are passed; any other key (writing modes, `storage_options`, drivers, credentials...) is ignored and listed in **Troubleshooting > How this file was opened**.

| Engine     | Allowed keys                                                                                                                                                                                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `netcdf4`  | `auto_complex` (boolean)                                                                                                                                                                                                                                                          |
| `h5netcdf` | `phony_dims` (`"sort"` or `"access"`), `invalid_netcdf` (boolean), `decode_vlen_strings` (boolean)                                                                                                                                                                                |
| `scipy`    | `mmap` (boolean)                                                                                                                                                                                                                                                                  |
| `zarr`     | `consolidated` (boolean), `zarr_format` (`2` or `3`), `use_zarr_fill_value_as_mask` (boolean)                                                                                                                                                                                     |
| `cfgrib`   | `filter_by_keys` (object), `read_keys` (strings), `ignore_keys` (strings), `encode_cf` (strings), `squeeze` (boolean), `time_dims` (strings), `errors` (`"warn"`, `"ignore"`, `"raise"`), `extra_coords` (object), `coords_as_attributes` (strings), `cache_geo_coords` (boolean) |
| `rasterio` | `parse_coordinates` (boolean), `masked` (boolean), `default_name` (string)                                                                                                                                                                                                        |

Example: open HDF5 files without dimension scales with `h5netcdf`, and read only the surface fields of GRIB files.

```json
{
  "scientificDataViewer.engineBackendKwargs": {
    "h5netcdf": { "phony_dims": "sort" },
    "cfgrib": { "filter_by_keys": { "typeOfLevel": "surface" } }
  }
}
```
