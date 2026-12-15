import * as assert from 'assert';
import * as vscode from 'vscode';
import {
    cleartextAllowed,
    credentialTarget,
    CredentialStore,
    CREDENTIALS_ENV,
    kindsFor,
} from '../../../src/remote/credentials';

// Fake secrets
const TOKEN = 'T0K3N'; // pragma: allowlist secret
const KEY = 'S3CR3T'; // pragma: allowlist secret

/** VS Code's secret storage, in memory. */
function fakeSecrets(initial: Record<string, string> = {}) {
    const values = new Map(Object.entries(initial));
    const secrets = {
        get: async (key: string) => values.get(key),
        store: async (key: string, value: string) => {
            values.set(key, value);
        },
        delete: async (key: string) => {
            values.delete(key);
        },
        keys: async () => [...values.keys()],
        onDidChange: new vscode.EventEmitter<vscode.SecretStorageChangeEvent>()
            .event,
    } as vscode.SecretStorage;
    return { secrets, values };
}

suite('Remote credentials Test Suite', () => {
    test('a target is a bucket or a server, like the backend', () => {
        // Same cases as test_credential_targets in python/tests/test_remote.py
        assert.strictEqual(
            credentialTarget('s3://my-bucket/a/b.zarr'),
            's3://my-bucket',
        );
        assert.strictEqual(
            credentialTarget('gcs://bucket/x.zarr'),
            'gs://bucket',
        );
        assert.strictEqual(
            credentialTarget('https://me@Data.Example.org:8443/x.zarr'),
            'https://data.example.org:8443',
        );
        assert.strictEqual(
            credentialTarget('http://127.0.0.1:9000/bucket/s.zarr'),
            'http://127.0.0.1:9000',
        );
        assert.strictEqual(
            credentialTarget('  https://data.example.org  '),
            'https://data.example.org',
        );
        assert.strictEqual(credentialTarget('/home/me/x.zarr'), undefined);
        assert.strictEqual(credentialTarget('file:///x.zarr'), undefined);
        assert.strictEqual(credentialTarget('data.example.org'), undefined);
    });

    test('a backend run gets the credentials of its target only', async () => {
        const store = new CredentialStore(fakeSecrets().secrets);
        const token = {
            target: 'https://data.example.org',
            kind: 'token' as const,
            secret: TOKEN,
        };
        const keys = {
            target: 's3://bucket',
            kind: 's3' as const,
            user: 'AKIA',
            secret: KEY,
        };
        await store.save(token);
        await store.save(keys);

        assert.deepStrictEqual(
            await store.environmentFor('https://DATA.example.org/a/x.zarr'),
            { [CREDENTIALS_ENV]: JSON.stringify(token) },
        );
        assert.deepStrictEqual(
            await store.environmentFor('s3://bucket/x.zarr'),
            { [CREDENTIALS_ENV]: JSON.stringify(keys) },
        );
        assert.deepStrictEqual(
            await store.environmentFor('https://other.example.org/x.zarr'),
            {},
        );
        assert.deepStrictEqual(
            await store.environmentFor('s3://bucket-2/x.zarr'),
            {},
        );
        assert.deepStrictEqual(
            await store.environmentFor('/home/me/x.zarr'),
            {},
        );
    });

    test('saving replaces the credentials of a target, removing deletes them', async () => {
        const store = new CredentialStore(fakeSecrets().secrets);
        const target = 'https://data.example.org';
        await store.save({ target, kind: 'token', secret: TOKEN });
        await store.save({ target, kind: 'basic', user: 'me', secret: KEY });
        await store.save({ target: 's3://bucket', kind: 's3', secret: KEY });

        assert.deepStrictEqual(
            (await store.list()).map((c) => [c.target, c.kind, c.secret]),
            [
                [target, 'basic', KEY],
                ['s3://bucket', 's3', KEY],
            ],
        );
        await store.remove(target);
        assert.deepStrictEqual(
            (await store.list()).map((c) => c.target),
            ['s3://bucket'],
        );
    });

    test('unreadable saved credentials send nothing', async () => {
        const { secrets } = fakeSecrets({
            'scientificDataViewer.remoteCredentials': '{not json',
        });
        const store = new CredentialStore(secrets);

        assert.deepStrictEqual(await store.list(), []);
        assert.deepStrictEqual(
            await store.environmentFor('https://data.example.org/x.zarr'),
            {},
        );
    });

    test('a token or a password goes over http:// to this machine only', () => {
        assert.ok(cleartextAllowed('https://data.example.org'));
        assert.ok(cleartextAllowed('http://127.0.0.1:8765'));
        assert.ok(cleartextAllowed('http://localhost:8765'));
        assert.ok(cleartextAllowed('http://[::1]:8765'));
        assert.ok(!cleartextAllowed('http://data.example.org'));
        // S3 keys only sign the requests: the one kind offered there
        assert.deepStrictEqual(kindsFor('http://data.example.org:9000'), [
            's3',
        ]);
        assert.deepStrictEqual(kindsFor('http://127.0.0.1:9000'), [
            'token',
            'basic',
            's3',
        ]);
    });
});
