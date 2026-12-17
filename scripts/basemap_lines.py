"""Write python/sdv_backend/plotting/basemap_lines.npz: the lines of the plot basemap.

The basemap drawn over map plots (issue #151, ``plotting/basemap.py``) needs
coastlines and country borders offline, without cartopy. Source: Natural
Earth 1:50m (public domain), from
https://www.naturalearthdata.com/downloads/50m-physical-vectors/ and
50m-cultural-vectors/ (cartopy keeps a copy of the coastlines in
~/.local/share/cartopy/shapefiles/natural_earth/physical/):

- ne_50m_coastline.shp
- ne_50m_admin_0_boundary_lines_land.shp

Each layer is two arrays: ``<layer>_lengths`` (points per line, int32) and
``<layer>_points`` (int16, x = longitude, y = latitude, in hundredths of a degree;
the first point of a line absolute, the next ones as steps from the one
before). Run once when the source changes; the output is committed:

    python scripts/basemap_lines.py <path>/ne_50m_coastline.shp \\
        <path>/ne_50m_admin_0_boundary_lines_land.shp
"""

import argparse
from pathlib import Path

import numpy as np
from world_outline import read_polylines

OUTPUT = (
    Path(__file__).resolve().parent.parent
    / "python"
    / "sdv_backend"
    / "plotting"
    / "basemap_lines.npz"
)


def encode(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """Lengths and steps of the lines of a polyline shapefile."""
    lengths, steps = [], []
    for line in read_polylines(path):
        points = np.round(np.array(line) * 100).astype(np.int64)
        kept = points[np.r_[True, np.any(np.diff(points, axis=0) != 0, axis=1)]]
        if len(kept) < 2:
            continue
        lengths.append(len(kept))
        steps.append(np.diff(kept, axis=0, prepend=0))
    points = np.concatenate(steps)
    assert np.abs(points).max() < 2**15, "a step does not fit int16"
    return np.array(lengths, dtype=np.int32), points.astype(np.int16)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("coastline", type=Path, help="ne_50m_coastline.shp")
    parser.add_argument(
        "borders", type=Path, help="ne_50m_admin_0_boundary_lines_land.shp"
    )
    args = parser.parse_args()
    arrays = {}
    for layer, path in (("coastline", args.coastline), ("borders", args.borders)):
        arrays[f"{layer}_lengths"], arrays[f"{layer}_points"] = encode(path)
    np.savez_compressed(OUTPUT, **arrays)
    print(f"Wrote {OUTPUT} ({OUTPUT.stat().st_size / 1000:.1f} kB)")


if __name__ == "__main__":
    main()
