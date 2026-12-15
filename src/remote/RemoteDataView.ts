import * as vscode from 'vscode';
import { Logger } from '../common/Logger';
import {
    addRemoteCatalog,
    CMD_OPEN_REMOTE_DATASET,
    getRemoteCatalogs,
} from '../common/config';
import { promptRemoteDatasetUri, remoteUrlError } from '../common/remote';
import {
    Bbox,
    Queryables,
    SearchForm,
    SearchRequest,
    searchUrl,
    toCql2Text,
} from '../shared/cql2';
import { copyText, openSearchPanel, SearchTarget } from './searchPanel';
import {
    bboxError,
    datacubeLines,
    fetchJson,
    FetchJson,
    findLink,
    isCql2TextApi,
    isPrivateHost,
    isStacApi,
    isZarrMediaType,
    itemDescription,
    queryableTypes,
    resolveHref,
    SEARCH_PERIODS,
    searchBody,
    StacAsset,
    StacLink,
    StacObject,
    ZarrAssetEntry,
    zarrAssets,
} from './stac';

/**
 * The Remote Data view (Scientific Data Viewer side bar): STAC catalogs -> collections ->
 * items -> Zarr assets, opened in the viewer (phase P2 of
 * docs/design/REMOTE_ZARR.md), and the remote stores opened recently.
 */

export const REMOTE_DATA_VIEW_ID = 'scientificDataViewer.remoteData';
const CMD_REFRESH = 'scientificDataViewer.remote.refresh';
const CMD_ADD_CATALOG = 'scientificDataViewer.remote.addCatalog';
const CMD_SEARCH = 'scientificDataViewer.remote.search';
const CMD_ADVANCED_SEARCH = 'scientificDataViewer.remote.advancedSearch';
const CMD_EDIT_SEARCH = 'scientificDataViewer.remote.editSearch';
const CMD_COPY_SEARCH_PYTHON = 'scientificDataViewer.remote.copySearchPython';
const CMD_COPY_SEARCH_CURL = 'scientificDataViewer.remote.copySearchCurl';
const CMD_SAVE_SEARCH = 'scientificDataViewer.remote.saveSearch';
const CMD_REMOVE_SAVED_SEARCH = 'scientificDataViewer.remote.removeSavedSearch';
const CMD_FILTER = 'scientificDataViewer.remote.filter';
const REFINE = 'Refine in Advanced Search...';
const CMD_COPY_URL = 'scientificDataViewer.remote.copyUrl';
const CMD_OPEN_ASSET = 'scientificDataViewer.remote.openAsset';
const CMD_LOAD_MORE = 'scientificDataViewer.remote.loadMore';
const RECENT_KEY = 'scientificDataViewer.remote.recent';
const RECENT_MAX = 10;
const SAVED_KEY = 'scientificDataViewer.remote.savedSearches';
const PAGE_SIZE = 20;

/** The catalog a node comes from: its links to private hosts are followed only when it is private itself. */
interface CatalogRef {
    name: string;
    url: string;
    privateOk: boolean;
}

export type RemoteNode =
    | { kind: 'recent' }
    | { kind: 'recentEntry'; url: string }
    | { kind: 'catalog'; catalog: CatalogRef }
    | {
          kind: 'collection';
          catalog: CatalogRef;
          doc: StacObject;
          url: string;
          api: boolean;
      }
    | { kind: 'link'; catalog: CatalogRef; link: StacLink; url: string }
    | { kind: 'item'; catalog: CatalogRef; doc: StacObject; url: string }
    | {
          kind: 'asset';
          catalog: CatalogRef;
          key: string;
          asset: StacAsset;
          url: string;
          zarr?: ZarrAssetEntry;
          // Datacube of the item or collection, shown before opening
          cube?: string[];
      }
    | {
          kind: 'more';
          catalog: CatalogRef;
          next: StacLink;
          body?: Record<string, unknown>;
      }
    | {
          kind: 'search';
          catalog: CatalogRef;
          label: string;
          // An advanced search: what Edit Search and Copy as ... reopen
          saved?: SavedSearch;
      }
    | { kind: 'savedSearches'; catalog: CatalogRef }
    | { kind: 'savedSearch'; catalog: CatalogRef; entry: StoredSearch }
    | { kind: 'message'; text: string };

type CollectionNode = Extract<RemoteNode, { kind: 'collection' }>;
type CatalogNode = Extract<RemoteNode, { kind: 'catalog' }>;

/** An advanced search kept under Saved Searches (globalState), run again when unfolded. */
export interface StoredSearch {
    name: string;
    catalogUrl: string;
    collectionUrl: string;
    form: SearchForm;
    request: SearchRequest;
    /** The text is the form's: written again at each run, so `last 30 days` moves with the date */
    fromForm: boolean;
}

/** The request of a saved search today. */
export function savedRequest(
    entry: StoredSearch,
    queryables: Queryables,
): SearchRequest {
    return entry.fromForm
        ? { ...entry.request, filterText: toCql2Text(entry.form, queryables) }
        : entry.request;
}

/** The advanced search behind a results node. */
interface SavedSearch {
    collection: CollectionNode;
    target: SearchTarget;
    request: SearchRequest;
    form: SearchForm;
}

export class RemoteDataProvider implements vscode.TreeDataProvider<RemoteNode> {
    private readonly changed = new vscode.EventEmitter<
        RemoteNode | undefined
    >();
    readonly onDidChangeTreeData = this.changed.event;
    private children = new Map<RemoteNode | undefined, RemoteNode[]>();
    private parents = new Map<RemoteNode, RemoteNode | undefined>();
    private landings = new Map<string, StacObject>();
    private queryables = new Map<string, SearchTarget['queryables']>();
    // Filter... of a catalog: its rows whose name holds the text, case ignored
    private filters = new Map<RemoteNode, string>();

    constructor(
        private readonly memento: vscode.Memento,
        private readonly fetch: FetchJson = fetchJson,
    ) {}

    refresh(): void {
        this.children.clear();
        this.parents.clear();
        this.landings.clear();
        this.queryables.clear();
        this.filters.clear();
        this.changed.fire(undefined);
    }

    recentUrls(): string[] {
        return this.memento.get<string[]>(RECENT_KEY, []);
    }

    /**
     * Put ``url`` first in Recent. Only the Recent node changes: the catalog
     * nodes stay the same objects, so what is expanded below them (a search,
     * pages loaded) is kept.
     */
    async addRecent(url: string): Promise<void> {
        const urls = [url, ...this.recentUrls().filter((u) => u !== url)];
        await this.memento.update(RECENT_KEY, urls.slice(0, RECENT_MAX));
        const root = this.children.get(undefined);
        const recent = root?.find((node) => node.kind === 'recent');
        if (recent) {
            this.children.delete(recent);
            this.changed.fire(recent);
        } else if (root) {
            this.setChildren(undefined, [{ kind: 'recent' }, ...root]);
            this.changed.fire(undefined);
        } else {
            this.changed.fire(undefined);
        }
    }

    getParent(node: RemoteNode): RemoteNode | undefined {
        return this.parents.get(node);
    }

    async getChildren(node?: RemoteNode): Promise<RemoteNode[]> {
        return this.filtered(node, await this.allChildren(node));
    }

    private async allChildren(node?: RemoteNode): Promise<RemoteNode[]> {
        const cached = this.children.get(node);
        if (cached) {
            return cached;
        }
        let nodes: RemoteNode[];
        try {
            nodes = await this.load(node);
        } catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            Logger.warn(`[RemoteData] ${text}`);
            nodes = [{ kind: 'message', text: `Could not load: ${text}` }];
        }
        this.setChildren(node, nodes);
        return nodes;
    }

    /** Show only the rows of ``node`` whose name holds its filter (Filter...). */
    setFilter(node: RemoteNode, text: string): void {
        if (text.trim()) {
            this.filters.set(node, text.trim());
        } else {
            this.filters.delete(node);
        }
        this.changed.fire(node);
    }

    filterOf(node: RemoteNode): string {
        return this.filters.get(node) ?? '';
    }

    private filtered(
        node: RemoteNode | undefined,
        nodes: RemoteNode[],
    ): RemoteNode[] {
        const text = node && this.filters.get(node)?.toLowerCase();
        if (!text) {
            return nodes;
        }
        const kept = nodes.filter((child) => {
            const name = nodeName(child);
            return name === undefined || name.toLowerCase().includes(text);
        });
        return kept.some((child) => nodeName(child) !== undefined)
            ? kept
            : [...kept, { kind: 'message', text: `Nothing matches "${text}"` }];
    }

    /** "filter: medsea · 26 of 364" for a filtered node, else undefined. */
    private filterSummary(node: RemoteNode): string | undefined {
        const text = this.filters.get(node);
        const all = this.children.get(node);
        if (!text || !all) {
            return undefined;
        }
        const named = all.filter((child) => nodeName(child) !== undefined);
        const shown = this.filtered(node, named).filter(
            (child) => nodeName(child) !== undefined,
        );
        return `filter: ${text} · ${shown.length} of ${named.length}`;
    }

    savedSearches(catalogUrl: string): StoredSearch[] {
        return this.memento
            .get<StoredSearch[]>(SAVED_KEY, [])
            .filter((entry) => entry.catalogUrl === catalogUrl);
    }

    /** Keep the advanced search behind a results node; a search of the same name is replaced. */
    async saveSearch(saved: SavedSearch, name: string): Promise<void> {
        const entry: StoredSearch = {
            name,
            catalogUrl: saved.collection.catalog.url,
            collectionUrl: saved.collection.url,
            form: saved.form,
            request: saved.request,
            fromForm:
                toCql2Text(saved.form, saved.target.queryables) ===
                saved.request.filterText,
        };
        const others = this.memento
            .get<StoredSearch[]>(SAVED_KEY, [])
            .filter(
                (other) =>
                    other.catalogUrl !== entry.catalogUrl ||
                    other.name !== name,
            );
        await this.memento.update(SAVED_KEY, [entry, ...others]);
        this.savedChanged(entry.catalogUrl);
    }

    async removeSavedSearch(entry: StoredSearch): Promise<void> {
        await this.memento.update(
            SAVED_KEY,
            this.memento
                .get<StoredSearch[]>(SAVED_KEY, [])
                .filter(
                    (other) =>
                        other.catalogUrl !== entry.catalogUrl ||
                        other.name !== entry.name,
                ),
        );
        this.savedChanged(entry.catalogUrl);
    }

    /** Redraw the Saved Searches node of a catalog already unfolded. */
    private savedChanged(catalogUrl: string): void {
        const catalog = this.children
            .get(undefined)
            ?.find(
                (node): node is CatalogNode =>
                    node.kind === 'catalog' && node.catalog.url === catalogUrl,
            );
        const children = catalog && this.children.get(catalog);
        if (!catalog || !children) {
            return;
        }
        const node = children.find((child) => child.kind === 'savedSearches');
        const others = children.filter((child) => child !== node);
        if (node && this.savedSearches(catalogUrl).length > 0) {
            this.children.delete(node);
            this.changed.fire(node);
            return;
        }
        this.setChildren(
            catalog,
            this.savedSearches(catalogUrl).length > 0
                ? [
                      { kind: 'savedSearches', catalog: catalog.catalog },
                      ...others,
                  ]
                : others,
        );
        this.changed.fire(catalog);
    }

    /** The API collection at ``url`` (a saved search knows its URL only). */
    async collectionAt(
        catalog: CatalogRef,
        url: string,
    ): Promise<CollectionNode> {
        return {
            kind: 'collection',
            catalog,
            doc: await this.get(catalog, url),
            url,
            api: true,
        };
    }

    private async runSaved(
        node: Extract<RemoteNode, { kind: 'savedSearch' }>,
    ): Promise<RemoteNode[]> {
        const collection = await this.collectionAt(
            node.catalog,
            node.entry.collectionUrl,
        );
        const target = await this.searchTarget(collection);
        const url = searchUrl(
            target.searchHref,
            target.collectionId,
            savedRequest(node.entry, target.queryables),
        );
        return this.items(node.catalog, await this.get(node.catalog, url), url);
    }

    private setChildren(node: RemoteNode | undefined, nodes: RemoteNode[]) {
        this.children.set(node, nodes);
        for (const child of nodes) {
            this.parents.set(child, node);
        }
    }

    private async load(node?: RemoteNode): Promise<RemoteNode[]> {
        if (node === undefined) {
            const recent: RemoteNode[] =
                this.recentUrls().length > 0 ? [{ kind: 'recent' }] : [];
            return [
                ...recent,
                ...getRemoteCatalogs().map((catalog): RemoteNode => ({
                    kind: 'catalog',
                    catalog: {
                        ...catalog,
                        privateOk: isPrivateHost(new URL(catalog.url).hostname),
                    },
                })),
            ];
        }
        switch (node.kind) {
            case 'recent':
                return this.recentUrls().map((url) => ({
                    kind: 'recentEntry',
                    url,
                }));
            case 'catalog': {
                const saved: RemoteNode[] =
                    this.savedSearches(node.catalog.url).length > 0
                        ? [{ kind: 'savedSearches', catalog: node.catalog }]
                        : [];
                return [...saved, ...(await this.loadCatalog(node.catalog))];
            }
            case 'savedSearches':
                return this.savedSearches(node.catalog.url).map((entry) => ({
                    kind: 'savedSearch',
                    catalog: node.catalog,
                    entry,
                }));
            case 'savedSearch':
                return this.runSaved(node);
            case 'collection':
                return node.api
                    ? this.loadApiCollection(node)
                    : this.fromDocument(node.catalog, node.doc, node.url);
            case 'link': {
                const doc = await this.get(node.catalog, node.url);
                return this.fromDocument(node.catalog, doc, node.url);
            }
            case 'item':
                return this.assets(node.catalog, node.doc, node.url);
            default:
                return [];
        }
    }

    private async get(
        catalog: CatalogRef,
        url: string,
        body?: Record<string, unknown>,
    ): Promise<StacObject> {
        if (!catalog.privateOk && isPrivateHost(new URL(url).hostname)) {
            throw new Error(
                `${new URL(url).host} is a private address, linked from the public catalog ${catalog.name}: not followed`,
            );
        }
        return this.fetch(url, body);
    }

    private async loadCatalog(catalog: CatalogRef): Promise<RemoteNode[]> {
        const landing = await this.get(catalog, catalog.url);
        this.landings.set(catalog.url, landing);
        if (!isStacApi(landing)) {
            return this.fromDocument(catalog, landing, catalog.url);
        }
        const collectionsUrl = resolveHref(
            catalog.url,
            findLink(landing, 'data')?.href ??
                `${catalog.url.replace(/\/+$/, '')}/collections`,
        );
        const page = await this.get(catalog, collectionsUrl);
        const nodes: RemoteNode[] = (page.collections ?? []).map((doc) => ({
            kind: 'collection',
            catalog,
            doc,
            url: resolveHref(
                collectionsUrl,
                findLink(doc, 'self')?.href ??
                    `${collectionsUrl}/${encodeURIComponent(doc.id ?? '')}`,
            ),
            api: true,
        }));
        return [...nodes, ...this.more(catalog, page, collectionsUrl)];
    }

    private async loadApiCollection(
        node: Extract<RemoteNode, { kind: 'collection' }>,
    ): Promise<RemoteNode[]> {
        const itemsUrl = new URL(
            resolveHref(
                node.url,
                findLink(node.doc, 'items')?.href ??
                    `${node.url.replace(/\/+$/, '')}/items`,
            ),
        );
        itemsUrl.searchParams.set('limit', String(PAGE_SIZE));
        const page = await this.get(node.catalog, itemsUrl.toString());
        return [
            ...this.assets(node.catalog, node.doc, node.url, true),
            ...this.items(node.catalog, page, itemsUrl.toString()),
        ];
    }

    /** A static catalog or collection (its links), or an item (its assets). */
    private fromDocument(
        catalog: CatalogRef,
        doc: StacObject,
        url: string,
    ): RemoteNode[] {
        if (doc.type === 'Feature') {
            return this.assets(catalog, doc, url);
        }
        const links = (doc.links ?? [])
            .filter((link) => link.rel === 'child' || link.rel === 'item')
            .map((link): RemoteNode => ({
                kind: 'link',
                catalog,
                link,
                url: resolveHref(url, link.href),
            }));
        const nodes = [...this.assets(catalog, doc, url, true), ...links];
        return nodes.length > 0
            ? nodes
            : [
                  {
                      kind: 'message',
                      text: 'No child catalog, item or Zarr asset',
                  },
              ];
    }

    private items(
        catalog: CatalogRef,
        page: StacObject,
        pageUrl: string,
        body?: Record<string, unknown>,
    ): RemoteNode[] {
        const items: RemoteNode[] = (page.features ?? []).map((doc) => ({
            kind: 'item',
            catalog,
            doc,
            url: resolveHref(pageUrl, findLink(doc, 'self')?.href ?? pageUrl),
        }));
        if (items.length === 0) {
            return [{ kind: 'message', text: 'No item' }];
        }
        return [...items, ...this.more(catalog, page, pageUrl, body)];
    }

    private more(
        catalog: CatalogRef,
        page: StacObject,
        pageUrl: string,
        body?: Record<string, unknown>,
    ): RemoteNode[] {
        const next = findLink(page, 'next');
        if (next === undefined) {
            return [];
        }
        return [
            {
                kind: 'more',
                catalog,
                next: { ...next, href: resolveHref(pageUrl, next.href) },
                body,
            },
        ];
    }

    /**
     * Zarr assets first (the store root, then the nodes inside it), then the
     * others (not openable: a zip, a thumbnail...). ``zarrOnly`` for
     * collections, whose other assets are only pictures and documents.
     */
    private assets(
        catalog: CatalogRef,
        doc: StacObject,
        url: string,
        zarrOnly = false,
    ): RemoteNode[] {
        const order = { root: 0, group: 1, array: 2 };
        const zarr = zarrAssets(doc, url)
            .sort((a, b) => order[a.kind] - order[b.kind])
            .map((entry): RemoteNode => ({
                kind: 'asset',
                catalog,
                key: entry.key,
                asset: entry.asset,
                url: entry.href,
                zarr: entry,
                cube: datacubeLines(doc),
            }));
        if (zarrOnly) {
            return zarr;
        }
        const others = Object.entries(doc.assets ?? {})
            .filter(([, asset]) => !isZarrMediaType(asset.type))
            .map(([key, asset]): RemoteNode => ({
                kind: 'asset',
                catalog,
                key,
                asset,
                url: resolveHref(url, asset.href),
            }));
        const nodes = [...zarr, ...others];
        return nodes.length > 0
            ? nodes
            : [{ kind: 'message', text: 'No asset' }];
    }

    /** Replace a "Load more…" node with the next page. */
    async loadMore(node: Extract<RemoteNode, { kind: 'more' }>) {
        const parent = this.parents.get(node);
        const siblings = this.children.get(parent) ?? [];
        const body =
            node.next.method?.toUpperCase() === 'POST'
                ? node.next.merge
                    ? { ...node.body, ...node.next.body }
                    : (node.next.body ?? node.body)
                : undefined;
        let page: StacObject;
        try {
            // A page names its next one: a body it wrote goes to the catalog's host only
            const host = new URL(node.next.href);
            if (body && host.origin !== new URL(node.catalog.url).origin) {
                throw new Error(
                    `a search of ${node.catalog.name} is sent to its own host, not to ${host.host}`,
                );
            }
            page = await this.get(node.catalog, node.next.href, body);
        } catch (error) {
            void vscode.window.showErrorMessage(
                `Could not load the next page: ${error instanceof Error ? error.message : error}`,
            );
            return;
        }
        const next =
            page.features !== undefined
                ? this.items(node.catalog, page, node.next.href, body)
                : (page.collections ?? []).map((doc): RemoteNode => ({
                      kind: 'collection',
                      catalog: node.catalog,
                      doc,
                      url: resolveHref(
                          node.next.href,
                          findLink(doc, 'self')?.href ?? node.next.href,
                      ),
                      api: true,
                  }));
        this.setChildren(parent, [
            ...siblings.filter((sibling) => sibling !== node),
            ...next,
        ]);
        this.changed.fire(parent);
    }

    /** Run a search on an API collection; its results become its first child. */
    async search(
        node: CollectionNode,
        body: Record<string, unknown>,
        label: string,
    ): Promise<RemoteNode> {
        const searchUrl = await this.searchHref(node, 'POST');
        const page = await this.get(node.catalog, searchUrl, body);
        return this.showResults(node, page, searchUrl, label, body);
    }

    /** An advanced search: a GET request with a CQL2 text filter. */
    async searchByUrl(
        node: CollectionNode,
        url: string,
        label: string,
        saved: SavedSearch,
    ): Promise<RemoteNode> {
        const page = await this.get(node.catalog, url);
        return this.showResults(node, page, url, label, undefined, saved);
    }

    private async searchHref(
        node: CollectionNode,
        method: 'GET' | 'POST',
    ): Promise<string> {
        const landing = await this.landing(node.catalog);
        return resolveHref(
            node.catalog.url,
            findLink(landing, 'search', method)?.href ??
                `${node.catalog.url.replace(/\/+$/, '')}/search`,
        );
    }

    private async landing(catalog: CatalogRef): Promise<StacObject> {
        const landing =
            this.landings.get(catalog.url) ??
            (await this.get(catalog, catalog.url));
        this.landings.set(catalog.url, landing);
        return landing;
    }

    /** The catalog of the collection takes CQL2 text filters (known once it was loaded). */
    supportsAdvancedSearch(node: CollectionNode): boolean {
        return isCql2TextApi(this.landings.get(node.catalog.url));
    }

    /**
     * What the search panel of a collection needs: its catalog's GET search
     * link and the collection's queryables (none when it lists none).
     */
    async searchTarget(node: CollectionNode): Promise<SearchTarget> {
        const landing = await this.landing(node.catalog);
        if (!isCql2TextApi(landing)) {
            throw new Error(
                `${node.catalog.name} does not take CQL2 text filters: use Search Items... instead`,
            );
        }
        let queryables = this.queryables.get(node.url);
        if (!queryables) {
            const url = resolveHref(
                node.url,
                (
                    findLink(
                        node.doc,
                        'http://www.opengis.net/def/rel/ogc/1.0/queryables',
                    ) ?? findLink(node.doc, 'queryables')
                )?.href ?? `${node.url.replace(/\/+$/, '')}/queryables`,
            );
            try {
                queryables = queryableTypes(await this.get(node.catalog, url));
            } catch (error) {
                Logger.warn(
                    `[RemoteData] No queryables for ${node.url}: ${error}`,
                );
                queryables = {};
            }
            this.queryables.set(node.url, queryables);
        }
        return {
            key: `${node.catalog.url} ${node.doc.id}`,
            title: node.doc.title ?? node.doc.id ?? node.url,
            catalogName: node.catalog.name,
            catalogUrl: node.catalog.url,
            collectionId: node.doc.id ?? '',
            searchHref: await this.searchHref(node, 'GET'),
            queryables,
        };
    }

    private async showResults(
        node: CollectionNode,
        page: StacObject,
        pageUrl: string,
        label: string,
        body?: Record<string, unknown>,
        saved?: SavedSearch,
    ): Promise<RemoteNode> {
        const results: RemoteNode = {
            kind: 'search',
            catalog: node.catalog,
            label: `${label} (${(page.features ?? []).length}${findLink(page, 'next') ? '+' : ''} items)`,
            saved,
        };
        this.setChildren(
            results,
            this.items(node.catalog, page, pageUrl, body),
        );
        const siblings = (await this.allChildren(node)).filter(
            (child) => child.kind !== 'search',
        );
        this.setChildren(node, [results, ...siblings]);
        this.changed.fire(node);
        return results;
    }

    /** The URI to open for a Zarr asset: the store, with the group to reveal as fragment. */
    assetUri(node: Extract<RemoteNode, { kind: 'asset' }>): vscode.Uri {
        if (!node.zarr) {
            throw new Error(`${node.key} is not a Zarr store`);
        }
        // Planetary Computer also lists abfs:// stores
        const unsupported = remoteUrlError(node.zarr.storeUrl);
        if (unsupported) {
            throw new Error(`${node.key}: ${unsupported}`);
        }
        const host = new URL(node.zarr.storeUrl).hostname;
        if (!node.catalog.privateOk && isPrivateHost(host)) {
            throw new Error(
                `${host} is a private address, linked from the public catalog ${node.catalog.name}: not opened`,
            );
        }
        const uri = vscode.Uri.parse(node.zarr.storeUrl, true);
        const group = node.zarr.group;
        return group && group !== '/' ? uri.with({ fragment: group }) : uri;
    }

    getTreeItem(node: RemoteNode): vscode.TreeItem {
        const collapsed = vscode.TreeItemCollapsibleState.Collapsed;
        switch (node.kind) {
            case 'recent':
                return item('Recent', collapsed, 'history', 'remoteRecent');
            case 'recentEntry': {
                const uri = vscode.Uri.parse(node.url, true);
                const entry = item(
                    uri.path.split('/').filter(Boolean).pop() ?? node.url,
                    vscode.TreeItemCollapsibleState.None,
                    'database',
                    'remoteWithUrl',
                );
                entry.description = uri.authority;
                entry.tooltip = node.url;
                entry.command = {
                    command: CMD_OPEN_ASSET,
                    title: 'Open',
                    arguments: [node.url],
                };
                return entry;
            }
            case 'catalog': {
                const catalog = item(
                    node.catalog.name,
                    collapsed,
                    'library',
                    'remoteCatalog',
                );
                catalog.description =
                    this.filterSummary(node) ?? new URL(node.catalog.url).host;
                catalog.tooltip = node.catalog.url;
                return catalog;
            }
            case 'savedSearches':
                return item('Saved Searches', collapsed, 'bookmark');
            case 'savedSearch': {
                const { entry } = node;
                const saved = item(
                    entry.name,
                    collapsed,
                    'search',
                    'remoteSavedSearch',
                );
                saved.description = entry.collectionUrl
                    .split('/')
                    .filter(Boolean)
                    .pop();
                saved.tooltip = searchTooltip(entry.request).appendText(
                    entry.fromForm &&
                        entry.form.period &&
                        'lastDays' in entry.form.period
                        ? `\n\nThe last ${entry.form.period.lastDays} days at each run. Unfold to run it; Refresh to run it again.`
                        : '\n\nUnfold to run it; Refresh to run it again.',
                );
                return saved;
            }
            case 'collection': {
                const collection = item(
                    node.doc.title ?? node.doc.id ?? node.url,
                    collapsed,
                    'folder-library',
                    node.api ? 'remoteCollectionApi' : 'remoteWithUrl',
                );
                collection.description = node.doc.title ? node.doc.id : '';
                collection.tooltip = appendText(
                    new vscode.MarkdownString(
                        `**${node.doc.title ?? node.doc.id}**\n\n${(node.doc.description ?? '').slice(0, 500)}`,
                    ),
                    datacubeLines(node.doc),
                );
                return collection;
            }
            case 'link': {
                const link = item(
                    node.link.title ??
                        node.url.split('/').filter(Boolean).slice(-2).join('/'),
                    collapsed,
                    node.link.rel === 'item' ? 'file' : 'folder',
                    'remoteWithUrl',
                );
                link.tooltip = node.url;
                return link;
            }
            case 'item': {
                const entry = item(
                    node.doc.id ?? node.url,
                    collapsed,
                    'file-media',
                    'remoteWithUrl',
                );
                entry.description = itemDescription(node.doc);
                entry.tooltip = itemTooltip(node.doc, node.url);
                return entry;
            }
            case 'asset':
                return assetItem(node);
            case 'more': {
                const more = item(
                    'Load more…',
                    vscode.TreeItemCollapsibleState.None,
                    'ellipsis',
                );
                more.command = {
                    command: CMD_LOAD_MORE,
                    title: 'Load more',
                    arguments: [node],
                };
                return more;
            }
            case 'search': {
                const results = item(
                    node.label,
                    vscode.TreeItemCollapsibleState.Expanded,
                    'search',
                    node.saved ? 'remoteSearchResults' : undefined,
                );
                if (node.saved) {
                    results.tooltip = searchTooltip(node.saved.request);
                }
                return results;
            }
            case 'message':
                return item(
                    node.text,
                    vscode.TreeItemCollapsibleState.None,
                    'info',
                );
        }
    }
}

/** The filter of a search as code, then its order and page size. */
function searchTooltip(request: SearchRequest): vscode.MarkdownString {
    return new vscode.MarkdownString()
        .appendCodeblock(request.filterText || '(no filter)', 'sql')
        .appendText(
            `Sorted by ${request.sortby.field}, ${request.sortby.direction === 'asc' ? 'ascending' : 'descending'}; ${request.limit} per page`,
        );
}

/** The name Filter... matches: title and id; undefined for rows it never hides. */
function nodeName(node: RemoteNode): string | undefined {
    switch (node.kind) {
        case 'collection':
        case 'item':
            return `${node.doc.title ?? ''} ${node.doc.id ?? ''}`;
        case 'link':
            // As the row shows it: a URL would match every row of its host
            return (
                node.link.title ??
                node.url.split('/').filter(Boolean).slice(-2).join('/')
            );
        case 'asset':
            return `${node.key} ${node.asset.title ?? ''}`;
        default:
            return undefined;
    }
}

function item(
    label: string,
    state: vscode.TreeItemCollapsibleState,
    icon: string,
    contextValue?: string,
): vscode.TreeItem {
    const treeItem = new vscode.TreeItem(label, state);
    treeItem.iconPath = new vscode.ThemeIcon(icon);
    treeItem.contextValue = contextValue;
    return treeItem;
}

function itemTooltip(doc: StacObject, url: string): vscode.MarkdownString {
    const p = doc.properties ?? {};
    const lines = [`**${doc.id}**`, itemDescription(doc)];
    for (const key of ['platform', 'instruments', 'product:type']) {
        if (p[key] !== undefined) {
            lines.push(`${key}: ${[p[key]].flat().join(', ')}`);
        }
    }
    const tooltip = new vscode.MarkdownString(
        lines.filter(Boolean).join('\n\n'),
    );
    return appendText(tooltip, datacubeLines(doc)).appendMarkdown(`\n\n${url}`);
}

/** Lines from a catalog, as text: their markdown is not rendered. */
function appendText(
    tooltip: vscode.MarkdownString,
    lines: string[],
): vscode.MarkdownString {
    for (const line of lines) {
        tooltip.appendMarkdown('\n\n').appendText(line);
    }
    return tooltip;
}

function assetItem(
    node: Extract<RemoteNode, { kind: 'asset' }>,
): vscode.TreeItem {
    const label = node.asset.title
        ? `${node.key}: ${node.asset.title}`
        : node.key;
    const none = vscode.TreeItemCollapsibleState.None;
    if (!node.zarr) {
        const other = item(label, none, 'file', 'remoteWithUrl');
        other.description = node.asset.type ?? '';
        other.tooltip = `${node.url}\n\nNot a Zarr store: not opened by the viewer.`;
        return other;
    }
    const { kind, group } = node.zarr;
    const version = /version=(\d)/.exec(node.asset.type ?? '')?.[1];
    const icons = {
        root: 'database',
        group: 'symbol-namespace',
        array: 'symbol-array',
    };
    const zarr = item(label, none, icons[kind], 'remoteZarrAsset');
    zarr.description =
        kind === 'root'
            ? `Zarr${version ? ` v${version}` : ''} store`
            : kind === 'group'
              ? `group ${group}`
              : `array in ${group}`;
    zarr.tooltip = [
        node.url,
        kind === 'root'
            ? 'Click to open this store.'
            : `Click to open the whole store (${node.zarr.storeUrl}) at ${group}.`,
        ...(node.cube ?? []),
    ].join('\n\n');
    zarr.command = {
        command: CMD_OPEN_ASSET,
        title: 'Open',
        arguments: [node],
    };
    return zarr;
}

/** Label of an advanced search's results: its filter on one line, shortened. */
export function searchLabel(request: SearchRequest): string {
    const text = request.filterText.replace(/\s+/g, ' ').trim();
    return `Search · ${text.length > 60 ? `${text.slice(0, 59)}…` : text || 'all items'}`;
}

/** The URL a node stands for (Copy URL). */
function nodeUrl(node: RemoteNode): string | undefined {
    switch (node.kind) {
        case 'recentEntry':
            return node.url;
        case 'catalog':
            return node.catalog.url;
        case 'collection':
        case 'link':
        case 'item':
        case 'asset':
            return node.url;
        default:
            return undefined;
    }
}

/**
 * Register the view and its commands, including **Open Remote Dataset (Zarr
 * URL)...**: every remote store opened goes into the Recent node.
 */
export function registerRemoteDataView(
    context: vscode.ExtensionContext,
    openPanel: (uri: vscode.Uri) => Promise<void>,
): vscode.Disposable[] {
    const provider = new RemoteDataProvider(context.globalState);
    const view = vscode.window.createTreeView(REMOTE_DATA_VIEW_ID, {
        treeDataProvider: provider,
        showCollapseAll: true,
    });

    const openRemote = async (uri: vscode.Uri) => {
        await provider.addRecent(uri.with({ fragment: '' }).toString(true));
        await openPanel(uri);
    };

    /** Run ``action`` on the collection of a saved search (one request for its document). */
    const withCollection = async (
        node: Extract<RemoteNode, { kind: 'savedSearch' }>,
        action: (collection: CollectionNode) => Promise<void>,
    ) => {
        try {
            await action(
                await provider.collectionAt(
                    node.catalog,
                    node.entry.collectionUrl,
                ),
            );
        } catch (error) {
            void vscode.window.showErrorMessage(
                `${node.entry.name}: ${error instanceof Error ? error.message : error}`,
            );
        }
    };

    /** The search tab of a collection; ``form`` replaces the one shown. */
    const openAdvanced = async (node: CollectionNode, form?: SearchForm) => {
        try {
            const target = await provider.searchTarget(node);
            openSearchPanel(
                context.extensionUri,
                target,
                form,
                async (url, request, sent) => {
                    const results = await provider.searchByUrl(
                        node,
                        url,
                        searchLabel(request),
                        {
                            collection: node,
                            target,
                            request,
                            form: sent,
                        },
                    );
                    await view.reveal(results, { expand: true, select: true });
                    const shown = await provider.getChildren(results);
                    const items = shown.filter(
                        (child) => child.kind === 'item',
                    ).length;
                    const more = shown.some((child) => child.kind === 'more')
                        ? '+'
                        : '';
                    return `${items}${more} items, in the Remote Data view.`;
                },
            );
        } catch (error) {
            void vscode.window.showErrorMessage(
                `Advanced search: ${error instanceof Error ? error.message : error}`,
            );
        }
    };

    return [
        view,
        vscode.commands.registerCommand(CMD_OPEN_REMOTE_DATASET, async () => {
            Logger.info('🎮 🌐 Command: Open remote dataset...');
            const uri = await promptRemoteDatasetUri();
            if (uri) {
                await openRemote(uri);
            }
        }),
        vscode.commands.registerCommand(
            CMD_OPEN_ASSET,
            async (target: RemoteNode | string) => {
                try {
                    // A URL from Recent passes the checks of the URL box again
                    const refused =
                        typeof target === 'string' && remoteUrlError(target);
                    if (refused) {
                        throw new Error(refused);
                    }
                    const uri =
                        typeof target === 'string'
                            ? vscode.Uri.parse(target, true)
                            : target.kind === 'asset'
                              ? provider.assetUri(target)
                              : undefined;
                    if (uri) {
                        await openRemote(uri);
                    }
                } catch (error) {
                    void vscode.window.showErrorMessage(
                        error instanceof Error ? error.message : String(error),
                    );
                }
            },
        ),
        vscode.commands.registerCommand(CMD_REFRESH, () => provider.refresh()),
        vscode.commands.registerCommand(CMD_LOAD_MORE, (node: RemoteNode) =>
            node.kind === 'more' ? provider.loadMore(node) : undefined,
        ),
        vscode.commands.registerCommand(
            CMD_COPY_URL,
            async (node: RemoteNode) => {
                const url = nodeUrl(node);
                if (url) {
                    await vscode.env.clipboard.writeText(url);
                    void vscode.window.showInformationMessage(`Copied: ${url}`);
                }
            },
        ),
        vscode.commands.registerCommand(CMD_ADD_CATALOG, async () => {
            const url = await vscode.window.showInputBox({
                title: 'Add a STAC catalog',
                prompt: 'URL of a STAC API or of a static catalog.json (public)',
                placeHolder: 'https://stac.core.eopf.eodc.eu',
                ignoreFocusOut: true,
                validateInput: (text) =>
                    /^https?:\/\//i.test(text.trim())
                        ? remoteUrlError(text)
                        : 'Enter an https:// (or http://) URL',
            });
            if (!url) {
                return;
            }
            const name = await vscode.window.showInputBox({
                title: 'Add a STAC catalog',
                prompt: 'Name shown in the Remote Data view',
                value: new URL(url.trim()).host,
                ignoreFocusOut: true,
            });
            if (name) {
                await addRemoteCatalog({ name: name.trim(), url: url.trim() });
            }
        }),
        vscode.commands.registerCommand(
            CMD_SEARCH,
            async (node: RemoteNode) => {
                if (node?.kind !== 'collection') {
                    return;
                }
                const title = `Search ${node.doc.title ?? node.doc.id}`;
                const period = await vscode.window.showQuickPick(
                    [...SEARCH_PERIODS],
                    { title, placeHolder: 'Acquired in' },
                );
                if (!period) {
                    return;
                }
                const bbox = await vscode.window.showInputBox({
                    title,
                    prompt: 'Area: west,south,east,north in degrees (empty: whole world)',
                    placeHolder: '6.9,43.5,7.2,43.75',
                    ignoreFocusOut: true,
                    validateInput: bboxError,
                });
                if (bbox === undefined) {
                    return;
                }
                const sort = await vscode.window.showQuickPick(
                    [
                        { label: 'Most recent first' },
                        { label: 'Least cloudy first' },
                        ...(provider.supportsAdvancedSearch(node)
                            ? [
                                  {
                                      label: '',
                                      kind: vscode.QuickPickItemKind.Separator,
                                  },
                                  {
                                      label: REFINE,
                                      description:
                                          'filters on any property, CQL2 text',
                                  },
                              ]
                            : []),
                    ],
                    { title, placeHolder: 'Order' },
                );
                if (!sort) {
                    return;
                }
                if (sort.label === REFINE) {
                    await openAdvanced(node, {
                        period:
                            period.days === undefined
                                ? null
                                : { lastDays: period.days },
                        area: bbox.trim()
                            ? { bbox: bbox.split(',').map(Number) as Bbox }
                            : null,
                        filters: [],
                        other: [],
                        sortby: { field: 'datetime', direction: 'desc' },
                        limit: PAGE_SIZE,
                    });
                    return;
                }
                const leastCloudy = sort.label === 'Least cloudy first';
                const label = [
                    'Search',
                    period.label.toLowerCase(),
                    bbox.trim() ? `area ${bbox.trim()}` : '',
                    leastCloudy ? 'least cloudy' : '',
                ]
                    .filter(Boolean)
                    .join(' · ');
                try {
                    const results = await vscode.window.withProgress(
                        {
                            location: { viewId: REMOTE_DATA_VIEW_ID },
                            title,
                        },
                        () =>
                            provider.search(
                                node,
                                searchBody(node.doc.id ?? '', {
                                    days: period.days,
                                    bbox,
                                    leastCloudy,
                                }),
                                label,
                            ),
                    );
                    await view.reveal(results, { expand: true, select: true });
                } catch (error) {
                    void vscode.window.showErrorMessage(
                        `Search failed: ${error instanceof Error ? error.message : error}`,
                    );
                }
            },
        ),
        vscode.commands.registerCommand(
            CMD_ADVANCED_SEARCH,
            (node: RemoteNode) =>
                node?.kind === 'collection' ? openAdvanced(node) : undefined,
        ),
        vscode.commands.registerCommand(
            CMD_EDIT_SEARCH,
            async (node: RemoteNode) => {
                if (node?.kind === 'search' && node.saved) {
                    await openAdvanced(node.saved.collection, node.saved.form);
                } else if (node?.kind === 'savedSearch') {
                    await withCollection(node, (collection) =>
                        openAdvanced(collection, node.entry.form),
                    );
                }
            },
        ),
        ...(
            [
                [CMD_COPY_SEARCH_PYTHON, 'python'],
                [CMD_COPY_SEARCH_CURL, 'curl'],
            ] as const
        ).map(([command, format]) =>
            vscode.commands.registerCommand(
                command,
                async (node: RemoteNode) => {
                    const copy = async (
                        target: SearchTarget,
                        request: SearchRequest,
                    ) => {
                        await vscode.env.clipboard.writeText(
                            copyText(target, request, format),
                        );
                        void vscode.window.showInformationMessage(
                            `Copied the search as ${format === 'python' ? 'Python (pystac-client)' : 'curl'}.`,
                        );
                    };
                    if (node?.kind === 'search' && node.saved) {
                        await copy(node.saved.target, node.saved.request);
                    } else if (node?.kind === 'savedSearch') {
                        await withCollection(node, async (collection) => {
                            const target =
                                await provider.searchTarget(collection);
                            await copy(
                                target,
                                savedRequest(node.entry, target.queryables),
                            );
                        });
                    }
                },
            ),
        ),
        vscode.commands.registerCommand(
            CMD_SAVE_SEARCH,
            async (node: RemoteNode) => {
                if (node?.kind !== 'search' || !node.saved) {
                    return;
                }
                const name = await vscode.window.showInputBox({
                    title: 'Save Search',
                    prompt: `Name under Saved Searches of ${node.catalog.name} (the same name replaces a saved search)`,
                    value: node.saved.request.filterText
                        .replace(/\s+/g, ' ')
                        .trim()
                        .slice(0, 60),
                    ignoreFocusOut: true,
                    validateInput: (text) =>
                        text.trim() ? undefined : 'Enter a name',
                });
                if (name) {
                    await provider.saveSearch(node.saved, name.trim());
                    void vscode.window.showInformationMessage(
                        `Saved "${name.trim()}" under Saved Searches of ${node.catalog.name}.`,
                    );
                }
            },
        ),
        vscode.commands.registerCommand(
            CMD_REMOVE_SAVED_SEARCH,
            async (node: RemoteNode) => {
                if (node?.kind !== 'savedSearch') {
                    return;
                }
                const remove = await vscode.window.showWarningMessage(
                    `Remove the saved search "${node.entry.name}"?`,
                    { modal: true },
                    'Remove',
                );
                if (remove) {
                    await provider.removeSavedSearch(node.entry);
                }
            },
        ),
        vscode.commands.registerCommand(
            CMD_FILTER,
            async (node: RemoteNode) => {
                if (node?.kind !== 'catalog') {
                    return;
                }
                // Rows follow the text as it is typed; Escape puts the previous filter back
                const before = provider.filterOf(node);
                const input = vscode.window.createInputBox();
                input.title = `Filter ${node.catalog.name}`;
                input.prompt =
                    'Rows whose name holds this text, case ignored (empty: all rows)';
                input.value = before;
                let accepted = false;
                input.onDidChangeValue((text) =>
                    provider.setFilter(node, text),
                );
                input.onDidAccept(() => {
                    accepted = true;
                    input.hide();
                });
                input.onDidHide(() => {
                    if (!accepted) {
                        provider.setFilter(node, before);
                    }
                    input.dispose();
                });
                input.show();
                await view.reveal(node, { expand: true });
            },
        ),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (
                event.affectsConfiguration(
                    'scientificDataViewer.remote.catalogs',
                )
            ) {
                provider.refresh();
            }
        }),
    ];
}
