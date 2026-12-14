# Recipes

Step-by-step guides for the changes that touch several files. Each recipe lists the files in the order to change them, what to regenerate and what to check; the example commits are named by subject, so `git log --grep "<subject>"` finds them.

## Steps common to every recipe

Every recipe below ends with these steps. They are not repeated in each recipe.

1. Document the change in the same commit: an entry under `## [<ver>] - UNRELEASED` in `CHANGELOG.md`, a section in `docs/RELEASE_NOTES_<ver>.md`, a row and the commit subject in `docs/v<major.minor>/PR_SUMMARY_<ver>.md`, and a test in the manual test plan when a person must check the change by eye. See [Document every task](conventions.md#document-every-task).
2. Update the maintained page that describes what you changed: `docs/user/` for what users see, `docs/developer/` and `docs/agents/` for the code. The table in [Keeping this knowledge base true](../agents/README.md#keeping-this-knowledge-base-true) says which page covers what.
3. Regenerate the generated files the recipe names: README.md (`python scripts/generate_readme.py --no-timestamp`) and `docs/architecture/` (`.venv/bin/python scripts/architecture/generate.py`). Never edit them by hand ([Generated files](conventions.md#generated-files)).
4. Format and check:

```bash
source ~/.nvm/nvm.sh && nvm use
npm run compile && npm run typecheck && npm run lint
.venv/bin/python -m pytest python/tests
env -u ELECTRON_RUN_AS_NODE npm test          # opens VS Code: needs a display
.venv/bin/python scripts/architecture/generate.py --check
.venv/bin/python scripts/paranoia/checks.py docs
pre-commit run --files <changed files>
```

`./paranoia.sh --quick` runs most of these in about 5 minutes. [Testing](testing.md#what-to-run-when) says which layer to run for which change.

## Add a setting

A setting is declared in `package.json`, read in one place (`src/common/config.ts`), then used by the host, the webview or the backend.

1. `package.json`, `contributes.configuration.properties`: add `scientificDataViewer.<name>` with `type`, `default`, `order` (its position in the Settings editor, next to related settings), `description` and `markdownDescription`. Say in the description when the value applies: most settings apply "at the next load or **Refresh** of a viewer". Add `"scope": "machine"` when the value names a program to run, options passed to it or URLs the extension requests, as `python.overridePythonInterpreter`, `engineBackendKwargs` and `remote.catalogs` do: VS Code then ignores workspace values, so a cloned repository cannot set it.
2. `src/common/config.ts`: a key constant, a default constant equal to the `package.json` default, and a getter that returns `getWorkspaceConfig().get(KEY, DEFAULT)`. A machine-scoped setting is read with `inspect(KEY)?.globalValue` (user settings only), as `getOverridePythonInterpreter` does. No other file calls `vscode.workspace.getConfiguration` ([Settings through `config.ts`](conventions.md#settings-through-configts)).
3. Use the value where it is needed:
   - Webview: add it to the object returned by `getExtensionConfigForWebview()`. `UIController` sends that object in every `dataLoaded` event (`extension.extensionConfig`), and `src/panel/webview/render/dataInfo.ts` passes it to the renderers.
   - Backend: call the getter in `src/python/DataProcessor.ts` and pass the value to `buildGetDataInfoCliArgs` or `buildCreatePlotCliArgs`, which turn it into a CLI flag (`facetgridFigsize` becomes `--facetgrid-figsize`). Then follow [Add a backend CLI flag](#add-a-backend-cli-flag).
   - Host: call the getter where the value is used. `handlerOnDidChangeConfiguration` in `src/extension.ts` reacts at once only to the two interpreter settings (`python.overridePythonInterpreter`, `python.useExtensionOwnEnvironment`); a new setting applies at the next load unless you add it there.
4. `docs/documentation.json`: add the key to the `keys` of one `settingsGroups` entry. The README generator warns about a setting that is in no group.
5. Tests: `test/suite/config.test.ts` (the getter returns the right type, and the default in `package.json` is the one the code uses, through `getPackageJsonDefaults()`); `test/suite/ui/webviewScript.test.ts` when the page changes.
6. User docs: `docs/user/settings.md`.

Regenerate README.md: it lists every setting.

Examples: "feat(viewer): Expand All leaves the Xarray Encoding sections closed, setting expandAllIncludesXarrayEncoding" (webview setting, 15 files with the release docs); "feat: add facetgridFigsize setting for faceted xarray plots" (backend setting).

## Add a command

1. `package.json`:
   - `contributes.commands`: `command` (`scientificDataViewer.<name>`), `title`, `category` (`Scientific Data Viewer`) and `description`. The README generator warns when a command shown in the Command Palette or the explorer menu has no description.
   - `contributes.menus.commandPalette`: an entry with a `when` clause; `"when": "false"` hides a command that only the webview or the outline runs. Add `explorer/context` or `view/title` entries if the command belongs in those menus.
2. `src/common/config.ts`: `export const CMD_<NAME> = 'scientificDataViewer.<name>';`.
3. `src/extension.ts`: `vscode.commands.registerCommand(CMD_<NAME>, commandHandler<Name>(...))` in the `context.subscriptions.push(...)` list. The handler is a `commandHandler<Name>` factory that receives what it needs (`commandHandlerOpenSampleFile(context)`); long handlers live in their own module (`src/onboarding/sampleFile.ts`). The commands of a feature with its own module can be registered there and returned as disposables, as `registerRemoteDataView` and `registerCredentialCommands` in `src/remote/` do.
4. No activation event: `activationEvents` lists only `onLanguage:*`, and since VS Code 1.74 (the `engines.vscode` minimum) a contributed command activates the extension when it runs.
5. A command the webview runs (`executeCommand` request) must also be in `WEBVIEW_ALLOWED_COMMANDS` of `src/panel/UIController.ts`; the host refuses every other command. If it takes arguments, do not pass the webview's: build them on the host, as the `scientificDataViewer.remote.addCredentials` case of `handleExecuteCommand` does with the panel's store.
6. Tests: a test of the handler in `test/suite/` (`test/suite/onboarding/sampleFile.test.ts`). The "Commands should be registered" test of `test/suite/extension.test.ts` only logs a missing command, it does not fail.
7. User docs: `docs/user/commands.md`.

Regenerate README.md (it lists the commands) and `docs/architecture/`: the processes figure prints the number of commands of `package.json`.

Example: "feat(onboarding): add a Getting Started walkthrough and an Open Sample File command".

## Add a plot control

A plot control is one entry of the webview table, one field of the plot request, one CLI flag and one backend option. Start with the backend, so the flag exists when the webview sends it.

1. `python/sdv_backend/plotting/options.py`: a field of `PlotOptions` with its default, and its line in the docstring (one field per CLI flag).
2. `python/sdv_backend/cli.py`: `parser.add_argument("--<flag>", ...)` in `build_parser`, and the field in `_plot_options`.
3. The plotting code that reads `options.<field>`: `plotting/api.py`, `plotting/draw.py`, `plotting/kwargs.py`, or a new module (`python/sdv_backend/plotting/norm.py` for the log scale). If the line above the plot should name the choice, add a role in `python/sdv_backend/plotting/layout.py`, in `PlotLayoutRole` of `src/shared/plotLayout.ts` and in `LAYOUT_ROLE_PARAMETERS` of `src/panel/webview/plotParams.ts`.
4. `src/types.ts`: the field in `PlotOptions`.
5. `src/python/DataProcessor.ts`, `buildCreatePlotCliArgs`: add the flag when the value is set (text values go through the list of `[flag, value]` pairs, as `['--norm', plot.norm?.trim()]`).
6. `src/panel/webview/plotParams.ts`: an entry in `PLOT_PARAMETERS`:

| Field                    | Meaning                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------- |
| `key`                    | name of the `PlotOptions` field sent in the plot request                           |
| `label`, `hint`, `title` | xarray name shown above the control, short help after it, full help in the tooltip |
| `kind`                   | `dimension`, `bool`, `int`, `float`, `text`, `colWrap` or `choice`                 |
| `group`                  | fieldset: `Facets`, `Axes`, `Color`, `Flags` or `Figure`                           |
| `default`                | `bool` only: a checkbox value is always sent                                       |
| `min`, `positive`        | number limits, checked while typing                                                |
| `choices`, `emptyLabel`  | `choice` only: the values, and the label of the empty value (`linear` for `norm`)  |
| `placeholder`            | example shown in an empty text box                                                 |

The settings editor, the levels (variable, group, file), the outline of changed fields and the request payload all read this table: no other webview file needs a change. `UIController.handleCreatePlot` passes `PlotOptions` to `DataProcessor` unchanged.

7. Tests: a Python test of the behaviour (`python/tests/test_plot_norm.py`), value parsing in `python/tests/test_cli_option_values.py`, the flag built in `test/suite/dataProcessor.test.ts`, the control and the sent value in `test/suite/ui/webviewScript.test.ts`.
8. Regression material: a case in `PLOT_CASES` of `python/tools/golden_snapshots.py`, a gallery case in `python/non_regression_test_plot.py`, a check in `scripts/qa/webview/controls.mjs`, and, when the control changes the layout, a scenario in `SCEN` of `scripts/qa/backend/diff_scen.py`.
9. Docs: `docs/PLOTTING.md`, `docs/user/plotting.md`, and the list of plot parameters in `docs/documentation.json` (README features and the Dimension Slices section).

Regenerate README.md, and `docs/architecture/` when you add a backend module (the backend packages figure lists them).

Example: "feat(plotting): log color scale, the norm plot control" (33 files with its sample file, gallery case and release docs).

## Add a webview message

The webview and the host talk through requests (the webview asks, the host answers once) and events (the host tells). Both lists are in `src/panel/communication/MessageTypes.ts`.

1. `src/panel/communication/MessageTypes.ts`: a request in `Requests` as `name: [payload, result]` (`setRawMode: [{ raw: boolean }, void]`), or an event in `Events` as `name: payload`. The host `MessageBus` is typed by these maps; the webview `sendRequest` takes a plain string, so the names must match by hand.
2. Host: for a request, `bus.handle('<name>', (payload) => ...)` in `UIController.setupMessageHandlers`; for an event, `this.messageBus.emit('<name>', payload)` where it happens.
3. Webview: for a request, a method of `WebviewMessageBus` in `src/panel/webview/bus.ts` that calls `this.sendRequest('<name>', payload, { timeout })`. The default timeout is 60 s; pass `timeout: null` when the answer waits for the user or a reload (`setRawMode` reloads the file). For an event, `messageBus.onEvent('<name>', ...)` in `src/panel/webview/main.ts`. A button calls the request through a `data-action` attribute and an entry of the `ACTIONS` map of `main.ts`, never an inline handler: the Content-Security-Policy blocks them (see [Webview](webview.md#one-listener-no-inline-handlers)).
4. Exported pages: an exported page opened in a browser has no host (`messageBus.isDegradedMode`) and every request fails. Hide or disable the control there, as "feat(viewer): an exported page hides Reopen raw / Reopen decoded in a browser" does.
5. `scripts/architecture/content.py`: a one-line note in `REQUEST_NOTES` or `EVENT_NOTES`. `generate.py --check` fails on a message without a note, and on a note whose message no longer exists.
6. Tests: the host answer in `test/suite/ui/UIController.test.ts`; the webview side in `test/suite/ui/webviewScript.test.ts`, where `WebviewHarness` loads the real page in jsdom and records the posted requests (`harness.requests('<name>')`).
7. Docs: the message tables of [Protocols](../agents/protocols.md#webview-and-extension-host-messages).

Regenerate `docs/architecture/`: it draws every message.

Example: the `setRawMode` request in "feat(decoding): show and control how files are decoded (v0.14.0)".

## Add a backend CLI flag

The extension runs `python/get_data_info.py` in mode `info` or `plot`; one argparse parser serves both modes.

1. `python/sdv_backend/cli.py`: `parser.add_argument(...)` in `build_parser`. A flag that changes how the file is opened or decoded goes in `_add_decoding_arguments`, which both modes share. Copy the value to the options in `_info_options`, `_plot_options` or `_decoding_options`. `parse_cli_args` joins each value option with the token after it, so values that start with `-` (`--vmin -1e-7`) work without extra code.
2. The options dataclass: `InfoOptions` in `python/sdv_backend/info/options.py`, `PlotOptions` in `python/sdv_backend/plotting/options.py` or `DecodingOptions` in `python/sdv_backend/decoding.py`.
3. The code that uses the option. It must run on Python 3.10 with xarray 2024.10 ([Python compatibility](conventions.md#python-compatibility-310-and-xarray-202410)).
4. `src/python/DataProcessor.ts`: the field in `GetDataInfoCliOptions`, `CreatePlotCliOptions` or `DecodingCliOptions`, and the flag in `buildGetDataInfoCliArgs`, `buildCreatePlotCliArgs` or `pushDecodingCliArgs`. These builders are exported for the unit tests.
5. Golden snapshots: an `INFO_VARIANTS` entry for an info flag, a `PLOT_CASES` entry for a plot flag, in `python/tools/golden_snapshots.py`. The extension always runs the backend of its own release, but `paranoia.sh` compares with the backend of the last release, which rejects options it does not know (argparse, exit code 2). If the extension passes the flag on every info call, add it to `INFO_DEFAULT_FLAGS` (it mirrors the defaults of `buildGetDataInfoCliArgs`): the comparison then retries without it instead of marking the cases not comparable.
6. Tests: `python/tests/test_cli_option_values.py` (values parsed), `python/tests/test_cli_errors.py` (a wrong value gives a JSON error, not a crash), `test/suite/dataProcessor.test.ts` (the flag is built).
7. Docs: the [CLI flags](../agents/protocols.md#cli-flags) table of Protocols (every flag, with the setting or control that feeds it) and [Python backend](python-backend.md).

Examples: `--raw` and the other decoding flags in "feat(decoding): show and control how files are decoded (v0.14.0)"; `--flag-select`, `--flag-combine` and `--hide-flags` in "feat(flags): choose flags by name, combine bit flags, hide points flagged by ancillary_variables (P3, P4)".

## Support a new format or engine

A new file type needs the editor side (VS Code opens it with the viewer) and the backend side (detect it, pick an engine, check that its package is installed).

Editor side:

1. `package.json`, `contributes.languages`: `id`, `extensions`, `aliases` and an `icon` (light and dark SVG; `test/suite/extension.test.ts` checks that icons use the one color `#21918C`).
2. `package.json`, `contributes.customEditors`: `viewType`, `displayName` and a `selector` with `filenamePattern`. `registerCustomEditorProviders` registers every view type that `getCustomEditorViewTypes()` reads from `package.json`: no code change.
3. `package.json`: `onLanguage:<id>` in `activationEvents`; the extension in the `resourceExtname` lists of the `explorer/context` `when` clauses; the view type in the `activeCustomEditorId` list of the `scientificDataViewer.exportWebview` Command Palette entry.
4. `src/extension.ts`: the language id in the `getShowDialogFilters([...])` call of the Open dialog.

Backend side:

5. `python/sdv_backend/types.py`: the extension in `SupportedExtensionType`, the engine in `EngineType`. `python/tests/test_supported_extensions.py` checks the extensions against the custom editor patterns.
6. `python/sdv_backend/formats/detect.py`: the name in `FORMAT_DISPLAY_NAMES`, and content detection when the extension alone is ambiguous.
7. `python/sdv_backend/environment/engines.py`: the engines to try, in order, in `FORMAT_ENGINE_MAP`; the engine in `ENGINES_WITHOUT_DATATREE` if `open_datatree` does not work with it.
8. `python/sdv_backend/environment/packages.py`: the package of the engine in `ENGINE_PACKAGES`, and a minimum in `PACKAGE_MINIMUM_MAJOR_VERSIONS` if older versions break.
9. When opening needs special handling: `_open_location` and `_ENGINES_FORWARDING_KWARGS` in `python/sdv_backend/opening.py`; the decoders and `backend_kwargs` of the engine in `python/sdv_backend/decoding.py` (`VIEWER_DEFAULT_DECODERS`, `ENGINE_FIXED_DECODERS`, `VIEWER_DEFAULT_BACKEND_KWARGS`, `USER_BACKEND_KWARGS_ALLOWED`, `ENGINES_WITH_PER_VARIABLE_DECODING`), and its schema in the `engineBackendKwargs` setting of `package.json`. Never allow a `backend_kwargs` key that writes, reaches the network or takes credentials ([Security rules](conventions.md#security-rules)).
10. Host: the engine in `FORMAT_ENGINES` of `src/common/HealthcheckManager.ts`, and an install link in `src/panel/webview/errors.ts`.
11. Package lists: `media/walkthrough/setup-python.md` (`python/tests/test_walkthrough_packages.py` checks it names every `ENGINE_PACKAGES` value), `requirements-dev.txt` (pinned), `pythonPackages` and `formatTableOverrides` in `docs/documentation.json`. To install the package in the extension's own environment, follow [Change the uv environment requirements](#change-the-uv-environment-requirements).
12. Samples and tests: a generator ([Add sample data](#add-sample-data)), the file in `INFO_FILES` of `python/tools/golden_snapshots.py`, and a case in the open suite `scripts/qa/e2e/suite/s1_open.test.cjs`.
13. User docs: `docs/user/formats.md`.

Regenerate README.md (format table) and `docs/architecture/` (the processes figure prints the number of custom editors).

Examples: "feat(formats): open *.zarr.zip on click; Kerchunk install link and samples" (18 files); "feat: open Kerchunk virtual Zarr references experimentally" (before the `sdv_backend` package existed).

## Change the uv environment requirements

The extension-owned uv environment is created from two lists in `src/python/ExtensionVirtualEnvironmentManager.ts`. Users' own interpreters are never modified.

1. `ALL_REQUIREMENTS`: the packages the backend imports. `ENVIRONMENT_CONSTRAINTS`: pins on indirect dependencies that the backend does not import (`eccodeslib<2.48`). Keep both as arrays of single-quoted strings: `scripts/paranoia/checks.py` and `scripts/upgrade-sandbox.sh` read them with a regular expression.
2. Decide on the revision. At start, an existing environment is rebuilt once when its state file `sdv-environment.json` is missing, records a lower `ENVIRONMENT_REVISION`, or records other requirement strings. A change to the lists rebuilds on its own. Bump `ENVIRONMENT_REVISION` (4 in 0.15.0) and add a line to its history comment when environments must be rebuilt with unchanged strings, for example after a broken package release. During the rebuild the old environment waits in `python-environment.previous` and comes back if the rebuild fails.
3. `media/walkthrough/setup-python.md`: the package list (`test/suite/onboarding/walkthrough.test.ts` checks it names every `ALL_REQUIREMENTS` entry).
4. `requirements-dev.txt` (the pinned development environment, also used by the CI paranoia run) and `pythonPackages` in `docs/documentation.json`.
5. Backend: a new package stays optional for users' own interpreters. Import it where it is used and handle its absence, as `python/sdv_backend/plotting/colormaps.py` does for seaborn.
6. Tests: `test/suite/python/extensionEnvironmentUpdate.test.ts`.
7. Before the release: `scripts/upgrade-sandbox.sh --expect rebuild`, then `--scenario offline` and `--scenario interrupted`; the paranoia steps `uv-env` (quick), `migration` and `upgrade` (full). See [Testing a change to the uv environment](python-environments.md#testing-a-change-to-the-uv-environment) and [When the uv environment changes](release.md#3-when-the-uv-environment-changes).
8. Docs: the upgrade notes of the release notes say that users of the extension's environment get it rebuilt once at the next start.

Examples: "feat(plotting): seaborn colormaps in cmap, seaborn in the extension's environment" (revision 3); "fix(env): pin eccodeslib<2.48 to stop a crash at exit with pyproj" (revision 2); "feat(remote): open stores behind a login: tokens, user and password, S3 keys (P4)" (`obstore`, under revision 4, not released yet).

## Add sample data

Sample files are generated, never committed, except the one shipped in the `.vsix`.

1. A generator in `python/sample_data/`, in an existing module or a new one (`python/sample_data/log_scale.py`): a `create_<name>()` function that writes into the current folder, skips a file that already exists, and returns the file name (or a list of names), or a falsy value when an optional package is missing. Do not seed the random generator yourself: `main.py` seeds NumPy before each generator from `seed_for` (CRC-32 of the function name), so the files are the same on every run.
2. `python/sample_data/main.py`: import the function and add `G(create_<name>, "Label", "message when skipped")` to the right section of `SECTIONS`.
3. Run `python python/create_sample_data.py --overwrite`. The files go to `artefacts/sample-data/`; `--overwrite` writes a staging folder, then replaces the old files.
4. Tests: a Python test that opens the file through the backend (`python/tests/test_log_scale_sample.py`); a golden case (`INFO_FILES` or `PLOT_CASES` of `python/tools/golden_snapshots.py`) when its output matters; a line in "Before you start" of the manual test plan when testers use it.

The paranoia step `sample-data` regenerates every file with `--overwrite --disposable`.

The bundled sample `media/samples/sample_climate.nc` (opened by the walkthrough and the Open Sample File command) is the one exception to the `artefacts/` rule. Its generator is `python/sample_data/onboarding.py`; `python python/create_sample_data.py --bundled-sample` rewrites it and `--bundled-sample --check` compares it. `python/tests/test_onboarding_sample.py::test_bundled_sample_is_up_to_date` fails when the file and its generator differ (it compares content, not bytes) or when it grows over 64 KiB.

Example: "feat(samples): sample_log_scale.nc gets one variable per case of the log scale" (7 files).

## Add a paranoia check

`paranoia.sh` runs every automated check and writes the readiness report. A new check script gets a step there ([Script outputs](conventions.md#script-outputs-go-to-artefacts)).

1. `paranoia.sh`, the `STEPS` array: a line `"<id>|<profile>|<area>|<title>|<limit>"`. The profile is the smallest one that runs the step (`quick`, `standard`, `full`; `full-with-extras` for outputs that are not checks, such as the demo video). The limit in seconds is about 4 times the measured duration, at least 300.
2. A function `step_<id>` (dashes in the id become underscores). It sets the result with `fail "<reason>"`, `warn "<reason>"`, `skip "<reason>"` or `note "<summary>"`, runs commands through `run` (which prints them to the step log) and wraps anything that opens a window in `with_display` (it returns 125 when there is no display). Write the outputs under the run folder (`artefacts/paranoia/<date-time>/`).
3. A check longer than a few lines of shell goes into a subcommand of `scripts/paranoia/checks.py`: a parser in `main()`, a `cmd_<name>` function that collects problems in a `Findings` object and returns `f.finish("<summary when passed>")`. The step calls it with `checks <name>`: exit code 0 passes, 3 warns, anything else fails, and the last `SUMMARY:` line becomes the summary of the step. `step_docs() { checks docs; }` is the shortest example.
4. Try it alone: `./paranoia.sh --only <id>` (`--list` shows the ids).
5. Docs: the step table of `docs/DEVELOPMENT.md` (§ Paranoia), [Testing](testing.md#paranoia-every-check-in-one-run), and the Commands list of `CLAUDE.md` if the step runs a new script.

Examples: the `prototypes` step in "docs(flags): proposal for plotting CF flag variables, with its prototype"; the `demo-video` extra in "chore(demo-video): film and edit the demo video by script, paranoia step demo-video".

## Add a test

TypeScript tests:

1. Put the file in `test/suite/` at the path of the code it tests (`src/python/DataProcessor.ts` is tested in `test/suite/dataProcessor.test.ts`, `src/onboarding/` in `test/suite/onboarding/`). Mocha runs with the `tdd` interface (`suite`, `test`, `setup`, `teardown`), Node's `assert` and a 10 s timeout per test.
2. For the webview, use the `WebviewHarness` of `test/suite/ui/webviewScript.test.ts`: it loads the page from `HTMLGenerator.generateMainHTML` in jsdom with the compiled bundle `out/webview/webview.js` inlined, lets you click (`click`) and fill controls (`setValue`), and records the requests the page posts (`requests`).
3. Run `npm run compile`, then `env -u ELECTRON_RUN_AS_NODE npm test`: `npm test` does not compile, and it finds the compiled tests with the pattern `**/**.test.js` under `out/test/`. After renaming or deleting a test file, delete `out/` before the next run, or the old compiled test still runs.

Python tests:

1. Add `python/tests/test_<topic>.py`. `python/pyproject.toml` puts `python/` on the import path, so tests import `sdv_backend` and `sample_data` directly. Write files in pytest's `tmp_path`; skip a test that needs an optional package with `pytest.importorskip("<package>")`.
2. Run `.venv/bin/python -m pytest python/tests`, or one file with `.venv/bin/python -m pytest python/tests/test_<topic>.py`.

[Testing](testing.md) describes every test layer and the QA harnesses.
