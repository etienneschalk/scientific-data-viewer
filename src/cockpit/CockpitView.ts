import * as os from 'os';
import * as vscode from 'vscode';
import {
    CMD_COCKPIT_REFRESH,
    CMD_COPY_DIAGNOSTICS,
    CMD_HEALTHCHECK,
    CMD_MANAGE_EXTENSION_OWN_ENVIRONMENT,
    CMD_OPEN_WALKTHROUGH,
    CMD_PYTHON_INSTALL_PACKAGES,
    CMD_SHOW_LOGS,
    COCKPIT_VIEW_ID,
    getDevMode,
    getRemoteCatalogs,
    getUseExtensionOwnEnvironment,
    SDV_EXTENSION_ID,
} from '../common/config';
import { ErrorBoundary } from '../common/ErrorBoundary';
import {
    HealthcheckReport,
    runHealthcheck,
} from '../common/HealthcheckManager';
import { Logger } from '../common/Logger';
import { getVersion } from '../common/vscodeutils';
import { DataViewerPanel } from '../DataViewerPanel';
import { WEBVIEW_STYLESHEET } from '../panel/WebviewAssets';
import { ExtensionVirtualEnvironmentManager } from '../python/ExtensionVirtualEnvironmentManager';
import { PythonManager } from '../python/PythonManager';
import { CredentialStore } from '../remote/credentials';
import {
    CockpitPageMessage,
    CockpitState,
    CONTROLS,
    LampAction,
} from '../shared/cockpit';
import {
    CockpitSources,
    cockpitState,
    diagnosticsText,
    displayName,
    listedRunIds,
    litCount,
    missingEnginePackages,
    missingPackages,
    withTilde,
} from './state';

/**
 * The Cockpit view, first in the extension's side bar
 * (docs/design/COCKPIT.md): warning lamps, readouts, the common commands and
 * the Python runs in progress. The page (src/panel/webview/cockpit.ts) only
 * names a control, a lamp or a run; this side decides what it does, from its
 * own state: a command off the controls table, or an argument from the page,
 * is never run.
 */

/** The page's bundle (scripts/build-webview.mjs), relative to the extension root. */
export const COCKPIT_SCRIPT = ['out', 'webview', 'cockpit.js'];
const DAY_MS = 24 * 60 * 60 * 1000;

/** What the cockpit reads and does in the extension (a fake in tests). */
export interface CockpitHost {
    /** Every source but the healthcheck, which the provider keeps */
    sources(): Promise<
        Omit<CockpitSources, 'report' | 'checking' | 'checkedAt'>
    >;
    runHealthcheck(): Promise<HealthcheckReport>;
    executeCommand(command: string, ...args: unknown[]): Thenable<unknown>;
    abort(id: string): void;
    revealViewerWithError(): void;
    /** Asks before installing into an interpreter; true to go on */
    confirmInstall(packages: string[], interpreter: string): Thenable<boolean>;
    inform(message: string): void;
}

export class CockpitViewProvider implements vscode.WebviewViewProvider {
    private view: vscode.WebviewView | undefined;
    private report: HealthcheckReport | null = null;
    private checking = false;
    private checkAgain = false;
    private flight: Promise<void> | undefined;
    private checkedAt: number | null = null;
    /** Last state sent: the lamp actions are read from it */
    private state: CockpitState | undefined;
    private lastSources: CockpitSources | undefined;

    constructor(
        private readonly extensionUri: vscode.Uri,
        private readonly host: CockpitHost,
    ) {}

    /** True once the view was shown: before, nothing is checked (lazy, decision 3). */
    get shown(): boolean {
        return this.view !== undefined;
    }

    resolveWebviewView(view: vscode.WebviewView): void {
        this.view = view;
        const asset = (segments: string[]) =>
            vscode.Uri.joinPath(this.extensionUri, ...segments);
        view.webview.options = {
            enableScripts: true,
            localResourceRoots: [
                asset(COCKPIT_SCRIPT.slice(0, -1)),
                asset(WEBVIEW_STYLESHEET.slice(0, -1)),
            ],
        };
        view.webview.html = cockpitPageHtml({
            src: view.webview.asWebviewUri(asset(COCKPIT_SCRIPT)).toString(),
            stylesheet: view.webview
                .asWebviewUri(asset(WEBVIEW_STYLESHEET))
                .toString(),
            cspSource: view.webview.cspSource,
        });
        view.webview.onDidReceiveMessage((message) =>
            this.handleMessage(message),
        );
        view.onDidDispose(() => {
            this.view = undefined;
        });
        void this.check();
    }

    /**
     * Run the healthcheck (one Python process). One at a time: asked during a
     * check, it runs once more after it; the promise ends with the last one.
     */
    check(): Promise<void> {
        if (this.flight) {
            this.checkAgain = true;
            return this.flight;
        }
        this.flight = this.checkUntilSettled().finally(() => {
            this.flight = undefined;
        });
        return this.flight;
    }

    private async checkUntilSettled(): Promise<void> {
        this.checking = true;
        do {
            this.checkAgain = false;
            await this.update();
            try {
                this.report = await this.host.runHealthcheck();
                this.checkedAt = Date.now();
            } catch (error) {
                Logger.error(`🛞 ❌ Cockpit healthcheck failed: ${error}`);
                this.report = null;
            }
        } while (this.checkAgain);
        this.checking = false;
        await this.update();
    }

    /** Compute the state and send it to the page, with the badge. */
    async update(): Promise<void> {
        const view = this.view;
        if (!view) {
            return;
        }
        this.lastSources = {
            ...(await this.host.sources()),
            report: this.report,
            checking: this.checking,
            checkedAt: this.checkedAt,
        };
        const state = cockpitState(this.lastSources);
        this.state = state;
        const lit = litCount(state);
        view.badge =
            lit > 0
                ? {
                      value: lit,
                      tooltip: `${lit} cockpit lamp${lit === 1 ? '' : 's'} lit`,
                  }
                : undefined;
        void view.webview.postMessage({ type: 'state', state });
    }

    /** The diagnostics of Copy Diagnostics, checking first if needed. */
    async diagnostics(): Promise<string> {
        if (!this.report) {
            await this.check();
        }
        const sources = {
            ...(await this.host.sources()),
            report: this.report,
            checking: false,
            checkedAt: this.checkedAt,
        };
        return diagnosticsText(sources, {
            extensionVersion: getVersion(),
            vscodeVersion: vscode.version,
            platform: process.platform,
            arch: process.arch,
        });
    }

    async handleMessage(message: unknown): Promise<void> {
        if (typeof message !== 'object' || message === null) {
            return;
        }
        const request = message as CockpitPageMessage;
        switch (request.type) {
            case 'ready':
                return this.update();
            case 'run': {
                const control = CONTROLS.get(String(request.control));
                if (!control) {
                    return;
                }
                if (control.id === 'install') {
                    return this.install(missingPackages(this.report));
                }
                if (control.command) {
                    await this.host.executeCommand(control.command);
                }
                return;
            }
            case 'lamp': {
                const lamp = this.state?.lamps.find(
                    (candidate) => candidate.id === request.lamp,
                );
                if (lamp?.action && lamp.level !== 'off') {
                    await this.runLampAction(lamp.id, lamp.action);
                }
                return;
            }
            case 'stop': {
                const listed = listedRunIds(this.lastSources?.runs ?? []);
                const ids =
                    request.id === undefined
                        ? listed
                        : listed.filter((id) => id === request.id);
                ids.forEach((id) => this.host.abort(id));
                return;
            }
        }
    }

    private async runLampAction(
        lamp: string,
        action: LampAction,
    ): Promise<void> {
        switch (action) {
            case 'setUpPython':
                await this.host.executeCommand(CMD_OPEN_WALKTHROUGH);
                return;
            case 'manageEnvironment':
                await this.host.executeCommand(
                    CMD_MANAGE_EXTENSION_OWN_ENVIRONMENT,
                );
                return;
            case 'installMissing':
                return this.install(
                    lamp === 'formats'
                        ? missingEnginePackages(this.report)
                        : missingPackages(this.report),
                );
            case 'revealViewer':
                this.host.revealViewerWithError();
                return;
            case 'showLogs':
                await this.host.executeCommand(CMD_SHOW_LOGS);
                return;
            case 'healthcheck':
                await this.host.executeCommand(CMD_HEALTHCHECK);
                return;
            case 'addCatalog':
                await this.host.executeCommand(
                    'scientificDataViewer.remote.addCatalog',
                );
                return;
        }
    }

    /** Install packages into the interpreter in use, once the user agrees. */
    private async install(packages: string[]): Promise<void> {
        if (packages.length === 0) {
            this.host.inform(
                this.report
                    ? 'Every package the extension uses is installed.'
                    : 'The packages are not checked yet: no Python interpreter, or the check is still running.',
            );
            return;
        }
        const interpreter = this.lastSources?.python.path ?? '';
        if (
            await this.host.confirmInstall(
                packages,
                withTilde(interpreter, this.lastSources?.home ?? ''),
            )
        ) {
            await this.host.executeCommand(
                CMD_PYTHON_INSTALL_PACKAGES,
                packages,
            );
        }
    }
}

/**
 * The page: its script and the viewer's stylesheet, under a Content Security
 * Policy without inline code or remote resources. ``inline`` puts the script
 * in the page, for tests.
 */
export function cockpitPageHtml(
    script:
        | { src: string; stylesheet: string; cspSource: string }
        | { inline: string },
): string {
    const head =
        'src' in script
            ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${script.cspSource}; script-src ${script.cspSource};"><link rel="stylesheet" href="${script.stylesheet}">`
            : '';
    const body =
        'src' in script
            ? `<script src="${script.src}"></script>`
            : `<script>${script.inline.replace(/<\/script/gi, '<\\/script')}</script>`;
    return `<!DOCTYPE html><html lang="en" class="cockpit"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">${head}</head><body class="cockpit-page">${body}</body></html>`;
}

/**
 * Register the view, its commands, and the events that keep it up to date:
 * the free sources at once, the healthcheck after a change of environment.
 */
export function registerCockpit(
    context: vscode.ExtensionContext,
    pythonManager: PythonManager,
    extensionEnvManager: ExtensionVirtualEnvironmentManager,
    credentials: CredentialStore,
): vscode.Disposable[] {
    const host: CockpitHost = {
        sources: async () => {
            const info = pythonManager.getCurrentEnvironmentInfo();
            const since = Date.now() - DAY_MS;
            return {
                python: {
                    ...info,
                    initializing: pythonManager.initializing,
                    notReadyReason: pythonManager.notReadyReason,
                    ownEnvironmentWanted: getUseExtensionOwnEnvironment(),
                    ownEnvironmentIssue:
                        pythonManager.ownEnvironmentIssue?.message ?? null,
                    revision:
                        extensionEnvManager.readEnvironmentState()?.revision ??
                        null,
                },
                viewers: {
                    open: DataViewerPanel.getPanelCount(),
                    withErrors: DataViewerPanel.getPanelsWithErrors().map(
                        (panel) =>
                            displayName(
                                panel.getFileUri().with({ fragment: '' }).path,
                            ),
                    ),
                },
                errorsLast24h: ErrorBoundary.getInstance()
                    .getErrorHistory()
                    .filter((entry) => entry.timestamp.getTime() >= since)
                    .length,
                catalogs: getRemoteCatalogs().length,
                // Targets only: the secrets never leave the credential store
                credentialTargets: (await credentials.list()).map(
                    (entry) => entry.target,
                ),
                runs: pythonManager.runningOperations(),
                devMode: getDevMode(),
                home: os.homedir(),
            };
        },
        runHealthcheck: () =>
            runHealthcheck(pythonManager, extensionEnvManager),
        executeCommand: (command, ...args) =>
            vscode.commands.executeCommand(command, ...args),
        abort: (id) => pythonManager.abortProcess(id),
        revealViewerWithError: () =>
            DataViewerPanel.getPanelsWithErrors()[0]?.reveal(),
        confirmInstall: async (packages, interpreter) =>
            (await vscode.window.showInformationMessage(
                `Install ${packages.join(', ')} into ${interpreter}?`,
                { modal: true },
                'Install',
            )) === 'Install',
        inform: (message) => void vscode.window.showInformationMessage(message),
    };
    const provider = new CockpitViewProvider(context.extensionUri, host);
    const update = () => void provider.update();
    return [
        vscode.window.registerWebviewViewProvider(COCKPIT_VIEW_ID, provider),
        vscode.commands.registerCommand(CMD_COCKPIT_REFRESH, () =>
            provider.check(),
        ),
        vscode.commands.registerCommand(CMD_COPY_DIAGNOSTICS, async () => {
            Logger.info('🎮 🛞 Command: Copy Diagnostics');
            await vscode.env.clipboard.writeText(await provider.diagnostics());
            vscode.window.showInformationMessage(
                'Diagnostics copied, without paths or URLs: paste them in an issue.',
            );
        }),
        pythonManager.onDidChangeEnvironment(() => {
            // A new interpreter, an install, a rebuild: check again once it is done
            if (!pythonManager.initializing && provider.shown) {
                void provider.check();
            } else {
                update();
            }
        }),
        pythonManager.onDidChangeRuns(update),
        DataViewerPanel.onDidChangePanels(update),
        ErrorBoundary.getInstance().onDidRecordError(update),
        context.secrets.onDidChange(update),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration(SDV_EXTENSION_ID)) {
                update();
            }
        }),
    ];
}
