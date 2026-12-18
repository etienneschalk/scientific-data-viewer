/**
 * The cockpit's state from what the host holds (docs/design/COCKPIT.md
 * § 4.3): pure, no VS Code API, so each lamp rule is tested alone. The
 * healthcheck report gives Packages and Formats (they need Python); the other
 * lamps follow the free sources at once.
 */
import {
    FORMAT_ENGINES,
    HealthcheckReport,
    HealthcheckResult,
} from '../common/HealthcheckManager';
import type { RunningOperation } from '../python/PythonManager';
import { CockpitRun, CockpitState, Lamp, LampLevel } from '../shared/cockpit';
import type { EnvironmentSource } from '../types';

export interface CockpitSources {
    python: {
        initialized: boolean;
        /** An initialisation runs (refresh, rebuild of the own environment) */
        initializing: boolean;
        ready: boolean;
        source: EnvironmentSource | null;
        path: string | null;
        notReadyReason: string | null;
        /** useExtensionOwnEnvironment is on */
        ownEnvironmentWanted: boolean;
        /** Why the own environment is not used although wanted */
        ownEnvironmentIssue: string | null;
        /** ENVIRONMENT_REVISION recorded in the own environment */
        revision: number | null;
    };
    /** Last healthcheck; null before the first one ends */
    report: HealthcheckReport | null;
    checking: boolean;
    checkedAt: number | null;
    viewers: { open: number; withErrors: string[] };
    errorsLast24h: number;
    catalogs: number;
    credentialTargets: string[];
    runs: RunningOperation[];
    devMode: boolean;
    /** Home folder, written ~ in what the page shows */
    home: string;
}

/** Above it, the Viewers lamp warns (same threshold as the healthcheck). */
const MANY_VIEWERS = 10;
/** The backend commands of the viewers: listed under Running, with Stop */
const VIEWER_RUNS = new Set(['info', 'plot']);

/** Format each engine reads, for the tooltip of the Formats lamp. */
const ENGINE_FORMATS: Record<string, string> = {
    netcdf4: 'NetCDF, HDF5',
    h5netcdf: 'NetCDF-4, HDF5',
    scipy: 'NetCDF-3',
    zarr: 'Zarr',
    cfgrib: 'GRIB',
    rasterio: 'GeoTIFF, JPEG-2000',
    cdflib: 'CDF',
};

/** Where the interpreter comes from, short: the readout fits a side bar */
const SOURCE_LABELS: Record<EnvironmentSource, string> = {
    'own-uv-env': 'uv environment',
    'python-extension': 'Python extension',
    override: 'override setting',
    system: 'system Python',
};

const LEVEL: Record<HealthcheckResult['status'], LampLevel> = {
    healthy: 'off',
    warning: 'warning',
    error: 'error',
};

export function cockpitState(sources: CockpitSources): CockpitState {
    const lamps = [
        pythonLamp(sources),
        packagesLamp(sources),
        formatsLamp(sources),
        viewersLamp(sources),
        errorsLamp(sources),
        remoteLamp(sources),
    ];
    return {
        lamps,
        readouts: readouts(sources),
        readoutsTooltip: sources.python.path
            ? `Interpreter: ${withTilde(sources.python.path, sources.home)}`
            : 'No interpreter',
        checkedAt: sources.checkedAt,
        checking: sources.checking,
        credentials: sources.credentialTargets.length,
        devMode: sources.devMode,
        runs: listedRuns(sources.runs),
    };
}

/** Lamps that ask for the user: the badge of the view title. */
export function litCount(state: CockpitState): number {
    return state.lamps.filter(
        (lamp) => lamp.level === 'warning' || lamp.level === 'error',
    ).length;
}

/** The packages the check found missing, core first; none before a check. */
export function missingPackages(report: HealthcheckReport | null): string[] {
    const availability = report?.packages?.availability ?? {};
    return Object.keys(availability).filter((pkg) => !availability[pkg]);
}

/** Missing packages that provide a format engine. */
export function missingEnginePackages(
    report: HealthcheckReport | null,
): string[] {
    const missing = missingPackages(report);
    return [...new Set(Object.values(FORMAT_ENGINES))].filter((pkg) =>
        missing.includes(pkg),
    );
}

function pythonLamp({ python }: CockpitSources): Lamp {
    const lamp = (
        level: LampLevel,
        message: string,
        details: string[] = [],
    ): Lamp => ({ id: 'python', label: 'Python', level, message, details });
    if (python.initializing || !python.initialized) {
        return lamp('busy', 'Setting up the Python environment...');
    }
    if (!python.path || !python.ready) {
        return {
            ...lamp(
                'error',
                python.path
                    ? 'Python environment not ready'
                    : 'No Python interpreter found',
                python.notReadyReason ? [python.notReadyReason] : [],
            ),
            action: 'setUpPython',
            actionLabel: 'Getting Started: Set up Python',
        };
    }
    if (python.ownEnvironmentWanted && python.source !== 'own-uv-env') {
        return {
            ...lamp('warning', "The extension's own environment is not used", [
                python.ownEnvironmentIssue ??
                    'The override interpreter takes precedence over it.',
                `In use: ${SOURCE_LABELS[python.source ?? 'system']}.`,
            ]),
            action: 'manageEnvironment',
            actionLabel: 'Manage Extension Virtual Environment',
        };
    }
    return lamp(
        'off',
        `Python ready (${SOURCE_LABELS[python.source ?? 'system']})`,
    );
}

/** Packages and Formats: from the healthcheck, dark without an interpreter. */
function checkedLamp(
    sources: CockpitSources,
    id: 'packages' | 'formats',
    label: string,
    component: (report: HealthcheckReport) => HealthcheckResult,
    toInstall: string[],
    details: string[],
): Lamp {
    const lamp = (level: LampLevel, message: string): Lamp => ({
        id,
        label,
        level,
        message,
        details: [],
    });
    if (!sources.python.path) {
        return lamp('off', 'Not checked: no Python interpreter');
    }
    if (!sources.report) {
        return sources.checking
            ? lamp('busy', 'Checking the packages...')
            : lamp('off', 'Not checked yet');
    }
    const result = component(sources.report);
    const level = LEVEL[result.status];
    if (level === 'off') {
        return lamp('off', result.message);
    }
    return {
        ...lamp(level, result.message),
        details,
        ...(toInstall.length > 0
            ? {
                  action: 'installMissing' as const,
                  actionLabel: `Install Python Packages: ${toInstall.join(', ')}`,
              }
            : {
                  action: 'showLogs' as const,
                  actionLabel: 'Show Extension Logs',
              }),
    };
}

function packagesLamp(sources: CockpitSources): Lamp {
    return checkedLamp(
        sources,
        'packages',
        'Packages',
        (report) => report.components.dependencies,
        missingPackages(sources.report),
        [],
    );
}

function formatsLamp(sources: CockpitSources): Lamp {
    const availability = sources.report?.packages?.availability ?? {};
    const lost = Object.entries(FORMAT_ENGINES)
        .filter(([, pkg]) => availability[pkg] === false)
        .map(
            ([engine, pkg]) =>
                `${ENGINE_FORMATS[engine]}: ${engine} engine (${pkg} missing)`,
        );
    return checkedLamp(
        sources,
        'formats',
        'Formats',
        (report) => report.components.supportedFormats,
        missingEnginePackages(sources.report),
        lost,
    );
}

function viewersLamp({ viewers, runs }: CockpitSources): Lamp {
    const lamp = (
        level: LampLevel,
        message: string,
        details: string[] = [],
    ): Lamp => ({
        id: 'viewers',
        label: 'Viewers',
        level,
        message,
        details,
    });
    const open = `${viewers.open} viewer${viewers.open === 1 ? '' : 's'} open`;
    if (viewers.withErrors.length > 0) {
        return {
            ...lamp(
                'warning',
                `${viewers.withErrors.length} of ${open} with an error`,
                viewers.withErrors,
            ),
            action: 'revealViewer',
            actionLabel: `Show ${viewers.withErrors[0]}`,
        };
    }
    if (viewers.open > MANY_VIEWERS) {
        return lamp('warning', `${open}: close the ones you do not use`);
    }
    const running = listedRuns(runs).filter((run) =>
        VIEWER_RUNS.has(run.kind),
    ).length;
    if (running > 0) {
        return lamp(
            'busy',
            `${open}, ${running} Python run${running === 1 ? '' : 's'} in progress`,
        );
    }
    return lamp('off', viewers.open > 0 ? open : 'No viewer open');
}

function errorsLamp({ errorsLast24h, report }: CockpitSources): Lamp {
    // Memory and configuration have no lamp of their own: named here (§ 4.3)
    const others = report
        ? [report.components.memory, report.components.configuration].filter(
              (result) => result.status !== 'healthy',
          )
        : [];
    const details = others.map((result) => result.message);
    const memory = report?.components.memory;
    if (errorsLast24h > 0 || memory?.status === 'warning') {
        return {
            id: 'errors',
            label: 'Errors',
            level: 'warning',
            message:
                errorsLast24h > 0 || !memory
                    ? `${errorsLast24h} error${errorsLast24h === 1 ? '' : 's'} in the last 24 h`
                    : memory.message,
            details,
            // The report lists each recorded error, with its operation and time
            action: 'healthcheck',
            actionLabel: 'Run Healthcheck (lists the errors)',
        };
    }
    return {
        id: 'errors',
        label: 'Errors',
        level: 'off',
        message: 'No error in the last 24 h',
        details,
    };
}

function remoteLamp({ catalogs, credentialTargets }: CockpitSources): Lamp {
    const credentials =
        credentialTargets.length > 0
            ? [`Credentials saved for: ${credentialTargets.join(', ')}`]
            : [];
    if (catalogs === 0) {
        return {
            id: 'remote',
            label: 'Remote',
            level: 'warning',
            message: 'No STAC catalog in scientificDataViewer.remote.catalogs',
            details: credentials,
            action: 'addCatalog',
            actionLabel: 'Add STAC Catalog...',
        };
    }
    return {
        id: 'remote',
        label: 'Remote',
        level: 'off',
        message: `${catalogs} STAC catalog${catalogs === 1 ? '' : 's'}`,
        details: credentials,
    };
}

function readouts(sources: CockpitSources): [string, string] {
    const { python, report } = sources;
    if (!python.path) {
        return ['No Python interpreter', ''];
    }
    const version = report?.packages?.python;
    const revision =
        python.source === 'own-uv-env' && python.revision !== null
            ? `, revision ${python.revision}`
            : '';
    const first = `Python${version ? ` ${version}` : ''} · ${
        SOURCE_LABELS[python.source ?? 'system']
    }${revision}`;
    if (!report?.packages) {
        return [first, sources.checking ? 'Checking the packages...' : ''];
    }
    const { availability, versions } = report.packages;
    const engines = Object.values(FORMAT_ENGINES);
    const found = engines.filter((pkg) => availability[pkg]).length;
    const xarray = availability.xarray
        ? `xarray ${versions.xarray ?? ''}`.trim()
        : 'no xarray';
    return [first, `${xarray} · ${found} of ${engines.length} engines`];
}

/** Last segment of a path or URL: what Running shows, never the location. */
export function displayName(location: string): string {
    const parts = location.split(/[\\/]+/).filter(Boolean);
    return parts[parts.length - 1] ?? location;
}

/** The runs of the viewers and the package installs (not the package checks). */
function listedRuns(runs: RunningOperation[]): CockpitRun[] {
    return runs
        .filter(
            (run) =>
                (VIEWER_RUNS.has(run.args[0]) || run.args[0] === 'install') &&
                run.args.length > 1,
        )
        .map((run) => ({
            id: run.id,
            kind: run.args[0],
            target:
                run.args[0] === 'install'
                    ? run.args.slice(1).join(', ')
                    : run.args[0] === 'plot' && run.args[2]
                      ? `${run.args[2]} · ${displayName(run.args[1])}`
                      : displayName(run.args[1]),
            startTime: run.startTime,
            stoppable: VIEWER_RUNS.has(run.args[0]),
        }));
}

/** The ids Stop all may stop: the viewer runs listed, not installs or package checks. */
export function listedRunIds(runs: RunningOperation[]): string[] {
    return listedRuns(runs)
        .filter((run) => run.stoppable)
        .map((run) => run.id);
}

/** The path with the home folder written ~ (what the page shows). */
export function withTilde(path: string, home: string): string {
    return home && path.startsWith(home) ? `~${path.slice(home.length)}` : path;
}

/** Replace paths and URLs in a line of the diagnostics. */
export function redact(text: string, home: string): string {
    return (home ? text.split(home).join('~') : text)
        .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, '<url>')
        .replace(/(^|[\s(:'"])(~|[A-Za-z]:)?[\\/][^\s,;)'"]+/g, '$1<path>');
}

export interface DiagnosticsContext {
    extensionVersion: string;
    vscodeVersion: string;
    platform: string;
    arch: string;
}

/**
 * Copy Diagnostics (design § 4.5): what an issue needs, without paths, URLs,
 * file names or credential targets.
 */
export function diagnosticsText(
    sources: CockpitSources,
    context: DiagnosticsContext,
): string {
    const state = cockpitState(sources);
    const clean = (text: string) => redact(text, sources.home);
    const lines = [
        `Scientific Data Viewer ${context.extensionVersion}`,
        `VS Code ${context.vscodeVersion} · ${context.platform} ${context.arch}`,
        clean(state.readouts[0]),
    ];
    const check = sources.report?.packages;
    if (check) {
        const engines = Object.entries(FORMAT_ENGINES);
        const found = engines.filter(([, pkg]) => check.availability[pkg]);
        const missing = engines.filter(([, pkg]) => !check.availability[pkg]);
        lines.push(
            `xarray ${check.versions.xarray ?? (check.availability.xarray ? '?' : 'missing')} · engines: ${
                found.map(([engine]) => engine).join(' ') || 'none'
            }${missing.length > 0 ? ` (missing: ${missing.map(([engine]) => engine).join(' ')})` : ''}`,
        );
    } else {
        lines.push(
            sources.python.path
                ? 'Packages not checked'
                : 'No Python interpreter',
        );
    }
    const lit = state.lamps.filter((lamp) => lamp.level !== 'off');
    lines.push(lit.length > 0 ? 'Lamps lit:' : 'Lamps lit: none');
    for (const lamp of lit) {
        // Viewers name files: only their count goes out
        const message =
            lamp.id === 'viewers' || lamp.id === 'remote'
                ? lamp.message
                : [lamp.message, ...lamp.details].join(' ');
        lines.push(`  ${lamp.label} (${lamp.level}): ${clean(message)}`);
    }
    lines.push(
        `Viewers: ${sources.viewers.open} open, ${sources.viewers.withErrors.length} with an error`,
        `Errors: ${sources.errorsLast24h} in the last 24 h`,
    );
    return lines.join('\n');
}
