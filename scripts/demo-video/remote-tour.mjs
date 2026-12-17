// Storyboard: a tour of remote Zarr stores (0.15), filmed like the demo video
// but kept as screenshots for the release slides and the docs:
//
//   node scripts/demo-video/record.mjs --skip-setup --scenario scripts/demo-video/remote-tour.mjs \
//        --out artefacts/remote-tour
//
// Screenshots: artefacts/remote-tour/shots/NN-name.png. Needs network (public
// STAC catalogs and Zarr stores: ESA EOPF, Copernicus Marine, Google Cloud ERA5,
// Microsoft Planetary Computer), and .venv for the local store behind a login.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { main, viewer } from './lib/director.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const SHOTS = path.join(ROOT, 'artefacts', 'remote-tour', 'shots');
const ERA5 = 'gs://gcp-public-data-arco-era5/ar/1959-2022-full_37-1h-0p25deg-chunk-1.zarr-v2';
const PRIVATE = 's3://veda-data-store/oco2-geos-l3-daily/OCO2_GEOS_L3CO2_day.zarr';
// Planetary Computer: refuses anonymous reads, opened with its anonymous token
const DAYMET = 'https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr';
// EOPF v3 (GeoZarr multiscales: overview levels r10m to r720m), the product of
// the manual test plan; kept until about the end of October 2027
const EOPF_V3 =
    'https://data.eodc.eu/collections/EOPF_ZARR/products/cpm_v300/S02MSIL2A/2026/10/29/' +
    'S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815.zarr';

// A local store behind a login (scripts/qa/remote/private_store.py); its token is a test value
const LOGIN_PORT = 8765;
const LOGIN_STORE = `http://127.0.0.1:${LOGIN_PORT}/ocean.zarr`;
const LOGIN_TOKEN = 'sdv-local-test-token'; // pragma: allowlist secret

const row = (text, extra = {}) => main('.monaco-list-row', { text, ...extra });
const quickPick = (text) => main('.quick-input-widget .monaco-list-row', { text });
const SIDE_BAR_ICON = main('.activitybar .action-label[aria-label^="Scientific Data Viewer"]');
const variable = (name, css = '') => viewer(`.variable-plot-controls[data-variable="${name}"] ${css}`);
const editor = (css = '') => viewer(`.plot-editor ${css}`);
const sliceBox = (dim, part) =>
    editor(`.dimension-slice-row[data-dimension="${dim}"] .slice-part[data-part="${part}"]`);

let count = 0;
async function shot(d, name) {
    await d.pause(800);
    count += 1;
    const file = path.join(SHOTS, `${String(count).padStart(2, '0')}-${name}.png`);
    await d.screenshot(file);
    console.log(`[remote-tour] ${path.basename(file)}`);
}

/** Open the <details> of a variable (and its group's) and scroll to its buttons. */
async function openVariable(d, name) {
    await d.evalViewer((doc, win, v) => {
        const details = doc.querySelector(`details.variable-details[data-variable="${v}"]`);
        for (let el = details; el; el = el.parentElement) {
            if (el.tagName === 'DETAILS') el.open = true;
        }
    }, name);
    await d.scrollIntoView(variable(name, '[data-action="create-plot"]'), { block: 'center', durationMs: 500 });
}

/** Create Plot of `name`; resolves to 'image' or 'error' (`wantImage`: the
 * image only, when an earlier refusal is still shown). */
async function plot(d, name, wantImage = false) {
    await d.click(variable(name, '[data-action="create-plot"]'));
    return d.waitUntil(
        async () => {
            const state = await d.evalViewer((doc, win, v) => {
                const c = doc.querySelector(`.variable-plot-controls[data-variable="${v}"]`);
                if (c?.querySelector('.plot-image-container img')?.src) return 'image';
                const error = c?.querySelector('.plot-error:not(.hidden)');
                return error?.textContent.trim() ? 'error' : null;
            }, name);
            return wantImage && state === 'error' ? null : state;
        },
        { timeoutMs: 120000, what: `plot of ${name}` },
    );
}

/** Settings of `name`, then type each `{ dim: [start, stop] }` in its slice boxes. */
async function typeSlices(d, name, slices) {
    await d.click(variable(name, '.plot-settings-button'));
    await d.waitFor(editor(), { timeoutMs: 10000 });
    for (const [dim, parts] of Object.entries(slices)) {
        for (const [part, value] of [['start', parts[0]], ['stop', parts[1]]]) {
            if (value !== undefined) {
                await d.click(sliceBox(dim, part));
                await d.type(value, { delayMs: 60 });
            }
        }
    }
}

/** Troubleshooting > How this file was opened, unfolded and scrolled to;
 * `lineEnd`: its call scrolled to the end of the lines (the location's comment). */
async function showOpenReport(d, lineEnd = false) {
    await d.evalViewer((doc, win, end) => {
        const summary = [...doc.querySelectorAll('summary')].find((s) =>
            s.textContent.includes('How this file was opened'),
        );
        for (let el = summary?.parentElement; el; el = el.parentElement) {
            if (el.tagName === 'DETAILS') el.open = true;
        }
        summary?.scrollIntoView({ block: 'start' });
        const call = summary?.parentElement.querySelector('pre');
        if (end && call) {
            call.scrollLeft = call.scrollWidth;
        }
    }, lineEnd);
}

/** Plot `name` and scroll to its image. */
async function plotAndShow(d, name, wantImage = false) {
    await plot(d, name, wantImage);
    await d.scrollIntoView(variable(name, '.plot-image-container img'), { block: 'center', durationMs: 500 });
}

/** Click a tree row and wait for `child`; the → key if the click only selected it. */
async function expand(d, text, child) {
    await d.click(row(text));
    try {
        await d.waitFor(row(child), { timeoutMs: 8000 });
    } catch {
        await d.press('ArrowRight', { show: false });
        await d.waitFor(row(child), { timeoutMs: 60000 });
    }
}

/** Command palette > Open Remote Dataset (Zarr URL)... with `url`. */
async function openUrl(d, url) {
    await d.press('Control+Shift+P');
    await d.type('open remote dataset', { delayMs: 30 });
    await d.click(quickPick('Open Remote Dataset (Zarr URL)'));
    await d.waitFor(main('.quick-input-widget input'), { timeoutMs: 10000 });
    await d.press('Control+A', { show: false });
    await d.type(url, { delayMs: 10 });
    await d.press('Enter');
}

/** Run `fn(doc, ...args)` in the Advanced Search page (the webview whose page has #text). */
async function evalSearch(d, fn, ...args) {
    for (const sessionId of d.iframes.keys()) {
        const found = await d
            .evaluate(sessionId, () => !!document.getElementById('active-frame')?.contentDocument?.getElementById('text'), [])
            .catch(() => false);
        if (found) {
            return d.evaluateExpression(
                sessionId,
                `(() => { const doc = document.getElementById('active-frame').contentDocument; return (${fn.toString()})(doc, ...${JSON.stringify(args)}); })()`,
            );
        }
    }
    throw new Error('no Advanced Search page open');
}

/** Scroll the search page to put `css` at its top. */
const searchScroll = (d, css) => evalSearch(d, (doc, s) => doc.querySelector(s).scrollIntoView({ block: 'start' }), css);

/** Window point of a longitude, latitude on the search map, as it is shown now. */
async function mapPointer(d) {
    const frame = await d.evalMain(() => {
        const r = [...document.querySelectorAll('iframe.webview')].find((f) => f.getBoundingClientRect().width > 0).getBoundingClientRect();
        return { x: r.x, y: r.y };
    });
    const map = await evalSearch(d, (doc) => {
        const a = document.getElementById('active-frame').getBoundingClientRect();
        const svg = doc.querySelector('.map-svg');
        const e = svg.getBoundingClientRect();
        return { x: a.x + e.x, y: a.y + e.y, width: e.width, height: e.height, viewBox: svg.getAttribute('viewBox') };
    });
    const [vx, vy, vw, vh] = map.viewBox.split(' ').map(Number);
    return (lon, lat) => ({
        x: frame.x + map.x + ((lon - vx) / vw) * map.width,
        y: frame.y + map.y + ((-lat - vy) / vh) * map.height,
    });
}

/** Raw mouse event of the left button (`extra`: clickCount, buttons...). */
const mouse = (d, type, { x, y }, extra = {}) =>
    d.cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', ...extra }, d.session);

/** Drag the mouse from `a` to `b` in 10 steps. */
async function drag(d, a, b) {
    await mouse(d, 'mouseMoved', a, { button: 'none' });
    await mouse(d, 'mousePressed', a, { clickCount: 1 });
    for (let i = 1; i <= 10; i++) {
        await mouse(d, 'mouseMoved', { x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 }, { buttons: 1 });
        await d.pause(30);
    }
    await mouse(d, 'mouseReleased', b, { clickCount: 1 });
}

/** Start the local store behind a login; resolves once it serves. */
function startPrivateStore() {
    const server = spawn(
        path.join(ROOT, '.venv', 'bin', 'python'),
        [path.join(ROOT, 'scripts', 'qa', 'remote', 'private_store.py'), '--port', String(LOGIN_PORT)],
        { stdio: ['ignore', 'pipe', 'ignore'] },
    );
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('private_store.py did not start')), 60000);
        server.stdout.on('data', (chunk) => {
            if (String(chunk).includes('Store:')) {
                clearTimeout(timer);
                resolve(server);
            }
        });
        server.on('exit', (code) => {
            clearTimeout(timer);
            reject(new Error(`private_store.py exited (${code})`));
        });
    });
}

export async function scenario(d) {
    fs.rmSync(SHOTS, { recursive: true, force: true });
    fs.mkdirSync(SHOTS, { recursive: true });

    // 1. The Remote Data view: public STAC catalogs, in the side bar of the
    // extension's icon in the Activity Bar
    await d.click(SIDE_BAR_ICON);
    await d.waitFor(row('ESA EOPF Sentinel Zarr Samples'), { timeoutMs: 30000 });
    await d.pause(1500);
    await expand(d, 'ESA EOPF Sentinel Zarr Samples', 'Sentinel-2 Level-2A');
    await shot(d, 'catalog-collections');

    // 2. Search a collection: last 365 days, around Nice, least cloudy first
    await expand(d, 'Sentinel-2 Level-2A', 'Load more');
    await d.click(main('.monaco-list-row.selected .codicon-search'));
    await d.click(quickPick('Last 365 days'));
    await d.waitFor(main('.quick-input-widget input'), { timeoutMs: 10000 });
    await d.type('6.9,43.5,7.2,43.75', { delayMs: 20 });
    await d.press('Enter');
    await d.click(quickPick('Least cloudy first'));
    await d.waitFor(row('Search · last 365 days'), { timeoutMs: 60000 });
    await shot(d, 'search-results');

    // 3. An item and its Zarr assets: the product, groups and arrays inside it
    await expand(d, 'T32TLP', 'SR_10m');
    await shot(d, 'item-assets');

    // 4. A group asset opens the whole product, scrolled to the group
    await d.click(row('SR_10m'));
    await d.waitFor(viewer('details.variable-details'), { timeoutMs: 120000 });
    await d.pause(2500);
    await shot(d, 'product-at-group');

    // 5. A band at 60 m: plotted; the same band at 10 m: refused before any download
    await openVariable(d, '/measurements/reflectance/r60m/b04');
    if ((await plot(d, '/measurements/reflectance/r60m/b04')) === 'image') {
        await d.scrollIntoView(variable('/measurements/reflectance/r60m/b04', '.plot-image-container img'), {
            block: 'center',
            durationMs: 500,
        });
    }
    await shot(d, 'plot-r60m');
    const b04 = '/measurements/reflectance/r10m/b04';
    await openVariable(d, b04);
    await plot(d, b04);
    await d.scrollIntoView(variable(b04, '.plot-error'), { block: 'center', durationMs: 500 });
    await shot(d, 'budget-refusal');

    // 5b. The window it offers: the size next to Create Plot follows the
    // slices typed, then the plot
    await typeSlices(d, b04, { y: ['4096', '8192'], x: ['2048', '8192'] });
    await d.scrollIntoView(variable(b04, '[data-action="create-plot"]'), { block: 'center', durationMs: 500 });
    await shot(d, 'window-estimate');
    await d.press('Escape', { show: false });
    await plotAndShow(d, b04, true);
    await shot(d, 'window-plot');

    // 6. How this file was opened: the call, for a remote store
    await showOpenReport(d);
    await shot(d, 'open-report');

    // 7. Any public store by URL: ERA5 on Google Cloud (gs://)
    await d.press('Control+W', { show: false });
    await openUrl(d, ERA5);
    await d.waitFor(viewer('details.variable-details[data-variable="/2m_temperature"]'), { timeoutMs: 120000 });
    await d.pause(1500);
    await shot(d, 'era5-info');
    await openVariable(d, '/2m_temperature');
    await typeSlices(d, '/2m_temperature', { time: ['0'] });
    await d.press('Escape', { show: false });
    await plotAndShow(d, '/2m_temperature');
    await shot(d, 'era5-plot');

    // 7b. Microsoft Planetary Computer: signed with its anonymous token
    await d.press('Control+W', { show: false });
    await openUrl(d, DAYMET);
    await d.waitFor(viewer('details.variable-details[data-variable="/tmax"]'), { timeoutMs: 120000 });
    await openVariable(d, '/tmax');
    await typeSlices(d, '/tmax', { time: ['0'] });
    await d.press('Escape', { show: false });
    await plotAndShow(d, '/tmax');
    await shot(d, 'planetary-computer');
    await showOpenReport(d, true);
    await shot(d, 'planetary-computer-report');

    // 7c. EOPF v3: the overview levels a refusal offers, finest first
    await d.press('Control+W', { show: false });
    await openUrl(d, EOPF_V3);
    await d.waitFor(viewer(`details.variable-details[data-variable="${b04}"]`), { timeoutMs: 120000 });
    await openVariable(d, b04);
    await plot(d, b04);
    await d.scrollIntoView(variable(b04, '.plot-error'), { block: 'center', durationMs: 500 });
    await shot(d, 'overview-levels');
    await openVariable(d, '/measurements/reflectance/r720m/b04');
    await plotAndShow(d, '/measurements/reflectance/r720m/b04');
    await shot(d, 'overview-r720m');

    // 8. Copernicus Marine, a static catalog: product > dataset > its Zarr
    // stores (a view shows its title actions on hover: Collapse All first).
    // One viewer tab at a time: the Director reads the first one it finds.
    await d.press('Control+W', { show: false });
    await d.hover(main('.part.sidebar'));
    await d.click(main('.part.sidebar .codicon-collapse-all'));
    await d.pause(1000);
    await expand(d, 'Copernicus Marine', 'GLOBAL_ANALYSISFORECAST_PHY_001_024');
    await expand(d, 'GLOBAL_ANALYSISFORECAST_PHY_001_024', 'Statics (bathymetry)');
    await expand(d, 'Statics (bathymetry)', 'downsampled4');
    await shot(d, 'cmems-static-catalog');
    await d.hover(row('static: Dataset in Zarr'));
    try {
        await d.waitFor(main('.monaco-hover', { text: 'Dimensions' }), { timeoutMs: 10000 });
    } catch {
        console.log('[remote-tour] no tooltip on static: shot taken anyway');
    }
    await shot(d, 'datacube-tooltip');
    await d.click(row('downsampled4'));
    await d.waitFor(viewer('details.variable-details[data-variable="/deptho"]'), { timeoutMs: 120000 });
    await openVariable(d, '/deptho');
    await plotAndShow(d, '/deptho');
    await shot(d, 'cmems-bathymetry');

    // 9. Recent: every store opened, from the view or by URL
    await expand(d, 'Recent', 'zarr-v2');
    await shot(d, 'recent');

    // 10. A private store: a message, not a crash
    await d.press('Control+W', { show: false });
    await openUrl(d, PRIVATE);
    await d.waitFor(viewer('#error:not(.hidden)'), { timeoutMs: 60000 });
    await shot(d, 'private-store');

    // 11. A store behind a login (local server, token): Add credentials on the
    // error page, the panel reloaded with them, the open report naming them
    const server = await startPrivateStore();
    try {
        await d.press('Control+W', { show: false });
        await openUrl(d, LOGIN_STORE);
        await d.waitFor(viewer('#error:not(.hidden)'), { timeoutMs: 60000 });
        await shot(d, 'login-refused');
        await d.click(viewer('[data-action="add-credentials"]'));
        await d.pause(1000);
        await d.press('Enter');
        await d.waitFor(quickPick('Token'), { timeoutMs: 10000 });
        await shot(d, 'login-kind');
        await d.click(quickPick('Token'));
        await d.waitFor(main('.quick-input-widget input[type="password"]'), { timeoutMs: 10000 });
        await d.type(LOGIN_TOKEN, { delayMs: 10 });
        await d.press('Enter');
        await d.waitFor(viewer('details.variable-details[data-variable="/sst"]'), { timeoutMs: 60000 });
        await shot(d, 'login-opened');
        await openVariable(d, '/sst');
        await typeSlices(d, '/sst', { time: ['0'] });
        await d.press('Escape', { show: false });
        await plotAndShow(d, '/sst');
        await shot(d, 'login-plot');
        await showOpenReport(d, true);
        await shot(d, 'login-open-report');
        const shown = await d.evalViewer((doc, win, token) => doc.body.innerHTML.includes(token), LOGIN_TOKEN);
        if (shown) {
            throw new Error('the token is shown in the viewer');
        }
    } finally {
        server.kill();
    }

    // 12. Advanced Search of an EOPF collection: the form and its CQL2 text
    await d.press('Control+W', { show: false });
    await d.hover(main('.part.sidebar'));
    await d.click(main('.part.sidebar .codicon-collapse-all'));
    await d.pause(1000);
    await expand(d, 'ESA EOPF Sentinel Zarr Samples', 'Sentinel-2 Level-2A');
    await expand(d, 'Sentinel-2 Level-2A', 'Load more');
    await d.click(main('.monaco-list-row.selected .codicon-filter'));
    await d.waitUntil(async () => (await evalSearch(d, (doc) => doc.getElementById('text').value).catch(() => '')) || false, {
        timeoutMs: 30000,
        what: 'Advanced Search tab',
    });
    await d.pause(1000);
    await shot(d, 'search-form');

    // 12b. A box dragged on the map fills the fields and the two sliders
    await evalSearch(d, (doc) => {
        doc.querySelector('input[name="area"][value="box"]').click();
        doc.querySelector('[data-tool="box"]').click();
    });
    await searchScroll(d, '#area-section');
    await d.pause(500);
    let at = await mapPointer(d);
    await drag(d, at(-10, 60), at(20, 36));
    await d.pause(500);
    const box = await evalSearch(d, (doc) => ['w', 's', 'e', 'n'].map((id) => doc.getElementById(id).value));
    await shot(d, 'search-box');

    // 12c. A polygon clicked on the zoomed map; the box comes back with Box
    await evalSearch(d, (doc) => doc.querySelector('[data-tool="polygon"]').click());
    const centre = at(7, 45.5);
    for (let i = 0; i < 12; i++) {
        await d.cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', ...centre, deltaX: 0, deltaY: -120 }, d.session);
        await d.pause(80);
    }
    await d.pause(300);
    await searchScroll(d, '#area-section');
    await d.pause(300);
    at = await mapPointer(d);
    const corners = [at(5.5, 44), at(9, 44.3), at(10.2, 46.4), at(7, 47.2)];
    for (const p of corners) {
        await mouse(d, 'mouseMoved', p, { button: 'none' });
        await mouse(d, 'mousePressed', p, { clickCount: 1 });
        await mouse(d, 'mouseReleased', p, { clickCount: 1 });
        await d.pause(300);
    }
    await mouse(d, 'mousePressed', corners[3], { clickCount: 2 });
    await mouse(d, 'mouseReleased', corners[3], { clickCount: 2 });
    await d.pause(500);
    await searchScroll(d, '#area-section');
    await shot(d, 'search-polygon');
    const boxAgain = await evalSearch(d, (doc) => {
        doc.querySelector('input[name="area"][value="box"]').click();
        return ['w', 's', 'e', 'n'].map((id) => doc.getElementById(id).value);
    });
    if (boxAgain.join() !== box.join()) {
        throw new Error(`the box drawn first did not come back: ${box} -> ${boxAgain}`);
    }

    // 12d. Typed in the CQL2 text: a condition the form shows (a filter row)
    // and one it cannot (OR), kept under Other conditions; sorted least cloudy first
    await evalSearch(d, (doc) => {
        const set = (id, value, event) => {
            doc.getElementById(id).value = value;
            doc.getElementById(id).dispatchEvent(new Event(event, { bubbles: true }));
        };
        set('lastDays', '90', 'input');
        set('sort-field', 'eo:cloud_cover', 'change');
        set('sort-dir', 'asc', 'change');
        const text = doc.getElementById('text');
        set('text', `${text.value} AND eo:cloud_cover < 20 AND (eo:snow_cover < 1 OR view:sun_elevation > 20)`, 'change');
    });
    await searchScroll(d, '#filter-section');
    await d.pause(500);
    await shot(d, 'search-text');

    // 12e. Search: the items come first under the collection
    await evalSearch(d, (doc) => doc.getElementById('search').click());
    await d.waitUntil(
        async () => {
            const status = await evalSearch(d, (doc) => doc.getElementById('status').textContent);
            return status && !/Searching/i.test(status) ? status : false;
        },
        { timeoutMs: 90000, what: 'search status' },
    );
    await evalSearch(d, (doc) => window.scrollTo(0, doc.body.scrollHeight));
    await d.moveTo(1200, 60); // off the funnel, on the workbench: its tooltip goes
    await d.pause(1000);
    await shot(d, 'search-results');

    // 12f. Its context menu: Edit Search, Copy Search as Python / curl, Save Search
    const searchRow = await d.rect(row('Search ·'));
    const middle = { x: searchRow.x + searchRow.width / 2, y: searchRow.y + searchRow.height / 2 };
    await mouse(d, 'mouseMoved', middle, { button: 'none' });
    await mouse(d, 'mousePressed', middle, { button: 'right', clickCount: 1 });
    await mouse(d, 'mouseReleased', middle, { button: 'right', clickCount: 1 });
    await d.waitFor(main('.monaco-menu .action-label', { text: 'Copy Search as Python' }), { timeoutMs: 10000 });
    await shot(d, 'search-menu');
    await d.press('Escape', { show: false });

    // 12g. Saved under Saved Searches, run again from there
    await d.click(row('Search ·'));
    await d.click(main('.monaco-list-row.selected .codicon-save'));
    await d.waitFor(main('.quick-input-widget input'), { timeoutMs: 10000 });
    await d.press('Control+A', { show: false });
    await d.type('Western Europe, little cloud', { delayMs: 20 });
    await d.press('Enter');
    await d.waitFor(row('Saved Searches'), { timeoutMs: 10000 });
    await d.click(row('Sentinel-2 Level-2A'));
    await d.press('ArrowLeft', { show: false }); // its items are not the saved search's
    await expand(d, 'Saved Searches', 'Western Europe, little cloud');
    await expand(d, 'Western Europe, little cloud', 'MSIL2A');
    await shot(d, 'saved-search');

    // 13. Filter... on a catalog: the products whose name holds "medsea"
    await d.hover(main('.part.sidebar'));
    await d.click(main('.part.sidebar .codicon-collapse-all'));
    await d.pause(1000);
    await d.hover(row('Copernicus Marine'));
    await d.click(main('.monaco-list-row:hover .codicon-list-filter'));
    await d.waitFor(main('.quick-input-widget input'), { timeoutMs: 10000 });
    await d.type('medsea', { delayMs: 60 });
    await d.pause(6000);
    await d.press('Enter');
    await d.waitFor(row('MEDSEA'), { timeoutMs: 60000 });
    await d.moveTo(1200, 60); // no tooltip of the Filter button
    await d.pause(800);
    await shot(d, 'catalog-filter');

    // 14. The footprint of a STAC Item: the root group of an EOPF product
    // holds its Item (stac_discovery), drawn on the world map of the search
    await openUrl(d, EOPF_V3);
    await d.waitFor(viewer('.footprint-map svg'), { timeoutMs: 120000 });
    await d.evalViewer((doc) => {
        for (let el = doc.querySelector('.footprint-map'); el; el = el.parentElement) {
            if (el.tagName === 'DETAILS') el.open = true;
        }
    });
    await d.scrollIntoView(viewer('.footprint-map'), { block: 'center', durationMs: 500 });
    await d.moveTo(1200, 60);
    await shot(d, 'stac-footprint');
}
