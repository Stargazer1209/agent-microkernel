/**
 * Stress & Edge Case Test Suite 2: Reactive State Management Engine
 * Tests rapid additions, empty unit deletion/recovery, single-element reordering,
 * and malformed/corrupted JSON import fuzzing.
 */

// Provide mock browser environment for store.js in Node
const mockStorage = {};
globalThis.window = {
  localStorage: {
    getItem: (key) => mockStorage[key] || null,
    setItem: (key, val) => { mockStorage[key] = String(val); },
    removeItem: (key) => { delete mockStorage[key]; },
    clear: () => { Object.keys(mockStorage).forEach(k => delete mockStorage[k]); }
  }
};

import * as store from '../js/store.js';

let passed = 0;
let failed = 0;
const results = [];

function assert(condition, message, details = '') {
  if (condition) {
    passed++;
    results.push({ pass: true, message, details });
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failed++;
    results.push({ pass: false, message, details });
    console.error(`  ❌ FAIL: ${message} | ${details}`);
  }
}

console.log('\n======================================================');
console.log('🧪 SUITE 2: STATE MANAGEMENT (STORE) STRESS & FUZZING');
console.log('======================================================\n');

// -----------------------------------------------------------
// 1. Rapid POI Additions Stress Test (300 consecutive mutations)
// -----------------------------------------------------------
console.log('--- 1. Rapid POI Additions (300 sequential additions) ---');
store.resetToReferenceData();
const wsBefore = store.getWorkspace();
const initialPoiCount = Object.keys(wsBefore.pois).length;
const targetUnitId = 'A';
const initialUnitPoiCount = wsBefore.units[targetUnitId].poiIds.length;

const startTime = performance.now();
const addedIds = [];
const N_ADDITIONS = 300;

for (let i = 0; i < N_ADDITIONS; i++) {
  const id = store.addPoi(targetUnitId, {
    name: `压力测试点位_${i + 1}`,
    lat: 34.2 + (i * 0.0001),
    lng: 108.9 + (i * 0.0001),
    ticket: `¥${i * 10}`,
    desc: `点位 ${i + 1} 性能压力负载测试描述。`
  });
  addedIds.push(id);
}
const elapsedMs = performance.now() - startTime;

console.log(`  -> Added ${N_ADDITIONS} POIs in ${elapsedMs.toFixed(2)}ms (${(elapsedMs / N_ADDITIONS).toFixed(2)}ms/op)`);

const wsAfterAdd = store.getWorkspace();
assert(Object.keys(wsAfterAdd.pois).length === initialPoiCount + N_ADDITIONS,
  `Total POI dictionary size is exactly ${initialPoiCount + N_ADDITIONS}`);
assert(wsAfterAdd.units[targetUnitId].poiIds.length === initialUnitPoiCount + N_ADDITIONS,
  `Target unit poiIds array has exactly ${initialUnitPoiCount + N_ADDITIONS} items`);

// Sequence length & formatting for high counts (>20 numbers)
const unitSeq = wsAfterAdd.units[targetUnitId].sequence;
assert(unitSeq.length === initialUnitPoiCount + N_ADDITIONS + 2,
  `Unit sequence array accounts for basecamp start and return (${unitSeq.length} entries)`);

const lastPoi = wsAfterAdd.pois[addedIds[addedIds.length - 1]];
assert(lastPoi.step === `(${initialUnitPoiCount + N_ADDITIONS + 1})`,
  `Step formatting beyond 20 uses fallback notation: ${lastPoi.step}`);

// Check localStorage persistence
const stored = JSON.parse(mockStorage[store.STORAGE_KEY]);
assert(stored && stored.units[targetUnitId].poiIds.length === initialUnitPoiCount + N_ADDITIONS,
  'LocalStorage accurately persisted all 300 rapid additions');

// -----------------------------------------------------------
// 2. Deleting All POIs in a Unit & Recovery
// -----------------------------------------------------------
console.log('\n--- 2. Deleting All POIs in a Unit & Recovery ---');
store.resetToReferenceData();
const unitToEmpty = 'E'; // Lintong unit
const initialEPoiIds = [...store.getWorkspace().units[unitToEmpty].poiIds];
assert(initialEPoiIds.length > 0, `Unit ${unitToEmpty} starts with ${initialEPoiIds.length} POIs`);

// Delete every POI in Unit E
for (const pid of initialEPoiIds) {
  store.deletePoi(unitToEmpty, pid);
}

const wsEmptied = store.getWorkspace();
assert(wsEmptied.units[unitToEmpty].poiIds.length === 0,
  `Unit ${unitToEmpty} has 0 POIs remaining in poiIds`);

for (const pid of initialEPoiIds) {
  assert(!wsEmptied.pois[pid], `Deleted POI ${pid} removed from global pois index`);
}

// Check unit sequence when empty
const emptySequence = wsEmptied.units[unitToEmpty].sequence;
assert(Array.isArray(emptySequence) && emptySequence.length === 2,
  `Emptied unit sequence preserves start & return gracefully (length: ${emptySequence.length})`);
console.log(`  -> Emptied unit sequence: ${JSON.stringify(emptySequence)}`);

// Edge case: deleting already deleted POI
let deleteError = null;
try {
  store.deletePoi(unitToEmpty, initialEPoiIds[0]);
} catch (e) {
  deleteError = e;
}
assert(deleteError === null, 'Deleting non-existent POI ID is a safe no-op and does not throw');

// Edge case: deleting from non-existent unit
let deleteUnitError = null;
try {
  store.deletePoi('NON_EXISTENT_UNIT', 'some_poi');
} catch (e) {
  deleteUnitError = e;
}
assert(deleteUnitError === null, 'Deleting from non-existent unit is a safe no-op and does not throw');

// Recovery: Add new POI back into emptied unit
const recoveredPoiId = store.addPoi(unitToEmpty, {
  name: "重生点位",
  lat: 34.36,
  lng: 109.28
});
const wsRecovered = store.getWorkspace();
assert(wsRecovered.units[unitToEmpty].poiIds.length === 1,
  'Adding POI to emptied unit recovers poiIds array (length 1)');
assert(wsRecovered.pois[recoveredPoiId].orderIndex === 1,
  'New POI in previously empty unit correctly gets orderIndex = 1');
assert(wsRecovered.pois[recoveredPoiId].step === '②',
  'New POI in previously empty unit gets step = ② (following ① basecamp)');

// -----------------------------------------------------------
// 3. Reordering Single-Element Units & Boundary Edge Cases
// -----------------------------------------------------------
console.log('\n--- 3. Reordering Single-Element Units & Boundaries ---');

// Reorder single-element unit with itself
let reorderSingleErr = null;
try {
  store.reorderPois(unitToEmpty, [recoveredPoiId]);
} catch (e) {
  reorderSingleErr = e;
}
assert(reorderSingleErr === null, 'Reordering single-element unit with [self] does not throw');
const wsAfterReorderSingle = store.getWorkspace();
assert(wsAfterReorderSingle.pois[recoveredPoiId].orderIndex === 1,
  'Single element retains orderIndex 1');

// Reorder unit with empty array []
let reorderEmptyErr = null;
try {
  store.reorderPois(unitToEmpty, []);
} catch (e) {
  reorderEmptyErr = e;
}
assert(reorderEmptyErr === null, 'Reordering unit with empty array [] does not throw');
const wsAfterEmptyReorder = store.getWorkspace();
assert(wsAfterEmptyReorder.units[unitToEmpty].poiIds.length === 0,
  'Unit poiIds becomes empty after reorder with []');

// Reorder non-existent unit
let nonExistentReorderErr = null;
try {
  store.reorderPois('GHOST_UNIT', ['p1']);
} catch (e) {
  nonExistentReorderErr = e;
}
assert(nonExistentReorderErr !== null,
  'Reordering non-existent unit throws expected error',
  nonExistentReorderErr ? nonExistentReorderErr.message : '');

// Reordering with IDs that do not exist in currentState.pois
let ghostPoiReorderErr = null;
try {
  store.reorderPois('A', ['phantom_id_1', 'phantom_id_2']);
} catch (e) {
  ghostPoiReorderErr = e;
}
assert(ghostPoiReorderErr === null,
  'Reordering with phantom POI IDs handles missing keys gracefully without throwing');

// -----------------------------------------------------------
// 4. Malformed / Corrupted JSON Import Fuzzing
// -----------------------------------------------------------
console.log('\n--- 4. Malformed / Corrupted JSON Import Fuzzing ---');

// 4.1 Non-JSON and empty inputs
assert(store.importJson('') === false, 'importJson rejects empty string');
assert(store.importJson('   ') === false, 'importJson rejects whitespace string');
assert(store.importJson('{ invalid json: true }') === false, 'importJson rejects syntax-invalid JSON');
assert(store.importJson('12345') === false, 'importJson rejects JSON number');
assert(store.importJson('"plain string"') === false, 'importJson rejects JSON string');
assert(store.importJson('null') === false, 'importJson rejects null JSON');
assert(store.importJson('[]') === false, 'importJson rejects array JSON');

// 4.2 Missing top-level schema fields
assert(store.importJson(JSON.stringify({ units: {}, pois: {}, basecamp: {} })) === false,
  'importJson rejects JSON missing version');
assert(store.importJson(JSON.stringify({ version: "1.0", pois: {}, basecamp: {} })) === false,
  'importJson rejects JSON missing units');
assert(store.importJson(JSON.stringify({ version: "1.0", units: {}, basecamp: {} })) === false,
  'importJson rejects JSON missing pois');
assert(store.importJson(JSON.stringify({ version: "1.0", units: {}, pois: {} })) === false,
  'importJson rejects JSON missing basecamp');

// 4.3 CRITICAL SCHEMA CHECK: Missing 'meta' property
console.log('\n[Vulnerability Check] Testing importJson with missing "meta" field:');
const payloadMissingMeta = {
  version: "1.0.0",
  units: {
    "A": { id: "A", name: "Unit A", poiIds: [], color: "#38bdf8" }
  },
  pois: {},
  basecamp: { name: "Hotel", lat: 34.24, lng: 108.95 }
};

const importResult = store.importJson(JSON.stringify(payloadMissingMeta));
console.log(`  -> importJson result with missing meta: ${importResult}`);

let metaCrashObserved = false;
let metaCrashMessage = '';
try {
  // Calling setActiveUnit requires currentState.meta.activeUnitId
  store.setActiveUnit('ALL');
} catch (err) {
  metaCrashObserved = true;
  metaCrashMessage = err.message;
}

assert(!metaCrashObserved, 
  'VULNERABILITY: Missing meta field in imported JSON causes fatal crash on state operations',
  `Crashed with: ${metaCrashMessage}`);

// Restore clean state for further tests
store.resetToReferenceData();

// 4.4 Corrupted sub-structures
console.log('\n--- Corrupted Sub-structures ---');
const payloadCorruptedUnits = {
  version: "1.0.0",
  meta: { title: "Corrupted Test" },
  units: "this is a string not an object",
  pois: {},
  basecamp: { name: "Hotel", lat: 34.24, lng: 108.95 }
};
const importUnitsStrResult = store.importJson(JSON.stringify(payloadCorruptedUnits));
console.log(`  -> importJson with units as string accepted: ${importUnitsStrResult}`);

let corruptedUnitsCrash = false;
try {
  store.setActiveUnit('A');
} catch (e) {
  corruptedUnitsCrash = true;
}
assert(!corruptedUnitsCrash,
  'Corrupted units type (string) causes state corruption/crash when imported',
  `units as string accepted by schema validation`);

// 4.5 Reset and Verify Persistence Integrity
store.resetToReferenceData();
const cleanWs = store.getWorkspace();
assert(cleanWs.version === "1.0.0" && cleanWs.meta.title && Object.keys(cleanWs.units).length === 5,
  'resetToReferenceData successfully restores 100% clean factory workspace');

console.log('\n------------------------------------------------------');
console.log(`SUITE 2 RESULTS: Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
console.log('------------------------------------------------------\n');

if (failed > 0) {
  process.exit(1);
}
