/**
 * Automated Unit Test Suite for Milestone 1
 * Tests Coordinate Transformation Engine, Reactive Store, and Schema Compliance
 */

import { isOutOfChina, wgs84_to_gcj02, gcj02_to_wgs84 } from '../js/coord_transform.js';
import {
  getWorkspace,
  getActiveUnit,
  setActiveUnit,
  setActiveTileLayer,
  addPoi,
  updatePoi,
  deletePoi,
  reorderPois,
  addUnit,
  exportJson,
  importJson,
  resetToReferenceData,
  subscribe,
  REFERENCE_WORKSPACE
} from '../js/store.js';

export function runTests() {
  const results = [];
  let passedCount = 0;
  let failedCount = 0;

  function assert(condition, message) {
    if (condition) {
      results.push({ pass: true, message });
      passedCount++;
    } else {
      results.push({ pass: false, message: `FAILED: ${message}` });
      failedCount++;
      console.error(`Assertion Failed: ${message}`);
    }
  }

  console.log('[Test Suite] Running Milestone 1 Verification Tests...');

  // ==========================================
  // 1. Coordinate Transform Tests
  // ==========================================
  console.log('[Test Suite] 1. Coordinate Transformation Tests');

  // Test 1.1: Out of China coordinates
  assert(isOutOfChina(0, 0) === true, 'Coordinates [0, 0] should be out of China');
  assert(isOutOfChina(108.9565, 34.2442) === false, 'Xi\'an coordinates [108.9565, 34.2442] should be inside China');

  const outCoords = [10.0, 50.0];
  const [outGcjLng, outGcjLat] = wgs84_to_gcj02(outCoords[0], outCoords[1]);
  assert(outGcjLng === outCoords[0] && outGcjLat === outCoords[1], 'Out of China coordinates should not shift');

  // Test 1.2: Xi'an Bell Tower WGS-84 -> GCJ-02 forward transform
  const xianWgs = [108.9423, 34.2610];
  const [xianGcjLng, xianGcjLat] = wgs84_to_gcj02(xianWgs[0], xianWgs[1]);
  assert(Math.abs(xianGcjLng - xianWgs[0]) > 0.002, 'GCJ-02 longitude must have noticeable shift from WGS-84 (~300-500m)');
  assert(Math.abs(xianGcjLat - xianWgs[1]) > 0.001, 'GCJ-02 latitude must have noticeable shift from WGS-84');

  // Test 1.3: Roundtrip accuracy (WGS -> GCJ -> WGS)
  const [roundtripWgsLng, roundtripWgsLat] = gcj02_to_wgs84(xianGcjLng, xianGcjLat);
  const lngDiff = Math.abs(roundtripWgsLng - xianWgs[0]);
  const latDiff = Math.abs(roundtripWgsLat - xianWgs[1]);
  assert(lngDiff < 1e-6, `Roundtrip longitude error must be < 1e-6 degrees (Actual: ${lngDiff})`);
  assert(latDiff < 1e-6, `Roundtrip latitude error must be < 1e-6 degrees (Actual: ${latDiff})`);

  // Test 1.4: String input coercion resilience
  const [strGcjLng, strGcjLat] = wgs84_to_gcj02("108.9423", "34.2610");
  assert(!isNaN(strGcjLng) && typeof strGcjLng === 'number', 'String longitude coerced to valid number');
  assert(!isNaN(strGcjLat) && typeof strGcjLat === 'number', 'String latitude coerced to valid number');

  // ==========================================
  // 2. Store & Dataset Verification
  // ==========================================
  console.log('[Test Suite] 2. Store & Dataset Verification');

  // Reset to known reference state first
  resetToReferenceData();
  const ws = getWorkspace();

  // Test 2.1: Workspace Schema completeness
  assert(ws.version === '1.0.0', 'Workspace version must be 1.0.0');
  assert(ws.basecamp && ws.basecamp.id === 'hotel', 'Basecamp must exist with id "hotel"');
  assert(ws.basecamp.lat === 34.2442 && ws.basecamp.lng === 108.9565, 'Basecamp coordinates match reference prototype');

  // Test 2.2: Units completeness
  const unitKeys = Object.keys(ws.units);
  assert(unitKeys.includes('A'), 'Must contain Unit A (兵马俑)');
  assert(unitKeys.includes('B'), 'Must contain Unit B (陕历博/大雁塔)');
  assert(unitKeys.includes('C'), 'Must contain Unit C (城西贯通)');
  assert(unitKeys.includes('D'), 'Must contain Unit D (兴庆宫)');
  assert(unitKeys.includes('E'), 'Must contain Unit E (书院门)');

  // Test 2.3: POI completeness and linking
  assert(Object.keys(ws.pois).length >= 12, 'Must contain all 12 reference POIs');
  assert(ws.pois['bingmayong'] !== undefined, 'Must contain bingmayong POI');
  assert(ws.pois['sx_museum'] !== undefined, 'Must contain sx_museum POI');
  assert(ws.pois['guangren'] !== undefined, 'Must contain guangren POI');

  // Test 2.4: Active unit retrieval
  setActiveUnit('ALL');
  const allUnit = getActiveUnit();
  assert(allUnit && allUnit.id === 'ALL', 'getActiveUnit() returns ALL representation when activeUnitId is ALL');

  setActiveUnit('A');
  const unitA = getActiveUnit();
  assert(unitA && unitA.id === 'A', 'getActiveUnit() returns Unit A representation');
  assert(unitA.poiIds.includes('bingmayong'), 'Unit A contains bingmayong POI');

  // ==========================================
  // 3. State Mutations & Local Persistence
  // ==========================================
  console.log('[Test Suite] 3. State Mutations & Local Persistence');

  // Test 3.1: Subscription notification
  let subscriptionFired = false;
  const unsubscribe = subscribe((state) => {
    subscriptionFired = true;
  });

  // Test 3.2: Add POI
  const newPoiId = addPoi('A', {
    name: '测试临时点位',
    lat: 34.3850,
    lng: 109.2790,
    ticket: '门票测试',
    reservation: '无需预约'
  });
  assert(subscriptionFired === true, 'Subscription callback must fire on addPoi');
  const wsAfterAdd = getWorkspace();
  assert(wsAfterAdd.pois[newPoiId] !== undefined, 'New POI must be present in pois map');
  assert(wsAfterAdd.units['A'].poiIds.includes(newPoiId), 'Unit A poiIds must include new POI');

  // Test 3.3: Update POI
  subscriptionFired = false;
  updatePoi(newPoiId, { ticket: '已更新门票价格50元' });
  assert(subscriptionFired === true, 'Subscription callback must fire on updatePoi');
  assert(getWorkspace().pois[newPoiId].ticket === '已更新门票价格50元', 'POI attribute must be updated');

  // Test 3.4: Reorder POIs
  const currentPoiIds = [...getWorkspace().units['A'].poiIds];
  const reversedIds = [...currentPoiIds].reverse();
  reorderPois('A', reversedIds);
  assert(getWorkspace().units['A'].poiIds[0] === reversedIds[0], 'POIs must be reordered');
  assert(getWorkspace().pois[reversedIds[0]].orderIndex === 1, 'First POI must have orderIndex 1');

  // Test 3.5: Delete POI
  deletePoi('A', newPoiId);
  const wsAfterDelete = getWorkspace();
  assert(wsAfterDelete.pois[newPoiId] === undefined, 'Deleted POI must not exist in pois map');
  assert(!wsAfterDelete.units['A'].poiIds.includes(newPoiId), 'Deleted POI must be removed from unit poiIds');

  // Test 3.6: Add Unit
  const customUnitId = addUnit({
    name: '自定义测试单元',
    badge: '🚩 单元 测试'
  });
  assert(getWorkspace().units[customUnitId] !== undefined, 'New unit must be added to units map');

  // Test 3.7: JSON Export and Import roundtrip
  const exported = exportJson();
  assert(typeof exported === 'string' && exported.length > 500, 'exportJson() must produce valid formatted JSON');

  // Mutate state then import
  setActiveUnit('E');
  assert(getWorkspace().meta.activeUnitId === 'E', 'Active unit changed to E');

  const importSuccess = importJson(exported);
  assert(importSuccess === true, 'importJson() must succeed with valid workspace JSON');

  // Test 3.8: Reset to factory reference
  resetToReferenceData();
  const resetWs = getWorkspace();
  assert(resetWs.units[customUnitId] === undefined, 'Reset must wipe custom unit');
  assert(Object.keys(resetWs.units).length === 5, 'Reset must restore exactly the 5 reference units (E, A, B, C, D)');

  unsubscribe();

  // Output summary
  console.log(`[Test Suite] Completed: ${passedCount} passed, ${failedCount} failed.`);
  return {
    total: passedCount + failedCount,
    passed: passedCount,
    failed: failedCount,
    results
  };
}
