/**
 * The page of the advanced search of a STAC collection (editor tab opened by
 * src/remote/searchPanel.ts; docs/design/REMOTE_SEARCH.md § 3.2). The form
 * and the CQL2 text follow each other: a form change writes the text, a text
 * change is read back into the form (src/shared/cql2.ts). Bundled on its own
 * into out/webview/search.js. Catalog data (names, titles, messages) is set
 * with textContent only.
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
const BOX_SIDES = [
    ['w', 'West', -180, 180],
    ['s', 'South', -90, 90],
    ['e', 'East', -180, 180],
    ['n', 'North', -90, 90],
] as const;
const TEXT_PAUSE_MS = 300;

const vscode = acquireVsCodeApi();
let queryables: Queryables = {};
let form: SearchForm = copy(DEFAULT_FORM);
let areaProblem: string | undefined;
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
    const boxRows = BOX_SIDES.map(
        ([id, label, min, max]) => /*html*/ `
            <label class="box-row">${label}
                <input type="range" id="${id}-range" min="${min}" max="${max}" step="0.1">
                <input type="number" id="${id}" min="${min}" max="${max}" step="any">
            </label>`,
    ).join('');
    // Static markup: catalog data goes in with textContent below
    document.body.innerHTML = /*html*/ `
        <header><h1 id="title"></h1><span id="catalog" class="muted"></span></header>
        <section id="period-section"><h2>Period</h2>
            <label><input type="radio" name="period" value="last"> Last
                <input type="number" id="lastDays" min="1" step="1"> days</label>
            <label><input type="radio" name="period" value="range"> From
                <input type="date" id="from"> to <input type="date" id="to"> (UTC days, each end optional)</label>
            <label><input type="radio" name="period" value="any"> Any date</label>
        </section>
        <section id="area-section"><h2>Area</h2>
            <label><input type="radio" name="area" value="world"> Whole world</label>
            <label><input type="radio" name="area" value="box"> Box</label>
            <label><input type="radio" name="area" value="polygon"> Polygon</label>
            <div id="box">${boxRows}</div>
            <div id="polygon-box"><textarea id="polygon" rows="3" spellcheck="false"
                placeholder="Paste a GeoJSON Polygon (or Feature) or a WKT POLYGON((lon lat, ...))"></textarea></div>
            <div id="area-problem" class="problem"></div>
        </section>
        <section id="filter-section"><h2>Filters</h2>
            <div id="filters"></div>
            <button type="button" id="add-filter" class="secondary">+ Add filter</button>
            <span id="no-queryables" class="muted"></span>
        </section>
        <section id="sort-section"><h2>Sort</h2>
            <select id="sort-field"></select>
            <select id="sort-dir"><option value="desc">descending</option><option value="asc">ascending</option></select>
            <label>Page size <input type="number" id="limit" min="1" max="100" step="1"></label>
        </section>
        <section><h2>CQL2 filter</h2>
            <p class="muted">Edit freely: the form above shows what it can; the rest stays here, under Other conditions.</p>
            <textarea id="text" rows="7" spellcheck="false"></textarea>
            <div id="other"></div>
            <div id="text-problem" class="problem"></div>
        </section>
        <div class="actions">
            <button type="button" id="search">Search</button>
            <button type="button" id="copy-python" class="secondary">Copy as Python</button>
            <button type="button" id="copy-curl" class="secondary">Copy as curl</button>
            <span id="status"></span>
        </div>`;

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
        $('status').textContent = 'Searching…';
        $('status').className = '';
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
    // A slider moves its number field, and the other way round
    const side = target.id.replace(/-range$/, '');
    if (BOX_SIDES.some(([id]) => id === side)) {
        const other = target.id.endsWith('-range')
            ? $(side)
            : $(`${side}-range`);
        other.value = target.value;
    }
    if (target.name === 'area' && target.value === 'box' && !form.area) {
        form.area = { bbox: [...WORLD] };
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
        const bbox = BOX_SIDES.map(([id]) => Number($(id).value)) as Bbox;
        areaProblem = bboxProblem(bbox);
        form.area = { bbox };
    } else if (area === 'polygon') {
        const text = $<HTMLTextAreaElement>('polygon').value;
        const parsed = text.trim()
            ? parsePolygon(text)
            : { error: 'paste a polygon' };
        if ('polygon' in parsed) {
            form.area = parsed;
        } else {
            // Search waits for a valid polygon; the text keeps the last one
            areaProblem = parsed.error;
            form.area = form.area && 'polygon' in form.area ? form.area : null;
        }
    } else {
        form.area = null;
    }
    $('box').hidden = area !== 'box';
    $('polygon-box').hidden = area !== 'polygon';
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
    const bbox = area && 'bbox' in area ? area.bbox : WORLD;
    BOX_SIDES.forEach(([id], i) => {
        $(id).value = String(bbox[i]);
        $(`${id}-range`).value = String(bbox[i]);
    });
    if (area && 'polygon' in area) {
        $<HTMLTextAreaElement>('polygon').value =
            `POLYGON((${area.polygon.map(([x, y]) => `${x} ${y}`).join(', ')}))`;
    }
    $('box').hidden = !(area && 'bbox' in area);
    $('polygon-box').hidden = !(area && 'polygon' in area);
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
            value: filter.value,
            placeholder:
                filter.op === 'in' ? 'values, separated by commas' : 'value',
        });
        const remove = el('button', {
            type: 'button',
            className: 'secondary',
            textContent: '×',
            title: 'Remove this filter',
        });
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
        const remove = el('button', {
            type: 'button',
            className: 'secondary',
            textContent: '×',
            title: 'Remove this condition',
        });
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
                      className: 'muted',
                      textContent: 'Other conditions (text only):',
                  }),
              ]
            : []),
        ...rows,
    );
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
    }
    if (message.type === 'status') {
        $('status').textContent = message.text;
        $('status').className = message.error ? 'problem' : '';
        $<HTMLButtonElement>('search').disabled = areaProblem !== undefined;
    }
});

const STYLE = /*css*/ `
    body { font-family: var(--vscode-font-family); font-size: var(--vscode-font-size);
        color: var(--vscode-foreground); padding: 0 20px 20px; max-width: 900px; }
    header { display: flex; align-items: baseline; gap: 12px; }
    h1 { font-size: 1.3em; } h2 { font-size: 1em; margin: 0 0 6px; }
    section { margin: 14px 0; padding-bottom: 10px; border-bottom: 1px solid var(--vscode-panel-border); }
    section > label { display: block; margin: 4px 0; }
    .muted { color: var(--vscode-descriptionForeground); }
    .problem { color: var(--vscode-errorForeground); margin-top: 4px; }
    input, select, textarea { background: var(--vscode-input-background); color: var(--vscode-input-foreground);
        border: 1px solid var(--vscode-input-border, transparent); font-family: inherit; font-size: inherit; }
    input[type="number"] { width: 7em; } input[type="range"] { width: 260px; vertical-align: middle; }
    textarea { width: 100%; box-sizing: border-box; font-family: var(--vscode-editor-font-family); }
    .box-row { display: block; margin: 2px 0 2px 20px; } .box-row input[type="range"] { margin: 0 8px; }
    .filter-row, .other-row { display: flex; gap: 6px; align-items: center; margin: 4px 0; }
    .other-row code { font-family: var(--vscode-editor-font-family); }
    button { background: var(--vscode-button-background); color: var(--vscode-button-foreground);
        border: none; padding: 4px 12px; cursor: pointer; }
    button.secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
    button:disabled { opacity: 0.5; cursor: default; }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 12px; }
    .actions button { white-space: nowrap; }
`;

buildPage();
vscode.postMessage({ type: 'ready' });
