"""A local Zarr store behind a login: try the credentials of remote stores
without an account (test plan M21, scripts/demo-video/remote-tour.mjs).

    .venv/bin/python scripts/qa/remote/private_store.py [--port 8765] [--user NAME]

Serves artefacts/qa/remote/private-store/ocean.zarr (written at the first run)
at http://127.0.0.1:<port>/ocean.zarr, on this machine only. Every request
needs TOKEN: as ``Authorization: Bearer <TOKEN>``, or with ``--user`` as the
password of that user (HTTP Basic). Otherwise 401; a missing key 404; no
directory listing. Stop it with Ctrl+C.
"""

import argparse
import base64
import contextlib
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "artefacts" / "qa" / "remote" / "private-store"
STORE = "ocean.zarr"
# A test value, printed: not a secret
TOKEN = "sdv-local-test-token"  # pragma: allowlist secret


def write_store(path: Path) -> None:
    """Sea surface temperature-like maps: 4 days x 1° grid, one chunk per day."""
    import numpy as np
    import pandas as pd
    import xarray as xr

    lat = np.arange(-89.5, 90, 1.0)
    lon = np.arange(-179.5, 180, 1.0)
    days = np.arange(4)[:, None, None]
    la, lo = np.deg2rad(lat)[None, :, None], np.deg2rad(lon)[None, None, :]
    sst = 28 * np.cos(la) ** 2 - 1.5 + 2 * np.sin(3 * lo + days / 2) * np.cos(la)
    ds = xr.Dataset(
        {
            "sst": (
                ("time", "lat", "lon"),
                sst.astype("float32"),
                {"long_name": "Sea surface temperature", "units": "degC"},
            )
        },
        coords={"time": pd.date_range("2026-12-01", periods=4), "lat": lat, "lon": lon},
        attrs={"title": "Local test store behind a login (scripts/qa/remote)"},
    )
    ds.to_zarr(
        path,
        zarr_format=2,
        consolidated=True,
        encoding={"sst": {"chunks": (1, 180, 360)}},
    )


class LoginHandler(SimpleHTTPRequestHandler):
    authorization = f"Bearer {TOKEN}"

    def send_head(self):
        if self.headers.get("Authorization") != self.authorization:
            self.send_response(401)
            self.send_header("WWW-Authenticate", 'Bearer realm="sdv-test"')
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        if not Path(self.translate_path(self.path)).is_file():
            self.send_error(404)
            return None
        return super().send_head()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--user", help="HTTP Basic user (default: a Bearer token)")
    args = parser.parse_args()

    if not (OUT / STORE).exists():
        write_store(OUT / STORE)
    if args.user:
        pair = base64.b64encode(f"{args.user}:{TOKEN}".encode()).decode()
        LoginHandler.authorization = f"Basic {pair}"
        how = f"user {args.user}, password {TOKEN}"
    else:
        how = f"token {TOKEN}"
    handler = partial(LoginHandler, directory=str(OUT))
    server = ThreadingHTTPServer(("127.0.0.1", args.port), handler)
    print(f"Store: http://127.0.0.1:{server.server_port}/{STORE}", flush=True)
    print(f"Credentials: {how}", flush=True)
    with contextlib.suppress(KeyboardInterrupt):
        server.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
