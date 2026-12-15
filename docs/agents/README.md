# Knowledge base for coding agents

Checked against branch `eschalk/v0.15.0` (0.15.0, unreleased): the code of 2026-12-12, and the remote data added 2026-12-14.

Exhaustive reference for agents (Claude Code and others) working on this repository: what is where, how the pieces talk, which rules hold, what went wrong before and why things are the way they are. It is written for lookup, not for reading end to end. `CLAUDE.md` at the repository root stays the short, always-loaded summary; this folder holds the detail. Humans should start with the [developer guide](../developer/README.md).

## Pages

| Page                                           | Use it to                                                                                                             |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| [codebase-map.md](codebase-map.md)             | Find the file that does X; know what each tracked file is for and whether it ships.                                   |
| [protocols.md](protocols.md)                   | Look up a webview message, a backend CLI flag, a JSON field of a result, or where a setting goes.                     |
| [frontend-internals.md](frontend-internals.md) | Change the extension host or the webview: classes, state, lifecycles, plot settings resolution, rendering.            |
| [backend-internals.md](backend-internals.md)   | Change the Python backend: opening and fallbacks, decoding, info, plotting, flags, limits.                            |
| [invariants.md](invariants.md)                 | Check the rules a change must not break, and where each is enforced.                                                  |
| [tooling.md](tooling.md)                       | Run builds, tests, QA, packaging with the right environment (Node 22, `ELECTRON_RUN_AS_NODE`, worktrees, eccodes...). |
| [testing-reference.md](testing-reference.md)   | Know which test covers what, and which QA script to run for a change.                                                 |
| [pitfalls.md](pitfalls.md)                     | Recognize a failure seen before: symptom, cause, fix.                                                                 |
| [history.md](history.md)                       | Understand why a design choice was made and what was rejected.                                                        |
| [open-threads.md](open-threads.md)             | See unmerged branches, known limitations and ideas before proposing something.                                        |
| [glossary.md](glossary.md)                     | Decode a term (domain, remote data or project).                                                                       |

## Reading order by task

| Task                                                                | Read first                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any change                                                          | `CLAUDE.md`, [invariants.md](invariants.md), [../developer/conventions.md](../developer/conventions.md)                                                                                                                                                                                                   |
| Fix a backend bug or add a reader option                            | [backend-internals.md](backend-internals.md), [protocols.md](protocols.md) (CLI and JSON), [../developer/python-backend.md](../developer/python-backend.md)                                                                                                                                               |
| Change the viewer page or plot controls                             | [frontend-internals.md](frontend-internals.md), [protocols.md](protocols.md) (messages), `docs/PLOTTING.md`                                                                                                                                                                                               |
| Add a setting, command, plot control, message or format             | [../developer/recipes.md](../developer/recipes.md), then the internals page of the side you touch                                                                                                                                                                                                         |
| Touch the Python environment or interpreter choice                  | [../developer/python-environments.md](../developer/python-environments.md), [invariants.md](invariants.md) (red zone), [history.md](history.md#python-environment)                                                                                                                                        |
| Work on remote stores, the Remote Data view or credentials (0.15.0) | [backend-internals.md](backend-internals.md#remote-zarr-stores-by-url), [frontend-internals.md](frontend-internals.md#remote-data-view-and-credentials-srcremote), [invariants.md](invariants.md) (red zone), `docs/design/REMOTE_ZARR.md`; what users see: [user/remote-data.md](../user/remote-data.md) |
| A test or a check fails                                             | [pitfalls.md](pitfalls.md), [tooling.md](tooling.md), [testing-reference.md](testing-reference.md)                                                                                                                                                                                                        |
| Prepare or publish a release                                        | [../developer/release.md](../developer/release.md), `docs/PUBLISHING.md`, [open-threads.md](open-threads.md#marketplace-token-deadline)                                                                                                                                                                   |
| Propose a feature                                                   | [open-threads.md](open-threads.md), [history.md](history.md#rejected-or-deferred-approaches), `docs/v0.13/OUT_OF_SCOPE.md`                                                                                                                                                                                |

## Working rules in short

The full list, with reasons, is [invariants.md](invariants.md). The ones agents break most often:

1. Load Node 22 in the same command: `source ~/.nvm/nvm.sh && nvm use && <npm / npx / pre-commit / git commit>`.
2. Spawn processes only through `runProcess` (no shell). Machine-scoped settings (`remote.catalogs` among them) are read from user settings only. Never widen the `engineBackendKwargs` allowlist. Remote credentials stay in VS Code `SecretStorage` and reach a run only for its own store's target (`SDV_REMOTE_CREDENTIALS`), never in arguments or logs.
3. Keep the backend runnable on Python 3.10 with xarray 2024.10. Zarr is the exception: Python 3.11, zarr-python 3, xarray 2025.3 (`ENGINE_MINIMUM_XARRAY`).
4. Every script output goes to `artefacts/`; never `/tmp`, never the repository root.
5. Never edit `README.md` or `docs/architecture/` by hand: regenerate them.
6. A new runtime file goes into `.vscodeignore`, or the packaged extension breaks.
7. Each finished task updates `CHANGELOG.md`, `docs/RELEASE_NOTES_<ver>.md`, `docs/v<major.minor>/PR_SUMMARY_<ver>.md` and the pages of this knowledge base it makes stale. Each commit adds its subject to the PR summary commit list.
8. Format with `pre-commit run --files <paths>`, not with tools on PATH.
9. Commit only when asked; never push. Never write personal or company names in the repository.
10. Say what you checked and what you did not check; mark guesses as guesses.

## Keeping this knowledge base true

This folder is maintained like code. When a change makes a page wrong, fix the page in the same commit.

| When you...                                                              | Update                                                                                                                                                      |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| add, move, rename or delete a tracked file                               | [codebase-map.md](codebase-map.md); any page that names the old path (the `docs` check lists them)                                                          |
| add or change a webview message, a CLI flag, a result field or a setting | [protocols.md](protocols.md); user pages [../user/settings.md](../user/settings.md) or [../user/commands.md](../user/commands.md) for settings and commands |
| change behaviour of the host or the webview                              | [frontend-internals.md](frontend-internals.md), and the user page that describes it                                                                         |
| change behaviour of the backend                                          | [backend-internals.md](backend-internals.md), and the user page that describes it                                                                           |
| add or change a rule, a guard or a security check                        | [invariants.md](invariants.md)                                                                                                                              |
| add a test file, a QA script or a paranoia step                          | [testing-reference.md](testing-reference.md), [tooling.md](tooling.md)                                                                                      |
| hit a problem that cost time to understand                               | [pitfalls.md](pitfalls.md)                                                                                                                                  |
| make or reverse a design decision                                        | [history.md](history.md)                                                                                                                                    |
| merge or drop a branch, fix a known limitation, decide on an idea        | [open-threads.md](open-threads.md)                                                                                                                          |
| publish a release                                                        | the "Checked against version" line of the pages you checked again                                                                                           |

Check before committing:

```bash
.venv/bin/python scripts/paranoia/checks.py docs   # links, anchors and repository paths of docs/
```

The check fails when a relative link, an anchor or a repository path written in backticks does not resolve. Write a path that no longer exists (in history, for example) without backticks.

Format of the pages: plain GitHub Markdown, read on github.com without any build; plain English with short sentences; tables for reference; every claim anchored to a path and a symbol; no private data (no personal or company names, no machine paths, no tokens).

## Sources of this knowledge base

Written in December 2026 from the code of 0.14.0 and the work after it, the existing docs (`CLAUDE.md`, `docs/`, `CHANGELOG.md`, release notes, the `docs/v0.13/` and `docs/v0.14/` working docs) and about thirty work sessions between the maintainer and coding agents (October to December 2026), filtered for durable project knowledge. The remote data of 0.15.0 was added on 2026-12-14 from the branch `eschalk/remote-zarr-design`: its code, `docs/design/REMOTE_ZARR.md`, the 0.15.0 entry of `CHANGELOG.md`, `docs/RELEASE_NOTES_0.15.0.md` and the `docs/v0.15/` working docs.
