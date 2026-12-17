import * as assert from 'assert';
import { stacFootprint } from '../../../src/shared/stacFootprint';

/** The STAC Item of an EOPF Sentinel-2 product (tile T32TLP), shortened. */
const EOPF_ITEM = {
    type: 'Feature',
    stac_version: '1.1.0',
    id: 'S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815',
    geometry: {
        type: 'Polygon',
        coordinates: [
            [
                [6.53, 43.28],
                [6.85, 44.23],
                [7.87, 44.25],
                [7.89, 43.26],
                [6.53, 43.28],
            ],
        ],
    },
    // As published: west and east swapped
    bbox: [7.888, 43.238, 6.535, 44.248],
    properties: { datetime: '2026-10-29T10:20:51.024000Z' },
};

suite('STAC footprint (shared/stacFootprint.ts)', () => {
    test('EOPF: the Item of stac_discovery, its geometry before its wrong bbox', () => {
        const footprint = stacFootprint({
            'proj:code': 'EPSG:4326',
            stac_discovery: EOPF_ITEM,
        });
        assert.ok(footprint);
        assert.strictEqual(footprint.attribute, 'stac_discovery');
        assert.strictEqual(footprint.from, 'geometry');
        assert.strictEqual(footprint.id, EOPF_ITEM.id);
        assert.strictEqual(footprint.datetime, '2026-10-29T10:20:51.024000Z');
        assert.deepStrictEqual(footprint.rings, EOPF_ITEM.geometry.coordinates);
    });

    test('the attributes themselves, or an Item written as JSON text', () => {
        assert.strictEqual(stacFootprint(EOPF_ITEM)?.attribute, '');
        const text = stacFootprint({ stac: JSON.stringify(EOPF_ITEM) });
        assert.strictEqual(text?.attribute, 'stac');
        assert.strictEqual(stacFootprint({ stac: '{not json' }), null);
    });

    test('MultiPolygon: one ring per polygon (outer rings only)', () => {
        const square = (lon: number) => [
            [lon, 0],
            [lon + 1, 0],
            [lon + 1, 1],
            [lon, 1],
            [lon, 0],
        ];
        const footprint = stacFootprint({
            item: {
                ...EOPF_ITEM,
                geometry: {
                    type: 'MultiPolygon',
                    coordinates: [[square(178), square(-179)], [square(-180)]],
                },
            },
        });
        assert.deepStrictEqual(footprint?.rings, [square(178), square(-180)]);
    });

    test('no geometry: the bbox; west east of east crosses the antimeridian', () => {
        const { geometry: _unused, ...item } = EOPF_ITEM;
        const plain = stacFootprint({
            item: { ...item, bbox: [6, 43, 8, 44] },
        });
        assert.strictEqual(plain?.from, 'bbox');
        assert.deepStrictEqual(plain?.rings, [
            [
                [6, 43],
                [8, 43],
                [8, 44],
                [6, 44],
                [6, 43],
            ],
        ]);
        const crossing = stacFootprint({
            item: { ...item, bbox: [170, -10, -170, 10] },
        });
        assert.strictEqual(crossing?.rings.length, 2);
        assert.deepStrictEqual(crossing?.rings[0][1], [180, -10]);
        assert.deepStrictEqual(crossing?.rings[1][0], [-180, -10]);
        const threeD = stacFootprint({
            item: { ...item, bbox: [6, 43, 0, 8, 44, 100] },
        });
        assert.deepStrictEqual(threeD?.rings[0][2], [8, 44]);
    });

    test('not a STAC Item, or nothing to draw: null', () => {
        const { stac_version: _unused, ...geojson } = EOPF_ITEM;
        assert.strictEqual(stacFootprint({ feature: geojson }), null);
        assert.strictEqual(
            stacFootprint({
                item: { ...EOPF_ITEM, geometry: null, bbox: [0, 100, 1, 101] },
            }),
            null,
            'latitudes out of range',
        );
        assert.strictEqual(
            stacFootprint({
                item: {
                    ...EOPF_ITEM,
                    geometry: { type: 'Point', coordinates: [7, 43] },
                    bbox: undefined,
                },
            }),
            null,
        );
        assert.strictEqual(stacFootprint({ title: 'x', list: [1, 2] }), null);
    });
});
