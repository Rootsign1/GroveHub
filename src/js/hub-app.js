/* ========================================================
   森间 · GroveHub — Unified 3-in-1 App Shell Controller
   Manages keep-alive iframes, adaptive navigation, Today Overview,
   Unified Cloud Sync Center, immersive mode, and root SW registration
   ======================================================== */
(function () {
  'use strict';

  const Hub = window.GroveHub;
  if (!Hub) {
    console.error('[GroveHub] hub-bus.js must be loaded before hub-app.js');
    return;
  }

  const APP_ORDER = Hub.APP_ORDER || ['groveday', 'grovefit', 'groveread'];

  const SUBTAG_LABELS = {
    cardio: '有氧 · 苍松',
    strength: '无氧 · 橡树',
    mixed: '混合 · 红枫'
  };

  const SPECIES_LABELS = {
    pine: '苍松',
    oak: '橡树',
    maple: '红枫',
    ginkgo: '银杏',
    bamboo: '翠竹',
    cherry: '山樱',
    willow: '垂柳',
    cedar: '雪松',
    sprout: '嫩芽'
  };

  const SYNC_STATUS_TEXT = {
    disconnected: '未连接',
    idle: '已连接',
    syncing: '同步中…',
    synced: '已同步',
    offline: '离线',
    error: '同步异常'
  };

  const dom = {};
  const mountedFrames = Object.create(null);
  const loadedFrames = Object.create(null);
  const reloadingFrames = Object.create(null);
  const reloadTimers = Object.create(null);

  let toastTimer = null;
  let pulseTimer = null;
  let disconnectArmTimer = null;
  let disconnectArmed = false;
  let isSyncActionBusy = false;
  let idlePreloadScheduled = false;

  // Helpers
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

  function formatFullChineseDate(dateStr) {
    let d;
    if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const parts = dateStr.split('-').map(Number);
      d = new Date(parts[0], parts[1] - 1, parts[2]);
    } else {
      d = new Date();
    }
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 · ${weekdays[d.getDay()]}`;
  }

  function formatRelativeSyncTime(isoStr) {
    if (!isoStr) return '';
    const time = Date.parse(isoStr);
    if (Number.isNaN(time)) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
    if (diffSec < 45) return '刚刚同步';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前同步`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前同步`;
    const d = new Date(time);
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${m}-${day} ${hh}:${mm} 同步`;
  }

  // Toast Notification
  function showToast(message, variant) {
    if (!dom.toast || !message) return;
    dom.toast.textContent = message;
    dom.toast.className = 'hub-toast';
    if (variant) {
      dom.toast.classList.add(`toast-${variant}`);
    }
    // Force reflow for re-triggering animation cleanly
    void dom.toast.offsetWidth;
    dom.toast.classList.add('is-visible');

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (!dom.toast) return;
      dom.toast.classList.remove('is-visible');
      setTimeout(() => {
        if (dom.toast && !dom.toast.classList.contains('is-visible')) {
          dom.toast.classList.add('hidden');
        }
      }, 260);
    }, 3200);
  }

  function pulseGroveDayBadge() {
    const dots = document.querySelectorAll('[data-pulse-for="groveday"]');
    dots.forEach((dot) => dot.classList.add('is-pulsing'));
    clearTimeout(pulseTimer);
    pulseTimer = setTimeout(() => {
      dots.forEach((dot) => dot.classList.remove('is-pulsing'));
    }, 4500);
  }

  // Iframe Mounting & Keep-Alive Management
  function markFrameLoaded(appId) {
    loadedFrames[appId] = true;
    const loader = document.querySelector(`[data-loader-for="${appId}"]`);
    if (loader) {
      loader.classList.add('is-loaded');
    }
  }

  function mountFrame(appId, options) {
    const iframe = dom.frames[appId];
    if (!iframe) return;

    const forceReload = Boolean(options && options.forceReload);
    const targetSrc = iframe.getAttribute('data-src')
      || (Hub.APP_META && Hub.APP_META[appId] ? Hub.APP_META[appId].src : '');
    if (!targetSrc) return;

    const curSrc = iframe.getAttribute('src');
    if (!forceReload && (reloadingFrames[appId] || (curSrc && curSrc !== 'about:blank'))) {
      mountedFrames[appId] = true;
      return;
    }

    mountedFrames[appId] = true;

    if (forceReload && (reloadingFrames[appId] || (curSrc && curSrc !== 'about:blank'))) {
      if (reloadTimers[appId]) {
        clearTimeout(reloadTimers[appId]);
        reloadTimers[appId] = null;
      }
      reloadingFrames[appId] = true;
      loadedFrames[appId] = false;
      const loader = document.querySelector(`[data-loader-for="${appId}"]`);
      if (loader) {
        loader.classList.remove('is-loaded');
      }
      iframe.removeAttribute('src');
      try {
        iframe.src = 'about:blank';
      } catch (e) {}
      reloadTimers[appId] = setTimeout(() => {
        reloadingFrames[appId] = false;
        reloadTimers[appId] = null;
        if (dom.frames[appId] === iframe) {
          iframe.setAttribute('src', targetSrc);
        }
      }, 20);
      return;
    }

    iframe.setAttribute('src', targetSrc);
  }

  function scheduleIdlePreload() {
    if (idlePreloadScheduled) return;
    idlePreloadScheduled = true;

    const runIdle = typeof window.requestIdleCallback === 'function'
      ? (cb, timeout) => window.requestIdleCallback(cb, { timeout })
      : (cb, timeout) => setTimeout(cb, Math.min(timeout || 600, 600));

    runIdle(() => {
      Hub.mountAppFrame('grovefit');
      setTimeout(() => {
        runIdle(() => {
          Hub.mountAppFrame('groveread');
        }, 1200);
      }, 320);
    }, 900);
  }

  function applyActiveTabUI(appId) {
    // Switch visible keep-alive iframe slot
    APP_ORDER.forEach((id) => {
      const slot = dom.slots[id];
      if (slot) {
        const isActive = id === appId;
        slot.classList.toggle('active', isActive);
        slot.setAttribute('aria-hidden', isActive ? 'false' : 'true');
      }
    });

    // Update both desktop segmented tabs & mobile bottom tabs
    dom.tabButtons.forEach((btn) => {
      const isMatch = btn.getAttribute('data-hub-tab') === appId;
      btn.classList.toggle('active', isMatch);
      btn.setAttribute('aria-selected', isMatch ? 'true' : 'false');
    });

    // Clear groveDay pulse dot when user enters 森屿
    if (appId === 'groveday') {
      document.querySelectorAll('[data-pulse-for="groveday"]').forEach((dot) => {
        dot.classList.remove('is-pulsing');
      });
    }
  }

  // Modal Open / Close Helpers
  function openModalElement(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('hidden');
    document.body.classList.add('hub-modal-open');
  }

  function closeModalElement(modalEl) {
    if (!modalEl) return;
    modalEl.classList.add('hidden');
    const anyVisible = [dom.overviewModal, dom.syncModal].some(
      (el) => el && !el.classList.contains('hidden')
    );
    if (!anyVisible) {
      document.body.classList.remove('hub-modal-open');
    }
  }

  function closeAllModals() {
    closeModalElement(dom.overviewModal);
    closeModalElement(dom.syncModal);
    resetDisconnectArm();
  }

  // ================================
  // Today Overview Modal Rendering
  // ================================
  function renderOverview(overview) {
    if (!overview) return;

    if (dom.overviewDate) {
      dom.overviewDate.textContent = formatFullChineseDate(overview.date);
    }

    // 1. 森屿 Card
    const gd = overview.groveday;
    if (gd) {
      const planted = Number(gd.plantedCount) || 0;
      const totalHabits = Number(gd.totalActiveHabits) || 0;
      if (dom.ovGdPlanted) dom.ovGdPlanted.textContent = String(planted);
      if (dom.ovGdStatus) {
        dom.ovGdStatus.textContent = totalHabits > 0
          ? `已完成 ${planted} / ${totalHabits} 项活跃习惯`
          : (planted > 0 ? `今日已种 ${planted} 棵树` : '暂无活跃习惯');
      }
      if (dom.ovGdHabits) {
        const entries = Array.isArray(gd.entries) ? gd.entries : [];
        if (entries.length > 0) {
          dom.ovGdHabits.innerHTML = entries.map((entry) => {
            const name = escapeHtml(entry.habitName || entry.habitId || '习惯');
            const valPart = entry.value != null && entry.value !== ''
              ? ` ${escapeHtml(entry.value)}${escapeHtml(entry.unit || '')}`
              : '';
            const spName = entry.species && SPECIES_LABELS[entry.species]
              ? SPECIES_LABELS[entry.species]
              : '';
            const statusClass = (entry.status === 'completed' || entry.status === 'tree')
              ? 'chip-tree'
              : (entry.status === 'sprout' ? 'chip-sprout' : 'chip-neutral');
            const detail = spName ? `${valPart} · ${spName}` : valPart;
            return `<span class="hub-habit-chip ${statusClass}">${name}${detail}</span>`;
          }).join('');
        } else {
          dom.ovGdHabits.innerHTML = '<span class="hub-empty-chip">今日林地尚待耕耘，种下第一棵树吧</span>';
        }
      }
    } else {
      if (dom.ovGdPlanted) dom.ovGdPlanted.textContent = '0';
      if (dom.ovGdStatus) {
        dom.ovGdStatus.textContent = overview.ready && overview.ready.groveday ? '今日待记录' : '正在读取森屿…';
      }
      if (dom.ovGdHabits) {
        dom.ovGdHabits.innerHTML = '<span class="hub-empty-chip">进入森屿记录今日习惯</span>';
      }
    }

    // 2. 燃林 Card
    const gf = overview.grovefit;
    if (gf) {
      const kcal = Math.round(Number(gf.totalKcal) || 0);
      const sets = Math.round(Number(gf.totalSets) || 0);
      const mins = Math.round(Number(gf.estimatedMinutes) || 0);
      const syncedMins = Math.round(Number(gf.groveSyncedMinutes) || 0);
      const itemCount = Number(gf.itemCount) || 0;
      const subTagText = gf.inferredSubTag && SUBTAG_LABELS[gf.inferredSubTag] && (sets > 0 || itemCount > 0)
        ? ` · ${SUBTAG_LABELS[gf.inferredSubTag]}`
        : '';

      if (dom.ovGfKcal) dom.ovGfKcal.textContent = String(kcal);
      if (dom.ovGfSub) {
        dom.ovGfSub.textContent = `今日 ${sets} 组 · 估算 ${mins} 分钟${subTagText}`;
      }
      if (dom.ovGfSyncBadge) {
        if (syncedMins > 0) {
          dom.ovGfSyncBadge.textContent = `已同步森屿 (${syncedMins}分)`;
          dom.ovGfSyncBadge.className = 'hub-sync-chip chip-synced';
        } else if (sets > 0 || itemCount > 0 || kcal > 0) {
          dom.ovGfSyncBadge.textContent = '待同步森屿';
          dom.ovGfSyncBadge.className = 'hub-sync-chip chip-pending';
        } else {
          dom.ovGfSyncBadge.textContent = '今日未记录';
          dom.ovGfSyncBadge.className = 'hub-sync-chip chip-muted';
        }
      }
    } else {
      if (dom.ovGfKcal) dom.ovGfKcal.textContent = '0';
      if (dom.ovGfSub) {
        dom.ovGfSub.textContent = overview.ready && overview.ready.grovefit
          ? '今日 0 组 · 估算 0 分钟'
          : '正在读取燃林数据…';
      }
      if (dom.ovGfSyncBadge) {
        dom.ovGfSyncBadge.textContent = '未同步森屿';
        dom.ovGfSyncBadge.className = 'hub-sync-chip chip-muted';
      }
    }

    // 3. 栖页 Card
    const gr = overview.groveread;
    if (gr) {
      const readMins = Math.round(Number(gr.readingMinutes) || Math.floor((Number(gr.readingSeconds) || 0) / 60));
      const goalMins = Math.round(Number(gr.dailyGoalMinutes) || 20);
      const bookCount = Math.round(Number(gr.bookCount) || 0);
      const syncedMins = Math.round(Number(gr.groveSyncedMinutes) || 0);
      const todayBooks = Array.isArray(gr.todayBooks)
        ? gr.todayBooks
            .map((b) => (typeof b === 'string' ? b : (b && b.title ? String(b.title) : '')))
            .filter(Boolean)
        : [];

      if (dom.ovGrMinutes) dom.ovGrMinutes.textContent = String(readMins);
      if (dom.ovGrGoal) dom.ovGrGoal.textContent = `/ ${goalMins} 分钟`;
      if (dom.ovGrSub) {
        const extraBook = todayBooks.length > 0
          ? ` · 在读《${todayBooks[0]}》${todayBooks.length > 1 ? `等 ${todayBooks.length} 本` : ''}`
          : '';
        dom.ovGrSub.textContent = `书架 ${bookCount} 本书${extraBook}`;
      }
      if (dom.ovGrSyncBadge) {
        if (syncedMins > 0) {
          dom.ovGrSyncBadge.textContent = `已同步森屿 (${syncedMins}分)`;
          dom.ovGrSyncBadge.className = 'hub-sync-chip chip-synced';
        } else if (readMins >= goalMins) {
          dom.ovGrSyncBadge.textContent = '已达标 · 可同步森屿';
          dom.ovGrSyncBadge.className = 'hub-sync-chip chip-ready';
        } else if (readMins > 0) {
          dom.ovGrSyncBadge.textContent = '未同步森屿';
          dom.ovGrSyncBadge.className = 'hub-sync-chip chip-pending';
        } else {
          dom.ovGrSyncBadge.textContent = '未同步森屿';
          dom.ovGrSyncBadge.className = 'hub-sync-chip chip-muted';
        }
      }
    } else {
      if (dom.ovGrMinutes) dom.ovGrMinutes.textContent = '0';
      if (dom.ovGrGoal) dom.ovGrGoal.textContent = '/ 20 分钟';
      if (dom.ovGrSub) {
        dom.ovGrSub.textContent = overview.ready && overview.ready.groveread
          ? '书架 0 本书'
          : '正在读取栖页数据…';
      }
      if (dom.ovGrSyncBadge) {
        dom.ovGrSyncBadge.textContent = '未同步森屿';
        dom.ovGrSyncBadge.className = 'hub-sync-chip chip-muted';
      }
    }
  }

  function handleOpenOverviewModal() {
    renderOverview(Hub.getTodayOverview());
    openModalElement(dom.overviewModal);

    // Ensure all 3 modules are loaded & freshly queried
    Hub.refreshAllSummaries({ loadUnmounted: true })
      .then((overview) => {
        if (dom.overviewModal && !dom.overviewModal.classList.contains('hidden')) {
          renderOverview(overview);
        }
      })
      .catch(() => {});
  }

  // ================================
  // Unified Cloud Sync Center Modal
  // ================================
  function showSyncFeedback(message, type) {
    if (!dom.syncFeedback) return;
    if (!message) {
      dom.syncFeedback.textContent = '';
      dom.syncFeedback.className = 'hub-sync-feedback hidden';
      return;
    }
    dom.syncFeedback.textContent = message;
    dom.syncFeedback.className = `hub-sync-feedback feedback-${type || 'info'}`;
  }

  function resetDisconnectArm() {
    clearTimeout(disconnectArmTimer);
    disconnectArmTimer = null;
    disconnectArmed = false;
    if (dom.btnDisconnect) {
      dom.btnDisconnect.textContent = '断开全部云同步';
      dom.btnDisconnect.classList.remove('is-armed');
    }
  }

  function setSyncButtonsDisabled(disabled) {
    isSyncActionBusy = disabled;
    if (dom.btnSaveSync) dom.btnSaveSync.disabled = disabled;
    if (dom.btnSyncOnly) dom.btnSyncOnly.disabled = disabled;
    if (dom.btnDisconnect) dom.btnDisconnect.disabled = disabled;
  }

  function renderSyncStatuses(states) {
    const map = states || Hub.getModuleSyncStates();
    const shared = Hub.getSharedSyncConfig();
    const hasToken = Boolean(shared && shared.token);

    // Update top bar aggregate dot
    if (dom.syncDot) {
      const list = APP_ORDER.map((id) => map[id] ? map[id].status : 'disconnected');
      let aggregate = 'disconnected';
      if (list.includes('syncing')) {
        aggregate = 'syncing';
      } else if (list.includes('error')) {
        aggregate = 'error';
      } else if (list.includes('offline')) {
        aggregate = 'offline';
      } else if (hasToken && list.some((s) => s === 'synced')) {
        aggregate = 'synced';
      } else if (hasToken) {
        aggregate = 'idle';
      }
      dom.syncDot.className = `hub-status-dot status-${aggregate}`;
    }

    // Update per-module status badges inside Sync Modal
    APP_ORDER.forEach((appId) => {
      const info = map[appId] || { status: 'disconnected', lastError: '', lastSyncedAt: '' };
      const badge = dom.syncBadges[appId];
      const metaEl = dom.syncMetas[appId];
      const meta = Hub.APP_META[appId];

      if (badge) {
        const st = info.status || 'disconnected';
        badge.textContent = SYNC_STATUS_TEXT[st] || '未连接';
        badge.className = `hub-state-pill state-${st}`;
      }
      if (metaEl) {
        if (info.status === 'error' && info.lastError) {
          metaEl.textContent = info.lastError;
          metaEl.classList.add('is-error');
        } else if (info.status === 'syncing') {
          metaEl.textContent = '正在合并云端私有 Gist…';
          metaEl.classList.remove('is-error');
        } else if (info.lastSyncedAt) {
          const userPart = info.username ? `@${info.username} · ` : '';
          metaEl.textContent = `${userPart}${formatRelativeSyncTime(info.lastSyncedAt)}`;
          metaEl.classList.remove('is-error');
        } else {
          metaEl.textContent = meta ? meta.gistFilename : '';
          metaEl.classList.remove('is-error');
        }
      }
    });

    if (dom.btnSyncOnly && !isSyncActionBusy) {
      dom.btnSyncOnly.disabled = !hasToken;
    }
    if (dom.btnDisconnect && !isSyncActionBusy) {
      dom.btnDisconnect.classList.toggle('hidden', !hasToken);
    }
  }

  function handleOpenSyncModal() {
    resetDisconnectArm();
    showSyncFeedback('', 'info');

    const cfg = Hub.getSharedSyncConfig();
    if (dom.syncTokenInput) {
      dom.syncTokenInput.value = cfg.token || '';
      dom.syncTokenInput.type = 'password';
    }
    if (dom.syncPassInput) {
      dom.syncPassInput.value = cfg.passphrase || '';
      dom.syncPassInput.type = 'password';
    }
    document.querySelectorAll('[data-hub-eye]').forEach((btn) => {
      btn.textContent = '显示';
    });

    renderSyncStatuses(Hub.getModuleSyncStates());
    openModalElement(dom.syncModal);
  }

  function summarizeSyncAllResults(results) {
    let okCount = 0;
    const failedNames = [];
    APP_ORDER.forEach((appId) => {
      const r = results && results[appId];
      if (r && r.ok) {
        okCount += 1;
      } else {
        failedNames.push(Hub.APP_META[appId].name);
      }
    });

    if (okCount === APP_ORDER.length) {
      return {
        type: 'success',
        message: '森屿、燃林、栖页 3 个模块已全部同步完成！'
      };
    }
    if (okCount > 0) {
      return {
        type: 'warn',
        message: `已完成 ${okCount}/${APP_ORDER.length} 个模块同步；${failedNames.join('、')} 暂未完成，请查看上方状态提示。`
      };
    }
    return {
      type: 'error',
      message: '同步未成功，请核对 GitHub Token（需 gist 权限）、加密暗号或网络连接后重试。'
    };
  }

  async function handleSaveAndSyncAll() {
    if (isSyncActionBusy) return;
    resetDisconnectArm();

    const token = dom.syncTokenInput ? dom.syncTokenInput.value.trim() : '';
    const passphrase = dom.syncPassInput ? dom.syncPassInput.value.trim() : '';

    if (!token) {
      showSyncFeedback('请先输入具有 gist 权限的 GitHub Personal Access Token。', 'error');
      if (dom.syncTokenInput) dom.syncTokenInput.focus();
      return;
    }

    setSyncButtonsDisabled(true);
    showSyncFeedback('正在保存密钥并依次同步森屿、燃林、栖页…', 'info');

    try {
      Hub.saveSharedSyncConfig({ token, passphrase });
      const results = await Hub.syncAllModules();
      const summary = summarizeSyncAllResults(results);
      showSyncFeedback(summary.message, summary.type);
      if (summary.type === 'success') {
        showToast('三模块私有 Gist 已全部同步完成', 'success');
      }
    } catch (err) {
      showSyncFeedback((err && err.message) || '同步过程发生异常，请稍后重试。', 'error');
    } finally {
      setSyncButtonsDisabled(false);
      renderSyncStatuses(Hub.getModuleSyncStates());
    }
  }

  async function handleSyncOnly() {
    if (isSyncActionBusy) return;
    resetDisconnectArm();

    const saved = Hub.getSharedSyncConfig();
    if (!saved.token) {
      showSyncFeedback('尚未保存同步密钥，请先填写 Token 后点击「保存并一键同步全部模块」。', 'warn');
      return;
    }

    setSyncButtonsDisabled(true);
    showSyncFeedback('正在同步森屿、燃林、栖页的私有 Gist…', 'info');

    try {
      const results = await Hub.syncAllModules();
      const summary = summarizeSyncAllResults(results);
      showSyncFeedback(summary.message, summary.type);
      if (summary.type === 'success') {
        showToast('三模块云同步完成', 'success');
      }
    } catch (err) {
      showSyncFeedback((err && err.message) || '同步失败，请稍后重试。', 'error');
    } finally {
      setSyncButtonsDisabled(false);
      renderSyncStatuses(Hub.getModuleSyncStates());
    }
  }

  function handleDisconnectClick() {
    if (isSyncActionBusy) return;

    if (!disconnectArmed) {
      disconnectArmed = true;
      if (dom.btnDisconnect) {
        dom.btnDisconnect.textContent = '确认断开全部？';
        dom.btnDisconnect.classList.add('is-armed');
      }
      showSyncFeedback('仅清除本机浏览器保存的同步密钥，云端私有 Gist 与本机数据均不受影响。再次点击确认断开。', 'warn');
      clearTimeout(disconnectArmTimer);
      disconnectArmTimer = setTimeout(() => {
        resetDisconnectArm();
      }, 4500);
      return;
    }

    resetDisconnectArm();
    Hub.disconnectAllSync();
    if (dom.syncTokenInput) dom.syncTokenInput.value = '';
    if (dom.syncPassInput) dom.syncPassInput.value = '';
    renderSyncStatuses(Hub.getModuleSyncStates());
    showSyncFeedback('已断开森屿、燃林、栖页的云同步连接，本机离线数据已完整保留。', 'info');
    showToast('已断开全部云同步连接', 'info');
  }

  async function handleOpenGroveReadRepoSync() {
    closeModalElement(dom.syncModal);
    Hub.switchTab('groveread');

    try {
      const api = await Hub.ensureAppReady('groveread', 10000);
      if (api && typeof api.openPrivateRepoSync === 'function') {
        api.openPrivateRepoSync();
        return;
      }
      if (api && typeof api.openRepoSyncModal === 'function') {
        api.openRepoSyncModal();
        return;
      }

      // Same-origin graceful fallback: open 栖页's sync modal directly on the Private Repo tab
      const frame = dom.frames.groveread;
      const doc = frame && frame.contentDocument;
      if (doc) {
        const syncBtn = doc.getElementById('btn-sync-pill');
        if (syncBtn) syncBtn.click();
        setTimeout(() => {
          const repoTab = doc.querySelector('.modal-tab[data-sync-tab="repo"]');
          if (repoTab) repoTab.click();
        }, 60);
      }
    } catch (err) {
      showToast('已切换到栖页，请点击顶部「云同步 → 私有电子书库」进行配置', 'info');
    }
  }

  // Root Service Worker Registration (with HTTP cache bypass + seamless one-shot update refresh)
  function registerRootServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const protocol = window.location && window.location.protocol;
    if (protocol !== 'https:' && protocol !== 'http:') return;

    const hadController = Boolean(navigator.serviceWorker.controller);
    const RELOAD_GUARD_KEY = 'grovehub_sw_reloaded_v6';
    let lastUpdateCheck = 0;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) return;
      try {
        if (sessionStorage.getItem(RELOAD_GUARD_KEY) === '1') return;
        sessionStorage.setItem(RELOAD_GUARD_KEY, '1');
      } catch (_) {}
      showToast('已更新至最新版 v6，正在自动刷新…', 'info');
      setTimeout(() => {
        window.location.reload();
      }, 450);
    });

    const doRegister = () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          lastUpdateCheck = Date.now();
          if (typeof reg.update === 'function') {
            reg.update().catch(() => {});
          }
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState !== 'visible') return;
            const now = Date.now();
            if (now - lastUpdateCheck < 60000) return;
            lastUpdateCheck = now;
            if (typeof reg.update === 'function') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch((err) => {
          console.warn('[GroveHub] Root Service Worker registration skipped:', err);
        });
    };

    if (document.readyState === 'complete') {
      doRegister();
    } else {
      window.addEventListener('load', doRegister, { once: true });
    }
  }

  // DOM Binding & Event Wiring
  function cacheDom() {
    dom.topbar = $('hub-topbar');
    dom.stage = $('hub-stage');
    dom.navMobile = $('hub-nav-mobile');
    dom.tabButtons = Array.from(document.querySelectorAll('[data-hub-tab]'));

    dom.frames = {
      groveday: $('frame-groveday'),
      grovefit: $('frame-grovefit'),
      groveread: $('frame-groveread')
    };

    dom.slots = {
      groveday: document.querySelector('[data-frame-slot="groveday"]'),
      grovefit: document.querySelector('[data-frame-slot="grovefit"]'),
      groveread: document.querySelector('[data-frame-slot="groveread"]')
    };

    dom.btnOverview = $('btn-hub-overview');
    dom.btnSync = $('btn-hub-sync');
    dom.syncDot = $('hub-sync-dot');

    // Overview modal
    dom.overviewModal = $('hub-overview-modal');
    dom.overviewDate = $('hub-overview-date');
    dom.ovGdPlanted = $('ov-gd-planted');
    dom.ovGdStatus = $('ov-gd-status');
    dom.ovGdHabits = $('ov-gd-habits');
    dom.ovGfKcal = $('ov-gf-kcal');
    dom.ovGfSub = $('ov-gf-sub');
    dom.ovGfSyncBadge = $('ov-gf-sync-badge');
    dom.ovGrMinutes = $('ov-gr-minutes');
    dom.ovGrGoal = $('ov-gr-goal');
    dom.ovGrSub = $('ov-gr-sub');
    dom.ovGrSyncBadge = $('ov-gr-sync-badge');

    // Sync Center modal
    dom.syncModal = $('hub-sync-modal');
    dom.syncTokenInput = $('hub-sync-token');
    dom.syncPassInput = $('hub-sync-passphrase');
    dom.syncFeedback = $('hub-sync-feedback');
    dom.btnSaveSync = $('btn-hub-save-sync');
    dom.btnSyncOnly = $('btn-hub-sync-only');
    dom.btnDisconnect = $('btn-hub-disconnect');
    dom.btnOpenRepoSync = $('btn-hub-open-repo-sync');

    dom.syncBadges = {
      groveday: $('sync-badge-groveday'),
      grovefit: $('sync-badge-grovefit'),
      groveread: $('sync-badge-groveread')
    };
    dom.syncMetas = {
      groveday: $('sync-meta-groveday'),
      grovefit: $('sync-meta-grovefit'),
      groveread: $('sync-meta-groveread')
    };

    dom.toast = $('hub-toast');
  }

  function bindEvents() {
    // Wire Hub bus frame mounter
    Hub.setFrameMounter(mountFrame);

    // Track iframe load events to dismiss loaders & kick off idle preload
    APP_ORDER.forEach((appId) => {
      const iframe = dom.frames[appId];
      if (!iframe) return;
      if (iframe.getAttribute('src')) {
        mountedFrames[appId] = true;
      }
      iframe.addEventListener('load', () => {
        const curSrc = iframe.getAttribute('src');
        if (!curSrc || curSrc === 'about:blank') return;
        markFrameLoaded(appId);
        if (appId === 'groveday') {
          scheduleIdlePreload();
        }
      });
    });

    // Fallback idle preload timer in case groveday was already loaded before listener attached
    setTimeout(scheduleIdlePreload, 1200);

    // Tab clicks (desktop segmented nav & mobile bottom nav)
    dom.tabButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-hub-tab');
        if (target) {
          Hub.switchTab(target);
        }
      });
    });

    // Top bar modal buttons
    if (dom.btnOverview) {
      dom.btnOverview.addEventListener('click', handleOpenOverviewModal);
    }
    if (dom.btnSync) {
      dom.btnSync.addEventListener('click', handleOpenSyncModal);
    }

    // Overview quick jump CTAs
    document.querySelectorAll('[data-hub-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-hub-jump');
        closeModalElement(dom.overviewModal);
        if (target) Hub.switchTab(target);
      });
    });

    // Modal close buttons & backdrop click
    document.querySelectorAll('[data-hub-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modalId = btn.getAttribute('data-hub-close');
        if (modalId) {
          closeModalElement($(modalId));
          if (modalId === 'hub-sync-modal') resetDisconnectArm();
        }
      });
    });

    [dom.overviewModal, dom.syncModal].forEach((backdrop) => {
      if (!backdrop) return;
      backdrop.addEventListener('click', (e) => {
        if (!(e.target instanceof Node)) return;
        if (e.target === backdrop) {
          closeModalElement(backdrop);
          if (backdrop === dom.syncModal) resetDisconnectArm();
        }
      });
    });

    // Password eye toggles
    document.querySelectorAll('[data-hub-eye]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inputId = btn.getAttribute('data-hub-eye');
        const input = inputId ? $(inputId) : null;
        if (!input) return;
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        btn.textContent = showing ? '显示' : '隐藏';
      });
    });

    // Sync Center buttons
    if (dom.btnSaveSync) {
      dom.btnSaveSync.addEventListener('click', handleSaveAndSyncAll);
    }
    if (dom.btnSyncOnly) {
      dom.btnSyncOnly.addEventListener('click', handleSyncOnly);
    }
    if (dom.btnDisconnect) {
      dom.btnDisconnect.addEventListener('click', handleDisconnectClick);
    }
    if (dom.btnOpenRepoSync) {
      dom.btnOpenRepoSync.addEventListener('click', handleOpenGroveReadRepoSync);
    }

    // Escape key closes open Hub modals
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const anyOpen = [dom.overviewModal, dom.syncModal].some(
          (el) => el && !el.classList.contains('hidden')
        );
        if (anyOpen) {
          closeAllModals();
        }
      }
    });

    // Subscribe to Hub Bus events
    Hub.on('hub:tab-change', (detail) => {
      if (detail && detail.appId) {
        applyActiveTabUI(detail.appId);
      }
    });

    Hub.on('hub:app-ready', (detail) => {
      if (detail && detail.appId) {
        markFrameLoaded(detail.appId);
      }
    });

    Hub.on('hub:summary', (detail) => {
      if (dom.overviewModal && !dom.overviewModal.classList.contains('hidden')) {
        renderOverview((detail && detail.overview) || Hub.getTodayOverview());
      }
    });

    Hub.on('hub:sync-status', (states) => {
      renderSyncStatuses(states);
    });

    Hub.on('hub:open-sync-modal', handleOpenSyncModal);
    Hub.on('hub:open-overview-modal', handleOpenOverviewModal);

    Hub.on('hub:planted', (detail) => {
      pulseGroveDayBadge();
      const habitId = detail && detail.payload ? detail.payload.habitId : '';
      let msg = '已在森屿种下今日新树';
      if (habitId === 'exercise') {
        msg = '健身记录已种入森屿林地';
      } else if (habitId === 'reading') {
        msg = '阅读时光已种入森屿林地';
      }
      showToast(msg, 'success');
    });
  }

  function init() {
    cacheDom();
    bindEvents();

    // Cold load ALWAYS defaults cleanly to 森屿 (groveday)
    applyActiveTabUI('groveday');
    Hub.mountAppFrame('groveday');

    // Sync initial visual indicators from already-loaded state
    APP_ORDER.forEach((appId) => {
      if (Hub.getApp(appId)) {
        markFrameLoaded(appId);
      }
    });
    renderSyncStatuses(Hub.getModuleSyncStates());
    registerRootServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
