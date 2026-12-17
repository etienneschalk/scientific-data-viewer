# Backend internals

Checked against branch `eschalk/v0.15.0` (0.15.0, unreleased): the code of 2026-12-12, and the remote data added 2026-12-14.

The Python backend `python/sdv_backend/` module by module: inputs, outputs, fallbacks and their order, exact messages, limits, the CF flags algorithms, the layout rules, the sample data generators and the golden snapshots tool. For coding agents who change backend code. CLI flags and JSON fields are in [protocols](protocols.md), the file list in [the codebase map](codebase-map.md#pythonsdv_backend-backend-package), the explanation for humans in [python backend](../developer/python-backend.md).

## Scope and related pages

| Need                                                | Page                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| Every CLI flag, every JSON field, host-side parsing | [protocols](protocols.md)                                           |
| Every file and its main symbols                     | [codebase map](codebase-map.md)                                     |
| Hard rules (stdout, allowlist, Python 3.10)         | [invariants](invariants.md#python-backend)                          |
| eccodes, engines, shells that differ                | [pitfalls](pitfalls.md#python-eccodes-and-engines)                  |
| Interpreter choice, uv environment                  | [python environments](../developer/python-environments.md)          |
| Plot layout explained with examples                 | [PLOTTING.md](../PLOTTING.md)                                       |
| CF flags design and rationale                       | [CF_FLAGS_PROPOSAL.md](../v0.14/CF_FLAGS_PROPOSAL.md)               |
| Pipelines and package diagrams                      | [architecture § 12](../architecture/README.md#12-backend-pipelines) |

## Package layout and imports

Dependency rule: `cli` -> `info` / `plotting` -> `opening` -> `formats` -> `remote` -> `environment`. Checked on the import graph of 0.14.0 (AST of every module): no module imports a layer above it. 0.15.0 adds `remote` (checked with grep, 2026-12-14): `cli`, `info.extract`, `plotting.api`, `opening` and `formats.detect` import it; it imports `environment.engines`, `environment.packages`, `results` and `_bootstrap` only.

- Sideways edge: `plotting` imports `info` (`plotting/api.py` and `plotting/selection.py` use `info.datatree.datatree_inherit_mode`; `plotting/selection.py` uses `info.variables.check_monotonicity`). Already listed in `docs/architecture/README.md` § 11.
- Downward skips (allowed): `plotting.api` -> `formats.detect`, `environment.packages`; `info.extract` -> `formats.*`; `cli` -> `formats.zarr.resolve_store_path`.
- Modules outside the layers: `_bootstrap` (logging, gates, display options), `types` (type aliases), `results` (dataclasses of the contract), `serialization` (JSON encoder), `decoding` (imports `results` only), `flags` (CF flags parsing, imports numpy only).
- `matplotlib` and `seaborn` are imported inside functions: info mode never imports them. Same for `remote.py`: `zarr.storage`, `obstore`, `aiohttp` are imported inside functions, so a local file never needs them.

## Entry points and start-up gates

| Entry                                  | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `python/get_data_info.py`              | Script the host spawns. Gate: `sys.version_info < (3, 10)` prints `{"error": "Python 3.10 or newer is required by Scientific Data Viewer (this interpreter is Python X.Y.Z: <sys.executable>)"}` and exits 1, before importing the package. Then calls `sdv_backend.cli.main`.                                                                                                                                                                                                                |
| `python/sdv_backend/__main__.py`       | `python -m sdv_backend` = `sys.exit(main())`.                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `python/sdv_backend/_bootstrap.py`     | Imported first by every module. `logging.basicConfig` on stderr, format `%(asctime)s - %(levelname)s - %(message)s`. `MIN_XARRAY_VERSION = (2024, 10)`; `xarray_version_error(version)` returns the message below or None (None also for an unparseable version); on import, a too-old xarray prints `{"error": msg}` and exits 1. Sets `xr.set_options(**XR_DISPLAY_OPTIONS)` (`display_expand_attrs` and `display_expand_data` False) and `np.set_printoptions(threshold=20, edgeitems=2)`. |
| `python/check_package_availability.py` | Readiness probe of the host. Standalone (does not import `sdv_backend`): `from __future__ import annotations`, line-buffered stdout (issue #118), `MIN_PYTHON = (3, 10)`. Prints `{name: bool}` for the packages given, or `{"_error": ...}`; logs ` - LEVEL - msg` on stderr; exits 0 under `__main__` in every case.                                                                                                                                                                        |

Message of `xarray_version_error`: `xarray {version} is too old for Scientific Data Viewer (xarray >= 2024.10 is required, 2026.4 or newer is recommended). Upgrade it in the selected Python interpreter: pip install -U "xarray>=2026.4.0" "zarr>=3", or turn on scientificDataViewer.python.useExtensionOwnEnvironment.`

## `cli`: arguments to options

`python/sdv_backend/cli.py`. Flag list and defaults: [protocols](protocols.md).

- `parse_cli_args(argv)`: joins each value option with the token after it (`--vmin -1e-7` becomes `--vmin=-1e-7`) before `argparse`, because argparse reads `-1e-7` or `-x` as an option. The set of value options is every `_StoreAction` of `build_parser()`.
- `main()`: calls `_run`; any exception prints `{"error": "<Type>: <message>"}` and returns 1 (`logger.exception` writes the traceback to stderr).
- `_run(args)`: `file_path` is parsed by `parse_location`: a URL with a scheme of `REMOTE_SCHEMES` becomes `RemoteUrl(url, credentials=credentials_for(url))`, plus `max_download_bytes = int(max_download_mb * 1e6)` in plot mode when `--max-download-mb` is given; a path goes through `resolve_store_path`. Plot mode without a variable prints `{"error": "Variable name is required for plot mode"}`, returns 1. A `--dimension-slices` value that is not JSON prints `{"error": "Invalid --dimension-slices JSON: <JSONDecodeError>"}`, returns 1. Otherwise builds options, calls `get_file_info` or `create_plot`, prints `{"result": asdict(r)}` or `{"error": asdict(r)}` and returns 0.
- Option builders: `_decoding_options` -> `DecodingOptions`, `_info_options` -> `InfoOptions`, `_plot_options` -> `PlotOptions`. `_parse_bool_flag` maps the tri-state text to `True` / `False` / `None`. `_engine_backend_kwargs_arg` rejects text that is not a JSON object of objects with an `argparse` error.
- Argument types that raise `argparse.ArgumentTypeError` (exit 2, usage on stderr, nothing on stdout): `parse_col_wrap` ("col_wrap must be a positive integer or 'auto'", "col_wrap must be >= 1"), `parse_facetgrid_figsize` ("facetgrid_figsize must be two comma-separated numbers (width,height)", "... must be two numbers", "... values must be > 0"), `choices` of `--norm` (`NORM_CHOICES = ("linear", "log")`) and `--flag-combine`.

Exit codes:

| Case                                                                 | stdout                    | Exit |
| -------------------------------------------------------------------- | ------------------------- | ---- |
| Success                                                              | `{"result": {...}}`       | 0    |
| Handled failure (`FileInfoError`, `CreatePlotError`)                 | `{"error": {...}}`        | 0    |
| Missing variable in plot mode, bad slices JSON, unexpected exception | `{"error": "<text>"}`     | 1    |
| Python < 3.10, xarray < 2024.10                                      | `{"error": "<text>"}`     | 1    |
| `argparse` rejects an argument                                       | nothing (usage on stderr) | 2    |

## `results` and `serialization`: the JSON line

`python/sdv_backend/results.py` holds the dataclasses: `FileFormatInfo` (`extension`, `display_name`, `available_engines`, `missing_packages`, property `is_supported`), `OpenKwarg`, `EngineFailure`, `OpenReport`, `VariableInfo`, `CoordinateInfo`, `FileInfoResult`, `FileInfoError`, `CreatePlotResult`, `CreatePlotError`. Field by field: [protocols](protocols.md).

`python/sdv_backend/serialization.py`: `to_json_best_effort(obj)` = `json.dumps(obj, cls=ComplexEncoder, allow_nan=False)` after replacing non-finite floats. NaN, inf and -inf become the strings `"nan"`, `"inf"`, `"-inf"`; numpy booleans, integers and floats become Python values; `ndarray` becomes a list; any other object becomes `str(o)`. Tests: `python/tests/test_serialization.py`.

## `decoding`: decoders and `backend_kwargs`

`python/sdv_backend/decoding.py`. `DecodingOptions` (frozen): `mask_and_scale`, `decode_times`, `decode_coords`, `use_cftime` (each `None` = not set), `raw` (bool), `engine_backend_kwargs` (engine -> {key: value}). `setting_decoders()` returns the ones that are not None.

### Layers of `resolve_open_kwargs`

`resolve_open_kwargs(engine, options, accepted, *, time_fallback, viewer_backend_kwargs, reserved, raw_variables) -> ResolvedOpen(decoders, backend_kwargs, kwargs, notes)`. `accepted` is the set of keywords of the engine's `open_dataset` (None = forwards anything, or unknown). Decoders are layered, the last layer wins:

| Order | Layer                             | Source label          | Content                                                                                                                                                                                                                                |
| ----- | --------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Engine default                    | (not passed)          | Whatever xarray / the engine does.                                                                                                                                                                                                     |
| 2     | Viewer default                    | `viewer default`      | `VIEWER_DEFAULT_DECODERS = {"rasterio": {"mask_and_scale": False}}`                                                                                                                                                                    |
| 3     | Settings                          | `setting`             | `options.setting_decoders()`                                                                                                                                                                                                           |
| 4a    | Raw mode                          | `raw mode`            | Pops `use_cftime`, then `RAW_DECODERS`: `mask_and_scale`, `decode_times`, `decode_timedelta`, `concat_characters`, `decode_coords` all False.                                                                                          |
| 4b    | Time fallback (only when not raw) | `time fallback`       | `TIME_FALLBACK_DECODERS`: `decode_times`, `decode_timedelta` False.                                                                                                                                                                    |
| 5     | Flag codes                        | `flag codes read raw` | When `raw_variables` is set, the engine is in `ENGINES_WITH_PER_VARIABLE_DECODING` (`netcdf4`, `h5netcdf`, `scipy`, `zarr`) and the layered `mask_and_scale` is not False: `mask_and_scale = {name: False for name in raw_variables}`. |

Decoders are emitted in the order of `DECODER_NAMES` (`mask_and_scale`, `decode_times`, `decode_timedelta`, `concat_characters`, `use_cftime`, `decode_coords`). A decoder the engine does not take, or one in `ENGINE_FIXED_DECODERS` (`rasterio`: `decode_coords`, rioxarray supports only `"all"`), is dropped; a note is written only when its source is `setting` or `raw mode`.

`backend_kwargs`, in order: `VIEWER_DEFAULT_BACKEND_KWARGS` (`cfgrib`: `indexpath=""`, no `.idx` file next to the GRIB file), then `viewer_backend_kwargs` from the caller (`band_as_variable=True`, source `setting convertBandsToVariables`, for rasterio), then the user keys of `options.engine_backend_kwargs[engine]` (source `setting`), each checked in this order: in the allowlist, taken by the engine (`accepted`), not reserved (`reserved` = keywords the viewer passes for a ZIP store) and not already set by the viewer.

Kinds of `OpenKwarg`: `decoder`, `backend_kwargs`, `kwarg` (constants `KIND_DECODER`, `KIND_BACKEND`, `KIND_KWARG`). Other source labels written elsewhere: `viewer (ZIP store)` (`opening`), `setting decodeTimes`, `setting maskAndScale` (cdflib).

### `USER_BACKEND_KWARGS_ALLOWED`

The only keys a user may pass with the machine-scoped setting `scientificDataViewer.engineBackendKwargs` (the host reads `globalValue` only: `getEngineBackendKwargs` in `src/common/config.ts`).

| Engine               | Allowed keys                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `netcdf4`            | `auto_complex`                                                                                                                                          |
| `h5netcdf`           | `phony_dims`, `invalid_netcdf`, `decode_vlen_strings`                                                                                                   |
| `scipy`              | `mmap`                                                                                                                                                  |
| `zarr`               | `consolidated`, `zarr_format`, `use_zarr_fill_value_as_mask`                                                                                            |
| `cfgrib`             | `filter_by_keys`, `read_keys`, `ignore_keys`, `encode_cf`, `squeeze`, `time_dims`, `errors`, `extra_coords`, `coords_as_attributes`, `cache_geo_coords` |
| `rasterio`           | `parse_coordinates`, `masked`, `default_name`                                                                                                           |
| `cdflib`, `kerchunk` | none                                                                                                                                                    |

Left out on purpose (comment in the code): `mode`, `clobber`, `persist` (writing); `storage_options`, `driver`, `open_kwargs` (network, credentials, arbitrary driver options); `lock`; `group`; `indexpath` (writes index files); `band_as_variable` (own setting); the decoders (own settings). Never add a key that writes, reaches the network or takes credentials. The `package.json` description of the setting lists the same keys: change both together.

### Notes written by `resolve_open_kwargs`

| Note                                                                                                               | When                                                                |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `{name}={value!r} ({source}) does not apply to the {engine} engine: its default behaviour applies.`                | A decoder from a setting or raw mode that the engine does not take. |
| `engineBackendKwargs.{engine}.{name} ignored: not an allowed key for {engine} (allowed: {sorted keys or "none"}).` | Key outside the allowlist.                                          |
| `engineBackendKwargs.{engine}.{name} ignored: the installed {engine} engine does not take it.`                     | Allowed key that the installed engine version does not accept.      |
| `engineBackendKwargs.{engine}.{name} ignored: the viewer sets it for this file.`                                   | Key reserved or set by the viewer.                                  |

`format_open_call(function, location, engine, kwargs)` writes the Python call shown in Troubleshooting > How this file was opened, for example `xarray.open_datatree(\n    '<path>',\n    engine='netcdf4',\n)`; `engine` is None for cdflib (the call is `cdflib.xarray.cdf_to_xarray`). Tests: `python/tests/test_decoding.py`.

## `opening`: engines and fallbacks

`python/sdv_backend/opening.py`.

### Engine loop

`open_datatree_with_fallback(file_path, file_format_info, convert_bands_to_variables=False, decoding=None, raw_variables=()) -> (data, engine, OpenReport)`:

1. No available engine: raises `ImportError("No engines available for {ext} files. Missing packages: {...}")`.
2. `cdflib` in the list: tried first with `_open_with_cdflib`; when it fails and it is the only engine, the error is raised.
3. Each other engine of `file_format_info.available_engines`, in order, with `_open_with_engine`. A failure is appended to `failed_engines` as `EngineFailure(engine, "<Type>: <message>")` and the next engine is tried.
4. All engines failed: the last exception is raised.

`_open_with_engine`: `xr.open_datatree` unless the engine is in `ENGINES_WITHOUT_DATATREE` (`scipy`, `cfgrib`, `rasterio`, `cdflib`, `kerchunk`), then `xr.open_dataset` and the result is wrapped as `{"/": ds}` (a `DictOfDatasets`). `_engine_parameters(engine)` reads `xr.backends.list_engines()[engine].open_dataset_parameters`; `kerchunk` (`_ENGINES_FORWARDING_KWARGS`) returns None (forwards any keyword).

### Where each engine opens the file

`_open_location(file_path, engine) -> (location, open_extra, location_text)`:

| Input                            | Location passed to xarray                                                                                                                                | Extra keywords (source `viewer (ZIP store)`)                                                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `.zip` file holding a Zarr store | `zarr.storage.ZipStore(str(path), mode="r")`                                                                                                             | `consolidated=False`, and `group=<prefix>` when the store is in a sub-folder of the archive |
| Kerchunk JSON                    | the reference dict, loaded; relative targets made absolute against the JSON folder (skipped: empty, containing `://`, containing `{{`, already absolute) | none                                                                                        |
| Anything else                    | `str(path)`                                                                                                                                              | none                                                                                        |

| `RemoteUrl` (0.15.0) | the zarr store of `remote_open_location`: `FsspecStore` or `ObjectStore`, wrapped by `_remote_store` | `create_default_indexes=False` when `xr.open_datatree` takes it (source `viewer (remote store)`) |

Remote stores skip the engine loop: `open_datatree_with_fallback` sends a `RemoteUrl` to `_open_remote` after the no-engine check (so missing `fsspec` / `aiohttp` still gives the `ImportError` of step 1). `_open_remote` opens with the `zarr` engine only, through `_open_with_engine` with the prepared location (same decoders and raw mode as a local store). Any exception becomes `explain_remote_open_error(exc, location, store)`; an empty tree raises from `check_remote_tree`. `failed_engines` stays empty. Details: [`remote`](#remote-zarr-stores-by-url).

### CF time fallback

When the first attempt raises a `ValueError` whose text contains `unable to decode time units` (`_is_decode_cf_time_error`) and raw mode is off, the engine is tried once more with `TIME_FALLBACK_DECODERS`. `OpenReport.fallback_reason` = `"<Type>: <message>"` of the first error; `degraded_decoders` = names whose source is `time fallback`. Any other error goes to the next engine. Tests: `python/tests/test_decode_times_fallback.py`.

### cdflib

`_open_with_cdflib` calls `cdflib.xarray.cdf_to_xarray(path, to_datetime=..., fillval_to_nan=...)`: cdflib defaults are `to_datetime=True`, `fillval_to_nan=False`. `to_datetime=False` in raw mode (source `raw mode`) or when `decode_times` is False (source `setting decodeTimes`); `fillval_to_nan=True` only when `mask_and_scale` is set to True and raw mode is off (source `setting maskAndScale`). Notes: `{name}={value!r} (setting) does not apply to cdflib: its default behaviour applies.` for `decode_coords` and `use_cftime` (not in raw mode), and `engineBackendKwargs.cdflib ignored: cdflib takes none.`

### rasterio post-processing

`_rasterio_notes(ds, options, resolved, band_as_variable)`:

- `_cftime_to_datetime64(ds)`: 1-D object coordinates holding cftime dates in a calendar of `_STANDARD_CALENDARS` (`standard`, `gregorian`, `proleptic_gregorian`) become `datetime64` through `to_datetimeindex(time_unit="ns")`, with a `TypeError` fallback for xarray < 2025.01 (no `time_unit`). Skipped when `decode_times` is False; with `use_cftime` True the note `useCftime=on: raster times are kept as cftime objects.` is added.
- With `convertBandsToVariables`, a note explains the `NETCDF_DIM_EXTRA` band naming.

### `OpenReport` and `OpenedData`

`OpenReport` fields: `engine`, `function` (`xarray.open_datatree`, `xarray.open_dataset` or `cdflib.xarray.cdf_to_xarray`), `raw`, `call` (from `format_open_call`), `kwargs` (list of `OpenKwarg`), `degraded_decoders`, `fallback_reason`, `notes`, `failed_engines`. Built by `_report`.

`OpenedData.open(file_path, file_format_info, convert_bands_to_variables, decoding, raw_variables=())` returns `data` (DataTree or `{"/": Dataset}`), `used_engine`, `report`. Methods: `is_tree`, `tree`, `datasets`, `group(name, inherit)` (a DataTree node `.to_dataset(inherit=...)`, or the root Dataset), `close()`. `inherit` comes from `info.datatree.datatree_inherit_mode(show)` = `"all_coords"` or `False`. Tests: `python/tests/test_opening.py`.

## `formats`: detection

`python/sdv_backend/formats/`. `detect_file_format(file_path, netcdf_engine_order=None, open_as_kerchunk=False) -> FileFormatInfo`. Order of the checks:

0. A `RemoteUrl` (0.15.0): `remote_format_info()` without any other check: extension `.zarr`, display name `Zarr (remote)`, `missing_packages` = those of `.zarr` plus `fsspec` / `aiohttp` when unusable, and no available engine while anything is missing.
1. A `.zip` file: `zip_zarr_root_prefix(path)` looks for group markers (`zarr.json`, `.zgroup`, `.zmetadata`) among the member names (a leading `./` stripped) and keeps the shortest prefix by `(count("/"), len)`. Found: extension `.zarr`, display name with `(ZIP)`. Not found: extension `.zip`, display name `ZIP`, no engines. Member names are cached by `_cached_zip_member_names` (`lru_cache(maxsize=8)`, key `(path, mtime_ns, size)`).
2. A Kerchunk reference: name ending in `KERCHUNK_JSON_NAME_SUFFIXES` (`.kerchunk.json`, `.ref.json`) or `open_as_kerchunk` set. Parquet references (`.parquet`, `.parq`) are accepted as is; a JSON file is checked by `kerchunk_json_error`: a dict with a `refs` dict holding a key ending in one of `ZARR_METADATA_KEYS` (`.zgroup`, `.zarray`, `.zattrs`, `.zmetadata`, `zarr.json`). Valid: extension `.kerchunk`. Invalid: extension `.kerchunk` with no engines and the reason kept for the error.
3. An unknown extension on a directory holding a store marker (`ZARR_STORE_MARKERS`: `zarr.json`, `.zgroup`, `.zarray`, `.zmetadata`): extension `.zarr`. For every `.zarr`, `detect_zarr_format_version` adds the version to the display name (`Zarr v2`, `Zarr v3`), then ` (ZIP)` for a ZIP store.
4. Otherwise the lowercased suffix.

Display names (`FORMAT_DISPLAY_NAMES`): `.nc` NetCDF, `.nc4` NetCDF4, `.netcdf` NetCDF, `.cdf` CDF (NASA), `.zarr` Zarr, `.h5` and `.hdf5` HDF5, `.grib` and `.grb` GRIB, `.grib2` and `.grb2` GRIB2, `.tif`, `.tiff`, `.geotiff` GeoTIFF, `.jp2` and `.jpeg2000` JPEG-2000, `.kerchunk` Kerchunk (virtual Zarr); anything else `Unknown`.

COG: `refine_geotiff_display_name` (`formats/geotiff.py`) runs after a successful open of a `GEOTIFF_EXTENSIONS` file and returns `COG_DISPLAY_NAME` = `Cloud Optimized GeoTIFF (COG)` when the rasterio dataset has driver `GTiff` and one of: profile `layout` = `COG`, `IMAGE_STRUCTURE` tag `LAYOUT=COG`, or tiled with at least one overview on band 1. Tests: `python/tests/test_cog_detection.py`, `python/tests/test_zarr_store_detection.py`, `python/tests/test_kerchunk_references.py`, `python/tests/test_supported_extensions.py`.

`formats/zarr.py` also has `resolve_store_path` (used by `cli`: a Zarr metadata file such as `zarr.json` opens the store that contains it).

## `environment`: engines and packages

`python/sdv_backend/environment/engines.py`, `python/sdv_backend/environment/packages.py`.

| Extension                                        | `FORMAT_ENGINE_MAP` (try order) |
| ------------------------------------------------ | ------------------------------- |
| `.nc`, `.netcdf`                                 | `netcdf4`, `h5netcdf`, `scipy`  |
| `.nc4`                                           | `netcdf4`, `h5netcdf`           |
| `.cdf`                                           | `cdflib`                        |
| `.zarr`                                          | `zarr`                          |
| `.h5`, `.hdf5`                                   | `h5netcdf`, `netcdf4`           |
| `.grib`, `.grib2`, `.grb`, `.grb2`               | `cfgrib`                        |
| `.tif`, `.tiff`, `.geotiff`, `.jp2`, `.jpeg2000` | `rasterio`                      |
| `.kerchunk`                                      | `kerchunk`                      |

| Engine                                                      | Package checked (`ENGINE_PACKAGES`) |
| ----------------------------------------------------------- | ----------------------------------- |
| `netcdf4`                                                   | `netCDF4`                           |
| `h5netcdf`, `scipy`, `zarr`, `cfgrib`, `cdflib`, `kerchunk` | same name                           |
| `rasterio`                                                  | `rioxarray`                         |

- `netcdfEngineOrder` applies to `NETCDF_ENGINE_ORDER_EXTENSIONS` (`.nc`, `.nc4`, `.netcdf`) only. `normalize_netcdf_engine_order` drops names outside `ALLOWED_NETCDF_ENGINES`, drops repeats, then appends the missing engines of `DEFAULT_NETCDF_ENGINE_ORDER` (`netcdf4`, `h5netcdf`, `scipy`). `_engines_for_extension` keeps only engines of the extension's map, then appends the rest of the map.
- `check_package_availability(name)` = `importlib.util.find_spec(name) is not None` (no import).
- `check_package_is_usable(name)`: available, and major version at least `PACKAGE_MINIMUM_MAJOR_VERSIONS` (`{"zarr": 3}`). A version that cannot be read, or no distribution metadata, counts as usable.
- `get_package_requirement(name)` -> `zarr>=3` or the bare name. `get_missing_packages(ext)` returns these requirement strings for every unusable package of the extension, plus `xarray>=2025.3` for `.zarr` when xarray is older (0.15.0).
- `get_available_engines(ext, order)`: engines whose package is usable and whose xarray floor is met (`ENGINE_MINIMUM_XARRAY = {"zarr": (2025, 3)}`, read by `xarray_requirement_of`), in try order. xarray before 2025.3 cannot open Zarr with zarr-python 3 (`zarr.storage` has no `FSStore`), so below it the zarr engine is reported missing with the requirement to install, local or remote.

Tests: `python/tests/test_package_requirements.py`, `python/tests/test_supported_extensions.py`.

## `info`: the File Information pipeline

`python/sdv_backend/info/`. Entry: `get_file_info(file_path, options=InfoOptions()) -> FileInfoResult | FileInfoError` in `info/extract.py`.

### Steps of `get_file_info`

1. `xr.show_versions()` captured as text (`xarray_show_versions`, also in errors).
2. `detect_file_format`.
3. `OpenedData.open`. An `ImportError` goes to `_open_import_error` (table below), except when engines are available and no package is missing: then it is a generic `FileInfoError`.
4. GeoTIFF: `refine_geotiff_display_name`.
5. Whole-file reprs (`_whole_file_reprs`): text with `XR_TEXT_OPTIONS` (`display_expand_attrs` and `display_expand_data` True, `display_max_rows` 1000); HTML with `XR_HTML_OPTIONS` (collapsed). A `DictOfDatasets` gives `Group: <name>` blocks joined by a line of 80 dashes (text) or `<p>Group: <name></p><br><br>` (HTML).
6. `_flatten_groups`: group path -> Dataset (sorted unless `order_groups_alphabetically` is False), plus `inherited_coord_sources` (coordinate -> group that defines it).
7. Per group (`_add_group_info`): attributes, encoding (`info/encoding.py`, codecs described through `to_dict()` / `get_config()`), dimensions, coordinates (`create_coord_info`; an inherited coordinate gets the attribute `inherited_from` = defining group), variables (`create_variable_info`), datetime ranges, reprs.
8. `open_report` from `OpenedData.report`.

A `RemoteUrl` (0.15.0) changes two things: `fileSize` is `None` (no `os.path.getsize`), and `load_datetime_ranges` is False, so `_datetime_range` returns `min` / `max` None without reading (the time axis of AWS MUR SST took 27 s; the viewer does not show these values).

`InfoOptions` fields: `convert_bands_to_variables`, `small_variable_bytes` (default 0 = off; the CLI default is `DEFAULT_SMALL_VARIABLE_BYTES` = 1000), `small_value_display_max_len` (`DEFAULT_SMALL_VALUE_DISPLAY_MAX_LEN` = 500), `order_groups_alphabetically`, `show_xarray_encoding_attributes`, `netcdf_engine_order`, `show_inherited_coordinates`, `open_as_kerchunk`, `decoding`.

### Errors of `get_file_info`

| `error`                                                                                                           | `error_type`  | `suggestion`                                                                                                                                       | When                                                                                         |
| ----------------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `This ZIP archive is not a Zarr store (no zarr.json or .zgroup found).`                                           | `ValueError`  | The archive must contain a Zarr store at its root or in a sub-folder (text starts `The archive must contain a Zarr store at its root or in a ...`) | `.zip` without group marker                                                                  |
| Reason from `kerchunk_json_error`, or `This file is not a Kerchunk / virtual Zarr reference (no 'refs' mapping).` | `ValueError`  | `Use a Kerchunk JSON file (typically named *.kerchunk.json ...`                                                                                    | Invalid reference                                                                            |
| `Unsupported file format: {ext or 'no extension'}`                                                                | `ValueError`  | `Supported formats: NetCDF, CDF, HDF5, Zarr (directory or ZIP), GRIB, GeoTIFF, JPEG-2000 and Kerchunk references.`                                 | Extension not in `FORMAT_ENGINE_MAP`                                                         |
| `Missing dependencies for {display_name} files: {requirements}`                                                   | `ImportError` | `Install required packages: pip install {requirements}`                                                                                            | Engines missing                                                                              |
| `str(exc)` or the type name                                                                                       | type name     | the exception's own `suggestion` when it has one (`RemoteOpenError`), else `Check if the file is corrupted or in an unsupported format`            | Any other exception (`_file_info_error`), for example `FileNotFoundError` for a missing path |

A `.zip` path that does not exist gives `FileNotFoundError`, not the "not a Zarr store" message.

### Value display and datetime ranges

- `create_variable_info` / `create_coord_info` (`info/variables.py`): `display_value` is set when `small_variable_bytes > 0` and `0 < nbytes <= small_variable_bytes`: `repr` of the values, cut to `small_value_display_max_len - 3` characters plus `...`; `[]` for an empty array; `<could not load: ...>` when loading fails. `flags` = `read_flag_spec(attrs, raw_dtype_of(encoding, dtype)).to_json()` when the variable has a flag attribute.
- `is_datetime_variable`: dtype `datetime64`, or dtype object whose first element is a cftime date.
- `_datetime_range(name, da, kind, load=True)` -> `{"name", "min", "max"}` as ISO text (`load=False`: both None, nothing read); `datetime64` ignores NaT, cftime ignores None and NaN; when there is no valid value or the computation fails (logged as a warning), `min` and `max` are None.
- `check_monotonicity(da)` -> `increasing`, `decreasing` or `non_monotonic` (also used by `plotting/selection.py`).

Tests: `python/tests/test_dimension_slices_and_small_value.py`, `python/tests/test_display_feature_flags.py`, `python/tests/test_netcdf_datatree_quality.py`, `python/tests/test_datetime_edge_cases.py`.

## `plotting`: the plot pipeline

`python/sdv_backend/plotting/`. Entry: `create_plot(file_path, variable_path, options=PlotOptions()) -> CreatePlotResult | CreatePlotError` in `plotting/api.py`. The layout for humans: [PLOTTING.md](../PLOTTING.md).

### Steps of `create_plot`

1. `detect_file_format`. Not supported: `No engines available for {ext} files. Missing packages: ...` or `Unsupported file format: {ext or 'no extension'}`.
2. `check_package_availability("matplotlib")`, else `Matplotlib is not installed. Install it and retry.`
3. `setup_pyplot(style)` (`render.py`): `mpl.use("Agg")`, `plt.style.use(style)`; an unknown style falls back to `default` with the note `Style {style!r} not found: default style used (setting scientificDataViewer.matplotlibStyle)`.
4. `resolve_cmap(cmap)` (`colormaps.py`); a `ColormapError` becomes the error.
5. `OpenedData.open`, then `split_variable_path`, `opened.group(group, inherit)`, `get_variable`.
6. `_usable_flag_spec` (valid spec and `use_flags`); when `_reopen_raw` (decoded dtype differs from `encoding["dtype"]` and the engine is in `ENGINES_WITH_PER_VARIABLE_DECODING`), the variable is read again with `raw_variables=(name,)`.
7. `ignored_slice_notes`, `apply_dimension_slices`. Remote store (0.15.0): `download_budget_refusal(location, variable, applied_isel, same_variable_elsewhere(tree, group, name))`; a refusal is raised as `PlotInputError` before any chunk is read.
8. `_hide_flags` when `hide_flags` is set.
9. `apply_datetime_filter`, then `ensure_not_empty`.
10. `prepare_flag_plot` for a flag variable.
11. `resolve_layout`, `PlotKwargsBundle.build` (`_build_plot_kwargs`: `vmin` above `vmax` are swapped; note `vmin=... is above vmax=...: the two are swapped` for an image that is not a flag variable).
12. Flags: `adjust_layout`. Then `apply_norm`.
13. Notes: slice notes, hide notes and flag notes first, the style note last.
14. `plt.close("all")`, `xr.set_options(facetgrid_figsize=...)` when set, `mpl.rc_context(MATPLOTLIB_RC_CONTEXT)` (`interactive` False, `axes.formatter.limits` (-3, 3), `axes.formatter.use_mathtext` True), `draw_plot`.
15. `draw_basemap` (`basemap.py`, issue #151; see [Basemap](#basemap)).
16. `build_suptitle` (`Variable: ...`, `Creation date: <UTC ISO>Z`, `Start Time: ... (<datetime var>)` / `End Time: ...` when the time filter was used), `figure_to_base64_png` (suptitle `y=1.20`, PNG, `dpi=100`, `bbox_inches="tight"`, `plt.close("all")`).
17. `CreatePlotResult`: `applied_isel_kwargs` (slices as `start:stop[:step]` by `slice_text`), `applied_plot_kwargs`, `plot_layout` (`PlotLayout.to_json()`), `matplotlib_style`, `variable_path`.

A `PlotInputError` returns its message. Any other exception returns `Error creating plot: {describe_exception(exc)} (file_path=... variable_path=...)`; `describe_exception` uses the type name when `str(exc)` is empty (for example Kerchunk `ReferenceNotReachable`).

`PlotOptions` fields: `style`, `convert_bands_to_variables`, `netcdf_engine_order`, `show_inherited_coordinates`, `open_as_kerchunk`, `decoding`, `datetime_variable_name`, `start_datetime`, `end_datetime`, `dimension_slices`, `facet_row`, `facet_col`, `col_wrap`, `plot_x`, `plot_y`, `plot_hue`, `facetgrid_figsize`, `xincrease`, `yincrease`, `aspect`, `size`, `robust`, `cmap`, `bins`, `vmin`, `vmax`, `norm`, `add_colorbar` (True), `add_legend` (False), `use_flags` (True), `flag_select`, `flag_combine`, `hide_flags`.

### Basemap

`plotting/basemap.py`, `draw_basemap(layout, var, group, group_attrs_chain(opened, group), options.basemap)`, called after `draw_plot` inside the same `rc_context`. Only for `layout.kind == "image"` with `x` and `y` coordinates. `basemap="off"`: role `basemap` = `off` (`user`), nothing drawn.

- `georeference(var, x, y, group, group_attrs)`, first match: CF `units` / `standard_name` of both axes (`lon/lat`, or `lat/lon` swapped); then `_declared_crs`: the variable's `grid_mapping` (attrs or encoding; first name of the extended form) looked up in its coordinates, then in the group, read by `CRS.from_cf`; then `proj:wkt2` / `proj:code` / `proj:epsg` of `stac_discovery.properties` and of the attrs, group first, then each parent (`node.parents`, or the parent paths of a dict of datasets). A CRS in degrees for axes in `m` / `km`, or projected for axes in degrees, is skipped (EOPF v3 root: `proj:code` `EPSG:4326` above bands in UTM metres). Last: names (`lon`, `long`, `longitude`, `nav_lon` / `lat`, `latitude`, `nav_lat`) with values in [-180, 360] / [-90, 90]: `guessed`, reported as `lon/lat (guessed)` (no note: it would be on every such plot).
- pyproj is imported only when a CRS is declared; missing: note `basemap: not drawn, the CRS needs the pyproj package`. A geographic CRS that is not derived (EPSG:4326) draws the lines as they are; another CRS (projected, rotated pole) reprojects them with `Transformer.from_crs("EPSG:4326", crs, always_xy=True)`; axes in `km` scale by 0.001.
- Lines: `basemap_lines.npz` (Natural Earth 1:50m `coastline` and `borders`, int16 steps in hundredths of a degree, written by `scripts/basemap_lines.py`), decoded once (`functools.cache`). In degrees, a copy shifted by +360 covers longitudes 0 to 360. `_clipped` keeps the runs of points inside twice the axes box (plus one point on each side), finite only.
- Drawn on every visible axes of the figure but the colorbars (label `<colorbar>`), so facets get it too: `LineCollection`, `zorder=3`, `autolim=False` (limits unchanged), colour `0.1`, coastlines 0.8 pt, borders 0.5 pt dashed, white halo at 50 %.
- Reported: role `basemap` = the CRS label (`lon/lat`, `EPSG:32632`, the projection method of a CF grid mapping without authority, `... (guessed)`), source `auto`.

Tests: `python/tests/test_basemap.py`.

### Selection

`plotting/selection.py`:

- `split_variable_path(path)` via `PurePosixPath`: `/g/v` -> (`/g`, `v`); a bare name has parent `.`.
- `get_variable`: `Variable '{name}' not found in dataset`.
- `parse_dimension_slices` (`plotting/options.py`): per dimension an integer or `start:stop[:step]` (empty parts = None); None or blank entries skipped; a bad entry raises `Invalid slice for dimension {dim!r}: ...`, reported as `Invalid dimension slice: ...`. Only dimensions of the variable are applied; the others get the note `Slice on {name} ignored: not a dimension of this variable (dimensions: ...)`.
- `apply_datetime_filter`: the datetime variable may be in another group. A bare name is looked up in the plotted group first, then in the root. Bounds (`_parse_bound`): `pd.Timestamp`, or a `cftime` date of the variable's calendar, from `YYYY-MM-DD[THH:MM[:SS[.ffffff]]]` with an optional `Z`; errors `Invalid {start|end} datetime {text!r}: expected YYYY-MM-DD[THH:MM[:SS]]` or `... for the '{calendar}' calendar of '{name}': ...`. On a dimension coordinate: increasing -> `.sel(slice(start, end))`, decreasing -> bounds swapped, non-monotonic -> boolean mask. Otherwise a boolean mask on the first shared dimension; no shared dimension -> warning and no filter.
- `ensure_not_empty`: `No data to plot: dimension(s) {dims} are empty after selection. Check the time range [...] on '...' and dimension slices {...}.` (the hint names what was set).

### Layout rules

`plotting/layout.py`, `resolve_layout(var, options, selection) -> (var, PlotLayout)`. `ROLES`: `row`, `col`, `col_wrap`, `y`, `x`, `hue`, `size`, `aspect`, `bins`, `norm`, `flags`, `hide_flags`, `basemap`; `_NOT_XARRAY_KWARGS` (not passed to xarray): `bins`, `norm`, `flags`, `hide_flags`, `basemap`. Each choice has a source `user` or `auto`. Kinds: `image`, `line`, `histogram`, `bars` (flags only).

1. User pins, in precedence `x`, `y`, `hue`, `col`, `row`: `x` / `y` / `hue` take a dimension or a coordinate, `row` / `col` a dimension. Notes: `{role}={name} ignored: not a {dimension|dimension or coordinate} of this variable (dimensions: ...)`, `{role}={name} ignored: already used as {role}`.
2. `bins >= 1`: histogram of all values; the pins are dropped with the note `{pins} not used: bins draws a histogram of all values`.
3. `hue`, `x` and `y` all pinned: `y={name} ignored: a line plot has one axis`. `hue` with no other dimension of size > 1: `hue={name} ignored: no other dimension for the x-axis`.
4. Unpinned size-1 dimensions are squeezed (`layout.squeezed`). Nothing left (0-D): histogram, note `A single value is selected: nothing to lay out`.
5. Kind: `hue` pinned -> line (x = last free dimension when no axis is pinned); 2 or more axis + free dimensions -> image (x = last free, y = the one before, unless pinned; a 2-D coordinate pinned on one axis spans both); exactly 1 -> line; 0 -> histogram (`No dimension left to draw inside each panel: histogram instead`).
6. Free dimensions left become facets: 1 -> `col` (or `row` when `col` is pinned), 2 -> `row`, `col`; more than the free slots -> histogram, note `Too many dimensions to lay out (...): histogram of all values. Slice one of them to an index, or pick it as row / col, to get an image.`
7. `_col_wrap`: only with `col` and without `row`, else `col_wrap ignored: it wraps column facets, and there is a row facet|no col facet`. `auto` needs xarray 2026.04 (`xarray_supports_col_wrap_auto`), else `col_wrap=auto ignored: needs xarray 2026.04+ (installed X)`. Automatic value `min(AUTO_COL_WRAP = 4, size of col)`.
8. `_figure_size`: user `size` / `aspect` (> 0) kept; facets get `AUTO_FACET_SIZE` 4.0 and `AUTO_FACET_ASPECT` 1.0; a single plot with only `aspect` gets `size` = height of `figure.figsize`.
9. A 1-D line with automatic x, when the time filter used a datetime variable of the same shape: `against_datetime`, x = that variable.

### Plot kwargs

`plotting/kwargs.py`, `PlotKwargsBundle`: `raw` (readable values), `objects` (matplotlib objects such as a seaborn colormap or a `LogNorm`). `for_call` swaps in the objects. `for_kind(kind, hue)`: a histogram keeps `HISTOGRAM_KEYS` (`bins`, `xincrease`, `yincrease`); other kinds drop `bins`; a line drops `COLOR_MESH_KEYS` (`cmap`, `vmin`, `vmax`, `robust`, `add_colorbar`, `norm`, `center`, `extend`) with an info log; `add_legend` is passed only with `hue` (`AxesImage` / `QuadMesh` reject it, issue #134).

### Log norm

`plotting/norm.py`, `apply_norm(var, layout, bundle, flags)`, only for `norm="log"`. Ignored with a note for a flag variable (`norm=log ignored: a CF flag variable is drawn by meaning`), a kind other than image / line (`norm=log ignored: not used by a {kind}`), non-numeric values, or no value above 0 (`norm=log ignored: no value above 0, linear scale`). Line: `{axis}scale="log"` on the data axis (x when y is placed and x is not, else y). Image: `LogNorm` from the positive finite values; with `robust`, the 2nd and 98th percentiles (`ROBUST_PERCENTILE = 2.0`); a user `vmin` / `vmax` <= 0 is ignored with a note; `center` False; `extend` computed. Layout role `norm` (`log, {vmin} to {vmax}` or `log ({axis} axis)`, source user). Note `norm=log: N of M values ≤ 0 not shown (x%)`. It loads all values into memory. Tests: `python/tests/test_plot_norm.py`, `python/tests/test_log_scale_sample.py`.

### Colormaps

`plotting/colormaps.py`. `SEABORN_PREFIX = "seaborn:"`, matched case-insensitively. `resolve_cmap(cmap)`: None for other names (xarray gets the text; an unknown matplotlib name then fails in matplotlib and gives `Error creating plot: ...`). `ColormapError(cmap, reason)` message `cmap={cmap}: {reason}`; reasons: no name after the prefix, seaborn not installed (`needs the seaborn package: install it in the viewer's Python environment (pip install seaborn), or use the extension's own environment (scientificDataViewer.python.useExtensionOwnEnvironment)`), unknown seaborn name (`not a seaborn colormap or palette (...). Examples: seaborn:rocket, seaborn:mako_r, seaborn:light:seagreen`). Qualitative seaborn palettes become a `ListedColormap`. `get_colormap(cmap)` resolves any name (`not a matplotlib colormap` when unknown); used for flag palettes. Tests: `python/tests/test_colormaps.py`.

### Drawing and rendering

`plotting/draw.py`, `draw_plot(var, layout, bundle, selection, variable_name, flag_plot)`:

| Kind                          | Call                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------- |
| histogram                     | `DataArray.plot.hist`                                                         |
| line                          | `DataArray.plot.line` (against the datetime variable when `against_datetime`) |
| image, x and y are dimensions | `DataArray.plot.imshow`                                                       |
| image, x or y is a coordinate | `DataArray.plot.pcolormesh`                                                   |
| flags                         | `draw_flag_bars`, `draw_flag_line`, `draw_flag_image`                         |

The route is logged as `plot_used: <route>` (stderr). `_equal_aspect_if_map`: equal x / y scale for a single (not faceted) image without a user `aspect`, when x and y are both in `SPATIAL_DIMENSION_NAMES` (`x`, `y`, `lon`, `lat`, `longitude`, `latitude`, `rlon`, `rlat`, `easting`, `northing`; compared lowercased). Tests: `python/tests/test_plot_drawing.py`, `python/tests/test_plot_layout.py`, `python/tests/test_col_wrap.py`, `python/tests/test_facetgrid_figsize.py`, `python/tests/test_plot_notes.py`.

## `remote`: Zarr stores by URL

`python/sdv_backend/remote.py`, added in 0.15.0. Design and measurements: `docs/design/REMOTE_ZARR.md` (§ 3 findings, § 9 security, § 10 phases).

### URL forms

| URL given                                    | What is opened                                                                                                             | Notes                                                                                                                                                                                                                                         |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `https://.../x.zarr`, `http://...`           | the URL itself                                                                                                             | `store_root_url` strips a trailing `/` and a metadata document name (`.../x.zarr/zarr.json` opens `.../x.zarr`, as a local metadata file opens its store)                                                                                     |
| `s3://bucket/key`                            | `https://s3.<region>.amazonaws.com/bucket/key` (path style: bucket names with dots break the virtual-host TLS certificate) | `s3_bucket_region`: anonymous HEAD on `https://s3.amazonaws.com/<bucket>` without following redirects, header `x-amz-bucket-region`, fallback `us-east-1`. The global endpoint alone failed chunk reads of a `us-west-2` bucket with HTTP 500 |
| `gs://bucket/key`, `gcs://bucket/key`        | `https://storage.googleapis.com/bucket/key`                                                                                |                                                                                                                                                                                                                                               |
| anything else (`abfs://`, `file://`, a path) | not a `RemoteUrl` (`is_remote_url`)                                                                                        | the host refuses these schemes before                                                                                                                                                                                                         |

`public_https_url` does the mapping. Every request carries `User-Agent: scientific-data-viewer`.

### The store

`remote_open_location(location) -> (store, extra kwargs, location text)`:

1. Credentials of kind `s3`: `_s3_store` builds an obstore `S3Store` (path style, `allow_http` only for an `http://` endpoint, region from the credentials, else the bucket header on AWS, else `us-east-1`) wrapped in `zarr.storage.ObjectStore`, read only. `s3://` is AWS; `https://endpoint/bucket/key` is an S3-compatible service.
2. Otherwise `FsspecStore.from_url(https_url, read_only=True, storage_options=...)` with `client_kwargs={"trust_env": True}` (aiohttp reads `HTTPS_PROXY` / `NO_PROXY` only then), headers `User-Agent` plus `_authorization(credentials)` (`Bearer <token>` or `Basic <base64 user:password>`), and `params` = `planetary_computer_params(url)` when there are no credentials.
3. `_remote_store` wraps it in a `WrapperStore` subclass that: reads HTTP 403 as "absent" for every key (records it in `forbidden`), records metadata documents found (`METADATA_KEYS`: `zarr.json`, `.zmetadata`, `.zgroup`, `.zarray`, `.zattrs`), counts data bytes and raises `DownloadBudgetExceeded` once they pass `max_download_bytes`.

Why 403 is "absent": object stores without public listing answer 403, not 404, for a missing key: the metadata document of the other Zarr version (zarr probes `zarr.json` before `.zmetadata`) and chunks never written because they hold only the fill value (Copernicus Marine, over land). A store is called private only when no metadata document answered and at least one key was refused, or when the status itself is 401, 403 or 409.

`_http_status(exc)` reads aiohttp's `status`, else maps obstore's error class names (`PermissionDeniedError` 403, `UnauthenticatedError` 401) without importing obstore.

### Planetary Computer

`planetary_computer_params(https_url)`: for an Azure Blob URL (`<account>.blob.core.windows.net/<container>/...`) only, an anonymous HEAD first; only a 401, 403 or 409 answer leads to `GET https://planetarycomputer.microsoft.com/api/sas/v1/token/<account>/<container>`. The SAS token (valid about 45 minutes) is parsed into query `params` of that store's file system only. A public store never reaches the token service; a container it does not know (404) stays refused. Not used with credentials. `abfs://` URLs that the catalog also lists are refused by the host.

### Credentials

`credentials_for(url)` reads `SDV_REMOTE_CREDENTIALS` (JSON written by the host, see [protocols](protocols.md#environment-of-the-subprocess)) into `Credentials(target, kind, secret, user, region)`; `secret` has `repr=False`. It returns None, with a warning that does not contain the secret, when the JSON is malformed, the kind is not in `CREDENTIAL_KINDS` (`token`, `basic`, `s3`) or the target differs from `credential_target(url)`. The location text of the open report names the target (`fsspec HTTP, credentials of <target>`, `obstore S3, credentials of <target>`), never the secret. `RemoteUrl.__repr__` is the URL, so the dataclass (and its credentials) never shows in a message.

aiohttp drops the `Authorization` header on a redirect to another host, so a token is never sent to the host a store redirects to (test `test_a_token_is_not_sent_to_the_host_a_store_redirects_to`). A token or a password for `http://` to another machine is ignored (`cleartext_allowed`; S3 keys pass: they only sign). `credentials_for` pops the variable from `os.environ`, and registers the secret with `keep_secret`.

Secrets out of every output (security review, 2026-12-15): `RemoteStore.get` turns an aiohttp error (it has `request_info`) into `RemoteReadError(status, url)`, because `repr(ClientResponseError)` prints the request headers, `Authorization` included, and its `str` the query (a Planetary Computer `sig`). `describe_exception` uses `repr`, so without it a 401 / 429 / 5xx chunk read put the token in the plot error and the log. Backstop: `_bootstrap.redact` replaces the secrets registered by `keep_secret` in every log line (`_RedactingFormatter` on the stderr handler) and in the CLI's error JSON (not in results: a short secret could match inside a plot's base64). `NETRC` is set to `os.devnull` before the fsspec store: `trust_env=True` (for `HTTPS_PROXY`) also makes aiohttp send `~/.netrc` passwords, after each redirect too. Tests: `test_a_failed_chunk_read_keeps_the_credentials_out_of_the_error`, `test_netrc_passwords_are_not_sent`, `test_secrets_are_redacted_from_messages_and_json`, `test_a_token_or_password_goes_over_http_to_this_machine_only`.

### Errors

`check_remote_tree`: an empty tree (no variable, no group) is how xarray opens a store whose members it cannot find, that is a store without consolidated metadata read over HTTP (object stores do not list files to anonymous HTTP requests). `explain_remote_open_error(exc, location, store)` turns the failure into a `RemoteOpenError(message, suggestion)`: refused with credentials, refused anonymously (suggestion: Add credentials), no Zarr store at the URL (zarr 3.1 raises `NodeNotFoundError`, 3.0 `FileNotFoundError`), other HTTP status, host unreachable (suggestion: `HTTPS_PROXY`). Messages in [protocols](protocols.md#info-error).

### Download budget

- `estimate_bytes(var, isel)`: chunks touched along each dimension × chunk length × item size of the stored dtype (`encoding["dtype"]`); None without `encoding["chunks"]`. An upper bound: compression and fill-value chunks that were never written make the real download smaller. zarr reads whole chunks, so one value costs its chunk.
- `download_budget_refusal(location, var, isel, siblings)`: None without a budget, without a chunk grid or within the budget; else the refusal text with `_cheaper_plots`: one map of the last two free dimensions; one series along each other dimension, and along each dimension set to one index whose chunks are longer than 1 (GFS: 105 forecast steps per chunk); a window of whole chunks centred in the selection (`_window`); the same variable in sibling groups (`same_variable_elsewhere`: EOPF resolutions, multiscale levels), finest level that fits first. When one chunk alone is above the budget, the text says no plot fits.
- Backstop: `RemoteStore.get` counts the bytes really read (chunks and shard ranges all go through `get`) and stops with `DownloadBudgetExceeded`, for what the estimate cannot see.
- The budget applies to plot runs only: `cli` sets `max_download_bytes` in plot mode.

Tests: `python/tests/test_remote.py` (31 functions, 33 items), local servers only (see [testing reference](testing-reference.md#python-tests-pythontests)).

## CF flags

Design: [CF_FLAGS_PROPOSAL.md](../v0.14/CF_FLAGS_PROPOSAL.md). User view: [PLOTTING.md § CF flag variables](../PLOTTING.md#cf-flag-variables-014). Tests: `python/tests/test_flags.py` (64 tests).

### Parsing and checks

`python/sdv_backend/flags.py`. `FLAG_ATTRIBUTES` = `flag_values`, `flag_masks`, `flag_meanings`.

`read_flag_spec(attrs, raw_dtype) -> FlagSpec | None`: None when no flag attribute is present. `raw_dtype` is the stored dtype (`raw_dtype_of(encoding, dtype)` = `encoding["dtype"]` when present). Kind (`_kind`): no `flag_masks` -> `values`; `flag_masks` and `flag_values` -> `mixed`; else `masks`.

Parsing:

- `flag_meanings`: blank-separated string, or a list of words (Zarr JSON attributes); bytes decoded as UTF-8.
- `flag_values` / `flag_masks` (`_numbers`): an array, a scalar, or a string of numbers split on blanks or commas (hexadecimal `0x..` accepted); booleans become `uint8`; Python integers stay exact (uint64).
- `flag_colors` (`_colors`): blank-separated string or list; one per meaning; each must match `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa` or a word. Otherwise ignored with a note.

Problems (the spec is invalid: shown in File Information, not used for plotting):

| Problem text                                                                                   | Check                                                                                                              |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `{name} is not a list of numbers: {raw!r}` / `({dtype})`, `{name} is empty`                    | parsing                                                                                                            |
| `flag_meanings is missing or empty`                                                            | structure                                                                                                          |
| `flag_meanings without flag_values or flag_masks`                                              | structure                                                                                                          |
| `{n} {name} for {m} flag_meanings (one each expected)`                                         | structure                                                                                                          |
| `flag_masks must be integers: {x}`                                                             | masks                                                                                                              |
| `flags need a numeric variable, not {dtype}`                                                   | dtype                                                                                                              |
| `flag_masks need an integer variable, not {dtype}`                                             | dtype (float variable)                                                                                             |
| `{name} must be integers: {x}`                                                                 | dtype (integer variable)                                                                                           |
| `{name} {x} does not fit the variable's type ({dtype})`                                        | dtype: values in `iinfo.min..iinfo.max`, masks in `iinfo.min..2**bits - 1` (a signed mask may be written unsigned) |
| `flag_values listed twice: ...`                                                                | consistency (`values`)                                                                                             |
| `mask 0 can never be set: ...`                                                                 | consistency (`masks`, `mixed`)                                                                                     |
| `{meaning}: value {v} has bits outside its mask {m}, it can never match` (+ ` (N such flags)`) | consistency (`mixed`)                                                                                              |

Notes (the spec stays valid): `meanings listed twice: ...`, `flag_colors ignored: {n} colors for {m} flag_meanings`, `flag_colors ignored: not a color: ...` (first 3).

Helpers:

- `Flag.test(codes)`: values only -> `codes == value`; mask only -> `codes & mask != 0`; both -> `codes & mask == value`.
- `as_code(number, dtype)`: the number in the dtype of the codes; integers wrap in two's complement (mask 128 on `int8` is -128).
- `mask_bits_text(mask, bits)`: `bit 0`, `bits 2-3`, `bits 0, 2`, `no bit`; a negative mask is read on `bits` bits.
- `normalize_meaning`: lowercase, runs of blanks, `_` and `-` become one `_` (`Cloud shadow` = `cloud_shadow`). `FlagSpec.match(names)` -> (indexes in spec order, unknown names). `parse_flag_names` splits on commas.
- `needs_raw_codes(dtype, encoding)`: decoded dtype differs from the stored one.
- `FlagSpec.to_json()`: `kind`, `flags` (`meaning`, `value` and `mask` as strings: a uint64 does not fit a JavaScript number, `bits`, `color`), `colors_source` (`flag_colors` or None), `problems`, `notes`.

### Drawing by meaning

`python/sdv_backend/plotting/flags.py`. Constants: `MAX_LISTED_ABSENT = 20`, `OTHER_COLOR = "#000000"`, `OTHER_LABEL = "other (code not in flag_values)"`, `NOT_SET_COLOR = "#d9d9d9"`, `NOT_SET_LABEL = "not set"`, `FLAG_COMBINE_CHOICES = ("any", "all", "none")`, `MAX_NAMED_IN_LABEL = 3`, `MAX_FIELD_POINTS = 50_000_000`, `_IGNORED_STYLE = ("vmin", "vmax", "robust")`.

`flag_codes(var, spec) -> (codes, valid)`: decoded floats of an integer variable (engine could not read raw) -> NaN marks no data, codes cast back to the raw dtype. Raw codes -> no data where `_FillValue` or `missing_value` (attrs or encoding) match, or outside `valid_range` / `valid_min` / `valid_max`, except a code that is a declared value of a `values` spec (`255 = no_data` stays a class).

`prepare_flag_plot(var, spec, cmap, choice)` dispatches on kind and `flag_combine`:

| Kind / option                         | Function            | Result                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `values`                              | `_prepare_values`   | Index array, one category per meaning (first match wins). More than 20 meanings: absent ones are not listed (note). With `flag_select`: selected meanings, the others as one grey category `the N other meanings`. Codes outside `flag_values`: category `other` (black), note `N values have codes not listed in flag_values (first 5...): drawn as 'other'`. `flag_combine` ignored with a note. |
| `masks` / `mixed`, no `flag_combine`  | `_prepare_fields`   | New dimension `flag` (or `flag_`, ...) with one panel per field: one per bit flag (`masks`), one per distinct mask with its states (`mixed`, label `bits 2-3: 3 states`). More than 20 fields: never-set fields dropped (note). Panels capped at `max(1, MAX_FIELD_POINTS // codes.size)` (note `only the first N of M flags drawn: ...`). Points with data and no state set are `not set` (grey). |
| `masks` / `mixed`, `flag_combine` set | `_prepare_combined` | Two categories: where `any` / `all` / `none` of the chosen flags (selected, or all) holds, and the rest.                                                                                                                                                                                                                                                                                           |

Notes also written: `codes read as floats by this engine: bits above 2^53 may be wrong` (64-bit codes decoded as float), `N values have bits ... set, in no flag_masks` (`_note_undeclared_bits`), `flag_select ignored: no meaning of this variable is named ...`, `flag_select: ... not among the meanings of this variable`.

Palette (`_palette`), first that applies: user `cmap` (a qualitative map with fewer than 256 colors gives its first colors, a gradient is sampled end to end; an invalid one is ignored with a note), `flag_colors` (if matplotlib knows every color), `tab10` (up to 10), `tab20` (up to 20), `tab20` + `tab20b` + `tab20c` (up to 60), `turbo`.

`adjust_layout(flag_plot, layout, raw)`: histogram -> `bars` (note when `bins` was set); a single point drawn as a line over the `flag` dimension -> `bars`; sets the `flags` layout role (source user when `flag_select` / `flag_combine` is set); drops `vmin`, `vmax`, `robust` with the note `... ignored: CF flag meanings have one color each` (except for lines).

Drawing: `draw_flag_image` (`ListedColormap` + `BoundaryNorm` with one bin per category, NaN transparent, category ticks on the colorbar), `draw_flag_line` (`drawstyle="steps-mid"`), `draw_flag_bars` (one horizontal bar per category, x label `% of the N ... with data`). `describe_kwargs` reports `cmap` as `ListedColormap(N colors: <source>)` and `norm` as `BoundaryNorm(-0.5..N-0.5, N)`.

### `hide_flags`

`_hide_flags` (`plotting/api.py`) reads the names in the variable's `ancillary_variables` attribute, keeps those in the same group with a valid spec, reads them raw when `_reopen_raw` applies, slices them with the same `isel` as the variable, then calls `hide_flagged(var, flag_vars, names)` (`plotting/flags.py`):

- A flag variable is used when each of its dimensions is a dimension of the variable with the same size; it broadcasts along the others (a 2-D mask hides the same points at every time). Otherwise note `hide_flags: {name} not used, its dimension ... is not one of the variable's with the same size (...)`.
- Hidden points = any named flag set (with data); `var.where(~hidden)`, attributes and encoding kept.
- Notes: `hide_flags: ancillary variable ... not found in this group`, `hide_flags ignored: no flag named ... (<flag variables> | no flag variable in ancillary_variables)`, `hide_flags: ... not a meaning of ...`, and the summary `hide_flags: N of M values hidden (x%) where <flags> (<variable>) is set`. Layout role `hide_flags` = `<flags> (<variable>)`.

## Limits and performance guards

| Limit                                                                         | Value                                                   | Where                                                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------- |
| Small value display, variable size                                            | 1000 bytes (CLI default), 0 = off                       | `DEFAULT_SMALL_VARIABLE_BYTES`, `info/display.py`                           |
| Small value display, text length                                              | 500 characters                                          | `DEFAULT_SMALL_VALUE_DISPLAY_MAX_LEN`                                       |
| numpy print                                                                   | `threshold=20`, `edgeitems=2`                           | `_bootstrap.py`                                                             |
| Text repr rows                                                                | `display_max_rows` 1000                                 | `XR_TEXT_OPTIONS`                                                           |
| ZIP member names cache                                                        | 8 entries                                               | `_cached_zip_member_names`                                                  |
| Flag panels                                                                   | 50,000,000 points in total                              | `MAX_FIELD_POINTS`                                                          |
| Meanings / fields always listed                                               | 20                                                      | `MAX_LISTED_ABSENT`                                                         |
| Flags named in a combined label                                               | 3                                                       | `MAX_NAMED_IN_LABEL`                                                        |
| Automatic `col_wrap`                                                          | 4                                                       | `AUTO_COL_WRAP`                                                             |
| Facet panel                                                                   | 4.0 inch, aspect 1.0                                    | `AUTO_FACET_SIZE`, `AUTO_FACET_ASPECT`                                      |
| PNG                                                                           | 100 dpi, tight box                                      | `figure_to_base64_png`                                                      |
| Log norm                                                                      | loads every value                                       | `apply_norm`                                                                |
| Host timeouts (info 5 min, plot 20 s by default, max 600 s)                   | host side                                               | [python environments](../developer/python-environments.md#running-a-script) |
| Download budget of a remote plot                                              | `--max-download-mb` (setting default 64 MB, 10^6 bytes) | `download_budget_refusal` before reading, `RemoteStore.get` while reading   |
| HTTP HEAD of the backend (bucket region, Planetary Computer status and token) | 30 s each                                               | `s3_bucket_region`, `_status`, `planetary_computer_params`                  |
| Default indexes of a remote store                                             | none (`create_default_indexes=False`)                   | `_NO_DEFAULT_INDEXES`                                                       |

The backend has no timeout of its own, apart from the 30 s of its own HTTP requests (zarr and fsspec reads use their library defaults): the host kills the process tree.

## Version gates

| Gate                                                   | Where                                                             | Behaviour                                                                        |
| ------------------------------------------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Python >= 3.10                                         | `python/get_data_info.py`, `python/check_package_availability.py` | JSON error, exit 1 / `{"_error": ...}`                                           |
| xarray >= 2024.10                                      | `MIN_XARRAY_VERSION`, `_bootstrap.py`                             | JSON error, exit 1                                                               |
| zarr >= 3                                              | `PACKAGE_MINIMUM_MAJOR_VERSIONS`                                  | engine reported missing, requirement `zarr>=3`                                   |
| Zarr needs xarray >= 2025.3 (0.15.0)                   | `ENGINE_MINIMUM_XARRAY`, `xarray_requirement_of`                  | engine reported missing, requirement `xarray>=2025.3`                            |
| `create_default_indexes` needs xarray >= 2025.7.1      | `_NO_DEFAULT_INDEXES` (signature of `xr.open_datatree`)           | keyword left out: older xarray builds indexes (slow on large remote coordinates) |
| S3 keys need `obstore` and zarr-python >= 3.0.7        | `_s3_store` (`zarr.storage.ObjectStore` appeared in 3.0.7)        | `RemoteOpenError` naming what to install                                         |
| Remote stores need `fsspec` and `aiohttp`              | `REMOTE_PACKAGES`, `remote_format_info`                           | missing packages, `Missing dependencies for Zarr (remote) files: ...`            |
| `col_wrap="auto"` needs xarray 2026.04                 | `xarray_supports_col_wrap_auto`                                   | note, automatic value used                                                       |
| `to_datetimeindex(time_unit=...)` needs xarray 2025.01 | `_cftime_to_datetime64`                                           | `TypeError` fallback without `time_unit`                                         |
| Per-variable `mask_and_scale`                          | `ENGINES_WITH_PER_VARIABLE_DECODING`                              | checked down to xarray 2024.10 (code comment)                                    |

Not gated: `to_dataset(inherit="all_coords")` and `xr.set_options(facetgrid_figsize=...)` on xarray before 2026.04 (not verified; a failure of the second would show as `Error creating plot: ...`). Ruff `target-version = "py310"` keeps pyupgrade from writing newer syntax; it does not report every feature newer than 3.10.

## Error catalogue

| Message (start)                                                                                                     | Module                      | JSON                                                                                       |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------ |
| `Python 3.10 or newer is required by Scientific Data Viewer`                                                        | `get_data_info.py`          | `{"error": str}`, exit 1                                                                   |
| `xarray {v} is too old for Scientific Data Viewer`                                                                  | `_bootstrap`                | `{"error": str}`, exit 1                                                                   |
| `Variable name is required for plot mode`                                                                           | `cli`                       | `{"error": str}`, exit 1                                                                   |
| `Invalid --dimension-slices JSON:`                                                                                  | `cli`                       | `{"error": str}`, exit 1                                                                   |
| `<Type>: <message>` (unexpected)                                                                                    | `cli.main`                  | `{"error": str}`, exit 1                                                                   |
| `No engines available for ... Missing packages:` / `Unsupported file format:`                                       | `plotting.api`              | `CreatePlotError`                                                                          |
| `Matplotlib is not installed. Install it and retry.`                                                                | `plotting.api`              | `CreatePlotError`                                                                          |
| `cmap=...: ...`                                                                                                     | `colormaps`                 | `CreatePlotError`                                                                          |
| `Variable '...' not found in dataset`                                                                               | `selection`                 | `CreatePlotError`                                                                          |
| `Invalid dimension slice:` / `Dimension slice error:`                                                               | `selection`                 | `CreatePlotError`                                                                          |
| `Datetime variable '...' not found in dataset`, `Invalid start datetime ...`, `Error processing datetime variable:` | `selection`                 | `CreatePlotError`                                                                          |
| `No data to plot: dimension(s) ...`                                                                                 | `selection`                 | `CreatePlotError`                                                                          |
| `This plot would read about ... above the download budget` (remote)                                                 | `remote` via `plotting.api` | `CreatePlotError` (`PlotInputError`)                                                       |
| `Error creating plot: ... (file_path=... variable_path=...)`                                                        | `plotting.api`              | `CreatePlotError`                                                                          |
| ZIP not Zarr, invalid Kerchunk, unsupported format, missing dependencies, other                                     | `info.extract`              | `FileInfoError` ([table above](#errors-of-get_file_info))                                  |
| Remote store refused, missing, unreachable, empty; S3 keys without their packages                                   | `remote`                    | `FileInfoError` with `error_type` `RemoteOpenError` ([protocols](protocols.md#info-error)) |

## Sample data generators

`python/create_sample_data.py` -> `sample_data.main.cli`. Output `artefacts/sample-data/` (`OUTPUT_DIR`). Options: `--overwrite` (writes into a staging folder `.sample-data-staging-*` under `artefacts/`, then replaces the entries), `--disposable`, `--bundled-sample [--check]` (writes or checks `media/samples/sample_climate.nc`). Each generator gets its own seed `zlib.crc32(create.__name__)` and the fixed `CREATION_DATETIME` 2025-01-01, so files are reproducible. A generator returns its file name(s), or a falsy value when an optional package is missing (the skip label is printed). `SECTIONS` in `python/sample_data/main.py` lists them by format; 62 `create*` functions across the modules.

| Module                                                                 | Files / purpose                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `netcdf.py`                                                            | NetCDF, NetCDF4, `.cdf`, `.netcdf`, file name with spaces, no attributes, empty dimension, broken datetime units (with and without a packed variable), compound dtype, gzip filters, large 4-D (timeout test, issue #97)                                                   |
| `netcdf_groups.py`                                                     | multiple groups, unordered groups, 28 and 140 light groups (load tests)                                                                                                                                                                                                    |
| `netcdf_names.py`                                                      | many variables, long and complex variable names                                                                                                                                                                                                                            |
| `netcdf_encoding.py`                                                   | many encodings                                                                                                                                                                                                                                                             |
| `temporal.py`                                                          | datetime coordinates and data variables in NetCDF, CDF and multi-group Zarr (8 generators)                                                                                                                                                                                 |
| `flags.py`                                                             | `sample_cf_flags.nc`: `land_cover`, `lccs_class`, `quality_level`, `station_status`, `pixel_flags`, `wqsf`, `sensor_status_qc`, `sst` (with `ancillary_variables`), `broken_*`                                                                                             |
| `log_scale.py`                                                         | `sample_log_scale.nc`: `chlorophyll`, `particle_count`, `net_flux`, `depth_negative`, `photon_counts`, `rain_rate`, `aerosol_tiny`, `no2_column_huge`, `backscatter_with_inf`, `constant_positive`, `chlorophyll_profile`, `chlorophyll_packed`, `water_class`, `is_bloom` |
| `waves.py`                                                             | `hs-issue-0117.nc` (input of `non_regression_test_plot.py`)                                                                                                                                                                                                                |
| `onboarding.py`                                                        | `sample_climate.nc` (about 40 KB; `/`: `tas`, `tas_global_mean`, `sftlf`; group `/stations`), compared by content with the shipped copy                                                                                                                                    |
| `hdf5.py`, `grib.py`, `geotiff.py`, `jp2.py`, `zarr.py`, `kerchunk.py` | one format each (GRIB needs eccodes, GeoTIFF / JPEG-2000 need rasterio)                                                                                                                                                                                                    |
| `broken.py`, `disposable.py`                                           | broken files; disposable copies (`--disposable`)                                                                                                                                                                                                                           |

Pytest checks that `media/samples/sample_climate.nc` matches its generator (`python/tests/test_onboarding_sample.py`).

## Golden snapshots tool

`python/tools/golden_snapshots.py record|check`. Runs the backend CLI as a subprocess on the sample files and compares the normalized JSON with snapshots in `artefacts/golden/`.

| Option               | Meaning                                                            |
| -------------------- | ------------------------------------------------------------------ |
| `-k <text>`          | only case ids containing the text                                  |
| `--ignore-png`       | compare the JSON without the PNG hash (after a matplotlib upgrade) |
| `--entry <path>`     | backend entry of another checkout (for example the last release)   |
| `--golden-dir <dir>` | snapshot folder                                                    |
| `-j N`               | parallel runs (default: CPU count)                                 |

- 84 cases in 0.14.0: 47 info files, 7 info variants, 30 plot cases. No remote case: remote stores are tested by `python/tests/test_remote.py` against local servers. `INFO_DEFAULT_FLAGS` mirror the flags `DataProcessor` passes.
- Each case runs through `python/tools/_frozen_clock_entry.py` (`datetime.now` frozen to 2000-01-01 UTC, so the suptitle is stable), with `MPLBACKEND=Agg`, `PYTHONHASHSEED=0`, cwd = repository root, timeout `CASE_TIMEOUT_S = 300`.
- Normalization: `plot_data` -> `sha256:<hex>` of the PNG bytes (or `<png>`); sample folder -> `<SAMPLES>`; repository roots -> `<REPO>`; HTML ids -> `<uuid>`; memory addresses -> `<addr>`.
- An older backend that rejects default flags it does not know is run again without them (`reference_dropped_arguments`); when the unknown flag is what the case tests, the case is `N/A`.
- Results per case: `OK`, `FAIL` (diff printed), `NEW`, `N/A`, `SKIP`; exit 1 when a case fails. `paranoia.sh` records with the last release and checks the current code.

## Other backend scripts

- `python/non_regression_test_plot.py`: plot gallery of issue #117 (cases 00-06, combinations 10-18, plot controls 20-25) on `artefacts/sample-data/hs-issue-0117.nc`. Writes PNGs, `summary.txt` and `summary.md` to `artefacts/non-regression-plots/v<version>/`. Options `--data-file`, `--out-dir`, `--variable-path`, `--style`, `--full-grid` (apply the issue's absolute `rlat` / `rlon` slices to a full-domain file).
- `python/generate_xarray_plot_design_doc.py --input <path or URL of xarray dataarray_plot.py> --output <md>`: parses xarray's plot methods with `ast` and writes a Markdown matrix of their keyword arguments (design aid for the plot controls; downloads the source when given a URL).
- Tests: 306 test functions in 31 files under `python/tests/` at 0.14.0; 344 in 32 files on the 0.15.0 branch (`python/tests/test_remote.py` 35). Largest: `python/tests/test_flags.py` 64, `python/tests/test_datetime_edge_cases.py` 28, `python/tests/test_plot_layout.py` 21). Run `.venv/bin/python -m pytest python/tests`.
