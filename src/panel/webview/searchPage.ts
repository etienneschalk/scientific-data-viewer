/**
 * The page of the advanced search of a STAC collection (editor tab opened by
 * src/remote/searchPanel.ts; docs/design/REMOTE_SEARCH.md § 3.2). The form
 * and the CQL2 text follow each other: a form change writes the text, a text
 * change is read back into the form (src/shared/cql2.ts). Bundled on its own
 * into out/webview/search.js. Catalog data (names, titles, messages) is set
 * with textContent only. The map (searchMap.ts) shows the area and draws one.
 */
import {
    Bbox,
    bboxProblem,
    DEFAULT_FORM,
    Filter,
    FilterOp,
    fromCql2Text,
    parsePolygon,
    Queryables,
    QueryableType,
    SearchForm,
    SearchRequest,
    toCql2Text,
    unknownProperties,
} from '../../shared/cql2';
import { ICONS } from '../../shared/icons';
import { createMap } from './searchMap';

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };

/** Messages of the extension host. */
type HostMessage =
    | {
          type: 'init';
          title: string;
          catalog: string;
          queryables: Queryables;
          form: SearchForm;
      }
    | { type: 'setForm'; form: SearchForm }
    | { type: 'status'; text: string; error?: boolean };

const OPS_BY_TYPE: Record<QueryableType, FilterOp[]> = {
    number: ['=', '<>', '<', '<=', '>', '>=', 'in'],
    string: ['=', '<>', 'like', 'in'],
    datetime: ['=', '<', '<=', '>', '>='],
    other: ['=', '<>', 'like', 'in'],
};
const WORLD: Bbox = [-180, -90, 180, 90];
/** The box fields in bbox order */
const BOX_IDS = ['w', 's', 'e', 'n'] as const;
/** Each axis of the box: a west : east (south : north) field with a two-handle slider */
const BOX_AXES = [
    {
        name: 'longitude',
        low: 'w',
        high: 'e',
        min: -180,
        max: 180,
        ends: 'west : east',
    },
    {
        name: 'latitude',
        low: 's',
        high: 'n',
        min: -90,
        max: 90,
        ends: 'south : north',
    },
] as const;
/** Degrees: slider step, and the least distance its handles keep */
const HANDLE_STEP = 0.1;
const TEXT_PAUSE_MS = 300;

const vscode = acquireVsCodeApi();
let queryables: Queryables = {};
let form: SearchForm = copy(DEFAULT_FORM);
let areaProblem: string | undefined;
// Kept while another kind of area is chosen, so coming back restores them
let lastBox: Bbox = [...WORLD];
let lastPolygon: [number, number][] | null = null;
let map: ReturnType<typeof createMap>;
let textTimer: ReturnType<typeof setTimeout> | undefined;

/** A deep copy (forms are plain JSON). */
function copy<T>(value: T): T {
    return JSON.parse(JSON.stringify(value));
}

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) =>
    document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<HTMLElementTagNameMap[K]> = {},
    children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

// ---------------------------------------------------------------- page

function buildPage(): void {
    const style = document.createElement('style');
    style.textContent = STYLE;
    document.head.append(style);
    const field = (id: string, name: string, hint: string, control: string) =>
        /*html*/ `<div class="plot-field"><label for="${id}" class="plot-field-label"><span class="plot-field-name">${name}</span><span class="plot-field-hint">${hint}</span></label>${control}</div>`;
    const choices = (name: string, label: string, options: string[][]) =>
        /*html*/ `<div class="plot-editor-tabs search-choices" role="radiogroup" aria-label="${label}">${options
            .map(
                ([value, text]) =>
                    `<label class="search-choice"><input type="radio" name="${name}" value="${value}"><span class="plot-editor-tab">${text}</span></label>`,
            )
            .join('')}</div>`;
    const heading = (title: string, code: string, button = '') =>
        /*html*/ `<div class="plot-controls-heading"><span class="plot-controls-subsection-title">${title} <code>${code}</code></span>${button}</div>`;
    const boxFields = BOX_AXES.map(({ name, low, high, min, max, ends }) => {
        const box = (id: string, label: string) =>
            `<input type="number" id="${id}" class="slice-part" min="${min}" max="${max}" step="any" aria-label="${label}">`;
        const handle = (id: string, label: string) =>
            `<input type="range" id="${id}-range" class="slice-range-handle" min="${min}" max="${max}" step="${HANDLE_STEP}" aria-label="${label}">`;
        const [lowName, highName] = ends.split(' : ');
        return /*html*/ `
            <div class="plot-field">
                <label for="${low}" class="plot-field-label"><span class="plot-field-name">${name}</span><span class="plot-field-hint">${ends}, ${min} to ${max}</span></label>
                <div class="slice-boxes" role="group" aria-label="${name}">${box(low, lowName)}<span class="slice-colon" aria-hidden="true">:</span>${box(high, highName)}</div>
                <div class="slice-range" id="${name}-range">${handle(low, lowName)}${handle(high, highName)}</div>
            </div>`;
    }).join('');
    // Static markup: catalog data goes in with textContent below
    document.body.innerHTML = /*html*/ `
        <div class="header"><div class="title" id="title"></div><div class="controls"><span id="catalog" class="timestamp"></span></div></div>
        <div class="plot-editor search-editor">
            <p class="plot-editor-hint">Set a period, an area and filters: the <strong>CQL2 filter</strong> below follows, and the form reads back what you type there. <strong>Search</strong> lists the items in the Remote Data view.</p>
            <section id="period-section" class="plot-controls-subsection">
                ${heading('Period', 'datetime')}
                <div class="dimension-slices-hint">Days in UTC; each end of a range is optional.</div>
                ${choices('period', 'Period', [
                    ['last', 'Last days'],
                    ['range', 'From, to'],
                    ['any', 'Any date'],
                ])}
                <div id="period-last" class="plot-fields">${field('lastDays', 'days', 'up to now', '<input type="number" id="lastDays" min="1" step="1">')}</div>
                <div id="period-range" class="plot-fields">${field('from', 'from', 'first day', '<input type="date" id="from">')}${field('to', 'to', 'last day, included', '<input type="date" id="to">')}</div>
            </section>
            <section id="area-section" class="plot-controls-subsection">
                ${heading('Area', 'geometry')}
                <div class="dimension-slices-hint">Draw it on the map, type the box or paste a polygon. A box is sent as a polygon.</div>
                ${choices('area', 'Area', [
                    ['world', 'Whole world'],
                    ['box', 'Box'],
                    ['polygon', 'Polygon'],
                ])}
                <div id="box" class="plot-fields plot-fields--slices">${boxFields}</div>
                <div id="polygon-box" class="plot-field"><label for="polygon" class="plot-field-label"><span class="plot-field-name">polygon</span><span class="plot-field-hint">GeoJSON Polygon or Feature, or WKT</span></label><textarea id="polygon" rows="3" spellcheck="false"
                    placeholder="Paste a GeoJSON Polygon (or Feature) or a WKT POLYGON((lon lat, ...))"></textarea></div>
                <div id="area-problem" class="problem"></div>
                <div id="map" class="map"></div>
            </section>
            <section id="filter-section" class="plot-controls-subsection">
                ${heading('Filters', 'queryables', '<button type="button" id="add-filter" class="plot-reset-button">Add filter</button>')}
                <div class="dimension-slices-hint">Properties the collection can be searched by. Every condition must hold.</div>
                <div id="filters"></div>
                <div id="no-queryables" class="dimension-slices-hint"></div>
            </section>
            <section id="sort-section" class="plot-controls-subsection">
                ${heading('Sort', 'sortby')}
                <div class="plot-fields">
                    ${field('sort-field', 'sort by', 'property', '<select id="sort-field"></select>')}
                    ${field('sort-dir', 'order', '', '<select id="sort-dir"><option value="desc">descending</option><option value="asc">ascending</option></select>')}
                    ${field('limit', 'page size', '1 to 100 items', '<input type="number" id="limit" min="1" max="100" step="1">')}
                </div>
            </section>
            <section class="plot-controls-subsection">
                ${heading('CQL2 filter', 'filter-lang=cql2-text')}
                <div class="dimension-slices-hint">Edit freely: the form above shows what it can; the rest stays here, under Other conditions.</div>
                <textarea id="text" rows="6" spellcheck="false"></textarea>
                <div id="other"></div>
                <div id="text-problem" class="problem"></div>
            </section>
            <div class="plot-editor-footer">
                <button type="button" id="search">Search</button>
                <button type="button" id="copy-python" class="plot-action-button">Copy as Python</button>
                <button type="button" id="copy-curl" class="plot-action-button">Copy as curl</button>
                <span id="status" class="plot-editor-tip"></span>
            </div>
        </div>`;

    map = createMap($('map'), {
        onBox: (bbox) => {
            form.area = { bbox };
            areaProblem = bboxProblem(bbox);
            renderArea();
            writeText();
        },
        onPolygon: (polygon) => {
            form.area = { polygon };
            areaProblem = undefined;
            renderArea();
            writeText();
        },
    });
    for (const id of [
        'period-section',
        'area-section',
        'filter-section',
        'sort-section',
    ]) {
        $(id).addEventListener('input', onFormInput);
        $(id).addEventListener('change', onFormInput);
    }
    $('text').addEventListener('input', () => {
        clearTimeout(textTimer);
        textTimer = setTimeout(readText, TEXT_PAUSE_MS);
    });
    $('text').addEventListener('change', readText);
    $('add-filter').addEventListener('click', () => {
        const property = filterProperties()[0];
        form.filters.push({ property, op: opsOf(property)[0], value: '' });
        renderFilters();
    });
    $('search').addEventListener('click', () => {
        setStatus('Searching…');
        $<HTMLButtonElement>('search').disabled = true;
        vscode.postMessage({ type: 'search', request: request(), form });
    });
    $('copy-python').addEventListener('click', () =>
        vscode.postMessage({
            type: 'copy',
            format: 'python',
            request: request(),
        }),
    );
    $('copy-curl').addEventListener('click', () =>
        vscode.postMessage({
            type: 'copy',
            format: 'curl',
            request: request(),
        }),
    );
}

function request(): SearchRequest {
    return {
        filterText: $<HTMLTextAreaElement>('text').value,
        sortby: form.sortby,
        limit: form.limit,
    };
}

// ---------------------------------------------------------------- form -> text

function onFormInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    if (target.classList.contains('slice-range-handle')) {
        moveHandle(target);
    }
    // Another kind of area: the last box or polygon comes back
    if (target.name === 'area' && target.value === 'box') {
        form.area = { bbox: [...lastBox] };
        renderArea();
    } else if (
        target.name === 'area' &&
        target.value === 'polygon' &&
        lastPolygon
    ) {
        form.area = { polygon: lastPolygon };
        renderArea();
    }
    readForm();
    writeText();
}

function readForm(): void {
    const period = checkedValue('period');
    form.period =
        period === 'last'
            ? {
                  lastDays: Math.max(
                      1,
                      Math.round(Number($('lastDays').value) || 1),
                  ),
              }
            : period === 'range'
              ? {
                    from: $('from').value || undefined,
                    to: $('to').value || undefined,
                }
              : null;
    areaProblem = undefined;
    const area = checkedValue('area');
    if (area === 'box') {
        const bbox = BOX_IDS.map((id) => Number($(id).value)) as Bbox;
        areaProblem = bboxProblem(bbox);
        form.area = { bbox };
        lastBox = bbox;
    } else if (area === 'polygon') {
        const text = $<HTMLTextAreaElement>('polygon').value;
        const parsed = text.trim()
            ? parsePolygon(text)
            : { error: 'paste a polygon, or draw it on the map' };
        if ('polygon' in parsed) {
            form.area = parsed;
            lastPolygon = parsed.polygon;
        } else {
            // Search waits for a valid polygon; the text keeps the last one
            areaProblem = parsed.error;
            form.area = lastPolygon ? { polygon: lastPolygon } : null;
        }
    } else {
        form.area = null;
    }
    showChosen();
    form.filters = [...$('filters').querySelectorAll('.filter-row')].map(
        (row) => {
            const [property, op, value] =
                row.querySelectorAll<HTMLInputElement>('select, input');
            return {
                property: property.value,
                op: op.value as FilterOp,
                value: value.value,
            };
        },
    );
    form.sortby = {
        field: $<HTMLSelectElement>('sort-field').value || 'datetime',
        direction:
            $<HTMLSelectElement>('sort-dir').value === 'asc' ? 'asc' : 'desc',
    };
    form.limit = Math.min(
        100,
        Math.max(1, Math.round(Number($('limit').value) || 20)),
    );
}

function writeText(): void {
    $<HTMLTextAreaElement>('text').value = toCql2Text(form, queryables);
    map.show(form.area);
    check();
}

// ---------------------------------------------------------------- text -> form

function readText(): void {
    clearTimeout(textTimer);
    const result = fromCql2Text(
        $<HTMLTextAreaElement>('text').value,
        queryables,
        form,
    );
    if (result.ok) {
        const { period, area, filters, other } = result;
        form = { ...form, period, area, filters, other };
        areaProblem = undefined;
        renderForm();
    }
    check(result.ok ? undefined : result.error);
}

// ---------------------------------------------------------------- rendering

function renderForm(): void {
    const period = form.period;
    setChecked(
        'period',
        period === null ? 'any' : 'lastDays' in period ? 'last' : 'range',
    );
    $('lastDays').value = String(
        period && 'lastDays' in period ? period.lastDays : 30,
    );
    $('from').value =
        period && !('lastDays' in period) ? (period.from ?? '') : '';
    $('to').value = period && !('lastDays' in period) ? (period.to ?? '') : '';
    renderArea();
    renderFilters();
    $<HTMLSelectElement>('sort-field').value = form.sortby.field;
    $<HTMLSelectElement>('sort-dir').value = form.sortby.direction;
    $('limit').value = String(form.limit);
    renderOther();
}

function renderArea(): void {
    const area = form.area;
    setChecked(
        'area',
        area === null ? 'world' : 'bbox' in area ? 'box' : 'polygon',
    );
    if (area && 'bbox' in area) {
        lastBox = area.bbox;
    } else if (area) {
        lastPolygon = area.polygon;
    }
    BOX_IDS.forEach((id, i) => {
        $(id).value = String(lastBox[i]);
    });
    if (area && 'polygon' in area) {
        $<HTMLTextAreaElement>('polygon').value =
            `POLYGON((${area.polygon.map(([x, y]) => `${x} ${y}`).join(', ')}))`;
    }
    showChosen();
    map.show(area);
}

/** The fields of the period and area kinds chosen; the sliders follow the box fields. */
function showChosen(): void {
    const period = checkedValue('period');
    const area = checkedValue('area');
    $('period-last').hidden = period !== 'last';
    $('period-range').hidden = period !== 'range';
    $('box').hidden = area !== 'box';
    $('polygon-box').hidden = area !== 'polygon';
    for (const { name, low, high, min, max } of BOX_AXES) {
        const [from, to] = [low, high].map((id) => {
            $(`${id}-range`).value = $(id).value;
            return (clamp(Number($(id).value), min, max) - min) / (max - min);
        });
        const range = $(`${name}-range`);
        range.style.setProperty('--slice-from', String(Math.min(from, to)));
        range.style.setProperty('--slice-to', String(Math.max(from, to)));
    }
}

/** A slider handle sets its box field; it stops short of the other handle. */
function moveHandle(handle: HTMLInputElement): void {
    const id = handle.id.replace(/-range$/, '');
    const axis = BOX_AXES.find(({ low, high }) => id === low || id === high);
    if (!axis) {
        return;
    }
    const value = Number(handle.value);
    const kept =
        id === axis.low
            ? Math.min(value, Number($(axis.high).value) - HANDLE_STEP)
            : Math.max(value, Number($(axis.low).value) + HANDLE_STEP);
    $(id).value = String(Math.round(kept * 10) / 10);
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
}

function filterProperties(): string[] {
    return Object.keys(queryables).filter(
        (name) => name !== 'datetime' && name !== 'geometry',
    );
}

function opsOf(property: string): FilterOp[] {
    return OPS_BY_TYPE[queryables[property] ?? 'other'];
}

function renderFilters(): void {
    const names = filterProperties();
    const rows = form.filters.map((filter: Filter, index) => {
        const property = el(
            'select',
            { title: 'Property (from the queryables of the collection)' },
            names.map((name) =>
                el('option', { value: name, textContent: name }),
            ),
        );
        property.value = filter.property;
        const op = el(
            'select',
            { title: 'Operator' },
            opsOf(filter.property).map((o) =>
                el('option', { value: o, textContent: o }),
            ),
        );
        op.value = filter.op;
        const value = el('input', {
            type: 'text',
            value: filter.value,
            placeholder:
                filter.op === 'in' ? 'values, separated by commas' : 'value',
        });
        const remove = removeButton('Remove this filter');
        remove.addEventListener('click', () => {
            form.filters.splice(index, 1);
            renderFilters();
            writeText();
        });
        // A new property offers its own operators
        property.addEventListener('change', () => {
            form.filters[index] = {
                ...filter,
                property: property.value,
                op: opsOf(property.value)[0],
            };
            renderFilters();
        });
        return el('div', { className: 'filter-row' }, [
            property,
            op,
            value,
            remove,
        ]);
    });
    $('filters').replaceChildren(...rows);
    $<HTMLButtonElement>('add-filter').disabled = names.length === 0;
    $('no-queryables').textContent =
        names.length === 0
            ? 'This collection lists no queryables: write conditions in the CQL2 filter below.'
            : '';
}

function renderOther(): void {
    const rows = form.other.map((term, index) => {
        const remove = removeButton('Remove this condition');
        remove.addEventListener('click', () => {
            form.other.splice(index, 1);
            renderOther();
            writeText();
        });
        return el('div', { className: 'other-row' }, [
            el('code', { textContent: term }),
            remove,
        ]);
    });
    $('other').replaceChildren(
        ...(rows.length
            ? [
                  el('div', {
                      className: 'plot-field-hint',
                      textContent: 'Other conditions (text only)',
                  }),
              ]
            : []),
        ...rows,
    );
}

function removeButton(title: string): HTMLButtonElement {
    const button = el('button', {
        type: 'button',
        className: 'plot-editor-close',
        title,
        innerHTML: ICONS.close,
    });
    button.setAttribute('aria-label', title);
    return button;
}

function setStatus(text: string, error = false): void {
    $('status').textContent = text;
    $('status').classList.toggle('problem', error);
}

function renderSortFields(): void {
    const fields = [
        'datetime',
        ...Object.entries(queryables)
            .filter(([name, type]) => name !== 'datetime' && type !== 'other')
            .map(([name]) => name),
    ];
    if (!fields.includes('id')) {
        fields.push('id');
    }
    $('sort-field').replaceChildren(
        ...fields.map((name) =>
            el('option', { value: name, textContent: name }),
        ),
    );
}

/** Problems under the area and the text; Search waits for a valid area. */
function check(textError?: string): void {
    $('area-problem').textContent = areaProblem ?? '';
    const text = $<HTMLTextAreaElement>('text').value;
    const unknown = unknownProperties(text, queryables);
    $('text-problem').textContent = textError
        ? `The text cannot be read (${textError}): the form keeps its last state. Search sends the text as it is.`
        : unknown.length
          ? `Not a queryable of this collection: ${unknown.join(', ')}. The catalog would return no item.`
          : '';
    $<HTMLButtonElement>('search').disabled = areaProblem !== undefined;
}

function checkedValue(name: string): string | undefined {
    return document.querySelector<HTMLInputElement>(
        `input[name="${name}"]:checked`,
    )?.value;
}

function setChecked(name: string, value: string): void {
    const radio = document.querySelector<HTMLInputElement>(
        `input[name="${name}"][value="${value}"]`,
    );
    if (radio) {
        radio.checked = true;
    }
}

// ---------------------------------------------------------------- host

window.addEventListener('message', (event: MessageEvent<HostMessage>) => {
    const message = event.data;
    if (message.type === 'init') {
        $('title').textContent = message.title;
        $('catalog').textContent = message.catalog;
        queryables = message.queryables;
        renderSortFields();
    }
    if (message.type === 'init' || message.type === 'setForm') {
        form = copy(message.form);
        renderForm();
        writeText();
        map.fit();
    }
    if (message.type === 'status') {
        setStatus(message.text, message.error);
        $<HTMLButtonElement>('search').disabled = areaProblem !== undefined;
    }
});

// The viewer's stylesheet (styles.css) gives the look; this adds the parts of this page only
const STYLE = /*css*/ `
    [hidden] { display: none !important; }
    .search-editor { margin-top: 12px; }
    .search-choices { margin: 2px 0 12px; border-bottom: 1px solid var(--sdv-border); }
    .search-choice { position: relative; display: flex; }
    .search-choice > input { position: absolute; opacity: 0; pointer-events: none; }
    .search-choice > .plot-editor-tab { display: inline-flex; cursor: pointer; }
    .search-choice > input:checked + .plot-editor-tab { color: var(--vscode-foreground);
        border-bottom-color: var(--vscode-panelTitle-activeBorder, var(--vscode-focusBorder)); }
    .search-choice > input:focus-visible + .plot-editor-tab { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
    #polygon-box, #text { margin-top: 4px; }
    textarea { display: block; width: 100%; font-family: var(--sdv-mono); font-size: 12px; resize: vertical; }
    .problem { margin-top: 6px; font-size: 12px; color: var(--vscode-errorForeground); }
    .problem:empty { display: none; }
    .plot-editor-tip.problem { margin-top: 0; }
    .filter-row { display: grid; grid-template-columns: minmax(120px, 2fr) minmax(64px, 1fr) minmax(120px, 3fr) 26px;
        gap: 8px; align-items: center; margin-bottom: 8px; }
    .filter-row > select, .filter-row > input { width: 100%; min-width: 0; }
    #other { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
    #other:empty { display: none; }
    #other > .plot-field-hint { flex-basis: 100%; }
    .other-row { display: inline-flex; align-items: center; gap: 2px; padding-left: 8px;
        border: 1px solid var(--sdv-border); border-radius: var(--sdv-radius-sm); }
    .other-row code { font-size: 12px; }
    .other-row .plot-editor-close { width: 22px; height: 22px; }
    .map { margin-top: 12px; }
    .map-tools { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-bottom: 6px; }
    .map-tools .settings-chip[aria-pressed="true"] { border-color: var(--vscode-focusBorder); background-color: var(--sdv-highlight); }
    .map-spacer { flex: 1; }
    .map-cursor { margin-right: 8px; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--vscode-descriptionForeground); }
    .map-svg { display: block; width: 100%; aspect-ratio: 2 / 1; border: 1px solid var(--sdv-border);
        border-radius: var(--sdv-radius); cursor: grab; touch-action: none; }
    .map-svg[data-tool="box"], .map-svg[data-tool="polygon"] { cursor: crosshair; }
    .map-svg:focus { outline: 1px solid var(--vscode-focusBorder); outline-offset: -1px; }
    .map-sea { fill: var(--sdv-surface); }
    .map-graticule { fill: none; stroke: var(--sdv-border); stroke-width: 1px; vector-effect: non-scaling-stroke; }
    .map-coast { fill: none; stroke: var(--vscode-descriptionForeground); stroke-width: 1px; vector-effect: non-scaling-stroke; }
    .map-area { fill: var(--vscode-focusBorder); fill-opacity: 0.2; stroke: var(--vscode-focusBorder);
        stroke-width: 2px; vector-effect: non-scaling-stroke; }
    .map-draft { fill: none; stroke: var(--vscode-focusBorder); stroke-width: 1.5px; stroke-dasharray: 4 3;
        vector-effect: non-scaling-stroke; }
`;

buildPage();
vscode.postMessage({ type: 'ready' });
