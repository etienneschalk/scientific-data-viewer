/**
 * The cockpit (docs/design/COCKPIT.md): what the host sends its page and
 * what the page may ask. Shared by src/cockpit/ (host) and
 * src/panel/webview/cockpit.ts (page), so both read the same tables.
 */

export type LampId =
    'python' | 'packages' | 'formats' | 'viewers' | 'errors' | 'remote';

/** Off while all is well (§ 3 of the design: no green lamps). */
export type LampLevel = 'off' | 'warning' | 'error' | 'busy';

/** What a click on a lit lamp does; the host resolves it from its own state. */
export type LampAction =
    | 'setUpPython'
    | 'manageEnvironment'
    | 'installMissing'
    | 'revealViewer'
    | 'showLogs'
    | 'healthcheck'
    | 'addCatalog';

export interface Lamp {
    id: LampId;
    label: string;
    level: LampLevel;
    /** The state in words: first line of the tooltip */
    message: string;
    /** More lines of the tooltip */
    details: string[];
    action?: LampAction;
    /** What a click does, in words (tooltip) */
    actionLabel?: string;
}

/** A Python process in progress. */
export interface CockpitRun {
    id: string;
    /** info, plot, install */
    kind: string;
    /** File or store name (never a path or a URL), with the variable of a
     *  plot; the packages of an install */
    target: string;
    /** Start time, ms since the epoch: the page counts the age */
    startTime: number;
    /** False for an install: stopping pip halfway can break the environment */
    stoppable: boolean;
}

export interface CockpitState {
    lamps: Lamp[];
    /** Two lines: interpreter, then xarray, engines and age of the check */
    readouts: [string, string];
    /** Tooltip of the readouts: the interpreter path, home folder as ~ */
    readoutsTooltip: string;
    /** When the package check ran (ms since the epoch), null before it */
    checkedAt: number | null;
    checking: boolean;
    /** Number of remote stores with saved credentials */
    credentials: number;
    devMode: boolean;
    runs: CockpitRun[];
}

export type ControlId =
    | 'file'
    | 'folder'
    | 'zarrUrl'
    | 'sample'
    | 'interpreter'
    | 'install'
    | 'refreshPython'
    | 'environment'
    | 'healthcheck'
    | 'logs'
    | 'devTools'
    | 'copyDiagnostics'
    | 'addCatalog'
    | 'credentials'
    | 'reloadCatalogs'
    | 'settings'
    | 'devMode'
    | 'walkthrough';

export interface Control {
    id: ControlId;
    /** Under the icon, 8 characters at most */
    label: string;
    /** Tooltip: the title of the command it runs */
    title: string;
    /** Key of ICONS (src/shared/icons.ts) */
    icon: string;
    /** Command run by the host; none for `install`, which the host resolves */
    command?: string;
}

const SDV = 'scientificDataViewer.';

/** The control rows of the cockpit, one per group (design § 4.2). */
export const CONTROL_GROUPS: ReadonlyArray<{
    title: string;
    controls: readonly Control[];
}> = [
    {
        title: 'Open',
        controls: [
            {
                id: 'file',
                label: 'File',
                title: 'Open Scientific Data Viewer...',
                icon: 'file',
                command: `${SDV}openViewer`,
            },
            {
                id: 'folder',
                label: 'Folder',
                title: 'Open Scientific Data Viewer (Folder)...',
                icon: 'folder',
                command: `${SDV}openViewerFolder`,
            },
            {
                id: 'zarrUrl',
                label: 'Zarr URL',
                title: 'Open Remote Dataset (Zarr URL)...',
                icon: 'link',
                command: `${SDV}openRemoteDataset`,
            },
            {
                id: 'sample',
                label: 'Sample',
                title: 'Open Sample File',
                icon: 'play',
                command: `${SDV}openSampleFile`,
            },
        ],
    },
    {
        title: 'Python',
        controls: [
            {
                id: 'interpreter',
                label: 'Python',
                title: 'Use My Own Python Interpreter (the uv environment is kept, not used)',
                icon: 'python',
                command: `${SDV}selectPythonInterpreter`,
            },
            {
                id: 'install',
                label: 'Install',
                title: 'Install Python Packages (the missing ones)',
                icon: 'export',
            },
            {
                id: 'refreshPython',
                label: 'Refresh',
                title: 'Refresh Python Environment',
                icon: 'refresh',
                command: `${SDV}refreshPythonEnvironment`,
            },
            {
                id: 'environment',
                label: 'uv env',
                title: 'Extension Environment (uv): use it, update, recreate, delete',
                icon: 'layers',
                command: `${SDV}manageExtensionOwnEnvironment`,
            },
        ],
    },
    {
        title: 'Diagnose',
        controls: [
            {
                id: 'healthcheck',
                label: 'Health',
                title: 'Run Healthcheck (full report)',
                icon: 'health',
                command: `${SDV}healthcheck`,
            },
            {
                id: 'logs',
                label: 'Logs',
                title: 'Show Extension Logs',
                icon: 'output',
                command: `${SDV}showLogs`,
            },
            {
                id: 'devTools',
                label: 'DevTools',
                title: 'Open Developer Tools',
                icon: 'code',
                command: `${SDV}openDeveloperTools`,
            },
            {
                id: 'copyDiagnostics',
                label: 'Copy',
                title: 'Copy Diagnostics (for an issue: no paths, no URLs)',
                icon: 'copy',
                command: `${SDV}copyDiagnostics`,
            },
        ],
    },
    {
        title: 'Remote',
        controls: [
            {
                id: 'addCatalog',
                label: 'Catalog',
                title: 'Add STAC Catalog...',
                icon: 'plus',
                command: `${SDV}remote.addCatalog`,
            },
            {
                id: 'credentials',
                label: 'Keys',
                title: 'Add Credentials for a Remote Store...',
                icon: 'key',
                command: `${SDV}remote.addCredentials`,
            },
            {
                id: 'reloadCatalogs',
                label: 'Reload',
                title: 'Refresh Remote Data',
                icon: 'refresh',
                command: `${SDV}remote.refresh`,
            },
        ],
    },
    {
        title: 'Settings',
        controls: [
            {
                id: 'settings',
                label: 'Settings',
                title: 'Show Settings',
                icon: 'settings',
                command: `${SDV}showSettings`,
            },
            {
                id: 'devMode',
                label: 'Dev mode',
                title: 'Toggle Dev Mode',
                icon: 'wrench',
                command: `${SDV}toggleDevMode`,
            },
            {
                id: 'walkthrough',
                label: 'Guide',
                title: 'Open Getting Started Walkthrough',
                icon: 'help',
                command: `${SDV}openWalkthrough`,
            },
        ],
    },
];

/** Every control by id: the host runs only these. */
export const CONTROLS: ReadonlyMap<string, Control> = new Map(
    CONTROL_GROUPS.flatMap((group) =>
        group.controls.map((control) => [control.id, control] as const),
    ),
);

/** Messages of the page to the host. */
export type CockpitPageMessage =
    | { type: 'ready' }
    | { type: 'run'; control: ControlId }
    | { type: 'lamp'; lamp: LampId }
    /** Without id: every run listed */
    | { type: 'stop'; id?: string };

/** Messages of the host to the page. */
export type CockpitHostMessage = { type: 'state'; state: CockpitState };
