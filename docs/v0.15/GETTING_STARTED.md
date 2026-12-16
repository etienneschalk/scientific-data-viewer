# v0.15 — Getting started

v0.15.0 opens **public Zarr stores by URL**: the command **Open Remote Dataset (Zarr URL)...** takes an `https://`, `s3://` or `gs://` URL and shows the store like a local file, without downloading it. Plots of a remote store have a **download budget**: a plot whose chunks pass `scientificDataViewer.remote.maxDownloadMB` (64 MB) is refused before anything is read. The **Remote Data (Zarr)** view, in the extension's own side bar (new Activity Bar icon), finds the stores: it browses public STAC catalogs (ESA EOPF, Copernicus Marine, Planetary Computer by default) down to their Zarr assets, searches a collection by date, area and cloud cover, and keeps the stores opened recently. These are phases P1 and P2 of the [design](../design/REMOTE_ZARR.md). This page is the entry point: what to read, what to review closely, what to test.

It is built on `main` (v0.14.0, released 2026-12-11). Remote stores go through 0.14's opening code (`_open_with_engine`), so the decoding settings, **Reopen raw** and **Troubleshooting > How this file was opened** work for them too.

---

## Where to start

| Time you have | Do this                                                                                                                                                                                          |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **15 min**    | Read the TL;DR and **Upgrade notes** of the [release notes](../RELEASE_NOTES_0.15.0.md), and [§ What could break users](#what-could-break-users). Run the [automated checks](#automated-checks). |
| **2 h**       | Add the [manual test plan](./MANUAL_TEST_PLAN_0.15.0.md) (about 2 h, real public data; M21 needs an account) and a review of [the high-risk code](#review).                                      |
| **More**      | The [design](../design/REMOTE_ZARR.md): public catalogs, measurements on 13 stores, findings, phases, and § 10.2 to § 10.5 (what P1 to P4 built, and the choices made).                          |

---

## Map of the v0.15 documents

| Document                                                   | What it is for                                                         | Read it when                               |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------ |
| **GETTING_STARTED.md** (this page)                         | Hub: reading order, risks, review and test plan                        | First                                      |
| [REMOTE_ZARR.md](../design/REMOTE_ZARR.md)                 | Design: catalogs, measurements, findings, phases P1-P4, open questions | To understand the choices and what is next |
| [RELEASE_NOTES_0.15.0.md](../RELEASE_NOTES_0.15.0.md)      | For users and reviewers: what changed, why, upgrade notes              | Before testing; published with the release |
| [CHANGELOG.md](../../CHANGELOG.md) (0.15.0 section)        | Every change with its files and tests                                  | To find where something was changed        |
| [PR_SUMMARY_0.15.0.md](./PR_SUMMARY_0.15.0.md)             | Merge request description: tables, test commands, commit list          | When opening / reviewing the PR            |
| [MANUAL_TEST_PLAN_0.15.0.md](./MANUAL_TEST_PLAN_0.15.0.md) | Click-by-click test plan on public datasets, with a results sheet      | Before merging                             |

No separate upgrade test plan: the one upgrade effect (the extension's own environment rebuilt once) is step M12 of the manual test plan. Run `scripts/upgrade-sandbox.sh` before releasing (CLAUDE.md: a release that changes the uv environment).

---

## What could break users

| #   | Risk                                                                                                     | Who                                          | Safety net                                                                                                                                                                                                                                 | Left to check by hand |
| --- | -------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| 1   | **The extension's own environment is rebuilt** at the first start (new requirements `fsspec`, `aiohttp`) | `useExtensionOwnEnvironment` users           | Existing mechanism: progress notification, the previous environment is kept and restored if the rebuild fails (offline)                                                                                                                    | M12, upgrade sandbox  |
| 2   | **A local path is taken for a URL** by the new location parsing                                          | Everyone                                     | Only `https`, `http`, `s3`, `gs`, `gcs` followed by `://` count as URLs; a Windows drive letter is not a scheme (tested); every local test passes                                                                                          | M13                   |
| 3   | **A remote plot downloads a lot**                                                                        | Remote users                                 | The estimate refuses a plot before reading; a second check stops a read past the budget; 64 MB by default                                                                                                                                  | M4-M9                 |
| 4   | **A private chunk reads as empty**: a 403 is read as "absent" for every key                              | Stores with public metadata but private data | Needed for Copernicus Marine (chunks over land answer 403); a store with no readable metadata is reported private. Not seen on any public store                                                                                            | —                     |
| 5   | **Plots or exports of a remote store land in an unexpected folder**                                      | Remote users                                 | The first workspace folder, else the home folder, under `sdv-plots/<store name>/` (tested)                                                                                                                                                 | M11                   |
| 6   | **VS Code requests URLs nobody chose**: the catalogs and their links                                     | Everyone who unfolds the view                | `remote.catalogs` is machine-scoped and read from the user settings only; a public catalog's links and redirects to private addresses are refused                                                                                          | M19 step 4            |
| 7   | **A new icon in every Activity Bar**; the outline leaves the Explorer                                    | Everyone                                     | The Remote Data view requests nothing until a catalog is unfolded; **Hide** in a view title's context menu; a view can be dragged back to the Explorer                                                                                     | M14                   |
| 8   | **A catalog asset opens the wrong store or group** (EOPF lists nodes inside a product)                   | EOPF users                                   | A node opens the product root at its group; groups told from arrays by `zarr:node_type` or the `dataset` role (tested on a real EOPF item)                                                                                                 | M17                   |
| 9   | **A request to Microsoft for an Azure store** (Planetary Computer token)                                 | Users of `*.blob.core.windows.net` stores    | Asked only after the store refused an anonymous request; the token goes to that store only, shown nowhere; an unknown container keeps the refusal (tested)                                                                                 | M20                   |
| 10  | **A secret leaks**: saved credentials sent to the wrong host, or written where they can be read          | Users who save credentials                   | VS Code secret storage only; a run gets one target's set in an environment variable, checked again by the backend; not in arguments, logs, open report, `repr`; aiohttp drops the token on a redirect to another host (all tested offline) | M21                   |

---

## Review

The code worth reading slowly, most important first:

1. **`_remote_store`** in `python/sdv_backend/remote.py`: the zarr store wrapper. A 403 becomes "absent", data bytes are counted against the budget. Every remote read goes through it.
2. **`download_budget_refusal`** (same file) and its call in `plotting/api.py`: the chunk arithmetic (indices touched per dimension, stored dtype). A wrong estimate either refuses good plots or lets big ones through. Tests: `test_the_estimate_counts_the_chunks_a_selection_touches`. Then `_cheaper_plots` and `_window`: the plots a refusal offers (each estimated again before it is listed, so a listed plot fits).
3. **`parse_location`** in `cli.py` and the `RemoteUrl` branches in `formats/detect.py`, `opening.py`, `info/extract.py`: local files must take exactly the path they took before.
4. **`_open_remote`** in `opening.py`: the remote branch of `open_datatree_with_fallback`. It passes the store `remote.py` builds to `_open_with_engine` (optional `prepared` location), then turns failures into messages and refuses an empty tree.
5. **`src/common/remote.ts`** and its uses in `UIController.ts` (`requireCurrentFile`, `checkFileSize`) and `DataProcessor.ts` (location given to the backend, budget argument, 60 s minimum timeout).
6. **What VS Code may request**, in `src/remote/`: `RemoteDataProvider.get` and `assetUri` (private hosts, unsupported schemes), `isPrivateHost` and `redirectRefusal` in `stac.ts`, `getRemoteCatalogs` in `src/common/config.ts` (user settings only).
7. **`zarrAssets`** in `src/remote/stac.ts`: which store and group an asset opens. Then `DataViewerPanel` (`revealGroup`, an open store matched without its fragment).
8. **`planetary_computer_params`** in `python/sdv_backend/remote.py` and its use in `remote_open_location`: when Microsoft is asked, and where the token goes (`params` of that store's file system only).
9. **`plotEstimate`** and `chunksTouched` in `src/panel/webview/plotSettings.ts`: the estimate next to Create Plot, the backend's `estimate_bytes` rewritten in TypeScript (Python slice semantics: negative indices, steps, out-of-range indices). If the two disagree, the note says a plot fits and the backend refuses it, or the reverse.
10. **Credentials**: `CredentialStore.environmentFor` and `credentialTarget` in `src/remote/credentials.ts` (which set a run gets), the `CMD_ADD_REMOTE_CREDENTIALS` case of `handleExecuteCommand` in `UIController.ts` (the webview's arguments are ignored), and in `remote.py` `credentials_for` (target checked again), `remote_open_location` (header or obstore, no Planetary Computer token with credentials) and `_s3_store` (endpoint and region rules).

Not worth a slow read: the docs, `docs/architecture/` (generated), `package.json` contributions, the tree items of `RemoteDataView.ts`, the screenshot tool's `--file <URL>`, `scripts/demo-video/remote-tour.mjs`.

---

## Automated checks

```bash
source ~/.nvm/nvm.sh && nvm use
npm run compile && npm run typecheck && npm run lint
env -u ELECTRON_RUN_AS_NODE npm test                       # 434 passing (40 in test/suite/remote/)
.venv/bin/python -m pytest python/tests -q                  # 448 passed (37 of them in test_remote.py, offline)
.venv/bin/python scripts/architecture/generate.py --check
pre-commit run --all-files
.venv/bin/python scripts/qa/remote/live_credentials.py   # private stores, live; exit 125 (paranoia: EXTRA) without ~/.config/sdv-dev/test-credentials.env
```

On the oldest stack where Zarr works (Python 3.11, xarray 2025.6.1, zarr 3.0.8):

```bash
cd python && uv run --no-project --python 3.11 --with "xarray==2025.6.1" --with "zarr==3.0.8" \
  --with fsspec --with aiohttp --with pytest --with matplotlib --with "numpy<2.3" --with "pandas<2.3" \
  python -m pytest tests/test_remote.py -q
```
