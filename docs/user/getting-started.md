# Getting started

This tutorial takes you from installing the extension to a first plot, with the sample file that ships with the extension. Setting up Python can take a few minutes (uv downloads Python and the packages); the rest takes about a minute. You need no data of your own.

## Before you start

- VS Code 1.74 or newer, or an editor based on VS Code that installs extensions from Open VSX (Cursor, VSCodium...).
- [uv](https://docs.astral.sh/uv/getting-started/installation/) installed and on your `PATH`, for the recommended Python set up below. Check it in a terminal with `uv --version`.
- An internet connection: uv downloads Python 3.13 and the Python packages the first time.

If you cannot install uv, you can use a Python interpreter of yours instead (Python 3.10 or newer with xarray): see [Python environment](python-environment.md#option-b-your-own-interpreter).

## 1. Install the extension

1. Open the Extensions view (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>X</kbd>).
2. Search for `Scientific Data Viewer` and click **Install** on the extension published by `eschalk0`. The pages are on the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=eschalk0.scientific-data-viewer) and on the [Open VSX Registry](https://open-vsx.org/extension/eschalk0/scientific-data-viewer).

You should see the walkthrough **Get Started with Scientific Data Viewer** on the VS Code **Welcome** page. It has four steps: **Set up Python**, **Open the sample file**, **Explore and plot** and **Learn more**. Each step gets a check mark when its goal is reached.

If the walkthrough is not shown, open the Command Palette (<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>) and run **Scientific Data Viewer: Open Getting Started Walkthrough**.

## 2. Set up Python

The viewer reads files with xarray, in a Python process. The easiest way to get a Python with every package the viewer uses is to let the extension create its own environment with uv. It never changes your other Python installations.

1. In the walkthrough, select **Set up Python**.
2. Click **Let the Extension Manage Python (uv)**. It runs the command **Scientific Data Viewer: Set Up Extension-Managed Python Environment (uv)**.

You should see a notification `Scientific Data Viewer: creating its Python environment with uv (this can take a few minutes)…`. When it is done:

- a notification says `Extension virtual environment created successfully! The extension will now use its own isolated environment.`;
- the status bar (bottom right) shows a check mark and `SDV own-uv-env`;
- the step **Set up Python** gets its check mark.

The command also turns on the setting `scientificDataViewer.python.useExtensionOwnEnvironment` in your user settings.

If uv is not found, an error says `Failed to create extension environment: UvNotAvailableError: uv is not available`. Click **Install uv** in that notification, install uv, then restart VS Code (it reads the `PATH` when it starts) and click the button again.

> [!TIP]
> Not sure what Python the viewer uses? Click the `SDV ...` item in the status bar: it opens the [Cockpit](cockpit.md), whose readouts show the Python and xarray versions and the engines found. Its **Health** button opens the full report.

## 3. Open the sample file

1. In the walkthrough, select **Open the sample file** and click **Open Sample File**. You can also run **Scientific Data Viewer: Open Sample File** from the Command Palette.

You should see a new tab, `sample_climate.nc`, with **Loading data...** for a few seconds, then the viewer page.

The file is a small NetCDF-4 file (about 40 KB) with synthetic monthly climate data for 2020, made for this tour. The extension copies it to its storage folder first and opens the copy, so plots you save next to it do not land in the extension's install folder.

| Group       | Variable          | Dimensions       | Content                                     |
| ----------- | ----------------- | ---------------- | ------------------------------------------- |
| `/`         | `tas`             | `time, lat, lon` | Monthly near-surface air temperature (K)    |
| `/`         | `tas_global_mean` | `time`           | Its area-weighted global mean (K)           |
| `/`         | `sftlf`           | `lat, lon`       | Land area fraction (%)                      |
| `/stations` | `tas`             | `station, time`  | Temperature series at three grid points (K) |

## 4. Read the page

The page is a list of sections you can open and close. From top to bottom:

1. **File Information**. You should see the file path with a **Copy** button, then one line: the size, `Format: NetCDF`, `Available Engines: netcdf4, h5netcdf, scipy`, `Used Engine: netcdf4`, `Decoding: CF decoded` and a **Reopen raw** link. The engine is the xarray backend that opened the file.
2. **Xarray HTML Representation** and **Xarray Text Representation**: the views you know from Jupyter and from `print(dt)`, for the whole file.
3. **Xarray HTML Representation (for each group)** and **Xarray Text Representation (for each group)**: the same, one entry per group.
4. **Group: /**. You should see the dimensions `time` (12), `lat` (18) and `lon` (36), the coordinates `time`, `lat`, `lon`, and the variables `tas`, `tas_global_mean` and `sftlf`, with their type, shape and size.
5. **Group: /stations**, with the dimension `station` and the variable `tas`. Its coordinate list also shows `time`, `lat` and `lon`, inherited from the root group.
6. **Troubleshooting**, at the end: how the file was opened, the Python interpreter, the configuration and the versions of the packages. See [Troubleshooting](troubleshooting.md#the-troubleshooting-section-of-the-viewer).

Click the row of `tas` in **Group: /**. You should see its **Attributes** (`units`, `long_name`, `standard_name`...), a closed **Xarray Encoding** section and a **Plot** section. Open **Xarray Encoding**: `tas` is stored as packed integers with `scale_factor` and `add_offset`, which xarray decodes for you.

In the **Scientific Data Viewer** side bar (its icon in the Activity Bar), the **Scientific Data Structure** view shows an outline of the file. Click an entry to scroll the page to it.

## 5. Make a first plot

1. Click the row of `tas_global_mean`, then **Create Plot** in its **Plot** section.

   You should see a line plot of the 12 monthly values. Above the image, the layout line reads `line` and `x time`: the plot kind and where each dimension went. The step **Explore and plot** of the walkthrough gets its check mark.

2. Do the same for `sftlf`. You should see a map, with the layout line `image`, `y lat`, `x lon`.
3. Do the same for `tas`. It has three dimensions, so the viewer draws one map per month: 12 panels, 4 per row. The layout line reads `image`, `col time`, `col_wrap 4`, `y lat`, `x lon`, `size 4`, `aspect 1`.

Every choice in the layout line was made automatically from the dimensions of the variable. The image below shows the same kind of plot for a variable of another file.

![A (time, lat, lon) temperature variable plotted as one map per month, with the layout line above the plot](../../media/screenshots/v0.14-plot-facets-dark.png)

## 6. Change one setting

1. In the **Plot** section of `tas`, click **Settings**. The plot settings open under the button, on the tab **This variable**.
2. In **Dimension slices**, find `time` and type `0` in the **start** box and `6` in the **stop** box.
3. Press <kbd>Enter</kbd>, or click **Create Plot** at the bottom of the settings.

You should see 6 panels, January to June 2020. In the layout line, `time 0:6` is outlined and ends with a dot: you set it. The other items stay automatic. Press <kbd>Escape</kbd> to close the settings.

Slices count from 0 and exclude the stop, as in Python: `0:6` is `isel(time=slice(0, 6))`. A single number in **start**, with **stop** empty, selects one index: `6` is July 2020.

## What you have now

- An extension-managed Python 3.13 environment with xarray, matplotlib, the engines for every supported format except Kerchunk, and the packages that read remote Zarr stores (`fsspec`, `aiohttp`, `obstore`).
- A copy of the sample file in the extension's storage. Open it again at any time with **Scientific Data Viewer: Open Sample File**.

To open your own files, click a supported file in the Explorer: it opens in the viewer as the sample did. To look at public data without downloading it, use **Remote Data (Zarr)** in the same side bar, or run **Scientific Data Viewer: Open Remote Dataset (Zarr URL)...**.

## Next steps

- [Opening files](opening-files.md): every way to open a file, folders and Zarr stores, raw and decoded values.
- [Remote data](remote-data.md): Zarr stores from STAC catalogs or by URL, the download budget, stores behind a login.
- [Exploring data](exploring-data.md): the viewer page section by section.
- [Plotting](plotting.md): every plot control, settings levels, flags, log scale.
- [Supported formats](formats.md): extensions, engines and packages per format.
- [Python environment](python-environment.md): how the interpreter is chosen, managing the extension's environment, using your own Python.
- [Settings](settings.md) and [Commands](commands.md): reference lists.
- [Troubleshooting](troubleshooting.md): messages, logs and bug reports.
- [How it works](how-it-works.md): what runs where, network use, files written, security.
