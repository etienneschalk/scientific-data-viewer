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

Logs go to stderr through the logger of `_bootstrap.py` (format `%(asctime)s - %(levelname)s - %(message)s`). The host forwards each ` - LEVEL - message` line to its own Logger (`forwardPythonLogs` in `src/python/PythonManager.ts`). Stdout is reserved for the JSON line: a stray `print` breaks the contract.

![Backend pipelines](../architecture/svg/backend-pipelines.svg)

The diagram above (generated, see [docs/architecture](../architecture/README.md#12-backend-pipelines)) shows both pipelines from the command line to the JSON line.

## Package layout

| Module             | Role                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_bootstrap.py`    | Imported first by `sdv_backend/__init__.py`: logging to stderr, the xarray version gate (`MIN_XARRAY_VERSION`), xarray and numpy display options.                                  |
| `cli.py`           | argparse parser, `info` / `plot` dispatch, the last-resort JSON error.                                                                                                             |
| `results.py`       | Frozen dataclasses serialized to JSON: `FileInfoResult`, `FileInfoError`, `CreatePlotResult`, `CreatePlotError`, `OpenReport`, `VariableInfo`, `CoordinateInfo`, `FileFormatInfo`. |
| `serialization.py` | `to_json_best_effort`: numpy values and NaN / inf never make the JSON fail.                                                                                                        |
| `types.py`         | `SupportedExtensionType`, `EngineType`, `DictOfDatasets`, `ColWrap`.                                                                                                               |
| `decoding.py`      | Which decoders and `backend_kwargs` go to xarray, with their source; the `engineBackendKwargs` allowlist.                                                                          |
| `opening.py`       | `OpenedData`: engine fallback, `decode_times` fallback, raw mode, `OpenReport`.                                                                                                    |
| `formats/`         | `detect.py` (`detect_file_format`), `zarr.py` (stores without suffix, zipped stores, metadata files), `kerchunk.py`, `geotiff.py` (COG label).                                     |
| `environment/`     | `packages.py` (is a package importable and new enough), `engines.py` (engine list per extension, `netcdfEngineOrder`).                                                             |
| `flags.py`         | CF flag attributes (`flag_values`, `flag_masks`, `flag_meanings`): parsing and checks, used by info and plot.                                                                      |
| `info/`            | `extract.py` (`get_file_info`), `variables.py`, `datatree.py`, `encoding.py`, `display.py`, `options.py` (`InfoOptions`).                                                          |
| `plotting/`        | `api.py` (`create_plot`), `options.py` (`PlotOptions`), `selection.py`, `layout.py`, `kwargs.py`, `norm.py`, `colormaps.py`, `flags.py`, `draw.py`, `render.py`, `style.py`.       |

The complete file list is in [codebase-map.md](../agents/codebase-map.md).

## The dependency rule

Imports flow one way: `cli → info / plotting → opening → formats → environment`. A module may skip a level downward (`plotting/api.py` imports `formats.detect` and `environment.packages` directly), never import upward.

Six modules sit outside the chain and can be imported from anywhere: `_bootstrap`, `types`, `results`, `serialization`, `decoding` (imports only `results`) and `flags` (imports only numpy).

Checked against the import statements of 0.14.1: no module imports a layer above its own. There is one sideways edge between the two siblings: `plotting → info`. `plotting/api.py` and `plotting/selection.py` reuse `info.datatree.datatree_inherit_mode` and `info.variables.check_monotonicity`. The generated diagram shows it too:

![Python backend packages](../architecture/svg/backend-packages.svg)

`cli → formats` is `resolve_store_path`: a Zarr metadata file (`zarr.json`, `.zgroup`...) given as the path opens the store that contains it.

matplotlib is imported lazily, inside the functions of `plotting/` that draw. Info mode never imports it, nor seaborn, cdflib or rasterio unless the file needs them.

## From the command line to options objects

`cli.build_parser` defines every flag. `cli.parse_cli_args` first joins each option that takes a value with the token after it (`--vmin -1e-7` becomes `--vmin=-1e-7`): argparse would take `-1e-7` or `-x` for another option, and JavaScript writes small numbers in exponent notation.

The parsed namespace becomes frozen dataclasses with one field per flag:

| Dataclass                             | Built by                | Read by                                 |
| ------------------------------------- | ----------------------- | --------------------------------------- |
| `InfoOptions` (`info/options.py`)     | `cli._info_options`     | `get_file_info`                         |
| `PlotOptions` (`plotting/options.py`) | `cli._plot_options`     | `create_plot` and the modules it calls  |
| `DecodingOptions` (`decoding.py`)     | `cli._decoding_options` | `opening`, through both options objects |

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

The field-by-field description of both results is in [protocols.md](../agents/protocols.md).

## Opening a file

`OpenedData.open` (`opening.py`) opens the file and returns a DataTree, or a dict `{"/": Dataset}` for engines without groups, plus the engine used and an `OpenReport`. Callers wrap it in `contextlib.closing` so every file handle is closed.

The order of attempts in `open_datatree_with_fallback`:

1. No engine available for the format: `ImportError`, turned into the "Missing dependencies" or "Unsupported file format" error.
2. NASA CDF (`.cdf`): `cdflib.xarray.cdf_to_xarray`, cdflib's own API. Its two keywords map to the decoding settings (`to_datetime=False` for `decodeTimes` off or raw mode, `fillval_to_nan=True` for `maskAndScale` on).
3. Every other engine in the order of `get_available_engines` (for `.nc`: the `netcdfEngineOrder` setting, default `netcdf4`, `h5netcdf`, `scipy`). The first engine that opens the file wins; the failures before it are kept in `OpenReport.failed_engines`. When every engine fails, the last exception is raised.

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

1. A file named `*.zip`: the archive listing is searched for group metadata (`zarr.json`, `.zgroup`, `.zmetadata`); the shortest prefix is the store root. Found: format `.zarr`, display name `Zarr v3 (ZIP)` or `Zarr v2 (ZIP)`. Not found: format `.zip` with no engine, reported as "This ZIP archive is not a Zarr store".
2. A name ending in `.kerchunk.json` or `.ref.json`, or the CLI flag `--open-as-kerchunk` (the command "Open as Kerchunk / virtual Zarr"): a `.parquet` / `.parq` file is opened as Parquet references; a JSON file must hold a `refs` object with Zarr metadata, else the error says what is wrong. A plain `.json` is never opened as Kerchunk.
3. A directory with an unknown suffix that holds Zarr markers (`zarr.json`, `.zgroup`, `.zarray`, `.zmetadata`): `.zarr`.
4. Otherwise the file suffix, lowercased.

Zarr stores get their version in the label (`Zarr v2`, `Zarr v3`). After a successful open with `rasterio`, `refine_geotiff_display_name` turns `GeoTIFF` into `Cloud Optimized GeoTIFF (COG)` when GDAL reports a COG layout or a tiled file with overviews.

`SupportedExtensionType` (`types.py`) must match the file name patterns of the custom editors in `package.json`; `python/tests/test_supported_extensions.py` checks it.

## Environment checks

`environment/engines.py` maps each extension to its engines (`FORMAT_ENGINE_MAP`) and `environment/packages.py` checks the package behind each engine (`ENGINE_PACKAGES`: `netcdf4` → `netCDF4`, `rasterio` → `rioxarray`...). A package is usable when `importlib.util.find_spec` finds it and, for packages in `PACKAGE_MINIMUM_MAJOR_VERSIONS`, its major version is high enough. Today only `zarr` has one (3): xarray 2026.4 dropped zarr-python 2, and an importable zarr 2 would fail later with an obscure error. Missing packages are reported as pip requirements (`zarr>=3`), which end up in the "Install required packages: pip install ..." suggestion.

The check is per run and costs no import. The interpreter-level check (is xarray there at all) happens earlier, on the host: see [Python environments](python-environments.md).

## The info pipeline

`get_file_info` (`info/extract.py`):

1. Collect `xr.show_versions()` (attached to results and errors, shown in Troubleshooting).
2. Detect the format, open the file.
3. Build the text and HTML representations of the whole file.
4. Flatten the groups: one Dataset per group path, sorted by path unless `orderGroupsAlphabetically` is off. With `showInheritedCoordinates` on (default), child groups get the coordinates of their parents (`to_dataset(inherit="all_coords")`) and each inherited coordinate gets an `inherited_from` attribute naming the group that defines it.
5. For each group: attributes, xarray encoding (Zarr codecs described by name, not as bare dataclasses), dimensions, coordinates, data variables, datetime ranges (`min` / `max` as ISO strings, for `datetime64` and cftime values), text and HTML representations.

Each variable and coordinate carries its dtype, shape, dimensions, size in bytes and attributes. When its size is at most `smallVariableBytes` (default 1000, 0 turns it off) its values are loaded and formatted into `display_value`, cut at `smallValueDisplayMaxLen` characters (default 500). A variable with flag attributes also carries `flags`, the parsed spec (see [CF flag variables](#cf-flag-variables)).

Errors become a `FileInfoError`. An `ImportError` while opening is explained by `_open_import_error` (not-a-Zarr ZIP, not-Kerchunk JSON, unsupported extension, missing packages); any other exception gives its message with the suggestion "Check if the file is corrupted or in an unsupported format".

## The plotting pipeline

`create_plot` (`plotting/api.py`) runs these steps:

1. Detect the format; check that matplotlib is installed; set up matplotlib with the `Agg` backend and the style (`matplotlibStyle`; an unknown style falls back to `default` with a note).
2. Resolve a `seaborn:` colormap name before reading the file, so a missing seaborn or an unknown name fails fast (`colormaps.py`).
3. Open the file, take the group of the variable path, find the variable. A CF flag variable whose codes were changed by decoding is read again raw, on the engines that allow it.
4. Apply the dimension slices (`isel`) on the dimensions the variable has; slices on other dimensions are ignored with a note.
5. Hide the points flagged by the variable's `ancillary_variables` (`hide_flags`), then filter on the time range of the selected datetime variable.
6. Fail clearly when the selection is empty.
7. Turn a flag variable into an array of category indexes.
8. Resolve the layout: every role the user set (x, y, hue, row, col, col_wrap, size, aspect) is kept, the others are chosen from the dimensions left free (`layout.resolve_layout`).
9. Keep only the style options the plot kind accepts (`kwargs.py`), apply the log scale (`norm.py`), draw with xarray (`draw.py`), save a PNG at 100 dpi with a title giving the variable and the creation date (`render.py`).

The result carries the PNG, the applied slices (`applied_isel_kwargs`, slices written `start:stop[:step]`), the kwargs of the xarray call as readable values (`applied_plot_kwargs`) and the resolved layout (`plot_layout`: plot kind, each role with its source `user` or `auto`, squeezed dimensions, notes). The webview shows the layout and notes in the line under the plot.

Expected user errors (unknown variable, bad slice, bad date, empty selection) are raised as `PlotInputError` and returned with their message. Anything else becomes `Error creating plot: <exception> (file_path=... variable_path=...)`.

[docs/PLOTTING.md](../PLOTTING.md) explains the layout decision, the style options, colormaps and the log scale in detail, from the webview controls to the xarray call.

## CF flag variables

Two modules split the work. `sdv_backend/flags.py` reads and checks the attributes (`read_flag_spec`): `flag_values` alone (exclusive codes), `flag_masks` alone (bits) or both (bit fields with several states). A spec with a problem (counts that differ, a value the variable's type cannot hold, a value outside its mask...) is not used: the variable is shown and plotted as plain numbers, with the problem as a note, never as an error. The checks run against the dtype stored in the file (`encoding["dtype"]`), because decoding turns an integer variable with a `_FillValue` into floats.

`plotting/flags.py` draws a valid spec by meaning: one color per class for `flag_values`, one panel (or one row of a block plot) per bit for `flag_masks`, bars instead of a histogram. Users can select meanings (`--flag-select`), fold bits into one map (`--flag-combine any|all|none`) and hide flagged points of another variable (`--hide-flags`). Colors come from the user's `cmap`, else the file's `flag_colors` (not CF, but used by some producers), else a qualitative palette.

The rules are in [docs/PLOTTING.md](../PLOTTING.md#cf-flag-variables-014) and the design in [docs/v0.14/CF_FLAGS_PROPOSAL.md](../v0.14/CF_FLAGS_PROPOSAL.md).

## Compatibility rules

The backend runs in the user's interpreter when the interpreter comes from the Python extension or from `overridePythonInterpreter`, not only in the extension's own Python 3.13 environment. So it must run on **Python 3.10 or newer with xarray 2024.10 or newer** (`xr.DataTree` appeared in xarray 2024.10).

| Rule                                          | Where it is enforced                                                                                                                                                                                                                          |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Python ≥ 3.10                                 | `python/get_data_info.py` checks `sys.version_info` before importing the package; `check_package_availability.py` has `MIN_PYTHON = (3, 10)` and `from __future__ import annotations`, so even Python 3.8 can load it and report the version. |
| No syntax or standard library newer than 3.10 | ruff `target-version = "py310"` in the root `pyproject.toml`: its pyupgrade rules never rewrite code into newer syntax. Code review does the rest.                                                                                            |
| xarray ≥ 2024.10                              | `MIN_XARRAY_VERSION = (2024, 10)` in `_bootstrap.py`: an older xarray gets a JSON error with the upgrade command instead of an `AttributeError`.                                                                                              |
| zarr ≥ 3                                      | `PACKAGE_MINIMUM_MAJOR_VERSIONS` in `environment/packages.py`.                                                                                                                                                                                |
| `xarray>=2026.4.0`                            | Only in `ALL_REQUIREMENTS`, the extension's own environment. Never assumed by the code.                                                                                                                                                       |

Features of newer xarray versions are gated where they are used: `col_wrap="auto"` needs xarray 2026.04 (`xarray_supports_col_wrap_auto`, a note otherwise), and `CFTimeIndex.to_datetimeindex(time_unit="ns")` falls back to the call without `time_unit` before xarray 2025.01.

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

Checks to run (commands in [testing](testing.md)):

```bash
.venv/bin/python -m pytest python/tests
.venv/bin/python python/tools/golden_snapshots.py check
pre-commit run --files python/sdv_backend/<changed files>
```

`pytest` covers parsing, opening, decoding, layout, flags and errors (306 test functions in 31 files in 0.14.1). The golden snapshots compare the JSON of 84 CLI runs on the sample files with a recording made before the change (record first with `record`).
