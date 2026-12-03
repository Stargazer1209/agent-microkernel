# Map Travel Planner: E2E Testing Infrastructure Guide

**Project**: `map_travel_planner`  
**Role**: E2E Testing Architect  
**Target Environment**: Linux (Ubuntu 24.04), Python 3.12.3, `uv` 0.11.28, Ungoogled Chromium 151.0.7922.108  
**Runner Command**: `uv run --with playwright python tests/test_e2e_headless.py`

---

## 1. Overview & Testing Philosophy

The `map_travel_planner` is a local-first, map-centric web application operating with **Zero-Build Architecture** (native HTML5, ES Modules, Leaflet 1.9.4 CDN, Tailwind CSS CDN, and html2canvas CDN). Because there is no Webpack/Vite build phase or backend compilation step, the testing strategy centers on **Headless Browser End-to-End (E2E) Automation**.

The test infrastructure guarantees:
1. **Zero-Build Integrity**: Validates that all static assets, ES modules, and CDN libraries resolve and initialize in a real browser without syntax errors or runtime exceptions.
2. **Deterministic Map State Verification**: Inspects Leaflet canvas, SVG overlay layers, custom DivIcon sequence badges, tile URLs, and coordinate bounds.
3. **Local-First Reliability**: Confirms that reactive mutations persist across browser reloads via `localStorage` and withstand full JSON workspace export/import roundtrips.
4. **Progressive Testability**: Decoupled 4-Tier test architecture allowing independent execution of individual milestones as features are progressively delivered.
5. **No External Daemon Dependency**: The test runner spins up an ephemeral in-process HTTP server on an available dynamic port and terminates it cleanly upon suite completion.

---

## 2. Toolchain & Environment Matrix

| Component | Specification | Purpose |
| :--- | :--- | :--- |
| **Python** | `Python 3.12.3` (`/usr/bin/python3`) | Test runner runtime |
| **Package / Environment Manager** | `uv 0.11.28` (`/home/xiaok/.local/bin/uv`) | Ephemeral dependency runner via `uv run --with playwright` |
| **Automation Framework** | `playwright 1.40+` (Python Sync API) | Browser lifecycle, DOM events, downloads, and console capture |
| **Browser Engine** | Ungoogled Chromium `151.0.7922.108` (`/usr/bin/chromium`) | Headless browser execution (`--no-sandbox`, `--disable-gpu`) |
| **Static Web Server** | Python `http.server.ThreadingHTTPServer` | Ephemeral local server bound to `127.0.0.1:0` (dynamic port) |
| **Reference Oracle** | `/home/xiaok/Downloads/xian_travel_map.html` | Authoritative verification baseline for Tier 1 & Tier 2 behavior |

---

## 3. Four-Tier Test Coverage Methodology

```
+---------------------------------------------------------------------------------------+
|                                  4-TIER E2E HIERARCHY                                 |
+---------------------------------------------------------------------------------------+
|  Tier 1: Core Engine & Zero-Build Canvas Foundation                                   |
|  - Static HTTP 200 delivery, zero console/page errors                                |
|  - CDN resolution: Leaflet 1.9.4, Tailwind, PolylineDecorator, html2canvas           |
|  - AutoNavi road tile (webrd0{s}.is.autonavi.com) default render                      |
|  - OpenStreetMap (OSM) tile layer toggle & attribution update                         |
|  - Basecamp hotel marker (云和夜泊酒店) anchor visibility                            |
+---------------------------------------------------------------------------------------+
|  Tier 2: Modular Travel Units, Sequence Badges & Polylines                           |
|  - Unit tab switching (ALL, E, A, B, C, D) & active state toggle                     |
|  - Viewport auto-framing (map.fitBounds) to active unit cluster                       |
|  - Circular DivIcon sequence badges (① ➔ ② ➔ ③) with unit theme colors              |
|  - SVG directed polylines with arrowhead decorators in Leaflet overlay pane           |
|  - Visual dimming: active unit highlighted (opacity 1.0), inactive dimmed (0.12)      |
|  - Inspection card: excursion metrics, evening retreat, verified ticket policies     |
+---------------------------------------------------------------------------------------+
|  Tier 3: In-Browser Planner & Local-First State Persistence                           |
|  - Interactive POI addition (map click coordinate picking & form input)              |
|  - Sequential POI reordering (move up/down) with instant polyline recalculation       |
|  - POI attribute modification (ticket, reservation, senior policy, tips)             |
|  - localStorage automatic debounced sync under 'map_travel_planner_state'             |
|  - Page reload verification: custom modifications persist 100% after F5 refresh       |
+---------------------------------------------------------------------------------------+
|  Tier 4: BYOK Settings, JSON Workspace & Multi-Format Exports                         |
|  - Settings modal: BYOK Gaode API key save, clear, and zero-key fallback operation    |
|  - JSON workspace export download: schema validation against WorkspaceState          |
|  - Blank session JSON import: complete restoration of units, POIs, and routes         |
|  - Standalone offline HTML export: single-file artifact with inlined dataset          |
|  - High-resolution PNG export: html2canvas 2x rasterization without canvas taint      |
+---------------------------------------------------------------------------------------+
```

### Tier 1: Zero-Build Foundation & Map Canvas Engine
- **Test 1.1**: `test_tier1_zero_build_loading` — Launches ephemeral static server, loads `index.html` via HTTP. Asserts HTTP status 200 and zero unhandled JavaScript exceptions.
- **Test 1.2**: `test_tier1_cdn_assets_resolution` — Validates that Leaflet (`window.L`), Tailwind CSS, and Leaflet PolylineDecorator are loaded and attached to `window`.
- **Test 1.3**: `test_tier1_default_autonavi_tiles` — Verifies Leaflet map container (`#map-container` or `#map`) exists and default tile layer points to AutoNavi open road pattern (`webrd0*.is.autonavi.com`).
- **Test 1.4**: `test_tier1_osm_toggle` — Clicks OpenStreetMap toggle button (`#btn-tile-osm`), verifies active tile layer updates to `openstreetmap.org` and attribution reflects OSM.
- **Test 1.5**: `test_tier1_basecamp_marker` — Asserts basecamp marker (`#hotel` or anchor node) renders with hotel emoji/badge at coordinates `[34.2442, 108.9565]`.

### Tier 2: Modular Travel Units, Sequence Badges & Topological Polylines
- **Test 2.1**: `test_tier2_unit_navigation` — Iterates through unit tabs (`ALL`, `E`, `A`, `B`, `C`, `D`). Verifies button active classes and unit filter state.
- **Test 2.2**: `test_tier2_map_bounds_fitbounds` — Asserts that switching between distant units (e.g. Unit A Lintong ~35km vs Unit B Downtown ~4km) invokes `map.fitBounds` and shifts map center and zoom level.
- **Test 2.3**: `test_tier2_marker_sequence_badges` — Inspects DOM for custom DivIcon elements displaying sequence badges (①, ②, ③, ④). Verifies unit-specific theme colors (Purple for E, Amber for A, Rose for B, Cyan for C, Emerald for D).
- **Test 2.4**: `test_tier2_polyline_and_dimming` — Queries Leaflet SVG overlay pane (`svg.leaflet-zoom-animated path`). Verifies directed path polylines exist. Asserts that selecting Unit A dims non-Unit A polylines/markers (`opacity <= 0.2`) while Unit A elements remain at full opacity (`opacity >= 0.8`).
- **Test 2.5**: `test_tier2_inspection_card` — Clicks a POI marker or sidebar item. Asserts `#info-card` or inspection panel displays:
  - POI title
  - Distance from basecamp
  - Ticket policy (e.g., "免费免预约", "54元/需预约")
  - Reservation status & senior discount policy (65+ free entry verification)
  - Exertion summary & evening retreat advice

### Tier 3: In-Browser Planner & Local-First State Persistence
- **Test 3.1**: `test_tier3_interactive_poi_addition` — Activates map picking mode (`#btn-add-poi` or map click). Dispatches click on map canvas at `[34.2500, 108.9400]`. Fills POI name ("测试新增景点") and submits. Verifies new marker appears on the map and in the unit POI list.
- **Test 3.2**: `test_tier3_poi_reorder_and_polyline_recalc` — In an active unit with multiple POIs, clicks "Move Down" on POI ①. Verifies that the previous POI ② becomes POI ① and polylines immediately recalculate topological order.
- **Test 3.3**: `test_tier3_poi_attribute_editing` — Opens POI editor dialog, updates ticket policy to "已购特价票 ¥80", saves, and verifies inspection card displays the updated text.
- **Test 3.4**: `test_tier3_localstorage_persistence` — Mutates state (adds POI or edits title). Verifies `localStorage.getItem('map_travel_planner_state')` contains the new data. Reloads page (`page.reload()`). Asserts the customized POI is preserved in DOM after reload.

### Tier 4: BYOK Settings, JSON Workspace & Multi-Format Exports
- **Test 4.1**: `test_tier4_byok_settings_modal` — Opens Settings modal (`#btn-settings`). Enters simulated Gaode Web Service Key (`mock_amap_key_123456`). Clicks Save. Asserts `localStorage` stores the key. Clicks Clear Key, asserts key removed and app remains 100% functional in zero-key fallback mode.
- **Test 4.2**: `test_tier4_json_workspace_export_import` — Triggers "Export JSON" button. Intercepts file download (`travel_planner_workspace.json` or `*.json`). Parses JSON and verifies schema compliance (`version`, `units`, `pois`, `settings`). Clears `localStorage`, reloads blank page, triggers "Import JSON" with the downloaded file. Asserts complete restoration of units, markers, and routes.
- **Test 4.3**: `test_tier4_offline_html_export` — Triggers "Export Offline HTML" button. Intercepts downloaded `.html` file. Verifies file contains `<!DOCTYPE html>`, inlined dataset (`STANDALONE_PLAN` or inline state JSON), embedded Leaflet styles, and offline rendering fallback script.
- **Test 4.4**: `test_tier4_high_res_png_export` — Triggers "Export PNG" button. Verifies `html2canvas` rasterization completes without security taint errors (`SecurityError: The operation is insecure`) and triggers a valid image download (`image/png`).

---

## 4. Test Execution Guide

### 4.1 Standard Test Execution

Run the complete 4-tier test suite using `uv`:

```bash
uv run --with playwright python tests/test_e2e_headless.py
```

### 4.2 Tier-Filtered Execution

Run specific tiers during progressive milestone implementation:

```bash
# Verify Tier 1 only (M1 Milestone gate)
uv run --with playwright python tests/test_e2e_headless.py --tier 1

# Verify Tier 1 and Tier 2 (M2 Milestone gate)
uv run --with playwright python tests/test_e2e_headless.py --tier 2

# Verify Tier 3 (M3 Milestone gate)
uv run --with playwright python tests/test_e2e_headless.py --tier 3

# Verify Tier 4 (M4 Milestone gate)
uv run --with playwright python tests/test_e2e_headless.py --tier 4
```

### 4.3 Target File Selection & Reference Oracle Mode

By default, the runner serves the current project workspace `index.html`. You can specify a custom file or test against the reference prototype oracle:

```bash
# Run against the authoritative reference prototype oracle:
uv run --with playwright python tests/test_e2e_headless.py --file /home/xiaok/Downloads/xian_travel_map.html --tier 1,2

# Run against a specific milestone artifact:
uv run --with playwright python tests/test_e2e_headless.py --file /home/xiaok/teamwork_projects/map_travel_planner/index.html
```

### 4.4 Output JSON Report Generation

Generate machine-readable test reports for CI/CD or orchestrator verification:

```bash
uv run --with playwright python tests/test_e2e_headless.py --json-report tests/report.json
```

---

## 5. Failure Triage & Diagnostics

When a test step fails:
1. **Console & Page Errors**: The test runner captures all unhandled browser exceptions (`pageerror`) and console error messages (`console.error`), printing them with stack traces.
2. **Failure Screenshots**: On failure, the runner automatically captures a high-resolution screenshot to `tests/failures/<test_name>_failure.png`.
3. **DOM State Snapshot**: The runner writes the failing DOM snapshot to `tests/failures/<test_name>_dom.html` for offline DOM inspection.
4. **Selector Resiliency**: The runner implements multi-strategy selectors (matching primary ID, fallback class, or ARIA role) to gracefully diagnose markup variations across milestones.
