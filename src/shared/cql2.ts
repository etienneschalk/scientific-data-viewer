/**
 * The advanced search of the Remote Data view (docs/design/REMOTE_SEARCH.md
 * § 3.2, § 4): the form, the CQL2 text it writes, and the text read back
 * into the form. Pure module (no DOM, no vscode): used by the search page
 * (webview) and by the extension host (request, Copy as Python / curl).
 *
 * The form writes only shapes the EOPF API answers correctly: it returns no
 * item, without an error, for `BBOX(...)` and for `BETWEEN` (measured on
 * 2026-12-15), so a box is written as a polygon and a range as two rows.
 */

export type QueryableType = 'number' | 'string' | 'datetime' | 'other';
/** Property name -> type, from the collection's `queryables`. */
export type Queryables = Record<string, QueryableType>;

export const FILTER_OPS = [
    '=',
    '<>',
    '<',
    '<=',
    '>',
    '>=',
    'like',
    'in',
] as const;
export type FilterOp = (typeof FILTER_OPS)[number];

/** One filter row; `value` as typed (`in`: values separated by commas). */
export interface Filter {
    property: string;
    op: FilterOp;
    value: string;
}

/** Days are UTC dates `YYYY-MM-DD`; `to` is included. */
export type Period =
    { lastDays: number } | { from?: string; to?: string } | null;
export type Bbox = [number, number, number, number];
export type Area = { bbox: Bbox } | { polygon: [number, number][] } | null;
export type SortBy = { field: string; direction: 'asc' | 'desc' };

export interface SearchForm {
    period: Period;
    area: Area;
    filters: Filter[];
    /** Top-level AND terms of the text the form has no field for, as typed */
    other: string[];
    sortby: SortBy;
    limit: number;
}

/** What a search sends: the filter text as shown, the sort and the page size. */
export interface SearchRequest {
    filterText: string;
    sortby: SortBy;
    limit: number;
}

export const DEFAULT_FORM: SearchForm = {
    period: { lastDays: 30 },
    area: null,
    filters: [],
    other: [],
    sortby: { field: 'datetime', direction: 'desc' },
    limit: 20,
};

/** The properties a period and an area are written on. */
const DATETIME = 'datetime';
const GEOMETRY = 'geometry';

// ---------------------------------------------------------------- writing

/** The CQL2 text of the form: one term per line, joined by AND. */
export function toCql2Text(
    form: SearchForm,
    queryables: Queryables,
    now: Date = new Date(),
): string {
    return [
        ...periodTerms(form.period, now),
        ...areaTerms(form.area),
        ...form.filters
            .filter((f) => f.property && f.value.trim() !== '')
            .map((f) => filterTerm(f, queryables[f.property] ?? 'string')),
        ...form.other,
    ].join('\nAND ');
}

function periodTerms(period: Period, now: Date): string[] {
    if (period === null) {
        return [];
    }
    if ('lastDays' in period) {
        return [timestampTerm('>=', addDays(day(now), -period.lastDays))];
    }
    return [
        ...(period.from ? [timestampTerm('>=', period.from)] : []),
        ...(period.to ? [timestampTerm('<', addDays(period.to, 1))] : []),
    ];
}

function timestampTerm(op: '>=' | '<', date: string): string {
    return `${DATETIME} ${op} TIMESTAMP('${date}T00:00:00Z')`;
}

function areaTerms(area: Area): string[] {
    if (area === null) {
        return [];
    }
    const ring = 'bbox' in area ? bboxRing(area.bbox) : area.polygon;
    const points = ring.map(([lon, lat]) => `${lon} ${lat}`).join(', ');
    return [`S_INTERSECTS(${GEOMETRY}, POLYGON((${points})))`];
}

/** The closed ring of a box, counter-clockwise from its south-west corner. */
export function bboxRing([w, s, e, n]: Bbox): [number, number][] {
    return [
        [w, s],
        [e, s],
        [e, n],
        [w, n],
        [w, s],
    ];
}

function filterTerm(filter: Filter, type: QueryableType): string {
    const name = propertyName(filter.property);
    const value = filter.value.trim();
    switch (filter.op) {
        case 'like':
            return `${name} LIKE ${quote(/[%_]/.test(value) ? value : `%${value}%`)}`;
        case 'in':
            return `${name} IN (${value
                .split(',')
                .map((v) => literal(v.trim(), type))
                .join(', ')})`;
        default:
            return `${name} ${filter.op} ${literal(value, type)}`;
    }
}

function literal(value: string, type: QueryableType): string {
    if (type === 'number' && isNumber(value)) {
        return value;
    }
    return type === 'datetime' ? `TIMESTAMP(${quote(value)})` : quote(value);
}

function propertyName(name: string): string {
    return /^[A-Za-z_][\w:.]*$/.test(name)
        ? name
        : `"${name.replace(/"/g, '""')}"`;
}

function quote(text: string): string {
    return `'${text.replace(/'/g, "''")}'`;
}

function isNumber(text: string): boolean {
    return /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(text);
}

function day(date: Date): string {
    return date.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return day(d);
}

// ---------------------------------------------------------------- reading

type Token =
    | { t: 'str'; v: string; start: number; end: number }
    | { t: 'num'; v: string; start: number; end: number }
    | { t: 'name'; v: string; start: number; end: number }
    | { t: 'punct'; v: string; start: number; end: number };

const KEYWORDS = new Set([
    'AND',
    'OR',
    'NOT',
    'LIKE',
    'IN',
    'BETWEEN',
    'IS',
    'NULL',
    'TRUE',
    'FALSE',
]);

/** Tokens of a CQL2 text, or the reason it cannot be read. */
function tokenize(text: string): Token[] | string {
    const tokens: Token[] = [];
    let i = 0;
    while (i < text.length) {
        const c = text[i];
        if (/\s/.test(c)) {
            i += 1;
            continue;
        }
        const start = i;
        if (c === "'" || c === '"') {
            let value = '';
            i += 1;
            for (;;) {
                if (i >= text.length) {
                    return c === "'"
                        ? 'a quote is not closed'
                        : 'a quoted name is not closed';
                }
                if (text[i] === c && text[i + 1] === c) {
                    value += c;
                    i += 2;
                } else if (text[i] === c) {
                    i += 1;
                    break;
                } else {
                    value += text[i];
                    i += 1;
                }
            }
            tokens.push({
                t: c === "'" ? 'str' : 'name',
                v: value,
                start,
                end: i,
            });
            continue;
        }
        const previous = tokens[tokens.length - 1];
        const signed =
            c === '-' &&
            /\d/.test(text[i + 1] ?? '') &&
            (previous === undefined ||
                (previous.t === 'punct' && previous.v !== ')'));
        if (/\d/.test(c) || signed) {
            const m = /^-?\d+(\.\d+)?([eE][-+]?\d+)?/.exec(text.slice(i));
            i += m ? m[0].length : 1;
            tokens.push({ t: 'num', v: text.slice(start, i), start, end: i });
            continue;
        }
        if (/[A-Za-z_]/.test(c)) {
            const m = /^[A-Za-z_][\w:.]*/.exec(text.slice(i));
            i += m ? m[0].length : 1;
            tokens.push({ t: 'name', v: text.slice(start, i), start, end: i });
            continue;
        }
        const op = /^(<>|<=|>=|[<>=(),*/+-])/.exec(text.slice(i));
        if (!op) {
            return `"${c}" is not part of CQL2`;
        }
        i += op[0].length;
        tokens.push({ t: 'punct', v: op[0], start, end: i });
    }
    let depth = 0;
    for (const token of tokens) {
        depth += token.v === '(' && token.t === 'punct' ? 1 : 0;
        depth -= token.v === ')' && token.t === 'punct' ? 1 : 0;
        if (depth < 0) {
            return 'a closing bracket has no opening one';
        }
    }
    return depth === 0 ? tokens : 'a bracket is not closed';
}

const isWord = (token: Token | undefined, word: string) =>
    token?.t === 'name' && token.v.toUpperCase() === word;
const isPunct = (token: Token | undefined, value: string) =>
    token?.t === 'punct' && token.v === value;

/** Top-level AND terms; the AND of `BETWEEN a AND b` does not split. */
function splitAnd(tokens: Token[]): Token[][] {
    const terms: Token[][] = [[]];
    let depth = 0;
    let between = false;
    for (const token of tokens) {
        depth += isPunct(token, '(') ? 1 : isPunct(token, ')') ? -1 : 0;
        if (depth === 0 && isWord(token, 'BETWEEN')) {
            between = true;
        }
        if (depth === 0 && isWord(token, 'AND')) {
            if (between) {
                between = false;
            } else {
                terms.push([]);
                continue;
            }
        }
        terms[terms.length - 1].push(token);
    }
    return terms.filter((term) => term.length > 0);
}

export type ReadResult =
    | {
          ok: true;
          period: Period;
          area: Area;
          filters: Filter[];
          other: string[];
      }
    | { ok: false; error: string };

/**
 * The form fields of a CQL2 text: each top-level AND term of a shape the form
 * writes fills its field, the others are kept in `other` as typed. A field
 * found twice keeps the first term; the second goes to `other`. With
 * `current`, a period or area that writes the same text is kept as it is
 * (`last 30 days` stays relative while the user edits another term).
 */
export function fromCql2Text(
    text: string,
    queryables: Queryables,
    current?: SearchForm,
    now: Date = new Date(),
): ReadResult {
    const tokens = tokenize(text);
    if (typeof tokens === 'string') {
        return { ok: false, error: tokens };
    }
    let from: string | undefined;
    let to: string | undefined;
    let area: Area = null;
    const filters: Filter[] = [];
    const other: string[] = [];
    for (const term of splitAnd(tokens)) {
        const raw = text.slice(term[0].start, term[term.length - 1].end);
        const bound = readTimestamp(term);
        if (bound?.op === '>=' && from === undefined) {
            from = bound.date;
            continue;
        }
        if (bound?.op === '<' && to === undefined) {
            to = addDays(bound.date, -1);
            continue;
        }
        const polygon: [number, number][] | undefined =
            area === null ? readPolygon(term) : undefined;
        if (polygon) {
            area = asBbox(polygon) ?? { polygon };
            continue;
        }
        const filter = readFilter(term, queryables);
        if (filter) {
            filters.push(filter);
            continue;
        }
        other.push(raw);
    }
    let period: Period =
        from === undefined && to === undefined
            ? null
            : { ...(from && { from }), ...(to && { to }) };
    if (
        current &&
        periodTerms(current.period, now).join() ===
            periodTerms(period, now).join()
    ) {
        period = current.period;
    }
    if (current && areaTerms(current.area).join() === areaTerms(area).join()) {
        area = current.area;
    }
    return { ok: true, period, area, filters, other };
}

/** `datetime >= TIMESTAMP('YYYY-MM-DDT00:00:00Z')` or `<`: the form's period ends. */
function readTimestamp(
    term: Token[],
): { op: '>=' | '<'; date: string } | undefined {
    const [name, op, fn, open, str, close] = term;
    if (
        term.length !== 6 ||
        name.t !== 'name' ||
        name.v !== DATETIME ||
        !(isPunct(op, '>=') || isPunct(op, '<')) ||
        !isWord(fn, 'TIMESTAMP') ||
        !isPunct(open, '(') ||
        str.t !== 'str' ||
        !isPunct(close, ')')
    ) {
        return undefined;
    }
    const m = /^(\d{4}-\d{2}-\d{2})T00:00:00Z$/.exec(str.v);
    return m ? { op: op.v as '>=' | '<', date: m[1] } : undefined;
}

/** `S_INTERSECTS(geometry, POLYGON((lon lat, ...)))`: the form's area. */
function readPolygon(term: Token[]): [number, number][] | undefined {
    const head = ['S_INTERSECTS', '(', GEOMETRY, ',', 'POLYGON', '(', '('];
    const tail = [')', ')', ')'];
    if (
        term.length < head.length + tail.length ||
        !head.every((v, i) => term[i].v.toUpperCase() === v.toUpperCase()) ||
        !tail.every((v, i) => isPunct(term[term.length - 3 + i], v))
    ) {
        return undefined;
    }
    const inner = term.slice(head.length, term.length - tail.length);
    const points: [number, number][] = [];
    for (let i = 0; i < inner.length; i += 3) {
        const [lon, lat, comma] = inner.slice(i, i + 3);
        if (
            lon?.t !== 'num' ||
            lat?.t !== 'num' ||
            (comma !== undefined && !isPunct(comma, ','))
        ) {
            return undefined;
        }
        points.push([Number(lon.v), Number(lat.v)]);
    }
    return ringProblem(points) ? undefined : points;
}

/** The box a polygon is, when it is the ring `bboxRing` writes. */
function asBbox(points: [number, number][]): Area {
    if (points.length !== 5) {
        return null;
    }
    const [[w, s], , [e, n]] = [points[0], points[1], points[2]];
    const ring = bboxRing([w, s, e, n]);
    return ring.every(([x, y], i) => x === points[i][0] && y === points[i][1])
        ? { bbox: [w, s, e, n] }
        : null;
}

/** `<queryable> <op> <literal>`, `LIKE '<text>'` or `IN (...)`: a filter row. */
function readFilter(term: Token[], queryables: Queryables): Filter | undefined {
    const [name, op] = term;
    if (
        name?.t !== 'name' ||
        !(name.v in queryables) ||
        name.v === DATETIME ||
        name.v === GEOMETRY
    ) {
        return undefined;
    }
    const property = name.v;
    if (isWord(op, 'LIKE') && term.length === 3 && term[2].t === 'str') {
        const m = /^%([^%_]*)%$/.exec(term[2].v);
        return { property, op: 'like', value: m ? m[1] : term[2].v };
    }
    if (
        isWord(op, 'IN') &&
        isPunct(term[2], '(') &&
        isPunct(term[term.length - 1], ')')
    ) {
        const values = readList(term.slice(3, -1));
        return values
            ? { property, op: 'in', value: values.join(', ') }
            : undefined;
    }
    const value = readLiteral(term.slice(2));
    return op?.t === 'punct' &&
        (FILTER_OPS as readonly string[]).includes(op.v) &&
        value !== undefined
        ? { property, op: op.v as FilterOp, value }
        : undefined;
}

function readList(tokens: Token[]): string[] | undefined {
    const values: string[] = [];
    for (let i = 0; i < tokens.length; i += 2) {
        const value = readLiteral([tokens[i]]);
        if (
            value === undefined ||
            (i + 1 < tokens.length && !isPunct(tokens[i + 1], ','))
        ) {
            return undefined;
        }
        values.push(value);
    }
    return values.length > 0 ? values : undefined;
}

function readLiteral(tokens: Token[]): string | undefined {
    if (
        tokens.length === 1 &&
        (tokens[0].t === 'num' || tokens[0].t === 'str')
    ) {
        return tokens[0].v;
    }
    const [fn, open, str, close] = tokens;
    return tokens.length === 4 &&
        isWord(fn, 'TIMESTAMP') &&
        isPunct(open, '(') &&
        str.t === 'str' &&
        isPunct(close, ')')
        ? str.v
        : undefined;
}

/**
 * Names in the text that are not queryables (functions and keywords
 * excepted): the catalog returns no item for them, without an error.
 * Nothing without queryables, or when the text cannot be read.
 */
export function unknownProperties(
    text: string,
    queryables: Queryables,
): string[] {
    const tokens = tokenize(text);
    if (typeof tokens === 'string' || Object.keys(queryables).length === 0) {
        return [];
    }
    const unknown = tokens.filter(
        (token, i) =>
            token.t === 'name' &&
            !KEYWORDS.has(token.v.toUpperCase()) &&
            !isPunct(tokens[i + 1], '(') &&
            !(token.v in queryables),
    );
    return [...new Set(unknown.map((token) => token.v))];
}

// ---------------------------------------------------------------- areas

/** Why a box cannot be searched, or undefined. */
export function bboxProblem([w, s, e, n]: Bbox): string | undefined {
    if (![w, s, e, n].every(Number.isFinite)) {
        return 'the box needs four numbers';
    }
    if (w < -180 || e > 180 || s < -90 || n > 90) {
        return 'longitudes go from -180 to 180, latitudes from -90 to 90';
    }
    if (s >= n) {
        return 'south must be below north';
    }
    return w >= e
        ? 'west must be left of east (a box across the 180th meridian: draw it as a polygon, or search each side)'
        : undefined;
}

function ringProblem(points: [number, number][]): string | undefined {
    if (points.length < 4) {
        return 'a polygon needs at least 3 corners, then its first point again';
    }
    if (
        points.some(
            ([lon, lat]) => !(Math.abs(lon) <= 180 && Math.abs(lat) <= 90),
        )
    ) {
        return 'longitudes go from -180 to 180, latitudes from -90 to 90';
    }
    const [first, last] = [points[0], points[points.length - 1]];
    return first[0] === last[0] && first[1] === last[1]
        ? undefined
        : 'the ring must end at its first point';
}

/**
 * The polygon of a pasted GeoJSON (Polygon, Feature, first feature of a
 * FeatureCollection) or WKT `POLYGON((...))`; an open ring is closed.
 */
export function parsePolygon(
    text: string,
): { polygon: [number, number][] } | { error: string } {
    const trimmed = text.trim();
    let points: [number, number][] | undefined;
    if (trimmed.startsWith('{')) {
        let geometry: { type?: string; coordinates?: unknown } | undefined;
        try {
            const json = JSON.parse(trimmed);
            geometry =
                json.type === 'FeatureCollection'
                    ? json.features?.[0]?.geometry
                    : json.type === 'Feature'
                      ? json.geometry
                      : json;
        } catch {
            return { error: 'not valid JSON' };
        }
        if (geometry?.type !== 'Polygon') {
            return {
                error: `a GeoJSON Polygon is needed, not ${geometry?.type ?? 'nothing'}`,
            };
        }
        const ring = (geometry.coordinates as unknown[][] | undefined)?.[0];
        points = Array.isArray(ring)
            ? ring.map((p) => [
                  Number((p as number[])[0]),
                  Number((p as number[])[1]),
              ])
            : undefined;
    } else {
        const m = /^POLYGON\s*\(\(([^()]*)\)\)$/i.exec(trimmed);
        points = m?.[1].split(',').map((pair) => {
            const [lon, lat] = pair.trim().split(/\s+/).map(Number);
            return [lon, lat] as [number, number];
        });
    }
    if (!points) {
        return {
            error: 'paste a GeoJSON Polygon or a WKT POLYGON((lon lat, ...))',
        };
    }
    const [first, last] = [points[0], points[points.length - 1]];
    if (first && (first[0] !== last[0] || first[1] !== last[1])) {
        points = [...points, first];
    }
    const problem = ringProblem(points);
    return problem ? { error: problem } : { polygon: points };
}

// ---------------------------------------------------------------- requests

/** The `sortby` of a GET search: `-properties.eo:cloud_cover`. */
export function sortbyParam(sortby: SortBy): string {
    const field = sortby.field === 'id' ? 'id' : `properties.${sortby.field}`;
    return `${sortby.direction === 'desc' ? '-' : '+'}${field}`;
}

/**
 * The filter as sent, on one line: EOPF's parser refuses a line break
 * (HTTP 500 "No terminal matches '\n'", 2026-12-15).
 */
function sentFilter(request: SearchRequest): string {
    return request.filterText.trim().replace(/\s*\n\s*/g, ' ');
}

/** The GET search URL (STAC filter extension: CQL2 text goes by GET). */
export function searchUrl(
    searchHref: string,
    collection: string,
    request: SearchRequest,
): string {
    const url = new URL(searchHref);
    url.searchParams.set('collections', collection);
    url.searchParams.set('limit', String(request.limit));
    const filter = sentFilter(request);
    if (filter !== '') {
        url.searchParams.set('filter-lang', 'cql2-text');
        url.searchParams.set('filter', filter);
    }
    url.searchParams.set('sortby', sortbyParam(request.sortby));
    return url.toString();
}

/**
 * The same search with pystac-client, for a notebook. By GET, like the
 * extension: EOPF finds nothing for CQL2 text in a POST body.
 */
export function pythonSnippet(
    catalogUrl: string,
    collection: string,
    request: SearchRequest,
): string {
    const filter = sentFilter(request);
    return [
        'from pystac_client import Client',
        '',
        `items = Client.open(${JSON.stringify(catalogUrl)}).search(`,
        `    collections=[${JSON.stringify(collection)}],`,
        ...(filter
            ? [
                  `    filter=${JSON.stringify(filter)},`,
                  '    filter_lang="cql2-text",',
              ]
            : []),
        `    sortby=${JSON.stringify(sortbyParam(request.sortby))},`,
        `    max_items=${request.limit},`,
        '    method="GET",',
        ').item_collection()',
        '',
    ].join('\n');
}

/** The same search for a terminal. */
export function curlCommand(url: string): string {
    return `curl '${url.replace(/'/g, "'\\''")}'\n`;
}
