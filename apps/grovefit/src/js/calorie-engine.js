(function () {
  const GroveFit = (window.GroveFit = window.GroveFit || {});

  const CARDIO_INTENSITY_MOD = {
    light: 0.82,
    moderate: 1.0,
    vigorous: 1.22,
    max: 1.42
  };

  const STRENGTH_INTENSITY_MOD = {
    light: 0.85,
    moderate: 1.0,
    vigorous: 1.15,
    max: 1.28
  };

  function _models() {
    return GroveFit.Models;
  }

  function _catalog() {
    return GroveFit.Catalog;
  }

  function _clamp(min, max, val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return min;
    return Math.min(max, Math.max(min, num));
  }

  function _resolveBaseMet(exercise, exerciseType) {
    const raw = exercise && exercise.baseMet;
    if (raw && typeof raw === 'object' && Number.isFinite(Number(raw.baseMet))) {
      return _clamp(1.5, 18.0, Number(raw.baseMet));
    }
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) {
      return _clamp(1.5, 18.0, n);
    }
    return exerciseType === 'cardio' ? 6.5 : 5.0;
  }

  function _resolveRestMet(exercise, exerciseType) {
    const n = Number(exercise && exercise.restMet);
    if (Number.isFinite(n) && n > 0) {
      return _clamp(1.0, 5.0, n);
    }
    return exerciseType === 'cardio' ? 1.8 : 2.2;
  }

  function _hasValidNonNegNumber(v) {
    return v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0;
  }

  /**
   * Scientific ACSM METs calorie engine:
   * kcal/min = MET * 3.5 * weightKg / 200
   */
  function calculateItem(input, exercise, profile) {
    const inp = input && typeof input === 'object' ? input : {};
    let ex = exercise && typeof exercise === 'object' ? exercise : null;
    if (!ex && inp.exerciseId && _catalog()) {
      ex = _catalog().getById(inp.exerciseId);
    }
    ex = ex || {};

    const weightKg = _clamp(30, 200, Number(profile && profile.weightKg) || 80);
    const exerciseType = inp.exerciseType || ex.exerciseType || (inp.loadType === 'cardio' ? 'cardio' : 'strength');
    const loadType = inp.loadType || ex.loadType || (exerciseType === 'cardio' ? 'cardio' : 'weighted');
    const intensity = inp.intensity && (CARDIO_INTENSITY_MOD[inp.intensity] || STRENGTH_INTENSITY_MOD[inp.intensity])
      ? inp.intensity
      : 'moderate';

    const baseMet = _resolveBaseMet(ex, exerciseType);
    const restMet = _resolveRestMet(ex, exerciseType);
    const sets = Math.max(1, Math.round(Number(inp.sets) || 1));

    const rawCustomKcal = inp.customKcalPerSet !== undefined && inp.customKcalPerSet !== null && inp.customKcalPerSet !== ''
      ? Number(inp.customKcalPerSet)
      : Number(ex.customKcalPerSet);

    if (Number.isFinite(rawCustomKcal) && rawCustomKcal > 0) {
      let activeMin = 0;
      let restMin = 0;

      if (loadType === 'cardio') {
        const dur = Number(inp.durationMin) > 0 ? Number(inp.durationMin) : 0;
        activeMin = dur > 0 ? dur : sets * (Number(ex.defaultDurationMin) || 5);
        restMin = 0;
      } else {
        const defaultReps = Number(ex.defaultReps) || 10;
        const reps = Number(inp.reps) > 0 ? Number(inp.reps) : defaultReps;
        const secPerRep = Number(ex.secPerRep) || 3.2;
        const workSecPerSet = Number(inp.workSecPerSet) > 0
          ? Number(inp.workSecPerSet)
          : Math.max(12, Math.round(reps * secPerRep));
        const restSecPerSet = _hasValidNonNegNumber(inp.restSecPerSet)
          ? Number(inp.restSecPerSet)
          : (_hasValidNonNegNumber(ex.restSecPerSet) ? Number(ex.restSecPerSet) : (_hasValidNonNegNumber(ex.defaultRestSec) ? Number(ex.defaultRestSec) : 60));
        activeMin = (sets * workSecPerSet) / 60;
        restMin = (Math.max(0, sets - 1) * restSecPerSet) / 60;
      }

      const kcal = Math.max(1, Math.round(sets * rawCustomKcal));
      const restingKcal = (1.0 * 3.5 * weightKg / 200) * (activeMin + restMin);
      const netKcal = Math.max(0, Math.round(kcal - restingKcal));
      const estimatedMinutes = Math.max(1, Math.round(activeMin + restMin));
      const formulaText = `自定义每组 ${rawCustomKcal} kcal × ${sets} 组 → 总消耗 ${kcal} kcal（净消耗 ${netKcal} kcal，估算 ${estimatedMinutes} 分钟）`;

      return {
        kcal,
        netKcal,
        estimatedMinutes,
        breakdown: {
          weightKg,
          activeMin: +activeMin.toFixed(1),
          restMin: +restMin.toFixed(1),
          effectiveWorkMet: +baseMet.toFixed(2),
          restMet: +restMet.toFixed(2),
          workKcal: kcal,
          restKcal: 0,
          isCustomOverride: true,
          customKcalPerSet: rawCustomKcal,
          formulaText
        }
      };
    }

    // Continuous Cardio calculation
    if (loadType === 'cardio') {
      const dur = Number(inp.durationMin) > 0 ? Number(inp.durationMin) : 0;
      const activeMin = dur > 0 ? dur : sets * (Number(ex.defaultDurationMin) || 5);
      const intensityMod = CARDIO_INTENSITY_MOD[intensity] || 1.0;
      const effectiveWorkMet = +(baseMet * intensityMod).toFixed(2);
      const workKcalRaw = (effectiveWorkMet * 3.5 * weightKg / 200) * activeMin;
      const netKcalRaw = Math.max(0, (effectiveWorkMet - 1.0) * 3.5 * weightKg / 200) * activeMin;

      const kcal = Math.max(1, Math.round(workKcalRaw));
      const netKcal = Math.max(0, Math.round(netKcalRaw));
      const estimatedMinutes = Math.max(1, Math.round(activeMin));
      const formulaText = `持续有氧 ${activeMin.toFixed(1)} 分钟 (MET ${effectiveWorkMet}) · 体重 ${weightKg} kg → 总消耗 ${kcal} kcal（净活动消耗 ${netKcal} kcal）`;

      return {
        kcal,
        netKcal,
        estimatedMinutes,
        breakdown: {
          weightKg,
          activeMin: +activeMin.toFixed(1),
          restMin: 0,
          effectiveWorkMet,
          restMet: 1.0,
          workKcal: Math.round(workKcalRaw),
          restKcal: 0,
          formulaText
        }
      };
    }

    // Strength / Bodyweight / Timed / Interval calculation
    const defaultReps = Number(ex.defaultReps) || (loadType === 'timed' ? 45 : 10);
    const reps = Number(inp.reps) > 0 ? Number(inp.reps) : defaultReps;
    const secPerRep = loadType === 'timed' ? 1.0 : (Number(ex.secPerRep) || 3.2);
    const workSecPerSet = Number(inp.workSecPerSet) > 0
      ? Number(inp.workSecPerSet)
      : Math.max(12, Math.round(reps * secPerRep));
    const restSecPerSet = _hasValidNonNegNumber(inp.restSecPerSet)
      ? Number(inp.restSecPerSet)
      : (_hasValidNonNegNumber(ex.restSecPerSet) ? Number(ex.restSecPerSet) : (_hasValidNonNegNumber(ex.defaultRestSec) ? Number(ex.defaultRestSec) : 60));

    const activeMin = (sets * workSecPerSet) / 60;
    const restMin = (Math.max(0, sets - 1) * restSecPerSet) / 60;

    let effortMod = 1.0;
    if (loadType === 'weighted') {
      const defaultLoadKg = Number(ex.defaultLoadKg) > 0 ? Number(ex.defaultLoadKg) : 20;
      const loadKg = _hasValidNonNegNumber(inp.loadKg) ? Number(inp.loadKg) : defaultLoadKg;
      const loadDelta = (loadKg - defaultLoadKg) / Math.max(weightKg * 0.8, 30);
      const loadMod = 1 + _clamp(-0.15, 0.35, loadDelta * 0.35);
      const repVolMod = 1 + _clamp(-0.08, 0.12, ((reps - defaultReps) / Math.max(defaultReps, 8)) * 0.10);
      effortMod = loadMod * repVolMod;
    } else {
      effortMod = 1 + _clamp(-0.15, 0.25, ((reps - defaultReps) / Math.max(defaultReps, 8)) * 0.18);
    }

    const intensityMod = STRENGTH_INTENSITY_MOD[intensity] || 1.0;
    const totalMod = effortMod * intensityMod;
    const effectiveWorkMet = +(baseMet * totalMod).toFixed(2);

    const workKcalRaw = (effectiveWorkMet * 3.5 * weightKg / 200) * activeMin;
    const restKcalRaw = (restMet * 3.5 * weightKg / 200) * restMin;
    const netWorkKcalRaw = Math.max(0, (effectiveWorkMet - 1.0) * 3.5 * weightKg / 200 * activeMin);
    const netRestKcalRaw = Math.max(0, (restMet - 1.0) * 3.5 * weightKg / 200 * restMin);

    const kcal = Math.max(1, Math.round(workKcalRaw + restKcalRaw));
    const netKcal = Math.max(1, Math.round(netWorkKcalRaw + netRestKcalRaw));
    const estimatedMinutes = Math.max(1, Math.round(activeMin + restMin));

    const formulaText = `有效做功 ${activeMin.toFixed(1)} 分钟 (MET ${effectiveWorkMet}) + 组间维持 ${restMin.toFixed(1)} 分钟 (MET ${restMet}) · 体重 ${weightKg} kg → 总消耗 ${kcal} kcal（净活动消耗 ${netKcal} kcal）`;

    return {
      kcal,
      netKcal,
      estimatedMinutes,
      breakdown: {
        weightKg,
        activeMin: +activeMin.toFixed(1),
        restMin: +restMin.toFixed(1),
        effectiveWorkMet,
        restMet: +restMet.toFixed(2),
        workKcal: Math.round(workKcalRaw),
        restKcal: Math.round(restKcalRaw),
        formulaText
      }
    };
  }

  /**
   * Computes day-level totals from an array of already-calculated items
   * without rewriting individual historical item calories.
   */
  function aggregateDayTotals(dayLog) {
    const Models = _models();
    const log = dayLog && typeof dayLog === 'object' ? dayLog : Models.createEmptyDayLog();
    const items = Array.isArray(log.items) ? log.items : [];

    let totalSets = 0;
    let totalKcal = 0;
    let totalNetKcal = 0;
    let estimatedMinutes = 0;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it) continue;
      const isContinuousCardio = it.loadType === 'cardio' && Number(it.durationMin) > 0;
      if (!isContinuousCardio) {
        totalSets += Math.max(1, Math.round(Number(it.sets) || 1));
      }
      totalKcal += Math.max(0, Math.round(Number(it.kcal) || 0));
      totalNetKcal += Math.max(0, Math.round(Number(it.netKcal) || 0));
      estimatedMinutes += Math.max(0, Math.round(Number(it.estimatedMinutes) || 0));
    }

    return Object.assign({}, log, {
      items,
      totalSets,
      totalKcal,
      totalNetKcal,
      estimatedMinutes,
      inferredSubTag: Models.inferGroveDaySubTag(items)
    });
  }

  /**
   * Recalculates every item in a day log against current exercise catalog and user profile,
   * and aggregates day totals.
   */
  function recalculateDay(dayLog, customExercises, profile) {
    const Models = _models();
    const Catalog = _catalog();
    const base = dayLog && typeof dayLog === 'object' ? dayLog : Models.createEmptyDayLog();
    const rawItems = Array.isArray(base.items) ? base.items : [];

    const recalculatedItems = rawItems.map((rawItem) => {
      const item = Models.normalizeWorkoutItem(rawItem);
      const ex = (Catalog && Catalog.getById(item.exerciseId, customExercises)) || null;
      const calc = calculateItem(item, ex, profile);
      return Object.assign({}, item, {
        kcal: calc.kcal,
        netKcal: calc.netKcal,
        estimatedMinutes: calc.estimatedMinutes,
        breakdown: calc.breakdown
      });
    });

    return aggregateDayTotals(Object.assign({}, base, { items: recalculatedItems }));
  }

  /**
   * Builds a concise Chinese workout summary suitable for 森屿 (GroveDay) exercise note.
   * Example: "杠铃卧推 4组、哑铃飞鸟 3组、跑步机慢跑 20分钟 · 共 7 组 · 约消耗 342 kcal"
   */
  function buildGroveDayNoteSummary(dayLog) {
    if (!dayLog || !Array.isArray(dayLog.items) || dayLog.items.length === 0) {
      return '';
    }

    const items = dayLog.items;
    const maxDisplay = 5;
    const shown = items.length > maxDisplay ? items.slice(0, maxDisplay - 1) : items;

    const itemTexts = shown.map((it) => {
      const name = String((it && it.name) || '训练').trim();
      if (it && it.loadType === 'cardio' && Number(it.durationMin) > 0) {
        return `${name} ${Math.round(Number(it.durationMin))}分钟`;
      }
      const sets = Math.max(1, Math.round(Number(it && it.sets) || 1));
      return `${name} ${sets}组`;
    });

    let itemsSummary = itemTexts.join('、');
    if (items.length > maxDisplay) {
      itemsSummary += ` 等${items.length}项`;
    }

    const parts = [itemsSummary];
    const totalSets = Math.round(Number(dayLog.totalSets) || 0);
    const totalKcal = Math.round(Number(dayLog.totalKcal) || 0);

    if (totalSets > 0) {
      parts.push(`共 ${totalSets} 组`);
    }
    if (totalKcal > 0) {
      parts.push(`约消耗 ${totalKcal} kcal`);
    }

    return parts.join(' · ');
  }

  GroveFit.CalorieEngine = {
    CARDIO_INTENSITY_MOD,
    STRENGTH_INTENSITY_MOD,
    calculateItem,
    aggregateDayTotals,
    recalculateDay,
    buildGroveDayNoteSummary
  };
})();
