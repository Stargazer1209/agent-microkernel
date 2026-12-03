/**
 * Topological Routing Engine & Directional Arrow Polyline Decorator (Milestone 2 & 4)
 * Renders ordered topological route paths (① ➔ ② ➔ ③) with Leaflet PolylineDecorator,
 * directional SVG arrowheads, active highlighting, inactive dimming, and optional
 * BYOK live road routing via Gaode Web Service Direction API with zero-key fallback.
 */

import { getAmapApiKey, fetchRoutePolyline } from './byok.js';

let polylineLayers = {};
let decoratorLayers = {};

/**
 * Render all unit route polylines and directional arrowhead decorators
 * @param {L.Map} map - Active Leaflet map instance
 * @param {object} state - WorkspaceState from reactive store
 * @param {(lat: number, lng: number) => [number, number]} getRenderCoords - Coordinate transform helper
 */
export function renderTopologicalRoutes(map, state, getRenderCoords) {
  if (!map || !state) return;

  const activeUnitId = state.meta.activeUnitId || 'ALL';
  const base = state.basecamp;

  // Clear existing polylines and decorators
  clearRoutes(map);

  Object.keys(state.units).forEach(unitId => {
    const unit = state.units[unitId];
    if (!unit) return;

    const isUnitActive = (activeUnitId === 'ALL' || activeUnitId === unitId);

    // Build sequential coordinate route: Basecamp -> POI 1 -> POI 2 -> ... -> Basecamp
    const routeCoords = [];
    if (base) {
      routeCoords.push(getRenderCoords(base.lat, base.lng));
    }
    unit.poiIds.forEach(poiId => {
      const poi = state.pois[poiId];
      if (poi) {
        routeCoords.push(getRenderCoords(poi.lat, poi.lng));
      }
    });
    if (base && unit.poiIds.length > 0) {
      routeCoords.push(getRenderCoords(base.lat, base.lng));
    }

    if (routeCoords.length < 2) return;

    const baseStyle = unit.style || { weight: 5, opacity: 0.9 };
    const polyStyle = isUnitActive
      ? {
          color: unit.color,
          weight: baseStyle.weight + (activeUnitId === 'ALL' ? 0 : 2),
          opacity: 1.0,
          dashArray: baseStyle.dashArray || null
        }
      : {
          color: unit.color,
          weight: 2,
          opacity: 0.08,
          dashArray: baseStyle.dashArray || null
        };

    // 1. Render Base Polyline
    const poly = L.polyline(routeCoords, polyStyle).addTo(map);
    polylineLayers[unitId] = poly;

    // 2. Render Directional Arrowhead Decorator along the route path
    if (typeof L.polylineDecorator === 'function' && typeof L.Symbol !== 'undefined' && typeof L.Symbol.arrowHead === 'function') {
      try {
        const arrowOpacity = isUnitActive ? (activeUnitId === 'ALL' ? 0.85 : 1.0) : 0.08;
        const decorator = L.polylineDecorator(poly, {
          patterns: [
            {
              offset: 25,
              repeat: 60,
              symbol: L.Symbol.arrowHead({
                pixelSize: 9,
                headAngle: 50,
                polygon: true,
                pathOptions: {
                  stroke: true,
                  color: unit.color,
                  weight: 1.5,
                  fill: true,
                  fillColor: unit.color,
                  opacity: arrowOpacity,
                  fillOpacity: arrowOpacity
                }
              })
            }
          ]
        }).addTo(map);
        decoratorLayers[unitId] = decorator;
      } catch (err) {
        console.warn('[Routing] Failed to initialize polylineDecorator for unit ' + unitId, err);
      }
    }

    // 3. Optional BYOK Live Road Routing Overlay (if enabled & key present)
    const amapKey = getAmapApiKey();
    const routingMode = state.settings?.routingMode;
    if (amapKey && routingMode && routingMode !== 'direct' && isUnitActive) {
      fetchAndApplyLiveRoadRoute(map, unit, base, state, getRenderCoords, polyStyle, unitId);
    }
  });
}

/**
 * Fetch and overlay real road polylines from Gaode Direction API
 */
async function fetchAndApplyLiveRoadRoute(map, unit, base, state, getRenderCoords, polyStyle, unitId) {
  try {
    const stops = [];
    if (base) stops.push([base.lat, base.lng]);
    unit.poiIds.forEach(id => {
      const p = state.pois[id];
      if (p) stops.push([p.lat, p.lng]);
    });
    if (base && unit.poiIds.length > 0) stops.push([base.lat, base.lng]);

    if (stops.length < 2) return;

    const fullPathCoords = [];
    const mode = state.settings.routingMode === 'driving' ? 'driving' : 'walking';

    for (let i = 0; i < stops.length - 1; i++) {
      const segmentCoords = await fetchRoutePolyline(stops[i], stops[i + 1], mode);
      segmentCoords.forEach(pt => {
        fullPathCoords.push(getRenderCoords(pt[0], pt[1]));
      });
    }

    if (fullPathCoords.length > stops.length && polylineLayers[unitId]) {
      // Replace polyline latlngs with actual road path
      polylineLayers[unitId].setLatLngs(fullPathCoords);
      if (decoratorLayers[unitId]) {
        decoratorLayers[unitId].setPaths(polylineLayers[unitId]);
      }
    }
  } catch (err) {
    console.warn('[Routing] Live road route fetch fallback to direct polyline:', err);
  }
}

/**
 * Remove all polylines and decorator layers from map
 * @param {L.Map} map
 */
export function clearRoutes(map) {
  if (!map) return;
  Object.values(polylineLayers).forEach(p => map.removeLayer(p));
  Object.values(decoratorLayers).forEach(d => map.removeLayer(d));
  polylineLayers = {};
  decoratorLayers = {};
}

/**
 * Dynamically adjust polylines and decorators opacity/weight without full rebuild
 * @param {string} activeUnitId
 * @param {object} state
 */
export function updateRouteStyles(activeUnitId, state) {
  Object.keys(polylineLayers).forEach(unitId => {
    const poly = polylineLayers[unitId];
    const unit = state.units[unitId];
    if (!poly || !unit) return;

    const isUnitActive = (activeUnitId === 'ALL' || activeUnitId === unitId);
    const baseStyle = unit.style || { weight: 5, opacity: 0.9 };

    poly.setStyle(isUnitActive ? {
      opacity: 1.0,
      weight: baseStyle.weight + (activeUnitId === 'ALL' ? 0 : 2)
    } : {
      opacity: 0.08,
      weight: 2
    });

    const decorator = decoratorLayers[unitId];
    if (decorator && typeof decorator.setPatterns === 'function' && typeof L.Symbol !== 'undefined' && typeof L.Symbol.arrowHead === 'function') {
      try {
        const arrowOpacity = isUnitActive ? (activeUnitId === 'ALL' ? 0.85 : 1.0) : 0.08;
        decorator.setPatterns([
          {
            offset: 25,
            repeat: 60,
            symbol: L.Symbol.arrowHead({
              pixelSize: 9,
              headAngle: 50,
              polygon: true,
              pathOptions: {
                stroke: true,
                color: unit.color,
                weight: 1.5,
                fill: true,
                fillColor: unit.color,
                opacity: arrowOpacity,
                fillOpacity: arrowOpacity
              }
            })
          }
        ]);
      } catch (err) {
        // Fallback gracefully
      }
    }
  });
}

// Global exposure for debugging & tests
if (typeof window !== 'undefined') {
  window.AppRouting = {
    renderTopologicalRoutes,
    clearRoutes,
    updateRouteStyles
  };
}
