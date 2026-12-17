"""Parsing of user plot options (dimension slices, col_wrap, figsize)."""

import argparse
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Any, Literal

import xarray as xr

from sdv_backend.decoding import DecodingOptions
from sdv_backend.types import ColWrap


def _parse_dimension_slice_spec(spec: str | int) -> int | slice:
    """Parse a single dimension slice spec (Issue #117). Returns int or slice()."""
    if isinstance(spec, int):
        return spec
    s = str(spec).strip()
    if not s:
        raise ValueError("Empty slice spec")
    if ":" not in s:
        return int(s)
    parts = s.split(":")
    if len(parts) == 2:
        start_s, stop_s = parts
        start = int(start_s) if start_s else None
        stop = int(stop_s) if stop_s else None
        return slice(start, stop)
    if len(parts) == 3:
        start_s, stop_s, step_s = parts
        start = int(start_s) if start_s else None
        stop = int(stop_s) if stop_s else None
        step = int(step_s) if step_s else None
        return slice(start, stop, step)
    raise ValueError(f"Invalid slice spec: {s!r}")


def parse_dimension_slices(
    slices_dict: dict[str, Any] | None,
) -> dict[str, int | slice] | None:
    """Parse dimension_slices from JSON/CLI into isel-compatible dict (Issue #117)."""
    if not slices_dict:
        return None
    out: dict[str, int | slice] = {}
    for dim, spec in slices_dict.items():
        if spec is None or (isinstance(spec, str) and not spec.strip()):
            continue
        try:
            out[str(dim)] = _parse_dimension_slice_spec(spec)
        except (ValueError, TypeError) as e:
            raise ValueError(f"Invalid slice for dimension {dim!r}: {e}") from e
    return out if out else None


def parse_col_wrap(value: str) -> int | Literal["auto"]:
    """Parse ``--col-wrap``: a positive integer or the token ``auto``."""
    text = str(value).strip()
    if text.lower() == "auto":
        return "auto"
    try:
        parsed = int(text)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(
            "col_wrap must be a positive integer or 'auto'"
        ) from exc
    if parsed < 1:
        raise argparse.ArgumentTypeError("col_wrap must be >= 1")
    return parsed


def parse_facetgrid_figsize(value: str) -> tuple[float, float]:
    """Parse ``--facetgrid-figsize WIDTH,HEIGHT`` for xarray faceted plot panels."""
    parts = [part.strip() for part in value.split(",")]
    if len(parts) != 2:
        raise argparse.ArgumentTypeError(
            "facetgrid_figsize must be two comma-separated numbers (width,height)"
        )
    try:
        width, height = float(parts[0]), float(parts[1])
    except ValueError as exc:
        raise argparse.ArgumentTypeError(
            "facetgrid_figsize must be two numbers"
        ) from exc
    if width <= 0 or height <= 0:
        raise argparse.ArgumentTypeError("facetgrid_figsize values must be > 0")
    return (width, height)


def xarray_supports_col_wrap_auto() -> bool:
    """xarray 2026.04.0 added ``col_wrap='auto'`` for faceted plots."""
    parts = xr.__version__.split(".")
    try:
        year, month = int(parts[0]), int(parts[1])
    except (ValueError, IndexError):
        return False
    return (year, month) >= (2026, 4)


def col_wrap_is_set(col_wrap: ColWrap) -> bool:
    return col_wrap == "auto" or (isinstance(col_wrap, int) and col_wrap >= 1)


@dataclass(frozen=True)
class PlotOptions:
    """Everything the user can tune for one plot (one field per CLI flag).

    Other xarray ``DataArray.plot`` kwargs worth wiring later (see xarray plotting
    docs) include ``levels``, ``subplot_kws``, ``cbar_kwargs``, ``edgecolors``,
    ``linewidth``, ``marker``, ``linestyle``, and ``alpha``.

    Attributes
    ----------
    style : str
        Matplotlib style to use (e.g., 'default', 'dark_background'); empty: matplotlib's default
    vmin, vmax : float, optional
        Color scale limits (passed to colormap plots only; not histograms or plain
        line plots).
    cmap : str, optional
        Matplotlib colormap name, or ``seaborn:<name>`` (``plotting/colormaps.py``).
    norm : {"linear", "log"}
        ``log``: logarithmic color scale of an image, log data axis of a line;
        values ≤ 0 are not shown (``plotting/norm.py``).
    add_colorbar : bool
        Whether to draw a colorbar for scalar-mappable plots (default True).
        Ignored for histograms.
    use_flags : bool
        Draw a CF flag variable (``flag_values`` / ``flag_masks`` +
        ``flag_meanings``) by meaning: one color per class, labelled colorbar,
        one panel per bit flag (default True).
    flag_select : tuple of str
        Meanings to draw (names, case and ``_`` / space ignored); empty: all.
    flag_combine : {"any", "all", "none"}, optional
        Bits folded into one map (OR, AND, none set); None: one panel per flag.
    hide_flags : tuple of str
        Hide the points where a flag variable named in ``ancillary_variables``
        has one of these flags set.
    basemap : {"auto", "off"}
        ``auto``: coastlines and borders over a map whose axes are
        georeferenced (``plotting/basemap.py``); ``off``: none.
    add_legend : bool
        Whether to add a legend when xarray supports it (e.g. ``hue``). Omitted on
        generic ``DataArray.plot`` and ``plot.imshow`` when ``hue`` is not set, so
        kwargs are not forwarded to matplotlib artists that reject ``add_legend``
        (e.g. ``QuadMesh``). Default False.
    """

    style: str = ""

    # Opening the file
    convert_bands_to_variables: bool = False
    netcdf_engine_order: Sequence[str] | str | None = None
    show_inherited_coordinates: bool = True
    open_as_kerchunk: bool = False
    decoding: DecodingOptions = field(default_factory=DecodingOptions)

    # Data selection
    datetime_variable_name: str | None = None
    start_datetime: str | None = None
    end_datetime: str | None = None
    dimension_slices: dict[str, str | int] | None = None

    # Layout (xarray facets and axes): each one left empty is chosen by
    # layout.resolve_layout, which keeps the ones set
    facet_row: str | None = None
    facet_col: str | None = None
    col_wrap: ColWrap = None
    plot_x: str | None = None
    plot_y: str | None = None
    plot_hue: str | None = None
    facetgrid_figsize: tuple[float, float] | None = None

    # xarray plot kwargs (aspect / size: layout; the others: kwargs.py)
    xincrease: bool | None = None
    yincrease: bool | None = None
    aspect: int | float | None = None
    size: int | float | None = None
    robust: bool | None = None
    cmap: str | None = None
    bins: int | None = None
    vmin: int | float | None = None
    vmax: int | float | None = None
    norm: Literal["linear", "log"] = "linear"
    add_colorbar: bool = True
    add_legend: bool = False

    # CF flag variables (flag_values / flag_meanings) drawn by meaning; False:
    # plain numbers (plotting/flags.py)
    use_flags: bool = True
    flag_select: tuple[str, ...] = ()
    flag_combine: Literal["any", "all", "none"] | None = None
    hide_flags: tuple[str, ...] = ()

    # Coastlines and borders over maps (plotting/basemap.py)
    basemap: Literal["auto", "off"] = "auto"
