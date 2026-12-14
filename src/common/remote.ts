import * as vscode from 'vscode';
import * as os from 'os';
import * as path from 'path';

/**
 * Remote Zarr stores, opened by URL (docs/design/REMOTE_ZARR.md). A remote
 * store is a viewer tab whose `vscode.Uri` has one of these schemes; the
 * Python backend reads it (`python/sdv_backend/remote.py`).
 */
export const REMOTE_SCHEMES: readonly string[] = [
    'https',
    'http',
    's3',
    'gs',
    'gcs',
];

/** Shown in the input box: a public store whose maps cost 4 MB each (ERA5). */
export const REMOTE_URL_EXAMPLE =
    'gs://gcp-public-data-arco-era5/ar/1959-2022-full_37-1h-0p25deg-chunk-1.zarr-v2';

/** True when the tab shows a remote store, not a local file or folder. */
export function isRemoteUri(uri: vscode.Uri): boolean {
    return REMOTE_SCHEMES.includes(uri.scheme);
}

/**
 * What the backend opens: the local path, or the URL of a remote store. The
 * fragment of a remote URI only names a group to reveal: it is not sent.
 */
export function datasetLocation(uri: vscode.Uri): string {
    return isRemoteUri(uri)
        ? uri.with({ fragment: '' }).toString(true)
        : uri.fsPath;
}

/**
 * Why `text` cannot be opened as a remote store, or undefined when it can.
 * The input box shows the message while the user types.
 */
export function remoteUrlError(text: string): string | undefined {
    const usage =
        'Enter a URL, e.g. https://host/path/store.zarr or s3://bucket/path/store.zarr';
    const match = /^([a-z][a-z0-9+.-]*):\/\/([^/\s]*)\S*$/i.exec(text.trim());
    if (!match) {
        return usage;
    }
    if (!REMOTE_SCHEMES.includes(match[1].toLowerCase())) {
        return `"${match[1]}://" is not supported: use https://, http://, s3:// or gs://`;
    }
    if (match[2].includes('@')) {
        // It would show in the tab title, Recent, the logs and the open report
        return 'Remove the user and password from the URL: save them with "Add Credentials for a Remote Store..." instead';
    }
    // The host (or bucket) is missing
    return match[2] ? undefined : usage;
}

/**
 * The local path a remote store "has" for saving: its name in the first
 * workspace folder, else in the home folder. Plots and exports of a local
 * file go next to it; those of a remote store go there.
 */
export function remoteSaveBase(uri: vscode.Uri): string {
    const folder =
        vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? os.homedir();
    return path.join(folder, path.posix.basename(uri.path) || uri.authority);
}

/**
 * Ask for the URL of a remote store. The box starts with the clipboard when
 * it holds a usable URL. Returns undefined when the user cancels.
 */
export async function promptRemoteDatasetUri(): Promise<
    vscode.Uri | undefined
> {
    const clipboard = (await vscode.env.clipboard.readText()).trim();
    const text = await vscode.window.showInputBox({
        title: 'Open Remote Dataset (Zarr)',
        prompt: 'URL of a Zarr store: https://, s3:// or gs:// (behind a login: Add Credentials for a Remote Store... first)',
        placeHolder: REMOTE_URL_EXAMPLE,
        value: remoteUrlError(clipboard) === undefined ? clipboard : '',
        ignoreFocusOut: true,
        validateInput: remoteUrlError,
    });
    return text ? vscode.Uri.parse(text.trim(), true) : undefined;
}
