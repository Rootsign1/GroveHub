(function () {
  'use strict';

  const GroveFit = (window.GroveFit = window.GroveFit || {});

  // Hardcoded GitHub API origin only — never allow URL query overrides or relays.
  const GITHUB_API_BASE = 'https://api.github.com';
  const CONFIG_KEY = 'grovefit_groveday_bridge_v1';
  const GROVEDAY_GIST_FILENAME = 'groveday-forest-sync.json';
  const GROVEDAY_GIST_DESCRIPTION = 'GroveDay (森屿) 个人私有同步数据（请保持私密，勿改为公开）';
  const GROVEDAY_E2EE_FORMAT = 'groveday-e2ee-v1';
  const EXERCISE_HABIT_ID = 'exercise';
  const DEFAULT_EXERCISE_THRESHOLD = 20;
  const MAX_DISCOVERY_PAGES = 5;
  const AUTO_NOTE_PREFIX = '【燃林】';

  const NO_GROVEDAY_GIST_MSG = '未在当前 GitHub 账号下找到森屿（GroveDay）的同步文件（groveday-forest-sync.json）。请先在森屿中开启一次云同步，或检查所使用的 GitHub 密钥是否属于同一账号。';

  const FALLBACK_SPECIES_MAP = {
    cardio: { id: 'pine', name: '苍松', label: '有氧', color: '#427c55' },
    strength: { id: 'oak', name: '橡树', label: '无氧', color: '#57874b' },
    mixed: { id: 'maple', name: '红枫', label: '混合', color: '#cf5d47' }
  };

  function isTrustedRawUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    return rawUrl.startsWith('https://gist.githubusercontent.com/')
      || rawUrl.startsWith('https://api.github.com/');
  }

  function defaultConfig() {
    return {
      reuseGistToken: true,
      token: '',
      passphrase: '',
      gistId: '',
      gistUrl: '',
      username: '',
      lastSyncedAt: ''
    };
  }

  function getParentHub() {
    try {
      if (typeof window !== 'undefined' && window.parent && window.parent !== window && window.parent.GroveHub) {
        return window.parent.GroveHub;
      }
    } catch (e) {
      // Cross-origin frame access guard
    }
    return null;
  }

  function fallbackTodayStr() {
    if (GroveFit.Models && typeof GroveFit.Models.todayStr === 'function') {
      return GroveFit.Models.todayStr();
    }
    const d = new Date();
    const pad = (n) => (n < 10 ? '0' + n : '' + n);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function fallbackHashString(str) {
    if (GroveFit.Models && typeof GroveFit.Models.hashString === 'function') {
      return GroveFit.Models.hashString(str);
    }
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  function fallbackComputeGrowthLevel(minutes, threshold) {
    if (GroveFit.Models && typeof GroveFit.Models.computeGroveDayGrowthLevel === 'function') {
      return GroveFit.Models.computeGroveDayGrowthLevel(minutes, threshold);
    }
    const t = Math.max(Number(threshold) || DEFAULT_EXERCISE_THRESHOLD, 0.5);
    const val = Number(minutes) || 0;
    if (val < t) return 0;
    const ratio = Math.max(1, val / t);
    const level = 1.0 + Math.log(ratio) * 0.77;
    return +Math.min(2.3, Math.max(1.0, level)).toFixed(2);
  }

  function normalizeSubTag(subTag) {
    if (subTag === 'cardio' || subTag === 'strength' || subTag === 'mixed') {
      return subTag;
    }
    return 'strength';
  }

  function inferSubTagFromLog(workoutLog) {
    if (workoutLog && (workoutLog.inferredSubTag === 'cardio' || workoutLog.inferredSubTag === 'strength' || workoutLog.inferredSubTag === 'mixed')) {
      return workoutLog.inferredSubTag;
    }
    const items = (workoutLog && Array.isArray(workoutLog.items)) ? workoutLog.items : [];
    if (GroveFit.Models && typeof GroveFit.Models.inferGroveDaySubTag === 'function') {
      return normalizeSubTag(GroveFit.Models.inferGroveDaySubTag(items));
    }
    let hasCardio = false;
    let hasStrength = false;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it) continue;
      if (it.exerciseType === 'cardio') {
        hasCardio = true;
      } else {
        hasStrength = true;
      }
    }
    if (hasCardio && hasStrength) return 'mixed';
    if (hasCardio) return 'cardio';
    return 'strength';
  }

  function getSpeciesInfo(subTag) {
    const tag = normalizeSubTag(subTag);
    const map = (GroveFit.Models && GroveFit.Models.GROVEDAY_SPECIES_MAP) || FALLBACK_SPECIES_MAP;
    return Object.assign({}, FALLBACK_SPECIES_MAP[tag], map[tag] || {});
  }

  function resolveExerciseSpecies(habit, subTag) {
    const tag = normalizeSubTag(subTag);
    if (habit && Array.isArray(habit.subTags)) {
      const found = habit.subTags.find((st) => st && st.id === tag);
      if (found && found.species) return found.species;
    }
    return getSpeciesInfo(tag).id;
  }

  function fallbackBuildSummaryNote(workoutLog) {
    if (!workoutLog || !Array.isArray(workoutLog.items) || workoutLog.items.length === 0) {
      return '';
    }
    const parts = workoutLog.items.slice(0, 4).map((it) => {
      if (!it || !it.name) return '';
      if (it.loadType === 'cardio' && Number(it.durationMin) > 0) {
        return `${it.name} ${Math.round(Number(it.durationMin))}分钟`;
      }
      return `${it.name} ${Math.max(1, Number(it.sets) || 1)}组`;
    }).filter(Boolean);
    const extra = workoutLog.items.length > 4 ? `等${workoutLog.items.length}项` : '';
    const totalSets = Number(workoutLog.totalSets) || 0;
    const totalKcal = Math.round(Number(workoutLog.totalKcal) || 0);
    return `${parts.join('、')}${extra} · 共 ${totalSets} 组 · 约消耗 ${totalKcal} kcal`;
  }

  /**
   * Strips any previously auto-appended `【燃林】...` segment so repeated same-day
   * syncs never duplicate while preserving every line of the user's handwritten森屿 note.
   */
  function stripAutoNoteSegment(existingNote) {
    const raw = String(existingNote || '');
    if (!raw.trim()) return '';

    const keptLines = [];
    const lines = raw.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const markerIdx = line.indexOf(AUTO_NOTE_PREFIX);
      if (markerIdx === -1) {
        const trimmedLine = line.trimEnd();
        if (trimmedLine.trim() || keptLines.length > 0) {
          keptLines.push(trimmedLine);
        }
      } else {
        const before = line.slice(0, markerIdx).replace(/[\s|｜·—\-;；]+$/, '').trim();
        if (before) {
          keptLines.push(before);
        }
      }
    }
    return keptLines.join('\n').trim();
  }

  /**
   * Merges existing handwritten森屿 note with the fresh燃林 summary segment.
   */
  function buildMergedNote(existingNote, summaryNote) {
    const handwritten = stripAutoNoteSegment(existingNote);
    const cleanSummary = String(summaryNote || '').trim().replace(/^【燃林】\s*/, '');
    if (!cleanSummary) {
      return handwritten;
    }
    const taggedSummary = `${AUTO_NOTE_PREFIX}${cleanSummary}`;
    if (!handwritten) {
      return taggedSummary;
    }
    return `${handwritten}\n${taggedSummary}`;
  }

  function buildExerciseEntry({ date, minutes, subTag, note, existingEntry, habit }) {
    const now = new Date().toISOString();
    const normalizedSubTag = normalizeSubTag(subTag);
    const species = resolveExerciseSpecies(habit, normalizedSubTag);
    const threshold = Math.max(Number(habit && habit.threshold) || DEFAULT_EXERCISE_THRESHOLD, 1);
    const numericMinutes = Number(minutes);
    const status = numericMinutes >= threshold ? 'completed' : 'sprout';
    const id = `${date}__${EXERCISE_HABIT_ID}`;
    const growthLevel = status === 'completed'
      ? fallbackComputeGrowthLevel(numericMinutes, threshold)
      : 0;

    return {
      id,
      date,
      habitId: EXERCISE_HABIT_ID,
      status,
      value: numericMinutes,
      subTag: normalizedSubTag,
      note: String(note || '').trim(),
      speciesSnapshot: species,
      habitNameSnapshot: (habit && habit.name) || '运动',
      unitSnapshot: (habit && habit.unit) || '分钟',
      thresholdSnapshot: threshold,
      growthLevel,
      seed: fallbackHashString(`${id}:${species}`),
      createdAt: (existingEntry && existingEntry.createdAt) || now,
      updatedAt: now
    };
  }

  function normalizeDateArg(dateOrOpts) {
    if (typeof dateOrOpts === 'string' && dateOrOpts.trim()) {
      return dateOrOpts.trim();
    }
    if (dateOrOpts && typeof dateOrOpts === 'object' && dateOrOpts.date) {
      return String(dateOrOpts.date).trim() || fallbackTodayStr();
    }
    return fallbackTodayStr();
  }

  function emptyWorkoutLog(date) {
    return {
      date,
      items: [],
      totalSets: 0,
      totalKcal: 0,
      totalNetKcal: 0,
      estimatedMinutes: 0,
      customDurationMin: null,
      inferredSubTag: 'strength',
      groveSyncedMinutes: 0,
      groveSyncedSubTag: null,
      groveSyncedAt: null
    };
  }

  /**
   * Dual-mode GroveDayBridge for 燃林 (GroveFit):
   * - Mode A (in-app): instant offline-capable bridge via window.parent.GroveHub
   * - Mode B (standalone): manual wire-compatible Gist bridge to groveday-forest-sync.json
   *
   * STRICTLY MANUAL: NEVER auto-syncs to 森屿 in the background.
   */
  class GroveDayBridgeAdapter {
    constructor() {
      this.config = this._loadConfig();
      this.status = this.isConfigured() ? 'idle' : 'disconnected';
      this.lastError = '';
      this.listeners = new Set();
    }

    isInHub() {
      return !!getParentHub();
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
        console.warn('[GroveFit GroveDayBridge] Failed to save config:', e);
      }
    }

    _getEffectiveToken() {
      if (this.config && this.config.reuseGistToken) {
        if (GroveFit.GistSync && typeof GroveFit.GistSync.getTokenForBridge === 'function') {
          const bridgeToken = GroveFit.GistSync.getTokenForBridge();
          if (bridgeToken) return bridgeToken;
        } else if (GroveFit.GistSync && typeof GroveFit.GistSync.getConfig === 'function') {
          const cfg = GroveFit.GistSync.getConfig();
          if (cfg && cfg.token && cfg.token.trim()) return cfg.token.trim();
        }
      }
      return (this.config && this.config.token ? this.config.token : '').trim();
    }

    _getDecryptPassphrase() {
      const ownPass = (this.config && this.config.passphrase ? this.config.passphrase : '').trim();
      if (ownPass) return ownPass;
      if (this.config && this.config.reuseGistToken && GroveFit.GistSync && typeof GroveFit.GistSync.getConfig === 'function') {
        const cfg = GroveFit.GistSync.getConfig();
        if (cfg && cfg.passphrase && cfg.passphrase.trim()) {
          return cfg.passphrase.trim();
        }
      }
      return '';
    }

    getConfig() {
      return Object.assign(defaultConfig(), this.config);
    }

    isConfigured() {
      if (this.isInHub()) return true;
      return this._getEffectiveToken().length > 0;
    }

    getStatus() {
      const inHub = this.isInHub();
      const configured = this.isConfigured();
      return {
        mode: inHub ? 'in-app' : 'standalone-gist',
        inHub,
        configured,
        status: configured ? (this.status === 'disconnected' ? 'idle' : this.status) : 'disconnected',
        lastError: this.lastError,
        reuseGistToken: !!(this.config && this.config.reuseGistToken),
        hasOwnToken: !!(this.config && this.config.token && this.config.token.trim().length > 0),
        encrypted: !!(this.config && this.config.passphrase && this.config.passphrase.length > 0),
        gistId: this.config.gistId || '',
        gistUrl: this.config.gistUrl || '',
        username: this.config.username || '',
        lastSyncedAt: this.config.lastSyncedAt || ''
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

    saveConfig(partial) {
      const input = partial && typeof partial === 'object' ? partial : {};
      const prevEffectiveToken = this._getEffectiveToken();

      if (input.reuseGistToken !== undefined) {
        this.config.reuseGistToken = !!input.reuseGistToken;
      }
      if (input.token !== undefined) {
        this.config.token = String(input.token || '').trim();
      }
      if (input.passphrase !== undefined) {
        this.config.passphrase = String(input.passphrase || '').trim();
      }

      const nextEffectiveToken = this._getEffectiveToken();
      if (nextEffectiveToken !== prevEffectiveToken) {
        this.config.gistId = '';
        this.config.gistUrl = '';
        this.config.username = '';
      }

      this._saveConfig();
      this.status = this.isConfigured() ? 'idle' : 'disconnected';
      this.lastError = '';
      this._emit();
      return this.getStatus();
    }

    disconnect() {
      this.config = Object.assign(defaultConfig(), { reuseGistToken: false });
      this._saveConfig();
      this.status = this.isInHub() ? 'idle' : 'disconnected';
      this.lastError = '';
      this._emit();
    }

    async _ghFetch(path, options) {
      if (typeof path !== 'string' || !path.startsWith('/')) {
        throw new Error('非法的 GitHub API 路径。');
      }
      const token = this._getEffectiveToken();
      if (!token) {
        throw new Error('尚未配置森屿联动密钥。请先连接燃林 Gist 同步并勾选复用密钥，或填写独立的 GitHub 密钥。');
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('当前处于离线状态，无法连接森屿云端同步，请联网后手动重试。');
      }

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
        throw new Error('网络暂不可用，无法连接森屿云端 Gist，请稍后重试。');
      }

      if (res.status === 401) {
        throw new Error('GitHub 密钥无效或已过期，请核对森屿联动密钥配置。');
      }
      if (res.status === 403) {
        throw new Error('GitHub 密钥权限不足或触发频率限制，请确认密钥已勾选 gist 权限。');
      }
      if (res.status === 404) {
        const err = new Error('未找到对应的森屿云端 Gist。');
        err.code = 404;
        throw err;
      }
      if (!res.ok) {
        throw new Error(`森屿云端同步请求失败（HTTP ${res.status}），请稍后再试。`);
      }
      return res.json();
    }

    async _findGroveDayGist() {
      for (let page = 1; page <= MAX_DISCOVERY_PAGES; page++) {
        const gists = await this._ghFetch(`/gists?per_page=100&page=${page}`, { method: 'GET' });
        if (!Array.isArray(gists) || gists.length === 0) return null;
        const found = gists.find((g) => g && g.files && g.files[GROVEDAY_GIST_FILENAME]);
        if (found) return found;
        if (gists.length < 100) return null;
      }
      return null;
    }

    async _readGistContent(gistObj) {
      const file = gistObj && gistObj.files && gistObj.files[GROVEDAY_GIST_FILENAME];
      if (!file) return null;
      if (file.truncated && file.raw_url) {
        if (!isTrustedRawUrl(file.raw_url)) {
          throw new Error('森屿云端备份地址不在受信任的 GitHub 域名下，已拒绝读取。');
        }
        let res;
        try {
          res = await fetch(file.raw_url);
        } catch (networkErr) {
          throw new Error('网络暂不可用，读取完整森屿云端备份内容失败。');
        }
        if (!res.ok) {
          throw new Error(`读取完整森屿云端备份内容失败（HTTP ${res.status}）。`);
        }
        return await res.text();
      }
      return file.content || '';
    }

    async _fetchAndDecryptGroveDayGist() {
      if (!GroveFit.Crypto) {
        throw new Error('加密模块尚未初始化，请刷新页面后重试。');
      }

      let remoteGist = null;
      if (this.config.gistId) {
        try {
          const candidate = await this._ghFetch(`/gists/${encodeURIComponent(this.config.gistId)}`, { method: 'GET' });
          if (candidate && candidate.files && candidate.files[GROVEDAY_GIST_FILENAME]) {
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

      if (!remoteGist) {
        const summary = await this._findGroveDayGist();
        if (summary && summary.id) {
          remoteGist = await this._ghFetch(`/gists/${encodeURIComponent(summary.id)}`, { method: 'GET' });
        }
      }

      if (!remoteGist || !remoteGist.files || !remoteGist.files[GROVEDAY_GIST_FILENAME]) {
        throw new Error(NO_GROVEDAY_GIST_MSG);
      }

      const rawText = await this._readGistContent(remoteGist);
      const wasEncrypted = GroveFit.Crypto.isEncryptedEnvelope(rawText, GROVEDAY_E2EE_FORMAT);
      const decryptPassphrase = wasEncrypted ? this._getDecryptPassphrase() : '';
      const payload = await GroveFit.Crypto.decryptJson(
        rawText,
        decryptPassphrase,
        GROVEDAY_E2EE_FORMAT
      );

      if (!payload || typeof payload !== 'object') {
        throw new Error('森屿云端同步文件内容为空或格式异常，已中止操作以保护原有数据。');
      }

      this.config.gistId = remoteGist.id;
      this.config.gistUrl = remoteGist.html_url || '';
      this.config.username = (remoteGist.owner && remoteGist.owner.login) || this.config.username || '';
      this._saveConfig();

      return { remoteGist, payload, wasEncrypted, decryptPassphrase };
    }

    async _readWorkoutLog(date) {
      if (GroveFit.Storage && typeof GroveFit.Storage.getWorkoutLog === 'function') {
        const log = await GroveFit.Storage.getWorkoutLog(date);
        if (log) return log;
      }
      return emptyWorkoutLog(date);
    }

    _buildPreviewResult({ mode, date, workoutLog, existingEntry, habit, extra }) {
      const habitThreshold = Math.max(Number(habit && habit.threshold) || DEFAULT_EXERCISE_THRESHOLD, 1);
      const suggestedSubTag = inferSubTagFromLog(workoutLog);
      const speciesInfo = getSpeciesInfo(suggestedSubTag);

      const rawDuration = (workoutLog.customDurationMin != null && Number(workoutLog.customDurationMin) > 0)
        ? Number(workoutLog.customDurationMin)
        : (Number(workoutLog.estimatedMinutes) || 0);
      const suggestedMinutes = Math.max(0, Math.round(rawDuration));

      const summaryNote = (GroveFit.CalorieEngine && typeof GroveFit.CalorieEngine.buildGroveDayNoteSummary === 'function')
        ? GroveFit.CalorieEngine.buildGroveDayNoteSummary(workoutLog)
        : fallbackBuildSummaryNote(workoutLog);

      const existingNote = existingEntry ? String(existingEntry.note || '') : '';
      const suggestedNote = buildMergedNote(existingNote, summaryNote);
      const willGrowTree = suggestedMinutes >= habitThreshold;
      const growthLevel = willGrowTree
        ? fallbackComputeGrowthLevel(suggestedMinutes, habitThreshold)
        : 0;

      return Object.assign({
        mode,
        date,
        workoutLog,
        habit: habit || null,
        existingEntry: existingEntry || null,
        existingMinutes: existingEntry ? (Number(existingEntry.value) || 0) : 0,
        existingNote,
        habitThreshold,
        threshold: habitThreshold,
        suggestedMinutes,
        suggestedSubTag,
        speciesInfo,
        suggestedNote,
        willGrowTree,
        resultingStatus: willGrowTree ? 'completed' : 'sprout',
        growthLevel,
        totalKcal: Math.round(Number(workoutLog.totalKcal) || 0),
        totalSets: Number(workoutLog.totalSets) || 0,
        hasExistingEntry: !!existingEntry
      }, extra || {});
    }

    async _markLocalSyncedAndScheduleCloud(date, { minutes, subTag }) {
      if (GroveFit.Storage && typeof GroveFit.Storage.markGroveDaySynced === 'function') {
        await GroveFit.Storage.markGroveDaySynced(date, { minutes, subTag });
      }
      if (
        GroveFit.GistSync
        && typeof GroveFit.GistSync.isConfigured === 'function'
        && GroveFit.GistSync.isConfigured()
        && typeof GroveFit.GistSync.scheduleSync === 'function'
      ) {
        GroveFit.GistSync.scheduleSync();
      }
    }

    /**
     * Dual-mode read-only preview before user confirmation modal.
     * Mode A (in-app): queries window.parent.GroveHub.previewGroveDayEntry(date, 'exercise').
     * Mode B (standalone): fetches & decrypts groveday-forest-sync.json from private Gist.
     */
    async previewTodaySync(dateOrOpts) {
      const targetDate = normalizeDateArg(dateOrOpts);
      const workoutLog = await this._readWorkoutLog(targetDate);
      const hub = getParentHub();

      this.status = 'syncing';
      this.lastError = '';
      this._emit();

      try {
        if (hub && typeof hub.previewGroveDayEntry === 'function') {
          const hubPreview = await hub.previewGroveDayEntry(targetDate, EXERCISE_HABIT_ID);
          const existingEntry = (hubPreview && hubPreview.existingEntry) || null;
          const habit = (hubPreview && hubPreview.habit) || null;

          this.status = 'idle';
          this.lastError = '';
          this._emit();

          return this._buildPreviewResult({
            mode: 'in-app',
            date: targetDate,
            workoutLog,
            existingEntry,
            habit
          });
        }

        // Mode B: Standalone Gist fallback
        const { remoteGist, payload } = await this._fetchAndDecryptGroveDayGist();
        const habits = Array.isArray(payload.habits) ? payload.habits : [];
        const entries = Array.isArray(payload.entries) ? payload.entries : [];
        const deletedEntries = (payload.deletedEntries && typeof payload.deletedEntries === 'object')
          ? payload.deletedEntries
          : {};

        const exerciseHabit = habits.find((h) => h && h.id === EXERCISE_HABIT_ID) || null;
        const entryId = `${targetDate}__${EXERCISE_HABIT_ID}`;
        const existingEntry = entries.find((e) => e && e.id === entryId) || null;

        this.status = 'idle';
        this.lastError = '';
        this._emit();

        return this._buildPreviewResult({
          mode: 'standalone-gist',
          date: targetDate,
          workoutLog,
          existingEntry,
          habit: exerciseHabit,
          extra: {
            gistId: remoteGist.id,
            gistUrl: remoteGist.html_url || '',
            username: (remoteGist.owner && remoteGist.owner.login) || this.config.username || '',
            wasDeletedPreviously: Object.prototype.hasOwnProperty.call(deletedEntries, entryId)
          }
        });
      } catch (err) {
        this.status = 'error';
        this.lastError = (err && err.message) || '读取森屿运动记录失败，请稍后重试。';
        this._emit();
        throw err;
      }
    }

    /**
     * Strictly manual user-confirmed sync to 森屿 (GroveDay).
     * Mode A (in-app): instant write via window.parent.GroveHub.syncToGroveDay(...).
     * Mode B (standalone): re-fetches latest groveday-forest-sync.json, losslessly updates
     * ONLY `${date}__exercise`, clears its tombstone, re-encrypts with groveday-e2ee-v1 if
     * passphrase present, and PATCHes the Gist.
     */
    async syncTodayToGroveDay({ date, minutes, subTag, note } = {}) {
      const targetDate = normalizeDateArg(date);
      const finalMinutes = Math.round(Number(minutes));
      if (!Number.isFinite(finalMinutes) || finalMinutes <= 0) {
        throw new Error('请填写大于 0 的运动时长（分钟）后再同步到森屿。');
      }
      const finalSubTag = normalizeSubTag(subTag);
      const finalNote = String(note || '').trim();
      const hub = getParentHub();

      this.status = 'syncing';
      this.lastError = '';
      this._emit();

      try {
        if (hub && typeof hub.syncToGroveDay === 'function') {
          const res = await hub.syncToGroveDay({
            date: targetDate,
            habitId: EXERCISE_HABIT_ID,
            value: finalMinutes,
            subTag: finalSubTag,
            note: finalNote,
            preserveExistingNote: false
          });

          await this._markLocalSyncedAndScheduleCloud(targetDate, {
            minutes: finalMinutes,
            subTag: finalSubTag
          });

          this.config.lastSyncedAt = new Date().toISOString();
          this._saveConfig();
          this.status = 'synced';
          this.lastError = '';
          this._emit();

          return {
            ok: true,
            via: 'in-app',
            entry: (res && res.entry) || null,
            syncedToCloud: Boolean(res && res.syncedToCloud),
            speciesInfo: getSpeciesInfo(finalSubTag),
            syncedMinutes: finalMinutes,
            subTag: finalSubTag,
            lastSyncedAt: this.config.lastSyncedAt
          };
        }

        // Mode B: Standalone Gist fallback
        const { remoteGist, payload, wasEncrypted, decryptPassphrase } = await this._fetchAndDecryptGroveDayGist();

        const habits = Array.isArray(payload.habits) ? payload.habits : [];
        const exerciseHabit = habits.find((h) => h && h.id === EXERCISE_HABIT_ID) || null;

        const existingEntries = Array.isArray(payload.entries) ? payload.entries.slice() : [];
        const entryId = `${targetDate}__${EXERCISE_HABIT_ID}`;
        const existingIndex = existingEntries.findIndex((e) => e && e.id === entryId);
        const existingEntry = existingIndex >= 0 ? existingEntries[existingIndex] : null;

        const nextEntry = buildExerciseEntry({
          date: targetDate,
          minutes: finalMinutes,
          subTag: finalSubTag,
          note: finalNote,
          existingEntry,
          habit: exerciseHabit
        });

        if (existingIndex >= 0) {
          existingEntries[existingIndex] = nextEntry;
        } else {
          existingEntries.push(nextEntry);
        }

        const nextDeletedEntries = Object.assign(
          {},
          (payload.deletedEntries && typeof payload.deletedEntries === 'object') ? payload.deletedEntries : {}
        );
        if (Object.prototype.hasOwnProperty.call(nextDeletedEntries, entryId)) {
          delete nextDeletedEntries[entryId];
        }

        const nextPayload = Object.assign({}, payload, {
          app: payload.app || 'GroveDay',
          schemaVersion: payload.schemaVersion || 1,
          exportedAt: new Date().toISOString(),
          entries: existingEntries,
          deletedEntries: nextDeletedEntries
        });

        const ownPassphrase = (this.config.passphrase || '').trim();
        const encryptPassphrase = ownPassphrase || (wasEncrypted ? decryptPassphrase : '');
        const encoded = await GroveFit.Crypto.encryptJson(
          nextPayload,
          encryptPassphrase,
          GROVEDAY_E2EE_FORMAT
        );

        const updated = await this._ghFetch(`/gists/${encodeURIComponent(remoteGist.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            description: remoteGist.description || GROVEDAY_GIST_DESCRIPTION,
            files: {
              [GROVEDAY_GIST_FILENAME]: { content: encoded }
            }
          })
        });

        await this._markLocalSyncedAndScheduleCloud(targetDate, {
          minutes: finalMinutes,
          subTag: finalSubTag
        });

        this.config.gistId = (updated && updated.id) || remoteGist.id;
        this.config.gistUrl = (updated && updated.html_url) || remoteGist.html_url || '';
        this.config.username = (updated && updated.owner && updated.owner.login)
          || (remoteGist.owner && remoteGist.owner.login)
          || this.config.username;
        this.config.lastSyncedAt = new Date().toISOString();
        this._saveConfig();

        this.status = 'synced';
        this.lastError = '';
        this._emit();

        return {
          ok: true,
          via: 'standalone-gist',
          entry: nextEntry,
          syncedToCloud: true,
          speciesInfo: getSpeciesInfo(finalSubTag),
          gistId: this.config.gistId,
          gistUrl: this.config.gistUrl,
          username: this.config.username,
          syncedMinutes: finalMinutes,
          subTag: finalSubTag,
          status: nextEntry.status,
          growthLevel: nextEntry.growthLevel,
          lastSyncedAt: this.config.lastSyncedAt
        };
      } catch (err) {
        this.status = 'error';
        this.lastError = (err && err.message) || '同步今日运动记录到森屿失败，请稍后重试。';
        this._emit();
        throw err;
      }
    }
  }

  const bridge = new GroveDayBridgeAdapter();
  bridge.stripAutoNoteSegment = stripAutoNoteSegment;
  bridge.buildMergedNote = buildMergedNote;
  bridge.buildExerciseEntry = buildExerciseEntry;

  GroveFit.GroveDayBridge = bridge;
})();
