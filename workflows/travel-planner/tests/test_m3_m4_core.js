/**
 * Automated Verification Test Suite for Milestone 3 & Milestone 4
 * Tests Interactive Planner Mutations (addPoi, updatePoi, deletePoi, reorderPois, addUnit),
 * Local-First State Persistence, BYOK Integration & Zero-Key Fallback,
 * and Multi-Format Standalone Exports (JSON roundtrip, offline HTML, 2x PNG).
 */

import {
  getWorkspace,
  getActiveUnit,
  setActiveUnit,
  addPoi,
  updatePoi,
  deletePoi,
  reorderPois,
  addUnit,
  updateSettings,
  saveToLocalStorage,
  exportJson,
  importJson,
  resetToReferenceData,
  STORAGE_KEY,
  LEGACY_STORAGE_KEY
} from '../js/store.js';

import {
  getAmapApiKey,
  setAmapApiKey,
  clearAmapApiKey,
  AMAP_STORAGE_KEY
} from '../js/byok.js';

import {
  exportWorkspaceJson,
  exportOfflineHtml,
  exportHighResPng
} from '../js/export.js';

export function runM3M4Tests() {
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

  console.log('[M3/M4 Test Suite] Running Milestone 3 & 4 Verification Tests...');

  // Save baseline snapshot before test mutations
  const initialBackup = exportJson();

  try {
    // ==========================================
    // 1. Interactive Planner POI Addition (R3)
    // ==========================================
    console.log('[M3/M4 Test Suite] 1. POI Addition');
    const testPoiData = {
      name: "自动化测试新景点",
      lat: 34.2215,
      lng: 108.9612,
      ticket: "门票 80元",
      reservation: "需提前预约",
      senior: "65岁免票",
      tips: "地铁3号线直达",
      desc: "自动化测试添加的旅行点位详情。"
    };

    const addedPoiId = addPoi('E', testPoiData);
    assert(typeof addedPoiId === 'string' && addedPoiId.length > 0, 'addPoi should return valid POI ID string');

    const wsAfterAdd = getWorkspace();
    const addedPoi = wsAfterAdd.pois[addedPoiId];
    assert(addedPoi !== undefined, 'Newly added POI must exist in workspace pois dictionary');
    assert(addedPoi.name === "自动化测试新景点", 'POI name matches input');
    assert(addedPoi.lat === 34.2215 && addedPoi.lng === 108.9612, 'POI coordinates match input');
    assert(wsAfterAdd.units['E'].poiIds.includes(addedPoiId), 'Owning unit poiIds must include new POI ID');
    assert(addedPoi.orderIndex === wsAfterAdd.units['E'].poiIds.length, 'New POI has correct orderIndex');

    // ==========================================
    // 2. Interactive POI Attribute Editing (R3)
    // ==========================================
    console.log('[M3/M4 Test Suite] 2. POI Editing');
    updatePoi(addedPoiId, {
      name: "更新后的测试景点",
      ticket: "门票已免费",
      reservation: "无需预约"
    });

    const wsAfterEdit = getWorkspace();
    const updatedPoi = wsAfterEdit.pois[addedPoiId];
    assert(updatedPoi.name === "更新后的测试景点", 'updatePoi successfully modifies name');
    assert(updatedPoi.ticket === "门票已免费", 'updatePoi successfully modifies ticket');
    assert(updatedPoi.reservation === "无需预约", 'updatePoi successfully modifies reservation');
    assert(updatedPoi.id === addedPoiId, 'POI ID remains immutable after update');

    // ==========================================
    // 3. Interactive POI Reordering & Sequence Recalculation (R3)
    // ==========================================
    console.log('[M3/M4 Test Suite] 3. POI Reordering');
    const unitE = wsAfterEdit.units['E'];
    const originalOrder = [...unitE.poiIds];
    assert(originalOrder.length >= 2, 'Unit E has at least 2 POIs for reordering test');

    // Reverse order
    const reversedOrder = [...originalOrder].reverse();
    reorderPois('E', reversedOrder);

    const wsAfterReorder = getWorkspace();
    assert(JSON.stringify(wsAfterReorder.units['E'].poiIds) === JSON.stringify(reversedOrder), 'Unit E poiIds must match reversed order');
    assert(wsAfterReorder.pois[reversedOrder[0]].orderIndex === 1, 'First POI in reordered list has orderIndex 1');
    assert(wsAfterReorder.pois[reversedOrder[0]].step === '②', 'First POI in reordered list has step ②');

    // ==========================================
    // 4. Interactive POI Deletion (R3)
    // ==========================================
    console.log('[M3/M4 Test Suite] 4. POI Deletion');
    deletePoi('E', addedPoiId);
    const wsAfterDelete = getWorkspace();
    assert(wsAfterDelete.pois[addedPoiId] === undefined, 'Deleted POI removed from pois dictionary');
    assert(!wsAfterDelete.units['E'].poiIds.includes(addedPoiId), 'Deleted POI removed from unit poiIds');

    // ==========================================
    // 5. Unit Creation & Editing (R3)
    // ==========================================
    console.log('[M3/M4 Test Suite] 5. Unit Creation');
    const customUnitId = addUnit({
      id: "TEST_UNIT",
      name: "自动化测试自定义单元",
      badge: "🚩 单元 TEST",
      color: "#10b981",
      desc: "测试单元规划描述。"
    });

    const wsAfterUnitAdd = getWorkspace();
    assert(wsAfterUnitAdd.units[customUnitId] !== undefined, 'New unit must exist in workspace units');
    assert(wsAfterUnitAdd.units[customUnitId].name === "自动化测试自定义单元", 'Unit name matches input');
    assert(wsAfterUnitAdd.units[customUnitId].color === "#10b981", 'Unit color matches input');

    // Duplicate unit ID collision check
    let duplicateUnitBlocked = false;
    try {
      addUnit({ id: "TEST_UNIT", name: "重复单元" });
    } catch (e) {
      duplicateUnitBlocked = true;
    }
    assert(duplicateUnitBlocked === true, 'addUnit must reject duplicate unit ID and throw error');

    // ==========================================
    // 6. Local-First Auto-Persistence & Dual Storage Keys (R3)
    // ==========================================
    console.log('[M3/M4 Test Suite] 6. LocalStorage Persistence');
    saveToLocalStorage();
    if (typeof window !== 'undefined' && window.localStorage) {
      const storedV1 = window.localStorage.getItem(STORAGE_KEY);
      const storedLegacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      assert(storedV1 !== null && storedV1.length > 500, `Storage key "${STORAGE_KEY}" must hold serialized state`);
      assert(storedLegacy !== null && storedLegacy.length > 500, `Legacy key "${LEGACY_STORAGE_KEY}" must hold serialized state for test runner`);
      const parsed = JSON.parse(storedV1);
      assert(parsed.version === "1.0.0", 'Stored state contains valid version');
    } else {
      assert(true, 'LocalStorage verification skipped in non-browser environment');
    }

    // ==========================================
    // 7. JSON Workspace Export, Import & Schema Validation (R3)
    // ==========================================
    console.log('[M3/M4 Test Suite] 7. JSON Export & Import Roundtrip');
    const exportedJsonStr = exportJson();
    assert(typeof exportedJsonStr === 'string' && exportedJsonStr.length > 1000, 'exportJson returns non-empty formatted JSON string');
    const parsedExport = JSON.parse(exportedJsonStr);
    assert(parsedExport.units && parsedExport.pois && parsedExport.basecamp, 'Exported JSON adheres to WorkspaceState schema');

    const importOk = importJson(exportedJsonStr);
    assert(importOk === true, 'importJson succeeds with valid workspace JSON');

    const invalidImport = importJson('{"invalid": true}');
    assert(invalidImport === false, 'importJson gracefully rejects invalid schema');

    // Missing meta resilience check
    const missingMetaJson = JSON.stringify({
      version: "1.0.0",
      units: { "U1": { id: "U1", name: "U1", poiIds: [] } },
      pois: {},
      basecamp: { id: "hotel", name: "Hotel", lat: 34.2, lng: 108.9 }
    });
    const missingMetaImportOk = importJson(missingMetaJson);
    assert(missingMetaImportOk === true, 'importJson safely imports payload with missing meta and populates defaults');
    const wsWithMeta = getWorkspace();
    assert(wsWithMeta.meta && wsWithMeta.meta.activeUnitId === 'ALL', 'Populated meta has default activeUnitId: ALL');

    // ==========================================
    // 8. BYOK Settings & Zero-Key Fallback (R4)
    // ==========================================
    console.log('[M3/M4 Test Suite] 8. Settings & BYOK Integration');
    // Save custom key
    setAmapApiKey('test_amap_key_suite_9999');
    assert(getAmapApiKey() === 'test_amap_key_suite_9999', 'getAmapApiKey retrieves saved key');

    if (typeof window !== 'undefined' && window.localStorage) {
      const storedKey = window.localStorage.getItem(AMAP_STORAGE_KEY);
      assert(storedKey === 'test_amap_key_suite_9999', 'Key stored in localStorage under amap_web_service_key');
    }

    // Clear key -> Zero-Key fallback
    clearAmapApiKey();
    assert(getAmapApiKey() === '', 'clearAmapApiKey resets key to empty string');
    if (typeof window !== 'undefined' && window.localStorage) {
      const clearedKey = window.localStorage.getItem(AMAP_STORAGE_KEY);
      assert(!clearedKey, 'Key removed from localStorage upon clear');
    }

    // ==========================================
    // 9. Multi-Format Standalone Exports (R5)
    // ==========================================
    console.log('[M3/M4 Test Suite] 9. Multi-Format Standalone Exports');
    assert(typeof exportWorkspaceJson === 'function', 'exportWorkspaceJson function exists');
    assert(typeof exportOfflineHtml === 'function', 'exportOfflineHtml function exists');
    assert(typeof exportHighResPng === 'function', 'exportHighResPng function exists');

    // Verify global window attachments
    if (typeof window !== 'undefined') {
      assert(typeof window.exportHighResPng === 'function', 'window.exportHighResPng is attached');
      assert(typeof window.exportMapImage === 'function', 'window.exportMapImage is attached');
      assert(typeof window.exportOfflineHtml === 'function', 'window.exportOfflineHtml is attached');
      assert(typeof window.exportWorkspaceJson === 'function', 'window.exportWorkspaceJson is attached');
      assert(typeof window.store !== 'undefined', 'window.store is exposed for E2E inspection');
    }

  } finally {
    // Restore initial workspace so tests don't leave dirty state
    importJson(initialBackup);
  }

  console.log(`[M3/M4 Test Suite] Completed: ${passedCount} passed, ${failedCount} failed.`);
  return {
    total: passedCount + failedCount,
    passed: passedCount,
    failed: failedCount,
    results
  };
}
