import * as assert from 'assert';
import * as vscode from 'vscode';
import {
    COCKPIT_SCRIPT,
    CockpitHost,
    cockpitPageHtml,
    CockpitViewProvider,
} from '../../../src/cockpit/CockpitView';
import { HealthcheckReport } from '../../../src/common/HealthcheckManager';
import { readWebviewAsset } from '../../../src/panel/WebviewAssets';
import { CockpitState } from '../../../src/shared/cockpit';

const { JSDOM } = require('jsdom');

const EVIL = '<img src=x onerror="window.pwned=1">';

/** Built when a page opens: the run ages count from now. */
const state = (): CockpitState => ({
    lamps: [
        {
            id: 'python',
            label: 'Python',
            level: 'off',
            message: 'Python ready',
            details: [],
        },
        {
            id: 'packages',
            label: 'Packages',
            level: 'warning',
            message: `Missing optional packages: cfgrib ${EVIL}`,
            details: [],
            action: 'installMissing',
            actionLabel: 'Install Python Packages: cfgrib',
        },
        {
            id: 'formats',
            label: 'Formats',
            level: 'busy',
            message: 'Checking',
            details: [],
        },
        {
            id: 'viewers',
            label: 'Viewers',
            level: 'off',
            message: 'No viewer open',
            details: [],
        },
        {
            id: 'errors',
            label: 'Errors',
            level: 'off',
            message: 'No error',
            details: [],
        },
        {
            id: 'remote',
            label: 'Remote',
            level: 'off',
            message: '3 STAC catalogs',
            details: [],
        },
    ],
    readouts: [
        'Python 3.13.1 · system Python',
        'xarray 2026.4.0 · 6 of 7 engines',
    ],
    readoutsTooltip: 'Interpreter: ~/env/bin/python',
    checkedAt: Date.now(),
    checking: false,
    credentials: 2,
    devMode: true,
    runs: [
        {
            id: 'r1',
            kind: 'plot',
            target: `b04 · ${EVIL}`,
            startTime: Date.now() - 12000,
            stoppable: true,
        },
        {
            id: 'r2',
            kind: 'info',
            target: 'sample.nc',
            startTime: Date.now(),
            stoppable: true,
        },
        {
            id: 'r3',
            kind: 'install',
            target: 'cfgrib',
            startTime: Date.now(),
            stoppable: false,
        },
    ],
});

/** The cockpit page (out/webview/cockpit.js) in jsdom, with a fake VS Code API. */
function openPage() {
    const posted: any[] = [];
    const dom = new JSDOM(
        cockpitPageHtml({ inline: readWebviewAsset(COCKPIT_SCRIPT, true) }),
        {
            runScripts: 'dangerously',
            beforeParse(window: any) {
                window.acquireVsCodeApi = () => ({
                    postMessage: (message: unknown) =>
                        posted.push(JSON.parse(JSON.stringify(message))),
                });
            },
        },
    );
    const window = dom.window;
    const doc = window.document;
    window.dispatchEvent(
        new window.MessageEvent('message', {
            data: { type: 'state', state: state() },
        }),
    );
    const click = (selector: string) =>
        doc
            .querySelector(selector)
            .dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    return { window, doc, posted, click };
}

suite('Cockpit page Test Suite', () => {
    test('draws the lamps, readouts and runs as text', () => {
        const page = openPage();
        assert.deepStrictEqual(page.posted[0], { type: 'ready' });
        const lamps = [...page.doc.querySelectorAll('.ck-lamp')];
        assert.deepStrictEqual(
            lamps.map((l: any) => [l.dataset.lamp, l.className, l.disabled]),
            [
                ['python', 'ck-lamp ck-off', true],
                ['packages', 'ck-lamp ck-warning', false],
                ['formats', 'ck-lamp ck-busy', true],
                ['viewers', 'ck-lamp ck-off', true],
                ['errors', 'ck-lamp ck-off', true],
                ['remote', 'ck-lamp ck-off', true],
            ],
        );
        assert.strictEqual(
            (lamps[1] as any).title,
            `Missing optional packages: cfgrib ${EVIL}\nClick: Install Python Packages: cfgrib`,
        );
        const readouts = [...page.doc.querySelectorAll('.ck-read')].map(
            (r: any) => r.textContent,
        );
        assert.deepStrictEqual(readouts, [
            'Python 3.13.1 · system Python',
            'xarray 2026.4.0 · 6 of 7 engines · just now',
        ]);
        assert.strictEqual(page.doc.querySelectorAll('.ck-tile').length, 18);
        assert.strictEqual(
            page.doc.querySelector('[data-control="credentials"] .ck-count')
                .textContent,
            '2',
        );
        assert.strictEqual(
            page.doc
                .querySelector('[data-control="devMode"]')
                .getAttribute('aria-pressed'),
            'true',
        );
        const runs = [...page.doc.querySelectorAll('.ck-run')].map((row: any) =>
            [...row.children].map((cell: any) => cell.textContent),
        );
        assert.deepStrictEqual(runs, [
            ['plot', `b04 · ${EVIL}`, '12 s', 'Stop'],
            ['info', 'sample.nc', '0 s', 'Stop'],
            ['install', 'cfgrib', '0 s', 'Stop'],
        ]);
        // The install's Stop only holds its place: hidden, disabled, no id
        const placeholder = page.doc.querySelectorAll('.ck-run .ck-stop')[2];
        assert.ok(placeholder.classList.contains('ck-invisible'));
        assert.strictEqual(placeholder.disabled, true);
        assert.strictEqual(placeholder.dataset.stop, undefined);
        assert.strictEqual(page.doc.querySelectorAll('img').length, 0);
        assert.strictEqual(page.window.pwned, undefined);
    });

    test('names what was clicked: a control, a lamp, a run, all runs', () => {
        const page = openPage();
        page.click('[data-control="zarrUrl"]');
        page.click('[data-control="devMode"] .sdv-icon');
        page.click('[data-lamp="packages"]');
        page.click('[data-stop="r1"]');
        page.click('[data-stop-all]');
        assert.deepStrictEqual(page.posted.slice(1), [
            { type: 'run', control: 'zarrUrl' },
            { type: 'run', control: 'devMode' },
            { type: 'lamp', lamp: 'packages' },
            { type: 'stop', id: 'r1' },
            { type: 'stop' },
        ]);
    });

    test('hides Running when nothing runs', () => {
        const page = openPage();
        page.window.dispatchEvent(
            new page.window.MessageEvent('message', {
                data: { type: 'state', state: { ...state(), runs: [] } },
            }),
        );
        assert.strictEqual(page.doc.querySelector('.ck-running').hidden, true);
    });
});

suite('Cockpit view Test Suite', () => {
    const healthy = { status: 'healthy' as const, message: 'ok' };
    const report = {
        components: {
            panes: healthy,
            panesWithErrors: healthy,
            pythonEnvironment: healthy,
            dependencies: {
                status: 'warning',
                message: 'Missing optional packages: cfgrib',
            },
            supportedFormats: healthy,
            configuration: healthy,
            errorBoundary: healthy,
            memory: healthy,
        },
        packages: {
            availability: { xarray: true, cfgrib: false },
            versions: {},
            python: '3.13.1',
        },
    } as unknown as HealthcheckReport;

    function setUp(confirm = true) {
        const commands: unknown[][] = [];
        const aborted: string[] = [];
        const posted: any[] = [];
        let checks = 0;
        const host: CockpitHost = {
            sources: async () => ({
                python: {
                    initialized: true,
                    initializing: false,
                    ready: true,
                    source: 'system',
                    path: '/home/someone/env/bin/python',
                    notReadyReason: null,
                    ownEnvironmentWanted: false,
                    ownEnvironmentIssue: null,
                    revision: null,
                },
                viewers: { open: 0, withErrors: [] },
                errorsLast24h: 0,
                catalogs: 2,
                credentialTargets: [],
                runs: [
                    {
                        id: 'plot-1',
                        args: ['plot', '/d/a.nc', 'v'],
                        startTime: 1,
                    },
                    { id: 'check-1', args: ['xarray', 'zarr'], startTime: 2 },
                ],
                devMode: false,
                home: '/home/someone',
            }),
            runHealthcheck: async () => {
                checks += 1;
                return report;
            },
            executeCommand: async (...args: unknown[]) => {
                commands.push(args);
            },
            abort: (id) => aborted.push(id),
            revealViewerWithError: () => commands.push(['reveal']),
            confirmInstall: async (packages, interpreter) => {
                commands.push(['confirm', packages, interpreter]);
                return confirm;
            },
            inform: (message) => commands.push(['inform', message]),
        };
        const provider = new CockpitViewProvider(vscode.Uri.file('/ext'), host);
        const view: any = {
            badge: undefined,
            webview: {
                options: {},
                html: '',
                cspSource: 'vscode-resource:',
                asWebviewUri: (uri: vscode.Uri) => uri,
                onDidReceiveMessage: () => ({ dispose() {} }),
                postMessage: async (message: unknown) => posted.push(message),
            },
            onDidDispose: () => ({ dispose() {} }),
        };
        return {
            provider,
            view,
            commands,
            aborted,
            posted,
            checks: () => checks,
        };
    }

    test('checks lazily: nothing before the view shows, once when it does', async () => {
        const cockpit = setUp();
        await cockpit.provider.update();
        assert.strictEqual(cockpit.posted.length, 0);
        assert.strictEqual(cockpit.checks(), 0);
        cockpit.provider.resolveWebviewView(cockpit.view);
        await cockpit.provider.check();
        assert.strictEqual(cockpit.checks(), 2);
        const last = cockpit.posted[cockpit.posted.length - 1];
        assert.strictEqual(last.type, 'state');
        assert.strictEqual(cockpit.view.badge.value, 1);
        assert.match(cockpit.view.webview.html, /script-src vscode-resource:;/);
        assert.doesNotMatch(cockpit.view.webview.html, /<script>/);
    });

    test('runs controls of the table only; Install asks first, naming the interpreter with ~', async () => {
        const cockpit = setUp(false);
        cockpit.provider.resolveWebviewView(cockpit.view);
        await cockpit.provider.check();
        await cockpit.provider.handleMessage({ type: 'run', control: 'logs' });
        await cockpit.provider.handleMessage({
            type: 'run',
            control: 'workbench.action.terminal.new',
        });
        await cockpit.provider.handleMessage({
            type: 'run',
            control: '__proto__',
        });
        await cockpit.provider.handleMessage({
            type: 'run',
            control: 'install',
        });
        await cockpit.provider.handleMessage({ type: 'lamp', lamp: 'python' });
        await cockpit.provider.handleMessage(null);
        assert.deepStrictEqual(cockpit.commands, [
            ['scientificDataViewer.showLogs'],
            ['confirm', ['cfgrib'], '~/env/bin/python'],
        ]);
    });

    test('a lit lamp runs its action; install goes on once confirmed', async () => {
        const cockpit = setUp(true);
        cockpit.provider.resolveWebviewView(cockpit.view);
        await cockpit.provider.check();
        await cockpit.provider.handleMessage({
            type: 'lamp',
            lamp: 'packages',
        });
        assert.deepStrictEqual(cockpit.commands, [
            ['confirm', ['cfgrib'], '~/env/bin/python'],
            ['scientificDataViewer.python.installPackages', ['cfgrib']],
        ]);
    });

    test('Stop stops listed runs only, never a package check or an unknown id', async () => {
        const cockpit = setUp();
        cockpit.provider.resolveWebviewView(cockpit.view);
        await cockpit.provider.check();
        await cockpit.provider.handleMessage({ type: 'stop', id: 'check-1' });
        await cockpit.provider.handleMessage({ type: 'stop', id: 'nope' });
        assert.deepStrictEqual(cockpit.aborted, []);
        await cockpit.provider.handleMessage({ type: 'stop', id: 'plot-1' });
        await cockpit.provider.handleMessage({ type: 'stop' });
        assert.deepStrictEqual(cockpit.aborted, ['plot-1', 'plot-1']);
    });
});
