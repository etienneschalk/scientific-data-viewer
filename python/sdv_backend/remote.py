"""Remote Zarr stores, opened by URL (HTTPS, S3 and Google Cloud Storage).

Anonymous ``s3://`` and ``gs://`` objects are plain HTTPS, so a store is read
through fsspec's HTTP file system (aiohttp), with no cloud SDK. Credentials the
user saved for a store (``Credentials``) add an Authorization header, or sign
S3 requests through obstore. Measurements and choices:
``docs/design/REMOTE_ZARR.md``.
"""

import base64
import inspect
import json
import math
import os
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Hashable, Mapping
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import xarray as xr

from sdv_backend._bootstrap import keep_secret, logger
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
# Credentials of the store opened, set by the extension from its secret storage
CREDENTIALS_ENV = "SDV_REMOTE_CREDENTIALS"
# Bearer token, user and password (HTTP Basic), S3 access keys (signed requests)
CREDENTIAL_KINDS: tuple[str, ...] = ("token", "basic", "s3")
ADD_CREDENTIALS = "Scientific Data Viewer: Add Credentials for a Remote Store..."
# Microsoft Planetary Computer: anonymous read tokens for its Azure containers
AZURE_BLOB_HOST = ".blob.core.windows.net"
PLANETARY_COMPUTER_TOKEN = (
    "https://planetarycomputer.microsoft.com/api/sas/v1/token/{account}/{container}"
)
# Without them, xarray reads every 1D coordinate at open time to build its
# indexes: 31 s and 1,297 requests for AWS MUR SST, 0.8 s and 6 without.
# Nothing in the viewer selects by label, so no index is needed (xarray >= 2025.7.1).
_NO_DEFAULT_INDEXES: dict[str, bool] = (
    {"create_default_indexes": False}
    if "create_default_indexes" in inspect.signature(xr.open_datatree).parameters
    else {}
)


@dataclass(frozen=True)
class Credentials:
    """What the user saved for one target (``credential_target``), from VS
    Code's secret storage. Sent to the store of that target only; the secret is
    in no repr, message or log line."""

    target: str
    kind: str  # one of CREDENTIAL_KINDS
    secret: str = field(repr=False)  # token, password or S3 secret access key
    user: str = ""  # HTTP Basic user, S3 access key id
    region: str = ""  # S3 only; empty: the bucket's (AWS) or us-east-1


@dataclass(frozen=True)
class RemoteUrl:
    """A remote Zarr store: the data location when it is a URL, not a path."""

    url: str
    # Plots only: data bytes a plot may download before it is stopped
    max_download_bytes: int | None = None
    credentials: Credentials | None = None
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


class RemoteReadError(Exception):
    """A failed request of a remote store, with its status and URL only.

    aiohttp's error holds the request headers (the Authorization of saved
    credentials) in its repr, and the query (a Planetary Computer token) in its
    message: neither may reach a log line or the plot error.
    """

    def __init__(self, status: int | None, url: str) -> None:
        super().__init__(f"HTTP {status} for {url}")
        self.status = status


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


def credential_target(url: str) -> str:
    """What credentials are saved for: ``s3://bucket``, ``gs://bucket`` or
    ``https://host[:port]``, the same in the extension (``credentialTarget``).
    One bucket or one server: credentials never go to another host."""
    parts = urllib.parse.urlsplit(url.strip())
    scheme = "gs" if parts.scheme.lower() == "gcs" else parts.scheme.lower()
    return f"{scheme}://{parts.netloc.rpartition('@')[2].lower()}"


def credentials_for(url: str) -> Credentials | None:
    """The credentials the extension passed for ``url`` (``CREDENTIALS_ENV``),
    or None. It passes those of the URL's target only; others are ignored.

    Read once, then removed from the environment: no process this one starts
    inherits them."""
    text = os.environ.pop(CREDENTIALS_ENV, None)
    if not text:
        return None
    try:
        data = json.loads(text)
        credentials = Credentials(
            target=str(data["target"]),
            kind=str(data["kind"]),
            secret=str(data["secret"]),
            user=str(data.get("user") or ""),
            region=str(data.get("region") or ""),
        )
    except (ValueError, KeyError, TypeError, AttributeError):
        logger.warning("Saved credentials ignored: not in the expected form")
        return None
    keep_secret(credentials.secret)
    keep_secret(_basic_value(credentials.user, credentials.secret))
    if (
        credentials.kind not in CREDENTIAL_KINDS
        or credentials.target != credential_target(url)
    ):
        logger.warning(
            f"Credentials for {credentials.target} ({credentials.kind}) ignored "
            f"for {url}"
        )
        return None
    if not cleartext_allowed(credentials):
        logger.warning(
            f"Credentials for {credentials.target} ({credentials.kind}) ignored: "
            "a token or a password goes over http:// to this machine only"
        )
        return None
    return credentials


def cleartext_allowed(credentials: Credentials) -> bool:
    """False for a token or a password to send over ``http://`` to another
    machine: it would cross the network in clear text (S3 keys only sign the
    requests). Same rule as ``cleartextAllowed`` in the extension."""
    if credentials.kind == "s3" or not credentials.target.startswith("http://"):
        return True
    host = urllib.parse.urlsplit(credentials.target).hostname or ""
    return host in ("localhost", "::1") or host.startswith("127.")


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


Selection = Mapping[Hashable, int | slice]


def estimate_bytes(var: xr.DataArray, isel: Selection) -> int | None:
    """Bytes of the chunks ``var.isel(isel)`` touches, or None without a chunk grid.

    Uncompressed, in the stored dtype: an upper bound of the download
    (compression, and chunks never written because they hold only the fill
    value, make it smaller). zarr reads whole chunks: one value of a chunk
    costs all of it.
    """
    chunks = var.encoding.get("chunks")
    if not chunks or len(chunks) != var.ndim:
        return None
    size = np.dtype(var.encoding.get("dtype", var.dtype)).itemsize
    for dim, chunk in zip(var.dims, chunks, strict=True):
        size *= len(np.unique(_selected(var, isel, dim) // chunk)) * chunk
    return int(size)


def download_budget_refusal(
    location: RemoteUrl,
    var: xr.DataArray,
    isel: Selection,
    siblings: Mapping[str, xr.DataArray] | None = None,
) -> str | None:
    """Why a plot of ``var.isel(isel)`` is refused before anything is read, or None.

    The refusal lists cheaper plots that fit the budget, in the syntax of the
    Dimension slices fields. ``siblings``: the same variable in other groups,
    by path (``same_variable_elsewhere``).
    """
    limit = location.max_download_bytes
    size = estimate_bytes(var, isel)
    if limit is None or size is None or size <= limit:
        return None
    chunk_shape = " x ".join(map(str, var.encoding["chunks"]))
    dims = ", ".join(map(str, var.dims))
    raise_setting = "raise the setting scientificDataViewer.remote.maxDownloadMB."
    cheaper = [
        f"- {text}: about {_size_text(cost)}"
        for text, cost in _cheaper_plots(var, isel, limit, siblings or {})
    ]
    # Nothing cheaper only when one chunk is already above the budget
    chunk_size = estimate_bytes(var, dict.fromkeys(var.dims, 0)) or 0
    advice = (
        ["Cheaper plots within the budget:", *cheaper, f"Or {raise_setting}"]
        if cheaper
        else [
            f"One chunk alone holds {_size_text(chunk_size)}: no plot of "
            f"{var.name} fits the budget. To plot it, {raise_setting}"
        ]
    )
    return "\n".join(
        [
            f"This plot would read about {_size_text(size)} of data, above the "
            f"download budget of {_size_text(limit)}. The chunks of {var.name} hold "
            f"{chunk_shape} values ({dims}), and every chunk the selection touches "
            "is read in full.",
            *advice,
        ]
    )


def same_variable_elsewhere(
    tree: xr.DataTree, group: str, name: str
) -> dict[str, xr.DataArray]:
    """The variable ``name`` in the sibling groups of ``group``, by path: the
    other resolutions of an EOPF product (``r10m``, ``r20m``, ``r60m``), the
    levels of a multiscale pyramid."""
    node = tree[group]
    if node.parent is None:
        return {}
    return {
        f"{child.path}/{name}": child[name]
        for child in node.parent.children.values()
        if child.name != node.name and name in child.data_vars
    }


def _cheaper_plots(
    var: xr.DataArray,
    isel: Selection,
    limit: int,
    siblings: Mapping[str, xr.DataArray],
) -> list[tuple[str, int]]:
    """Plots that read at most ``limit`` bytes: (what to type, bytes) each.

    Tried in turn: one map of the last two dimensions left (the others at
    their first selected index); one series along each of the others, and
    along each dimension set to one index whose chunks are longer (a map of it
    reads chunk-many maps: GFS, 105 forecast steps per chunk), the map at its
    centre; a window of whole chunks centred in the selection; the same
    variable in another group, with the selection of the dimensions it shares,
    largest first: the finest overview level that fits (``r60m`` before
    ``r120m``, which sorts first by name).
    """
    chunks = dict(zip(var.dims, var.encoding["chunks"], strict=True))
    free = [
        dim
        for dim in var.dims
        if not isinstance(isel.get(dim), int) and len(_selected(var, isel, dim)) > 1
    ]
    leading, mapped = free[:-2], free[-2:]
    first = {dim: int(_selected(var, isel, dim)[0]) for dim in leading}
    centre = {}
    for dim in mapped:
        indices = _selected(var, isel, dim)
        centre[dim] = int(indices[len(indices) // 2])
    candidates: list[tuple[str, Selection]] = []
    if leading:
        candidates.append((f"one map of ({mapped[0]}, {mapped[1]})", first))
    for dim in var.dims:
        if dim in leading:
            whole = {}
        elif isinstance(isel.get(dim), int) and chunks[dim] > 1:
            whole = {dim: slice(0, var.sizes[dim])}
        else:
            continue
        others = {d: i for d, i in first.items() if d != dim}
        candidates.append((f"one series along {dim}", {**others, **centre, **whole}))
    plot = {**isel, **first}
    window = _window(var, plot, mapped, limit)
    if window:
        shape = " x ".join(str(s.stop - s.start) for s in window.values())
        candidates.append((f"a window of {shape} values", {**plot, **window}))
    found = []
    for what, change in candidates:
        cost = estimate_bytes(var, {**isel, **change})
        if cost is not None and cost <= limit:
            ordered = {dim: change[dim] for dim in var.dims if dim in change}
            found.append((f"{_selection_text(ordered, isel)} ({what})", cost))
    levels = []
    for path, other in siblings.items():
        shared = {d: s for d, s in isel.items() if other.sizes.get(d) == var.sizes[d]}
        cost = estimate_bytes(other, shared)
        if cost is not None and cost <= limit:
            levels.append((f"{path} (the same variable in another group)", cost))
    return found + sorted(levels, key=lambda level: -level[1])


def _window(
    var: xr.DataArray, isel: Selection, dims: list[Hashable], limit: int
) -> dict[Hashable, slice] | None:
    """The largest window of whole chunks along ``dims`` that ``limit`` allows,
    centred in the selection, close to a square; None when the selection
    already fits or one chunk is too much."""
    size = estimate_bytes(var, isel)
    if not dims or size is None or size <= limit:
        return None
    tile = estimate_bytes(var, {**isel, **dict.fromkeys(dims, 0)})
    count = limit // tile if tile else 0
    if count < 1:
        return None
    chunks = dict(zip(var.dims, var.encoding["chunks"], strict=True))
    touched = {dim: np.unique(_selected(var, isel, dim) // chunks[dim]) for dim in dims}
    widths = {dims[0]: min(len(touched[dims[0]]), math.isqrt(count))}
    if len(dims) == 1:
        widths[dims[0]] = min(len(touched[dims[0]]), count)
    else:
        widths[dims[1]] = min(len(touched[dims[1]]), count // widths[dims[0]])
        # The second dimension too short for its share: the first takes the rest
        widths[dims[0]] = min(len(touched[dims[0]]), count // widths[dims[1]])
    window = {}
    for dim in dims:
        ids = touched[dim]
        start = int(ids[(len(ids) - widths[dim]) // 2]) * chunks[dim]
        stop = min(start + widths[dim] * chunks[dim], var.sizes[dim])
        window[dim] = slice(start, stop)
    return window


def _selected(var: xr.DataArray, isel: Selection, dim: Hashable) -> np.ndarray:
    """The indices of ``dim`` that ``isel`` selects."""
    return np.atleast_1d(np.arange(var.sizes[dim])[isel.get(dim, slice(None))])


def _selection_text(change: Selection, isel: Selection) -> str:
    """``{'time': 0, 'x': slice(10, 20)}`` -> 'time = 0, x = 10:20', the
    selections that differ from ``isel``."""
    return ", ".join(
        f"{dim} = {value.start}:{value.stop}"
        if isinstance(value, slice)
        else f"{dim} = {value}"
        for dim, value in change.items()
        if isel.get(dim) != value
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
    opening shows it (never a secret)."""
    from zarr.storage import FsspecStore

    credentials = location.credentials
    if credentials and credentials.kind == "s3":
        inner, url = _s3_store(store_root_url(location.url), credentials)
        how = f"obstore S3, credentials of {credentials.target}"
    else:
        url = public_https_url(store_root_url(location.url))
        # A store opened with credentials is not one of Planetary Computer
        params = {} if credentials else planetary_computer_params(url)
        # trust_env (below) would also make aiohttp send the passwords of
        # ~/.netrc to the hosts named there, after a redirect too: the viewer
        # sends only the credentials saved in it
        os.environ["NETRC"] = os.devnull
        inner = FsspecStore.from_url(
            url,
            read_only=True,
            storage_options={
                # aiohttp reads HTTPS_PROXY / NO_PROXY only when asked to
                "client_kwargs": {"trust_env": True},
                # aiohttp drops Authorization on a redirect to another host
                "headers": {"User-Agent": USER_AGENT, **_authorization(credentials)},
                # Added to every request of this store's file system, and no other
                "params": params,
            },
        )
        how = (
            f"fsspec HTTP, credentials of {credentials.target}"
            if credentials
            else "fsspec HTTP, Planetary Computer token"
            if params
            else "fsspec HTTP"
        )
    logger.info(f"Opening remote Zarr store {url}")
    store = _remote_store(inner, url, location.max_download_bytes)
    return store, dict(_NO_DEFAULT_INDEXES), f"{url!r}  # remote store ({how})"


def _authorization(credentials: Credentials | None) -> dict[str, str]:
    """The Authorization header of a token or a user and password."""
    if credentials is None:
        return {}
    if credentials.kind == "token":
        return {"Authorization": f"Bearer {credentials.secret}"}
    return {
        "Authorization": f"Basic {_basic_value(credentials.user, credentials.secret)}"
    }


def _basic_value(user: str, password: str) -> str:
    """The value of an HTTP Basic Authorization header, after ``Basic``."""
    return base64.b64encode(f"{user}:{password}".encode()).decode()


def _s3_store(url: str, credentials: Credentials) -> tuple[Any, str]:
    """A zarr store signing its S3 requests with the user's access keys
    (obstore), and its HTTPS URL. ``s3://bucket/key`` is on AWS (region of the
    bucket unless given); ``https://endpoint/bucket/key`` on an S3-compatible
    service (CDSE, MinIO...), path style."""
    try:
        from obstore.store import S3Store
    except ImportError as exc:
        raise RemoteOpenError(
            f"Opening {url} with S3 keys needs the Python package obstore.",
            "Install it (pip install obstore), or use the extension's own "
            "environment, which has it.",
        ) from exc
    try:
        from zarr.storage import ObjectStore
    except ImportError as exc:  # zarr-python before 3.0.7
        raise RemoteOpenError(
            f"Opening {url} with S3 keys needs zarr-python 3.0.7 or later.",
            'Upgrade it (pip install "zarr>=3.0.7"), or use the extension\'s own '
            "environment.",
        ) from exc
    parts = urllib.parse.urlsplit(url)
    if parts.scheme.lower() == "s3":
        bucket, key = parts.netloc, parts.path.strip("/")
        region = credentials.region or s3_bucket_region(bucket)
        endpoint = f"https://s3.{region}.amazonaws.com"
    else:
        bucket, _, key = parts.path.strip("/").partition("/")
        region = credentials.region or "us-east-1"
        endpoint = f"{parts.scheme}://{parts.netloc}"
    store = S3Store(
        bucket,
        prefix=key or None,
        endpoint=endpoint,
        region=region,
        access_key_id=credentials.user,
        secret_access_key=credentials.secret,
        # Path style, as for anonymous stores: bucket names with dots break
        # the virtual-host TLS certificate
        virtual_hosted_style_request=False,
        client_options={
            "allow_http": endpoint.startswith("http:"),
            "user_agent": USER_AGENT,
        },
    )
    return ObjectStore(store, read_only=True), f"{endpoint}/{bucket}/{key}"


def _http_status(exc: BaseException) -> int | None:
    """HTTP status of a failed request: aiohttp's ``status``, or the error
    class of obstore (not imported: it may be missing)."""
    status = getattr(exc, "status", None)
    if status is None:
        return {"PermissionDeniedError": 403, "UnauthenticatedError": 401}.get(
            type(exc).__name__
        )
    return status


def planetary_computer_params(https_url: str) -> dict[str, str]:
    """Query parameters that sign the requests to a store of Microsoft
    Planetary Computer, or {} for any other store.

    Its data is in Azure Blob Storage accounts that refuse anonymous reads
    (HTTP 409); Planetary Computer gives anyone a read token for one account
    and container, valid about 45 minutes. The token is asked only after the
    store refused an anonymous request, so a public store never reaches
    Microsoft, and it is sent only to that store.
    """
    container = _azure_container(https_url)
    if container is None or _status(https_url) not in (401, 403, 409):
        return {}
    account, name = container
    url = PLANETARY_COMPUTER_TOKEN.format(account=account, container=name)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=30) as answer:
            token = json.load(answer)["token"]
    except (OSError, ValueError, KeyError) as exc:
        # Not a Planetary Computer container (404): opening reports the refusal
        logger.warning(f"No Planetary Computer token from {url}: {exc!r}")
        return {}
    logger.info(f"Requests to {account}{AZURE_BLOB_HOST} signed (Planetary Computer)")
    params = dict(urllib.parse.parse_qsl(token))
    # The signature, as written and as in the URL of a request (the other
    # parameters are its version, rights and dates)
    keep_secret(params.get("sig", ""))
    keep_secret(urllib.parse.quote(params.get("sig", ""), safe="/"))
    return params


def _azure_container(https_url: str) -> tuple[str, str] | None:
    """(account, container) of an Azure Blob Storage URL, else None."""
    parts = urllib.parse.urlsplit(https_url)
    host = parts.hostname or ""
    if not host.endswith(AZURE_BLOB_HOST):
        return None
    return host.removesuffix(AZURE_BLOB_HOST), parts.path.strip("/").split("/")[0]


def _status(url: str) -> int | None:
    """HTTP status of an anonymous HEAD request; None when nothing answers."""
    request = urllib.request.Request(
        url, method="HEAD", headers={"User-Agent": USER_AGENT}
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as answer:
            return answer.status
    except urllib.error.HTTPError as exc:
        return exc.code
    except OSError:
        return None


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
    status = _http_status(exc)
    refused = status in (401, 403, 409) or (
        isinstance(exc, not_found) and store.forbidden and not store.found
    )
    wrong_path = (
        "Some object stores also answer 403 for a path that does not exist: "
        "check the URL."
    )
    target = credential_target(url)
    if refused and location.credentials:
        return RemoteOpenError(
            f"{host} refused the credentials saved for {target} "
            f"(HTTP {status or 403}) to {url}.",
            f"Check them: {ADD_CREDENTIALS} replaces them, Remove Credentials "
            f"for a Remote Store... deletes them. {wrong_path}",
        )
    if refused:
        return RemoteOpenError(
            f"{host} refused anonymous access (HTTP {status or 403}) to {url}.",
            f"If you have access to it, save credentials for {target}: "
            f"Add credentials on this page, or {ADD_CREDENTIALS} (a token, a user "
            f"and password, or S3 keys). {wrong_path}",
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
                status = _http_status(exc)
                if status == 403:
                    self.forbidden.add(key)
                    return None
                if hasattr(exc, "request_info"):  # aiohttp: see RemoteReadError
                    raise RemoteReadError(status, f"{self.https_url}/{key}") from None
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
