# Scientific Data Viewer v0.14.1 Release Notes

**TL;DR** — The extension pages (Open VSX, Marketplace, VS Code) get a Changelog tab. The repository drops the v0.13 screenshots, and `publish.sh` packages the extension in a few seconds again.

## Rationale

### Changelog in the package

Open VSX, the Marketplace and the extension view of VS Code read the changelog from the `.vsix`, not from the repository. The `.vscodeignore` allowlist named `README.md` but not `CHANGELOG.md`, so the Changelog tab of the Open VSX page was empty and the other two had none. `!CHANGELOG.md` adds it: 87 files instead of 86, and the package grows from 277 KB to 363 KB. `vsce` rewrites the relative links of the changelog to GitHub, as for the README.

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

## Known limitations

- 0.14.0 and older versions keep an empty Changelog tab on Open VSX: a published version cannot be changed.
- On a fresh clone, `publish.sh` checks the tools before `npm ci`, so it can still fall back to a global `vsce`. Run `npm ci` once first.

## Summary of changes

| Area            | Change                                                         |
| --------------- | -------------------------------------------------------------- |
| **Added**       | `CHANGELOG.md` in the `.vsix` (Changelog tab)                  |
| **Removed**     | `media/screenshots/v0.13-*.png` (4 files)                      |
| **Development** | `publish.sh` uses the project's `vsce` first (4.5 s, not 46 s) |
