import * as vscode from 'vscode';
import {
    curlCommand,
    DEFAULT_FORM,
    pythonSnippet,
    Queryables,
    SearchForm,
    SearchRequest,
    searchUrl,
} from '../shared/cql2';
import { WEBVIEW_STYLESHEET } from '../panel/WebviewAssets';

/**
 * The advanced search of a STAC collection, in an editor tab
 * (docs/design/REMOTE_SEARCH.md § 3.2): the page (src/panel/webview/
 * searchPage.ts) edits the form and the CQL2 text; this side builds the GET
 * request, runs it through the Remote Data view and copies it as Python or
 * curl. One tab per collection.
 */

/** The page's bundle (scripts/build-webview.mjs), relative to the extension root. */
export const SEARCH_SCRIPT = ['out', 'webview', 'search.js'];
const PANEL_TYPE = 'scientificDataViewer.remoteSearch';
// Proxies and servers cut long URLs; a polygon of ~250 corners reaches it
const MAX_URL_LENGTH = 8000;

/** The collection a search panel searches. */
export interface SearchTarget {
    /** One panel per key: catalog URL and collection id */
    key: string;
    title: string;
    catalogName: string;
    catalogUrl: string;
    collectionId: string;
    /** The GET search link of the catalog */
    searchHref: string;
    queryables: Queryables;
}

/** Runs the search URL, shows the results in the tree; returns the status line. */
export type RunSearch = (
    url: string,
    request: SearchRequest,
    form: SearchForm,
) => Promise<string>;

type PageMessage =
    | { type: 'ready' }
    | { type: 'search'; request: SearchRequest; form: SearchForm }
    | { type: 'copy'; format: 'python' | 'curl'; request: SearchRequest };

const panels = new Map<
    string,
    { panel: vscode.WebviewPanel; setForm: (form: SearchForm) => void }
>();

/**
 * Open the search tab of a collection, or bring it to the front; ``form``
 * replaces the one shown (default form for a new tab).
 */
export function openSearchPanel(
    extensionUri: vscode.Uri,
    target: SearchTarget,
    form: SearchForm | undefined,
    run: RunSearch,
): void {
    const open = panels.get(target.key);
    if (open) {
        open.panel.reveal();
        if (form) {
            open.setForm(form);
        }
        return;
    }
    const asset = (segments: string[]) =>
        vscode.Uri.joinPath(extensionUri, ...segments);
    const panel = vscode.window.createWebviewPanel(
        PANEL_TYPE,
        `Search: ${target.title}`,
        vscode.ViewColumn.Active,
        // Kept when hidden, like the viewer: a new page would start again from `init`
        {
            enableScripts: true,
            retainContextWhenHidden: true,
            localResourceRoots: [
                asset(SEARCH_SCRIPT.slice(0, -1)),
                asset(WEBVIEW_STYLESHEET.slice(0, -1)),
            ],
        },
    );
    const webview = panel.webview;
    webview.html = searchPageHtml({
        src: webview.asWebviewUri(asset(SEARCH_SCRIPT)).toString(),
        stylesheet: webview.asWebviewUri(asset(WEBVIEW_STYLESHEET)).toString(),
        cspSource: webview.cspSource,
    });
    const post = (message: unknown) => void webview.postMessage(message);
    const status = (text: string, error = false) =>
        post({ type: 'status', text, error });
    panels.set(target.key, {
        panel,
        setForm: (next) => post({ type: 'setForm', form: next }),
    });
    panel.onDidDispose(() => panels.delete(target.key));
    webview.onDidReceiveMessage(async (message: PageMessage) => {
        switch (message.type) {
            case 'ready':
                post({
                    type: 'init',
                    title: target.title,
                    catalog: target.catalogName,
                    queryables: target.queryables,
                    form: form ?? DEFAULT_FORM,
                });
                return;
            case 'search': {
                const url = searchUrl(
                    target.searchHref,
                    target.collectionId,
                    message.request,
                );
                if (url.length > MAX_URL_LENGTH) {
                    status(
                        `The request is ${Math.ceil(url.length / 1000)} kB long, above 8 kB: servers may cut it. Use a polygon with fewer corners.`,
                        true,
                    );
                    return;
                }
                try {
                    status(await run(url, message.request, message.form));
                } catch (error) {
                    status(
                        `Search failed: ${error instanceof Error ? error.message : error}`,
                        true,
                    );
                }
                return;
            }
            case 'copy': {
                await vscode.env.clipboard.writeText(
                    copyText(target, message.request, message.format),
                );
                status(
                    message.format === 'python'
                        ? 'Copied as Python (pystac-client).'
                        : 'Copied as curl.',
                );
                return;
            }
        }
    });
}

/** The search as Python (pystac-client) or as a curl command. */
export function copyText(
    target: SearchTarget,
    request: SearchRequest,
    format: 'python' | 'curl',
): string {
    return format === 'python'
        ? pythonSnippet(target.catalogUrl, target.collectionId, request)
        : curlCommand(
              searchUrl(target.searchHref, target.collectionId, request),
          );
}

/**
 * The page: its script and the viewer's stylesheet, under a Content Security
 * Policy without remote resources (the page builds its markup and adds an
 * inline style). ``inline`` puts the script in the page, for tests.
 */
export function searchPageHtml(
    script:
        | { src: string; stylesheet: string; cspSource: string }
        | { inline: string },
): string {
    const head =
        'src' in script
            ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${script.cspSource} 'unsafe-inline'; script-src ${script.cspSource};"><link rel="stylesheet" href="${script.stylesheet}">`
            : '';
    const body =
        'src' in script
            ? `<script src="${script.src}"></script>`
            : `<script>${script.inline.replace(/<\/script/gi, '<\\/script')}</script>`;
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8">${head}</head><body>${body}</body></html>`;
}
