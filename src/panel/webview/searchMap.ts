/**
 * The map of the Advanced Search (docs/design/REMOTE_SEARCH.md § 3.5): the
 * world's coastlines offline (worldOutline.ts, no tile server, no request),
 * the area of the form, and tools to draw a box (drag) or a polygon (click
 * the corners). Plate carrée: x = longitude, y = -latitude, in degrees.
 *
 * Without callbacks the map only shows: the viewer draws the footprint of a
 * STAC item with it (render/footprint.ts), with no drawing tools.
 */
import { Area, Bbox, bboxRing } from '../../shared/cql2';
import { WORLD_OUTLINE } from './worldOutline';

type Point = [number, number];
export type MapTool = 'move' | 'box' | 'polygon';

/** Visible part of the world: x, y of the top-left corner, width (height = width / 2). */
export interface View {
    x: number;
    y: number;
    w: number;
}

export interface MapCallbacks {
    onBox(bbox: Bbox): void;
    /** A closed ring (first corner repeated last) */
    onPolygon(ring: Point[]): void;
}

const WORLD_VIEW: View = { x: -180, y: -90, w: 360 };
const MIN_WIDTH = 360 / 64;
const ZOOM_STEP = 1.25;
/** Pixels: a pointer that moves less is a click, not a drag */
const CLICK_SLOP = 4;
/** Pixels: a click this close to the first corner closes the polygon */
const CLOSE_DISTANCE = 8;

const SVG = 'http://www.w3.org/2000/svg';

/** Longitude and latitude under a point of the element (rect in client pixels). */
export function clientToLonLat(
    rect: { left: number; top: number; width: number; height: number },
    view: View,
    clientX: number,
    clientY: number,
): Point {
    const lon = view.x + ((clientX - rect.left) / rect.width) * view.w;
    const y = view.y + ((clientY - rect.top) / rect.height) * (view.w / 2);
    return [clamp(lon, -180, 180), clamp(-y, -90, 90)];
}

/** The view zoomed by ``factor`` (> 1: in) around a point, kept inside the world. */
export function zoomView(view: View, factor: number, [lon, lat]: Point): View {
    const w = clamp(view.w / factor, MIN_WIDTH, 360);
    const ratio = w / view.w;
    return keepInside({
        x: lon - (lon - view.x) * ratio,
        y: -lat - (-lat - view.y) * ratio,
        w,
    });
}

/**
 * The smallest view holding the points, with a margin, at least
 * ``minWidth`` degrees wide; the world for none.
 */
export function fitView(points: Point[], minWidth = MIN_WIDTH): View {
    if (points.length === 0) {
        return { ...WORLD_VIEW };
    }
    const lons = points.map(([lon]) => lon);
    const lats = points.map(([, lat]) => lat);
    const [west, east] = [Math.min(...lons), Math.max(...lons)];
    const [south, north] = [Math.min(...lats), Math.max(...lats)];
    const w = clamp(
        Math.max(east - west, 2 * (north - south)) * 1.5,
        minWidth,
        360,
    );
    return keepInside({
        x: (west + east) / 2 - w / 2,
        y: -(south + north) / 2 - w / 4,
        w,
    });
}

function keepInside(view: View): View {
    return {
        x: clamp(view.x, -180, 180 - view.w),
        y: clamp(view.y, -90, 90 - view.w / 2),
        w: view.w,
    };
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

const round = (value: number) => Math.round(value * 100) / 100;

function pathOf(points: Point[], closed: boolean): string {
    if (points.length === 0) {
        return '';
    }
    const [first, ...rest] = points;
    return `M${first[0]} ${-first[1]}${rest.map(([lon, lat]) => `L${lon} ${-lat}`).join('')}${closed ? 'Z' : ''}`;
}

function areaPoints(area: Area): Point[] {
    return area === null
        ? []
        : 'bbox' in area
          ? bboxRing(area.bbox)
          : area.polygon;
}

/**
 * Build the map in ``container``. ``show`` draws the area of the form (or
 * ``showRings`` any rings); ``fit`` zooms on it, to at least ``minFitWidth``
 * degrees. Without ``callbacks``, no drawing tools.
 */
export function createMap(
    container: HTMLElement,
    callbacks?: MapCallbacks,
    minFitWidth = MIN_WIDTH,
) {
    const drawTools = callbacks
        ? /*html*/ `
            <button type="button" class="settings-chip" data-tool="move" title="Drag to move the map; the wheel zooms">Move</button>
            <button type="button" class="settings-chip" data-tool="box" title="Drag a box">Draw box</button>
            <button type="button" class="settings-chip" data-tool="polygon" title="Click the corners; double-click, or click the first corner, to close. Escape cancels, Backspace removes the last corner">Draw polygon</button>`
        : '';
    container.innerHTML = /*html*/ `
        <div class="map-tools" role="toolbar" aria-label="Map">${drawTools}
            <span class="map-spacer"></span>
            <span class="map-cursor"></span>
            <button type="button" class="settings-chip" data-zoom="in" title="Zoom in" aria-label="Zoom in">+</button>
            <button type="button" class="settings-chip" data-zoom="out" title="Zoom out" aria-label="Zoom out">−</button>
            <button type="button" class="settings-chip" data-zoom="fit" title="Show the whole area (or the world)">Fit</button>
        </div>`;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'map-svg');
    svg.setAttribute('tabindex', '0');
    svg.setAttribute('role', 'img');
    svg.setAttribute(
        'aria-label',
        callbacks ? 'World map with the search area' : 'World map',
    );
    const add = (tag: string, attributes: Record<string, string>) => {
        const node = document.createElementNS(SVG, tag);
        for (const [key, value] of Object.entries(attributes)) {
            node.setAttribute(key, value);
        }
        svg.append(node);
        return node;
    };
    add('rect', {
        class: 'map-sea',
        x: '-180',
        y: '-90',
        width: '360',
        height: '180',
    });
    const graticule = [];
    for (let lon = -150; lon < 180; lon += 30) {
        graticule.push(`M${lon} -90V90`);
    }
    for (let lat = -60; lat < 90; lat += 30) {
        graticule.push(`M-180 ${lat}H180`);
    }
    add('path', { class: 'map-graticule', d: graticule.join('') });
    add('path', {
        class: 'map-coast',
        d: WORLD_OUTLINE,
        transform: 'scale(0.1)',
    });
    const areaPath = add('path', { class: 'map-area' });
    const draftPath = add('path', { class: 'map-draft' });
    container.append(svg);

    const cursor = container.querySelector<HTMLElement>('.map-cursor')!;
    let view: View = { ...WORLD_VIEW };
    let tool: MapTool = 'move';
    let corners: Point[] = [];
    let drag:
        | {
              id: number;
              x: number;
              y: number;
              start: Point;
              view: View;
              moved: boolean;
          }
        | undefined;
    let shown: Point[] = [];

    const lonLat = (event: { clientX: number; clientY: number }) =>
        clientToLonLat(
            svg.getBoundingClientRect(),
            view,
            event.clientX,
            event.clientY,
        );

    function setView(next: View) {
        view = next;
        svg.setAttribute(
            'viewBox',
            `${view.x} ${view.y} ${view.w} ${view.w / 2}`,
        );
    }

    function setTool(next: MapTool) {
        tool = next;
        corners = [];
        draftPath.setAttribute('d', '');
        container
            .querySelectorAll<HTMLButtonElement>('[data-tool]')
            .forEach((button) =>
                button.setAttribute(
                    'aria-pressed',
                    String(button.dataset.tool === tool),
                ),
            );
        svg.dataset.tool = tool;
    }

    function finishPolygon() {
        const ring = corners.filter(
            (point, i) =>
                i === 0 ||
                point[0] !== corners[i - 1][0] ||
                point[1] !== corners[i - 1][1],
        );
        if (ring.length >= 3) {
            callbacks?.onPolygon([...ring, ring[0]]);
            setTool('move');
        }
    }

    container
        .querySelector('.map-tools')!
        .addEventListener('click', (event) => {
            const button = (
                event.target as HTMLElement
            ).closest<HTMLButtonElement>('button');
            if (button?.dataset.tool) {
                setTool(button.dataset.tool as MapTool);
            } else if (button?.dataset.zoom === 'fit') {
                setView(fitView(shown, minFitWidth));
            } else if (button?.dataset.zoom) {
                const center: Point = [
                    view.x + view.w / 2,
                    -(view.y + view.w / 4),
                ];
                setView(
                    zoomView(
                        view,
                        button.dataset.zoom === 'in'
                            ? ZOOM_STEP
                            : 1 / ZOOM_STEP,
                        center,
                    ),
                );
            }
        });

    svg.addEventListener(
        'wheel',
        (event) => {
            event.preventDefault();
            setView(
                zoomView(
                    view,
                    event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP,
                    lonLat(event),
                ),
            );
        },
        { passive: false },
    );

    svg.addEventListener('pointerdown', (event) => {
        // No text selection while dragging; keys (Escape, Backspace) still reach the map
        event.preventDefault();
        svg.focus();
        svg.setPointerCapture?.(event.pointerId);
        drag = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY,
            start: lonLat(event),
            view,
            moved: false,
        };
    });

    svg.addEventListener('pointermove', (event) => {
        const point = lonLat(event);
        cursor.textContent = `lon ${point[0].toFixed(2)}, lat ${point[1].toFixed(2)}`;
        if (drag && drag.id === event.pointerId) {
            drag.moved ||=
                Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >
                CLICK_SLOP;
            if (tool === 'box') {
                const [w, s, e, n] = boxOf(drag.start, point);
                draftPath.setAttribute(
                    'd',
                    pathOf(bboxRing([w, s, e, n]), true),
                );
                return;
            }
            if (drag.moved) {
                // Move: the grabbed point stays under the pointer
                const rect = svg.getBoundingClientRect();
                const scale = drag.view.w / rect.width;
                setView(
                    keepInside({
                        x: drag.view.x - (event.clientX - drag.x) * scale,
                        y: drag.view.y - (event.clientY - drag.y) * scale,
                        w: drag.view.w,
                    }),
                );
            }
        } else if (tool === 'polygon' && corners.length > 0) {
            draftPath.setAttribute('d', pathOf([...corners, point], false));
        }
    });

    svg.addEventListener('pointerup', (event) => {
        if (!drag || drag.id !== event.pointerId) {
            return;
        }
        const { start, moved } = drag;
        drag = undefined;
        const point = lonLat(event);
        if (tool === 'box') {
            draftPath.setAttribute('d', '');
            const bbox = boxOf(start, point);
            if (moved && bbox[0] < bbox[2] && bbox[1] < bbox[3]) {
                callbacks?.onBox(bbox);
                setTool('move');
            }
        } else if (tool === 'polygon' && !moved) {
            const rect = svg.getBoundingClientRect();
            const first = corners[0];
            const toPixels = rect.width / view.w;
            if (
                first &&
                corners.length >= 3 &&
                Math.hypot(point[0] - first[0], point[1] - first[1]) *
                    toPixels <
                    CLOSE_DISTANCE
            ) {
                finishPolygon();
                return;
            }
            corners.push([round(point[0]), round(point[1])]);
            draftPath.setAttribute('d', pathOf(corners, false));
        }
    });

    svg.addEventListener('dblclick', () => {
        if (tool === 'polygon') {
            finishPolygon();
        }
    });

    svg.addEventListener('keydown', (event) => {
        if (tool !== 'polygon') {
            return;
        }
        if (event.key === 'Escape') {
            setTool('polygon');
        } else if (event.key === 'Backspace') {
            corners.pop();
            draftPath.setAttribute('d', pathOf(corners, false));
        } else if (event.key === 'Enter') {
            finishPolygon();
        }
    });

    setView(view);
    setTool('move');

    return {
        /** Draw the area of the form. */
        show(area: Area) {
            this.showRings(area === null ? [] : [areaPoints(area)]);
        },
        /** Draw closed rings of [longitude, latitude] (a footprint). */
        showRings(rings: Point[][]) {
            shown = rings.flat();
            areaPath.setAttribute(
                'd',
                rings.map((ring) => pathOf(ring, true)).join(''),
            );
        },
        /** Zoom on what is shown (the world when there is nothing). */
        fit() {
            setView(fitView(shown, minFitWidth));
        },
        get view(): View {
            return view;
        },
    };
}

/** The box between two corners, rounded to 0.01°. */
function boxOf(a: Point, b: Point): Bbox {
    return [
        round(Math.min(a[0], b[0])),
        round(Math.min(a[1], b[1])),
        round(Math.max(a[0], b[0])),
        round(Math.max(a[1], b[1])),
    ];
}
