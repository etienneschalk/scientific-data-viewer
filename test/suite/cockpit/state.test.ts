import * as assert from 'assert';
import {
    HealthcheckReport,
    HealthcheckResult,
} from '../../../src/common/HealthcheckManager';
import {
    CockpitSources,
    cockpitState,
    diagnosticsText,
    listedRunIds,
    litCount,
    missingEnginePackages,
    missingPackages,
    redact,
} from '../../../src/cockpit/state';
import { Lamp, LampId } from '../../../src/shared/cockpit';

const HOME = '/home/someone';
const healthy: HealthcheckResult = { status: 'healthy', message: 'ok' };
const ALL_FOUND = {
    xarray: true,
    matplotlib: true,
    netCDF4: true,
    h5netcdf: true,
    scipy: true,
    zarr: true,
    cfgrib: true,
    rioxarray: true,
    cdflib: true,
};

function report(
    availability: Record<string, boolean> = ALL_FOUND,
    components: Partial<HealthcheckReport['components']> = {},
): HealthcheckReport {
    return {
        extensionInfo: { name: 'x', version: '0', timestamp: new Date(0) },
        overallStatus: 'healthy',
        issues: [],
        components: {
            panes: healthy,
            panesWithErrors: healthy,
            pythonEnvironment: healthy,
            dependencies: healthy,
            supportedFormats: healthy,
            configuration: healthy,
            errorBoundary: healthy,
            memory: healthy,
            ...components,
        },
        recommendations: [],
        packages: {
            availability,
            versions: { xarray: '2026.4.0' },
            python: '3.13.1',
        },
    };
}

function sources(overrides: Partial<CockpitSources> = {}): CockpitSources {
    return {
        python: {
            initialized: true,
            initializing: false,
            ready: true,
            source: 'own-uv-env',
            path: `${HOME}/.vscode/sdv/python-environment/bin/python`,
            notReadyReason: null,
            ownEnvironmentWanted: true,
            ownEnvironmentIssue: null,
            revision: 4,
        },
        report: report(),
        checking: false,
        checkedAt: 1000,
        viewers: { open: 1, withErrors: [] },
        errorsLast24h: 0,
        catalogs: 3,
        credentialTargets: [],
        runs: [],
        devMode: false,
        home: HOME,
        ...overrides,
    };
}

const lamp = (state: { lamps: Lamp[] }, id: LampId): Lamp =>
    state.lamps.find((candidate) => candidate.id === id)!;

suite('Cockpit state Test Suite', () => {
    test('all well: every lamp off, no badge, readouts from the check', () => {
        const state = cockpitState(sources());
        assert.deepStrictEqual(
            state.lamps.map((l) => l.level),
            ['off', 'off', 'off', 'off', 'off', 'off'],
        );
        assert.strictEqual(litCount(state), 0);
        assert.deepStrictEqual(state.readouts, [
            'Python 3.13.1 · uv environment, revision 4',
            'xarray 2026.4.0 · 7 of 7 engines',
        ]);
        assert.strictEqual(
            state.readoutsTooltip,
            'Interpreter: ~/.vscode/sdv/python-environment/bin/python',
        );
    });

    test('Python lamp: busy while set up, red without an interpreter, amber when the own environment is not used', () => {
        const busy = sources();
        busy.python.initializing = true;
        assert.strictEqual(lamp(cockpitState(busy), 'python').level, 'busy');

        const none = sources({ report: null });
        none.python = {
            ...none.python,
            path: null,
            ready: false,
            source: null,
        };
        const state = cockpitState(none);
        assert.strictEqual(lamp(state, 'python').level, 'error');
        assert.strictEqual(lamp(state, 'python').action, 'setUpPython');
        // Packages and Formats stay dark: nothing to check without Python
        assert.strictEqual(lamp(state, 'packages').level, 'off');
        assert.strictEqual(lamp(state, 'formats').level, 'off');
        assert.deepStrictEqual(state.readouts, ['No Python interpreter', '']);

        const override = sources();
        override.python.source = 'override';
        override.python.ownEnvironmentIssue = null;
        const amber = lamp(cockpitState(override), 'python');
        assert.strictEqual(amber.level, 'warning');
        assert.strictEqual(amber.action, 'manageEnvironment');
    });

    test('Packages and Formats: lit from the check, install only what is missing', () => {
        const availability = { ...ALL_FOUND, cfgrib: false, zarr: false };
        const lit = report(availability, {
            dependencies: {
                status: 'warning',
                message: 'Missing optional packages: zarr, cfgrib',
            },
            supportedFormats: { status: 'warning', message: '5 of 7 engines' },
        });
        const state = cockpitState(sources({ report: lit }));
        const packages = lamp(state, 'packages');
        const formats = lamp(state, 'formats');
        assert.strictEqual(packages.level, 'warning');
        assert.strictEqual(packages.action, 'installMissing');
        assert.strictEqual(formats.level, 'warning');
        assert.deepStrictEqual(formats.details, [
            'Zarr: zarr engine (zarr missing)',
            'GRIB: cfgrib engine (cfgrib missing)',
        ]);
        assert.strictEqual(litCount(state), 2);
        assert.deepStrictEqual(missingPackages(lit), ['zarr', 'cfgrib']);
        assert.deepStrictEqual(missingEnginePackages(lit), ['zarr', 'cfgrib']);
        assert.strictEqual(
            state.readouts[1],
            'xarray 2026.4.0 · 5 of 7 engines',
        );
        assert.deepStrictEqual(missingPackages(null), []);
    });

    test('Packages: busy during the first check, then the second readout says so', () => {
        const state = cockpitState(sources({ report: null, checking: true }));
        assert.strictEqual(lamp(state, 'packages').level, 'busy');
        assert.strictEqual(state.readouts[1], 'Checking the packages...');
    });

    test('Viewers, Errors and Remote follow the free sources', () => {
        const state = cockpitState(
            sources({
                viewers: { open: 2, withErrors: ['broken.nc'] },
                errorsLast24h: 3,
                catalogs: 0,
                credentialTargets: ['s3://bucket'],
            }),
        );
        assert.strictEqual(lamp(state, 'viewers').level, 'warning');
        assert.strictEqual(lamp(state, 'viewers').action, 'revealViewer');
        assert.strictEqual(
            lamp(state, 'errors').message,
            '3 errors in the last 24 h',
        );
        assert.strictEqual(lamp(state, 'errors').action, 'healthcheck');
        assert.strictEqual(lamp(state, 'remote').action, 'addCatalog');
        assert.strictEqual(litCount(state), 3);
        assert.strictEqual(state.credentials, 1);

        const running = cockpitState(
            sources({
                runs: [
                    {
                        id: 'a',
                        args: ['plot', '/d/x.zarr', 'b04'],
                        startTime: 5,
                    },
                ],
            }),
        );
        assert.strictEqual(lamp(running, 'viewers').level, 'busy');
        assert.strictEqual(litCount(running), 0);
    });

    test('Running lists info and plot runs by name, never the path, and installs; Stop all stops only info and plot', () => {
        const runs = [
            {
                id: 'p',
                args: ['plot', `${HOME}/data/S2A.zarr`, 'b04'],
                startTime: 1,
            },
            {
                id: 'i',
                args: ['info', 'https://host/store.zarr'],
                startTime: 2,
            },
            { id: 'c', args: ['xarray', 'zarr'], startTime: 3 },
            { id: 'n', args: ['install', 'cfgrib', 'zarr>=3'], startTime: 4 },
        ];
        const state = cockpitState(sources({ runs }));
        assert.deepStrictEqual(
            state.runs.map((run) => [
                run.id,
                run.kind,
                run.target,
                run.stoppable,
            ]),
            [
                ['p', 'plot', 'b04 · S2A.zarr', true],
                ['i', 'info', 'store.zarr', true],
                ['n', 'install', 'cfgrib, zarr>=3', false],
            ],
        );
        assert.deepStrictEqual(listedRunIds(runs), ['p', 'i']);

        // An install alone is no viewer run: the Viewers lamp stays dark
        const installing = cockpitState(sources({ runs: [runs[3]] }));
        assert.strictEqual(lamp(installing, 'viewers').level, 'off');
    });

    test('Copy Diagnostics leaves out paths, URLs, file names and credential targets', () => {
        const text = diagnosticsText(
            sources({
                report: report(
                    { ...ALL_FOUND, cfgrib: false },
                    {
                        dependencies: {
                            status: 'warning',
                            message: `Missing cfgrib in ${HOME}/env/bin/python`,
                        },
                        configuration: {
                            status: 'warning',
                            message:
                                'Override https://example.com/private/x is not used',
                        },
                    },
                ),
                viewers: { open: 1, withErrors: ['secret-project.nc'] },
                errorsLast24h: 1,
                credentialTargets: ['s3://private-bucket'],
            }),
            {
                extensionVersion: '0.16.0',
                vscodeVersion: '1.100.0',
                platform: 'linux',
                arch: 'x64',
            },
        );
        assert.match(
            text,
            /^Scientific Data Viewer 0\.16\.0\nVS Code 1\.100\.0 · linux x64\n/,
        );
        assert.match(
            text,
            /engines: netcdf4 h5netcdf scipy zarr rasterio cdflib \(missing: cfgrib\)/,
        );
        assert.match(text, /Packages \(warning\): Missing cfgrib in <path>/);
        assert.match(
            text,
            /Errors \(warning\): 1 error in the last 24 h Override <url> is not used/,
        );
        for (const leak of [
            HOME,
            'example.com',
            'secret-project',
            'private-bucket',
            'private/x',
        ]) {
            assert.ok(!text.includes(leak), `${leak} in:\n${text}`);
        }
    });

    test('redact writes the home folder ~ and hides paths and URLs', () => {
        assert.strictEqual(
            redact(`a ${HOME}/x b, s3://bucket/k and C:\\Users\\me\\y`, HOME),
            'a <path> b, <url> and <path>',
        );
        assert.strictEqual(
            redact('xarray 2026.4.0 · 7 of 7', HOME),
            'xarray 2026.4.0 · 7 of 7',
        );
    });
});
