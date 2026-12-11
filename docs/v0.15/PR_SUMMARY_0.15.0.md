# v0.15.0 — Remote Zarr stores, opened by URL

Branch `eschalk/remote-zarr-design`, based on `main` (v0.14.0, released 2026-12-11).

Design: [REMOTE_ZARR.md](../design/REMOTE_ZARR.md) (catalogs, measurements, phases P1-P4; § 10.2 for what P1 built). Hub: [GETTING_STARTED.md](./GETTING_STARTED.md). Test plan: [MANUAL_TEST_PLAN_0.15.0.md](./MANUAL_TEST_PLAN_0.15.0.md).

## Summary

| Change                  | Effect                                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Command                 | **Open Remote Dataset (Zarr URL)...**: `https://`, `http://`, `s3://`, `gs://`; input box filled from the clipboard, validated while typing |
| Backend `remote.py`     | Store over fsspec HTTP (`s3://` / `gs://` as public HTTPS, bucket region), no default indexes, 403 = absent, errors with what to do         |
| Download budget         | Plot refused before reading when its chunks pass `remote.maxDownloadMB` (64 MB), with size and chunk shape; read backstop                   |
| Info of a remote store  | URL as File Path, "Zarr (remote)", no size, no min / max of datetime variables                                                              |
| Saved plots and exports | First workspace folder (else home), `sdv-plots/<store name>/`                                                                               |
| Python packages         | `fsspec`, `aiohttp` in the extension's own environment (rebuilt once); install link on the error page; Getting Started page                 |
| Design and prototype    | `docs/design/REMOTE_ZARR.md`, `scripts/prototypes/remote_zarr.py` (output in `artefacts/prototypes/remote_zarr/`)                           |
| Zarr floor              | xarray before 2025.3 reported as missing for Zarr (`xarray>=2025.3`) instead of an AttributeError; Python 3.11 and zarr-python 3 stated     |
| Screenshot tool         | `--file <URL>` for a remote store                                                                                                           |

Measured with the backend CLI on real stores (this machine, 2026-11-30): what each fix of the branch changed.

| Case                                            | Without the fix                                        | With it                               |
| ----------------------------------------------- | ------------------------------------------------------ | ------------------------------------- |
| Info of AWS MUR SST (`s3://mur-sst/zarr-v1`)    | 29.3 s (min / max of the 6,443-day time axis)          | 2.9 s                                 |
| GFS `temperature_2m`, one map                   | read stopped by the budget after 45 s and 64.7 MB      | refused in 1.9 s (442.7 MB estimated) |
| ERA5 `2m_temperature`, no slice                 | one panel per hour: still drawing after 10 min, 2.6 GB | refused in 1.3 s (2.3 TB estimated)   |
| Copernicus Marine geo-chunked, series over land | HTTP 403 error on a chunk never written                | plots                                 |

And on the demo product of the test plan (EOPF Sentinel-2 L2A, tile T32TLP): info in 3.6 s (19 groups, 83 variables), plot of `r60m/b04` in 2.4 s, `r10m/b04` refused in 1.1 s (302.0 MB).

## Testing

```bash
source ~/.nvm/nvm.sh && nvm use
npm run compile && npm run typecheck && npm run lint
env -u ELECTRON_RUN_AS_NODE npm test
.venv/bin/python -m pytest python/tests -q
.venv/bin/python scripts/architecture/generate.py --check
python scripts/generate_readme.py --no-timestamp     # README up to date
npx vsce ls | wc -l                                   # 82 files
# Real stores, by hand: docs/v0.15/MANUAL_TEST_PLAN_0.15.0.md
```

## Commits

1. docs(remote): design for remote Zarr and STAC browsing, with its prototype
2. feat(remote): open public Zarr stores by URL, with a download budget (v0.15.0)
3. chore(remote): rebase on v0.14: environment revision 4, quick prototype run, test plan for the plot settings editor
4. feat(zarr): state the Zarr floor: Python 3.11, zarr-python 3, xarray 2025.3
5. chore(release): name the release 0.15.0, rebase on main (0.14.0 released)
