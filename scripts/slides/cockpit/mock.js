// Cockpit mockups, drawn from a state object like the real view would be.
const svg = (body) =>
    `<svg viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
const I = {
    python: svg(
        '<path d="M5.5 7V4.25C5.5 3 6.5 2.25 8 2.25s2.5.75 2.5 2V6.5H7.25M10.5 9v2.75c0 1.25-1 2-2.5 2s-2.5-.75-2.5-2V9.5h3.25"/><path d="M2.25 7.25c0-.75.5-1 1.25-1h2M13.75 8.75c0 .75-.5 1-1.25 1h-2M2.25 7.25v1.5c0 .75.5 1 1.25 1H5.5M13.75 8.75v-1.5c0-.75-.5-1-1.25-1H10.5"/>',
    ),
    packages: svg(
        '<path d="M8 1.75 13.5 4.5v7L8 14.25 2.5 11.5v-7z"/><path d="M2.5 4.5 8 7.25l5.5-2.75M8 7.25v7"/>',
    ),
    formats: svg(
        '<path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3M6 8.25h4M6 10.75h4"/>',
    ),
    viewers: svg(
        '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="M2 6h12M5.5 3v3"/>',
    ),
    errors: svg(
        '<ellipse cx="8" cy="9.25" rx="3.25" ry="4"/><path d="M8 5.25v8M4.75 9.25H2.5M13.5 9.25h-2.25M5.75 6 4.25 4.5M10.25 6l1.5-1.5M5.25 12.25 3.75 13.75M10.75 12.25l1.5 1.5M6.5 4.25a1.5 1.5 0 0 1 3 0"/>',
    ),
    remote: svg(
        '<circle cx="8" cy="8" r="6"/><path d="M2 8h12M8 2c-2.2 2.2-2.2 9.8 0 12M8 2c2.2 2.2 2.2 9.8 0 12"/>',
    ),
    file: svg('<path d="M4 1.75h5l3 3v9.5H4z"/><path d="M9 1.75v3h3"/>'),
    folder: svg('<path d="M1.75 4v8.75h12.5v-7H7.5L6 4z"/>'),
    link: svg(
        '<path d="M6.75 9.25l2.5-2.5M7 4.75l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.25l-1 1A2.5 2.5 0 0 1 4.5 8.75l1-1"/>',
    ),
    play: svg('<path d="M5 3.25v9.5L12.75 8z"/>'),
    install: svg('<path d="M8 2.5v7.5M5 7l3 3 3-3M3 11.5v2h10v-2"/>'),
    refresh: svg(
        '<path d="M13 8a5 5 0 1 1-1.46-3.54"/><path d="M8.75 4.5h2.8V1.7"/>',
    ),
    env: svg(
        '<path d="M8 2 14 5 8 8 2 5z"/><path d="M2 8l6 3 6-3M2 11l6 3 6-3"/>',
    ),
    health: svg(
        '<path d="M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5z"/><path d="M3.5 8h2l1-2 2 4 1-2h3"/>',
    ),
    logs: svg(
        '<rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M4.75 6.25 6.5 8l-1.75 1.75M8 10h3"/>',
    ),
    devtools: svg('<path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/>'),
    copy: svg(
        '<rect x="5" y="5" width="8.5" height="8.5" rx="1.25"/><path d="M11 5V3.5a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1V10a1 1 0 0 0 1 1H5"/>',
    ),
    plus: svg('<path d="M8 3v10M3 8h10"/>'),
    key: svg(
        '<circle cx="5" cy="8" r="2.5"/><path d="M7.5 8h6M11.5 8v2.5M13.5 8v2"/>',
    ),
    settings: svg(
        '<path d="M2.5 4.5h2M7.5 4.5h6M2.5 8h6.5M12 8h1.5M2.5 11.5h1M6.5 11.5h7"/><circle cx="6" cy="4.5" r="1.5"/><circle cx="10.5" cy="8" r="1.5"/><circle cx="5" cy="11.5" r="1.5"/>',
    ),
    wrench: svg(
        '<path d="M9.32 8.45A3.5 3.5 0 0 0 13.88 3.68L12.16 5.39 10.61 3.84 12.32 2.12A3.5 3.5 0 0 0 7.55 6.68L3.29 10.94A1.25 1.25 0 0 0 5.06 12.71Z"/>',
    ),
    help: svg(
        '<circle cx="8" cy="8" r="6"/><path d="M6.25 6.25a1.75 1.75 0 1 1 2.5 1.6c-.5.25-.75.6-.75 1.15M8 11.25v.25"/>',
    ),
    stop: svg(
        '<circle cx="8" cy="8" r="6"/><rect x="6" y="6" width="4" height="4" rx=".5"/>',
    ),
    more: svg('<path d="M3.5 8h.01M8 8h.01M12.5 8h.01" stroke-width="2"/>'),
    files: svg('<path d="M5 1.75h5l3 3v7.5H5z"/><path d="M3 4.25v10h7"/>'),
    search: svg(
        '<circle cx="7" cy="7" r="4.25"/><path d="M10.25 10.25 14 14"/>',
    ),
    sdv: svg(
        '<rect x="2" y="2" width="12" height="12" rx="2"/><path d="M4.5 11l2.5-3 2 2 2.5-4"/>',
    ),
};
const LAMPS = [
    ['python', 'Python'],
    ['packages', 'Packages'],
    ['formats', 'Formats'],
    ['viewers', 'Viewers'],
    ['errors', 'Errors'],
    ['remote', 'Remote'],
];
const READ_OK = [
    '<b>Python 3.13.1</b> · uv environment, revision 4',
    'xarray 2026.4.0 · 7 of 7 engines · 2 min ago',
];
const STATES = {
    ok: { lamps: {}, read: READ_OK },
    pkg: {
        lamps: { packages: 'warn', formats: 'warn' },
        read: [
            READ_OK[0],
            'xarray 2026.4.0 · <b>6 of 7 engines</b> · just now',
        ],
        tip: [
            'packages',
            '<b>Packages: warning</b>\nMissing optional packages: cfgrib\nGRIB files (.grib, .grib2) cannot be opened.\n\nClick: Install Python Packages (cfgrib)',
        ],
    },
    nopython: {
        lamps: { python: 'error' },
        read: [
            '<b>No Python interpreter found</b>',
            'Click the red lamp to set up Python, or use the buttons below.',
        ],
        tip: [
            'python',
            '<b>Python: error</b>\nPython environment not ready: no interpreter found\n\nClick: Getting Started, Set up Python',
        ],
    },
    busy: {
        lamps: { python: 'busy' },
        read: ["Building the extension's environment (uv)...", ''],
    },
    viewer: {
        lamps: { viewers: 'warn', errors: 'warn' },
        read: [READ_OK[0], '<b>3 viewers open</b>, 1 with an error'],
        tip: [
            'viewers',
            '<b>Viewers: warning</b>\n1 of 3 panes has errors: broken_file.nc\n\nClick: show that viewer',
        ],
    },
    running: {
        lamps: { viewers: 'busy' },
        read: READ_OK,
        running: [
            ['plot', 'b04 · S02MSIL2A_20261029T102051_0000...zarr', '12 s'],
            ['info', 'sample_climate.nc', '1 s'],
        ],
    },
};
// [icon, short label, full title (tooltip), count]
const GROUPS = [
    [
        'Open',
        [
            ['file', 'File', 'Open Scientific Data Viewer...'],
            ['folder', 'Folder', 'Open Scientific Data Viewer (Folder)...'],
            ['link', 'Zarr URL', 'Open Remote Dataset (Zarr URL)...'],
            ['play', 'Sample', 'Open Sample File'],
        ],
    ],
    [
        'Python',
        [
            ['python', 'Python', 'Use My Own Python Interpreter'],
            ['install', 'Install', 'Install Python Packages'],
            ['refresh', 'Refresh', 'Refresh Python Environment'],
            ['env', 'uv env', 'Manage Extension Virtual Environment'],
        ],
    ],
    [
        'Diagnose',
        [
            ['health', 'Health', 'Run Healthcheck'],
            ['logs', 'Logs', 'Show Extension Logs'],
            ['devtools', 'DevTools', 'Open Developer Tools'],
            ['copy', 'Copy', 'Copy Diagnostics'],
        ],
    ],
    [
        'Remote',
        [
            ['plus', 'Catalog', 'Add STAC Catalog...'],
            ['key', 'Keys', 'Credentials for a Remote Store (2 saved)', '2'],
            ['refresh', 'Reload', 'Refresh Remote Data'],
        ],
    ],
    [
        'Settings',
        [
            ['settings', 'Settings', 'Show Settings'],
            ['wrench', 'Dev mode', 'Toggle Dev Mode'],
            ['help', 'Guide', 'Open Getting Started Walkthrough'],
        ],
    ],
];
const lampsHtml = (s) =>
    LAMPS.map(([k, label]) => {
        const tip =
            s.tip && s.tip[0] === k
                ? `<div class="ck-tip">${s.tip[1]}</div>`
                : '';
        return `<div class="ck-lamp ${s.lamps[k] || ''}">${I[k]}<span>${label}</span>${tip}</div>`;
    }).join('');
const btn = ([icon, label, title, n]) =>
    `<span class="ck-tile" title="${title}">${I[icon]}<span>${label}</span>${n ? `<b class="n">${n}</b>` : ''}</span>`;
const stopBtn = (label) =>
    `<span class="ck-btn stop">${I.stop}<span>${label}</span></span>`;
function cockpitHtml(s) {
    const groups = GROUPS.map(
        ([t, b]) =>
            `<div class="ck-g"><div class="ck-gt">${t.toUpperCase()}</div>${b.map(btn).join('')}</div>`,
    ).join('');
    const running = s.running
        ? `<div class="ck-sep"></div><div class="ck-gt">RUNNING</div>${s.running
              .map(
                  ([k, t, age]) =>
                      `<div class="ck-run"><span class="k">${k}</span><span class="t">${t}</span><span class="s">${age}</span>${stopBtn('Stop')}</div>`,
              )
              .join('')}
      <div class="ck-runall">${stopBtn('Stop all')}</div>`
        : '';
    return `<div class="ck"><div class="ck-lamps">${lampsHtml(s)}</div><div class="ck-read">${s.read.join('<br>')}</div><div class="ck-sep"></div>${groups}${running}</div>`;
}
function sideHtml(s, tree = false) {
    const lit = Object.values(s.lamps).filter(
        (v) => v === 'warn' || v === 'error',
    ).length;
    return `<div class="vs-side"><div class="vs-head">SCIENTIFIC DATA VIEWER</div>
      <div class="vs-vt"><span class="tw">⌄</span>COCKPIT ${lit ? `<span class="vs-badge">${lit}</span>` : ''}<span class="acts">${I.refresh}${I.more}</span></div>
      ${cockpitHtml(s)}
      ${
          tree
              ? `<div class="vs-vt"><span class="tw">⌄</span>REMOTE DATA (ZARR)</div>
      <div class="vs-tree"><div>› Recent <span class="d">3</span></div><div>› ESA EOPF Sentinel Zarr Samples</div><div>› Copernicus Marine</div><div>› Microsoft Planetary Computer</div></div>`
              : '<div class="vs-vt"><span class="tw">›</span>REMOTE DATA (ZARR)</div>'
      }
      <div class="vs-vt"><span class="tw">›</span>SCIENTIFIC DATA STRUCTURE</div></div>`;
}
function windowHtml(s) {
    return `<div class="vs-window"><div class="vs-act"><span>${I.files}</span><span>${I.search}</span><span class="on">${I.sdv}</span></div>
      ${sideHtml(s, true)}
      <div class="vs-editor"><div class="vs-tabs"><span class="on">sample_climate.nc</span><span>S02MSIL2A_..._A065_TB6E.zarr</span></div>
      <div class="vs-page">Scientific Data Viewer<div class="ph" style="width:55%"></div><div class="ph" style="width:80%"></div><div class="ph" style="width:70%"></div><div class="ph" style="width:40%"></div><div class="ph" style="width:75%"></div></div></div>
      <div class="vs-status"><span>Ln 1, Col 1</span><span class="sdv">✓ SDV uv</span><span>click: focus the cockpit</span></div></div>`;
}
document.querySelectorAll('.mock').forEach((el) => {
    const s = STATES[el.dataset.mock];
    el.innerHTML = el.dataset.frame === 'window' ? windowHtml(s) : sideHtml(s);
});
document.querySelectorAll('[data-lamps]').forEach((el) => {
    el.innerHTML = lampsHtml({ ...STATES[el.dataset.lamps], tip: undefined });
});
