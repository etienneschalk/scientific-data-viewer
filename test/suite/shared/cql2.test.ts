import * as assert from 'assert';
import {
    curlCommand,
    DEFAULT_FORM,
    fromCql2Text,
    parsePolygon,
    pythonSnippet,
    Queryables,
    SearchForm,
    searchUrl,
    toCql2Text,
    unknownProperties,
    bboxProblem,
} from '../../../src/shared/cql2';

/** The queryables of EOPF Sentinel-2 L2A (2026-12-15). */
const EOPF: Queryables = {
    id: 'other',
    datetime: 'datetime',
    geometry: 'other',
    'eo:cloud_cover': 'number',
    'eo:snow_cover': 'number',
    platform: 'string',
};
const NOW = new Date('2026-12-15T10:30:00Z');

function form(fields: Partial<SearchForm>): SearchForm {
    return { ...DEFAULT_FORM, period: null, ...fields };
}

suite('CQL2 text of the advanced search', () => {
    test('the form writes one term per line, in the shapes EOPF answers', () => {
        const text = toCql2Text(
            form({
                period: { from: '2026-06-01', to: '2026-08-31' },
                area: { bbox: [6.9, 43.5, 7.3, 43.8] },
                filters: [
                    { property: 'eo:cloud_cover', op: '<', value: '5' },
                    { property: 'id', op: 'like', value: 'T32TLP' },
                    {
                        property: 'platform',
                        op: 'in',
                        value: "sentinel-2a, it's",
                    },
                    { property: 'eo:snow_cover', op: '>=', value: '' },
                ],
                other: ['NOT (eo:snow_cover > 50)'],
            }),
            EOPF,
            NOW,
        );
        assert.strictEqual(
            text,
            [
                "datetime >= TIMESTAMP('2026-06-01T00:00:00Z')",
                "AND datetime < TIMESTAMP('2026-09-01T00:00:00Z')",
                'AND S_INTERSECTS(geometry, POLYGON((6.9 43.5, 7.3 43.5, 7.3 43.8, 6.9 43.8, 6.9 43.5)))',
                'AND eo:cloud_cover < 5',
                "AND id LIKE '%T32TLP%'",
                "AND platform IN ('sentinel-2a', 'it''s')",
                'AND NOT (eo:snow_cover > 50)',
            ].join('\n'),
        );
        // No BBOX(...) and no BETWEEN: EOPF returns no item for them
        assert.ok(!/BBOX|BETWEEN/.test(text));
    });

    test('last N days starts at midnight UTC, N days ago', () => {
        assert.strictEqual(
            toCql2Text(form({ period: { lastDays: 30 } }), EOPF, NOW),
            "datetime >= TIMESTAMP('2026-11-15T00:00:00Z')",
        );
        assert.strictEqual(toCql2Text(form({}), EOPF, NOW), '');
    });

    test('the text is read back into the form; what the form cannot show is kept as typed', () => {
        const text = [
            "datetime >= TIMESTAMP('2026-06-01T00:00:00Z') AND",
            "datetime < TIMESTAMP('2026-09-01T00:00:00Z')",
            'and s_intersects(geometry, POLYGON((0 0, 10 0, 5 8, 0 0)))',
            'AND eo:cloud_cover <= -0.5',
            "AND id LIKE 'S2B%'",
            'AND eo:cloud_cover IN (0, 100)',
            "AND (platform = 'sentinel-2a' OR platform = 'sentinel-2b')",
            'AND eo:cloud_cover BETWEEN 1 AND 3',
            'AND cloudiness < 5',
        ].join('\n');
        const result = fromCql2Text(text, EOPF);
        assert.ok(result.ok);
        assert.deepStrictEqual(result.period, {
            from: '2026-06-01',
            to: '2026-08-31',
        });
        assert.deepStrictEqual(result.area, {
            polygon: [
                [0, 0],
                [10, 0],
                [5, 8],
                [0, 0],
            ],
        });
        assert.deepStrictEqual(result.filters, [
            { property: 'eo:cloud_cover', op: '<=', value: '-0.5' },
            { property: 'id', op: 'like', value: 'S2B%' },
            { property: 'eo:cloud_cover', op: 'in', value: '0, 100' },
        ]);
        assert.deepStrictEqual(result.other, [
            "(platform = 'sentinel-2a' OR platform = 'sentinel-2b')",
            'eo:cloud_cover BETWEEN 1 AND 3',
            'cloudiness < 5',
        ]);
    });

    test('round trip: the form gives back the same text', () => {
        const original = form({
            period: { from: '2026-01-01' },
            area: { bbox: [-10, 35.5, 30, 60] },
            filters: [
                { property: 'eo:cloud_cover', op: '>', value: '1' },
                { property: 'platform', op: '=', value: 'sentinel-2a' },
                { property: 'id', op: 'like', value: 'T32TLP' },
            ],
            other: ['eo:snow_cover IS NULL'],
        });
        const text = toCql2Text(original, EOPF, NOW);
        const result = fromCql2Text(text, EOPF);
        assert.ok(result.ok);
        const { period, area, filters, other } = result;
        assert.deepStrictEqual(
            { ...original, period, area, filters, other },
            original,
        );
        assert.strictEqual(
            toCql2Text(
                { ...original, period, area, filters, other },
                EOPF,
                NOW,
            ),
            text,
        );
    });

    test('a field written twice keeps its first term; the current relative period is kept', () => {
        const box =
            'S_INTERSECTS(geometry, POLYGON((0 0, 1 0, 1 1, 0 1, 0 0)))';
        const result = fromCql2Text(
            `${box} AND ${box.replace(/1/g, '2')} AND datetime >= TIMESTAMP('2026-11-15T00:00:00Z')`,
            EOPF,
            form({ period: { lastDays: 30 } }),
            NOW,
        );
        assert.ok(result.ok);
        assert.deepStrictEqual(result.area, { bbox: [0, 0, 1, 1] });
        assert.strictEqual(result.other.length, 1);
        assert.deepStrictEqual(result.period, { lastDays: 30 });
    });

    test('an unreadable text says why', () => {
        for (const [text, reason] of [
            ["platform = 'sentinel", 'a quote is not closed'],
            ['(eo:cloud_cover < 5', 'a bracket is not closed'],
            ['eo:cloud_cover < 5)', 'a closing bracket has no opening one'],
            ['eo:cloud_cover < 5 ; DROP', '";" is not part of CQL2'],
        ]) {
            assert.deepStrictEqual(fromCql2Text(text, EOPF), {
                ok: false,
                error: reason,
            });
        }
        // Quotes and brackets inside strings are text
        assert.ok(fromCql2Text("id LIKE '%(x''%'", EOPF).ok);
    });

    test('names that are not queryables are reported (functions and keywords aside)', () => {
        assert.deepStrictEqual(
            unknownProperties(
                'cloudiness < 5 AND S_INTERSECTS(geometry, POLYGON((0 0, 1 0, 1 1, 0 0))) AND id IS NOT NULL AND "sat:orbit" = 3',
                EOPF,
            ),
            ['cloudiness', 'sat:orbit'],
        );
        assert.deepStrictEqual(unknownProperties('cloudiness < 5', {}), []);
    });

    test('a pasted polygon: GeoJSON or WKT, an open ring is closed', () => {
        const ring = [
            [0, 0],
            [10, 0],
            [5, 8],
            [0, 0],
        ];
        const feature = JSON.stringify({
            type: 'FeatureCollection',
            features: [
                {
                    type: 'Feature',
                    geometry: { type: 'Polygon', coordinates: [ring] },
                },
            ],
        });
        assert.deepStrictEqual(parsePolygon(feature), { polygon: ring });
        assert.deepStrictEqual(parsePolygon('POLYGON((0 0, 10 0, 5 8))'), {
            polygon: ring,
        });
        assert.deepStrictEqual(
            parsePolygon('{"type": "Point", "coordinates": [0, 0]}'),
            {
                error: 'a GeoJSON Polygon is needed, not Point',
            },
        );
        assert.deepStrictEqual(parsePolygon('POLYGON((0 0, 1 1))'), {
            error: 'a polygon needs at least 3 corners, then its first point again',
        });
        assert.deepStrictEqual(parsePolygon('POLYGON((0 0, 200 0, 5 8))'), {
            error: 'longitudes go from -180 to 180, latitudes from -90 to 90',
        });
    });

    test('a box needs west < east and south < north', () => {
        assert.strictEqual(bboxProblem([6.9, 43.5, 7.3, 43.8]), undefined);
        assert.match(bboxProblem([170, 0, -170, 10]) ?? '', /180th meridian/);
        assert.match(
            bboxProblem([0, 10, 1, 5]) ?? '',
            /south must be below north/,
        );
    });

    test('the GET request, Python and curl say the same query', () => {
        const request = {
            filterText: "eo:cloud_cover < 5\nAND id LIKE '%T32TLP%'",
            sortby: { field: 'eo:cloud_cover', direction: 'asc' as const },
            limit: 20,
        };
        const url = searchUrl(
            'https://stac.core.eopf.eodc.eu/search',
            'sentinel-2-l2a',
            request,
        );
        const params = new URL(url).searchParams;
        assert.strictEqual(params.get('collections'), 'sentinel-2-l2a');
        assert.strictEqual(params.get('filter-lang'), 'cql2-text');
        // On one line: EOPF answers HTTP 500 to a line break
        assert.strictEqual(
            params.get('filter'),
            "eo:cloud_cover < 5 AND id LIKE '%T32TLP%'",
        );
        assert.strictEqual(params.get('sortby'), '+properties.eo:cloud_cover');
        assert.strictEqual(params.get('limit'), '20');
        assert.ok(url.includes('sortby=%2Bproperties'), 'the + is encoded');
        assert.strictEqual(
            new URL(
                searchUrl('https://x/search', 'c', {
                    ...request,
                    filterText: ' ',
                }),
            ).searchParams.has('filter'),
            false,
        );
        assert.strictEqual(
            pythonSnippet(
                'https://stac.core.eopf.eodc.eu',
                'sentinel-2-l2a',
                request,
            ),
            [
                'from pystac_client import Client',
                '',
                'items = Client.open("https://stac.core.eopf.eodc.eu").search(',
                '    collections=["sentinel-2-l2a"],',
                `    filter="eo:cloud_cover < 5 AND id LIKE '%T32TLP%'",`,
                '    filter_lang="cql2-text",',
                '    sortby="+properties.eo:cloud_cover",',
                '    max_items=20,',
                '    method="GET",',
                ').item_collection()',
                '',
            ].join('\n'),
        );
        assert.strictEqual(
            curlCommand("https://x/search?q='a'"),
            "curl 'https://x/search?q='\\''a'\\'''\n",
        );
    });
});
