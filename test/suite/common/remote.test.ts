import * as assert from 'assert';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import {
    datasetLocation,
    isRemoteUri,
    remoteSaveBase,
    remoteUrlError,
} from '../../../src/common/remote';

suite('Remote datasets Test Suite', () => {
    test('accepts https, http, s3 and gs URLs', () => {
        for (const url of [
            'https://data.eodc.eu/collections/EOPF_ZARR/products/x.zarr',
            'http://127.0.0.1:8000/store.zarr',
            's3://mur-sst/zarr-v1',
            'gs://gcp-public-data-arco-era5/ar/store.zarr-v2',
            '  HTTPS://host/store.zarr  ',
        ]) {
            assert.strictEqual(remoteUrlError(url), undefined, url);
        }
    });

    test('explains what is wrong with other text', () => {
        assert.match(remoteUrlError('')!, /Enter a URL/);
        assert.match(remoteUrlError('/home/me/data.zarr')!, /Enter a URL/);
        assert.match(remoteUrlError('https://')!, /Enter a URL/);
        assert.match(
            remoteUrlError('ftp://host/store.zarr')!,
            /"ftp:\/\/" is not supported/,
        );
        assert.match(
            remoteUrlError('file:///home/me/data.zarr')!,
            /"file:\/\/" is not supported/,
        );
        assert.match(
            remoteUrlError('https://edh:T0K3N@data.example.org/x.zarr')!, // pragma: allowlist secret
            /Remove the user and password from the URL/,
        );
    });

    test('the backend gets the URL of a remote store, the path of a file', () => {
        const url = 'https://data.dynamical.org/noaa/gfs/analysis/latest.zarr';
        const remote = vscode.Uri.parse(url, true);
        assert.ok(isRemoteUri(remote));
        assert.strictEqual(datasetLocation(remote), url);

        const s3 = vscode.Uri.parse('s3://mur-sst/zarr-v1', true);
        assert.strictEqual(datasetLocation(s3), 's3://mur-sst/zarr-v1');

        const local = vscode.Uri.file(path.join(os.tmpdir(), 'a.nc'));
        assert.ok(!isRemoteUri(local));
        assert.strictEqual(datasetLocation(local), local.fsPath);
    });

    test('plots of a remote store are saved under its name, in the workspace or home', () => {
        const folder =
            vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir();
        assert.strictEqual(
            remoteSaveBase(vscode.Uri.parse('https://host/a/latest.zarr')),
            path.join(folder, 'latest.zarr'),
        );
        assert.strictEqual(
            remoteSaveBase(vscode.Uri.parse('s3://bucket')),
            path.join(folder, 'bucket'),
        );
    });
});
