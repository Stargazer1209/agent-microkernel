# Empirical Adversarial Challenge Report: Stress & Edge Cases

- **Project**: `map_travel_planner`
- **Challenger**: Stress & Edge Case Challenger 2 (`challenger_2`)
- **Roles**: Critic, Specialist
- **Date**: 2026-09-09
- **Working Directory**: `/home/xiaok/teamwork_projects/map_travel_planner/.agents/challenger_2/`
- **Target Test Files**:
  - `js/coord_transform.js`
  - `js/store.js`
  - `js/export.js`
- **Empirical Verdict**: **REJECT** (3 Critical/High functional & security defects confirmed via executable tests)

---

## 1. Observation

All observations below were generated through empirical test suites (`tests/stress_test_coords.mjs`, `tests/stress_test_store.mjs`, `tests/stress_test_export.py`) executed against Node.js v22.23.2 and Ungoogled Chromium v151.0.7922.108.

### Observation 1.1: Coordinate String Coercion Concatenation Bug
- **File**: `js/coord_transform.js`, lines 64–65 and 85–86
- **Test Command**:
  ```bash
  /home/xiaok/.local/bin/node --input-type=module -e 'import * as ct from "./js/coord_transform.js"; console.log(ct.wgs84_to_gcj02("108.9565", "34.2442")); console.log(ct.gcj02_to_wgs84("108.9565", "34.2442"));'
  ```
- **Observed Verbatim Output**:
  ```javascript
  [ '108.95650.0046984366661043196', '34.2442-0.0015645115840224302' ]
  [ '108.9565NaNNaNNaN', '34.2442NaNNaNNaN' ]
  ```
- **Code Quote** (`js/coord_transform.js:64-65`):
  ```javascript
  const mgLat = lat + dLat;
  const mgLng = lng + dLng;
  return [mgLng, mgLat];
  ```
  When `lat` or `lng` is a string (e.g. from an HTML `<input>` or JSON payload), JavaScript evaluates `"34.2442" + (-0.0015645)` as string concatenation, producing `'34.2442-0.0015645115840224302'`. In `gcj02_to_wgs84`, the 3 Newton fixed-point iterations concatenate `NaN` onto the string, resulting in `'108.9565NaNNaNNaN'`.

### Observation 1.2: Malformed JSON Import Causes Fatal Unrecoverable State Bricking
- **File**: `js/store.js`, lines 574, 662, 885–891
- **Test Command**:
  ```bash
  /home/xiaok/.local/bin/node tests/stress_test_store.mjs
  ```
- **Observed Verbatim Console Error**:
  ```text
  [Store] LocalStorage persist failed: TypeError: Cannot set properties of undefined (setting 'updatedAt')
      at saveToLocalStorage (file:///home/xiaok/teamwork_projects/map_travel_planner/js/store.js:574:35)
      at persistState (file:///home/xiaok/teamwork_projects/map_travel_planner/js/store.js:588:3)
      at Module.importJson (file:///home/xiaok/teamwork_projects/map_travel_planner/js/store.js:889:5)
  ...
  Crashed with: Cannot set properties of undefined (setting 'activeUnitId')
  ```
- **Code Quote** (`js/store.js:885-888`):
  ```javascript
  const parsed = JSON.parse(jsonString);
  if (!parsed || !parsed.version || !parsed.units || !parsed.pois || !parsed.basecamp) {
    throw new Error("Invalid workspace schema: missing required fields");
  }
  currentState = parsed;
  persistState();
  ```
  `importJson` fails to validate `parsed.meta`. An imported payload lacking `meta` is accepted (`importJson` returns `true`). Consequently, `saveToLocalStorage` crashes on line 574 (`currentState.meta.updatedAt = ...`), and all subsequent state transitions (e.g. `setActiveUnit` on line 662: `currentState.meta.activeUnitId = unitId`) crash fatally with unhandled `TypeError`.

### Observation 1.3: Premature Script Tag Termination & Unterminated JSON Syntax Error in Exported Offline HTML
- **File**: `js/export.js`, lines 75, 138–140
- **Test Command**:
  ```bash
  uv run python tests/stress_test_export.py
  ```
- **Observed Verbatim Chromium Stderr / Console Errors**:
  ```text
  [INFO:CONSOLE:544] "Uncaught SyntaxError: Unterminated string in JSON at position 16292 (line 544 column 21)", source: file:///.../stress_exported_offline.html (544)
  [INFO:CONSOLE:620] "Uncaught SyntaxError: Invalid or unexpected token", source: file:///.../stress_exported_offline.html (620)
  ```
- **Code Quote** (`js/export.js:138-140`):
  ```javascript
  <script id="embedded-workspace-data" type="application/json">
  ${serializedState}
  </script>
  ```
  When user-authored notes, descriptions, or POI tips contain `</script>` (e.g. `</script><script>...`), `JSON.stringify` does not escape forward slashes. Under HTML5 parsing rules, the first `</script>` string terminates `<script id="embedded-workspace-data">` immediately. The remaining JSON string breaks into the HTML parser as illegal JavaScript, causing an `Uncaught SyntaxError` that completely prevents the offline viewer from initializing.

### Observation 1.4: 0x0 Canvas Export Produces Corrupted 0-Byte PNG
- **File**: `js/export.js`, lines 30–68
- **Test Output**:
  ```javascript
  // When target element is collapsed or has display: none:
  results.zero = { success: true, width: 0, height: 0, dataUrlLen: 6 } // "data:,"
  ```
  `html2canvas` on a 0x0 or hidden element generates an empty canvas. `toDataURL('image/png')` returns `"data:,"` without throwing an error, triggering browser download of a 0-byte corrupt image.

### Observation 1.5: Positive Empirical Stress Findings (Robust Components)
- **Coordinate Precision**: Tested 9 Chinese cities across all corners of China (Xi'an, Beijing, Shanghai, Guangzhou, Chengdu, Harbin, Sanya, Kashgar, Lhasa). GCJ-02 <-> WGS-84 roundtrip error is consistently `< 0.024 mm` (sub-millimeter precision).
- **Extreme Coordinates**: Poles (`±90°`), Date Line (`±180°`), and Null Island (`0, 0`) correctly evaluate to `isOutOfChina === true` and return untouched coordinates.
- **Rapid Mutations**: 300 sequential POI additions completed in 8.2ms (~0.027ms per mutation) with intact indices, sequence generation, and localStorage sync. Step badges past 20 smoothly format as `(21)`, `(22)`... without index errors.
- **Empty Unit Deletion & Recovery**: Deleting all POIs in a unit leaves `poiIds: []` and preserves basecamp departure/return sequence (`['① 宿点 (出发)', '② 返回宿点']`). Re-adding POIs cleanly restarts sequence numbering at step `②`.
- **Single-Element Reordering**: Calling `reorderPois` on a 1-element unit or empty array `[]` is a safe no-op.

---

## 2. Logic Chain

1. **Premise 1 (Input Robustness)**: In client-side web applications with manual coordinate inputs, form fields, and deserialized JSON, coordinate properties often arrive as strings (`"34.2442"`).
2. **Step 2 (Tracing Observation 1.1)**: In `coord_transform.js:64`, `lat + dLat` uses the JavaScript `+` operator. When `lat` is a string, JavaScript applies string concatenation (`"34.2442" + (-0.0015) = "34.2442-0.0015..."`). In `gcj02_to_wgs84:85`, iteratively subtracting this string from `lng` produces `NaN`, which is then concatenated repeatedly to produce `"108.9565NaNNaNNaN"`.
3. **Inference 1**: Any code passing string coordinates to `coord_transform.js` corrupts spatial coordinates into unparseable strings, breaking Leaflet canvas positioning and distance calculations.
4. **Premise 2 (Schema Integrity)**: Requirement R3 mandates that the application must safely import `.json` workspace files.
5. **Step 4 (Tracing Observation 1.2)**: In `store.js:885`, `importJson` validates only `version`, `units`, `pois`, `basecamp`. If `meta` is omitted, `importJson` succeeds and overwrites `currentState`.
6. **Step 5**: The state persistence logic (`store.js:574`) attempts `currentState.meta.updatedAt = ...`, throwing `TypeError`. Subsequent user actions such as tab switching (`setActiveUnit`) attempt `currentState.meta.activeUnitId = unitId`, triggering an uncaught `TypeError` that permanently bricks interactive navigation until a hard reload.
7. **Premise 3 (Export Sanitization)**: Requirement R5 mandates standalone offline single-file HTML exporting.
8. **Step 7 (Tracing Observation 1.3)**: `exportOfflineHtml` interpolates raw JSON into `<script id="embedded-workspace-data">`. When POI text contains `</script>`, HTML parsers mandate premature script termination.
9. **Step 8**: In Ungoogled Chromium, loading this file causes `JSON.parse` to fail with `Uncaught SyntaxError: Unterminated string in JSON`, leaving the offline map completely blank.
10. **Conclusion**: Because three core modules (`coord_transform.js`, `store.js`, `export.js`) exhibit fatal edge-case failures under standard adversarial inputs, the implementation must be **REJECTED** until these defects are remediated.

---

## 3. Caveats

1. **BYOK Live Gaode Network Layer**: Gaode Web Service Direction and Geocoding APIs were tested in zero-key fallback mode; live quota exhaustion / HTTP 403 network retry behavior was not simulated against live AutoNavi servers as real credentials were not provided.
2. **Browser Window Scope**: Memory stress tests for 300 rapid additions were executed in Node.js v22 with simulated localStorage and confirmed in headless Chromium; long-term multi-day memory leaks (>10,000 DOM elements) were not evaluated.
3. **Bounding Box Geographical Artifact**: `isOutOfChina` uses a bounding box `[72.004, 137.8347] x [0.8293, 55.8271]`. Portions of neighboring countries (Seoul, Hanoi, Ulaanbaatar) fall within this rectangle and undergo Mars coordinate shifting. For domestic travel in Xi'an, this does not impair local operations, but developers should note this limitation.

---

## 4. Conclusion

**VERDICT: REJECT**

The application core exhibits outstanding sub-millimeter transformation accuracy, ultra-fast reactive state mutations (<10ms for 300 POIs), and clean empty-unit sequence recovery. However, three critical edge-case bugs undermine system reliability and security:

1. **[CRITICAL] `js/export.js` Script Injection / Premature Termination**: Raw `</script>` sequences in POI notes break the embedded JSON payload, causing syntax errors and preventing the offline HTML viewer from initializing.
2. **[HIGH] `js/store.js` Malformed JSON Bricking**: `importJson` accepts files lacking `meta`, leading to persistent in-memory corruption and fatal `TypeError` crashes on unit switching.
3. **[HIGH] `js/coord_transform.js` String Concatenation**: Passing string coordinates produces corrupted strings (`'108.9565NaNNaNNaN'`) instead of numeric coordinates.

### Actionable Mitigations for Implementation Worker:
1. In `js/coord_transform.js`: Force numerical casting at function entry:
   ```javascript
   lng = Number(lng);
   lat = Number(lat);
   ```
2. In `js/store.js`: Ensure `importJson` validates and sanitizes `meta`:
   ```javascript
   if (!parsed || !parsed.version || !parsed.units || !parsed.pois || !parsed.basecamp) { ... }
   if (!parsed.meta || typeof parsed.meta !== 'object') {
     parsed.meta = { title: "导入旅行规划", activeUnitId: "ALL", updatedAt: new Date().toISOString() };
   }
   ```
3. In `js/export.js`: Escape embedded JSON closing tags and angles:
   ```javascript
   const safeSerializedState = JSON.stringify(ws).replace(/</g, '\\u003c');
   ```
4. In `js/export.js`: Guard container dimensions in `exportHighResPng`:
   ```javascript
   if (!container || container.offsetWidth === 0 || container.offsetHeight === 0) {
     throw new Error("导出的容器尺寸为 0，请确保地图处于可见状态。");
   }
   ```

---

## 5. Verification Method

To independently verify and reproduce all empirical findings:

1. **Run Coordinate Stress Suite**:
   ```bash
   uv run python -c "import subprocess, sys; res = subprocess.run(['/home/xiaok/.local/bin/node', 'tests/stress_test_coords.mjs'], capture_output=True, text=True); print(res.stdout); print(res.stderr); sys.exit(res.returncode)"
   ```
   *Expected result*: 62 PASSED, 1 FAILED (demonstrating the string concatenation bug).

2. **Run State Management Stress Suite**:
   ```bash
   uv run python -c "import subprocess, sys; res = subprocess.run(['/home/xiaok/.local/bin/node', 'tests/stress_test_store.mjs'], capture_output=True, text=True); print(res.stdout); print(res.stderr); sys.exit(res.returncode)"
   ```
   *Expected result*: 35 PASSED, 1 FAILED (demonstrating the unhandled `TypeError` on missing `meta`).

3. **Run Export & Real Browser Execution Suite**:
   ```bash
   uv run python tests/stress_test_export.py
   ```
   *Expected result*: Chromium console displays `Uncaught SyntaxError: Unterminated string in JSON` and confirms script block termination.
