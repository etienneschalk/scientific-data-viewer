"""Tests for minimum package version handling (xarray 2026 requires zarr >= 3)."""

from __future__ import annotations

from importlib.metadata import PackageNotFoundError

import pytest

from sdv_backend.environment import packages
from sdv_backend.environment.engines import get_available_engines, get_missing_packages
from sdv_backend.environment.packages import (
    check_package_is_usable,
    get_package_requirement,
)


def test_get_package_requirement_includes_minimum_version() -> None:
    assert get_package_requirement("zarr") == "zarr>=3"


def test_get_package_requirement_without_minimum_is_bare_name() -> None:
    assert get_package_requirement("h5py") == "h5py"


@pytest.mark.parametrize("installed", ["2.18.4", "2.18.4.dev0"])
def test_zarr_below_minimum_is_not_usable(
    monkeypatch: pytest.MonkeyPatch, installed: str
) -> None:
    monkeypatch.setattr(packages, "package_version", lambda _name: installed)

    assert check_package_is_usable("zarr") is False
    assert get_available_engines(".zarr") == []
    assert get_missing_packages(".zarr") == ["zarr>=3"]


@pytest.mark.parametrize("installed", ["3.0.0", "3.1.3", "4.0.0"])
def test_zarr_at_or_above_minimum_is_usable(
    monkeypatch: pytest.MonkeyPatch, installed: str
) -> None:
    monkeypatch.setattr(packages, "package_version", lambda _name: installed)

    assert check_package_is_usable("zarr") is True
    assert get_available_engines(".zarr") == ["zarr"]
    assert get_missing_packages(".zarr") == []


def test_unparseable_version_is_assumed_usable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(packages, "package_version", lambda _name: "unknown")

    assert check_package_is_usable("zarr") is True


def test_missing_distribution_metadata_is_assumed_usable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def raise_not_found(_name: str) -> str:
        raise PackageNotFoundError(_name)

    monkeypatch.setattr(packages, "package_version", raise_not_found)

    assert check_package_is_usable("zarr") is True


def test_uninstalled_package_is_not_usable(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(packages, "find_spec", lambda _name: None)

    assert check_package_is_usable("zarr") is False


@pytest.mark.parametrize("installed", ["2024.10.0", "2025.1.2"])
def test_zarr_needs_xarray_2025_3(
    monkeypatch: pytest.MonkeyPatch, installed: str
) -> None:
    # Older xarray cannot open a Zarr store with zarr-python 3 (AttributeError)
    monkeypatch.setattr("xarray.__version__", installed)

    assert get_available_engines(".zarr") == []
    assert get_missing_packages(".zarr") == ["xarray>=2025.3"]
    assert "netcdf4" in get_available_engines(".nc")  # other engines unchanged


@pytest.mark.parametrize("installed", ["2025.3.0", "2026.7.0"])
def test_zarr_with_xarray_2025_3_or_later(
    monkeypatch: pytest.MonkeyPatch, installed: str
) -> None:
    monkeypatch.setattr("xarray.__version__", installed)

    assert get_available_engines(".zarr") == ["zarr"]
    assert get_missing_packages(".zarr") == []
