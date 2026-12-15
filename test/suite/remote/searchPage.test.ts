import * as assert from 'assert';
import { readWebviewAsset } from '../../../src/panel/WebviewAssets';
import { SEARCH_SCRIPT, searchPageHtml } from '../../../src/remote/searchPanel';
import { DEFAULT_FORM, Queryables } from '../../../src/shared/cql2';

const { JSDOM } = require('jsdom');

const QUERYABLES: Queryables = {
    id: 'other',
    datetime: 'datetime',
    geometry: 'other',
    'eo:cloud_cover': 'number',
    platform: 'string',
};
const EVIL = '<img src=x onerror="window.pwned=1">';

/** The search page (out/webview/search.js) in jsdom, with a fake VS Code API. */
function openPage() {
    const posted: any[] = [];
    const dom = new JSDOM(
        searchPageHtml({ inline: readWebviewAsset(SEARCH_SCRIPT, true) }),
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
    const send = (data: unknown) =>
        window.dispatchEvent(new window.MessageEvent('message', { data }));
    const byId = (id: string): any => doc.getElementById(id);
    const set = (element: any, value: string, event = 'input') => {
        element.value = value;
        element.dispatchEvent(new window.Event(event, { bubbles: true }));
    };
    const click = (element: any) =>
        element.dispatchEvent(
            new window.MouseEvent('click', { bubbles: true }),
        );
    const check = (name: string, value: string) => {
        const radio = doc.querySelector(
            `input[name="${name}"][value="${value}"]`,
        );
        radio.checked = true;
        radio.dispatchEvent(new window.Event('change', { bubbles: true }));
    };
    const text = () => byId('text').value as string;
    send({
        type: 'init',
        title: `Sentinel-2 ${EVIL}`,
        catalog: 'ESA EOPF',
        queryables: QUERYABLES,
        form: DEFAULT_FORM,
    });
    return { window, doc, posted, send, byId, set, click, check, text };
}

suite('Advanced search page Test Suite', () => {
    test('asks for its data, shows catalog text as text, writes the text of the form', () => {
        const page = openPage();
        assert.deepStrictEqual(page.posted[0], { type: 'ready' });
        assert.strictEqual(
            page.byId('title').textContent,
            `Sentinel-2 ${EVIL}`,
        );
        assert.strictEqual(page.doc.querySelectorAll('img').length, 0);
        assert.strictEqual(page.window.pwned, undefined);
        assert.match(
            page.text(),
            /^datetime >= TIMESTAMP\('\d{4}-\d{2}-\d{2}T00:00:00Z'\)$/,
        );
        assert.deepStrictEqual(
            [...page.byId('sort-field').options].map((o: any) => o.value),
            ['datetime', 'eo:cloud_cover', 'platform', 'id'],
        );
    });

    test('form to text: period, box, filters, sort', () => {
        const page = openPage();
        page.check('period', 'range');
        page.set(page.byId('from'), '2026-06-01');
        page.set(page.byId('to'), '2026-08-31');
        page.check('area', 'box');
        page.set(page.byId('w-range'), '10');
        assert.strictEqual(
            page.byId('w').value,
            '10',
            'the slider moves its field',
        );
        page.set(page.byId('w'), '6.9');
        assert.strictEqual(
            Number(page.byId('w-range').value),
            6.9,
            'and the field its slider',
        );
        page.set(page.byId('e-range'), '0');
        assert.strictEqual(
            page.byId('e').value,
            '7',
            'a handle stops short of the other one',
        );
        const fill = page.byId('longitude-range').style;
        assert.deepStrictEqual(
            ['--slice-from', '--slice-to'].map((name) =>
                Number(fill.getPropertyValue(name)).toFixed(3),
            ),
            ['0.519', '0.519'],
            'the slider fills between its handles',
        );
        page.set(page.byId('s'), '43.5');
        page.set(page.byId('e'), '7.3');
        page.set(page.byId('n'), '43.8');
        page.click(page.byId('add-filter'));
        const [property, op, value] = page.doc.querySelectorAll(
            '.filter-row select, .filter-row input',
        );
        page.set(property, 'eo:cloud_cover', 'change');
        const [, op2, value2] = page.doc.querySelectorAll(
            '.filter-row select, .filter-row input',
        );
        page.set(op2, '<', 'change');
        page.set(value2, '5');
        assert.ok(op && value);
        assert.strictEqual(
            page.text(),
            [
                "datetime >= TIMESTAMP('2026-06-01T00:00:00Z')",
                "AND datetime < TIMESTAMP('2026-09-01T00:00:00Z')",
                'AND S_INTERSECTS(geometry, POLYGON((6.9 43.5, 7.3 43.5, 7.3 43.8, 6.9 43.8, 6.9 43.5)))',
                'AND eo:cloud_cover < 5',
            ].join('\n'),
        );
        page.set(page.byId('sort-field'), 'eo:cloud_cover', 'change');
        page.set(page.byId('sort-dir'), 'asc', 'change');
        page.click(page.byId('search'));
        const search = page.posted.find((m) => m.type === 'search');
        assert.deepStrictEqual(search.request, {
            filterText: page.text(),
            sortby: { field: 'eo:cloud_cover', direction: 'asc' },
            limit: 20,
        });
        assert.strictEqual(page.byId('status').textContent, 'Searching…');
        page.send({
            type: 'status',
            text: '20+ items, in the Remote Data view.',
        });
        assert.strictEqual(page.byId('search').disabled, false);
    });

    test('text to form: known terms fill the form, the others are listed and kept', () => {
        const page = openPage();
        page.set(
            page.byId('text'),
            [
                "id LIKE '%T32TLP%'",
                "AND (platform = 'sentinel-2a' OR platform = 'sentinel-2b')",
                'AND cloudiness < 5',
            ].join('\n'),
            'change',
        );
        assert.ok(
            page.doc.querySelector('input[name="period"][value="any"]').checked,
        );
        const rows = page.doc.querySelectorAll('.filter-row');
        assert.strictEqual(rows.length, 1);
        assert.strictEqual(rows[0].querySelector('input').value, 'T32TLP');
        const other = [...page.doc.querySelectorAll('.other-row code')].map(
            (c: any) => c.textContent,
        );
        assert.deepStrictEqual(other, [
            "(platform = 'sentinel-2a' OR platform = 'sentinel-2b')",
            'cloudiness < 5',
        ]);
        assert.match(
            page.byId('text-problem').textContent,
            /Not a queryable of this collection: cloudiness/,
        );

        // A form change keeps them; their button removes them
        page.check('period', 'last');
        assert.ok(
            page
                .text()
                .includes(
                    "AND (platform = 'sentinel-2a' OR platform = 'sentinel-2b')",
                ),
        );
        page.click(page.doc.querySelectorAll('.other-row button')[1]);
        assert.ok(!page.text().includes('cloudiness'));
        assert.strictEqual(page.byId('text-problem').textContent, '');
    });

    test('an unreadable text keeps the form; Search sends the text as it is', () => {
        const page = openPage();
        page.set(page.byId('text'), "platform = 'sentinel", 'change');
        assert.match(
            page.byId('text-problem').textContent,
            /cannot be read \(a quote is not closed\)/,
        );
        page.click(page.byId('search'));
        assert.strictEqual(
            page.posted.find((m) => m.type === 'search').request.filterText,
            "platform = 'sentinel",
        );
    });

    test('a pasted polygon: Search waits for a valid one', () => {
        const page = openPage();
        page.check('area', 'polygon');
        assert.strictEqual(page.byId('search').disabled, true);
        page.set(
            page.byId('polygon'),
            '{"type": "Point", "coordinates": [0, 0]}',
        );
        assert.match(
            page.byId('area-problem').textContent,
            /GeoJSON Polygon is needed/,
        );
        page.set(page.byId('polygon'), 'POLYGON((0 0, 10 0, 5 8))');
        assert.strictEqual(page.byId('search').disabled, false);
        assert.ok(
            page
                .text()
                .endsWith(
                    'S_INTERSECTS(geometry, POLYGON((0 0, 10 0, 5 8, 0 0)))',
                ),
        );
    });

    test('box, polygon, box: each kind of area comes back as it was', () => {
        const page = openPage();
        page.check('area', 'box');
        for (const [id, value] of [
            ['w', '6.9'],
            ['s', '43.5'],
            ['e', '7.3'],
            ['n', '43.8'],
        ]) {
            page.set(page.byId(id), value);
        }
        page.check('area', 'polygon');
        assert.ok(!page.text().includes('S_INTERSECTS'), 'no polygon yet');
        page.check('area', 'box');
        assert.deepStrictEqual(
            ['w', 's', 'e', 'n'].map((id) => page.byId(id).value),
            ['6.9', '43.5', '7.3', '43.8'],
        );
        assert.ok(
            page
                .text()
                .includes(
                    'POLYGON((6.9 43.5, 7.3 43.5, 7.3 43.8, 6.9 43.8, 6.9 43.5))',
                ),
        );
        page.check('area', 'polygon');
        page.set(page.byId('polygon'), 'POLYGON((0 0, 10 0, 5 8))');
        page.check('area', 'world');
        page.check('area', 'polygon');
        assert.ok(page.text().endsWith('POLYGON((0 0, 10 0, 5 8, 0 0)))'));
        assert.strictEqual(page.byId('search').disabled, false);
    });

    test('the map draws a box and a polygon, zooms, and shows the area of the form', () => {
        const page = openPage();
        const svg = page.doc.querySelector('.map-svg');
        // 1 pixel = 1 degree: the world view is 360 x 180
        svg.getBoundingClientRect = () => ({
            left: 0,
            top: 0,
            width: 360,
            height: 180,
        });
        const pointer = (type: string, x: number, y: number) =>
            svg.dispatchEvent(
                new page.window.PointerEvent(type, {
                    clientX: x,
                    clientY: y,
                    pointerId: 1,
                    bubbles: true,
                }),
            );
        const tool = (name: string) =>
            page.click(page.doc.querySelector(`[data-tool="${name}"]`));
        assert.strictEqual(svg.getAttribute('viewBox'), '-180 -90 360 180');

        tool('box');
        pointer('pointerdown', 190, 40);
        pointer('pointermove', 200, 50);
        pointer('pointerup', 200, 50);
        assert.ok(
            page.doc.querySelector('input[name="area"][value="box"]').checked,
        );
        assert.deepStrictEqual(
            ['w', 's', 'e', 'n'].map((id) => page.byId(id).value),
            ['10', '40', '20', '50'],
        );
        assert.ok(
            page
                .text()
                .includes('POLYGON((10 40, 20 40, 20 50, 10 50, 10 40))'),
        );
        assert.strictEqual(
            page.doc.querySelector('.map-area').getAttribute('d'),
            'M10 -40L20 -40L20 -50L10 -50L10 -40Z',
        );
        assert.strictEqual(svg.dataset.tool, 'move', 'back to Move once drawn');

        tool('polygon');
        for (const [x, y] of [
            [180, 90],
            [190, 90],
            [185, 82],
        ]) {
            pointer('pointerdown', x, y);
            pointer('pointerup', x, y);
        }
        svg.dispatchEvent(
            new page.window.MouseEvent('dblclick', { bubbles: true }),
        );
        assert.ok(
            page.doc.querySelector('input[name="area"][value="polygon"]')
                .checked,
        );
        assert.ok(page.text().endsWith('POLYGON((0 0, 10 0, 5 8, 0 0)))'));

        // The box drawn first comes back with the radio
        page.check('area', 'box');
        assert.strictEqual(page.byId('w').value, '10');

        svg.dispatchEvent(
            new page.window.WheelEvent('wheel', {
                deltaY: -100,
                clientX: 180,
                clientY: 90,
                bubbles: true,
                cancelable: true,
            }),
        );
        assert.strictEqual(svg.getAttribute('viewBox'), '-144 -72 288 144');
        page.click(page.doc.querySelector('[data-zoom="fit"]'));
        assert.notStrictEqual(svg.getAttribute('viewBox'), '-144 -72 288 144');

        // A box typed in the fields shows on the map
        page.set(page.byId('w'), '12');
        assert.ok(
            page.doc
                .querySelector('.map-area')
                .getAttribute('d')!
                .startsWith('M12 -40'),
        );
    });

    test('Copy as Python / curl send the request; Edit Search replaces the form', () => {
        const page = openPage();
        page.click(page.byId('copy-python'));
        page.click(page.byId('copy-curl'));
        assert.deepStrictEqual(
            page.posted.filter((m) => m.type === 'copy').map((m) => m.format),
            ['python', 'curl'],
        );
        page.send({
            type: 'setForm',
            form: {
                ...DEFAULT_FORM,
                period: null,
                filters: [
                    { property: 'platform', op: '=', value: 'sentinel-2a' },
                ],
            },
        });
        assert.strictEqual(page.text(), "platform = 'sentinel-2a'");
    });
});
