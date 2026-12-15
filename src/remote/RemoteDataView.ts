import * as vscode from 'vscode';
import { Logger } from '../common/Logger';
import {
    addRemoteCatalog,
    CMD_OPEN_REMOTE_DATASET,
    getRemoteCatalogs,
} from '../common/config';
import { promptRemoteDatasetUri, remoteUrlError } from '../common/remote';
import {
    bboxError,
    datacubeLines,
    fetchJson,
    FetchJson,
    findLink,
    isPrivateHost,
    isStacApi,
    isZarrMediaType,
    itemDescription,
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
const CMD_COPY_URL = 'scientificDataViewer.remote.copyUrl';
const CMD_OPEN_ASSET = 'scientificDataViewer.remote.openAsset';
const CMD_LOAD_MORE = 'scientificDataViewer.remote.loadMore';
const RECENT_KEY = 'scientificDataViewer.remote.recent';
const RECENT_MAX = 10;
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
    | { kind: 'search'; catalog: CatalogRef; label: string }
    | { kind: 'message'; text: string };

export class RemoteDataProvider implements vscode.TreeDataProvider<RemoteNode> {
    private readonly changed = new vscode.EventEmitter<
        RemoteNode | undefined
    >();
    readonly onDidChangeTreeData = this.changed.event;
    private children = new Map<RemoteNode | undefined, RemoteNode[]>();
    private parents = new Map<RemoteNode, RemoteNode | undefined>();
    private landings = new Map<string, StacObject>();

    constructor(
        private readonly memento: vscode.Memento,
        private readonly fetch: FetchJson = fetchJson,
    ) {}

    refresh(): void {
        this.children.clear();
        this.parents.clear();
        this.landings.clear();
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
            case 'catalog':
                return this.loadCatalog(node.catalog);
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
        node: Extract<RemoteNode, { kind: 'collection' }>,
        body: Record<string, unknown>,
        label: string,
    ): Promise<RemoteNode> {
        const landing =
            this.landings.get(node.catalog.url) ??
            (await this.get(node.catalog, node.catalog.url));
        const searchUrl = resolveHref(
            node.catalog.url,
            findLink(landing, 'search', 'POST')?.href ??
                `${node.catalog.url.replace(/\/+$/, '')}/search`,
        );
        const page = await this.get(node.catalog, searchUrl, body);
        const results: RemoteNode = {
            kind: 'search',
            catalog: node.catalog,
            label: `${label} (${(page.features ?? []).length}${findLink(page, 'next') ? '+' : ''} items)`,
        };
        this.setChildren(
            results,
            this.items(node.catalog, page, searchUrl, body),
        );
        const siblings = (await this.getChildren(node)).filter(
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
                    'remoteWithUrl',
                );
                catalog.description = new URL(node.catalog.url).host;
                catalog.tooltip = node.catalog.url;
                return catalog;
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
            case 'search':
                return item(
                    node.label,
                    vscode.TreeItemCollapsibleState.Expanded,
                    'search',
                );
            case 'message':
                return item(
                    node.text,
                    vscode.TreeItemCollapsibleState.None,
                    'info',
                );
        }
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
                    ['Most recent first', 'Least cloudy first'],
                    { title, placeHolder: 'Order' },
                );
                if (!sort) {
                    return;
                }
                const leastCloudy = sort === 'Least cloudy first';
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
