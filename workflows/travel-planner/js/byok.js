/**
 * BYOK (Bring Your Own Key) & Gaode Web Service Integration Engine (Milestone 4)
 * Manages user-provided Gaode Web Service API key, geocoding address queries,
 * and live road route calculations (walking/driving) with zero-key graceful fallback.
 */

import { updateSettings, getWorkspace } from './store.js';

export const AMAP_STORAGE_KEY = 'amap_web_service_key';

/**
 * Retrieve active Gaode Web Service API key
 * Checks localStorage first, then store settings
 * @returns {string}
 */
export function getAmapApiKey() {
  if (typeof window !== 'undefined' && window.localStorage) {
    const local = window.localStorage.getItem(AMAP_STORAGE_KEY);
    if (local && local.trim().length > 0) {
      return local.trim();
    }
  }
  const ws = getWorkspace();
  return (ws?.settings?.amapApiKey || '').trim();
}

/**
 * Save user-provided Gaode Web Service API key
 * @param {string} key
 */
export function setAmapApiKey(key) {
  const cleanKey = (key || '').trim();
  if (typeof window !== 'undefined' && window.localStorage) {
    if (cleanKey) {
      window.localStorage.setItem(AMAP_STORAGE_KEY, cleanKey);
    } else {
      window.localStorage.removeItem(AMAP_STORAGE_KEY);
    }
  }
  updateSettings({ amapApiKey: cleanKey });
  console.log('[BYOK] Gaode Web Service API Key updated');
}

/**
 * Clear Gaode API key from localStorage and store
 */
export function clearAmapApiKey() {
  setAmapApiKey('');
}

/**
 * Query Gaode Geocoding API to resolve address into [lat, lng] coordinates
 * AutoNavi returns location string as "lng,lat"
 * @param {string} address
 * @returns {Promise<{ lat: number, lng: number, formattedAddress: string }>}
 */
export async function geocodeAddress(address) {
  const key = getAmapApiKey();
  if (!key) {
    throw new Error('未配置高德 Web 服务 API Key。请在设置中输入 Key 或直接在地图上点击取点。');
  }

  const cleanAddr = (address || '').trim();
  if (!cleanAddr) {
    throw new Error('请输入待解析的地点或地址名称');
  }

  const url = `https://restapi.amap.com/v3/geocode/geo?key=${encodeURIComponent(key)}&address=${encodeURIComponent(cleanAddr)}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`高德接口响应异常: HTTP ${response.status}`);
    }
    const data = await response.json();

    if (data.status !== '1' || !data.geocodes || data.geocodes.length === 0) {
      const errInfo = data.info || '未能识别该地址';
      throw new Error(`地址解析失败: ${errInfo}`);
    }

    const firstMatch = data.geocodes[0];
    // Gaode location is "lng,lat"
    const [lngStr, latStr] = firstMatch.location.split(',');
    const lng = parseFloat(lngStr);
    const lat = parseFloat(latStr);

    if (isNaN(lat) || isNaN(lng)) {
      throw new Error('高德接口返回的坐标数据格式非法');
    }

    return {
      lat,
      lng,
      formattedAddress: firstMatch.formatted_address || cleanAddr,
      province: firstMatch.province,
      city: firstMatch.city,
      district: firstMatch.district
    };
  } catch (err) {
    console.error('[BYOK] Geocode address failed:', err);
    throw err;
  }
}

/**
 * Query Gaode Direction API for real road path coordinates
 * @param {[number, number]} origin - [lat, lng]
 * @param {[number, number]} destination - [lat, lng]
 * @param {'walking' | 'driving'} mode - Routing mode
 * @returns {Promise<[number, number][]>} Array of [lat, lng] points for Leaflet polyline
 */
export async function fetchRoutePolyline(origin, destination, mode = 'walking') {
  const key = getAmapApiKey();
  const fallbackLine = [origin, destination];

  // Zero-Key Fallback: if no key is configured, immediately return straight segment
  if (!key) {
    return fallbackLine;
  }

  // Format origin and destination as "lng,lat" for Gaode API
  const originParam = `${origin[1].toFixed(6)},${origin[0].toFixed(6)}`;
  const destParam = `${destination[1].toFixed(6)},${destination[0].toFixed(6)}`;

  const endpoint = (mode === 'driving') ? 'driving' : 'walking';
  const url = `https://restapi.amap.com/v3/direction/${endpoint}?key=${encodeURIComponent(key)}&origin=${originParam}&destination=${destParam}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`[BYOK] Direction API returned status ${response.status}, falling back to direct line`);
      return fallbackLine;
    }

    const data = await response.json();
    if (data.status !== '1' || !data.route || !data.route.paths || data.route.paths.length === 0) {
      console.warn('[BYOK] No route found in Gaode response:', data.info);
      return fallbackLine;
    }

    const path = data.route.paths[0];
    const coords = [];

    // Gaode route paths contain steps, each step has a polyline string "lng,lat;lng,lat;..."
    if (path.steps && Array.isArray(path.steps)) {
      path.steps.forEach(step => {
        if (step.polyline) {
          const pointPairs = step.polyline.split(';');
          pointPairs.forEach(pair => {
            const [lngStr, latStr] = pair.split(',');
            const lng = parseFloat(lngStr);
            const lat = parseFloat(latStr);
            if (!isNaN(lat) && !isNaN(lng)) {
              coords.push([lat, lng]);
            }
          });
        }
      });
    }

    if (coords.length >= 2) {
      return coords;
    }
    return fallbackLine;
  } catch (err) {
    console.warn('[BYOK] Route fetch failed, falling back to direct line:', err);
    return fallbackLine;
  }
}

// Global attachment
if (typeof window !== 'undefined') {
  window.AppByok = {
    AMAP_STORAGE_KEY,
    getAmapApiKey,
    setAmapApiKey,
    clearAmapApiKey,
    geocodeAddress,
    fetchRoutePolyline
  };
}
