## 2026-09-09T14:45:16Z
You are the Milestone 2 Integration Worker for the `map_travel_planner` project.

Working directory for metadata: `/home/xiaok/teamwork_projects/map_travel_planner/.agents/worker_m2/`
Canonical project workspace root: `/home/xiaok/teamwork_projects/map_travel_planner`

MANDATORY: Read the original user request before starting:
`/home/xiaok/teamwork_projects/map_travel_planner/.agents/ORIGINAL_REQUEST.md`

Read Master Architecture & Roadmap:
`/home/xiaok/.gemini/antigravity-cli/brain/68106418-1301-4db8-849b-30281d768495/PROJECT.md`

Read Test Infrastructure:
`/home/xiaok/teamwork_projects/map_travel_planner/TEST_INFRA.md`

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Your Tasks:
1. Synchronize / Copy all source files from `/home/xiaok/.gemini/antigravity-cli/scratch/map_travel_planner/` (`index.html`, `js/`, `test_runner.html`, `tests/`) into the canonical project directory `/home/xiaok/teamwork_projects/map_travel_planner/`. Preserve existing `TEST_INFRA.md` and `tests/test_e2e_headless.py` in `/home/xiaok/teamwork_projects/map_travel_planner/`.
2. Implement / Enhance Milestone 2 (Requirement R2: Modular Spatial Travel Units & Sequential Topological Routing):
   - Directed visual polylines: Ensure Leaflet PolylineDecorator is properly configured on each unit's polyline (`L.polylineDecorator(polyline, { patterns: [...] })`) to render directional SVG arrowheads along the route paths, visually indicating forward sequence (① ➔ ② ➔ ③).
   - Sequential Badges & Basecamp: Ensure POIs display custom DivIcon numbered badges ①, ②, ③... and Hotel Basecamp displays pulsing ring CSS animation.
   - Dynamic Unit Highlighting & Dimming: When a unit is active, its markers and polylines have 100% opacity; inactive unit markers have opacity 0.12 and inactive polylines have opacity 0.08. Basecamp remains visible across all units.
   - Auto-framing `fitBounds`: Switching unit tabs dynamically calculates active unit coordinates and calls `map.fitBounds(bounds, { padding: [60, 60] })`.
   - Rich Inspection Card: When a unit or POI is selected, render the inspection card with: sequential steps list, physical exertion (distance, transit time), evening retreat notes, verified ticket policies, reservation requirements, senior accommodation notes, and escape valves.
3. Test Verification:
   - Verify files can be served locally with static server `python3 -m http.server`.
   - Run tests (e.g. `tests/test_m1_core.js` or `tests/test_e2e_headless.py` if available) and verify zero console errors.
4. Deliver `handoff.md` in your working directory and notify the orchestrator when complete.
