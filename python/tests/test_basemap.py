"""Basemap over map plots: coastlines and borders (plotting/basemap.py, issue #151)."""

import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pytest
import xarray as xr
from matplotlib.collections import LineCollection

from sdv_backend.plotting.api import create_plot
from sdv_backend.plotting.basemap import draw_basemap, georeference
from sdv_backend.plotting.layout import PlotLayout
from sdv_backend.plotting.options import PlotOptions
from sdv_backend.results import CreatePlotResult

UTM_32N_WKT = (
    'PROJCS["WGS 84 / UTM zone 32N",GEOGCS["WGS 84",DATUM["WGS_1984",'
    'SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],'
    'UNIT["degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],'
    'PARAMETER["latitude_of_origin",0],PARAMETER["central_meridian",9],'
    'PARAMETER["scale_factor",0.9996],PARAMETER["false_easting",500000],'
    'PARAMETER["false_northing",0],UNIT["metre",1],AUTHORITY["EPSG","32632"]]'
)


@pytest.fixture(autouse=True)
def _close_figures():
    yield
    plt.close("all")


def _grid(x, y, x_attrs=None, y_attrs=None, x_name="x", y_name="y", **var_attrs):
    data = np.arange(len(y) * len(x), dtype="float32").reshape(len(y), len(x))
    return xr.DataArray(
        data,
        dims=(y_name, x_name),
        coords={
            y_name: (y_name, np.asarray(y, dtype=float), y_attrs or {}),
            x_name: (x_name, np.asarray(x, dtype=float), x_attrs or {}),
        },
        name="v",
        attrs=var_attrs,
    )


LON = {"units": "degrees_east", "standard_name": "longitude"}
LAT = {"units": "degrees_north", "standard_name": "latitude"}
METRES = {"units": "m"}
# Tile T32TLP (Nice / Genoa), in UTM 32N metres
TILE_X, TILE_Y = np.linspace(300030, 409770, 60), np.linspace(4899990, 4790250, 60)


def _layer_lines(ax) -> list[np.ndarray]:
    return [
        segment
        for c in ax.collections
        if isinstance(c, LineCollection)
        for segment in c.get_segments()
    ]


def _draw(var: xr.DataArray, group_attrs=(), choice="auto", group=None):
    var.plot.imshow(x=var.dims[1], y=var.dims[0])
    layout = PlotLayout(kind="image")
    layout.set("x", var.dims[1], "auto")
    layout.set("y", var.dims[0], "auto")
    draw_basemap(
        layout,
        var,
        group if group is not None else var.to_dataset(),
        list(group_attrs),
        choice,
    )
    return layout, plt.gca()


def _roles(layout: PlotLayout) -> dict:
    return {c["role"]: c["value"] for c in layout.to_json()["choices"]}


def test_cf_longitude_latitude_draws_the_lines_as_they_are() -> None:
    layout, ax = _draw(
        _grid(
            np.arange(-10, 30.5, 0.5), np.arange(35, 60.5, 0.5), LON, LAT, "lon", "lat"
        )
    )
    assert _roles(layout)["basemap"] == "lon/lat"
    lines = _layer_lines(ax)
    assert lines, "coastlines and borders of Europe"
    assert ax.get_xlim() == (-10.25, 30.25), "the axes keep their limits"
    points = np.concatenate(lines)
    assert points[:, 0].min() > -45 and points[:, 0].max() < 75, "nothing far away"


def test_longitudes_from_0_to_360_get_the_lines_east_of_180() -> None:
    _, ax = _draw(
        _grid(np.arange(180, 300, 2.0), np.arange(-60, 60, 2.0), LON, LAT, "lon", "lat")
    )
    points = np.concatenate(_layer_lines(ax))
    assert points[:, 0].max() > 250, "the Americas, shifted by 360°"


def test_off_draws_nothing() -> None:
    layout, ax = _draw(
        _grid(np.arange(-10, 30), np.arange(35, 60), LON, LAT, "lon", "lat"),
        choice="off",
    )
    assert layout.to_json()["choices"][-1] == {
        "role": "basemap",
        "value": "off",
        "source": "user",
    }
    assert not _layer_lines(ax)


def test_cf_grid_mapping_reprojects_the_lines() -> None:
    var = _grid(TILE_X, TILE_Y, METRES, METRES, grid_mapping="crs")
    group = var.to_dataset()
    group["crs"] = xr.DataArray(0, attrs={"crs_wkt": UTM_32N_WKT})
    layout, ax = _draw(var, group=group)
    assert _roles(layout)["basemap"] == "EPSG:32632"
    points = np.concatenate(_layer_lines(ax))
    assert 250_000 < np.median(points[:, 0]) < 460_000, "in UTM metres"


def test_eopf_root_epsg_4326_is_skipped_for_axes_in_metres() -> None:
    """An EOPF v3 root says EPSG:4326; its STAC properties give the bands' CRS."""
    root = {
        "proj:code": "EPSG:4326",
        "stac_discovery": {"properties": {"proj:code": "EPSG:32632"}},
    }
    var = _grid(TILE_X, TILE_Y, METRES, METRES)
    geo = georeference(var, var.x, var.y, var.to_dataset(), [{}, root])
    assert geo is not None and geo.label == "EPSG:32632" and geo.crs is not None


def test_names_alone_are_a_guess() -> None:
    layout, ax = _draw(
        _grid(np.arange(-10, 30), np.arange(35, 60), x_name="lon", y_name="lat")
    )
    assert _roles(layout)["basemap"] == "lon/lat (guessed)"
    assert not layout.notes, "the item says it, no note on every plot"
    assert _layer_lines(ax)


def test_an_image_without_georeference_needs_no_pyproj(monkeypatch) -> None:
    monkeypatch.setitem(sys.modules, "pyproj", None)
    layout, ax = _draw(_grid(np.arange(10), np.arange(5)))
    assert "basemap" not in _roles(layout) and not layout.notes
    assert not _layer_lines(ax)


def test_a_declared_crs_without_pyproj_says_so(monkeypatch) -> None:
    monkeypatch.setitem(sys.modules, "pyproj", None)
    var = _grid(TILE_X, TILE_Y, METRES, METRES)
    layout, _ = _draw(var, group_attrs=[{"proj:code": "EPSG:32632"}])
    assert layout.notes == ["basemap: not drawn, the CRS needs the pyproj package"]


def test_create_plot_reports_the_basemap(tmp_path: Path) -> None:
    path = tmp_path / "map.nc"
    xr.Dataset(
        {"t": _grid(np.arange(-10, 30), np.arange(35, 60), LON, LAT, "lon", "lat")}
    ).to_netcdf(path)
    for options, expected in (
        (PlotOptions(), "lon/lat"),
        (PlotOptions(basemap="off"), "off"),
    ):
        result = create_plot(path, "/t", options)
        assert isinstance(result, CreatePlotResult), result
        assert {c["role"]: c["value"] for c in result.plot_layout["choices"]}[
            "basemap"
        ] == expected


def test_a_line_plot_has_no_basemap(tmp_path: Path) -> None:
    path = tmp_path / "series.nc"
    xr.Dataset(
        {"s": ("lat", np.arange(5.0), {})}, coords={"lat": ("lat", np.arange(5.0), LAT)}
    ).to_netcdf(path)
    result = create_plot(path, "/s", PlotOptions())
    assert isinstance(result, CreatePlotResult), result
    assert "basemap" not in {c["role"] for c in result.plot_layout["choices"]}
