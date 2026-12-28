/**
 * GroveRead (栖页) — Freehand Page Drawing Engine & Floating Forest Pen Dock
 * Exposes window.GroveRead.ReaderDraw
 *
 * Features:
 *   - Single viewport-sized HiDPI canvas (DPR capped at 2 for iOS Safari)
 *   - Smooth quadratic-bezier Pen, translucent Highlighter (light-theme multiply
 *     & offscreen stroke compositing), whole-stroke Eraser
 *   - 6 forest color presets (adaptive dark/light Ink) + custom color picker
 *   - Ramer-Douglas-Peucker stroke compression before IndexedDB / Gist persistence
 *   - Dual-layer reflow-safe anchoring (pixel-exact fast path + caret/block reflow)
 *   - Unified Pointer Events with Apple Pencil palm rejection & 2-finger page/scroll
 *   - Per-book Undo / Redo stack (depth 50) synced with GroveRead.Storage
 *   - Collapsible Floating Forest Pen Dock & Hidden-Sketches restore pill
 */
(function (global) {
  'use strict';

  var GroveRead = (global.GroveRead = global.GroveRead || {});

  /* ---------- Fallback Constants (aligned with GroveRead.Models) ---------- */
  var FALLBACK_COLOR_ORDER = ['ink', 'cinnabar', 'pine', 'ginkgo', 'indigo', 'plum'];

  var FALLBACK_COLORS = {
    ink:      { id: 'ink',      name: '森墨',   light: '#2c3e32', dark: '#e8e0d2', adaptive: true },
    cinnabar: { id: 'cinnabar', name: '朱砂红', light: '#c64b3c', dark: '#e47263' },
    pine:     { id: 'pine',     name: '林绿',   light: '#3f7a52', dark: '#72b887' },
    ginkgo:   { id: 'ginkgo',   name: '银杏金', light: '#d99b26', dark: '#ecc056' },
    indigo:   { id: 'indigo',   name: '青黛蓝', light: '#3b78a8', dark: '#72add9' },
    plum:     { id: 'plum',     name: '梅绯紫', light: '#9a5684', dark: '#cc88b7' }
  };

  var FALLBACK_DRAW_DEFAULTS = {
    tool: 'pen',
    color: 'ink',
    customColor: '#c64b3c',
    penWidth: 2.8,
    highlighterWidth: 18,
    highlighterAlpha: 0.34,
    showSketches: true
  };

  var TOOL_WIDTH_CONFIG = {
    pen: {
      min: 1,
      max: 12,
      step: 0.2,
      presets: [
        { label: '细', value: 1.8, dot: 4 },
        { label: '中', value: 3.2, dot: 6 },
        { label: '粗', value: 6.0, dot: 9 }
      ]
    },
    highlighter: {
      min: 8,
      max: 36,
      step: 1,
      presets: [
        { label: '细', value: 12, dot: 5 },
        { label: '中', value: 18, dot: 7 },
        { label: '粗', value: 28, dot: 10 }
      ]
    }
  };

  var BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, figure, table, img';
  var MAX_UNDO_DEPTH = 50;
  var RDP_EPSILON = 1.2;
  var CLEAR_CONFIRM_MS = 3000;
  var PULSE_DURATION_MS = 1500;

  /* ---------- Model Accessors & Utilities ---------- */
  function getModels() {
    return GroveRead.Models || {};
  }

  function getColorOrder() {
    var m = getModels();
    return Array.isArray(m.DRAW_COLOR_ORDER) && m.DRAW_COLOR_ORDER.length
      ? m.DRAW_COLOR_ORDER
      : FALLBACK_COLOR_ORDER;
  }

  function getColorsMap() {
    var m = getModels();
    return m.DRAW_COLORS || FALLBACK_COLORS;
  }

  function getDrawDefaults() {
    var m = getModels();
    return Object.assign({}, FALLBACK_DRAW_DEFAULTS, m.DRAW_DEFAULTS || {});
  }

  function makeId(prefix) {
    var m = getModels();
    if (typeof m.uuid === 'function') {
      return m.uuid(prefix || 'sk');
    }
    return (prefix || 'sk') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function clamp(num, min, max) {
    return Math.max(min, Math.min(max, num));
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round3(n) {
    return Math.round(n * 1000) / 1000;
  }

  function round4(n) {
    return Math.round(n * 10000) / 10000;
  }

  function clearBrowserSelection() {
    if (global.getSelection) {
      try {
        var s = global.getSelection();
        if (s && s.rangeCount > 0) {
          s.removeAllRanges();
        }
      } catch (_) {}
    }
  }

  function isDarkTheme(themeId) {
    return themeId === 'dusk' || themeId === 'night';
  }

  function isValidHex(str) {
    return typeof str === 'string' && /^#[0-9a-fA-F]{6}$/.test(str.trim());
  }

  function resolveStrokeColor(colorKeyOrHex, themeId) {
    var map = getColorsMap();
    var dark = isDarkTheme(themeId);
    if (colorKeyOrHex && map[colorKeyOrHex]) {
      return dark ? map[colorKeyOrHex].dark : map[colorKeyOrHex].light;
    }
    if (typeof colorKeyOrHex === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(colorKeyOrHex.trim())) {
      return colorKeyOrHex.trim();
    }
    var ink = map.ink || FALLBACK_COLORS.ink;
    return dark ? ink.dark : ink.light;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatWidthBadge(tool, width) {
    var n = Number(width) || 0;
    if (tool === 'highlighter') {
      return Math.round(n) + 'px';
    }
    return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + 'px';
  }

  /* ---------- Internal State ---------- */
  var state = {
    mounted: false,
    bookId: '',
    sketches: [],

    drawMode: false,
    dockCollapsed: false,
    showSketches: true,

    tool: 'pen',          // 'pen' | 'highlighter' | 'eraser'
    color: 'ink',         // preset key in DRAW_COLORS or 'custom'
    customColor: '#c64b3c',
    penWidth: 2.8,
    highlighterWidth: 18,
    highlighterAlpha: 0.34,
    theme: 'paper',

    // Undo / Redo stacks per open book session
    undoStack: [],
    redoStack: [],

    // Active drawing / erasing gesture state
    activePointerId: null,
    activeStrokePoints: null,   // flat client coords [x0, y0, x1, y1, ...]
    activeStrokeStartTime: 0,
    activePenPointerId: null,
    lastPenTimestamp: 0,
    erasedInGesture: [],
    eraserCursor: null,         // { x, y, r } in canvas CSS coords
    lastEraserCanvasPt: null,

    // Multi-touch tracking & 2-finger gesture
    activePointers: new Map(),
    twoFinger: {
      active: false,
      startMidX: 0,
      startMidY: 0,
      lastMidX: 0,
      lastMidY: 0,
      totalDx: 0,
      totalDy: 0,
      handled: false
    },

    // Rendered stroke cache for fast eraser hit-testing
    renderedStrokes: [],

    // Pulse highlight state for jumpToSketch
    pulse: null,                // { sketchId, startTime, duration }

    // Clear inline confirmation state
    clearConfirmPending: false,
    clearConfirmTimer: null,

    // Scheduling & observers
    rafId: 0,
    postTransitionTimer: null,
    pulseRetryTimer: null,
    widthPersistTimer: null,
    resizeObserver: null,

    // Offscreen reusable canvas for clean highlighter strokes
    hlCanvas: null,
    hlCtx: null,

    // Mounted references & callbacks
    rootEl: null,
    stageEl: null,
    viewportEl: null,
    contentEl: null,
    callbacks: {}
  };

  var dom = {
    canvas: null,
    ctx2d: null,
    hiddenPill: null,
    dock: null,
    dockBody: null,
    expandBtn: null,
    toolPenBtn: null,
    toolHlBtn: null,
    toolEraserBtn: null,
    undoBtn: null,
    redoBtn: null,
    clearBtn: null,
    clearBtnLabel: null,
    visBtn: null,
    prevBtn: null,
    nextBtn: null,
    collapseBtn: null,
    doneBtn: null,
    styleRow: null,
    colorsWrap: null,
    customWrap: null,
    customCore: null,
    customInput: null,
    presetGroup: null,
    widthSlider: null,
    widthVal: null
  };

  var bound = {
    contentTransitionEnd: null,
    docPointerDown: null,
    winResize: null,
    rootSelectGuard: null,
    rootContextGuard: null
  };

  /* ---------- Callback Bridges ---------- */
  function getContext() {
    if (state.callbacks && typeof state.callbacks.getContext === 'function') {
      try {
        return state.callbacks.getContext() || {};
      } catch (e) {
        return {};
      }
    }
    return {};
  }

  function pingActivity() {
    if (state.callbacks && typeof state.callbacks.onActivity === 'function') {
      try {
        state.callbacks.onActivity();
      } catch (e) {}
    }
  }

  function notifyToast(msg, type) {
    if (state.callbacks && typeof state.callbacks.onToast === 'function') {
      try {
        state.callbacks.onToast(msg, type || 'info');
      } catch (e) {}
    }
  }

  function patchSettings(patch) {
    if (state.callbacks && typeof state.callbacks.onSettingsPatch === 'function') {
      try {
        state.callbacks.onSettingsPatch(patch);
      } catch (e) {}
    }
  }

  function notifySketchesChanged() {
    if (state.callbacks && typeof state.callbacks.onSketchesChanged === 'function') {
      try {
        state.callbacks.onSketchesChanged(state.bookId, state.sketches.slice());
      } catch (e) {}
    }
  }

  /* ---------- Storage Helpers (Resilient Fallbacks) ---------- */
  function storageSaveSketch(sketch) {
    var st = GroveRead.Storage;
    if (st && typeof st.saveSketch === 'function') {
      return Promise.resolve(st.saveSketch(sketch)).catch(function () {});
    }
    return Promise.resolve();
  }

  function storageSaveSketchesBatch(sketches) {
    if (!Array.isArray(sketches) || !sketches.length) return Promise.resolve();
    var st = GroveRead.Storage;
    if (st && typeof st.saveSketchesBatch === 'function') {
      return Promise.resolve(st.saveSketchesBatch(sketches)).catch(function () {});
    }
    if (st && typeof st.saveSketch === 'function') {
      return Promise.all(sketches.map(function (sk) {
        return Promise.resolve(st.saveSketch(sk)).catch(function () {});
      }));
    }
    return Promise.resolve();
  }

  function storageDeleteSketch(id) {
    if (!id) return Promise.resolve();
    var st = GroveRead.Storage;
    if (st && typeof st.deleteSketch === 'function') {
      return Promise.resolve(st.deleteSketch(id)).catch(function () {});
    }
    return Promise.resolve();
  }

  function storageDeleteSketchesBatch(ids) {
    if (!Array.isArray(ids) || !ids.length) return Promise.resolve();
    var st = GroveRead.Storage;
    if (st && typeof st.deleteSketchesBatch === 'function') {
      return Promise.resolve(st.deleteSketchesBatch(ids)).catch(function () {});
    }
    if (st && typeof st.deleteSketch === 'function') {
      return Promise.all(ids.map(function (id) {
        return Promise.resolve(st.deleteSketch(id)).catch(function () {});
      }));
    }
    return Promise.resolve();
  }

  function storageClearChapterSketches(bookId, chapterIndex) {
    var st = GroveRead.Storage;
    if (st && typeof st.clearChapterSketches === 'function') {
      return Promise.resolve(st.clearChapterSketches(bookId, chapterIndex)).catch(function () {});
    }
    var ids = state.sketches
      .filter(function (sk) { return sk && sk.chapterIndex === chapterIndex; })
      .map(function (sk) { return sk.id; });
    return storageDeleteSketchesBatch(ids);
  }

  function storageClearBookSketches(bookId) {
    var st = GroveRead.Storage;
    if (st && typeof st.clearBookSketches === 'function') {
      return Promise.resolve(st.clearBookSketches(bookId)).catch(function () {});
    }
    var ids = state.sketches.map(function (sk) { return sk && sk.id; }).filter(Boolean);
    return storageDeleteSketchesBatch(ids);
  }

  /* ---------- SVG Icons ---------- */
  var ICONS = {
    pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19l7-7 3 3-7 7-3-3z"></path><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path><path d="M2 2l7.586 7.586"></path><circle cx="11" cy="11" r="2"></circle></svg>',
    highlighter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l-6 6v3h9l3-3"></path><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"></path></svg>',
    eraser: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20H7L3 16c-.6-.6-.6-1.5 0-2.1l10-10c.6-.6 1.5-.6 2.1 0l6 6c.6.6.6 1.5 0 2.1L13.4 20"></path><path d="M9.5 7.5l7 7"></path></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>',
    redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 14 20 9 15 4"></polyline><path d="M4 20v-7a4 4 0 0 1 4-4h12"></path></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"></path><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>',
    collapse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>'
  };

  /* ---------- DOM Creation & Mounting ---------- */
  function teardownInjectedDom() {
    if (dom.canvas && dom.canvas.parentNode) dom.canvas.parentNode.removeChild(dom.canvas);
    if (dom.hiddenPill && dom.hiddenPill.parentNode) dom.hiddenPill.parentNode.removeChild(dom.hiddenPill);
    if (dom.dock && dom.dock.parentNode) dom.dock.parentNode.removeChild(dom.dock);

    if (state.contentEl && bound.contentTransitionEnd) {
      state.contentEl.removeEventListener('transitionend', bound.contentTransitionEnd);
    }
    if (state.rootEl && bound.rootSelectGuard) {
      state.rootEl.removeEventListener('selectstart', bound.rootSelectGuard, true);
    }
    if (state.rootEl && bound.rootContextGuard) {
      state.rootEl.removeEventListener('contextmenu', bound.rootContextGuard, true);
    }
    if (bound.docPointerDown) {
      document.removeEventListener('pointerdown', bound.docPointerDown, true);
    }
    if (bound.winResize) {
      global.removeEventListener('resize', bound.winResize);
      global.removeEventListener('orientationchange', bound.winResize);
    }
    if (state.resizeObserver) {
      try { state.resizeObserver.disconnect(); } catch (e) {}
      state.resizeObserver = null;
    }

    bound.contentTransitionEnd = null;
    bound.rootSelectGuard = null;
    bound.rootContextGuard = null;
    bound.docPointerDown = null;
    bound.winResize = null;
  }

  function buildDockInnerHtml() {
    var order = getColorOrder();
    var colorsMap = getColorsMap();
    var swatchesHtml = order.map(function (key) {
      var def = colorsMap[key] || FALLBACK_COLORS[key];
      var fill = resolveStrokeColor(key, state.theme);
      return (
        '<button type="button" class="reader-draw-swatch" data-draw-color="' + escapeHtml(key) + '" ' +
          'aria-label="' + escapeHtml(def.name) + '" title="' + escapeHtml(def.name) + '">' +
          '<span class="reader-draw-swatch-fill" style="background:' + escapeHtml(fill) + ';"></span>' +
        '</button>'
      );
    }).join('');

    return (
      '<button type="button" class="reader-draw-expand-pill" id="r-draw-expand-btn" aria-label="展开涂画笔盒">' +
        ICONS.pen +
        '<span>展开笔盒</span>' +
      '</button>' +
      '<div class="reader-draw-dock-body" id="r-draw-dock-body">' +
        '<div class="reader-draw-row-tools">' +
          '<div class="reader-draw-group" role="group" aria-label="画笔工具">' +
            '<button type="button" class="reader-draw-btn" id="r-draw-tool-pen" data-draw-tool="pen" aria-label="钢笔" title="钢笔">' +
              ICONS.pen + '<span class="reader-draw-btn-label">钢笔</span>' +
            '</button>' +
            '<button type="button" class="reader-draw-btn" id="r-draw-tool-hl" data-draw-tool="highlighter" aria-label="荧光笔" title="荧光笔">' +
              ICONS.highlighter + '<span class="reader-draw-btn-label">荧光</span>' +
            '</button>' +
            '<button type="button" class="reader-draw-btn" id="r-draw-tool-eraser" data-draw-tool="eraser" aria-label="橡皮擦" title="整笔橡皮擦">' +
              ICONS.eraser + '<span class="reader-draw-btn-label">橡皮</span>' +
            '</button>' +
          '</div>' +
          '<span class="reader-draw-divider" aria-hidden="true"></span>' +
          '<div class="reader-draw-group" role="group" aria-label="历史与清理">' +
            '<button type="button" class="reader-draw-btn icon-only" id="r-draw-undo-btn" aria-label="撤销" title="撤销 (Ctrl/Cmd+Z)">' + ICONS.undo + '</button>' +
            '<button type="button" class="reader-draw-btn icon-only" id="r-draw-redo-btn" aria-label="重做" title="重做 (Ctrl/Cmd+Shift+Z)">' + ICONS.redo + '</button>' +
            '<button type="button" class="reader-draw-btn" id="r-draw-clear-btn" aria-label="清空当前页涂画" title="清空当前页涂画">' +
              ICONS.trash + '<span class="reader-draw-btn-label" id="r-draw-clear-label">清空本页</span>' +
            '</button>' +
            '<button type="button" class="reader-draw-btn icon-only" id="r-draw-vis-btn" aria-label="显示或隐藏涂画" title="显示 / 隐藏涂画">' + ICONS.eye + '</button>' +
          '</div>' +
          '<span class="reader-draw-divider" aria-hidden="true"></span>' +
          '<div class="reader-draw-group" role="group" aria-label="翻页与完成">' +
            '<button type="button" class="reader-draw-btn nav-arrow" id="r-draw-prev-btn" aria-label="上一页" title="上一页">‹</button>' +
            '<button type="button" class="reader-draw-btn nav-arrow" id="r-draw-next-btn" aria-label="下一页" title="下一页">›</button>' +
            '<button type="button" class="reader-draw-btn icon-only" id="r-draw-collapse-btn" aria-label="收起笔盒" title="收起笔盒以便底部书写">' + ICONS.collapse + '</button>' +
            '<button type="button" class="reader-draw-done-btn" id="r-draw-done-btn" aria-label="完成涂画">完成</button>' +
          '</div>' +
        '</div>' +
        '<div class="reader-draw-row-style" id="r-draw-row-style">' +
          '<div class="reader-draw-colors" id="r-draw-colors">' +
            swatchesHtml +
            '<label class="reader-draw-custom-wrap" id="r-draw-custom-color-wrap" title="自定义颜色">' +
              '<span class="reader-draw-custom-core" id="r-draw-custom-core" style="background:' + escapeHtml(state.customColor) + ';"></span>' +
              '<input type="color" class="reader-draw-color-input" id="r-draw-custom-color" value="' + escapeHtml(state.customColor) + '" aria-label="自定义画笔颜色" />' +
            '</label>' +
          '</div>' +
          '<div class="reader-draw-widths">' +
            '<div class="reader-draw-preset-group" id="r-draw-preset-group"></div>' +
            '<input type="range" class="reader-draw-width-slider" id="r-draw-width-slider" min="1" max="12" step="0.2" value="2.8" aria-label="画笔粗细" />' +
            '<span class="reader-draw-width-val" id="r-draw-width-val">2.8px</span>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function mount(opts) {
    opts = opts || {};
    if (!opts.rootEl || !opts.stageEl || !opts.viewportEl || !opts.contentEl) {
      throw new Error('ReaderDraw.mount requires rootEl, stageEl, viewportEl, contentEl');
    }

    if (state.mounted) {
      teardownInjectedDom();
    }

    state.rootEl = opts.rootEl;
    state.stageEl = opts.stageEl;
    state.viewportEl = opts.viewportEl;
    state.contentEl = opts.contentEl;
    state.callbacks = opts.callbacks || {};

    // 1. Canvas overlay
    var canvas = document.createElement('canvas');
    canvas.id = 'r-draw-canvas';
    canvas.className = 'reader-draw-canvas';
    canvas.setAttribute('aria-label', '书页涂画画布');
    state.rootEl.appendChild(canvas);

    // 2. Hidden sketches restore pill
    var hiddenPill = document.createElement('button');
    hiddenPill.type = 'button';
    hiddenPill.id = 'r-draw-hidden-pill';
    hiddenPill.className = 'reader-draw-hidden-pill';
    hiddenPill.setAttribute('aria-label', '显示当前章节手绘涂画');
    state.rootEl.appendChild(hiddenPill);

    // 3. Floating Forest Pen Dock
    var dock = document.createElement('section');
    dock.id = 'r-draw-dock';
    dock.className = 'reader-draw-dock';
    dock.setAttribute('role', 'toolbar');
    dock.setAttribute('aria-label', '书页涂画工具栏');
    dock.innerHTML = buildDockInnerHtml();
    state.rootEl.appendChild(dock);

    // Cache DOM refs
    dom.canvas = canvas;
    dom.ctx2d = canvas.getContext('2d');
    dom.hiddenPill = hiddenPill;
    dom.dock = dock;
    dom.dockBody = dock.querySelector('#r-draw-dock-body');
    dom.expandBtn = dock.querySelector('#r-draw-expand-btn');
    dom.toolPenBtn = dock.querySelector('#r-draw-tool-pen');
    dom.toolHlBtn = dock.querySelector('#r-draw-tool-hl');
    dom.toolEraserBtn = dock.querySelector('#r-draw-tool-eraser');
    dom.undoBtn = dock.querySelector('#r-draw-undo-btn');
    dom.redoBtn = dock.querySelector('#r-draw-redo-btn');
    dom.clearBtn = dock.querySelector('#r-draw-clear-btn');
    dom.clearBtnLabel = dock.querySelector('#r-draw-clear-label');
    dom.visBtn = dock.querySelector('#r-draw-vis-btn');
    dom.prevBtn = dock.querySelector('#r-draw-prev-btn');
    dom.nextBtn = dock.querySelector('#r-draw-next-btn');
    dom.collapseBtn = dock.querySelector('#r-draw-collapse-btn');
    dom.doneBtn = dock.querySelector('#r-draw-done-btn');
    dom.styleRow = dock.querySelector('#r-draw-row-style');
    dom.colorsWrap = dock.querySelector('#r-draw-colors');
    dom.customWrap = dock.querySelector('#r-draw-custom-color-wrap');
    dom.customCore = dock.querySelector('#r-draw-custom-core');
    dom.customInput = dock.querySelector('#r-draw-custom-color');
    dom.presetGroup = dock.querySelector('#r-draw-preset-group');
    dom.widthSlider = dock.querySelector('#r-draw-width-slider');
    dom.widthVal = dock.querySelector('#r-draw-width-val');

    wireEvents();
    state.mounted = true;

    syncDockUI();
    updateHiddenPill();
  }

  function wireEvents() {
    // Prevent clicks inside dock/pill from bubbling to reader stage
    function stopBubble(e) {
      e.stopPropagation();
    }
    dom.dock.addEventListener('pointerdown', stopBubble);
    dom.dock.addEventListener('click', stopBubble);
    dom.hiddenPill.addEventListener('pointerdown', stopBubble);
    dom.hiddenPill.addEventListener('click', function (e) {
      e.stopPropagation();
      pingActivity();
      setVisible(true);
    });

    // Canvas Unified Pointer Events
    dom.canvas.addEventListener('pointerdown', handleCanvasPointerDown);
    dom.canvas.addEventListener('pointermove', handleCanvasPointerMove);
    dom.canvas.addEventListener('pointerup', handleCanvasPointerUp);
    dom.canvas.addEventListener('pointercancel', handleCanvasPointerCancel);
    dom.canvas.addEventListener('lostpointercapture', handleCanvasLostCapture);
    dom.canvas.addEventListener('pointerleave', function () {
      if (state.activePointerId === null && state.eraserCursor) {
        state.eraserCursor = null;
        scheduleRender();
      }
    });

    // iOS Safari anti-selection / anti-callout / anti-pinch guards (canvas ONLY, never dock)
    dom.canvas.addEventListener('touchstart', function (e) {
      if (!state.drawMode) return;
      e.preventDefault();
      clearBrowserSelection();
    }, { passive: false });
    dom.canvas.addEventListener('touchmove', function (e) {
      if (!state.drawMode) return;
      e.preventDefault();
      clearBrowserSelection();
    }, { passive: false });
    dom.canvas.addEventListener('selectstart', function (e) {
      if (!state.drawMode) return;
      e.preventDefault();
      clearBrowserSelection();
    });
    dom.canvas.addEventListener('contextmenu', function (e) {
      if (!state.drawMode) return;
      e.preventDefault();
      clearBrowserSelection();
    });
    dom.canvas.addEventListener('dragstart', function (e) {
      if (!state.drawMode) return;
      e.preventDefault();
    });
    dom.canvas.addEventListener('gesturestart', function (e) {
      if (!state.drawMode) return;
      e.preventDefault();
    }, { passive: false });
    dom.canvas.addEventListener('gesturechange', function (e) {
      if (!state.drawMode) return;
      e.preventDefault();
    }, { passive: false });

    // Capture-phase selection/callout guard on reader root while drawing
    bound.rootSelectGuard = function (e) {
      if (!state.drawMode) return;
      if (isTextEntryTarget(e.target)) return;
      e.preventDefault();
      clearBrowserSelection();
    };
    bound.rootContextGuard = function (e) {
      if (!state.drawMode) return;
      if (isTextEntryTarget(e.target)) return;
      e.preventDefault();
      clearBrowserSelection();
    };
    state.rootEl.addEventListener('selectstart', bound.rootSelectGuard, true);
    state.rootEl.addEventListener('contextmenu', bound.rootContextGuard, true);

    // Dock tool selection
    dom.dock.addEventListener('click', function (e) {
      var target = e.target instanceof Element ? e.target : null;
      if (!target) return;

      var toolBtn = target.closest('[data-draw-tool]');
      if (toolBtn) {
        pingActivity();
        resetClearConfirm();
        setTool(toolBtn.getAttribute('data-draw-tool'));
        return;
      }

      var swatchBtn = target.closest('[data-draw-color]');
      if (swatchBtn) {
        pingActivity();
        resetClearConfirm();
        setColor(swatchBtn.getAttribute('data-draw-color'));
        return;
      }

      var presetBtn = target.closest('[data-draw-width]');
      if (presetBtn) {
        pingActivity();
        resetClearConfirm();
        var w = parseFloat(presetBtn.getAttribute('data-draw-width'));
        if (!isNaN(w)) {
          setActiveToolWidth(w, true);
        }
        return;
      }

      if (state.clearConfirmPending && dom.clearBtn && !dom.clearBtn.contains(target)) {
        resetClearConfirm();
      }
    });

    // Custom color picker
    dom.customInput.addEventListener('input', function () {
      pingActivity();
      resetClearConfirm();
      var hex = dom.customInput.value;
      if (isValidHex(hex)) {
        state.customColor = hex;
        state.color = 'custom';
        syncDockUI();
      }
    });
    dom.customInput.addEventListener('change', function () {
      var hex = dom.customInput.value;
      if (isValidHex(hex)) {
        state.customColor = hex;
        state.color = 'custom';
        syncDockUI();
        patchSettings({ drawColor: 'custom', drawCustomColor: hex });
      }
    });

    // Width continuous slider
    dom.widthSlider.addEventListener('input', function () {
      pingActivity();
      resetClearConfirm();
      var val = parseFloat(dom.widthSlider.value);
      if (!isNaN(val)) {
        setActiveToolWidth(val, false);
      }
    });
    dom.widthSlider.addEventListener('change', function () {
      var val = parseFloat(dom.widthSlider.value);
      if (!isNaN(val)) {
        setActiveToolWidth(val, true);
      }
    });

    // History, clear, visibility, nav, collapse, done
    dom.undoBtn.addEventListener('click', function () {
      pingActivity();
      resetClearConfirm();
      undo();
    });

    dom.redoBtn.addEventListener('click', function () {
      pingActivity();
      resetClearConfirm();
      redo();
    });

    dom.clearBtn.addEventListener('click', function () {
      pingActivity();
      handleClearButtonClick();
    });

    dom.visBtn.addEventListener('click', function () {
      pingActivity();
      resetClearConfirm();
      setVisible(!state.showSketches);
    });

    dom.prevBtn.addEventListener('click', function () {
      pingActivity();
      resetClearConfirm();
      navigateQuick(-1);
    });

    dom.nextBtn.addEventListener('click', function () {
      pingActivity();
      resetClearConfirm();
      navigateQuick(1);
    });

    dom.collapseBtn.addEventListener('click', function () {
      pingActivity();
      resetClearConfirm();
      setDockCollapsed(true);
    });

    dom.expandBtn.addEventListener('click', function () {
      pingActivity();
      setDockCollapsed(false);
    });

    dom.doneBtn.addEventListener('click', function () {
      pingActivity();
      setDrawMode(false);
    });

    // Redraw cleanly once paginated transform transition settles
    bound.contentTransitionEnd = function (e) {
      if (e && e.propertyName && e.propertyName !== 'transform') return;
      if (!state.bookId) return;
      clearTimeout(state.postTransitionTimer);
      state.postTransitionTimer = null;
      scheduleRender();
    };
    state.contentEl.addEventListener('transitionend', bound.contentTransitionEnd);

    // Reset inline clear confirmation if user taps outside dock
    // (sibling buttons inside dock reset on click so pointerdown never shifts layout mid-tap)
    bound.docPointerDown = function (e) {
      if (!state.clearConfirmPending) return;
      if (!(e.target instanceof Node)) return;
      if (dom.dock && dom.dock.contains(e.target)) return;
      resetClearConfirm();
    };
    document.addEventListener('pointerdown', bound.docPointerDown, true);

    // Keep canvas HiDPI size synchronized with container dimensions
    bound.winResize = function () {
      if (state.bookId) {
        onLayoutUpdated();
      }
    };
    global.addEventListener('resize', bound.winResize);
    global.addEventListener('orientationchange', bound.winResize);

    if (typeof global.ResizeObserver === 'function') {
      state.resizeObserver = new global.ResizeObserver(function () {
        if (state.bookId) {
          scheduleRender();
        }
      });
      state.resizeObserver.observe(state.rootEl);
    }
  }

  /* ---------- Dock & Tool UI Sync ---------- */
  function setDockCollapsed(collapsed) {
    state.dockCollapsed = Boolean(collapsed);
    if (dom.dock) {
      dom.dock.classList.toggle('is-collapsed', state.dockCollapsed);
    }
    if (state.rootEl) {
      state.rootEl.classList.toggle('reader-draw-dock-collapsed', state.dockCollapsed);
    }
  }

  function setTool(tool) {
    if (tool !== 'pen' && tool !== 'highlighter' && tool !== 'eraser') return;
    state.tool = tool;
    state.eraserCursor = null;
    if (dom.canvas) {
      dom.canvas.classList.toggle('is-eraser', state.drawMode && tool === 'eraser');
    }
    if (tool === 'pen' || tool === 'highlighter') {
      patchSettings({ drawTool: tool });
    }
    syncDockUI();
    scheduleRender();
  }

  function setColor(colorKeyOrHex) {
    var map = getColorsMap();
    if (colorKeyOrHex === 'custom') {
      state.color = 'custom';
      patchSettings({ drawColor: 'custom', drawCustomColor: state.customColor });
    } else if (map[colorKeyOrHex]) {
      state.color = colorKeyOrHex;
      patchSettings({ drawColor: colorKeyOrHex });
    } else if (isValidHex(colorKeyOrHex)) {
      state.customColor = colorKeyOrHex;
      state.color = 'custom';
      patchSettings({ drawColor: 'custom', drawCustomColor: colorKeyOrHex });
    }
    syncDockUI();
  }

  function getActiveToolWidth() {
    return state.tool === 'highlighter' ? state.highlighterWidth : state.penWidth;
  }

  function setActiveToolWidth(width, persistNow) {
    var tool = state.tool === 'highlighter' ? 'highlighter' : 'pen';
    var cfg = TOOL_WIDTH_CONFIG[tool];
    var clamped = clamp(Number(width) || (tool === 'highlighter' ? 18 : 2.8), cfg.min, cfg.max);
    clamped = tool === 'highlighter' ? Math.round(clamped) : round1(clamped);

    if (tool === 'highlighter') {
      state.highlighterWidth = clamped;
    } else {
      state.penWidth = clamped;
    }

    syncWidthControlsUI();

    clearTimeout(state.widthPersistTimer);
    var patch = tool === 'highlighter' ? { drawHighlighterWidth: clamped } : { drawPenWidth: clamped };
    if (persistNow) {
      patchSettings(patch);
    } else {
      state.widthPersistTimer = setTimeout(function () {
        patchSettings(patch);
      }, 240);
    }
  }

  function syncWidthControlsUI() {
    if (!dom.presetGroup || !dom.widthSlider || !dom.widthVal) return;
    var activeTool = state.tool === 'highlighter' ? 'highlighter' : 'pen';
    var cfg = TOOL_WIDTH_CONFIG[activeTool];
    var currentW = activeTool === 'highlighter' ? state.highlighterWidth : state.penWidth;

    dom.widthSlider.min = String(cfg.min);
    dom.widthSlider.max = String(cfg.max);
    dom.widthSlider.step = String(cfg.step);
    dom.widthSlider.value = String(currentW);
    dom.widthVal.textContent = formatWidthBadge(activeTool, currentW);

    dom.presetGroup.innerHTML = cfg.presets.map(function (p) {
      var isMatch = Math.abs(currentW - p.value) <= (activeTool === 'highlighter' ? 1.5 : 0.35);
      return (
        '<button type="button" class="reader-draw-preset-btn' + (isMatch ? ' active' : '') + '" ' +
          'data-draw-width="' + p.value + '" aria-label="粗细' + p.label + '">' +
          '<span class="reader-draw-preset-dot" style="width:' + p.dot + 'px;height:' + p.dot + 'px;"></span>' +
          '<span>' + p.label + '</span>' +
        '</button>'
      );
    }).join('');
  }

  function syncColorSwatchesUI() {
    if (!dom.colorsWrap) return;
    var swatches = dom.colorsWrap.querySelectorAll('[data-draw-color]');
    Array.prototype.forEach.call(swatches, function (btn) {
      var key = btn.getAttribute('data-draw-color');
      btn.classList.toggle('active', state.color === key);
      var fill = btn.querySelector('.reader-draw-swatch-fill');
      if (fill) {
        fill.style.background = resolveStrokeColor(key, state.theme);
      }
    });
    if (dom.customWrap) {
      dom.customWrap.classList.toggle('active', state.color === 'custom');
    }
    if (dom.customCore) {
      dom.customCore.style.background = state.customColor;
    }
    if (dom.customInput && dom.customInput.value.toLowerCase() !== state.customColor.toLowerCase()) {
      dom.customInput.value = state.customColor;
    }
  }

  function getClearTargetSketches() {
    var ctx = getContext();
    var chIdx = Number(ctx.chapterIndex) || 0;
    var pageMode = (ctx.settings && ctx.settings.pageMode) || 'paginated';
    var chapterSketches = state.sketches.filter(function (sk) {
      return sk && sk.chapterIndex === chIdx;
    });

    if (pageMode === 'paginated') {
      // Target strokes currently visible on this page if rendered
      var pageIds = {};
      var pageSketches = [];
      for (var i = 0; i < state.renderedStrokes.length; i++) {
        var sk = state.renderedStrokes[i] && state.renderedStrokes[i].sketch;
        if (sk && !pageIds[sk.id]) {
          pageIds[sk.id] = true;
          pageSketches.push(sk);
        }
      }
      if (pageSketches.length > 0) {
        return { scope: 'page', label: '清空本页', sketches: pageSketches };
      }
      // Synchronous pre-rAF fallback: match exact-layout strokes on current page
      if (state.showSketches && state.viewportEl && state.contentEl && chapterSketches.length > 0) {
        var curMetrics = getCurrentLayoutMetrics(ctx);
        var exactPageSketches = chapterSketches.filter(function (sk) {
          return sk.layout && isExactLayoutMatch(sk.layout, curMetrics) && Number(sk.layout.pageIndex) === curMetrics.pageIndex;
        });
        if (exactPageSketches.length > 0) {
          return { scope: 'page', label: '清空本页', sketches: exactPageSketches };
        }
      }
      // If sketches are hidden or page is empty, fallback to chapter scope if chapter has sketches
      if (!state.showSketches && chapterSketches.length > 0) {
        return { scope: 'chapter', label: '清空本章', sketches: chapterSketches };
      }
      return { scope: 'page', label: '清空本页', sketches: [] };
    }

    return { scope: 'chapter', label: '清空本章', sketches: chapterSketches };
  }

  function syncDockUI() {
    if (!state.mounted || !dom.dock) return;

    dom.dock.classList.toggle('open', state.drawMode);
    dom.dock.classList.toggle('is-collapsed', state.dockCollapsed);

    if (dom.canvas) {
      dom.canvas.classList.toggle('is-drawing', state.drawMode);
      dom.canvas.classList.toggle('is-eraser', state.drawMode && state.tool === 'eraser');
    }
    if (state.rootEl) {
      state.rootEl.classList.toggle('reader-draw-active', state.drawMode);
      state.rootEl.classList.toggle('reader-draw-dock-collapsed', state.drawMode && state.dockCollapsed);
    }

    dom.toolPenBtn.classList.toggle('active', state.tool === 'pen');
    dom.toolHlBtn.classList.toggle('active', state.tool === 'highlighter');
    dom.toolEraserBtn.classList.toggle('active', state.tool === 'eraser');

    dom.undoBtn.disabled = state.undoStack.length === 0;
    dom.redoBtn.disabled = state.redoStack.length === 0;

    var clearTarget = getClearTargetSketches();
    dom.clearBtn.disabled = clearTarget.sketches.length === 0;
    dom.clearBtn.classList.toggle('confirming', state.clearConfirmPending);
    if (dom.clearBtnLabel) {
      if (state.clearConfirmPending) {
        dom.clearBtnLabel.innerHTML =
          '<span class="reader-draw-confirm-full">确认清空?</span>' +
          '<span class="reader-draw-confirm-short">确认?</span>';
      } else {
        dom.clearBtnLabel.textContent = clearTarget.label;
      }
    }
    dom.clearBtn.title = state.clearConfirmPending ? '再次点击确认清空' : clearTarget.label;

    dom.visBtn.innerHTML = state.showSketches ? ICONS.eye : ICONS.eyeOff;
    dom.visBtn.classList.toggle('is-hidden-state', !state.showSketches);
    dom.visBtn.title = state.showSketches ? '隐藏涂画（保留数据）' : '显示涂画';
    dom.visBtn.setAttribute('aria-label', state.showSketches ? '隐藏涂画' : '显示涂画');

    dom.styleRow.classList.toggle('hidden', state.tool === 'eraser');
    syncColorSwatchesUI();
    syncWidthControlsUI();
  }

  function updateHiddenPill() {
    if (!dom.hiddenPill) return;
    var ctx = getContext();
    if (!state.bookId || !ctx.open || state.showSketches) {
      dom.hiddenPill.classList.remove('visible');
      return;
    }
    var chIdx = Number(ctx.chapterIndex) || 0;
    var count = 0;
    for (var i = 0; i < state.sketches.length; i++) {
      if (state.sketches[i] && state.sketches[i].chapterIndex === chIdx) {
        count++;
      }
    }
    if (count > 0) {
      dom.hiddenPill.innerHTML = ICONS.eye + '<span>已隐藏 ' + count + ' 笔涂画 · 显示</span>';
      dom.hiddenPill.classList.add('visible');
    } else {
      dom.hiddenPill.classList.remove('visible');
    }
  }

  function resetClearConfirm() {
    clearTimeout(state.clearConfirmTimer);
    state.clearConfirmTimer = null;
    if (state.clearConfirmPending) {
      state.clearConfirmPending = false;
      syncDockUI();
    }
  }

  function handleClearButtonClick() {
    var target = getClearTargetSketches();
    if (!target.sketches.length) {
      resetClearConfirm();
      return;
    }
    if (!state.clearConfirmPending) {
      state.clearConfirmPending = true;
      syncDockUI();
      clearTimeout(state.clearConfirmTimer);
      state.clearConfirmTimer = setTimeout(function () {
        resetClearConfirm();
      }, CLEAR_CONFIRM_MS);
      return;
    }

    // Confirmed 2nd tap
    resetClearConfirm();
    var removed = target.sketches.slice();
    var removedIds = removed.map(function (sk) { return sk.id; });
    var removedSet = {};
    for (var i = 0; i < removedIds.length; i++) removedSet[removedIds[i]] = true;

    state.sketches = state.sketches.filter(function (sk) { return sk && !removedSet[sk.id]; });
    pushUndo({ type: 'erase', sketches: removed });
    scheduleRender();
    syncDockUI();
    updateHiddenPill();

    var p = target.scope === 'chapter'
      ? storageClearChapterSketches(state.bookId, Number(getContext().chapterIndex) || 0)
      : storageDeleteSketchesBatch(removedIds);

    p.then(function () {
      notifySketchesChanged();
      notifyToast('已清空 ' + removed.length + ' 笔涂画（可撤销）', 'info');
    });
  }

  function navigateQuick(delta) {
    var ctx = getContext();
    var pageMode = (ctx.settings && ctx.settings.pageMode) || 'paginated';
    if (pageMode === 'scroll') {
      var step = Math.round((state.stageEl ? state.stageEl.clientHeight : 500) * 0.72) * (delta > 0 ? 1 : -1);
      if (state.callbacks && typeof state.callbacks.onScrollBy === 'function') {
        state.callbacks.onScrollBy(step);
      }
      scheduleRender();
    } else if (state.callbacks && typeof state.callbacks.onNavigatePage === 'function') {
      state.callbacks.onNavigatePage(delta > 0 ? 1 : -1);
    }
  }

  /* ---------- Undo / Redo Stack ---------- */
  function pushUndo(action) {
    state.undoStack.push(action);
    if (state.undoStack.length > MAX_UNDO_DEPTH) {
      state.undoStack.shift();
    }
    state.redoStack = [];
    syncDockUI();
  }

  function undo() {
    if (!state.undoStack.length) return false;
    var action = state.undoStack.pop();
    state.redoStack.push(action);

    if (action.type === 'add') {
      var removeMap = {};
      var removeIds = [];
      for (var i = 0; i < action.sketches.length; i++) {
        removeMap[action.sketches[i].id] = true;
        removeIds.push(action.sketches[i].id);
      }
      state.sketches = state.sketches.filter(function (sk) { return sk && !removeMap[sk.id]; });
      scheduleRender();
      syncDockUI();
      updateHiddenPill();
      storageDeleteSketchesBatch(removeIds).then(notifySketchesChanged);
    } else if (action.type === 'erase') {
      var existing = {};
      for (var j = 0; j < state.sketches.length; j++) {
        if (state.sketches[j]) existing[state.sketches[j].id] = true;
      }
      for (var k = 0; k < action.sketches.length; k++) {
        var sk = action.sketches[k];
        if (sk && !existing[sk.id]) {
          state.sketches.push(sk);
          existing[sk.id] = true;
        }
      }
      scheduleRender();
      syncDockUI();
      updateHiddenPill();
      storageSaveSketchesBatch(action.sketches).then(notifySketchesChanged);
    }
    return true;
  }

  function redo() {
    if (!state.redoStack.length) return false;
    var action = state.redoStack.pop();
    state.undoStack.push(action);

    if (action.type === 'add') {
      var existing = {};
      for (var j = 0; j < state.sketches.length; j++) {
        if (state.sketches[j]) existing[state.sketches[j].id] = true;
      }
      for (var k = 0; k < action.sketches.length; k++) {
        var sk = action.sketches[k];
        if (sk && !existing[sk.id]) {
          state.sketches.push(sk);
          existing[sk.id] = true;
        }
      }
      scheduleRender();
      syncDockUI();
      updateHiddenPill();
      storageSaveSketchesBatch(action.sketches).then(notifySketchesChanged);
    } else if (action.type === 'erase') {
      var removeMap = {};
      var removeIds = [];
      for (var i = 0; i < action.sketches.length; i++) {
        removeMap[action.sketches[i].id] = true;
        removeIds.push(action.sketches[i].id);
      }
      state.sketches = state.sketches.filter(function (sk) { return sk && !removeMap[sk.id]; });
      scheduleRender();
      syncDockUI();
      updateHiddenPill();
      storageDeleteSketchesBatch(removeIds).then(notifySketchesChanged);
    }
    return true;
  }

  /* ---------- Geometry & Path Simplification (RDP) ---------- */
  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq <= 0.0001) {
      var ddx = px - x1;
      var ddy = py - y1;
      return ddx * ddx + ddy * ddy;
    }
    var t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = clamp(t, 0, 1);
    var projX = x1 + t * dx;
    var projY = y1 + t * dy;
    var ex = px - projX;
    var ey = py - projY;
    return ex * ex + ey * ey;
  }

  function segmentsIntersectOrClose(ax, ay, bx, by, cx, cy, dx, dy, maxDistSq) {
    // Check endpoints distance to opposite segment (accurate & fast for small steps)
    if (pointToSegmentDistSq(ax, ay, cx, cy, dx, dy) <= maxDistSq) return true;
    if (pointToSegmentDistSq(bx, by, cx, cy, dx, dy) <= maxDistSq) return true;
    if (pointToSegmentDistSq(cx, cy, ax, ay, bx, by) <= maxDistSq) return true;
    if (pointToSegmentDistSq(dx, dy, ax, ay, bx, by) <= maxDistSq) return true;

    // Proper segment intersection check
    var ccw = function (p1x, p1y, p2x, p2y, p3x, p3y) {
      return (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
    };
    return (ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy)) &&
           (ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy));
  }

  function rdpSimplifyFlat(flatPts, epsilon) {
    var count = Math.floor(flatPts.length / 2);
    if (count <= 2) return flatPts.slice();

    var epsSq = epsilon * epsilon;
    var keep = new Uint8Array(count);
    keep[0] = 1;
    keep[count - 1] = 1;

    var stack = [[0, count - 1]];
    while (stack.length) {
      var pair = stack.pop();
      var start = pair[0];
      var end = pair[1];
      if (end - start <= 1) continue;

      var x1 = flatPts[start * 2];
      var y1 = flatPts[start * 2 + 1];
      var x2 = flatPts[end * 2];
      var y2 = flatPts[end * 2 + 1];

      var maxDistSq = -1;
      var maxIdx = -1;
      for (var i = start + 1; i < end; i++) {
        var dSq = pointToSegmentDistSq(flatPts[i * 2], flatPts[i * 2 + 1], x1, y1, x2, y2);
        if (dSq > maxDistSq) {
          maxDistSq = dSq;
          maxIdx = i;
        }
      }

      if (maxDistSq > epsSq && maxIdx !== -1) {
        keep[maxIdx] = 1;
        stack.push([start, maxIdx]);
        stack.push([maxIdx, end]);
      }
    }

    var out = [];
    for (var j = 0; j < count; j++) {
      if (keep[j]) {
        out.push(flatPts[j * 2], flatPts[j * 2 + 1]);
      }
    }
    return out;
  }

  function simplifyStrokePoints(rawClientPts) {
    if (!rawClientPts || rawClientPts.length < 2) return [];
    if (rawClientPts.length === 2) {
      return [rawClientPts[0], rawClientPts[1], rawClientPts[0], rawClientPts[1]];
    }
    var simplified = rdpSimplifyFlat(rawClientPts, RDP_EPSILON);
    if (simplified.length > 600) {
      simplified = rdpSimplifyFlat(simplified, 2.2);
    }
    return simplified;
  }

  /* ---------- Dual-Layer Reflow-Safe Anchoring ---------- */
  function collectTextNodes(rootEl) {
    var nodes = [];
    var fullText = '';
    if (!rootEl) return { nodes: nodes, fullText: fullText };
    var walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    var node;
    while ((node = walker.nextNode())) {
      var val = node.nodeValue || '';
      if (!val.length) continue;
      var start = fullText.length;
      fullText += val;
      nodes.push({ node: node, start: start, end: fullText.length, length: val.length });
    }
    return { nodes: nodes, fullText: fullText };
  }

  function domPointToOffset(rootEl, container, offset) {
    try {
      var r = document.createRange();
      r.selectNodeContents(rootEl);
      r.setEnd(container, offset);
      return r.toString().length;
    } catch (e) {
      return -1;
    }
  }

  function getRangeRectForNodeOffset(node, offset) {
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;
    var len = (node.nodeValue || '').length;
    if (!len) return null;
    try {
      var r = document.createRange();
      var start = clamp(offset, 0, Math.max(0, len - 1));
      var end = Math.min(len, start + 1);
      r.setStart(node, start);
      r.setEnd(node, end);
      var rects = r.getClientRects();
      if (rects && rects.length) {
        for (var i = 0; i < rects.length; i++) {
          if (rects[i].width > 0 || rects[i].height > 0) return rects[i];
        }
        return rects[0];
      }
      var br = r.getBoundingClientRect();
      if (br && (br.width > 0 || br.height > 0)) return br;
    } catch (e) {}
    return null;
  }

  function _rawHitTestCaret(x, y) {
    if (!state.contentEl) return null;
    var node = null;
    var offset = 0;

    if (typeof document.caretRangeFromPoint === 'function') {
      var range = document.caretRangeFromPoint(x, y);
      if (range) {
        node = range.startContainer;
        offset = range.startOffset;
      }
    } else if (typeof document.caretPositionFromPoint === 'function') {
      var pos = document.caretPositionFromPoint(x, y);
      if (pos) {
        node = pos.offsetNode;
        offset = pos.offset;
      }
    }

    if (node && state.contentEl.contains(node)) {
      if (node.nodeType === Node.TEXT_NODE && (node.nodeValue || '').length > 0) {
        return { node: node, offset: offset };
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
        var firstText = walker.nextNode();
        if (firstText && (firstText.nodeValue || '').trim()) {
          return { node: firstText, offset: 0 };
        }
      }
    }
    return null;
  }

  function hitTestCaretInContent(x, y) {
    if (!state.contentEl || !dom.canvas) return null;
    var prevPE = dom.canvas.style.pointerEvents;
    dom.canvas.style.pointerEvents = 'none';
    try {
      return _rawHitTestCaret(x, y);
    } catch (e) {
      return null;
    } finally {
      dom.canvas.style.pointerEvents = prevPE;
    }
  }

  function rectDistanceSqToPoint(rect, x, y) {
    var dx = 0;
    if (x < rect.left) dx = rect.left - x;
    else if (x > rect.right) dx = x - rect.right;
    var dy = 0;
    if (y < rect.top) dy = rect.top - y;
    else if (y > rect.bottom) dy = y - rect.bottom;
    return dx * dx + dy * dy;
  }

  function rectDistXToPoint(rect, x) {
    if (x < rect.left) return rect.left - x;
    if (x > rect.right) return x - rect.right;
    return 0;
  }

  function rectDistYToPoint(rect, y) {
    if (y < rect.top) return rect.top - y;
    if (y > rect.bottom) return y - rect.bottom;
    return 0;
  }

  function getColumnBoundsAtX(cur, clientX) {
    var vpRect = cur.vpRect;
    var vpW = Math.max(1, cur.vpW);
    if (cur.pageMode === 'paginated' && cur.isDual) {
      var colGap = (vpW % 2 === 0) ? 64 : 65;
      var colW = (vpW - colGap) / 2;
      var midX = vpRect.left + vpW * 0.5;
      if (clientX <= midX) {
        return { left: vpRect.left, right: vpRect.left + colW, width: colW, colIndex: 0 };
      }
      return { left: vpRect.right - colW, right: vpRect.right, width: colW, colIndex: 1 };
    }
    return { left: vpRect.left, right: vpRect.right, width: vpW, colIndex: 0 };
  }

  function isReplacedBlockTag(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toUpperCase();
    return tag === 'IMG' || tag === 'TABLE' || tag === 'SVG' || tag === 'HR' || tag === 'VIDEO' || tag === 'CANVAS';
  }

  function getBlockColumnRect(el, nearX, nearY, cur, txDeltaX, opts) {
    if (!el || !cur) return null;
    var shiftX = Number(txDeltaX) || 0;
    var vpRect = cur.vpRect;
    var onlyVisible = Boolean(opts && opts.onlyVisible);
    var preferEdge = (opts && opts.preferEdge) || 'top';

    if (isReplacedBlockTag(el)) {
      var rr = el.getBoundingClientRect();
      if (!rr || (rr.width === 0 && rr.height === 0)) return null;
      var shifted = {
        left: rr.left + shiftX,
        right: rr.right + shiftX,
        top: rr.top,
        bottom: rr.bottom,
        width: rr.width,
        height: rr.height
      };
      if (onlyVisible && cur.pageMode === 'paginated') {
        if (shifted.right < vpRect.left - 24 || shifted.left > vpRect.right + 24) return null;
      }
      return shifted;
    }

    var rects = [];
    try {
      var r = document.createRange();
      r.selectNodeContents(el);
      var raw = r.getClientRects();
      for (var i = 0; i < raw.length; i++) {
        var c = raw[i];
        if (!c || (c.width <= 0.5 && c.height <= 0.5)) continue;
        rects.push({
          left: c.left + shiftX,
          right: c.right + shiftX,
          top: c.top,
          bottom: c.bottom,
          width: c.width,
          height: c.height
        });
      }
    } catch (e) {}

    if (!rects.length) {
      var br = el.getBoundingClientRect();
      if (!br || (br.width === 0 && br.height === 0)) return null;
      var fb = {
        left: br.left + shiftX,
        right: br.right + shiftX,
        top: br.top,
        bottom: br.bottom,
        width: br.width,
        height: br.height
      };
      if (onlyVisible && cur.pageMode === 'paginated') {
        if (fb.right < vpRect.left - 24 || fb.left > vpRect.right + 24) return null;
      }
      return fb;
    }

    if (cur.pageMode === 'scroll') {
      var uL = Infinity, uT = Infinity, uR = -Infinity, uB = -Infinity;
      for (var s = 0; s < rects.length; s++) {
        if (rects[s].left < uL) uL = rects[s].left;
        if (rects[s].top < uT) uT = rects[s].top;
        if (rects[s].right > uR) uR = rects[s].right;
        if (rects[s].bottom > uB) uB = rects[s].bottom;
      }
      return { left: uL, top: uT, right: uR, bottom: uB, width: Math.max(1, uR - uL), height: Math.max(1, uB - uT) };
    }

    // Paginated mode: cluster line rects by column bucket so a paragraph spanning
    // two columns or two pages NEVER yields a giant multi-column union rect.
    var vpW = Math.max(1, cur.vpW);
    var colGap = cur.isDual ? ((vpW % 2 === 0) ? 64 : 65) : (global.innerWidth <= 600 ? 32 : 48);
    var colStride = cur.isDual ? ((vpW - colGap) * 0.5 + colGap) : (cur.pageStep || (vpW + colGap));
    colStride = Math.max(80, colStride);

    var bucketMap = new Map();
    for (var j = 0; j < rects.length; j++) {
      var rc = rects[j];
      var centerX = (rc.left + rc.right) * 0.5;
      var bucket = Math.floor((centerX - vpRect.left + colGap * 0.25) / colStride);
      var cl = bucketMap.get(bucket);
      if (!cl) {
        bucketMap.set(bucket, {
          bucket: bucket,
          left: rc.left,
          top: rc.top,
          right: rc.right,
          bottom: rc.bottom
        });
      } else {
        if (rc.left < cl.left) cl.left = rc.left;
        if (rc.top < cl.top) cl.top = rc.top;
        if (rc.right > cl.right) cl.right = rc.right;
        if (rc.bottom > cl.bottom) cl.bottom = rc.bottom;
      }
    }

    var clusters = Array.from(bucketMap.values()).sort(function (a, b) {
      return a.bucket - b.bucket;
    });
    for (var k = 0; k < clusters.length; k++) {
      clusters[k].width = Math.max(1, clusters[k].right - clusters[k].left);
      clusters[k].height = Math.max(1, clusters[k].bottom - clusters[k].top);
    }

    var hasNear = typeof nearX === 'number' && !isNaN(nearX) && typeof nearY === 'number' && !isNaN(nearY);
    if (hasNear) {
      var bestCluster = clusters[0];
      var bestDist = Infinity;
      for (var m = 0; m < clusters.length; m++) {
        var dSq = rectDistanceSqToPoint(clusters[m], nearX, nearY);
        if (dSq < bestDist) {
          bestDist = dSq;
          bestCluster = clusters[m];
        }
      }
      return bestCluster;
    }

    if (opts && opts.strictEdge) {
      var edgeCluster = preferEdge === 'bottom' ? clusters[clusters.length - 1] : clusters[0];
      if (!onlyVisible) return edgeCluster;
      return (edgeCluster.right >= vpRect.left - 24 && edgeCluster.left <= vpRect.right + 24)
        ? edgeCluster
        : null;
    }

    var visible = clusters.filter(function (cl) {
      return cl.right >= vpRect.left - 24 && cl.left <= vpRect.right + 24;
    });
    if (visible.length) {
      return preferEdge === 'bottom' ? visible[visible.length - 1] : visible[0];
    }
    if (onlyVisible) return null;
    return preferEdge === 'bottom' ? clusters[clusters.length - 1] : clusters[0];
  }

  function findNearestBlockInColumn(cx, cy, cur, colBounds, blocks) {
    if (!state.contentEl) return null;
    var list = blocks || state.contentEl.querySelectorAll(BLOCK_SELECTOR);
    var bestIdx = -1;
    var bestRect = null;
    var bestEl = null;
    var bestDistSq = Infinity;
    var bestArea = Infinity;

    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var r = cur
        ? getBlockColumnRect(el, cx, cy, cur, 0, { onlyVisible: cur.pageMode === 'paginated' })
        : el.getBoundingClientRect();
      if (!r || (r.width === 0 && r.height === 0)) continue;
      if (colBounds && cur && cur.pageMode === 'paginated' && cur.isDual) {
        var rCx = (r.left + r.right) * 0.5;
        if (rCx < colBounds.left - 24 || rCx > colBounds.right + 24) continue;
      }
      var dSq = rectDistanceSqToPoint(r, cx, cy);
      var area = Math.max(1, r.width * r.height);
      if (dSq < bestDistSq - 0.5 || (Math.abs(dSq - bestDistSq) <= 0.5 && area < bestArea)) {
        bestDistSq = dSq;
        bestArea = area;
        bestIdx = i;
        bestRect = r;
        bestEl = el;
      }
    }

    if (bestIdx === -1 && colBounds) {
      return findNearestBlockInColumn(cx, cy, cur, null, list);
    }
    if (bestIdx === -1) return null;
    return { index: bestIdx, rect: bestRect, element: bestEl };
  }

  function findEnclosingBlockIndex(node, blocks) {
    if (!node || !blocks || !blocks.length) return -1;
    var bestIdx = -1;
    var bestDepth = -1;
    for (var i = 0; i < blocks.length; i++) {
      var el = blocks[i];
      if (!el || !el.contains(node)) continue;
      // Prefer innermost matching block (e.g. p inside blockquote)
      var depth = 0;
      var p = el;
      while (p && p !== state.contentEl) {
        depth++;
        p = p.parentNode;
      }
      if (depth >= bestDepth) {
        bestDepth = depth;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function buildExcerpt(plainText, charOffset, fallbackEl) {
    var src = String(plainText || '');
    if (src && charOffset >= 0 && charOffset < src.length) {
      var s = Math.max(0, charOffset - 10);
      var slice = src.slice(s, s + 44).replace(/\s+/g, ' ').trim();
      if (slice.length > 36) slice = slice.slice(0, 35) + '…';
      if (slice) return slice;
    }
    if (fallbackEl) {
      var txt = (fallbackEl.textContent || fallbackEl.getAttribute('alt') || '').replace(/\s+/g, ' ').trim();
      if (txt.length > 36) txt = txt.slice(0, 35) + '…';
      if (txt) return txt;
    }
    return '';
  }

  function getCurrentLayoutMetrics(ctx) {
    var settings = (ctx && ctx.settings) || {};
    var vpRect = state.viewportEl.getBoundingClientRect();
    var contentRect = state.contentEl.getBoundingClientRect();
    var vpW = Math.max(1, Math.round(vpRect.width));
    var vpH = Math.max(1, Math.round(vpRect.height));
    var pageMode = settings.pageMode === 'scroll' ? 'scroll' : 'paginated';
    var isDual = Boolean(ctx.isDual) && pageMode === 'paginated';
    var colGap = isDual ? ((vpW % 2 === 0) ? 64 : 65) : 0;
    var colWidth = isDual ? (vpW - colGap) / 2 : vpW;
    var fontSize = Number(settings.fontSize) || 18;
    var lineHeight = Number(settings.lineHeight) || 1.85;

    return {
      pageMode: pageMode,
      isDual: isDual,
      pageIndex: pageMode === 'paginated' ? (Number(ctx.pageIndex) || 0) : 0,
      totalPages: pageMode === 'paginated' ? Math.max(1, Number(ctx.totalPages) || 1) : 1,
      pageStep: Number(ctx.pageStep) || 0,
      fontSize: fontSize,
      lineHeight: lineHeight,
      lineHeightPx: Math.max(16, fontSize * lineHeight),
      margin: settings.margin || 'medium',
      vpW: vpW,
      vpH: vpH,
      colWidth: Math.max(80, colWidth),
      vpRect: vpRect,
      contentRect: contentRect
    };
  }

  function samplePolylineProbes(flatPts, maxProbes) {
    var count = Math.floor(flatPts.length / 2);
    if (count === 0) return [];
    if (count === 1) return [[flatPts[0], flatPts[1]]];

    // Arc-length uniform sampling (even when RDP simplified a long line to 2-3 vertices!)
    var cumLen = new Array(count);
    cumLen[0] = 0;
    for (var j = 1; j < count; j++) {
      var dx = flatPts[j * 2] - flatPts[(j - 1) * 2];
      var dy = flatPts[j * 2 + 1] - flatPts[(j - 1) * 2 + 1];
      cumLen[j] = cumLen[j - 1] + Math.sqrt(dx * dx + dy * dy);
    }
    var totalLen = cumLen[count - 1];
    if (totalLen <= 12) {
      var direct = [];
      for (var i = 0; i < flatPts.length; i += 2) {
        direct.push([flatPts[i], flatPts[i + 1]]);
      }
      return direct;
    }

    var probeCount = clamp(Math.ceil(totalLen / 18) + 1, 2, Math.max(2, maxProbes));
    var probes = [[flatPts[0], flatPts[1]]];
    var segments = Math.max(2, probeCount - 1);
    var cursor = 0;
    for (var s = 1; s < segments; s++) {
      var target = (s / segments) * totalLen;
      while (cursor < count - 2 && cumLen[cursor + 1] < target) {
        cursor++;
      }
      var segStart = cumLen[cursor];
      var segLen = Math.max(0.0001, cumLen[cursor + 1] - segStart);
      var t = clamp((target - segStart) / segLen, 0, 1);
      var x = flatPts[cursor * 2] + (flatPts[(cursor + 1) * 2] - flatPts[cursor * 2]) * t;
      var y = flatPts[cursor * 2 + 1] + (flatPts[(cursor + 1) * 2 + 1] - flatPts[cursor * 2 + 1]) * t;
      probes.push([x, y]);
    }
    probes.push([flatPts[(count - 1) * 2], flatPts[(count - 1) * 2 + 1]]);
    return probes;
  }

  function computePolylineLength(flatPts) {
    var total = 0;
    for (var i = 2; i < flatPts.length; i += 2) {
      var dx = flatPts[i] - flatPts[i - 2];
      var dy = flatPts[i + 1] - flatPts[i - 1];
      total += Math.sqrt(dx * dx + dy * dy);
    }
    return total;
  }

  function findTextNodeAtOffset(textNodes, charOffset) {
    if (!textNodes || !textNodes.length || charOffset < 0) return null;
    var lo = 0;
    var hi = textNodes.length - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var entry = textNodes[mid];
      if (charOffset < entry.start) {
        hi = mid - 1;
      } else if (charOffset >= entry.end) {
        lo = mid + 1;
      } else {
        return { node: entry.node, offset: charOffset - entry.start };
      }
    }
    var last = textNodes[textNodes.length - 1];
    if (last && charOffset >= last.end) {
      return { node: last.node, offset: Math.max(0, last.length - 1) };
    }
    return null;
  }

  function findTextNodeEndAtOffset(textNodes, endOffset) {
    if (!textNodes || !textNodes.length || endOffset <= 0) return null;
    var lo = 0;
    var hi = textNodes.length - 1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var entry = textNodes[mid];
      if (endOffset <= entry.start) {
        hi = mid - 1;
      } else if (endOffset > entry.end) {
        lo = mid + 1;
      } else {
        return { node: entry.node, offset: endOffset - entry.start };
      }
    }
    var last = textNodes[textNodes.length - 1];
    if (last && endOffset >= last.end) {
      return { node: last.node, offset: last.length };
    }
    return null;
  }

  function getSpanRawClientRects(spanStart, spanEnd, textCollected, txDeltaX) {
    if (!textCollected || !textCollected.nodes.length) return [];
    var totalLen = textCollected.fullText.length;
    var s = clamp(Math.floor(Number(spanStart) || 0), 0, Math.max(0, totalLen - 1));
    var e = clamp(Math.floor(Number(spanEnd) || 0), s + 1, totalLen);
    var startLoc = findTextNodeAtOffset(textCollected.nodes, s);
    var endLoc = findTextNodeEndAtOffset(textCollected.nodes, e);
    if (!startLoc || !endLoc) return [];

    var shiftX = Number(txDeltaX) || 0;
    var out = [];
    try {
      var r = document.createRange();
      r.setStart(startLoc.node, startLoc.offset);
      r.setEnd(endLoc.node, endLoc.offset);
      var raw = r.getClientRects();
      for (var i = 0; i < raw.length; i++) {
        var rc = raw[i];
        if (!rc || rc.width <= 0.5 || rc.height <= 0.5) continue;
        out.push({
          left: rc.left + shiftX,
          right: rc.right + shiftX,
          top: rc.top,
          bottom: rc.bottom,
          width: rc.width,
          height: rc.height
        });
      }
    } catch (err) {}
    return out;
  }

  function mergeSameLineRects(rects, cur) {
    if (!rects || rects.length <= 1) return rects ? rects.slice() : [];
    var sorted = rects.slice().sort(function (a, b) {
      var colA = cur ? getColumnBoundsAtX(cur, (a.left + a.right) * 0.5).colIndex : 0;
      var colB = cur ? getColumnBoundsAtX(cur, (b.left + b.right) * 0.5).colIndex : 0;
      if (colA !== colB) return colA - colB;
      if (Math.abs(a.top - b.top) > 6) return a.top - b.top;
      return a.left - b.left;
    });

    var merged = [Object.assign({}, sorted[0])];
    for (var i = 1; i < sorted.length; i++) {
      var prev = merged[merged.length - 1];
      var next = sorted[i];
      var sameCol = !cur || (getColumnBoundsAtX(cur, (prev.left + prev.right) * 0.5).colIndex ===
                             getColumnBoundsAtX(cur, (next.left + next.right) * 0.5).colIndex);
      var overlapY = Math.min(prev.bottom, next.bottom) - Math.max(prev.top, next.top);
      var minH = Math.min(prev.height, next.height);
      if (sameCol && (Math.abs(prev.top - next.top) <= 6 || overlapY >= minH * 0.45)) {
        prev.left = Math.min(prev.left, next.left);
        prev.right = Math.max(prev.right, next.right);
        prev.top = Math.min(prev.top, next.top);
        prev.bottom = Math.max(prev.bottom, next.bottom);
        prev.width = Math.max(1, prev.right - prev.left);
        prev.height = Math.max(1, prev.bottom - prev.top);
      } else {
        merged.push(Object.assign({}, next));
      }
    }
    return merged;
  }

  function unionRects(rects) {
    if (!rects || !rects.length) return null;
    var l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (var i = 0; i < rects.length; i++) {
      if (rects[i].left < l) l = rects[i].left;
      if (rects[i].top < t) t = rects[i].top;
      if (rects[i].right > r) r = rects[i].right;
      if (rects[i].bottom > b) b = rects[i].bottom;
    }
    if (!isFinite(l) || !isFinite(t)) return null;
    return { left: l, top: t, right: r, bottom: b, width: Math.max(1, r - l), height: Math.max(1, b - t) };
  }

  function finalizeSpanCandidate(hits, bbox, colBounds, textCollected) {
    if (!hits || !hits.length || !textCollected || !textCollected.fullText.length) return null;

    var blockCounts = new Map();
    var dominantBlock = -1;
    var dominantCount = 0;
    for (var i = 0; i < hits.length; i++) {
      var bIdx = hits[i].blockIndex;
      if (bIdx < 0) continue;
      var c = (blockCounts.get(bIdx) || 0) + 1;
      blockCounts.set(bIdx, c);
      if (c > dominantCount) {
        dominantCount = c;
        dominantBlock = bIdx;
      }
    }

    var sameBlock = dominantBlock >= 0 && (dominantCount / hits.length) >= 0.75;
    if (!sameBlock) return null;

    var filtered = hits.filter(function (h) { return h.blockIndex === dominantBlock; });
    if (!filtered.length) return null;

    var fullText = textCollected.fullText;
    var minOff = Infinity;
    var maxOff = -1;
    for (var j = 0; j < filtered.length; j++) {
      if (filtered[j].globalOffset < minOff) minOff = filtered[j].globalOffset;
      if (filtered[j].globalOffset > maxOff) maxOff = filtered[j].globalOffset;
    }
    if (minOff < 0 || maxOff < minOff) return null;

    var spanStart = clamp(minOff, 0, fullText.length - 1);
    var spanEnd = clamp(maxOff + 1, spanStart + 1, fullText.length);

    // Trim whitespace & any 1-char overshoot completely outside stroke horizontal span
    var trimGuard = 0;
    while (spanStart < spanEnd - 1 && trimGuard < 4) {
      trimGuard++;
      if (/\s/.test(fullText.charAt(spanStart))) {
        spanStart++;
        continue;
      }
      var locS = findTextNodeAtOffset(textCollected.nodes, spanStart);
      var rS = locS ? getRangeRectForNodeOffset(locS.node, locS.offset) : null;
      if (rS && rS.right < bbox.minX - 6) {
        spanStart++;
        continue;
      }
      break;
    }
    trimGuard = 0;
    while (spanEnd > spanStart + 1 && trimGuard < 4) {
      trimGuard++;
      if (/\s/.test(fullText.charAt(spanEnd - 1))) {
        spanEnd--;
        continue;
      }
      var locE = findTextNodeAtOffset(textCollected.nodes, spanEnd - 1);
      var rE = locE ? getRangeRectForNodeOffset(locE.node, locE.offset) : null;
      if (rE && rE.left > bbox.maxX + 6) {
        spanEnd--;
        continue;
      }
      break;
    }

    var rawRects = getSpanRawClientRects(spanStart, spanEnd, textCollected, 0);
    var colRects = rawRects.filter(function (rc) {
      return rc.right >= colBounds.left - 12 && rc.left <= colBounds.right + 12;
    });
    var spanRect = unionRects(colRects.length ? colRects : rawRects);
    if (!spanRect) return null;

    return {
      spanStart: spanStart,
      spanEnd: spanEnd,
      spanBlockIndex: dominantBlock,
      sameBlock: true,
      spanRect: spanRect,
      hitCount: filtered.length
    };
  }

  function extractCoveredTextSpan(simplifiedPts, bbox, colBounds, cur, blocks, textCollected) {
    if (!state.contentEl || !dom.canvas || !textCollected || !textCollected.nodes.length) {
      return { strokeSpan: null, enclosureSpan: null, firstHit: null };
    }

    var nodeStartMap = new Map();
    for (var n = 0; n < textCollected.nodes.length; n++) {
      nodeStartMap.set(textCollected.nodes[n].node, textCollected.nodes[n].start);
    }

    var strokeProbes = samplePolylineProbes(simplifiedPts, 16);
    var interiorProbes = [];
    if (bbox.width >= 16 && bbox.height >= 10 && bbox.height <= cur.lineHeightPx * 3.8) {
      var xSteps = clamp(Math.round(bbox.width / Math.max(18, cur.fontSize * 1.1)), 3, 7);
      var ySamples = [(bbox.minY + bbox.maxY) * 0.5];
      if (bbox.height > cur.lineHeightPx * 1.25) {
        ySamples = [
          bbox.minY + bbox.height * 0.30,
          (bbox.minY + bbox.maxY) * 0.5,
          bbox.minY + bbox.height * 0.70
        ];
      }
      for (var yi = 0; yi < ySamples.length; yi++) {
        for (var xi = 0; xi < xSteps; xi++) {
          var frac = xSteps === 1 ? 0.5 : (0.06 + 0.88 * (xi / (xSteps - 1)));
          interiorProbes.push([bbox.minX + bbox.width * frac, ySamples[yi]]);
        }
      }
    }

    var strokeHits = [];
    var interiorHits = [];
    var firstHit = null;

    var maxStrokeDistX = cur.fontSize * 1.4;
    var maxStrokeDistY = cur.lineHeightPx * 1.15;
    var maxInteriorDistX = cur.fontSize * 0.85;
    var maxInteriorDistY = cur.lineHeightPx * 0.65;

    var prevPE = dom.canvas.style.pointerEvents;
    dom.canvas.style.pointerEvents = 'none';
    try {
      var runProbe = function (px, py, isInterior) {
        var hit = _rawHitTestCaret(px, py);
        if (!hit || !hit.node) return;
        var nodeLen = (hit.node.nodeValue || '').length;
        if (!nodeLen) return;

        var hitNode = hit.node;
        var charLocal = clamp(hit.offset, 0, Math.max(0, nodeLen - 1));
        var cr = getRangeRectForNodeOffset(hitNode, charLocal);
        if (!cr || (cr.width <= 0 && cr.height <= 0)) return;

        // If caret snapped to next char (including across soft line-wrap to line 2 left margin),
        // compare 2D distance to the preceding char and adopt it whenever closer.
        if (px < cr.left - 1 || rectDistXToPoint(cr, px) > 2 || rectDistYToPoint(cr, py) > 2) {
          var curDistSq = rectDistanceSqToPoint(cr, px, py);
          if (hit.offset > 0) {
            var prevCr = getRangeRectForNodeOffset(hitNode, hit.offset - 1);
            if (prevCr && rectDistanceSqToPoint(prevCr, px, py) < curDistSq) {
              charLocal = hit.offset - 1;
              cr = prevCr;
            }
          } else {
            var curBaseStart = nodeStartMap.get(hitNode);
            if (typeof curBaseStart === 'number' && curBaseStart > 0) {
              var prevLoc = findTextNodeAtOffset(textCollected.nodes, curBaseStart - 1);
              if (prevLoc && prevLoc.node) {
                var prevNodeCr = getRangeRectForNodeOffset(prevLoc.node, prevLoc.offset);
                if (prevNodeCr && rectDistanceSqToPoint(prevNodeCr, px, py) < curDistSq) {
                  hitNode = prevLoc.node;
                  charLocal = prevLoc.offset;
                  cr = prevNodeCr;
                }
              }
            }
          }
        }

        var crCx = (cr.left + cr.right) * 0.5;
        var crCy = (cr.top + cr.bottom) * 0.5;
        if (crCx < colBounds.left - 8 || crCx > colBounds.right + 8) return;

        var dx = rectDistXToPoint(cr, px);
        var dy = rectDistYToPoint(cr, py);

        if (isInterior) {
          if (dx > maxInteriorDistX || dy > maxInteriorDistY) return;
          if (crCx < bbox.minX - 4 || crCx > bbox.maxX + 4 || crCy < bbox.minY - 4 || crCy > bbox.maxY + 4) {
            return;
          }
        } else {
          if (dx > maxStrokeDistX || dy > maxStrokeDistY) return;
        }

        var baseStart = nodeStartMap.get(hitNode);
        var globalOffset = typeof baseStart === 'number'
          ? (baseStart + charLocal)
          : domPointToOffset(state.contentEl, hitNode, charLocal);
        if (globalOffset < 0) return;

        var blockIdx = findEnclosingBlockIndex(hitNode, blocks);
        var entry = {
          node: hitNode,
          offset: charLocal,
          globalOffset: globalOffset,
          blockIndex: blockIdx,
          rect: cr
        };
        if (!firstHit) firstHit = entry;
        if (isInterior) {
          interiorHits.push(entry);
        } else {
          strokeHits.push(entry);
        }
      };

      for (var i = 0; i < strokeProbes.length; i++) {
        runProbe(strokeProbes[i][0], strokeProbes[i][1], false);
      }
      for (var j = 0; j < interiorProbes.length; j++) {
        runProbe(interiorProbes[j][0], interiorProbes[j][1], true);
      }
    } catch (e) {
      // ignore hit-test errors
    } finally {
      dom.canvas.style.pointerEvents = prevPE;
    }

    var strokeSpan = finalizeSpanCandidate(strokeHits, bbox, colBounds, textCollected);
    var combinedHits = interiorHits.length ? interiorHits.concat(strokeHits) : strokeHits;
    var enclosureSpan = interiorHits.length
      ? (finalizeSpanCandidate(interiorHits, bbox, colBounds, textCollected) ||
         finalizeSpanCandidate(combinedHits, bbox, colBounds, textCollected))
      : strokeSpan;

    return {
      strokeSpan: strokeSpan,
      enclosureSpan: enclosureSpan,
      firstHit: firstHit
    };
  }

  function buildSketchFromClientPoints(simplifiedPts) {
    var ctx = getContext();
    var metrics = getCurrentLayoutMetrics(ctx);
    var vpRect = metrics.vpRect;
    var contentRect = metrics.contentRect;
    var vpW = metrics.vpW;
    var vpH = metrics.vpH;

    // 1. Compute pagePoints & client bounding box
    var pagePoints = new Array(simplifiedPts.length);
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < simplifiedPts.length; i += 2) {
      var px = simplifiedPts[i];
      var py = simplifiedPts[i + 1];
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;

      var nx = round4((px - vpRect.left) / vpW);
      var ny = metrics.pageMode === 'scroll'
        ? round4((py - contentRect.top) / vpW)
        : round4((py - vpRect.top) / vpH);
      pagePoints[i] = nx;
      pagePoints[i + 1] = ny;
    }

    var bboxW = Math.max(1, maxX - minX);
    var bboxH = Math.max(1, maxY - minY);
    var cx = (minX + maxX) * 0.5;
    var cy = (minY + maxY) * 0.5;
    var bbox = { minX: minX, minY: minY, maxX: maxX, maxY: maxY, width: bboxW, height: bboxH };

    // 2. Column-aware & span-aware classification
    var startX = simplifiedPts[0];
    var startY = simplifiedPts[1];
    var endX = simplifiedPts[simplifiedPts.length - 2];
    var endY = simplifiedPts[simplifiedPts.length - 1];
    var colBounds = getColumnBoundsAtX(metrics, cx);
    var startColBounds = getColumnBoundsAtX(metrics, startX);
    var staysInOneColumn = (metrics.pageMode === 'scroll' || !metrics.isDual)
      ? true
      : (minX >= colBounds.left - 36 && maxX <= colBounds.right + 36);

    var blocks = state.contentEl ? state.contentEl.querySelectorAll(BLOCK_SELECTOR) : [];
    var textCollected = collectTextNodes(state.contentEl);
    var extracted = staysInOneColumn
      ? extractCoveredTextSpan(simplifiedPts, bbox, colBounds, metrics, blocks, textCollected)
      : { strokeSpan: null, enclosureSpan: null, firstHit: null };

    var strokeSpan = extracted.strokeSpan;
    var enclosureSpan = extracted.enclosureSpan;
    var tool = state.tool === 'highlighter' ? 'highlighter' : 'pen';
    var chosenColor = state.color === 'custom' ? state.customColor : state.color;

    var startEndDist = Math.sqrt((endX - startX) * (endX - startX) + (endY - startY) * (endY - startY));
    var pathLen = computePolylineLength(simplifiedPts);
    var lineH = metrics.lineHeightPx;

    // Detect enclosure geometry before underline so wide ovals around phrases never misclassify as underlines
    var isEnclosureCandidate = false;
    if (tool === 'pen' && staysInOneColumn && enclosureSpan && enclosureSpan.sameBlock &&
        enclosureSpan.spanStart >= 0 && enclosureSpan.spanEnd > enclosureSpan.spanStart &&
        enclosureSpan.spanRect && bboxW >= 18 && bboxH >= 14 && bboxH <= lineH * 3.5) {
      var esr = enclosureSpan.spanRect;
      var coversTextDims = esr.width >= bboxW * 0.42 && esr.height >= bboxH * 0.25;
      var roughlyClosed = startEndDist <= Math.max(48, bboxW * 0.45);
      var wrapsAround = (minX <= esr.left + esr.width * 0.25 && maxX >= esr.right - esr.width * 0.25) &&
                        (minY <= esr.top + esr.height * 0.35 && maxY >= esr.bottom - esr.height * 0.35) &&
                        pathLen >= bboxW * 1.55;
      if (coversTextDims && (roughlyClosed || wrapsAround)) {
        isEnclosureCandidate = true;
      }
    }

    var isHighlightCandidate = (
      tool === 'highlighter' && staysInOneColumn && strokeSpan && strokeSpan.sameBlock &&
      strokeSpan.spanStart >= 0 && strokeSpan.spanEnd > strokeSpan.spanStart &&
      strokeSpan.spanRect && bboxH <= lineH * 3.5
    );

    var isUnderlineCandidate = false;
    if (tool === 'pen' && !isEnclosureCandidate && staysInOneColumn && strokeSpan && strokeSpan.sameBlock &&
        strokeSpan.spanStart >= 0 && (strokeSpan.spanEnd - strokeSpan.spanStart) >= 2 &&
        strokeSpan.spanRect && bboxW >= 24 && bboxH <= Math.max(lineH * 1.15, 28) &&
        (bboxW / Math.max(1, bboxH)) >= 2.3 && startEndDist > Math.max(24, bboxW * 0.42)) {
      var usr = strokeSpan.spanRect;
      var relYCheck = (cy - usr.top) / Math.max(1, usr.height);
      if (relYCheck >= -0.45 && relYCheck <= 1.65) {
        isUnderlineCandidate = true;
      }
    }

    var anchor;
    var anchorPoints = new Array(simplifiedPts.length);
    var plainTextSrc = ctx.chapterPlainText || textCollected.fullText || '';

    if (isHighlightCandidate) {
      var hsr = strokeSpan.spanRect;
      for (var hi = 0; hi < simplifiedPts.length; hi += 2) {
        anchorPoints[hi] = round1(simplifiedPts[hi] - hsr.left);
        anchorPoints[hi + 1] = round1(simplifiedPts[hi + 1] - hsr.top);
      }
      anchor = {
        kind: 'highlight',
        spanStart: strokeSpan.spanStart,
        spanEnd: strokeSpan.spanEnd,
        spanBlockIndex: strokeSpan.spanBlockIndex,
        spanRect: [round1(hsr.left), round1(hsr.top), round1(hsr.width), round1(hsr.height)],
        rawBbox: [round1(bboxW), round1(bboxH)],
        blockIndex: strokeSpan.spanBlockIndex,
        charOffset: strokeSpan.spanStart,
        excerpt: buildExcerpt(plainTextSrc, strokeSpan.spanStart, blocks[strokeSpan.spanBlockIndex]),
        originKind: 'span',
        fontSize: metrics.fontSize,
        colWidth: round1(colBounds.width)
      };
    } else if (isUnderlineCandidate) {
      var usr2 = strokeSpan.spanRect;
      var relY = round3(clamp((cy - usr2.top) / Math.max(1, usr2.height), -0.25, 1.35));
      var waveAmp = round1(Math.min(4, bboxH * 0.22));
      for (var ui = 0; ui < simplifiedPts.length; ui += 2) {
        anchorPoints[ui] = round1(simplifiedPts[ui] - usr2.left);
        anchorPoints[ui + 1] = round1(simplifiedPts[ui + 1] - usr2.top);
      }
      anchor = {
        kind: 'underline',
        spanStart: strokeSpan.spanStart,
        spanEnd: strokeSpan.spanEnd,
        spanBlockIndex: strokeSpan.spanBlockIndex,
        spanRect: [round1(usr2.left), round1(usr2.top), round1(usr2.width), round1(usr2.height)],
        rawBbox: [round1(bboxW), round1(bboxH)],
        relY: relY,
        waveAmp: waveAmp,
        blockIndex: strokeSpan.spanBlockIndex,
        charOffset: strokeSpan.spanStart,
        excerpt: buildExcerpt(plainTextSrc, strokeSpan.spanStart, blocks[strokeSpan.spanBlockIndex]),
        originKind: 'span',
        fontSize: metrics.fontSize,
        colWidth: round1(colBounds.width)
      };
    } else if (isEnclosureCandidate) {
      var esr2 = enclosureSpan.spanRect;
      var normSpanPoints = new Array(simplifiedPts.length);
      for (var ei = 0; ei < simplifiedPts.length; ei += 2) {
        anchorPoints[ei] = round1(simplifiedPts[ei] - esr2.left);
        anchorPoints[ei + 1] = round1(simplifiedPts[ei + 1] - esr2.top);
        normSpanPoints[ei] = round3((simplifiedPts[ei] - esr2.left) / Math.max(1, esr2.width));
        normSpanPoints[ei + 1] = round3((simplifiedPts[ei + 1] - esr2.top) / Math.max(1, esr2.height));
      }
      var padPx = [
        round1(Math.max(0, esr2.left - minX)),
        round1(Math.max(0, esr2.top - minY)),
        round1(Math.max(0, maxX - esr2.right)),
        round1(Math.max(0, maxY - esr2.bottom))
      ];
      anchor = {
        kind: 'enclosure',
        spanStart: enclosureSpan.spanStart,
        spanEnd: enclosureSpan.spanEnd,
        spanBlockIndex: enclosureSpan.spanBlockIndex,
        spanRect: [round1(esr2.left), round1(esr2.top), round1(esr2.width), round1(esr2.height)],
        normSpanPoints: normSpanPoints,
        padPx: padPx,
        blockIndex: enclosureSpan.spanBlockIndex,
        charOffset: enclosureSpan.spanStart,
        excerpt: buildExcerpt(plainTextSrc, enclosureSpan.spanStart, blocks[enclosureSpan.spanBlockIndex]),
        originKind: 'span',
        fontSize: metrics.fontSize,
        colWidth: round1(colBounds.width)
      };
    } else {
      // 'freehand': handwritten notes, margin doodles, tall sketches, cross-column arrows
      var nearestBlock = findNearestBlockInColumn(cx, cy, metrics, startColBounds, blocks);
      var bIndex = nearestBlock ? nearestBlock.index : -1;
      var bRect = nearestBlock ? nearestBlock.rect : null;
      var closerToBottom = bRect ? ((cy - bRect.top) > (bRect.bottom - cy)) : false;
      var blockEdge = (bRect && (minY >= bRect.bottom - lineH * 0.65 || cy >= bRect.bottom - lineH * 0.55 || closerToBottom))
        ? 'bottom'
        : 'top';
      var baseEdgeY = bRect
        ? (blockEdge === 'bottom' ? bRect.bottom : bRect.top)
        : (metrics.pageMode === 'scroll' ? contentRect.top : vpRect.top);
      var relColX = round4((minX - startColBounds.left) / Math.max(1, startColBounds.width));
      var relBlockY = round1(minY - baseEdgeY);

      // Anchor points relative to stroke's own top-left (minX, minY) for clean uniform scaling
      for (var fi = 0; fi < simplifiedPts.length; fi += 2) {
        anchorPoints[fi] = round1(simplifiedPts[fi] - minX);
        anchorPoints[fi + 1] = round1(simplifiedPts[fi + 1] - minY);
      }

      var fhCharOffset = (extracted.firstHit && typeof extracted.firstHit.globalOffset === 'number')
        ? extracted.firstHit.globalOffset
        : -1;
      anchor = {
        kind: 'freehand',
        blockIndex: bIndex,
        blockEdge: blockEdge,
        relColX: relColX,
        relBlockY: relBlockY,
        rawBboxW: round1(bboxW),
        rawBboxH: round1(bboxH),
        charOffset: fhCharOffset,
        excerpt: buildExcerpt(plainTextSrc, fhCharOffset, nearestBlock && nearestBlock.element),
        originKind: 'freehand',
        fontSize: metrics.fontSize,
        colWidth: round1(startColBounds.width)
      };
    }

    var now = new Date().toISOString();
    return {
      id: makeId('sk'),
      bookId: state.bookId || ctx.bookId || '',
      chapterIndex: Number(ctx.chapterIndex) || 0,
      chapterTitle: ctx.chapterTitle || ('第 ' + ((Number(ctx.chapterIndex) || 0) + 1) + ' 章'),
      tool: tool,
      color: chosenColor,
      width: tool === 'highlighter' ? state.highlighterWidth : state.penWidth,
      alpha: tool === 'highlighter' ? state.highlighterAlpha : 1,
      layout: {
        pageMode: metrics.pageMode,
        isDual: metrics.isDual,
        pageIndex: metrics.pageIndex,
        totalPages: metrics.totalPages,
        fontSize: metrics.fontSize,
        lineHeight: metrics.lineHeight,
        margin: metrics.margin,
        vpW: metrics.vpW,
        vpH: metrics.vpH
      },
      pagePoints: pagePoints,
      anchor: anchor,
      anchorPoints: anchorPoints,
      createdAt: now,
      updatedAt: now
    };
  }

  function isExactLayoutMatch(skLayout, cur) {
    if (!skLayout || !cur) return false;
    if (skLayout.pageMode !== cur.pageMode) return false;
    if (Boolean(skLayout.isDual) !== Boolean(cur.isDual)) return false;
    if (Number(skLayout.fontSize) !== Number(cur.fontSize)) return false;
    if (Math.abs((Number(skLayout.lineHeight) || 0) - (Number(cur.lineHeight) || 0)) > 0.01) return false;
    if (skLayout.margin !== cur.margin) return false;
    if (Math.abs((Number(skLayout.vpW) || 0) - cur.vpW) > 4) return false;
    if (cur.pageMode !== 'scroll' && Math.abs((Number(skLayout.vpH) || 0) - cur.vpH) > 4) return false;
    return true;
  }

  function resolveSpanVisibleRects(spanStart, spanEnd, cur, frameCache, onlyVisible) {
    if (typeof spanStart !== 'number' || typeof spanEnd !== 'number' || spanStart < 0 || spanEnd <= spanStart) {
      return [];
    }
    if (!frameCache.textCollected) {
      frameCache.textCollected = collectTextNodes(state.contentEl);
    }
    var rawRects = getSpanRawClientRects(spanStart, spanEnd, frameCache.textCollected, frameCache.paginatedTransitionDeltaX || 0);
    if (!rawRects.length) return [];

    var filtered = rawRects;
    if (onlyVisible !== false) {
      var vpRect = cur.vpRect;
      filtered = rawRects.filter(function (r) {
        return r.right > vpRect.left - 8 && r.left < vpRect.right + 8 &&
               r.bottom > vpRect.top - 8 && r.top < vpRect.bottom + 8;
      });
    }
    return mergeSameLineRects(filtered, cur);
  }

  function resolveLiveAnchor(sketch, frameCache, cur, opts) {
    var anchor = sketch && sketch.anchor;
    if (!anchor) return null;

    var txDeltaX = frameCache.paginatedTransitionDeltaX || 0;
    var onlyVisible = Boolean(opts && opts.onlyVisible);

    // 1. Span range anchor (for span-based sketches when focusing/jumping)
    if (typeof anchor.spanStart === 'number' && typeof anchor.spanEnd === 'number' &&
        anchor.spanStart >= 0 && anchor.spanEnd > anchor.spanStart) {
      var spanRects = cur ? resolveSpanVisibleRects(anchor.spanStart, anchor.spanEnd, cur, frameCache, onlyVisible) : [];
      if (spanRects.length) {
        var firstR = spanRects[0];
        var blockEl = null;
        if (typeof anchor.spanBlockIndex === 'number' && anchor.spanBlockIndex >= 0) {
          if (!frameCache.blocks) {
            frameCache.blocks = state.contentEl ? state.contentEl.querySelectorAll(BLOCK_SELECTOR) : [];
          }
          blockEl = frameCache.blocks[anchor.spanBlockIndex] || null;
        }
        return {
          ax: firstR.left,
          ay: firstR.top,
          rect: firstR,
          element: blockEl,
          usedCaret: true
        };
      }
    }

    // 2. Block fragment anchor (for freehand sketches or block fallback)
    if (anchor.kind === 'freehand' && typeof anchor.blockIndex === 'number' && anchor.blockIndex >= 0) {
      if (!frameCache.blocks) {
        frameCache.blocks = state.contentEl ? state.contentEl.querySelectorAll(BLOCK_SELECTOR) : [];
      }
      var fhEl = frameCache.blocks[anchor.blockIndex];
      if (fhEl) {
        var fhRect = cur
          ? getBlockColumnRect(fhEl, null, null, cur, txDeltaX, { onlyVisible: onlyVisible, preferEdge: anchor.blockEdge || 'top' })
          : fhEl.getBoundingClientRect();
        if (fhRect && (fhRect.width > 0 || fhRect.height > 0)) {
          return {
            ax: fhRect.left,
            ay: anchor.blockEdge === 'bottom' ? fhRect.bottom : fhRect.top,
            rect: fhRect,
            element: fhEl,
            usedCaret: false
          };
        }
      }
    }

    // 3. Caret charOffset anchor
    if (typeof anchor.charOffset === 'number' && anchor.charOffset >= 0) {
      if (!frameCache.textCollected) {
        frameCache.textCollected = collectTextNodes(state.contentEl);
      }
      var located = findTextNodeAtOffset(frameCache.textCollected.nodes, anchor.charOffset);
      if (located) {
        var r = getRangeRectForNodeOffset(located.node, located.offset);
        if (r && (r.width > 0 || r.height > 0)) {
          var rect = {
            left: r.left + txDeltaX,
            right: r.right + txDeltaX,
            top: r.top,
            bottom: r.bottom,
            width: r.width,
            height: r.height
          };
          if (!onlyVisible || !cur || cur.pageMode !== 'paginated' ||
              (rect.right >= cur.vpRect.left - 24 && rect.left <= cur.vpRect.right + 24)) {
            return {
              ax: rect.left,
              ay: rect.top,
              rect: rect,
              element: located.node.parentElement,
              usedCaret: true
            };
          }
        }
      }
    }

    // 4. Fallback to deterministic blockIndex using column-aware fragment rect
    if (typeof anchor.blockIndex === 'number' && anchor.blockIndex >= 0) {
      if (!frameCache.blocks) {
        frameCache.blocks = state.contentEl ? state.contentEl.querySelectorAll(BLOCK_SELECTOR) : [];
      }
      var el = frameCache.blocks[anchor.blockIndex];
      if (el) {
        var br = cur
          ? getBlockColumnRect(el, null, null, cur, txDeltaX, { onlyVisible: onlyVisible, preferEdge: anchor.blockEdge || 'top' })
          : el.getBoundingClientRect();
        if (br && (br.width > 0 || br.height > 0)) {
          return {
            ax: br.left,
            ay: br.top,
            rect: br,
            element: el,
            usedCaret: false
          };
        }
      }
    }

    return null;
  }

  /* ---------- Canvas Sizing & Rendering Engine ---------- */
  function ensureCanvasMetrics() {
    if (!dom.canvas || !dom.ctx2d) return null;
    var rect = dom.canvas.getBoundingClientRect();
    var cssW = Math.max(1, Math.round(rect.width));
    var cssH = Math.max(1, Math.round(rect.height));
    var dpr = Math.min(global.devicePixelRatio || 1, 2);
    var targetW = Math.round(cssW * dpr);
    var targetH = Math.round(cssH * dpr);

    if (dom.canvas.width !== targetW || dom.canvas.height !== targetH) {
      dom.canvas.width = targetW;
      dom.canvas.height = targetH;
    }

    return { rect: rect, cssW: cssW, cssH: cssH, dpr: dpr, targetW: targetW, targetH: targetH };
  }

  function ensureOffscreenHlCanvas(targetW, targetH) {
    if (!state.hlCanvas) {
      state.hlCanvas = document.createElement('canvas');
      state.hlCtx = state.hlCanvas.getContext('2d');
    }
    if (state.hlCanvas.width !== targetW || state.hlCanvas.height !== targetH) {
      state.hlCanvas.width = targetW;
      state.hlCanvas.height = targetH;
    }
    return state.hlCtx;
  }

  function traceSmoothPath(ctx, pts) {
    var len = pts.length;
    if (len < 2) return 'empty';
    if (len === 2 || (len === 4 && Math.abs(pts[0] - pts[2]) < 0.5 && Math.abs(pts[1] - pts[3]) < 0.5)) {
      return 'dot';
    }
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    if (len === 4) {
      ctx.lineTo(pts[2], pts[3]);
    } else {
      for (var i = 2; i < len - 2; i += 2) {
        var xc = (pts[i] + pts[i + 2]) * 0.5;
        var yc = (pts[i + 1] + pts[i + 3]) * 0.5;
        ctx.quadraticCurveTo(pts[i], pts[i + 1], xc, yc);
      }
      ctx.lineTo(pts[len - 2], pts[len - 1]);
    }
    return 'path';
  }

  function strokeSmooth(ctx, pts, colorHex, width, alpha) {
    if (!pts || pts.length < 2) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(0.8, width);
    ctx.strokeStyle = colorHex;
    ctx.fillStyle = colorHex;

    var kind = traceSmoothPath(ctx, pts);
    if (kind === 'dot') {
      ctx.beginPath();
      ctx.arc(pts[0], pts[1], Math.max(0.8, width * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'path') {
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHighlighterStroke(mainCtx, cm, ptsOrSegments, colorHex, width, alpha, darkTheme) {
    // Support both a single flat point array and multiSegments (array of flat arrays).
    // Render onto clean offscreen canvas at full opacity, then blit once at target alpha
    // so wrapped multi-line highlights & self-overlaps stay crisp and never turn muddy.
    var segments = (Array.isArray(ptsOrSegments) && Array.isArray(ptsOrSegments[0]))
      ? ptsOrSegments
      : [ptsOrSegments];
    var offCtx = ensureOffscreenHlCanvas(cm.targetW, cm.targetH);
    if (!offCtx) {
      mainCtx.save();
      mainCtx.globalCompositeOperation = darkTheme ? 'source-over' : 'multiply';
      for (var s = 0; s < segments.length; s++) {
        strokeSmooth(mainCtx, segments[s], colorHex, width, alpha);
      }
      mainCtx.restore();
      return;
    }

    offCtx.setTransform(1, 0, 0, 1, 0, 0);
    offCtx.clearRect(0, 0, cm.targetW, cm.targetH);
    offCtx.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);
    for (var i = 0; i < segments.length; i++) {
      strokeSmooth(offCtx, segments[i], colorHex, width, 1);
    }

    mainCtx.save();
    mainCtx.setTransform(1, 0, 0, 1, 0, 0);
    mainCtx.globalAlpha = alpha;
    mainCtx.globalCompositeOperation = darkTheme ? 'source-over' : 'multiply';
    mainCtx.drawImage(state.hlCanvas, 0, 0);
    mainCtx.restore();
  }

  function drawPulseHalo(ctx, ptsOrSegments, colorHex, width, wave) {
    if (!ptsOrSegments || !ptsOrSegments.length || wave <= 0.01) return;
    var segments = Array.isArray(ptsOrSegments[0]) ? ptsOrSegments : [ptsOrSegments];
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.52 * wave;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(10, width + 14);
    ctx.strokeStyle = colorHex;
    ctx.fillStyle = colorHex;
    ctx.shadowColor = colorHex;
    ctx.shadowBlur = 14;

    for (var s = 0; s < segments.length; s++) {
      var pts = segments[s];
      if (!pts || pts.length < 2) continue;
      var kind = traceSmoothPath(ctx, pts);
      if (kind === 'dot') {
        ctx.beginPath();
        ctx.arc(pts[0], pts[1], Math.max(8, width * 0.5 + 8), 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'path') {
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function computeMultiSegmentsBbox(segments) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var s = 0; s < segments.length; s++) {
      var pts = segments[s];
      for (var i = 0; i < pts.length; i += 2) {
        if (pts[i] < minX) minX = pts[i];
        if (pts[i + 1] < minY) minY = pts[i + 1];
        if (pts[i] > maxX) maxX = pts[i];
        if (pts[i + 1] > maxY) maxY = pts[i + 1];
      }
    }
    return { minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  function buildRoundedCapsulePolyline(x1, y1, x2, y2, rx, ry, openLeft, openRight) {
    var w = Math.max(4, x2 - x1);
    var h = Math.max(4, y2 - y1);
    var rX = Math.min(rx, w * 0.35);
    var rY = Math.min(ry, h * 0.48);
    var pts = [];

    if (!openLeft && !openRight) {
      // Closed rounded pill contour around single wrapped line segment
      pts.push(x1 + rX, y1);
      pts.push(x2 - rX, y1);
      pts.push(x2 - rX * 0.25, y1 + rY * 0.2);
      pts.push(x2, y1 + rY);
      pts.push(x2, y2 - rY);
      pts.push(x2 - rX * 0.25, y2 - rY * 0.2);
      pts.push(x2 - rX, y2);
      pts.push(x1 + rX, y2);
      pts.push(x1 + rX * 0.25, y2 - rY * 0.2);
      pts.push(x1, y2 - rY);
      pts.push(x1, y1 + rY);
      pts.push(x1 + rX * 0.25, y1 + rY * 0.2);
      pts.push(x1 + rX, y1);
      return pts;
    }

    if (!openLeft && openRight) {
      // Opening wrap segment: closed left cap, open right edge toward next line
      pts.push(x2, y1);
      pts.push(x1 + rX, y1);
      pts.push(x1 + rX * 0.22, y1 + rY * 0.22);
      pts.push(x1, y1 + rY);
      pts.push(x1, y2 - rY);
      pts.push(x1 + rX * 0.22, y2 - rY * 0.22);
      pts.push(x1 + rX, y2);
      pts.push(x2, y2);
      return pts;
    }

    if (openLeft && !openRight) {
      // Closing wrap segment: open left edge from previous line, closed right cap
      pts.push(x1, y1);
      pts.push(x2 - rX, y1);
      pts.push(x2 - rX * 0.22, y1 + rY * 0.22);
      pts.push(x2, y1 + rY);
      pts.push(x2, y2 - rY);
      pts.push(x2 - rX * 0.22, y2 - rY * 0.22);
      pts.push(x2 - rX, y2);
      pts.push(x1, y2);
      return pts;
    }

    // Middle wrapped line: top & bottom rails (caller emits 2 segments)
    return null;
  }

  function projectSketchToCanvas(sketch, cur, canvasRect, frameCache) {
    var vpRect = cur.vpRect;
    var contentRect = cur.contentRect;
    var canvasW = canvasRect.width;
    var canvasH = canvasRect.height;

    // 1. Exact-layout fast path (100% pixel-exact on same device/layout)
    if (Array.isArray(sketch.pagePoints) && sketch.pagePoints.length >= 2 && isExactLayoutMatch(sketch.layout, cur)) {
      if (cur.pageMode === 'paginated' && Number(sketch.layout.pageIndex) !== cur.pageIndex) {
        return null;
      }

      var pp = sketch.pagePoints;
      var out = new Array(pp.length);
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      var baseX = vpRect.left - canvasRect.left;
      var baseY = (cur.pageMode === 'scroll' ? contentRect.top : vpRect.top) - canvasRect.top;
      var scaleY = cur.pageMode === 'scroll' ? cur.vpW : cur.vpH;

      for (var i = 0; i < pp.length; i += 2) {
        var x = baseX + pp[i] * cur.vpW;
        var y = baseY + pp[i + 1] * scaleY;
        out[i] = x;
        out[i + 1] = y;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }

      if (maxX < -40 || minX > canvasW + 40 || maxY < -40 || minY > canvasH + 40) {
        return null;
      }

      return {
        sketch: sketch,
        canvasPts: out,
        width: Number(sketch.width) || (sketch.tool === 'highlighter' ? 18 : 2.8),
        bbox: { minX: minX, minY: minY, maxX: maxX, maxY: maxY }
      };
    }

    // 2. Span-Aware + Column-Aware Reflow Re-Projection
    var anchor = sketch && sketch.anchor;
    if (!anchor) return null;

    var baseWidth = Number(sketch.width) || (sketch.tool === 'highlighter' ? 18 : 2.8);
    var anchorFontSize = Math.max(10, Number(anchor.fontSize) || cur.fontSize);
    var fontScale = clamp(cur.fontSize / anchorFontSize, 0.78, 1.32);
    var kind = anchor.kind || '';

    // 2a. Reflow kind === 'highlight' -> multi-line highlight locked to exact words
    if (kind === 'highlight' && typeof anchor.spanStart === 'number' && anchor.spanEnd > anchor.spanStart) {
      var hRects = resolveSpanVisibleRects(anchor.spanStart, anchor.spanEnd, cur, frameCache, true);
      if (!hRects.length) return null;

      var hlWidth = Math.max(10, Math.min(cur.fontSize * 1.18, baseWidth * fontScale));
      var hlSegments = [];
      for (var h = 0; h < hRects.length; h++) {
        var hr = hRects[h];
        var hy = (hr.top + hr.height * 0.52) - canvasRect.top;
        var hx1 = (hr.left - 1) - canvasRect.left;
        var hx2 = (hr.right + 1) - canvasRect.left;
        hlSegments.push([hx1, hy, hx2, hy]);
      }
      var hBbox = computeMultiSegmentsBbox(hlSegments);
      if (hBbox.maxX < -40 || hBbox.minX > canvasW + 40 || hBbox.maxY < -40 || hBbox.minY > canvasH + 40) {
        return null;
      }
      return {
        sketch: sketch,
        canvasPts: hlSegments[0],
        multiSegments: hlSegments,
        width: hlWidth,
        bbox: hBbox
      };
    }

    // 2b. Reflow kind === 'underline' -> multi-line pen underline/strikethrough on exact words
    if (kind === 'underline' && typeof anchor.spanStart === 'number' && anchor.spanEnd > anchor.spanStart) {
      var uRects = resolveSpanVisibleRects(anchor.spanStart, anchor.spanEnd, cur, frameCache, true);
      if (!uRects.length) return null;

      var relY = typeof anchor.relY === 'number' ? clamp(anchor.relY, -0.25, 1.35) : 0.95;
      var waveAmp = Number(anchor.waveAmp) || 0;
      var uWidth = Math.max(1, baseWidth * fontScale);
      var uSegments = [];

      for (var u = 0; u < uRects.length; u++) {
        var ur = uRects[u];
        var uy = (ur.top + ur.height * relY) - canvasRect.top;
        var ux1 = ur.left - canvasRect.left;
        var ux2 = ur.right - canvasRect.left;
        var segW = ux2 - ux1;
        if (waveAmp > 1.2 && segW >= 16) {
          var amp = clamp(waveAmp * fontScale, 1.2, 3.6);
          var steps = Math.max(4, Math.min(48, Math.round(segW / 7)));
          var wavePts = [];
          for (var wi = 0; wi <= steps; wi++) {
            var wx = ux1 + (segW * wi) / steps;
            var wy = uy + Math.sin(wi * Math.PI * 0.5) * amp;
            wavePts.push(wx, wy);
          }
          uSegments.push(wavePts);
        } else {
          uSegments.push([ux1, uy, ux2, uy]);
        }
      }
      var uBbox = computeMultiSegmentsBbox(uSegments);
      if (uBbox.maxX < -40 || uBbox.minX > canvasW + 40 || uBbox.maxY < -40 || uBbox.minY > canvasH + 40) {
        return null;
      }
      return {
        sketch: sketch,
        canvasPts: uSegments[0],
        multiSegments: uSegments,
        width: uWidth,
        bbox: uBbox
      };
    }

    // 2c. Reflow kind === 'enclosure' -> hand-drawn circle remapped tightly onto wrapped span
    if (kind === 'enclosure' && typeof anchor.spanStart === 'number' && anchor.spanEnd > anchor.spanStart &&
        Array.isArray(anchor.normSpanPoints) && anchor.normSpanPoints.length >= 2) {
      var eRects = resolveSpanVisibleRects(anchor.spanStart, anchor.spanEnd, cur, frameCache, true);
      if (!eRects.length) return null;

      // Multi-line wrapped enclosure (e.g. desktop 1-line circled sentence wrapped onto 2+ staggered lines on iPhone):
      // draw clean per-line rounded bracket/capsule contours hugging ONLY the exact circled words on each line,
      // never swallowing un-circled words on neighboring half-lines and never overflowing the column!
      if (eRects.length >= 2) {
        var wrapSegs = [];
        var padX = clamp(cur.fontSize * 0.22, 3, 6);
        var padY = clamp(cur.fontSize * 0.14, 2, 4.5);
        for (var er = 0; er < eRects.length; er++) {
          var lineR = eRects[er];
          var lineCol = getColumnBoundsAtX(cur, (lineR.left + lineR.right) * 0.5);
          var lx1 = clamp(lineR.left - padX, lineCol.left - 6, lineCol.right + 6) - canvasRect.left;
          var lx2 = clamp(lineR.right + padX, lineCol.left - 6, lineCol.right + 6) - canvasRect.left;
          var ly1 = (lineR.top - padY) - canvasRect.top;
          var ly2 = (lineR.bottom + padY) - canvasRect.top;
          if (lx2 - lx1 < 4) lx2 = lx1 + 4;
          var openL = er > 0;
          var openR = er < eRects.length - 1;
          var capPoly = buildRoundedCapsulePolyline(lx1, ly1, lx2, ly2, 8, 9, openL, openR);
          if (capPoly) {
            wrapSegs.push(capPoly);
          } else {
            wrapSegs.push([lx1, ly1, lx2, ly1]);
            wrapSegs.push([lx1, ly2, lx2, ly2]);
          }
        }
        var wrapBbox = computeMultiSegmentsBbox(wrapSegs);
        if (wrapBbox.maxX < -40 || wrapBbox.minX > canvasW + 40 || wrapBbox.maxY < -40 || wrapBbox.minY > canvasH + 40) {
          return null;
        }
        return {
          sketch: sketch,
          canvasPts: wrapSegs[0],
          multiSegments: wrapSegs,
          width: Math.max(1.2, baseWidth * clamp(fontScale, 0.78, 1.25)),
          bbox: wrapBbox
        };
      }

      var eUnion = unionRects(eRects);
      if (!eUnion) return null;
      var eCol = getColumnBoundsAtX(cur, (eUnion.left + eUnion.right) * 0.5);
      var uL = clamp(eUnion.left, eCol.left, eCol.right);
      var uR = clamp(eUnion.right, uL + 8, eCol.right);
      var uT = eUnion.top;
      var uB = eUnion.bottom;
      var uW = Math.max(8, uR - uL);
      var uH = Math.max(cur.fontSize, uB - uT);

      var origSpanW = (Array.isArray(anchor.spanRect) && anchor.spanRect[2] > 1) ? anchor.spanRect[2] : uW;
      var origSpanH = (Array.isArray(anchor.spanRect) && anchor.spanRect[3] > 1) ? anchor.spanRect[3] : uH;
      var maxOverX = Math.min(24, eCol.width * 0.08);
      var maxOverY = Math.min(20, cur.lineHeightPx * 0.72);

      var nsp = anchor.normSpanPoints;
      var ePts = new Array(nsp.length);
      var eMinX = Infinity, eMinY = Infinity, eMaxX = -Infinity, eMaxY = -Infinity;

      for (var ei = 0; ei < nsp.length; ei += 2) {
        var enx = nsp[ei];
        var eny = nsp[ei + 1];
        var ex, ey;
        if (enx < 0) {
          ex = uL + Math.max(-maxOverX, enx * origSpanW * fontScale);
        } else if (enx > 1) {
          ex = uR + Math.min(maxOverX, (enx - 1) * origSpanW * fontScale);
        } else {
          ex = uL + enx * uW;
        }
        if (eny < 0) {
          ey = uT + Math.max(-maxOverY, eny * origSpanH * fontScale);
        } else if (eny > 1) {
          ey = uB + Math.min(maxOverY, (eny - 1) * origSpanH * fontScale);
        } else {
          ey = uT + eny * uH;
        }

        ex = clamp(ex, eCol.left - 8, eCol.right + 8) - canvasRect.left;
        ey = ey - canvasRect.top;
        ePts[ei] = ex;
        ePts[ei + 1] = ey;
        if (ex < eMinX) eMinX = ex;
        if (ey < eMinY) eMinY = ey;
        if (ex > eMaxX) eMaxX = ex;
        if (ey > eMaxY) eMaxY = ey;
      }

      if (eMaxX < -40 || eMinX > canvasW + 40 || eMaxY < -40 || eMinY > canvasH + 40) {
        return null;
      }
      var eScaleW = clamp(Math.min(uW / Math.max(1, origSpanW), fontScale), 0.65, 1.32);
      return {
        sketch: sketch,
        canvasPts: ePts,
        width: Math.max(1, baseWidth * eScaleW),
        bbox: { minX: eMinX, minY: eMinY, maxX: eMaxX, maxY: eMaxY }
      };
    }

    // 2d. Reflow kind === 'freehand' -> column-aware uniform scale anchored to block edge
    if (kind === 'freehand' && Array.isArray(sketch.anchorPoints) && sketch.anchorPoints.length >= 2) {
      var fhRect = null;
      if (typeof anchor.blockIndex === 'number' && anchor.blockIndex >= 0) {
        if (!frameCache.blocks) {
          frameCache.blocks = state.contentEl ? state.contentEl.querySelectorAll(BLOCK_SELECTOR) : [];
        }
        var fhEl = frameCache.blocks[anchor.blockIndex];
        if (fhEl) {
          fhRect = getBlockColumnRect(fhEl, null, null, cur, frameCache.paginatedTransitionDeltaX || 0, {
            onlyVisible: cur.pageMode === 'paginated',
            preferEdge: anchor.blockEdge || 'top',
            strictEdge: true
          });
        }
      }
      if (!fhRect) {
        if (typeof anchor.blockIndex === 'number' && anchor.blockIndex >= 0 && cur.pageMode === 'paginated') {
          return null;
        }
        var fhLive = resolveLiveAnchor(sketch, frameCache, cur, { onlyVisible: cur.pageMode === 'paginated' });
        if (!fhLive || !fhLive.rect) return null;
        fhRect = fhLive.rect;
      }
      if (cur.pageMode === 'paginated' && (fhRect.right < vpRect.left - 24 || fhRect.left > vpRect.right + 24)) {
        return null;
      }

      var curCol = getColumnBoundsAtX(cur, fhRect.left + fhRect.width * 0.5);
      var colScale = curCol.width / Math.max(100, Number(anchor.colWidth) || curCol.width);
      var rawW = Math.max(1, Number(anchor.rawBboxW) || 1);
      var rawH = Math.max(1, Number(anchor.rawBboxH) || 1);
      var visVpH = cur.pageMode === 'scroll'
        ? Math.max(240, state.stageEl ? state.stageEl.clientHeight : cur.vpH)
        : Math.max(120, cur.vpH);
      var fitScaleX = (curCol.width - 12) / rawW;
      var fitScaleY = (visVpH - 24) / rawH;
      var fhScale = clamp(Math.min(Math.max(colScale, fontScale * 0.72), fitScaleX, fitScaleY), 0.28, 1.35);

      var scaledW = rawW * fhScale;
      var targetMinX = curCol.left + (Number(anchor.relColX) || 0) * curCol.width;
      var minAllowedX = curCol.left - 6;
      var maxAllowedX = Math.max(minAllowedX, curCol.right + 6 - scaledW);
      targetMinX = clamp(targetMinX, minAllowedX, maxAllowedX);

      var baseEdgeY = anchor.blockEdge === 'bottom' ? fhRect.bottom : fhRect.top;
      var targetMinY = baseEdgeY + (Number(anchor.relBlockY) || 0) * fhScale;

      var fap = sketch.anchorPoints;
      var fPts = new Array(fap.length);
      var fMinX = Infinity, fMinY = Infinity, fMaxX = -Infinity, fMaxY = -Infinity;
      var fOrigX = targetMinX - canvasRect.left;
      var fOrigY = targetMinY - canvasRect.top;

      for (var fi = 0; fi < fap.length; fi += 2) {
        var fx = fOrigX + fap[fi] * fhScale;
        var fy = fOrigY + fap[fi + 1] * fhScale;
        fPts[fi] = fx;
        fPts[fi + 1] = fy;
        if (fx < fMinX) fMinX = fx;
        if (fy < fMinY) fMinY = fy;
        if (fx > fMaxX) fMaxX = fx;
        if (fy > fMaxY) fMaxY = fy;
      }

      if (fMaxX < -40 || fMinX > canvasW + 40 || fMaxY < -40 || fMinY > canvasH + 40) {
        return null;
      }
      return {
        sketch: sketch,
        canvasPts: fPts,
        width: Math.max(0.8, baseWidth * fhScale),
        bbox: { minX: fMinX, minY: fMinY, maxX: fMaxX, maxY: fMaxY }
      };
    }

    // 2e. Legacy already-saved sketches (no anchor.kind): column-aware uniform scale & safe horizontal clamp
    if (!Array.isArray(sketch.anchorPoints) || sketch.anchorPoints.length < 2) {
      return null;
    }

    var live = resolveLiveAnchor(sketch, frameCache, cur, { onlyVisible: cur.pageMode === 'paginated' });
    if (!live) return null;

    if (cur.pageMode === 'paginated') {
      if (live.ax < vpRect.left - 24 || live.ax > vpRect.right + 24) {
        return null;
      }
    }

    var ap = sketch.anchorPoints;
    var apMinX = Infinity, apMinY = Infinity, apMaxX = -Infinity, apMaxY = -Infinity;
    for (var a = 0; a < ap.length; a += 2) {
      if (ap[a] < apMinX) apMinX = ap[a];
      if (ap[a + 1] < apMinY) apMinY = ap[a + 1];
      if (ap[a] > apMaxX) apMaxX = ap[a];
      if (ap[a + 1] > apMaxY) apMaxY = ap[a + 1];
    }

    var legCol = getColumnBoundsAtX(cur, live.ax);
    var legColScale = legCol.width / Math.max(100, Number(anchor.colWidth) || legCol.width);
    var legRawW = Math.max(1, apMaxX - apMinX);
    var legRawH = Math.max(1, apMaxY - apMinY);
    var legVisVpH = cur.pageMode === 'scroll'
      ? Math.max(240, state.stageEl ? state.stageEl.clientHeight : cur.vpH)
      : Math.max(120, cur.vpH);
    var legFitX = (legCol.width - 12) / legRawW;
    var legFitY = (legVisVpH - 24) / legRawH;
    var scale = clamp(Math.min(Math.max(legColScale, fontScale * 0.72), legFitX, legFitY), 0.28, 1.32);

    var projMinX = live.ax + apMinX * scale;
    var projMaxX = live.ax + apMaxX * scale;
    var shiftX = 0;
    if (projMaxX > legCol.right + 6) {
      shiftX = (legCol.right + 6) - projMaxX;
    }
    if (projMinX + shiftX < legCol.left - 6) {
      shiftX = (legCol.left - 6) - projMinX;
    }

    var pts = new Array(ap.length);
    var rMinX = Infinity, rMinY = Infinity, rMaxX = -Infinity, rMaxY = -Infinity;
    var origX = live.ax + shiftX - canvasRect.left;
    var origY = live.ay - canvasRect.top;

    for (var j = 0; j < ap.length; j += 2) {
      var rx = origX + ap[j] * scale;
      var ry = origY + ap[j + 1] * scale;
      pts[j] = rx;
      pts[j + 1] = ry;
      if (rx < rMinX) rMinX = rx;
      if (ry < rMinY) rMinY = ry;
      if (rx > rMaxX) rMaxX = rx;
      if (ry > rMaxY) rMaxY = ry;
    }

    if (rMaxX < -40 || rMinX > canvasW + 40 || rMaxY < -40 || rMinY > canvasH + 40) {
      return null;
    }

    return {
      sketch: sketch,
      canvasPts: pts,
      width: Math.max(0.8, baseWidth * scale),
      bbox: { minX: rMinX, minY: rMinY, maxX: rMaxX, maxY: rMaxY }
    };
  }

  function scheduleRender() {
    if (!state.mounted || state.rafId) return;
    state.rafId = global.requestAnimationFrame(function () {
      state.rafId = 0;
      renderNow();
    });
  }

  function renderNow() {
    if (!state.mounted || !dom.canvas || !dom.ctx2d) return;

    var cm = ensureCanvasMetrics();
    if (!cm) return;

    var ctx2d = dom.ctx2d;
    ctx2d.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);
    ctx2d.clearRect(0, 0, cm.cssW, cm.cssH);

    state.renderedStrokes = [];

    var readerCtx = getContext();
    if (!state.bookId || !readerCtx.open) return;

    var themeId = (readerCtx.settings && readerCtx.settings.theme) || state.theme || 'paper';
    state.theme = themeId;
    var dark = isDarkTheme(themeId);

    if (!state.showSketches) {
      updateHiddenPill();
      syncDockClearOnly();
      return;
    }

    var cur = getCurrentLayoutMetrics(readerCtx);
    var chIdx = Number(readerCtx.chapterIndex) || 0;

    // Account for mid-transition transform in paginated mode so reflowed strokes never jump
    var transitionDeltaX = 0;
    if (cur.pageMode === 'paginated' && cur.pageStep > 0) {
      var expectedLeft = cur.vpRect.left - cur.pageIndex * cur.pageStep;
      var diff = expectedLeft - cur.contentRect.left;
      if (Math.abs(diff) > 2) {
        transitionDeltaX = diff;
      }
    }

    var frameCache = {
      textCollected: null,
      blocks: null,
      paginatedTransitionDeltaX: transitionDeltaX
    };

    var hlQueue = [];
    var penQueue = [];

    for (var i = 0; i < state.sketches.length; i++) {
      var sk = state.sketches[i];
      if (!sk || sk.chapterIndex !== chIdx) continue;
      var projected = projectSketchToCanvas(sk, cur, cm.rect, frameCache);
      if (!projected) continue;
      state.renderedStrokes.push(projected);
      if (sk.tool === 'highlighter') {
        hlQueue.push(projected);
      } else {
        penQueue.push(projected);
      }
    }

    // Active pulse check
    var pulseWave = 0;
    var pulseId = null;
    if (state.pulse) {
      var elapsed = performance.now() - state.pulse.startTime;
      if (elapsed < state.pulse.duration) {
        var progress = elapsed / state.pulse.duration;
        pulseWave = Math.sin(progress * Math.PI) * (0.65 + 0.35 * Math.sin(progress * Math.PI * 4));
        pulseWave = clamp(pulseWave, 0, 1);
        pulseId = state.pulse.sketchId;
      } else {
        state.pulse = null;
      }
    }

    // Pass 1: Highlighter strokes (underneath pen ink)
    for (var h = 0; h < hlQueue.length; h++) {
      var hItem = hlQueue[h];
      var hColor = resolveStrokeColor(hItem.sketch.color, themeId);
      var hAlpha = Number(hItem.sketch.alpha) || state.highlighterAlpha || 0.34;
      var hGeom = hItem.multiSegments || hItem.canvasPts;
      if (pulseId && hItem.sketch.id === pulseId) {
        drawPulseHalo(ctx2d, hGeom, hColor, hItem.width, pulseWave);
      }
      drawHighlighterStroke(ctx2d, cm, hGeom, hColor, hItem.width, hAlpha, dark);
    }

    // Pass 2: Pen strokes (crisp on top)
    ctx2d.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);
    for (var p = 0; p < penQueue.length; p++) {
      var pItem = penQueue[p];
      var pColor = resolveStrokeColor(pItem.sketch.color, themeId);
      var pSegs = pItem.multiSegments || [pItem.canvasPts];
      if (pulseId && pItem.sketch.id === pulseId) {
        drawPulseHalo(ctx2d, pSegs, pColor, pItem.width, pulseWave);
      }
      for (var ps = 0; ps < pSegs.length; ps++) {
        strokeSmooth(ctx2d, pSegs[ps], pColor, pItem.width, 1);
      }
    }

    // Pass 3: Live in-progress stroke
    if (state.activeStrokePoints && state.activeStrokePoints.length >= 2) {
      var livePts = new Array(state.activeStrokePoints.length);
      for (var m = 0; m < state.activeStrokePoints.length; m += 2) {
        livePts[m] = state.activeStrokePoints[m] - cm.rect.left;
        livePts[m + 1] = state.activeStrokePoints[m + 1] - cm.rect.top;
      }
      var activeColorKey = state.color === 'custom' ? state.customColor : state.color;
      var activeColorHex = resolveStrokeColor(activeColorKey, themeId);
      if (state.tool === 'highlighter') {
        drawHighlighterStroke(ctx2d, cm, livePts, activeColorHex, state.highlighterWidth, state.highlighterAlpha, dark);
      } else if (state.tool === 'pen') {
        ctx2d.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);
        strokeSmooth(ctx2d, livePts, activeColorHex, state.penWidth, 1);
      }
    }

    // Pass 4: Subtle eraser cursor indicator while erasing
    if (state.drawMode && state.tool === 'eraser' && state.eraserCursor) {
      ctx2d.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.arc(state.eraserCursor.x, state.eraserCursor.y, state.eraserCursor.r, 0, Math.PI * 2);
      ctx2d.fillStyle = dark ? 'rgba(232, 224, 210, 0.14)' : 'rgba(44, 62, 50, 0.10)';
      ctx2d.fill();
      ctx2d.lineWidth = 1.5;
      ctx2d.strokeStyle = dark ? 'rgba(232, 224, 210, 0.72)' : 'rgba(44, 62, 50, 0.58)';
      ctx2d.stroke();
      ctx2d.restore();
    }

    syncDockClearOnly();

    if (state.pulse) {
      scheduleRender();
    }
  }

  function syncDockClearOnly() {
    if (!dom.clearBtn || !state.drawMode) return;
    var target = getClearTargetSketches();
    dom.clearBtn.disabled = target.sketches.length === 0;
    if (!state.clearConfirmPending && dom.clearBtnLabel) {
      dom.clearBtnLabel.textContent = target.label;
      dom.clearBtn.title = target.label;
    }
  }

  /* ---------- Eraser Hit-Testing ---------- */
  function eraseAtCanvasPoint(cx, cy, prevPt) {
    if (!state.renderedStrokes.length) return;
    var removedNow = [];
    var removedIds = {};

    for (var i = 0; i < state.renderedStrokes.length; i++) {
      var item = state.renderedStrokes[i];
      if (!item || !item.sketch) continue;
      var hitR = Math.max(12, item.width * 0.5 + 8);
      var hitRSq = hitR * hitR;

      // Quick AABB check against eraser segment bounds
      var qMinX = prevPt ? Math.min(prevPt.x, cx) - hitR : cx - hitR;
      var qMaxX = prevPt ? Math.max(prevPt.x, cx) + hitR : cx + hitR;
      var qMinY = prevPt ? Math.min(prevPt.y, cy) - hitR : cy - hitR;
      var qMaxY = prevPt ? Math.max(prevPt.y, cy) + hitR : cy + hitR;

      if (item.bbox.maxX < qMinX || item.bbox.minX > qMaxX ||
          item.bbox.maxY < qMinY || item.bbox.minY > qMaxY) {
        continue;
      }

      var segList = item.multiSegments || [item.canvasPts];
      var hit = false;
      for (var s = 0; s < segList.length && !hit; s++) {
        var pts = segList[s];
        if (!pts || pts.length < 2) continue;
        if (pts.length === 2) {
          var dSq = prevPt
            ? pointToSegmentDistSq(pts[0], pts[1], prevPt.x, prevPt.y, cx, cy)
            : ((pts[0] - cx) * (pts[0] - cx) + (pts[1] - cy) * (pts[1] - cy));
          hit = dSq <= hitRSq;
        } else {
          for (var j = 0; j < pts.length - 2; j += 2) {
            var x1 = pts[j], y1 = pts[j + 1];
            var x2 = pts[j + 2], y2 = pts[j + 3];
            if (prevPt) {
              if (segmentsIntersectOrClose(prevPt.x, prevPt.y, cx, cy, x1, y1, x2, y2, hitRSq)) {
                hit = true;
                break;
              }
            } else if (pointToSegmentDistSq(cx, cy, x1, y1, x2, y2) <= hitRSq) {
              hit = true;
              break;
            }
          }
        }
      }

      if (hit) {
        removedNow.push(item.sketch);
        removedIds[item.sketch.id] = true;
      }
    }

    if (removedNow.length) {
      state.sketches = state.sketches.filter(function (sk) { return sk && !removedIds[sk.id]; });
      state.renderedStrokes = state.renderedStrokes.filter(function (item) {
        return item && item.sketch && !removedIds[item.sketch.id];
      });
      for (var k = 0; k < removedNow.length; k++) {
        state.erasedInGesture.push(removedNow[k]);
      }
      scheduleRender();
    }
  }

  /* ---------- Unified Pointer Events, Palm Rejection & 2-Finger Gestures ---------- */
  function countActiveTouchPointers() {
    var count = 0;
    state.activePointers.forEach(function (info) {
      if (info && info.pointerType === 'touch') count++;
    });
    return count;
  }

  function getTwoTouchMidpoint() {
    var sumX = 0, sumY = 0, count = 0;
    state.activePointers.forEach(function (info) {
      if (info && info.pointerType === 'touch' && count < 2) {
        sumX += info.lastX;
        sumY += info.lastY;
        count++;
      }
    });
    if (count < 2) return null;
    return { x: sumX * 0.5, y: sumY * 0.5 };
  }

  function cancelActiveStroke() {
    state.activePointerId = null;
    state.activeStrokePoints = null;
    state.activeStrokeStartTime = 0;
    state.lastEraserCanvasPt = null;
    state.eraserCursor = null;
    scheduleRender();
  }

  function handleCanvasPointerDown(e) {
    if (!state.drawMode || !state.bookId) return;
    // Ignore non-primary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    clearBrowserSelection();
    e.preventDefault();
    e.stopPropagation();
    pingActivity();
    resetClearConfirm();

    var now = Date.now();

    // Apple Pencil / stylus palm rejection
    if (e.pointerType === 'pen') {
      state.activePenPointerId = e.pointerId;
      state.lastPenTimestamp = now;
      // Cancel nascent accidental palm touch stroke if it just started
      if (state.activePointerId !== null && state.activeStrokePoints && (now - state.activeStrokeStartTime) < 160) {
        var prevInfo = state.activePointers.get(state.activePointerId);
        if (prevInfo && prevInfo.pointerType === 'touch') {
          cancelActiveStroke();
        }
      }
    } else if (e.pointerType === 'touch') {
      if (state.activePenPointerId !== null || (now - state.lastPenTimestamp) < 350) {
        return;
      }
    }

    state.activePointers.set(e.pointerId, {
      pointerType: e.pointerType || 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startTime: now
    });

    try {
      dom.canvas.setPointerCapture(e.pointerId);
    } catch (err) {}

    // Check 2-finger touch gesture (page turn / scroll while in draw mode)
    if (e.pointerType === 'touch' && countActiveTouchPointers() >= 2) {
      // Cancel nascent stroke (<120ms or tiny dot) so 2-finger gesture never leaves stray dots
      if (state.activeStrokePoints) {
        var elapsed = now - state.activeStrokeStartTime;
        var ptCount = state.activeStrokePoints.length / 2;
        if (elapsed < 120 || ptCount <= 4) {
          cancelActiveStroke();
        } else {
          finalizeActiveStroke();
        }
      }
      var mid = getTwoTouchMidpoint();
      if (mid) {
        state.twoFinger.active = true;
        state.twoFinger.startMidX = mid.x;
        state.twoFinger.startMidY = mid.y;
        state.twoFinger.lastMidX = mid.x;
        state.twoFinger.lastMidY = mid.y;
        state.twoFinger.totalDx = 0;
        state.twoFinger.totalDy = 0;
        state.twoFinger.handled = false;
      }
      return;
    }

    if (state.twoFinger.active) return;

    // Auto-reveal sketches if user begins drawing while hidden
    if (!state.showSketches && state.tool !== 'eraser') {
      setVisible(true);
      notifyToast('已自动显示手绘涂画', 'info');
    }

    state.activePointerId = e.pointerId;
    state.activeStrokeStartTime = now;

    if (state.tool === 'eraser') {
      state.erasedInGesture = [];
      var rect = dom.canvas.getBoundingClientRect();
      var cx = e.clientX - rect.left;
      var cy = e.clientY - rect.top;
      state.eraserCursor = { x: cx, y: cy, r: 14 };
      state.lastEraserCanvasPt = { x: cx, y: cy };
      eraseAtCanvasPoint(cx, cy, null);
      scheduleRender();
    } else {
      state.activeStrokePoints = [e.clientX, e.clientY];
      scheduleRender();
    }
  }

  function handleCanvasPointerMove(e) {
    if (!state.drawMode || !state.bookId) return;

    var info = state.activePointers.get(e.pointerId);
    if (info) {
      info.lastX = e.clientX;
      info.lastY = e.clientY;
    }

    // Hover eraser cursor for mouse/stylus even before pointerdown
    if (state.tool === 'eraser' && state.activePointerId === null && !state.twoFinger.active && e.pointerType !== 'touch') {
      var hoverRect = dom.canvas.getBoundingClientRect();
      state.eraserCursor = { x: e.clientX - hoverRect.left, y: e.clientY - hoverRect.top, r: 14 };
      scheduleRender();
    }

    // 2-finger gesture active
    if (state.twoFinger.active) {
      e.preventDefault();
      var mid = getTwoTouchMidpoint();
      if (!mid) return;
      var stepDx = mid.x - state.twoFinger.lastMidX;
      var stepDy = mid.y - state.twoFinger.lastMidY;
      state.twoFinger.lastMidX = mid.x;
      state.twoFinger.lastMidY = mid.y;
      state.twoFinger.totalDx += stepDx;
      state.twoFinger.totalDy += stepDy;

      var ctx = getContext();
      var pageMode = (ctx.settings && ctx.settings.pageMode) || 'paginated';
      if (pageMode === 'scroll' && Math.abs(stepDy) > 0.5) {
        if (state.callbacks && typeof state.callbacks.onScrollBy === 'function') {
          state.callbacks.onScrollBy(-stepDy);
        }
        scheduleRender();
      }
      return;
    }

    if (state.activePointerId !== e.pointerId) return;
    e.preventDefault();

    if (e.pointerType === 'pen') {
      state.lastPenTimestamp = Date.now();
    }

    if (state.tool === 'eraser') {
      var rect = dom.canvas.getBoundingClientRect();
      var cx = e.clientX - rect.left;
      var cy = e.clientY - rect.top;
      state.eraserCursor = { x: cx, y: cy, r: 14 };
      eraseAtCanvasPoint(cx, cy, state.lastEraserCanvasPt);
      state.lastEraserCanvasPt = { x: cx, y: cy };
      scheduleRender();
      return;
    }

    if (!state.activeStrokePoints) return;

    var samples = null;
    if (typeof e.getCoalescedEvents === 'function') {
      try {
        samples = e.getCoalescedEvents();
      } catch (err) {
        samples = null;
      }
    }
    var list = (samples && samples.length) ? samples : [e];
    var pts = state.activeStrokePoints;
    for (var i = 0; i < list.length; i++) {
      var sx = list[i].clientX;
      var sy = list[i].clientY;
      var lx = pts[pts.length - 2];
      var ly = pts[pts.length - 1];
      var dx = sx - lx;
      var dy = sy - ly;
      if (dx * dx + dy * dy >= 2.25) {
        pts.push(sx, sy);
      }
    }
    scheduleRender();
  }

  function finalizeActiveStroke() {
    var rawPts = state.activeStrokePoints;
    state.activePointerId = null;
    state.activeStrokePoints = null;
    state.activeStrokeStartTime = 0;

    if (!rawPts || rawPts.length < 2) {
      scheduleRender();
      return;
    }

    var simplified = simplifyStrokePoints(rawPts);
    if (simplified.length < 2) {
      scheduleRender();
      return;
    }

    var sketch = buildSketchFromClientPoints(simplified);
    if (!sketch.bookId) {
      scheduleRender();
      return;
    }

    state.sketches.push(sketch);
    pushUndo({ type: 'add', sketches: [sketch] });
    scheduleRender();
    updateHiddenPill();

    storageSaveSketch(sketch).then(function () {
      notifySketchesChanged();
    });
  }

  function finalizeEraserGesture() {
    state.activePointerId = null;
    state.lastEraserCanvasPt = null;
    if (state.erasedInGesture.length > 0) {
      var erased = state.erasedInGesture.slice();
      state.erasedInGesture = [];
      pushUndo({ type: 'erase', sketches: erased });
      updateHiddenPill();
      var ids = erased.map(function (sk) { return sk.id; });
      storageDeleteSketchesBatch(ids).then(function () {
        notifySketchesChanged();
      });
    }
    scheduleRender();
  }

  function finishTwoFingerIfEnding() {
    if (!state.twoFinger.active) return;
    if (!state.twoFinger.handled) {
      var ctx = getContext();
      var pageMode = (ctx.settings && ctx.settings.pageMode) || 'paginated';
      if (pageMode === 'paginated') {
        var dx = state.twoFinger.totalDx;
        var dy = state.twoFinger.totalDy;
        if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          state.twoFinger.handled = true;
          if (state.callbacks && typeof state.callbacks.onNavigatePage === 'function') {
            state.callbacks.onNavigatePage(dx < 0 ? 1 : -1);
          }
        }
      }
    }
    if (countActiveTouchPointers() === 0) {
      state.twoFinger.active = false;
      state.twoFinger.handled = false;
    }
  }

  function handleCanvasPointerUp(e) {
    state.activePointers.delete(e.pointerId);
    if (state.activePenPointerId === e.pointerId) {
      state.activePenPointerId = null;
      state.lastPenTimestamp = Date.now();
    }

    try {
      if (dom.canvas.hasPointerCapture && dom.canvas.hasPointerCapture(e.pointerId)) {
        dom.canvas.releasePointerCapture(e.pointerId);
      }
    } catch (err) {}

    if (state.twoFinger.active) {
      finishTwoFingerIfEnding();
      return;
    }

    if (state.activePointerId !== e.pointerId) return;

    if (state.tool === 'eraser') {
      if (e.pointerType === 'touch') state.eraserCursor = null;
      finalizeEraserGesture();
    } else {
      finalizeActiveStroke();
    }
  }

  function handleCanvasPointerCancel(e) {
    state.activePointers.delete(e.pointerId);
    if (state.activePenPointerId === e.pointerId) {
      state.activePenPointerId = null;
    }
    if (state.twoFinger.active) {
      if (countActiveTouchPointers() === 0) {
        state.twoFinger.active = false;
        state.twoFinger.handled = false;
      }
      return;
    }
    if (state.activePointerId === e.pointerId) {
      if (state.tool === 'eraser') {
        state.eraserCursor = null;
        finalizeEraserGesture();
      } else {
        cancelActiveStroke();
      }
    }
  }

  function handleCanvasLostCapture(e) {
    if (state.activePointerId === e.pointerId) {
      handleCanvasPointerUp(e);
    }
  }

  /* ---------- Public Lifecycle & Navigation API ---------- */
  function applySettingsInternal(settings, isInitialOpen) {
    var s = settings || {};
    var defaults = getDrawDefaults();
    var map = getColorsMap();

    if (typeof s.theme === 'string' && s.theme) {
      state.theme = s.theme;
    }
    if (typeof s.showSketches === 'boolean') {
      state.showSketches = s.showSketches;
    }
    if ((isInitialOpen || state.tool !== 'eraser') && (s.drawTool === 'pen' || s.drawTool === 'highlighter')) {
      state.tool = s.drawTool;
    }
    if (isValidHex(s.drawCustomColor)) {
      state.customColor = s.drawCustomColor;
    }
    if (typeof s.drawColor === 'string') {
      if (s.drawColor === 'custom' || map[s.drawColor]) {
        state.color = s.drawColor;
      } else if (isValidHex(s.drawColor)) {
        state.customColor = s.drawColor;
        state.color = 'custom';
      }
    }
    if (typeof s.drawPenWidth === 'number' && !isNaN(s.drawPenWidth)) {
      state.penWidth = clamp(round1(s.drawPenWidth), TOOL_WIDTH_CONFIG.pen.min, TOOL_WIDTH_CONFIG.pen.max);
    }
    if (typeof s.drawHighlighterWidth === 'number' && !isNaN(s.drawHighlighterWidth)) {
      state.highlighterWidth = clamp(Math.round(s.drawHighlighterWidth), TOOL_WIDTH_CONFIG.highlighter.min, TOOL_WIDTH_CONFIG.highlighter.max);
    }
    state.highlighterAlpha = Number(defaults.highlighterAlpha) || 0.34;
  }

  function openBook(bookId, sketchesArray, settings) {
    state.bookId = String(bookId || '');
    state.sketches = Array.isArray(sketchesArray) ? sketchesArray.slice() : [];
    state.undoStack = [];
    state.redoStack = [];
    state.activePointers.clear();
    state.activePointerId = null;
    state.activeStrokePoints = null;
    state.activePenPointerId = null;
    state.erasedInGesture = [];
    state.eraserCursor = null;
    state.pulse = null;
    state.twoFinger.active = false;
    state.dockCollapsed = false;
    resetClearConfirm();

    var defaults = getDrawDefaults();
    state.tool = defaults.tool || 'pen';
    state.color = defaults.color || 'ink';
    state.customColor = defaults.customColor || '#c64b3c';
    state.penWidth = defaults.penWidth || 2.8;
    state.highlighterWidth = defaults.highlighterWidth || 18;
    state.showSketches = defaults.showSketches !== false;

    applySettingsInternal(settings, true);

    if (state.drawMode) {
      setDrawMode(false);
    } else {
      syncDockUI();
    }
    updateHiddenPill();
    onLayoutUpdated();
  }

  function closeBook() {
    clearTimeout(state.postTransitionTimer);
    clearTimeout(state.pulseRetryTimer);
    clearTimeout(state.widthPersistTimer);
    state.postTransitionTimer = null;
    state.pulseRetryTimer = null;
    state.widthPersistTimer = null;
    resetClearConfirm();

    if (state.drawMode) {
      setDrawMode(false);
    }

    state.bookId = '';
    state.sketches = [];
    state.undoStack = [];
    state.redoStack = [];
    state.renderedStrokes = [];
    state.activePointers.clear();
    state.activePointerId = null;
    state.activeStrokePoints = null;
    state.activePenPointerId = null;
    state.erasedInGesture = [];
    state.eraserCursor = null;
    state.pulse = null;
    state.twoFinger.active = false;
    state.dockCollapsed = false;

    if (dom.ctx2d && dom.canvas) {
      dom.ctx2d.setTransform(1, 0, 0, 1, 0, 0);
      dom.ctx2d.clearRect(0, 0, dom.canvas.width, dom.canvas.height);
    }
    syncDockUI();
    updateHiddenPill();
  }

  function setSketches(sketchesArray) {
    state.sketches = Array.isArray(sketchesArray) ? sketchesArray.slice() : [];
    scheduleRender();
    syncDockUI();
    updateHiddenPill();
  }

  function setDrawMode(active) {
    var next = Boolean(active);
    if (next && !state.bookId) return false;
    var changed = state.drawMode !== next;
    state.drawMode = next;

    if (next) {
      clearBrowserSelection();
    } else {
      cancelActiveStroke();
      state.activePointers.clear();
      state.twoFinger.active = false;
      state.dockCollapsed = false;
      resetClearConfirm();
    }

    syncDockUI();
    updateHiddenPill();
    scheduleRender();

    if (changed && state.callbacks && typeof state.callbacks.onModeChange === 'function') {
      try {
        state.callbacks.onModeChange(state.drawMode);
      } catch (e) {}
    }
    return state.drawMode;
  }

  function toggleDrawMode() {
    return setDrawMode(!state.drawMode);
  }

  function isDrawMode() {
    return Boolean(state.drawMode);
  }

  function setVisible(visible) {
    var next = Boolean(visible);
    var changed = state.showSketches !== next;
    state.showSketches = next;
    syncDockUI();
    updateHiddenPill();
    scheduleRender();
    if (changed) {
      patchSettings({ showSketches: state.showSketches });
    }
    return state.showSketches;
  }

  function isVisible() {
    return Boolean(state.showSketches);
  }

  function onLayoutUpdated() {
    if (!state.mounted) return;
    scheduleRender();
    updateHiddenPill();

    // Ensure reflowed strokes settle cleanly after paginated 240ms CSS slide transition
    var ctx = getContext();
    if (ctx && ctx.open && ctx.settings && ctx.settings.pageMode === 'paginated') {
      clearTimeout(state.postTransitionTimer);
      state.postTransitionTimer = setTimeout(function () {
        state.postTransitionTimer = null;
        if (state.bookId) {
          scheduleRender();
        }
      }, 280);
    }
  }

  function onThemeOrSettingsUpdated(settings) {
    applySettingsInternal(settings, false);
    syncDockUI();
    updateHiddenPill();
    scheduleRender();
  }

  function startPulse(sketchId) {
    if (!sketchId) return;
    state.pulse = {
      sketchId: sketchId,
      startTime: performance.now(),
      duration: PULSE_DURATION_MS
    };
    scheduleRender();
  }

  function focusSketchInCurrentChapter(sketch) {
    if (!sketch || !state.mounted || !state.bookId) {
      return { found: false, pageIndex: null, element: null, charOffset: -1 };
    }

    if (!state.showSketches) {
      setVisible(true);
    }

    var ctx = getContext();
    var cur = getCurrentLayoutMetrics(ctx);
    var target = {
      found: false,
      pageIndex: null,
      element: null,
      charOffset: (sketch.anchor && typeof sketch.anchor.charOffset === 'number') ? sketch.anchor.charOffset : -1,
      scrollTop: null
    };

    // 1. Exact-layout fast path
    if (sketch.layout && isExactLayoutMatch(sketch.layout, cur)) {
      if (cur.pageMode === 'paginated') {
        target.pageIndex = clamp(Math.round(Number(sketch.layout.pageIndex) || 0), 0, Math.max(0, cur.totalPages - 1));
        target.found = true;
      } else if (Array.isArray(sketch.pagePoints) && sketch.pagePoints.length >= 2) {
        var sumNy = 0, cnt = 0;
        for (var i = 1; i < sketch.pagePoints.length; i += 2) {
          sumNy += sketch.pagePoints[i];
          cnt++;
        }
        var avgNy = cnt ? sumNy / cnt : 0;
        var stageRect = state.stageEl.getBoundingClientRect();
        var contentTopInStage = (cur.contentRect.top - stageRect.top) + state.stageEl.scrollTop;
        target.scrollTop = Math.max(0, Math.round(contentTopInStage + avgNy * cur.vpW - state.stageEl.clientHeight * 0.42));
        target.found = true;
      }
    }

    // 2. Semantic live anchor resolution (reflow fallback)
    if (!target.found) {
      var frameCache = { textCollected: null, blocks: null, paginatedTransitionDeltaX: 0 };
      var live = resolveLiveAnchor(sketch, frameCache, cur, { onlyVisible: false });
      if (live) {
        target.found = true;
        if (cur.pageMode === 'paginated') {
          if (cur.pageStep > 0 && live.rect) {
            var offsetInContent = live.rect.left - cur.contentRect.left;
            target.pageIndex = clamp(Math.floor((offsetInContent + 2) / cur.pageStep), 0, Math.max(0, cur.totalPages - 1));
          }
          // Only pass element when we didn't get a more exact pageIndex from caret rect
          if (target.pageIndex === null && live.element && state.contentEl.contains(live.element)) {
            target.element = live.element;
          }
        } else {
          if (live.rect) {
            var sRect = state.stageEl.getBoundingClientRect();
            target.scrollTop = Math.max(0, Math.round((live.rect.top - sRect.top) + state.stageEl.scrollTop - state.stageEl.clientHeight * 0.42));
          } else if (live.element && state.contentEl.contains(live.element)) {
            target.element = live.element;
          }
        }
      } else if (sketch.layout && typeof sketch.layout.pageIndex === 'number' && cur.pageMode === 'paginated') {
        // Graceful fallback to stored pageIndex clamped to current totalPages
        target.pageIndex = clamp(Math.round(sketch.layout.pageIndex), 0, Math.max(0, cur.totalPages - 1));
        target.found = true;
      }
    }

    if (target.found && state.callbacks && typeof state.callbacks.onScrollToTarget === 'function') {
      try {
        state.callbacks.onScrollToTarget({
          pageIndex: target.pageIndex,
          element: target.element,
          scrollTop: target.scrollTop
        });
      } catch (e) {}
    }

    // Begin soft highlight halo pulse once view settles
    startPulse(sketch.id);
    clearTimeout(state.pulseRetryTimer);
    state.pulseRetryTimer = setTimeout(function () {
      state.pulseRetryTimer = null;
      if (state.bookId) {
        startPulse(sketch.id);
      }
    }, 60);

    return target;
  }

  function deleteChapterSketches(chapterIndex) {
    var chIdx = Number(chapterIndex) || 0;
    var removed = state.sketches.filter(function (sk) {
      return sk && sk.chapterIndex === chIdx;
    });
    if (!removed.length) return Promise.resolve(0);

    state.sketches = state.sketches.filter(function (sk) {
      return sk && sk.chapterIndex !== chIdx;
    });
    pushUndo({ type: 'erase', sketches: removed });
    scheduleRender();
    syncDockUI();
    updateHiddenPill();

    return storageClearChapterSketches(state.bookId, chIdx).then(function () {
      notifySketchesChanged();
      return removed.length;
    });
  }

  function deleteSketchById(sketchId) {
    if (!sketchId) return Promise.resolve(false);
    var removed = state.sketches.filter(function (sk) { return sk && sk.id === sketchId; });
    if (!removed.length) return Promise.resolve(false);

    state.sketches = state.sketches.filter(function (sk) { return sk && sk.id !== sketchId; });
    pushUndo({ type: 'erase', sketches: removed });
    scheduleRender();
    syncDockUI();
    updateHiddenPill();

    return storageDeleteSketch(sketchId).then(function () {
      notifySketchesChanged();
      return true;
    });
  }

  function clearBookSketches() {
    if (!state.sketches.length) return Promise.resolve(0);
    var removed = state.sketches.slice();
    state.sketches = [];
    pushUndo({ type: 'erase', sketches: removed });
    scheduleRender();
    syncDockUI();
    updateHiddenPill();

    return storageClearBookSketches(state.bookId).then(function () {
      notifySketchesChanged();
      return removed.length;
    });
  }

  function getChapterSketchGroups() {
    var byChapter = new Map();
    for (var i = 0; i < state.sketches.length; i++) {
      var sk = state.sketches[i];
      if (!sk) continue;
      var chIdx = Number(sk.chapterIndex) || 0;
      var group = byChapter.get(chIdx);
      if (!group) {
        group = {
          chapterIndex: chIdx,
          chapterTitle: sk.chapterTitle || ('第 ' + (chIdx + 1) + ' 章'),
          count: 0,
          latestAt: '',
          sampleExcerpt: '',
          firstSketchId: sk.id || '',
          firstSketch: sk,
          sketches: []
        };
        byChapter.set(chIdx, group);
      }
      group.sketches.push(sk);
      group.count++;
      if (sk.chapterTitle && (!group.chapterTitle || group.chapterTitle === '第 ' + (chIdx + 1) + ' 章')) {
        group.chapterTitle = sk.chapterTitle;
      }
      var ts = sk.updatedAt || sk.createdAt || '';
      if (ts && ts > group.latestAt) {
        group.latestAt = ts;
      }
      if (!group.sampleExcerpt && sk.anchor && sk.anchor.excerpt) {
        group.sampleExcerpt = sk.anchor.excerpt;
      }
    }

    var groups = Array.from(byChapter.values()).sort(function (a, b) {
      return a.chapterIndex - b.chapterIndex;
    });

    for (var g = 0; g < groups.length; g++) {
      groups[g].sketches.sort(function (a, b) {
        return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
      });
      groups[g].firstSketch = groups[g].sketches[0] || null;
      groups[g].firstSketchId = groups[g].firstSketch ? groups[g].firstSketch.id : '';
    }
    return groups;
  }

  function isTextEntryTarget(el) {
    if (!el) return false;
    if (el.nodeType === Node.TEXT_NODE) {
      el = el.parentElement;
      if (!el) return false;
    }
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      var type = String(el.type || 'text').toLowerCase();
      return type !== 'range' && type !== 'color' && type !== 'button' && type !== 'checkbox' && type !== 'radio' && type !== 'submit' && type !== 'reset';
    }
    return false;
  }

  function handleKeyDown(e) {
    if (!state.mounted || !state.bookId || !e) return false;

    if (e.key === 'Escape' && state.drawMode) {
      e.preventDefault();
      setDrawMode(false);
      return true;
    }

    if (isTextEntryTarget(e.target)) return false;

    if ((e.ctrlKey || e.metaKey) && !e.altKey && state.drawMode) {
      var key = String(e.key || '').toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
        return true;
      }
      if ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) {
        e.preventDefault();
        redo();
        return true;
      }
    }

    return false;
  }

  /* ---------- Public Export ---------- */
  GroveRead.ReaderDraw = {
    mount: mount,
    openBook: openBook,
    closeBook: closeBook,
    setSketches: setSketches,
    setDrawMode: setDrawMode,
    toggleDrawMode: toggleDrawMode,
    isDrawMode: isDrawMode,
    setVisible: setVisible,
    isVisible: isVisible,
    onLayoutUpdated: onLayoutUpdated,
    onThemeOrSettingsUpdated: onThemeOrSettingsUpdated,
    focusSketchInCurrentChapter: focusSketchInCurrentChapter,
    jumpToSketch: focusSketchInCurrentChapter,
    deleteChapterSketches: deleteChapterSketches,
    deleteSketchById: deleteSketchById,
    clearBookSketches: clearBookSketches,
    getChapterSketchGroups: getChapterSketchGroups,
    handleKeyDown: handleKeyDown,
    undo: undo,
    redo: redo
  };
})(window);
