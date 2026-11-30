"""Remote Zarr stores, opened by URL (public HTTPS, S3 and Google Cloud Storage).

Anonymous ``s3://`` and ``gs://`` objects are plain HTTPS, so every store is
read through fsspec's HTTP file system (aiohttp): no cloud SDK, no
credentials. Measurements and choices: ``docs/design/REMOTE_ZARR.md``.
"""

import inspect
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Hashable, Mapping
from dataclasses import dataclass
from typing import Any

import numpy as np
import xarray as xr

from sdv_backend._bootstrap import logger
from sdv_backend.environment.engines import get_available_engines, get_missing_packages
from sdv_backend.environment.packages import check_package_is_usable
from sdv_backend.results import FileFormatInfo

REMOTE_SCHEMES: tuple[str, ...] = ("https", "http", "s3", "gs", "gcs")
# Read remote stores, on top of the packages of the zarr engine
REMOTE_PACKAGES: tuple[str, ...] = ("fsspec", "aiohttp")
# Metadata documents of Zarr v2 and v3: everything else is data
METADATA_KEYS: frozenset[str] = frozenset(
    {"zarr.json", ".zmetadata", ".zgroup", ".zarray", ".zattrs"}
)
USER_AGENT = "scientific-data-viewer"
# Without them, xarray reads every 1D coordinate at open time to build its
# indexes: 31 s and 1,297 requests for AWS MUR SST, 0.8 s and 6 without.
# Nothing in the viewer selects by label, so no index is needed (xarray >= 2025.7.1).
_NO_DEFAULT_INDEXES: dict[str, bool] = (
    {"create_default_indexes": False}
    if "create_default_indexes" in inspect.signature(xr.open_datatree).parameters
    else {}
)


@dataclass(frozen=True)
class RemoteUrl:
    """A remote Zarr store: the data location when it is a URL, not a path."""

    url: str
    # Plots only: data bytes a plot may download before it is stopped
    max_download_bytes: int | None = None
    # Remote stores are Zarr; read where the code expects a path's suffix
    suffix = ".zarr"

    def __repr__(self) -> str:
        # As a path is shown in messages: the URL, not the dataclass
        return repr(self.url)


class RemoteOpenError(Exception):
    """A remote store could not be opened, with what the user can do about it."""

    def __init__(self, message: str, suggestion: str) -> None:
        super().__init__(message)
        self.suggestion = suggestion


class DownloadBudgetExceeded(Exception):
    """A plot needs more data than the download budget allows."""

    def __repr__(self) -> str:
        return f"{type(self).__name__}: {self}"


def is_remote_url(text: str) -> bool:
    """True for a URL the viewer opens as a remote store (not a local path:
    a Windows drive letter is not a scheme of this list)."""
    return urllib.parse.urlsplit(text).scheme.lower() in REMOTE_SCHEMES


def store_root_url(url: str) -> str:
    """The URL of the store: a trailing ``/`` or metadata document removed
    (``…/x.zarr/zarr.json`` opens ``…/x.zarr``, as a local metadata file opens
    its store)."""
    url = url.strip().rstrip("/")
    head, _, last = url.rpartition("/")
    return head if last in METADATA_KEYS else url


def public_https_url(url: str) -> str:
    """The public HTTPS form of an anonymous object-store URL (same bytes).

    ``s3://bucket/key`` -> ``https://s3.<region>.amazonaws.com/bucket/key``
    (path style: bucket names with dots break the virtual-host TLS
    certificate); ``gs://bucket/key`` -> ``https://storage.googleapis.com/bucket/key``.
    """
    parts = urllib.parse.urlsplit(url)
    scheme = parts.scheme.lower()
    if scheme == "s3":
        region = s3_bucket_region(parts.netloc)
        return f"https://s3.{region}.amazonaws.com/{parts.netloc}{parts.path}"
    if scheme in ("gs", "gcs"):
        return f"https://storage.googleapis.com/{parts.netloc}{parts.path}"
    return url


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args: Any, **kwargs: Any) -> None:
        return None


def s3_bucket_region(bucket: str) -> str:
    """Region of an S3 bucket, from the ``x-amz-bucket-region`` header that AWS
    sends on any answer about the bucket (200, 301, 403).

    The global endpoint alone is not enough: chunk reads of a us-west-2
    bucket through it failed with HTTP 500.
    """
    request = urllib.request.Request(
        f"https://s3.amazonaws.com/{bucket}",
        method="HEAD",
        headers={"User-Agent": USER_AGENT},
    )
    try:
        headers = (
            urllib.request.build_opener(_NoRedirect).open(request, timeout=30).headers
        )
    except urllib.error.HTTPError as exc:
        headers = exc.headers
    except OSError as exc:
        logger.warning(f"Could not get the region of S3 bucket {bucket}: {exc!r}")
        return "us-east-1"
    return headers.get("x-amz-bucket-region") or "us-east-1"


def remote_format_info() -> FileFormatInfo:
    """Format of a remote store: Zarr, read over HTTP with fsspec + aiohttp."""
    missing = get_missing_packages(".zarr") + [
        package for package in REMOTE_PACKAGES if not check_package_is_usable(package)
    ]
    return FileFormatInfo(
        extension=".zarr",
        display_name="Zarr (remote)",
        available_engines=[] if missing else get_available_engines(".zarr"),
        missing_packages=missing,
    )


def download_budget_refusal(
    location: RemoteUrl, var: xr.DataArray, isel: Mapping[Hashable, int | slice]
) -> str | None:
    """Why a plot of ``var.isel(isel)`` is refused before anything is read, or None.

    The size counted is that of the chunks the selection touches, uncompressed
    in the stored dtype: an upper bound of the download (compression, and
    chunks never written because they hold only the fill value, make it
    smaller). zarr reads whole chunks: one value of a chunk costs all of it.
    """
    limit = location.max_download_bytes
    chunks = var.encoding.get("chunks")
    if limit is None or not chunks or len(chunks) != var.ndim:
        return None
    size = np.dtype(var.encoding.get("dtype", var.dtype)).itemsize
    for dim, length, chunk in zip(var.dims, var.shape, chunks, strict=True):
        indices = np.atleast_1d(np.arange(length)[isel.get(dim, slice(None))])
        size *= len(np.unique(indices // chunk)) * chunk
    if size <= limit:
        return None
    chunk_shape = " x ".join(map(str, chunks))
    dims = ", ".join(map(str, var.dims))
    return (
        f"This plot would read about {_size_text(size)} of data, above the download "
        f"budget of {_size_text(limit)}. The chunks of {var.name} hold {chunk_shape} "
        f"values ({dims}), and every chunk the selection touches is read in full. "
        "Slice the dimensions with large chunks to fewer values (Dimension slices), "
        "or raise the setting scientificDataViewer.remote.maxDownloadMB."
    )


def _size_text(size: float) -> str:
    """1234567 -> '1.2 MB' (powers of 1000, as the budget setting)."""
    for unit in ("bytes", "kB", "MB", "GB"):
        if size < 1000:
            return f"{size:.0f} {unit}" if unit == "bytes" else f"{size:.1f} {unit}"
        size /= 1000
    return f"{size:,.1f} TB"


def remote_open_location(location: RemoteUrl) -> tuple[Any, dict[str, Any], str]:
    """What xarray opens for a remote store (see ``opening._open_location``):
    the store, extra keywords (no default indexes), and how the report of the
    opening shows it."""
    from zarr.storage import FsspecStore

    url = public_https_url(store_root_url(location.url))
    logger.info(f"Opening remote Zarr store {url}")
    http = FsspecStore.from_url(
        url,
        read_only=True,
        storage_options={
            # aiohttp reads HTTPS_PROXY / NO_PROXY only when asked to
            "client_kwargs": {"trust_env": True},
            "headers": {"User-Agent": USER_AGENT},
        },
    )
    store = _remote_store(http, url, location.max_download_bytes)
    return store, dict(_NO_DEFAULT_INDEXES), f"{url!r}  # remote store (fsspec HTTP)"


def check_remote_tree(tree: xr.DataTree, location: RemoteUrl) -> None:
    """An empty tree is how xarray opens a store whose members cannot be found."""
    if not tree.children and not tree.variables:
        raise RemoteOpenError(
            f"The store at {location.url} shows no variable and no group.",
            "Over HTTPS the viewer only sees what the store's consolidated "
            "metadata lists (.zmetadata, or consolidated_metadata in zarr.json): "
            "object stores do not list their files to anonymous HTTP requests. "
            "Ask the provider to consolidate the metadata (zarr.consolidate_metadata).",
        )


def explain_remote_open_error(
    exc: Exception, location: RemoteUrl, store: Any
) -> Exception:
    """A message the user can act on, for the failures seen on public stores.

    The host named is the server that answered (``s3://`` and ``gs://`` URLs
    name a bucket), the URL the one the user gave.
    """
    import asyncio

    import aiohttp
    import zarr.errors

    # No group at the URL: zarr >= 3.1 raises NodeNotFoundError, zarr 3.0 FileNotFoundError
    not_found = (
        FileNotFoundError,
        getattr(zarr.errors, "NodeNotFoundError", FileNotFoundError),
    )
    url = location.url
    host = urllib.parse.urlsplit(store.https_url).netloc
    status = getattr(exc, "status", None)
    refused = status in (401, 403, 409) or (
        isinstance(exc, not_found) and store.forbidden and not store.found
    )
    if refused:
        return RemoteOpenError(
            f"{host} refused anonymous access (HTTP {status or 403}) to {url}.",
            "Only public data can be opened: authenticated access is not supported "
            "yet. Some object stores also answer 403 for a path that does not "
            "exist: check the URL.",
        )
    if isinstance(exc, not_found):
        return RemoteOpenError(
            f"No Zarr store at {url}: no zarr.json, .zmetadata or .zgroup there.",
            "Check the URL: it must point to the root of the store (often a "
            "folder ending in .zarr), or to a group inside it.",
        )
    if status is not None:
        return RemoteOpenError(
            f"{host} answered HTTP {status} for {url}.",
            "The server failed or refused the request: try again later.",
        )
    if isinstance(exc, (aiohttp.ClientConnectionError, asyncio.TimeoutError, OSError)):
        return RemoteOpenError(
            f"Cannot reach {host}: {exc}",
            "Check the network connection. Behind a proxy, set HTTPS_PROXY in "
            "the environment VS Code is started from.",
        )
    return exc


def _remote_store(inner: Any, https_url: str, max_download_bytes: int | None) -> Any:
    """fsspec's zarr store, plus what remote reading needs.

    - S3-compatible stores without public listing answer 403, not 404, for a
      key that does not exist: a metadata document of the other Zarr version
      (zarr probes ``zarr.json`` before ``.zmetadata``), or a chunk never
      written because it only holds the fill value (Copernicus Marine, over
      land). A 403 is read as "absent"; the store is private when no metadata
      document answers at all (``explain_remote_open_error``).
    - The download budget of a plot: data bytes are counted, and the read
      stops once they pass it. zarr reads chunks (and ranges of shards)
      through ``get``, so this is the one place to count.
    """
    # zarr is optional: imported when a remote store is opened, not with the module
    from zarr.storage import WrapperStore

    class RemoteStore(WrapperStore):
        def __init__(self, store: Any) -> None:
            super().__init__(store)
            self.https_url = https_url
            self.data_bytes = 0
            self.found: set[str] = set()
            self.forbidden: set[str] = set()

        async def get(self, key: str, prototype: Any, byte_range: Any = None) -> Any:
            name = key.rsplit("/", 1)[-1]
            try:
                buffer = await self._store.get(key, prototype, byte_range)
            except Exception as exc:
                if getattr(exc, "status", None) == 403:
                    self.forbidden.add(key)
                    return None
                raise
            if buffer is None:
                return None
            if name in METADATA_KEYS:
                self.found.add(key)
                return buffer
            self.data_bytes += len(buffer)
            if max_download_bytes is not None and self.data_bytes > max_download_bytes:
                raise DownloadBudgetExceeded(
                    f"This plot needs more than {_size_text(max_download_bytes)} of "
                    f"data (stopped after {_size_text(self.data_bytes)}, at {key}). "
                    "Select fewer values along the dimensions with large chunks "
                    "(Dimension slices), or raise the setting "
                    "scientificDataViewer.remote.maxDownloadMB."
                )
            return buffer

    return RemoteStore(inner)
