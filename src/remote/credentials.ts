import * as vscode from 'vscode';
import { Logger } from '../common/Logger';
import { REMOTE_SCHEMES } from '../common/remote';

/**
 * Credentials of remote stores behind a login (docs/design/REMOTE_ZARR.md
 * § 10.5). They live in VS Code's secret storage (the OS keychain), never in
 * the settings. A backend run gets those of its store's target only, in the
 * environment variable CREDENTIALS_ENV (python/sdv_backend/remote.py).
 */
export interface RemoteCredentials {
    /** `s3://bucket`, `gs://bucket` or `https://host[:port]` (credentialTarget) */
    target: string;
    /** Bearer token, user and password (HTTP Basic), or S3 access keys */
    kind: CredentialKind;
    /** HTTP Basic user, or S3 access key id */
    user?: string;
    /** Token, password or S3 secret access key */
    secret: string;
    /** S3 only; empty: the bucket's region on AWS, us-east-1 elsewhere */
    region?: string;
}

export type CredentialKind = 'token' | 'basic' | 's3';

export const CMD_ADD_REMOTE_CREDENTIALS =
    'scientificDataViewer.remote.addCredentials';
export const CMD_REMOVE_REMOTE_CREDENTIALS =
    'scientificDataViewer.remote.removeCredentials';
export const CREDENTIALS_ENV = 'SDV_REMOTE_CREDENTIALS';
const SECRET_KEY = 'scientificDataViewer.remoteCredentials'; // pragma: allowlist secret

const KIND_LABELS: Record<CredentialKind, string> = {
    token: 'Token',
    basic: 'User and password',
    s3: 'S3 access keys',
};

const KIND_DETAILS: Record<CredentialKind, string> = {
    token: 'Sent as the header Authorization: Bearer <token>',
    basic: 'HTTP Basic authentication',
    s3: 'Requests signed with an access key id and a secret key (S3-compatible service at this address)',
};

/**
 * What credentials are saved for, from a store URL: its bucket (`s3://`,
 * `gs://`) or its server (`https://host[:port]`), never a path. Same rule as
 * `credential_target` in the backend. Undefined when it is not a remote URL.
 */
export function credentialTarget(url: string): string | undefined {
    const match = /^([a-z][a-z0-9+.-]*):\/\/(?:[^@/?#]*@)?([^/?#\s]+)/i.exec(
        url.trim(),
    );
    if (!match) {
        return undefined;
    }
    const scheme = match[1].toLowerCase();
    if (!REMOTE_SCHEMES.includes(scheme)) {
        return undefined;
    }
    return `${scheme === 'gcs' ? 'gs' : scheme}://${match[2].toLowerCase()}`;
}

/** The credentials saved in VS Code's secret storage, by target. */
export class CredentialStore {
    constructor(private readonly secrets: vscode.SecretStorage) {}

    private async all(): Promise<Record<string, RemoteCredentials>> {
        try {
            return JSON.parse((await this.secrets.get(SECRET_KEY)) ?? '{}');
        } catch {
            return {};
        }
    }

    async list(): Promise<RemoteCredentials[]> {
        return Object.values(await this.all());
    }

    async save(credentials: RemoteCredentials): Promise<void> {
        const all = await this.all();
        all[credentials.target] = credentials;
        await this.secrets.store(SECRET_KEY, JSON.stringify(all));
    }

    async remove(target: string): Promise<void> {
        const all = await this.all();
        delete all[target];
        await this.secrets.store(SECRET_KEY, JSON.stringify(all));
    }

    /** What a backend run for `url` adds to its environment: the credentials of its target, if any. */
    async environmentFor(url: string): Promise<Record<string, string>> {
        const target = credentialTarget(url);
        const credentials = target ? (await this.all())[target] : undefined;
        return credentials
            ? { [CREDENTIALS_ENV]: JSON.stringify(credentials) }
            : {};
    }
}

/**
 * False for an `http://` server on another machine: a token or a password
 * would cross the network in clear text (S3 keys only sign the requests).
 * Same rule as `cleartext_allowed` in the backend.
 */
export function cleartextAllowed(target: string): boolean {
    if (!target.startsWith('http://')) {
        return true;
    }
    const host = new URL(target).hostname.replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '::1' || host.startsWith('127.');
}

/** The kinds that make sense for a target: S3 keys for a bucket, a token for Google Cloud. */
export function kindsFor(target: string): CredentialKind[] {
    if (target.startsWith('s3://') || !cleartextAllowed(target)) {
        return ['s3'];
    }
    if (target.startsWith('gs://')) {
        return ['token'];
    }
    return ['token', 'basic', 's3'];
}

function ask(
    title: string,
    prompt: string,
    options: Partial<vscode.InputBoxOptions> = {},
): Thenable<string | undefined> {
    return vscode.window.showInputBox({
        title,
        prompt,
        ignoreFocusOut: true,
        ...options,
    });
}

/**
 * Ask for the credentials of a store and save them. `location`: the URL of
 * the store the viewer failed to open (its target is proposed). Resolves to
 * true when credentials were saved.
 */
export async function promptAddCredentials(
    store: CredentialStore,
    location?: string,
): Promise<boolean> {
    const title = 'Add Credentials for a Remote Store';
    const text = await ask(
        title,
        'Bucket (s3://bucket, gs://bucket) or server (https://host) of the store: the credentials are sent there only',
        {
            value: (location && credentialTarget(location)) ?? '',
            placeHolder: 's3://my-bucket or https://data.example.org',
            validateInput: (value) =>
                credentialTarget(value)
                    ? undefined
                    : 'Enter s3://bucket, gs://bucket, https://host or the URL of the store',
        },
    );
    const target = text ? credentialTarget(text) : undefined;
    if (!target) {
        return false;
    }
    if (!cleartextAllowed(target)) {
        void vscode.window.showWarningMessage(
            `Over http://, only S3 keys can be saved for ${target}: a token or a password would cross the network in clear text. Use https:// for them.`,
        );
    }
    const kinds = kindsFor(target);
    const kind =
        kinds.length === 1
            ? kinds[0]
            : (
                  await vscode.window.showQuickPick(
                      kinds.map((value) => ({
                          value,
                          label: KIND_LABELS[value],
                          detail: KIND_DETAILS[value],
                      })),
                      { title: `${title}: ${target}`, ignoreFocusOut: true },
                  )
              )?.value;
    if (!kind) {
        return false;
    }
    const credentials = await askFields(`${title}: ${target}`, target, kind);
    if (!credentials) {
        return false;
    }
    await store.save(credentials);
    Logger.info(
        `🔑 Credentials saved for ${target} (${KIND_LABELS[kind].toLowerCase()})`,
    );
    void vscode.window.showInformationMessage(
        `Credentials saved for ${target}, in VS Code's secret storage. They are sent to this ${target.startsWith('http') ? 'server' : 'bucket'} only.`,
    );
    return true;
}

async function askFields(
    title: string,
    target: string,
    kind: CredentialKind,
): Promise<RemoteCredentials | undefined> {
    const required = (value: string) => (value.trim() ? undefined : 'Required');
    if (kind === 'token') {
        const secret = await ask(title, 'Token', {
            password: true,
            validateInput: required,
        });
        return secret ? { target, kind, secret: secret.trim() } : undefined;
    }
    const user = await ask(title, kind === 's3' ? 'Access key id' : 'User', {
        validateInput: required,
    });
    if (!user) {
        return undefined;
    }
    const secret = await ask(
        title,
        kind === 's3' ? 'Secret access key' : 'Password',
        { password: true, validateInput: required },
    );
    if (!secret) {
        return undefined;
    }
    if (kind === 'basic') {
        return { target, kind, user: user.trim(), secret };
    }
    const region = await ask(
        title,
        'Region (optional): empty for the bucket\'s own region on AWS, "us-east-1" on other services',
        { placeHolder: 'e.g. eu-west-1' },
    );
    if (region === undefined) {
        return undefined;
    }
    return {
        target,
        kind,
        user: user.trim(),
        secret: secret.trim(),
        region: region.trim() || undefined,
    };
}

/** Ask which saved credentials to delete. */
export async function promptRemoveCredentials(
    store: CredentialStore,
): Promise<void> {
    const saved = await store.list();
    if (saved.length === 0) {
        void vscode.window.showInformationMessage(
            'No credentials are saved for remote stores.',
        );
        return;
    }
    const picked = await vscode.window.showQuickPick(
        saved.map((credentials) => ({
            label: credentials.target,
            description: KIND_LABELS[credentials.kind],
        })),
        { title: 'Remove Credentials for a Remote Store' },
    );
    if (!picked) {
        return;
    }
    await store.remove(picked.label);
    Logger.info(`🔑 Credentials removed for ${picked.label}`);
    void vscode.window.showInformationMessage(
        `Credentials removed for ${picked.label}.`,
    );
}

export function registerCredentialCommands(
    store: CredentialStore,
): vscode.Disposable[] {
    return [
        vscode.commands.registerCommand(
            CMD_ADD_REMOTE_CREDENTIALS,
            (location?: string) =>
                promptAddCredentials(
                    store,
                    typeof location === 'string' ? location : undefined,
                ),
        ),
        vscode.commands.registerCommand(CMD_REMOVE_REMOTE_CREDENTIALS, () =>
            promptRemoveCredentials(store),
        ),
    ];
}
