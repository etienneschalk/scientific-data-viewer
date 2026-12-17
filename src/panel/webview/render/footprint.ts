import { joinId } from '../../../shared/ids';
import { LonLat, StacFootprint } from '../../../shared/stacFootprint';
import { createMap } from '../searchMap';
import { escapeHtml } from '../util';

/**
 * The Footprint section of a group card whose attributes hold a STAC Item
 * (shared/stacFootprint.ts): where the data is, on the world map of the
 * Advanced Search (searchMap.ts, offline coastlines), without drawing tools.
 */

/** Width in degrees of the first view: enough land around a 100 km tile. */
const FOOTPRINT_VIEW_WIDTH = 20;

const degrees = (value: number) => `${Math.round(value * 100) / 100}°`;

export function renderFootprint(
    footprint: StacFootprint,
    groupName: string,
): string {
    const points: LonLat[] = footprint.rings.flat();
    const lons = points.map(([lon]) => lon);
    const lats = points.map(([, lat]) => lat);
    const where = footprint.attribute
        ? /*html*/ `the attribute <code>${escapeHtml(footprint.attribute)}</code>`
        : 'the attributes of this group';
    const what = [
        footprint.id ? /*html*/ `<code>${escapeHtml(footprint.id)}</code>` : '',
        footprint.datetime ? escapeHtml(footprint.datetime) : '',
    ]
        .filter(Boolean)
        .join(', ');
    return /*html*/ `
        <p class="muted-text">The ${footprint.from} of the STAC Item in ${where}${what ? ` (${what})` : ''}: longitude ${degrees(Math.min(...lons))} to ${degrees(Math.max(...lons))}, latitude ${degrees(Math.min(...lats))} to ${degrees(Math.max(...lats))}. Drag to move, the wheel zooms.</p>
        <div class="map footprint-map" id="${escapeHtml(joinId(['data-group', groupName, 'footprint-map']))}" data-group="${escapeHtml(groupName)}"></div>`;
}

/** Build the maps of the Footprint sections in ``container``. */
export function mountFootprints(
    container: HTMLElement,
    footprintOf: (groupName: string) => StacFootprint | null,
): void {
    container
        .querySelectorAll<HTMLElement>('.footprint-map')
        .forEach((element) => {
            const footprint = footprintOf(element.dataset.group ?? '');
            if (!footprint) {
                return;
            }
            const map = createMap(element, undefined, FOOTPRINT_VIEW_WIDTH);
            map.showRings(footprint.rings);
            map.fit();
        });
}
