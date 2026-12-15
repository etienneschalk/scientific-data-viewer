# Scientific Data Viewer v0.14.1 Release Notes

**TL;DR** — The extension pages (Open VSX, Marketplace, VS Code) get a Changelog tab. New documentation in three parts: a user guide, a developer guide and a knowledge base for coding agents (`docs/README.md`). The repository drops the v0.13 screenshots, and `publish.sh` packages the extension in a few seconds again.

## Rationale

### Changelog in the package

Open VSX, the Marketplace and the extension view of VS Code read the changelog from the `.vsix`, not from the repository. The `.vscodeignore` allowlist named `README.md` but not `CHANGELOG.md`, so the Changelog tab of the Open VSX page was empty and the other two had none. `!CHANGELOG.md` adds it: 87 files instead of 86, and the package grows from 277 KB to 363 KB. `vsce` rewrites the relative links of the changelog to GitHub, as for the README.

### Documentation for users, developers and agents

The README was the only user documentation, and the developer docs had grown by accretion (`docs/DEVELOPMENT.md`, `docs/QUICKSTART.md`, `docs/TECHNICAL_ARCHITECTURE.md`), partly stale. The new docs are plain Markdown read on GitHub, without a documentation build, in three folders:

- `docs/user/`: for scientists using the extension, sorted by need: a tutorial (getting started), how-to guides (Python setup, opening, exploring, plotting, troubleshooting), reference (settings, commands, formats) and an explanation (how it works). This is the Diátaxis split; each page has one purpose.
- `docs/developer/`: for contributors: setup tutorial, architecture (codemap, boundaries, invariants: the ARCHITECTURE.md pattern), one page per part of the code, testing, recipes for common changes, release, conventions.
- `docs/agents/`: an exhaustive knowledge base for coding agents: every file, every message, CLI flag and JSON field, the internals, the invariants with their reasons, the tooling traps, the test inventory, and what past work sessions taught (decisions, rejected approaches, pitfalls, open threads). `CLAUDE.md` stays the short file loaded in every session and points to it.

The existing documents stay where they are, because scripts, the changelog and the release notes link to them. To keep the new docs true, a new check (`checks.py docs`, paranoia step `docs`) fails on a broken link, anchor or repository path, and `CLAUDE.md` asks agents to update the knowledge base in the same commit as the change.

### v0.13 screenshots

The README shows the v0.14 screenshots since 0.14.0. The four `media/screenshots/v0.13-*.png` files were kept until 0.14.0 was published, because the 0.13.1 page on the Marketplace loaded them from the repository. 0.14.0 replaced that page, so nothing uses them any more.

### `publish.sh` and the global `vsce`

`publish.sh` used the global `vsce` when one was installed. For 0.14.0, packaging took 46 s with it, and several minutes before `artefacts/` was cleaned. A CPU profile puts 43 of 48 s in `minimatch`: `vsce` checks each file of the project folder against the `.vscodeignore` patterns, and the `minimatch` 10.2.6 of the global install rebuilds a regular expression each time. `.vscodeignore` decides what goes into the package, not which files `vsce` reads, so `artefacts/`, `.vscode-test/` and `.venv/` are all checked.

The project's `vsce` is the same version (4.1.0) but runs with `minimatch` 11, forced by the `overrides` of `package.json`. It packages in 4.5 s. Paranoia's `package` step already used it (`npm run package`).

`publish.sh` now picks `./node_modules/.bin/vsce` first, then a global `vsce`, then `npx @vscode/vsce`. The same command checks the Marketplace login (`verify-pat`) and publishes: the project's `vsce` reads the login saved by `vsce login`.

## Upgrade notes

None: the extension's code, settings and Python environment (`ENVIRONMENT_REVISION`) are unchanged.

## Manual verification

1. `npx vsce ls | grep CHANGELOG`: `CHANGELOG.md` is listed (87 files).
2. `ls media/screenshots/`: no `v0.13-*.png` file. `grep -rn "v0.13-" README.md docs/documentation.json` finds nothing.
3. `./publish.sh --dry-run`: the tools check prints `vsce: 4.1.0 (./node_modules/.bin/vsce)`, and **Creating .vsix package...** takes a few seconds.
4. After publishing, the README on the Marketplace and Open VSX pages shows every image, and the Changelog tab shows the 0.14.1 section with working links (<https://open-vsx.org/extension/eschalk0/scientific-data-viewer/changes>).
5. Open `docs/README.md` on GitHub (branch of the release): the three guides and every link render; the diagrams and screenshots show. `.venv/bin/python scripts/paranoia/checks.py docs` prints `SUMMARY: links, anchors and repository paths of ... pages resolve`.

## Known limitations

- 0.14.0 and older versions keep an empty Changelog tab on Open VSX: a published version cannot be changed.
- On a fresh clone, `publish.sh` checks the tools before `npm ci`, so it can still fall back to a global `vsce`. Run `npm ci` once first.
- The older documents (`docs/DEVELOPMENT.md`, `docs/PLOTTING.md`, `CONTRIBUTING.md`, the README, the walkthrough text...) are not updated. Writing the new docs against the code found places where they, and a few parts of the code, disagree: the list is in `docs/agents/open-threads.md` § Found while writing these docs (0.14.1), left for later releases.

## Summary of changes

| Area            | Change                                                                                                          |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| **Added**       | `CHANGELOG.md` in the `.vsix` (Changelog tab)                                                                   |
| **Docs**        | User guide, developer guide, agents knowledge base (`docs/user`, `docs/developer`, `docs/agents`); check `docs` |
| **Removed**     | `media/screenshots/v0.13-*.png` (4 files)                                                                       |
| **Development** | `publish.sh` uses the project's `vsce` first (4.5 s, not 46 s)                                                  |
