"""Remote Zarr stores (``sdv_backend.remote``), served by a local HTTP server.

The server stands in for public object stores. Its modes reproduce what the
real ones did in docs/design/REMOTE_ZARR.md § 3: S3-compatible stores answer
403 for a key that does not exist, private stores refuse every key, and no
object store lists a directory to an anonymous HTTP client.
"""

from __future__ import annotations

import json
import threading
import urllib.parse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
import xarray as xr

from sdv_backend import remote
from sdv_backend.cli import _run, parse_cli_args, parse_location
from sdv_backend.info.extract import get_file_info
from sdv_backend.opening import OpenedData
from sdv_backend.plotting.api import create_plot
from sdv_backend.plotting.options import PlotOptions
from sdv_backend.remote import (
    DownloadBudgetExceeded,
    RemoteUrl,
    download_budget_refusal,
    is_remote_url,
    public_https_url,
    remote_format_info,
    same_variable_elsewhere,
    store_root_url,
)
from sdv_backend.results import (
    CreatePlotError,
    CreatePlotResult,
    FileInfoError,
    FileInfoResult,
)

pytest.importorskip("fsspec")
pytest.importorskip("aiohttp")


class _ObjectStoreHandler(SimpleHTTPRequestHandler):
    """Serves files as an object store does: no directory listing, and
    ``missing_status`` for a key that does not exist."""

    missing_status = 404
    refuse_all = False
    # Azure Blob Storage of Planetary Computer: 409 for a request without it
    required_sig = ""

    def send_head(self):
        if self.refuse_all:
            self.send_error(403)
            return None
        query = urllib.parse.parse_qs(urllib.parse.urlsplit(self.path).query)
        if self.required_sig and query.get("sig") != [self.required_sig]:
            self.send_error(409)
            return None
        if not Path(self.translate_path(self.path)).is_file():
            self.send_error(self.missing_status)
            return None
        return super().send_head()

    def log_message(self, *args: object) -> None:
        pass


@pytest.fixture
def serve(tmp_path: Path):
    """``serve(missing_status=404, refuse_all=False, required_sig="")`` -> base
    URL of ``tmp_path``."""
    servers: list[ThreadingHTTPServer] = []

    def start(
        missing_status: int = 404, refuse_all: bool = False, required_sig: str = ""
    ) -> str:
        handler = type(
            "Handler",
            (_ObjectStoreHandler,),
            {
                "missing_status": missing_status,
                "refuse_all": refuse_all,
                "required_sig": required_sig,
            },
        )
        server = ThreadingHTTPServer(
            ("127.0.0.1", 0), partial(handler, directory=str(tmp_path))
        )
        threading.Thread(target=server.serve_forever, daemon=True).start()
        servers.append(server)
        return f"http://127.0.0.1:{server.server_port}"

    yield start
    for server in servers:
        server.shutdown()
        server.server_close()


def _write_store(
    tmp_path: Path, zarr_format: int = 2, consolidated: bool = True
) -> str:
    """A small time x lat x lon store, one chunk (800 bytes) per time step."""
    rng = np.random.default_rng(0)
    ds = xr.Dataset(
        {"temperature": (("time", "lat", "lon"), rng.random((4, 10, 20), "float32"))},
        coords={
            "time": pd.date_range("2000-01-01", periods=4),
            "lat": np.linspace(-45, 45, 10),
            "lon": np.linspace(0, 190, 20),
        },
    )
    ds.to_zarr(
        tmp_path / "ocean.zarr",
        zarr_format=zarr_format,
        consolidated=consolidated,
        encoding={"temperature": {"chunks": (1, 10, 20)}},
    )
    return "ocean.zarr"


@pytest.mark.filterwarnings("ignore:Consolidated metadata")
@pytest.mark.parametrize("zarr_format", [2, 3])
def test_info_of_a_remote_store(tmp_path: Path, serve, zarr_format: int) -> None:
    store = _write_store(tmp_path, zarr_format)
    serve_url = serve()

    result = get_file_info(RemoteUrl(f"{serve_url}/{store}"))

    assert isinstance(result, FileInfoResult), result
    assert result.format_info.display_name == "Zarr (remote)"
    assert result.used_engine == "zarr"
    # Troubleshooting > How this file was opened: a call the user can run
    assert (
        f"'{serve_url}/{store}',  # remote store (fsspec HTTP)"
        in result.open_report.call
    )
    compile(result.open_report.call, "<open call>", "eval")
    assert result.fileSize is None
    assert [v.name for v in result.variables_flattened["/"]] == ["temperature"]
    # Not loaded remotely: the min / max of a time axis read all of it
    assert result.datetime_variables["/"] == [
        {"name": "time", "min": None, "max": None}
    ]


def test_a_metadata_document_url_opens_its_store(tmp_path: Path, serve) -> None:
    store = _write_store(tmp_path)

    result = get_file_info(RemoteUrl(f"{serve()}/{store}/.zmetadata"))

    assert isinstance(result, FileInfoResult), result


def test_403_for_a_missing_key_reads_as_absent(tmp_path: Path, serve) -> None:
    # zarr asks for zarr.json (v3) first: an S3 store answers 403, not 404
    store = _write_store(tmp_path, zarr_format=2)

    result = get_file_info(RemoteUrl(f"{serve(missing_status=403)}/{store}"))

    assert isinstance(result, FileInfoResult), result


def test_a_private_store_is_refused(tmp_path: Path, serve) -> None:
    store = _write_store(tmp_path)

    result = get_file_info(RemoteUrl(f"{serve(refuse_all=True)}/{store}"))

    assert isinstance(result, FileInfoError)
    assert "refused anonymous access (HTTP 403)" in result.error
    assert "Only public data" in result.suggestion


def test_no_store_at_the_url(serve) -> None:
    result = get_file_info(RemoteUrl(f"{serve()}/nothing.zarr"))

    assert isinstance(result, FileInfoError)
    assert result.error.startswith("No Zarr store at ")


def test_a_store_without_consolidated_metadata(tmp_path: Path, serve) -> None:
    # Over HTTPS nothing lists its members: an empty tree, not an error, from xarray
    store = _write_store(tmp_path, consolidated=False)

    result = get_file_info(RemoteUrl(f"{serve()}/{store}"))

    assert isinstance(result, FileInfoError)
    assert "shows no variable and no group" in result.error
    assert "consolidate" in result.suggestion


def test_an_unreachable_host() -> None:
    result = get_file_info(RemoteUrl("http://127.0.0.1:9/ocean.zarr"))

    assert isinstance(result, FileInfoError)
    assert result.error.startswith("Cannot reach 127.0.0.1:9")


def test_a_plot_within_the_budget(tmp_path: Path, serve) -> None:
    store = _write_store(tmp_path)
    location = RemoteUrl(f"{serve()}/{store}", max_download_bytes=2000)

    result = create_plot(
        location, "/temperature", PlotOptions(dimension_slices={"time": 0})
    )

    assert isinstance(result, CreatePlotResult), result


def test_a_plot_over_the_budget_is_refused_before_reading(
    tmp_path: Path, serve
) -> None:
    store = _write_store(tmp_path)
    location = RemoteUrl(f"{serve()}/{store}", max_download_bytes=2000)

    result = create_plot(location, "/temperature", PlotOptions())

    assert isinstance(result, CreatePlotError)
    assert result.error.startswith(
        "This plot would read about 3.2 kB of data, above the download budget of 2.0 kB."
    )
    assert "1 x 10 x 20 values (time, lat, lon)" in result.error
    # One chunk per time step: one map fits, a series along time does not
    assert result.error.splitlines()[1:] == [
        "Cheaper plots within the budget:",
        "- time = 0 (one map of (lat, lon)): about 800 bytes",
        "Or raise the setting scientificDataViewer.remote.maxDownloadMB.",
    ]


def test_the_estimate_counts_the_chunks_a_selection_touches() -> None:
    var = xr.DataArray(np.zeros((10, 100)), dims=("t", "x"), name="v")
    # float64 in memory, int16 in the store (scale_factor): the stored size counts
    var.encoding.update(chunks=(5, 50), dtype=np.dtype("int16"))
    location = RemoteUrl("https://host/store.zarr", max_download_bytes=999)

    # t=0: one chunk of 5 steps; all of x: two chunks of 50 -> 5 x 100 x 2 bytes
    assert download_budget_refusal(location, var, {"t": 0}).startswith(
        "This plot would read about 1.0 kB"
    )
    # t=0 and t=5 are in two chunks; x=7 in one -> 10 x 50 x 2 bytes
    assert download_budget_refusal(
        location, var, {"t": slice(0, 10, 5), "x": 7}
    ).startswith("This plot would read about 1.0 kB")
    assert download_budget_refusal(location, var, {"t": 0, "x": 7}) is None
    assert download_budget_refusal(RemoteUrl("https://host/s.zarr"), var, {}) is None


def _chunked(
    shape: dict[str, int], chunks: tuple[int, ...], dtype: str
) -> xr.DataArray:
    var = xr.DataArray(
        np.zeros(tuple(shape.values()), "int8"), dims=tuple(shape), name="v"
    )
    var.encoding.update(chunks=chunks, dtype=np.dtype(dtype))
    return var


def test_a_refusal_offers_a_series_and_a_window() -> None:
    # Forecasts chunked for series (GFS): 100 lead times in each chunk (160 kB)
    var = _chunked(
        {"init": 50, "lead": 100, "lat": 60, "lon": 120}, (1, 100, 20, 20), "float32"
    )
    location = RemoteUrl("https://host/store.zarr", max_download_bytes=700_000)

    refusal = download_budget_refusal(location, var, {})

    # One map reads 3 x 6 chunks (2.9 MB), a series along init 50 chunks: not
    # offered. A window of 2 x 2 chunks, centred, is the largest that fits
    assert refusal.splitlines()[1:] == [
        "Cheaper plots within the budget:",
        "- init = 0, lat = 30, lon = 60 (one series along lead): about 160.0 kB",
        "- init = 0, lead = 0, lat = 0:40, lon = 40:80 (a window of 40 x 40 values): "
        "about 640.0 kB",
        "Or raise the setting scientificDataViewer.remote.maxDownloadMB.",
    ]
    # One map asked: its lead time is in a chunk of 100, so the series is offered
    assert download_budget_refusal(location, var, {"init": -1, "lead": 0}).splitlines()[
        1:3
    ] == [
        "Cheaper plots within the budget:",
        "- lead = 0:100, lat = 30, lon = 60 (one series along lead): about 160.0 kB",
    ]


def test_a_refusal_offers_the_same_variable_at_another_resolution() -> None:
    band = _chunked({"y": 600, "x": 600}, (100, 100), "uint16")
    coarse = _chunked({"y": 100, "x": 100}, (100, 100), "uint16")
    location = RemoteUrl("https://host/S2.zarr", max_download_bytes=100_000)

    refusal = download_budget_refusal(
        location, band, {}, {"/reflectance/r60m/b02": coarse}
    )

    assert refusal.splitlines()[1:3] == [
        "Cheaper plots within the budget:",
        "- y = 200:400, x = 200:400 (a window of 200 x 200 values): about 80.0 kB",
    ]
    assert (
        "- /reflectance/r60m/b02 (the same variable in another group): about 20.0 kB"
        in refusal
    )


def test_overview_levels_come_finest_first() -> None:
    # GeoZarr multiscales of an EOPF v3 product: the levels are sibling groups,
    # and their names do not sort by resolution
    band = _chunked({"y": 600, "x": 600}, (100, 100), "uint16")
    levels = {
        f"/reflectance/{name}/b02": _chunked(
            {"y": size, "x": size}, (size, size), "uint16"
        )
        for name, size in [("r120m", 50), ("r20m", 300), ("r360m", 10), ("r60m", 100)]
    }
    location = RemoteUrl("https://host/S2.zarr", max_download_bytes=100_000)

    refusal = download_budget_refusal(location, band, {}, levels)

    assert [line for line in refusal.splitlines() if "another group" in line] == [
        "- /reflectance/r60m/b02 (the same variable in another group): about 20.0 kB",
        "- /reflectance/r120m/b02 (the same variable in another group): about 5.0 kB",
        "- /reflectance/r360m/b02 (the same variable in another group): about 200 bytes",
    ]


def test_a_chunk_above_the_budget_leaves_no_cheaper_plot() -> None:
    var = _chunked({"y": 2000, "x": 2000}, (1000, 1000), "float64")

    refusal = download_budget_refusal(
        RemoteUrl("https://host/s.zarr", max_download_bytes=1_000_000), var, {}
    )

    assert refusal.splitlines()[1:] == [
        "One chunk alone holds 8.0 MB: no plot of v fits the budget. To plot it, "
        "raise the setting scientificDataViewer.remote.maxDownloadMB."
    ]


def test_the_same_variable_in_sibling_groups() -> None:
    band = xr.Dataset({"b02": (("y", "x"), np.zeros((2, 2)))})
    tree = xr.DataTree.from_dict(
        {
            "/": xr.Dataset({"b02": ("band", np.zeros(1))}),
            "/reflectance/r10m": band,
            "/reflectance/r20m": band,
            "/reflectance/r60m": band,
            "/reflectance/quality": xr.Dataset(
                {"mask": (("y", "x"), np.zeros((2, 2)))}
            ),
        }
    )

    siblings = same_variable_elsewhere(tree, "/reflectance/r10m", "b02")

    assert list(siblings) == ["/reflectance/r20m/b02", "/reflectance/r60m/b02"]
    assert same_variable_elsewhere(tree, "/", "b02") == {}


@pytest.mark.filterwarnings("ignore:Consolidated metadata")
def test_a_refused_plot_names_the_coarser_group(tmp_path: Path, serve) -> None:
    rng = np.random.default_rng(0)
    xr.DataTree.from_dict(
        {
            "/reflectance/r10m": xr.Dataset(
                {"b02": (("y", "x"), rng.random((40, 40), "float32"))}
            ),
            "/reflectance/r60m": xr.Dataset(
                {"b02": (("y", "x"), rng.random((10, 10), "float32"))}
            ),
        }
    ).to_zarr(
        tmp_path / "S2.zarr",
        zarr_format=2,
        consolidated=True,
        encoding={"/reflectance/r10m": {"b02": {"chunks": (20, 20)}}},
    )
    location = RemoteUrl(f"{serve()}/S2.zarr", max_download_bytes=2000)

    result = create_plot(location, "/reflectance/r10m/b02", PlotOptions())

    assert isinstance(result, CreatePlotError), result
    assert result.error.splitlines()[1:4] == [
        "Cheaper plots within the budget:",
        "- y = 0:20, x = 0:20 (a window of 20 x 20 values): about 1.6 kB",
        "- /reflectance/r60m/b02 (the same variable in another group): about 400 bytes",
    ]


def test_a_read_past_the_budget_stops(tmp_path: Path, serve) -> None:
    # The backstop for reads the estimate does not see (2D coordinates as axes).
    # 600 bytes: room for the coordinates xarray < 2025.7.1 reads at open
    store = _write_store(tmp_path)
    location = RemoteUrl(f"{serve()}/{store}", max_download_bytes=600)
    opened = OpenedData.open(location, remote_format_info())

    with pytest.raises(DownloadBudgetExceeded, match="more than 600 bytes of data"):
        opened.tree["temperature"].values  # noqa: B018 (the read is the test)


def test_the_cli_passes_the_budget_to_plots(tmp_path: Path, serve, capsys) -> None:
    store = _write_store(tmp_path)
    argv = ["plot", f"{serve()}/{store}", "/temperature", "--max-download-mb", "0.001"]

    assert _run(parse_cli_args(argv)) == 0

    error = json.loads(capsys.readouterr().out)["error"]["error"]
    assert error.startswith("This plot would read about 3.2 kB")


# A signature holds characters that must be encoded in a query: + / =
SIGNATURE = "a+b/c="


def _planetary_computer(tmp_path: Path, serve, monkeypatch, token: str | None) -> str:
    """URL of a store refusing unsigned requests (HTTP 409, as Azure does), with
    a token endpoint serving ``token`` (None: it does not know the container)."""
    store = _write_store(tmp_path)
    if token is not None:
        (tmp_path / "token" / "acct").mkdir(parents=True)
        (tmp_path / "token" / "acct" / "data").write_text(json.dumps({"token": token}))
    endpoint = serve() + "/token/{account}/{container}"
    monkeypatch.setattr(remote, "PLANETARY_COMPUTER_TOKEN", endpoint)
    monkeypatch.setattr(remote, "_azure_container", lambda url: ("acct", "data"))
    return f"{serve(required_sig=SIGNATURE)}/{store}"


def test_a_token_is_asked_only_when_azure_refuses(
    tmp_path: Path, serve, monkeypatch
) -> None:
    url = _planetary_computer(tmp_path, serve, monkeypatch, "st=x&sig=a%2Bb%2Fc%3D")
    public = f"{serve()}/{url.rsplit('/', 1)[1]}"

    assert remote.planetary_computer_params(url) == {"st": "x", "sig": SIGNATURE}
    # The same container, readable anonymously: Planetary Computer is not asked
    assert remote.planetary_computer_params(public) == {}


def test_a_planetary_computer_store_opens_with_a_token(
    tmp_path: Path, serve, monkeypatch
) -> None:
    url = _planetary_computer(tmp_path, serve, monkeypatch, "st=x&sig=a%2Bb%2Fc%3D")

    info = get_file_info(RemoteUrl(url))
    plot = create_plot(
        RemoteUrl(url, max_download_bytes=2000),
        "/temperature",
        PlotOptions(dimension_slices={"time": 0}),
    )

    assert isinstance(info, FileInfoResult), info
    assert "# remote store (fsspec HTTP, Planetary Computer token)" in (
        info.open_report.call
    )
    assert "sig" not in info.open_report.call
    assert isinstance(plot, CreatePlotResult), plot


def test_a_container_planetary_computer_does_not_know_stays_refused(
    tmp_path: Path, serve, monkeypatch
) -> None:
    url = _planetary_computer(tmp_path, serve, monkeypatch, token=None)

    result = get_file_info(RemoteUrl(url))

    assert isinstance(result, FileInfoError)
    assert "refused anonymous access (HTTP 409)" in result.error


def test_azure_containers() -> None:
    assert remote._azure_container(
        "https://daymeteuwest.blob.core.windows.net/daymet-zarr/daily/hi.zarr"
    ) == ("daymeteuwest", "daymet-zarr")
    assert remote._azure_container("https://data.eodc.eu/a/b.zarr") is None


def test_locations_and_url_forms(monkeypatch) -> None:
    monkeypatch.setattr(remote, "s3_bucket_region", lambda bucket: "eu-west-3")

    assert isinstance(parse_location("s3://bucket/store.zarr"), RemoteUrl)
    assert isinstance(parse_location(r"C:\data\file.nc"), Path)
    assert isinstance(parse_location("data/file.nc"), Path)
    assert not is_remote_url("ftp://host/store.zarr")
    # Path style: a bucket name with dots breaks the virtual-host certificate
    assert (
        public_https_url("s3://my.bucket/a/b.zarr")
        == "https://s3.eu-west-3.amazonaws.com/my.bucket/a/b.zarr"
    )
    assert (
        public_https_url("gs://bucket/a.zarr")
        == "https://storage.googleapis.com/bucket/a.zarr"
    )
    assert store_root_url("https://host/a.zarr/zarr.json") == "https://host/a.zarr"
    assert store_root_url(" https://host/a.zarr/ ") == "https://host/a.zarr"
