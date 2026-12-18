import * as assert from 'assert';
import * as vscode from 'vscode';
import { ExtensionVirtualEnvironmentManagerUI } from '../../../src/python/ExtensionVirtualEnvironmentManagerUI';

/**
 * Manage Extension Virtual Environment: the menu switches to the extension's
 * environment, or away from it, depending on the one in use.
 */
suite('Manage Extension Virtual Environment: switch', () => {
    const originals = {
        getConfiguration: vscode.workspace.getConfiguration,
        showQuickPick: vscode.window.showQuickPick,
        showInformationMessage: vscode.window.showInformationMessage,
        showWarningMessage: vscode.window.showWarningMessage,
        executeCommand: vscode.commands.executeCommand,
    };
    let settings: Record<string, unknown>;
    let menus: { title?: string; labels: string[] }[];
    let pick: string | undefined;
    let warningChoice: string | undefined;
    let executed: unknown[][];
    let refreshes: number;

    setup(() => {
        menus = [];
        executed = [];
        refreshes = 0;
        warningChoice = undefined;
        (vscode.workspace as any).getConfiguration = () => ({
            get: (key: string, fallback: unknown) => settings[key] ?? fallback,
            inspect: (key: string) => ({ globalValue: settings[key] }),
            update: async (key: string, value: unknown) => {
                settings[key] = value;
            },
        });
        (vscode.window as any).showQuickPick = async (
            items: vscode.QuickPickItem[],
            options: vscode.QuickPickOptions,
        ) => {
            menus.push({
                title: options.title,
                labels: items.map((item) => item.label),
            });
            return items.find((item) => item.label === pick);
        };
        (vscode.window as any).showInformationMessage = async () => undefined;
        (vscode.window as any).showWarningMessage = async () => warningChoice;
        (vscode.commands as any).executeCommand = async (
            ...args: unknown[]
        ) => {
            executed.push(args);
        };
    });

    teardown(() => {
        Object.assign(vscode.workspace, {
            getConfiguration: originals.getConfiguration,
        });
        Object.assign(vscode.window, {
            showQuickPick: originals.showQuickPick,
            showInformationMessage: originals.showInformationMessage,
            showWarningMessage: originals.showWarningMessage,
        });
        Object.assign(vscode.commands, {
            executeCommand: originals.executeCommand,
        });
    });

    function ui(): ExtensionVirtualEnvironmentManagerUI {
        const manager = {
            exists: true,
            retrieve: () => ({ isCreated: true, path: '/env' }),
        } as any;
        return new ExtensionVirtualEnvironmentManagerUI(manager, async () => {
            refreshes += 1;
        });
    }

    test('not in use: Use This Environment comes first and turns it on', async () => {
        settings = { 'python.useExtensionOwnEnvironment': false };
        pick = '$(check) Use This Environment';
        await ui().manage();
        assert.strictEqual(
            menus[0].title,
            'Extension Environment (uv): not in use',
        );
        assert.strictEqual(menus[0].labels[0], pick);
        assert.strictEqual(settings['python.useExtensionOwnEnvironment'], true);
    });

    test('in use: Use My Own Interpreter Instead runs Use My Own Python Interpreter', async () => {
        settings = { 'python.useExtensionOwnEnvironment': true };
        pick = '$(arrow-swap) Use My Own Interpreter Instead';
        await ui().manage();
        assert.strictEqual(
            menus[0].title,
            'Extension Environment (uv): in use',
        );
        assert.ok(!menus[0].labels.includes('$(check) Use This Environment'));
        assert.deepStrictEqual(executed, [
            ['scientificDataViewer.selectPythonInterpreter'],
        ]);
    });

    test('an override wins: Use This Environment offers to clear it', async () => {
        settings = {
            'python.useExtensionOwnEnvironment': true,
            'python.overridePythonInterpreter': '/opt/python/bin/python3',
        };
        pick = '$(check) Use This Environment';
        warningChoice = 'Clear Override';
        await ui().manage();
        assert.strictEqual(
            menus[0].title,
            'Extension Environment (uv): not in use',
        );
        assert.strictEqual(
            settings['python.overridePythonInterpreter'],
            undefined,
        );
        // The setting did not change: refreshed by hand
        assert.strictEqual(refreshes, 1);
    });
});
