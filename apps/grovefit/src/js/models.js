(function () {
  const GroveFit = (window.GroveFit = window.GroveFit || {});

  const WEEKDAYS_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  const MUSCLE_GROUP_ORDER = [
    'chest',
    'back',
    'legs',
    'shoulders',
    'arms',
    'core',
    'cardio',
    'mobility'
  ];

  const MUSCLE_GROUPS = {
    chest: {
      id: 'chest',
      name: '胸部',
      color: '#c86443',
      softBg: '#fbece6'
    },
    back: {
      id: 'back',
      name: '背部',
      color: '#4c7c6b',
      softBg: '#e5f2ed'
    },
    legs: {
      id: 'legs',
      name: '腿臀',
      color: '#57874b',
      softBg: '#e9f3e2'
    },
    shoulders: {
      id: 'shoulders',
      name: '肩部',
      color: '#c99335',
      softBg: '#fbf3e0'
    },
    arms: {
      id: 'arms',
      name: '手臂',
      color: '#8f6b53',
      softBg: '#f3ece6'
    },
    core: {
      id: 'core',
      name: '核心',
      color: '#5a7f8c',
      softBg: '#e6f0f3'
    },
    cardio: {
      id: 'cardio',
      name: '有氧 / HIIT',
      color: '#427c55',
      softBg: '#e4f2e8'
    },
    mobility: {
      id: 'mobility',
      name: '拉伸恢复',
      color: '#7a8a68',
      softBg: '#eff3ea'
    }
  };

  const MUSCLE_GROUP_LIST = MUSCLE_GROUP_ORDER.map((id) => MUSCLE_GROUPS[id]);

  const GROVEDAY_SPECIES_MAP = {
    cardio: {
      id: 'pine',
      name: '苍松',
      label: '有氧',
      color: '#427c55',
      softBg: '#e5f2e8'
    },
    strength: {
      id: 'oak',
      name: '橡树',
      label: '无氧',
      color: '#57874b',
      softBg: '#e9f3e2'
    },
    mixed: {
      id: 'maple',
      name: '红枫',
      label: '混合',
      color: '#cf5d47',
      softBg: '#fbeae6'
    }
  };

  const INTENSITY_LEVELS = {
    light: { id: 'light', label: '轻松', strengthMod: 0.85, cardioMod: 0.82 },
    moderate: { id: 'moderate', label: '中等', strengthMod: 1.0, cardioMod: 1.0 },
    vigorous: { id: 'vigorous', label: '较高', strengthMod: 1.15, cardioMod: 1.22 },
    max: { id: 'max', label: '极高', strengthMod: 1.28, cardioMod: 1.42 }
  };

  const DEFAULT_PROFILE = {
    weightKg: 80,
    heightCm: 180,
    gender: 'unspecified',
    age: null,
    dailyCalorieGoal: 300,
    dailyMinutesGoal: 20,
    weightConfirmed: true,
    updatedAt: ''
  };

  const DEFAULT_SETTINGS = {
    appName: '燃林',
    calorieDisplayMode: 'total',
    showFormulaHint: true,
    updatedAt: ''
  };

  function clamp(min, max, val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return min;
    return Math.min(max, Math.max(min, num));
  }

  function pad2(n) {
    const num = Math.floor(Number(n) || 0);
    return num >= 0 && num < 10 ? '0' + num : '' + num;
  }

  function toDateStr(d) {
    const dt = d instanceof Date ? d : new Date(d || Date.now());
    return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate());
  }

  function parseDateStr(str) {
    const parts = String(str || todayStr()).split('-').map(Number);
    return new Date(parts[0] || new Date().getFullYear(), (parts[1] || 1) - 1, parts[2] || 1, 12, 0, 0, 0);
  }

  function todayStr() {
    return toDateStr(new Date());
  }

  function shiftDate(dateStr, deltaDays) {
    const d = parseDateStr(dateStr);
    d.setDate(d.getDate() + (Number(deltaDays) || 0));
    return toDateStr(d);
  }

  function diffDays(fromDateStr, toDateStrVal) {
    const a = parseDateStr(fromDateStr);
    const b = parseDateStr(toDateStrVal || todayStr());
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function formatChineseDate(dateStr) {
    const d = parseDateStr(dateStr);
    return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS_CN[d.getDay()]}`;
  }

  function formatFullChineseDate(dateStr) {
    const d = parseDateStr(dateStr);
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS_CN[d.getDay()]}`;
  }

  function getMonthKey(dateStr) {
    return String(dateStr || todayStr()).slice(0, 7);
  }

  function formatMonthCN(monthKey) {
    const parts = String(monthKey || getMonthKey(todayStr())).split('-').map(Number);
    return `${parts[0]}年${parts[1]}月`;
  }

  function uuid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  /**
   * Exact FNV-1a 32-bit hash matching GroveDay (森屿).
   */
  function hashString(str) {
    const s = String(str == null ? '' : str);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  /**
   * Exact GroveDay growth level formula for minute-based habits.
   */
  function computeGroveDayGrowthLevel(minutes, threshold) {
    const thresh = Math.max(Number(threshold) || 20, 0.5);
    const mins = Number(minutes) || 0;
    if (mins < thresh) return 0;
    const ratio = Math.max(1, mins / thresh);
    const level = 1.0 + Math.log(ratio) * 0.77;
    return +Math.min(2.3, Math.max(1.0, level)).toFixed(2);
  }

  /**
   * Infers GroveDay exercise subTag ('cardio' | 'strength' | 'mixed') from logged workout items.
   * Mobility/stretching cooldown items do not override primary strength/cardio classification
   * when non-mobility items exist; if only mobility items exist, they are evaluated directly.
   */
  function inferGroveDaySubTag(items) {
    if (!Array.isArray(items) || items.length === 0) {
      return 'strength';
    }
    const primary = items.filter((it) => it && it.muscleGroup !== 'mobility');
    const source = primary.length > 0 ? primary : items;

    let hasStrength = false;
    let hasCardio = false;
    for (let i = 0; i < source.length; i++) {
      const it = source[i];
      if (!it) continue;
      if (it.exerciseType === 'cardio') {
        hasCardio = true;
      } else {
        hasStrength = true;
      }
    }

    if (hasStrength && hasCardio) return 'mixed';
    if (hasCardio) return 'cardio';
    return 'strength';
  }

  /**
   * Builds an exact schemaVersion 1 GroveDay exercise entry.
   */
  function buildGroveDayExerciseEntry(opts) {
    const { date, minutes, subTag, note, existingEntry, habit } = opts || {};
    const d = date || todayStr();
    const threshold = Math.max(Number(habit && habit.threshold) || 20, 0.5);
    const val = Math.max(0, Math.round(Number(minutes) || 0));
    const resolvedSubTag = GROVEDAY_SPECIES_MAP[subTag] ? subTag : 'strength';
    const speciesInfo = GROVEDAY_SPECIES_MAP[resolvedSubTag];
    const species = speciesInfo.id;
    const status = val >= threshold ? 'completed' : 'sprout';
    const id = `${d}__exercise`;
    const growthLevel = computeGroveDayGrowthLevel(val, threshold);
    const now = new Date().toISOString();
    const resolvedNote = note !== undefined
      ? String(note == null ? '' : note).trim()
      : String((existingEntry && existingEntry.note) || '').trim();

    return {
      id,
      date: d,
      habitId: 'exercise',
      status,
      value: val,
      subTag: resolvedSubTag,
      note: resolvedNote,
      speciesSnapshot: species,
      habitNameSnapshot: (habit && habit.name) || '运动',
      unitSnapshot: (habit && habit.unit) || '分钟',
      thresholdSnapshot: threshold,
      growthLevel,
      seed: hashString(`${id}:${species}`),
      createdAt: (existingEntry && existingEntry.createdAt) || now,
      updatedAt: now
    };
  }

  function _unwrapNumber(val, fallback) {
    if (val && typeof val === 'object' && Number.isFinite(Number(val.baseMet))) {
      return Number(val.baseMet);
    }
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function createEmptyDayLog(date) {
    return {
      date: date || todayStr(),
      items: [],
      totalSets: 0,
      totalKcal: 0,
      totalNetKcal: 0,
      estimatedMinutes: 0,
      customDurationMin: null,
      inferredSubTag: 'strength',
      groveSyncedMinutes: 0,
      groveSyncedSubTag: null,
      groveSyncedAt: null,
      updatedAt: new Date().toISOString()
    };
  }

  function normalizeWorkoutItem(raw) {
    const item = raw && typeof raw === 'object' ? raw : {};
    const now = new Date().toISOString();
    const exerciseType = item.exerciseType === 'cardio' ? 'cardio' : 'strength';
    const validLoadTypes = ['weighted', 'bodyweight', 'cardio', 'timed'];
    const loadType = validLoadTypes.indexOf(item.loadType) >= 0
      ? item.loadType
      : (exerciseType === 'cardio' ? 'cardio' : 'weighted');
    const muscleGroup = MUSCLE_GROUPS[item.muscleGroup]
      ? item.muscleGroup
      : (exerciseType === 'cardio' ? 'cardio' : 'chest');
    const intensity = INTENSITY_LEVELS[item.intensity] ? item.intensity : 'moderate';

    const sets = Math.max(1, Math.round(Number(item.sets) || 1));
    const reps = Number(item.reps) > 0 ? Math.round(Number(item.reps)) : 0;
    const loadKg = Number(item.loadKg) >= 0 && item.loadKg !== null && item.loadKg !== ''
      ? +(Number(item.loadKg)).toFixed(1)
      : 0;
    const durationMin = Number(item.durationMin) > 0 ? +(Number(item.durationMin)).toFixed(1) : 0;
    const workSecPerSet = Number(item.workSecPerSet) > 0 ? Math.round(Number(item.workSecPerSet)) : 0;
    const restSecPerSet = item.restSecPerSet !== undefined && item.restSecPerSet !== null && item.restSecPerSet !== '' && Number(item.restSecPerSet) >= 0
      ? Math.round(Number(item.restSecPerSet))
      : 60;

    return {
      id: item.id ? String(item.id) : uuid('wi'),
      exerciseId: item.exerciseId ? String(item.exerciseId) : 'custom_unknown',
      name: String(item.name || '未命名动作').trim(),
      muscleGroup,
      exerciseType,
      loadType,
      sets,
      reps,
      loadKg,
      durationMin,
      workSecPerSet,
      restSecPerSet,
      intensity,
      kcal: Math.max(0, Math.round(Number(item.kcal) || 0)),
      netKcal: Math.max(0, Math.round(Number(item.netKcal) || 0)),
      estimatedMinutes: Math.max(0, Math.round(Number(item.estimatedMinutes) || 0)),
      breakdown: item.breakdown && typeof item.breakdown === 'object' ? Object.assign({}, item.breakdown) : null,
      note: item.note != null ? String(item.note).trim() : '',
      createdAt: item.createdAt || now,
      updatedAt: item.updatedAt || now
    };
  }

  function normalizeCustomExercise(raw) {
    const ex = raw && typeof raw === 'object' ? raw : {};
    const now = new Date().toISOString();
    const exerciseType = ex.exerciseType === 'cardio' ? 'cardio' : 'strength';
    const validLoadTypes = ['weighted', 'bodyweight', 'cardio', 'timed'];
    const loadType = validLoadTypes.indexOf(ex.loadType) >= 0
      ? ex.loadType
      : (exerciseType === 'cardio' ? 'cardio' : 'weighted');
    const muscleGroup = MUSCLE_GROUPS[ex.muscleGroup]
      ? ex.muscleGroup
      : (exerciseType === 'cardio' ? 'cardio' : 'chest');

    const baseMet = clamp(1.5, 18.0, _unwrapNumber(ex.baseMet, exerciseType === 'cardio' ? 6.5 : 5.0));
    const restMet = clamp(1.0, 5.0, Number(ex.restMet) > 0 ? Number(ex.restMet) : (exerciseType === 'cardio' ? 1.8 : 2.1));
    const customKcalRaw = ex.customKcalPerSet;
    const customKcalPerSet = customKcalRaw !== null && customKcalRaw !== undefined && customKcalRaw !== '' && Number(customKcalRaw) > 0
      ? Math.round(Number(customKcalRaw))
      : null;

    let aliases = [];
    if (Array.isArray(ex.aliases)) {
      aliases = ex.aliases.map((s) => String(s || '').trim()).filter(Boolean);
    } else if (typeof ex.aliases === 'string' && ex.aliases.trim()) {
      aliases = ex.aliases.split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
    }

    return {
      id: ex.id ? String(ex.id) : uuid('cex'),
      name: String(ex.name || '').trim(),
      aliases,
      muscleGroup,
      exerciseType,
      loadType,
      baseMet: +baseMet.toFixed(2),
      restMet: +restMet.toFixed(2),
      defaultReps: loadType === 'cardio' ? 0 : Math.max(1, Math.round(Number(ex.defaultReps) || (loadType === 'timed' ? 45 : 10))),
      secPerRep: loadType === 'timed' ? 1.0 : clamp(0.8, 12.0, Number(ex.secPerRep) || 3.2),
      defaultRestSec: loadType === 'cardio' ? 0 : clamp(0, 300, ex.defaultRestSec !== undefined && ex.defaultRestSec !== null && ex.defaultRestSec !== '' ? Number(ex.defaultRestSec) : 60),
      defaultLoadKg: loadType === 'weighted' ? clamp(0, 400, Number(ex.defaultLoadKg) || 20) : 0,
      defaultDurationMin: loadType === 'cardio' ? clamp(1, 300, Number(ex.defaultDurationMin) || 20) : 0,
      customKcalPerSet,
      tip: ex.tip != null ? String(ex.tip).trim() : '',
      isCustom: true,
      createdAt: ex.createdAt || now,
      updatedAt: ex.updatedAt || now
    };
  }

  GroveFit.Models = {
    WEEKDAYS_CN,
    MUSCLE_GROUP_ORDER,
    MUSCLE_GROUPS,
    MUSCLE_GROUP_LIST,
    GROVEDAY_SPECIES_MAP,
    INTENSITY_LEVELS,
    DEFAULT_PROFILE,
    DEFAULT_SETTINGS,
    clamp,
    pad2,
    toDateStr,
    parseDateStr,
    todayStr,
    shiftDate,
    diffDays,
    formatChineseDate,
    formatFullChineseDate,
    getMonthKey,
    formatMonthCN,
    uuid,
    hashString,
    computeGroveDayGrowthLevel,
    inferGroveDaySubTag,
    buildGroveDayExerciseEntry,
    createEmptyDayLog,
    normalizeWorkoutItem,
    normalizeCustomExercise
  };
})();
