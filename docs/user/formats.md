# Supported formats

The viewer opens every format through xarray, with one xarray engine per format family. This page lists, for each format, the file names (or URLs) it recognises, the engines it tries, the Python packages they need, and what is specific to the format.

## Summary

| Format                              | File names                                                                   | Shown as                                               | Engines tried, in order        | Packages                                               |
| ----------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------------------ | ------------------------------------------------------ |
| [NetCDF](#netcdf)                   | `.nc`, `.netcdf`                                                             | `NetCDF`                                               | `netcdf4`, `h5netcdf`, `scipy` | `netCDF4`, `h5netcdf`, `scipy`                         |
|                                     | `.nc4`                                                                       | `NetCDF4`                                              | `netcdf4`, `h5netcdf`          | `netCDF4`, `h5netcdf`                                  |
| [HDF5](#hdf5)                       | `.h5`, `.hdf5`                                                               | `HDF5`                                                 | `h5netcdf`, `netcdf4`          | `h5netcdf`, `netCDF4`                                  |
| [NASA CDF](#nasa-cdf)               | `.cdf`                                                                       | `CDF (NASA)`                                           | `cdflib`                       | `cdflib`                                               |
| [Zarr](#zarr)                       | `.zarr` folder, folder with Zarr metadata, `.zip` / `.zarr.zip`              | `Zarr v2`, `Zarr v3`, `Zarr v2 (ZIP)`, `Zarr v3 (ZIP)` | `zarr`                         | `zarr>=3`                                              |
| [Zarr, remote](#remote-zarr-stores) | URL: `https://`, `http://`, `s3://`, `gs://`                                 | `Zarr (remote)`                                        | `zarr`                         | `zarr>=3`, `fsspec`, `aiohttp`; `obstore` with S3 keys |
| [GRIB](#grib)                       | `.grib`, `.grb`                                                              | `GRIB`                                                 | `cfgrib`                       | `cfgrib`                                               |
|                                     | `.grib2`, `.grb2`                                                            | `GRIB2`                                                | `cfgrib`                       | `cfgrib`                                               |
| [GeoTIFF and COG](#geotiff-and-cog) | `.tif`, `.tiff`, `.geotiff`                                                  | `GeoTIFF` or `Cloud Optimized GeoTIFF (COG)`           | `rasterio`                     | `rioxarray`                                            |
| [JPEG-2000](#jpeg-2000)             | `.jp2`, `.jpeg2000`                                                          | `JPEG-2000`                                            | `rasterio`                     | `rioxarray`                                            |
| [Kerchunk](#kerchunk)               | `.kerchunk.json`, `.ref.json`; other `.json`, `.parquet`, `.parq` on request | `Kerchunk (virtual Zarr)`                              | `kerchunk`                     | `kerchunk`                                             |

Every format also needs `xarray` (2024.10 or newer; 2025.3 or newer for Zarr), and plots need `matplotlib`. The extension's own environment installs every package of this table except `kerchunk`: see [Python environment](python-environment.md#packages-it-contains).

**File Information** shows the format name (column "Shown as"), the engines available in your interpreter (`Available Engines`) and the one that opened the file (`Used Engine`).

## How the format is chosen

The viewer chooses the format from the file name, not from the content, in this order:

1. A URL whose scheme is `https`, `http`, `s3`, `gs` or `gcs`: a remote Zarr store (see [Remote Zarr stores](#remote-zarr-stores)).
2. A name ending with `.zip`: the archive is searched for a Zarr store. Without one, the file is refused (`This ZIP archive is not a Zarr store (no zarr.json or .zgroup found).`).
3. A name ending with `.kerchunk.json` or `.ref.json`, or a file opened with **Open as Kerchunk / virtual Zarr**: Kerchunk references.
4. The extension of the table above.
5. A folder with another name (or no extension) that holds `zarr.json`, `.zgroup`, `.zarray` or `.zmetadata`: Zarr.
6. Anything else: `Unsupported file format: <extension>`.

The engines of the format are then tried in order. Engines whose package is not installed are skipped. The first engine that opens the file wins; when all fail, the viewer shows the error of the last one.

Groups: NetCDF, HDF5 and Zarr open with `xarray.open_datatree` and show every group. The other engines (`scipy`, `cfgrib`, `rasterio`, `cdflib`, `kerchunk`) open with `xarray.open_dataset` and show one group, `/`.

## NetCDF

NetCDF-4 files are HDF5 files and are read by `netcdf4` or `h5netcdf`. NetCDF-3 files ("classic" and 64-bit offset) are read by `netcdf4` or `scipy`. The order of the three engines is the setting `scientificDataViewer.netcdfEngineOrder` (see [Engine order for NetCDF](opening-files.md#engine-order-for-netcdf)).

`.nc4` files are never tried with `scipy`, since `scipy` reads NetCDF-3 only.

Known limits:

- Variable or attribute names longer than 256 bytes make the netCDF-C library fail; put `h5netcdf` first in `netcdfEngineOrder` for such files.
- Time variables with units xarray cannot decode open with times as numbers (`Decoding: degraded ...`, see [Decoded and raw values](opening-files.md#decoded-and-raw-values)).

## HDF5

`.h5` and `.hdf5` files are read as NetCDF-4: `h5netcdf` first, then `netcdf4`. HDF5 files that do not follow the NetCDF-4 layout may open with "phony" dimension names, or fail. For dimensions without a name, the `h5netcdf` option `phony_dims` (`"sort"` or `"access"`) can be set in `scientificDataViewer.engineBackendKwargs` (see [Extra engine options](opening-files.md#extra-engine-options-enginebackendkwargs)).

## NASA CDF

`.cdf` files are NASA Common Data Format files, read with `cdflib.xarray.cdf_to_xarray`, not with `xarray.open_dataset`. `netcdfEngineOrder` does not apply to them.

Only two decoding settings apply: `scientificDataViewer.decoding.maskAndScale` `on` passes `fillval_to_nan=True`, and `scientificDataViewer.decoding.decodeTimes` `off` passes `to_datetime=False`.

## Zarr

Zarr stores in format 2 and 3 are read with the `zarr` engine and zarr-python 3 (`zarr>=3`). A zarr 2.x installation counts as missing. **File Information** shows the format version of the store: `Zarr v2` or `Zarr v3`.

Zarr needs Python 3.11 or newer (zarr-python 3 needs it), zarr-python 3 and xarray 2025.3 or newer: older xarray releases cannot open a Zarr store with zarr-python 3. With an older xarray, the `zarr` engine is reported missing, with `Missing dependencies for Zarr v3 files: xarray>=2025.3` (fix: `pip install "xarray>=2025.3"`). The other formats keep the floor of xarray 2024.10.

A store can be:

- a folder named `*.zarr`: right-click, **Open Scientific Data Viewer**;
- a folder with another name that holds `zarr.json`, `.zgroup`, `.zarray` or `.zmetadata`: right-click, **Open Scientific Data Viewer (Folder)**;
- a ZIP archive: `*.zarr.zip` opens on click, any other `.zip` from its context menu. The store can be at the root of the archive or in a sub-folder; the viewer takes the shortest path that holds `zarr.json`, `.zgroup` or `.zmetadata`. The archive is read in place (`zarr.storage.ZipStore` in read mode), without extracting it. **File Information** adds `(ZIP)` to the format name.

`scientificDataViewer.maxFileSize` does not apply to folders, and the size shown for a folder store is approximate.

Options for the `zarr` engine in `engineBackendKwargs`: `consolidated`, `zarr_format`, `use_zarr_fill_value_as_mask`. ZIP stores are always opened with `consolidated=False`.

### Remote Zarr stores

A Zarr store on a server opens by its URL (**Open Remote Dataset (Zarr URL)...**) or from a STAC catalog (the **Remote Data (Zarr)** view). The task is described in [Remote data](remote-data.md).

- URLs: `https://` and `http://`, `s3://bucket/path` (read from `https://s3.<region>.amazonaws.com/bucket/path`), `gs://bucket/path` or `gcs://bucket/path` (read from `https://storage.googleapis.com/bucket/path`). Other schemes, such as `abfs://`, are refused.
- Packages: `zarr>=3` and xarray 2025.3 or newer as for a local store, plus `fsspec` and `aiohttp`, which read the store over HTTP. Without them: `Missing dependencies for Zarr (remote) files: fsspec, aiohttp`, and an **Install fsspec and aiohttp** link on the error page. Stores opened with S3 keys also need `obstore` and zarr-python 3.0.7 or newer.
- **File Information** shows the URL, `Format: Zarr (remote)` without the format version, `Used Engine: zarr`, and no size.
- The store needs consolidated metadata (`.zmetadata`, or `consolidated_metadata` in `zarr.json`): object stores do not list their files to anonymous HTTP clients. Without it, the viewer says `The store at <URL> shows no variable and no group.`
- The decoding settings, **Reopen raw** and the `zarr` keys of `engineBackendKwargs` apply as for a local store. `scientificDataViewer.maxFileSize` does not apply; plots have a download budget instead, `scientificDataViewer.remote.maxDownloadMB` (see [The download budget](remote-data.md#the-download-budget)).

## GRIB

GRIB 1 and GRIB 2 files are read with `cfgrib`, which uses the ECMWF eccodes library (installed with the `eccodeslib` package).

The viewer passes `indexpath=""` to cfgrib, so cfgrib does not write `.idx` index files next to your GRIB files.

A GRIB file often mixes messages that do not fit in one dataset (several level types, for example). cfgrib then fails, or keeps only part of the messages. Choose the messages with `filter_by_keys` in `scientificDataViewer.engineBackendKwargs`:

```json
{
  "scientificDataViewer.engineBackendKwargs": {
    "cfgrib": {
      "filter_by_keys": { "typeOfLevel": "isobaricInhPa" }
    }
  }
}
```

The other cfgrib options allowed there are `read_keys`, `ignore_keys`, `encode_cf`, `squeeze`, `time_dims`, `errors`, `extra_coords`, `coords_as_attributes` and `cache_geo_coords`. Click **Refresh** in the viewer after changing the setting.

Known limits:

- eccodes 2.48 and newer crash the Python process at exit when `pyproj` is also loaded (`free(): invalid pointer`). The extension's own environment pins `eccodeslib<2.48`. In your own interpreter, run `pip install "eccodeslib<2.48"` if you see this error.
- An `ECCODES_DEFINITION_PATH` variable set in your shell is not passed to the extension's own environment, whose eccodes ships its own definitions. It is passed to your own interpreters.

## GeoTIFF and COG

`.tif`, `.tiff` and `.geotiff` files are read with the `rasterio` engine of `rioxarray`. **File Information** shows `Cloud Optimized GeoTIFF (COG)` when the file declares the COG layout, or when it is tiled and has overviews; otherwise `GeoTIFF`.

Bands: with `scientificDataViewer.convertBandsToVariables` on (the default), each band is a variable: `band_1`, `band_2`... with dimensions `y` and `x`. Turn it off to get one variable `band_data` with dimensions `band`, `y` and `x`. A file whose bands are a time axis (GDAL metadata `NETCDF_DIM_EXTRA`, as in GeoTIFF files written from NetCDF) keeps those times only when the setting is off; with it on, a note in **How this file was opened** says so.

Values: the viewer keeps the stored integer values by default (`mask_and_scale=False`), and the nodata value stays an attribute. Set `scientificDataViewer.decoding.maskAndScale` to `on` to get nodata as NaN and the scale and offset applied.

Times: rioxarray decodes dates as cftime objects. The viewer converts them to numpy `datetime64` when the calendar is standard, unless `scientificDataViewer.decoding.useCftime` is `on`.

`scientificDataViewer.decoding.decodeCoords` does not apply. Options for the `rasterio` engine in `engineBackendKwargs`: `parse_coordinates`, `masked`, `default_name`.

## JPEG-2000

`.jp2` and `.jpeg2000` files are read with the `rasterio` engine, like GeoTIFF files, with the same rules for values, times and engine options. `convertBandsToVariables` does not apply: the bands stay in one variable `band_data` with a `band` dimension.

## Kerchunk

Kerchunk references describe chunks stored in other files (often NetCDF or GRIB files) as one virtual Zarr store. This support is experimental.

- `*.kerchunk.json` and `*.ref.json` open on click.
- Other `.json`, `.parquet` and `.parq` files open with **Open as Kerchunk / virtual Zarr** in the Explorer context menu.

It needs the `kerchunk` package, which the extension's own environment does not include: click **Install kerchunk** on the error page, or run `pip install kerchunk` in your interpreter.

Before opening a JSON file, the viewer checks that it holds a `refs` object with Zarr metadata (`.zgroup`, `.zarray` or `zarr.json`). Relative paths of the referenced files are resolved against the folder of the JSON file. URLs and absolute paths are kept as written: references to remote files are read over the network when the data is read.

Known limits: Parquet references are checked less, and their relative paths are not resolved.

## Formats that are not supported

Only Zarr stores open by URL: a NetCDF, GRIB or GeoTIFF file on a server must be downloaded first (Kerchunk references to remote files are the exception). The viewer refuses other files with `Unsupported file format: <extension>` (`Unsupported file format: no extension` for a folder that is not a Zarr store), followed by `Supported formats: NetCDF, CDF, HDF5, Zarr (directory or ZIP), GRIB, GeoTIFF, JPEG-2000 and Kerchunk references.` To ask for a format, open an issue with the [feature request template](https://github.com/etienneschalk/scientific-data-viewer/issues/new?template=feature_request.yml).
