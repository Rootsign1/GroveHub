/* ========================================================
   森间 · GroveHub — Same-Origin Bus & Unified State Bridge
   Coordinates keep-alive iframes: groveday / grovefit / groveread
   Zero build, zero external dependencies, localStorage-only creds
   ======================================================== */
(function () {
  'use strict';

  const HUB_SYNC_CONFIG_KEY = 'grovehub_sync_config_v1';
  const HUB_SESSION_TAB_KEY = 'grovehub_session_tab_v1';

  const APP_ORDER = ['groveday', 'grovefit', 'groveread'];

  const APP_META = {
    groveday: {
      id: 'groveday',
      name: '森屿',
      en: 'GroveDay',
      src: 'apps/groveday/index.html',
      storageKey: 'groveday_gist_sync_config_v1',
      gistFilename: 'groveday-forest-sync.json'
    },
    grovefit: {
      id: 'grovefit',
      name: '燃林',
      en: 'GroveFit',
      src: 'apps/grovefit/index.html',
      storageKey: 'grovefit_gist_sync_config_v1',
      gistFilename: 'grovefit-workout-sync.json'
    },
    groveread: {
      id: 'groveread',
      name: '栖页',
      en: 'GroveRead',
      src: 'apps/groveread/index.html',
      storageKey: 'groveread_gist_sync_config_v1',
      gistFilename: 'groveread-library-sync.json'
    }
  };

  function isValidAppId(appId) {
    return typeof appId === 'string' && Object.prototype.hasOwnProperty.call(APP_META, appId);
  }

  function todayStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function safeReadJson(key) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return { exists: false, data: null };
      return { exists: true, data: JSON.parse(raw) };
    } catch (err) {
      return { exists: false, data: null };
    }
  }

  function safeWriteJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('[GroveHub] Failed to persist localStorage key:', key, err);
      return false;
    }
  }

  function defaultSubAppSyncConfig() {
    return {
      token: '',
      gistId: '',
      gistUrl: '',
      username: '',
      passphrase: '',
      lastSyncedAt: ''
    };
  }

  function normalizeSharedConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      token: typeof src.token === 'string' ? src.token.trim() : '',
      passphrase: typeof src.passphrase === 'string' ? src.passphrase.trim() : '',
      updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : ''
    };
  }

  // Internal state
  const registeredApps = Object.create(null);
  const readyWaiters = Object.create(null);
  const frameMountedAt = Object.create(null);
  const frameTimedOut = Object.create(null);
  const summaries = Object.create(null);
  const listeners = new Map();

  const moduleSyncStatus = {
    groveday: { status: 'disconnected', lastError: '', lastSyncedAt: '', username: '', gistUrl: '' },
    grovefit: { status: 'disconnected', lastError: '', lastSyncedAt: '', username: '', gistUrl: '' },
    groveread: { status: 'disconnected', lastError: '', lastSyncedAt: '', username: '', gistUrl: '' }
  };

  let activeTab = 'groveday';
  let immersiveMode = false;
  let frameMounter = null;
  let activeSyncAllPromise = null;

  // Event Bus
  function on(event, fn) {
    if (typeof event !== 'string' || !event || typeof fn !== 'function') {
      return function noop() {};
    }
    if (!listeners.has(event)) {
      listeners.set(event, new Set());
    }
    const set = listeners.get(event);
    set.add(fn);
    return function unsubscribe() {
      off(event, fn);
    };
  }

  function off(event, fn) {
    const set = listeners.get(event);
    if (set) {
      set.delete(fn);
      if (set.size === 0) listeners.delete(event);
    }
  }

  function emit(event, detail) {
    const set = listeners.get(event);
    if (!set || set.size === 0) return;
    Array.from(set).forEach((fn) => {
      try {
        fn(detail);
      } catch (err) {
        console.warn(`[GroveHub] Event listener error on "${event}":`, err);
      }
    });
  }

  // Frame Mounting Support
  function setFrameMounter(fn) {
    frameMounter = typeof fn === 'function' ? fn : null;
  }

  function mountAppFrame(appId, options) {
    if (!isValidAppId(appId)) return false;
    const opts = options && typeof options === 'object' ? options : {};
    const forceReload = Boolean(opts.forceReload);

    if (forceReload || !frameMountedAt[appId]) {
      frameMountedAt[appId] = Date.now();
    }
    if (forceReload) {
      frameTimedOut[appId] = false;
    }

    if (frameMounter) {
      try {
        frameMounter(appId, opts);
        return true;
      } catch (err) {
        console.warn('[GroveHub] frameMounter error:', err);
      }
    }
    if (typeof document !== 'undefined') {
      const iframe = document.getElementById(`frame-${appId}`);
      if (iframe) {
        const targetSrc = iframe.getAttribute('data-src') || APP_META[appId].src;
        const curSrc = iframe.getAttribute('src');
        if (forceReload && curSrc) {
          iframe.removeAttribute('src');
          try {
            iframe.src = 'about:blank';
          } catch (e) {}
          setTimeout(() => {
            if (targetSrc) iframe.setAttribute('src', targetSrc);
          }, 20);
          return true;
        }
        if (!curSrc && targetSrc) {
          iframe.setAttribute('src', targetSrc);
          return true;
        }
      }
    }
    return false;
  }

  // Hydrate initial per-module status from existing localStorage configs
  function refreshModuleSyncMetaFromStorage(appId) {
    const ids = appId && isValidAppId(appId) ? [appId] : APP_ORDER;
    const shared = getSharedSyncConfig();
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    ids.forEach((id) => {
      const meta = APP_META[id];
      const stored = safeReadJson(meta.storageKey);
      const data = stored.exists && stored.data ? stored.data : defaultSubAppSyncConfig();
      const token = (data.token || '').trim() || shared.token;
      const cur = moduleSyncStatus[id];

      cur.lastSyncedAt = data.lastSyncedAt || cur.lastSyncedAt || '';
      cur.username = data.username || cur.username || '';
      cur.gistUrl = data.gistUrl || cur.gistUrl || '';

      if (cur.status === 'syncing') return;
      if (!token) {
        cur.status = 'disconnected';
        cur.lastError = '';
      } else if (isOffline && cur.status !== 'error') {
        cur.status = 'offline';
      } else if (cur.status === 'disconnected') {
        cur.status = cur.lastSyncedAt ? 'synced' : 'idle';
      }
    });
  }

  // Unified Cloud Sync Config (localStorage ONLY)
  function getSharedSyncConfig() {
    const hubStored = safeReadJson(HUB_SYNC_CONFIG_KEY);
    if (hubStored.exists && hubStored.data && typeof hubStored.data === 'object') {
      return normalizeSharedConfig(hubStored.data);
    }

    // First run auto-hydration from existing GroveDay / GroveRead / GroveFit configs
    const migrationOrder = ['groveday', 'groveread', 'grovefit'];
    for (let i = 0; i < migrationOrder.length; i++) {
      const id = migrationOrder[i];
      const subStored = safeReadJson(APP_META[id].storageKey);
      if (subStored.exists && subStored.data && typeof subStored.data.token === 'string') {
        const token = subStored.data.token.trim();
        if (token) {
          const hydrated = {
            token,
            passphrase: typeof subStored.data.passphrase === 'string'
              ? subStored.data.passphrase.trim()
              : '',
            updatedAt: new Date().toISOString()
          };
          safeWriteJson(HUB_SYNC_CONFIG_KEY, hydrated);
          return hydrated;
        }
      }
    }

    return normalizeSharedConfig(null);
  }

  function propagateConfigToSubAppStorage(appId, cleanToken, cleanPassphrase) {
    const meta = APP_META[appId];
    const stored = safeReadJson(meta.storageKey);
    const prev = Object.assign(
      defaultSubAppSyncConfig(),
      stored.exists && stored.data ? stored.data : {}
    );
    const prevToken = (prev.token || '').trim();

    let next;
    if (!cleanToken) {
      next = defaultSubAppSyncConfig();
    } else if (prevToken === cleanToken) {
      next = Object.assign({}, prev, {
        token: cleanToken,
        passphrase: cleanPassphrase
      });
    } else {
      next = Object.assign(defaultSubAppSyncConfig(), {
        token: cleanToken,
        passphrase: cleanPassphrase
      });
    }

    safeWriteJson(meta.storageKey, next);
    return next;
  }

  function applyConfigToLiveApp(appId, cleanToken, cleanPassphrase) {
    const api = registeredApps[appId];
    if (!api) return;
    const fn = typeof api.applySharedSyncConfig === 'function'
      ? api.applySharedSyncConfig
      : (typeof api.applySharedConfig === 'function' ? api.applySharedConfig : null);
    if (!fn) return;
    try {
      const ret = fn.call(api, { token: cleanToken, passphrase: cleanPassphrase });
      if (ret && typeof ret.catch === 'function') {
        ret.catch((err) => {
          console.warn(`[GroveHub] applySharedSyncConfig async error in ${appId}:`, err);
        });
      }
    } catch (err) {
      console.warn(`[GroveHub] applySharedSyncConfig error in ${appId}:`, err);
    }
  }

  function saveSharedSyncConfig(input) {
    const cleanToken = input && typeof input.token === 'string' ? input.token.trim() : '';
    const cleanPassphrase = input && typeof input.passphrase === 'string' ? input.passphrase.trim() : '';

    const saved = {
      token: cleanToken,
      passphrase: cleanPassphrase,
      updatedAt: new Date().toISOString()
    };

    // 1. Persist unified Hub config in localStorage ONLY
    safeWriteJson(HUB_SYNC_CONFIG_KEY, saved);

    // 2. Propagate cleanly to all 3 sub-app localStorage keys
    APP_ORDER.forEach((appId) => {
      const nextSub = propagateConfigToSubAppStorage(appId, cleanToken, cleanPassphrase);
      if (!cleanToken) {
        moduleSyncStatus[appId] = {
          status: 'disconnected',
          lastError: '',
          lastSyncedAt: '',
          username: '',
          gistUrl: ''
        };
      } else {
        moduleSyncStatus[appId] = {
          status: nextSub.lastSyncedAt ? 'synced' : 'idle',
          lastError: '',
          lastSyncedAt: nextSub.lastSyncedAt || '',
          username: nextSub.username || '',
          gistUrl: nextSub.gistUrl || ''
        };
      }
    });

    // 3. Push live to every registered iframe
    APP_ORDER.forEach((appId) => {
      applyConfigToLiveApp(appId, cleanToken, cleanPassphrase);
    });

    emit('hub:sync-config-changed', saved);
    emit('hub:sync-status', getModuleSyncStates());
    return saved;
  }

  function disconnectAllSync() {
    return saveSharedSyncConfig({ token: '', passphrase: '' });
  }

  function getModuleSyncStates() {
    refreshModuleSyncMetaFromStorage();
    return {
      groveday: Object.assign({}, moduleSyncStatus.groveday),
      grovefit: Object.assign({}, moduleSyncStatus.grovefit),
      groveread: Object.assign({}, moduleSyncStatus.groveread)
    };
  }

  // App Registration & Readiness
  function resolveWaiters(appId, api) {
    const list = readyWaiters[appId];
    if (!Array.isArray(list) || list.length === 0) return;
    delete readyWaiters[appId];
    list.forEach((waiter) => {
      clearTimeout(waiter.timer);
      if (waiter.healTimer) clearTimeout(waiter.healTimer);
      waiter.resolve(api);
    });
  }

  function registerApp(appId, api) {
    if (!isValidAppId(appId)) {
      console.warn('[GroveHub] Ignored registerApp for unknown appId:', appId);
      return false;
    }
    if (!api || typeof api !== 'object') {
      console.warn('[GroveHub] Ignored registerApp with invalid api for:', appId);
      return false;
    }

    registeredApps[appId] = api;
    frameTimedOut[appId] = false;
    resolveWaiters(appId, api);

    // Push current shared sync config if configured (ensures newly loaded modules stay aligned)
    const shared = getSharedSyncConfig();
    if (shared.token) {
      propagateConfigToSubAppStorage(appId, shared.token, shared.passphrase);
      applyConfigToLiveApp(appId, shared.token, shared.passphrase);
    }

    refreshModuleSyncMetaFromStorage(appId);
    emit('hub:app-ready', { appId, api });
    emit('hub:sync-status', getModuleSyncStates());

    // Fetch initial summary asynchronously (works for sync or async getTodaySummary)
    refreshSummary(appId).catch((err) => {
      console.warn(`[GroveHub] Initial summary refresh failed for ${appId}:`, err);
    });

    return true;
  }

  function getApp(appId) {
    return isValidAppId(appId) ? (registeredApps[appId] || null) : null;
  }

  function ensureAppReady(appId, timeoutMs) {
    const limit = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 12000;
    if (!isValidAppId(appId)) {
      return Promise.reject(new Error(`未知的森间模块：${String(appId)}`));
    }
    if (registeredApps[appId]) {
      return Promise.resolve(registeredApps[appId]);
    }

    const mountedAt = frameMountedAt[appId] || 0;
    const isStaleMount = mountedAt > 0 && (Date.now() - mountedAt > 6000);
    if (frameTimedOut[appId] || isStaleMount) {
      mountAppFrame(appId, { forceReload: true });
    } else {
      mountAppFrame(appId);
    }

    const halfDelay = Math.max(1000, Math.floor(limit * 0.5));

    return new Promise((resolve, reject) => {
      if (!readyWaiters[appId]) {
        readyWaiters[appId] = [];
      }
      const waiter = {
        resolve,
        reject,
        healTimer: null,
        timer: null
      };
      waiter.healTimer = setTimeout(() => {
        if (!registeredApps[appId]) {
          const lastMount = frameMountedAt[appId] || 0;
          if (!lastMount || (Date.now() - lastMount >= halfDelay - 200)) {
            console.warn(`[GroveHub] Module "${appId}" still loading after ${halfDelay}ms, forcing iframe reload.`);
            mountAppFrame(appId, { forceReload: true });
          }
        }
      }, halfDelay);
      waiter.timer = setTimeout(() => {
        if (waiter.healTimer) clearTimeout(waiter.healTimer);
        const list = readyWaiters[appId];
        if (Array.isArray(list)) {
          const idx = list.indexOf(waiter);
          if (idx !== -1) list.splice(idx, 1);
        }
        if (!registeredApps[appId]) {
          frameTimedOut[appId] = true;
        }
        reject(new Error(`模块「${APP_META[appId].name}」加载超时，请稍后重试。`));
      }, limit);
      readyWaiters[appId].push(waiter);
    });
  }

  // Navigation & Immersive Mode
  function switchTab(appId) {
    if (!isValidAppId(appId)) return activeTab;

    const prevTab = activeTab;
    if (immersiveMode && appId !== 'groveread') {
      setImmersive(false);
    }

    activeTab = appId;
    try {
      sessionStorage.setItem(HUB_SESSION_TAB_KEY, appId);
    } catch (err) {}

    mountAppFrame(appId);

    emit('hub:tab-change', { appId, prevTab });
    return activeTab;
  }

  function getActiveTab() {
    return activeTab;
  }

  function setImmersive(isImmersive) {
    const next = Boolean(isImmersive);
    if (immersiveMode === next && typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('hub-immersive', next);
      return next;
    }
    immersiveMode = next;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('hub-immersive', next);
    }
    emit('hub:immersive', { immersive: next });
    return next;
  }

  function isImmersive() {
    return immersiveMode;
  }

  // Modal Triggers (for sub-apps or shell)
  function openSyncModal(options) {
    emit('hub:open-sync-modal', options || {});
  }

  function openOverviewModal(options) {
    emit('hub:open-overview-modal', options || {});
  }

  // Instant In-App 森屿 (GroveDay) Planting Bridge
  async function previewGroveDayEntry(date, habitId) {
    const grovedayApi = await ensureAppReady('groveday');
    if (typeof grovedayApi.previewEntry !== 'function') {
      throw new Error('森屿模块尚未就绪（缺少 previewEntry 接口）。');
    }
    return await grovedayApi.previewEntry(date || todayStr(), habitId);
  }

  async function syncToGroveDay(payload) {
    const grovedayApi = await ensureAppReady('groveday');
    if (typeof grovedayApi.upsertExternalEntry !== 'function') {
      throw new Error('森屿模块尚未就绪（缺少 upsertExternalEntry 接口）。');
    }
    const result = await grovedayApi.upsertExternalEntry(payload);

    // Refresh 森屿 summary immediately so Today Overview stays accurate
    try {
      await refreshSummary('groveday');
    } catch (err) {
      console.warn('[GroveHub] Failed to refresh groveday summary after planting:', err);
    }

    emit('hub:planted', {
      payload: payload || {},
      result
    });
    return result;
  }

  // Unified Multi-Module Cloud Sync
  async function syncSingleModule(appId, sharedCfg) {
    const meta = APP_META[appId];
    moduleSyncStatus[appId].status = 'syncing';
    moduleSyncStatus[appId].lastError = '';
    emit('hub:sync-status', getModuleSyncStates());

    try {
      const api = await ensureAppReady(appId, 20000);
      if (typeof api.triggerCloudSync !== 'function') {
        throw new Error(`模块「${meta.name}」未提供云同步接口。`);
      }

      // Ensure live sub-app has latest shared credentials before triggering
      if (sharedCfg && sharedCfg.token) {
        propagateConfigToSubAppStorage(appId, sharedCfg.token, sharedCfg.passphrase);
        applyConfigToLiveApp(appId, sharedCfg.token, sharedCfg.passphrase);
      }

      const rawResult = await api.triggerCloudSync();
      const storedAfter = safeReadJson(meta.storageKey);
      const subCfg = storedAfter.exists && storedAfter.data ? storedAfter.data : {};

      if (!rawResult || typeof rawResult !== 'object') {
        const prevState = moduleSyncStatus[appId] || {};
        const errMsg = prevState.lastError || `${meta.name} 同步未返回有效结果（状态：${prevState.status || 'unknown'}），请稍后重试。`;
        moduleSyncStatus[appId] = {
          status: 'error',
          lastError: errMsg,
          lastSyncedAt: subCfg.lastSyncedAt || prevState.lastSyncedAt || '',
          username: subCfg.username || prevState.username || '',
          gistUrl: subCfg.gistUrl || prevState.gistUrl || ''
        };
        emit('hub:sync-status', getModuleSyncStates());
        return {
          ok: false,
          status: 'error',
          error: errMsg,
          raw: rawResult
        };
      }

      if (rawResult.skipped) {
        moduleSyncStatus[appId] = {
          status: 'disconnected',
          lastError: '',
          lastSyncedAt: subCfg.lastSyncedAt || '',
          username: subCfg.username || '',
          gistUrl: subCfg.gistUrl || ''
        };
        emit('hub:sync-status', getModuleSyncStates());
        return {
          ok: false,
          skipped: true,
          status: 'disconnected',
          raw: rawResult
        };
      }

      if (rawResult.ok === false || rawResult.status === 'error' || rawResult.status === 'offline') {
        const isOfflineStatus = rawResult.status === 'offline' || (typeof navigator !== 'undefined' && navigator.onLine === false);
        const nextStatus = isOfflineStatus ? 'offline' : 'error';
        const errMsg = rawResult.error || rawResult.lastError || (isOfflineStatus ? '当前处于离线状态' : `${meta.name} 同步失败（状态：${rawResult.status || 'error'}）`);
        moduleSyncStatus[appId] = {
          status: nextStatus,
          lastError: errMsg,
          lastSyncedAt: subCfg.lastSyncedAt || moduleSyncStatus[appId].lastSyncedAt || '',
          username: subCfg.username || moduleSyncStatus[appId].username || '',
          gistUrl: subCfg.gistUrl || moduleSyncStatus[appId].gistUrl || ''
        };
        emit('hub:sync-status', getModuleSyncStates());
        return {
          ok: false,
          status: nextStatus,
          error: errMsg,
          raw: rawResult
        };
      }

      const syncedAt = (rawResult && rawResult.lastSyncedAt)
        || subCfg.lastSyncedAt
        || new Date().toISOString();
      const username = (rawResult && rawResult.username)
        || subCfg.username
        || moduleSyncStatus[appId].username
        || '';
      const gistUrl = (rawResult && rawResult.gistUrl)
        || subCfg.gistUrl
        || moduleSyncStatus[appId].gistUrl
        || '';

      moduleSyncStatus[appId] = {
        status: 'synced',
        lastError: '',
        lastSyncedAt: syncedAt,
        username,
        gistUrl
      };

      // Refresh module's today summary after cloud merge
      try {
        await refreshSummary(appId);
      } catch (err) {}

      emit('hub:sync-status', getModuleSyncStates());
      return {
        ok: true,
        status: 'synced',
        lastSyncedAt: syncedAt,
        username,
        gistUrl,
        raw: rawResult
      };
    } catch (err) {
      const errMsg = (err && err.message) ? err.message : `${meta.name} 同步失败，请稍后重试。`;
      const isOfflineErr = typeof navigator !== 'undefined' && navigator.onLine === false;
      moduleSyncStatus[appId] = {
        status: isOfflineErr ? 'offline' : 'error',
        lastError: errMsg,
        lastSyncedAt: moduleSyncStatus[appId].lastSyncedAt || '',
        username: moduleSyncStatus[appId].username || '',
        gistUrl: moduleSyncStatus[appId].gistUrl || ''
      };
      emit('hub:sync-status', getModuleSyncStates());
      return {
        ok: false,
        status: moduleSyncStatus[appId].status,
        error: errMsg
      };
    }
  }

  async function syncAllModules() {
    if (activeSyncAllPromise) {
      return activeSyncAllPromise;
    }

    const sharedCfg = getSharedSyncConfig();
    if (!sharedCfg.token) {
      const disconnected = {
        groveday: { ok: false, skipped: true, status: 'disconnected', error: '未配置同步密钥' },
        grovefit: { ok: false, skipped: true, status: 'disconnected', error: '未配置同步密钥' },
        groveread: { ok: false, skipped: true, status: 'disconnected', error: '未配置同步密钥' }
      };
      emit('hub:sync-status', getModuleSyncStates());
      return disconnected;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const offlineMsg = '当前处于离线状态，数据已安全保存在本地，联网后再试。';
      const offlineRes = {};
      APP_ORDER.forEach((appId) => {
        moduleSyncStatus[appId].status = 'offline';
        moduleSyncStatus[appId].lastError = offlineMsg;
        offlineRes[appId] = { ok: false, status: 'offline', error: offlineMsg };
      });
      emit('hub:sync-status', getModuleSyncStates());
      return offlineRes;
    }

    activeSyncAllPromise = (async () => {
      const results = {
        groveday: null,
        grovefit: null,
        groveread: null
      };
      for (let i = 0; i < APP_ORDER.length; i++) {
        const appId = APP_ORDER[i];
        results[appId] = await syncSingleModule(appId, sharedCfg);
      }
      return results;
    })();

    try {
      return await activeSyncAllPromise;
    } finally {
      activeSyncAllPromise = null;
    }
  }

  // Live Today Summary Aggregation
  function notifySummaryChanged(appId, summary) {
    if (!isValidAppId(appId)) return;
    summaries[appId] = summary && typeof summary === 'object'
      ? Object.assign({}, summary, { _updatedAt: Date.now() })
      : null;
    emit('hub:summary', {
      appId,
      summary: summaries[appId],
      overview: getTodayOverview()
    });
  }

  async function refreshSummary(appId) {
    if (!isValidAppId(appId)) return null;
    const api = registeredApps[appId];
    if (!api || typeof api.getTodaySummary !== 'function') {
      return summaries[appId] || null;
    }
    const summary = await Promise.resolve(api.getTodaySummary());
    notifySummaryChanged(appId, summary);
    return summary;
  }

  async function refreshAllSummaries(options) {
    const loadUnmounted = Boolean(options && options.loadUnmounted);
    await Promise.all(
      APP_ORDER.map(async (appId) => {
        try {
          if (!registeredApps[appId] && loadUnmounted) {
            await ensureAppReady(appId, 10000);
          }
          if (registeredApps[appId]) {
            await refreshSummary(appId);
          }
        } catch (err) {
          console.warn(`[GroveHub] Summary refresh skipped for ${appId}:`, err);
        }
      })
    );
    return getTodayOverview();
  }

  function getTodayOverview() {
    return {
      date: todayStr(),
      groveday: summaries.groveday ? Object.assign({}, summaries.groveday) : null,
      grovefit: summaries.grovefit ? Object.assign({}, summaries.grovefit) : null,
      groveread: summaries.groveread ? Object.assign({}, summaries.groveread) : null,
      ready: {
        groveday: Boolean(registeredApps.groveday),
        grovefit: Boolean(registeredApps.grovefit),
        groveread: Boolean(registeredApps.groveread)
      }
    };
  }

  // React cleanly to browser online/offline changes
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', () => {
      refreshModuleSyncMetaFromStorage();
      APP_ORDER.forEach((appId) => {
        if (moduleSyncStatus[appId].status === 'offline') {
          moduleSyncStatus[appId].status = moduleSyncStatus[appId].lastSyncedAt ? 'synced' : 'idle';
          moduleSyncStatus[appId].lastError = '';
        }
      });
      emit('hub:sync-status', getModuleSyncStates());
    });
    window.addEventListener('offline', () => {
      const cfg = getSharedSyncConfig();
      if (!cfg.token) return;
      APP_ORDER.forEach((appId) => {
        if (moduleSyncStatus[appId].status !== 'syncing') {
          moduleSyncStatus[appId].status = 'offline';
        }
      });
      emit('hub:sync-status', getModuleSyncStates());
    });
  }

  // Initialize sync status state from localStorage on script boot
  refreshModuleSyncMetaFromStorage();

  window.GroveHub = {
    version: '1.0.0',
    APP_ORDER: APP_ORDER.slice(),
    APP_META,

    // Core app registry & iframe lifecycle
    registerApp,
    getApp,
    ensureAppReady,
    setFrameMounter,
    mountAppFrame,

    // Navigation & immersive mode
    switchTab,
    getActiveTab,
    setImmersive,
    isImmersive,

    // Unified modals
    openSyncModal,
    openOverviewModal,

    // Instant in-app 森屿 planting bridge
    previewGroveDayEntry,
    syncToGroveDay,

    // Unified cloud sync config & orchestration
    getSharedSyncConfig,
    saveSharedSyncConfig,
    disconnectAllSync,
    getModuleSyncStates,
    syncAllModules,

    // Live today summary aggregation & event bus
    notifySummaryChanged,
    refreshSummary,
    refreshAllSummaries,
    getTodayOverview,
    on,
    off,
    emit
  };
})();
