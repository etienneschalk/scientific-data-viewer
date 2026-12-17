# Exploring data

This page walks through the viewer page of an open file, from top to bottom, with the exact titles and buttons you see, then the **Scientific Data Structure** outline and the HTML export. It is for users who have opened a file and want to know what each part shows and does.

Plotting has its own page: [Plotting](plotting.md). If the file does not open, see [Opening files](opening-files.md) and [Troubleshooting](troubleshooting.md).

![The top of the viewer page: header, File Information, the xarray DataTree representation, and the Plot section of the first group](../../media/screenshots/v0.14-overview-light.png)

## The page from top to bottom

While the file loads, the page shows `Loading data...`. Then the sections below appear, in this order. Each section title opens or closes its section.

| Section                                                                | Open at first       | What it shows                                                                    |
| ---------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------- |
| [Header](#header)                                                      | always shown        | name and version, load time, plot buttons, export, collapse / expand, refresh    |
| [File Information](#file-information)                                  | open                | path, size, format, xarray engines, decoding mode                                |
| [Xarray HTML Representation](#xarray-representations)                  | open                | the HTML view of the whole file, as in a notebook                                |
| [Xarray Text Representation](#xarray-representations)                  | closed              | the text view of the whole file                                                  |
| [Xarray HTML Representation (for each group)](#xarray-representations) | closed              | the HTML view of each group                                                      |
| [Xarray Text Representation (for each group)](#xarray-representations) | closed              | the text view of each group                                                      |
| [Group cards](#groups) (`Group: /`, `Group: /a`...)                    | the first card open | dimensions, coordinates, variables, attributes, encoding and plots of each group |
| [Troubleshooting](#troubleshooting)                                    | closed              | how the file was opened, the Python interpreter, the configuration, versions     |

Switching to another editor tab and back keeps the page as you left it: open sections, plots and plot settings. Closing the tab stops the plots that are still running and forgets the plot settings of that tab.

## Header

The header stays at the top of the page when you scroll, and so does the title of the top-level section you are in.

| Element        | Label or tooltip                                                        | What it does                                                                                                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title          | `Scientific Data Viewer` and a version badge (`v0.15.0`)                |                                                                                                                                                                                                                                                |
| Load time      | `Loaded: 2026-12-12T10:30:00.000+01:00` and a clock icon                | When the file was loaded. Local time, or UTC with the setting [`showLoadTimeInLocalTime`](settings.md#scientificdataviewershowloadtimeinlocaltime) off. Shows `Loading...` during a reload.                                                    |
| **Plot all**   | Plot every data variable of the file, 5 at a time (slow on large files) | See [Plot many variables](plotting.md#plot-many-variables).                                                                                                                                                                                    |
| **Cancel all** | Cancel every running plot                                               | Shown only while plots run.                                                                                                                                                                                                                    |
| Disk icon      | Save all plots                                                          | Saves every plot shown, see [Save, open or copy a plot](plotting.md#save-open-or-copy-a-plot).                                                                                                                                                 |
| Bin icon       | Clear all plots (the plot settings are kept)                            | Removes every plot image from the page.                                                                                                                                                                                                        |
| Download icon  | Export Webview Content                                                  | See [Export the page](#export-the-page).                                                                                                                                                                                                       |
| Collapse icon  | Collapse All Sections                                                   | Closes every section of the page.                                                                                                                                                                                                              |
| Expand icon    | Expand All Sections (except Xarray Encoding)                            | Opens every section except the **Xarray Encoding** ones. With the setting [`expandAllIncludesXarrayEncoding`](settings.md#scientificdataviewerexpandallincludesxarrayencoding) on, its tooltip is `Expand All Sections` and it opens them too. |
| Circular arrow | Refresh                                                                 | Reloads the file.                                                                                                                                                                                                                              |

**Refresh** runs Python again on the file with the current settings, then rebuilds the group cards (only the first one open) and the representations. The plots shown are cleared; the plot settings and the raw mode (below) are kept. Use it after changing a setting (see [When a change applies](settings.md#when-a-change-applies)) or after the file changed on disk.

## File Information

- **File Path:** the full path of the file, with a **Copy** button.
- One line with **Size**, **Format**, **Available Engines** (the xarray engines installed for this format, in the order they are tried), **Used Engine** (the one that opened the file) and **Decoding**. For the bundled sample file: `Size: 40.54 kB · Format: NetCDF · Available Engines: netcdf4, h5netcdf, scipy · Used Engine: netcdf4 · Decoding: CF decoded`.

Sizes use powers of 1024 (`B`, `kB`, `MB`, `GB`, `TB`). The format names and engines of each file type are listed in [Formats](formats.md).

For a remote Zarr store, **File Path** is the URL, **Format** is `Zarr (remote)`, and there is no **Size**. See [Remote data](remote-data.md#what-is-different-from-a-local-file).

**Decoding** shows how xarray decoded the CF attributes of the file:

| Value                                                   | Meaning                                                                                                                                                      |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `CF decoded`                                            | Normal opening: fill values masked, `scale_factor` / `add_offset` applied, times decoded, as chosen by the [decoding settings](settings.md#decoding-xarray). |
| `degraded (decode_times=False, decode_timedelta=False)` | The time units could not be decoded: the viewer opened the file again with time decoding off. Times show as stored numbers.                                  |
| `raw (no CF decoding)`                                  | The tab was reopened with **Reopen raw**.                                                                                                                    |

After the decoding mode, a link reloads the file:

- **Reopen raw**: reloads this tab without any CF decoding: no `_FillValue` masking, no `scale_factor` / `add_offset`, no time or coordinate decoding. Use it to see the values as stored in the file, for example to check packed integers or fill values. Plots of this tab use the raw values too.
- **Reopen decoded**: shown in raw mode, goes back to normal decoding.

The raw mode belongs to the tab: **Refresh** keeps it, it is never saved, and a new tab opens decoded. [Opening files](opening-files.md) explains decoding in more detail.

## Xarray representations

These four sections show what xarray users see in a notebook:

- **Xarray HTML Representation**: the HTML view of the whole file (`xarray.DataTree` for files with groups, `xarray.Dataset` otherwise), with its folding sections and the attribute and data icons of xarray.
- **Xarray Text Representation**: the same as text (what `print(ds)` shows), with a **Copy** button.
- **Xarray HTML Representation (for each group)** and **Xarray Text Representation (for each group)**: one entry per group, closed at first, showing the group as an `xarray.Dataset` (`DataTree.to_dataset()`). With the setting [`showInheritedCoordinates`](settings.md#scientificdataviewershowinheritedcoordinates) on, a group also shows the coordinates of its parents. Each text entry has its own **Copy** button.

## Groups

Each group of the file gets a card, titled `Group: /` for the root group and `Group: /path` for the others, followed by its counts, for example `3 dimensions · 3 coordinates · 3 variables`. A file without groups (most NetCDF-3 and GeoTIFF files) has one card, `Group: /`. Cards are sorted by path, unless the setting [`orderGroupsAlphabetically`](settings.md#scientificdataviewerordergroupsalphabetically) is off. The first card is open at first.

A card holds these sections, each with a count badge after its title:

| Section              | Open at first | Content                                                                                                                                                                                                                 |
| -------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plot**             | open          | **Plot group**, **Settings** and the summary of the plot settings that apply to the group. Shown when the group or one of its subgroups has a data variable. See [Plotting](plotting.md#plot-a-whole-group).            |
| **Footprint (STAC)** | open          | Where the data is, on a world map. Shown when the attributes of the group hold a STAC Item. See [The Footprint section](#the-footprint-section).                                                                        |
| **Dimensions**       | open          | Each dimension and its size, on one line: `(time: 12, lat: 18, lon: 36)`.                                                                                                                                               |
| **Coordinates**      | open          | One card per coordinate.                                                                                                                                                                                                |
| **Variables**        | open          | One card per data variable.                                                                                                                                                                                             |
| **Attributes**       | open          | The attributes of the group.                                                                                                                                                                                            |
| **Xarray Encoding**  | closed        | The encoding of the group (for example `unlimited_dims`, `source`). Shown when xarray reports one and the setting [`showXarrayEncodingAttributes`](settings.md#scientificdataviewershowxarrayencodingattributes) is on. |

An empty section says so: `No dimensions found in this group.`, `No coordinates found in this group.`, `No variables found in this group.`, `No attributes found in this group.`

### Coordinates and variables

Each coordinate and data variable is a card. Its first row shows the name, the dimensions, the data type, the shape and the size in memory, for example `tas  (time, lat, lon)  float64  (12, 18, 36)  60.75 kB`. A variable with a dimension of length 0 shows `Empty` as its size. Click the row to open or close the card; each section inside also opens and closes on its own.

| Part of the card    | Open at first | Content                                                                                                                                                                                                     |
| ------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Values              | shown first   | The values of a small variable, as numpy prints them. Shown when the data takes at most [`smallVariableBytes`](settings.md#scientificdataviewersmallvariablebytes) bytes (1000 by default).                 |
| **Attributes**      | open          | `name : value` rows. Numeric arrays read like numpy: `[10, 20, 30]`, `nan` and `inf` without quotes.                                                                                                        |
| **Flags**           | open          | Only for a variable with CF flag attributes, see [The Flags section](#the-flags-section).                                                                                                                   |
| **Xarray Encoding** | closed        | The xarray encoding: `_FillValue`, `dtype`, `scale_factor`, chunks, compression, Zarr codecs...                                                                                                             |
| **Plot**            | open          | Data variables only: **Create Plot**, **Settings** and the plot. For a remote store, a note after **Create Plot** gives what the plot would download (`Reads at most 6.7 MB`). See [Plotting](plotting.md). |

A coordinate inherited from a parent group has the attribute `inherited_from`, which names that group (for example `inherited_from : /`).

### Nested attributes

With the setting [`nestedAttributesView`](settings.md#scientificdataviewernestedattributesview) on (the default), attributes that hold JSON objects or lists (frequent in Zarr: every variable of an EOPF Sentinel product has an `_eopf_attrs` object) show as a tree: click a name to open it; a list shows its number of items, `(3 items)`. This applies to the attributes of groups, coordinates and variables, and to every **Xarray Encoding** section (`preferred_chunks`, for example). With the setting off, they show as flat `name : value` rows.

### The Footprint section

A group whose attributes hold a STAC Item gets a **Footprint (STAC)** section, after **Plot**: the root group of an ESA EOPF Sentinel product keeps its Item in the attribute `stac_discovery`. An Item is an object with `"type": "Feature"` and a `stac_version`; the attributes themselves, one attribute holding an object, or one holding the Item as JSON text (NetCDF attributes cannot hold objects) are recognised.

- A first line says where it comes from and the extent: `The geometry of the STAC Item in the attribute stac_discovery (S02MSIL2A_20261029T102051_0000_A065_TB6E, 2026-10-29T10:20:51.024000Z): longitude 6.53° to 7.89°, latitude 43.24° to 44.25°.`
- A world map below it draws the footprint: the GeoJSON `geometry` of the Item (Polygon or MultiPolygon, outer rings), else its `bbox` (a `bbox` whose west is east of its east crosses the antimeridian: two boxes). The geometry comes first because the `bbox` of EOPF products can have west and east swapped.
- The map is the one of the [Advanced Search](remote-data.md), without the drawing tools: Natural Earth coastlines, offline. It opens 20° wide around the footprint. Drag to move it, the wheel or **+** / **−** zoom, **Fit** comes back.

Local files with such attributes get the section too: it depends only on the attributes, not on where the file is.

### The Flags section

A variable with `flag_values` or `flag_masks`, and `flag_meanings` (CF conventions, section 3.5: land cover classes, quality levels, status codes, bit flags) gets a **Flags** section. Its count badge is the number of meanings.

- A first line gives the kind: `flag_values: one code per meaning`, `flag_masks: one bit field per meaning, several can be set` or `flag_masks + flag_values: bit fields holding a flag or a state`, followed by `· colors from flag_colors` when the file gives colors.
- A table lists each meaning with its **value**, or its **mask** and **bits** (for example `bits 2-3`), and a color square when the file has a `flag_colors` attribute.
- When the attributes are not consistent (counts that differ, a value listed twice, a value outside the type of the variable...), a warning starts with `Not used for plots (plain numbers instead):` and gives the reasons. The variable is then plotted as plain numbers.

How flag variables are plotted: [CF flag variables](plotting.md#cf-flag-variables).

## Troubleshooting

The last section, closed at first, has four entries, each with a **Copy** button so you can paste them into a bug report:

| Entry                               | Content                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **How this file was opened**        | The engine and function used (`xarray.open_datatree`, `xarray.open_dataset`...), the decoding mode, a Python snippet that repeats the open call with each keyword commented with its source (viewer default, setting, time fallback, raw mode...), then notes: settings that did not apply, ignored [`engineBackendKwargs`](settings.md#scientificdataviewerenginebackendkwargs) keys, and the engines that failed before the one that worked. |
| **Python Interpreter Path**         | The interpreter that runs xarray.                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Extension Configuration**         | The settings the page received, as JSON.                                                                                                                                                                                                                                                                                                                                                                                                       |
| **Show xarray version information** | The output of `xarray.show_versions()`: Python, xarray and the versions of the related packages.                                                                                                                                                                                                                                                                                                                                               |

When a file cannot be loaded, the page shows an **Error** panel instead of the sections: **Message**, **Details** and **Error Type**, then **General Troubleshooting Steps** with links that open the settings, install missing packages (**Install xarray**, **Install zarr**...) or open the logs. See [Troubleshooting](troubleshooting.md).

## Copy, find, fold

- **Copy** buttons copy the text next to them: the file path, the text representations, the Troubleshooting entries and plot error messages. The label turns to `Copied` for 2 seconds, or `Failed` when the clipboard refused.
- <kbd>Ctrl</kbd>+<kbd>F</kbd> (<kbd>Cmd</kbd>+<kbd>F</kbd> on macOS) opens the find box of the viewer, to search the text of the page.
- **Collapse All Sections** closes every section; **Expand All Sections** opens them (see [Header](#header)).

## Themes

The page uses the colors of the current VS Code theme (light, dark, high contrast) and follows a theme change at once. In a high contrast dark theme, the xarray HTML views switch to their dark colors too. Plots are images drawn by matplotlib: their style is chosen when they are drawn (the setting [`matplotlibStyle`](settings.md#scientificdataviewermatplotlibstyle), dark or light from the theme by default). After a theme change, plot again to get plots in the new colors.

## The outline (Scientific Data Structure)

The view **Scientific Data Structure**, in the **Scientific Data Viewer** side bar (its icon in the Activity Bar), shows an outline of the file in the active viewer. It is shown while a viewer is the active editor and the setting [`outlineEnabled`](settings.md#scientificdatavieweroutlineenabled) is on. It follows the viewer tab you are on, and remembers which entries you opened in each tab.

Its entries follow the page:

- `Scientific Data Viewer` (top of the page), **File Information**, **Xarray HTML Representation**, **Xarray Text Representation**.
- **Xarray HTML Representation (for each group)** and **Xarray Text Representation (for each group)**, with one entry per group.
- **Data Groups**, with one entry per group. Under each group: `Dimensions (n)` with each `name: size`; `Coordinates (n)` and `Variables (n)` with each `name (dtype)`, and under each of them `Attributes (n)` and `Xarray Encoding (n)` with each `name: value`; then the group's `Attributes (n)` and `Xarray Encoding (n)`.
- **Troubleshooting**.

Click an entry: the viewer scrolls to it, opens the sections around it, and highlights it for 3 seconds. The **Data Groups** entry itself has no place in the page and does not scroll (version 0.15.0): click a group under it.

The title bar of the view has two buttons: **Expand All** (opens every entry, command `scientificDataViewer.expandAll`) and VS Code's **Collapse All**. With the setting `outlineEnabled` off, the outline is not built, which makes loading large files slightly faster; reload the window after changing it.

## Export the page

**Export Webview Content** writes the page, as you see it, into one HTML file that opens in any web browser. Use it to share what a file contains, or to keep a record of a file and its plots.

1. Click the download icon in the header, or run **Scientific Data Viewer: Export Webview Content** from the Command Palette while the viewer is the active editor.
2. A save dialog opens in the folder of the data file, with the name `<data file name>_webview_<date and time in UTC>.html`, for example `sample_climate.nc_webview_2026-12-12T09-30-00.html`.
3. When the file is written, a notification `Webview content exported successfully: <name>` offers **Open File**, **Open in Browser** and **Reveal in Explorer**.

What the file holds:

- every section of the page, open or closed as they were, with the values, attributes and representations;
- the plots shown at the time of the export, as images inside the file;
- the plot settings summaries (`Settings: ...`), as a record of the settings used; the settings panel itself is left out;
- the styles and the script of the page, inside the file: it needs no network and no other file.

The colors are those of the current VS Code theme, or of the theme chosen in [`webviewExportTheme`](settings.md#scientificdataviewerwebviewexporttheme).

Opened in a browser, the page shows a `Browser Mode` badge next to its title. Sections still open and close, **Collapse All Sections**, **Expand All Sections** and the **Copy** buttons still work. Everything that needs VS Code is hidden: **Refresh**, export, **Plot all**, save and clear buttons, **Reopen raw**, **Create Plot**, **Plot group** and **Settings**, and the Plot sections of variables that had no plot.
