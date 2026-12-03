/**
 * Multi-Format Standalone Export Engine (Milestone 4)
 * Supports JSON workspace roundtrip, High-Resolution 2x PNG rendering (html2canvas),
 * and Standalone Offline Single-File HTML generation with bundled state.
 */

import { getWorkspace, exportJson } from './store.js';

/**
 * Export current workspace state as JSON download
 */
export function exportWorkspaceJson() {
  const jsonStr = exportJson();
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'travel_planner_workspace.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Export full view container as high-resolution PNG image
 * @param {string} elementId - Target DOM container ID (default: 'planner-export-container')
 * @returns {Promise<void>}
 */
export async function exportHighResPng(elementId = 'planner-export-container') {
  const container = document.getElementById(elementId) || document.body;
  if (!container || container.offsetWidth === 0 || container.offsetHeight === 0) {
    console.warn('Container has 0 dimensions');
    return;
  }
  if (typeof window.html2canvas !== 'function') {
    alert('未能加载 html2canvas 库，请检查网络连接或稍后重试。');
    throw new Error('html2canvas library is not loaded');
  }

  // Visual feedback: show toast / status
  const originalCursor = document.body.style.cursor;
  document.body.style.cursor = 'wait';

  try {
    const canvas = await window.html2canvas(container, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      logging: false,
      backgroundColor: '#0f172a',
      ignoreElements: (element) => {
        // Exclude modal backdrops or file inputs from screenshot
        return element.classList && element.classList.contains('export-ignore');
      }
    });

    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'travel_planner_map.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch (err) {
    console.error('[Export] Failed to export PNG:', err);
    alert(`导出高清图片失败: ${err.message}`);
    throw err;
  } finally {
    document.body.style.cursor = originalCursor;
  }
}

/**
 * Export standalone, self-contained single-file offline HTML viewer
 */
export function exportOfflineHtml() {
  const ws = getWorkspace();
  const jsonString = JSON.stringify(ws, null, 2);
  const safeJson = jsonString.replace(/<\/script>/gi, '<\\/script>');

  const offlineHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${ws.meta?.title || '西安5天4晚旅行地理图志'}（离线便携版）</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/leaflet-polylinedecorator@1.6.0/dist/leaflet.polylineDecorator.js"></script>
  <style>
    body { background-color: #0f172a; color: #f8fafc; font-family: system-ui, sans-serif; }
    #map { width: 100%; height: 480px; border-radius: 12px; }
    @media (min-width: 1024px) { #map { height: 600px; } }
    .custom-div-icon { background: transparent; border: none; }
    .pulse-ring {
      border: 3px solid #38bdf8; border-radius: 50%; height: 44px; width: 44px;
      position: absolute; left: -2px; top: -2px; animation: pulsate 2s ease-out infinite; opacity: 0; pointer-events: none;
    }
    @keyframes pulsate {
      0% { transform: scale(0.6, 0.6); opacity: 0.8; }
      50% { opacity: 1; }
      100% { transform: scale(1.6, 1.6); opacity: 0; }
    }
    .leaflet-popup-content-wrapper { background: #0f172a; color: #f8fafc; border: 1px solid #334155; border-radius: 10px; }
  </style>
</head>
<body class="p-3 sm:p-5">
  <div class="max-w-7xl mx-auto space-y-4">
    <header class="bg-slate-800 border border-slate-700 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <div class="inline-block px-2 py-0.5 text-xs font-bold rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 mb-1">
          💾 离线单文件运行模式 (无需后端 / 本地已内嵌数据)
        </div>
        <h1 class="text-xl sm:text-2xl font-bold text-white tracking-tight">${ws.meta?.title || '旅行地理图志'}</h1>
        <p class="text-xs text-slate-400 mt-1">${ws.meta?.subtitle || '全单元顺序连线 · 门票预约详析版'}</p>
      </div>
      <div id="unit-tabs" class="flex flex-wrap gap-1.5"></div>
    </header>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-8 bg-slate-800/80 border border-slate-700 rounded-2xl p-3">
        <div id="map"></div>
      </div>
      <div class="lg:col-span-4 space-y-3">
        <div id="info-card" class="bg-slate-800 border border-sky-500/40 rounded-2xl p-4 space-y-2">
          <div class="flex items-center justify-between">
            <span id="info-badge" class="px-2 py-0.5 text-xs font-bold rounded bg-sky-500/20 text-sky-300">当前单元</span>
            <span id="info-meta" class="text-xs text-slate-400"></span>
          </div>
          <h3 id="info-title" class="text-lg font-bold text-white"></h3>
          <p id="info-desc" class="text-xs text-slate-300 leading-relaxed"></p>
          <div id="info-detail" class="text-xs text-slate-300 space-y-1 mt-2 p-2.5 rounded-xl bg-slate-900 border border-slate-700"></div>
        </div>
        <div class="bg-slate-800/80 border border-slate-700 rounded-2xl p-4">
          <h4 class="text-xs font-bold text-slate-400 mb-2">📌 行程地点速查</h4>
          <div id="poi-list" class="space-y-1.5 text-xs max-h-[260px] overflow-y-auto"></div>
        </div>
      </div>
    </div>
  </div>

  <script type="application/json" id="embedded-workspace-data">${safeJson}</script>

  <script>
    (function() {
      const raw = document.getElementById('embedded-workspace-data').textContent;
      const data = JSON.parse(raw);
      const state = data;
      let activeUnitId = 'ALL';
      let map = null;
      let markers = [];
      let polylines = [];

      // Initialize map
      map = L.map('map', { center: [state.basecamp ? state.basecamp.lat : 34.2442, state.basecamp ? state.basecamp.lng : 108.9565], zoom: 12.5 });
      L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
        subdomains: ['1', '2', '3', '4'], maxZoom: 18, minZoom: 4, attribution: '© AutoNavi'
      }).addTo(map);

      function renderTabs() {
        const container = document.getElementById('unit-tabs');
        const unitKeys = ['ALL', ...Object.keys(state.units)];
        container.innerHTML = unitKeys.map(k => {
          const u = state.units[k];
          const label = k === 'ALL' ? '🌟 全览' : ('🚩 单元 ' + k);
          const activeClass = (k === activeUnitId) ? 'bg-sky-600 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-700';
          return '<button onclick="switchUnit(\\'' + k + '\\')" class="px-2.5 py-1 rounded-lg text-xs font-medium border border-slate-700 ' + activeClass + '">' + label + '</button>';
        }).join('');
      }

      function renderContent() {
        renderTabs();
        markers.forEach(m => map.removeLayer(m));
        polylines.forEach(p => map.removeLayer(p));
        markers = [];
        polylines = [];

        // Basecamp
        if (state.basecamp) {
          const b = state.basecamp;
          const hotelIcon = L.divIcon({
            className: 'custom-div-icon',
            html: '<div style="position:relative; width:38px; height:38px; background:#0284c7; border:2px solid white; border-radius:50%; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 10px rgba(0,0,0,0.5);"><div class="pulse-ring"></div><span style="font-size:18px;">🏨</span></div>',
            iconSize: [38, 38], iconAnchor: [19, 19]
          });
          const m = L.marker([b.lat, b.lng], { icon: hotelIcon }).addTo(map);
          m.bindPopup('<b>' + b.name + '</b><br>' + b.address);
          m.on('click', () => showDetail(b.name, '住宿原点 0km', b.desc, '🎟️ ' + b.ticket + '<br>📋 ' + b.reservation));
          markers.push(m);
        }

        // POIs & Routes
        const coords = [];
        if (state.basecamp) coords.push([state.basecamp.lat, state.basecamp.lng]);

        Object.keys(state.units).forEach(uid => {
          const u = state.units[uid];
          const isAct = (activeUnitId === 'ALL' || activeUnitId === uid);
          const routeCoords = [];
          if (state.basecamp) routeCoords.push([state.basecamp.lat, state.basecamp.lng]);

          u.poiIds.forEach((pid, idx) => {
            const p = state.pois[pid];
            if (!p) return;
            routeCoords.push([p.lat, p.lng]);
            if (isAct) coords.push([p.lat, p.lng]);

            const poiIcon = L.divIcon({
              className: 'custom-div-icon',
              html: '<div style="width:30px; height:30px; background:' + (p.color || u.color) + '; border:2px solid white; border-radius:50%; display:flex; align-items:center; justify-content:center; color:white; font-weight:bold; font-size:12px; box-shadow:0 3px 8px rgba(0,0,0,0.4); opacity:' + (isAct ? 1 : 0.2) + ';">' + (p.step || (idx + 1)) + '</div>',
              iconSize: [30, 30], iconAnchor: [15, 15]
            });
            const pm = L.marker([p.lat, p.lng], { icon: poiIcon, opacity: isAct ? 1 : 0.2 }).addTo(map);
            pm.bindPopup('<b>' + p.name + '</b><br>' + (p.ticket || ''));
            pm.on('click', () => showDetail(p.name, p.distance || '', p.desc || '', '🎟️ 门票：' + (p.ticket || '') + '<br>📋 预约：' + (p.reservation || '') + '<br>👵 优待：' + (p.senior || '')));
            markers.push(pm);
          });

          if (state.basecamp && u.poiIds.length > 0) routeCoords.push([state.basecamp.lat, state.basecamp.lng]);

          if (routeCoords.length >= 2) {
            const poly = L.polyline(routeCoords, {
              color: u.color || '#38bdf8', weight: isAct ? 5 : 2, opacity: isAct ? 0.9 : 0.08
            }).addTo(map);
            polylines.push(poly);

            if (typeof L.polylineDecorator === 'function') {
              try {
                const dec = L.polylineDecorator(poly, {
                  patterns: [{
                    offset: 25, repeat: 60,
                    symbol: L.Symbol.arrowHead({
                      pixelSize: 8, polygon: false,
                      pathOptions: { stroke: true, color: u.color || '#38bdf8', weight: 2, opacity: isAct ? 0.9 : 0.08 }
                    })
                  }]
                }).addTo(map);
                polylines.push(dec);
              } catch (e) {}
            }
          }
        });

        // Ancient city wall perimeter
        const wallRect = L.rectangle([[34.2512, 108.9190], [34.2745, 108.9660]], {
          color: '#d97706', weight: 2, fillColor: '#f59e0b', fillOpacity: 0.06, dashArray: '6, 4'
        }).addTo(map);
        wallRect.bindTooltip('🧱 西安明城墙 (完整古城垣周界)');
        polylines.push(wallRect);

        // Basecamp comfortable living circle
        if (state.basecamp) {
          const b = state.basecamp;
          const circle = L.circle([b.lat, b.lng], {
            radius: b.walkRadiusMeters || 1500, color: '#0284c7', weight: 1.5, dashArray: '6, 6', fillColor: '#38bdf8', fillOpacity: 0.05
          }).addTo(map);
          circle.bindTooltip('★ ' + b.name + ' 核心舒适生活圈 1.5km');
          polylines.push(circle);
        }

        if (coords.length > 0) {
          map.fitBounds(coords, { padding: [50, 50] });
        }

        // Initialize info card
        if (activeUnitId !== 'ALL' && state.units[activeUnitId]) {
          const u = state.units[activeUnitId];
          showDetail(u.name, u.meta || '', u.desc || '', (u.ticketInfo || []).join('<br>') + (u.evening ? '<br><br>🌙 晚间：' + u.evening : ''));
        } else if (state.basecamp) {
          const b = state.basecamp;
          showDetail(b.name, '住宿原点 0km', b.desc, '🎟️ 门票：' + b.ticket + '<br>📋 预约：' + b.reservation + '<br>👵 适老：' + b.senior + (b.evening ? '<br>🌙 晚间：' + b.evening : ''));
        }

        // Sidebar List
        const poiListEl = document.getElementById('poi-list');
        const showPois = (activeUnitId === 'ALL') ? Object.values(state.pois) : (state.units[activeUnitId]?.poiIds.map(id => state.pois[id]).filter(Boolean) || []);
        poiListEl.innerHTML = showPois.map(p => {
          return '<div onclick="map.flyTo([' + p.lat + ',' + p.lng + '], 15)" class="p-2 rounded-xl bg-slate-900/80 border border-slate-700 flex items-center justify-between cursor-pointer hover:bg-slate-700">' +
            '<div><div class="font-bold text-white text-xs">' + (p.step || '') + ' ' + p.name + '</div><div class="text-[10px] text-slate-400">' + (p.distance || '') + '</div></div>' +
            '<span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">' + (p.ticket ? p.ticket.slice(0, 8) : '') + '</span>' +
          '</div>';
        }).join('');
      }

      function showDetail(title, meta, desc, detail) {
        document.getElementById('info-title').textContent = title;
        document.getElementById('info-meta').textContent = meta;
        document.getElementById('info-desc').textContent = desc;
        document.getElementById('info-detail').innerHTML = detail;
      }

      window.switchUnit = function(uid) {
        activeUnitId = uid;
        renderContent();
      };

      renderContent();
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([offlineHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'travel_planner_offline.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Global window attachments for testing and HTML bindings
if (typeof window !== 'undefined') {
  window.exportWorkspaceJson = exportWorkspaceJson;
  window.exportHighResPng = exportHighResPng;
  window.exportMapImage = exportHighResPng;
  window.exportOfflineHtml = exportOfflineHtml;
  window.AppExport = {
    exportWorkspaceJson,
    exportHighResPng,
    exportOfflineHtml
  };
}
