(function () {
  'use strict';

  const Grove = (window.Grove = window.Grove || {});

  function getParentHub() {
    try {
      if (window.parent && window.parent !== window && window.parent.GroveHub) {
        return window.parent.GroveHub;
      }
    } catch (e) {
      // Cross-origin frame guard
    }
    return null;
  }

  function isInHub() {
    return Boolean(getParentHub());
  }

  function getTodaySummary() {
    if (Grove.App && typeof Grove.App.getTodaySummary === 'function') {
      return Grove.App.getTodaySummary();
    }
    return {
      date: Grove.Models ? Grove.Models.todayStr() : new Date().toISOString().slice(0, 10),
      plantedCount: 0,
      treeCount: 0,
      sproutCount: 0,
      totalActiveHabits: 0,
      entries: []
    };
  }

  function notifySummaryChanged() {
    const hub = getParentHub();
    if (hub && typeof hub.notifySummaryChanged === 'function') {
      try {
        hub.notifySummaryChanged('groveday', getTodaySummary());
      } catch (e) {}
    }
  }

  async function previewEntry(date, habitId) {
    if (Grove.App && typeof Grove.App.previewEntry === 'function') {
      return await Grove.App.previewEntry(date, habitId);
    }
    return { existingEntry: null, habit: null, source: 'in-app' };
  }

  async function upsertExternalEntry(payload) {
    if (!Grove.App || typeof Grove.App.upsertExternalEntry !== 'function') {
      throw new Error('森屿核心模块尚未就绪，请稍后再试。');
    }
    return await Grove.App.upsertExternalEntry(payload);
  }

  function applySharedSyncConfig(cfg) {
    if (!Grove.GistSync || typeof Grove.GistSync.applySharedConfig !== 'function') {
      return { configured: false, status: 'disconnected' };
    }
    const nextState = Grove.GistSync.applySharedConfig(cfg || {});
    if (Grove.App && typeof Grove.App.refreshSyncUI === 'function') {
      Grove.App.refreshSyncUI(nextState);
    }
    return nextState;
  }

  async function triggerCloudSync() {
    if (Grove.App && typeof Grove.App.whenReady === 'function') {
      await Grove.App.whenReady();
    }
    if (!Grove.GistSync || !Grove.GistSync.isConfigured()) {
      return Object.assign(
        { ok: false, skipped: true, configured: false, status: 'disconnected', lastError: '', error: '' },
        Grove.GistSync ? Grove.GistSync.getState() : {}
      );
    }
    try {
      const res = await Grove.GistSync.syncNow('hub');
      const state = Grove.GistSync.getState();
      if (state.status === 'synced') {
        return Object.assign(
          {},
          state,
          {
            ok: true,
            skipped: false,
            dataChanged: Boolean(res && res.dataChanged),
            error: ''
          }
        );
      }
      if (state.status === 'offline') {
        return Object.assign(
          {},
          state,
          {
            ok: false,
            skipped: false,
            status: 'offline',
            error: state.lastError || '当前处于离线状态'
          }
        );
      }
      return Object.assign(
        {},
        state,
        {
          ok: false,
          skipped: false,
          error: state.lastError || `森屿同步未完成（状态：${state.status || 'unknown'}）`
        }
      );
    } catch (err) {
      const state = Grove.GistSync.getState();
      const errMsg = (err && err.message) || state.lastError || '森屿同步失败，请稍后重试。';
      return Object.assign(
        {},
        state,
        {
          ok: false,
          skipped: false,
          status: state.status === 'offline' ? 'offline' : 'error',
          error: errMsg
        }
      );
    }
  }

  function onTabVisible() {
    if (Grove.App && typeof Grove.App.resizeForest === 'function') {
      Grove.App.resizeForest();
    }
  }

  function registerWithHub() {
    const hub = getParentHub();
    if (!hub || typeof hub.registerApp !== 'function') return;

    const ready = (Grove.App && typeof Grove.App.whenReady === 'function')
      ? Grove.App.whenReady()
      : Promise.resolve();

    ready.then(() => {
      const currentHub = getParentHub();
      if (!currentHub || typeof currentHub.registerApp !== 'function') return;
      currentHub.registerApp('groveday', {
        getTodaySummary,
        previewEntry,
        upsertExternalEntry,
        applySharedSyncConfig,
        triggerCloudSync,
        onTabVisible
      });
      if (typeof currentHub.on === 'function') {
        currentHub.on('hub:tab-change', (detail) => {
          if (detail && detail.appId === 'groveday') {
            setTimeout(onTabVisible, 30);
          }
        });
      }
    }).catch((err) => {
      console.warn('[GroveDay HubBridge] Registration failed:', err);
    });
  }

  Grove.HubBridge = {
    isInHub,
    getHub: getParentHub,
    getTodaySummary,
    notifySummaryChanged,
    previewEntry,
    upsertExternalEntry,
    applySharedSyncConfig,
    triggerCloudSync,
    onTabVisible
  };

  registerWithHub();
})();
