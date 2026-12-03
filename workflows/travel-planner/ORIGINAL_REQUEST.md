# Original User Request

## 2026-09-09T14:18:03Z

A local-first, map-centric web application for domestic independent travel planning that models trips as modular spatial units, provides sequential topological routing, supports zero-config public map tiles with optional user-supplied API keys (BYOK), and operates entirely client-side without mandatory backend or build-chain infrastructure.

Working directory: ~/teamwork_projects/map_travel_planner
Integrity mode: demo

## Requirements

### R1. Zero-Build Web Architecture & Map Canvas Engine
The application must run directly in modern browsers using native HTML5, ES Modules, and CDN-loaded dependencies (Leaflet.js, Tailwind CSS CDN) without requiring Node.js build tools (e.g., Webpack, Vite) or compiling steps. The map canvas must default to high-availability, zero-config public Chinese road tiles (AutoNavi/AMap open tile pattern) with a one-click toggle to OpenStreetMap, operating smoothly under GCJ-02/WGS-84 coordinate displays.

### R2. Modular Spatial Travel Units & Sequential Topological Routing
The system must decouple multi-day itineraries into independent, self-contained travel units (e.g., Unit A, Unit B, Unit C). Each unit must maintain an ordered array of POI nodes (① ➔ ② ➔ ③) connected by directed visual polylines. When a unit is selected, the map must automatically fit its bounds, highlight matching nodes and paths, dim unrelated elements, and render an inspection card detailing sequential steps, physical exertion, evening retreat notes, and verified ticketing/reservation policies.

### R3. Dynamic In-Browser Planner & Local-First State Management
Users must be able to interactively edit itineraries directly in the browser: creating new travel units, adding POIs by clicking on the map or inputting coordinates/names, reordering POIs with immediate recalculation and redrawing of directional polylines, and modifying attributes (ticket price, reservation requirement, senior policy, tips). All state must persist automatically in browser `localStorage`. The application must support exporting the full workspace as a clean `.json` schema file and restoring state via `.json` import.

### R4. Settings & BYOK (Bring Your Own Key) Integration
The settings panel must offer an intuitive configuration modal for optional user-provided Gaode (AutoNavi) Web Service API Keys. When no key is configured, the app must remain 100% functional via manual map picking and zero-key tiles. When a key is supplied in localStorage, the client must unlock live address-to-coordinate geocoding and real-world walking/driving direction calculations directly from the browser.

### R5. Multi-format Standalone Exporting
The application must provide client-side export capabilities: exporting the current plan as an independent, single-file offline HTML viewer (bundled with the active dataset) and exporting the full map and itinerary view as a high-resolution PNG image suitable for mobile viewing.

## Acceptance Criteria

### Core Functionality & Zero-Build Loading
- [ ] The web app can be served with a standard static file server (e.g., `python3 -m http.server`) and loads in a browser without any build step, npm install, or bundler invocation.
- [ ] No uncaught JavaScript exceptions or runtime errors appear in the browser console upon initial load and during unit navigation.
- [ ] The map successfully renders tiles from the default Chinese road tile source and switches smoothly to OpenStreetMap when toggled.

### Unit Modeling & Route Visualization
- [ ] Switching between different units (e.g., Unit A, B, C) updates the map viewport (`fitBounds`) to the active unit's bounding box.
- [ ] Each POI within an active unit displays an ordered sequence badge (①, ②, ③...), and sequential polylines visually connect nodes in precise order without topological breaks.
- [ ] Selecting any individual POI opens a detail view displaying distance, description, ticket policy, reservation friction, and senior accommodation notes.

### Interactive Editing & State Persistence
- [ ] Adding a new POI or reordering existing POIs immediately updates the map markers and recalculates the directional polyline connections.
- [ ] Refreshing the browser preserves all customized units, POIs, and reordered sequences via `localStorage`.
- [ ] Exporting workspace data to a JSON file and re-importing it onto a blank session accurately restores all units, POIs, and custom routes.

### BYOK & Export Capabilities
- [ ] Settings modal allows saving and clearing a custom Gaode Web Service API key in `localStorage` with clear instructions on usage.
- [ ] Clicking "Export Image" downloads a valid, high-resolution PNG image rendering both the map and itinerary summary.
- [ ] Clicking "Export Offline HTML" outputs a self-contained `.html` file that can be opened locally in a browser without internet connectivity (using cached/fallback elements).

## Verification Resources
- Existing production-tested reference prototype: `/home/xiaok/Downloads/xian_travel_map.html`.
- Verification test script: A headless test script (using headless Chrome / Playwright via Python) that starts a local static server, loads `index.html`, programmatically clicks unit tabs, verifies marker/polyline DOM elements, tests JSON export/import roundtrip, and checks for console errors.
