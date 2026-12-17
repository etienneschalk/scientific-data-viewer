"""Command line interface (``info`` / ``plot`` modes); prints one JSON line."""

import argparse
import json
import sys
from dataclasses import asdict, replace
from pathlib import Path

from sdv_backend._bootstrap import logger, redact
from sdv_backend.decoding import (
    DecodingOptions,
    parse_decode_coords,
    parse_engine_backend_kwargs,
    parse_on_off,
)
from sdv_backend.flags import parse_flag_names
from sdv_backend.formats.zarr import resolve_store_path
from sdv_backend.info.display import (
    DEFAULT_SMALL_VALUE_DISPLAY_MAX_LEN,
    DEFAULT_SMALL_VARIABLE_BYTES,
)
from sdv_backend.info.extract import get_file_info
from sdv_backend.info.options import InfoOptions
from sdv_backend.plotting.api import create_plot
from sdv_backend.plotting.flags import FLAG_COMBINE_CHOICES
from sdv_backend.plotting.norm import NORM_CHOICES
from sdv_backend.plotting.options import (
    PlotOptions,
    parse_col_wrap,
    parse_facetgrid_figsize,
)
from sdv_backend.remote import RemoteUrl, credentials_for, is_remote_url
from sdv_backend.results import CreatePlotResult, FileInfoResult
from sdv_backend.serialization import to_json_best_effort


def main() -> int:
    """Main entry point: parse arguments, run info or plot mode, print one JSON line.

    Unexpected exceptions still produce a JSON line (``{"error": "<message>"}``,
    exit code 1) so the extension can show the message instead of a traceback.
    """
    args = parse_cli_args(sys.argv[1:])
    try:
        return _run(args)
    except Exception as exc:
        logger.exception(f"Unexpected error in {args.mode} mode")
        print(redact(to_json_best_effort({"error": f"{type(exc).__name__}: {exc}"})))
        return 1


def parse_cli_args(argv: list[str]) -> argparse.Namespace:
    """Parse ``argv``, reading the value after an option as a value even when it
    starts with ``-``.

    argparse takes ``--vmin -1e-7`` or ``--plot-x -x`` for an option without
    its value (only ``-5`` / ``-0.5`` look like negative numbers to it), and
    JavaScript writes small or huge numbers in exponent notation. Each value
    option is joined with the token after it (``--vmin=-1e-7``) before parsing.
    """
    parser = build_parser()
    takes_value = {
        option
        for action in parser._actions
        if isinstance(action, argparse._StoreAction) and action.option_strings
        for option in action.option_strings
    }
    joined: list[str] = []
    tokens = iter(argv)
    for token in tokens:
        if token in takes_value:
            value = next(tokens, None)
            joined.append(token if value is None else f"{token}={value}")
        else:
            joined.append(token)
    return parser.parse_args(joined)


def _run(args: argparse.Namespace) -> int:
    """Run the ``info`` or ``plot`` mode and print its JSON result."""
    if args.mode == "plot" and not args.variable_name:
        print(to_json_best_effort({"error": "Variable name is required for plot mode"}))
        return 1

    if isinstance(args.file_path, RemoteUrl):
        args.file_path = replace(
            args.file_path, credentials=credentials_for(args.file_path.url)
        )
        if args.mode == "plot" and args.max_download_mb is not None:
            args.file_path = replace(
                args.file_path, max_download_bytes=int(args.max_download_mb * 1e6)
            )
    else:
        # Opening a Zarr metadata file should open the store that contains it
        args.file_path = resolve_store_path(args.file_path)

    if args.mode == "info":
        result = get_file_info(args.file_path, _info_options(args))
        ok = isinstance(result, FileInfoResult)
    else:
        dimension_slices = None
        if args.dimension_slices and args.dimension_slices.strip():
            try:
                dimension_slices = json.loads(args.dimension_slices)
            except json.JSONDecodeError as e:
                print(
                    to_json_best_effort(
                        {"error": f"Invalid --dimension-slices JSON: {e}"}
                    )
                )
                return 1
        result = create_plot(
            args.file_path, args.variable_name, _plot_options(args, dimension_slices)
        )
        ok = isinstance(result, CreatePlotResult)

    logger.info(f"{args.mode} Result: {result}")
    text = to_json_best_effort({"result" if ok else "error": asdict(result)})
    # Results hold no secret (and a plot's image, which must stay as it is)
    print(text if ok else redact(text))
    return 0


def build_parser() -> argparse.ArgumentParser:
    """Argument parser for ``info`` and ``plot`` modes (see module docstring)."""
    parser = argparse.ArgumentParser(
        description="Get data file information and create plots from data file variables",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python get_data_info.py info sample_data.nc
  python get_data_info.py plot sample_data.nc temperature
  python get_data_info.py plot sample_data.nc temperature --style dark_background
  python get_data_info.py plot sample_data.nc temperature --style default
  python get_data_info.py plot sample_data.nc temperature --style seaborn
        """,
    )

    mode_choices = ["info", "plot"]

    parser.add_argument(
        "mode",
        choices=mode_choices,
        help="Mode: 'info' to get file information, 'plot' to create plots",
    )

    parser.add_argument(
        "file_path",
        type=parse_location,
        help="Path to the data file, or URL of a remote Zarr store (https, http, s3, gs)",
    )

    parser.add_argument(
        "variable_name",
        nargs="?",
        help="Variable name to plot (required for plot mode)",
    )

    parser.add_argument(
        "--style",
        default="",
        help="Matplotlib plot style. Any valid matplotlib style name (e.g., 'default', 'dark_background', 'seaborn', 'ggplot', etc.)",
    )

    parser.add_argument(
        "--convert-bands-to-variables",
        action="store_true",
        help="Convert bands of GeoTIFF rasters to variables for better readability",
    )

    parser.add_argument(
        "--datetime-variable",
        default=None,
        help="Name of datetime variable to use as x-axis",
    )

    parser.add_argument(
        "--start-datetime",
        default=None,
        help="Start datetime for filtering (ISO format string)",
    )

    parser.add_argument(
        "--end-datetime",
        default=None,
        help="End datetime for filtering (ISO format string)",
    )

    parser.add_argument(
        "--dimension-slices",
        default=None,
        help='JSON object of dimension name to index or slice string (e.g. {"time": "0:24:2", "rlat": "100:120", "rlon": 130}) for isel() before plotting (Issue #117)',
    )

    parser.add_argument(
        "--facet-row",
        default=None,
        help="Dimension name for faceted plot row (Issue #117)",
    )

    parser.add_argument(
        "--facet-col",
        default=None,
        help="Dimension name for faceted plot col (Issue #117)",
    )

    parser.add_argument(
        "--col-wrap",
        type=parse_col_wrap,
        default=None,
        help="xarray plot col_wrap: positive integer or 'auto' (xarray 2026.04+)",
    )

    parser.add_argument(
        "--plot-x",
        default=None,
        help="Dimension or coordinate for x-axis (xarray plot x=)",
    )

    parser.add_argument(
        "--plot-y",
        default=None,
        help="Dimension or coordinate for y-axis (xarray plot y=)",
    )

    parser.add_argument(
        "--plot-hue",
        default=None,
        help="Dimension or coordinate for hue (xarray plot hue=, e.g. multiple lines)",
    )

    parser.add_argument(
        "--xincrease",
        default=None,
        choices=("true", "false"),
        help="xarray plot xincrease (axes direction): 'true' or 'false'",
    )

    parser.add_argument(
        "--yincrease",
        default=None,
        choices=("true", "false"),
        help="xarray plot yincrease (axes direction): 'true' or 'false'",
    )

    parser.add_argument(
        "--aspect",
        type=float,
        default=None,
        help="xarray plot aspect (figure width = aspect * size in inches, float)",
    )

    parser.add_argument(
        "--size",
        type=float,
        default=None,
        help="xarray plot size (figure height in inches, float)",
    )

    parser.add_argument(
        "--bins",
        type=int,
        default=None,
        help="Number of bins for histogram-style plots (Issue #117; passed as plot kwarg)",
    )

    parser.add_argument(
        "--robust",
        action="store_true",
        help="xarray plot robust: use 2nd/98th percentiles for color limits (helps with outliers)",
    )

    parser.add_argument(
        "--cmap",
        type=str,
        default=None,
        help=(
            "Matplotlib colormap name (user must provide a valid existing cmap), or "
            "seaborn:<name> for a seaborn colormap or palette (needs seaborn), e.g. "
            "seaborn:rocket, seaborn:light:seagreen. See "
            "https://matplotlib.org/stable/users/explain/colors/colormaps.html and "
            "https://seaborn.pydata.org/tutorial/color_palettes.html"
        ),
    )

    parser.add_argument(
        "--norm",
        choices=NORM_CHOICES,
        default="linear",
        help=(
            "Scale of the values: log colors an image by log10(value) with a "
            "colorbar in data units, and makes the data axis of a line "
            "logarithmic; values <= 0 are not shown"
        ),
    )

    parser.add_argument(
        "--vmin",
        type=float,
        default=None,
        help="Lower bound for colormap scaling (colormap plots only; not histograms)",
    )
    parser.add_argument(
        "--vmax",
        type=float,
        default=None,
        help="Upper bound for colormap scaling (colormap plots only; not histograms)",
    )
    parser.add_argument(
        "--no-add-colorbar",
        action="store_true",
        help="Disable the colorbar on scalar-mappable plots (default is to show one)",
    )
    parser.add_argument(
        "--add-legend",
        action="store_true",
        help="Request a legend when xarray supports it (e.g. with hue); ignored for imshow without hue",
    )

    parser.add_argument(
        "--no-flags",
        action="store_true",
        help=(
            "Plot CF flag variables (flag_values / flag_meanings) as plain numbers "
            "instead of one color per meaning"
        ),
    )

    parser.add_argument(
        "--basemap",
        choices=("auto", "off"),
        default="auto",
        help=(
            "Coastlines and borders over a map whose axes are georeferenced "
            "(auto, the default), or none (off)"
        ),
    )

    parser.add_argument(
        "--flag-select",
        default=None,
        help=(
            "CF flag meanings to draw, separated by commas (case, '_' and spaces "
            "ignored): flag_values highlighted, bit flags drawn alone"
        ),
    )
    parser.add_argument(
        "--flag-combine",
        choices=FLAG_COMBINE_CHOICES,
        default=None,
        help=(
            "Fold the selected bit flags (all without --flag-select) into one map: "
            "any (OR), all (AND), none (where none is set)"
        ),
    )
    parser.add_argument(
        "--hide-flags",
        default=None,
        help=(
            "Hide the points where a flag variable named in the variable's "
            "ancillary_variables has one of these meanings set (commas)"
        ),
    )

    parser.add_argument(
        "--small-variable-bytes",
        type=int,
        default=DEFAULT_SMALL_VARIABLE_BYTES,
        help="Max size in bytes for variables/coordinates to load and display values (Issue #102). Set to 0 to disable.",
    )

    parser.add_argument(
        "--small-value-display-max-len",
        type=int,
        default=DEFAULT_SMALL_VALUE_DISPLAY_MAX_LEN,
        help="Max character length for displayed small variable/coordinate values (truncation).",
    )

    parser.add_argument(
        "--no-order-groups-alphabetically",
        action="store_true",
        help="Preserve DataTree group order from the file instead of sorting paths alphabetically (Issue #140)",
    )

    parser.add_argument(
        "--no-show-xarray-encoding-attributes",
        action="store_true",
        help="Omit the xarray encoding of groups, coordinates, and variables",
    )

    parser.add_argument(
        "--netcdf-engine-order",
        default=None,
        help=(
            "Comma-separated NetCDF engine try-order for .nc/.nc4/.netcdf "
            "(netcdf4,h5netcdf,scipy). Does not apply to NASA .cdf files."
        ),
    )

    parser.add_argument(
        "--no-show-inherited-coordinates",
        action="store_true",
        help=(
            "Do not merge parent DataTree coordinates onto child groups "
            "(xarray to_dataset inherit=False)"
        ),
    )

    parser.add_argument(
        "--open-as-kerchunk",
        action="store_true",
        help=(
            "Open the path as Kerchunk / virtual Zarr references (JSON or Parquet). "
            "Do not use for ordinary JSON."
        ),
    )

    parser.add_argument(
        "--facetgrid-figsize",
        type=parse_facetgrid_figsize,
        default=None,
        help=(
            "xarray facetgrid_figsize as WIDTH,HEIGHT in inches for faceted plots "
            "(xarray 2026.04+ set_options)"
        ),
    )
    _add_decoding_arguments(parser)

    parser.add_argument(
        "--max-download-mb",
        type=float,
        default=None,
        help=(
            "Plot mode, remote stores only: stop the plot once its data chunks "
            "pass this many MB (10^6 bytes)"
        ),
    )
    return parser


def parse_location(text: str) -> Path | RemoteUrl:
    """The data location: a URL with a remote scheme, else a local path."""
    return RemoteUrl(text) if is_remote_url(text) else Path(text)


def _engine_backend_kwargs_arg(text: str) -> dict:
    try:
        return parse_engine_backend_kwargs(text)
    except ValueError as exc:  # json.JSONDecodeError included
        raise argparse.ArgumentTypeError(
            f"invalid --engine-backend-kwargs: {exc}"
        ) from exc


def _add_decoding_arguments(parser: argparse.ArgumentParser) -> None:
    """Decoding flags; each omitted one leaves the choice to the engine."""
    on_off = ("on", "off")
    parser.add_argument(
        "--mask-and-scale",
        choices=on_off,
        default=None,
        help="xarray mask_and_scale (_FillValue masking, scale_factor / add_offset)",
    )
    parser.add_argument(
        "--decode-times",
        choices=on_off,
        default=None,
        help="xarray decode_times (off also turns decode_timedelta off)",
    )
    parser.add_argument(
        "--decode-coords",
        choices=("coordinates", "all", "off"),
        default=None,
        help="xarray decode_coords",
    )
    parser.add_argument(
        "--use-cftime",
        choices=on_off,
        default=None,
        help="xarray use_cftime (rasters: keep cftime objects)",
    )
    parser.add_argument(
        "--raw",
        action="store_true",
        help="Open without any CF decoding (every decoder off)",
    )
    parser.add_argument(
        "--engine-backend-kwargs",
        type=_engine_backend_kwargs_arg,
        default=None,
        help=(
            "JSON {engine: {key: value}} of extra backend_kwargs; keys outside the "
            "allowed list of each engine are ignored and reported"
        ),
    )


def _decoding_options(args: argparse.Namespace) -> DecodingOptions:
    return DecodingOptions(
        mask_and_scale=parse_on_off(args.mask_and_scale),
        decode_times=parse_on_off(args.decode_times),
        decode_coords=parse_decode_coords(args.decode_coords),
        use_cftime=parse_on_off(args.use_cftime),
        raw=args.raw,
        engine_backend_kwargs=args.engine_backend_kwargs or {},
    )


def _info_options(args: argparse.Namespace) -> InfoOptions:
    return InfoOptions(
        convert_bands_to_variables=args.convert_bands_to_variables,
        small_variable_bytes=args.small_variable_bytes,
        small_value_display_max_len=args.small_value_display_max_len,
        order_groups_alphabetically=not args.no_order_groups_alphabetically,
        show_xarray_encoding_attributes=not args.no_show_xarray_encoding_attributes,
        netcdf_engine_order=args.netcdf_engine_order,
        show_inherited_coordinates=not args.no_show_inherited_coordinates,
        open_as_kerchunk=args.open_as_kerchunk,
        decoding=_decoding_options(args),
    )


def _parse_bool_flag(value: str | None) -> bool | None:
    """'true'/'false' CLI strings -> bool; None when the flag is omitted."""
    return None if value is None else value == "true"


def _plot_options(
    args: argparse.Namespace, dimension_slices: dict[str, str | int] | None
) -> PlotOptions:
    return PlotOptions(
        style=args.style,
        convert_bands_to_variables=args.convert_bands_to_variables,
        datetime_variable_name=args.datetime_variable,
        start_datetime=args.start_datetime,
        end_datetime=args.end_datetime,
        dimension_slices=dimension_slices,
        facet_row=args.facet_row,
        facet_col=args.facet_col,
        col_wrap=args.col_wrap,
        plot_x=args.plot_x,
        plot_y=args.plot_y,
        plot_hue=args.plot_hue,
        xincrease=_parse_bool_flag(args.xincrease),
        yincrease=_parse_bool_flag(args.yincrease),
        aspect=args.aspect,
        size=args.size,
        robust=args.robust,
        cmap=args.cmap,
        bins=args.bins,
        vmin=args.vmin,
        vmax=args.vmax,
        norm=args.norm,
        add_colorbar=not args.no_add_colorbar,
        add_legend=args.add_legend,
        use_flags=not args.no_flags,
        flag_select=parse_flag_names(args.flag_select),
        flag_combine=args.flag_combine,
        hide_flags=parse_flag_names(args.hide_flags),
        basemap=args.basemap,
        netcdf_engine_order=args.netcdf_engine_order,
        show_inherited_coordinates=not args.no_show_inherited_coordinates,
        open_as_kerchunk=args.open_as_kerchunk,
        facetgrid_figsize=args.facetgrid_figsize,
        decoding=_decoding_options(args),
    )
