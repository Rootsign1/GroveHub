/* ================================================================
   燃林 · GroveFit — Front-End Controller & UI Rendering
   Pure Vanilla JS (IIFE -> window.GroveFit.App), zero dependencies
   ================================================================ */

(function () {
  'use strict';

  const GroveFit = (window.GroveFit = window.GroveFit || {});

  /* ================================
     Inline Crisp SVG Library
     ================================ */
  const SVGS = {
    oak: (size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 20v-6.5" stroke="#6f5238" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="12" cy="9.5" r="5.2" fill="#57874b"/>
      <circle cx="8.2" cy="11.2" r="3.4" fill="#6b9c5c"/>
      <circle cx="15.8" cy="11.2" r="3.4" fill="#49753f"/>
    </svg>`,
    pine: (size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 20.5v-4.2" stroke="#6f5238" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M12 3.5l5.4 6.8H6.6L12 3.5Z" fill="#4c8c62"/>
      <path d="M12 7.8l6.6 8.5H5.4L12 7.8Z" fill="#427c55"/>
    </svg>`,
    maple: (size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 20.5v-5.5" stroke="#6f5238" stroke-width="2.1" stroke-linecap="round"/>
      <path d="M12 3.8l2.2 4.2 4.3-1.2-2.1 4.1 3.3 2.7-4.5.9-3.2 2.4-3.2-2.4-4.5-.9 3.3-2.7-2.1-4.1 4.3 1.2L12 3.8Z" fill="#cf5d47"/>
    </svg>`,
    sprout: (size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 20v-7.5" stroke="#5f7c50" stroke-width="2" stroke-linecap="round"/>
      <path d="M12 13c0-4.2-3.2-6.8-7-6.5.2 3.8 2.8 6.5 7 6.5Z" fill="#73ad54"/>
      <path d="M12 14.5c0-3.8 2.9-6.2 6.5-6-.2 3.4-2.5 6-6.5 6Z" fill="#4e805b"/>
    </svg>`,
    treeOutline: (size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 21v-5"/>
      <path d="M12 3l6 8h-3.5l4 5h-13l4-5H6l6-8Z"/>
    </svg>`,
    check: (size = 13) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
    chevronDown: (size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>`,
    plus: (size = 15) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    edit: (size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
    trash: (size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
    flame: (size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3c3 4 6 6.8 6 11a6 6 0 1 1-12 0c0-2.6 1.2-4.8 3-6.7 0 2 1 3.4 2.5 4-.4-2.8-.1-5.6 1.5-8.3Z"/></svg>`,
    clock: (size = 13) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>`
  };

  const INTENSITY_OPTIONS = [
    { id: 'light', label: '轻松' },
    { id: 'moderate', label: '中等' },
    { id: 'vigorous', label: '较高' },
    { id: 'max', label: '极高' }
  ];

  const INTENSITY_LABELS = {
    light: '轻松',
    moderate: '中等',
    vigorous: '较高',
    max: '极高'
  };

  const FALLBACK_MUSCLES = [
    { id: 'chest', name: '胸部', color: '#c86443', softBg: '#fbece6' },
    { id: 'back', name: '背部', color: '#4e805b', softBg: 'rgba(78, 128, 91, 0.13)' },
    { id: 'legs', name: '腿臀', color: '#8f6b3e', softBg: 'rgba(143, 107, 62, 0.13)' },
    { id: 'shoulders', name: '肩部', color: '#b57b3c', softBg: 'rgba(181, 123, 60, 0.14)' },
    { id: 'arms', name: '手臂', color: '#5f7d52', softBg: 'rgba(95, 125, 82, 0.13)' },
    { id: 'core', name: '核心', color: '#c4892f', softBg: 'rgba(196, 137, 47, 0.14)' },
    { id: 'cardio', name: '有氧 / HIIT', color: '#427c55', softBg: 'rgba(66, 124, 85, 0.13)' },
    { id: 'mobility', name: '拉伸恢复', color: '#6b8577', softBg: 'rgba(107, 133, 119, 0.14)' }
  ];

  const FALLBACK_SPECIES = {
    strength: { id: 'oak', name: '橡树', label: '无氧', color: '#57874b' },
    cardio: { id: 'pine', name: '苍松', label: '有氧', color: '#427c55' },
    mixed: { id: 'maple', name: '红枫', label: '混合', color: '#cf5d47' }
  };

  const WEEKDAY_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  /* ================================
     Utility Helpers
     ================================ */
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function clamp(min, max, val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, n));
  }

  function getParentHub() {
    try {
      if (window.parent && window.parent !== window && window.parent.GroveHub) {
        return window.parent.GroveHub;
      }
    } catch (_) {
      // Cross-origin frame safeguard
    }
    return null;
  }

  function getTodayStr() {
    if (GroveFit.Models && typeof GroveFit.Models.todayStr === 'function') {
      return GroveFit.Models.todayStr();
    }
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function parseDateStr(str) {
    if (GroveFit.Models && typeof GroveFit.Models.parseDateStr === 'function') {
      return GroveFit.Models.parseDateStr(str);
    }
    const parts = String(str || '').split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }

  function shiftDate(dateStr, deltaDays) {
    if (GroveFit.Models && typeof GroveFit.Models.shiftDate === 'function') {
      return GroveFit.Models.shiftDate(dateStr, deltaDays);
    }
    const d = parseDateStr(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getMonthKey(dateStr) {
    if (GroveFit.Models && typeof GroveFit.Models.getMonthKey === 'function') {
      return GroveFit.Models.getMonthKey(dateStr);
    }
    return String(dateStr || getTodayStr()).slice(0, 7);
  }

  function shiftMonthKey(monthKey, deltaMonths) {
    const [y, m] = String(monthKey).split('-').map(Number);
    const d = new Date(y, (m || 1) - 1 + deltaMonths, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatMonthCN(monthKey) {
    if (GroveFit.Models && typeof GroveFit.Models.formatMonthCN === 'function') {
      return GroveFit.Models.formatMonthCN(monthKey);
    }
    const [y, m] = String(monthKey).split('-').map(Number);
    return `${y}年${m}月`;
  }

  function formatDateBarLabel(dateStr) {
    const today = getTodayStr();
    const yesterday = shiftDate(today, -1);
    const d = parseDateStr(dateStr);
    const wd = WEEKDAY_CN[d.getDay()] || '';
    const md = `${d.getMonth() + 1}月${d.getDate()}日`;
    if (dateStr === today) return `今天 · ${md} ${wd}`;
    if (dateStr === yesterday) return `昨天 · ${md} ${wd}`;
    const sameYear = d.getFullYear() === parseDateStr(today).getFullYear();
    return sameYear ? `${md} ${wd}` : `${d.getFullYear()}年${md} ${wd}`;
  }

  function formatShortCNDate(dateStr) {
    const d = parseDateStr(dateStr);
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }

  function getMuscleList() {
    const mg = GroveFit.Models && GroveFit.Models.MUSCLE_GROUPS;
    if (Array.isArray(mg) && mg.length > 0) return mg;
    if (mg && typeof mg === 'object') {
      const vals = Object.values(mg).filter((x) => x && x.id);
      if (vals.length > 0) return vals;
    }
    return FALLBACK_MUSCLES;
  }

  function getMuscleInfo(muscleId) {
    const list = getMuscleList();
    return list.find((m) => m.id === muscleId) || {
      id: muscleId || 'other',
      name: muscleId || '训练',
      color: '#4e805b',
      softBg: 'rgba(78, 128, 91, 0.12)'
    };
  }

  function getSpeciesInfo(subTag) {
    const map = (GroveFit.Models && GroveFit.Models.GROVEDAY_SPECIES_MAP) || FALLBACK_SPECIES;
    return map[subTag] || map.strength || FALLBACK_SPECIES.strength;
  }

  function getSpeciesSvg(subTagOrSpeciesId, size = 20) {
    if (subTagOrSpeciesId === 'cardio' || subTagOrSpeciesId === 'pine') return SVGS.pine(size);
    if (subTagOrSpeciesId === 'mixed' || subTagOrSpeciesId === 'maple') return SVGS.maple(size);
    if (subTagOrSpeciesId === 'strength' || subTagOrSpeciesId === 'oak') return SVGS.oak(size);
    return SVGS.sprout(size);
  }

  function computeGrowthLevel(minutes, threshold = 20) {
    if (GroveFit.Models && typeof GroveFit.Models.computeGroveDayGrowthLevel === 'function') {
      return GroveFit.Models.computeGroveDayGrowthLevel(minutes, threshold);
    }
    if (minutes < threshold) return 0;
    return +Math.min(2.3, Math.max(1.0, 1.0 + Math.log(Math.max(1, minutes / threshold)) * 0.77)).toFixed(2);
  }

  function formatDaysAgo(daysAgo) {
    const n = Number(daysAgo);
    if (!Number.isFinite(n) || n <= 0) return '今天';
    if (n === 1) return '昨天';
    if (n === 2) return '前天';
    if (n < 30) return `${n}天前`;
    return `${Math.floor(n / 30)}个月前`;
  }

  function formatLastRecordText(rec, ex) {
    if (!rec) return '';
    const isCardio = (ex && ex.loadType === 'cardio') || (Number(rec.durationMin) > 0 && (!rec.reps || (ex && ex.loadType === 'cardio')));
    const isTimed = (ex && ex.loadType === 'timed') || rec.loadType === 'timed';
    const parts = [];
    if (isCardio && Number(rec.durationMin) > 0) {
      parts.push(`${Math.round(rec.durationMin)}分钟`);
    } else if (isTimed) {
      if (rec.sets) parts.push(`${rec.sets}组`);
      if (Number(rec.reps) > 0) parts.push(`${Math.round(rec.reps)}秒/组`);
    } else {
      if (rec.sets) parts.push(`${rec.sets}组`);
      if (Number(rec.loadKg) > 0 && Number(rec.reps) > 0) {
        parts.push(`${rec.loadKg}kg×${rec.reps}次`);
      } else if (Number(rec.reps) > 0) {
        parts.push(`${rec.reps}次/组`);
      }
    }
    if (rec.daysAgo != null) {
      parts.push(formatDaysAgo(rec.daysAgo));
    }
    return `上次: ${parts.join(' · ')}`;
  }

  function showToast(msg, variant = 'default') {
    const container = $('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast-item${variant === 'warm' ? ' is-warm' : ''}`;
    el.textContent = msg;
    container.appendChild(el);
    window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      window.setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }, 2600);
  }

  /* ================================
     Application State
     ================================ */
  const state = {
    inHub: false,
    activeView: 'today',
    selectedDate: getTodayStr(),
    statsMonthKey: getMonthKey(getTodayStr()),
    distSortBy: 'sets',
    profile: null,
    settings: null,
    currentLog: null,
    todayLogCache: null,
    allLogs: [],
    customExercises: [],
    expandedItemIds: new Set(),

    // Exercise picker state
    pickerFilter: 'all',
    pickerQuery: '',
    pickerRecentIds: [],
    pickerLastRecords: new Map(),
    pickerSelectedEx: null,
    pickerDraft: null,
    pickerLastRecForSelected: null,

    // GroveDay sync modal state
    gdPreview: null,
    gdSelectedSubTag: 'strength',

    // Stats chart state
    trendData: [],
    trendSelectedIdx: -1
  };

  let liveInputTimers = new Map();
  let appReady = false;
  let resolveAppReady = null;
  const appReadyPromise = new Promise((resolve) => {
    resolveAppReady = resolve;
  });

  /* ================================
     Modal Management
     ================================ */
  const MODAL_IDS = [
    'modal-picker',
    'modal-custom-ex',
    'modal-profile',
    'modal-duration',
    'modal-groveday',
    'modal-sync'
  ];

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add('hidden');
    const anyOpen = MODAL_IDS.some((mid) => {
      const m = $(mid);
      return m && !m.classList.contains('hidden');
    });
    if (!anyOpen) {
      document.body.classList.remove('modal-open');
    }
  }

  function closeTopmostModal() {
    for (let i = MODAL_IDS.length - 1; i >= 0; i--) {
      const m = $(MODAL_IDS[i]);
      if (m && !m.classList.contains('hidden')) {
        closeModal(MODAL_IDS[i]);
        return true;
      }
    }
    return false;
  }

  /* ================================
     Hub Summary & Integration
     ================================ */
  function buildTodaySummary() {
    const today = getTodayStr();
    const log = state.todayLogCache && state.todayLogCache.date === today ? state.todayLogCache : null;
    const items = log && Array.isArray(log.items) ? log.items : [];
    const totalKcal = log ? Math.round(Number(log.totalKcal) || 0) : 0;
    const totalSets = log ? (Number(log.totalSets) || 0) : 0;
    const estimatedMinutes = log
      ? Math.round(Number(log.customDurationMin != null && log.customDurationMin > 0 ? log.customDurationMin : log.estimatedMinutes) || 0)
      : 0;
    const inferredSubTag = log && log.inferredSubTag
      ? log.inferredSubTag
      : (GroveFit.Models && typeof GroveFit.Models.inferGroveDaySubTag === 'function'
        ? GroveFit.Models.inferGroveDaySubTag(items)
        : 'strength');
    const groveSyncedMinutes = log ? Math.round(Number(log.groveSyncedMinutes) || 0) : 0;

    return {
      date: today,
      totalKcal,
      totalSets,
      estimatedMinutes,
      itemCount: items.length,
      inferredSubTag,
      groveSyncedMinutes
    };
  }

  function notifyHubSummary() {
    const hub = getParentHub();
    if (hub && typeof hub.notifySummaryChanged === 'function') {
      try {
        hub.notifySummaryChanged('grovefit', buildTodaySummary());
      } catch (err) {
        console.warn('[GroveFit] notifySummaryChanged failed:', err);
      }
    }
  }

  function registerWithHub() {
    const hub = getParentHub();
    state.inHub = Boolean(hub);
    document.body.classList.toggle('in-hub', state.inHub);

    const standaloneBtn = $('btn-standalone-sync');
    if (standaloneBtn) {
      standaloneBtn.classList.toggle('hidden', state.inHub);
    }

    if (!hub || typeof hub.registerApp !== 'function') return;

    try {
      hub.registerApp('grovefit', {
        getTodaySummary: () => buildTodaySummary(),
        applySharedSyncConfig: (cfg) => {
          if (GroveFit.GistSync && typeof GroveFit.GistSync.applySharedConfig === 'function') {
            GroveFit.GistSync.applySharedConfig(cfg);
            updateStandaloneSyncUi();
          }
        },
        triggerCloudSync: async () => {
          await appReadyPromise;
          if (!GroveFit.GistSync || typeof GroveFit.GistSync.isConfigured !== 'function' || !GroveFit.GistSync.isConfigured()) {
            const st = GroveFit.GistSync && typeof GroveFit.GistSync.getState === 'function'
              ? GroveFit.GistSync.getState()
              : (GroveFit.GistSync && typeof GroveFit.GistSync.getStatus === 'function' ? GroveFit.GistSync.getStatus() : {});
            return Object.assign(
              { ok: false, skipped: true, configured: false, status: 'disconnected', lastError: '', error: '' },
              st
            );
          }
          try {
            const res = await GroveFit.GistSync.syncNow('hub');
            if (res && res.dataChanged) {
              await refreshAllData({ notifyHub: true });
            }
            updateStandaloneSyncUi();
            const st = typeof GroveFit.GistSync.getState === 'function'
              ? GroveFit.GistSync.getState()
              : GroveFit.GistSync.getStatus();
            if (st.status === 'synced') {
              return Object.assign(
                {},
                st,
                {
                  ok: true,
                  skipped: false,
                  dataChanged: Boolean(res && res.dataChanged),
                  error: ''
                }
              );
            }
            if (st.status === 'offline') {
              return Object.assign(
                {},
                st,
                {
                  ok: false,
                  skipped: false,
                  status: 'offline',
                  error: st.lastError || '当前处于离线状态'
                }
              );
            }
            return Object.assign(
              {},
              st,
              {
                ok: false,
                skipped: false,
                error: st.lastError || '燃林同步未完成'
              }
            );
          } catch (err) {
            updateStandaloneSyncUi();
            const st = GroveFit.GistSync
              ? (typeof GroveFit.GistSync.getState === 'function' ? GroveFit.GistSync.getState() : GroveFit.GistSync.getStatus())
              : { status: 'error', lastError: '' };
            const errMsg = (err && err.message) || st.lastError || '燃林同步失败，请稍后重试。';
            return Object.assign(
              {},
              st,
              {
                ok: false,
                skipped: false,
                status: st.status === 'offline' ? 'offline' : 'error',
                error: errMsg
              }
            );
          }
        }
      });
    } catch (err) {
      console.warn('[GroveFit] Hub registration failed:', err);
    }
  }

  /* ================================
     Data Loading & Refresh
     ================================ */
  async function refreshAllData(options = {}) {
    const today = getTodayStr();
    const [profile, settings, currentLog, todayLog, allLogs, customExercises] = await Promise.all([
      GroveFit.Storage.getProfile(),
      GroveFit.Storage.getSettings(),
      GroveFit.Storage.getWorkoutLog(state.selectedDate),
      state.selectedDate === today ? Promise.resolve(null) : GroveFit.Storage.getWorkoutLog(today),
      GroveFit.Storage.getAllWorkoutLogs(),
      GroveFit.Storage.getCustomExercises()
    ]);

    state.profile = profile || (GroveFit.Models && GroveFit.Models.DEFAULT_PROFILE) || {
      weightKg: 80,
      heightCm: 180,
      dailyCalorieGoal: 300,
      dailyMinutesGoal: 20,
      weightConfirmed: true
    };
    state.settings = settings || (GroveFit.Models && GroveFit.Models.DEFAULT_SETTINGS) || {
      calorieDisplayMode: 'total',
      showFormulaHint: true
    };
    state.currentLog = currentLog || null;
    state.todayLogCache = state.selectedDate === today ? currentLog : todayLog;
    state.allLogs = Array.isArray(allLogs) ? allLogs : [];
    state.customExercises = Array.isArray(customExercises) ? customExercises : [];

    renderHeader();
    if (state.activeView === 'today') {
      renderTodayView();
    } else {
      renderStatsView();
    }

    if (options.notifyHub !== false) {
      notifyHubSummary();
    }
  }

  function getCatalogExercise(exerciseId) {
    if (!GroveFit.Catalog || typeof GroveFit.Catalog.getById !== 'function') return null;
    return GroveFit.Catalog.getById(exerciseId, state.customExercises);
  }

  function getDisplayKcal(totalKcal, netKcal) {
    const mode = (state.settings && state.settings.calorieDisplayMode) || 'total';
    return Math.round(Number(mode === 'net' ? netKcal : totalKcal) || 0);
  }

  /* ================================
     Render: Header & Top Pills
     ================================ */
  function renderHeader() {
    const weight = Number(state.profile && state.profile.weightKg) || 80;
    const confirmed = Boolean(state.profile && state.profile.weightConfirmed);

    $('weight-pill-text').textContent = `${weight} kg`;
    $('weight-pill-dot').classList.toggle('hidden', confirmed);

    // GroveDay header pill reflects selectedDate's workout status
    const log = state.currentLog;
    const items = log && Array.isArray(log.items) ? log.items : [];
    const hasWorkouts = items.length > 0;
    const isSynced = Boolean(log && log.groveSyncedMinutes > 0);
    const syncedSubTag = (log && (log.groveSyncedSubTag || log.inferredSubTag)) || 'strength';
    const speciesInfo = getSpeciesInfo(syncedSubTag);

    const gdBtn = $('btn-sync-groveday');
    const gdIcon = $('groveday-pill-icon');
    const gdText = $('groveday-pill-text');

    gdBtn.classList.remove('is-ready', 'is-synced');
    if (isSynced) {
      gdBtn.classList.add('is-synced');
      gdIcon.innerHTML = getSpeciesSvg(syncedSubTag, 16);
      gdText.textContent = `已种${speciesInfo.name}`;
    } else if (hasWorkouts) {
      gdBtn.classList.add('is-ready');
      gdIcon.innerHTML = getSpeciesSvg(log.inferredSubTag || 'strength', 16);
      gdText.textContent = '同步到森屿';
    } else {
      gdIcon.innerHTML = SVGS.treeOutline(14);
      gdText.textContent = '同步到森屿';
    }

    updateStandaloneSyncUi();
  }

  function updateStandaloneSyncUi() {
    const dot = $('sync-status-dot');
    if (!dot || !GroveFit.GistSync) return;
    const st = GroveFit.GistSync.getStatus ? GroveFit.GistSync.getStatus() : { status: 'disconnected' };
    dot.className = 'status-dot';
    if (st.status === 'synced' || st.status === 'idle') dot.classList.add('is-synced');
    else if (st.status === 'syncing') dot.classList.add('is-syncing');
    else if (st.status === 'error') dot.classList.add('is-error');
  }

  /* ================================
     Render: View 1 (今日记录)
     ================================ */
  function renderTodayView() {
    const today = getTodayStr();
    const isToday = state.selectedDate === today;
    const log = state.currentLog;
    const items = log && Array.isArray(log.items) ? log.items : [];
    const hasWorkouts = items.length > 0;

    // Date switcher bar
    $('date-display-text').textContent = formatDateBarLabel(state.selectedDate);
    $('date-native-input').value = state.selectedDate;
    $('date-native-input').max = today;
    $('btn-date-next').disabled = state.selectedDate >= today;
    $('btn-date-today').classList.toggle('hidden', isToday);

    // One-time weight hint banner
    const weightBanner = $('weight-hint-banner');
    weightBanner.classList.toggle('hidden', Boolean(state.profile && state.profile.weightConfirmed));

    // Hero Calorie Card
    const kcalMode = (state.settings && state.settings.calorieDisplayMode) || 'total';
    const totalKcal = log ? Math.round(Number(log.totalKcal) || 0) : 0;
    const totalNetKcal = log ? Math.round(Number(log.totalNetKcal) || 0) : 0;
    const primaryKcal = kcalMode === 'net' ? totalNetKcal : totalKcal;
    const goalKcal = Math.max(50, Number(state.profile && state.profile.dailyCalorieGoal) || 300);
    const pct = Math.round((primaryKcal / goalKcal) * 100);
    const clampedPct = Math.min(100, Math.max(0, pct));

    $('hero-date-label').textContent = isToday ? '今日预估消耗' : `${formatShortCNDate(state.selectedDate)} 预估消耗`;
    $('btn-kcal-mode').textContent = kcalMode === 'net' ? '净活动消耗' : '总消耗';

    const heroNum = $('hero-kcal-num');
    heroNum.textContent = String(primaryKcal);
    heroNum.classList.toggle('is-zero', primaryKcal <= 0);

    $('hero-net-sub').textContent = kcalMode === 'net'
      ? `含基础代谢总消耗 ${totalKcal} kcal`
      : `净活动消耗 ${totalNetKcal} kcal · 体重 ${state.profile.weightKg || 80} kg`;

    // Species Badge
    const spBadge = $('hero-species-badge');
    const spIcon = $('hero-species-icon');
    const spName = $('hero-species-name');
    const spSub = $('hero-species-sub');
    spBadge.className = 'species-badge';

    if (hasWorkouts) {
      const subTag = (log && log.inferredSubTag) || 'strength';
      const sp = getSpeciesInfo(subTag);
      spBadge.classList.add(`sp-${subTag}`);
      spIcon.innerHTML = getSpeciesSvg(subTag, 24);
      spName.textContent = `森屿树种 · ${sp.name}`;
      spSub.textContent = subTag === 'mixed'
        ? '力量 + 有氧混合 → 红枫'
        : (subTag === 'cardio' ? '纯有氧训练 → 苍松' : '纯力量无氧 → 橡树');
    } else {
      spIcon.innerHTML = SVGS.sprout(22);
      spName.textContent = '待记录动作';
      spSub.textContent = '无氧橡树 · 有氧苍松 · 混合红枫';
    }

    // Goal Progress
    $('hero-goal-label').textContent = `每日目标 ${primaryKcal} / ${goalKcal} kcal`;
    const pctEl = $('hero-goal-pct');
    pctEl.textContent = pct >= 100 ? `${pct}% · 已达标` : `${pct}%`;
    pctEl.classList.toggle('is-reached', pct >= 100);
    $('hero-goal-bar').style.width = `${clampedPct}%`;
    $('hero-goal-track').setAttribute('aria-valuenow', String(clampedPct));

    // Metrics Strip
    const totalSets = log ? (Number(log.totalSets) || 0) : 0;
    const estMins = log ? Math.round(Number(log.estimatedMinutes) || 0) : 0;
    const hasCustomDur = Boolean(log && log.customDurationMin != null && Number(log.customDurationMin) > 0);
    const displayMins = hasCustomDur ? Math.round(Number(log.customDurationMin)) : estMins;

    $('hero-sets-num').textContent = `${totalSets} 组`;
    $('hero-items-sub').textContent = `${items.length} 个动作`;

    $('hero-duration-num').textContent = `${displayMins} 分钟`;
    $('hero-duration-sub').textContent = hasCustomDur
      ? `手动设定（估算 ${estMins} 分）`
      : (hasWorkouts ? '自动估算 · 点击微调' : '记录动作后自动估算');

    const isSynced = Boolean(log && log.groveSyncedMinutes > 0);
    const syncedSp = getSpeciesInfo((log && (log.groveSyncedSubTag || log.inferredSubTag)) || 'strength');
    $('hero-sync-state').textContent = isSynced ? `已种${syncedSp.name}` : (hasWorkouts ? '待同步种树' : '未同步');
    $('hero-sync-sub').textContent = isSynced
      ? `已写入 ${log.groveSyncedMinutes} 分钟`
      : (displayMins >= 20 ? '已满 20 分钟 · 可长成大树' : '满 20 分钟长成大树');

    // Hero Secondary Sync Button
    const heroSyncBtn = $('btn-hero-groveday');
    const heroSyncIcon = $('hero-groveday-btn-icon');
    const heroSyncText = $('hero-groveday-btn-text');
    heroSyncBtn.classList.toggle('hidden', !hasWorkouts);
    heroSyncBtn.classList.toggle('is-synced-btn', isSynced);
    if (hasWorkouts) {
      heroSyncIcon.innerHTML = isSynced ? SVGS.check(15) : SVGS.treeOutline(15);
      heroSyncText.textContent = isSynced ? `更新森屿（${syncedSp.name}）` : '同步到森屿';
    }

    // Logged Exercises List vs Empty State
    $('workout-list-head').classList.toggle('hidden', !hasWorkouts);
    $('workout-empty').classList.toggle('hidden', hasWorkouts);
    $('workout-list-title').textContent = isToday ? '今日动作清单' : `${formatShortCNDate(state.selectedDate)} 动作清单`;
    $('workout-count-badge').textContent = String(items.length);
    $('empty-title').textContent = isToday ? '今天还没有训练记录' : `${formatShortCNDate(state.selectedDate)} 还没有训练记录`;

    renderWorkoutList(items);
  }

  function buildItemSpecSummary(item) {
    const isCardio = item.loadType === 'cardio';
    const intLabel = INTENSITY_LABELS[item.intensity] || '中等';
    if (isCardio) {
      if (Number(item.durationMin) > 0) {
        return `持续 ${Math.round(item.durationMin)} 分钟 · ${intLabel}强度`;
      }
      return `${item.sets || 1} 组间歇 · 约 ${item.estimatedMinutes || 1} 分钟 · ${intLabel}强度`;
    }
    if (item.loadType === 'timed') {
      const workSec = Number(item.workSecPerSet) || 45;
      const restSec = Number(item.restSecPerSet) || 45;
      return `每组 ${workSec} 秒 · 休 ${restSec}s · ${intLabel}强度`;
    }
    const parts = [];
    if (item.loadType === 'weighted' && Number(item.loadKg) > 0) {
      parts.push(`${item.loadKg} kg × ${item.reps || 10} 次/组`);
    } else if (Number(item.loadKg) > 0) {
      parts.push(`负重 ${item.loadKg} kg × ${item.reps || 10} 次/组`);
    } else {
      parts.push(`自重 ${item.reps || 12} 次/组`);
    }
    if (Number(item.restSecPerSet) > 0) {
      parts.push(`休 ${Math.round(item.restSecPerSet)}s`);
    }
    parts.push(`${intLabel}`);
    return parts.join(' · ');
  }

  function buildBreakdownHtml(item) {
    const ex = getCatalogExercise(item.exerciseId);
    let bd = item.breakdown;
    if (!bd && GroveFit.CalorieEngine && typeof GroveFit.CalorieEngine.calculateItem === 'function') {
      const calc = GroveFit.CalorieEngine.calculateItem(item, ex || item, state.profile);
      bd = calc && calc.breakdown;
    }

    const weightKg = (bd && bd.weightKg) || (state.profile && state.profile.weightKg) || 80;
    let summaryLine = '';
    let subFormulaLine = '';

    if (bd && bd.formulaText) {
      summaryLine = escapeHtml(bd.formulaText);
      if (bd.isCustomOverride) {
        subFormulaLine = `自定义参数 · 估算耗时 ${item.estimatedMinutes || 1} 分钟`;
      } else {
        const workPart = `有效做功 ${bd.workKcal || 0} kcal`;
        const restPart = Number(bd.restKcal) > 0 ? ` + 组间维持 ${bd.restKcal} kcal` : '';
        subFormulaLine = `${workPart}${restPart} · 估算耗时 ${item.estimatedMinutes || 1} 分钟（ACSM METs 公式：MET × 3.5 × 体重 / 200 × 分钟）`;
      }
    } else if (ex && Number(ex.customKcalPerSet) > 0) {
      summaryLine = `自定义单组消耗 ${ex.customKcalPerSet} kcal/组 × ${item.sets} 组 → 总消耗 ${item.kcal} kcal`;
    } else {
      summaryLine = `体重 ${weightKg} kg · 估算 ${item.estimatedMinutes || 1} 分钟 → 总消耗 ${item.kcal} kcal（净活动消耗 ${item.netKcal} kcal）`;
    }

    const formulaLine = subFormulaLine
      ? `<div class="breakdown-formula">${escapeHtml(subFormulaLine)}</div>`
      : '';

    return `
      <div class="breakdown-box" data-breakdown-for="${escapeHtml(item.id)}">
        <div class="breakdown-title">${SVGS.flame(13)}<span>透明热量消耗估算</span></div>
        <div class="breakdown-text">${summaryLine}</div>
        ${formulaLine}
      </div>
    `;
  }

  function renderWorkoutList(items) {
    const container = $('workout-list');
    if (!items || items.length === 0) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = items.map((item) => {
      const mg = getMuscleInfo(item.muscleGroup);
      const isCardio = item.loadType === 'cardio';
      const isDurationMode = isCardio && Number(item.durationMin) > 0;
      const isExpanded = state.expandedItemIds.has(item.id);
      const dispKcal = getDisplayKcal(item.kcal, item.netKcal);
      const kcalUnitLabel = (state.settings && state.settings.calorieDisplayMode === 'net') ? '净 kcal' : 'kcal';
      const typeTagClass = item.exerciseType === 'cardio' ? 'tag-type-cardio' : 'tag-type-strength';
      const typeTagText = item.exerciseType === 'cardio' ? '有氧' : '力量';

      // Quick stepper HTML
      let stepperHtml = '';
      if (isCardio && isDurationMode) {
        const mins = Math.max(1, Math.round(Number(item.durationMin) || 20));
        stepperHtml = `
          <div class="quick-stepper" aria-label="快捷调整分钟">
            <button type="button" class="qs-btn" data-action="step-duration" data-item-id="${escapeHtml(item.id)}" data-delta="-5" ${mins <= 1 ? 'disabled' : ''}>-5</button>
            <span class="qs-val" data-stepper-val="${escapeHtml(item.id)}">${mins} 分钟</span>
            <button type="button" class="qs-btn" data-action="step-duration" data-item-id="${escapeHtml(item.id)}" data-delta="5">+5</button>
          </div>
        `;
      } else {
        const sets = Math.max(1, Math.round(Number(item.sets) || 1));
        stepperHtml = `
          <div class="quick-stepper" aria-label="快捷调整组数">
            <button type="button" class="qs-btn" data-action="step-sets" data-item-id="${escapeHtml(item.id)}" data-delta="-1" ${sets <= 1 ? 'disabled' : ''}>-</button>
            <span class="qs-val" data-stepper-val="${escapeHtml(item.id)}">${sets} 组</span>
            <button type="button" class="qs-btn" data-action="step-sets" data-item-id="${escapeHtml(item.id)}" data-delta="1">+</button>
          </div>
        `;
      }

      // Drawer fine-tuning controls
      let drawerControlsHtml = '';
      if (isExpanded) {
        const intensityBtns = INTENSITY_OPTIONS.map((opt) => `
          <button type="button" class="intensity-btn${(item.intensity || 'moderate') === opt.id ? ' is-active' : ''}"
            data-action="set-intensity" data-item-id="${escapeHtml(item.id)}" data-intensity="${opt.id}">
            ${opt.label}
          </button>
        `).join('');

        let specificFields = '';
        if (isCardio) {
          specificFields = `
            <div class="drawer-field is-full">
              <div class="cardio-mode-row">
                <span>有氧记录方式</span>
                <div class="mini-seg">
                  <button type="button" class="mini-seg-btn${isDurationMode ? ' is-active' : ''}" data-action="cardio-mode" data-item-id="${escapeHtml(item.id)}" data-mode="duration">按分钟</button>
                  <button type="button" class="mini-seg-btn${!isDurationMode ? ' is-active' : ''}" data-action="cardio-mode" data-item-id="${escapeHtml(item.id)}" data-mode="sets">按组数</button>
                </div>
              </div>
            </div>
            ${isDurationMode ? `
              <div class="drawer-field">
                <label class="drawer-label">持续时长 (分钟)</label>
                <div class="compact-stepper">
                  <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="durationMin" data-delta="-1">-1</button>
                  <input type="number" class="form-input" data-live-field="durationMin" data-item-id="${escapeHtml(item.id)}" min="1" max="480" value="${Math.round(Number(item.durationMin) || 20)}">
                  <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="durationMin" data-delta="1">+1</button>
                </div>
              </div>
            ` : `
              <div class="drawer-field">
                <label class="drawer-label">完成组数 (组)</label>
                <div class="compact-stepper">
                  <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="sets" data-delta="-1">-1</button>
                  <input type="number" class="form-input" data-live-field="sets" data-item-id="${escapeHtml(item.id)}" min="1" max="99" value="${Math.round(Number(item.sets) || 1)}">
                  <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="sets" data-delta="1">+1</button>
                </div>
              </div>
            `}
          `;
        } else if (item.loadType === 'timed') {
          specificFields = `
            <div class="drawer-field">
              <label class="drawer-label">单组时长 (秒)</label>
              <div class="compact-stepper">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="workSecPerSet" data-delta="-10">-10</button>
                <input type="number" class="form-input" data-live-field="workSecPerSet" data-item-id="${escapeHtml(item.id)}" min="5" max="600" value="${Math.round(Number(item.workSecPerSet) || 45)}">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="workSecPerSet" data-delta="10">+10</button>
              </div>
            </div>
            <div class="drawer-field">
              <label class="drawer-label">组间休息 (秒)</label>
              <div class="compact-stepper">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="restSecPerSet" data-delta="-15">-15</button>
                <input type="number" class="form-input" data-live-field="restSecPerSet" data-item-id="${escapeHtml(item.id)}" min="0" max="600" value="${Math.round(Number(item.restSecPerSet) || 45)}">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="restSecPerSet" data-delta="15">+15</button>
              </div>
            </div>
          `;
        } else {
          const isWeighted = item.loadType === 'weighted';
          specificFields = `
            <div class="drawer-field">
              <label class="drawer-label">每组次数 (次)</label>
              <div class="compact-stepper">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="reps" data-delta="-1">-1</button>
                <input type="number" class="form-input" data-live-field="reps" data-item-id="${escapeHtml(item.id)}" min="1" max="200" value="${Math.round(Number(item.reps) || 10)}">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="reps" data-delta="1">+1</button>
              </div>
            </div>
            <div class="drawer-field">
              <label class="drawer-label">${isWeighted ? '负重 (kg)' : '附加负重 (kg，可选)'}</label>
              <div class="compact-stepper">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="loadKg" data-delta="-2.5">-2.5</button>
                <input type="number" class="form-input" data-live-field="loadKg" data-item-id="${escapeHtml(item.id)}" min="0" max="500" step="0.5" value="${Number(item.loadKg) || 0}">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="loadKg" data-delta="2.5">+2.5</button>
              </div>
            </div>
            <div class="drawer-field">
              <label class="drawer-label">组间休息 (秒)</label>
              <div class="compact-stepper">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="restSecPerSet" data-delta="-15">-15</button>
                <input type="number" class="form-input" data-live-field="restSecPerSet" data-item-id="${escapeHtml(item.id)}" min="0" max="600" value="${Math.round(Number(item.restSecPerSet) || 60)}">
                <button type="button" class="mini-step-btn" data-action="nudge-field" data-item-id="${escapeHtml(item.id)}" data-field="restSecPerSet" data-delta="15">+15</button>
              </div>
            </div>
          `;
        }

        drawerControlsHtml = `
          <div class="ex-drawer">
            <div class="drawer-grid">
              ${specificFields}
              <div class="drawer-field${isCardio ? '' : ' is-full'}">
                <span class="drawer-label">运动强度</span>
                <div class="intensity-group">${intensityBtns}</div>
              </div>
            </div>
            ${buildBreakdownHtml(item)}
            <div class="drawer-footer">
              <input type="text" class="drawer-note-input" data-live-note="1" data-item-id="${escapeHtml(item.id)}" maxlength="120"
                placeholder="动作备注（如：最后一组力竭、热身顺利）" value="${escapeHtml(item.note || '')}">
              <button type="button" class="btn-danger-ghost btn-xs" data-action="delete-item" data-item-id="${escapeHtml(item.id)}">
                ${SVGS.trash(13)}<span>删除动作</span>
              </button>
            </div>
          </div>
        `;
      }

      const toggleLabel = isCardio ? '微调时长 / 强度 · 查看消耗公式' : '微调次数 / 负重 · 查看消耗公式';

      return `
        <article class="exercise-card${isExpanded ? ' is-expanded' : ''}" data-card-id="${escapeHtml(item.id)}">
          <div class="ex-card-main">
            <div class="ex-card-info">
              <div class="ex-card-title-row">
                <span class="ex-card-name">${escapeHtml(item.name)}</span>
                <span class="tag-pill" style="background:${escapeHtml(mg.softBg)};color:${escapeHtml(mg.color)};">${escapeHtml(mg.name)}</span>
                <span class="tag-pill ${typeTagClass}">${typeTagText}</span>
              </div>
              <div class="ex-card-spec" data-spec-for="${escapeHtml(item.id)}">${escapeHtml(buildItemSpecSummary(item))}</div>
            </div>
            <div class="ex-card-controls">
              <div class="ex-kcal-readout">
                <span class="ex-kcal-num" data-kcal-for="${escapeHtml(item.id)}">${dispKcal}</span>
                <span class="ex-kcal-unit">${kcalUnitLabel}</span>
              </div>
              ${stepperHtml}
            </div>
          </div>
          <button type="button" class="ex-drawer-toggle" data-action="toggle-drawer" data-item-id="${escapeHtml(item.id)}" aria-expanded="${isExpanded ? 'true' : 'false'}">
            <span>${isExpanded ? '收起微调与公式' : toggleLabel}</span>
            ${SVGS.chevronDown(14)}
          </button>
          ${drawerControlsHtml}
        </article>
      `;
    }).join('');
  }

  /* ================================
     Live Mutation Helpers for Items
     ================================ */
  async function mutateWorkoutItem(itemId, patch, options = {}) {
    if (!state.currentLog) return;
    const updatedLog = await GroveFit.Storage.updateWorkoutItem(state.selectedDate, itemId, patch);
    state.currentLog = updatedLog;
    if (state.selectedDate === getTodayStr()) {
      state.todayLogCache = updatedLog;
    }
    state.allLogs = await GroveFit.Storage.getAllWorkoutLogs();

    if (options.inPlaceOnly && updatedLog && Array.isArray(updatedLog.items)) {
      const updatedItem = updatedLog.items.find((x) => x.id === itemId);
      if (updatedItem) {
        const kcalEl = document.querySelector(`[data-kcal-for="${CSS.escape(itemId)}"]`);
        if (kcalEl) kcalEl.textContent = String(getDisplayKcal(updatedItem.kcal, updatedItem.netKcal));
        const specEl = document.querySelector(`[data-spec-for="${CSS.escape(itemId)}"]`);
        if (specEl) specEl.textContent = buildItemSpecSummary(updatedItem);
        const bdEl = document.querySelector(`[data-breakdown-for="${CSS.escape(itemId)}"]`);
        if (bdEl) bdEl.outerHTML = buildBreakdownHtml(updatedItem);
        const stepValEl = document.querySelector(`[data-stepper-val="${CSS.escape(itemId)}"]`);
        if (stepValEl) {
          if (updatedItem.loadType === 'cardio' && Number(updatedItem.durationMin) > 0) {
            stepValEl.textContent = `${Math.round(updatedItem.durationMin)} 分钟`;
          } else {
            stepValEl.textContent = `${Math.round(updatedItem.sets || 1)} 组`;
          }
        }
      }
      // Refresh hero & header numbers without destroying focused inputs inside card list
      renderHeader();
      updateHeroOnly();
      notifyHubSummary();
      return;
    }

    renderHeader();
    renderTodayView();
    notifyHubSummary();
  }

  function updateHeroOnly() {
    const today = getTodayStr();
    const isToday = state.selectedDate === today;
    const log = state.currentLog;
    const items = log && Array.isArray(log.items) ? log.items : [];
    const hasWorkouts = items.length > 0;
    const kcalMode = (state.settings && state.settings.calorieDisplayMode) || 'total';
    const totalKcal = log ? Math.round(Number(log.totalKcal) || 0) : 0;
    const totalNetKcal = log ? Math.round(Number(log.totalNetKcal) || 0) : 0;
    const primaryKcal = kcalMode === 'net' ? totalNetKcal : totalKcal;
    const goalKcal = Math.max(50, Number(state.profile && state.profile.dailyCalorieGoal) || 300);
    const pct = Math.round((primaryKcal / goalKcal) * 100);
    const clampedPct = Math.min(100, Math.max(0, pct));

    const heroNum = $('hero-kcal-num');
    heroNum.textContent = String(primaryKcal);
    heroNum.classList.toggle('is-zero', primaryKcal <= 0);
    $('hero-net-sub').textContent = kcalMode === 'net'
      ? `含基础代谢总消耗 ${totalKcal} kcal`
      : `净活动消耗 ${totalNetKcal} kcal · 体重 ${state.profile.weightKg || 80} kg`;
    $('hero-goal-label').textContent = `每日目标 ${primaryKcal} / ${goalKcal} kcal`;
    const pctEl = $('hero-goal-pct');
    pctEl.textContent = pct >= 100 ? `${pct}% · 已达标` : `${pct}%`;
    pctEl.classList.toggle('is-reached', pct >= 100);
    $('hero-goal-bar').style.width = `${clampedPct}%`;
    $('hero-goal-track').setAttribute('aria-valuenow', String(clampedPct));

    const totalSets = log ? (Number(log.totalSets) || 0) : 0;
    const estMins = log ? Math.round(Number(log.estimatedMinutes) || 0) : 0;
    const hasCustomDur = Boolean(log && log.customDurationMin != null && Number(log.customDurationMin) > 0);
    const displayMins = hasCustomDur ? Math.round(Number(log.customDurationMin)) : estMins;
    $('hero-sets-num').textContent = `${totalSets} 组`;
    $('hero-items-sub').textContent = `${items.length} 个动作`;
    $('hero-duration-num').textContent = `${displayMins} 分钟`;
    $('hero-duration-sub').textContent = hasCustomDur
      ? `手动设定（估算 ${estMins} 分）`
      : (hasWorkouts ? '自动估算 · 点击微调' : '记录动作后自动估算');
    if (isToday && !log) {
      $('hero-kcal-num').textContent = '0';
    }
  }

  /* ================================
     Render: View 2 (训练统计)
     ================================ */
  function renderStatsView() {
    const today = getTodayStr();
    const allLogs = state.allLogs || [];

    // 1. 4 KPI Cards
    const summary = GroveFit.Stats && typeof GroveFit.Stats.computeSummary === 'function'
      ? GroveFit.Stats.computeSummary(allLogs, today)
      : { totalWorkoutDays: 0, monthKcal: 0, monthSets: 0, monthWorkouts: 0, totalKcal: 0, totalSets: 0, activeStreakWeeks: 0, currentStreakDays: 0, avgKcalPerWorkout: 0 };

    $('kpi-days').innerHTML = `${summary.totalWorkoutDays || 0} <small>天</small>`;
    $('kpi-total-kcal').textContent = `累计消耗 ${Math.round(summary.totalKcal || 0)} kcal`;

    $('kpi-month-kcal').innerHTML = `${Math.round(summary.monthKcal || 0)} <small>kcal</small>`;
    $('kpi-month-workouts').textContent = `本月 ${summary.monthWorkouts || 0} 次训练`;

    $('kpi-month-sets').innerHTML = `${summary.monthSets || 0} <small>组</small>`;
    $('kpi-avg-kcal').textContent = `均次消耗 ${Math.round(summary.avgKcalPerWorkout || 0)} kcal`;

    if (summary.activeStreakWeeks > 0) {
      $('kpi-streak').innerHTML = `${summary.activeStreakWeeks} <small>周</small>`;
      $('kpi-streak-sub').textContent = summary.currentStreakDays > 0
        ? `当前连续 ${summary.currentStreakDays} 天打卡`
        : '每周保持规律律动';
    } else {
      $('kpi-streak').innerHTML = `${summary.currentStreakDays || 0} <small>天</small>`;
      $('kpi-streak-sub').textContent = summary.currentStreakDays > 0 ? '温和积累中' : '开始你的第一次记录';
    }

    // 2. Month Calendar Heatmap
    renderHeatmap(allLogs, state.statsMonthKey, today);

    // 3. 14-Day Calorie Trend SVG Bar Chart
    renderTrendChart(allLogs, today);

    // 4. 30-Day Muscle Group Distribution
    renderMuscleDistribution(allLogs, today);
  }

  function renderHeatmap(allLogs, monthKey, today) {
    $('cal-month-label').textContent = formatMonthCN(monthKey);
    const currentMonthKey = getMonthKey(today);
    $('btn-cal-next').disabled = monthKey >= currentMonthKey;

    const cells = GroveFit.Stats && typeof GroveFit.Stats.computeMonthHeatmap === 'function'
      ? GroveFit.Stats.computeMonthHeatmap(allLogs, monthKey)
      : [];

    const grid = $('heatmap-grid');
    if (!cells.length) {
      grid.innerHTML = '<div class="stats-empty-hint" style="grid-column:1/-1;">暂无日历数据</div>';
      return;
    }

    // Align day 1 to Monday-first column (0..6)
    const firstDate = parseDateStr(`${monthKey}-01`);
    const mondayOffset = (firstDate.getDay() + 6) % 7;

    let html = '';
    for (let i = 0; i < mondayOffset; i++) {
      html += '<div class="hm-pad" aria-hidden="true"></div>';
    }

    for (const c of cells) {
      const lv = clamp(0, 4, Number(c.level) || 0);
      const isToday = c.date === today;
      const isFuture = c.date > today;
      const hasLog = Number(c.kcal) > 0 || Number(c.sets) > 0 || Number(c.workouts) > 0;
      const spDot = hasLog && c.subTag ? `<span class="hm-sp-dot sp-${escapeHtml(c.subTag)}" aria-hidden="true"></span>` : '';
      const tip = hasLog
        ? `${c.date}：消耗 ${Math.round(c.kcal || 0)} kcal · ${c.sets || 0} 组（点击跳转）`
        : `${c.date}：无记录（点击补录）`;

      html += `
        <button type="button" class="hm-cell lv-${lv}${isToday ? ' is-today' : ''}${isFuture ? ' is-future' : ''}"
          data-jump-date="${escapeHtml(c.date)}" title="${escapeHtml(tip)}" ${isFuture ? 'disabled' : ''}>
          ${spDot}
          <span class="hm-day">${c.day}</span>
          ${hasLog ? `<span class="hm-kcal">${Math.round(c.kcal || 0)}</span>` : ''}
        </button>
      `;
    }

    grid.innerHTML = html;
  }

  function renderTrendChart(allLogs, today) {
    const wrap = $('trend-chart-wrap');
    const tooltip = $('trend-tooltip');
    const data = GroveFit.Stats && typeof GroveFit.Stats.computeDailyTrend === 'function'
      ? GroveFit.Stats.computeDailyTrend(allLogs, 14, today)
      : [];

    state.trendData = data;
    if (!data.length) {
      wrap.innerHTML = '<div class="stats-empty-hint">暂无近 14 天趋势数据</div>';
      return;
    }

    const goalKcal = Math.max(50, Number(state.profile && state.profile.dailyCalorieGoal) || 300);
    const maxDataKcal = data.reduce((acc, d) => Math.max(acc, Number(d.kcal) || 0), 0);
    const yMax = Math.max(goalKcal * 1.15, maxDataKcal * 1.15, 100);
    const yCeil = Math.ceil(yMax / 50) * 50;

    const W = 640;
    const H = 214;
    const padL = 42;
    const padR = 14;
    const padT = 22;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const stepX = plotW / data.length;
    const barW = Math.min(26, stepX * 0.56);

    const yFor = (val) => padT + plotH - (Math.max(0, val) / yCeil) * plotH;

    // Precompute bar layout & value-label boxes for collision-free goal badge placement
    const barLayouts = data.map((d, idx) => {
      const kcal = Math.round(Number(d.kcal) || 0);
      const xCenter = padL + idx * stepX + stepX / 2;
      const x = xCenter - barW / 2;
      const barH = kcal > 0 ? Math.max(4, (kcal / yCeil) * plotH) : 2;
      const y = padT + plotH - barH;
      return { d, idx, kcal, xCenter, x, barH, y };
    });

    // Horizontal grid lines (0, 50%, 100%)
    const gridTicks = [0, Math.round(yCeil / 2), yCeil];
    const gridHtml = gridTicks.map((t) => {
      const y = yFor(t);
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"
          stroke="rgba(74, 102, 80, 0.13)" stroke-dasharray="${t === 0 ? 'none' : '3 4'}" stroke-width="1"/>
        <text x="${padL - 7}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#849386">${t}</text>
      `;
    }).join('');

    // Daily goal dashed reference line + collision-free pill badge (default left-aligned)
    const goalY = yFor(goalKcal);
    let goalDashHtml = '';
    let goalBadgeHtml = '';
    if (goalKcal <= yCeil) {
      const goalLabel = `目标 ${goalKcal}`;
      const pillW = Math.max(54, goalLabel.length * 8 + 12);
      const pillH = 16;
      const defaultPillY = Math.max(2, goalY - pillH - 2);
      const candidates = [
        { x: padL + 4, y: defaultPillY },
        { x: padL + Math.round((plotW - pillW) * 0.35), y: defaultPillY },
        { x: padL + Math.round((plotW - pillW) * 0.65), y: defaultPillY },
        { x: padL + 4, y: 2 }
      ];
      const overlapsValueLabel = (px, py) => barLayouts.some((b) => {
        if (b.kcal <= 0) return false;
        const textHalfW = Math.max(14, String(b.kcal).length * 4 + 4);
        const bx1 = b.xCenter - textHalfW;
        const bx2 = b.xCenter + textHalfW;
        const by1 = b.y - 16;
        const by2 = b.y + 1;
        return px < bx2 + 3 && (px + pillW) > bx1 - 3 && py < by2 + 2 && (py + pillH) > by1 - 2;
      });
      const chosen = candidates.find((c) => !overlapsValueLabel(c.x, c.y)) || candidates[candidates.length - 1];
      const textX = chosen.x + 6;
      const textY = chosen.y + 11.5;

      goalDashHtml = `
        <line x1="${padL}" y1="${goalY.toFixed(1)}" x2="${W - padR}" y2="${goalY.toFixed(1)}"
          stroke="#e0ad38" stroke-dasharray="5 4" stroke-width="1.4" opacity="0.9"/>
      `;
      goalBadgeHtml = `
        <g class="trend-goal-badge" pointer-events="none">
          <rect x="${chosen.x.toFixed(1)}" y="${chosen.y.toFixed(1)}" width="${pillW}" height="${pillH}" rx="4"
            fill="#fffdf8" fill-opacity="0.95" stroke="rgba(224, 173, 56, 0.55)" stroke-width="0.9"/>
          <text x="${textX.toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="start" font-size="10" font-weight="600" fill="#a87616">${goalLabel}</text>
        </g>
      `;
    }

    // Bars
    const barsHtml = barLayouts.map(({ d, idx, kcal, xCenter, x, barH, y }) => {
      const isToday = d.date === today;
      const color = kcal <= 0
        ? 'rgba(74, 102, 80, 0.12)'
        : (d.subTag === 'cardio' ? '#427c55' : (d.subTag === 'mixed' ? '#cf5d47' : '#c86443'));
      const showLabel = idx % 2 === 0 || idx === data.length - 1;
      const xLabel = isToday ? '今日' : (d.label || d.date.slice(5).replace('-', '/'));

      return `
        <g class="trend-bar-group${state.trendSelectedIdx === idx ? ' is-selected' : ''}" data-trend-idx="${idx}" tabindex="0" role="button"
          aria-label="${escapeHtml(d.date)} 消耗 ${kcal} kcal ${d.sets || 0} 组">
          <rect x="${(xCenter - stepX / 2).toFixed(1)}" y="${padT}" width="${stepX.toFixed(1)}" height="${plotH + padB}" fill="transparent"/>
          <rect class="trend-bar-rect" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}"
            rx="5" fill="${color}" opacity="${kcal > 0 ? '0.92' : '0.8'}"/>
          ${kcal > 0 ? `<text x="${xCenter.toFixed(1)}" y="${(y - 4).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#5c6f60">${kcal}</text>` : ''}
          ${showLabel ? `<text x="${xCenter.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="10.5" font-weight="${isToday ? '700' : '500'}" fill="${isToday ? '#2a3b2e' : '#849386'}">${escapeHtml(xLabel)}</text>` : ''}
        </g>
      `;
    }).join('');

    wrap.innerHTML = `
      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="近14天每日消耗柱状图">
        ${gridHtml}
        ${goalDashHtml}
        ${barsHtml}
        ${goalBadgeHtml}
      </svg>
    `;

    // Show latest non-zero day or prompt in tooltip
    const lastActiveIdx = [...data].reverse().findIndex((d) => Number(d.kcal) > 0);
    if (lastActiveIdx >= 0) {
      const realIdx = data.length - 1 - lastActiveIdx;
      updateTrendTooltip(realIdx, false);
    } else {
      tooltip.textContent = '近 14 天暂无消耗记录';
      tooltip.classList.remove('is-active');
    }
  }

  function updateTrendTooltip(idx, markSelected = true) {
    const d = state.trendData[idx];
    const tooltip = $('trend-tooltip');
    if (!d || !tooltip) return;
    const kcal = Math.round(Number(d.kcal) || 0);
    const sets = Number(d.sets) || 0;
    const mins = Math.round(Number(d.estimatedMinutes) || 0);
    tooltip.textContent = kcal > 0
      ? `${formatShortCNDate(d.date)} · ${kcal} kcal · ${sets} 组 · 约 ${mins} 分钟`
      : `${formatShortCNDate(d.date)} · 无训练记录`;
    tooltip.classList.toggle('is-active', kcal > 0);

    if (markSelected) {
      state.trendSelectedIdx = idx;
      const groups = document.querySelectorAll('#trend-chart-wrap .trend-bar-group');
      groups.forEach((g) => {
        g.classList.toggle('is-selected', Number(g.dataset.trendIdx) === idx);
      });
    }
  }

  function renderMuscleDistribution(allLogs, today) {
    const listEl = $('muscle-dist-list');
    const raw = GroveFit.Stats && typeof GroveFit.Stats.computeMuscleDistribution === 'function'
      ? GroveFit.Stats.computeMuscleDistribution(allLogs, 30, today)
      : [];

    $('btn-dist-sets').classList.toggle('is-active', state.distSortBy === 'sets');
    $('btn-dist-kcal').classList.toggle('is-active', state.distSortBy === 'kcal');

    if (!raw || raw.length === 0) {
      listEl.innerHTML = '<div class="stats-empty-hint">近 30 天还没有部位训练记录，记下今天的第一组动作吧。</div>';
      return;
    }

    const byKcal = state.distSortBy === 'kcal';
    const hasAnySets = raw.some((r) => Number(r.sets) > 0);
    const useKcalMetric = byKcal || !hasAnySets;
    const sorted = raw.slice().sort((a, b) => (useKcalMetric
      ? ((b.kcal - a.kcal) || (b.sets - a.sets))
      : ((b.sets - a.sets) || (b.kcal - a.kcal))));
    const total = sorted.reduce((acc, r) => acc + (useKcalMetric ? (Number(r.kcal) || 0) : (Number(r.sets) || 0)), 0) || 1;

    listEl.innerHTML = sorted.map((row) => {
      const mg = getMuscleInfo(row.muscleGroup);
      const val = useKcalMetric ? (Number(row.kcal) || 0) : (Number(row.sets) || 0);
      const pct = Math.round((val / total) * 100);
      const barColor = row.color || mg.color || '#4e805b';
      const volText = Number(row.sets) > 0
        ? `${row.sets} 组`
        : (Number(row.durationMin) > 0 ? `${Math.round(row.durationMin)} 分钟` : `${row.itemCount || 1} 次`);
      return `
        <div class="dist-row">
          <div class="dist-row-head">
            <span class="dist-name">
              <span class="dist-dot" style="background:${escapeHtml(barColor)};"></span>
              <span>${escapeHtml(row.name || mg.name)}</span>
            </span>
            <span class="dist-val">${volText} · ${Math.round(row.kcal || 0)} kcal · <strong>${pct}%</strong></span>
          </div>
          <div class="dist-track">
            <div class="dist-fill" style="width:${Math.max(4, pct)}%;background:${escapeHtml(barColor)};"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  /* ================================
     Fast Exercise Picker Modal
     ================================ */
  async function openExercisePicker(initialFilter = 'all') {
    state.pickerFilter = initialFilter || 'all';
    state.pickerQuery = '';
    state.pickerSelectedEx = null;
    state.pickerDraft = null;
    state.pickerLastRecords = new Map();

    $('picker-search').value = '';
    $('btn-picker-clear').classList.add('hidden');
    $('picker-browse-pane').classList.remove('hidden');
    $('picker-config-pane').classList.add('hidden');

    // Load recent exercise IDs
    try {
      state.pickerRecentIds = GroveFit.Storage && typeof GroveFit.Storage.getRecentExerciseIds === 'function'
        ? await GroveFit.Storage.getRecentExerciseIds(12)
        : [];
    } catch (_) {
      state.pickerRecentIds = [];
    }

    // Preload last session hints for exercises that appear in history (zero lag while browsing!)
    const seenIds = new Set();
    for (const log of state.allLogs || []) {
      if (!log || log.date === state.selectedDate || !Array.isArray(log.items)) continue;
      for (const it of log.items) {
        if (it && it.exerciseId) seenIds.add(it.exerciseId);
      }
    }
    if (seenIds.size > 0 && GroveFit.Storage && typeof GroveFit.Storage.getLastExerciseRecord === 'function') {
      await Promise.all(Array.from(seenIds).map(async (exId) => {
        try {
          const rec = await GroveFit.Storage.getLastExerciseRecord(exId, state.selectedDate);
          if (rec) state.pickerLastRecords.set(exId, rec);
        } catch (_) { /* ignore */ }
      }));
    }

    renderPickerFilterBar();
    renderPickerList();
    openModal('modal-picker');

    window.setTimeout(() => {
      const input = $('picker-search');
      if (input && window.innerWidth >= 720) input.focus();
    }, 60);
  }

  function renderPickerFilterBar() {
    const bar = $('picker-filter-bar');
    const muscles = getMuscleList();
    const tabs = [
      { id: 'all', label: '全部' },
      { id: 'recent', label: `常用${state.pickerRecentIds.length ? ` (${state.pickerRecentIds.length})` : ''}` },
      ...muscles.map((m) => ({ id: m.id, label: m.name }))
    ];
    if (state.customExercises.length > 0) {
      tabs.push({ id: 'custom', label: `自定义 (${state.customExercises.length})` });
    }

    bar.innerHTML = tabs.map((t) => `
      <button type="button" class="filter-pill${state.pickerFilter === t.id ? ' is-active' : ''}" data-picker-filter="${escapeHtml(t.id)}">
        ${escapeHtml(t.label)}
      </button>
    `).join('');
  }

  function getFilteredExercises() {
    const q = (state.pickerQuery || '').trim();
    const allCustom = state.customExercises || [];

    if (state.pickerFilter === 'recent') {
      const all = GroveFit.Catalog.getAll(allCustom);
      const map = new Map(all.map((ex) => [ex.id, ex]));
      let list = state.pickerRecentIds.map((id) => map.get(id)).filter(Boolean);
      if (q) {
        const matchedIds = new Set(GroveFit.Catalog.search(q, { customExercises: allCustom }).map((x) => x.id));
        list = list.filter((x) => matchedIds.has(x.id));
      }
      return list;
    }

    if (state.pickerFilter === 'custom') {
      if (!q) return allCustom.slice();
      return GroveFit.Catalog.search(q, { customExercises: allCustom }).filter((x) => x.isCustom);
    }

    const opts = { customExercises: allCustom };
    if (state.pickerFilter !== 'all') {
      opts.muscleGroup = state.pickerFilter;
    }
    return GroveFit.Catalog.search(q, opts);
  }

  function renderPickerList() {
    const listEl = $('picker-list');
    const exercises = getFilteredExercises();

    if (!exercises.length) {
      listEl.innerHTML = `
        <div class="stats-empty-hint">
          ${state.pickerFilter === 'recent'
            ? '暂无常用动作记录，先从其他分类添加你的第一个动作吧。'
            : '没有找到匹配的动作，你可以点击右上角「自定义动作」快速创建。'}
        </div>
      `;
      return;
    }

    listEl.innerHTML = exercises.map((ex) => {
      const mg = getMuscleInfo(ex.muscleGroup);
      const lastRec = state.pickerLastRecords.get(ex.id);
      const lastText = lastRec ? formatLastRecordText(lastRec, ex) : '';
      const defaultSpec = ex.loadType === 'cardio'
        ? `默认 ${ex.defaultDurationMin || 20} 分钟 · 约 ${ex.baseMet} MET`
        : (ex.loadType === 'timed'
          ? `默认 3 组 · ${Math.round((ex.defaultReps || 1) * (ex.secPerRep || 45))}秒/组`
          : (ex.loadType === 'weighted' && ex.defaultLoadKg
            ? `默认 4 组 · ${ex.defaultLoadKg}kg × ${ex.defaultReps || 10}次`
            : `默认 4 组 × ${ex.defaultReps || 12}次`));

      return `
        <div class="picker-row" data-select-ex="${escapeHtml(ex.id)}" role="button" tabindex="0">
          <div class="picker-row-main">
            <div class="picker-row-top">
              <span class="picker-row-name">${escapeHtml(ex.name)}</span>
              <span class="tag-pill" style="background:${escapeHtml(mg.softBg)};color:${escapeHtml(mg.color)};">${escapeHtml(mg.name)}</span>
              <span class="tag-pill ${ex.exerciseType === 'cardio' ? 'tag-type-cardio' : 'tag-type-strength'}">${ex.exerciseType === 'cardio' ? '有氧' : '力量'}</span>
              ${ex.isCustom ? '<span class="tag-pill" style="background:var(--ginkgo-soft);color:#775313;">自定义</span>' : ''}
            </div>
            ${lastText ? `<span class="last-rec-badge">${SVGS.clock(11)}<span>${escapeHtml(lastText)}</span></span>` : ''}
            <span class="picker-row-sub">${escapeHtml(ex.tip ? `${defaultSpec} · ${ex.tip}` : defaultSpec)}</span>
          </div>
          <div class="picker-row-right">
            ${ex.isCustom ? `
              <button type="button" class="picker-row-edit" data-edit-custom-ex="${escapeHtml(ex.id)}" title="编辑自定义动作" aria-label="编辑自定义动作">
                ${SVGS.edit(14)}
              </button>
            ` : ''}
            <span class="picker-plus-circle" aria-hidden="true">${SVGS.plus(15)}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  async function openPickerConfigurePane(exId) {
    const ex = getCatalogExercise(exId);
    if (!ex) return;

    // Fetch authoritative last record via Storage.getLastExerciseRecord
    let lastRec = state.pickerLastRecords.get(ex.id) || null;
    if (GroveFit.Storage && typeof GroveFit.Storage.getLastExerciseRecord === 'function') {
      try {
        lastRec = await GroveFit.Storage.getLastExerciseRecord(ex.id, state.selectedDate);
        if (lastRec) state.pickerLastRecords.set(ex.id, lastRec);
      } catch (_) { /* keep cached */ }
    }

    state.pickerSelectedEx = ex;
    state.pickerLastRecForSelected = lastRec;

    const isCardio = ex.loadType === 'cardio';
    const isTimed = ex.loadType === 'timed';
    const defaultWorkSec = isTimed
      ? Math.max(15, Math.round(Number(lastRec && lastRec.reps) || Number(ex.defaultReps) || 45))
      : Math.max(15, Math.round((ex.defaultReps || 10) * (ex.secPerRep || 3.2)));

    state.pickerDraft = {
      exerciseId: ex.id,
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      exerciseType: ex.exerciseType,
      loadType: ex.loadType,
      sets: lastRec && lastRec.sets ? Number(lastRec.sets) : (isCardio ? 1 : 4),
      reps: lastRec && lastRec.reps ? Number(lastRec.reps) : (ex.defaultReps || 10),
      loadKg: lastRec && lastRec.loadKg != null ? Number(lastRec.loadKg) : (ex.defaultLoadKg || 0),
      durationMin: isCardio
        ? (lastRec && Number(lastRec.durationMin) > 0 ? Number(lastRec.durationMin) : (ex.defaultDurationMin || 20))
        : 0,
      workSecPerSet: isTimed ? defaultWorkSec : 0,
      restSecPerSet: ex.defaultRestSec != null ? ex.defaultRestSec : 60,
      intensity: (lastRec && lastRec.intensity) || 'moderate'
    };

    $('picker-browse-pane').classList.add('hidden');
    $('picker-config-pane').classList.remove('hidden');

    const mg = getMuscleInfo(ex.muscleGroup);
    $('cfg-ex-name').textContent = ex.name;
    $('cfg-ex-meta').innerHTML = `
      <span class="tag-pill" style="background:${escapeHtml(mg.softBg)};color:${escapeHtml(mg.color)};">${escapeHtml(mg.name)}</span>
      <span class="tag-pill ${ex.exerciseType === 'cardio' ? 'tag-type-cardio' : 'tag-type-strength'}">${ex.exerciseType === 'cardio' ? '有氧 · 苍松倾向' : '力量 · 橡树倾向'}</span>
      <span class="tag-pill" style="background:var(--bg-card-soft);color:var(--ink-sub);">基准 ${ex.baseMet} MET</span>
    `;
    const tipEl = $('cfg-ex-tip');
    if (ex.tip) {
      tipEl.textContent = ex.tip;
      tipEl.classList.remove('hidden');
    } else {
      tipEl.classList.add('hidden');
    }

    const lastEl = $('cfg-last-hint');
    if (lastRec) {
      lastEl.innerHTML = `${SVGS.clock(14)}<span>${escapeHtml(formatLastRecordText(lastRec, ex))} · 已为你自动预填参数</span>`;
      lastEl.classList.remove('hidden');
    } else {
      lastEl.classList.add('hidden');
    }

    const isToday = state.selectedDate === getTodayStr();
    $('btn-picker-confirm').textContent = isToday ? '加入今日训练' : `加入 ${formatShortCNDate(state.selectedDate)} 训练`;

    renderPickerConfigFields();
    updatePickerLivePreview();
  }

  function renderPickerConfigFields() {
    const ex = state.pickerSelectedEx;
    const d = state.pickerDraft;
    if (!ex || !d) return;

    const isCardio = ex.loadType === 'cardio';
    const isTimed = ex.loadType === 'timed';
    const isWeighted = ex.loadType === 'weighted';
    const fieldsEl = $('cfg-fields');

    const intensityHtml = `
      <div class="form-group">
        <span class="form-label">主观运动强度</span>
        <div class="intensity-group">
          ${INTENSITY_OPTIONS.map((opt) => `
            <button type="button" class="intensity-btn${d.intensity === opt.id ? ' is-active' : ''}" data-cfg-intensity="${opt.id}">
              ${opt.label}
            </button>
          `).join('')}
        </div>
      </div>
    `;

    if (isCardio) {
      const durationChips = [10, 20, 30, 45, 60].map((m) => `
        <button type="button" class="chip-btn${Number(d.durationMin) === m ? ' is-active' : ''}" data-cfg-dur-preset="${m}">${m} 分钟</button>
      `).join('');

      fieldsEl.innerHTML = `
        <div class="cfg-big-stepper">
          <div class="cfg-big-label">
            <strong>持续时长</strong>
            <small>按实际有氧时间调整</small>
          </div>
          <div class="quick-stepper">
            <button type="button" class="qs-btn" data-cfg-step="durationMin" data-delta="-5">-5</button>
            <span class="qs-val" id="cfg-big-val">${Math.round(d.durationMin)} 分钟</span>
            <button type="button" class="qs-btn" data-cfg-step="durationMin" data-delta="5">+5</button>
          </div>
        </div>
        <div class="quick-chips">${durationChips}</div>
        ${intensityHtml}
      `;
    } else if (isTimed) {
      fieldsEl.innerHTML = `
        <div class="cfg-big-stepper">
          <div class="cfg-big-label">
            <strong>完成组数</strong>
            <small>每组保持计时动作</small>
          </div>
          <div class="quick-stepper">
            <button type="button" class="qs-btn" data-cfg-step="sets" data-delta="-1">-</button>
            <span class="qs-val" id="cfg-big-val">${d.sets} 组</span>
            <button type="button" class="qs-btn" data-cfg-step="sets" data-delta="1">+</button>
          </div>
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label class="form-label" for="cfg-work-sec">单组时长 (秒)</label>
            <input type="number" id="cfg-work-sec" class="form-input" data-cfg-input="workSecPerSet" min="5" max="600" value="${Math.round(d.workSecPerSet || 45)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="cfg-rest-sec">组间休息 (秒)</label>
            <input type="number" id="cfg-rest-sec" class="form-input" data-cfg-input="restSecPerSet" min="0" max="600" value="${Math.round(d.restSecPerSet || 45)}">
          </div>
        </div>
        ${intensityHtml}
      `;
    } else {
      fieldsEl.innerHTML = `
        <div class="cfg-big-stepper">
          <div class="cfg-big-label">
            <strong>完成组数</strong>
            <small>随时可在列表中一键增减</small>
          </div>
          <div class="quick-stepper">
            <button type="button" class="qs-btn" data-cfg-step="sets" data-delta="-1">-</button>
            <span class="qs-val" id="cfg-big-val">${d.sets} 组</span>
            <button type="button" class="qs-btn" data-cfg-step="sets" data-delta="1">+</button>
          </div>
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label class="form-label" for="cfg-reps">每组次数</label>
            <input type="number" id="cfg-reps" class="form-input" data-cfg-input="reps" min="1" max="200" value="${Math.round(d.reps || 10)}">
          </div>
          <div class="form-group">
            <label class="form-label" for="cfg-load">${isWeighted ? '负重 (kg)' : '附加负重 (kg)'}</label>
            <input type="number" id="cfg-load" class="form-input" data-cfg-input="loadKg" min="0" max="500" step="0.5" value="${Number(d.loadKg) || 0}">
          </div>
          <div class="form-group">
            <label class="form-label" for="cfg-rest">组间休息 (秒)</label>
            <input type="number" id="cfg-rest" class="form-input" data-cfg-input="restSecPerSet" min="0" max="600" value="${Math.round(d.restSecPerSet || 60)}">
          </div>
        </div>
        ${intensityHtml}
      `;
    }
  }

  function updatePickerLivePreview() {
    const ex = state.pickerSelectedEx;
    const d = state.pickerDraft;
    if (!ex || !d || !GroveFit.CalorieEngine) return;

    const calc = GroveFit.CalorieEngine.calculateItem(d, ex, state.profile);
    const dispKcal = getDisplayKcal(calc.kcal, calc.netKcal);
    $('cfg-preview-kcal').textContent = String(dispKcal);

    const bd = calc.breakdown || {};
    const restText = Number(bd.restMin) > 0 ? `（含组间 ${bd.restMin} 分钟）` : '';
    $('cfg-preview-detail').textContent =
      `预估 ${calc.estimatedMinutes} 分钟${restText} · 有效 MET ${bd.effectiveWorkMet || ex.baseMet} · 体重 ${bd.weightKg || state.profile.weightKg || 80} kg · 净消耗 ${calc.netKcal} kcal`;
  }

  async function confirmAddExerciseFromPicker() {
    const ex = state.pickerSelectedEx;
    const d = state.pickerDraft;
    if (!ex || !d) return;

    const calc = GroveFit.CalorieEngine.calculateItem(d, ex, state.profile);
    const payload = Object.assign({}, d, {
      reps: d.loadType === 'timed' ? Math.max(5, Math.round(Number(d.workSecPerSet) || 45)) : d.reps,
      workSecPerSet: d.loadType === 'timed' ? Math.max(5, Math.round(Number(d.workSecPerSet) || 45)) : undefined
    });

    await GroveFit.Storage.addWorkoutItem(state.selectedDate, payload);
    closeModal('modal-picker');
    await refreshAllData({ notifyHub: true });
    showToast(`已添加「${ex.name}」· 约 +${getDisplayKcal(calc.kcal, calc.netKcal)} kcal`);
  }

  /* ================================
     Custom Exercise Modal (Add/Edit/Delete)
     ================================ */
  function populateCustomMuscleSelect() {
    const sel = $('cx-muscle');
    const muscles = getMuscleList();
    sel.innerHTML = muscles.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
  }

  function updateCustomExFormVisibility() {
    const loadType = $('cx-load-type').value;
    const exType = $('cx-type').value;
    const intensity = $('cx-intensity').value;

    const isCardio = loadType === 'cardio';
    const isTimed = loadType === 'timed';
    $('cx-strength-defaults').classList.toggle('hidden', isCardio);
    $('cx-cardio-defaults').classList.toggle('hidden', !isCardio);

    const repsLabel = document.querySelector('label[for="cx-default-reps"]');
    if (repsLabel) {
      repsLabel.textContent = isTimed ? '默认单组秒数' : '默认次数/组';
    }

    const preset = GroveFit.Catalog && typeof GroveFit.Catalog.getIntensityPresetMet === 'function'
      ? GroveFit.Catalog.getIntensityPresetMet(exType, intensity)
      : { baseMet: exType === 'cardio' ? 7.0 : 5.0, restMet: 2.1, description: '' };
    const metVal = typeof preset === 'object' && preset !== null ? Number(preset.baseMet) : Number(preset);
    const descText = typeof preset === 'object' && preset && preset.description ? ` · ${preset.description}` : '';
    const customKcal = Number($('cx-custom-kcal').value);
    $('cx-met-preview').textContent = customKcal > 0
      ? `将优先使用自定义固定消耗：${customKcal} kcal / 组`
      : `自动匹配科学代谢当量：约 ${metVal} METs${descText}`;
  }

  function openCustomExerciseModal(editExId = null) {
    populateCustomMuscleSelect();
    const editing = editExId ? state.customExercises.find((x) => x.id === editExId) : null;

    $('custom-ex-title').textContent = editing ? '编辑自定义动作' : '新增自定义动作';
    $('cx-id').value = editing ? editing.id : '';
    $('cx-name').value = editing ? editing.name : '';
    $('cx-muscle').value = editing ? editing.muscleGroup : (state.pickerFilter !== 'all' && state.pickerFilter !== 'recent' && state.pickerFilter !== 'custom' ? state.pickerFilter : 'chest');
    $('cx-type').value = editing ? editing.exerciseType : ($('cx-muscle').value === 'cardio' ? 'cardio' : 'strength');
    $('cx-load-type').value = editing ? editing.loadType : ($('cx-type').value === 'cardio' ? 'cardio' : 'weighted');
    $('cx-intensity').value = 'moderate';
    $('cx-default-reps').value = editing && editing.defaultReps ? editing.defaultReps : 12;
    $('cx-default-load').value = editing && editing.defaultLoadKg != null ? editing.defaultLoadKg : 20;
    $('cx-default-rest').value = editing && editing.defaultRestSec != null ? editing.defaultRestSec : 60;
    $('cx-default-duration').value = editing && editing.defaultDurationMin ? editing.defaultDurationMin : 20;
    $('cx-custom-kcal').value = editing && editing.customKcalPerSet > 0 ? editing.customKcalPerSet : '';
    $('btn-cx-delete').classList.toggle('hidden', !editing);

    updateCustomExFormVisibility();
    openModal('modal-custom-ex');
    window.setTimeout(() => $('cx-name').focus(), 50);
  }

  async function saveCustomExerciseForm(e) {
    e.preventDefault();
    const name = ($('cx-name').value || '').trim();
    if (!name) {
      showToast('请输入动作名称', 'warm');
      return;
    }

    const existingId = ($('cx-id').value || '').trim();
    const muscleGroup = $('cx-muscle').value;
    const exerciseType = $('cx-type').value;
    const loadType = $('cx-load-type').value;
    const intensity = $('cx-intensity').value;
    const preset = GroveFit.Catalog && typeof GroveFit.Catalog.getIntensityPresetMet === 'function'
      ? GroveFit.Catalog.getIntensityPresetMet(exerciseType, intensity)
      : { baseMet: exerciseType === 'cardio' ? 7.0 : 5.0, restMet: exerciseType === 'cardio' ? 1.8 : 2.2 };
    const baseMet = typeof preset === 'object' && preset !== null ? Number(preset.baseMet) : Number(preset);
    const restMet = typeof preset === 'object' && preset !== null && Number(preset.restMet) > 0
      ? Number(preset.restMet)
      : (exerciseType === 'cardio' ? 1.8 : 2.2);

    const customKcalRaw = Number($('cx-custom-kcal').value);
    const exObj = {
      id: existingId || (GroveFit.Models && GroveFit.Models.uuid ? GroveFit.Models.uuid('cx') : `cx_${Date.now()}`),
      name,
      aliases: [],
      muscleGroup,
      exerciseType,
      loadType,
      baseMet,
      restMet,
      defaultReps: Math.max(1, Math.round(Number($('cx-default-reps').value) || (loadType === 'timed' ? 45 : 12))),
      secPerRep: loadType === 'timed' ? 1.0 : 3.2,
      defaultRestSec: Math.max(0, Math.round(Number($('cx-default-rest').value) || 60)),
      defaultLoadKg: loadType === 'weighted' ? Math.max(0, Number($('cx-default-load').value) || 0) : 0,
      defaultDurationMin: loadType === 'cardio' ? Math.max(1, Math.round(Number($('cx-default-duration').value) || 20)) : 0,
      customKcalPerSet: Number.isFinite(customKcalRaw) && customKcalRaw > 0 ? Math.round(customKcalRaw) : null,
      isCustom: true
    };

    const saved = await GroveFit.Storage.saveCustomExercise(exObj);
    state.customExercises = await GroveFit.Storage.getCustomExercises();
    closeModal('modal-custom-ex');

    renderPickerFilterBar();
    renderPickerList();
    showToast(existingId ? `已更新「${name}」` : `已创建自定义动作「${name}」`);

    // If newly created while picker is open, jump directly to configure it!
    if (!existingId && !$('modal-picker').classList.contains('hidden')) {
      const targetId = (saved && saved.id) || exObj.id;
      await openPickerConfigurePane(targetId);
    }
  }

  async function deleteCurrentCustomExercise() {
    const id = ($('cx-id').value || '').trim();
    if (!id) return;
    await GroveFit.Storage.deleteCustomExercise(id);
    state.customExercises = await GroveFit.Storage.getCustomExercises();
    closeModal('modal-custom-ex');
    renderPickerFilterBar();
    renderPickerList();
    showToast('已删除自定义动作');
  }

  /* ================================
     Body Profile & Settings Modal
     ================================ */
  function openProfileModal() {
    const p = state.profile || {};
    const s = state.settings || {};
    $('pf-weight').value = Number(p.weightKg) || 80;
    if ($('pf-height')) {
      $('pf-height').value = Number(p.heightCm) || 180;
    }
    $('pf-goal').value = Number(p.dailyCalorieGoal) || 300;

    const mode = s.calorieDisplayMode === 'net' ? 'net' : 'total';
    const radios = document.querySelectorAll('input[name="pf-kcal-mode"]');
    radios.forEach((r) => { r.checked = r.value === mode; });

    const hasItemsToday = Boolean(state.currentLog && state.currentLog.items && state.currentLog.items.length > 0);
    $('pf-recalc-row').classList.toggle('hidden', !hasItemsToday);
    $('pf-recalc-today').checked = true;

    updateGoalPresetHighlights();
    openModal('modal-profile');
  }

  function updateGoalPresetHighlights() {
    const currentGoal = Math.round(Number($('pf-goal').value) || 300);
    document.querySelectorAll('#pf-goal-presets .chip-btn').forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.goalPreset) === currentGoal);
    });
  }

  async function saveProfileForm(e) {
    e.preventDefault();
    const prevWeight = Number(state.profile && state.profile.weightKg) || 80;
    const weightKg = clamp(30, 200, Number($('pf-weight').value) || 80);
    const heightRaw = $('pf-height') ? Number($('pf-height').value) : 180;
    const heightCm = Number.isFinite(heightRaw) && heightRaw > 0 ? Math.round(clamp(100, 240, heightRaw)) : 180;
    const dailyCalorieGoal = Math.round(clamp(50, 3000, Number($('pf-goal').value) || 300));
    const modeRadio = document.querySelector('input[name="pf-kcal-mode"]:checked');
    const calorieDisplayMode = modeRadio ? modeRadio.value : 'total';

    await GroveFit.Storage.saveProfile({
      weightKg,
      heightCm,
      dailyCalorieGoal,
      weightConfirmed: true
    });
    await GroveFit.Storage.saveSettings({
      calorieDisplayMode
    });

    const shouldRecalc = $('pf-recalc-today').checked
      && weightKg !== prevWeight
      && state.currentLog
      && state.currentLog.items
      && state.currentLog.items.length > 0
      && typeof GroveFit.Storage.recalculateLogWithProfile === 'function';

    if (shouldRecalc) {
      await GroveFit.Storage.recalculateLogWithProfile(state.selectedDate);
    }

    closeModal('modal-profile');
    await refreshAllData({ notifyHub: true });
    showToast(`身体参数已保存（${weightKg} kg · ${heightCm} cm · 目标 ${dailyCalorieGoal} kcal）`);
  }

  async function handleExportBackupJson() {
    if (!GroveFit.Storage || typeof GroveFit.Storage.exportBackupJson !== 'function') return;
    const data = await GroveFit.Storage.exportBackupJson();
    const jsonText = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grovefit-backup-${getTodayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已导出燃林本地 JSON 备份');
  }

  async function handleImportBackupFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await GroveFit.Storage.importBackupJson(parsed, 'merge');
      await refreshAllData({ notifyHub: true });
      showToast('备份已成功合并导入');
    } catch (err) {
      showToast((err && err.message) || '导入失败，请确认备份文件格式正确', 'warm');
    }
  }

  /* ================================
     Manual Duration Modal
     ================================ */
  function openDurationModal() {
    const log = state.currentLog;
    if (!log || !log.items || log.items.length === 0) {
      showToast('先添加至少一个训练动作，即可微调时长');
      return;
    }
    const estMins = Math.max(1, Math.round(Number(log.estimatedMinutes) || 1));
    const curMins = log.customDurationMin != null && Number(log.customDurationMin) > 0
      ? Math.round(Number(log.customDurationMin))
      : estMins;
    $('dur-auto-hint').textContent = `系统根据动作组数与组间休息自动估算：${estMins} 分钟`;
    $('dur-input').value = curMins;
    openModal('modal-duration');
  }

  async function saveCustomDuration(minutesOrNull) {
    await GroveFit.Storage.setCustomDuration(state.selectedDate, minutesOrNull);
    closeModal('modal-duration');
    await refreshAllData({ notifyHub: true });
    showToast(minutesOrNull == null ? '已恢复系统自动估算时长' : `已更新当日训练时长为 ${minutesOrNull} 分钟`);
  }

  /* ================================
     「同步到森屿」 Preview & Confirm Modal
     ================================ */
  function renderSpeciesPickerIcons() {
    document.querySelectorAll('#gd-species-group [data-species-svg]').forEach((slot) => {
      const key = slot.dataset.speciesSvg;
      slot.innerHTML = getSpeciesSvg(key, 28);
    });
  }

  function selectGroveDaySpecies(subTag) {
    state.gdSelectedSubTag = subTag;
    document.querySelectorAll('#gd-species-group .species-option').forEach((btn) => {
      const active = btn.dataset.subtag === subTag;
      btn.classList.toggle('is-selected', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });
    updateGroveDayGrowthHint();
  }

  function updateGroveDayGrowthHint() {
    const mins = Math.max(0, Math.round(Number($('gd-minutes').value) || 0));
    const threshold = (state.gdPreview && state.gdPreview.habitThreshold) || 20;
    const sp = getSpeciesInfo(state.gdSelectedSubTag);
    const hintEl = $('gd-growth-hint');
    if (mins >= threshold) {
      const lv = computeGrowthLevel(mins, threshold);
      hintEl.classList.remove('is-sprout');
      hintEl.textContent = `已达 ${threshold} 分钟门槛 · 将在森屿长成一棵完整的「${sp.name}」（生长系数 ${lv}x）`;
    } else if (mins > 0) {
      hintEl.classList.add('is-sprout');
      hintEl.textContent = `未满 ${threshold} 分钟门槛 · 将在森屿种下一株温柔的「${sp.name}嫩芽」`;
    } else {
      hintEl.classList.add('is-sprout');
      hintEl.textContent = '请填写大于 0 的运动时长（分钟）';
    }
  }

  async function openGroveDayModal() {
    const log = state.currentLog;
    if (!log || !log.items || log.items.length === 0) {
      showToast('先记录今天的训练动作，再同步到森屿种树吧');
      return;
    }

    renderSpeciesPickerIcons();
    $('gd-loading').classList.remove('hidden');
    $('gd-config-pane').classList.add('hidden');
    $('gd-preview-pane').classList.add('hidden');
    $('gd-mode-badge').classList.add('hidden');
    openModal('modal-groveday');

    await loadGroveDayPreview();
  }

  async function loadGroveDayPreview() {
    $('gd-loading').classList.remove('hidden');
    $('gd-config-pane').classList.add('hidden');
    $('gd-preview-pane').classList.add('hidden');

    try {
      const preview = await GroveFit.GroveDayBridge.previewTodaySync(state.selectedDate);
      state.gdPreview = preview;

      $('gd-loading').classList.add('hidden');
      $('gd-preview-pane').classList.remove('hidden');

      const modeBadge = $('gd-mode-badge');
      modeBadge.textContent = preview.mode === 'in-app' ? '森间直连 · 即时种树' : '私有 Gist 同步';
      modeBadge.classList.remove('hidden');

      $('gd-date').textContent = formatDateBarLabel(preview.date);
      $('gd-workout-brief').textContent = `${preview.totalSets || 0} 组 · 约 ${preview.totalKcal || 0} kcal`;

      const existingEl = $('gd-existing-notice');
      if (preview.existingEntry) {
        const oldMins = Number(preview.existingEntry.value) || 0;
        existingEl.textContent = `当日森屿已有 ${oldMins} 分钟运动记录，确认后将更新时长并保留你原有的手写心得。`;
        existingEl.classList.remove('hidden');
      } else {
        existingEl.classList.add('hidden');
      }

      // Mark auto-inferred species badge
      const suggestedSubTag = preview.suggestedSubTag || 'strength';
      document.querySelectorAll('#gd-species-group .species-option').forEach((btn) => {
        const autoTag = btn.querySelector('.species-opt-auto');
        if (autoTag) {
          autoTag.classList.toggle('hidden', btn.dataset.subtag !== suggestedSubTag);
        }
      });

      $('gd-minutes').value = Math.max(1, Math.round(Number(preview.suggestedMinutes) || 1));
      $('gd-note').value = preview.suggestedNote || '';
      selectGroveDaySpecies(suggestedSubTag);
    } catch (err) {
      $('gd-loading').classList.add('hidden');
      $('gd-config-pane').classList.remove('hidden');
      $('gd-error-msg').textContent = (err && err.message) || '读取森屿记录失败，请检查配置。';

      const inHub = GroveFit.GroveDayBridge && typeof GroveFit.GroveDayBridge.isInHub === 'function'
        ? GroveFit.GroveDayBridge.isInHub()
        : state.inHub;
      $('gd-standalone-fields').classList.toggle('hidden', inHub);

      if (!inHub && GroveFit.GroveDayBridge && typeof GroveFit.GroveDayBridge.getConfig === 'function') {
        const cfg = GroveFit.GroveDayBridge.getConfig();
        $('gd-reuse-token').checked = cfg.reuseGistToken !== false;
        $('gd-custom-token-wrap').classList.toggle('hidden', $('gd-reuse-token').checked);
        $('gd-token-input').value = cfg.token || '';
        $('gd-passphrase-input').value = cfg.passphrase || '';
      }
    }
  }

  async function confirmSyncToGroveDay() {
    const minutes = Math.round(Number($('gd-minutes').value) || 0);
    if (minutes <= 0) {
      showToast('请输入大于 0 的运动时长（分钟）', 'warm');
      return;
    }
    const subTag = state.gdSelectedSubTag || 'strength';
    const note = ($('gd-note').value || '').trim();
    const btn = $('btn-gd-confirm');
    const prevText = btn.textContent;
    btn.disabled = true;
    btn.textContent = '正在同步种树...';

    try {
      await GroveFit.GroveDayBridge.syncTodayToGroveDay({
        date: state.selectedDate,
        minutes,
        subTag,
        note
      });
      const threshold = (state.gdPreview && state.gdPreview.habitThreshold) || 20;
      const sp = getSpeciesInfo(subTag);
      closeModal('modal-groveday');
      await refreshAllData({ notifyHub: true });
      showToast(minutes >= threshold
        ? `已在森屿种下「${sp.name}」并同步！`
        : `已在森屿种下「${sp.name}嫩芽」并同步！`);
    } catch (err) {
      showToast((err && err.message) || '同步到森屿失败，请重试', 'warm');
    } finally {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  }

  /* ================================
     Standalone Cloud Sync Modal
     ================================ */
  function openStandaloneSyncModal() {
    const hub = getParentHub();
    if (hub && typeof hub.openSyncModal === 'function') {
      hub.openSyncModal();
      return;
    }
    if (!GroveFit.GistSync) return;

    const cfg = GroveFit.GistSync.getConfig();
    const st = GroveFit.GistSync.getStatus();
    const configured = GroveFit.GistSync.isConfigured();

    $('sync-token').value = cfg.token || '';
    $('sync-passphrase').value = cfg.passphrase || '';
    $('btn-sync-now').classList.toggle('hidden', !configured);
    $('btn-sync-disconnect').classList.toggle('hidden', !configured);

    const statusEl = $('sync-modal-status');
    statusEl.className = 'alert-box is-forest';
    if (st.status === 'error' && st.lastError) {
      statusEl.className = 'alert-box is-warm';
      statusEl.textContent = `同步异常：${st.lastError}`;
    } else if (configured) {
      const user = st.username ? `@${st.username}` : '已连接';
      const timeStr = st.lastSyncedAt ? new Date(st.lastSyncedAt).toLocaleString('zh-CN') : '尚未同步';
      statusEl.textContent = `已连接 GitHub（${user}）· 上次同步：${timeStr}`;
    } else {
      statusEl.textContent = '尚未配置云同步，所有训练数据安全保存在本机浏览器。';
    }

    openModal('modal-sync');
  }

  /* ================================
     View Switching & Date Navigation
     ================================ */
  function switchView(viewName) {
    state.activeView = viewName === 'stats' ? 'stats' : 'today';
    $('tab-today').classList.toggle('is-active', state.activeView === 'today');
    $('tab-today').setAttribute('aria-selected', state.activeView === 'today' ? 'true' : 'false');
    $('tab-stats').classList.toggle('is-active', state.activeView === 'stats');
    $('tab-stats').setAttribute('aria-selected', state.activeView === 'stats' ? 'true' : 'false');

    $('view-today').classList.toggle('hidden', state.activeView !== 'today');
    $('view-stats').classList.toggle('hidden', state.activeView !== 'stats');

    if (state.activeView === 'stats') {
      renderStatsView();
    } else {
      renderTodayView();
    }
  }

  async function selectDate(nextDateStr) {
    const today = getTodayStr();
    if (!nextDateStr || nextDateStr > today) return;
    state.selectedDate = nextDateStr;
    state.expandedItemIds.clear();
    state.currentLog = await GroveFit.Storage.getWorkoutLog(state.selectedDate);
    renderHeader();
    if (state.activeView !== 'today') {
      switchView('today');
    } else {
      renderTodayView();
    }
  }

  /* ================================
     Event Binding
     ================================ */
  function bindEvents() {
    // View tabs
    $('tab-today').addEventListener('click', () => switchView('today'));
    $('tab-stats').addEventListener('click', () => switchView('stats'));

    // Header actions
    $('btn-weight-pill').addEventListener('click', openProfileModal);
    $('btn-weight-banner-open').addEventListener('click', openProfileModal);
    $('btn-edit-goal').addEventListener('click', openProfileModal);
    $('btn-sync-groveday').addEventListener('click', openGroveDayModal);
    $('btn-hero-groveday').addEventListener('click', openGroveDayModal);
    $('btn-hero-sync-tile').addEventListener('click', openGroveDayModal);
    $('btn-standalone-sync').addEventListener('click', openStandaloneSyncModal);

    // Date switcher
    $('btn-date-prev').addEventListener('click', () => selectDate(shiftDate(state.selectedDate, -1)));
    $('btn-date-next').addEventListener('click', () => selectDate(shiftDate(state.selectedDate, 1)));
    $('btn-date-today').addEventListener('click', () => selectDate(getTodayStr()));
    $('btn-date-pick').addEventListener('click', () => {
      const input = $('date-native-input');
      if (typeof input.showPicker === 'function') {
        try {
          input.showPicker();
          return;
        } catch (_) { /* fallback below */ }
      }
      input.focus();
      input.click();
    });
    $('date-native-input').addEventListener('change', (e) => {
      if (e.target.value) selectDate(e.target.value);
    });

    // Calorie total/net quick toggle on Hero
    $('btn-kcal-mode').addEventListener('click', async () => {
      const next = (state.settings && state.settings.calorieDisplayMode === 'net') ? 'total' : 'net';
      await GroveFit.Storage.saveSettings({ calorieDisplayMode: next });
      await refreshAllData({ notifyHub: false });
      showToast(next === 'net' ? '已切换为净活动消耗口径' : '已切换为总消耗口径');
    });

    // Duration edit modal
    $('btn-edit-duration').addEventListener('click', openDurationModal);
    $('dur-minus').addEventListener('click', () => {
      $('dur-input').value = Math.max(1, (Math.round(Number($('dur-input').value) || 20)) - 5);
    });
    $('dur-plus').addEventListener('click', () => {
      $('dur-input').value = Math.min(480, (Math.round(Number($('dur-input').value) || 20)) + 5);
    });
    $('btn-dur-save').addEventListener('click', () => {
      const val = Math.round(clamp(1, 480, Number($('dur-input').value) || 1));
      saveCustomDuration(val);
    });
    $('btn-dur-reset').addEventListener('click', () => saveCustomDuration(null));

    // Open picker triggers
    $('btn-add-exercise').addEventListener('click', () => openExercisePicker('all'));
    $('btn-add-more').addEventListener('click', () => openExercisePicker('all'));
    $('btn-empty-add').addEventListener('click', () => openExercisePicker('all'));
    document.querySelectorAll('[data-quick-muscle]').forEach((btn) => {
      btn.addEventListener('click', () => openExercisePicker(btn.dataset.quickMuscle));
    });

    // Workout list delegated events (quick steppers, drawers, live fields, delete)
    const workoutListEl = $('workout-list');
    workoutListEl.addEventListener('click', async (e) => {
      if (!(e.target instanceof Node)) return;
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const itemId = btn.dataset.itemId;
      if (!itemId || !state.currentLog) return;
      const item = (state.currentLog.items || []).find((x) => x.id === itemId);
      if (!item) return;

      if (action === 'toggle-drawer') {
        if (state.expandedItemIds.has(itemId)) {
          state.expandedItemIds.delete(itemId);
        } else {
          state.expandedItemIds.add(itemId);
        }
        renderWorkoutList(state.currentLog.items);
        return;
      }

      if (action === 'step-sets') {
        const delta = Number(btn.dataset.delta) || 0;
        const nextSets = clamp(1, 99, (Number(item.sets) || 1) + delta);
        await mutateWorkoutItem(itemId, { sets: nextSets });
        return;
      }

      if (action === 'step-duration') {
        const delta = Number(btn.dataset.delta) || 0;
        const nextDur = clamp(1, 480, (Number(item.durationMin) || 20) + delta);
        await mutateWorkoutItem(itemId, { durationMin: nextDur });
        return;
      }

      if (action === 'cardio-mode') {
        const mode = btn.dataset.mode;
        const ex = getCatalogExercise(item.exerciseId);
        if (mode === 'sets') {
          await mutateWorkoutItem(itemId, { durationMin: 0, sets: Math.max(1, Number(item.sets) || 3) });
        } else {
          const fallbackMin = Number(item.estimatedMinutes) || (ex && ex.defaultDurationMin) || 20;
          await mutateWorkoutItem(itemId, { durationMin: Math.max(1, fallbackMin), sets: 1 });
        }
        return;
      }

      if (action === 'nudge-field') {
        const field = btn.dataset.field;
        const delta = Number(btn.dataset.delta) || 0;
        const curVal = Number(item[field]) || 0;
        let nextVal = +(curVal + delta).toFixed(1);
        if (field === 'reps' || field === 'sets' || field === 'durationMin') nextVal = Math.max(1, Math.round(nextVal));
        else if (field === 'workSecPerSet') nextVal = Math.max(5, Math.round(nextVal));
        else if (field === 'restSecPerSet') nextVal = Math.max(0, Math.round(nextVal));
        else if (field === 'loadKg') nextVal = Math.max(0, nextVal);
        const patch = { [field]: nextVal };
        if (field === 'workSecPerSet' && item.loadType === 'timed') {
          patch.reps = nextVal;
        }
        await mutateWorkoutItem(itemId, patch);
        return;
      }

      if (action === 'set-intensity') {
        const intensity = btn.dataset.intensity;
        if (intensity) await mutateWorkoutItem(itemId, { intensity });
        return;
      }

      if (action === 'delete-item') {
        state.expandedItemIds.delete(itemId);
        await GroveFit.Storage.removeWorkoutItem(state.selectedDate, itemId);
        await refreshAllData({ notifyHub: true });
        showToast(`已移除「${item.name}」`);
      }
    });

    workoutListEl.addEventListener('input', (e) => {
      if (!(e.target instanceof HTMLElement)) return;
      const itemId = e.target.dataset.itemId;
      if (!itemId) return;

      if (e.target.dataset.liveField) {
        const field = e.target.dataset.liveField;
        const raw = Number(e.target.value);
        if (!Number.isFinite(raw)) return;
        let val = raw;
        if (field === 'reps' || field === 'sets' || field === 'durationMin') val = clamp(1, 480, Math.round(raw));
        else if (field === 'workSecPerSet') val = clamp(5, 600, Math.round(raw));
        else if (field === 'restSecPerSet') val = clamp(0, 600, Math.round(raw));
        else if (field === 'loadKg') val = clamp(0, 500, raw);

        const key = `${itemId}:${field}`;
        window.clearTimeout(liveInputTimers.get(key));
        liveInputTimers.set(key, window.setTimeout(() => {
          const patch = { [field]: val };
          if (field === 'workSecPerSet') {
            const cur = state.currentLog && (state.currentLog.items || []).find((x) => x.id === itemId);
            if (cur && cur.loadType === 'timed') patch.reps = val;
          }
          mutateWorkoutItem(itemId, patch, { inPlaceOnly: true });
        }, 160));
      } else if (e.target.dataset.liveNote) {
        const note = e.target.value || '';
        const key = `${itemId}:note`;
        window.clearTimeout(liveInputTimers.get(key));
        liveInputTimers.set(key, window.setTimeout(() => {
          mutateWorkoutItem(itemId, { note }, { inPlaceOnly: true });
        }, 300));
      }
    });

    // Picker events
    $('picker-search').addEventListener('input', (e) => {
      state.pickerQuery = e.target.value || '';
      $('btn-picker-clear').classList.toggle('hidden', !state.pickerQuery);
      renderPickerList();
    });
    $('btn-picker-clear').addEventListener('click', () => {
      state.pickerQuery = '';
      $('picker-search').value = '';
      $('btn-picker-clear').classList.add('hidden');
      renderPickerList();
      $('picker-search').focus();
    });

    $('picker-filter-bar').addEventListener('click', (e) => {
      if (!(e.target instanceof Node)) return;
      const btn = e.target.closest('[data-picker-filter]');
      if (!btn) return;
      state.pickerFilter = btn.dataset.pickerFilter;
      renderPickerFilterBar();
      renderPickerList();
    });

    $('picker-list').addEventListener('click', (e) => {
      if (!(e.target instanceof Node)) return;
      const editBtn = e.target.closest('[data-edit-custom-ex]');
      if (editBtn) {
        e.stopPropagation();
        openCustomExerciseModal(editBtn.dataset.editCustomEx);
        return;
      }
      const row = e.target.closest('[data-select-ex]');
      if (row) {
        openPickerConfigurePane(row.dataset.selectEx);
      }
    });

    $('picker-list').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (!(e.target instanceof Node)) return;
      const row = e.target.closest('[data-select-ex]');
      if (row) {
        e.preventDefault();
        openPickerConfigurePane(row.dataset.selectEx);
      }
    });

    const backToBrowse = () => {
      $('picker-config-pane').classList.add('hidden');
      $('picker-browse-pane').classList.remove('hidden');
    };
    $('btn-picker-back').addEventListener('click', backToBrowse);
    $('btn-picker-back-foot').addEventListener('click', backToBrowse);
    $('btn-picker-confirm').addEventListener('click', confirmAddExerciseFromPicker);

    $('cfg-fields').addEventListener('click', (e) => {
      if (!(e.target instanceof Node) || !state.pickerDraft) return;
      const stepBtn = e.target.closest('[data-cfg-step]');
      if (stepBtn) {
        const field = stepBtn.dataset.cfgStep;
        const delta = Number(stepBtn.dataset.delta) || 0;
        const next = field === 'durationMin'
          ? clamp(1, 480, (Number(state.pickerDraft.durationMin) || 20) + delta)
          : clamp(1, 99, (Number(state.pickerDraft.sets) || 1) + delta);
        state.pickerDraft[field] = next;
        const valEl = $('cfg-big-val');
        if (valEl) valEl.textContent = field === 'durationMin' ? `${next} 分钟` : `${next} 组`;
        if (field === 'durationMin') {
          document.querySelectorAll('#cfg-fields [data-cfg-dur-preset]').forEach((b) => {
            b.classList.toggle('is-active', Number(b.dataset.cfgDurPreset) === next);
          });
        }
        updatePickerLivePreview();
        return;
      }

      const presetBtn = e.target.closest('[data-cfg-dur-preset]');
      if (presetBtn) {
        const m = Number(presetBtn.dataset.cfgDurPreset) || 20;
        state.pickerDraft.durationMin = m;
        const valEl = $('cfg-big-val');
        if (valEl) valEl.textContent = `${m} 分钟`;
        document.querySelectorAll('#cfg-fields [data-cfg-dur-preset]').forEach((b) => {
          b.classList.toggle('is-active', Number(b.dataset.cfgDurPreset) === m);
        });
        updatePickerLivePreview();
        return;
      }

      const intBtn = e.target.closest('[data-cfg-intensity]');
      if (intBtn) {
        state.pickerDraft.intensity = intBtn.dataset.cfgIntensity;
        document.querySelectorAll('#cfg-fields [data-cfg-intensity]').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.cfgIntensity === state.pickerDraft.intensity);
        });
        updatePickerLivePreview();
      }
    });

    $('cfg-fields').addEventListener('input', (e) => {
      if (!(e.target instanceof HTMLElement) || !state.pickerDraft) return;
      const field = e.target.dataset.cfgInput;
      if (!field) return;
      const raw = Number(e.target.value);
      if (!Number.isFinite(raw)) return;
      state.pickerDraft[field] = Math.max(0, raw);
      updatePickerLivePreview();
    });

    // Custom exercise modal events
    $('btn-open-custom-ex').addEventListener('click', () => openCustomExerciseModal(null));
    $('cx-type').addEventListener('change', () => {
      if ($('cx-type').value === 'cardio') {
        $('cx-load-type').value = 'cardio';
      } else if ($('cx-load-type').value === 'cardio') {
        $('cx-load-type').value = 'weighted';
      }
      updateCustomExFormVisibility();
    });
    $('cx-load-type').addEventListener('change', updateCustomExFormVisibility);
    $('cx-intensity').addEventListener('change', updateCustomExFormVisibility);
    $('cx-custom-kcal').addEventListener('input', updateCustomExFormVisibility);
    $('form-custom-ex').addEventListener('submit', saveCustomExerciseForm);
    $('btn-cx-delete').addEventListener('click', deleteCurrentCustomExercise);

    // Profile modal events
    $('pf-weight-minus').addEventListener('click', () => {
      $('pf-weight').value = clamp(30, 200, (Number($('pf-weight').value) || 80) - 1);
    });
    $('pf-weight-plus').addEventListener('click', () => {
      $('pf-weight').value = clamp(30, 200, (Number($('pf-weight').value) || 80) + 1);
    });
    $('pf-goal').addEventListener('input', updateGoalPresetHighlights);
    $('pf-goal-presets').addEventListener('click', (e) => {
      if (!(e.target instanceof Node)) return;
      const btn = e.target.closest('[data-goal-preset]');
      if (!btn) return;
      $('pf-goal').value = btn.dataset.goalPreset;
      updateGoalPresetHighlights();
    });
    $('form-profile').addEventListener('submit', saveProfileForm);
    $('btn-export-json').addEventListener('click', handleExportBackupJson);
    $('btn-import-json').addEventListener('click', () => $('input-import-json').click());
    $('input-import-json').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) handleImportBackupFile(f);
      e.target.value = '';
    });

    // GroveDay sync modal events
    $('gd-species-group').addEventListener('click', (e) => {
      if (!(e.target instanceof Node)) return;
      const opt = e.target.closest('[data-subtag]');
      if (opt) selectGroveDaySpecies(opt.dataset.subtag);
    });
    $('gd-min-minus').addEventListener('click', () => {
      $('gd-minutes').value = Math.max(1, (Math.round(Number($('gd-minutes').value) || 20)) - 5);
      updateGroveDayGrowthHint();
    });
    $('gd-min-plus').addEventListener('click', () => {
      $('gd-minutes').value = Math.min(480, (Math.round(Number($('gd-minutes').value) || 20)) + 5);
      updateGroveDayGrowthHint();
    });
    $('gd-minutes').addEventListener('input', updateGroveDayGrowthHint);
    $('btn-gd-confirm').addEventListener('click', confirmSyncToGroveDay);
    $('gd-reuse-token').addEventListener('change', (e) => {
      $('gd-custom-token-wrap').classList.toggle('hidden', e.target.checked);
    });
    $('btn-gd-retry-preview').addEventListener('click', async () => {
      if (GroveFit.GroveDayBridge && typeof GroveFit.GroveDayBridge.saveConfig === 'function') {
        GroveFit.GroveDayBridge.saveConfig({
          reuseGistToken: $('gd-reuse-token').checked,
          token: ($('gd-token-input').value || '').trim(),
          passphrase: ($('gd-passphrase-input').value || '').trim()
        });
      }
      await loadGroveDayPreview();
    });

    // Standalone cloud sync modal events
    $('form-standalone-sync').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!GroveFit.GistSync) return;
      const token = ($('sync-token').value || '').trim();
      const passphrase = ($('sync-passphrase').value || '').trim();
      if (!token) {
        showToast('请填写 GitHub Token', 'warm');
        return;
      }
      const btn = $('btn-sync-connect');
      btn.disabled = true;
      btn.textContent = '连接并同步中...';
      try {
        await GroveFit.GistSync.connect({ token, passphrase });
        await refreshAllData({ notifyHub: true });
        closeModal('modal-sync');
        showToast('燃林云同步已连接并完成同步');
      } catch (err) {
        showToast((err && err.message) || '云同步连接失败', 'warm');
      } finally {
        btn.disabled = false;
        btn.textContent = '保存并同步';
      }
    });

    $('btn-sync-now').addEventListener('click', async () => {
      if (!GroveFit.GistSync) return;
      try {
        await GroveFit.GistSync.syncNow();
        await refreshAllData({ notifyHub: true });
        closeModal('modal-sync');
        showToast('燃林云同步已完成');
      } catch (err) {
        showToast((err && err.message) || '云同步失败', 'warm');
      }
    });

    $('btn-sync-disconnect').addEventListener('click', () => {
      if (!GroveFit.GistSync) return;
      GroveFit.GistSync.disconnect();
      updateStandaloneSyncUi();
      closeModal('modal-sync');
      showToast('已断开燃林云同步');
    });

    // Stats interactions: Month calendar nav + day click jump + Trend hover/tap + Dist sort toggle
    $('btn-cal-prev').addEventListener('click', () => {
      state.statsMonthKey = shiftMonthKey(state.statsMonthKey, -1);
      renderHeatmap(state.allLogs, state.statsMonthKey, getTodayStr());
    });
    $('btn-cal-next').addEventListener('click', () => {
      const nextKey = shiftMonthKey(state.statsMonthKey, 1);
      if (nextKey <= getMonthKey(getTodayStr())) {
        state.statsMonthKey = nextKey;
        renderHeatmap(state.allLogs, state.statsMonthKey, getTodayStr());
      }
    });
    $('heatmap-grid').addEventListener('click', (e) => {
      if (!(e.target instanceof Node)) return;
      const cell = e.target.closest('[data-jump-date]');
      if (!cell || cell.disabled) return;
      selectDate(cell.dataset.jumpDate);
    });

    const trendWrap = $('trend-chart-wrap');
    trendWrap.addEventListener('pointerover', (e) => {
      if (!(e.target instanceof Node)) return;
      const g = e.target.closest('[data-trend-idx]');
      if (g) updateTrendTooltip(Number(g.dataset.trendIdx), true);
    });
    trendWrap.addEventListener('click', (e) => {
      if (!(e.target instanceof Node)) return;
      const g = e.target.closest('[data-trend-idx]');
      if (!g) return;
      const idx = Number(g.dataset.trendIdx);
      if (state.trendSelectedIdx === idx && state.trendData[idx]) {
        selectDate(state.trendData[idx].date);
      } else {
        updateTrendTooltip(idx, true);
      }
    });

    $('btn-dist-sets').addEventListener('click', () => {
      state.distSortBy = 'sets';
      renderMuscleDistribution(state.allLogs, getTodayStr());
    });
    $('btn-dist-kcal').addEventListener('click', () => {
      state.distSortBy = 'kcal';
      renderMuscleDistribution(state.allLogs, getTodayStr());
    });

    // Modal close buttons & backdrop clicks (guarded with instanceof Node!)
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });

    window.addEventListener('click', (e) => {
      if (!(e.target instanceof Node)) return;
      for (const mid of MODAL_IDS) {
        const backdrop = $(mid);
        if (!backdrop || backdrop.classList.contains('hidden')) continue;
        const sheet = backdrop.querySelector('.modal-sheet');
        if (backdrop.contains(e.target) && sheet && !sheet.contains(e.target)) {
          closeModal(mid);
          break;
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeTopmostModal();
      }
    });
  }

  /* ================================
     Bootstrap
     ================================ */
  async function init() {
    try {
      if (!GroveFit.Storage) {
        console.error('[GroveFit] Storage module missing.');
      } else {
        await GroveFit.Storage.init();
      }

      bindEvents();

      // Subscribe to GistSync remote merges so UI auto-refreshes after cloud sync
      if (GroveFit.GistSync && typeof GroveFit.GistSync.onStatusChange === 'function') {
        GroveFit.GistSync.onStatusChange((evt) => {
          updateStandaloneSyncUi();
          if (evt && evt.dataChanged) {
            refreshAllData({ notifyHub: true });
          }
        });
      }

      if (GroveFit.Storage) {
        await refreshAllData({ notifyHub: false });
      }
    } catch (err) {
      console.error('[GroveFit] Init error:', err);
    } finally {
      appReady = true;
      if (resolveAppReady) resolveAppReady();
      registerWithHub();
      notifyHubSummary();
    }
  }

  GroveFit.App = {
    init,
    isReady: () => appReady,
    whenReady: () => appReadyPromise,
    refreshAllData,
    selectDate,
    switchView,
    getTodaySummary: buildTodaySummary
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      init().catch((err) => console.error('[GroveFit] Init error:', err));
    });
  } else {
    init().catch((err) => console.error('[GroveFit] Init error:', err));
  }
})();
