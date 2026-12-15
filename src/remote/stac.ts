import * as http from 'http';
import * as https from 'https';
import { Queryables } from '../shared/cql2';

/**
 * A small STAC client for the Remote Data view: JSON over HTTP(S), and the
 * helpers that turn catalogs, collections and items into what the view shows
 * (docs/design/REMOTE_ZARR.md § 5.2, § 8). No Python: expanding a node is one
 * request from the extension host, which applies VS Code's proxy settings to
 * Node's http / https modules.
 */

export interface StacLink {
    rel: string;
    href: string;
    type?: string;
    title?: string;
    method?: string;
    body?: Record<string, unknown>;
    merge?: boolean;
}

export interface StacAsset {
    href: string;
    type?: string;
    title?: string;
    roles?: string[];
    'zarr:node_type'?: string;
}

/** A catalog, collection, item or item collection, as far as the view reads it. */
export interface StacObject {
    type?: string;
    id?: string;
    title?: string;
    description?: string;
    conformsTo?: string[];
    links?: StacLink[];
    assets?: Record<string, StacAsset>;
    properties?: Record<string, unknown>;
    collections?: StacObject[];
    features?: StacObject[];
    // Datacube extension, at the top of a collection (items: in properties)
    'cube:dimensions'?: unknown;
    'cube:variables'?: unknown;
}

/** Fetches a JSON document; tests pass their own. */
export type FetchJson = (
    url: string,
    body?: Record<string, unknown>,
) => Promise<StacObject>;

const USER_AGENT = 'scientific-data-viewer';
const TIMEOUT_MS = 30_000;
// Copernicus Marine's root catalog is 73 kB, an EOPF page of 20 items ~1 MB
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_REDIRECTS = 5;

/** GET (or POST ``body`` as JSON) and parse the answer as JSON. */
export const fetchJson: FetchJson = (url, body) => request(url, body, 0);

function request(
    url: string,
    body: Record<string, unknown> | undefined,
    redirects: number,
): Promise<StacObject> {
    const target = new URL(url);
    const client = target.protocol === 'http:' ? http : https;
    const payload =
        body === undefined ? undefined : Buffer.from(JSON.stringify(body));
    return new Promise((resolve, reject) => {
        const req = client.request(
            target,
            {
                method: payload ? 'POST' : 'GET',
                timeout: TIMEOUT_MS,
                headers: {
                    'User-Agent': USER_AGENT,
                    Accept: 'application/geo+json, application/json',
                    ...(payload
                        ? {
                              'Content-Type': 'application/json',
                              'Content-Length': payload.length,
                          }
                        : {}),
                },
            },
            (response) => {
                const status = response.statusCode ?? 0;
                const location = response.headers.location;
                if (status >= 300 && status < 400 && location) {
                    response.resume();
                    const next = new URL(location, target);
                    const refusal =
                        redirects >= MAX_REDIRECTS
                            ? `Too many redirects: ${url}`
                            : payload && next.origin !== target.origin
                              ? `${url} redirects a search to another host (${next.host}): not followed`
                              : redirectRefusal(target, next);
                    if (refusal) {
                        reject(new Error(refusal));
                        return;
                    }
                    resolve(request(next.toString(), body, redirects + 1));
                    return;
                }
                const chunks: Buffer[] = [];
                let size = 0;
                response.on('data', (chunk: Buffer) => {
                    size += chunk.length;
                    if (size > MAX_BYTES) {
                        req.destroy(
                            new Error(
                                `More than ${MAX_BYTES / 1024 / 1024} MB: ${url}`,
                            ),
                        );
                        return;
                    }
                    chunks.push(chunk);
                });
                response.on('end', () => {
                    if (status < 200 || status >= 300) {
                        const reason = serverMessage(Buffer.concat(chunks));
                        reject(
                            new Error(
                                `HTTP ${status} for ${url}${reason ? `: ${reason}` : ''}`,
                            ),
                        );
                        return;
                    }
                    try {
                        resolve(JSON.parse(Buffer.concat(chunks).toString()));
                    } catch {
                        reject(new Error(`Not a JSON document: ${url}`));
                    }
                });
            },
        );
        req.on('timeout', () =>
            req.destroy(
                new Error(`No answer after ${TIMEOUT_MS / 1000} s: ${url}`),
            ),
        );
        req.on('error', reject);
        if (payload) {
            req.write(payload);
        }
        req.end();
    });
}

/**
 * The first line of a JSON error's ``description`` (STAC APIs; a CQL2 syntax
 * error says where it stopped), at most 300 characters, or ''.
 */
function serverMessage(body: Buffer): string {
    try {
        const json = JSON.parse(body.toString());
        const text = [json.description, json.detail, json.message].find(
            (value) => typeof value === 'string' && value.trim() !== '',
        );
        return text ? text.trim().split('\n')[0].slice(0, 300) : '';
    } catch {
        return '';
    }
}

/** A public host must not send VS Code to a private one (see ``isPrivateHost``). */
export function redirectRefusal(from: URL, to: URL): string | undefined {
    return isPrivateHost(to.hostname) && !isPrivateHost(from.hostname)
        ? `${from} redirects to the private address ${to.host}: not followed`
        : undefined;
}

/** ``href`` resolved against the URL of the document holding it. */
export function resolveHref(base: string, href: string): string {
    return new URL(href, base).toString();
}

/** The first link of a relation (and of a method, for search). */
export function findLink(
    object: StacObject,
    rel: string,
    method?: string,
): StacLink | undefined {
    return (object.links ?? []).find(
        (link) =>
            link.rel === rel &&
            (method === undefined ||
                (link.method ?? 'GET').toUpperCase() === method),
    );
}

/** A STAC API that takes CQL2 text filters: the advanced search works there. */
export function isCql2TextApi(landing: StacObject | undefined): boolean {
    return (landing?.conformsTo ?? []).some((c) =>
        /\/conf\/cql2-text$/.test(c),
    );
}

/** Names and types of a collection's ``queryables`` (a JSON schema). */
export function queryableTypes(schema: StacObject): Queryables {
    const types: Queryables = {};
    for (const [name, value] of Object.entries(schema.properties ?? {})) {
        const p = record(value);
        const type = [p.type].flat()[0];
        types[name] =
            type === 'number' || type === 'integer'
                ? 'number'
                : name === 'datetime' || p.format === 'date-time'
                  ? 'datetime'
                  : type === 'string'
                    ? 'string'
                    : 'other';
    }
    return types;
}

/**
 * A STAC API (search, collections endpoint) or a static catalog (only
 * ``child`` / ``item`` links), from the landing document.
 */
export function isStacApi(landing: StacObject): boolean {
    return (
        (landing.conformsTo ?? []).some((c) => c.includes('item-search')) ||
        findLink(landing, 'data') !== undefined
    );
}

/** Both spellings seen in catalogs: ``application/vnd+zarr`` and ``application/vnd.zarr; version=3``. */
export function isZarrMediaType(type: string | undefined): boolean {
    return type !== undefined && type.toLowerCase().includes('zarr');
}

/** One Zarr asset as the view shows it, and what opening it opens. */
export interface ZarrAssetEntry {
    key: string;
    asset: StacAsset;
    /** The asset's own URL */
    href: string;
    /** The store to open: the asset itself, or the store holding it */
    storeUrl: string;
    /** Group to reveal in that store (``/measurements/reflectance/r10m``), if any */
    group?: string;
    /** ``root``: a store; ``group`` / ``array``: a node inside another asset's store */
    kind: 'root' | 'group' | 'array';
}

/**
 * The Zarr assets of an item or collection. EOPF lists the product root and
 * nodes inside it (``…zarr/measurements/reflectance/r10m``, even single
 * arrays ``…/r10m/b04``); only the root has consolidated metadata, so a node
 * opens the root store and reveals its group (an array: the group holding
 * it). A group is told from an array by ``zarr:node_type`` (Zarr v3
 * collections) or the ``dataset`` role (EOPF v2).
 */
export function zarrAssets(
    owner: StacObject,
    ownerUrl: string,
): ZarrAssetEntry[] {
    const assets = Object.entries(owner.assets ?? {})
        .filter(([, asset]) => isZarrMediaType(asset.type))
        .map(([key, asset]) => ({
            key,
            asset,
            href: resolveHref(ownerUrl, asset.href).replace(/\/+$/, ''),
        }));
    const roots = assets
        .map((a) => a.href)
        .filter((href) => !assets.some((b) => isInside(href, b.href)));
    return assets.map(({ key, asset, href }) => {
        const root = roots.find((r) => isInside(href, r));
        if (root === undefined) {
            return { key, asset, href, storeUrl: href, kind: 'root' };
        }
        const path = href.slice(root.length);
        const nodeType = asset['zarr:node_type'];
        const isGroup =
            nodeType === 'group' ||
            (nodeType === undefined && (asset.roles ?? []).includes('dataset'));
        return {
            key,
            asset,
            href,
            storeUrl: root,
            group: isGroup ? path : path.slice(0, path.lastIndexOf('/')) || '/',
            kind: isGroup ? 'group' : 'array',
        };
    });
}

function isInside(href: string, root: string): boolean {
    return href !== root && href.startsWith(`${root}/`);
}

/** ``2026-11-18 12:04 UTC · 0.02 % cloud`` for an item. */
export function itemDescription(item: StacObject): string {
    const properties = item.properties ?? {};
    const parts: string[] = [];
    const when = properties.datetime ?? properties.start_datetime;
    if (typeof when === 'string') {
        parts.push(`${when.slice(0, 10)} ${when.slice(11, 16)} UTC`);
    }
    const cloud = properties['eo:cloud_cover'];
    if (typeof cloud === 'number') {
        parts.push(
            `${cloud < 1 ? cloud.toFixed(2) : cloud.toFixed(0)} % cloud`,
        );
    }
    return parts.join(' · ');
}

const MAX_VARIABLES = 10;

/**
 * The STAC datacube extension of a collection or item, for its tooltip:
 * ``Dimensions: time 2022-06-01 to 2026-12-21 (P1D), latitude -80 to 90 (step 0.08333)``
 * and ``Variables (14): ist (Sea ice surface temperature, degrees_C), …``.
 * Catalogs fill it in different ways, so every field is optional.
 */
export function datacubeLines(doc: StacObject): string[] {
    const dimensions = Object.entries(
        record(doc['cube:dimensions'] ?? doc.properties?.['cube:dimensions']),
    );
    const variables = Object.entries(
        record(doc['cube:variables'] ?? doc.properties?.['cube:variables']),
    ).filter(([, v]) => record(v).type !== 'auxiliary');
    const lines: string[] = [];
    if (dimensions.length > 0) {
        lines.push(
            `Dimensions: ${dimensions.map(([name, d]) => dimensionText(name, record(d))).join(', ')}`,
        );
    }
    if (variables.length > 0) {
        const shown = variables.slice(0, MAX_VARIABLES).map(([name, v]) => {
            const about = [variableLabel(record(v)), record(v).unit]
                .filter((part) => typeof part === 'string' && part)
                .join(', ');
            return about ? `${name} (${about})` : name;
        });
        const more =
            variables.length > MAX_VARIABLES
                ? `, and ${variables.length - MAX_VARIABLES} more`
                : '';
        lines.push(
            `Variables (${variables.length}): ${shown.join(', ')}${more}`,
        );
    }
    return lines;
}

function dimensionText(name: string, d: Record<string, unknown>): string {
    const show = (x: unknown): string =>
        typeof x === 'number'
            ? String(Number(x.toPrecision(4)))
            : typeof x === 'string'
              ? x.slice(0, 10)
              : '…';
    const parts = [name];
    if (Array.isArray(d.extent) && d.extent.length === 2) {
        const [low, high] = d.extent.map(show);
        parts.push(low === high ? low : `${low} to ${high}`);
    } else if (Array.isArray(d.values)) {
        parts.push(`${d.values.length} values`);
    }
    if (typeof d.unit === 'string') {
        parts.push(d.unit);
    }
    if (typeof d.step === 'number') {
        parts.push(`(step ${show(d.step)})`);
    } else if (typeof d.step === 'string') {
        parts.push(`(${d.step})`);
    }
    return parts.join(' ');
}

/** Planetary Computer: description; Copernicus Marine: name.en. */
function variableLabel(v: Record<string, unknown>): string | undefined {
    const label =
        v.description ?? record(v.name).en ?? record(v.attrs).long_name;
    return typeof label === 'string' ? label.slice(0, 80) : undefined;
}

function record(value: unknown): Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {};
}

/** Search presets: how far back from now. */
export const SEARCH_PERIODS: readonly { label: string; days?: number }[] = [
    { label: 'Last 7 days', days: 7 },
    { label: 'Last 30 days', days: 30 },
    { label: 'Last 365 days', days: 365 },
    { label: 'Any date' },
];

/** Why ``text`` is not a ``west,south,east,north`` box, or undefined. */
export function bboxError(text: string): string | undefined {
    if (text.trim() === '') {
        return undefined;
    }
    const values = text.split(',').map((v) => Number(v.trim()));
    if (values.length !== 4 || values.some((v) => !Number.isFinite(v))) {
        return 'Four numbers: west,south,east,north (degrees), e.g. 6.9,43.5,7.2,43.75';
    }
    const [west, south, east, north] = values;
    if (south > north || Math.abs(south) > 90 || Math.abs(north) > 90) {
        return 'South must be below north, both between -90 and 90';
    }
    if (Math.abs(west) > 180 || Math.abs(east) > 180) {
        return 'West and east between -180 and 180';
    }
    return undefined;
}

/** Body of a POST /search on one collection. */
export function searchBody(
    collectionId: string,
    options: {
        days?: number;
        bbox?: string;
        leastCloudy: boolean;
        now?: Date;
        limit?: number;
    },
): Record<string, unknown> {
    const body: Record<string, unknown> = {
        collections: [collectionId],
        limit: options.limit ?? 20,
        sortby: [
            options.leastCloudy
                ? { field: 'properties.eo:cloud_cover', direction: 'asc' }
                : { field: 'properties.datetime', direction: 'desc' },
        ],
    };
    if (options.days !== undefined) {
        const from = new Date(
            (options.now ?? new Date()).getTime() - options.days * 86_400_000,
        );
        body.datetime = `${from.toISOString().slice(0, 19)}Z/..`;
    }
    if (options.bbox && options.bbox.trim() !== '') {
        body.bbox = options.bbox.split(',').map((v) => Number(v.trim()));
    }
    return body;
}

/**
 * True for a host of this machine or of a private network. The view does not
 * follow a catalog's link there unless the catalog itself is there: a public
 * catalog must not make VS Code request internal addresses.
 */
export function isPrivateHost(hostname: string): boolean {
    const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host === '::1' ||
        host === '::'
    ) {
        return true;
    }
    // An IPv4 address written as IPv6: ::ffff:127.0.0.1, which URL turns into ::ffff:7f00:1
    const mapped =
        /^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(
            host,
        );
    if (mapped) {
        const [high, low] = [mapped[2], mapped[3]].map((part) =>
            parseInt(part, 16),
        );
        return isPrivateHost(
            mapped[1] ?? `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`,
        );
    }
    if (/^(fc|fd)[0-9a-f]{2}:|^fe80:/.test(host)) {
        return true;
    }
    const ip = host.split('.').map(Number);
    if (ip.length !== 4 || ip.some((n) => !Number.isInteger(n))) {
        return false;
    }
    const [a, b] = ip;
    return (
        a === 0 ||
        a === 10 ||
        a === 127 ||
        (a === 169 && b === 254) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && b === 168)
    );
}
