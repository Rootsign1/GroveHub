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

  function round4(n) {
    return Math.round(n * 10000) / 10000;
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
    winResize: null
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
    dom.canvas.addEventListener('contextmenu', function (e) {
      if (state.drawMode) e.preventDefault();
    });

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

  function hitTestCaretInContent(x, y) {
    if (!state.contentEl || !dom.canvas) return null;
    var prevPE = dom.canvas.style.pointerEvents;
    dom.canvas.style.pointerEvents = 'none';
    try {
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
        // If hit element node, find first child text node
        if (node.nodeType === Node.ELEMENT_NODE) {
          var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
          var firstText = walker.nextNode();
          if (firstText && (firstText.nodeValue || '').trim()) {
            return { node: firstText, offset: 0 };
          }
        }
      }
    } catch (e) {
      // ignore hit-test errors
    } finally {
      dom.canvas.style.pointerEvents = prevPE;
    }
    return null;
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

  function findNearestBlock(cx, cy) {
    if (!state.contentEl) return null;
    var blocks = state.contentEl.querySelectorAll(BLOCK_SELECTOR);
    var bestIdx = -1;
    var bestRect = null;
    var bestEl = null;
    var bestDistSq = Infinity;
    var bestArea = Infinity;

    for (var i = 0; i < blocks.length; i++) {
      var el = blocks[i];
      var r = el.getBoundingClientRect();
      if (!r || (r.width === 0 && r.height === 0)) continue;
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

    if (bestIdx === -1) return null;
    return { index: bestIdx, rect: bestRect, element: bestEl };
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
    var colWidth = isDual ? Math.round((vpW - 64) / 2) : vpW;

    return {
      pageMode: pageMode,
      isDual: isDual,
      pageIndex: pageMode === 'paginated' ? (Number(ctx.pageIndex) || 0) : 0,
      totalPages: pageMode === 'paginated' ? Math.max(1, Number(ctx.totalPages) || 1) : 1,
      pageStep: Number(ctx.pageStep) || 0,
      fontSize: Number(settings.fontSize) || 18,
      lineHeight: Number(settings.lineHeight) || 1.85,
      margin: settings.margin || 'medium',
      vpW: vpW,
      vpH: vpH,
      colWidth: Math.max(80, colWidth),
      vpRect: vpRect,
      contentRect: contentRect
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

    var cx = (minX + maxX) * 0.5;
    var cy = (minY + maxY) * 0.5;

    // 2. Semantic Anchor (caret first, then nearest visible block)
    var midIdx = Math.floor(simplifiedPts.length / 4) * 2;
    var probePoints = [
      [cx, cy],
      [simplifiedPts[0], simplifiedPts[1]],
      [simplifiedPts[midIdx] || cx, simplifiedPts[midIdx + 1] || cy],
      [clamp(cx, vpRect.left + 12, vpRect.right - 12), clamp(cy, vpRect.top + 12, vpRect.bottom - 12)]
    ];

    var caretHit = null;
    for (var p = 0; p < probePoints.length; p++) {
      caretHit = hitTestCaretInContent(probePoints[p][0], probePoints[p][1]);
      if (caretHit) break;
    }

    var charOffset = -1;
    var caretRect = null;
    if (caretHit) {
      charOffset = domPointToOffset(state.contentEl, caretHit.node, caretHit.offset);
      caretRect = getRangeRectForNodeOffset(caretHit.node, caretHit.offset);
    }

    var nearestBlock = findNearestBlock(cx, cy);
    var blockIndex = nearestBlock ? nearestBlock.index : -1;

    var ax, ay, originKind;
    if (caretRect && charOffset >= 0) {
      ax = caretRect.left;
      ay = caretRect.top;
      originKind = 'caret';
    } else if (nearestBlock && nearestBlock.rect) {
      ax = nearestBlock.rect.left;
      ay = nearestBlock.rect.top;
      originKind = 'block';
    } else {
      ax = vpRect.left;
      ay = metrics.pageMode === 'scroll' ? contentRect.top : vpRect.top;
      originKind = 'viewport';
    }

    var anchorPoints = new Array(simplifiedPts.length);
    for (var k = 0; k < simplifiedPts.length; k += 2) {
      anchorPoints[k] = round1(simplifiedPts[k] - ax);
      anchorPoints[k + 1] = round1(simplifiedPts[k + 1] - ay);
    }

    var excerpt = buildExcerpt(ctx.chapterPlainText, charOffset, nearestBlock && nearestBlock.element);
    var now = new Date().toISOString();
    var tool = state.tool === 'highlighter' ? 'highlighter' : 'pen';
    var chosenColor = state.color === 'custom' ? state.customColor : state.color;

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
      anchor: {
        blockIndex: blockIndex,
        charOffset: charOffset,
        excerpt: excerpt,
        originKind: originKind,
        fontSize: metrics.fontSize,
        colWidth: metrics.colWidth
      },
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

  function resolveLiveAnchor(sketch, frameCache) {
    var anchor = sketch && sketch.anchor;
    if (!anchor) return null;

    var txDeltaX = frameCache.paginatedTransitionDeltaX || 0;

    // 1. Caret charOffset anchor
    if (typeof anchor.charOffset === 'number' && anchor.charOffset >= 0) {
      if (!frameCache.textCollected) {
        frameCache.textCollected = collectTextNodes(state.contentEl);
      }
      var located = findTextNodeAtOffset(frameCache.textCollected.nodes, anchor.charOffset);
      if (located) {
        var r = getRangeRectForNodeOffset(located.node, located.offset);
        if (r && (r.width > 0 || r.height > 0)) {
          return {
            ax: r.left + txDeltaX,
            ay: r.top,
            rect: {
              left: r.left + txDeltaX,
              right: r.right + txDeltaX,
              top: r.top,
              bottom: r.bottom,
              width: r.width,
              height: r.height
            },
            element: located.node.parentElement,
            usedCaret: true
          };
        }
      }
    }

    // 2. Fallback to deterministic blockIndex
    if (typeof anchor.blockIndex === 'number' && anchor.blockIndex >= 0) {
      if (!frameCache.blocks) {
        frameCache.blocks = state.contentEl ? state.contentEl.querySelectorAll(BLOCK_SELECTOR) : [];
      }
      var el = frameCache.blocks[anchor.blockIndex];
      if (el) {
        var br = el.getBoundingClientRect();
        if (br && (br.width > 0 || br.height > 0)) {
          return {
            ax: br.left + txDeltaX,
            ay: br.top,
            rect: {
              left: br.left + txDeltaX,
              right: br.right + txDeltaX,
              top: br.top,
              bottom: br.bottom,
              width: br.width,
              height: br.height
            },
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

  function drawHighlighterStroke(mainCtx, cm, pts, colorHex, width, alpha, darkTheme) {
    // Render single stroke onto clean offscreen canvas at full opacity, then
    // blit at target alpha so self-overlaps stay crisp and never turn muddy.
    var offCtx = ensureOffscreenHlCanvas(cm.targetW, cm.targetH);
    if (!offCtx) {
      mainCtx.save();
      mainCtx.globalCompositeOperation = darkTheme ? 'source-over' : 'multiply';
      strokeSmooth(mainCtx, pts, colorHex, width, alpha);
      mainCtx.restore();
      return;
    }

    offCtx.setTransform(1, 0, 0, 1, 0, 0);
    offCtx.clearRect(0, 0, cm.targetW, cm.targetH);
    offCtx.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);
    strokeSmooth(offCtx, pts, colorHex, width, 1);

    mainCtx.save();
    mainCtx.setTransform(1, 0, 0, 1, 0, 0);
    mainCtx.globalAlpha = alpha;
    mainCtx.globalCompositeOperation = darkTheme ? 'source-over' : 'multiply';
    mainCtx.drawImage(state.hlCanvas, 0, 0);
    mainCtx.restore();
  }

  function drawPulseHalo(ctx, pts, colorHex, width, wave) {
    if (!pts || pts.length < 2 || wave <= 0.01) return;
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

    var kind = traceSmoothPath(ctx, pts);
    if (kind === 'dot') {
      ctx.beginPath();
      ctx.arc(pts[0], pts[1], Math.max(8, width * 0.5 + 8), 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'path') {
      ctx.stroke();
    }
    ctx.restore();
  }

  function projectSketchToCanvas(sketch, cur, canvasRect, frameCache) {
    var vpRect = cur.vpRect;
    var contentRect = cur.contentRect;
    var canvasW = canvasRect.width;
    var canvasH = canvasRect.height;

    // 1. Exact-layout fast path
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

      // Skip off-viewport strokes in scroll mode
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

    // 2. Reflow fallback path via semantic caret/block anchor
    if (!Array.isArray(sketch.anchorPoints) || sketch.anchorPoints.length < 2) {
      return null;
    }

    var live = resolveLiveAnchor(sketch, frameCache);
    if (!live) return null;

    // In paginated mode, ensure anchored text/block lives in the visible page's columns
    if (cur.pageMode === 'paginated') {
      if (live.ax < vpRect.left - 18 || live.ax > vpRect.right + 18) {
        return null;
      }
    }

    var anchorFontSize = (sketch.anchor && Number(sketch.anchor.fontSize)) || cur.fontSize;
    var scale = clamp(cur.fontSize / Math.max(10, anchorFontSize), 0.78, 1.32);

    var ap = sketch.anchorPoints;
    var pts = new Array(ap.length);
    var rMinX = Infinity, rMinY = Infinity, rMaxX = -Infinity, rMaxY = -Infinity;
    var origX = live.ax - canvasRect.left;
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

    var baseWidth = Number(sketch.width) || (sketch.tool === 'highlighter' ? 18 : 2.8);
    return {
      sketch: sketch,
      canvasPts: pts,
      width: baseWidth * scale,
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
      if (pulseId && hItem.sketch.id === pulseId) {
        drawPulseHalo(ctx2d, hItem.canvasPts, hColor, hItem.width, pulseWave);
      }
      drawHighlighterStroke(ctx2d, cm, hItem.canvasPts, hColor, hItem.width, hAlpha, dark);
    }

    // Pass 2: Pen strokes (crisp on top)
    ctx2d.setTransform(cm.dpr, 0, 0, cm.dpr, 0, 0);
    for (var p = 0; p < penQueue.length; p++) {
      var pItem = penQueue[p];
      var pColor = resolveStrokeColor(pItem.sketch.color, themeId);
      if (pulseId && pItem.sketch.id === pulseId) {
        drawPulseHalo(ctx2d, pItem.canvasPts, pColor, pItem.width, pulseWave);
      }
      strokeSmooth(ctx2d, pItem.canvasPts, pColor, pItem.width, 1);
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

      var pts = item.canvasPts;
      var hit = false;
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

      if (hit) {
        removedNow.push(item.sketch);
        removedIds[item.sketch.id] = true;
      }
    }

    if (removedNow.length) {
      state.sketches = state.sketches.filter(function (sk) { return sk && !removedIds[sk.id]; });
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

    if (!next) {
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
      var live = resolveLiveAnchor(sketch, frameCache);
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
