import { FlagsInfo, isSafeFlagColor } from '../../../shared/flags';
import { ICONS } from '../../../shared/icons';
import { joinId } from '../../../shared/ids';
import { dataVariablePath, variableScope } from '../plotSettings';
import { attributeValueStrings, escapeHtml, formatFileSize } from '../util';

/** A coordinate or data variable as sent by the Python backend. */
export interface VariableInfo {
    name: string;
    dtype?: string;
    shape?: number[];
    dimensions?: string[];
    size_bytes?: number;
    attributes?: Record<string, unknown>;
    encoding?: Record<string, unknown>;
    display_value?: string;
    /** CF flags; null or absent without flag attributes */
    flags?: FlagsInfo | null;
}

const FLAG_KIND_TEXT: Record<FlagsInfo['kind'], string> = {
    values: 'flag_values: one code per meaning',
    masks: 'flag_masks: one bit field per meaning, several can be set',
    mixed: 'flag_masks + flag_values: bit fields holding a flag or a state',
};

/**
 * Content of the Flags section: one row per meaning (value and / or mask
 * with its bits, swatch of `flag_colors`), then why the flags cannot be
 * used for plots, and notes.
 */
export function renderFlags(flags: FlagsInfo): string {
    const hasValues = flags.kind !== 'masks';
    const hasMasks = flags.kind !== 'values';
    const hasColors = flags.flags.some((f) => isSafeFlagColor(f.color));
    const head = [
        hasMasks ? '<th>mask</th><th>bits</th>' : '',
        hasValues ? '<th>value</th>' : '',
        '<th>meaning</th>',
    ].join('');
    const rows = flags.flags
        .map((flag) => {
            const swatch =
                hasColors && isSafeFlagColor(flag.color)
                    ? `<span class="flag-swatch" style="background-color: ${flag.color}" title="${escapeHtml(flag.color)}"></span>`
                    : '';
            const cells = [
                hasMasks
                    ? `<td><code>${escapeHtml(flag.mask ?? '')}</code></td><td class="muted-text">${escapeHtml(flag.bits ?? '')}</td>`
                    : '',
                hasValues
                    ? `<td><code>${escapeHtml(flag.value ?? '')}</code></td>`
                    : '',
                `<td>${swatch}<span class="flag-meaning">${escapeHtml(flag.meaning)}</span></td>`,
            ].join('');
            return `<tr>${cells}</tr>`;
        })
        .join('');
    const summary = `${FLAG_KIND_TEXT[flags.kind] ?? escapeHtml(flags.kind)}${flags.colors_source ? ' · colors from flag_colors' : ''}`;
    const problems = flags.problems.length
        ? /*html*/ `<div class="flags-problems">${ICONS.warning}<span>Not used for plots (plain numbers instead): ${flags.problems.map(escapeHtml).join('; ')}</span></div>`
        : '';
    const notes = flags.notes.length
        ? `<ul class="flags-notes muted-text">${flags.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>`
        : '';
    return /*html*/ `
        <div class="flags-container">
            <div class="flags-summary muted-text">${summary}</div>
            ${problems}
            ${flags.flags.length ? `<table class="flags-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>` : ''}
            ${notes}
        </div>`;
}

export function renderGroupDimensions(
    dimensions: Record<string, number>,
    groupName: string,
): string {
    const items = Object.entries(dimensions)
        .map(
            ([name, size]) =>
                `<strong id="${joinId(['data-group', groupName, 'dimension', name])}">${escapeHtml(name)}</strong>: ${escapeHtml(size)}`,
        )
        .join(', ');
    return /*html*/ `<div class="dimensions-compact">(${items})</div>`;
}

/**
 * Renders a nested attributes object as a collapsible tree (for Zarr .zattrs and similar).
 * Used when nestedAttributesView feature flag is on.
 */
function renderAttributesTree(
    attrsObj: Record<string, unknown>,
    idParts: string[],
): string {
    if (!attrsObj || typeof attrsObj !== 'object') {
        return '';
    }
    const entries = Object.entries(attrsObj);
    if (entries.length === 0) {
        return /*html*/ `<p class="muted-text">No attributes.</p>`;
    }
    return entries
        .map(([key, value]) => {
            const safeKey = escapeHtml(key);
            const childIdParts = [...idParts, 'attr', key];
            const nodeId = joinId(childIdParts);
            if (
                value !== null &&
                typeof value === 'object' &&
                !Array.isArray(value)
            ) {
                return /*html*/ `
                    <details class="attributes-tree-node" id="${nodeId}">
                        <summary class="attribute-tree-summary"><span class="attribute-name">${safeKey}</span></summary>
                        <div class="attributes-tree-children">${renderAttributesTree(value as Record<string, unknown>, childIdParts)}</div>
                    </details>`;
            }
            if (Array.isArray(value)) {
                const items = value
                    .map((item, i) => {
                        if (
                            item !== null &&
                            typeof item === 'object' &&
                            !Array.isArray(item)
                        ) {
                            const inner = renderAttributesTree(item, [
                                ...childIdParts,
                                String(i),
                            ]);
                            return /*html*/ `<details class="attributes-tree-node"><summary class="attribute-tree-summary">[${i}]</summary><div class="attributes-tree-children">${inner}</div></details>`;
                        }
                        return /*html*/ `<div class="attribute-item"><span class="attribute-value muted-text">${escapeHtml(attributeValueStrings(item).displayStr)}</span></div>`;
                    })
                    .join('');
                return /*html*/ `
                    <details class="attributes-tree-node" id="${nodeId}">
                        <summary class="attribute-tree-summary"><span class="attribute-name">${safeKey}</span> <span class="muted-text">(${value.length} items)</span></summary>
                        <div class="attributes-tree-children">${items}</div>
                    </details>`;
            }
            const { valueStr, displayStr } = attributeValueStrings(value);
            return /*html*/ `
                <div class="attribute-item" id="${nodeId}">
                    <span class="attribute-name" title="${safeKey}">${safeKey} : </span>
                    <span class="attribute-value muted-text" title="${escapeHtml(valueStr)}">${escapeHtml(displayStr)}</span>
                </div>`;
        })
        .join('\n');
}

function renderAttributeItem(
    id: string,
    attrName: string,
    value: unknown,
): string {
    const safeName = escapeHtml(attrName);
    const { valueStr, displayStr } = attributeValueStrings(value);
    return /*html*/ `
        <div class="attribute-item" id="${id}">
            <span class="attribute-name" title="${safeName}">${safeName} : </span>
            <span class="attribute-value muted-text" title="${escapeHtml(valueStr)}">${escapeHtml(displayStr)}</span>
        </div>`;
}

/** Pill with the number of entries of a section, after its title. */
export function countBadge(count: number): string {
    return /*html*/ `<span class="count-badge">${count}</span>`;
}

/** Flat `name : value` rows; `itemKind` is the id part of each row. */
function renderKeyValueItems(
    entries: Record<string, unknown>,
    parentId: string,
    itemKind: 'attribute' | 'encoding-entry',
): string {
    return Object.entries(entries)
        .map(([name, value]) =>
            renderAttributeItem(
                joinId([parentId, itemKind, name]),
                name,
                value,
            ),
        )
        .join('');
}

/**
 * Content of an Attributes or Xarray Encoding section (of a group or a
 * variable): a collapsible tree when `nested` (setting nestedAttributesView),
 * else flat rows. Ids follow the outline: `[...parentIdParts, sectionId,
 * 'attr', key]` for the tree, `[...parentIdParts, itemKind, name]` for rows.
 */
export function renderEntries(
    entries: Record<string, unknown>,
    parentIdParts: string[],
    sectionId: 'attributes' | 'encoding',
    itemKind: 'attribute' | 'encoding-entry',
    nested: boolean,
): string {
    return nested
        ? renderAttributesTree(entries, [...parentIdParts, sectionId])
        : renderKeyValueItems(entries, joinId(parentIdParts), itemKind);
}

/**
 * One collapsible section of a variable card (Attributes, Xarray Encoding,
 * Plot): a small pane header, open or closed by default.
 */
function renderVariableSection(
    id: string,
    title: string,
    content: string,
    options: {
        open: boolean;
        count?: number;
        /**
         * Plot section: `.variable-plot-controls` with its data-variable, and
         * the host of the plot settings editor (`data-settings-scope`)
         */
        plotVariable?: string;
        /** Xarray Encoding: `.xarray-encoding-section`, left closed by Expand All */
        encoding?: boolean;
    },
): string {
    const { open, count, plotVariable, encoding } = options;
    const plotAttrs =
        plotVariable === undefined
            ? ''
            : ` data-variable="${escapeHtml(plotVariable)}" data-settings-scope="${escapeHtml(variableScope(plotVariable))}"`;
    return /*html*/ `
                <details class="variable-section${plotVariable === undefined ? '' : ' variable-plot-controls'}${encoding ? ' xarray-encoding-section' : ''}" id="${id}"${open ? ' open' : ''}${plotAttrs}>
                    <summary class="variable-section-summary">
                        <span class="variable-section-title">${title}</span>
                        ${count === undefined ? '' : countBadge(count)}
                    </summary>
                    ${content}
                </details>`;
}

/**
 * Shared markup of coordinate and data variables: a card whose summary row
 * (name, dims, dtype, shape, size) shows or hides all its sections at once,
 * each section keeping its own open state.
 * @param dataVariable value of data-variable (full path for data variables)
 */
function renderVariableDetails(
    variable: VariableInfo,
    groupName: string,
    kind: 'coordinate' | 'variable',
    dataVariable: string,
    nested: boolean,
): string {
    const shapeStr = variable.shape ? `(${variable.shape.join(', ')})` : '';
    const dimsStr = variable.dimensions
        ? `(${variable.dimensions.join(', ')})`
        : '';
    // 0 bytes (a dimension of length 0) or no size: the column stays, so the
    // row keeps its layout
    const sizeStr = variable.size_bytes
        ? formatFileSize(variable.size_bytes)
        : 'Empty';
    const baseIdParts = ['data-group', groupName, kind, variable.name];
    const baseId = joinId(baseIdParts);
    const attributes = variable.attributes ?? {};
    const encoding = variable.encoding ?? {};
    const attributeCount = Object.keys(attributes).length;
    const encodingCount = Object.keys(encoding).length;

    const sections = [
        variable.display_value
            ? `<div class="variable-display-value"><code>${escapeHtml(variable.display_value)}</code></div>`
            : '',
        attributeCount > 0
            ? renderVariableSection(
                  joinId([baseId, 'attributes']),
                  'Attributes',
                  /*html*/ `<div class="attributes-container">${renderEntries(attributes, baseIdParts, 'attributes', 'attribute', nested)}</div>`,
                  { open: true, count: attributeCount },
              )
            : '',
        variable.flags
            ? renderVariableSection(
                  joinId([baseId, 'flags']),
                  'Flags',
                  renderFlags(variable.flags),
                  { open: true, count: variable.flags.flags.length },
              )
            : '',
        encodingCount > 0
            ? renderVariableSection(
                  joinId([baseId, 'encoding']),
                  'Xarray Encoding',
                  /*html*/ `<div class="attributes-container">${renderEntries(encoding, baseIdParts, 'encoding', 'encoding-entry', nested)}</div>`,
                  { open: false, count: encodingCount, encoding: true },
              )
            : '',
        kind === 'variable'
            ? renderVariableSection(
                  joinId([baseId, 'plot']),
                  'Plot',
                  renderPlotControls(),
                  { open: true, plotVariable: dataVariable },
              )
            : '',
    ].join('');

    return /*html*/ `
        <details class="variable-details" id="${baseId}" data-variable="${escapeHtml(dataVariable)}">
            <summary class="variable-summary ${sections ? '' : 'not-clickable'}">
                <span class="variable-name" title="${escapeHtml(dataVariable)}">${escapeHtml(variable.name)}</span>
                <span class="dims" title="${escapeHtml(dimsStr)}">${escapeHtml(dimsStr)}</span>
                <span class="dtype-shape" title="${escapeHtml(variable.dtype)}"><code>${escapeHtml(variable.dtype)}</code></span>
                <span class="dtype-shape" title="${escapeHtml(shapeStr)}">${escapeHtml(shapeStr)}</span>
                <span class="size">${escapeHtml(sizeStr)}</span>
            </summary>
            <div class="variable-details-content">${sections}</div>
        </details>`;
}

export function renderCoordinateVariable(
    variable: VariableInfo,
    groupName: string,
    nested: boolean,
): string {
    return renderVariableDetails(
        variable,
        groupName,
        'coordinate',
        variable.name,
        nested,
    );
}

export function renderDataVariable(
    variable: VariableInfo,
    groupName: string,
    nested: boolean,
): string {
    // For datatree variables, use full path (group/variable) for plotting
    const fullVariableName = dataVariablePath(groupName, variable.name);
    return renderVariableDetails(
        variable,
        groupName,
        'variable',
        fullVariableName,
        nested,
    );
}

/**
 * Content of a data variable's Plot section (the section element is the
 * `.variable-plot-controls`); its buttons are handled through `data-action`.
 * The summary of the settings is filled by plotEditor.ts, the settings
 * editor opens in `.plot-editor-host`.
 */
function renderPlotControls(): string {
    return /*html*/ `
                    <div class="plot-controls-row">
                        <button class="create-plot-button" data-action="create-plot">Create Plot</button>
                        <button class="plot-action-button cancel-button hidden" data-action="cancel-plot" title="Cancel this plot operation">${ICONS.stop} Cancel</button>
                        <button type="button" class="plot-action-button plot-settings-button" data-action="open-settings" aria-expanded="false" title="Slices and plot parameters of this variable, its group or the whole file">${ICONS.settings} Settings</button>
                        <span class="plot-stale-note hidden" title="The settings that apply to this variable changed after this plot was made">Settings changed: plot again to apply them</span>
                        <span class="plot-estimate hidden"></span>
                    </div>
                    <div class="plot-settings-summary"></div>
                    <div class="plot-editor-host"></div>
                    <div class="plot-container hidden">
                        <div class="plot-actions">
                            <button class="plot-action-button" data-action="reset-plot">Reset</button>
                            <button class="plot-action-button" data-action="save-plot">Save</button>
                            <button class="plot-action-button" data-action="save-plot-as">Save As...</button>
                            <button class="plot-action-button" data-action="open-plot">Open</button>
                        </div>
                        <div class="plot-error hidden"></div>
                        <div class="plot-layout hidden"></div>
                        <div class="plot-image-container"></div>
                    </div>`;
}
