/**
 * The footprint of a STAC Item found in the attributes of a group, for the
 * Footprint section of the viewer (render/footprint.ts). Pure, no DOM.
 *
 * An Item is an object with `type: "Feature"` and a `stac_version`: the
 * attributes themselves, or the value of one attribute (EOPF products keep
 * theirs in `stac_discovery`), also as JSON text (NetCDF attributes cannot
 * hold objects). Its footprint is the outer ring of each polygon of its
 * GeoJSON `geometry` (Polygon, MultiPolygon), else its `bbox`: a `bbox`
 * whose west is east of its east crosses the antimeridian (two boxes). The
 * `bbox` of an EOPF product can be wrong (west and east swapped), hence the
 * geometry first.
 */

export type LonLat = [number, number];

export interface StacFootprint {
    /** Attribute that holds the Item; '' when the attributes are the Item */
    attribute: string;
    id?: string;
    datetime?: string;
    from: 'geometry' | 'bbox';
    /** Closed rings of [longitude, latitude], in degrees */
    rings: LonLat[][];
}

type Json = Record<string, unknown>;

export function stacFootprint(attributes: Json): StacFootprint | null {
    const candidates: Array<[string, unknown]> = [
        ['', attributes],
        ...Object.entries(attributes),
    ];
    for (const [attribute, value] of candidates) {
        const item = asItem(value);
        if (!item) {
            continue;
        }
        const geometry = geometryRings(item.geometry);
        const rings = geometry ?? bboxRings(item.bbox);
        if (!rings) {
            continue;
        }
        const properties = isObject(item.properties) ? item.properties : {};
        const datetime = properties.datetime ?? properties.start_datetime;
        return {
            attribute,
            id: typeof item.id === 'string' ? item.id : undefined,
            datetime: typeof datetime === 'string' ? datetime : undefined,
            from: geometry ? 'geometry' : 'bbox',
            rings,
        };
    }
    return null;
}

function isObject(value: unknown): value is Json {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asItem(value: unknown): Json | null {
    let item = value;
    if (typeof value === 'string' && value.trimStart().startsWith('{')) {
        try {
            item = JSON.parse(value);
        } catch {
            return null;
        }
    }
    return isObject(item) &&
        item.type === 'Feature' &&
        typeof item.stac_version === 'string'
        ? item
        : null;
}

function isLonLat(point: unknown): point is LonLat {
    return (
        Array.isArray(point) &&
        point.length >= 2 &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1]) &&
        Math.abs(point[0]) <= 180 &&
        Math.abs(point[1]) <= 90
    );
}

function ring(points: unknown): LonLat[] | null {
    return Array.isArray(points) && points.length >= 4 && points.every(isLonLat)
        ? points.map(([lon, lat]) => [lon, lat] as LonLat)
        : null;
}

function geometryRings(geometry: unknown): LonLat[][] | null {
    if (!isObject(geometry) || !Array.isArray(geometry.coordinates)) {
        return null;
    }
    const polygons =
        geometry.type === 'Polygon'
            ? [geometry.coordinates]
            : geometry.type === 'MultiPolygon'
              ? geometry.coordinates
              : [];
    const rings = polygons.map((polygon: unknown) =>
        Array.isArray(polygon) ? ring(polygon[0]) : null,
    );
    return rings.length > 0 && rings.every((r) => r !== null)
        ? (rings as LonLat[][])
        : null;
}

function box(west: number, south: number, east: number, north: number) {
    return [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
    ] as LonLat[];
}

function bboxRings(bbox: unknown): LonLat[][] | null {
    if (!Array.isArray(bbox) || (bbox.length !== 4 && bbox.length !== 6)) {
        return null;
    }
    const [west, south, east, north] =
        bbox.length === 4 ? bbox : [bbox[0], bbox[1], bbox[3], bbox[4]];
    if (!isLonLat([west, south]) || !isLonLat([east, north]) || south > north) {
        return null;
    }
    return west <= east
        ? [box(west, south, east, north)]
        : [box(west, south, 180, north), box(-180, south, east, north)];
}
