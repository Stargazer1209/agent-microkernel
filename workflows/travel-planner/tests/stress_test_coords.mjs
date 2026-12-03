/**
 * Stress & Edge Case Test Suite 1: Coordinate Transformations
 * Tests boundary conditions, extreme values, roundtrip accuracy, and China vs non-China.
 */

import * as ct from '../js/coord_transform.js';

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
console.log('🧪 SUITE 1: COORDINATE TRANSFORM STRESS & EDGE CASES');
console.log('======================================================\n');

// -----------------------------------------------------------
// 1. Boundary Conditions of isOutOfChina
// Defined bounding box: lng: [72.004, 137.8347], lat: [0.8293, 55.8271]
// -----------------------------------------------------------
console.log('--- 1. Boundary Tests (isOutOfChina) ---');

// Exact boundaries (inclusive boundary check: < 72.004 means 72.004 is NOT out of China)
assert(ct.isOutOfChina(72.004, 34.0) === false, 'Exact min longitude (72.004) is inside China');
assert(ct.isOutOfChina(137.8347, 34.0) === false, 'Exact max longitude (137.8347) is inside China');
assert(ct.isOutOfChina(100.0, 0.8293) === false, 'Exact min latitude (0.8293) is inside China');
assert(ct.isOutOfChina(100.0, 55.8271) === false, 'Exact max latitude (55.8271) is inside China');

// Epsilon outside
assert(ct.isOutOfChina(72.004 - 1e-6, 34.0) === true, 'Epsilon below min lng (72.003999) is out of China');
assert(ct.isOutOfChina(137.8347 + 1e-6, 34.0) === true, 'Epsilon above max lng (137.834701) is out of China');
assert(ct.isOutOfChina(100.0, 0.8293 - 1e-6) === true, 'Epsilon below min lat (0.829299) is out of China');
assert(ct.isOutOfChina(100.0, 55.8271 + 1e-6) === true, 'Epsilon above max lat (55.827101) is out of China');

// -----------------------------------------------------------
// 2. Extreme Coordinates & Boundary Anomalies
// -----------------------------------------------------------
console.log('\n--- 2. Extreme Coordinates & Poles ---');

// North & South Poles
assert(ct.isOutOfChina(0, 90) === true, 'North pole (0, 90) is out of China');
assert(ct.isOutOfChina(0, -90) === true, 'South pole (0, -90) is out of China');

const [npLng, npLat] = ct.wgs84_to_gcj02(0, 90);
assert(npLng === 0 && npLat === 90, 'North pole WGS-84 coordinate is returned untouched');

const [spLng, spLat] = ct.wgs84_to_gcj02(0, -90);
assert(spLng === 0 && spLat === -90, 'South pole WGS-84 coordinate is returned untouched');

// Antimeridian / Date line
assert(ct.isOutOfChina(180, 0) === true, 'Date line +180 is out of China');
assert(ct.isOutOfChina(-180, 0) === true, 'Date line -180 is out of China');

// Null Island (0, 0)
assert(ct.isOutOfChina(0, 0) === true, 'Null Island (0, 0) is out of China');
const [niLng, niLat] = ct.wgs84_to_gcj02(0, 0);
assert(niLng === 0 && niLat === 0, 'Null Island coordinate is returned untouched');

// Beyond normal lat/lng ranges
assert(ct.isOutOfChina(999, 999) === true, 'Out-of-range coordinates (999, 999) are out of China');
assert(ct.isOutOfChina(-500, -200) === true, 'Negative out-of-range coordinates (-500, -200) are out of China');

// -----------------------------------------------------------
// 3. String / Non-Numeric Type Coercion Resilience
// -----------------------------------------------------------
console.log('\n--- 3. Type Coercion & Invalid Input Stress ---');

// Numeric string inputs (commonly received from HTML form inputs or JSON)
const [strLng, strLat] = ct.wgs84_to_gcj02("108.9565", "34.2442");
assert(!isNaN(strLng) && !isNaN(strLat), 'String coordinates are parsed or converted without NaN');

// NaN / Null / Undefined inputs
assert(ct.isOutOfChina(NaN, 34.0) === false, 'EDGE CASE: isOutOfChina(NaN) comparison behavior', 'NaN < min or NaN > max evaluates to false, so isOutOfChina(NaN) returns false!');
const [nanLng, nanLat] = ct.wgs84_to_gcj02(NaN, NaN);
assert(isNaN(nanLng) && isNaN(nanLat), 'wgs84_to_gcj02(NaN, NaN) returns [NaN, NaN] without crashing');

// -----------------------------------------------------------
// 4. China vs Non-China Coordinates Transformation
// -----------------------------------------------------------
console.log('\n--- 4. China vs Non-China Transformations ---');

// Non-China International Major Cities: must NOT be shifted!
const internationalCities = [
  { name: 'Tokyo', lng: 139.6917, lat: 35.6895 },
  { name: 'London', lng: -0.1278, lat: 51.5074 },
  { name: 'New York', lng: -74.0060, lat: 40.7128 },
  { name: 'Paris', lng: 2.3522, lat: 48.8566 },
  { name: 'Sydney', lng: 151.2093, lat: -33.8688 }
];

for (const city of internationalCities) {
  assert(ct.isOutOfChina(city.lng, city.lat) === true, `${city.name} (${city.lng}, ${city.lat}) is correctly recognized as out of China`);
  const [gcLng, gcLat] = ct.wgs84_to_gcj02(city.lng, city.lat);
  assert(gcLng === city.lng && gcLat === city.lat, `${city.name} wgs84_to_gcj02 returns unmodified coordinate`);
  const [wgsLng, wgsLat] = ct.gcj02_to_wgs84(city.lng, city.lat);
  assert(wgsLng === city.lng && wgsLat === city.lat, `${city.name} gcj02_to_wgs84 returns unmodified coordinate`);
}

// Bounding-Box False Positive Check (Neighboring countries inside China bounding box)
// Notice: Any rectangular bounding box encompassing China (72.004 - 137.8347 E, 0.8293 - 55.8271 N)
// includes parts of neighboring sovereign territories:
const neighborCitiesInBBox = [
  { name: 'Seoul (South Korea)', lng: 126.9780, lat: 37.5665 },
  { name: 'Ulaanbaatar (Mongolia)', lng: 106.9057, lat: 47.8864 },
  { name: 'Hanoi (Vietnam)', lng: 105.8342, lat: 21.0278 }
];

console.log('\n[Observation] Checking Bounding Box leakage on neighboring countries:');
for (const city of neighborCitiesInBBox) {
  const isOut = ct.isOutOfChina(city.lng, city.lat);
  console.log(`  -> ${city.name} [${city.lng}, ${city.lat}]: isOutOfChina = ${isOut} (Bounding box artifact: treated as ${isOut ? 'Outside' : 'Inside'} China)`);
}

// -----------------------------------------------------------
// 5. High-Precision Roundtrip Verification Across Chinese Cities
// -----------------------------------------------------------
console.log('\n--- 5. High-Precision Roundtrip Accuracy Across China ---');

const chinaTestPoints = [
  { name: "Xi'an Basecamp", lng: 108.9565, lat: 34.2442 },
  { name: "Beijing Tiananmen", lng: 116.4074, lat: 39.9042 },
  { name: "Shanghai The Bund", lng: 121.4737, lat: 31.2304 },
  { name: "Guangzhou Canton Tower", lng: 113.2644, lat: 23.1291 },
  { name: "Chengdu Chunxi Road", lng: 104.0668, lat: 30.5728 },
  { name: "Harbin Saint Sophia", lng: 126.6424, lat: 45.7569 },
  { name: "Sanya Yalong Bay", lng: 109.5119, lat: 18.2528 },
  { name: "Kashgar Old Town", lng: 75.9897, lat: 39.4677 },
  { name: "Lhasa Potala Palace", lng: 91.1172, lat: 29.6555 }
];

// Helper: Haversine distance in meters
function haversineDistance(lng1, lat1, lng2, lat2) {
  const R = 6371000; // Earth radius in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

for (const pt of chinaTestPoints) {
  assert(ct.isOutOfChina(pt.lng, pt.lat) === false, `${pt.name} is recognized as inside China`);
  
  // WGS-84 -> GCJ-02
  const [gcjLng, gcjLat] = ct.wgs84_to_gcj02(pt.lng, pt.lat);
  const offsetMeters = haversineDistance(pt.lng, pt.lat, gcjLng, gcjLat);
  
  // Mars coordinate shift in China is typically between 100m and 700m
  assert(offsetMeters >= 50 && offsetMeters <= 1000, 
    `${pt.name} Mars coordinate offset is realistic (~${offsetMeters.toFixed(1)}m)`);
  
  // Roundtrip: GCJ-02 -> WGS-84
  const [roundtripLng, roundtripLat] = ct.gcj02_to_wgs84(gcjLng, gcjLat);
  const roundtripErrorMeters = haversineDistance(pt.lng, pt.lat, roundtripLng, roundtripLat);
  
  // The Newton iteration promises sub-millimeter precision (< 0.001m)
  assert(roundtripErrorMeters < 0.005, 
    `${pt.name} roundtrip error is < 5mm (actual error: ${(roundtripErrorMeters * 1000).toFixed(4)} mm)`);
}

console.log('\n------------------------------------------------------');
console.log(`SUITE 1 RESULTS: Total: ${passed + failed} | Passed: ${passed} | Failed: ${failed}`);
console.log('------------------------------------------------------\n');

if (failed > 0) {
  process.exit(1);
}
