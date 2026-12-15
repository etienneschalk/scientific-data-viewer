# Pull Request: Release 0.14.1 — changelog in the package, documentation for users, developers and agents, v0.13 screenshots removed, faster packaging in publish.sh

## Summary

Patch release on top of 0.14.0, on `eschalk/v0.14.1`. No change in the extension's behaviour; new documentation. See [`RELEASE_NOTES_0.14.1.md`](../RELEASE_NOTES_0.14.1.md).

- **Changelog in the package**: `CHANGELOG.md` was not in the `.vscodeignore` allowlist, so the Changelog tab of Open VSX was empty (none on the Marketplace or in VS Code). The `.vsix` now holds it: 87 files, 363 KB instead of 277 KB.
- **Documentation in three parts**: user guide (`docs/user/`), developer guide (`docs/developer/`) and a knowledge base for coding agents (`docs/agents/`), hub `docs/README.md`; `CLAUDE.md` points to the knowledge base. New check `checks.py docs` (paranoia step `docs`) for links, anchors and repository paths of these docs.
- **v0.13 screenshots removed**: the four `media/screenshots/v0.13-*.png`, kept only for the 0.13.1 Marketplace page, which 0.14.0 replaced.
- **`publish.sh` uses the project's `vsce` first**: the global `vsce` 4.1.0 brings `minimatch` 10.2.6 and took 46 s to package 0.14.0 (43 s of it in `minimatch`); the project's one, with `minimatch` 11, takes 4.5 s.

**Version:** `0.14.1` in `package.json` / `package-lock.json`

---

## Changes

| Area    | What                                                                                                                       |
| ------- | -------------------------------------------------------------------------------------------------------------------------- |
| Added   | `.vscodeignore`: `!CHANGELOG.md`; `CLAUDE.md` and `GETTING_STARTED.md` count 87 files                                      |
| Docs    | `docs/README.md`, `docs/user/` (11 pages), `docs/developer/` (11 pages), `docs/agents/` (12 pages), pointer in `CLAUDE.md` |
| Checks  | `scripts/paranoia/checks.py docs`, paranoia step `docs` (quick profile)                                                    |
| Removed | `media/screenshots/v0.13-*.png` (4 files); nothing references them                                                         |
| Fixed   | `publish.sh`: `VSCE_CMD` is `./node_modules/.bin/vsce` when present, then a global `vsce`, then `npx @vscode/vsce`         |
| Docs    | `CHANGELOG.md`, `docs/RELEASE_NOTES_0.14.1.md`, `docs/PUBLISHING.md` (install section), this summary                       |
| Python  | No change; `ENVIRONMENT_REVISION` unchanged                                                                                |
| Video   | Demo video made again from the 0.14.1 `.vsix` (artefact, not committed): 84.5 s, 8.8 MB; GIF of 40–60 s, 2.8 MB            |

## Testing

```bash
npx vsce ls | grep -c .                          # 87 files, CHANGELOG.md included
bash -n publish.sh
.venv/bin/python scripts/paranoia/checks.py docs   # links, anchors, repository paths of docs/
./node_modules/.bin/vsce verify-pat eschalk0     # the project's vsce reads the saved login
time ./node_modules/.bin/vsce package --out artefacts/t.vsix   # ~4.5 s
time vsce package --out artefacts/t.vsix                       # global vsce: ~46 s
```

## Commits

1. chore(release): 0.14.1: remove the v0.13 screenshots, publish.sh uses the project's vsce (46 s -> 4.5 s)
2. docs(readme): regenerate for 0.14.1
3. chore(package): ship CHANGELOG.md in the .vsix (Changelog tab of Open VSX, the Marketplace and VS Code)
4. docs: user guide, developer guide and agent knowledge base, with a docs check
