(function () {
  const GroveFit = (window.GroveFit = window.GroveFit || {});

  const DB_NAME = 'GroveFitDB';
  const DB_VERSION = 1;
  const FALLBACK_KEY = 'grovefit_fallback_v1';

  function _models() {
    return GroveFit.Models;
  }

  function _catalog() {
    return GroveFit.Catalog;
  }

  function _engine() {
    return GroveFit.CalorieEngine;
  }

  function _emptyFallbackData() {
    return {
      workoutLogs: {},
      customExercises: {},
      meta: {}
    };
  }

  function _latestIso(a, b) {
    const sa = typeof a === 'string' ? a : '';
    const sb = typeof b === 'string' ? b : '';
    if (!sa) return sb || null;
    if (!sb) return sa || null;
    return sb > sa ? sb : sa;
  }

  function _clone(obj) {
    if (obj === null || obj === undefined) return obj;
    try {
      return JSON.parse(JSON.stringify(obj));
    } catch (e) {
      return obj;
    }
  }

  function _isUnconfirmedDefaultProfile(prof) {
    return Boolean(prof && typeof prof === 'object' && prof.weightConfirmed === false && !prof.updatedAt);
  }

  function _resolveProfile(raw) {
    const Models = _models();
    if (!raw || typeof raw !== 'object' || _isUnconfirmedDefaultProfile(raw)) {
      return Object.assign({}, Models.DEFAULT_PROFILE);
    }
    return Object.assign({}, Models.DEFAULT_PROFILE, raw);
  }

  function _normalizeDayLog(raw) {
    const Models = _models();
    const Engine = _engine();
    const date = raw && raw.date ? String(raw.date) : Models.todayStr();
    const items = Array.isArray(raw && raw.items)
      ? raw.items.filter(Boolean).map((it) => Models.normalizeWorkoutItem(it))
      : [];
    const customDurRaw = raw && raw.customDurationMin;
    const customDurationMin = customDurRaw !== null && customDurRaw !== undefined && customDurRaw !== '' && Number(customDurRaw) > 0
      ? Math.max(1, Math.min(600, Math.round(Number(customDurRaw))))
      : null;

    const base = {
      date,
      items,
      totalSets: 0,
      totalKcal: 0,
      totalNetKcal: 0,
      estimatedMinutes: 0,
      customDurationMin,
      inferredSubTag: Models.inferGroveDaySubTag(items),
      groveSyncedMinutes: Math.max(0, Math.round(Number(raw && raw.groveSyncedMinutes) || 0)),
      groveSyncedSubTag: (raw && raw.groveSyncedSubTag && Models.GROVEDAY_SPECIES_MAP[raw.groveSyncedSubTag])
        ? raw.groveSyncedSubTag
        : null,
      groveSyncedAt: (raw && raw.groveSyncedAt) || null,
      updatedAt: (raw && raw.updatedAt) || new Date().toISOString()
    };

    return Engine ? Engine.aggregateDayTotals(base) : base;
  }

  class GroveFitStorage {
    constructor() {
      this.db = null;
      this.useFallback = false;
      this._initialized = false;
      this._initPromise = null;
      this._memoryFallback = null;
      this._writeQueue = Promise.resolve();
      this._listeners = new Set();
    }

    async init() {
      if (this._initialized) {
        return { engine: this.useFallback ? 'localStorage' : 'IndexedDB' };
      }
      if (this._initPromise) {
        return this._initPromise;
      }

      this._initPromise = (async () => {
        if (typeof indexedDB === 'undefined') {
          this.useFallback = true;
        } else {
          try {
            this.db = await new Promise((resolve, reject) => {
              let settled = false;
              const timer = setTimeout(() => {
                if (settled) return;
                settled = true;
                reject(new Error('IndexedDB open timeout'));
              }, 5000);

              const finishResolve = (db) => {
                if (settled) {
                  try { if (db && typeof db.close === 'function') db.close(); } catch (_) {}
                  return;
                }
                settled = true;
                clearTimeout(timer);
                if (db) {
                  db.onversionchange = () => {
                    try { db.close(); } catch (_) {}
                    if (this.db === db) {
                      this.db = null;
                      this._initialized = false;
                      this._initPromise = null;
                    }
                  };
                }
                resolve(db);
              };

              const finishReject = (err) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                reject(err);
              };

              let req;
              try {
                req = indexedDB.open(DB_NAME, DB_VERSION);
              } catch (openErr) {
                finishReject(openErr);
                return;
              }

              req.onblocked = () => {
                console.warn('[GroveFit] IndexedDB open blocked by another tab');
              };
              req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains('workoutLogs')) {
                  db.createObjectStore('workoutLogs', { keyPath: 'date' });
                }
                if (!db.objectStoreNames.contains('customExercises')) {
                  db.createObjectStore('customExercises', { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains('meta')) {
                  db.createObjectStore('meta', { keyPath: 'key' });
                }
              };
              req.onsuccess = () => finishResolve(req.result);
              req.onerror = () => finishReject(req.error || new Error('IndexedDB open failed'));
            });
          } catch (err) {
            console.warn('[GroveFit] IndexedDB unavailable, falling back to localStorage:', err);
            this.useFallback = true;
          }
        }

        this._initialized = true;
        await this._ensureDefaults();
        return { engine: this.useFallback ? 'localStorage' : 'IndexedDB' };
      })();

      return this._initPromise;
    }

    async _ready() {
      if (!this._initialized) {
        await this.init();
      }
    }

    _enqueue(taskFn) {
      const next = this._writeQueue.then(taskFn, taskFn);
      this._writeQueue = next.catch(() => {});
      return next;
    }

    onChange(listener) {
      if (typeof listener !== 'function') {
        return function () {};
      }
      this._listeners.add(listener);
      return () => {
        this._listeners.delete(listener);
      };
    }

    _emit(type, detail) {
      const payload = Object.assign({
        type,
        timestamp: new Date().toISOString()
      }, detail || {});
      this._listeners.forEach((fn) => {
        try {
          fn(payload);
        } catch (err) {
          console.error('[GroveFit] Storage change listener error:', err);
        }
      });
    }

    _readFallback() {
      if (typeof localStorage !== 'undefined') {
        try {
          const raw = localStorage.getItem(FALLBACK_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            return Object.assign(_emptyFallbackData(), parsed || {});
          }
        } catch (e) {}
      }
      if (!this._memoryFallback) {
        this._memoryFallback = _emptyFallbackData();
      }
      return this._memoryFallback;
    }

    _writeFallback(data) {
      this._memoryFallback = data;
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
        } catch (e) {
          console.error('[GroveFit] Failed to write localStorage fallback:', e);
        }
      }
    }

    _idbTx(storeName, mode, fn) {
      return new Promise((resolve, reject) => {
        const tx = this.db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        let req;
        try {
          req = fn(store);
        } catch (err) {
          reject(err);
          return;
        }
        if (req && typeof req.onsuccess !== 'undefined') {
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        } else {
          tx.oncomplete = () => resolve(req);
          tx.onerror = () => reject(tx.error);
        }
      });
    }

    async _getMetaRaw(key) {
      if (this.useFallback) {
        const data = this._readFallback();
        return data.meta[key];
      }
      const rec = await this._idbTx('meta', 'readonly', (s) => s.get(key));
      return rec ? rec.value : undefined;
    }

    async _setMetaRaw(key, value) {
      if (this.useFallback) {
        const data = this._readFallback();
        data.meta[key] = value;
        this._writeFallback(data);
        return value;
      }
      await this._idbTx('meta', 'readwrite', (s) => s.put({ key, value }));
      return value;
    }

    async _ensureDefaults() {
      const Models = _models();
      const existingProfile = await this._getMetaRaw('profile');
      if (!existingProfile || typeof existingProfile !== 'object' || _isUnconfirmedDefaultProfile(existingProfile)) {
        await this._setMetaRaw('profile', Object.assign({}, Models.DEFAULT_PROFILE));
      }
      const existingSettings = await this._getMetaRaw('settings');
      if (!existingSettings || typeof existingSettings !== 'object') {
        await this._setMetaRaw('settings', Object.assign({}, Models.DEFAULT_SETTINGS));
      }
    }

    async _getTombstones(key) {
      const val = await this._getMetaRaw(key);
      return Object.assign({}, val || {});
    }

    async _saveTombstones(key, map) {
      return this._setMetaRaw(key, Object.assign({}, map || {}));
    }

    async _recordTombstone(key, id, isoTime) {
      const map = await this._getTombstones(key);
      map[String(id)] = isoTime || new Date().toISOString();
      await this._saveTombstones(key, map);
    }

    async _clearTombstone(key, id) {
      const map = await this._getTombstones(key);
      const k = String(id);
      if (map[k]) {
        delete map[k];
        await this._saveTombstones(key, map);
      }
    }

    // ==================== Profile & Settings ====================

    async getProfile() {
      await this._ready();
      const stored = await this._getMetaRaw('profile');
      return _resolveProfile(stored);
    }

    async saveProfile(partial) {
      await this._ready();
      return this._enqueue(async () => {
        const Models = _models();
        const existing = await this._getMetaRaw('profile');
        const next = Object.assign(
          {},
          _resolveProfile(existing),
          partial || {}
        );
        next.weightKg = +Models.clamp(30, 200, Number(next.weightKg) || 80).toFixed(1);
        next.dailyCalorieGoal = Math.max(50, Math.min(5000, Math.round(Number(next.dailyCalorieGoal) || 300)));
        next.dailyMinutesGoal = Math.max(5, Math.min(300, Math.round(Number(next.dailyMinutesGoal) || 20)));
        if (next.heightCm !== null && next.heightCm !== undefined && next.heightCm !== '') {
          next.heightCm = Math.round(Models.clamp(100, 240, Number(next.heightCm)));
        } else {
          next.heightCm = null;
        }
        if (next.age !== null && next.age !== undefined && next.age !== '') {
          next.age = Math.round(Models.clamp(10, 110, Number(next.age)));
        } else {
          next.age = null;
        }
        if (partial && partial.weightKg !== undefined && partial.weightConfirmed === undefined) {
          next.weightConfirmed = true;
        }
        next.updatedAt = new Date().toISOString();
        await this._setMetaRaw('profile', next);
        this._emit('profile', { profile: _clone(next) });
        return _clone(next);
      });
    }

    async getSettings() {
      await this._ready();
      const stored = await this._getMetaRaw('settings');
      return Object.assign({}, _models().DEFAULT_SETTINGS, stored || {});
    }

    async saveSettings(partial) {
      await this._ready();
      return this._enqueue(async () => {
        const existing = await this._getMetaRaw('settings');
        const next = Object.assign(
          {},
          _models().DEFAULT_SETTINGS,
          existing || {},
          partial || {},
          { updatedAt: new Date().toISOString() }
        );
        await this._setMetaRaw('settings', next);
        this._emit('settings', { settings: _clone(next) });
        return _clone(next);
      });
    }

    // ==================== Workout Logs ====================

    async _getWorkoutLogRaw(date) {
      const d = String(date || _models().todayStr());
      if (this.useFallback) {
        const data = this._readFallback();
        return data.workoutLogs[d] || null;
      }
      const rec = await this._idbTx('workoutLogs', 'readonly', (s) => s.get(d));
      return rec || null;
    }

    async _putWorkoutLogRaw(dayLog) {
      const normalized = _normalizeDayLog(dayLog);
      if (this.useFallback) {
        const data = this._readFallback();
        data.workoutLogs[normalized.date] = normalized;
        this._writeFallback(data);
        return _clone(normalized);
      }
      await this._idbTx('workoutLogs', 'readwrite', (s) => s.put(normalized));
      return _clone(normalized);
    }

    async _deleteWorkoutLogRaw(date) {
      const d = String(date);
      if (this.useFallback) {
        const data = this._readFallback();
        delete data.workoutLogs[d];
        this._writeFallback(data);
        return;
      }
      await this._idbTx('workoutLogs', 'readwrite', (s) => s.delete(d));
    }

    async getWorkoutLog(date) {
      await this._ready();
      const rec = await this._getWorkoutLogRaw(date);
      if (!rec || !Array.isArray(rec.items) || rec.items.length === 0) {
        return null;
      }
      return _clone(_normalizeDayLog(rec));
    }

    async getAllWorkoutLogs() {
      await this._ready();
      let list;
      if (this.useFallback) {
        const data = this._readFallback();
        list = Object.values(data.workoutLogs);
      } else {
        list = await this._idbTx('workoutLogs', 'readonly', (s) => s.getAll());
      }
      return list
        .filter((log) => log && log.date && Array.isArray(log.items) && log.items.length > 0)
        .map((log) => _clone(_normalizeDayLog(log)))
        .sort((a, b) => a.date.localeCompare(b.date));
    }

    async _saveWorkoutLogInternal(dayLog, opts) {
      const Models = _models();
      const Engine = _engine();
      if (!dayLog || !dayLog.date) {
        throw new Error('保存训练记录失败：缺少日期字段。');
      }
      const d = String(dayLog.date);
      const now = new Date().toISOString();
      const items = Array.isArray(dayLog.items) ? dayLog.items.filter(Boolean) : [];

      if (items.length === 0) {
        await this._deleteWorkoutLogRaw(d);
        await this._recordTombstone('deletedLogs', d, now);
        const empty = Object.assign(Models.createEmptyDayLog(d), {
          groveSyncedMinutes: Math.max(0, Math.round(Number(dayLog.groveSyncedMinutes) || 0)),
          groveSyncedSubTag: dayLog.groveSyncedSubTag || null,
          groveSyncedAt: dayLog.groveSyncedAt || null,
          updatedAt: now
        });
        this._emit('workoutLog', { date: d, action: 'removed', log: _clone(empty) });
        return empty;
      }

      const recalc = opts && opts.recalculate === false
        ? _normalizeDayLog(Object.assign({}, dayLog, { updatedAt: dayLog.updatedAt || now }))
        : await (async () => {
          const [customExercises, profile] = await Promise.all([
            this._getCustomExercisesRaw(),
            this.getProfile()
          ]);
          const computed = Engine.recalculateDay(dayLog, customExercises, profile);
          computed.updatedAt = now;
          return _normalizeDayLog(computed);
        })();

      await this._clearTombstone('deletedLogs', d);
      const saved = await this._putWorkoutLogRaw(recalc);
      this._emit('workoutLog', { date: d, action: (opts && opts.action) || 'saved', log: _clone(saved) });
      return saved;
    }

    async saveWorkoutLog(dayLog) {
      await this._ready();
      return this._enqueue(() => this._saveWorkoutLogInternal(dayLog, { recalculate: true, action: 'saved' }));
    }

    async recalculateLogWithProfile(date) {
      await this._ready();
      const d = String(date || _models().todayStr());
      return this._enqueue(async () => {
        const existing = await this._getWorkoutLogRaw(d);
        if (!existing || !Array.isArray(existing.items) || existing.items.length === 0) {
          return null;
        }
        return this._saveWorkoutLogInternal(existing, { recalculate: true, action: 'recalculated' });
      });
    }

    async addWorkoutItem(date, itemInput) {
      await this._ready();
      const Models = _models();
      const Catalog = _catalog();
      const Engine = _engine();
      const d = String(date || Models.todayStr());

      return this._enqueue(async () => {
        const [existingRaw, customExercises, profile] = await Promise.all([
          this._getWorkoutLogRaw(d),
          this._getCustomExercisesRaw(),
          this.getProfile()
        ]);
        const log = existingRaw && Array.isArray(existingRaw.items)
          ? _normalizeDayLog(existingRaw)
          : Models.createEmptyDayLog(d);

        const inp = itemInput && typeof itemInput === 'object' ? itemInput : {};
        const ex = (inp.exerciseId && Catalog && Catalog.getById(inp.exerciseId, customExercises)) || null;
        const now = new Date().toISOString();

        const exerciseType = inp.exerciseType || (ex && ex.exerciseType) || 'strength';
        const loadType = inp.loadType || (ex && ex.loadType) || (exerciseType === 'cardio' ? 'cardio' : 'weighted');
        const defaultReps = (ex && ex.defaultReps) || (loadType === 'timed' ? 45 : (loadType === 'cardio' ? 0 : 10));
        const defaultSecPerRep = loadType === 'timed' ? 1.0 : ((ex && ex.secPerRep) || 3.2);
        const reps = loadType === 'cardio'
          ? 0
          : (Number(inp.reps) > 0 ? Math.round(Number(inp.reps)) : defaultReps);
        const workSecPerSet = loadType === 'cardio'
          ? 0
          : (Number(inp.workSecPerSet) > 0
            ? Math.round(Number(inp.workSecPerSet))
            : Math.max(12, Math.round(reps * defaultSecPerRep)));
        const restSecPerSet = loadType === 'cardio'
          ? 0
          : (inp.restSecPerSet !== undefined && inp.restSecPerSet !== null && inp.restSecPerSet !== '' && Number(inp.restSecPerSet) >= 0
            ? Math.round(Number(inp.restSecPerSet))
            : (ex && ex.defaultRestSec !== undefined ? Number(ex.defaultRestSec) : 60));
        const loadKg = loadType === 'weighted'
          ? (inp.loadKg !== undefined && inp.loadKg !== null && inp.loadKg !== '' && Number(inp.loadKg) >= 0
            ? +(Number(inp.loadKg)).toFixed(1)
            : (ex ? Number(ex.defaultLoadKg) || 0 : 0))
          : 0;
        const durationMin = loadType === 'cardio'
          ? (Number(inp.durationMin) > 0
            ? +(Number(inp.durationMin)).toFixed(1)
            : (ex ? Number(ex.defaultDurationMin) || 20 : 20))
          : 0;
        const sets = loadType === 'cardio'
          ? Math.max(1, Math.round(Number(inp.sets) || 1))
          : Math.max(1, Math.round(Number(inp.sets) || 4));

        const draftItem = Models.normalizeWorkoutItem({
          id: inp.id || Models.uuid('wi'),
          exerciseId: inp.exerciseId || (ex && ex.id) || Models.uuid('ex'),
          name: inp.name || (ex && ex.name) || '自定义训练',
          muscleGroup: inp.muscleGroup || (ex && ex.muscleGroup) || (exerciseType === 'cardio' ? 'cardio' : 'chest'),
          exerciseType,
          loadType,
          sets,
          reps,
          loadKg,
          durationMin,
          workSecPerSet,
          restSecPerSet,
          intensity: inp.intensity || 'moderate',
          note: inp.note || '',
          createdAt: now,
          updatedAt: now
        });

        const calc = Engine.calculateItem(draftItem, ex, profile);
        draftItem.kcal = calc.kcal;
        draftItem.netKcal = calc.netKcal;
        draftItem.estimatedMinutes = calc.estimatedMinutes;
        draftItem.breakdown = calc.breakdown;

        await this._clearTombstone('deletedItems', draftItem.id);
        log.items.push(draftItem);
        log.updatedAt = now;

        const aggregated = Engine.aggregateDayTotals(log);
        await this._clearTombstone('deletedLogs', d);
        const saved = await this._putWorkoutLogRaw(aggregated);
        this._emit('workoutLog', { date: d, action: 'addItem', itemId: draftItem.id, log: _clone(saved) });
        return saved;
      });
    }

    async updateWorkoutItem(date, itemId, patch) {
      await this._ready();
      const Models = _models();
      const Catalog = _catalog();
      const Engine = _engine();
      const d = String(date || Models.todayStr());
      const targetId = String(itemId || '');

      return this._enqueue(async () => {
        const [existingRaw, customExercises, profile] = await Promise.all([
          this._getWorkoutLogRaw(d),
          this._getCustomExercisesRaw(),
          this.getProfile()
        ]);
        if (!existingRaw || !Array.isArray(existingRaw.items)) {
          return null;
        }
        const log = _normalizeDayLog(existingRaw);
        const idx = log.items.findIndex((it) => it && it.id === targetId);
        if (idx < 0) {
          return log;
        }

        const prev = log.items[idx];
        const safePatch = patch && typeof patch === 'object' ? patch : {};
        const ex = (Catalog && Catalog.getById(safePatch.exerciseId || prev.exerciseId, customExercises)) || null;
        const now = new Date().toISOString();

        const merged = Object.assign({}, prev, safePatch, {
          id: prev.id,
          createdAt: prev.createdAt || now,
          updatedAt: now
        });

        // If reps changed without an explicit workSecPerSet override, derive workSecPerSet from reps
        if (safePatch.reps !== undefined && safePatch.workSecPerSet === undefined && merged.loadType !== 'cardio') {
          const secPerRep = merged.loadType === 'timed' ? 1.0 : ((ex && ex.secPerRep) || 3.2);
          const nextReps = Number(safePatch.reps) > 0 ? Number(safePatch.reps) : ((ex && ex.defaultReps) || 10);
          merged.workSecPerSet = Math.max(12, Math.round(nextReps * secPerRep));
        }

        const normalizedItem = Models.normalizeWorkoutItem(merged);
        const calc = Engine.calculateItem(normalizedItem, ex, profile);
        normalizedItem.kcal = calc.kcal;
        normalizedItem.netKcal = calc.netKcal;
        normalizedItem.estimatedMinutes = calc.estimatedMinutes;
        normalizedItem.breakdown = calc.breakdown;

        log.items[idx] = normalizedItem;
        log.updatedAt = now;

        const aggregated = Engine.aggregateDayTotals(log);
        const saved = await this._putWorkoutLogRaw(aggregated);
        this._emit('workoutLog', { date: d, action: 'updateItem', itemId: targetId, log: _clone(saved) });
        return saved;
      });
    }

    async removeWorkoutItem(date, itemId) {
      await this._ready();
      const Models = _models();
      const d = String(date || Models.todayStr());
      const targetId = String(itemId || '');

      return this._enqueue(async () => {
        const existingRaw = await this._getWorkoutLogRaw(d);
        const now = new Date().toISOString();
        if (targetId) {
          await this._recordTombstone('deletedItems', targetId, now);
        }
        if (!existingRaw || !Array.isArray(existingRaw.items)) {
          return Models.createEmptyDayLog(d);
        }
        const log = _normalizeDayLog(existingRaw);
        log.items = log.items.filter((it) => it && it.id !== targetId);
        log.updatedAt = now;

        return this._saveWorkoutLogInternal(log, { recalculate: false, action: 'removeItem' });
      });
    }

    async setCustomDuration(date, minutesOrNull) {
      await this._ready();
      const d = String(date || _models().todayStr());
      return this._enqueue(async () => {
        const existingRaw = await this._getWorkoutLogRaw(d);
        if (!existingRaw || !Array.isArray(existingRaw.items) || existingRaw.items.length === 0) {
          return null;
        }
        const log = _normalizeDayLog(existingRaw);
        if (minutesOrNull === null || minutesOrNull === undefined || minutesOrNull === '' || Number(minutesOrNull) <= 0) {
          log.customDurationMin = null;
        } else {
          log.customDurationMin = Math.max(1, Math.min(600, Math.round(Number(minutesOrNull))));
        }
        log.updatedAt = new Date().toISOString();
        const saved = await this._putWorkoutLogRaw(log);
        this._emit('workoutLog', { date: d, action: 'setCustomDuration', log: _clone(saved) });
        return saved;
      });
    }

    async markGroveDaySynced(date, info) {
      await this._ready();
      const Models = _models();
      const d = String(date || Models.todayStr());
      return this._enqueue(async () => {
        const existingRaw = await this._getWorkoutLogRaw(d);
        if (!existingRaw || !Array.isArray(existingRaw.items) || existingRaw.items.length === 0) {
          return null;
        }
        const log = _normalizeDayLog(existingRaw);
        const now = new Date().toISOString();
        const minutes = typeof info === 'number'
          ? Math.max(0, Math.round(info))
          : Math.max(0, Math.round(Number(info && info.minutes) || 0));
        const subTag = (info && typeof info === 'object' && info.subTag && Models.GROVEDAY_SPECIES_MAP[info.subTag])
          ? info.subTag
          : (log.inferredSubTag || Models.inferGroveDaySubTag(log.items));

        log.groveSyncedMinutes = minutes;
        log.groveSyncedSubTag = subTag;
        log.groveSyncedAt = now;
        log.updatedAt = now;

        const saved = await this._putWorkoutLogRaw(log);
        this._emit('workoutLog', { date: d, action: 'groveSynced', log: _clone(saved) });
        return saved;
      });
    }

    // ==================== Custom Exercises ====================

    async _getCustomExercisesRaw() {
      let list;
      if (this.useFallback) {
        const data = this._readFallback();
        list = Object.values(data.customExercises);
      } else {
        list = await this._idbTx('customExercises', 'readonly', (s) => s.getAll());
      }
      return list
        .filter((ex) => ex && ex.id && ex.name)
        .map((ex) => _models().normalizeCustomExercise(ex))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    }

    async _putCustomExerciseRaw(ex) {
      const normalized = _models().normalizeCustomExercise(ex);
      if (this.useFallback) {
        const data = this._readFallback();
        data.customExercises[normalized.id] = normalized;
        this._writeFallback(data);
        return _clone(normalized);
      }
      await this._idbTx('customExercises', 'readwrite', (s) => s.put(normalized));
      return _clone(normalized);
    }

    async getCustomExercises() {
      await this._ready();
      const list = await this._getCustomExercisesRaw();
      return _clone(list);
    }

    async saveCustomExercise(ex) {
      await this._ready();
      return this._enqueue(async () => {
        if (!ex || !String(ex.name || '').trim()) {
          throw new Error('保存自定义动作失败：请填写动作名称。');
        }
        const now = new Date().toISOString();
        const normalized = _models().normalizeCustomExercise(Object.assign({}, ex, {
          updatedAt: now
        }));
        await this._clearTombstone('deletedExercises', normalized.id);
        const saved = await this._putCustomExerciseRaw(normalized);
        this._emit('customExercise', { action: 'saved', exercise: _clone(saved) });
        return saved;
      });
    }

    async deleteCustomExercise(id) {
      await this._ready();
      if (!id) return;
      const targetId = String(id);
      return this._enqueue(async () => {
        await this._recordTombstone('deletedExercises', targetId);
        if (this.useFallback) {
          const data = this._readFallback();
          delete data.customExercises[targetId];
          this._writeFallback(data);
        } else {
          await this._idbTx('customExercises', 'readwrite', (s) => s.delete(targetId));
        }
        this._emit('customExercise', { action: 'deleted', id: targetId });
      });
    }

    // ==================== Exercise History & Recents ====================

    async getLastExerciseRecord(exerciseId, excludeDate) {
      await this._ready();
      if (!exerciseId) return null;
      const targetExId = String(exerciseId);
      const Models = _models();
      const refDate = excludeDate ? String(excludeDate) : Models.todayStr();
      const logs = await this.getAllWorkoutLogs();

      // Search strictly prior logs first (most recent date first)
      for (let i = logs.length - 1; i >= 0; i--) {
        const log = logs[i];
        if (!log || !Array.isArray(log.items)) continue;
        if (excludeDate && log.date >= excludeDate) continue;
        for (let j = log.items.length - 1; j >= 0; j--) {
          const item = log.items[j];
          if (item && item.exerciseId === targetExId) {
            return {
              date: log.date,
              sets: item.sets,
              reps: item.reps,
              loadKg: item.loadKg,
              durationMin: item.durationMin,
              kcal: item.kcal,
              intensity: item.intensity,
              loadType: item.loadType,
              daysAgo: Math.max(0, Models.diffDays(log.date, refDate))
            };
          }
        }
      }

      // If backfilling an older date and only newer logs exist, fall back to any other date
      if (excludeDate) {
        for (let i = logs.length - 1; i >= 0; i--) {
          const log = logs[i];
          if (!log || !Array.isArray(log.items) || log.date === excludeDate) continue;
          for (let j = log.items.length - 1; j >= 0; j--) {
            const item = log.items[j];
            if (item && item.exerciseId === targetExId) {
              return {
                date: log.date,
                sets: item.sets,
                reps: item.reps,
                loadKg: item.loadKg,
                durationMin: item.durationMin,
                kcal: item.kcal,
                intensity: item.intensity,
                loadType: item.loadType,
                daysAgo: Math.abs(Models.diffDays(log.date, refDate))
              };
            }
          }
        }
      }

      return null;
    }

    async getRecentExerciseIds(limit) {
      await this._ready();
      const maxCount = Math.max(1, Math.round(Number(limit) || 8));
      const logs = await this.getAllWorkoutLogs();
      const seen = new Set();
      const recent = [];

      for (let i = logs.length - 1; i >= 0 && recent.length < maxCount; i--) {
        const log = logs[i];
        if (!log || !Array.isArray(log.items)) continue;
        for (let j = log.items.length - 1; j >= 0 && recent.length < maxCount; j--) {
          const it = log.items[j];
          if (!it || !it.exerciseId) continue;
          if (!seen.has(it.exerciseId)) {
            seen.add(it.exerciseId);
            recent.push(it.exerciseId);
          }
        }
      }

      return recent;
    }

    // ==================== Sync & Conflict-Free Merge ====================

    async exportSyncPayload() {
      await this._ready();
      const [
        profile,
        settings,
        workoutLogs,
        customExercises,
        deletedLogs,
        deletedItems,
        deletedExercises
      ] = await Promise.all([
        this.getProfile(),
        this.getSettings(),
        this.getAllWorkoutLogs(),
        this.getCustomExercises(),
        this._getTombstones('deletedLogs'),
        this._getTombstones('deletedItems'),
        this._getTombstones('deletedExercises')
      ]);

      return {
        app: 'GroveFit',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        profile,
        settings,
        workoutLogs,
        customExercises,
        deletedLogs,
        deletedItems,
        deletedExercises
      };
    }

    async _clearStores() {
      if (this.useFallback) {
        const data = this._readFallback();
        data.workoutLogs = {};
        data.customExercises = {};
        this._writeFallback(data);
        return;
      }
      await Promise.all([
        this._idbTx('workoutLogs', 'readwrite', (s) => s.clear()),
        this._idbTx('customExercises', 'readwrite', (s) => s.clear())
      ]);
    }

    async mergeRemoteSyncPayload(remotePayload) {
      await this._ready();
      return this._enqueue(async () => {
        const Models = _models();
        const Engine = _engine();
        const local = await this.exportSyncPayload();
        const safeRemote = remotePayload && typeof remotePayload === 'object' ? remotePayload : {};

        const mergeTombstones = (localMap, remoteMap) => {
          const merged = Object.assign({}, localMap || {});
          Object.entries(remoteMap || {}).forEach(([id, ts]) => {
            if (typeof ts === 'string' && (!merged[id] || ts > merged[id])) {
              merged[id] = ts;
            }
          });
          return merged;
        };

        const mergedDeletedLogs = mergeTombstones(local.deletedLogs, safeRemote.deletedLogs);
        const mergedDeletedItems = mergeTombstones(local.deletedItems, safeRemote.deletedItems);
        const mergedDeletedExercises = mergeTombstones(local.deletedExercises, safeRemote.deletedExercises);

        // 1. Merge profile by updatedAt (ignoring unconfirmed legacy defaults)
        const localProfile = _resolveProfile(local.profile);
        const remoteProfile = (safeRemote.profile && typeof safeRemote.profile === 'object' && !_isUnconfirmedDefaultProfile(safeRemote.profile))
          ? safeRemote.profile
          : null;
        const mergedProfile = (remoteProfile && (remoteProfile.updatedAt || '') > (localProfile.updatedAt || ''))
          ? Object.assign({}, Models.DEFAULT_PROFILE, localProfile, remoteProfile)
          : Object.assign({}, Models.DEFAULT_PROFILE, localProfile);

        // 2. Merge settings by updatedAt
        const localSettings = local.settings || Models.DEFAULT_SETTINGS;
        const remoteSettings = safeRemote.settings && typeof safeRemote.settings === 'object' ? safeRemote.settings : null;
        const mergedSettings = (remoteSettings && (remoteSettings.updatedAt || '') > (localSettings.updatedAt || ''))
          ? Object.assign({}, Models.DEFAULT_SETTINGS, localSettings, remoteSettings)
          : Object.assign({}, Models.DEFAULT_SETTINGS, localSettings);

        // 3. Merge customExercises by id + updatedAt + tombstones
        const exMap = new Map();
        (local.customExercises || []).forEach((ex) => {
          if (ex && ex.id) exMap.set(ex.id, Models.normalizeCustomExercise(ex));
        });
        (safeRemote.customExercises || []).forEach((rex) => {
          if (!rex || !rex.id) return;
          const norm = Models.normalizeCustomExercise(rex);
          const prev = exMap.get(norm.id);
          if (!prev || (norm.updatedAt || '') > (prev.updatedAt || '')) {
            exMap.set(norm.id, norm);
          }
        });
        const finalExercises = [];
        for (const [id, ex] of exMap.entries()) {
          const delTs = mergedDeletedExercises[id];
          if (delTs && delTs > (ex.updatedAt || '')) {
            continue;
          }
          if (delTs) delete mergedDeletedExercises[id];
          finalExercises.push(ex);
        }

        // 4. Merge workoutLogs per date: item-level merge by id + updatedAt, respecting day & item tombstones
        const localLogMap = new Map();
        (local.workoutLogs || []).forEach((l) => {
          if (l && l.date) localLogMap.set(String(l.date), _normalizeDayLog(l));
        });
        const remoteLogMap = new Map();
        (safeRemote.workoutLogs || []).forEach((l) => {
          if (l && l.date) remoteLogMap.set(String(l.date), _normalizeDayLog(l));
        });

        const allDates = new Set([...localLogMap.keys(), ...remoteLogMap.keys()]);
        const finalLogs = [];

        for (const date of allDates) {
          const ll = localLogMap.get(date) || null;
          const rl = remoteLogMap.get(date) || null;
          const delLogTs = mergedDeletedLogs[date] || '';

          const localAlive = ll && (!delLogTs || (ll.updatedAt || '') >= delLogTs);
          const remoteAlive = rl && (!delLogTs || (rl.updatedAt || '') >= delLogTs);

          if (!localAlive && !remoteAlive) {
            continue;
          }

          const itemMap = new Map();
          const ingestItems = (log) => {
            if (!log || !Array.isArray(log.items)) return;
            for (let i = 0; i < log.items.length; i++) {
              const rawIt = log.items[i];
              if (!rawIt || !rawIt.id) continue;
              const it = Models.normalizeWorkoutItem(rawIt);
              const prev = itemMap.get(it.id);
              const itTs = it.updatedAt || log.updatedAt || '';
              const prevTs = prev ? (prev.updatedAt || '') : '';
              if (!prev || itTs > prevTs) {
                itemMap.set(it.id, it);
              }
            }
          };

          if (localAlive) ingestItems(ll);
          if (remoteAlive) ingestItems(rl);

          const mergedItems = [];
          for (const [itemId, it] of itemMap.entries()) {
            const delItemTs = mergedDeletedItems[itemId];
            if (delItemTs && delItemTs > (it.updatedAt || '')) {
              continue;
            }
            if (delItemTs) delete mergedDeletedItems[itemId];
            mergedItems.push(it);
          }

          if (mergedItems.length === 0) {
            if (!mergedDeletedLogs[date]) {
              mergedDeletedLogs[date] = _latestIso(ll && ll.updatedAt, rl && rl.updatedAt) || new Date().toISOString();
            }
            continue;
          }

          // Preserve stable creation order
          mergedItems.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

          const llTs = localAlive ? (ll.updatedAt || '') : '';
          const rlTs = remoteAlive ? (rl.updatedAt || '') : '';
          const winner = rlTs > llTs ? rl : (localAlive ? ll : rl);
          const customDurationMin = winner ? winner.customDurationMin : null;

          const lSyncAt = (ll && ll.groveSyncedAt) || '';
          const rSyncAt = (rl && rl.groveSyncedAt) || '';
          const groveSyncedAt = _latestIso(lSyncAt, rSyncAt);
          const groveSyncedMinutes = Math.max(
            ll ? (Number(ll.groveSyncedMinutes) || 0) : 0,
            rl ? (Number(rl.groveSyncedMinutes) || 0) : 0
          );
          const groveSyncedSubTag = rSyncAt > lSyncAt
            ? ((rl && rl.groveSyncedSubTag) || (ll && ll.groveSyncedSubTag) || null)
            : ((ll && ll.groveSyncedSubTag) || (rl && rl.groveSyncedSubTag) || null);

          let latestUpdatedAt = _latestIso(llTs, rlTs) || new Date().toISOString();
          for (let i = 0; i < mergedItems.length; i++) {
            latestUpdatedAt = _latestIso(latestUpdatedAt, mergedItems[i].updatedAt) || latestUpdatedAt;
          }

          if (delLogTs && latestUpdatedAt >= delLogTs) {
            delete mergedDeletedLogs[date];
          }

          const mergedLog = Engine.aggregateDayTotals({
            date,
            items: mergedItems,
            customDurationMin,
            groveSyncedMinutes,
            groveSyncedSubTag,
            groveSyncedAt,
            updatedAt: latestUpdatedAt
          });

          finalLogs.push(mergedLog);
        }

        // 5. Persist merged state cleanly
        await this._clearStores();
        for (let i = 0; i < finalLogs.length; i++) {
          await this._putWorkoutLogRaw(finalLogs[i]);
        }
        for (let i = 0; i < finalExercises.length; i++) {
          await this._putCustomExerciseRaw(finalExercises[i]);
        }
        await this._setMetaRaw('profile', mergedProfile);
        await this._setMetaRaw('settings', mergedSettings);
        await this._saveTombstones('deletedLogs', mergedDeletedLogs);
        await this._saveTombstones('deletedItems', mergedDeletedItems);
        await this._saveTombstones('deletedExercises', mergedDeletedExercises);

        const payload = await this.exportSyncPayload();
        this._emit('syncMerge', { logCount: finalLogs.length, exerciseCount: finalExercises.length });
        return payload;
      });
    }

    // ==================== Local Backup Export / Import ====================

    async exportBackupJson() {
      const payload = await this.exportSyncPayload();
      return JSON.stringify(payload, null, 2);
    }

    async importBackupJson(jsonObj, mode) {
      await this._ready();
      let parsed = jsonObj;
      if (typeof jsonObj === 'string') {
        try {
          parsed = JSON.parse(jsonObj);
        } catch (err) {
          throw new Error('备份文件 JSON 解析失败，请确认文件完整未损坏。');
        }
      }

      const valid = Boolean(
        parsed &&
        typeof parsed === 'object' &&
        (
          parsed.app === 'GroveFit' ||
          Array.isArray(parsed.workoutLogs) ||
          Array.isArray(parsed.customExercises)
        )
      );
      if (!valid) {
        throw new Error('备份文件格式不正确，未找到燃林（GroveFit）训练记录数据。');
      }

      if (mode === 'replace') {
        return this._enqueue(async () => {
          const Models = _models();
          await this._clearStores();

          const logs = Array.isArray(parsed.workoutLogs) ? parsed.workoutLogs : [];
          for (let i = 0; i < logs.length; i++) {
            const l = logs[i];
            if (l && l.date && Array.isArray(l.items) && l.items.length > 0) {
              await this._putWorkoutLogRaw(l);
            }
          }

          const exs = Array.isArray(parsed.customExercises) ? parsed.customExercises : [];
          for (let i = 0; i < exs.length; i++) {
            const ex = exs[i];
            if (ex && ex.id && ex.name) {
              await this._putCustomExerciseRaw(ex);
            }
          }

          const nextProfile = _resolveProfile(parsed.profile);
          const nextSettings = Object.assign({}, Models.DEFAULT_SETTINGS, parsed.settings || {});
          await this._setMetaRaw('profile', nextProfile);
          await this._setMetaRaw('settings', nextSettings);
          await this._saveTombstones('deletedLogs', parsed.deletedLogs || {});
          await this._saveTombstones('deletedItems', parsed.deletedItems || {});
          await this._saveTombstones('deletedExercises', parsed.deletedExercises || {});

          const out = await this.exportSyncPayload();
          this._emit('importBackup', { mode: 'replace' });
          return out;
        });
      }

      return this.mergeRemoteSyncPayload(parsed);
    }
  }

  GroveFit.Storage = new GroveFitStorage();
})();
