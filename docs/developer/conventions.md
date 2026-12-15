# Conventions

The rules every contributor follows in this repository, each with its reason when it is known, and the check that enforces it. Most checks run in `pre-commit`, in the CI (`.github/workflows/pr-validation.yml`, Linux and Windows) and in `./paranoia.sh --quick`.

## Code style

### TypeScript

- Two programs, two configurations: the extension host (`tsconfig.json`: strict, target ES2021, CommonJS, output in `out/`) and the webview (`src/panel/webview/tsconfig.json`, with DOM types). `npm run typecheck` checks both without writing files.
- ESLint (`eslint.config.mjs`, typescript-eslint): `semi`, `curly`, `eqeqeq`, `no-throw-literal` and `@typescript-eslint/no-unused-vars` are warnings, `@typescript-eslint/no-require-imports` is an error, `any` is allowed. The pre-commit hook runs ESLint with `--max-warnings=0`, so a warning blocks the commit. The hook skips `test/`; `npm run lint` lints `src/` with `--fix`.
- Prettier (`.prettierrc`): single quotes; 4-space indent for `.ts`, `.js` and `.json`, 2 for Markdown.
- Node 22 (`.nvmrc`; `engines.node` is `>=22.0.0`). Run `source ~/.nvm/nvm.sh && nvm use` in the same shell command before `npm`, `npx`, `node`, `pre-commit` or `git commit` (its hooks run prettier and ESLint). An older system Node fails with errors such as `prettier requires at least version 14 of Node`.

### Python

- Ruff (`pyproject.toml`): line length 88, `target-version = "py310"`, rule sets `E4`, `E7`, `E9`, `F`, `I` (isort, `sdv_backend` first-party), `B`, `C4`, `UP`, `ARG001`, `SIM`, `TCH`, `TID`, `Q` and `RUF`; `E501`, `B006`, `B008` and `C901` ignored. The formatter writes double quotes, like Black.
- Type hints use the Python 3.10 syntax (`X | None`, `list[str]`). Backend docstrings follow the numpy style (`Parameters`, `Returns` sections).
- Develop with Python 3.13 in `.venv`, with the pinned packages of `requirements-dev.txt` (tests, sample generators, golden snapshots, QA harnesses, `paranoia.sh`, the CI). Raise a pin on purpose, then run `./paranoia.sh`.
- Tooling run by hooks or the CI on any machine uses the standard library only: `scripts/paranoia/checks.py`, `scripts/architecture/` (Python 3.10+).
- Backend imports go one way: `cli` → `info` / `plotting` → `opening` → `formats` → `environment` ([Python backend](python-backend.md)).

### Formatting through pre-commit

Format with `pre-commit run --files <paths>`, not with a prettier or ruff from your PATH. The hooks pin their own versions (prettier `v4.0.0-alpha.8` from `mirrors-prettier`, while `package.json` has prettier `^3.6.2`; ruff `v0.14.1`), and the CI runs `pre-commit run --all-files`: another version formats differently and fails the CI. Prettier needs Node 22.

| Hook (`.pre-commit-config.yaml`)                   | Files                                        | What it does                                              |
| -------------------------------------------------- | -------------------------------------------- | --------------------------------------------------------- |
| `prettier`                                         | `.ts`, `.tsx`, `.js`, `.jsx`, `.json`, `.md` | Rewrites them                                             |
| `eslint`                                           | TypeScript and JavaScript outside `test/`    | `--fix --max-warnings=0`                                  |
| `typescript-check`                                 | `.ts`, `.tsx`                                | `npm run typecheck`                                       |
| `ruff`                                             | `.py`                                        | Lint, `--fix --exit-non-zero-on-fix`                      |
| `ruff-format`                                      | `.py`                                        | Rewrites them                                             |
| `architecture-version`                             | `package.json`                               | Regenerates `docs/architecture/` when the version changed |
| `trailing-whitespace`, `end-of-file-fixer`         | code, Markdown, JSON, YAML                   | Rewrite them                                              |
| `check-yaml`, `check-json`, `check-merge-conflict` | YAML, JSON, code                             | Check                                                     |
| `check-added-large-files`                          | all                                          | Refuses files above 1000 KB                               |
| `detect-secrets`                                   | all                                          | Compares with `.secrets.baseline`                         |

A hook that rewrites a file fails the commit: `git add` the rewritten files and commit again. Prettier and ESLint run as one process each (`require_serial: true`): with one Prettier process per CPU, `--all-files` used about 1 GB per process and the machine ran out of memory. `paranoia.sh` does not leave hook fixes in the tree: it saves them to `<run>/pre-commit.patch` and restores the files.

## Commits and the PR summary commit list

- Subjects follow `type(scope): what changed`, in lowercase after the colon. Types of the last 200 commits: `fix` 54, `feat` 49, `docs` 39, `chore` 16, `test` 8, `refactor` 8, `ci` 2. Frequent scopes: `webview`, `tooling`, `ci`, `python`, `deps`, `publish`, `plot`, `flags`, `paranoia`, `v0.14`. Numbers are welcome in a subject: "chore(release): 0.14.1: remove the v0.13 screenshots, publish.sh uses the project's vsce (46 s -> 4.5 s)". The body says what changed and why.
- **Every commit adds its own subject to the commit list** of the PR summary of the release in progress (`docs/v<major.minor>/PR_SUMMARY_<ver>.md`, section `## Commits`), numbered, oldest first, in the same commit. The list holds subjects only, without hashes (they change on rebase), so a commit can name itself and the list never lags. Merge commits are listed too ("merge: main after the 0.13.1 release (release date, publish.sh fix)" is item 18 of the 0.14.0 list), and `publish.sh` appends its release date commit itself.
- Write the subject exactly as in `git commit -m`. Prettier may escape `*` and `_` in the list; the check removes the escapes before comparing.
- Check: the `release` step of `paranoia.sh` compares `git log main..HEAD` with the list and warns for each missing subject.

## Document every task

A task is finished when the documents of the release in progress say what changed, in the same commit:

1. `CHANGELOG.md`, section `## [<ver>] - UNRELEASED`: one entry ([format](#changelog-entries)).
2. `docs/RELEASE_NOTES_<ver>.md`: TL;DR when users see the change, rationale, upgrade notes, numbered manual verification steps, known limitations, summary table.
3. `docs/v<major.minor>/PR_SUMMARY_<ver>.md`: its tables, test commands and the commit subject; the other working documents of the release when they apply (`GETTING_STARTED.md` hub, manual test plan, upgrade test plan).
4. Every page whose instructions the change makes stale: `docs/DEVELOPMENT.md`, `CLAUDE.md`, `docs/PLOTTING.md`, the pages of `docs/user/`, `docs/developer/` and `docs/agents/`.
5. Text generated from sources: `docs/documentation.json` (and `package.json` descriptions), then the README ([Generated files](#generated-files)).

The planning documents of `docs/v0.13/` (`README.md`, `TO_IMPLEMENT.md`, `TO_REMOVE.md`, `OUT_OF_SCOPE.md`, `PHASES.md`) and the entries of past releases are historical records: do not update them. Where each release document goes and who reads it: [Release procedure](release.md#2-write-the-release-documents).

### CHANGELOG entries

Sections follow Keep a Changelog: `Added`, `Changed`, `Removed`, `Fixed`, `Security`, `Documentation` (0.13.0 also has `Upgrade / breaking notes` and `Not shipped`). Each entry is a bold title, an explanation (what the user sees, numbers, the rationale), then two nested bullets, **Files** and **Tests**. They let a reviewer find where a change was made and how it was checked. From 0.14.1:

```markdown
- **`publish.sh` packaged in 46 s instead of 4.5 s** (development): it ran the global `vsce` when one was installed. [...]
  - **Files**: `publish.sh`, `docs/PUBLISHING.md`
  - **Tests**: `vsce package` timed with each install; `./node_modules/.bin/vsce verify-pat eschalk0` succeeds; `bash -n publish.sh`
```

## Generated files

Never edit these by hand: change their sources and regenerate.

| Generated                                                            | Sources                                                                                                                                 | Command                                                                            | Checked by                                                              |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `README.md`                                                          | `package.json` (commands, menus, settings, languages), `docs/documentation.json` (prose, settings groups, screenshots, Python packages) | `python scripts/generate_readme.py --no-timestamp` (Node 22 for its prettier pass) | `readme` step of `paranoia.sh`, `publish.sh`                            |
| `docs/architecture/` (`README.md`, `architecture.html`, `svg/*.svg`) | the code (imports, `MessageTypes.ts`, `package.json`) and `scripts/architecture/` (`graphs.py`, `figures.py`, `content.py`)             | `.venv/bin/python scripts/architecture/generate.py` (Graphviz)                     | `generate.py --check`, `architecture` step, hook `architecture-version` |
| `out/`                                                               | `src/`, `test/`                                                                                                                         | `npm run compile`                                                                  | git-ignored                                                             |

- README: `--no-timestamp` gives a stable output, compared byte for byte, because the README is packaged in the `.vsix`. The generator warns when a setting is in no `settingsGroups` entry of `docs/documentation.json`, and when a command of the command palette or of the explorer context menu has no `description`.
- `docs/architecture/`: run `generate.py --check` after adding, moving or renaming a module, a webview protocol message or a function named in a flow. Fix what it reports in `scripts/architecture/` (`graphs.HOST_LAYERS`, `graphs.PY_PACKAGES`, the `*_REFS` symbol lists, `content.REQUEST_NOTES`, `content.EVENT_NOTES`), regenerate and commit. A change of the imports between modules, of the number of commands or custom editors, or of the version also changes the generated files. The committed files were made with Graphviz 2.43; other versions lay out slightly differently. Details: [DEVELOPMENT.md](../DEVELOPMENT.md#architecture-diagrams).
- `out/`: `vscode:prepublish` deletes it before compiling, so compiled files of deleted sources cannot ship.
- `media/samples/sample_climate.nc` is generated but committed, because it is shipped: [Add sample data](recipes.md#add-sample-data).

## Script outputs go to `artefacts/`

Every output of a development script goes to `artefacts/` at the repository root, which is git-ignored and never packaged: sample data, golden snapshots, non-regression plots, screenshots, prototypes, QA and paranoia runs, `.vsix` packages. Nothing is written to the repository root. A script computes the folder from its own location, not from the current directory (`OUTPUT_DIR` in `python/sample_data/main.py`: "artefacts/sample-data of the repository, wherever the script is run from"). A new script follows the rule and gets a `paranoia.sh` step ([recipe](recipes.md#add-a-paranoia-check)). Exploration scripts go to `scripts/prototypes/` and write to `artefacts/prototypes/<name>/`.

One exception: `python python/create_sample_data.py --bundled-sample` rewrites the committed, shipped `media/samples/sample_climate.nc`.

Deleting `artefacts/` loses only the golden snapshots (record them again on a known-good commit): `paranoia.sh` regenerates the sample data and rebuilds the old releases it needs. Folder by folder: [DEVELOPMENT.md](../DEVELOPMENT.md#where-outputs-go-artefacts).

## Package contents: `.vscodeignore`

The `.vsix` holds the strict minimum. `.vscodeignore` excludes everything (`**`), then names each runtime file with a `!` pattern: `package.json`, `README.md`, `CHANGELOG.md`, `LICENSE`, three icons, `out/src/**/*.js` (no source maps), `out/webview/webview.js`, `src/panel/webview/styles.css` (read from `src/` at runtime), `python/get_data_info.py`, `python/check_package_availability.py`, `python/sdv_backend/**/*.py`, `media/walkthrough/*.md` and `media/samples/sample_climate.nc`. That is 87 files in 0.14.1 (86 before `CHANGELOG.md`), 92 in 0.15.0 (the compiled `src/common/remote.ts` and `src/remote/*.ts`, and `python/sdv_backend/remote.py`).

- A new file read at runtime must be added there. F5 runs from the repository and still works; only the packaged extension breaks. Anything not listed is never packaged.
- vsce applies `!` patterns whatever their order.
- Check with `npx vsce ls`. The `vsix` step of `paranoia.sh` audits the built package: required files present (entry point, icon, webview bundle, stylesheet, Python entry points, every `sdv_backend` module tracked by git, the sample, every `media/` file named in `contributes`), every relative `require()` of the compiled code resolves, and no source map, TypeScript source, test, script, doc or data file leaked in.

## Viewer UI

- **No emoji in the viewer page.** Icons are 16 px inline SVG line icons from `ICONS` in `src/shared/icons.ts`, shared by `HTMLGenerator` and the webview bundle: nothing to load under the webview CSP, and the class `.sdv-icon` takes the text color of its container. v0.13 replaced the last emoji ("feat(webview): replace the remaining emoji with line icons").
- **Colors come from the VS Code theme**: `var(--vscode-…)` variables in `src/panel/webview/styles.css`. A literal color appears only as the fallback inside a `var()`, or as a neutral grey overlay (`rgba(128, 128, 128, …)`). The page must read well in every theme; `npm run screenshots` renders it in 6 built-in themes.
- **No inline event handlers** (`onclick=`): the CSP forbids them. Clicks go through one delegated listener in `src/panel/webview/main.ts`, by element id for the header buttons and by `data-action` attribute for rendered content.
- **Text from a file is escaped**: names, attributes and error messages go through `escapeHtml` (`src/panel/webview/util.ts`) or `textContent`; a color read from a file reaches the page only after `isSafeFlagColor` (`src/shared/flags.ts`).

## Security rules

- **Never `shell: true`.** Spawn processes with `runProcess` (`src/common/runProcess.ts`): no shell, every argument reaches the program unchanged, with a timeout and an abort (SIGTERM, then SIGKILL after 1 s). Incident: `uv pip install` once ran through a shell, which read `xarray>=2026.4.0` as a redirection; uv received no version pins, and files named `=2026.4.0`, `=3` and `=1.8` appeared in the working directory. `test/suite/common/runProcess.test.ts` checks that arguments arrive unmodified.
- **Settings that choose a program, pass keywords to xarray or name URLs to request are machine-scoped** (`"scope": "machine"` in `package.json`) and read from the user settings only, with `inspect(...).globalValue`: `scientificDataViewer.python.overridePythonInterpreter` (`getOverridePythonInterpreter`), `scientificDataViewer.engineBackendKwargs` (`getEngineBackendKwargs`) and `scientificDataViewer.remote.catalogs` (`getRemoteCatalogs`, else its default list). The settings of a cloned repository must not choose the program the extension runs, nor the URLs VS Code requests.
- **The `backend_kwargs` allowlist stays read-only.** `USER_BACKEND_KWARGS_ALLOWED` in `python/sdv_backend/decoding.py` lists the keys a user may set per engine. Never add a key that writes files, reaches the network or takes credentials; left out on purpose: `mode`, `clobber`, `persist`, `storage_options`, `driver`, `open_kwargs`, `lock`, `group`, `indexpath`, `band_as_variable` and the decoders. The backend checks the allowlist again against the installed engine.
- **The webview is not trusted.** It may run only the commands of `WEBVIEW_ALLOWED_COMMANDS` (`src/panel/UIController.ts`) through `executeCommand`, and a file name it sends goes through `resolveWebviewFileName` (no absolute path, no `..`). A command it runs with arguments gets the host's values, not the webview's: `scientificDataViewer.remote.addCredentials` receives the panel's own store (`handleExecuteCommand`).
- **A public catalog never sends VS Code to a private address.** The Remote Data view does not request or open a link to `localhost` or a private network (`isPrivateHost` in `src/remote/stac.ts`) found in a catalog that is not itself on one, and does not follow a redirect from a public host to a private one (`redirectRefusal`). A URL the user types may be private (local test servers). Tests: `test/suite/remote/stac.test.ts`, `test/suite/remote/RemoteDataView.test.ts`.
- **Secrets live in VS Code's secret storage only.** Credentials of remote stores are saved with `CredentialStore` (`src/remote/credentials.ts`), never in settings, `globalState`, a CLI argument, a log line, the open report (Troubleshooting > How this file was opened) or an exported page. Log the target and the kind, never the value. A URL with a user and password is refused (`remoteUrlError`), so none reaches a tab title, Recent or the logs. In Python, a secret is a `field(repr=False)` and `RemoteUrl` prints as its URL.
- **Credentials go to their target only.** A backend run gets the set saved for its own store's target (`s3://bucket`, `gs://bucket` or `https://host[:port]`), in the environment variable `SDV_REMOTE_CREDENTIALS` (`CredentialStore.environmentFor`); the backend checks the target again (`credentials_for`). A token or a user and password is a header of that store's file system, which aiohttp drops on a redirect to another host. A Planetary Computer token goes to its Azure store only, as query parameters of that store's file system. Tests: `python/tests/test_remote.py`, `test/suite/remote/credentials.test.ts`, `test/suite/dataProcessor.test.ts`.
- **No secret in the repository**: the `detect-secrets` hook compares every commit with `.secrets.baseline`.

## Settings through `config.ts`

Declare a setting in `package.json` (`contributes.configuration`) and read it only through a getter of `src/common/config.ts`, built on `getWorkspaceConfig()` with the key and default constants of that file. The getter cleans the value, so the rest of the code never sees a bad one: `getPlotTimeoutMs` falls back to 20000 below 1000 and caps at 600000, `getNetcdfEngineOrder` drops unknown engines and appends the missing ones. Command ids are the `CMD_*` constants of the same file. Step by step: [Add a setting](recipes.md#add-a-setting).

## Python compatibility: 3.10 and xarray 2024.10

The backend runs with the interpreter users choose (the Python extension's, or the override), not only in the extension's own Python 3.13 environment. It must keep running on Python 3.10 or newer with xarray 2024.10 or newer.

- Ruff targets `py310`.
- `python/get_data_info.py` and `python/check_package_availability.py` stop with a clear message below Python 3.10; `MIN_XARRAY_VERSION = (2024, 10)` in `python/sdv_backend/_bootstrap.py` is the first xarray with `xr.DataTree`.
- A newer feature is used behind a check: `xarray_supports_col_wrap_auto()` in `python/sdv_backend/plotting/options.py` for `col_wrap='auto'` (xarray 2026.04+); `ENGINES_WITH_PER_VARIABLE_DECODING` in `python/sdv_backend/decoding.py` lists only engines checked down to xarray 2024.10.
- `xarray>=2026.4.0` in `ALL_REQUIREMENTS` is for the extension's own environment only.
- Zarr, local or remote, needs more: Python 3.11, zarr-python 3 and xarray 2025.3 (`ENGINE_MINIMUM_XARRAY` and `PACKAGE_MINIMUM_MAJOR_VERSIONS` in `python/sdv_backend/environment/packages.py`). Below them the zarr engine is reported missing with the requirement to install, never an `AttributeError`. Remote stores add `fsspec` and `aiohttp`, S3 keys `obstore` and zarr-python 3.0.7; all are imported inside the functions of `remote.py`, so other formats never need them.
- After a backend change, run the affected tests in a Python 3.10 environment with xarray 2024.10 too: 0.14.0 did it for `test_flags.py`, `test_decoding.py`, `test_plot_norm.py` and `test_colormaps.py` (132 passed, 2 skipped).

## Moving or renaming a file

1. **The documentation pages.** The `docs` step of `paranoia.sh` (`python scripts/paranoia/checks.py docs`) fails when a relative link, an anchor, or a repository path in backticks of `docs/README.md`, `docs/user/`, `docs/developer/` or `docs/agents/` does not resolve. Update these pages in the same commit. A path that no longer exists but is mentioned on purpose (history) is written without backticks. The check reads a code span as a path when its first segment is a tracked top-level file or folder (`src`, `python`, `docs`, `package.json`...) and it holds no space and none of `*`, `?`, `<`, `>`, `{`, `}`, `[`, `]`, `$` or `|`: a pattern such as `docs/RELEASE_NOTES_<ver>.md` is skipped, while `src/types.ts` must exist.
2. **The diagrams**: `scripts/architecture/generate.py --check` reports modules no longer placed and symbols no longer found.
3. **The package**: a file read at runtime keeps its `!` line in `.vscodeignore`.
4. **Stale compiled files**: `npm run compile` does not clean `out/`, and `npm test` runs every `*.test.js` under `out/test/`. Delete `out/` after renaming or deleting a test, or the old test still runs.
5. **The short guides**: `CLAUDE.md` names modules and paths.

## Scripts that start VS Code or run long

A script that starts VS Code or another long process needs a time limit and a way to stop everything it started. Every `paranoia.sh` step has a limit in `STEPS` (about 4 times its usual duration, at least 300 s); a step that reaches it is stopped, its whole process tree included (SIGTERM, then SIGKILL 30 s later), and fails: a hung VS Code once blocked a run for 90 min. The upgrade sandbox limits its VS Code CLI calls (60 s), its waits for a log line (600 s) and each of its runs (900 s).

## Privacy

The repository and the package are public. Do not write personal names, e-mail addresses, company or client names, account ids, tokens or machine-specific absolute paths in code, tests, commit messages or docs; use repository-relative paths or `~/...`. Test credentials stay outside the repository (`~/.config/sdv-dev/test-credentials.env`, read by `scripts/qa/remote/live_credentials.py`). The test token of `scripts/qa/remote/private_store.py` is a test value, marked `# pragma: allowlist secret` for detect-secrets; do not copy it into the docs. The public identifiers of `package.json` (publisher `eschalk0`, repository URL) are fine.
