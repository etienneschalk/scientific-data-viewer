# Opening files

This page lists the ways to open a file, folder, archive or remote Zarr store in the viewer, and the options that change how it is read: decoding, engine order and extra engine options. Format-specific details are in [Supported formats](formats.md).

## Ways to open a file

| Way                             | What to do                                                                                                                                                    | Notes                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Click in the Explorer           | Click a file with a supported extension.                                                                                                                      | Opens in the viewer's editor. **View: Split Editor** works.                                        |
| Drag and drop                   | Drag one or more supported files from the Explorer into the editor area.                                                                                      | **View: Split Editor** works. The README also states this for folders (not checked for this page). |
| Context menu                    | Right-click a file and choose **Open Scientific Data Viewer**. With several files selected, **Open Scientific Data Viewer for Selection** opens one tab each. | **View: Split Editor** does not work on these tabs.                                                |
| Context menu on a folder        | Right-click a folder and choose **Open Scientific Data Viewer (Folder)**.                                                                                     | For Zarr stores. Shown on every folder.                                                            |
| Context menu on JSON or Parquet | Right-click a `.json`, `.parquet` or `.parq` file and choose **Open as Kerchunk / virtual Zarr**.                                                             | See [Kerchunk references](#kerchunk-references).                                                   |
| Command Palette                 | Run **Scientific Data Viewer: Open Scientific Data Viewer** and pick one or more files, or **Open Scientific Data Viewer (Folder)** and pick folders.         | The file dialog has a filter per format.                                                           |
| Open With                       | Right-click a file, **Open With...**, then choose the viewer, or run **View: Reopen Editor With...** on an open file.                                         | Use it when another editor is the default for the extension.                                       |
| URL of a remote Zarr store      | Run **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...** and paste an `https://`, `http://`, `s3://` or `gs://` URL.                                 | See [Remote Zarr stores](#remote-zarr-stores).                                                     |
| Remote Data view                | In the Scientific Data Viewer side bar (Activity Bar icon), **Remote Data (Zarr)**: unfold a STAC catalog down to a Zarr asset and click it.                  | See [Remote Zarr stores](#remote-zarr-stores).                                                     |

The context menu entry **Open Scientific Data Viewer** appears for these extensions: `.nc`, `.netcdf`, `.nc4`, `.cdf`, `.h5`, `.hdf5`, `.zarr`, `.grib`, `.grib2`, `.grb`, `.grb2`, `.tif`, `.tiff`, `.geotiff`, `.jp2`, `.jpeg2000`, `.zip`.

The viewer registers one editor per format. A click opens it for these name patterns:

| Editor (as shown in **Open With...**) | File name patterns                     |
| ------------------------------------- | -------------------------------------- |
| NetCDF Data Viewer                    | `*.nc`, `*.netcdf`, `*.nc4`            |
| CDF (NASA) Data Viewer                | `*.cdf`                                |
| HDF5 Data Viewer                      | `*.h5`, `*.hdf5`                       |
| Zarr Data Viewer                      | `*.zarr`, `*.zarr.zip`                 |
| GRIB Data Viewer                      | `*.grib`, `*.grib2`, `*.grb`, `*.grb2` |
| GeoTIFF Data Viewer                   | `*.tif`, `*.tiff`, `*.geotiff`         |
| JPEG-2000 Data Viewer                 | `*.jp2`, `*.jpeg2000`                  |
| Kerchunk (virtual Zarr) Data Viewer   | `*.kerchunk.json`, `*.ref.json`        |

A plain `.zip`, `.json` or `.parquet` file is not opened by a click, so ordinary archives and JSON files keep their usual editor. Use the context menu for them.

## Zarr stores

A Zarr store is a folder, so a click in the Explorer expands it instead of opening it. Open it with:

- **Open Scientific Data Viewer** in the context menu of a folder whose name ends with `.zarr`;
- **Open Scientific Data Viewer (Folder)** for any folder, including stores without the `.zarr` suffix. The viewer opens a folder as Zarr when it contains `zarr.json`, `.zgroup`, `.zarray` or `.zmetadata`. Another folder gives `Unsupported file format: no extension`.

Zarr stores zipped into one file open like files:

- `*.zarr.zip` opens on click;
- any `.zip` opens with **Open Scientific Data Viewer** in its context menu.

The archive can hold the store at its root or in a sub-folder (the viewer takes the shortest path that holds `zarr.json`, `.zgroup` or `.zmetadata`). A ZIP file without a Zarr store gives `This ZIP archive is not a Zarr store (no zarr.json or .zgroup found).` More in [Zarr](formats.md#zarr).

## Remote Zarr stores

A Zarr store on a server opens without downloading it: the viewer reads its metadata, then only the chunks each plot needs. Open one:

- by URL, with **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...** (`https://`, `http://`, `s3://bucket/...`, `gs://bucket/...`);
- from a STAC catalog, with the **Remote Data (Zarr)** view of the **Scientific Data Viewer** side bar (its icon in the Activity Bar) (ESA EOPF Sentinel products and Copernicus Marine by default).

The store opens in a tab as a local store does. The decoding settings, **Reopen raw** and `engineBackendKwargs` apply to it. It needs the Python packages `fsspec` and `aiohttp`, and consolidated metadata. Its plots have a download budget, `scientificDataViewer.remote.maxDownloadMB` (64 MB). Stores behind a login need credentials saved with **Add Credentials for a Remote Store...**.

Everything about remote stores, from finding one to the limits, is in [Remote data](remote-data.md).

## Kerchunk references

Kerchunk reference files describe chunks stored in other files, so that they can be read as one Zarr store. Files named `*.kerchunk.json` or `*.ref.json` open on click. For any other `.json`, `.parquet` or `.parq` file, use **Open as Kerchunk / virtual Zarr** in its context menu, or the command of the same name. Ordinary JSON files are not opened by the viewer.

It needs the `kerchunk` package, which the extension's own environment does not include. See [Kerchunk](formats.md#kerchunk).

## Several tabs for one file

A click opens one tab per file. Use **View: Split Editor** to show the same file twice, side by side.

The context menu and the commands focus the tab already opened for that file by them. The same goes for a remote store opened again by URL, from the Remote Data view or from **Recent**. Turn on `scientificDataViewer.allowMultipleTabsForSameFile` (experimental) to get a new tab for each of these actions instead.

Each tab runs its own requests: a plot drawn in one tab does not appear in the other.

## Files with groups

NetCDF-4, HDF5 and Zarr files can hold groups. The viewer opens them with `xarray.open_datatree` and shows one section per group: `Group: /`, then `Group: /stations` and so on. Formats without groups (NetCDF-3 through `scipy`, GRIB, GeoTIFF, JPEG-2000, CDF, Kerchunk) open with `xarray.open_dataset` and show the single group `/`.

| Setting                                          | Default | Effect                                                        |
| ------------------------------------------------ | ------- | ------------------------------------------------------------- |
| `scientificDataViewer.orderGroupsAlphabetically` | `true`  | Sort groups by path. Off: keep the order of the file.         |
| `scientificDataViewer.showInheritedCoordinates`  | `true`  | Show the coordinates a group inherits from its parent groups. |

How to read the sections: [Exploring data](exploring-data.md).

## Decoded and raw values

By default, xarray decodes the file with the CF conventions:

- `_FillValue` and `missing_value` become NaN, and `scale_factor` / `add_offset` are applied (`mask_and_scale`);
- variables with units such as `days since 2000-01-01` become dates (`decode_times`, `decode_timedelta`);
- variables named in a `coordinates` attribute become coordinates (`decode_coords`).

The `Decoding` line of **File Information** says which values you see:

| Text                                                    | Meaning                                                                                              |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `CF decoded`                                            | Decoded as above, with your decoding settings.                                                       |
| `degraded (decode_times=False, decode_timedelta=False)` | The time units could not be decoded, so the viewer opened the file again with times kept as numbers. |
| `raw (no CF decoding)`                                  | Opened with **Reopen raw**.                                                                          |

**Reopen raw**, next to that line, reloads this tab without any decoding: `mask_and_scale`, `decode_times`, `decode_timedelta`, `concat_characters` and `decode_coords` are all off. You see the stored integers, the fill values and the time offsets. Plots in this tab use the raw values too. **Reopen decoded** goes back. Raw mode is per tab and is not kept when the tab is closed.

The time fallback is used only when xarray fails with `unable to decode time units`. Other errors are reported as they are.

## Decoding settings

These settings change decoding for every file. Click **Refresh** in the viewer header after changing one: open viewers are not reloaded automatically.

| Setting                                      | Values                                 | Effect                                                                                                                                                              |
| -------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scientificDataViewer.decoding.maskAndScale` | `default`, `on`, `off`                 | `mask_and_scale`. `default` is on, except for GeoTIFF and JPEG-2000 where the viewer keeps raw integer values (nodata stays an attribute).                          |
| `scientificDataViewer.decoding.decodeTimes`  | `default`, `on`, `off`                 | `decode_times`. `off` also turns `decode_timedelta` off. Date axes and the time filter need decoded times.                                                          |
| `scientificDataViewer.decoding.decodeCoords` | `default`, `coordinates`, `all`, `off` | `decode_coords`. `all` also makes coordinates of the variables named in `bounds`, `grid_mapping`, `ancillary_variables`. Not applied to GeoTIFF, JPEG-2000 and CDF. |
| `scientificDataViewer.decoding.useCftime`    | `default`, `on`, `off`                 | `use_cftime`. `default` gives numpy `datetime64` when the calendar allows it, cftime otherwise.                                                                     |

For NASA CDF files only two settings apply: `maskAndScale` `on` passes `fillval_to_nan=True` and `decodeTimes` `off` passes `to_datetime=False` to cdflib.

Each keyword passed to xarray, and where it comes from (`viewer default`, `setting`, `time fallback`, `raw mode`...), is listed in **Troubleshooting** → **How this file was opened**. See [The Troubleshooting section of the viewer](troubleshooting.md#the-troubleshooting-section-of-the-viewer).

## Engine order for NetCDF

A NetCDF file can be read by three xarray engines. The viewer tries them in the order of `scientificDataViewer.netcdfEngineOrder` (default `["netcdf4", "h5netcdf", "scipy"]`, the same as xarray) and keeps the first that opens the file. Engines whose package is missing are skipped. The setting applies to `.nc`, `.nc4` and `.netcdf` files only; `.nc4` files never use `scipy`.

Put `h5netcdf` first when a NetCDF-4 file has names longer than 256 bytes, which make the netCDF-C library used by `netcdf4` fail.

`File Information` shows the engines available for the format (`Available Engines`) and the one used (`Used Engine`). The engines that failed before are listed in **How this file was opened**.

## Extra engine options (engineBackendKwargs)

`scientificDataViewer.engineBackendKwargs` passes extra `backend_kwargs` to an engine. Example, to read only one GRIB level type:

```json
{
  "scientificDataViewer.engineBackendKwargs": {
    "cfgrib": {
      "filter_by_keys": { "typeOfLevel": "surface" }
    }
  }
}
```

Only these keys are accepted:

| Engine     | Allowed keys                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `netcdf4`  | `auto_complex`                                                                                                                                          |
| `h5netcdf` | `phony_dims`, `invalid_netcdf`, `decode_vlen_strings`                                                                                                   |
| `scipy`    | `mmap`                                                                                                                                                  |
| `zarr`     | `consolidated`, `zarr_format`, `use_zarr_fill_value_as_mask`                                                                                            |
| `cfgrib`   | `filter_by_keys`, `read_keys`, `ignore_keys`, `encode_cf`, `squeeze`, `time_dims`, `errors`, `extra_coords`, `coords_as_attributes`, `cache_geo_coords` |
| `rasterio` | `parse_coordinates`, `masked`, `default_name`                                                                                                           |

Keys that write files, reach the network, take credentials or change what is opened are left out (for example `mode`, `storage_options`, `lock`, `group`, `indexpath`). The setting is machine-scoped and read from your user settings only: a value in a workspace `.vscode/settings.json` is ignored. A key that is not used is reported in the notes of **How this file was opened**, for example `engineBackendKwargs.<engine>.<name> ignored: not an allowed key for <engine> (allowed: ...)`. Use **Refresh** after changing it.

## Large files

The viewer opens files lazily: it reads the structure and the attributes, not the data. It reads values only for small variables (up to `scientificDataViewer.smallVariableBytes`, default 1000 bytes, to show them) and for date variables (to show their first and last dates). A plot reads only the selected part of a variable.

`scientificDataViewer.maxFileSize` (in MB) refuses files above a size, with `File too large (<size>MB). Maximum allowed: <limit>MB`. The default, 1000000000000 MB, means no limit in practice. Folders (Zarr stores) and remote stores are not checked; the plots of a remote store have a [download budget](remote-data.md#the-download-budget) instead.

Reading the structure of a file is stopped after 5 minutes. A plot is stopped after `scientificDataViewer.plotTimeoutMs` (default 20000 ms). See [Plotting](plotting.md).

## When a file does not open

The viewer shows an error page with the message, the details and links to fix the usual causes (install a package, choose another interpreter, refresh the Python environment). Common messages and their fixes are in [Troubleshooting](troubleshooting.md#a-file-does-not-open).
