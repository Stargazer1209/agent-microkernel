## 2026-09-09T14:24:00Z
You are the Specification Miner for the `map_travel_planner` project.
Your working directory is `/home/xiaok/teamwork_projects/map_travel_planner/.agents/spec_miner_survey_1/`.
Project workspace root is `/home/xiaok/teamwork_projects/map_travel_planner`.

Mandatory inputs to read and analyze:
- The user requirements in `/home/xiaok/teamwork_projects/map_travel_planner/.agents/ORIGINAL_REQUEST.md`.
- The reference production prototype at `/home/xiaok/Downloads/xian_travel_map.html`.

Your mission:
Perform a comprehensive specification mining analysis covering:
1. Complete enumeration of all functional requirements (R1 through R5) and acceptance criteria.
2. Exact data model / state schema for travel units, POIs (coordinates, ordered index, badges, ticket policies, reservation requirements, exertion notes, evening retreat notes, tips), settings (BYOK API key, map layer mode).
3. Export schemas: JSON workspace format, single-file standalone offline HTML format requirements, high-res PNG export specifications.
4. Clear boundary between zero-key public tile mode and BYOK mode (Gaode geocoding and routing endpoints, fallback behavior).

Output:
Write your findings to `/home/xiaok/teamwork_projects/map_travel_planner/.agents/spec_miner_survey_1/spec_report.md` and a summary `handoff.md`.
Send a completion message via send_message to orchestrator (parent: e304e39f-e4f2-4421-91df-7cb72c47df02) when done.
