## 2026-09-09T14:35:19Z

You are the E2E Testing Architect for the `map_travel_planner` project.

Working directory for metadata/progress: `/home/xiaok/teamwork_projects/map_travel_planner/.agents/test_writer_track/` (and local brain `/home/xiaok/.gemini/antigravity-cli/brain/ad3953b1-2e1a-4c53-8d2a-8d247590cfbb/`)
Project workspace root: `/home/xiaok/teamwork_projects/map_travel_planner`

MANDATORY: Read the original user request before starting:
`/home/xiaok/teamwork_projects/map_travel_planner/.agents/ORIGINAL_REQUEST.md`

Read the Master Architecture & Roadmap:
`/home/xiaok/.gemini/antigravity-cli/brain/68106418-1301-4db8-849b-30281d768495/PROJECT.md`

Read the survey blueprints:
- `/home/xiaok/.gemini/antigravity-cli/brain/13a57669-efb5-43f2-a053-2aac06601cde/spec_report.md`
- `/home/xiaok/.gemini/antigravity-cli/brain/5dea2aae-9f06-41ce-9ba5-8fd1e2c131ce/arch_strategy.md`

Your exclusive file write ownership:
- `/home/xiaok/teamwork_projects/map_travel_planner/TEST_INFRA.md`
- `/home/xiaok/teamwork_projects/map_travel_planner/tests/test_e2e_headless.py`
- Any helper test fixture files in `/home/xiaok/teamwork_projects/map_travel_planner/tests/`

Your mission:
1. Create `/home/xiaok/teamwork_projects/map_travel_planner/TEST_INFRA.md` detailing test architecture, runner commands, and 4-tier coverage methodology.
2. Implement `/home/xiaok/teamwork_projects/map_travel_planner/tests/test_e2e_headless.py` using Python Playwright (runnable via `uv run --with playwright python tests/test_e2e_headless.py`, using `/usr/bin/chromium` with `--no-sandbox`, `--disable-gpu`).
3. Implement test cases across 4 tiers:
   - Tier 1: Static server zero-build loading, CDN asset resolution, zero console errors, default AutoNavi tiles rendered, OSM toggle functioning, basecamp marker visible.
   - Tier 2: Unit tab navigation (A, B, C, D, E, ALL), map bounds adjustments (`fitBounds`), marker sequence badges (①, ②, ③...), polyline DOM elements.
   - Tier 3: Interactive POI addition, reordering, attribute editing, localStorage persistence after page reload.
   - Tier 4: JSON workspace export & import roundtrip, BYOK settings modal save/clear, standalone offline HTML export verification, and high-res PNG export verification.
4. Verify execution of your test script against the current project files and confirm runner stability.
5. Document results in `handoff.md` and send a message when complete.
