// Storyboard: the Cockpit view (0.16) in a real VS Code, kept as screenshots
// for the slides and the docs, and as a check of the view end to end:
//
//   node scripts/demo-video/record.mjs --skip-setup --scenario scripts/demo-video/cockpit-tour.mjs \
//        --out artefacts/cockpit-tour
//
// Screenshots: artefacts/cockpit-tour/shots/NN-name.png. Offline. Fails when the
// check does not end, a tile does not run its command, or Copy Diagnostics
// pastes a path.
import fs from 'node:fs';
import path from 'node:path';

import { main, viewer } from './lib/director.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SHOTS = path.join(ROOT, 'artefacts', 'cockpit-tour', 'shots');
// The workspace record.mjs opens (<out>/run/climate-data)
const WORKSPACE = path.join(ROOT, 'artefacts', 'cockpit-tour', 'run', 'climate-data');
const SIDE_BAR_ICON = main('.activitybar .action-label[aria-label^="Scientific Data Viewer"]');

let count = 0;
async function shot(d, name) {
    await d.pause(800);
    count += 1;
    const file = path.join(SHOTS, `${String(count).padStart(2, '0')}-${name}.png`);
    await d.screenshot(file);
    console.log(`[cockpit-tour] ${path.basename(file)}`);
}

/** Run `fn(doc, ...args)` in the cockpit page; throws when it is not shown. */
async function evalCockpit(d, fn, ...args) {
    for (const sessionId of d.iframes.keys()) {
        const found = await d
            .evaluate(sessionId, () => !!document.getElementById('active-frame')?.contentDocument?.querySelector('.ck-lamps'), [])
            .catch(() => false);
        if (found) {
            return d.evaluateExpression(
                sessionId,
                `(() => { const doc = document.getElementById('active-frame').contentDocument; return (${fn.toString()})(doc, ...${JSON.stringify(args)}); })()`,
            );
        }
    }
    throw new Error('no cockpit shown');
}

const cockpitText = (d) =>
    evalCockpit(d, (doc) => ({
        lamps: [...doc.querySelectorAll('.ck-lamp')].map((l) => `${l.dataset.lamp}:${l.className.split('ck-').pop()}`),
        readouts: [...doc.querySelectorAll('.ck-read')].map((r) => r.textContent),
    })).catch(() => null);

export async function scenario(d) {
    fs.rmSync(SHOTS, { recursive: true, force: true });
    fs.mkdirSync(SHOTS, { recursive: true });

    // 1. The side bar of the extension: the cockpit on top, checked at its first show
    await d.click(SIDE_BAR_ICON);
    await d.waitUntil(async () => (await cockpitText(d))?.readouts[1]?.includes('engines'), {
        timeoutMs: 90000,
        what: 'the cockpit check',
    });
    console.log(`[cockpit-tour] ${JSON.stringify(await cockpitText(d))}`);
    // Labels cut by the width of the side bar (fonts differ between systems)
    const cut = await evalCockpit(d, (doc) =>
        [...doc.querySelectorAll('.ck-label, .ck-group-title')]
            .filter((l) => l.scrollWidth > l.clientWidth)
            .map((l) => `${l.textContent} ${l.scrollWidth}/${l.clientWidth}px`),
    );
    const width = await evalCockpit(d, (doc) => ({
        body: doc.body.clientWidth,
        // The page minus the body: VS Code's padding and the scrollbar gutter
        page: doc.defaultView.innerWidth,
        scrolls: doc.documentElement.scrollHeight > doc.documentElement.clientHeight,
    }));
    console.log(
        `[cockpit-tour] labels cut: ${cut.join(', ') || 'none'} (body ${width.body}px of ${width.page}px, ${width.scrolls ? 'scrolls' : 'fits'})`,
    );
    await shot(d, 'cockpit');

    // 2. A tile runs its command: Open Sample File opens the viewer
    await evalCockpit(d, (doc) => doc.querySelector('[data-control="sample"]').click());
    await d.waitFor(viewer('details.variable-details'), { timeoutMs: 120000 });
    await d.pause(1500);
    await shot(d, 'tile-opened-sample');

    // 3. Copy Diagnostics, pasted in a new file: versions and lamps, no path
    await evalCockpit(d, (doc) => doc.querySelector('[data-control="copyDiagnostics"]').click());
    await d.pause(1500);
    await d.press('Control+N', { show: false });
    await d.pause(800);
    await d.press('Control+V', { show: false });
    await d.pause(800);
    // Monaco draws spaces as no-break spaces
    const pasted = await d.evalMain(() =>
        [...document.querySelectorAll('.monaco-editor .view-line')].map((l) => l.textContent.replace(/\u00a0/g, ' ')).join('\n'),
    );
    console.log(`[cockpit-tour] pasted: ${pasted}`);
    if (!pasted.includes('Scientific Data Viewer') || /\/home\/|\/tmp\/|sample_climate/.test(pasted)) {
        throw new Error(`Copy Diagnostics pasted: ${pasted}`);
    }
    await shot(d, 'diagnostics-pasted');

    // 4. The status bar item focuses the cockpit (it ran the healthcheck before 0.16)
    await d.click(main('.activitybar .action-label[aria-label^="Explorer"]'));
    await d.waitFor(main('.part.sidebar .title-label', { text: 'Explorer' }), { timeoutMs: 10000 });
    await d.click(main('.statusbar-item', { text: 'SDV' }));
    await d.waitFor(main('.part.sidebar .title-label', { text: 'Scientific Data Viewer' }), { timeoutMs: 10000 });
    await shot(d, 'status-bar-focus');

    // 5. A file that fails: Viewers (and Errors) light amber, the Activity Bar icon counts them
    fs.writeFileSync(path.join(WORKSPACE, 'broken.nc'), 'not a netcdf file\n');
    await d.press('Control+P', { show: false });
    await d.pause(600);
    await d.type('broken.nc', { delayMs: 20 });
    await d.pause(800);
    await d.press('Enter', { show: false });
    await d.waitUntil(async () => (await cockpitText(d))?.lamps.includes('viewers:warning'), {
        timeoutMs: 60000,
        what: 'the Viewers lamp lit',
    });
    console.log(`[cockpit-tour] ${JSON.stringify(await cockpitText(d))}`);
    await evalCockpit(d, (doc) => doc.activeElement?.blur());
    await shot(d, 'viewer-error-lamp');
}
