import { StacObject } from '../../../src/remote/stac';

/** An EOPF Sentinel-2 item: the product root and nodes inside it (as of 2026-11). */
export const EOPF_ITEM: StacObject = {
    type: 'Feature',
    id: 'S2A_MSIL2A_20261029T102051_N0513_R065_T32TLP_20261029T164815',
    properties: {
        datetime: '2026-10-29T10:20:51.024000Z',
        'eo:cloud_cover': 0.02251,
        platform: 'sentinel-2a',
    },
    assets: {
        B04_10m: {
            href: 'https://data.eodc.eu/p/S2A.zarr/measurements/reflectance/r10m/b04',
            type: 'application/vnd+zarr',
            roles: ['data', 'reflectance'],
        },
        SR_10m: {
            href: 'https://data.eodc.eu/p/S2A.zarr/measurements/reflectance/r10m',
            type: 'application/vnd+zarr',
            roles: ['data', 'reflectance', 'dataset'],
        },
        product: {
            href: 'https://data.eodc.eu/p/S2A.zarr',
            type: 'application/vnd+zarr',
            roles: ['data', 'metadata'],
        },
        zipped_product: {
            href: 'https://data.eodc.eu/p/S2A.zarr.zip',
            type: 'application/zip',
        },
    },
};
