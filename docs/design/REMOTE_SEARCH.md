# Remote Data search: richer queries — design

Status: **S1 to S4 built** (2026-12-15, in 0.15.0, not released; § 9 lists where it differs from this design). The maintainer's answers are in § 8. Follows the search of P2 in [`REMOTE_ZARR.md`](REMOTE_ZARR.md) (§ 6.1, § 10.3).

## 0. TL;DR

The search of 0.15.0 asks three questions in a row: a period preset, a box typed as `west,south,east,north`, and the order (most recent or least cloudy). It is a good quick search, and it stays. This design adds an **Advanced Search** next to it:

- **One query, two views, both ways.** A form (dates, area, property filters, sort) writes a **CQL2 text** filter live, below it. The user can edit that text by hand, and the form shows what it can of it: conditions the form has no field for (`OR`, `NOT`, other functions) stay in the text and are listed as **Other conditions**. What the box shows is what is sent.
- **The catalog says what can be filtered.** The form offers the properties of the collection's `queryables` (EOPF Sentinel-2: cloud cover, snow cover, sun azimuth and elevation, item id, date, footprint), with the right input for each type.
- **Area as a box or a polygon.** A box with four fields and two sliders (longitude, latitude), or a polygon pasted as GeoJSON or WKT. Drawing on a map comes last, on an offline world outline: no tile server.
- **Sent as a standard STAC request**: `GET /search` with `filter-lang=cql2-text`. **Copy as Python** (pystac-client) and **Copy as curl** give the same query outside VS Code.
- **Static catalogs** (Copernicus Marine) have no search endpoint: they get a local filter on names, nothing more at first.

Three phases (§ 7): S1 the form and the text (5–6 days), S2 saved searches and the static catalog filter (2 days), S3 the map (2–3 days); a fourth, S4, asked after S1, gives the tab the look of the plot settings. All four built on 2026-12-15 (§ 9).

## 1. What we have

The magnifier of a STAC API collection runs `scientificDataViewer.remote.search` (`src/remote/RemoteDataView.ts`): two quick picks and one input box, then `searchBody` (`src/remote/stac.ts`) builds a POST body with `collections`, `datetime` (open interval from the preset), `bbox`, `sortby` and `limit: 20`. The results become the first child of the collection; **Load more…** follows the `next` link.

Limits the user hit:

- Period: presets only (last 7 / 30 / 365 days, any date). No "June to August 2026", no "before 2025".
- Area: a box typed by hand. Easy to swap longitude and latitude; no polygon.
- Order: two choices. Nothing else of the catalog can be filtered or sorted: snow cover, sun elevation, a Sentinel-2 tile, an orbit.
- Nothing to copy: the query cannot be refined, kept or reused in a notebook.

## 2. What the catalogs can do

Measured on 2026-12-15:

| Catalog                                 | Kind                         | Search                                                                                                         | Queryables (Sentinel-2 L2A)                                                                               |
| --------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| ESA EOPF (`stac.core.eopf.eodc.eu`)     | STAC API 1.0                 | `item-search`, `filter` (CQL2 text and JSON), `sort`, `query`, `fields`. No free-text extension.               | `id`, `datetime`, `geometry`, `eo:cloud_cover`, `eo:snow_cover`, `view:sun_azimuth`, `view:sun_elevation` |
| Microsoft Planetary Computer            | STAC API 1.0                 | `filter` (CQL2 text and JSON), `sort`                                                                          | `id`, `datetime`, `geometry`, `end_datetime`, `constellation`, `eo:cloud_cover`                           |
| Copernicus Marine (`catalog.stac.json`) | Static catalog, 364 products | None: no `conformsTo`, no `search` link. Product titles are their ids (`GLOBAL_ANALYSISFORECAST_PHY_001_024`). | —                                                                                                         |

What the EOPF server did with real requests:

| Request                                                                                                                    | Result                                                                          |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `GET /search`, CQL2 text: cloud cover `< 5`, `datetime` June–August 2026, `S_INTERSECTS(geometry, POLYGON(...))` near Nice | 3 items, tile T32TLP, 0.08–0.37 % cloud                                         |
| `GET`, `id LIKE '%T32TLP%' AND eo:snow_cover > 10`                                                                         | Works: a Sentinel-2 tile is in the item id                                      |
| `POST`, CQL2 **JSON** filter; `POST` with `intersects` (GeoJSON polygon)                                                   | Work                                                                            |
| `POST` with a CQL2 **text** filter in the body                                                                             | **0 items, no error**                                                           |
| `GET`, unknown property (`cloudiness < 5`)                                                                                 | **0 items, no error**, after 4.4 s                                              |
| `GET`, syntax error (`eo:cloud_cover < 5 AND`)                                                                             | HTTP 500 with the parser's message: `Unexpected token ... Expected one of: ...` |
| `GET`, a line break between two terms                                                                                      | HTTP 500: `No terminal matches '\n'` (a space or a tab works)                   |
| `GET`, `BBOX(...)` as the area; `BETWEEN a AND b`                                                                          | **0 items, no error**                                                           |
| `q=Nice` (free-text extension)                                                                                             | Ignored: the items of an unfiltered search                                      |
| Sort on `view:sun_elevation`                                                                                               | Works                                                                           |

Two traps follow: CQL2 text must go by GET (the STAC filter extension makes text the default of GET and JSON the default of POST), and a wrong property name silently returns nothing. The second one is why the form checks names against the queryables (§ 4.2).

## 3. User experience

### 3.1 Entry points

| Where                                                                 | What                                                                                                               |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Magnifier of an API collection                                        | The quick search of 0.15.0, unchanged, plus one item at its last step: **Refine in Advanced Search...** (§ 3.1.1). |
| New inline action `$(filter)` and context menu **Advanced Search...** | Opens the search panel of that collection.                                                                         |
| A results node: **Edit Search...**                                    | Opens the panel filled with the query of those results.                                                            |
| A results node: **Copy as Python**, **Copy as curl**                  | The query for a notebook or a terminal.                                                                            |

#### 3.1.1 From the quick search

The quick search keeps its three steps. Its last one, the order, lists `Most recent first` and `Least cloudy first` as today, then, after a separator, **Refine in Advanced Search...**. Choosing an order runs the simple query, with no extra click; choosing **Refine** opens the panel with the period and area of the first two steps, to add filters before searching.

### 3.2 The panel

An editor tab, `Search: Sentinel-2 Level-2A`, one per collection. An editor tab has room for the form, the text and later the map; the side bar is too narrow for a map.

```
 Search: Sentinel-2 Level-2A                     ESA EOPF Sentinel Zarr Samples
 ─────────────────────────────────────────────────────────────────────────────
 Period      (•) Last [365] days   ( ) From [2026-06-01] to [2026-08-31]   ( ) Any

 Area        ( ) Whole world  (•) Box  ( ) Polygon
             Longitude  [ 6.90 ] ●━━━━━━━━━━●  [ 7.30 ]     -180 ......... 180
             Latitude   [43.50 ] ●━━━━━━━━━━●  [43.80 ]      -90 .........  90

 Filters     [eo:cloud_cover  v] [<  v] [ 5     ]   (x)
             [id              v] [like v] [T32TLP]  (x)
             [+ Add filter]       (properties of the collection's queryables)

 Sort        [eo:cloud_cover v] [ascending v]       Page size [20]

 CQL2 filter (edit freely: the form above shows what it can)
 ┌───────────────────────────────────────────────────────────────────────────┐
 │ datetime >= TIMESTAMP('2025-12-15T00:00:00Z')                             │
 │ AND S_INTERSECTS(geometry, POLYGON((6.9 43.5, 7.3 43.5, 7.3 43.8,         │
 │     6.9 43.8, 6.9 43.5)))                                                 │
 │ AND eo:cloud_cover < 5 AND id LIKE '%T32TLP%'                             │
 └───────────────────────────────────────────────────────────────────────────┘
 Other conditions (text only):  (platform = 'sentinel-2a' OR platform = 'sentinel-2b')  (x)
 ⚠ unknown property "cloudiness": the catalog would return no item

 [Search]   Copy as Python   Copy as curl
```

- **Search** runs the query; the results go to the tree as today (first child of the collection, **Load more…**), and the tree reveals them. The panel stays open to refine and search again.
- **Period**: a preset, or two dates (`<input type="date">`), each end optional. Dates are UTC.
- **Area**: a box with four number fields and one double slider per axis (two `<input type="range">` on one track), kept in step with the fields. `west > east` is allowed (a box across the antimeridian, as STAC allows). A polygon is pasted as GeoJSON (a `Polygon`, a `Feature` or the first feature of a `FeatureCollection`) or WKT, so an area drawn in geojson.io or QGIS can be reused.
- **Filters**: one row per condition, combined with `AND`. The property list comes from the queryables (§ 4.2). Operators follow the type: numbers `=`, `<`, `<=`, `>`, `>=`, `between`; strings `=`, `like` (the `%` are added around the text), `in`; datetimes are the Period. `eo:cloud_cover` is not a special case any more: it is one property among others.
- **Sort**: any queryable of type number, string or datetime, ascending or descending. The STAC sort extension has no list of sortable fields; a field the server refuses shows the server's message.
- **The text and the form follow each other.** A change in the form writes the text again. A change in the text is read back 300 ms after the last key (§ 4.5): each top-level `AND` term the form has a field for fills that field; the others are listed under **Other conditions (text only)**, each with a remove button, and are written back unchanged when the form changes. While the text cannot be read (an unclosed quote or bracket), the form keeps its last state and says why; **Search** still sends the text, and the server's message shows under it. Sort and page size are not part of CQL2: they stay form fields.
- **Checks before sending**: names in the text that are not queryables get a warning (the server would return nothing, § 2), and the box or polygon must be valid. The server checks the syntax; its message is shown under the text.

### 3.3 Static catalogs

Copernicus Marine has no search endpoint. Its 364 products are listed when the catalog is unfolded, with their ids as titles, and the ids say a lot: theme or region first (`OMI` indicators 127, `OCEANCOLOUR` 38, `SST` 30, `GLOBAL` 21, `SEAICE` 21, `MEDSEA` 10, `NWSHELF` 8...), then the kind (`ANALYSISFORECAST`, `MULTIYEAR`) and the family (`PHY`, `BGC`, `WAV`). `medsea` matches 26 ids.

- Already there, nothing to build: <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>F</kbd> with the view focused opens VS Code's find box for trees. Checked in a real VS Code on 2026-12-15: `medsea` highlights the 26 MEDSEA products among those loaded. Its funnel button (filter mode) hides no row in this view: seen in an automated run and by the maintainer by hand. Not investigated: the **Filter...** below replaces it (S2, built). Typing without the find box only jumps to the first name that starts with the letters typed.
- S2 adds **Filter...** on a static catalog: a text matched against ids and titles, case ignored, shown as `Filter: medsea (26 products)`.
- Filtering by period or area would need the 364 `product.stac.json` files (their extents). Possible later with a cache in `globalStorage`; not in this design.

### 3.4 Saved searches (S2)

**Save Search...** on a results node keeps the query (catalog, collection, CQL2 text, sort, page size) under a **Saved Searches** node of the catalog, in `globalState` like **Recent**. A saved search with a relative period (`last 30 days`) stays relative.

### 3.5 The map (S3)

To draw a box or a polygon, a small map in the panel:

- **Offline world outline**: Natural Earth 1:110m coastlines (public domain), simplified to one SVG path (about 100 KB, a guess to check), shipped in the `.vsix`. Pan, zoom, drag a box, click the corners of a polygon. No network, no new dependency, no change to the webview's Content Security Policy.
- Shows the box or polygon of the form, whatever way it was entered: the quickest check that longitude and latitude are not swapped.
- Later: the footprints of the results on the same map.
- Not chosen: Leaflet or OpenLayers with OpenStreetMap tiles. Tile requests leave VS Code and tell the tile server which area the user looks at, they need a CSP opening and a dependency, and the OSM tile policy limits heavy use. The outline is enough to draw a region; a precise area is pasted (§ 3.2).

## 4. Implementation notes

### 4.1 Query model and request

```ts
interface SearchQuery {
  catalog: CatalogRef;
  collection: string;
  period: { lastDays: number } | { from?: string; to?: string } | null;
  area:
    { bbox: [number, number, number, number] } | { polygon: number[][] } | null;
  filters: {
    property: string;
    op: string;
    value: string | number | (string | number)[];
  }[];
  other: string[]; // top-level AND terms of the text the form has no field for, kept verbatim
  sortby: { field: string; direction: 'asc' | 'desc' };
  limit: number;
}
```

- `toCql2Text(query)` writes the text: `datetime >= TIMESTAMP(...)`, `datetime < TIMESTAMP(...)`, `S_INTERSECTS(geometry, POLYGON(...))` (a box is written as its five-corner polygon), then the filters, then the `other` terms unchanged. Pure function, unit-tested like `searchBody`.
- The request is `GET <search link>?collections=...&filter-lang=cql2-text&filter=...&sortby=-properties.eo:cloud_cover&limit=20`. The `next` links of the answer are GET links too, so **Load more…** sends no body: the same-origin rule on bodies (`loadMore`) no longer applies to these searches.
- Period and area are in the text rather than in the `datetime` and `bbox` parameters, so the text is the whole query and the user can edit all of it.
- URLs above 8 KB (a polygon with many vertices) are refused with a message, before sending: proxies and servers cut long URLs.
- Only for catalogs whose `conformsTo` lists the CQL2 text conformance class; others keep the quick search only.

### 4.2 Queryables

`GET <collection>/queryables` (link rel `http://www.opengis.net/def/rel/ogc/1.0/queryables`, else the path), read once per collection and cached with the catalog's documents. It gives the names and JSON-schema types the form offers and the text check uses. Without queryables, the form keeps period, area and sort on `datetime`, and the text box takes any property without warning.

### 4.3 Copy as Python and curl

```python
from pystac_client import Client

items = Client.open("https://stac.core.eopf.eodc.eu").search(
    collections=["sentinel-2-l2a"],
    filter="eo:cloud_cover < 5 AND id LIKE '%T32TLP%'",
    filter_lang="cql2-text",
    sortby="+properties.eo:cloud_cover",
    max_items=20,
).item_collection()
```

curl gets the GET URL. Both are built from the same request as **Search**.

### 4.4 Security

- Requests go to the catalog's own search link, with the rules of today: a public catalog's links to a private address are not followed, and no redirect to one.
- Searches are anonymous, as all catalog requests are today; a private STAC API stays out of scope (§ 10.5 of the remote design).
- The panel is a webview with the extension's usual Content Security Policy: no remote script, style, image or frame (which the map of § 3.5 keeps). Item titles and server messages are shown as text, never as HTML.
- The text typed by the user goes only to the catalog that is searched.

### 4.5 Reading the text back

`fromCql2Text(text, queryables)` in `src/shared/cql2.ts` (pure, used by the webview and by the host for **Edit Search** and saved searches). No dependency: the extension has no runtime dependency, and the text needs to be split, not fully understood, since the server checks it.

1. **Tokens**: strings (`'…'`, `''` inside), numbers, names (`eo:cloud_cover`, `"quoted name"`), `(`, `)`, `,`, operators. An unclosed string or bracket is the only error of this step.
2. **Top-level `AND` terms**: split on `AND` outside brackets, skipping the `AND` of `BETWEEN a AND b`.
3. **Each term is matched against the shapes the form writes**: `datetime` compared with `TIMESTAMP(…)` or `DATE(…)` (period ends); `S_INTERSECTS(geometry, POLYGON(…) | BBOX(…))` (area; a five-corner polygon with sides on the axes is shown as a box); `<queryable> <op> <literal>`, `BETWEEN`, `IN (…)`, `LIKE` (filter rows; `'%x%'` shows as `like x`). A second term for a field already filled (two periods, two areas) is not merged: it stays in **Other conditions**.
4. **Everything else** goes to `other`, as the user typed it.

A period read back from the text is a date range: `last 30 days` becomes the two dates of the moment it was written. A saved search keeps the relative period of the form (§ 3.4).

About 250 lines with its tests, estimated.

## 5. Tests

- `toCql2Text`: every operator, the box and polygon forms, the antimeridian, quoting of strings (`'` doubled), dates in UTC.
- GeoJSON and WKT parsing of a pasted polygon; refusal of an open ring, of fewer than 4 points, of out-of-range coordinates.
- The unknown-property warning against queryables.
- `fromCql2Text`: each shape of step 3, the `BETWEEN … AND` split, quotes and brackets inside strings, terms kept verbatim in `other`, the unreadable text; round trip `toCql2Text(fromCql2Text(t))` for every text the form writes.
- The panel in the webview test harness: form changes write the text; text changes fill the form after the pause; an unknown term shows under **Other conditions** and survives a form change; its remove button deletes it from the text.
- The quick search: **Refine in Advanced Search...** opens the panel with its period and area.
- The request on a local STAC server (like `test/suite/remote/stac.test.ts`): GET with `filter-lang`, `next` links followed, the server's error message shown.
- Live check (manual test plan): the three EOPF requests of § 2.

## 6. Out of scope

- Free-text search: no catalog of the default list supports it.
- A search across several collections or catalogs at once.
- Aggregations (counts per month or per tile).
- The STAC `query` extension: CQL2 covers what it does.

## 7. Phases

| Phase | Content                                                                                                                                                                                                                                 | Estimate |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| S1    | Search panel (editor tab): period, box with sliders, pasted polygon, property filters from queryables, sort, CQL2 text both ways, GET request, Copy as Python / curl, Edit Search, **Refine in Advanced Search...** in the quick search | 5–6 days |
| S2    | Saved searches; **Filter...** on static catalogs                                                                                                                                                                                        | 2 days   |
| S3    | Offline map: draw a box or polygon; preview of the area                                                                                                                                                                                 | 2–3 days |
| S4    | The look of the plot settings editor: the viewer's stylesheet, blocks and fields; the box as two fields with two-handle sliders, like the Dimension slices (maintainer's review of S1, 2026-12-15)                                      | 1 day    |

## 8. Decisions (maintainer, 2026-12-15)

1. **Panel or side bar**: the simplest, an editor tab.
2. **Text**: both ways. The user can write conditions the form does not offer; the form shows what it can (§ 3.2, § 4.5).
3. **Map**: the offline outline is enough (§ 3.5).
4. **Quick search**: kept as it is; its last step also offers **Refine in Advanced Search...**, or runs the simple query (§ 3.1.1).

## 9. As built (S1 to S4, 2026-12-15)

Where the code differs from §§ 3–4, after a live check on EOPF:

- **No `BBOX(…)` and no `BETWEEN`**: EOPF returns 0 items for both, without an error (§ 2). A box is written as its five-corner `POLYGON`, and numbers get `=`, `<>`, `<`, `<=`, `>`, `>=`, `in`; strings `=`, `<>`, `like`, `in`; other datetime queryables `=`, `<`, `<=`, `>`, `>=`. Typed by hand, both stay in **Other conditions** (the `AND` of `BETWEEN` is still not a split point).
- **Period ends are `TIMESTAMP('…T00:00:00Z')` only**, the end date written as `<` the next day; `DATE(…)` is not read back.
- **`west > east` is refused**, not allowed: the box is written as a polygon, and a polygon from 170 to -170 covers the rest of the world. The message says to draw a polygon or search each side.
- **Two-handle sliders, one per axis** (S4; S1 had four sliders, one per side): longitude `west : east` and latitude `south : north`, step 0.1°, each handle kept in step with its number field and stopped 0.1° before the other one, since `west >= east` is refused.
- **The text is sent on one line**: line breaks become spaces (EOPF answers HTTP 500 to a line break). The box keeps them.
- **Copy as Python passes `method="GET"`**: pystac-client sends a POST by default, and EOPF finds nothing for CQL2 text in a POST body.
- A pasted polygon with an open ring is closed, not refused.
- **Box / Polygon / Box keeps both** (maintainer's review of S1): the page keeps the last box and the last polygon while the other kind is chosen; S1 put the box back to the whole world.
- **Saved searches (S2)** keep the form and the request; when the text is the one the form writes (`fromForm`), the text is written again when the search runs, so `last 30 days` stays relative. A text edited by hand is sent as saved, its dates fixed. Stored in `globalState` under `scientificDataViewer.remote.savedSearches`, one list for all catalogs; the same name in the same catalog replaces.
- **Filter... (S2)** works on every catalog, not only static ones, on the catalog's first level of rows (collections, products), matching title and id, not the URL (a URL would match every row of its host). Shown in the catalog's description: `filter: medsea · 26 of 364`. Lost at **Refresh**.
- **The map (S3)**: 1:110m coastlines, one SVG path in tenths of a degree with relative moves, 27.5 kB in the page bundle (the design guessed 100 kB); `scripts/world_outline.py` writes it from the Natural Earth shapefile, with no dependency. Plate carrée, 30° graticule, zoom ×1.25 per wheel notch up to 64×. The tool goes back to **Move** after each drawing, so a stray click does not start another one.
- **The look (S4)**: the page loads the viewer's `styles.css` (CSP `style-src` of the webview, its folder in `localResourceRoots`) and uses its classes: the header, one `.plot-editor` card, a `.plot-controls-subsection` per part with its `<code>` name and hint, `.plot-field` fields, the kinds of period and area as `.plot-editor-tab` tabs (radio inputs underneath), Search and the copies in `.plot-editor-footer`.

Code: `src/shared/cql2.ts` (query model, text both ways, polygon parsing, GET URL, Python and curl), `src/panel/webview/searchPage.ts` (page, bundled as `out/webview/search.js`), `src/panel/webview/searchMap.ts` and `worldOutline.ts` (the map), `src/remote/searchPanel.ts` (one editor tab per collection), `src/remote/RemoteDataView.ts` (commands, queryables, results nodes, saved searches, Filter...), `src/remote/stac.ts` (`isCql2TextApi`, `queryableTypes`, server messages in HTTP errors).
