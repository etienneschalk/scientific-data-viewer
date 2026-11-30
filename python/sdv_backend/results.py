"""Result and error dataclasses serialized to JSON for the extension."""

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class FileFormatInfo:
    """Information about a supported file format.

    Attributes
    ----------
    extension : str
        File extension (e.g., '.nc', '.zarr')
    display_name : str
        Human-readable format name (e.g., 'NetCDF', 'Zarr')
    available_engines : List[str]
        List of xarray engines that can read this format
    missing_packages : List[str]
        List of required packages that are not installed
    """

    extension: str
    display_name: str
    available_engines: list[str]
    missing_packages: list[str]

    @property
    def is_supported(self) -> bool:
        """Check if the format is supported by any available engine.

        Returns
        -------
        bool
            True if at least one engine is available, False otherwise
        """
        return len(self.available_engines) > 0


@dataclass(frozen=True)
class OpenKwarg:
    """One keyword passed to the open call, for the Troubleshooting section.

    Attributes
    ----------
    name, value
        Keyword and value as passed.
    source : str
        Where it comes from: "viewer default", "setting", "time fallback",
        "raw mode", or a setting name.
    kind : str
        "decoder" (xarray decoder), "backend_kwargs" or "kwarg" (other keyword).
    """

    name: str
    value: Any
    source: str
    kind: str


@dataclass(frozen=True)
class EngineFailure:
    """An engine tried before the one that opened the file, and its error."""

    engine: str
    error: str


@dataclass(frozen=True)
class OpenReport:
    """How the file was opened (Troubleshooting > How this file was opened).

    Attributes
    ----------
    engine : str
        Engine that opened the file.
    function : str
        Function called (``xarray.open_datatree``, ``xarray.open_dataset``,
        ``cdflib.xarray.cdf_to_xarray``).
    raw : bool
        Opened without CF decoding ("Reopen raw").
    call : str
        Python snippet reproducing the call, each keyword commented with its source.
    kwargs : list of OpenKwarg
        Keywords passed; decoders not listed keep the engine default.
    degraded_decoders : list of str
        Decoders turned off by the time fallback (empty when not degraded).
    fallback_reason : str, optional
        Error that triggered the time fallback.
    notes : list of str
        Settings ignored for this engine, post-processing, limits.
    failed_engines : list of EngineFailure
        Engines that failed before ``engine`` opened the file.
    """

    engine: str
    function: str
    raw: bool
    call: str
    kwargs: list[OpenKwarg]
    degraded_decoders: list[str] = field(default_factory=list)
    fallback_reason: str | None = None
    notes: list[str] = field(default_factory=list)
    failed_engines: list[EngineFailure] = field(default_factory=list)


@dataclass(frozen=True)
class VariableInfo:
    """Information about a data variable.

    Attributes
    ----------
    name : str
        Variable name
    dtype : str
        Data type (e.g., 'float64', 'int32')
    shape : List[int]
        Shape of the variable array
    dimensions : List[str]
        Names of the dimensions
    size_bytes : int
        Memory size in bytes
    attributes : Dict[str, Any]
        Variable attributes/metadata
    encoding : Dict[str, Any]
        xarray encoding (dtype, _FillValue, chunks, codecs...); empty when
        showXarrayEncodingAttributes is off
    display_value : Optional[str], optional
        Loaded value(s) as string when size_bytes <= small_variable_bytes (Issue #102; configurable, 0 = disabled).
    flags : Optional[Dict[str, Any]], optional
        CF flags (``flag_values`` / ``flag_masks`` / ``flag_meanings``) as
        ``FlagSpec.to_json()``: kind, one entry per meaning, problems, notes.
        None when the variable has no flag attribute.
    """

    name: str
    dtype: str
    shape: list[int]
    dimensions: list[str]
    size_bytes: int
    attributes: dict[str, Any]
    encoding: dict[str, Any] = field(default_factory=dict)
    display_value: str | None = None
    flags: dict[str, Any] | None = None


@dataclass(frozen=True)
class CoordinateInfo:
    """Information about a coordinate variable.

    Attributes
    ----------
    name : str
        Coordinate name
    dtype : str
        Data type (e.g., 'float64', 'datetime64[ns]')
    shape : List[int]
        Shape of the coordinate array
    dimensions : List[str]
        Names of the dimensions
    size_bytes : int
        Memory size in bytes
    attributes : Dict[str, Any]
        Coordinate attributes/metadata
    encoding : Dict[str, Any]
        xarray encoding (dtype, _FillValue, chunks, codecs...); empty when
        showXarrayEncodingAttributes is off
    display_value : Optional[str], optional
        Loaded value(s) as string when size_bytes <= small_variable_bytes (Issue #102; configurable, 0 = disabled).
    """

    name: str
    dtype: str
    shape: list[int]
    dimensions: list[str]
    size_bytes: int
    attributes: dict[str, Any]
    encoding: dict[str, Any] = field(default_factory=dict)
    display_value: str | None = None


@dataclass(frozen=True)
class FileInfoResult:
    """Complete information about a data file.

    Attributes
    ----------
    format_info : FileFormatInfo
        Detailed format information
    used_engine : str
        xarray engine used to read the file
    open_report : OpenReport, optional
        How the file was opened: engine, keywords and their sources, time fallback
    fileSize : int or None
        File size in bytes; None for a remote store
    xarray_html_repr : str
        HTML representation of the dataset
    xarray_text_repr : str
        Text representation of the dataset
    xarray_show_versions : str
        Version information for all packages
    dimensions_flattened : Dict[str, Dict[str, int]]
        Dimensions for each group (for DataTree support)
    variables_flattened : Dict[str, List[VariableInfo]]
        Variables for each group (for DataTree support)
    coordinates_flattened : Dict[str, List[CoordinateInfo]]
        Coordinates for each group (for DataTree support)
    attributes_flattened : Dict[str, Dict[str, Any]]
        Attributes for each group (for DataTree support)
    encoding_flattened : Dict[str, Dict[str, Any]]
        xarray encoding for each group (absent when showXarrayEncodingAttributes is off)
    xarray_html_repr_flattened : Dict[str, str]
        HTML representation for each group
    xarray_text_repr_flattened : Dict[str, str]
        Text representation for each group
    """

    format_info: FileFormatInfo
    used_engine: str
    fileSize: int | None
    xarray_html_repr: str = field(repr=False)
    xarray_text_repr: str = field(repr=False)
    xarray_show_versions: str
    # For flattented datatrees
    dimensions_flattened: dict[str, dict[str, int]]
    variables_flattened: dict[str, list[VariableInfo]]
    coordinates_flattened: dict[str, list[CoordinateInfo]]
    attributes_flattened: dict[str, dict[str, Any]]
    xarray_html_repr_flattened: dict[str, str] = field(repr=False)
    xarray_text_repr_flattened: dict[str, str] = field(repr=False)
    encoding_flattened: dict[str, dict[str, Any]] = field(default_factory=dict)
    datetime_variables: dict[str, list[dict[str, Any]]] = field(default_factory=dict)
    open_report: OpenReport | None = None

    # Format: {group_name: [{"name": var_name, "min": min_value, "max": max_value}, ...]}


@dataclass(frozen=True)
class FileInfoError:
    """Error information when file processing fails.

    Attributes
    ----------
    error : str
        Error message describing what went wrong
    error_type : str
        Type of error (e.g., 'ImportError', 'FileNotFoundError')
    suggestion : str
        Suggested action to resolve the error
    format_info : FileFormatInfo
        Format information for the file that failed
    xarray_show_versions : str
        Version information for debugging
    """

    error: str
    error_type: str
    suggestion: str
    format_info: FileFormatInfo
    xarray_show_versions: str


@dataclass(frozen=True)
class CreatePlotResult:
    """Result of creating a plot.

    Attributes
    ----------
    plot_data : str
        Base64-encoded PNG image data
    format_info : FileFormatInfo
        File format metadata
    applied_isel_kwargs : dict
        Final applied dimension slices (isel kwargs): an int index, or a slice
        as ``'start:stop[:step]'``
    applied_plot_kwargs : dict
        Kwargs of the xarray plot call (row, col, x, y, cmap, ...)
    plot_layout : dict
        ``PlotLayout.to_json()``: plot kind, each layout choice with its
        source (``user`` or ``auto``), squeezed dimensions and notes on the
        user choices that could not be used
    matplotlib_style : str
        Matplotlib style used for the plot
    variable_path : str
        Variable path that was plotted (e.g. '/temperature')
    """

    plot_data: str = field(repr=False)
    format_info: FileFormatInfo
    applied_isel_kwargs: dict[str, int | str] = field(default_factory=dict)
    applied_plot_kwargs: dict[str, Any] = field(default_factory=dict)
    plot_layout: dict[str, Any] = field(default_factory=dict)
    matplotlib_style: str = ""
    variable_path: str = ""


@dataclass(frozen=True)
class CreatePlotError:
    """Error when creating a plot.

    Attributes
    ----------
    error : str
        Error message describing what went wrong
    """

    error: str
    format_info: FileFormatInfo
