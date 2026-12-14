# Release procedure

How a maintainer publishes a version, in order: version bump, release documents, readiness checks, merge into `main`, `publish.sh --dry-run`, the real run and the GitHub release. It describes what `publish.sh`, `paranoia.sh` and the pre-commit hooks do in version 0.15.0 (unreleased; `publish.sh` and the hooks are those of 0.14.1, `paranoia.sh` adds the step `remote-live`). Marketplace accounts, tokens and the retirement of global Azure DevOps tokens are in [PUBLISHING.md](../PUBLISHING.md#marketplace-authentication-check-before-each-release), not repeated here.

## The procedure at a glance

| Step                                                                                                         | Branch         | Command or files                                                                                                  |
| ------------------------------------------------------------------------------------------------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------- |
| 1. [Bump the version](#1-bump-the-version)                                                                   | release branch | `package.json`, `npm install`, commit (twice: the diagrams follow the version)                                    |
| 2. [Write the release documents](#2-write-the-release-documents)                                             | release branch | `CHANGELOG.md`, `docs/RELEASE_NOTES_<ver>.md`, `docs/v<major.minor>/PR_SUMMARY_<ver>.md`, regenerated `README.md` |
| 3. [Test the environment upgrade](#3-when-the-uv-environment-changes) (only when the uv environment changes) | release branch | `scripts/upgrade-sandbox.sh`                                                                                      |
| 4. [Check readiness](#4-check-readiness)                                                                     | release branch | `./paranoia.sh --full`, manual test plan                                                                          |
| 5. [Merge into `main`](#5-merge-into-main)                                                                   | `main`         | `git switch main && git pull`                                                                                     |
| 6. [Dry run](#6-dry-run)                                                                                     | `main`         | `./publish.sh --dry-run`                                                                                          |
| 7. [Publish](#7-publish)                                                                                     | `main`         | `./publish.sh` or `./publish.sh --pre-release`                                                                    |
| 8. [After publishing](#8-after-publishing)                                                                   | `main`         | `gh release create v<ver> --notes-file docs/RELEASE_NOTES_<ver>.md`                                               |

## Version numbers

- Plain `major.minor.patch`. Both marketplaces reject a suffix such as `0.13.0-rc.1`, and `publish.sh --pre-release` refuses one: a pre-release is marked inside the package, not in the number.
- A published number is used up, pre-release or not. The release that follows needs a higher one: after a pre-release `0.13.0`, the stable release must be `0.13.1` or higher.
- The version must be above the versions on the VS Code Marketplace and on Open VSX, and the tag `v<ver>` must not exist on another commit. The `release` step of `paranoia.sh` checks both (published versions read with `vsce show` and the Open VSX API); `publish.sh` checks the tag.

## 1. Bump the version

1. On the release branch, change `version` in `package.json`. Do not use `npm version`: it makes its own commit and tag.
2. Run `npm install`, so that `package-lock.json` gets the same version. The `release` step of `paranoia.sh` fails when the two differ.
3. Commit. The pre-commit hook `architecture-version` runs `scripts/architecture/generate.py --if-version-changed`: the diagrams in `docs/architecture/` are stamped with the version, so it regenerates them (Graphviz needed) and the commit stops on the modified files. Run `git add docs/architecture` and commit again.

In 0.14.1 the bump commit ("chore(release): 0.14.1: remove the v0.13 screenshots, publish.sh uses the project's vsce (46 s -> 4.5 s)") changed `package.json`, `package-lock.json` (4 lines), `docs/architecture/README.md` and `docs/architecture/architecture.html` (the version stamp), next to the release documents.

## 2. Write the release documents

| Document                                        | What it holds                                                                                                                                                                                                                  | Who reads or checks it                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `CHANGELOG.md`                                  | A section `## [<ver>] - UNRELEASED` at the top, with Keep a Changelog subsections (`Added`, `Changed`, `Removed`, `Fixed`, `Security`, `Documentation`); entry format in [CHANGELOG entries](conventions.md#changelog-entries) | `publish.sh` writes the day of publishing; the README header links to the section                                             |
| `docs/RELEASE_NOTES_<ver>.md`                   | For users and reviewers: TL;DR, rationale, upgrade notes, manual verification (numbered steps), known limitations, summary table. Stays in `docs/`                                                                             | `publish.sh` asks before going on without it; the README header links to it; it becomes the text of the GitHub release        |
| `docs/v<major.minor>/PR_SUMMARY_<ver>.md`       | The pull request description: summary, tables of changes and files, test commands, numbered commit list                                                                                                                        | `paranoia.sh` fails without it and warns about commits missing from the list; `publish.sh` appends its own commit to the list |
| `docs/v<major.minor>/GETTING_STARTED.md`        | Hub of a minor release: reading order, risk table "What could break users", review order, automated checks                                                                                                                     | The paranoia report points to its risk table                                                                                  |
| `docs/v<major.minor>/MANUAL_TEST_PLAN_<ver>.md` | Click-by-click steps, each with what you should see, and a results sheet                                                                                                                                                       | The paranoia report links it, or says there is none                                                                           |

A patch release can stay small: 0.14.1 has release notes of 38 lines and a PR summary of 35 lines, no hub and no test plan. For a minor release, use `docs/RELEASE_NOTES_0.14.0.md`, `docs/v0.14/PR_SUMMARY_0.14.0.md`, `docs/v0.14/GETTING_STARTED.md` and `docs/v0.14/MANUAL_TEST_PLAN_0.14.0.md` as models. The planning documents of `docs/v0.13/` and the entries of past releases are historical records: do not update them.

- Never write the release date by hand. Write links to the section as `CHANGELOG.md#<version without dots>---unreleased` (for 0.14.1: `CHANGELOG.md#0141---unreleased`); `publish.sh` rewrites them with the date.
- Regenerate the README once the CHANGELOG section exists: `python scripts/generate_readme.py --no-timestamp` (Node 22 for its prettier pass). Its header shows the version and links to the changelog section and the release notes. `publish.sh` and the `readme` step of `paranoia.sh` compare `README.md` with a fresh generation, because the README is packaged in the `.vsix`. Example commit: "docs(readme): regenerate for 0.14.1".
- Every commit of the release adds its own subject to the commit list of the PR summary ([rule](conventions.md#commits-and-the-pr-summary-commit-list)).

## 3. When the uv environment changes

This step applies when `ALL_REQUIREMENTS` or `ENVIRONMENT_CONSTRAINTS` changes in `src/python/ExtensionVirtualEnvironmentManager.ts`, or when existing environments must be rebuilt for another reason ([recipe](recipes.md#change-the-uv-environment-requirements)). Users of `scientificDataViewer.python.useExtensionOwnEnvironment` then get their environment deleted and rebuilt once, at the next start.

1. Raise `ENVIRONMENT_REVISION` by one and add a line to its history comment (`3 (v0.14.0): seaborn`). 0.15.0 is such a release: revision 4 adds `fsspec`, `aiohttp` and `obstore`.
2. Build the package: `npm run package` writes `artefacts/vsix-releases/scientific-data-viewer-<ver>.vsix`.
3. Get the package of the previous release: `scripts/release-vsix.sh <previous>` ([below](#rebuild-an-old-release-scriptsrelease-vsixsh)).
4. Play the upgrade as a user: `scripts/upgrade-sandbox.sh --old artefacts/vsix-releases/scientific-data-viewer-<previous>.vsix --expect rebuild`, then the same with `--scenario offline` (the rebuild fails: the old environment must be kept) and `--scenario interrupted` (VS Code killed during the rebuild: the next start restores and rebuilds). It opens VS Code windows in a throw-away profile and needs uv, a display and `artefacts/sample-data/`.
5. Say it in the upgrade notes of the release notes. A change that can only be fully tested on users' machines is a reason for a pre-release ([PUBLISHING.md](../PUBLISHING.md#pre-release)).

`./paranoia.sh --full` runs the same tests: step `migration` (from the last patch of each minor release since 0.12.1, plus two synthetic cases that pin the revision counter) and step `upgrade` (offline and interrupted rebuilds). Its `uv-env` step reports the change. Details: `docs/v0.13/UPGRADE_TEST_PLAN.md` and [Python environments](python-environments.md).

## 4. Check readiness

Run `./paranoia.sh --full` on the commit you will publish (about 45 min; about 1 h 15 min on GitHub). It writes `artefacts/paranoia/<date-time>/REPORT.md`; `artefacts/paranoia/latest` points at the last run. Only a full run can conclude `READY`.

| Verdict              | Meaning                                                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NOT READY`          | A check failed.                                                                                                                                           |
| `NOT FULLY VERIFIED` | Nothing failed, but the profile was not `--full` or a step was skipped.                                                                                   |
| `READY AFTER REVIEW` | Nothing failed; read the warnings (plots that look different from the last release, commits missing from the PR summary list, uv environment changed...). |
| `READY`              | Every check passed.                                                                                                                                       |

Publish on `READY`, or on `READY AFTER REVIEW` once every warning is understood. The `remote-live` step (`--full`) checks private stores with `~/.config/sdv-dev/test-credentials.env`; on a machine without that file, the CI included, it is listed as `EXTRA` (optional) and does not lower the verdict. The steps that check the release itself are all in `--quick` (about 5 min):

| Step                              | What it checks                                                                                                                                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `release`                         | `package-lock.json` at the version, CHANGELOG section and its date, release notes and PR summary present, commit list, tag, versions on both marketplaces, relative links of README, CHANGELOG, release notes and `docs/v<major.minor>/*.md` |
| `docs`                            | Links, anchors and repository paths of `docs/README.md`, `docs/user/`, `docs/developer/`, `docs/agents/`                                                                                                                                     |
| `readme`                          | `README.md` equals a fresh generation                                                                                                                                                                                                        |
| `architecture`                    | `generate.py --check`, then a regeneration with Graphviz equals `docs/architecture/` (a failure with Graphviz 2.43, the version of the committed files; a warning with another version)                                                      |
| `uv-env`                          | uv environment changed since the last release tag                                                                                                                                                                                            |
| `package`, `vsix`, `vsix-backend` | The `.vsix` is built and audited (every runtime file present, every relative `require()` resolves, nothing leaked), and its Python backend runs on sample files                                                                              |

On GitHub, the same script runs with the `paranoia` label on a pull request, or from **Actions > Paranoia > Run workflow** ([DEVELOPMENT.md](../DEVELOPMENT.md#paranoia-every-check-before-a-release)). All test layers: [Testing](testing.md).

The report lists what it does not cover; do it by hand:

1. Windows and macOS: the CI runs `npm test` on Windows; the upgrade of the uv environment on Windows (locked files) is manual.
2. Your own VS Code: `code --install-extension artefacts/vsix-releases/scientific-data-viewer-<ver>.vsix`, open a few files, and check that the Developer Tools console shows no CSP error.
3. The manual test plan of the release, if there is one, and the risk table of its `GETTING_STARTED.md`. For 0.15.0: `docs/v0.15/MANUAL_TEST_PLAN_0.15.0.md`, on real public stores and catalogs (network); its step M21 uses the local store of `scripts/qa/remote/private_store.py`.
4. Stores behind a login, when the `remote-live` step was `EXTRA` (no credentials file): run `.venv/bin/python scripts/qa/remote/live_credentials.py` where the credentials file exists. Apart from the `prototypes` step, which reads the public catalogs (`scripts/prototypes/remote_zarr.py`), no paranoia step reaches a real remote store or catalog.

## 5. Merge into `main`

Merge the release branch into `main`, then `git switch main && git pull`. `publish.sh` publishes from `main`: on another branch it asks for a confirmation, and it stops when `origin/main` has commits that the local branch does not have. The tag marks a commit of `main`, and the package is built from the working tree, so the tree must be clean.

## 6. Dry run

```bash
source ~/.nvm/nvm.sh && nvm use     # Node 22
npm ci                              # the project's vsce
npx vsce verify-pat eschalk0        # Marketplace login still valid
export OPENVSX_TOKEN=<token>        # Open VSX access token
./publish.sh --dry-run
```

Run `npm ci` before `publish.sh` on a fresh clone: `publish.sh` looks for `./node_modules/.bin/vsce` before its own `npm ci`, and otherwise uses a global `vsce`, which packaged 0.14.0 in 46 s instead of 4.5 s (known limitation of 0.14.1).

The dry run does everything except the release date commit, the tag, the push and the publication. It writes `artefacts/vsix-releases/scientific-data-viewer-<ver>.vsix` (`-pre-release.vsix` with `--pre-release`) and prints the date change it would make. It is more tolerant than a real run: uncommitted changes, a branch other than `main`, an invalid Marketplace login and a README that differs from its generator are warnings. It still asks a question when the release notes are missing, and when `OPENVSX_TOKEN` is not set (answer `y` to skip Open VSX, or pass `--skip-openvsx`).

## 7. Publish

Run `./publish.sh`, or `./publish.sh --pre-release`. Nothing is committed, tagged or pushed before the build and the tests pass. In order:

1. **Tools**: Node 22 or newer, npm, Python 3.13 or newer (`.venv/bin/python`, or `PYTHON=<path>`), vsce 4 or newer (the project's, else a global one, else `npx @vscode/vsce`), ovsx (global, else `npx ovsx`).
2. **Versions**: a CHANGELOG section for the version (`UNRELEASED`, or dated today; another date asks whether to continue), the release notes (asks when missing), a clean working tree, branch `main` not behind `origin`, tag `v<ver>` absent or already at `HEAD` (left by an interrupted run).
3. **Logins**: `OPENVSX_TOKEN` set, `vsce verify-pat eschalk0`.
4. **Build and test**: `npm ci`, `npm run lint` (stops when `eslint --fix` changed a file), `npm run compile`, `npm test` (`ELECTRON_RUN_AS_NODE` is unset first, so it works from a VS Code terminal; a failure asks whether to continue).
5. **Release date**: `UNRELEASED` becomes today's date in `CHANGELOG.md`; every Markdown link `CHANGELOG.md#<ver>---unreleased` outside the README and the CHANGELOG follows; the README is regenerated; the subject `docs: set the <ver> release date to <date>` is appended to the commit list of the PR summary; `pre-commit` formats these files first (in 0.13.1 a hook rewrote the list item and failed the commit). One commit, after a `(Y/n)` question. Example: "docs: set the 0.14.0 release date to 2026-12-11".
6. **README check**: `README.md` must equal a fresh generation.
7. **Package**: `artefacts/vsix-releases/scientific-data-viewer-<ver>.vsix`.
8. **Last question**: "Proceed with publishing? (y/N)".
9. **Tag and push**: tag `v<ver>` on `HEAD`, push `main` when it has local commits (the date commit), push the tag.
10. **Publish the same file** to both marketplaces: `vsce publish --packagePath <vsix>` and `ovsx publish <vsix> -p $OPENVSX_TOKEN`. A bare `vsce publish` would package again, and the published file would not be the tested one.
11. **Summary**: the marketplace URLs and the `gh release create` command to run.

| Option           | Effect                                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--dry-run`      | Checks, build, tests and package only                                                                                                                                      |
| `--pre-release`  | Published to the pre-release channel of both marketplaces; only users who clicked **Switch to Pre-Release Version** get it ([PUBLISHING.md](../PUBLISHING.md#pre-release)) |
| `--skip-tests`   | No `npm test`                                                                                                                                                              |
| `--skip-vscode`  | No VS Code Marketplace publication                                                                                                                                         |
| `--skip-openvsx` | No Open VSX publication                                                                                                                                                    |
| `--help`         | Usage                                                                                                                                                                      |

## 8. After publishing

1. Check the extension page on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=eschalk0.scientific-data-viewer) and on [Open VSX](https://open-vsx.org/extension/eschalk0/scientific-data-viewer), images of the README included.
2. Create the GitHub release: `gh release create v<ver> --notes-file docs/RELEASE_NOTES_<ver>.md`, with `--prerelease` for a pre-release.
3. After a pre-release: install it with **Switch to Pre-Release Version**, watch the issues, and bump `package.json` above that version before the stable release.

## When publish.sh stops half-way

- **Before the tag**: at most the release date commit exists, locally. Fix the cause and run again; a CHANGELOG heading dated today is accepted.
- **The release date commit failed** (a pre-commit hook): the changes are staged. Fix what the hook reports, `git add`, commit with the same subject, and run again.
- **A marketplace failed after the tag**: run again with `--skip-vscode` or `--skip-openvsx` for the one that succeeded; the tag at `HEAD` is reused.
- **Tag pushed, nothing published, a new commit is needed**: delete the tag (`git tag -d v<ver> && git push origin :refs/tags/v<ver>`), commit, run again.

More cases: [PUBLISHING.md](../PUBLISHING.md#publishsh-stopped-half-way).

## Rebuild an old release: scripts/release-vsix.sh

`.vsix` files are not versioned. `scripts/release-vsix.sh 0.12.1` rebuilds `artefacts/vsix-releases/scientific-data-viewer-0.12.1.vsix` from the tag `v0.12.1`: it checks the tag out in a temporary git worktree (`artefacts/build/v0.12.1`), uses the Node version of its `.nvmrc`, installs its dependencies with `npm ci` and packages it with its own vsce, as at release time. When the build fails (a dependency no longer installable), it downloads the package published on Open VSX instead. An existing file is kept unless `--force` is given. It needs git, Node through nvm, and network. The upgrade sandbox and the `migration` and `upgrade` steps of `paranoia.sh` call it for the releases they need.

## Manual publishing

Only when `publish.sh` cannot run: [PUBLISHING.md](../PUBLISHING.md#manual-publishing-fallback) gives the same order as commands. Avoid `npm run publish` and `npm run openvsx-publish` (they package the working tree again, without the checks) and `npm version` (it makes its own commit and tag).
