"""Basemap over map plots: coastlines and country borders (issue #151).

Natural Earth 1:50m lines (``basemap_lines.npz``, written by
``scripts/basemap_lines.py``) drawn with matplotlib on every map panel:
no cartopy, no download. On axes in degrees the lines are drawn as they
are (also shifted by 360° for longitudes 0 to 360); on a projected grid
they are reprojected with pyproj, which rioxarray brings.

How the plotted axes are georeferenced, first match:

1. declared in degrees: the CF ``units`` (``degrees_east`` /
   ``degrees_north``) or ``standard_name`` (``longitude`` / ``latitude``)
   of the two coordinates;
2. a declared CRS: the CF ``grid_mapping`` of the variable (GeoTIFF read by
   rioxarray: ``spatial_ref``), else ``proj:wkt2`` / ``proj:code`` /
   ``proj:epsg`` of its group or a parent group, also under
   ``stac_discovery.properties`` (EOPF products). A CRS in degrees for axes
   in metres, or the reverse, is skipped (the root of an EOPF v3 product
   says EPSG:4326 above bands in UTM metres);
3. guessed from the coordinate names (lon / lat...) and their values: drawn,
   reported as ``lon/lat (guessed)``.

``basemap="off"`` draws nothing. A plot that is not a map reports nothing.
"""

from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from functools import cache
from pathlib import Path, PurePosixPath
from typing import Any

import numpy as np
import xarray as xr

from sdv_backend._bootstrap import logger
from sdv_backend.opening import OpenedData
from sdv_backend.plotting.layout import PlotLayout

LINES_FILE = Path(__file__).with_name("basemap_lines.npz")

DEGREES_EAST = {"degrees_east", "degree_east", "degrees_e", "degree_e", "degreese"}
DEGREES_NORTH = {"degrees_north", "degree_north", "degrees_n", "degree_n"}
LON_NAMES = {"lon", "long", "longitude", "nav_lon"}
LAT_NAMES = {"lat", "latitude", "nav_lat"}
METRES = {"m", "metre", "meter", "metres", "meters"}
CRS_KEYS = ("proj:wkt2", "proj:code", "proj:epsg")

# (layer, colour, line width, dashes): drawn over the data, with a light halo
STYLES = (
    ("coastline", "0.1", 0.8, None),
    ("borders", "0.1", 0.5, (0, (4, 2))),
)


@dataclass(frozen=True)
class Georeference:
    """How to bring lon / lat points onto the plotted axes."""

    label: str
    # pyproj CRS of the axes; None: the axes are longitude / latitude
    crs: Any = None
    # The x axis holds latitude / northing
    swapped: bool = False
    # Axis units per CRS unit (axes in km for a CRS in metres: 0.001)
    scale: float = 1.0
    guessed: bool = False


def draw_basemap(
    layout: PlotLayout,
    var: xr.DataArray,
    group: xr.Dataset,
    group_attrs: list[Mapping[str, Any]],
    choice: str | None,
) -> None:
    """Draw the basemap on the map panels of the current figure, if any.

    ``group_attrs``: attributes of the variable's group, then of its parents.
    Reports what was drawn in ``layout`` (role ``basemap``, notes).
    """
    names = (layout.value("x"), layout.value("y"))
    if layout.kind != "image" or None in names:
        return
    if choice == "off":
        layout.set("basemap", "off", "user")
        return
    if not all(name in var.coords for name in names):
        return
    x, y = (var.coords[name] for name in names)
    try:
        geo = georeference(var, x, y, group, group_attrs)
    except ImportError:
        layout.notes.append("basemap: not drawn, the CRS needs the pyproj package")
        return
    if geo is None:
        return
    import matplotlib.pyplot as plt

    axes = [
        ax
        for ax in plt.gcf().axes
        if ax.get_visible() and ax.get_label() != "<colorbar>"
    ]
    for layer, colour, width, dashes in STYLES:
        lines = _on_axes(geo, layer)
        for ax in axes:
            _draw_lines(ax, _clipped(lines, ax), colour, width, dashes)
    layout.set(
        "basemap", f"{geo.label} (guessed)" if geo.guessed else geo.label, "auto"
    )


def group_attrs_chain(
    opened: OpenedData, group_name: PurePosixPath | str
) -> list[Mapping[str, Any]]:
    """Attributes of a group, then of each parent up to the root."""
    if opened.is_tree:
        node = opened.tree[str(group_name)]
        return [node.attrs, *(parent.attrs for parent in node.parents)]
    path = PurePosixPath(str(group_name))
    return [
        opened.datasets[str(p)].attrs
        for p in (path, *path.parents)
        if str(p) in opened.datasets
    ]


def georeference(
    var: xr.DataArray,
    x: xr.DataArray,
    y: xr.DataArray,
    group: xr.Dataset,
    group_attrs: list[Mapping[str, Any]],
) -> Georeference | None:
    """How the axes ``x`` / ``y`` of ``var`` are georeferenced (module doc)."""
    if _declared(x, "east") and _declared(y, "north"):
        return Georeference("lon/lat")
    if _declared(x, "north") and _declared(y, "east"):
        return Georeference("lat/lon", swapped=True)
    unit = _axis_unit(x)
    for crs in _declared_crs(var, group, group_attrs):
        degrees = crs.is_geographic
        if (degrees and unit in ("m", "km")) or (not degrees and unit == "degree"):
            continue
        swapped = _is_northing(x)
        label = _crs_label(crs)
        if degrees and not crs.is_derived:
            return Georeference(label, swapped=swapped)
        return Georeference(
            label, crs, swapped=swapped, scale=0.001 if unit == "km" else 1.0
        )
    if _named(x, LON_NAMES, -180, 360) and _named(y, LAT_NAMES, -90, 90):
        return Georeference("lon/lat", guessed=True)
    if _named(x, LAT_NAMES, -90, 90) and _named(y, LON_NAMES, -180, 360):
        return Georeference("lat/lon", swapped=True, guessed=True)
    return None


def _declared(coord: xr.DataArray, direction: str) -> bool:
    units = str(coord.attrs.get("units", "")).lower()
    standard_name = coord.attrs.get("standard_name")
    if direction == "east":
        return units in DEGREES_EAST or standard_name == "longitude"
    return units in DEGREES_NORTH or standard_name == "latitude"


def _axis_unit(coord: xr.DataArray) -> str | None:
    units = str(coord.attrs.get("units", "")).lower()
    if units in METRES:
        return "m"
    if units == "km":
        return "km"
    if units.startswith("degree"):
        return "degree"
    return None


def _is_northing(coord: xr.DataArray) -> bool:
    name = str(coord.name).lower()
    return (
        coord.attrs.get("standard_name") == "projection_y_coordinate"
        or coord.attrs.get("axis") == "Y"
        or name in ("y", "northing", "rlat", *LAT_NAMES)
    )


def _named(coord: xr.DataArray, names: set[str], low: float, high: float) -> bool:
    """A numeric coordinate with one of ``names``, its values within range."""
    if str(coord.name).lower() not in names or coord.dtype.kind not in "iuf":
        return False
    return low <= float(coord.min()) and float(coord.max()) <= high


def _declared_crs(
    var: xr.DataArray, group: xr.Dataset, group_attrs: list[Mapping[str, Any]]
) -> Iterator[Any]:
    """The CRS declared for ``var``, nearest first (module doc, step 2).

    pyproj is imported only when a CRS is declared.
    """
    candidates: list[tuple[str, Any]] = []
    grid_mapping = var.attrs.get("grid_mapping") or var.encoding.get("grid_mapping")
    if isinstance(grid_mapping, str) and grid_mapping.strip():
        name = grid_mapping.split(":")[0].split()[0]
        source = var.coords.get(name)
        if source is None and name in group.variables:
            source = group[name]
        if source is not None:
            candidates.append(("cf", dict(source.attrs)))
    for attrs in group_attrs:
        stac = attrs.get("stac_discovery")
        properties = stac.get("properties") if isinstance(stac, Mapping) else None
        for container in (properties, attrs):
            if isinstance(container, Mapping):
                candidates.extend(
                    ("text", container[key]) for key in CRS_KEYS if key in container
                )
    if not candidates:
        return
    from pyproj import CRS
    from pyproj.exceptions import CRSError

    for kind, value in candidates:
        try:
            yield CRS.from_cf(value) if kind == "cf" else CRS.from_user_input(value)
        except (CRSError, TypeError, ValueError) as exc:
            logger.info("basemap: CRS not read (%r)", exc)


def _crs_label(crs: Any) -> str:
    """``EPSG:32632``, else the projection method (a CF grid mapping)."""
    authority = crs.to_authority()
    if authority:
        return ":".join(authority)
    operation = crs.coordinate_operation
    return operation.method_name if operation is not None else crs.name


@cache
def _lonlat_lines(layer: str) -> list[np.ndarray]:
    """Lines of one layer, in degrees (x = longitude, y = latitude)."""
    with np.load(LINES_FILE) as data:
        lengths = data[f"{layer}_lengths"]
        steps = data[f"{layer}_points"].astype(np.float64)
    return [
        np.cumsum(part, axis=0) / 100
        for part in np.split(steps, np.cumsum(lengths)[:-1])
    ]


def _on_axes(geo: Georeference, layer: str) -> list[np.ndarray]:
    """Lines of ``layer`` in the units of the plotted axes."""
    lines = _lonlat_lines(layer)
    if geo.crs is None:
        out = [line + np.array([shift, 0]) for shift in (0, 360) for line in lines]
    else:
        from pyproj import Transformer

        transform = Transformer.from_crs("EPSG:4326", geo.crs, always_xy=True)
        out = [
            np.column_stack(transform.transform(line[:, 0], line[:, 1])) * geo.scale
            for line in lines
        ]
    return [line[:, ::-1] for line in out] if geo.swapped else out


def _clipped(lines: list[np.ndarray], ax: Any) -> list[np.ndarray]:
    """The parts of ``lines`` near the axes box (out-of-domain points dropped).

    Keeps the point before and after each run inside the box (twice its size),
    so a line reaches the border of the plot.
    """
    (x0, x1), (y0, y1) = sorted(ax.get_xlim()), sorted(ax.get_ylim())
    dx, dy = (x1 - x0) / 2, (y1 - y0) / 2
    parts = []
    for line in lines:
        finite = np.isfinite(line).all(axis=1)
        inside = finite & (
            (line[:, 0] >= x0 - dx)
            & (line[:, 0] <= x1 + dx)
            & (line[:, 1] >= y0 - dy)
            & (line[:, 1] <= y1 + dy)
        )
        if not inside.any():
            continue
        keep = inside | np.r_[inside[1:], False] | np.r_[False, inside[:-1]]
        keep &= finite
        edges = np.flatnonzero(np.diff(np.r_[0, keep.astype(np.int8), 0]))
        parts.extend(
            line[start:stop]
            for start, stop in zip(edges[::2], edges[1::2], strict=True)
            if stop - start >= 2
        )
    return parts


def _draw_lines(
    ax: Any, lines: list[np.ndarray], colour: str, width: float, dashes: Any
) -> None:
    from matplotlib import patheffects
    from matplotlib.collections import LineCollection

    if not lines:
        return
    collection = LineCollection(
        lines,
        colors=colour,
        linewidths=width,
        linestyles=dashes or "solid",
        zorder=3,
        path_effects=[
            patheffects.withStroke(linewidth=width + 1.2, foreground="white", alpha=0.5)
        ],
    )
    ax.add_collection(collection, autolim=False)
