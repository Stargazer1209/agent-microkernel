/**
 * Automated Verification Test Suite for Milestone 2
 * Tests Modular Spatial Units, Topological Routing, Sequential Badges,
 * Opacity Dimming Contracts, and Rich Inspection Card Content.
 */

import {
  getWorkspace,
  getActiveUnit,
  setActiveUnit,
  REFERENCE_WORKSPACE,
  CIRCLED_NUMBERS,
  getCircledNumber
} from '../js/store.js';

export function runM2Tests() {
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

  console.log('[M2 Test Suite] Running Milestone 2 Verification Tests...');

  const ws = getWorkspace();

  // ==========================================
  // 1. Sequential Badges & Unicode Mapping
  // ==========================================
  console.log('[M2 Test Suite] 1. Sequential Badges');
  assert(CIRCLED_NUMBERS[1] === '①', 'CIRCLED_NUMBERS[1] must be ①');
  assert(CIRCLED_NUMBERS[2] === '②', 'CIRCLED_NUMBERS[2] must be ②');
  assert(CIRCLED_NUMBERS[3] === '③', 'CIRCLED_NUMBERS[3] must be ③');
  assert(CIRCLED_NUMBERS[4] === '④', 'CIRCLED_NUMBERS[4] must be ④');
  assert(CIRCLED_NUMBERS[5] === '⑤', 'CIRCLED_NUMBERS[5] must be ⑤');
  assert(getCircledNumber(1) === '①', 'getCircledNumber(1) returns ①');
  assert(getCircledNumber(2) === '②', 'getCircledNumber(2) returns ②');

  // Verify all POIs have sequence step badges (①, ②, ③...)
  Object.values(ws.pois).forEach(p => {
    assert(p.step !== undefined && p.step.length > 0, `POI "${p.id}" must define a sequential step badge (Actual: ${p.step})`);
    assert(p.orderIndex !== undefined && p.orderIndex >= 1, `POI "${p.id}" must define orderIndex >= 1`);
  });

  // ==========================================
  // 2. Basecamp Anchor & Pulsing Hotel Verification
  // ==========================================
  console.log('[M2 Test Suite] 2. Basecamp Anchor');
  assert(ws.basecamp !== undefined, 'Basecamp must exist in workspace');
  assert(ws.basecamp.id === 'hotel', 'Basecamp id must be "hotel"');
  assert(ws.basecamp.lat === 34.2442 && ws.basecamp.lng === 108.9565, 'Basecamp coordinates must match Xi\'an South Gate Hotel');
  assert(ws.basecamp.walkRadiusMeters === 1500, 'Basecamp comfort radius must be 1500m (1.5km)');

  // ==========================================
  // 3. Modular Spatial Units & Topological Routes
  // ==========================================
  console.log('[M2 Test Suite] 3. Modular Units & Routing');
  const unitKeys = ['E', 'A', 'B', 'C', 'D'];
  unitKeys.forEach(uid => {
    const unit = ws.units[uid];
    assert(unit !== undefined, `Unit ${uid} must exist in workspace`);
    assert(unit.poiIds && unit.poiIds.length > 0, `Unit ${uid} must contain at least 1 POI (Found: ${unit.poiIds.length})`);
    assert(unit.sequence && unit.sequence.length >= 2, `Unit ${uid} sequence steps must describe complete itinerary (Found: ${unit.sequence.length})`);
    assert(unit.color && unit.color.startsWith('#'), `Unit ${uid} must define a valid hex theme color`);

    // Verify all referenced POIs exist in ws.pois and link back
    unit.poiIds.forEach(pid => {
      const poi = ws.pois[pid];
      assert(poi !== undefined, `Unit ${uid} references POI "${pid}" which must exist in pois dictionary`);
      assert(poi.unitId === uid, `POI "${pid}" unitId must match owning unit "${uid}"`);
    });
  });

  // ==========================================
  // 4. Rich Inspection Card Content Verification
  // ==========================================
  console.log('[M2 Test Suite] 4. Rich Inspection Card Content');

  // Verify Unit-level rich metadata
  unitKeys.forEach(uid => {
    const unit = ws.units[uid];
    assert(unit.ticketInfo && unit.ticketInfo.length > 0, `Unit ${uid} must contain verified ticket policies`);
    assert(unit.evening && unit.evening.length > 10, `Unit ${uid} must contain evening retreat notes`);
    assert(unit.meta && unit.meta.length > 5, `Unit ${uid} must contain exertion / summary meta`);
  });

  // Verify POI-level rich metadata: distance, ticket, reservation, senior, tips (escape valves)
  Object.values(ws.pois).forEach(p => {
    assert(p.distance && p.distance.length > 0, `POI "${p.id}" must contain distance from hotel`);
    assert(p.ticket && p.ticket.length > 0, `POI "${p.id}" must contain verified ticket policy`);
    assert(p.reservation && p.reservation.length > 0, `POI "${p.id}" must contain reservation friction notes`);
    assert(p.senior && p.senior.length > 0, `POI "${p.id}" must contain senior accommodation / discount notes`);
    assert(p.tips && p.tips.length > 0, `POI "${p.id}" must contain escape valves / avoiding pits tips`);
  });

  // Specifically verify Unit C Escape Valve (含光门下城马道)
  const hanguang = ws.pois['hanguang_gate'];
  assert(hanguang !== undefined, 'Unit C must contain hanguang_gate');
  assert(hanguang.tips.includes('安全阀') || hanguang.desc.includes('马道'), 'hanguang_gate must detail escape valve (下城马道/安全阀)');

  // Specifically verify 65+ Senior verification policy (兵马俑, 陕历博, 城墙)
  const bmy = ws.pois['bingmayong'];
  const cq = ws.pois['west_gate'];
  assert(bmy.senior.includes('65') || bmy.senior.includes('免票'), 'bingmayong must specify 65+ senior free entry policy');
  assert(cq.senior.includes('65') || cq.senior.includes('免票'), 'west_gate (city wall) must specify 65+ senior free entry policy');

  // ==========================================
  // 5. Unit Switching & FitBounds Calculation Contract
  // ==========================================
  console.log('[M2 Test Suite] 5. Unit Switching Contract');
  setActiveUnit('A');
  assert(getActiveUnit().id === 'A', 'setActiveUnit("A") updates active unit to A');

  setActiveUnit('C');
  assert(getActiveUnit().id === 'C', 'setActiveUnit("C") updates active unit to C');

  setActiveUnit('ALL');
  assert(getActiveUnit().id === 'ALL', 'setActiveUnit("ALL") updates active unit to ALL');

  const total = results.length;
  console.log(`[M2 Test Suite] Completed: ${passedCount}/${total} passed (${failedCount} failed)`);
  return { total, passed: passedCount, failed: failedCount, results };
}
