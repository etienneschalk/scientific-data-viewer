# Plotting

This page explains how to plot a variable in the viewer: the automatic layout, every plot control, the levels of the plot settings, colormaps, the log scale, CF flag variables, slices and facets, and how to save or cancel a plot. It is for users who know xarray plotting a little and want the same result from buttons.

Plots are drawn by xarray and matplotlib in the Python environment of the viewer, one Python process per plot. How the viewer decides each part of a plot is explained in depth in [How a plot is made](../PLOTTING.md).

## Plot a variable

1. In a group card, open the card of a data variable (click its row). Its **Plot** section is open.
2. Click **Create Plot**. While the plot runs, **Create Plot** is disabled, a **Cancel** button appears, and the plot area shows `Loading...`.
3. The plot appears under the buttons **Reset**, **Save**, **Save As...** and **Open**, after a [layout line](#the-layout-line) that tells what was drawn.

For a remote Zarr store, a note after **Create Plot** tells what the plot would download before you click, for example `Reads at most 6.7 MB`: see [Plots of a remote store](#plots-of-a-remote-store).

You do not need to set anything first: every plot control is empty at the start, and an empty control is chosen automatically. The figure title gives the variable name and the creation date (UTC), for example `Variable: temperature` and `Creation date: 2026-11-26T16:13:31.013947Z`. The image is a PNG at 100 dpi.

![A (time, lat, lon) variable plotted with every control empty: one map per month, 4 per row, and the layout line above the image](../../media/screenshots/v0.14-plot-facets-dark.png)

## The automatic layout

The viewer picks the kind of plot from the dimensions of the variable, as xarray would:

| Dimensions (after slices) | Plot                                                                      | Layout line, for example                                      |
| ------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------- |
| 1                         | line                                                                      | `line  x time`                                                |
| 2                         | image                                                                     | `image  y lat  x lon`                                         |
| 3                         | image, one panel per index of the first dimension, 4 panels per row       | `image  col time  col_wrap 4  y lat  x lon  size 4  aspect 1` |
| 4                         | image, row and column panels                                              | `image  row ...  col ...  y ...  x ...`                       |
| 5 or more                 | histogram of all values, with a note telling which dimension to slice     | `histogram`                                                   |
| 0 (one value)             | histogram, with the note `A single value is selected: nothing to lay out` | `histogram`                                                   |

The rules behind this table:

- **A control you set is kept; the empty ones are filled around it.** Setting only `col_wrap` changes only the number of columns. Setting `x` to `time` puts time on the x-axis and lays out the other dimensions around it.
- **The axes take the last dimensions**: `x` the last free dimension, `y` the one before, as in xarray. The dimensions left after the axes become panels (facets): one goes to `col` (or to `row` if you set `col`), two go to `row` and `col`.
- **Dimensions of size 1 are dropped** (index 0 is taken), unless you place them yourself. The layout line shows them as `name 0`.
- **Slices only select data**: they never change the kind of plot. Slicing `lat` of a `(time, lat, lon)` variable still gives one map per time step.
- **Only `bins` asks for a histogram.** The viewer also falls back to a histogram when nothing else can be drawn (one value, or more dimensions than axes and panels).
- **`hue` gives lines**: one line per index of the hue dimension, along the x dimension.
- A single map (both axes named `x`, `y`, `lon`, `lat`, `longitude`, `latitude`, `rlon`, `rlat`, `easting` or `northing`, no panels, no `aspect` set) gets equal x and y scales.
- Panels are 4 inches high with an aspect of 1, unless you set `size` or `aspect`. A single plot keeps the matplotlib figure size.

## The layout line

Above the image, a line sums up how the plot was made. It starts with the plot kind (`image`, `line`, `histogram` or `bars`), then one item per choice: the [slices](#dimension-slices) you set, the size-1 dimensions dropped, then `row`, `col`, `col_wrap`, `y`, `x`, `hue`, `size`, `aspect`, `bins`, `norm`, `flags`, `hide_flags` and `basemap` when they apply.

- Items **you set** are outlined and end with a dot (`•`).
- The other items were **chosen automatically**: set that plot parameter to change them.
- **Click an item** to open the [plot settings](#plot-settings) on its field, in the tab of the level that sets it (or the variable's own tab for an automatic choice).

The legend at the end of the line repeats this: `outlined •: set by you · others: automatic · click one to change it`.

Under the line, **notes** (in the warning color) explain each choice that could not be used, and each value left out. The plot is still drawn. Examples:

| Note                                                                                                                                      | Why                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `col=depth ignored: not a dimension of this variable (dimensions: time, lat, lon)`                                                        | A setting of the whole file or a group names a dimension this variable does not have. |
| `Slice on depth ignored: not a dimension of this variable (dimensions: time, lat, lon)`                                                   | Same, for a slice.                                                                    |
| `hue=lat ignored: already used as x`                                                                                                      | Two roles got the same dimension; the first in the order x, y, hue, col, row wins.    |
| `y=lat ignored: a line plot has one axis`                                                                                                 | `hue` with both `x` and `y` set.                                                      |
| `x, y not used: bins draws a histogram of all values`                                                                                     | `bins` is set: the histogram uses no axis or panel.                                   |
| `col_wrap ignored: it wraps column facets, and there is a row facet`                                                                      | `col_wrap` only applies to column panels without row panels.                          |
| `col_wrap=auto ignored: needs xarray 2026.04+ (installed ...)`                                                                            | The **auto** box of `col_wrap` needs a recent xarray.                                 |
| `Too many dimensions to lay out (...): histogram of all values. Slice one of them to an index, or pick it as row / col, to get an image.` | More dimensions than axes and panels can hold.                                        |
| `vmin=10 is above vmax=2: the two are swapped`                                                                                            | The limits were typed in the wrong order (images only).                               |
| `Style 'seaborn' not found: default style used (setting scientificDataViewer.matplotlibStyle)`                                            | See the setting [`matplotlibStyle`](settings.md#scientificdataviewermatplotlibstyle). |

## Plot settings

![The plot settings of a variable: the tabs This variable and Whole file, the Dimension slices block and the Plot parameters block](../../media/screenshots/v0.14-plot-settings-light.png)

### Open and close the settings

Click **Settings** next to **Create Plot** of a variable, or in the **Plot** section of a group card. The settings open under the button, in the page, so the plot stays in view. One settings panel is open at a time: opening another one closes the first.

- Close it with the `×` at its top right, the **Close** button, <kbd>Escape</kbd>, or the **Settings** button again.
- <kbd>Enter</kbd> in a text box plots. The button at the bottom left does the same: **Create Plot** for a variable, **Plot group** for a group. The tip next to it reads `Enter: plot · Escape: close`.

The panel has two blocks, each with a **Reset** button: **Dimension slices** `isel` (see [Dimension slices](#dimension-slices)) and **Plot parameters** `plot` (see [Plot parameters](#plot-parameters)).

### Levels: which value wins

Each setting belongs to a **level**, shown as a tab at the top of the panel:

| Tab               | The settings apply to                                                                       |
| ----------------- | ------------------------------------------------------------------------------------------- |
| **This variable** | this variable only                                                                          |
| **Group /a**      | every variable of group `/a` and of its subgroups (one tab per parent group, nearest first) |
| **Whole file**    | every variable of the file (the root group `/`)                                             |

The panel of a variable has the tabs **This variable**, its group and each parent group, then **Whole file**. The panel of a group starts at that group; the panel of the root group card has only **Whole file**. A badge on each tab counts the values set at that level.

For each plot parameter, and for the slice of each dimension, **the first tab from the left that sets a value wins**. Without one, the value is chosen automatically (true / false parameters take their default). For example, `cmap` = `magma` in **Whole file** and `cmap` = `viridis` in **This variable** of `tas`: `tas` is drawn with viridis, every other variable with magma. Slices combine dimension by dimension: a slice of `time` in **Whole file** and a slice of `lat` in **Group /a** both apply to the variables of `/a`.

The hint under the tabs says what the tab shown applies to, for example `These settings apply to this variable only. An empty field takes the value shown in grey, from a tab to its right; without one, it is chosen automatically.`

Plot settings belong to the viewer tab: **Refresh** keeps them, closing the tab forgets them, and they are not stored in any file. An [exported page](exploring-data.md#export-the-page) keeps the summaries as a record.

### Outlined fields and grey values

In the tab shown, a field that holds a value **at this level** is outlined, with a dot after its name. An empty field shows in grey what it falls back to:

| Field                                          | Empty field shows                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| text or number box                             | the value of a tab to its right with its level, for example `magma (file)`; else an example such as `e.g. 4`, or `auto` for `vmin` / `vmax` |
| dimension list (`row`, `col`, `x`, `y`, `hue`) | the value of a tab to its right, else `auto`                                                                                                |
| true / false list                              | the value of a tab to its right, else the default, for example `true (default)`                                                             |
| `norm`, `flag_combine`                         | the value of a tab to its right, else `linear`, `per flag`                                                                                  |
| dimension slice                                | the slice of a tab to its right, after the size of the dimension, for example `size 12 · 0:6 (file)`                                        |

### Summaries under the buttons

Under the **Create Plot** or **Plot group** button, a summary lists every setting that applies, with the level that sets it: `Settings: time 0:6 file  col_wrap 3 variable  cmap magma file`. Items set at the level of that variable or group are outlined. Click an item to open the settings on that tab and field. With nothing set, the summary reads `Settings: all automatic`.

When you change a setting that applies to a plot already shown, the note `Settings changed: plot again to apply them` appears next to its buttons.

### Reset

- **Reset** of the **Dimension slices** block clears the slices of the tab shown; **Reset** of the **Plot parameters** block clears its parameters. The other tabs keep their values.
- To go back to a fully automatic plot, reset both blocks in each tab whose badge shows a count, or close the viewer tab and open the file again.
- The **Reset** button next to **Save** is different: it removes the plot image of this variable, not its settings. The bin icon of the header (**Clear all plots**) removes every plot image and keeps the settings too.

### Numbers typed wrong

Number boxes are checked as you type. A wrong value is outlined in red, and its tooltip gives the reason, for example `vmin: "1,5" is not a number (use a dot as decimal separator)`, `bins: must be a whole number, at least 1` or `size: must be greater than 0`. A wrong value at the level that wins blocks the plot, which then shows `Invalid plot parameters, nothing was plotted:` followed by the tab and the reason, for example `Whole file: vmin: "1,5" is not a number (use a dot as decimal separator)`.

## Dimension slices

The **Dimension slices** block selects part of the data before plotting, with xarray's `isel` (positions, not coordinate values). Each dimension has three boxes, **start : stop : step**, with its size after its name, and a slider with two handles. The dimensions are listed in alphabetical order; a group tab lists the dimensions of the group and of its subgroups.

| You type                          | Selects                                           | Python equivalent            |
| --------------------------------- | ------------------------------------------------- | ---------------------------- |
| `130` in start, stop empty        | one index; the dimension disappears from the plot | `isel(lat=130)`              |
| `100` : `120`                     | indices 100 to 119 (stop is excluded)             | `isel(lat=slice(100, 120))`  |
| `0` : `24` : `2`                  | every second index from 0 to 22                   | `isel(time=slice(0, 24, 2))` |
| `-1` in start                     | the last index                                    | `isel(time=-1)`              |
| `5` : (stop filled with the size) | from 5 to the end                                 | `isel(time=slice(5, None))`  |

- Typing or pasting a whole slice such as `0:24:2` in a box fills the three boxes. `5:` or `5::2` fills stop with the size of the dimension (to the end).
- Negative positions count from the end, as in Python. The slider shows them at their positive position.
- A step typed with an empty stop is ignored (struck through): start alone selects one index.
- A stop at or before start selects nothing: the stop box is outlined in red, and the plot would fail with `No data to plot: dimension(s) ... are empty after selection.`
- A negative step reverses the slice; the slider is then disabled (use the boxes).
- **Slider**: drag the handles to set start and stop; the step is kept. Put both handles on the same position to select one index; bring them back to both ends to clear the slice. Dimensions of size 1 have no slider.

To select a time range, slice the time dimension by position (for example `0` : `6` for the first six months of a monthly series). A slice of the whole file or a group on a dimension the variable does not have is ignored for that variable, with a note. The slices used appear first in the layout line, outlined (`time 0:6 •`).

## Plot parameters

The **Plot parameters** block holds the options passed to the xarray plot call, in five groups (fieldsets). Each field shows its xarray name, a short hint, and a tooltip with more help. Every field can stay empty.

The **Flags** fieldset is shown only where it applies: for a variable with CF flag attributes or an `ancillary_variables` attribute, or for a group that holds one.

### Facets

| Field                    | Kind                        | Values                                                                                                                            | Empty                                                                                  |
| ------------------------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `row` (facets)           | dimension list              | a dimension                                                                                                                       | chosen automatically: the second free dimension when two are left after the axes       |
| `col` (facets)           | dimension list              | a dimension                                                                                                                       | chosen automatically: the free dimension left after the axes                           |
| `col_wrap` (max columns) | number box and **auto** box | a whole number of at least 1, or **auto** (xarray's `col_wrap='auto'`, needs xarray 2026.04 or later; it disables the number box) | the number of column panels, at most 4; only used with column panels and no row panels |

### Axes

| Field          | Kind           | Values                                         | Empty                                           |
| -------------- | -------------- | ---------------------------------------------- | ----------------------------------------------- |
| `x`            | dimension list | a dimension                                    | the last free dimension                         |
| `y`            | dimension list | a dimension                                    | the free dimension before it (images)           |
| `hue` (colors) | dimension list | a dimension: draws one line per index, colored | not used: the viewer never sets `hue` by itself |
| `xincrease`    | true / false   | `false` reverses the x-axis                    | `true (default)`                                |
| `yincrease`    | true / false   | `false` reverses the y-axis                    | `true (default)`                                |
| `basemap`      | list           | `off`: no coastlines and borders               | `auto`, see [Basemap](#basemap)                 |

The dimension lists offer the dimensions of the level shown, in alphabetical order. A dimension set before a **Refresh** that no longer exists stays in the list.

### Color

| Field             | Kind         | Values                                                                                                      | Empty                                                                                      |
| ----------------- | ------------ | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `vmin`            | number       | lowest value of the color scale                                                                             | from the data                                                                              |
| `vmax`            | number       | highest value of the color scale                                                                            | from the data                                                                              |
| `cmap` (colormap) | text         | a matplotlib colormap name, or `seaborn:<name>`, see [Colormaps](#colormaps)                                | xarray's choice: `viridis`, or a diverging colormap (`RdBu_r`) for data on both sides of 0 |
| `norm` (scale)    | list         | `log`, see [Log scale](#log-scale)                                                                          | `linear`                                                                                   |
| `robust` (2–98 %) | true / false | `true`: color limits from the 2nd and 98th percentiles, so a few extreme values do not take the whole scale | `false (default)`                                                                          |
| `add_colorbar`    | true / false | `false` hides the colorbar                                                                                  | `true (default)`                                                                           |

Lines and histograms ignore these fields, except `norm` for lines.

### Flags

| Field                    | Kind         | Values                                                            | Empty                                                 |
| ------------------------ | ------------ | ----------------------------------------------------------------- | ----------------------------------------------------- |
| `flags` (CF meanings)    | true / false | `false`: plot the numbers instead of the meanings                 | `true (default)`: flag variables are drawn by meaning |
| `flag_select` (meanings) | text         | meanings to draw, separated by commas, for example `cloud, water` | every meaning                                         |
| `flag_combine` (bits)    | list         | `any`, `all`, `none`: bit flags in one map                        | `per flag`: one panel per bit flag                    |
| `hide_flags` (ancillary) | text         | meanings, separated by commas, for example `cloud, land`          | nothing hidden                                        |

See [CF flag variables](#cf-flag-variables).

### Figure

| Field                     | Kind                     | Values                                                                                   | Empty                                                                 |
| ------------------------- | ------------------------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `size` (height, in)       | number above 0           | height of the figure, or of each panel, in inches                                        | 4 for panels; the matplotlib figure size for a single plot            |
| `aspect` (width / height) | number above 0           | width = `aspect` × `size`                                                                | 1 for panels; with `aspect` alone, the height is matplotlib's default |
| `bins` (histogram)        | whole number, at least 1 | draws a histogram of all values with this number of bins                                 | no histogram                                                          |
| `add_legend`              | true / false             | Only used with `hue`. In 0.15.0, `false` does not hide the legend: xarray still draws it | `true (default)`                                                      |

## Colormaps

`cmap` takes:

- **A matplotlib colormap name**: `viridis`, `magma`, `cividis`, `RdBu_r`, `tab10`... A name ending with `_r` is the reversed colormap. See the [matplotlib colormap list](https://matplotlib.org/stable/gallery/color/colormap_reference.html). A name matplotlib does not know makes the plot fail with matplotlib's message.
- **A seaborn colormap or palette**, written `seaborn:<name>`: anything [`seaborn.color_palette(<name>, as_cmap=True)`](https://seaborn.pydata.org/tutorial/color_palettes.html) accepts.

| Example                                                                                               | What it is                                          |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `seaborn:rocket`, `seaborn:mako`, `seaborn:flare`, `seaborn:crest`, `seaborn:vlag`, `seaborn:icefire` | seaborn's colormaps                                 |
| `seaborn:mako_r`                                                                                      | reversed                                            |
| `seaborn:light:seagreen`, `seaborn:dark:salmon_r`                                                     | a light or dark ramp of one color                   |
| `seaborn:blend:#7AB,#EDA`                                                                             | a blend of two colors                               |
| `seaborn:ch:s=.25,rot=-.25`                                                                           | a cubehelix palette                                 |
| `seaborn:deep`, `seaborn:Set2`                                                                        | qualitative palettes, used as a colormap with steps |

Only the first colon is the prefix. seaborn names need the `seaborn` package: it is installed in the extension's own environment; with your own interpreter, run `pip install seaborn`. Without it, nothing is drawn and the plot area shows `cmap=seaborn:rocket: needs the seaborn package: install it in the viewer's Python environment (pip install seaborn), or use the extension's own environment (scientificDataViewer.python.useExtensionOwnEnvironment)`. A name seaborn does not know gives `cmap=seaborn:<name>: not a seaborn colormap or palette (...)` with examples.

Line plots and histograms ignore `cmap`. CF flag variables take one color per meaning from it.

## Log scale

Set `norm` to `log` to draw a variable on a logarithmic scale, without changing the data: useful for chlorophyll, precipitation, counts or any variable over several orders of magnitude.

| Plot                                     | With `norm` = `log`                                                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| image, panels                            | colors follow log10 of the values; one colorbar with log ticks, labelled in the units of the data; `vmin` / `vmax` are typed in data units |
| line                                     | log scale on the axis of the values (y, or x when the variable is drawn along `y`)                                                         |
| histogram, bars, CF flag variable, dates | ignored, with a note                                                                                                                       |

What a log scale cannot show:

- **Values ≤ 0** are not drawn (transparent on an image, a gap in a line) and counted in a note, for example `norm=log: 14 of 239 values ≤ 0 not shown (5.9%)`.
- **No value above 0**: the plot stays linear, with the note `norm=log ignored: no value above 0, linear scale`.
- **`vmin` or `vmax` ≤ 0**: ignored with a note; the smallest or largest value above 0 is used.
- **`robust`** takes the 2nd and 98th percentiles of the values above 0.
- Data of both signs keep the default sequential colormap (`viridis`), not the diverging one.

The layout line gets an item `norm log, 0.001 to 12.5` (the limits used), or `norm log (y axis)` for a line.

## Basemap

A map gets coastlines and country borders drawn over the data, so you see where it is. They come from Natural Earth at 1:50 million (about 1 km), are shipped with the extension and need no network. Set `basemap` to `off` (**Axes** fieldset) to remove them.

They are drawn only when the viewer knows how the two axes of the map relate to the Earth. In this order:

1. **Longitude and latitude declared** by the CF conventions: `units` `degrees_east` / `degrees_north`, or `standard_name` `longitude` / `latitude` (NetCDF, GRIB, most Zarr stores). Longitudes from 0 to 360 work too.
2. **A coordinate reference system (CRS) declared**: the CF `grid_mapping` of the variable (also a GeoTIFF or COG read by rioxarray), else `proj:wkt2`, `proj:code` or `proj:epsg` on its group or a parent group, or in the `stac_discovery` properties of an EOPF product. The lines are then reprojected with pyproj (installed with rioxarray). A CRS in degrees is ignored for axes in metres, and the other way round.
3. **Guessed** from the names: coordinates named `lon` / `lat` (or `longitude`, `latitude`, `nav_lon`, `nav_lat`) with values in range. The layout line then says `lon/lat (guessed)`.

The layout line gets the item `basemap` with what was used: `lon/lat`, `EPSG:32632`, `Lambert Conic Conformal (2SP)` (a CF grid mapping without an EPSG code), `lon/lat (guessed)`, or `off`. Line plots, histograms and images whose axes are none of the above get no basemap and no item. A CRS that needs pyproj, on an interpreter without it, gives the note `basemap: not drawn, the CRS needs the pyproj package`.

Limits: no land or ocean fill, no rivers; the lines are coarse at the scale of a few km. Plots of the [cheaper overview levels](remote-data.md) of a remote store get the same lines.

## CF flag variables

A variable with `flag_values` or `flag_masks`, and `flag_meanings` (CF conventions, section 3.5: land cover classes, quality levels, status codes, bit flags) is drawn **by meaning**, not as numbers. Its card also has a [Flags section](exploring-data.md#the-flags-section) that lists the meanings. To plot the stored numbers instead, set `flags` to `false`.

### Codes (`flag_values`)

| Plot  | Drawn as                                                                                                                                                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| image | one color per meaning; no data is transparent; the colorbar names each class with its code and its share of the values with data, for example `210 water (14%)`; panels share one colorbar |
| line  | steps, with the meanings on the y-axis                                                                                                                                                     |
| bars  | where a histogram would be drawn (one value, `bins` set, too many dimensions): one bar per meaning, its share of the values                                                                |

- **Colors**: the `cmap` you set (one color per meaning taken from it), else the file's `flag_colors` attribute when it gives one valid color per meaning, else a qualitative palette (`tab10`, then `tab20` and more beyond 20 meanings).
- Codes not listed in `flag_values` are drawn as one more class, `other`, with a note. Above 20 meanings, only the meanings present in the data are listed.
- `vmin`, `vmax` and `robust` are ignored with a note, and so is `norm`.
- The layout line gets an automatic item such as `flags flag_values, 8 meanings, colors: flag_colors`.

### Bit flags (`flag_masks`)

With `flag_masks`, several flags can be set at the same point (cloud, cloud shadow, snow...). The viewer adds a dimension `flag` with one entry per flag, which is laid out like any other dimension:

| Variable                          | Drawn as                                                                                                                 |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| 2D map                            | one panel per flag, titled like `flag = cloud (bit 0)`; set points in the color of the flag, the others grey (`not set`) |
| 3D (time, lat, lon)               | one row of panels per flag, one column per time                                                                          |
| 1D series                         | an image with one row per flag along the x-axis                                                                          |
| one point, `bins` set, 4D or more | bars: the share of the points where each flag is set                                                                     |

A mask repeated in `flag_masks` with `flag_values` (bit fields that hold a state, CF example 3.8) is one entry, with one color per state. Bits set in the data but in no mask are counted in a note.

### Choose meanings: `flag_select` and `flag_combine`

- **`flag_select`** names the meanings to draw, separated by commas. Case, spaces, `_` and `-` are ignored: `Cloud shadow` matches `cloud_shadow`. With `flag_values`, the chosen classes keep their color and the others merge into one grey class. With bit flags, only the panels of the chosen flags are drawn. Names that match nothing are listed in a note; if nothing matches, the selection is ignored.
- **`flag_combine`** (bit flags only) folds the chosen flags (all of them without `flag_select`) into one map with two classes: `any` gives `cloud OR cloud shadow` / `none of them`, `all` gives `cloud AND cloud shadow` / `not all of them`, `none` gives `none of cloud, cloud shadow` (the clear points) / `at least one of them`. On a variable with `flag_values` it is ignored with a note.

### Hide flagged points: `hide_flags`

`hide_flags` applies to a **data variable** with an `ancillary_variables` attribute that names flag variables of the same group. Type meanings, separated by commas: the points where one of these flags is set are hidden (NaN) before plotting. For example, `sst` with `ancillary_variables = "quality_level pixel_flags"` and `hide_flags` = `cloud, bad data` hides the points where `pixel_flags` has `cloud` set or `quality_level` is `bad_data`. The flag variables are sliced like the variable. The layout line gets an item `hide_flags` with the meanings used, and a note counts the values hidden: `hide_flags: <n> of <total> values hidden (<share>) where cloud (pixel_flags) is set`. When nothing can be hidden (no `ancillary_variables`, no such meaning, a variable missing, other dimensions), a note says why.

### Fill values and raw codes

When xarray decoding turned the codes into floats (an integer variable with a `_FillValue`), the plot reads that variable again without decoding (engines `netcdf4`, `h5netcdf`, `scipy`, `zarr`), so each code keeps its exact value. The fill value then marks the points without data, except when it is also a declared meaning (for example `127 = not_measured`, shown as a class).

The design and the research behind these choices are in [`docs/v0.14/CF_FLAGS_PROPOSAL.md`](../v0.14/CF_FLAGS_PROPOSAL.md).

## Facets

Facets (panels) show one plot per index of a dimension. With every field empty, a 3D variable gets one column of panels per index of its first dimension, 4 panels per row; a 4D variable gets rows and columns.

- Set `row` or `col` to choose the dimension of the rows or columns of panels.
- `col_wrap` sets the number of panels per row when there are only column panels. The **auto** box lets xarray choose (xarray 2026.04 or later).
- Each panel is 4 inches high with an aspect of 1, unless you set `size` and `aspect`. The setting [`facetgridFigsize`](settings.md#scientificdataviewerfacetgridfigsize) passes a panel size to xarray for every faceted plot.
- There is no limit on the number of panels: a daily variable over a year draws 365 panels, which can pass the plot time limit. Slice the dimension first (for example `0` : `12`), or set its slice to one index. On a remote store, the download budget refuses such a plot first when its chunks are above the budget.

## Plot a whole group

The **Plot** section of a group card (its first section) has:

- **Plot group**: plots the data variables of this group, 5 at a time. The variables of its subgroups have their own button. Not shown when the group itself has no data variable.
- **Settings**: the plot settings of the group (see [Levels](#levels-which-value-wins)).
- The summary of the settings that apply to the group.

## Plot many variables

**Plot all**, in the viewer header, plots every data variable of the file, 5 at a time. It can be slow on large files.

- While it runs, its label reads `Plotting...` and the **Plot group** buttons are disabled. A variable whose plot is already running is not plotted a second time.
- Each variable card opens to show its plot.
- At the end, a notification gives the count, for example `Plot all: 12 successful, 1 failed`.

## Plots of a remote store

A plot of a remote Zarr store downloads the chunks it needs, and only them. Two things differ from a local file. The full explanation, with examples on real stores, is in [The download budget](remote-data.md#the-download-budget).

- **The size next to Create Plot.** After **Create Plot**, a note gives the size of the chunks the plot touches, uncompressed: `Reads at most 6.7 MB` in grey, or `Reads about 302.0 MB, above the 64.0 MB budget` in the warning color. It follows the dimension slices as you type them, with no request. It is hidden for a variable without a chunk grid, while a slice is invalid, and when [`showXarrayEncodingAttributes`](settings.md#scientificdataviewershowxarrayencodingattributes) is off.
- **The download budget.** Above [`scientificDataViewer.remote.maxDownloadMB`](settings.md#scientificdataviewerremotemaxdownloadmb) (64 MB by default), the plot is refused at once, before any download: `This plot would read about 302.0 MB of data, above the download budget of 64.0 MB. ...`. The message lists cheaper plots that fit, in the syntax of the Dimension slices fields, for example `- y = 4096:8192, x = 2048:8192 (a window of 4096 x 6144 values): about 50.3 MB`. Type one in the **Dimension slices**, or raise the setting.

The download counts in the time limit [`plotTimeoutMs`](settings.md#scientificdataviewerplottimeoutms), which is at least 60 s for a remote store. **Save** writes the plots of a remote store in the first folder of the workspace, or in your home folder.

## Cancel a plot

- **Cancel**, next to **Create Plot**, appears while the plot of that variable runs. It stops the Python process and shows `Plot cancelled.`
- **Cancel all**, in the viewer header, appears while any plot runs, with the number of running plots: `Cancel all (3)`. It stops every running plot and the plots of **Plot all** or **Plot group** not started yet, then shows `Cancelled: 3 process(es) aborted`.
- **Time limit**: a plot that takes longer than the setting [`plotTimeoutMs`](settings.md#scientificdataviewerplottimeoutms) (20 s by default) is stopped and shows `Plot request timeout: The plot generation took too long (>20s). The backend process has been terminated. Try selecting a smaller data subset or a simpler plot type.`
- Closing the viewer tab stops its running plots.

## Save, open or copy a plot

Under a plot:

| Button         | What it does                                                                                                                                                                                                                                                                                                             |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Save**       | Writes the PNG next to the data file, at `sdv-plots/<data file name>/<group path>/<variable>_<date and time in UTC>.png`, for example `sdv-plots/sample_climate.nc/stations/tas_2026-12-12T09-30-00.png`. For a remote store: `sdv-plots/<store name>/...` in the first folder of the workspace, or in your home folder. |
| **Save As...** | A save dialog (title `Save Plot As`), with the same path proposed.                                                                                                                                                                                                                                                       |
| **Open**       | Writes a copy in the temporary folder of the system and opens it in VS Code, next to the viewer.                                                                                                                                                                                                                         |
| **Reset**      | Removes the plot from the page (the settings are kept).                                                                                                                                                                                                                                                                  |

After **Save** or **Save As...**, the line `Plot saved: <path>` appears under the buttons, and a notification `Plot saved successfully: <name>` offers **Open File**, **Open in Browser** and **Reveal in Explorer**.

In the header, the disk icon (**Save all plots**) saves every plot shown, each as **Save** does; with no plot, it says `No plots to save`. The bin icon (**Clear all plots**) removes every plot from the page and keeps the settings.

There is no button that copies a plot image to the clipboard (version 0.15.0): save it, or open it with **Open**. **Export Webview Content** keeps every plot shown inside one HTML file (see [Export the page](exploring-data.md#export-the-page)).

## When a plot fails

The error replaces the image, in a red box with a **Copy** button. Common messages:

| Message (start)                                                | What to do                                                                                                                                                                                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Invalid plot parameters, nothing was plotted:`                | Fix the number named, in the tab named (see [Numbers typed wrong](#numbers-typed-wrong)).                                                                                                                                                         |
| `No data to plot: dimension(s) ... are empty after selection.` | A slice selects nothing: check the stop box outlined in red.                                                                                                                                                                                      |
| `Invalid dimension slice: ...`                                 | A slice box holds something other than a whole number.                                                                                                                                                                                            |
| `cmap=seaborn:...`                                             | See [Colormaps](#colormaps).                                                                                                                                                                                                                      |
| `Plot request timeout: ...`                                    | Slice the data, or raise [`plotTimeoutMs`](settings.md#scientificdataviewerplottimeoutms).                                                                                                                                                        |
| `This plot would read about ...`                               | Remote store: the plot is above the download budget. Type one of the cheaper plots listed, or raise [`remote.maxDownloadMB`](settings.md#scientificdataviewerremotemaxdownloadmb). See [The download budget](remote-data.md#the-download-budget). |
| `This plot needs more than ...`                                | Remote store: the download passed the budget while the plot ran. Slice the dimensions with large chunks, or raise the budget.                                                                                                                     |
| `Matplotlib is not installed`                                  | Click the **Install matplotlib** button shown with the error, then **Create Plot** again.                                                                                                                                                         |
| `Error creating plot: ...`                                     | Any other error from xarray or matplotlib. Copy it into a bug report, with the content of **Troubleshooting** (see [Troubleshooting](troubleshooting.md)).                                                                                        |

## Known limitations

- The `x`, `y` and `hue` lists offer dimensions only. A coordinate that is not a dimension (a 2D `lat` / `lon` of a curvilinear grid, for example) cannot be chosen from the viewer.
- Images of dimensions are drawn with `imshow`, which assumes evenly spaced coordinates: irregular grids are drawn slightly off.
- A size-1 time dimension chosen as an image axis fails in xarray; the error is shown under the plot.
- More than four dimensions without slices give a histogram: slice one dimension to an index, or choose it as `row` or `col`.
- Plots are static images: no zoom, no pan, no values under the mouse.
