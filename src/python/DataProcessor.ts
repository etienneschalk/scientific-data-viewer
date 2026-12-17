import * as vscode from 'vscode';
import * as path from 'path';
import { PythonManager } from './PythonManager';
import { Logger } from '../common/Logger';
import {
    getMatplotlibStyle,
    getSmallVariableBytes,
    getSmallValueDisplayMaxLen,
    getOrderGroupsAlphabetically,
    getShowXarrayEncodingAttributes,
    getNetcdfEngineOrder,
    getShowInheritedCoordinates,
    getFacetgridFigsize,
    getPlotTimeoutMs,
    getRemoteMaxDownloadMB,
    uriRequestsKerchunkOpen,
    getDecodingSettings,
    getEngineBackendKwargs,
    DecodingSettings,
    EngineBackendKwargs,
} from '../common/config';
import { datasetLocation, isRemoteUri } from '../common/remote';
import { CredentialStore } from '../remote/credentials';
import {
    DataInfoPythonResponse,
    CreatePlotPythonResponse,
    PlotOptions,
} from '../types';
import { PerformanceTimer } from '../common/PerformanceTimer';

/** How to open the file: options shared by `info` and `plot`. */
export interface OpenFileOptions {
    convertBandsToVariables?: boolean;
    /** Open without any CF decoding ("Reopen raw" in the viewer) */
    raw?: boolean;
}

/** Decoding flags shared by `info` and `plot` (see `sdv_backend/decoding.py`). */
export interface DecodingCliOptions {
    decoding?: DecodingSettings;
    raw?: boolean;
    engineBackendKwargs?: EngineBackendKwargs;
}

/** Append the decoding flags; settings left at 'default' add nothing. */
export function pushDecodingCliArgs(
    args: string[],
    options: DecodingCliOptions,
): void {
    const decoding = options.decoding;
    if (decoding) {
        const flags: Array<[string, string]> = [
            ['--mask-and-scale', decoding.maskAndScale],
            ['--decode-times', decoding.decodeTimes],
            ['--decode-coords', decoding.decodeCoords],
            ['--use-cftime', decoding.useCftime],
        ];
        for (const [flag, value] of flags) {
            if (value !== 'default') {
                args.push(flag, value);
            }
        }
    }
    if (options.raw) {
        args.push('--raw');
    }
    const kwargs = options.engineBackendKwargs;
    if (kwargs && Object.keys(kwargs).length > 0) {
        args.push('--engine-backend-kwargs', JSON.stringify(kwargs));
    }
}

export interface GetDataInfoCliOptions extends DecodingCliOptions {
    convertBandsToVariables?: boolean;
    smallVariableBytes: number;
    smallValueDisplayMaxLen: number;
    orderGroupsAlphabetically: boolean;
    showXarrayEncodingAttributes: boolean;
    netcdfEngineOrder: string[];
    showInheritedCoordinates: boolean;
    openAsKerchunk?: boolean;
}

/** Build argv for `get_data_info.py info` (exported for unit tests). */
export function buildGetDataInfoCliArgs(
    filePath: string,
    options: GetDataInfoCliOptions,
): string[] {
    const args = ['info', filePath];
    if (options.convertBandsToVariables) {
        args.push('--convert-bands-to-variables');
    }
    args.push('--small-variable-bytes', String(options.smallVariableBytes));
    args.push(
        '--small-value-display-max-len',
        String(options.smallValueDisplayMaxLen),
    );
    if (!options.orderGroupsAlphabetically) {
        args.push('--no-order-groups-alphabetically');
    }
    if (!options.showXarrayEncodingAttributes) {
        args.push('--no-show-xarray-encoding-attributes');
    }
    args.push('--netcdf-engine-order', options.netcdfEngineOrder.join(','));
    if (!options.showInheritedCoordinates) {
        args.push('--no-show-inherited-coordinates');
    }
    if (options.openAsKerchunk) {
        args.push('--open-as-kerchunk');
    }
    pushDecodingCliArgs(args, options);
    return args;
}

export interface CreatePlotCliOptions extends DecodingCliOptions {
    style: string;
    convertBandsToVariables?: boolean;
    netcdfEngineOrder: string[];
    showInheritedCoordinates: boolean;
    openAsKerchunk?: boolean;
    facetgridFigsize?: [number, number] | null;
    /** Remote stores only: download budget of the plot, in MB */
    maxDownloadMB?: number;
}

function isNonEmpty(value: string | null | undefined): value is string {
    return value !== undefined && value !== null && value.trim() !== '';
}

function isPositiveInteger(value: number | null | undefined): value is number {
    return (
        value !== undefined &&
        value !== null &&
        Number.isInteger(value) &&
        value >= 1
    );
}

function isFiniteNumber(value: number | null | undefined): value is number {
    return value !== undefined && value !== null && Number.isFinite(value);
}

/** Build argv for `get_data_info.py plot` (exported for unit tests). */
export function buildCreatePlotCliArgs(
    filePath: string,
    plot: PlotOptions,
    options: CreatePlotCliOptions,
): string[] {
    const args = ['plot', filePath, plot.variable, '--style', options.style];
    if (options.convertBandsToVariables) {
        args.push('--convert-bands-to-variables');
    }
    const stringFlags: Array<[string, string | null | undefined]> = [
        ['--facet-row', plot.facetRow],
        ['--facet-col', plot.facetCol],
        ['--plot-x', plot.plotX],
        ['--plot-y', plot.plotY],
        ['--plot-hue', plot.plotHue],
        ['--cmap', plot.cmap?.trim()],
        ['--norm', plot.norm?.trim()],
        ['--flag-select', plot.flagSelect?.trim()],
        ['--flag-combine', plot.flagCombine?.trim()],
        ['--hide-flags', plot.hideFlags?.trim()],
        ['--basemap', plot.basemap?.trim()],
    ];
    for (const [flag, value] of stringFlags) {
        if (isNonEmpty(value)) {
            args.push(flag, value);
        }
    }
    if (plot.dimensionSlices && Object.keys(plot.dimensionSlices).length > 0) {
        args.push('--dimension-slices', JSON.stringify(plot.dimensionSlices));
    }
    if (plot.colWrap === 'auto') {
        args.push('--col-wrap', 'auto');
    } else if (isPositiveInteger(plot.colWrap)) {
        args.push('--col-wrap', String(plot.colWrap));
    }
    if (plot.xincrease !== undefined && plot.xincrease !== null) {
        args.push('--xincrease', plot.xincrease ? 'true' : 'false');
    }
    if (plot.yincrease !== undefined && plot.yincrease !== null) {
        args.push('--yincrease', plot.yincrease ? 'true' : 'false');
    }
    if (isFiniteNumber(plot.aspect) && plot.aspect > 0) {
        args.push('--aspect', String(plot.aspect));
    }
    if (isFiniteNumber(plot.size) && plot.size > 0) {
        args.push('--size', String(plot.size));
    }
    if (plot.robust === true) {
        args.push('--robust');
    }
    if (isPositiveInteger(plot.bins)) {
        args.push('--bins', String(plot.bins));
    }
    if (isFiniteNumber(plot.vmin)) {
        args.push('--vmin', String(plot.vmin));
    }
    if (isFiniteNumber(plot.vmax)) {
        args.push('--vmax', String(plot.vmax));
    }
    if (plot.addColorbar === false) {
        args.push('--no-add-colorbar');
    }
    if (plot.addLegend === true) {
        args.push('--add-legend');
    }
    if (plot.useFlags === false) {
        args.push('--no-flags');
    }
    args.push('--netcdf-engine-order', options.netcdfEngineOrder.join(','));
    if (!options.showInheritedCoordinates) {
        args.push('--no-show-inherited-coordinates');
    }
    if (options.openAsKerchunk) {
        args.push('--open-as-kerchunk');
    }
    if (options.facetgridFigsize) {
        args.push(
            '--facetgrid-figsize',
            `${options.facetgridFigsize[0]},${options.facetgridFigsize[1]}`,
        );
    }
    pushDecodingCliArgs(args, options);
    if (options.maxDownloadMB !== undefined) {
        args.push('--max-download-mb', String(options.maxDownloadMB));
    }
    return args;
}

/**
 * Upper bound for one `info` subprocess. Loading has no user setting (unlike
 * plotting); this only guards against a hung interpreter or remote store.
 */
export const DATA_INFO_TIMEOUT_MS = 5 * 60 * 1000;

/** Least time a plot of a remote store gets, whatever `plotTimeoutMs` says. */
export const REMOTE_MIN_PLOT_TIMEOUT_MS = 60 * 1000;

export class DataProcessor {
    private readonly scriptPath: string;

    constructor(
        private pythonManager: PythonManager,
        private credentials?: CredentialStore,
    ) {
        this.scriptPath = path.join(
            __dirname,
            '../../../python',
            'get_data_info.py',
        );
    }

    get pythonManagerInstance(): PythonManager {
        return this.pythonManager;
    }

    /** The credentials saved for a remote store, for the backend's environment. */
    private async environmentFor(
        uri: vscode.Uri,
    ): Promise<Record<string, string>> {
        return isRemoteUri(uri) && this.credentials
            ? this.credentials.environmentFor(datasetLocation(uri))
            : {};
    }

    /**
     * Run `get_data_info.py info`. Resolves with the backend response, which
     * may carry a structured `error`; rejects when the subprocess fails.
     * With `operationId`, `abortOperation(operationId)` stops the run.
     */
    async getDataInfo(
        uri: vscode.Uri,
        open: OpenFileOptions = {},
        operationId?: string,
    ): Promise<DataInfoPythonResponse> {
        const timer = new PerformanceTimer('getDataInfo');
        Logger.debug(
            `[DataProcessor] [getDataInfo] Getting data info for file: ${uri.fsPath}`,
        );
        if (!this.pythonManager.ready) {
            throw new Error(
                `Python environment not ready: ${this.pythonManager.notReadyReason ?? 'unknown reason'}`,
            );
        }

        const args = buildGetDataInfoCliArgs(datasetLocation(uri), {
            convertBandsToVariables: open.convertBandsToVariables,
            smallVariableBytes: getSmallVariableBytes(),
            smallValueDisplayMaxLen: getSmallValueDisplayMaxLen(),
            orderGroupsAlphabetically: getOrderGroupsAlphabetically(),
            showXarrayEncodingAttributes: getShowXarrayEncodingAttributes(),
            netcdfEngineOrder: getNetcdfEngineOrder(),
            showInheritedCoordinates: getShowInheritedCoordinates(),
            openAsKerchunk: uriRequestsKerchunkOpen(uri),
            decoding: getDecodingSettings(),
            raw: open.raw,
            engineBackendKwargs: getEngineBackendKwargs(),
        });
        timer.mark('python-args-ready');

        try {
            const pythonResponse = (await this.pythonManager.executePythonFile(
                this.scriptPath,
                args,
                true,
                operationId,
                DATA_INFO_TIMEOUT_MS,
                await this.environmentFor(uri),
            )) as DataInfoPythonResponse;
            timer.finish('getDataInfo');
            return pythonResponse;
        } catch (error) {
            Logger.error(
                `[DataProcessor] [getDataInfo] 🐍 ❌ Error processing data file: ${error}`,
            );
            throw error;
        }
    }

    /**
     * Run `get_data_info.py plot`. `timeoutMs` kills the subprocess even if
     * the webview that asked for the plot is closed.
     */
    async createPlot(
        uri: vscode.Uri,
        plot: PlotOptions,
        open: OpenFileOptions = {},
        timeoutMs: number = getPlotTimeoutMs(),
    ): Promise<CreatePlotPythonResponse> {
        if (!this.pythonManager.ready) {
            throw new Error(
                `Python environment not ready: ${this.pythonManager.notReadyReason ?? 'unknown reason'}`,
            );
        }

        const style = getMatplotlibStyle();
        const remote = isRemoteUri(uri);
        const args = buildCreatePlotCliArgs(datasetLocation(uri), plot, {
            style,
            convertBandsToVariables: open.convertBandsToVariables,
            netcdfEngineOrder: getNetcdfEngineOrder(),
            showInheritedCoordinates: getShowInheritedCoordinates(),
            openAsKerchunk: uriRequestsKerchunkOpen(uri),
            facetgridFigsize: getFacetgridFigsize(),
            decoding: getDecodingSettings(),
            raw: open.raw,
            engineBackendKwargs: getEngineBackendKwargs(),
            maxDownloadMB: remote ? getRemoteMaxDownloadMB() : undefined,
        });
        // A remote plot downloads its data first: 64 MB took 45 s from one server
        if (remote) {
            timeoutMs = Math.max(timeoutMs, REMOTE_MIN_PLOT_TIMEOUT_MS);
        }

        Logger.info(
            `[DataProcessor] [createPlot] Creating plot for variable '${plot.variable}' with style '${style}' (operation: ${plot.operationId ?? 'none'}, timeout: ${timeoutMs}ms)`,
        );
        try {
            return (await this.pythonManager.executePythonFile(
                this.scriptPath,
                args,
                true,
                plot.operationId,
                timeoutMs,
                await this.environmentFor(uri),
            )) as CreatePlotPythonResponse;
        } catch (error) {
            Logger.error(
                `[DataProcessor] [createPlot] Error creating plot: ${error}`,
            );
            throw error;
        }
    }

    /**
     * Abort a running backend operation (a plot, or an info run started with
     * an operation id)
     * @returns true if the operation was aborted, false otherwise
     */
    abortOperation(operationId: string): boolean {
        Logger.info(
            `[DataProcessor] [abortOperation] Aborting operation: ${operationId}`,
        );
        return this.pythonManager.abortProcess(operationId);
    }
}
