/**
 * Leaflet Dual-Tile Map Canvas Engine (Milestone 2)
 * Manages Leaflet map lifecycle, AutoNavi / OpenStreetMap tile switching,
 * coordinate HUD (GCJ-02 & WGS-84), DivIcon sequential numbered badges,
 * pulsing basecamp anchor, fitBounds auto-framing, and active/inactive dimming.
 */

import { gcj02_to_wgs84, wgs84_to_gcj02 } from './coord_transform.js';
import { getWorkspace, setActiveTileLayer, setActiveUnit } from './store.js';
import { renderTopologicalRoutes, clearRoutes } from './routing.js';

export const TILE_SOURCES = {
  amap: {
    url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
    options: {
      subdomains: ['1', '2', '3', '4'],
      maxZoom: 18,
      minZoom: 4,
      crossOrigin: true,
      attribution: '© AutoNavi (高德道路地图·免Key)'
    }
  },
  osm: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      subdomains: ['a', 'b', 'c'],
      maxZoom: 19,
      minZoom: 4,
      crossOrigin: true,
      attribution: '© OpenStreetMap contributors'
    }
  }
};

let map = null;
let currentTileType = 'amap';
let currentTileLayer = null;

// Layer tracking
let markerLayers = {};
let overlayLayers = [];
let pickModeCallback = null;

/**
 * Initialize Leaflet map instance
 * @param {string} containerId - DOM container ID (default: 'map')
 * @returns {L.Map}
 */
export function initMap(containerId = 'map') {
  // Handle fallback if container is named 'map-container' or 'map'
  let targetId = containerId;
  if (!document.getElementById(targetId) && document.getElementById('map-container')) {
    targetId = 'map-container';
  } else if (!document.getElementById(targetId) && document.getElementById('map')) {
    targetId = 'map';
  }

  const container = document.getElementById(targetId);
  if (!container) {
    throw new Error(`Map container element #${targetId} not found`);
  }

  // Prevent double-initialization
  if (map) {
    map.remove();
    map = null;
  }

  // Centered on Xi'an South Gate / Hotel area [34.2442, 108.9565]
  map = L.map(targetId, {
    center: [34.2442, 108.9565],
    zoom: 12.5,
    zoomControl: false,
    attributionControl: true
  });

  // Expose global window.map for E2E tests and debugging
  if (typeof window !== 'undefined') {
    window.map = map;
  }

  // Custom Zoom Control top-right
  L.control.zoom({ position: 'topright' }).addTo(map);

  // Initialize Tile Layer (default: AutoNavi)
  const initialWorkspace = getWorkspace();
  const initialType = initialWorkspace?.meta?.activeTileLayer || 'amap';
  applyTileLayer(initialType);

  // Add mouse move listener for GCJ-02 / WGS-84 coordinate HUD
  setupCoordinateHud();

  // Setup click listener for pick mode or map clicks
  map.on('click', (e) => {
    if (pickModeCallback) {
      pickModeCallback(e.latlng.lat, e.latlng.lng);
      disableMapPickMode();
    }
  });

  // Render city wall and basecamp living radius overlays
  renderSpatialOverlays(initialWorkspace.basecamp);

  // Render initial POIs and polylines from store
  renderUnitLayers(initialWorkspace);

  return map;
}

/**
 * Internal tile layer applicator
 */
function applyTileLayer(type) {
  const config = TILE_SOURCES[type] || TILE_SOURCES.amap;
  if (currentTileLayer) {
    map.removeLayer(currentTileLayer);
  }
  currentTileLayer = L.tileLayer(config.url, config.options).addTo(map);
  currentTileType = type;
  updateTileButtonUi(type);
}

/**
 * Seamlessly switch map tile layer between 'amap' and 'osm'
 * @param {'amap' | 'osm'} type
 */
export function switchTileLayer(type) {
  if (!map) return;
  if (type !== 'amap' && type !== 'osm') return;
  if (type === currentTileType) return;

  applyTileLayer(type);
  setActiveTileLayer(type);

  // Re-render unit layers so coordinates align with selected tile system
  const state = getWorkspace();
  renderUnitLayers(state);
}

/**
 * Get current active tile layer type
 * @returns {'amap' | 'osm'}
 */
export function getCurrentTileType() {
  return currentTileType;
}

/**
 * Update UI button states for tile selection
 */
function updateTileButtonUi(type) {
  const btnAmap = document.getElementById('btn-tile-amap');
  const btnOsm = document.getElementById('btn-tile-osm');

  if (btnAmap && btnOsm) {
    if (type === 'amap') {
      btnAmap.className = 'px-3 py-1.5 rounded-lg font-medium bg-sky-600 text-white transition shadow-sm';
      btnOsm.className = 'px-3 py-1.5 rounded-lg font-medium text-slate-400 hover:text-slate-200 transition';
    } else {
      btnOsm.className = 'px-3 py-1.5 rounded-lg font-medium bg-sky-600 text-white transition shadow-sm';
      btnAmap.className = 'px-3 py-1.5 rounded-lg font-medium text-slate-400 hover:text-slate-200 transition';
    }
  }
}

/**
 * Setup live GCJ-02 and WGS-84 coordinate HUD
 */
function setupCoordinateHud() {
  let hudEl = document.getElementById('coord-hud');
  if (!hudEl) {
    const HudControl = L.Control.extend({
      options: { position: 'bottomleft' },
      onAdd: function() {
        const div = L.DomUtil.create('div', 'coord-hud-leaflet-ctrl');
        div.id = 'coord-hud';
        div.innerHTML = `
          <div class="bg-slate-900/90 backdrop-blur border border-slate-700/80 text-slate-300 text-[11px] font-mono px-3 py-1.5 rounded-lg shadow-lg flex items-center gap-3 select-none">
            <span class="inline-flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
              <strong class="text-white font-semibold">GCJ-02:</strong>
              <span id="hud-gcj02">34.244200, 108.956500</span>
            </span>
            <span class="text-slate-600">|</span>
            <span class="inline-flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-sky-400"></span>
              <strong class="text-white font-semibold">WGS-84:</strong>
              <span id="hud-wgs84">34.246412, 108.952130</span>
            </span>
          </div>
        `;
        return div;
      }
    });
    map.addControl(new HudControl());
    hudEl = document.getElementById('coord-hud');
  }

  map.on('mousemove', (e) => {
    const lat = e.latlng.lat;
    const lng = e.latlng.lng;

    let gcjLng, gcjLat, wgsLng, wgsLat;

    if (currentTileType === 'amap') {
      gcjLng = lng;
      gcjLat = lat;
      [wgsLng, wgsLat] = gcj02_to_wgs84(gcjLng, gcjLat);
    } else {
      wgsLng = lng;
      wgsLat = lat;
      [gcjLng, gcjLat] = wgs84_to_gcj02(wgsLng, wgsLat);
    }

    const gcjEl = document.getElementById('hud-gcj02');
    const wgsEl = document.getElementById('hud-wgs84');
    if (gcjEl) gcjEl.textContent = `${gcjLat.toFixed(6)}, ${gcjLng.toFixed(6)}`;
    if (wgsEl) wgsEl.textContent = `${wgsLat.toFixed(6)}, ${wgsLng.toFixed(6)}`;
  });
}

/**
 * Render static city overlays (Xi'an ancient wall rectangle and Hotel 1.5km buffer)
 */
function renderSpatialOverlays(basecamp) {
  overlayLayers.forEach(layer => map.removeLayer(layer));
  overlayLayers = [];

  // Xi'an Ancient Ming City Wall perimeter rectangle
  const cityWallBounds = [
    [34.2512, 108.9190],
    [34.2745, 108.9660]
  ];
  const wallRect = L.rectangle(cityWallBounds, {
    color: '#d97706',
    weight: 2.5,
    fillColor: '#f59e0b',
    fillOpacity: 0.08,
    dashArray: '6, 4'
  }).addTo(map);
  wallRect.bindTooltip('🧱 西安明城墙 (完整古城垣周界)', { permanent: false, direction: 'top' });
  overlayLayers.push(wallRect);

  // Basecamp hotel 1.5km walking buffer circle
  if (basecamp && basecamp.lat && basecamp.lng) {
    const hotelCircle = L.circle([basecamp.lat, basecamp.lng], {
      radius: basecamp.walkRadiusMeters || 1500,
      color: '#0284c7',
      weight: 1.5,
      dashArray: '6, 6',
      fillColor: '#38bdf8',
      fillOpacity: 0.06
    }).addTo(map);
    hotelCircle.bindTooltip(`★ ${basecamp.name} 核心舒适生活圈 (1.5km)`, { permanent: false, direction: 'bottom' });
    overlayLayers.push(hotelCircle);
  }
}

/**
 * Transform coordinates for rendering based on active tile layer
 * (Internal coordinates in store are GCJ-02)
 * @param {number} lat
 * @param {number} lng
 * @returns {[number, number]}
 */
export function getRenderCoords(lat, lng) {
  if (currentTileType === 'osm') {
    const [wgsLng, wgsLat] = gcj02_to_wgs84(lng, lat);
    return [wgsLat, wgsLng];
  }
  return [lat, lng];
}

/**
 * Render all unit markers, polylines, arrow decorators, and apply active highlighting & inactive dimming.
 * Active unit: 100% opacity. Inactive markers: 0.12 opacity. Inactive polylines: 0.08 opacity.
 * Basecamp remains 100% visible across all units.
 * @param {object} state - WorkspaceState
 */
export function renderUnitLayers(state) {
  if (!map || !state) return;

  const activeUnitId = state.meta.activeUnitId || 'ALL';

  // 1. Clear old markers
  Object.values(markerLayers).forEach(m => map.removeLayer(m));
  markerLayers = {};

  // 2. Render Basecamp (Hotel) Marker - Always 100% visible across all units with pulsing ring
  const base = state.basecamp;
  if (base) {
    const baseCoords = getRenderCoords(base.lat, base.lng);
    const hotelIcon = L.divIcon({
      html: `
        <div class="relative flex items-center justify-center cursor-pointer group" style="width: 40px; height: 40px;">
          <div class="pulse-ring"></div>
          <div class="w-9 h-9 rounded-full flex items-center justify-center text-base shadow-2xl border-2 border-white transition-all transform group-hover:scale-125 bg-sky-600 z-10">
            ${base.icon || '🏨'}
          </div>
          <span class="absolute -top-1.5 -right-1.5 bg-sky-950 text-sky-200 rounded-full text-[9px] font-bold px-1.5 border border-sky-400 shadow z-20">
            宿
          </span>
        </div>
      `,
      className: 'custom-div-icon',
      iconSize: [40, 40],
      iconAnchor: [20, 20]
    });

    const baseMarker = L.marker(baseCoords, {
      icon: hotelIcon,
      zIndexOffset: 1000,
      opacity: 1.0
    }).addTo(map);

    baseMarker.bindPopup(`
      <div class="p-2 text-slate-100 max-w-xs">
        <div class="flex items-center gap-1.5 mb-1">
          <span class="px-2 py-0.5 text-[10px] font-bold rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">住宿基准点</span>
        </div>
        <h4 class="font-bold text-sm text-white mb-1">${base.name}</h4>
        <p class="text-xs text-slate-300 leading-relaxed">${base.desc}</p>
        <div class="mt-2 text-[11px] text-emerald-400 font-medium">${base.reservation} · ${base.senior}</div>
      </div>
    `);

    baseMarker.on('click', () => {
      emitPoiSelected('hotel', base);
    });

    markerLayers['hotel'] = baseMarker;
  }

  // 3. Render Directed Topological Routes with PolylineDecorator
  renderTopologicalRoutes(map, state, getRenderCoords);

  // 4. Render POI Markers with Custom DivIcon Sequential Numbered Badges (①, ②, ③...)
  Object.keys(state.pois).forEach(poiId => {
    const poi = state.pois[poiId];
    const unit = state.units[poi.unitId];
    const isUnitActive = (activeUnitId === 'ALL' || activeUnitId === poi.unitId);

    const coords = getRenderCoords(poi.lat, poi.lng);
    const poiColor = poi.color || unit?.color || '#0284c7';
    const badgeText = poi.step || poi.orderIndex || '①';

    const poiIcon = L.divIcon({
      html: `
        <div class="relative flex items-center justify-center cursor-pointer group" style="width: 36px; height: 36px;">
          <div class="w-8 h-8 rounded-full flex items-center justify-center text-sm shadow-xl border-2 border-white transition-all transform group-hover:scale-125 font-bold" style="background-color: ${poiColor}">
            ${poi.icon || '📍'}
          </div>
          <span class="absolute -top-1.5 -right-1.5 bg-slate-900 text-white rounded-full text-[10px] font-extrabold px-1 border border-white/80 shadow leading-tight">
            ${badgeText}
          </span>
        </div>
      `,
      className: 'custom-div-icon',
      iconSize: [36, 36],
      iconAnchor: [18, 18]
    });

    const marker = L.marker(coords, {
      icon: poiIcon,
      opacity: isUnitActive ? 1.0 : 0.12,
      zIndexOffset: isUnitActive ? 500 : 50
    }).addTo(map);

    marker.bindPopup(`
      <div class="p-2 text-slate-100 max-w-xs">
        <div class="flex items-center gap-1.5 mb-1">
          <span class="px-2 py-0.5 text-[10px] font-bold rounded ${poi.badgeColor || 'bg-sky-500/20 text-sky-300'}">
            ${poi.badge || '点位详情'}
          </span>
          <span class="text-[10px] text-slate-400">${poi.distance}</span>
        </div>
        <h4 class="font-bold text-sm text-white mb-1">${poi.step || ''} ${poi.name}</h4>
        <p class="text-xs text-slate-300 leading-relaxed mb-2">${poi.desc}</p>
        <div class="text-[11px] space-y-0.5 border-t border-slate-700 pt-1.5">
          <div class="text-emerald-400">🎟️ ${poi.ticket}</div>
          <div class="text-cyan-300">📋 ${poi.reservation}</div>
          <div class="text-amber-300">👵 ${poi.senior}</div>
        </div>
      </div>
    `);

    marker.on('click', () => {
      emitPoiSelected(poiId, poi);
    });

    markerLayers[poiId] = marker;
  });
}

/**
 * Event emitter when a POI is clicked on the map
 */
function emitPoiSelected(poiId, poiData) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('map:poi-selected', {
      detail: { id: poiId, poi: poiData }
    }));
  }
}

/**
 * Auto-fit map viewport to bounds of active travel unit or ALL units
 * Calls map.fitBounds(bounds, { padding: [60, 60] })
 * @param {string} unitId - 'ALL' or unit ID e.g. 'A', 'B', 'C', 'D', 'E'
 */
export function fitUnitBounds(unitId) {
  if (!map) return;
  const state = getWorkspace();
  const latLngs = [];

  if (unitId === 'ALL') {
    if (state.basecamp) {
      latLngs.push(getRenderCoords(state.basecamp.lat, state.basecamp.lng));
    }
    Object.values(state.pois).forEach(p => {
      latLngs.push(getRenderCoords(p.lat, p.lng));
    });
  } else if (state.units[unitId]) {
    const targetUnit = state.units[unitId];
    targetUnit.poiIds.forEach(id => {
      const p = state.pois[id];
      if (p) latLngs.push(getRenderCoords(p.lat, p.lng));
    });
  }

  if (latLngs.length > 0) {
    let maxZoom = 13.5;
    if (unitId === 'ALL') maxZoom = 11.5;
    else if (unitId === 'E') maxZoom = 15.0;
    else if (unitId === 'C') maxZoom = 14.5;
    else if (unitId === 'D') maxZoom = 14.8;
    else if (unitId === 'A') maxZoom = 12.0;

    map.fitBounds(latLngs, {
      padding: [60, 60],
      maxZoom: maxZoom,
      animate: true,
      duration: 1.0
    });
  }
}

/**
 * Fly map camera to specific POI coordinates
 * @param {number} lat
 * @param {number} lng
 * @param {number} zoom
 */
export function flyToPoi(lat, lng, zoom = 15.2) {
  if (!map) return;
  const coords = getRenderCoords(lat, lng);
  map.flyTo(coords, zoom, { duration: 1.0 });
}

/**
 * Open popup for a specific POI marker
 * @param {string} poiId
 */
export function openPoiPopup(poiId) {
  if (markerLayers[poiId]) {
    markerLayers[poiId].openPopup();
  }
}

/**
 * Enable map point-picking mode for interactive POI addition
 * @param {(lat: number, lng: number) => void} onPicked
 */
export function enableMapPickMode(onPicked) {
  pickModeCallback = onPicked;
  if (map) {
    map.getContainer().style.cursor = 'crosshair';
  }
}

/**
 * Disable map point-picking mode
 */
export function disableMapPickMode() {
  pickModeCallback = null;
  if (map) {
    map.getContainer().style.cursor = '';
  }
}

// Global window exposure for inter-module communication & tests
if (typeof window !== 'undefined') {
  window.AppMap = {
    initMap,
    switchTileLayer,
    getCurrentTileType,
    renderUnitLayers,
    fitUnitBounds,
    flyToPoi,
    openPoiPopup,
    enableMapPickMode,
    disableMapPickMode
  };
}
