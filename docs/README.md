# Scientific Data Viewer documentation

Documentation of the [Scientific Data Viewer](../README.md) extension for VS Code, in three parts depending on who you are. Everything is plain Markdown, read directly on GitHub.

| You are                                                                                         | Start here                                    |
| ----------------------------------------------------------------------------------------------- | --------------------------------------------- |
| A **user**: you want to open and plot NetCDF, HDF5, Zarr, GRIB, GeoTIFF or CDF files in VS Code | [User guide](user/README.md)                  |
| A **contributor**: you want to build, test or change the extension                              | [Developer guide](developer/README.md)        |
| A **coding agent** (or a human who wants every detail)                                          | [Knowledge base for agents](agents/README.md) |

## Other documents in this folder

These documents existed before the three guides. They stay where they are, because scripts, the changelog and the release notes link to them; the guides link to them where they go deeper.

| Document                                                                                                           | Contents                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [PLOTTING.md](PLOTTING.md)                                                                                         | How a plot is made: from the controls to the backend's layout decision, colormaps, log scale, CF flags.                                                           |
| [architecture/README.md](architecture/README.md)                                                                   | Architecture diagrams generated from the code (never edit by hand).                                                                                               |
| [PUBLISHING.md](PUBLISHING.md)                                                                                     | Publishing to the VS Code Marketplace and Open VSX, accounts and tokens.                                                                                          |
| [SCREENSHOTS.md](SCREENSHOTS.md)                                                                                   | The screenshot tool (`npm run screenshots`) and the README images.                                                                                                |
| [DEVELOPMENT.md](DEVELOPMENT.md)                                                                                   | The original developer guide: Python scripts, building, testing, debugging, paranoia, artefacts. Partly superseded by the [developer guide](developer/README.md). |
| [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md)                                                             | Short architecture summary; superseded by [developer/architecture.md](developer/architecture.md).                                                                 |
| [QUICKSTART.md](QUICKSTART.md)                                                                                     | Old quick start mixing users and contributors; superseded by [user/getting-started.md](user/getting-started.md) and [developer/setup.md](developer/setup.md).     |
| [GITHUB_ACTIONS_SETUP.md](GITHUB_ACTIONS_SETUP.md), [PRE_COMMIT_SETUP.md](PRE_COMMIT_SETUP.md)                     | CI workflows and pre-commit hooks.                                                                                                                                |
| [XARRAY_PLOT_GUI_DESIGN.md](XARRAY_PLOT_GUI_DESIGN.md), [XARRAY_NESTED_ATTRIBUTES.md](XARRAY_NESTED_ATTRIBUTES.md) | Design notes: xarray plot API analysis, nested attributes.                                                                                                        |
| [design/REMOTE_ZARR.md](design/REMOTE_ZARR.md)                                                                     | Design of remote data (0.15.0): public catalogs that list Zarr stores, measurements on 13 stores, security rules, phases P1 to P4 and what each built (§ 10).     |
| [documentation.json](documentation.json)                                                                           | Source of the generated [README](../README.md) (with `package.json`): edit it, then run `scripts/generate_readme.py --no-timestamp`.                              |
| `RELEASE_NOTES_<version>.md`                                                                                       | Release notes of each version, for example [0.14.0](RELEASE_NOTES_0.14.0.md). The full list of changes is the [changelog](../CHANGELOG.md).                       |
| [v0.13/](v0.13/README.md), `v0.14/`                                                                                | Working documents of a release: planning, feature designs, manual test plans, PR summaries. Historical once the release is out.                                   |
| [v0.15/GETTING_STARTED.md](v0.15/GETTING_STARTED.md)                                                               | Hub of the release in progress (0.15.0, remote data): reading order, risks, code to review, test commands; next to its PR summary and manual test plan.           |
| [archive/](archive/README.md)                                                                                      | Older proposals and PR texts.                                                                                                                                     |
