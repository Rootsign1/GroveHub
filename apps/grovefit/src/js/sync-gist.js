(function () {
  'use strict';

  const GroveFit = (window.GroveFit = window.GroveFit || {});

  // Hardcoded GitHub API origin only — never allow URL query overrides or relays.
  const GITHUB_API_BASE = 'https://api.github.com';
  const CONFIG_KEY = 'grovefit_gist_sync_config_v1';
  const GIST_FILENAME = 'grovefit-workout-sync.json';
  const GIST_DESCRIPTION = 'GroveFit (燃林) 个人健身记录私有同步（请保持私密，勿改为公开）';
  const E2EE_FORMAT_TAG = 'grovefit-e2ee-v1';
  const DEBOUNCE_MS = 1600;
  const MAX_DISCOVERY_PAGES = 5;

  function isTrustedRawUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    return rawUrl.startsWith('https://gist.githubusercontent.com/')
      || rawUrl.startsWith('https://api.github.com/');
  }

  function defaultConfig() {
    return {
      token: '',
      gistId: '',
      gistUrl: '',
      username: '',
      passphrase: '',
      lastSyncedAt: ''
    };
  }

  function didWorkoutDataChange(beforeLocal, mergedPayload) {
    if (!beforeLocal || !mergedPayload) return true;
    const keys = [
      'profile',
      'settings',
      'workoutLogs',
      'customExercises',
      'deletedLogs',
      'deletedExercises'
    ];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (JSON.stringify(beforeLocal[k]) !== JSON.stringify(mergedPayload[k])) {
        return true;
      }
    }
    return false;
  }

  class GitHubGistSyncAdapter {
    constructor() {
      this.config = this._loadConfig();
      this.status = this.isConfigured() ? 'idle' : 'disconnected';
      this.lastError = '';
      this.isSyncing = false;
      this._isApplyingMerge = false;
      this.pendingResync = false;
      this._inflightPromise = null;
      this._inflightCredKey = '';
      this._immediateWaiters = 0;
      this.debounceTimer = null;
      this.listeners = new Set();

      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('online', () => {
          if (this.isConfigured() && (this.status === 'offline' || this.pendingResync)) {
            this.pendingResync = false;
            this.scheduleSync();
          }
        });
      }
    }

    _loadConfig() {
      try {
        const raw = localStorage.getItem(CONFIG_KEY);
        if (raw) {
          return Object.assign(defaultConfig(), JSON.parse(raw));
        }
      } catch (e) {}
      return defaultConfig();
    }

    _saveConfig() {
      try {
        localStorage.setItem(CONFIG_KEY, JSON.stringify(this.config));
      } catch (e) {
        console.warn('[GroveFit GistSync] Failed to save config:', e);
      }
    }

    isConfigured() {
      return !!(this.config && this.config.token && this.config.token.trim().length > 0);
    }

    _getCredKey() {
      const token = (this.config && this.config.token ? this.config.token : '').trim();
      const passphrase = (this.config && this.config.passphrase ? this.config.passphrase : '').trim();
      return `${token}\0${passphrase}`;
    }

    getConfig() {
      return Object.assign(defaultConfig(), this.config);
    }

    getTokenForBridge() {
      return (this.config && this.config.token ? this.config.token : '').trim();
    }

    getStatus() {
      return {
        configured: this.isConfigured(),
        status: this.status,
        lastError: this.lastError,
        lastSyncedAt: this.config.lastSyncedAt || '',
        username: this.config.username || '',
        gistId: this.config.gistId || '',
        gistUrl: this.config.gistUrl || '',
        encrypted: !!(this.config.passphrase && this.config.passphrase.length > 0)
      };
    }

    getState() {
      return this.getStatus();
    }

    onStatusChange(fn) {
      if (typeof fn !== 'function') return () => {};
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    _emit(extra) {
      const state = Object.assign(this.getStatus(), extra || {});
      this.listeners.forEach((fn) => {
        try { fn(state); } catch (e) {}
      });
    }

    async _ghFetch(path, options, overrideToken) {
      if (typeof path !== 'string' || !path.startsWith('/')) {
        throw new Error('非法的 GitHub API 路径。');
      }
      const token = (overrideToken !== undefined ? overrideToken : (this.config.token || '')).trim();
      const url = `${GITHUB_API_BASE}${path}`;
      const headers = Object.assign({
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json'
      }, (options && options.headers) || {});

      if (options && options.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }

      let res;
      try {
        res = await fetch(url, Object.assign({}, options, { headers }));
      } catch (networkErr) {
        throw new Error('网络暂不可用，数据已安全保存在本地，联网后将自动同步。');
      }

      if (res.status === 401) {
        throw new Error('GitHub 密钥无效或已过期，请核对是否完整复制了个人访问密钥。');
      }
      if (res.status === 403) {
        throw new Error('GitHub 密钥权限不足或触发频率限制，请确认创建密钥时已勾选 gist 权限。');
      }
      if (res.status === 404) {
        const err = new Error('未找到对应的云端 Gist（可能已在 GitHub 删除）。');
        err.code = 404;
        throw err;
      }
      if (!res.ok) {
        throw new Error(`GitHub 同步请求失败（HTTP ${res.status}），请稍后再试。`);
      }
      return res.json();
    }

    async _findExistingGist() {
      for (let page = 1; page <= MAX_DISCOVERY_PAGES; page++) {
        const gists = await this._ghFetch(`/gists?per_page=100&page=${page}`, { method: 'GET' });
        if (!Array.isArray(gists) || gists.length === 0) return null;
        const found = gists.find((g) => g && g.files && g.files[GIST_FILENAME]);
        if (found) return found;
        if (gists.length < 100) return null;
      }
      return null;
    }

    async _readGistContent(gistObj) {
      const file = gistObj && gistObj.files && gistObj.files[GIST_FILENAME];
      if (!file) return null;
      if (file.truncated && file.raw_url) {
        if (!isTrustedRawUrl(file.raw_url)) {
          throw new Error('云端备份地址不在受信任的 GitHub 域名下，已拒绝读取。');
        }
        let res;
        try {
          res = await fetch(file.raw_url);
        } catch (networkErr) {
          throw new Error('网络暂不可用，读取完整云端备份内容失败。');
        }
        if (!res.ok) {
          throw new Error(`读取完整云端备份内容失败（HTTP ${res.status}）。`);
        }
        return await res.text();
      }
      return file.content || '';
    }

    /**
     * Validates token via GET https://api.github.com/user, saves config locally,
     * discovers existing grovefit-workout-sync.json (up to 5 pages), merges bidirectionally,
     * creates a Secret Gist if none found or PATCHes existing.
     */
    async connect({ token, passphrase } = {}) {
      const cleanToken = (token || '').trim();
      const cleanPassphrase = (passphrase || '').trim();
      if (!cleanToken) {
        throw new Error('请先粘贴你的 GitHub 个人同步密钥（Personal Access Token）。');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('当前处于离线状态，请联网后再连接云同步。');
      }
      if (this.isSyncing) {
        throw new Error('正在同步中，请稍候再试。');
      }

      this.status = 'syncing';
      this.lastError = '';
      this._emit({ dataChanged: false, reason: 'connect' });

      let verifiedUser;
      try {
        verifiedUser = await this._ghFetch('/user', { method: 'GET' }, cleanToken);
      } catch (err) {
        this.status = this.isConfigured() ? 'error' : 'disconnected';
        this.lastError = (err && err.message) || '验证 GitHub 密钥失败，请检查后重试。';
        this._emit({ dataChanged: false, reason: 'connect' });
        throw err;
      }

      const verifiedUsername = (verifiedUser && verifiedUser.login) || '';
      const prevToken = (this.config.token || '').trim();

      this.config.token = cleanToken;
      this.config.passphrase = cleanPassphrase;
      this.config.username = verifiedUsername;
      if (cleanToken !== prevToken) {
        this.config.gistId = '';
        this.config.gistUrl = '';
      }
      this._saveConfig();

      const result = await this.syncNow('manual');
      return {
        username: (result && result.username) || this.config.username || verifiedUsername,
        gistId: (result && result.gistId) || this.config.gistId || '',
        gistUrl: (result && result.gistUrl) || this.config.gistUrl || '',
        merged: Boolean(result && result.merged),
        created: Boolean(result && result.created)
      };
    }

    /**
     * Called by parent GroveHub unified Sync Center.
     * Preserves existing gistId/gistUrl/username/lastSyncedAt when token matches;
     * clears gistId when token changes; disconnects cleanly when token is empty.
     */
    applySharedConfig({ token, passphrase } = {}) {
      const cleanToken = (token || '').trim();
      if (!cleanToken) {
        this.disconnect();
        return this.getStatus();
      }

      if (!this.config || typeof this.config !== 'object') {
        this.config = defaultConfig();
      }
      const stored = this._loadConfig();
      const prevToken = (this.config.token ? this.config.token : '').trim();
      const prevPassphrase = (this.config.passphrase ? this.config.passphrase : '').trim();
      const prevStoredToken = (stored && stored.token ? stored.token : '').trim();
      const nextPassphrase = passphrase !== undefined
        ? String(passphrase || '').trim()
        : prevPassphrase;
      const credsUnchanged = cleanToken === prevToken && nextPassphrase === prevPassphrase;

      if (cleanToken === prevToken) {
        if (prevStoredToken === cleanToken) {
          this.config.gistId = this.config.gistId || stored.gistId || '';
          this.config.gistUrl = this.config.gistUrl || stored.gistUrl || '';
          this.config.username = this.config.username || stored.username || '';
          this.config.lastSyncedAt = this.config.lastSyncedAt || stored.lastSyncedAt || '';
        }
        this.config.token = cleanToken;
        this.config.passphrase = nextPassphrase;
      } else if (prevStoredToken === cleanToken) {
        this.config = Object.assign(defaultConfig(), stored, {
          token: cleanToken,
          passphrase: nextPassphrase
        });
      } else {
        this.config = Object.assign(defaultConfig(), {
          token: cleanToken,
          passphrase: nextPassphrase
        });
      }

      this._saveConfig();
      if (!this.isSyncing) {
        if (!(credsUnchanged && this.status === 'synced')) {
          this.status = 'idle';
        }
        this.lastError = '';
      }
      this._emit({ dataChanged: false, reason: 'shared-config' });
      return this.getStatus();
    }

    disconnect() {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
      this.pendingResync = false;
      this.config = defaultConfig();
      this._saveConfig();
      this.status = 'disconnected';
      this.lastError = '';
      this._emit({ dataChanged: false });
    }

    scheduleSync() {
      if (!this.isConfigured()) return;
      clearTimeout(this.debounceTimer);
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.status = 'offline';
        this.pendingResync = true;
        this.lastError = '当前处于离线状态，数据已安全保存在本地，联网后会自动同步。';
        this._emit({ dataChanged: false });
        return;
      }
      this.debounceTimer = setTimeout(() => {
        this.syncNow('auto').catch(() => {});
      }, DEBOUNCE_MS);
    }

    async syncNow(reason) {
      if (!this.isConfigured()) return null;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.status = 'offline';
        this.pendingResync = true;
        this.lastError = '当前处于离线状态，数据已安全保存在本地，联网后会自动同步。';
        this._emit({ dataChanged: false, reason });
        return null;
      }

      if (this.isSyncing && this._inflightPromise) {
        const inflight = this._inflightPromise;
        const inflightKey = this._inflightCredKey;
        if (reason === 'hub' || reason === 'manual') {
          this._immediateWaiters += 1;
          let inflightResult;
          try {
            inflightResult = await inflight;
          } catch (err) {
            this._immediateWaiters = Math.max(0, this._immediateWaiters - 1);
            if (this.isConfigured() && this._getCredKey() !== inflightKey) {
              this.pendingResync = false;
              return this.syncNow(reason);
            }
            if (this._immediateWaiters === 0) {
              this.pendingResync = false;
            }
            throw err;
          }
          this._immediateWaiters = Math.max(0, this._immediateWaiters - 1);
          if (this.isConfigured() && (inflightKey !== this._getCredKey() || this.pendingResync)) {
            this.pendingResync = false;
            return this.syncNow(reason);
          }
          return inflightResult;
        }
        this.pendingResync = true;
        return inflight;
      }

      if (!GroveFit.Storage || !GroveFit.Crypto) {
        const initErrMsg = '燃林本地存储或加密模块尚未初始化，请刷新页面后重试。';
        this.status = 'error';
        this.lastError = initErrMsg;
        this._emit({ dataChanged: false, reason });
        throw new Error(initErrMsg);
      }

      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;

      this.isSyncing = true;
      this._inflightCredKey = this._getCredKey();
      this.status = 'syncing';
      this.lastError = '';
      this._emit({ dataChanged: false, reason });

      const runPromise = (async () => {
        try {
          let remoteGist = null;

          // 1. Try known gistId first
          if (this.config.gistId) {
            try {
              const candidate = await this._ghFetch(`/gists/${encodeURIComponent(this.config.gistId)}`, { method: 'GET' });
              if (candidate && candidate.files && candidate.files[GIST_FILENAME]) {
                remoteGist = candidate;
              } else {
                this.config.gistId = '';
              }
            } catch (err) {
              if (err && err.code === 404) {
                this.config.gistId = '';
                remoteGist = null;
              } else {
                throw err;
              }
            }
          }

          // 2. Auto-discover existing GroveFit Secret Gist across up to 5 pages
          if (!remoteGist) {
            const summaryGist = await this._findExistingGist();
            if (summaryGist && summaryGist.id) {
              remoteGist = await this._ghFetch(`/gists/${encodeURIComponent(summaryGist.id)}`, { method: 'GET' });
            }
          }

          let mergedPayload;
          let dataChanged = false;
          let merged = false;
          let created = false;

          if (remoteGist) {
            const beforeLocal = await GroveFit.Storage.exportSyncPayload();
            const rawText = await this._readGistContent(remoteGist);
            const remotePayload = await GroveFit.Crypto.decryptJson(
              rawText,
              this.config.passphrase,
              E2EE_FORMAT_TAG
            );

            this._isApplyingMerge = true;
            try {
              mergedPayload = await GroveFit.Storage.mergeRemoteSyncPayload(remotePayload);
            } finally {
              this._isApplyingMerge = false;
            }

            dataChanged = didWorkoutDataChange(beforeLocal, mergedPayload);
            merged = true;

            const encoded = await GroveFit.Crypto.encryptJson(
              mergedPayload,
              this.config.passphrase,
              E2EE_FORMAT_TAG
            );
            const updated = await this._ghFetch(`/gists/${encodeURIComponent(remoteGist.id)}`, {
              method: 'PATCH',
              body: JSON.stringify({
                description: GIST_DESCRIPTION,
                files: {
                  [GIST_FILENAME]: { content: encoded }
                }
              })
            });

            this.config.gistId = (updated && updated.id) || remoteGist.id;
            this.config.gistUrl = (updated && updated.html_url) || remoteGist.html_url || '';
            this.config.username = (updated && updated.owner && updated.owner.login)
              || (remoteGist.owner && remoteGist.owner.login)
              || this.config.username;
          } else {
            // Brand-new Secret Gist (public: false) for first-time setup
            mergedPayload = await GroveFit.Storage.exportSyncPayload();
            const encoded = await GroveFit.Crypto.encryptJson(
              mergedPayload,
              this.config.passphrase,
              E2EE_FORMAT_TAG
            );
            const createdGist = await this._ghFetch('/gists', {
              method: 'POST',
              body: JSON.stringify({
                description: GIST_DESCRIPTION,
                public: false,
                files: {
                  [GIST_FILENAME]: { content: encoded }
                }
              })
            });

            created = true;
            this.config.gistId = createdGist.id;
            this.config.gistUrl = createdGist.html_url || '';
            this.config.username = (createdGist.owner && createdGist.owner.login) || this.config.username || '';
          }

          this.config.lastSyncedAt = new Date().toISOString();
          this._saveConfig();
          this.status = 'synced';
          this.lastError = '';
          this._emit({ dataChanged, merged, created, reason });

          return {
            username: this.config.username,
            gistId: this.config.gistId,
            gistUrl: this.config.gistUrl,
            merged,
            created,
            mergedPayload,
            dataChanged,
            lastSyncedAt: this.config.lastSyncedAt
          };
        } catch (err) {
          const errMsg = (err && typeof err.message === 'string' && err.message.trim())
            ? err.message.trim()
            : '同步失败，请稍后重试。';
          this.status = 'error';
          this.lastError = errMsg;
          this._emit({ dataChanged: false, reason });
          throw (err instanceof Error ? err : new Error(errMsg));
        } finally {
          this.isSyncing = false;
          this._inflightPromise = null;
          this._inflightCredKey = '';
          if (this.pendingResync && this._immediateWaiters === 0) {
            this.pendingResync = false;
            this.scheduleSync();
          }
        }
      })();

      if (this.isSyncing) {
        this._inflightPromise = runPromise;
      }
      return runPromise;
    }
  }

  GroveFit.GistSync = new GitHubGistSyncAdapter();

  if (GroveFit.Storage) {
    if (typeof GroveFit.Storage.registerCloudSyncAdapter === 'function') {
      GroveFit.Storage.registerCloudSyncAdapter(GroveFit.GistSync);
    }
    if (typeof GroveFit.Storage.onChange === 'function') {
      GroveFit.Storage.onChange((evt) => {
        if (GroveFit.GistSync._isApplyingMerge) return;
        if (evt && (evt.source === 'sync' || evt.source === 'remote' || evt.source === 'merge')) {
          return;
        }
        if (GroveFit.GistSync.isConfigured()) {
          GroveFit.GistSync.scheduleSync();
        }
      });
    }
  }
})();
