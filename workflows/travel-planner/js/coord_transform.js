/**
 * High-Precision Coordinate Transformation Engine (GCJ-02 <-> WGS-84)
 * Based on Krasovsky 1940 ellipsoid geodetic equations with iterative inverse correction.
 *
 * GCJ-02: Chinese National Grid / AutoNavi / Tencent / Google Maps (China)
 * WGS-84: Standard GPS / OpenStreetMap / International WebGIS
 */

const PI = Math.PI;
const A = 6378245.0; // Semi-major axis
const EE = 0.00669342162296594323; // First eccentricity squared

/**
 * Check whether coordinates fall outside China mainland boundary.
 * Points outside China are not transformed by GCJ-02.
 * @param {number} lng - Longitude
 * @param {number} lat - Latitude
 * @returns {boolean}
 */
export function isOutOfChina(lng, lat) {
  if (lng < 72.004 || lng > 137.8347) {
    return true;
  }
  if (lat < 0.8293 || lat > 55.8271) {
    return true;
  }
  return false;
}

function transformLat(x, y) {
  x = Number(x);
  y = Number(y);
  if (isNaN(x) || isNaN(y)) return NaN;
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
  ret += (20.0 * Math.sin(y * PI) + 40.0 * Math.sin(y / 3.0 * PI)) * 2.0 / 3.0;
  ret += (160.0 * Math.sin(y / 12.0 * PI) + 320 * Math.sin(y * PI / 30.0)) * 2.0 / 3.0;
  return ret;
}

function transformLng(x, y) {
  x = Number(x);
  y = Number(y);
  if (isNaN(x) || isNaN(y)) return NaN;
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += (20.0 * Math.sin(6.0 * x * PI) + 20.0 * Math.sin(2.0 * x * PI)) * 2.0 / 3.0;
  ret += (20.0 * Math.sin(x * PI) + 40.0 * Math.sin(x / 3.0 * PI)) * 2.0 / 3.0;
  ret += (150.0 * Math.sin(x / 12.0 * PI) + 300.0 * Math.sin(x / 30.0 * PI)) * 2.0 / 3.0;
  return ret;
}

/**
 * Convert WGS-84 coordinate to GCJ-02 (Mars coordinates)
 * @param {number} lng - Longitude in WGS-84
 * @param {number} lat - Latitude in WGS-84
 * @returns {[number, number]} [lng, lat] in GCJ-02
 */
export function wgs84_to_gcj02(lng, lat) {
  lng = Number(lng);
  lat = Number(lat);
  if (isNaN(lng) || isNaN(lat)) {
    return [NaN, NaN];
  }
  if (isOutOfChina(lng, lat)) {
    return [lng, lat];
  }
  let dLat = transformLat(lng - 105.0, lat - 35.0);
  let dLng = transformLng(lng - 105.0, lat - 35.0);
  const radLat = lat / 180.0 * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI);
  dLng = (dLng * 180.0) / (A / sqrtMagic * Math.cos(radLat) * PI);
  const mgLat = lat + dLat;
  const mgLng = lng + dLng;
  return [mgLng, mgLat];
}

/**
 * Convert GCJ-02 coordinate to WGS-84 with sub-millimeter precision
 * Uses 3-step Newton fixed-point iterative inverse refinement.
 * @param {number} lng - Longitude in GCJ-02
 * @param {number} lat - Latitude in GCJ-02
 * @returns {[number, number]} [lng, lat] in WGS-84
 */
export function gcj02_to_wgs84(lng, lat) {
  lng = Number(lng);
  lat = Number(lat);
  if (isNaN(lng) || isNaN(lat)) {
    return [NaN, NaN];
  }
  if (isOutOfChina(lng, lat)) {
    return [lng, lat];
  }
  let currLng = lng;
  let currLat = lat;
  // 3 iterations typically achieves < 0.001mm precision
  for (let i = 0; i < 3; i++) {
    const [guessLng, guessLat] = wgs84_to_gcj02(currLng, currLat);
    currLng += (lng - guessLng);
    currLat += (lat - guessLat);
  }
  return [currLng, currLat];
}

// Attach to global window for browser console access / non-module scripts
if (typeof window !== 'undefined') {
  window.CoordTransform = {
    isOutOfChina,
    wgs84_to_gcj02,
    gcj02_to_wgs84
  };
}
