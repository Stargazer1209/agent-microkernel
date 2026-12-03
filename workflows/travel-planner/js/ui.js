/**
 * UI Interaction & Inspection Card Engine (Milestones 2, 3, 4)
 * Manages unit tab controls, POI quick list with interactive reordering (Up/Down),
 * editing and deletion, Add POI modal with map picking & BYOK geocoding,
 * Add Unit modal, Settings BYOK modal, and rich inspection cards.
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
  updateSettings
} from './store.js';

import { fitUnitBounds, flyToPoi, openPoiPopup, enableMapPickMode, disableMapPickMode } from './map.js';
import { getAmapApiKey, setAmapApiKey, clearAmapApiKey, geocodeAddress } from './byok.js';

let unitTabsContainer = null;
let poiListContainer = null;
let infoCard = null;
let mapPickBanner = null;

// Modals
let modalAddPoi = null;
let modalEditPoi = null;
let modalSettings = null;
let modalAddUnit = null;

/**
 * Initialize UI listeners and controls
 * @param {object} state - Initial WorkspaceState
 */
export function initUi(state) {
  unitTabsContainer = document.getElementById('unit-tabs');
  poiListContainer = document.getElementById('poi-list');
  infoCard = document.getElementById('info-card');
  mapPickBanner = document.getElementById('map-pick-banner');

  modalAddPoi = document.getElementById('modal-add-poi');
  modalEditPoi = document.getElementById('modal-edit-poi');
  modalSettings = document.getElementById('modal-settings');
  modalAddUnit = document.getElementById('modal-add-unit');

  // Bind Unit Tab buttons
  bindUnitTabButtons();

  // Setup Modals and Action Buttons
  setupModals(state);

  // Listen for Map POI click events
  window.addEventListener('map:poi-selected', (e) => {
    const { id, poi } = e.detail;
    renderPoiDetailCard(id, poi);
  });

  // ESC key cancels map picking
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mapPickBanner && !mapPickBanner.classList.contains('hidden')) {
      cancelMapPickMode();
    }
  });

  // Render initial UI state
  updateUi(state);
}

/**
 * Bind click events to unit navigation buttons
 */
function bindUnitTabButtons() {
  const unitButtons = document.querySelectorAll('[data-unit-btn], #unit-btn-ALL, #unit-btn-E, #unit-btn-A, #unit-btn-B, #unit-btn-C, #unit-btn-D');
  unitButtons.forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const unitId = btn.getAttribute('data-unit-btn') || btn.id.replace('unit-btn-', '');
      if (unitId) {
        setActiveUnit(unitId);
        fitUnitBounds(unitId);
      }
    };
  });
}

/**
 * Setup All Modal Dialogs and their interactions
 */
function setupModals(state) {
  // --- 1. Add POI Modal ---
  const btnAddPoi = document.getElementById('btn-add-poi');
  const btnClosePoiModal = document.getElementById('btn-close-poi-modal');
  const btnCancelPoi = document.getElementById('btn-cancel-poi');
  const btnSubmitPoi = document.getElementById('btn-submit-poi');
  const btnPickFromMap = document.getElementById('btn-pick-from-map');
  const btnCancelPick = document.getElementById('btn-cancel-pick');
  const btnTriggerGeocode = document.getElementById('btn-trigger-geocode');

  if (btnAddPoi) {
    btnAddPoi.onclick = () => openAddPoiModal();
  }
  if (btnClosePoiModal) btnClosePoiModal.onclick = () => closeAddPoiModal();
  if (btnCancelPoi) btnCancelPoi.onclick = () => closeAddPoiModal();

  if (btnPickFromMap) {
    btnPickFromMap.onclick = () => {
      // Hide modal while picking
      if (modalAddPoi) modalAddPoi.classList.add('hidden');
      if (mapPickBanner) mapPickBanner.classList.remove('hidden');

      enableMapPickMode((lat, lng) => {
        if (mapPickBanner) mapPickBanner.classList.add('hidden');
        const latInput = document.getElementById('input-poi-lat');
        const lngInput = document.getElementById('input-poi-lng');
        if (latInput) latInput.value = lat.toFixed(6);
        if (lngInput) lngInput.value = lng.toFixed(6);
        if (modalAddPoi) modalAddPoi.classList.remove('hidden');
      });
    };
  }

  if (btnCancelPick) {
    btnCancelPick.onclick = () => cancelMapPickMode();
  }

  if (btnTriggerGeocode) {
    btnTriggerGeocode.onclick = async () => {
      const queryInput = document.getElementById('input-geocode-query');
      const msgEl = document.getElementById('geocode-result-msg');
      const address = queryInput?.value?.trim();
      if (!address) {
        alert('请输入要解析的地点名称或详细地址');
        return;
      }
      try {
        btnTriggerGeocode.disabled = true;
        btnTriggerGeocode.textContent = '解析中...';
        const res = await geocodeAddress(address);
        const latInput = document.getElementById('input-poi-lat');
        const lngInput = document.getElementById('input-poi-lng');
        const nameInput = document.getElementById('input-poi-name');
        if (latInput) latInput.value = res.lat.toFixed(6);
        if (lngInput) lngInput.value = res.lng.toFixed(6);
        if (nameInput && !nameInput.value) nameInput.value = address;

        if (msgEl) {
          msgEl.textContent = `✅ 解析成功: ${res.formattedAddress} [${res.lat.toFixed(4)}, ${res.lng.toFixed(4)}]`;
          msgEl.className = 'text-[11px] text-emerald-400 block';
        }
        flyToPoi(res.lat, res.lng, 15);
      } catch (err) {
        if (msgEl) {
          msgEl.textContent = `❌ ${err.message}`;
          msgEl.className = 'text-[11px] text-rose-400 block';
        }
        alert(err.message);
      } finally {
        btnTriggerGeocode.disabled = false;
        btnTriggerGeocode.textContent = '解析定位';
      }
    };
  }

  if (btnSubmitPoi) {
    btnSubmitPoi.onclick = () => {
      const nameInput = document.getElementById('input-poi-name');
      const unitSelect = document.getElementById('select-poi-unit');
      const latInput = document.getElementById('input-poi-lat');
      const lngInput = document.getElementById('input-poi-lng');
      const ticketInput = document.getElementById('input-poi-ticket');
      const resInput = document.getElementById('input-poi-reservation');
      const seniorInput = document.getElementById('input-poi-senior');
      const tipsInput = document.getElementById('input-poi-tips');
      const descInput = document.getElementById('input-poi-desc');

      const name = nameInput?.value?.trim() || '新设旅行点位';
      let unitId = unitSelect?.value || 'A';
      if (unitId === 'ALL') {
        const ws = getWorkspace();
        const availableUnits = Object.keys(ws.units);
        unitId = availableUnits[0] || 'A';
      }

      let lat = parseFloat(latInput?.value);
      let lng = parseFloat(lngInput?.value);

      // Default coordinates if unpicked
      if (isNaN(lat) || isNaN(lng)) {
        const ws = getWorkspace();
        lat = ws.basecamp ? ws.basecamp.lat + (Math.random() - 0.5) * 0.02 : 34.2442;
        lng = ws.basecamp ? ws.basecamp.lng + (Math.random() - 0.5) * 0.02 : 108.9565;
      }

      // Clamp coordinates to valid spherical earth ranges: lat in [-90, 90], lng in [-180, 180]
      lat = Math.max(-90, Math.min(90, lat));
      lng = Math.max(-180, Math.min(180, lng));

      const poiData = {
        name,
        lat,
        lng,
        ticket: ticketInput?.value?.trim() || '免费开放',
        reservation: resInput?.value?.trim() || '无需预约',
        senior: seniorInput?.value?.trim() || '65周岁以上持身份证免票',
        tips: tipsInput?.value?.trim() || '就近有地铁站与正规出租车点',
        desc: descInput?.value?.trim() || '自主添加的旅行点位游览指南。'
      };

      try {
        const newPoiId = addPoi(unitId, poiData);
        closeAddPoiModal();
        // Fly to and highlight newly added POI
        flyToPoi(lat, lng, 15);
        openPoiPopup(newPoiId);
      } catch (err) {
        alert(`添加点位失败: ${err.message}`);
      }
    };
  }

  // --- 2. Edit POI Modal ---
  const btnCloseEditModal = document.getElementById('btn-close-edit-modal');
  const btnCancelEditPoi = document.getElementById('btn-cancel-edit-poi');
  const btnSubmitEditPoi = document.getElementById('btn-submit-edit-poi');

  if (btnCloseEditModal) btnCloseEditModal.onclick = () => closeEditPoiModal();
  if (btnCancelEditPoi) btnCancelEditPoi.onclick = () => closeEditPoiModal();

  if (btnSubmitEditPoi) {
    btnSubmitEditPoi.onclick = () => {
      const idInput = document.getElementById('input-edit-poi-id');
      const nameInput = document.getElementById('input-edit-poi-name');
      const ticketInput = document.getElementById('input-edit-poi-ticket');
      const resInput = document.getElementById('input-edit-poi-reservation');
      const seniorInput = document.getElementById('input-edit-poi-senior');
      const tipsInput = document.getElementById('input-edit-poi-tips');
      const descInput = document.getElementById('input-edit-poi-desc');

      const poiId = idInput?.value;
      if (!poiId) return;

      const changes = {
        name: nameInput?.value?.trim() || '点位',
        ticket: ticketInput?.value?.trim() || '',
        reservation: resInput?.value?.trim() || '',
        senior: seniorInput?.value?.trim() || '',
        tips: tipsInput?.value?.trim() || '',
        desc: descInput?.value?.trim() || ''
      };

      try {
        updatePoi(poiId, changes);
        closeEditPoiModal();
        const ws = getWorkspace();
        if (ws.pois[poiId]) {
          renderPoiDetailCard(poiId, ws.pois[poiId]);
        }
      } catch (err) {
        alert(`保存修改失败: ${err.message}`);
      }
    };
  }

  // --- 3. Settings & BYOK Modal ---
  const btnSettings = document.getElementById('btn-settings');
  const btnCloseSettingsX = document.getElementById('btn-close-settings-x');
  const btnCloseSettings = document.getElementById('btn-close-settings');
  const btnSaveSettings = document.getElementById('btn-save-settings');
  const btnClearSettings = document.getElementById('btn-clear-settings');

  if (btnSettings) {
    btnSettings.onclick = () => openSettingsModal();
  }
  if (btnCloseSettingsX) btnCloseSettingsX.onclick = () => closeSettingsModal();
  if (btnCloseSettings) btnCloseSettings.onclick = () => closeSettingsModal();

  if (btnSaveSettings) {
    btnSaveSettings.onclick = () => {
      const keyInput = document.getElementById('input-amap-key');
      const modeSelect = document.getElementById('select-routing-mode');
      const key = keyInput?.value?.trim() || '';
      const mode = modeSelect?.value || 'direct';

      setAmapApiKey(key);
      updateSettings({ routingMode: mode });
      closeSettingsModal();
      alert('系统设置已保存！');
    };
  }

  if (btnClearSettings) {
    btnClearSettings.onclick = () => {
      clearAmapApiKey();
      const keyInput = document.getElementById('input-amap-key');
      if (keyInput) keyInput.value = '';
      const statusEl = document.getElementById('settings-key-status');
      if (statusEl) statusEl.textContent = '当前未配置 Key (Zero-Key 模式)';
      alert('已清除高德 Web 服务 API Key，应用恢复为纯净 Zero-Key 运行模式。');
    };
  }

  // --- 4. Add Unit Modal ---
  const btnAddUnit = document.getElementById('btn-add-unit');
  const btnCloseUnitModal = document.getElementById('btn-close-unit-modal');
  const btnCancelAddUnit = document.getElementById('btn-cancel-add-unit');
  const btnSubmitAddUnit = document.getElementById('btn-submit-add-unit');

  if (btnAddUnit) {
    btnAddUnit.onclick = () => openAddUnitModal();
  }
  if (btnCloseUnitModal) btnCloseUnitModal.onclick = () => closeAddUnitModal();
  if (btnCancelAddUnit) btnCancelAddUnit.onclick = () => closeAddUnitModal();

  if (btnSubmitAddUnit) {
    btnSubmitAddUnit.onclick = () => {
      const idInput = document.getElementById('input-unit-id');
      const nameInput = document.getElementById('input-unit-name');
      const badgeInput = document.getElementById('input-unit-badge');
      const colorInput = document.getElementById('input-unit-color');
      const descInput = document.getElementById('input-unit-desc');

      const rawId = (idInput?.value || '').trim().toUpperCase();
      const name = (nameInput?.value || '').trim();
      if (!name) {
        alert('请输入单元主题名称');
        return;
      }

      const unitId = rawId || `U_${Date.now().toString(36).toUpperCase()}`;
      const color = colorInput?.value || '#06b6d4';
      const badge = (badgeInput?.value || '').trim() || `🚩 单元 ${unitId}`;
      const desc = (descInput?.value || '').trim() || '自定义新增旅行出行单元。';

      try {
        addUnit({
          id: unitId,
          name,
          badge,
          color,
          desc,
          badgeColor: `bg-cyan-500/20 text-cyan-300 border border-cyan-500/30`,
          meta: `自定义单元 · ${name}`,
          ticketInfo: ['• 点位门票与预约政策根据实际行程自主规划']
        });
        closeAddUnitModal();
        setActiveUnit(unitId);
        fitUnitBounds(unitId);
      } catch (err) {
        alert(`创建单元失败: ${err.message}`);
      }
    };
  }

  // Backdrop click listener on modals to dismiss dialogs
  const modalDefs = [
    { getId: () => modalAddPoi || document.getElementById('modal-add-poi'), close: closeAddPoiModal },
    { getId: () => modalEditPoi || document.getElementById('modal-edit-poi'), close: closeEditPoiModal },
    { getId: () => modalSettings || document.getElementById('modal-settings'), close: closeSettingsModal },
    { getId: () => modalAddUnit || document.getElementById('modal-add-unit'), close: closeAddUnitModal }
  ];

  modalDefs.forEach(({ getId, close }) => {
    const el = getId();
    if (el) {
      el.addEventListener('click', (e) => {
        if (e.target === el) {
          close();
        }
      });
    }
  });

  // Global Escape key listener
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals();
    }
  });
}

/**
 * Open Add POI Modal
 */
export function openAddPoiModal() {
  if (!modalAddPoi) modalAddPoi = document.getElementById('modal-add-poi');
  if (!modalAddPoi) return;

  const ws = getWorkspace();
  const select = document.getElementById('select-poi-unit');
  if (select) {
    select.innerHTML = Object.keys(ws.units).map(uid => {
      const u = ws.units[uid];
      const isSelected = (uid === ws.meta.activeUnitId) ? 'selected' : '';
      return `<option value="${uid}" ${isSelected}>单元 ${uid}: ${u.name}</option>`;
    }).join('');
  }

  // Pre-populate default coordinates from active unit bounds or hotel
  const latInput = document.getElementById('input-poi-lat');
  const lngInput = document.getElementById('input-poi-lng');
  if (latInput && !latInput.value && ws.basecamp) latInput.value = ws.basecamp.lat.toFixed(6);
  if (lngInput && !lngInput.value && ws.basecamp) lngInput.value = ws.basecamp.lng.toFixed(6);

  modalAddPoi.classList.remove('hidden');
  const nameInput = document.getElementById('input-poi-name');
  if (nameInput) nameInput.focus();
}

export function closeAddPoiModal() {
  if (modalAddPoi) modalAddPoi.classList.add('hidden');
}

function cancelMapPickMode() {
  disableMapPickMode();
  if (mapPickBanner) mapPickBanner.classList.add('hidden');
  if (modalAddPoi) modalAddPoi.classList.remove('hidden');
}

/**
 * Open Edit POI Modal pre-populated with current values
 * @param {string} poiId
 */
export function openEditPoiModal(poiId) {
  if (!modalEditPoi) modalEditPoi = document.getElementById('modal-edit-poi');
  if (!modalEditPoi) return;

  const ws = getWorkspace();
  const poi = ws.pois[poiId];
  if (!poi) return;

  const idInput = document.getElementById('input-edit-poi-id');
  const nameInput = document.getElementById('input-edit-poi-name');
  const ticketInput = document.getElementById('input-edit-poi-ticket');
  const resInput = document.getElementById('input-edit-poi-reservation');
  const seniorInput = document.getElementById('input-edit-poi-senior');
  const tipsInput = document.getElementById('input-edit-poi-tips');
  const descInput = document.getElementById('input-edit-poi-desc');

  if (idInput) idInput.value = poi.id;
  if (nameInput) nameInput.value = poi.name;
  if (ticketInput) ticketInput.value = poi.ticket || '';
  if (resInput) resInput.value = poi.reservation || '';
  if (seniorInput) seniorInput.value = poi.senior || '';
  if (tipsInput) tipsInput.value = poi.tips || '';
  if (descInput) descInput.value = poi.desc || '';

  modalEditPoi.classList.remove('hidden');
  if (nameInput) nameInput.focus();
}

export function closeEditPoiModal() {
  if (modalEditPoi) modalEditPoi.classList.add('hidden');
}

/**
 * Open Settings & BYOK Modal
 */
export function openSettingsModal() {
  if (!modalSettings) modalSettings = document.getElementById('modal-settings');
  if (!modalSettings) return;

  const key = getAmapApiKey();
  const keyInput = document.getElementById('input-amap-key');
  const modeSelect = document.getElementById('select-routing-mode');
  const statusEl = document.getElementById('settings-key-status');

  if (keyInput) keyInput.value = key || '';
  const ws = getWorkspace();
  if (modeSelect) modeSelect.value = ws.settings?.routingMode || 'direct';

  if (statusEl) {
    if (key) {
      statusEl.textContent = '✅ 已配置个人 Key (路网导航与地址解析已激活)';
      statusEl.className = 'font-semibold text-emerald-400';
    } else {
      statusEl.textContent = '当前未配置 Key (处于 Zero-Key 极速纯净模式)';
      statusEl.className = 'font-semibold text-slate-400';
    }
  }

  modalSettings.classList.remove('hidden');
}

export function closeSettingsModal() {
  if (modalSettings) modalSettings.classList.add('hidden');
}

/**
 * Open Add Unit Modal
 */
export function openAddUnitModal() {
  if (!modalAddUnit) modalAddUnit = document.getElementById('modal-add-unit');
  if (!modalAddUnit) return;
  modalAddUnit.classList.remove('hidden');
  const idInput = document.getElementById('input-unit-id');
  if (idInput) idInput.focus();
}

export function closeAddUnitModal() {
  if (modalAddUnit) modalAddUnit.classList.add('hidden');
}

/**
 * Close all open modal dialogs and exit temporary picking modes
 */
export function closeAllModals() {
  closeAddPoiModal();
  closeEditPoiModal();
  closeSettingsModal();
  closeAddUnitModal();
  if (mapPickBanner && !mapPickBanner.classList.contains('hidden')) {
    cancelMapPickMode();
  }
}

/**
 * Update full UI shell on state update
 * @param {object} state - WorkspaceState
 */
export function updateUi(state) {
  const activeUnitId = state.meta.activeUnitId || 'ALL';

  // 1. Ensure any new units have navigation buttons
  renderDynamicUnitButtons(state, activeUnitId);

  // 2. Update tab button active styles
  updateUnitTabStyles(activeUnitId);

  // 3. Render Active Unit Inspection Card
  renderActiveUnitCard(state);

  // 4. Render Sidebar POI List with Reorder/Edit/Delete actions
  renderSidebarPoiList(state);
}

/**
 * Render dynamic unit navigation buttons in unit-buttons-container
 */
function renderDynamicUnitButtons(state, activeUnitId) {
  const container = document.getElementById('unit-buttons-container');
  if (!container) return;

  // Standard units are ALL, E, A, B, C, D
  const standardIds = ['ALL', 'E', 'A', 'B', 'C', 'D'];
  const allUnitIds = ['ALL', ...Object.keys(state.units)];

  // Check if there are custom units beyond standard
  const customIds = allUnitIds.filter(id => !standardIds.includes(id));

  // Remove previously added custom buttons
  container.querySelectorAll('[data-custom-unit-btn]').forEach(btn => btn.remove());

  // Insert custom unit buttons right before #btn-add-unit
  const btnAddUnit = document.getElementById('btn-add-unit');

  customIds.forEach(uid => {
    const u = state.units[uid];
    if (!u) return;
    const btn = document.createElement('button');
    btn.id = `unit-btn-${uid}`;
    btn.setAttribute('data-unit-btn', uid);
    btn.setAttribute('data-custom-unit-btn', 'true');
    btn.className = (uid === activeUnitId)
      ? 'px-3 py-1.5 rounded-xl text-xs font-semibold transition bg-sky-600 text-white shadow-sm border border-sky-500'
      : 'px-3 py-1.5 rounded-xl text-xs font-medium transition bg-slate-900 text-slate-300 hover:bg-slate-700 border border-slate-700';
    btn.textContent = `🚩 单元 ${uid}：${u.name.slice(0, 10)}`;
    btn.onclick = () => {
      setActiveUnit(uid);
      fitUnitBounds(uid);
    };

    if (btnAddUnit) {
      container.insertBefore(btn, btnAddUnit);
    } else {
      container.appendChild(btn);
    }
  });

  // Re-bind standard buttons
  bindUnitTabButtons();
}

/**
 * Highlight active unit button and dim inactive ones
 * @param {string} activeUnitId
 */
export function updateUnitTabStyles(activeUnitId) {
  const allUnitBtns = document.querySelectorAll('[data-unit-btn], [id^="unit-btn-"]');
  allUnitBtns.forEach(btn => {
    const unit = btn.getAttribute('data-unit-btn') || btn.id.replace('unit-btn-', '');
    if (unit === activeUnitId) {
      btn.className = 'px-3 py-1.5 rounded-xl text-xs font-semibold transition bg-sky-600 text-white shadow-sm border border-sky-500';
      btn.setAttribute('aria-selected', 'true');
    } else {
      btn.className = 'px-3 py-1.5 rounded-xl text-xs font-medium transition bg-slate-900 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700';
      btn.setAttribute('aria-selected', 'false');
    }
  });
}

/**
 * Render Active Unit into the Rich Inspection Card
 * @param {object} state - WorkspaceState
 */
export function renderActiveUnitCard(state) {
  const unit = getActiveUnit();
  if (!unit) return;

  const infoBadge = document.getElementById('info-badge');
  const infoMeta = document.getElementById('info-meta');
  const infoTitle = document.getElementById('info-title');
  const infoDesc = document.getElementById('info-desc');
  const infoTicketDetail = document.getElementById('info-ticket-detail');
  const infoSequenceSteps = document.getElementById('info-sequence-steps');
  const infoEveningText = document.getElementById('info-evening-text');
  const infoTicketTag = document.getElementById('info-ticket-tag');

  if (infoBadge) {
    infoBadge.textContent = unit.badge;
    infoBadge.className = `px-2.5 py-1 text-xs font-semibold rounded ${unit.badgeColor || 'bg-sky-500/20 text-sky-300 border border-sky-500/30'}`;
  }
  if (infoMeta) infoMeta.textContent = unit.meta || '';
  if (infoTitle) infoTitle.textContent = unit.name;
  if (infoDesc) infoDesc.textContent = unit.desc;

  if (infoTicketTag) {
    if (unit.id === 'ALL') {
      infoTicketTag.textContent = '全域核验就绪';
    } else if (unit.id === 'E' || unit.id === 'D') {
      infoTicketTag.textContent = '完全免票免约';
    } else if (unit.id === 'A' || unit.id === 'B') {
      infoTicketTag.textContent = '核心预约已锁定 ✅';
    } else {
      infoTicketTag.textContent = '门票充裕随买';
    }
  }

  // Verified Ticket & Reservation Policies
  if (infoTicketDetail) {
    let ticketHtml = '';
    if (unit.ticketInfo && unit.ticketInfo.length > 0) {
      ticketHtml += unit.ticketInfo.map(t => `<div class="text-slate-200 leading-relaxed font-sans">${t}</div>`).join('');
    }

    // Append Exertion & Senior Policies & Escape Valves
    ticketHtml += `
      <div class="mt-2 pt-2 border-t border-slate-700/80 space-y-1.5">
        <div class="text-amber-300 flex items-start gap-1">
          <span class="font-bold flex-shrink-0">👵 长辈优待：</span>
          <span>${getSeniorPolicyForUnit(unit.id)}</span>
        </div>
        <div class="text-sky-300 flex items-start gap-1">
          <span class="font-bold flex-shrink-0">🛡️ 体能安全阀门：</span>
          <span>${getEscapeValveForUnit(unit.id)}</span>
        </div>
      </div>
    `;

    infoTicketDetail.innerHTML = ticketHtml;
  }

  // Sequential Steps List (① ➔ ② ➔ ③...)
  if (infoSequenceSteps && unit.sequence) {
    infoSequenceSteps.innerHTML = unit.sequence.map((step, idx) => {
      const isLast = (idx === unit.sequence.length - 1);
      return `
        <div class="flex items-center gap-1.5 text-slate-300 py-0.5">
          <span class="text-cyan-400 font-semibold font-mono">${step}</span>
          ${!isLast ? '<span class="text-slate-500 text-[10px] ml-auto">➔</span>' : '<span class="text-emerald-400 text-[10px] ml-auto">🏁</span>'}
        </div>
      `;
    }).join('');
  }

  // Evening Retreat Notes
  if (infoEveningText) {
    infoEveningText.textContent = unit.evening || '回酒店后在文艺路、建设路吃老陕特色小馆，晚饭后在城墙环城公园散步。';
  }
}

/**
 * Render individual POI details into the Rich Inspection Card when clicked
 * @param {string} poiId
 * @param {object} poi
 */
export function renderPoiDetailCard(poiId, poi) {
  if (!poi) return;

  const infoBadge = document.getElementById('info-badge');
  const infoMeta = document.getElementById('info-meta');
  const infoTitle = document.getElementById('info-title');
  const infoDesc = document.getElementById('info-desc');
  const infoTicketDetail = document.getElementById('info-ticket-detail');
  const infoSequenceSteps = document.getElementById('info-sequence-steps');
  const infoEveningText = document.getElementById('info-evening-text');
  const infoTicketTag = document.getElementById('info-ticket-tag');

  if (infoBadge) {
    infoBadge.textContent = poi.badge || '📍 点位详情';
    infoBadge.className = `px-2.5 py-1 text-xs font-semibold rounded ${poi.badgeColor || 'bg-sky-500/20 text-sky-300 border border-sky-500/30'}`;
  }
  if (infoMeta) infoMeta.textContent = poi.distance || '';
  if (infoTitle) infoTitle.textContent = `${poi.step || ''} ${poi.name}`;
  if (infoDesc) infoDesc.textContent = poi.desc;

  if (infoTicketTag) {
    infoTicketTag.textContent = poi.ticket ? (poi.ticket.length > 8 ? poi.ticket.slice(0, 8) : poi.ticket) : '点位详情';
  }

  // Rich Ticket, Exertion, Senior & Escape Valves
  if (infoTicketDetail) {
    infoTicketDetail.innerHTML = `
      <div class="space-y-1.5">
        <div class="text-emerald-300"><strong>🎟️ 门票政策：</strong>${poi.ticket || '免费开放'}</div>
        <div class="text-cyan-300"><strong>📋 预约规则：</strong>${poi.reservation || '无需预约'}</div>
        <div class="text-amber-300"><strong>👵 长辈优待：</strong>${poi.senior || '65岁以上凭身份证免票'}</div>
        <div class="text-sky-300"><strong>🛡️ 体能安全阀门：</strong>${poi.tips || '随时可出站或就近叫车'}</div>
      </div>
    `;
  }

  // Sequence and spatial topological location
  if (infoSequenceSteps) {
    infoSequenceSteps.innerHTML = `
      <div class="text-slate-200"><strong>🧭 所属单元：</strong>${poi.unitId === 'HOTEL' ? '住宿基准原点 (云和夜泊)' : `单元 ${poi.unitId}`}</div>
      <div class="text-slate-300 mt-1"><strong>📍 顺序序号：</strong>第 ${poi.step || poi.orderIndex || 1} 站</div>
      <div class="text-slate-400 text-[11px] font-mono mt-0.5">GCJ-02: ${poi.lat.toFixed(6)}, ${poi.lng.toFixed(6)}</div>
    `;
  }

  // Evening Retreat Advice
  if (infoEveningText) {
    infoEveningText.textContent = poi.evening || '晚间建议返回文艺北路酒店附近用餐休整，泡脚放松。';
  }

  // Visual pulse on card to indicate update
  if (infoCard) {
    infoCard.classList.add('ring-2', 'ring-sky-400');
    setTimeout(() => infoCard.classList.remove('ring-2', 'ring-sky-400'), 800);
  }
}

/**
 * Render Sidebar POI List with Interactive Reorder (Up/Down), Edit, and Delete Actions
 * @param {object} state - WorkspaceState
 */
export function renderSidebarPoiList(state) {
  if (!poiListContainer) return;
  const activeUnitId = state.meta.activeUnitId || 'ALL';

  let poisToShow = [];
  if (activeUnitId === 'ALL') {
    poisToShow = Object.values(state.pois);
  } else if (state.units[activeUnitId]) {
    const targetUnit = state.units[activeUnitId];
    poisToShow = targetUnit.poiIds.map(id => state.pois[id]).filter(Boolean);
  }

  let html = '';

  // Basecamp hotel entry always pinned at top
  const base = state.basecamp;
  if (base) {
    html += `
      <div data-poi-card="hotel" class="p-2.5 rounded-xl bg-slate-900/90 border border-sky-500/40 flex items-center justify-between cursor-pointer hover:bg-slate-700/80 transition shadow-sm">
        <div class="flex items-center gap-2.5">
          <span class="w-7 h-7 rounded-full bg-sky-600 flex items-center justify-center text-sm shadow">🏨</span>
          <div>
            <div class="font-bold text-white text-xs flex items-center gap-1.5">
              <span>${base.name}</span>
              <span class="px-1.5 py-0.2 text-[9px] rounded bg-sky-500/20 text-sky-300">宿点</span>
            </div>
            <div class="text-[10px] text-slate-400">${base.address}</div>
          </div>
        </div>
        <span class="text-[10px] text-emerald-400 font-medium">基准原点</span>
      </div>
    `;
  }

  // POIs in unit with Interactive Reorder and Edit Actions
  poisToShow.forEach(poi => {
    html += `
      <div data-poi-card="${poi.id}" class="p-2.5 rounded-xl bg-slate-900/70 border border-slate-700/70 flex flex-col gap-2 cursor-pointer hover:bg-slate-700/80 transition shadow-sm">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <span class="w-7 h-7 rounded-full flex items-center justify-center text-sm shadow border border-white/20" style="background-color: ${poi.color}">
              ${poi.icon || '📍'}
            </span>
            <div>
              <div class="font-bold text-white text-xs flex items-center gap-1.5">
                <span class="text-sky-400 font-bold font-mono">${poi.step || poi.orderIndex}</span>
                <span>${poi.name}</span>
              </div>
              <div class="text-[10px] text-slate-400">${poi.distance}</div>
            </div>
          </div>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
            ${(poi.ticket || '').slice(0, 8)}
          </span>
        </div>

        <!-- 交互操作按钮工具栏 (上移、下移、编辑、删除) -->
        <div class="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-800/80" onclick="event.stopPropagation()">
          <button type="button" data-action="move-up" data-poi-id="${poi.id}" data-unit-id="${poi.unitId}" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-sky-300 text-[11px] border border-slate-700 transition" title="向上调整游览顺序">
            ▲ 上移
          </button>
          <button type="button" data-action="move-down" data-poi-id="${poi.id}" data-unit-id="${poi.unitId}" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-sky-300 text-[11px] border border-slate-700 transition" title="向下调整游览顺序">
            ▼ 下移
          </button>
          <button type="button" data-action="edit-poi" data-poi-id="${poi.id}" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-amber-300 text-[11px] border border-slate-700 transition" title="编辑点位属性">
            ✏️ 编辑
          </button>
          <button type="button" data-action="delete-poi" data-poi-id="${poi.id}" data-unit-id="${poi.unitId}" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300 text-[11px] border border-slate-700 transition" title="删除该点位">
            🗑️ 删除
          </button>
        </div>
      </div>
    `;
  });

  poiListContainer.innerHTML = html;

  // Bind click listener to each POI card
  poiListContainer.querySelectorAll('[data-poi-card]').forEach(card => {
    card.addEventListener('click', () => {
      const poiId = card.getAttribute('data-poi-card');
      if (poiId === 'hotel' && state.basecamp) {
        flyToPoi(state.basecamp.lat, state.basecamp.lng, 15.2);
        openPoiPopup('hotel');
        renderPoiDetailCard('hotel', state.basecamp);
      } else if (state.pois[poiId]) {
        const p = state.pois[poiId];
        flyToPoi(p.lat, p.lng, 15.2);
        openPoiPopup(poiId);
        renderPoiDetailCard(poiId, p);
      }
    });
  });

  // Bind Action Buttons (Move Up, Move Down, Edit, Delete)
  bindPoiActionButtons();
}

/**
 * Bind Action buttons in POI cards
 */
function bindPoiActionButtons() {
  if (!poiListContainer) return;

  // 1. Move Up
  poiListContainer.querySelectorAll('[data-action="move-up"]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const poiId = btn.getAttribute('data-poi-id');
      const unitId = btn.getAttribute('data-unit-id');
      const ws = getWorkspace();
      const unit = ws.units[unitId];
      if (!unit || !unit.poiIds) return;

      const idx = unit.poiIds.indexOf(poiId);
      if (idx > 0) {
        const newIds = [...unit.poiIds];
        const temp = newIds[idx];
        newIds[idx] = newIds[idx - 1];
        newIds[idx - 1] = temp;
        reorderPois(unitId, newIds);
      }
    };
  });

  // 2. Move Down
  poiListContainer.querySelectorAll('[data-action="move-down"]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const poiId = btn.getAttribute('data-poi-id');
      const unitId = btn.getAttribute('data-unit-id');
      const ws = getWorkspace();
      const unit = ws.units[unitId];
      if (!unit || !unit.poiIds) return;

      const idx = unit.poiIds.indexOf(poiId);
      if (idx >= 0 && idx < unit.poiIds.length - 1) {
        const newIds = [...unit.poiIds];
        const temp = newIds[idx];
        newIds[idx] = newIds[idx + 1];
        newIds[idx + 1] = temp;
        reorderPois(unitId, newIds);
      }
    };
  });

  // 3. Edit POI
  poiListContainer.querySelectorAll('[data-action="edit-poi"]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const poiId = btn.getAttribute('data-poi-id');
      openEditPoiModal(poiId);
    };
  });

  // 4. Delete POI
  poiListContainer.querySelectorAll('[data-action="delete-poi"]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const poiId = btn.getAttribute('data-poi-id');
      const unitId = btn.getAttribute('data-unit-id');
      const ws = getWorkspace();
      const poi = ws.pois[poiId];
      const poiName = poi ? poi.name : '该点位';
      if (confirm(`确定要从单元中删除点位【${poiName}】吗？`)) {
        deletePoi(unitId, poiId);
      }
    };
  });
}

function getSeniorPolicyForUnit(unitId) {
  switch (unitId) {
    case 'E': return '全平路无台阶，随走随歇，长辈舒适度极高。';
    case 'A': return '65周岁以上老人免门票（需预约），园区提供15元观光电瓶车。';
    case 'B': return '陕历博凭身份证直接入馆免票；大慈恩寺65岁免票；大悦城直梯直达露台。';
    case 'C': return '西安明城墙65周岁以上凭二代身份证直接刷证免票入园；广仁寺全平地。';
    case 'D': return '全园平坦林荫大道，空气清新，湖畔长椅充足，长辈休闲首选。';
    default: return '西安市各大公立景区对65周岁以上老人持有效身份证均享免门票优待。';
  }
}

function getEscapeValveForUnit(unitId) {
  switch (unitId) {
    case 'E': return '随时可出文昌门出城返回酒店，步行仅需5-10分钟，进退极度自如。';
    case 'A': return '兵马俑至丽山园设空调免费直达摆渡大巴；园区内观光车随招随停。';
    case 'B': return '大悦城4楼露台平视大雁塔0元免排队；不夜城沿线有多处地铁4号线站口可随时撤离。';
    case 'C': return '中途含光门遗址博物馆内设空调且有下城马道，若疲劳可随时提前下城打车！';
    case 'D': return '公园各主门均设正规出租车泊车点，距文艺路酒店仅2.5km，打车8分钟即达。';
    default: return '每个单元均设计闭环回溯动线，随时提供中途下撤或地铁直达返回方案。';
  }
}

// Global exposure
if (typeof window !== 'undefined') {
  window.AppUi = {
    initUi,
    updateUi,
    updateUnitTabStyles,
    renderActiveUnitCard,
    renderPoiDetailCard,
    renderSidebarPoiList,
    openAddPoiModal,
    closeAddPoiModal,
    openEditPoiModal,
    closeEditPoiModal,
    openSettingsModal,
    closeSettingsModal,
    openAddUnitModal,
    closeAddUnitModal,
    closeAllModals
  };
}
