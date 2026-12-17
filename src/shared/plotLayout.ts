/**
 * Plot layout reported by the backend (`PlotLayout.to_json()` in
 * python/sdv_backend/plotting/layout.py), shared by the host, which passes
 * it on, and the webview, which shows it under the plot.
 */

export type PlotLayoutRole =
    | 'row'
    | 'col'
    | 'col_wrap'
    | 'y'
    | 'x'
    | 'hue'
    | 'size'
    | 'aspect'
    | 'bins'
    /** Log scale and its limits (reported, not an xarray kwarg) */
    | 'norm'
    /** CF flag variable drawn by meaning (reported, not an xarray kwarg) */
    | 'flags'
    /** Points hidden by an ancillary flag variable (reported only) */
    | 'hide_flags'
    /** Coastlines and borders over a map: its CRS, or `off` (reported only) */
    | 'basemap';

export interface PlotLayoutChoice {
    role: PlotLayoutRole;
    value: string | number;
    /** `user`: a plot parameter; `auto`: picked by the backend */
    source: 'user' | 'auto';
}

export interface PlotLayoutReport {
    /** `bars`: one bar per meaning of a CF flag variable (instead of a histogram) */
    kind: 'image' | 'line' | 'histogram' | 'bars';
    choices: PlotLayoutChoice[];
    /** Size-1 dimensions dropped (index 0) because no parameter placed them */
    squeezed: string[];
    /** User choices that could not be used, fallbacks, with the reason */
    notes: string[];
}

/** Result of the createPlot request. */
export interface CreatePlotResponse {
    /** Base64 encoded PNG */
    plotData: string;
    layout?: PlotLayoutReport;
    /** Dimension slices applied (isel): index, or slice as "start:stop:step" */
    appliedSlices?: Record<string, number | string>;
}
