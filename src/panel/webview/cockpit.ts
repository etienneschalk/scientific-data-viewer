/**
 * The page of the Cockpit view (src/cockpit/CockpitView.ts;
 * docs/design/COCKPIT.md § 4.2): warning lamps, readouts, the common commands
 * as icon tiles and the Python runs in progress. Bundled on its own into
 * out/webview/cockpit.js. It draws the state the host sends and only names
 * what was clicked: a control, a lamp or a run. Text from the host is set
 * with textContent only; innerHTML takes the static icons of ICONS alone.
 */
import {
    CockpitHostMessage,
    CockpitPageMessage,
    CockpitState,
    CONTROL_GROUPS,
    ControlId,
    LampId,
} from '../../shared/cockpit';
import { ICONS } from '../../shared/icons';

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };

const vscode = acquireVsCodeApi();
const post = (message: CockpitPageMessage) => vscode.postMessage(message);

const LAMP_ICONS: Record<LampId, keyof typeof ICONS> = {
    python: 'python',
    packages: 'install',
    formats: 'fileLines',
    viewers: 'window',
    errors: 'bug',
    remote: 'globe',
};

let state: CockpitState | undefined;

function element<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) {
        node.textContent = text;
    }
    return node;
}

/** A tile or a lamp: an icon, then a word under it. */
function iconButton(
    className: string,
    icon: keyof typeof ICONS,
    label: string,
): HTMLButtonElement {
    const button = element('button', className);
    button.type = 'button';
    button.innerHTML = ICONS[icon];
    button.append(element('span', 'ck-label', label));
    return button;
}

const lamps = element('div', 'ck-lamps');
const readouts = [element('div', 'ck-read'), element('div', 'ck-read')];
const running = element('div', 'ck-running');

function buildPage(): void {
    const controls = element('div', 'ck-controls');
    for (const group of CONTROL_GROUPS) {
        const row = element('div', 'ck-group');
        row.append(element('div', 'ck-group-title', group.title));
        for (const control of group.controls) {
            const tile = iconButton(
                'ck-tile',
                control.icon as keyof typeof ICONS,
                control.label,
            );
            tile.dataset.control = control.id;
            tile.title = control.title;
            row.append(tile);
        }
        controls.append(row);
    }
    running.hidden = true;
    document.body.append(
        lamps,
        ...readouts,
        element('div', 'ck-sep'),
        controls,
        running,
    );
}

function render(next: CockpitState): void {
    state = next;
    lamps.replaceChildren(
        ...next.lamps.map((lamp) => {
            const button = iconButton(
                `ck-lamp ck-${lamp.level}`,
                LAMP_ICONS[lamp.id],
                lamp.label,
            );
            button.dataset.lamp = lamp.id;
            const lit = lamp.level !== 'off' && lamp.action !== undefined;
            button.disabled = !lit;
            button.title = [
                lamp.message,
                ...lamp.details,
                ...(lit && lamp.actionLabel
                    ? [`Click: ${lamp.actionLabel}`]
                    : []),
            ].join('\n');
            button.setAttribute('aria-label', `${lamp.label}: ${lamp.message}`);
            return button;
        }),
    );
    readouts[0].textContent = next.readouts[0];
    readouts.forEach((line) => (line.title = next.readoutsTooltip));

    const keys = document.querySelector<HTMLElement>(
        '[data-control="credentials"]',
    );
    keys?.querySelector('.ck-count')?.remove();
    if (keys && next.credentials > 0) {
        keys.append(element('span', 'ck-count', String(next.credentials)));
    }
    const devMode = document.querySelector<HTMLElement>(
        '[data-control="devMode"]',
    );
    devMode?.setAttribute('aria-pressed', String(next.devMode));
    devMode?.classList.toggle('ck-on', next.devMode);

    running.hidden = next.runs.length === 0;
    running.replaceChildren(
        element('div', 'ck-group-title', 'Running'),
        ...next.runs.map((run) => {
            const row = element('div', 'ck-run');
            const stop = iconButton('ck-stop', 'stop', 'Stop');
            if (run.stoppable) {
                stop.dataset.stop = run.id;
                stop.title = `Stop this ${run.kind} run`;
            } else {
                // Kept, invisible, so that the ages of the rows line up
                stop.disabled = true;
                stop.classList.add('ck-invisible');
            }
            const age = element('span', 'ck-age');
            age.dataset.start = String(run.startTime);
            row.append(
                element('span', 'ck-kind', run.kind),
                element('span', 'ck-target', run.target),
                age,
                stop,
            );
            row.title = run.stoppable
                ? run.target
                : `${run.target}: cannot be stopped (a half install could break the environment)`;
            return row;
        }),
    );
    if (next.runs.filter((run) => run.stoppable).length > 1) {
        const all = iconButton('ck-stop ck-stop-all', 'stop', 'Stop all');
        all.dataset.stopAll = '';
        running.append(all);
    }
    tick();
}

/** Ages: of the runs every second, of the check in the second readout. */
function tick(): void {
    if (!state) {
        return;
    }
    const now = Date.now();
    running.querySelectorAll<HTMLElement>('.ck-age').forEach((age) => {
        age.textContent = duration(now - Number(age.dataset.start));
    });
    // Before the first check, the host's line already says it is checking
    const checked =
        state.checkedAt === null
            ? ''
            : state.checking
              ? 'checking...'
              : checkedAge(now - state.checkedAt);
    readouts[1].textContent = [state.readouts[1], checked]
        .filter(Boolean)
        .join(' · ');
}

function duration(ms: number): string {
    const seconds = Math.max(0, Math.round(ms / 1000));
    return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min`;
}

function checkedAge(ms: number): string {
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) {
        return 'just now';
    }
    return minutes < 60
        ? `${minutes} min ago`
        : `${Math.floor(minutes / 60)} h ago`;
}

document.addEventListener('click', (event) => {
    const target = (event.target as Element).closest<HTMLElement>(
        '[data-control], [data-lamp], [data-stop], [data-stop-all]',
    );
    if (!target) {
        return;
    }
    const { control, lamp, stop, stopAll } = target.dataset;
    if (control) {
        post({ type: 'run', control: control as ControlId });
    } else if (lamp) {
        post({ type: 'lamp', lamp: lamp as LampId });
    } else if (stop) {
        post({ type: 'stop', id: stop });
    } else if (stopAll !== undefined) {
        post({ type: 'stop' });
    }
});

window.addEventListener(
    'message',
    (event: MessageEvent<CockpitHostMessage>) => {
        if (event.data?.type === 'state') {
            render(event.data.state);
        }
    },
);

buildPage();
setInterval(tick, 1000);
post({ type: 'ready' });
