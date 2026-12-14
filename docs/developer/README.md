# Developer guide

For contributors who want to build, test or change Scientific Data Viewer. The extension is a TypeScript VS Code extension (extension host + webview) that runs a Python backend (xarray) as a subprocess. Agents and readers who want every detail: see the [knowledge base](../agents/README.md).

## First day

1. [Set up the development environment](setup.md): from `git clone` to a debugging session (F5) and a first test run.
2. Read the [architecture](architecture.md): three processes, two boundaries, where things live, the rules that must hold.
3. Read the [conventions](conventions.md) before your first commit: formatting, release docs to update, generated files.
4. Pick the page of the part you touch: [extension host](extension-host.md), [webview](webview.md), [Python backend](python-backend.md), [Python environments](python-environments.md).

## Guides

| Page                                             | Type        | Contents                                                                                                        |
| ------------------------------------------------ | ----------- | --------------------------------------------------------------------------------------------------------------- |
| [setup.md](setup.md)                             | tutorial    | Node 22, Python `.venv`, pre-commit, build, F5, sample data, first tests.                                       |
| [architecture.md](architecture.md)               | explanation | Bird's-eye view, codemap, boundaries, invariants, cross-cutting concerns.                                       |
| [extension-host.md](extension-host.md)           | explanation | Activation, commands, custom editors, panels, messaging, configuration, logging, Remote Data view, credentials. |
| [webview.md](webview.md)                         | explanation | The viewer page: bundle, rendering, plot controls and settings levels, size of a remote plot, theming.          |
| [python-backend.md](python-backend.md)           | explanation | `sdv_backend`: CLI, opening and decoding, info and plot pipelines, remote stores, compatibility rules.          |
| [python-environments.md](python-environments.md) | explanation | Interpreter choice, the extension-owned uv environment and its upgrades.                                        |
| [testing.md](testing.md)                         | how-to      | Every test layer, its command, and what to run before a commit, a PR, a release.                                |
| [recipes.md](recipes.md)                         | how-to      | Add a setting, command, plot control, message, CLI flag, format, requirement, sample file, check.               |
| [release.md](release.md)                         | how-to      | Release docs, version bump, `paranoia.sh`, `publish.sh`.                                                        |
| [conventions.md](conventions.md)                 | reference   | Every rule a contributor must follow, with its reason.                                                          |

## Deeper documents

- [How a plot is made](../PLOTTING.md) and the generated [architecture diagrams](../architecture/README.md).
- [Remote Zarr and STAC browsing](../design/REMOTE_ZARR.md): the design of remote data (0.15.0), with what each phase built and why (§ 10).
- [Publishing](../PUBLISHING.md) (accounts, tokens), [screenshots](../SCREENSHOTS.md), [CI workflows](../GITHUB_ACTIONS_SETUP.md), [pre-commit](../PRE_COMMIT_SETUP.md).
- [Contributing](../../CONTRIBUTING.md): pull requests and issues.
- The original [DEVELOPMENT.md](../DEVELOPMENT.md) still has details on QA harnesses, artefacts and paranoia.
