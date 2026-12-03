## 2026-09-09T14:55:47Z
You are the Planner & Export Integration Worker for Milestones 3 & 4 of the `map_travel_planner` project.

Working directory for metadata: `/home/xiaok/teamwork_projects/map_travel_planner/.agents/worker_m3_m4/`
Canonical project workspace root: `/home/xiaok/teamwork_projects/map_travel_planner`

MANDATORY: Read the original user request before starting:
`/home/xiaok/teamwork_projects/map_travel_planner/.agents/ORIGINAL_REQUEST.md`

Read Master Architecture & Roadmap:
`/home/xiaok/.gemini/antigravity-cli/brain/68106418-1301-4db8-849b-30281d768495/PROJECT.md`

Read Test Infrastructure:
`/home/xiaok/teamwork_projects/map_travel_planner/TEST_INFRA.md`
and inspect `/home/xiaok/teamwork_projects/map_travel_planner/tests/test_e2e_headless.py`.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your Tasks:
1. Milestone 3: Dynamic In-Browser Planner & Local-First State Management (Requirement R3):
   - Interactive POI addition: Provide an intuitive "+ 添加点位" button and map click mode (e.g. crosshair cursor or banner "请在地图上点击选择点位位置") that captures clicked `[lat, lng]` and opens a modal/form allowing input of name, ticket policy, reservation requirement, senior policy, and notes, adding the POI to the active unit.
   - Interactive POI reordering: Add Up/Down action buttons (or drag handles) on each POI in the POI list. Moving a POI immediately updates the sequence index badges (①, ②, ③...) and recalculates/redraws the directional polylines and arrowheads in real time.
   - Interactive POI editing & deletion: Add Edit button to modify any POI attribute; add Delete button to remove a POI from the active unit with immediate map update.
   - Unit creation & editing: Support adding a new custom unit.
   - Local-first auto-persistence: Ensure any mutation calls `saveToLocalStorage()` under `map_travel_planner_state_v1`. Refreshing the page preserves all custom units, POIs, and order.
   - JSON workspace Export & Import:
     - "导出 JSON" triggers download of `travel_planner_workspace.json`.
     - "导入 JSON" opens file picker, parses JSON, validates schema, updates store and localStorage, and re-renders map and UI.
     - "重置数据" button confirms and resets back to the baseline Xi'an 5-day template.

2. Milestone 4: Settings & BYOK Integration (Requirement R4):
   - Settings Modal: A clean modal with input for Gaode Web Service API Key (`amap_web_service_key` in localStorage), with clear usage instructions, Save and Clear buttons.
   - Zero-Key Fallback: App operates with 100% functionality when key is empty (manual map picking, straight directional lines).
   - BYOK Address Geocoding: When key is supplied, provide address search input that calls `https://restapi.amap.com/v3/geocode/geo?key={KEY}&address={ADDRESS}` (note Gaode returns `lng,lat`, Leaflet needs `[lat,lng]`), positioning the map and filling coordinates.
   - BYOK Live Route Planning: When key is supplied, provide walking/driving routing via `https://restapi.amap.com/v3/direction/walking` or `/driving`, rendering real road polylines. Graceful fallback on API error or quota limit.

3. Milestone 4: Multi-Format Standalone Exports (Requirement R5):
   - High-Res PNG Export: "导出高清长图" button uses `html2canvas` (`scale: 2`, `useCORS: true`, `#planner-export-container`), downloading high-resolution PNG image.
   - Standalone Offline HTML Export: "导出离线HTML" generates a self-contained single-file `.html` document bundling the active workspace JSON inline, so it can be opened locally via `file://` without server dependencies.

4. E2E Automated Verification:
   - Synchronize all files in `/home/xiaok/teamwork_projects/map_travel_planner/` and `/home/xiaok/.gemini/antigravity-cli/scratch/map_travel_planner/`.
   - Run verification tests (e.g. `python3 tests/test_e2e_headless.py` or with `uv run --with playwright python tests/test_e2e_headless.py`). Ensure all 4 tiers pass or are verified.
   - Write comprehensive `handoff.md` in your working directory and notify the orchestrator.
