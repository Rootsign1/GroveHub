(function () {
  const GroveFit = (window.GroveFit = window.GroveFit || {});

  function _models() {
    return GroveFit.Models;
  }

  function _isActiveLog(log) {
    if (!log || !log.date) return false;
    if (Array.isArray(log.items) && log.items.length > 0) return true;
    return (Number(log.totalKcal) || 0) > 0 || (Number(log.totalSets) || 0) > 0;
  }

  function _buildLogMap(allLogs) {
    const map = new Map();
    if (!Array.isArray(allLogs)) return map;
    for (let i = 0; i < allLogs.length; i++) {
      const log = allLogs[i];
      if (_isActiveLog(log)) {
        map.set(String(log.date), log);
      }
    }
    return map;
  }

  /**
   * Returns Monday date string ('YYYY-MM-DD') of the ISO week containing dateStr.
   */
  function _getWeekMonday(dateStr) {
    const Models = _models();
    const d = Models.parseDateStr(dateStr);
    const weekdayOffset = (d.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    return Models.shiftDate(dateStr, -weekdayOffset);
  }

  function _computeHeatLevel(kcal, hasWorkout) {
    if (!hasWorkout) return 0;
    if (kcal < 150) return 1;
    if (kcal < 300) return 2;
    if (kcal < 480) return 3;
    return 4;
  }

  /**
   * Computes high-level workout summary metrics.
   */
  function computeSummary(allLogs, todayDate) {
    const Models = _models();
    const today = todayDate || Models.todayStr();
    const yesterday = Models.shiftDate(today, -1);
    const currentMonthKey = Models.getMonthKey(today);
    const logMap = _buildLogMap(allLogs);

    let totalWorkoutDays = 0;
    let monthKcal = 0;
    let monthSets = 0;
    let monthWorkouts = 0;
    let totalKcal = 0;
    let totalSets = 0;

    const activeWeekMondays = new Set();

    logMap.forEach((log, date) => {
      const kcal = Math.max(0, Math.round(Number(log.totalKcal) || 0));
      const sets = Math.max(0, Math.round(Number(log.totalSets) || 0));

      totalWorkoutDays += 1;
      totalKcal += kcal;
      totalSets += sets;

      if (Models.getMonthKey(date) === currentMonthKey) {
        monthKcal += kcal;
        monthSets += sets;
        monthWorkouts += 1;
      }

      activeWeekMondays.add(_getWeekMonday(date));
    });

    // Gentle consecutive active days streak (active through today, or through yesterday)
    let currentStreakDays = 0;
    let dayCursor = logMap.has(today)
      ? today
      : (logMap.has(yesterday) ? yesterday : null);
    while (dayCursor && logMap.has(dayCursor)) {
      currentStreakDays += 1;
      dayCursor = Models.shiftDate(dayCursor, -1);
    }

    // Gentle consecutive active weeks streak (current week, or previous week if this week not started yet)
    let activeStreakWeeks = 0;
    const thisMonday = _getWeekMonday(today);
    const prevMonday = Models.shiftDate(thisMonday, -7);
    let weekCursor = activeWeekMondays.has(thisMonday)
      ? thisMonday
      : (activeWeekMondays.has(prevMonday) ? prevMonday : null);
    while (weekCursor && activeWeekMondays.has(weekCursor)) {
      activeStreakWeeks += 1;
      weekCursor = Models.shiftDate(weekCursor, -7);
    }

    const avgKcalPerWorkout = totalWorkoutDays > 0
      ? Math.round(totalKcal / totalWorkoutDays)
      : 0;

    return {
      totalWorkoutDays,
      monthKcal,
      monthSets,
      monthWorkouts,
      totalKcal,
      totalSets,
      activeStreakWeeks,
      currentStreakDays,
      avgKcalPerWorkout
    };
  }

  /**
   * Computes interactive month calendar heatmap cells:
   * Array<{ date, day, kcal, sets, workouts, estimatedMinutes, level (0..4), subTag }>
   */
  function computeMonthHeatmap(allLogs, monthKey) {
    const Models = _models();
    const key = monthKey || Models.getMonthKey(Models.todayStr());
    const parts = String(key).split('-').map(Number);
    const year = parts[0] || new Date().getFullYear();
    const month = parts[1] || (new Date().getMonth() + 1);
    const daysInMonth = new Date(year, month, 0, 12, 0, 0, 0).getDate();
    const logMap = _buildLogMap(allLogs);

    const cells = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${year}-${Models.pad2(month)}-${Models.pad2(day)}`;
      const log = logMap.get(date) || null;
      const kcal = log ? Math.max(0, Math.round(Number(log.totalKcal) || 0)) : 0;
      const sets = log ? Math.max(0, Math.round(Number(log.totalSets) || 0)) : 0;
      const workouts = log && Array.isArray(log.items) ? log.items.length : (log ? 1 : 0);
      const estimatedMinutes = log
        ? Math.max(0, Math.round(Number(log.customDurationMin || log.estimatedMinutes) || 0))
        : 0;
      const hasWorkout = Boolean(log);
      const subTag = hasWorkout
        ? (log.inferredSubTag || Models.inferGroveDaySubTag(log.items))
        : null;

      cells.push({
        date,
        day,
        kcal,
        sets,
        workouts,
        estimatedMinutes,
        level: _computeHeatLevel(kcal, hasWorkout),
        subTag
      });
    }

    return cells;
  }

  /**
   * Computes daily calorie & volume trend for the past N days ending at endDate.
   * Array<{ date, label, kcal, sets, estimatedMinutes, subTag }>
   */
  function computeDailyTrend(allLogs, days, endDate) {
    const Models = _models();
    const count = Math.max(1, Math.round(Number(days) || 14));
    const end = endDate || Models.todayStr();
    const logMap = _buildLogMap(allLogs);
    const result = [];

    for (let i = count - 1; i >= 0; i--) {
      const date = Models.shiftDate(end, -i);
      const d = Models.parseDateStr(date);
      const log = logMap.get(date) || null;
      const kcal = log ? Math.max(0, Math.round(Number(log.totalKcal) || 0)) : 0;
      const sets = log ? Math.max(0, Math.round(Number(log.totalSets) || 0)) : 0;
      const estimatedMinutes = log
        ? Math.max(0, Math.round(Number(log.customDurationMin || log.estimatedMinutes) || 0))
        : 0;
      const subTag = log
        ? (log.inferredSubTag || Models.inferGroveDaySubTag(log.items))
        : null;

      result.push({
        date,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        kcal,
        sets,
        estimatedMinutes,
        subTag
      });
    }

    return result;
  }

  /**
   * Computes muscle group / activity distribution across the past rangeDays ending at endDate.
   * Sorted descending by kcal (then sets).
   * Array<{ muscleGroup, name, color, softBg, sets, kcal, durationMin, itemCount, percent }>
   */
  function computeMuscleDistribution(allLogs, rangeDays, endDate) {
    const Models = _models();
    const count = Math.max(1, Math.round(Number(rangeDays) || 30));
    const end = endDate || Models.todayStr();
    const start = Models.shiftDate(end, -(count - 1));
    const groupsMeta = Models.MUSCLE_GROUPS;
    const buckets = new Map();

    let totalKcal = 0;
    let totalItems = 0;

    if (Array.isArray(allLogs)) {
      for (let i = 0; i < allLogs.length; i++) {
        const log = allLogs[i];
        if (!_isActiveLog(log)) continue;
        const d = String(log.date);
        if (d < start || d > end) continue;

        const items = Array.isArray(log.items) ? log.items : [];
        for (let j = 0; j < items.length; j++) {
          const it = items[j];
          if (!it) continue;
          const mg = groupsMeta[it.muscleGroup]
            ? it.muscleGroup
            : (it.exerciseType === 'cardio' ? 'cardio' : 'core');
          let bucket = buckets.get(mg);
          if (!bucket) {
            const meta = groupsMeta[mg] || { id: mg, name: mg, color: '#4e805b', softBg: '#e9f3e2' };
            bucket = {
              muscleGroup: mg,
              name: meta.name,
              color: meta.color,
              softBg: meta.softBg,
              sets: 0,
              kcal: 0,
              durationMin: 0,
              itemCount: 0,
              percent: 0
            };
            buckets.set(mg, bucket);
          }

          const kcal = Math.max(0, Math.round(Number(it.kcal) || 0));
          const isContinuousCardio = it.loadType === 'cardio' && Number(it.durationMin) > 0;
          const sets = isContinuousCardio ? 0 : Math.max(1, Math.round(Number(it.sets) || 1));
          const mins = Math.max(0, Math.round(Number(it.estimatedMinutes) || 0));

          bucket.kcal += kcal;
          bucket.sets += sets;
          bucket.durationMin += mins;
          bucket.itemCount += 1;

          totalKcal += kcal;
          totalItems += 1;
        }
      }
    }

    const list = Array.from(buckets.values());
    list.sort((a, b) => {
      if (b.kcal !== a.kcal) return b.kcal - a.kcal;
      if (b.sets !== a.sets) return b.sets - a.sets;
      return b.itemCount - a.itemCount;
    });

    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (totalKcal > 0) {
        b.percent = Math.max(1, Math.round((b.kcal / totalKcal) * 100));
      } else if (totalItems > 0) {
        b.percent = Math.max(1, Math.round((b.itemCount / totalItems) * 100));
      } else {
        b.percent = 0;
      }
    }

    return list;
  }

  GroveFit.Stats = {
    computeSummary,
    computeMonthHeatmap,
    computeDailyTrend,
    computeMuscleDistribution
  };
})();
