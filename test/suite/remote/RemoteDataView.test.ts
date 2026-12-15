import * as assert from 'assert';
import * as vscode from 'vscode';
import {
    RemoteDataProvider,
    RemoteNode,
    savedRequest,
    searchLabel,
} from '../../../src/remote/RemoteDataView';
import { copyText } from '../../../src/remote/searchPanel';
import { DEFAULT_FORM, SearchForm, toCql2Text } from '../../../src/shared/cql2';
import { FetchJson, StacObject, zarrAssets } from '../../../src/remote/stac';
import { EOPF_ITEM } from './fixtures';

const EOPF = 'https://stac.core.eopf.eodc.eu';
const CMEMS = 'https://stac.marine.copernicus.eu/metadata/catalog.stac.json';

/** The two default catalogs, as recorded answers (trimmed). */
const DOCUMENTS: Record<string, StacObject> = {
    [EOPF]: {
        type: 'Catalog',
        conformsTo: [
            'https://api.stacspec.org/v1.0.0/item-search',
            'http://www.opengis.net/spec/cql2/1.0/conf/cql2-text',
        ],
        links: [
            { rel: 'data', href: `${EOPF}/collections` },
            { rel: 'search', href: `${EOPF}/search`, method: 'POST' },
            { rel: 'search', href: `${EOPF}/search`, method: 'GET' },
        ],
    },
    [`${EOPF}/collections/sentinel-2-l2a/queryables`]: {
        properties: {
            id: { title: 'Item ID' },
            datetime: { type: 'string' },
            'eo:cloud_cover': { type: 'number' },
        },
    },
    [`${EOPF}/collections`]: {
        collections: [
            {
                id: 'sentinel-2-l2a',
                title: 'Sentinel-2 Level-2A',
                links: [
                    { rel: 'self', href: `${EOPF}/collections/sentinel-2-l2a` },
                    {
                        rel: 'items',
                        href: `${EOPF}/collections/sentinel-2-l2a/items`,
                    },
                ],
            },
        ],
    },
    [`${EOPF}/collections/sentinel-2-l2a/items?limit=20`]: {
        type: 'FeatureCollection',
        features: [EOPF_ITEM],
        links: [
            {
                rel: 'next',
                method: 'GET',
                href: `${EOPF}/collections/sentinel-2-l2a/items?limit=20&token=next:2`,
            },
        ],
    },
    [`${EOPF}/collections/sentinel-2-l2a/items?limit=20&token=next:2`]: {
        type: 'FeatureCollection',
        features: [{ ...EOPF_ITEM, id: 'S2B_second_page' }],
        links: [],
    },
    [CMEMS]: {
        type: 'Catalog',
        links: [
            { rel: 'self', href: CMEMS },
            {
                rel: 'child',
                href: 'GLOBAL_ANALYSISFORECAST_PHY_001_024/product.stac.json',
                title: 'GLOBAL_ANALYSISFORECAST_PHY_001_024',
            },
            {
                rel: 'child',
                href: 'http://10.0.0.5/internal.json',
                title: 'internal',
            },
        ],
    },
    'https://stac.marine.copernicus.eu/metadata/GLOBAL_ANALYSISFORECAST_PHY_001_024/product.stac.json':
        {
            type: 'Collection',
            id: 'GLOBAL_ANALYSISFORECAST_PHY_001_024',
            links: [
                {
                    rel: 'item',
                    href: 'daily/dataset.stac.json',
                    title: 'Daily mean',
                },
            ],
        },
    'https://stac.marine.copernicus.eu/metadata/GLOBAL_ANALYSISFORECAST_PHY_001_024/daily/dataset.stac.json':
        {
            type: 'Feature',
            id: 'daily',
            properties: {
                'cube:dimensions': {
                    time: {
                        type: 'temporal',
                        extent: [
                            '2022-06-01T00:00:00Z',
                            '2026-12-21T00:00:00Z',
                        ],
                        step: 'P1D',
                    },
                },
                'cube:variables': {
                    zos: { unit: 'm', name: { en: 'Sea surface height' } },
                },
            },
            assets: {
                timeChunked: {
                    href: 'https://s3.waw3-1.cloudferro.com/arco/daily/timeChunked.zarr',
                    type: 'application/vnd+zarr',
                    roles: ['data'],
                },
                native: {
                    href: 'https://s3.waw3-1.cloudferro.com/native/daily',
                    type: 'application/x-netcdf',
                },
            },
        },
};

// A saved search knows its collection by URL
DOCUMENTS[`${EOPF}/collections/sentinel-2-l2a`] =
    DOCUMENTS[`${EOPF}/collections`].collections![0];

function fakeFetch(calls: string[] = []): FetchJson {
    return async (url, body) => {
        calls.push(body ? `POST ${url}` : url);
        if (body) {
            return {
                type: 'FeatureCollection',
                features: [EOPF_ITEM],
                links: [],
            };
        }
        const doc = DOCUMENTS[url];
        if (!doc) {
            throw new Error(`HTTP 404 for ${url}`);
        }
        return doc;
    };
}

function memento(): vscode.Memento {
    const store = new Map<string, unknown>();
    return {
        keys: () => [...store.keys()],
        get: <T>(key: string, fallback?: T) =>
            (store.has(key) ? store.get(key) : fallback) as T,
        update: async (key: string, value: unknown) => {
            store.set(key, value);
        },
    };
}

async function childByLabel(
    provider: RemoteDataProvider,
    parent: RemoteNode | undefined,
    label: string,
): Promise<RemoteNode> {
    const children = await provider.getChildren(parent);
    const found = children.find(
        (child) => provider.getTreeItem(child).label === label,
    );
    assert.ok(
        found,
        `${label} not in ${children.map((c) => provider.getTreeItem(c).label).join(', ')}`,
    );
    return found;
}

suite('Remote Data view Test Suite', () => {
    test('a STAC API: catalog, collections, items, then the next page', async () => {
        const calls: string[] = [];
        const provider = new RemoteDataProvider(memento(), fakeFetch(calls));
        const catalog = await childByLabel(
            provider,
            undefined,
            'ESA EOPF Sentinel Zarr Samples',
        );
        const collection = await childByLabel(
            provider,
            catalog,
            'Sentinel-2 Level-2A',
        );
        const items = await provider.getChildren(collection);
        assert.deepStrictEqual(
            items.map((node) => provider.getTreeItem(node).label),
            [EOPF_ITEM.id, 'Load more…'],
        );
        assert.strictEqual(
            provider.getTreeItem(items[0]).description,
            '2026-10-29 10:20 UTC · 0.02 % cloud',
        );

        const more = items[1];
        assert.strictEqual(more.kind, 'more');
        await provider.loadMore(more as Extract<RemoteNode, { kind: 'more' }>);
        assert.deepStrictEqual(
            (await provider.getChildren(collection)).map(
                (node) => provider.getTreeItem(node).label,
            ),
            [EOPF_ITEM.id, 'S2B_second_page'],
        );
        assert.ok(
            calls.includes(`${EOPF}/collections/sentinel-2-l2a/items?limit=20`),
        );
    });

    test('item assets: the store first, nodes inside it open the store at their group', async () => {
        const provider = new RemoteDataProvider(memento(), fakeFetch());
        const catalog = await childByLabel(
            provider,
            undefined,
            'ESA EOPF Sentinel Zarr Samples',
        );
        const collection = await childByLabel(
            provider,
            catalog,
            'Sentinel-2 Level-2A',
        );
        const item = (await provider.getChildren(collection))[0];
        const assets = await provider.getChildren(item);
        assert.deepStrictEqual(
            assets.map((a) => [
                provider.getTreeItem(a).label,
                provider.getTreeItem(a).description,
            ]),
            [
                ['product', 'Zarr store'],
                ['SR_10m', 'group /measurements/reflectance/r10m'],
                ['B04_10m', 'array in /measurements/reflectance/r10m'],
                ['zipped_product', 'application/zip'],
            ],
        );
        const uris = assets
            .slice(0, 3)
            .map((a) =>
                provider
                    .assetUri(a as Extract<RemoteNode, { kind: 'asset' }>)
                    .toString(true),
            );
        assert.deepStrictEqual(uris, [
            'https://data.eodc.eu/p/S2A.zarr',
            'https://data.eodc.eu/p/S2A.zarr#/measurements/reflectance/r10m',
            'https://data.eodc.eu/p/S2A.zarr#/measurements/reflectance/r10m',
        ]);
        // Only Zarr assets open; the zip is shown, not clickable
        assert.ok(provider.getTreeItem(assets[0]).command);
        assert.strictEqual(provider.getTreeItem(assets[3]).command, undefined);
    });

    test('a static catalog: child links down to the Zarr assets of an item', async () => {
        const provider = new RemoteDataProvider(memento(), fakeFetch());
        const catalog = await childByLabel(
            provider,
            undefined,
            'Copernicus Marine',
        );
        const product = await childByLabel(
            provider,
            catalog,
            'GLOBAL_ANALYSISFORECAST_PHY_001_024',
        );
        const dataset = await childByLabel(provider, product, 'Daily mean');
        const assets = await provider.getChildren(dataset);
        assert.deepStrictEqual(
            assets.map((a) => provider.getTreeItem(a).label),
            ['timeChunked', 'native'],
        );
        assert.strictEqual(
            provider
                .assetUri(assets[0] as Extract<RemoteNode, { kind: 'asset' }>)
                .toString(true),
            'https://s3.waw3-1.cloudferro.com/arco/daily/timeChunked.zarr',
        );
        // The datacube of the item, before opening its store
        assert.strictEqual(
            provider.getTreeItem(assets[0]).tooltip,
            [
                'https://s3.waw3-1.cloudferro.com/arco/daily/timeChunked.zarr',
                'Click to open this store.',
                'Dimensions: time 2022-06-01 to 2026-12-21 (P1D)',
                'Variables (1): zos (Sea surface height, m)',
            ].join('\n\n'),
        );
    });

    test('a public catalog does not lead to a private address', async () => {
        const calls: string[] = [];
        const provider = new RemoteDataProvider(memento(), fakeFetch(calls));
        const catalog = await childByLabel(
            provider,
            undefined,
            'Copernicus Marine',
        );
        const internal = await childByLabel(provider, catalog, 'internal');
        const children = await provider.getChildren(internal);
        assert.strictEqual(children.length, 1);
        assert.match(
            String(provider.getTreeItem(children[0]).label),
            /private address, linked from the public catalog Copernicus Marine: not followed/,
        );
        assert.ok(!calls.some((url) => url.includes('10.0.0.5')));
    });

    test('a Zarr store the viewer cannot read is refused with the reason', () => {
        const provider = new RemoteDataProvider(memento(), fakeFetch());
        const [entry] = zarrAssets(
            {
                assets: {
                    'zarr-abfs': {
                        href: 'abfs://daymet-zarr/annual/hi.zarr',
                        type: 'application/vnd+zarr',
                    },
                },
            },
            'https://planetarycomputer.microsoft.com/api/stac/v1/collections/daymet-annual-hi',
        );
        assert.throws(
            () =>
                provider.assetUri({
                    kind: 'asset',
                    catalog: { name: 'PC', url: EOPF, privateOk: false },
                    key: entry.key,
                    asset: entry.asset,
                    url: entry.href,
                    zarr: entry,
                }),
            /^Error: zarr-abfs: "abfs:\/\/" is not supported/,
        );
    });

    test('a failing request shows its error in the tree', async () => {
        const provider = new RemoteDataProvider(memento(), async (url) => {
            throw new Error(`HTTP 503 for ${url}`);
        });
        const catalog = (await provider.getChildren())[0];
        const children = await provider.getChildren(catalog);
        assert.match(
            String(provider.getTreeItem(children[0]).label),
            /^Could not load: HTTP 503 for https:\/\//,
        );
    });

    test('a search puts its results first under the collection', async () => {
        const calls: string[] = [];
        const provider = new RemoteDataProvider(memento(), fakeFetch(calls));
        const catalog = await childByLabel(
            provider,
            undefined,
            'ESA EOPF Sentinel Zarr Samples',
        );
        const collection = await childByLabel(
            provider,
            catalog,
            'Sentinel-2 Level-2A',
        );
        const results = await provider.search(
            collection as Extract<RemoteNode, { kind: 'collection' }>,
            { collections: ['sentinel-2-l2a'], limit: 20 },
            'Search · last 30 days',
        );
        const children = await provider.getChildren(collection);
        assert.strictEqual(children[0], results);
        assert.strictEqual(
            provider.getTreeItem(results).label,
            'Search · last 30 days (1 items)',
        );
        assert.ok(calls.includes(`POST ${EOPF}/search`));
    });

    test('stores opened recently are listed first, the open search is kept', async () => {
        const provider = new RemoteDataProvider(memento(), fakeFetch());
        const catalog = await childByLabel(
            provider,
            undefined,
            'ESA EOPF Sentinel Zarr Samples',
        );
        assert.strictEqual((await provider.getChildren())[0], catalog);
        const collection = await childByLabel(
            provider,
            catalog,
            'Sentinel-2 Level-2A',
        );
        const results = await provider.search(
            collection as Extract<RemoteNode, { kind: 'collection' }>,
            { collections: ['sentinel-2-l2a'] },
            'Search',
        );
        await provider.addRecent('s3://mur-sst/zarr-v1');
        await provider.addRecent('https://data.eodc.eu/p/S2A.zarr');
        await provider.addRecent('s3://mur-sst/zarr-v1');
        const root = await provider.getChildren();
        assert.strictEqual(provider.getTreeItem(root[0]).label, 'Recent');
        assert.deepStrictEqual(
            (await provider.getChildren(root[0])).map(
                (node) => provider.getTreeItem(node).tooltip,
            ),
            ['s3://mur-sst/zarr-v1', 'https://data.eodc.eu/p/S2A.zarr'],
        );
        // Same nodes: VS Code keeps them expanded, with the search results
        assert.strictEqual(root[1], catalog);
        assert.strictEqual(
            (await provider.getChildren(collection))[0],
            results,
        );
    });

    test("a page's search body goes to its catalog's host only", async () => {
        const calls: string[] = [];
        const provider = new RemoteDataProvider(memento(), fakeFetch(calls));
        const more: Extract<RemoteNode, { kind: 'more' }> = {
            kind: 'more',
            catalog: {
                name: 'Some API',
                url: 'https://stac.example.com',
                privateOk: false,
            },
            next: {
                rel: 'next',
                href: 'https://other.example.org/api',
                method: 'POST',
                body: { anything: true },
            },
        };

        await provider.loadMore(more);

        assert.deepStrictEqual(calls, []);
    });

    test('an advanced search: GET with a CQL2 text filter, results that keep their query', async () => {
        const calls: string[] = [];
        const base = fakeFetch(calls);
        const page = (url: string): StacObject => ({
            type: 'FeatureCollection',
            features: [EOPF_ITEM],
            links: [
                { rel: 'next', method: 'GET', href: `${url}&token=next:2` },
            ],
        });
        const provider = new RemoteDataProvider(memento(), async (url, body) =>
            url.startsWith(`${EOPF}/search?`)
                ? (calls.push(url), page(url))
                : base(url, body),
        );
        const catalog = await childByLabel(
            provider,
            undefined,
            'ESA EOPF Sentinel Zarr Samples',
        );
        const collection = (await childByLabel(
            provider,
            catalog,
            'Sentinel-2 Level-2A',
        )) as Extract<RemoteNode, { kind: 'collection' }>;
        assert.ok(provider.supportsAdvancedSearch(collection));

        const target = await provider.searchTarget(collection);
        assert.deepStrictEqual(
            { ...target, queryables: undefined },
            {
                key: `${EOPF} sentinel-2-l2a`,
                title: 'Sentinel-2 Level-2A',
                catalogName: 'ESA EOPF Sentinel Zarr Samples',
                catalogUrl: EOPF,
                collectionId: 'sentinel-2-l2a',
                searchHref: `${EOPF}/search`,
                queryables: undefined,
            },
        );
        assert.deepStrictEqual(target.queryables, {
            id: 'other',
            datetime: 'datetime',
            'eo:cloud_cover': 'number',
        });

        const request = {
            filterText: 'eo:cloud_cover < 5',
            sortby: { field: 'eo:cloud_cover', direction: 'asc' as const },
            limit: 20,
        };
        const url = `${EOPF}/search?collections=sentinel-2-l2a&filter-lang=cql2-text&filter=eo%3Acloud_cover+%3C+5`;
        const results = await provider.searchByUrl(
            collection,
            url,
            searchLabel(request),
            {
                collection,
                target,
                request,
                form: DEFAULT_FORM,
            },
        );
        assert.strictEqual(
            (await provider.getChildren(collection))[0],
            results,
        );
        const treeItem = provider.getTreeItem(results);
        assert.strictEqual(
            treeItem.label,
            'Search · eo:cloud_cover < 5 (1+ items)',
        );
        assert.strictEqual(treeItem.contextValue, 'remoteSearchResults');
        assert.ok(calls.includes(url));
        assert.ok(!calls.some((call) => call.startsWith('POST')));

        // Load more: the next GET link, no body
        const more = (await provider.getChildren(results)).find(
            (n) => n.kind === 'more',
        );
        assert.ok(more && more.kind === 'more' && more.body === undefined);
        await provider.loadMore(more);
        assert.ok(calls.includes(`${url}&token=next:2`));

        assert.match(
            copyText(target, request, 'python'),
            /collections=\["sentinel-2-l2a"\]/,
        );
        assert.match(
            copyText(target, request, 'curl'),
            /^curl 'https:\/\/stac\.core\.eopf\.eodc\.eu\/search\?collections=/,
        );
    });

    test('a saved search: under Saved Searches of its catalog, run when unfolded, replaced, removed', async () => {
        const calls: string[] = [];
        const base = fakeFetch(calls);
        const provider = new RemoteDataProvider(memento(), async (url, body) =>
            url.startsWith(`${EOPF}/search?`)
                ? (calls.push(url),
                  {
                      type: 'FeatureCollection',
                      features: [EOPF_ITEM],
                      links: [],
                  })
                : base(url, body),
        );
        const catalog = await childByLabel(
            provider,
            undefined,
            'ESA EOPF Sentinel Zarr Samples',
        );
        const collection = (await childByLabel(
            provider,
            catalog,
            'Sentinel-2 Level-2A',
        )) as Extract<RemoteNode, { kind: 'collection' }>;
        const target = await provider.searchTarget(collection);
        const form: SearchForm = {
            ...DEFAULT_FORM,
            filters: [{ property: 'eo:cloud_cover', op: '<', value: '5' }],
        };
        const request = {
            filterText: toCql2Text(form, target.queryables),
            sortby: form.sortby,
            limit: 20,
        };
        const results = await provider.searchByUrl(
            collection,
            `${EOPF}/search?x=1`,
            searchLabel(request),
            {
                collection,
                target,
                request,
                form,
            },
        );
        assert.ok(results.kind === 'search' && results.saved);
        await provider.saveSearch(results.saved, 'Clear sky');
        await provider.saveSearch(results.saved, 'Clear sky');

        const saved = await childByLabel(provider, catalog, 'Saved Searches');
        assert.strictEqual(
            (await provider.getChildren(catalog))[0],
            saved,
            'first under the catalog',
        );
        const entries = await provider.getChildren(saved);
        assert.strictEqual(entries.length, 1, 'the same name replaces');
        const entry = entries[0];
        assert.ok(entry.kind === 'savedSearch');
        assert.strictEqual(
            provider.getTreeItem(entry).contextValue,
            'remoteSavedSearch',
        );
        assert.strictEqual(entry.entry.fromForm, true);
        assert.strictEqual(
            entry.entry.collectionUrl,
            `${EOPF}/collections/sentinel-2-l2a`,
        );

        // Unfolded: the search runs by GET, its period written again
        const items = await provider.getChildren(entry);
        assert.strictEqual(items[0].kind, 'item');
        const run = new URL(
            calls.filter((call) => call.startsWith(`${EOPF}/search?`)).pop()!,
        );
        assert.match(
            run.searchParams.get('filter')!,
            /^datetime >= TIMESTAMP\('\d{4}-\d\d-\d\dT00:00:00Z'\) AND eo:cloud_cover < 5$/,
        );
        assert.strictEqual(
            run.searchParams.get('collections'),
            'sentinel-2-l2a',
        );
        // A text that is not the form's is sent as it was saved
        assert.strictEqual(
            savedRequest(
                {
                    ...entry.entry,
                    fromForm: false,
                    request: { ...request, filterText: "id LIKE '%x" },
                },
                target.queryables,
            ).filterText,
            "id LIKE '%x",
        );

        await provider.removeSavedSearch(entry.entry);
        const left = await provider.getChildren(catalog);
        assert.ok(!left.some((node) => node.kind === 'savedSearches'));
    });

    test('Filter... shows the rows of a catalog whose name holds the text', async () => {
        const provider = new RemoteDataProvider(memento(), fakeFetch());
        const catalog = await childByLabel(
            provider,
            undefined,
            'Copernicus Marine',
        );
        assert.strictEqual(
            provider.getTreeItem(catalog).contextValue,
            'remoteCatalog',
        );
        assert.strictEqual((await provider.getChildren(catalog)).length, 2);
        provider.setFilter(catalog, 'global');
        assert.deepStrictEqual(
            (await provider.getChildren(catalog)).map(
                (node) => provider.getTreeItem(node).label,
            ),
            ['GLOBAL_ANALYSISFORECAST_PHY_001_024'],
        );
        assert.strictEqual(
            provider.getTreeItem(catalog).description,
            'filter: global · 1 of 2',
        );
        provider.setFilter(catalog, 'medsea');
        assert.deepStrictEqual(
            (await provider.getChildren(catalog)).map(
                (node) => provider.getTreeItem(node).label,
            ),
            ['Nothing matches "medsea"'],
        );
        provider.setFilter(catalog, ' ');
        assert.strictEqual((await provider.getChildren(catalog)).length, 2);
        assert.strictEqual(
            provider.getTreeItem(catalog).description,
            'stac.marine.copernicus.eu',
        );
    });

    test('a catalog without CQL2 text has no advanced search', async () => {
        const provider = new RemoteDataProvider(memento(), fakeFetch());
        const collection: Extract<RemoteNode, { kind: 'collection' }> = {
            kind: 'collection',
            catalog: {
                name: 'Copernicus Marine',
                url: CMEMS,
                privateOk: false,
            },
            doc: { id: 'x' },
            url: `${CMEMS}/x`,
            api: false,
        };
        assert.ok(!provider.supportsAdvancedSearch(collection));
        await assert.rejects(
            provider.searchTarget(collection),
            /Copernicus Marine does not take CQL2 text filters: use Search Items\.\.\. instead/,
        );
    });

    test('the label of an advanced search is its filter on one line, shortened', () => {
        const request = { sortby: DEFAULT_FORM.sortby, limit: 20 };
        assert.strictEqual(
            searchLabel({ ...request, filterText: '' }),
            'Search · all items',
        );
        assert.strictEqual(
            searchLabel({ ...request, filterText: 'a < 1\nAND   b > 2' }),
            'Search · a < 1 AND b > 2',
        );
        assert.strictEqual(
            searchLabel({ ...request, filterText: 'x'.repeat(80) }).length,
            'Search · '.length + 60,
        );
    });
});
