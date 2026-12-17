"""Plot sample files (and, with --remote, live stores) with the basemap of issue #151.

Writes each plot to artefacts/prototypes/basemap_check/<case>.png and fails
when the layout line does not report the expected ``basemap`` item. Without
--remote it reads only artefacts/sample-data/ (run create_sample_data.py
first); --remote needs the network (EOPF, Planetary Computer, ERA5):

    .venv/bin/python scripts/prototypes/basemap_check.py [--remote]
"""

import base64
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "artefacts" / "prototypes" / "basemap_check"
SAMPLES = ROOT / "artefacts" / "sample-data"
EOPF = (
    "https://data.eodc.eu/collections/EOPF_ZARR/products/{}/S02MSIL2A/2026/10/29/"
    "S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr"
)
FIRST = ["--dimension-slices", '{"time": "0"}']

# (case, file or URL, variable, extra arguments, expected basemap item)
LOCAL = [
    ("climate", str(SAMPLES / "sample_climate.nc"), "/tas", FIRST, "lon/lat"),
    (
        "climate-off",
        str(SAMPLES / "sample_climate.nc"),
        "/tas",
        [*FIRST, "--basemap", "off"],
        "off",
    ),
    (
        "cog",
        str(SAMPLES / "sample_data_cog.tif"),
        "/band_data",
        ["--dimension-slices", '{"band": "0"}'],
        "EPSG:4326",
    ),
]
REMOTE = [
    (
        "eopf-v270-r60m",
        EOPF.format("cpm_v270"),
        "/measurements/reflectance/r60m/b04",
        [],
        "EPSG:32632",
    ),
    (
        "eopf-v300-r720m",
        EOPF.format("cpm_v300"),
        "/measurements/reflectance/r720m/b04",
        [],
        "EPSG:32632",
    ),
    (
        "daymet-hawaii",
        "https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr",
        "/tmax",
        FIRST,
        "Lambert Conic Conformal (2SP)",
    ),
    (
        "era5",
        "gs://gcp-public-data-arco-era5/ar/1959-2022-full_37-1h-0p25deg-chunk-1.zarr-v2",
        "/2m_temperature",
        FIRST,
        "lon/lat",
    ),
]


def plot(target: str, variable: str, extra: list[str]) -> dict:
    run = subprocess.run(
        [
            sys.executable,
            str(ROOT / "python" / "get_data_info.py"),
            "plot",
            target,
            variable,
            *extra,
        ],
        capture_output=True,
        text=True,
        timeout=300,
    )
    lines = run.stdout.strip().splitlines()
    return json.loads(lines[-1]) if lines else {}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    wrong = []
    for case, target, variable, extra, expected in LOCAL + (
        REMOTE if "--remote" in sys.argv else []
    ):
        result = plot(target, variable, extra).get("result") or {}
        if "plot_data" in result:
            (OUT / f"{case}.png").write_bytes(base64.b64decode(result["plot_data"]))
        choices = (result.get("plot_layout") or {}).get("choices", [])
        got = next((c["value"] for c in choices if c["role"] == "basemap"), None)
        print(f"{case}: basemap {got}")
        if got != expected:
            wrong.append(f"{case}: expected {expected!r}, got {got!r}")
    if wrong:
        sys.exit("\n".join(wrong))
    print(f"Plots in {OUT}")


if __name__ == "__main__":
    main()
