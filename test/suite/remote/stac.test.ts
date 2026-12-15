import * as assert from 'assert';
import * as http from 'http';
import { AddressInfo } from 'net';
import {
    bboxError,
    datacubeLines,
    fetchJson,
    isCql2TextApi,
    isPrivateHost,
    isStacApi,
    isZarrMediaType,
    itemDescription,
    queryableTypes,
    redirectRefusal,
    searchBody,
    zarrAssets,
} from '../../../src/remote/stac';
import { EOPF_ITEM } from './fixtures';

suite('STAC helpers Test Suite', () => {
    test('the datacube extension, as tooltip lines', () => {
        // Copernicus Marine: in the properties of an item
        assert.deepStrictEqual(
            datacubeLines({
                properties: {
                    'cube:dimensions': {
                        elevation: {
                            extent: [-0.494025, -0.494025],
                            unit: 'm',
                        },
                        time: {
                            type: 'temporal',
                            extent: ['2022-06-01T00:00:00Z', null],
                            step: 'P1D',
                        },
                        latitude: { extent: [-80, 90], step: 1 / 12 },
                    },
                    'cube:variables': {
                        zos: { unit: 'm', name: { en: 'Sea surface height' } },
                        thetao: { unit: 'degrees_C' },
                    },
                },
            }),
            [
                'Dimensions: elevation -0.494 m, time 2022-06-01 to … (P1D), latitude -80 to 90 (step 0.08333)',
                'Variables (2): zos (Sea surface height, m), thetao (degrees_C)',
            ],
        );
        // Planetary Computer: at the top of a collection, coordinates left out
        const variables = Object.fromEntries(
            Array.from({ length: 12 }, (_, i) => [
                `v${i}`,
                { type: 'data', description: `var ${i}` },
            ]),
        );
        const lines = datacubeLines({
            'cube:dimensions': { nv: { type: 'count', values: [0, 1] } },
            'cube:variables': { ...variables, lat: { type: 'auxiliary' } },
        });
        assert.strictEqual(lines[0], 'Dimensions: nv 2 values');
        assert.ok(
            lines[1].startsWith('Variables (12): v0 (var 0), v1 (var 1)'),
        );
        assert.ok(lines[1].endsWith('v9 (var 9), and 2 more'));
        // EOPF has none; other shapes are ignored
        assert.deepStrictEqual(datacubeLines(EOPF_ITEM), []);
        assert.deepStrictEqual(
            datacubeLines({ 'cube:dimensions': 'x', 'cube:variables': [1] }),
            [],
        );
    });

    test('both spellings of the Zarr media type', () => {
        assert.ok(isZarrMediaType('application/vnd+zarr'));
        assert.ok(
            isZarrMediaType(
                'application/vnd.zarr; version=3; profile=multiscales',
            ),
        );
        assert.ok(!isZarrMediaType('application/zip'));
        assert.ok(!isZarrMediaType(undefined));
    });

    test('a node inside a product opens the product at its group', () => {
        const entries = Object.fromEntries(
            zarrAssets(EOPF_ITEM, 'https://stac/items/x').map((e) => [
                e.key,
                e,
            ]),
        );
        const store = 'https://data.eodc.eu/p/S2A.zarr';
        assert.deepStrictEqual(
            [
                entries.product.kind,
                entries.product.storeUrl,
                entries.product.group,
            ],
            ['root', store, undefined],
        );
        // A group (dataset role): revealed as it is
        assert.deepStrictEqual(
            [
                entries.SR_10m.kind,
                entries.SR_10m.storeUrl,
                entries.SR_10m.group,
            ],
            ['group', store, '/measurements/reflectance/r10m'],
        );
        // An array: the group that holds it
        assert.deepStrictEqual(
            [entries.B04_10m.kind, entries.B04_10m.group],
            ['array', '/measurements/reflectance/r10m'],
        );
        assert.ok(!('zipped_product' in entries));
    });

    test('zarr:node_type decides for Zarr v3 collections; separate stores are roots', () => {
        const entries = zarrAssets(
            {
                assets: {
                    product: {
                        href: 'p.zarr',
                        type: 'application/vnd.zarr; version=3',
                    },
                    reflectance: {
                        href: 'p.zarr/measurements/reflectance',
                        type: 'application/vnd.zarr; version=3; profile=multiscales',
                        'zarr:node_type': 'group',
                    },
                    // Copernicus Marine: one store per chunking, side by side
                    other: { href: 'other.zarr', type: 'application/vnd+zarr' },
                },
            },
            'https://host/items/dataset.stac.json',
        );
        assert.deepStrictEqual(
            entries.map((e) => [e.key, e.kind, e.storeUrl, e.group]),
            [
                ['product', 'root', 'https://host/items/p.zarr', undefined],
                [
                    'reflectance',
                    'group',
                    'https://host/items/p.zarr',
                    '/measurements/reflectance',
                ],
                ['other', 'root', 'https://host/items/other.zarr', undefined],
            ],
        );
    });

    test('a STAC API is told from a static catalog', () => {
        assert.ok(
            isStacApi({
                conformsTo: ['https://api.stacspec.org/v1.0.0/item-search'],
            }),
        );
        assert.ok(isStacApi({ links: [{ rel: 'data', href: 'collections' }] }));
        assert.ok(
            !isStacApi({
                type: 'Catalog',
                links: [{ rel: 'child', href: 'c.json' }],
            }),
        );
    });

    test('an item is described by its date and cloud cover', () => {
        assert.strictEqual(
            itemDescription(EOPF_ITEM),
            '2026-10-29 10:20 UTC · 0.02 % cloud',
        );
        assert.strictEqual(itemDescription({ properties: {} }), '');
    });

    test('the search area is checked while typing', () => {
        assert.strictEqual(bboxError(''), undefined);
        assert.strictEqual(bboxError('6.9, 43.5, 7.2, 43.75'), undefined);
        assert.match(bboxError('6.9,43.5,7.2')!, /Four numbers/);
        assert.match(bboxError('6.9,50,7.2,43')!, /South must be below north/);
        assert.match(bboxError('200,0,210,1')!, /between -180 and 180/);
    });

    test('a search body: period, area and order', () => {
        const body = searchBody('sentinel-2-l2a', {
            days: 30,
            bbox: '6.9,43.5,7.2,43.75',
            leastCloudy: true,
            now: new Date('2026-11-30T12:00:00Z'),
        });
        assert.deepStrictEqual(body, {
            collections: ['sentinel-2-l2a'],
            limit: 20,
            sortby: [{ field: 'properties.eo:cloud_cover', direction: 'asc' }],
            datetime: '2026-10-31T12:00:00Z/..',
            bbox: [6.9, 43.5, 7.2, 43.75],
        });
        assert.deepStrictEqual(searchBody('c', { leastCloudy: false }).sortby, [
            { field: 'properties.datetime', direction: 'desc' },
        ]);
    });

    test('private hosts are recognised', () => {
        for (const host of [
            'localhost',
            '127.0.0.1',
            '10.1.2.3',
            '172.16.0.1',
            '192.168.1.10',
            '169.254.169.254',
            '[::1]',
            'fd12:3456::1',
            // IPv4 written as IPv6, as URL normalises it, and the unspecified address
            new URL('http://[::ffff:127.0.0.1]/').hostname,
            '::ffff:192.168.1.1',
            '[::ffff:a00:1]',
            '[::]',
        ]) {
            assert.ok(isPrivateHost(host), host);
        }
        for (const host of [
            'data.eodc.eu',
            '8.8.8.8',
            '172.32.0.1',
            'example.com',
            '[::ffff:808:808]',
        ]) {
            assert.ok(!isPrivateHost(host), host);
        }
    });

    test('a public host cannot redirect to a private one', () => {
        const metadata = new URL('http://169.254.169.254/latest/meta-data');
        assert.match(
            redirectRefusal(new URL('https://stac.example.com/x'), metadata)!,
            /redirects to the private address 169\.254\.169\.254: not followed/,
        );
        // A local catalog may redirect locally; public to public is fine
        assert.strictEqual(
            redirectRefusal(new URL('http://localhost:8080/x'), metadata),
            undefined,
        );
        assert.strictEqual(
            redirectRefusal(
                new URL('https://stac.example.com/x'),
                new URL('https://data.example.org/y'),
            ),
            undefined,
        );
    });

    test('a search is not sent again to the host a redirect names', async () => {
        const received: string[] = [];
        const other = http.createServer((request, response) => {
            received.push(`${request.method} ${request.url}`);
            response.end('{}');
        });
        const catalog = http.createServer((request, response) => {
            const port = (other.address() as AddressInfo).port;
            response.writeHead(307, {
                Location: `http://localhost:${port}/search`,
            });
            response.end();
        });
        await Promise.all(
            [other, catalog].map(
                (server) =>
                    new Promise<void>((done) =>
                        server.listen(0, '127.0.0.1', done),
                    ),
            ),
        );
        try {
            const port = (catalog.address() as AddressInfo).port;
            await assert.rejects(
                fetchJson(`http://127.0.0.1:${port}/search`, { limit: 20 }),
                /redirects a search to another host \(localhost:\d+\): not followed/,
            );
            assert.deepStrictEqual(received, []);
        } finally {
            other.close();
            catalog.close();
        }
    });

    test("a refused request shows the first line of the server's message", async () => {
        const server = http.createServer((request, response) => {
            response.writeHead(500, { 'Content-Type': 'application/json' });
            response.end(
                JSON.stringify({
                    code: 'UnexpectedToken',
                    description:
                        "Unexpected token Token('$END', '') at line 1, column 20.\nExpected one of: \n\t* LINESTRING",
                }),
            );
        });
        await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
        try {
            const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/search?filter=x`;
            await assert.rejects(fetchJson(url), (error: Error) => {
                assert.strictEqual(
                    error.message,
                    `HTTP 500 for ${url}: Unexpected token Token('$END', '') at line 1, column 20.`,
                );
                return true;
            });
        } finally {
            server.close();
        }
    });

    test('CQL2 text support and queryable types', () => {
        assert.ok(
            isCql2TextApi({
                conformsTo: [
                    'http://www.opengis.net/spec/cql2/1.0/conf/cql2-text',
                ],
            }),
        );
        assert.ok(
            !isCql2TextApi({
                conformsTo: ['https://api.stacspec.org/v1.0.0/item-search'],
            }),
        );
        assert.ok(!isCql2TextApi(undefined));
        // EOPF Sentinel-2 L2A (2026-12-15): id and geometry have no type
        assert.deepStrictEqual(
            queryableTypes({
                properties: {
                    id: { title: 'Item ID' },
                    datetime: { type: 'string', title: 'Acquired' },
                    geometry: { title: 'Item Geometry' },
                    'eo:cloud_cover': { type: 'number' },
                    'sat:relative_orbit': { type: 'integer' },
                    platform: { type: 'string' },
                    end_datetime: { type: 'string', format: 'date-time' },
                },
            }),
            {
                id: 'other',
                datetime: 'datetime',
                geometry: 'other',
                'eo:cloud_cover': 'number',
                'sat:relative_orbit': 'number',
                platform: 'string',
                end_datetime: 'datetime',
            },
        );
    });
});
