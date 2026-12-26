(function () {
  'use strict';

  const GroveRead = (window.GroveRead = window.GroveRead || {});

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
    if (GroveRead.App && typeof GroveRead.App.getTodaySummary === 'function') {
      return GroveRead.App.getTodaySummary();
    }
    const today = (GroveRead.Models && typeof GroveRead.Models.todayStr === 'function')
      ? GroveRead.Models.todayStr()
      : new Date().toISOString().slice(0, 10);
    return {
      date: today,
      readingSeconds: 0,
      readingMinutes: 0,
      dailyGoalMinutes: 20,
      bookCount: 0,
      todayBooks: [],
      groveSyncedMinutes: 0
    };
  }

  function notifySummaryChanged() {
    const hub = getParentHub();
    if (hub && typeof hub.notifySummaryChanged === 'function') {
      try {
        hub.notifySummaryChanged('groveread', getTodaySummary());
      } catch (e) {}
    }
  }

  function applySharedSyncConfig(cfg) {
    if (!GroveRead.GistSync || typeof GroveRead.GistSync.applySharedConfig !== 'function') {
      return { configured: false, status: 'disconnected' };
    }
    const nextState = GroveRead.GistSync.applySharedConfig(cfg || {});
    if (GroveRead.App && typeof GroveRead.App.refreshSyncModalUI === 'function') {
      GroveRead.App.refreshSyncModalUI();
    }
    return nextState;
  }

  async function triggerCloudSync() {
    if (GroveRead.App && typeof GroveRead.App.whenReady === 'function') {
      await GroveRead.App.whenReady();
    }
    if (!GroveRead.GistSync || !GroveRead.GistSync.isConfigured()) {
      return Object.assign(
        { ok: false, skipped: true, configured: false, status: 'disconnected', lastError: '' },
        GroveRead.GistSync ? GroveRead.GistSync.getState() : {}
      );
    }
    try {
      const res = await GroveRead.GistSync.syncNow('hub');
      if (res && res.dataChanged && GroveRead.App && typeof GroveRead.App.reloadLibrary === 'function') {
        await GroveRead.App.reloadLibrary();
      }
      if (GroveRead.App && typeof GroveRead.App.refreshSyncModalUI === 'function') {
        GroveRead.App.refreshSyncModalUI();
      }
      const state = GroveRead.GistSync.getState();
      return Object.assign(
        {
          ok: state.status === 'synced',
          skipped: false,
          dataChanged: Boolean(res && res.dataChanged)
        },
        state
      );
    } catch (err) {
      if (GroveRead.App && typeof GroveRead.App.refreshSyncModalUI === 'function') {
        GroveRead.App.refreshSyncModalUI();
      }
      const state = GroveRead.GistSync.getState();
      return Object.assign(
        {
          ok: false,
          skipped: false,
          error: (err && err.message) || state.lastError || '同步失败'
        },
        state
      );
    }
  }

  function openSyncModal(tab) {
    if (GroveRead.App && typeof GroveRead.App.openSyncModal === 'function') {
      GroveRead.App.openSyncModal(tab || 'gist');
    }
  }

  function openPrivateRepoSync() {
    openSyncModal('repo');
  }

  function registerWithHub() {
    const hub = getParentHub();
    if (!hub || typeof hub.registerApp !== 'function') return;

    const ready = (GroveRead.App && typeof GroveRead.App.whenReady === 'function')
      ? GroveRead.App.whenReady()
      : Promise.resolve();

    ready.then(() => {
      const currentHub = getParentHub();
      if (!currentHub || typeof currentHub.registerApp !== 'function') return;
      currentHub.registerApp('groveread', {
        getTodaySummary,
        applySharedSyncConfig,
        triggerCloudSync,
        openSyncModal,
        openRepoSyncModal: openPrivateRepoSync,
        openPrivateRepoSync
      });
    }).catch((err) => {
      console.warn('[GroveRead HubBridge] Registration failed:', err);
    });
  }

  GroveRead.HubBridge = {
    isInHub,
    getHub: getParentHub,
    getTodaySummary,
    notifySummaryChanged,
    applySharedSyncConfig,
    triggerCloudSync,
    openSyncModal,
    openRepoSyncModal: openPrivateRepoSync,
    openPrivateRepoSync
  };

  registerWithHub();
})();
