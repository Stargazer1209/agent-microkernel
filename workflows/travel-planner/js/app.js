/**
 * Main Application Bootstrap (Zero-Build ES Module)
 * Orchestrates Store, Map Canvas Engine, Topological Routing, UI Shell,
 * BYOK Integration, and Multi-Format Exports (Milestones 1 - 4)
 */

import {
  getWorkspace,
  getActiveUnit,
  setActiveUnit,
  setActiveTileLayer,
  resetToReferenceData,
  exportJson,
  importJson,
  subscribe,
  saveToLocalStorage
} from './store.js';

import {
  initMap,
  switchTileLayer,
  renderUnitLayers,
  fitUnitBounds,
  flyToPoi,
  openPoiPopup
} from './map.js';

import {
  initUi,
  updateUi,
  renderActiveUnitCard,
  renderPoiDetailCard,
  openAddPoiModal,
  openSettingsModal
} from './ui.js';

import {
  exportWorkspaceJson,
  exportHighResPng,
  exportOfflineHtml
} from './export.js';

import {
  getAmapApiKey,
  setAmapApiKey,
  clearAmapApiKey
} from './byok.js';

// DOM Elements
let btnTileAmap = null;
let btnTileOsm = null;

/**
 * Initialize Application
 */
document.addEventListener('DOMContentLoaded', () => {
  console.log('[App] Initializing Map Travel Planner (Milestones 1 - 4)...');

  // 1. Initialize Map Canvas Engine
  initMap('map');

  // 2. Initialize UI Components and Modals
  const initialState = getWorkspace();
  initUi(initialState);

  // 3. Cache DOM Elements & Setup Topbar Controls
  btnTileAmap = document.getElementById('btn-tile-amap');
  btnTileOsm = document.getElementById('btn-tile-osm');
  setupTopbarControls();

  // 4. Initial Render of Markers and Topological Routes
  renderUnitLayers(initialState);

  // 5. Subscribe to Store State Changes (Reactive Data Flow)
  subscribe((state) => {
    updateUi(state);
    renderUnitLayers(state);
  });

  console.log('[App] Milestones 1-4 initialization complete. Reactive state & exports active.');
});

/**
 * Setup Topbar controls (Tile toggles, Camera views, JSON/PNG/HTML exports)
 */
function setupTopbarControls() {
  if (btnTileAmap) {
    btnTileAmap.addEventListener('click', () => switchTileLayer('amap'));
  }
  if (btnTileOsm) {
    btnTileOsm.addEventListener('click', () => switchTileLayer('osm'));
  }

  // Camera View Buttons
  const btnViewMacro = document.getElementById('btn-view-macro');
  const btnViewCore = document.getElementById('btn-view-core');
  const btnViewUnitC = document.getElementById('btn-view-unit-c');

  if (btnViewMacro) {
    btnViewMacro.addEventListener('click', () => {
      setActiveUnit('ALL');
      fitUnitBounds('ALL');
    });
  }
  if (btnViewCore) {
    btnViewCore.addEventListener('click', () => {
      const state = getWorkspace();
      if (state.basecamp) {
        flyToPoi(state.basecamp.lat, state.basecamp.lng, 13.5);
      }
    });
  }
  if (btnViewUnitC) {
    btnViewUnitC.addEventListener('click', () => {
      setActiveUnit('C');
      fitUnitBounds('C');
    });
  }

  // Action Buttons: JSON Export
  const btnExportJson = document.getElementById('btn-export-json');
  if (btnExportJson) {
    btnExportJson.addEventListener('click', () => {
      exportWorkspaceJson();
    });
  }

  // Action Buttons: JSON Import
  const fileInputImport = document.getElementById('input-file-import');
  const btnImportJson = document.getElementById('btn-import-json');
  if (btnImportJson && fileInputImport) {
    btnImportJson.addEventListener('click', () => fileInputImport.click());
    fileInputImport.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (event) => {
        const success = importJson(event.target.result);
        if (success) {
          alert('行程工作区已成功导入！');
        } else {
          alert('导入失败：JSON 格式不符合工作区标准规范。');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  // Action Buttons: Standalone Offline HTML Export
  const btnExportOfflineHtml = document.getElementById('btn-export-offline-html');
  if (btnExportOfflineHtml) {
    btnExportOfflineHtml.addEventListener('click', () => {
      exportOfflineHtml();
    });
  }

  // Action Buttons: High-Res PNG Export
  const btnExportPng = document.getElementById('btn-export-png');
  if (btnExportPng) {
    btnExportPng.addEventListener('click', () => {
      exportHighResPng('planner-export-container');
    });
  }

  // Action Buttons: Reset to Reference Data
  const btnResetData = document.getElementById('btn-reset-data');
  if (btnResetData) {
    btnResetData.addEventListener('click', () => {
      if (confirm('确定要恢复出厂西安 5 天 4 晚标准参考数据吗？自定义更改将被重置。')) {
        resetToReferenceData();
      }
    });
  }
}

// Global functions for inline onclick bindings and E2E tests
window.filterByUnit = (unitId) => {
  setActiveUnit(unitId);
  fitUnitBounds(unitId);
};

window.switchTileLayer = switchTileLayer;
window.exportWorkspaceJson = exportWorkspaceJson;
window.exportHighResPng = exportHighResPng;
window.exportMapImage = exportHighResPng;
window.exportOfflineHtml = exportOfflineHtml;
