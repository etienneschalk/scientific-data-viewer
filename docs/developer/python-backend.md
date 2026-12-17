# Python backend

How the Python package `python/sdv_backend` reads a file and draws a plot, and the rules that keep it working in users' own interpreters. For contributors who change backend code; the field-by-field details are in [the agents knowledge base](../agents/backend-internals.md).

## What the backend is

The extension host never imports Python. For each request it spawns one Python process, which prints exactly one JSON line on stdout and exits. Nothing stays resident between two requests.

| Entry point                            | Used by                                                    | What it does                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `python/get_data_info.py`              | `DataProcessor` (info and plot)                            | Refuses Python older than 3.10 with a JSON error, puts its own folder on `sys.path`, calls `sdv_backend.cli.main`. |
| `python -m sdv_backend`                | developers, `golden_snapshots.py --entry "-m sdv_backend"` | Same `cli.main`, from `python/`.                                                                                   |
| `python/check_package_availability.py` | `PythonManager.checkPackagesAvailability`                  | Standalone script (no `sdv_backend` import): prints `{"<package>": true/false, ...}`, or `{"_error": "..."}`.      |

Two subcommands share the same first steps (format detection, opening) and then diverge:

- `info <file>`: describe every group, variable and coordinate (`info/extract.py`, `get_file_info`);
- `plot <file> <variable path>`: select one variable, subset it, draw it, return a base64 PNG (`plotting/api.py`, `create_plot`).

`<file>` can also be the URL of a remote Zarr store: see [Remote stores](#remote-stores).

Logs go to stderr through the logger of `_bootstrap.py` (format `%(asctime)s - %(levelname)s - %(message)s`). The host forwards each ` - LEVEL - message` line to its own Logger (`forwardPythonLogs` in `src/python/PythonManager.ts`). Stdout is reserved for the JSON line: a stray `print` breaks the contract.

![Backend pipelines](../architecture/svg/backend-pipelines.svg)

The diagram above (generated, see [docs/architecture](../architecture/README.md#12-backend-pipelines)) shows both pipelines from the command line to the JSON line.

## Package layout

| Module             | Role                                                                                                                                                                                               |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_bootstrap.py`    | Imported first by `sdv_backend/__init__.py`: logging to stderr, the xarray version gate (`MIN_XARRAY_VERSION`), xarray and numpy display options.                                                  |
| `cli.py`           | argparse parser, `info` / `plot` dispatch, the last-resort JSON error.                                                                                                                             |
| `results.py`       | Frozen dataclasses serialized to JSON: `FileInfoResult`, `FileInfoError`, `CreatePlotResult`, `CreatePlotError`, `OpenReport`, `VariableInfo`, `CoordinateInfo`, `FileFormatInfo`.                 |
| `serialization.py` | `to_json_best_effort`: numpy values and NaN / inf never make the JSON fail.                                                                                                                        |
| `types.py`         | `SupportedExtensionType`, `EngineType`, `DictOfDatasets`, `ColWrap`.                                                                                                                               |
| `decoding.py`      | Which decoders and `backend_kwargs` go to xarray, with their source; the `engineBackendKwargs` allowlist.                                                                                          |
| `opening.py`       | `OpenedData`: engine fallback, `decode_times` fallback, raw mode, `OpenReport`.                                                                                                                    |
| `formats/`         | `detect.py` (`detect_file_format`), `zarr.py` (stores without suffix, zipped stores, metadata files), `kerchunk.py`, `geotiff.py` (COG label).                                                     |
| `environment/`     | `packages.py` (is a package importable and new enough), `engines.py` (engine list per extension, `netcdfEngineOrder`).                                                                             |
| `flags.py`         | CF flag attributes (`flag_values`, `flag_masks`, `flag_meanings`): parsing and checks, used by info and plot.                                                                                      |
| `remote.py`        | Remote Zarr stores: `RemoteUrl`, the fsspec HTTP or obstore S3 store, credentials, Planetary Computer tokens, error messages, download budget and cheaper plots ([Remote stores](#remote-stores)). |
| `info/`            | `extract.py` (`get_file_info`), `variables.py`, `datatree.py`, `encoding.py`, `display.py`, `options.py` (`InfoOptions`).                                                                          |
| `plotting/`        | `api.py` (`create_plot`), `options.py` (`PlotOptions`), `selection.py`, `layout.py`, `kwargs.py`, `norm.py`, `colormaps.py`, `flags.py`, `draw.py`, `basemap.py`, `render.py`, `style.py`.         |

The complete file list is in [codebase-map.md](../agents/codebase-map.md).

## The dependency rule

Imports flow one way: `cli → info / plotting → opening → formats → remote → environment`. A module may skip a level downward (`plotting/api.py` imports `formats.detect` and `environment.packages` directly; `cli`, `info/extract.py`, `plotting/api.py` and `opening.py` import `remote`), never import upward. `remote` sits under `formats` because `detect_file_format` returns its format for a `RemoteUrl`; it imports only `environment`, `results` and `_bootstrap`.

Six modules sit outside the chain and can be imported from anywhere: `_bootstrap`, `types`, `results`, `serialization`, `decoding` (imports only `results`) and `flags` (imports only numpy).

Checked against the import statements of 0.15.0: no module imports a layer above its own. There is one sideways edge between the two siblings: `plotting → info`. `plotting/api.py` and `plotting/selection.py` reuse `info.datatree.datatree_inherit_mode` and `info.variables.check_monotonicity`. The generated diagram shows it too:

![Python backend packages](../architecture/svg/backend-packages.svg)

`cli → formats` is `resolve_store_path`: a Zarr metadata file (`zarr.json`, `.zgroup`...) given as the path opens the store that contains it.

matplotlib is imported lazily, inside the functions of `plotting/` that draw. Info mode never imports it, nor seaborn, cdflib or rasterio unless the file needs them. `remote.py` imports zarr, aiohttp and obstore inside the functions that open a remote store, so a local file never needs them.

## From the command line to options objects

`cli.build_parser` defines every flag. `cli.parse_cli_args` first joins each option that takes a value with the token after it (`--vmin -1e-7` becomes `--vmin=-1e-7`): argparse would take `-1e-7` or `-x` for another option, and JavaScript writes small numbers in exponent notation.

The parsed namespace becomes frozen dataclasses with one field per flag:

| Dataclass                             | Built by                | Read by                                 |
| ------------------------------------- | ----------------------- | --------------------------------------- |
| `InfoOptions` (`info/options.py`)     | `cli._info_options`     | `get_file_info`                         |
| `PlotOptions` (`plotting/options.py`) | `cli._plot_options`     | `create_plot` and the modules it calls  |
| `DecodingOptions` (`decoding.py`)     | `cli._decoding_options` | `opening`, through both options objects |

The positional location goes through `parse_location`: a `Path`, or a `RemoteUrl` for a URL. For a `RemoteUrl`, `cli._run` adds the saved credentials (`credentials_for`) and, in plot mode, the budget of `--max-download-mb` (passed by the host for remote stores only); for a `Path`, `resolve_store_path` as before.

Negative flags become positive fields (`--no-show-inherited-coordinates` → `show_inherited_coordinates=False`). Decoding flags left out are `None`: the engine decides. The host side that builds the command line is `buildGetDataInfoCliArgs` and `buildCreatePlotCliArgs` in `src/python/DataProcessor.ts`. Every flag, its default and the setting or control that feeds it are listed in [protocols.md](../agents/protocols.md).

## The results JSON contract

The process prints one JSON line. Its shape depends on how far the run got:

| Situation                                                                                                           | stdout                                                                                                                                                      | Exit code |
| ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Success                                                                                                             | `{"result": {...}}` (`FileInfoResult` or `CreatePlotResult`, through `asdict`)                                                                              | 0         |
| The file could not be read or plotted (missing file, corrupt file, missing package, unknown variable, bad slice...) | `{"error": {...}}` (`FileInfoError`: `error`, `error_type`, `suggestion`, `format_info`, `xarray_show_versions`; `CreatePlotError`: `error`, `format_info`) | 0         |
| `plot` without a variable, `--dimension-slices` that is not JSON                                                    | `{"error": "<message>"}`                                                                                                                                    | 1         |
| Any unexpected exception (`cli.main` catches everything)                                                            | `{"error": "<Type>: <message>"}`                                                                                                                            | 1         |
| Python older than 3.10 (`get_data_info.py`), xarray older than 2024.10 (`_bootstrap.py`)                            | `{"error": "<message>"}`                                                                                                                                    | 1         |
| argparse rejects a value (`--norm foo`, malformed `--engine-backend-kwargs`)                                        | nothing; the usage error is on stderr                                                                                                                       | 2         |

On the host, `parseScriptResult` (`src/python/PythonManager.ts`) reads it. Exit code 0: stdout is parsed as JSON, or its last non-empty line when a library printed something first; the panel then checks `result` or `error`. Other exit codes: an Error is thrown, with the JSON `error` string from stdout when there is one, else the last line of stderr. Timeouts and aborts become their own messages.

`serialization.to_json_best_effort` encodes the result with `allow_nan=False`: NaN and infinities become the strings `"nan"`, `"inf"`, `"-inf"`, numpy scalars and arrays become JSON numbers and lists, and any other object becomes its `str`. A result field therefore never makes the serialization fail, but a new field holding an object will reach the webview as text.

`fileSize` is `null` for a remote store (`number | null` in `src/types.ts`). The field-by-field description of both results is in [protocols.md](../agents/protocols.md).

## Opening a file

`OpenedData.open` (`opening.py`) opens the file and returns a DataTree, or a dict `{"/": Dataset}` for engines without groups, plus the engine used and an `OpenReport`. Callers wrap it in `contextlib.closing` so every file handle is closed.

The order of attempts in `open_datatree_with_fallback`:

1. No engine available for the format: `ImportError`, turned into the "Missing dependencies" or "Unsupported file format" error.
2. A remote store (`RemoteUrl`): `_open_remote`, the zarr engine only ([Remote stores](#remote-stores)).
3. NASA CDF (`.cdf`): `cdflib.xarray.cdf_to_xarray`, cdflib's own API. Its two keywords map to the decoding settings (`to_datetime=False` for `decodeTimes` off or raw mode, `fillval_to_nan=True` for `maskAndScale` on).
4. Every other engine in the order of `get_available_engines` (for `.nc`: the `netcdfEngineOrder` setting, default `netcdf4`, `h5netcdf`, `scipy`). The first engine that opens the file wins; the failures before it are kept in `OpenReport.failed_engines`. When every engine fails, the last exception is raised.

Engines with groups use `xr.open_datatree`. `scipy`, `cfgrib`, `rasterio`, `cdflib` and `kerchunk` (`ENGINES_WITHOUT_DATATREE`) use `xr.open_dataset`.

Some locations need preparation (`_open_location`):

- a zipped Zarr store goes through `zarr.storage.ZipStore(path, mode="r")` with `consolidated=False`, and `group=<prefix>` when the store is in a subfolder of the archive;
- Kerchunk JSON references are loaded and their relative target paths made absolute against the reference file's folder (the backend's working directory is not that folder).

**Time fallback.** When an open fails with a `ValueError` containing `unable to decode time units`, the same engine is retried once with `decode_times=False` and `decode_timedelta=False`. Masking and scaling still apply. The report lists the two decoders in `degraded_decoders` and the error in `fallback_reason`; the viewer shows the file as degraded. Raw mode never retries.

**Raw mode** ("Reopen raw" in the viewer, CLI `--raw`) turns every CF decoder off: `mask_and_scale`, `decode_times`, `decode_timedelta`, `concat_characters`, `decode_coords` all `False`, and `use_cftime` is not passed.

**Rasters.** rioxarray always decodes times as cftime objects. For standard calendars the backend converts 1-D cftime coordinates to `datetime64` after opening, unless `useCftime` is on or times are not decoded; a note in the report says so.

`OpenReport` is shown in the viewer under Troubleshooting > How this file was opened. It carries the engine, the function called, a Python snippet reproducing the call with each keyword commented with its source (`format_open_call`), the notes and the failed engines.

## Decoding settings and `backend_kwargs`

`decoding.resolve_open_kwargs` decides every keyword passed to xarray. Each keyword comes from one layer, and a later layer wins:

1. engine default: nothing is passed;
2. viewer default: `rasterio` gets `mask_and_scale=False` (rasters keep their integers and nodata stays an attribute), `cfgrib` gets `backend_kwargs={"indexpath": ""}` (no `.idx` file written next to the data);
3. user settings: `scientificDataViewer.decoding.maskAndScale`, `decodeTimes`, `decodeCoords`, `useCftime`, and `engineBackendKwargs`;
4. time fallback;
5. raw mode.

A decoder the engine's `open_dataset` does not take is not passed (xarray would raise `TypeError`), and the report gets a note. The accepted names come from `xr.backends.list_engines()[engine].open_dataset_parameters`. `kerchunk` forwards any keyword to `xr.open_zarr`, so it takes them all. rioxarray takes `decode_coords` but only with its own value, so the setting is never passed to it.

CF flag variables are a special case: their codes must be read without `_FillValue` masking. On the engines that take `mask_and_scale` per variable (`netcdf4`, `h5netcdf`, `scipy`, `zarr`), the plot reopens the file with `mask_and_scale={"<flag variable>": False}` and the other variables keep their decoding.

### The `engineBackendKwargs` allowlist

The setting `scientificDataViewer.engineBackendKwargs` passes extra `backend_kwargs` per engine. Only the keys in `USER_BACKEND_KWARGS_ALLOWED` are used:

| Engine     | Allowed keys                                                                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `netcdf4`  | `auto_complex`                                                                                                                                          |
| `h5netcdf` | `phony_dims`, `invalid_netcdf`, `decode_vlen_strings`                                                                                                   |
| `scipy`    | `mmap`                                                                                                                                                  |
| `zarr`     | `consolidated`, `zarr_format`, `use_zarr_fill_value_as_mask`                                                                                            |
| `cfgrib`   | `filter_by_keys`, `read_keys`, `ignore_keys`, `encode_cf`, `squeeze`, `time_dims`, `errors`, `extra_coords`, `coords_as_attributes`, `cache_geo_coords` |
| `rasterio` | `parse_coordinates`, `masked`, `default_name`                                                                                                           |

Any other key is ignored and named in a report note: a key outside the list, a key the installed engine does not take, or a key the viewer already sets for this file (`indexpath`, the ZIP store's `consolidated` and `group`).

Never add a key that writes files, reaches the network or takes credentials. Left out on purpose: `mode`, `clobber`, `persist` (writing), `storage_options`, `driver`, `open_kwargs` (network, credentials, arbitrary driver options), `lock`, `group`, `indexpath` (writes index files), `band_as_variable` (has its own setting `convertBandsToVariables`) and the decoders (their own settings). Opening a file in a viewer must stay a read-only, local action, whatever the settings say. The host is the first guard: the setting is machine-scoped and `getEngineBackendKwargs` (`src/common/config.ts`) reads the user value only, so a `.vscode/settings.json` in a cloned repository cannot set it. The allowlist is the second guard, the last one before xarray. The setting's description in `package.json` repeats the list; keep both in step.

## Format detection

`formats/detect.py`, `detect_file_format`, returns a `FileFormatInfo`: the extension used for the engine lookup, a display name, the available engines and the missing packages. It decides in this order:

1. A `RemoteUrl`: `remote_format_info()`, "Zarr (remote)" ([Remote stores](#remote-stores)).
2. A file named `*.zip`: the archive listing is searched for group metadata (`zarr.json`, `.zgroup`, `.zmetadata`); the shortest prefix is the store root. Found: format `.zarr`, display name `Zarr v3 (ZIP)` or `Zarr v2 (ZIP)`. Not found: format `.zip` with no engine, reported as "This ZIP archive is not a Zarr store".
3. A name ending in `.kerchunk.json` or `.ref.json`, or the CLI flag `--open-as-kerchunk` (the command "Open as Kerchunk / virtual Zarr"): a `.parquet` / `.parq` file is opened as Parquet references; a JSON file must hold a `refs` object with Zarr metadata, else the error says what is wrong. A plain `.json` is never opened as Kerchunk.
4. A directory with an unknown suffix that holds Zarr markers (`zarr.json`, `.zgroup`, `.zarray`, `.zmetadata`): `.zarr`.
5. Otherwise the file suffix, lowercased.

Zarr stores get their version in the label (`Zarr v2`, `Zarr v3`). After a successful open with `rasterio`, `refine_geotiff_display_name` turns `GeoTIFF` into `Cloud Optimized GeoTIFF (COG)` when GDAL reports a COG layout or a tiled file with overviews.

`SupportedExtensionType` (`types.py`) must match the file name patterns of the custom editors in `package.json`; `python/tests/test_supported_extensions.py` checks it.

## Environment checks

`environment/engines.py` maps each extension to its engines (`FORMAT_ENGINE_MAP`) and `environment/packages.py` checks the package behind each engine (`ENGINE_PACKAGES`: `netcdf4` → `netCDF4`, `rasterio` → `rioxarray`...). A package is usable when `importlib.util.find_spec` finds it and, for packages in `PACKAGE_MINIMUM_MAJOR_VERSIONS`, its major version is high enough. Today only `zarr` has one (3): xarray 2026.4 dropped zarr-python 2, and an importable zarr 2 would fail later with an obscure error. An engine can also need a newer xarray than the backend's floor: `ENGINE_MINIMUM_XARRAY` gives `zarr` xarray 2025.3, because older xarray versions fail to open any Zarr store with zarr-python 3 (`'NoneType' object has no attribute 'read_only'`). `xarray_requirement_of` then reports the engine as unavailable, with `xarray>=2025.3` among the missing packages. Missing packages are reported as pip requirements (`zarr>=3`), which end up in the "Install required packages: pip install ..." suggestion.

The check is per run and costs no import. The interpreter-level check (is xarray there at all) happens earlier, on the host: see [Python environments](python-environments.md).

## The info pipeline

`get_file_info` (`info/extract.py`):

1. Collect `xr.show_versions()` (attached to results and errors, shown in Troubleshooting).
2. Detect the format, open the file.
3. Build the text and HTML representations of the whole file.
4. Flatten the groups: one Dataset per group path, sorted by path unless `orderGroupsAlphabetically` is off. With `showInheritedCoordinates` on (default), child groups get the coordinates of their parents (`to_dataset(inherit="all_coords")`) and each inherited coordinate gets an `inherited_from` attribute naming the group that defines it.
5. For each group: attributes, xarray encoding (Zarr codecs described by name, not as bare dataclasses), dimensions, coordinates, data variables, datetime ranges (`min` / `max` as ISO strings, for `datetime64` and cftime values), text and HTML representations.

Each variable and coordinate carries its dtype, shape, dimensions, size in bytes and attributes. When its size is at most `smallVariableBytes` (default 1000, 0 turns it off) its values are loaded and formatted into `display_value`, cut at `smallValueDisplayMaxLen` characters (default 500). A variable with flag attributes also carries `flags`, the parsed spec (see [CF flag variables](#cf-flag-variables)).

Errors become a `FileInfoError`. An `ImportError` while opening is explained by `_open_import_error` (not-a-Zarr ZIP, not-Kerchunk JSON, unsupported extension, missing packages); any other exception gives its message with its own `suggestion` when it has one (`RemoteOpenError`), else "Check if the file is corrupted or in an unsupported format".

## The plotting pipeline

`create_plot` (`plotting/api.py`) runs these steps:

1. Detect the format; check that matplotlib is installed; set up matplotlib with the `Agg` backend and the style (`matplotlibStyle`; an unknown style falls back to `default` with a note).
2. Resolve a `seaborn:` colormap name before reading the file, so a missing seaborn or an unknown name fails fast (`colormaps.py`).
3. Open the file, take the group of the variable path, find the variable. A CF flag variable whose codes were changed by decoding is read again raw, on the engines that allow it.
4. Apply the dimension slices (`isel`) on the dimensions the variable has; slices on other dimensions are ignored with a note. For a remote store, refuse the plot here when its chunks pass the download budget (`download_budget_refusal`, see [Remote stores](#remote-stores)).
5. Hide the points flagged by the variable's `ancillary_variables` (`hide_flags`), then filter on the time range of the selected datetime variable.
6. Fail clearly when the selection is empty.
7. Turn a flag variable into an array of category indexes.
8. Resolve the layout: every role the user set (x, y, hue, row, col, col_wrap, size, aspect) is kept, the others are chosen from the dimensions left free (`layout.resolve_layout`).
9. Keep only the style options the plot kind accepts (`kwargs.py`), apply the log scale (`norm.py`), draw with xarray (`draw.py`), add coastlines and borders over a georeferenced map (`basemap.py`), save a PNG at 100 dpi with a title giving the variable and the creation date (`render.py`).

The result carries the PNG, the applied slices (`applied_isel_kwargs`, slices written `start:stop[:step]`), the kwargs of the xarray call as readable values (`applied_plot_kwargs`) and the resolved layout (`plot_layout`: plot kind, each role with its source `user` or `auto`, squeezed dimensions, notes). The webview shows the layout and notes in the line under the plot.

Expected user errors (unknown variable, bad slice, bad date, empty selection) are raised as `PlotInputError` and returned with their message. Anything else becomes `Error creating plot: <exception> (file_path=... variable_path=...)`.

[docs/PLOTTING.md](../PLOTTING.md) explains the layout decision, the style options, colormaps and the log scale in detail, from the webview controls to the xarray call.

## CF flag variables

Two modules split the work. `sdv_backend/flags.py` reads and checks the attributes (`read_flag_spec`): `flag_values` alone (exclusive codes), `flag_masks` alone (bits) or both (bit fields with several states). A spec with a problem (counts that differ, a value the variable's type cannot hold, a value outside its mask...) is not used: the variable is shown and plotted as plain numbers, with the problem as a note, never as an error. The checks run against the dtype stored in the file (`encoding["dtype"]`), because decoding turns an integer variable with a `_FillValue` into floats.

`plotting/flags.py` draws a valid spec by meaning: one color per class for `flag_values`, one panel (or one row of a block plot) per bit for `flag_masks`, bars instead of a histogram. Users can select meanings (`--flag-select`), fold bits into one map (`--flag-combine any|all|none`) and hide flagged points of another variable (`--hide-flags`). Colors come from the user's `cmap`, else the file's `flag_colors` (not CF, but used by some producers), else a qualitative palette.

The rules are in [docs/PLOTTING.md](../PLOTTING.md#cf-flag-variables-014) and the design in [docs/v0.14/CF_FLAGS_PROPOSAL.md](../v0.14/CF_FLAGS_PROPOSAL.md).

## Remote stores

`python/sdv_backend/remote.py` opens Zarr stores by URL (0.15.0). The measurements behind each choice are in [docs/design/REMOTE_ZARR.md](../design/REMOTE_ZARR.md) (§ 3, § 7, § 10.2 to § 10.5).

### Location

`cli.parse_location` makes the positional argument a `RemoteUrl` when its scheme is in `REMOTE_SCHEMES` (`https`, `http`, `s3`, `gs`, `gcs`; `is_remote_url`), else a `Path`. A Windows drive letter is not in the list, so a Windows path stays a path. `RemoteUrl` is a frozen dataclass: the URL, the download budget in bytes (plots only: `--max-download-mb` times 10^6) and the `Credentials` that `credentials_for` read. Its `suffix` is `.zarr`, so code that reads a path's suffix works unchanged, and its `repr` is the URL's, so an error message shows the URL, never the credentials. `store_root_url` removes a trailing `/` or a metadata document name (`…/x.zarr/zarr.json` opens `…/x.zarr`), as `resolve_store_path` does for local files.

`detect_file_format` returns `remote_format_info()`: format `.zarr`, display name "Zarr (remote)", and as missing packages those of the zarr engine plus `fsspec` and `aiohttp` (`REMOTE_PACKAGES`). With one missing, no engine is available and the info error is "Missing dependencies for Zarr (remote) files: fsspec, aiohttp".

### The store

`opening._open_remote` builds the store with `remote_open_location`, then calls `_open_with_engine` with engine `zarr` and that store (argument `prepared`). Decoding settings, the time fallback, raw mode and `OpenReport` work as for a local store; there is no other engine to fall back on. `remote_open_location` returns:

- **Without S3 keys**: `zarr.storage.FsspecStore.from_url(url, read_only=True, ...)` on the HTTPS form of the URL (`public_https_url`). `s3://bucket/key` becomes `https://s3.<region>.amazonaws.com/bucket/key`, path style (bucket names with dots break the virtual-host TLS certificate), with the region from the `x-amz-bucket-region` header of one anonymous `HEAD` (`s3_bucket_region`, `us-east-1` when it fails: AWS answered HTTP 500 to chunk reads of a us-west-2 bucket through the global endpoint). `gs://bucket/key` and `gcs://` become `https://storage.googleapis.com/bucket/key`; `https://` and `http://` stay as they are. The storage options set `client_kwargs={"trust_env": True}` (aiohttp then reads `HTTPS_PROXY` / `NO_PROXY`), the header `User-Agent: scientific-data-viewer` plus the `Authorization` of saved credentials (`_authorization`), and `params`, the Planetary Computer token.
- **With S3 keys**: `_s3_store`, an obstore `S3Store` in a read-only `zarr.storage.ObjectStore`, path style. `s3://bucket/key` goes to AWS (`https://s3.<region>.amazonaws.com`; region from the credentials, else the bucket's); `https://host/bucket/key` to an S3-compatible service at that address (region from the credentials, else `us-east-1`; `allow_http` for an `http://` endpoint). Without obstore, or with zarr-python before 3.0.7 (no `zarr.storage.ObjectStore`), the error says which package to install.
- the extra keyword `create_default_indexes=False` when `xr.open_datatree` takes it (xarray 2025.7.1 and later, found with `inspect.signature`: `_NO_DEFAULT_INDEXES`). Without it, xarray reads every 1-D coordinate to build indexes: AWS MUR SST took 31 s and 1,297 requests, 0.8 s and 6 without. Nothing in the viewer selects by label. The report lists it with the source "viewer (remote store)".
- the location text of the report: `'<url>'  # remote store (fsspec HTTP)`, with `, credentials of <target>`, `, Planetary Computer token` or `obstore S3, credentials of <target>`. Never a secret.

Both stores are wrapped by `_remote_store` in a `zarr.storage.WrapperStore` subclass, the one place every remote read goes through:

- A 403 on any key reads as "absent" and is recorded in `forbidden`. S3-compatible stores without public listing answer 403, not 404, for a key that does not exist (zarr probes `zarr.json` before `.zmetadata`), and Copernicus Marine answers 403 for a chunk never written over land. A store is reported private only when no metadata document answered (`found` is empty).
- Data bytes (every key that is not a metadata document of `METADATA_KEYS`) are counted; past the budget the read stops with `DownloadBudgetExceeded`.

After opening, `check_remote_tree` refuses an empty tree: over HTTP the viewer sees only what the consolidated metadata lists, and xarray opens a store without it as an empty tree, without an error.

The info pipeline then runs as for a local store, with two differences: `fileSize` is `None`, and the min / max of datetime variables are not computed (27 s for the time axis of MUR SST, and the viewer does not show them).

### Download budget and cheaper plots

- `estimate_bytes(var, isel)`: per dimension, the number of chunks the selection touches times the chunk length, times the item size of the stored dtype (`encoding["dtype"]`, not the decoded one: `scale_factor` turns `uint16` into `float64`, which overestimated EOPF 4 times in the first prototype). An upper bound: compression and chunks never written make the download smaller. `None` without a chunk grid.
- In `create_plot`, after the dimension slices, `download_budget_refusal` raises a `PlotInputError` before any read when the estimate passes the budget. The message gives the size, the budget and the chunk shape, then the cheaper plots, or says that one chunk alone is above the budget (MUR SST, CMIP6), so no slice can help.
- `_cheaper_plots` tries, in this order: one map of the last two free dimensions (the others at their first selected index); one series along each other free dimension, and along a dimension set to one index whose chunks are longer than one value (GFS: 105 forecast steps per chunk), the map at its centre; the largest window of whole chunks centred in the selection, close to a square (`_window`); the same variable in the sibling groups (`same_variable_elsewhere`: the resolutions of an EOPF product, the levels of a GeoZarr `multiscales` pyramid), largest first. Each is estimated again and listed only if it fits, in the syntax of the Dimension slices fields.
- The read backstop of `_remote_store` covers what the estimate does not (coordinates read at open).
- The webview computes the same estimate before the click, in TypeScript (`plotEstimate` in `src/panel/webview/plotSettings.ts`, see [webview](webview.md#what-a-plot-reads-remote-stores)). Change both together.

### Planetary Computer

Microsoft Planetary Computer keeps its data in Azure Blob Storage accounts that refuse anonymous reads (HTTP 409), and gives anyone a read token for one account and container. `planetary_computer_params(https_url)` asks for one only when the host ends in `.blob.core.windows.net` (`_azure_container`) and an anonymous `HEAD` answers 401, 403 or 409 (`_status`), so a public Azure store never reaches Microsoft. It requests `https://planetarycomputer.microsoft.com/api/sas/v1/token/<account>/<container>` and returns the token as query parameters, which become the `params` of that store's fsspec file system and of no other. A container the endpoint does not know (404) gets `{}`, and the open fails with the usual refusal. A store opened with saved credentials never asks.

### Credentials

`credentials_for(url)` reads the environment variable `SDV_REMOTE_CREDENTIALS` (`CREDENTIALS_ENV`), set by the extension from its secret storage: the JSON of one set, with `target`, `kind` (`token`, `basic` or `s3`), `secret`, and optional `user` and `region`. It returns `None`, with a warning that names the target and never the secret, when the JSON is malformed, the kind unknown, or the target differs from `credential_target(url)`: the extension already sends only the store's own set, and the backend checks again. `cli._run` puts the result in the `RemoteUrl`.

- A token or a user and password becomes the `Authorization` header of the fsspec file system (`_authorization`). aiohttp drops it when the store redirects to another host (`test_a_token_is_not_sent_to_the_host_a_store_redirects_to`).
- S3 keys sign the requests through `_s3_store`.
- `Credentials.secret` is `field(repr=False)`. The report says whose credentials were used, never their value.
- `credentials_for` reads the variable once and removes it from the environment, and ignores a token or a password for `http://` to another machine (`cleartext_allowed`).
- A failed chunk read becomes a `RemoteReadError` (status and URL) in `RemoteStore.get`: aiohttp's `ClientResponseError` holds the request headers, `Authorization` included, in its repr. As a backstop, `keep_secret` registers the secret (and the Planetary Computer `sig`) and `redact` (`_bootstrap.py`) replaces it in every log line and in the error JSON of the CLI.
- `NETRC` is set to `os.devnull` before the fsspec store is built: `trust_env` (for `HTTPS_PROXY`) would also make aiohttp send the passwords of `~/.netrc`, redirects included.

### Errors

`_open_remote` passes a failed open to `explain_remote_open_error`, which returns a `RemoteOpenError` (message and `suggestion`); `_file_info_error` keeps that suggestion instead of the generic one. The host named is the server that answered, the URL the one the user gave.

| Failure                                                                                                                                                                                | Message and advice                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| HTTP 401, 403 or 409 (`_http_status`: aiohttp's `status`, or obstore's `PermissionDeniedError` / `UnauthenticatedError` by class name), or no metadata document found and some refused | Without credentials: "_host_ refused anonymous access (HTTP _n_)", and how to save credentials for the target (the error page then shows **Add credentials**). With credentials: "_host_ refused the credentials saved for _target_", and how to replace or remove them. |
| No group at the URL (`FileNotFoundError`, zarr's `NodeNotFoundError`)                                                                                                                  | "No Zarr store at _url_: no zarr.json, .zmetadata or .zgroup there."; check that the URL points to the root of the store or to a group.                                                                                                                                  |
| Another HTTP status                                                                                                                                                                    | "_host_ answered HTTP _n_"; try again later.                                                                                                                                                                                                                             |
| Connection error or timeout                                                                                                                                                            | "Cannot reach _host_"; check the network, and behind a proxy set `HTTPS_PROXY` in the environment VS Code starts from.                                                                                                                                                   |
| Empty tree (`check_remote_tree`)                                                                                                                                                       | "The store at _url_ shows no variable and no group."; ask the provider to consolidate the metadata.                                                                                                                                                                      |

A plot of a remote store reports its own failures as usual: the budget refusal as a `PlotInputError` message, the read backstop as `Error creating plot: DownloadBudgetExceeded: ...`.

## Compatibility rules

The backend runs in the user's interpreter when the interpreter comes from the Python extension or from `overridePythonInterpreter`, not only in the extension's own Python 3.13 environment. So it must run on **Python 3.10 or newer with xarray 2024.10 or newer** (`xr.DataTree` appeared in xarray 2024.10).

| Rule                                                         | Where it is enforced                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Python ≥ 3.10                                                | `python/get_data_info.py` checks `sys.version_info` before importing the package; `check_package_availability.py` has `MIN_PYTHON = (3, 10)` and `from __future__ import annotations`, so even Python 3.8 can load it and report the version.                                        |
| No syntax or standard library newer than 3.10                | ruff `target-version = "py310"` in the root `pyproject.toml`: its pyupgrade rules never rewrite code into newer syntax. Code review does the rest.                                                                                                                                   |
| xarray ≥ 2024.10                                             | `MIN_XARRAY_VERSION = (2024, 10)` in `_bootstrap.py`: an older xarray gets a JSON error with the upgrade command instead of an `AttributeError`.                                                                                                                                     |
| zarr ≥ 3                                                     | `PACKAGE_MINIMUM_MAJOR_VERSIONS` in `environment/packages.py`.                                                                                                                                                                                                                       |
| Zarr: Python ≥ 3.11, zarr-python 3, xarray ≥ 2025.3 (0.15.0) | `PACKAGE_MINIMUM_MAJOR_VERSIONS` and `ENGINE_MINIMUM_XARRAY` in `environment/packages.py`: below them the zarr engine is reported missing, with the requirement to install. zarr-python 3.0.8 and later need Python 3.11 (3.0.0 to 3.0.7 are yanked). Local and remote stores alike. |
| Remote stores                                                | `fsspec` and `aiohttp` (`REMOTE_PACKAGES`), checked by `remote_format_info`; S3 keys also need `obstore` and zarr-python 3.0.7+ (`zarr.storage.ObjectStore`), checked in `_s3_store`.                                                                                                |
| `xarray>=2026.4.0`                                           | Only in `ALL_REQUIREMENTS`, the extension's own environment. Never assumed by the code.                                                                                                                                                                                              |

Features of newer xarray versions are gated where they are used: `col_wrap="auto"` needs xarray 2026.04 (`xarray_supports_col_wrap_auto`, a note otherwise), `CFTimeIndex.to_datetimeindex(time_unit="ns")` falls back to the call without `time_unit` before xarray 2025.01, and remote stores open without default indexes only from xarray 2025.7.1 (`_NO_DEFAULT_INDEXES`). The remote tests also pass on Python 3.11 with xarray 2025.3.1 and 2025.6.1 and zarr 3.0.8 (command in [testing](testing.md#remote-stores)).

The development environment is newer: Python 3.13 (`.venv`) and the pinned `requirements-dev.txt` (xarray 2026.7.0). `python/pyproject.toml` declares `requires-python = ">=3.13"`; the extension never installs that package, the file serves the pytest configuration (`python/tests`, `pythonpath = ["."]`), and the 3.10 rule above is the one that counts.

## Adding code without breaking these rules

- Keep imports downward. A new module goes in the package of its layer; shared helpers that depend on nothing go next to `flags.py` or `results.py`. After adding, moving or renaming a module, run `.venv/bin/python scripts/architecture/generate.py --check`.
- Write Python 3.10: no `tomllib`, `ExceptionGroup`, `typing.Self`, `StrEnum` or `except*`. Do not count on ruff to find them all.
- Gate any xarray feature newer than 2024.10 on the installed version, and leave a note in the layout or the report when it is not available.
- Import optional and heavy packages inside the function that needs them (matplotlib, seaborn, cdflib, rasterio, `zarr.storage`).
- Never print to stdout. Log with `logger` from `_bootstrap`.
- Return expected failures as data: a `PlotInputError` with a message the user can act on, a note in `PlotLayout.notes` or `OpenReport.notes`. Reserve exceptions for the unexpected.
- New result fields must be JSON-friendly (numbers, strings, lists, dicts) and also added to the TypeScript types in `src/types.ts`.
- A new CLI flag needs the host side too (`DataProcessor.ts`), and a golden case. Step-by-step: [recipes](recipes.md).
- Never widen `USER_BACKEND_KWARGS_ALLOWED` to a key that writes, reaches the network or takes credentials.
- Keep secrets out of every output: credentials come only from `SDV_REMOTE_CREDENTIALS`, never from a CLI flag; never put one in a message, a log line, a `repr` or `OpenReport`.

Checks to run (commands in [testing](testing.md)):

```bash
.venv/bin/python -m pytest python/tests
.venv/bin/python python/tools/golden_snapshots.py check
pre-commit run --files python/sdv_backend/<changed files>
```

`pytest` covers parsing, opening, decoding, layout, flags, remote stores and errors (448 tests collected from 32 files in 0.15.0, 37 of them in `python/tests/test_remote.py`). The golden snapshots compare the JSON of 84 CLI runs on the sample files with a recording made before the change (record first with `record`).
