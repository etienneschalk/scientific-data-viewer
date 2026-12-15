# v0.15.0 — Remote Zarr stores: STAC catalogs and URLs; user, developer and agent guides

Branch `eschalk/v0.15.0`, based on `main` (v0.14.0, released 2026-12-11): the remote data, the user, developer and agent guides, the changelog in the `.vsix` and faster packaging in `publish.sh`.

Design: [REMOTE_ZARR.md](../design/REMOTE_ZARR.md) (catalogs, measurements, phases P1-P4; § 10.2 for what P1 and P2 built). Hub: [GETTING_STARTED.md](./GETTING_STARTED.md). Test plan: [MANUAL_TEST_PLAN_0.15.0.md](./MANUAL_TEST_PLAN_0.15.0.md).

## Summary

| Change                       | Effect                                                                                                                                                                                                                                                     |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remote Data view             | View of the extension's side bar: STAC catalogs (`remote.catalogs`: EOPF API, Copernicus Marine static) > collections > items (20 per page) > Zarr assets                                                                                                  |
| Open at a group              | A group or band asset opens the whole product (only its root has consolidated metadata), scrolled to the group (URI fragment)                                                                                                                              |
| Search                       | Magnifier of a STAC API collection: period, area, least cloudy or most recent first; results first under the collection                                                                                                                                    |
| Recent, Copy URL             | Last 10 remote stores opened (view or URL); Copy URL on every node; **Add STAC Catalog...** writes the user settings                                                                                                                                       |
| What VS Code requests        | `remote.catalogs` machine-scoped, user settings only; a public catalog's links and redirects to private addresses not followed                                                                                                                             |
| Command                      | **Open Remote Dataset (Zarr URL)...**: `https://`, `http://`, `s3://`, `gs://`; input box filled from the clipboard, validated while typing                                                                                                                |
| Backend `remote.py`          | Store over fsspec HTTP (`s3://` / `gs://` as public HTTPS, bucket region), no default indexes, 403 = absent, errors with what to do                                                                                                                        |
| Download budget              | Plot refused before reading when its chunks pass `remote.maxDownloadMB` (64 MB), with size and chunk shape; read backstop                                                                                                                                  |
| Cheaper plots                | A refusal lists the plots that fit: one map, one series per leading dimension, a centred window of whole chunks, the variable in sibling groups (largest first)                                                                                            |
| Planetary Computer           | An Azure store refusing anonymous reads gets a read token from Planetary Computer's anonymous endpoint, sent to that store only                                                                                                                            |
| Datacube in tooltips         | Collections, items and Zarr assets show the dimensions and variables the catalog declares (`cube:dimensions`, `cube:variables`)                                                                                                                            |
| Estimate next to Create Plot | What each plot of a remote store reads, from the chunk grid in the encoding, updated as the slices are typed; above the budget in the warning color                                                                                                        |
| Credentials                  | Token, user and password or S3 keys per bucket / server, in VS Code secret storage; one target's set in `SDV_REMOTE_CREDENTIALS` per run; S3 keys via obstore                                                                                              |
| Info of a remote store       | URL as File Path, "Zarr (remote)", no size, no min / max of datetime variables                                                                                                                                                                             |
| Saved plots and exports      | First workspace folder (else home), `sdv-plots/<store name>/`                                                                                                                                                                                              |
| Python packages              | `fsspec`, `aiohttp`, `obstore` in the extension's own environment (rebuilt once); install link on the error page; Getting Started page                                                                                                                     |
| Design and prototype         | `docs/design/REMOTE_ZARR.md`, `scripts/prototypes/remote_zarr.py` (output in `artefacts/prototypes/remote_zarr/`)                                                                                                                                          |
| Zarr floor                   | xarray before 2025.3 reported as missing for Zarr (`xarray>=2025.3`) instead of an AttributeError; Python 3.11 and zarr-python 3 stated                                                                                                                    |
| Screenshot tool              | `--file <URL>` for a remote store                                                                                                                                                                                                                          |
| Tour of the feature          | `record.mjs --scenario remote-tour.mjs`: screenshots in a real VS Code, on the real catalogs (`artefacts/remote-tour/shots/`)                                                                                                                              |
| Guides                       | `docs/README.md` hub: user guide (`docs/user/`, 12 pages with `remote-data.md`), developer guide (`docs/developer/`, 11), agent knowledge base (`docs/agents/`, 12); `checks.py docs` (paranoia step `docs`) for their links, anchors and repository paths |
| Changelog in the package     | `.vscodeignore`: `!CHANGELOG.md`, so Open VSX, the Marketplace and VS Code show a Changelog tab (92 files)                                                                                                                                                 |
| v0.13 screenshots            | `media/screenshots/v0.13-*.png` removed (4 files); nothing references them                                                                                                                                                                                 |
| `publish.sh`                 | `VSCE_CMD` is `./node_modules/.bin/vsce` when present, then a global `vsce`, then `npx @vscode/vsce`: 4.5 s to package, not 46 s                                                                                                                           |
| Demo video                   | Made again before the remote data (artefact, not committed): 84.5 s, 8.8 MB; GIF of 40–60 s, 2.8 MB                                                                                                                                                        |
| Security review              | Secrets out of plot errors and logs (`RemoteReadError`, `redact`), `NETRC` off, tokens and passwords over `http://` to this machine only, IPv6 forms of local addresses and catalog search bodies checked                                                  |
| Own side bar                 | Activity Bar icon `scientificDataViewer`: the outline (from the Explorer) and the Remote Data view, view ids unchanged                                                                                                                                     |
| Nested attributes            | `nestedAttributesView` also for variable and coordinate attributes and every Xarray Encoding section (`renderEntries`); outline ids follow                                                                                                                 |
| Search design                | `docs/design/REMOTE_SEARCH.md`: editor tab, form + CQL2 text both ways + polygon + offline map; decisions of 2026-12-15, not built                                                                                                                         |

Measured with the backend CLI on real stores (this machine, 2026-11-30): what each fix of the branch changed.

| Case                                            | Without the fix                                        | With it                               |
| ----------------------------------------------- | ------------------------------------------------------ | ------------------------------------- |
| Info of AWS MUR SST (`s3://mur-sst/zarr-v1`)    | 29.3 s (min / max of the 6,443-day time axis)          | 2.9 s                                 |
| GFS `temperature_2m`, one map                   | read stopped by the budget after 45 s and 64.7 MB      | refused in 1.9 s (442.7 MB estimated) |
| ERA5 `2m_temperature`, no slice                 | one panel per hour: still drawing after 10 min, 2.6 GB | refused in 1.3 s (2.3 TB estimated)   |
| Copernicus Marine geo-chunked, series over land | HTTP 403 error on a chunk never written                | plots                                 |

And on the demo product of the test plan (EOPF Sentinel-2 L2A, tile T32TLP): info in 3.6 s (19 groups, 83 variables), plot of `r60m/b04` in 2.4 s, `r10m/b04` refused in 1.1 s (302.0 MB).

The Remote Data view on the live catalogs (2026-12-11): EOPF lists 16 collections, 20 Sentinel-2 L2A items per page with a `next` link; the search of the test plan (last 365 days, Nice, least cloudy) returns 20+ items of tile T32TLP, the first at 0.01 % cloud. Copernicus Marine lists 364 products; **GLOBAL_ANALYSISFORECAST_PHY_001_024** > **Statics (bathymetry)** > `downsampled4`: `deptho` plots in 2.3 s, while the full-resolution `static` store is refused (83.9 MB).

The cheaper plots a refusal lists, on the same stores (2026-12-11): ERA5 `2m_temperature` without a slice, `time = 0` (one map, 4.2 MB); GFS `temperature_2m`, the series along `lead_time` (12.3 MB, plotted in 8.7 s) and a 363 x 363 window (55.3 MB); EOPF `r10m/b02` (302.0 MB), a 4096 x 6144 window (50.3 MB) and `/measurements/reflectance/r60m/b02` (6.7 MB, plotted in 2.5 s). The 20 m band is not listed: in whole chunks it reads 75.5 MB.

Planetary Computer (2026-12-12): Daymet annual Hawaii (`https://daymeteuwest.blob.core.windows.net/daymet-zarr/annual/hi.zarr`) answers 409 to anonymous requests; signed, its info takes 3.2 s and a `tmax` map 2.3 s (token request 0.19 s). The token appears in no output and no log line.

The estimate next to Create Plot (2026-12-12, screenshot tool on Copernicus Marine `static`): `deptho` `Reads about 83.9 MB, above the 64.0 MB budget` (20 chunks of 512 x 1024 float64, edge chunks counted whole: the backend's 83.9 MB), `mask` 2.1 GB.

EOPF v3 (GeoZarr `multiscales`, 2026-12-13, the test plan's product in `cpm_v300`): `r10m/b04` (253.8 MB) refused in 1.7 s; the refusal offers a 5120 x 6144 window (62.9 MB) and the levels `r60m` (8.4 MB), `r120m` (1.7 MB), `r360m` (186.1 kB), `r720m` (46.2 kB), in that order (they came alphabetically before: `r120m` first). `r720m/b04` plots in 2.1 s. Same figures on tile T27TUE (2026-12-12).

Credentials (2026-12-14) are tested against local servers only: one asking for a token or a user and password, one checking AWS Signature V4 with the saved keys (5 signed requests per open, all verified). A redirect to another host does not carry the token (aiohttp 3.13.2). Not run yet against AWS, CDSE or DestinE stores: `scripts/qa/remote/live_credentials.py` does it once `~/.config/sdv-dev/test-credentials.env` exists (against the local `private_store.py`, token and user and password: 5 checks passed each). The tour's last 5 shots open the local store with **Add credentials**, in a real VS Code.

## Testing

```bash
source ~/.nvm/nvm.sh && nvm use
npm run compile && npm run typecheck && npm run lint
env -u ELECTRON_RUN_AS_NODE npm test
.venv/bin/python -m pytest python/tests -q
.venv/bin/python scripts/architecture/generate.py --check
python scripts/generate_readme.py --no-timestamp     # README up to date
npx vsce ls | wc -l                                   # 92 files, CHANGELOG.md included
.venv/bin/python scripts/paranoia/checks.py docs      # links, anchors, repository paths of docs/
bash -n publish.sh
./node_modules/.bin/vsce verify-pat eschalk0          # the project's vsce reads the saved login
# Real stores, by hand: docs/v0.15/MANUAL_TEST_PLAN_0.15.0.md
# Private stores, live, with your test credentials (exit 125 without the file; paranoia lists it as EXTRA):
.venv/bin/python scripts/qa/remote/live_credentials.py
# Screenshots of the feature in a real VS Code (network, about 4 minutes):
env -u ELECTRON_RUN_AS_NODE node scripts/demo-video/record.mjs --skip-setup --scenario scripts/demo-video/remote-tour.mjs --out artefacts/remote-tour
```

## Commits

1. docs(remote): design for remote Zarr and STAC browsing, with its prototype
2. feat(remote): open public Zarr stores by URL, with a download budget (v0.15.0)
3. chore(remote): rebase on v0.14: environment revision 4, quick prototype run, test plan for the plot settings editor
4. feat(zarr): state the Zarr floor: Python 3.11, zarr-python 3, xarray 2025.3
5. chore(release): name the release 0.15.0, rebase on main (0.14.0 released)
6. feat(remote): Remote Data view, STAC catalogs down to their Zarr stores (P2)
7. feat(remote): a refused plot lists the cheaper plots that fit the budget (P3)
8. feat(remote): open Microsoft Planetary Computer stores with its anonymous read tokens (P3)
9. feat(remote): show the dimensions and variables a catalog declares, before opening (P3)
10. feat(remote): show what a plot reads next to Create Plot, before plotting (P3)
11. fix(remote): list the overview levels of a refusal finest first (P3)
12. chore(remote): screenshot tour of the P3 features (20 shots), test plan on the v3 copy of its product
13. docs(remote): the size next to Create Plot takes a new budget at the next load
14. feat(remote): open stores behind a login: tokens, user and password, S3 keys (P4)
15. fix(remote): S3 keys with zarr-python before 3.0.7 say so, not that obstore is missing
16. chore(remote): a local store behind a login, a live check of private stores, Add credentials under the message, 5 tour shots
17. chore(release): 0.14.1: remove the v0.13 screenshots, publish.sh uses the project's vsce (46 s -> 4.5 s)
18. docs(readme): regenerate for 0.14.1
19. chore(package): ship CHANGELOG.md in the .vsix (Changelog tab of Open VSX, the Marketplace and VS Code)
20. docs: user guide, developer guide and agent knowledge base, with a docs check
21. Merge branch 'eschalk/docs-knowledge-base': user, developer and agent guides (0.14.1)
22. fix(remote): the viewer page waits 60 s for a remote plot, like the host; remote-live is optional without its credentials file
23. docs(remote): remote data in the user, developer and agent guides
24. Merge branch 'eschalk/v0.14.1' into eschalk/v0.15.0: the changelog ships in the .vsix
25. docs(demo-video): the demo video lasts about 1 min 25 s (made again from the 0.14.1 package)
26. docs(release): 0.14.1 is folded into 0.15.0: one changelog section, release notes and PR summary
27. fix(security): credentials out of plot errors and logs, no .netrc passwords, tokens over http:// to this machine only, tighter catalog address checks
28. feat(ui): own Activity Bar side bar for the outline and Remote Data, nested attributes view for variables and encodings, design of a richer catalog search
