/**
 * 16px line icons of the viewer, as inline SVG markup (no font or image to
 * load under the webview CSP). Shared by the host-generated page skeleton and
 * the webview bundle; stroke, color and size come from `.sdv-icon` in
 * styles.css, so icons follow the text color of their container.
 */
function icon(body: string): string {
    return `<svg class="sdv-icon" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
}

export const ICONS = {
    export: icon('<path d="M8 2.5v7.5M5 7l3 3 3-3M3 11.5v2h10v-2"/>'),
    collapseAll: icon(
        '<rect x="4.5" y="4.5" width="9" height="9" rx="1.5"/><path d="M2.5 11V3.5a1 1 0 0 1 1-1H11M6.75 9h4.5"/>',
    ),
    expandAll: icon(
        '<rect x="4.5" y="4.5" width="9" height="9" rx="1.5"/><path d="M2.5 11V3.5a1 1 0 0 1 1-1H11M6.75 9h4.5M9 6.75v4.5"/>',
    ),
    refresh: icon(
        '<path d="M13 8a5 5 0 1 1-1.46-3.54"/><path d="M8.75 4.5h2.8V1.7"/>',
    ),
    clock: icon('<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.25l2 1.25"/>'),
    warning: icon(
        '<path d="M8 2.25 14.25 13H1.75z"/><path d="M8 6.5v3M8 11.25v.25"/>',
    ),
    stop: icon(
        '<circle cx="8" cy="8" r="6"/><rect x="6" y="6" width="4" height="4" rx=".5"/>',
    ),
    error: icon(
        '<circle cx="8" cy="8" r="6"/><path d="M5.75 5.75l4.5 4.5M10.25 5.75l-4.5 4.5"/>',
    ),
    lightbulb: icon(
        '<path d="M5.75 11.5c0-1.6-2.25-2.6-2.25-5a4.5 4.5 0 0 1 9 0c0 2.4-2.25 3.4-2.25 5z"/><path d="M6.25 13.75h3.5"/>',
    ),
    install: icon(
        '<path d="M8 1.75 13.5 4.5v7L8 14.25 2.5 11.5v-7z"/><path d="M2.5 4.5 8 7.25l5.5-2.75M8 7.25v7"/>',
    ),
    key: icon(
        '<circle cx="5" cy="8" r="2.5"/><path d="M7.5 8h6M11.5 8v2.5M13.5 8v2"/>',
    ),
    settings: icon(
        '<path d="M2.5 4.5h2M7.5 4.5h6M2.5 8h6.5M12 8h1.5M2.5 11.5h1M6.5 11.5h7"/><circle cx="6" cy="4.5" r="1.5"/><circle cx="10.5" cy="8" r="1.5"/><circle cx="5" cy="11.5" r="1.5"/>',
    ),
    output: icon(
        '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M4.75 6.25 6.5 8l-1.75 1.75M8 10h3"/>',
    ),
    linkExternal: icon(
        '<path d="M9.5 2.5h4v4M13.5 2.5l-6 6M11.5 9.5v3a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3"/>',
    ),
    globe: icon(
        '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c-2.2 2.2-2.2 9.8 0 12M8 2c2.2 2.2 2.2 9.8 0 12"/>',
    ),
    /** Plot all, plot a group */
    play: icon('<path d="M5 3.25v9.5L12.75 8z"/>'),
    /** Save all plots */
    save: icon(
        '<path d="M2.75 2.75h8.5l2 2v8.5H2.75z"/><path d="M5.25 2.75v3h5v-3M5.25 13.25v-4h5.5v4"/>',
    ),
    /** Clear all plots */
    trash: icon(
        '<path d="M2.75 4.25h10.5M6.25 4.25V2.75h3.5v1.5M4.25 4.25l.75 9h6l.75-9"/>',
    ),
    /** Close a panel */
    close: icon('<path d="M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5"/>'),
    // Cockpit lamps and controls (src/shared/cockpit.ts), drawn like the slides
    python: icon(
        '<path d="M5.5 7V4.25C5.5 3 6.5 2.25 8 2.25s2.5.75 2.5 2V6.5H7.25M10.5 9v2.75c0 1.25-1 2-2.5 2s-2.5-.75-2.5-2V9.5h3.25"/><path d="M2.25 7.25c0-.75.5-1 1.25-1h2M13.75 8.75c0 .75-.5 1-1.25 1h-2M2.25 7.25v1.5c0 .75.5 1 1.25 1H5.5M13.75 8.75v-1.5c0-.75-.5-1-1.25-1H10.5"/>',
    ),
    fileLines: icon(
        '<path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3M6 8.25h4M6 10.75h4"/>',
    ),
    window: icon(
        '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 6h12M5.5 3v3"/>',
    ),
    bug: icon(
        '<ellipse cx="8" cy="9.25" rx="3.25" ry="4"/><path d="M8 5.25v8M4.75 9.25H2.5M13.5 9.25h-2.25M5.75 6 4.25 4.5M10.25 6l1.5-1.5M5.25 12.25 3.75 13.75M10.75 12.25l1.5 1.5M6.5 4.25a1.5 1.5 0 0 1 3 0"/>',
    ),
    file: icon('<path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3"/>'),
    folder: icon('<path d="M1.75 4v8.75h12.5v-7H7.5L6 4z"/>'),
    link: icon(
        '<path d="M6.75 9.25l2.5-2.5M7 4.75l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.25l-1 1A2.5 2.5 0 0 1 4.5 8.75l1-1"/>',
    ),
    layers: icon(
        '<path d="M8 2 14 5 8 8 2 5z"/><path d="M2 8l6 3 6-3M2 11l6 3 6-3"/>',
    ),
    health: icon(
        '<path d="M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5z"/><path d="M3.5 8h2l1-2 2 4 1-2h3"/>',
    ),
    code: icon('<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>'),
    copy: icon(
        '<rect x="5" y="5" width="8.5" height="8.5" rx="1.25"/><path d="M11 5V3.5a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1V10a1 1 0 0 0 1 1H5"/>',
    ),
    plus: icon('<path d="M8 3v10M3 8h10"/>'),
    /** Dev mode: a wrench */
    wrench: icon(
        '<path d="M9.32 8.45A3.5 3.5 0 0 0 13.88 3.68L12.16 5.39 10.61 3.84 12.32 2.12A3.5 3.5 0 0 0 7.55 6.68L3.29 10.94A1.25 1.25 0 0 0 5.06 12.71Z"/>',
    ),
    help: icon(
        '<circle cx="8" cy="8" r="6"/><path d="M6.25 6.25a1.75 1.75 0 1 1 2.5 1.6c-.5.25-.75.6-.75 1.15M8 11.25v.25"/>',
    ),
};
