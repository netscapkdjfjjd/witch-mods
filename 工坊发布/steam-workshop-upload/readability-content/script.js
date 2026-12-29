(function (root, factory) {
  'use strict';
  var isCommonJS = typeof module === 'object' && module && module.exports;
  var nodeRequire = null;
  if (isCommonJS) { try { nodeRequire = require; } catch (_) { nodeRequire = null; } }
  var api = factory(root, isCommonJS, nodeRequire);
  function startWhenReady(instance, win) {
    if (!win || !win.document || win.WitchReadabilityNoAuto) return;
    var go = function () {
      try { instance.install((win.WitchReadabilityConfig && typeof win.WitchReadabilityConfig === 'object') ? win.WitchReadabilityConfig : {}); }
      catch (e) { instance._recordStartupError(e); }
    };
    if (win.document.body) go();
    else if (win.document.addEventListener) win.document.addEventListener('DOMContentLoaded', go);
  }
  if (isCommonJS) {
    module.exports = api;
    try { startWhenReady(api, root); } catch (_) {}
  } else {
    root.WitchReadability = api;
    try { startWhenReady(api, root); } catch (_) {}
  }
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (root, isCommonJS, nodeRequire) {
  'use strict';
  var VERSION = '0.3.5';
  var MOD_NAME = 'WitchReadability';
  var BATTLE_UI_ID = 22;
  // Read-only bindings, extracted from the installed game's native ui22 layout.
  // keys are component instance IDs from GUI_22.compsIDInfo (not array indexes).
  var SLOTS = [
    { key: 'hand1', label: '手牌 1', names: ['卡牌1','名字1','描述1','法力消耗1'], card: '157694251727_0.18877619093851283', fields: { name: '159144833911_0.14997062047838527', description: '159144833912_0.8057771837449836', cost: '159144833912_0.38251978615828053', keyword1: '159152640432_0.584517902256015', keyword2: '159152800066_0.23450129946765474' }, keywordBoxes: {}, masks: ['164933936526_0.689945883483851'] },
    { key: 'hand2', label: '手牌 2', names: ['卡牌2','名字2','描述2','法力消耗2'], card: '157694251727_0.8654473375380078', fields: { name: '159145322624_0.7091092363971896', description: '159145322624_0.11036043419068742', cost: '159145322625_0.5644686488847879', keyword1: '159154295376_0.5316132694606877', keyword2: '159154295377_0.7357056816662104' }, keywordBoxes: {}, masks: ['161147545555_0.5971346632081858','162280771090_0.9227700270934898'] },
    { key: 'hand3', label: '手牌 3', names: ['卡牌3','名字3','描述3','法力消耗3'], card: '157694251727_0.9918606356745057', fields: { name: '159145374029_0.40436624755783424', description: '159145374029_0.478858301310076', cost: '159145374029_0.22386421466554007', keyword1: '159154316047_0.9228738943961206', keyword2: '159154316047_0.009315944663017106' }, keywordBoxes: {}, masks: ['161147698484_0.4476251976888481','162280804995_0.3168197783968403'] },
    // Active-skill cards (right side) and the opponent's card share the same native field layout.
    // Their cooldown badge is drawn into the stage snapshot; only hidden-information covers fail closed.
    { key: 'active1', label: '主动牌 1', names: ['主动1','名字4','描述4','法力消耗4'], card: '157694251727_0.056710145850946914', fields: { name: '159145522114_0.7368991753389662', description: '159145522114_0.9108622191121067', cost: '159145522115_0.6620217547483915', keyword1: '159154339402_0.5867511031127783', keyword2: '159154339402_0.26495814216866065' }, keywordBoxes: { keyword1: '159154339402_0.7440213234908319', keyword2: '159154339402_0.1575838327880883' }, masks: [] },
    { key: 'active2', label: '主动牌 2', names: ['主动2','名字5','描述5','法力消耗5'], card: '157694251727_0.9001509049524676', fields: { name: '159145955895_0.13434147047357303', description: '159145955895_0.08316175560413974', cost: '159145955896_0.13496246876662066', keyword1: '159154353153_0.6432252772771083', keyword2: '159154353153_0.4697877355465563' }, keywordBoxes: { keyword1: '159154353153_0.4604867820012051', keyword2: '159154353153_0.9568441089864705' }, masks: [] },
    { key: 'enemy', label: '敌方卡牌', names: ['敌方卡牌','名字6','描述6','法力消耗6'], card: '157694251727_0.4183675665091413', fields: { name: '159145430387_0.6667564652908906', description: '159145430388_0.014716481593726849', cost: '159145430388_0.6540423697369848', keyword1: '159154365040_0.30950454398004146', keyword2: '159154365040_0.8561989610149825' }, keywordBoxes: { keyword1: '159154365040_0.30811507364361646', keyword2: '159154365040_0.875532613124893' }, masks: ['161147051914_0.653099027102966','162280830748_0.6507018045392285'] }
  ];
  // Parent box IDs guard native keyword areas. The actual text nodes are their only children.
  SLOTS[0].keywordBoxes = { keyword1: '159152378668_0.015051762982429606', keyword2: '159152800066_0.6703952722718498' };
  SLOTS[1].keywordBoxes = { keyword1: '159154295376_0.8273801122474973', keyword2: '159154295376_0.6459734432979636' };
  SLOTS[2].keywordBoxes = { keyword1: '159154316047_0.3726241851166372', keyword2: '159154316047_0.12878114908140725' };

  // ---------- Pure text / presentation logic (also tested outside the game) ----------
  function rawToString(raw) {
    if (raw === null || raw === undefined) return '';
    if (typeof raw === 'string') return raw;
    if (typeof raw === 'number' && isFinite(raw)) return String(raw);
    return '';
  }
  function decodeEntities(s) {
    var named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
    return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, function (whole, body) {
      var lower = body.toLowerCase();
      if (lower.charAt(0) === '#') {
        var code = lower.charAt(1) === 'x' ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
        if (!isFinite(code) || code < 32 || code > 65535) return whole;
        try { return String.fromCodePoint(code); } catch (_) { return whole; }
      }
      return Object.prototype.hasOwnProperty.call(named, lower) ? named[lower] : whole;
    });
  }
  // Native rich-text fields can contain display markup. Never treat markup as card copy.
  function plainText(raw) {
    var s = rawToString(raw);
    if (!s) return '';
    s = s.replace(/\r\n?/g, '\n').replace(/\0/g, '');
    s = s.replace(/<br\s*\/?\s*>/gi, '\n');
    s = s.replace(/<\/?(?:span|font|b|i|u|em|strong|p|div|a)(?:\s+[^<>]{0,400})?\s*\/?>/gi, '');
    s = decodeEntities(s);
    s = s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
    s = s.replace(/[\t\u00a0 ]+/g, ' ');
    s = s.replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n');
    return s.replace(/^\s+|\s+$/g, '');
  }
  function isUnresolved(text) { return /^\$(?:\d+)(?:\s*\$\d+)*$/.test(text); }
  function resolvedText(raw) {
    var s = plainText(raw);
    if (!s || isUnresolved(s)) return '';
    // A partly substituted sentence containing an unresolved native placeholder is incomplete; do not guess it.
    if (/\$\d{3,}/.test(s)) return '';
    return s;
  }
  function isReadableText(raw) { return resolvedText(raw) !== ''; }
  // Kept for the pure test surface; the zoomed card is a bitmap and needs no text styling.
  function textRuns(raw) {
    var s = rawToString(raw), out = [], re = /[+\-]?\d+(?:[.,]\d+)*(?:[%％])?/g, at = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > at) out.push({ text: s.slice(at, m.index), numeric: false });
      out.push({ text: m[0], numeric: true });
      at = m.index + m[0].length;
    }
    if (at < s.length) out.push({ text: s.slice(at), numeric: false });
    return out;
  }

  // ---------- Read-only adapter for the live native GUI_22 instance ----------
  function looksShown(node) {
    if (!node) return false;
    if (node.visible === false) return false;
    if (node.alpha === 0 || node.opacity === 0) return false;
    return true;
  }
  function component(ui, id) {
    if (!ui || !id) return null;
    var map = ui.compsIDInfo;
    if (map && Object.prototype.hasOwnProperty.call(map, id)) return map[id] || null;
    // Preview fixtures may provide a named map; real GUI_22 always takes the branch above.
    if (ui._mockComponents && Object.prototype.hasOwnProperty.call(ui._mockComponents, id)) return ui._mockComponents[id] || null;
    return null;
  }
  function readSlot(ui, slot) {
    var blocked = { readable: false, reason: 'masked-or-unverified' };
    if (!ui || !ui.stage) return { readable: false, reason: 'battle-ui-not-attached' };
    if (ui.visible === false || ui.alpha === 0) return { readable: false, reason: 'battle-ui-hidden' };
    var card = component(ui, slot.card);
    if (!card || card.visible !== true || card.alpha === 0 || card.opacity === 0) return { readable: false, reason: 'card-not-visible' };
    // Fail closed: any native blind/curse cover that is not explicitly hidden suppresses the zoom.
    // This is deliberately stricter than pixel checks; if the mask state is unknown we show nothing.
    for (var m = 0; m < slot.masks.length; m++) {
      var mask = component(ui, slot.masks[m]);
      // Every expected cover must exist and be explicitly hidden. Missing state is not proof of visibility.
      if (!mask || mask.visible !== false) return blocked;
    }
    var nameNode = component(ui, slot.fields.name);
    var descNode = component(ui, slot.fields.description);
    if (!looksShown(nameNode) || !looksShown(descNode)) return { readable: false, reason: 'text-node-hidden-or-missing' };
    var title = resolvedText(nameNode.text);
    var description = resolvedText(descNode.text);
    if (!title || !description) return { readable: false, reason: 'text-not-ready' };
    var cost = '';
    var costNode = component(ui, slot.fields.cost);
    if (costNode && costNode.visible === true && costNode.alpha !== 0) cost = resolvedText(costNode.text);
    var keywords = [];
    ['keyword1', 'keyword2'].forEach(function (key) {
      var textNode = component(ui, slot.fields[key]);
      var box = component(ui, slot.keywordBoxes[key]);
      if (!textNode || !box) return;
      if (box.visible !== true || textNode.visible !== true) return;
      if (box.alpha === 0 || textNode.alpha === 0) return;
      var text = resolvedText(textNode.text);
      if (text && keywords.indexOf(text) === -1) keywords.push(text);
    });
    return { readable: true, slot: slot.key, title: title, description: description, cost: cost, keywords: keywords };
  }
  function scan(ui) {
    var out = [];
    for (var i = 0; i < SLOTS.length; i++) {
      var view = readSlot(ui, SLOTS[i]);
      if (view.readable) out.push(view);
    }
    return out;
  }
  function viewSignature(view) {
    if (!view) return '';
    return JSON.stringify([view.slot, view.title, view.description, view.cost, view.keywords || []]);
  }

  // ---------- Read-only native texture decoding (used by the offline preview builder) ----------
  function pngMagic(b) { return b && b.length > 8 && b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71 && b[4] === 13 && b[5] === 10 && b[6] === 26 && b[7] === 10; }
  function decodeTexture(raw) {
    if (!raw || typeof raw.length !== 'number') return null;
    var b = new Uint8Array(raw.length); b.set(raw);
    if (pngMagic(b)) return b;
    if (b.length < 32) return null;
    var t = b[1]; b[1] = b[2]; b[2] = t;
    if (!pngMagic(b)) return null;
    var cut = Math.floor((b.length - 1) * 0.5);
    var out = new Uint8Array(b.length - 1);
    out.set(b.subarray(0, cut), 0); out.set(b.subarray(cut + 1), cut);
    return out;
  }
  function normalizeAssets(a) {
    if (!a || typeof a !== 'object') return null;
    var out = {};
    ['frame', 'dark', 'fontTitle', 'fontBody'].forEach(function (k) { if (typeof a[k] === 'string' && a[k]) out[k] = a[k]; });
    return (out.frame || out.fontBody) ? out : null;
  }
  function createNativeArt(options) {
    options = options || {};
    if (options.assets) return normalizeAssets(options.assets);
    var req = options.require || nodeRequire || (root && typeof root.require === 'function' ? root.require : null);
    if (!req) return null;
    var fs, path;
    try { fs = req('fs'); path = req('path'); } catch (_) { return null; }
    if (!fs || !path || typeof fs.readFileSync !== 'function' || typeof fs.existsSync !== 'function') return null;
    function safeRead(file, cap) {
      try { var st = fs.statSync(file); if (!st.isFile() || st.size < 32 || st.size > cap) return null; return new Uint8Array(fs.readFileSync(file)); } catch (_) { return null; }
    }
    var candidates = [], proc = root && root.process;
    if (options.gameRoot) candidates.push(options.gameRoot);
    if (proc && typeof proc.cwd === 'function') candidates.push(proc.cwd());
    if (proc && proc.execPath) candidates.push(path.dirname(proc.execPath));
    if (typeof __dirname !== 'undefined') candidates.push(__dirname);
    var gameRoot = null, seen = {};
    for (var c = 0; c < candidates.length; c++) {
      var cand = candidates[c]; if (!cand || seen[cand]) continue; seen[cand] = true;
      if (fs.existsSync(path.join(cand, 'asset', 'font', '荆南波波黑-Bold.ttf')) && fs.existsSync(path.join(cand, 'asset', 'image', 'UI', '状态说明框.png'))) { gameRoot = cand; break; }
    }
    var assets = null, lastError = '';
    if (!gameRoot) { lastError = 'native artwork directory not found; using CSS fallback'; assets = {}; }
    else {
      assets = {};
      try {
        var frameBytes = decodeTexture(safeRead(path.join(gameRoot, 'asset', 'image', 'UI', '状态说明框.png'), 1024 * 1024));
        if (frameBytes) assets.frame = dataUri('image/png', frameBytes);
        var darkBytes = decodeTexture(safeRead(path.join(gameRoot, 'asset', 'image', 'UI', '深灰圆角矩形.png'), 1024 * 1024));
        if (darkBytes) assets.dark = dataUri('image/png', darkBytes);
        var titleBytes = safeRead(path.join(gameRoot, 'asset', 'font', '荆南波波黑-Bold.ttf'), 12 * 1024 * 1024);
        if (titleBytes && titleBytes[0] === 0 && titleBytes[1] === 1 && titleBytes[2] === 0 && titleBytes[3] === 0) assets.fontTitle = dataUri('font/ttf', titleBytes);
        var bodyBytes = safeRead(path.join(gameRoot, 'asset', 'font', 'Source_Han_Sans.ttf'), 16 * 1024 * 1024);
        if (!bodyBytes) bodyBytes = safeRead(path.join(gameRoot, 'asset', 'font', '站酷快乐体2016修订版.ttf'), 8 * 1024 * 1024);
        if (bodyBytes && bodyBytes[0] === 0 && bodyBytes[1] === 1 && bodyBytes[2] === 0 && bodyBytes[3] === 0) assets.fontBody = dataUri('font/ttf', bodyBytes);
      } catch (e) { lastError = String(e && e.message || e); }
    }
    if (!assets.frame && !assets.fontBody) { assets = null; lastError = lastError || 'native artwork unavailable; using CSS fallback'; }
    return { assets: assets, gameRoot: gameRoot, error: lastError };
  }
  function toBase64(bytes) {
    if (typeof Buffer !== 'undefined' && Buffer.from) return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
    var s = '', chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return root.btoa(s);
  }
  function dataUri(mime, bytes) { return 'data:' + mime + ';base64,' + toBase64(bytes); }

  // ---------- Whole-card zoom: crop the live stage snapshot around one native card ----------
  function cardRect(card, makePoint) {
    if (!card) return null;
    var w = card.width, h = card.height;
    if (!(typeof w === 'number' && w > 0 && typeof h === 'number' && h > 0)) return null;
    if (typeof card.localToGlobal !== 'function') return null;
    var corners = [[0, 0], [w, 0], [w, h], [0, h]], xs = [], ys = [], i;
    for (i = 0; i < corners.length; i++) {
      var p = makePoint ? makePoint(corners[i][0], corners[i][1]) : { x: corners[i][0], y: corners[i][1] };
      var g = card.localToGlobal(p);
      var gx = g && typeof g.x === 'number' ? g.x : NaN, gy = g && typeof g.y === 'number' ? g.y : NaN;
      if (!isFinite(gx) || !isFinite(gy)) return null;
      xs.push(gx); ys.push(gy);
    }
    var x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys), x1 = Math.max.apply(null, xs), y1 = Math.max.apply(null, ys);
    if (!(x1 > x0 && y1 > y0)) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // drawToCanvas renders the stage through its screen-adaptation transform (e.g. a
  // 1920x1080 stage inside a 1600x900 window is drawn at 0.8333x inside the canvas).
  // Ask for a canvas of exactly that displayed size so the snapshot is 1:1 with window
  // pixels, and map the stage-space card rectangle through the same transform.
  function snapshotPlan(stage, sw, sh) {
    var tr = stage && stage.transform;
    if (tr && typeof tr.a === 'number' && typeof tr.d === 'number' && isFinite(tr.a) && isFinite(tr.d) && tr.a > 0 && tr.d > 0) {
      var tx = typeof tr.tx === 'number' && isFinite(tr.tx) ? tr.tx : 0;
      var ty = typeof tr.ty === 'number' && isFinite(tr.ty) ? tr.ty : 0;
      var w = Math.round(sw * tr.a + tx), h = Math.round(sh * tr.d + ty);
      if (w > 0 && h > 0) return { width: w, height: h, sx: tr.a, sy: tr.d, ox: tx, oy: ty };
    }
    return null;
  }
  function alphaContentBounds(src) {
    try {
      if (!src || typeof src.getContext !== 'function') return null;
      var c = src.getContext('2d'); if (!c || typeof c.getImageData !== 'function') return null;
      var w = src.width, h = src.height;
      if (!(w > 0 && h > 0)) return null;
      var data = c.getImageData(0, 0, w, h).data;
      var minX = w, minY = h, maxX = -1, maxY = -1, x, y;
      for (y = 0; y < h; y += 2) {
        for (x = 0; x < w; x += 2) {
          if (data[(y * w + x) * 4 + 3] > 8) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        }
      }
      if (maxX < 0) return null;
      return { ox: minX, oy: minY, cw: maxX - minX + 1, ch: maxY - minY + 1 };
    } catch (_) { return null; }
  }
  // Supersampling budget for the off-screen render target: about 6.5M pixels and never an
  // edge above 4096 px, so ordinary GPUs can still allocate and read the snapshot back.
  var MAX_CAPTURE_PIXELS = 6500000, MAX_CAPTURE_EDGE = 4096;
  function captureFactor(plan, want) {
    if (!plan || typeof want !== 'number' || !(want > 1)) return 1;
    var f = Math.min(want, 3, MAX_CAPTURE_EDGE / Math.max(plan.width, plan.height), Math.sqrt(MAX_CAPTURE_PIXELS / (plan.width * plan.height)));
    return f > 1 ? f : 1;
  }
  // The snapshot is rendered at factor x the window display size (factor 1 = exact display
  // size). Laya rasterises text at the active stage transform scale, so temporarily raising
  // the transform makes it draw crisp glyphs at that density instead of magnifying a small
  // bitmap. Laya's WebGL drawToCanvas also leaves RenderState2D.worldClipRect at the on-screen
  // canvas rect (e.g. 1600x900) and would clip a larger snapshot, so widen that too. Both the
  // transform and the clip rect are restored in the same synchronous turn, before any repaint.
  function captureSlot(doc, stage, card, makePoint, superScale) {
    if (!stage || typeof stage.drawToCanvas !== 'function') return { error: 'drawToCanvas unavailable' };
    var sw = stage.width, sh = stage.height;
    if (!(typeof sw === 'number' && sw > 0 && typeof sh === 'number' && sh > 0)) return { error: 'stage size unavailable' };
    var rect = cardRect(card, makePoint);
    if (!rect) return { error: 'card rect unavailable' };
    // Same read-only path already verified by the workspace's snapshot thumbnails: the
    // WebGL canvas is blank outside its render pass, so ask Laya to re-render the stage
    // into a 2D canvas.
    var plan = snapshotPlan(stage, sw, sh);
    var tr = plan ? stage.transform : null;
    var factor = tr ? captureFactor(plan, superScale) : 1;
    var htmlCanvas = null;
    if (factor > 1) {
      var snapW = Math.round(plan.width * factor), snapH = Math.round(plan.height * factor);
      var saved = { a: tr.a, d: tr.d, tx: tr.tx, ty: tr.ty };
      var rs = root && root.Laya ? root.Laya.RenderState2D : null;
      var clip = null;
      if (rs && rs.worldClipRect) { var cr = rs.worldClipRect; clip = { x: cr.x, y: cr.y, w: cr.width, h: cr.height }; }
      try {
        tr.a = saved.a * factor; tr.d = saved.d * factor;
        tr.tx = (typeof saved.tx === 'number' && isFinite(saved.tx) ? saved.tx : 0) * factor;
        tr.ty = (typeof saved.ty === 'number' && isFinite(saved.ty) ? saved.ty : 0) * factor;
        if (clip) { rs.worldClipRect.x = 0; rs.worldClipRect.y = 0; rs.worldClipRect.width = snapW; rs.worldClipRect.height = snapH; }
        htmlCanvas = stage.drawToCanvas(snapW, snapH, 0, 0);
      } catch (_) { htmlCanvas = null; factor = 1; }
      finally {
        tr.a = saved.a; tr.d = saved.d;
        if (typeof saved.tx !== 'undefined') tr.tx = saved.tx;
        if (typeof saved.ty !== 'undefined') tr.ty = saved.ty;
        if (clip) { rs.worldClipRect.x = clip.x; rs.worldClipRect.y = clip.y; rs.worldClipRect.width = clip.w; rs.worldClipRect.height = clip.h; }
      }
    }
    if (!htmlCanvas) htmlCanvas = stage.drawToCanvas(plan ? plan.width : sw, plan ? plan.height : sh, 0, 0);
    var src = htmlCanvas && (typeof htmlCanvas.getCanvas === 'function' ? htmlCanvas.getCanvas() : htmlCanvas.source);
    if (!src || !(src.width > 0) || !(src.height > 0)) return { error: 'stage snapshot unavailable' };
    if (factor > 1 && (src.width < Math.round(plan.width * factor) - 1 || src.height < Math.round(plan.height * factor) - 1)) {
      // The render target was clamped below the requested density; fall back to 1:1.
      try { if (htmlCanvas && typeof htmlCanvas.dispose === 'function') htmlCanvas.dispose(); } catch (_) {}
      return captureSlot(doc, stage, card, makePoint, 0);
    }
    var sx, sy, ox, oy;
    if (plan) { sx = plan.sx * factor; sy = plan.sy * factor; ox = plan.ox * factor; oy = plan.oy * factor; }
    else {
      var b = alphaContentBounds(src);
      if (b && (b.ox > 0 || b.oy > 0 || b.cw < src.width - 1 || b.ch < src.height - 1)) { sx = b.cw / sw; sy = b.ch / sh; ox = b.ox; oy = b.oy; }
      else { sx = src.width / sw; sy = src.height / sh; ox = 0; oy = 0; }
    }
    var rx0 = Math.max(0, Math.floor(rect.x * sx + ox)), ry0 = Math.max(0, Math.floor(rect.y * sy + oy));
    var rx1 = Math.min(src.width, Math.ceil((rect.x + rect.w) * sx + ox)), ry1 = Math.min(src.height, Math.ceil((rect.y + rect.h) * sy + oy));
    if (!(rx1 > rx0 && ry1 > ry0)) return { error: 'card outside stage snapshot' };
    var out = doc.createElement('canvas');
    out.width = rx1 - rx0; out.height = ry1 - ry0;
    var ctx = out.getContext && out.getContext('2d');
    if (!ctx) return { error: '2d context unavailable' };
    ctx.drawImage(src, rx0, ry0, out.width, out.height, 0, 0, out.width, out.height);
    if (factor > 1 && typeof ctx.getImageData === 'function') {
      // Safety net: if the GPU clipped or emptied the supersampled frame, fall back to 1:1
      // instead of showing a blank card.
      var ink = false;
      try {
        var px = ctx.getImageData(0, 0, out.width, out.height).data;
        for (var k = 3; k < px.length; k += 4 * 37) { if (px[k] > 8) { ink = true; break; } }
      } catch (_) { ink = true; }
      if (!ink) {
        try { if (htmlCanvas && typeof htmlCanvas.dispose === 'function') htmlCanvas.dispose(); } catch (_) {}
        return captureSlot(doc, stage, card, makePoint, 0);
      }
    }
    try { if (htmlCanvas && typeof htmlCanvas.dispose === 'function') htmlCanvas.dispose(); } catch (_) {}
    return { canvas: out, rect: rect, scaleX: sx, scaleY: sy, offsetX: ox, offsetY: oy, factor: factor };
  }
  function canvasCssScale(doc, stage) {
    var sw = stage && typeof stage.width === 'number' ? stage.width : 0;
    var candidates = [];
    try { if (root && root.Laya && root.Laya.Render && root.Laya.Render.canvas) candidates.push(root.Laya.Render.canvas); } catch (_) {}
    try { if (doc.getElementById) { var byId = doc.getElementById('layaCanvas'); if (byId) candidates.push(byId); } } catch (_) {}
    try { if (doc.getElementsByTagName) { var all = doc.getElementsByTagName('canvas'); if (all && all.length) candidates.push(all[0]); } } catch (_) {}
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      try { var r = el.getBoundingClientRect(); if (r && r.width > 0 && sw > 0) return r.width / sw; } catch (_) {}
    }
    try { if (root && root.innerWidth > 0 && sw > 0) return root.innerWidth / sw; } catch (_) {}
    return 1;
  }

  // ---------- Non-interactive floating card copy ----------
  var CSS = [
    '.wr-zoom{position:fixed;left:6vw;top:24vh;margin:0;padding:0;z-index:2147483000;pointer-events:none;-webkit-user-select:none;user-select:none;color:#fffaf6;filter:drop-shadow(0 16px 14px rgba(0,0,0,.5));}',
    '.wr-zoom[hidden]{display:none!important;}',
    '.wr-zoom .wr-zoom-frame{position:relative;display:block;border-radius:14px;background:#120e19;overflow:hidden;box-shadow:0 0 0 2px rgba(255,196,128,.85),0 0 26px rgba(255,160,120,.35);}',
    '.wr-zoom canvas{display:block;width:auto;height:auto;max-width:30vw;max-height:54vh;border-radius:12px;}',
    // v0.3.5: enemy buffed final dice shown above the enemy card while hovering our own cards
    '.wr-enemy-dice{position:fixed;z-index:2147483000;pointer-events:none;display:inline-flex;align-items:center;gap:8px;padding:5px 12px 6px;border-radius:12px;background:rgba(24,12,28,.93);border:2px solid #ffc480;box-shadow:0 4px 0 rgba(12,6,14,.75);color:#fffaf6;font:700 15px/1.1 "Microsoft YaHei","Source Han Sans",sans-serif;white-space:nowrap;transform:translate(-50%,-100%);}',
    '.wr-enemy-dice[hidden]{display:none!important;}',
    '.wr-enemy-dice .wr-ed-label{color:#ff9cc4;letter-spacing:1px;}',
    '.wr-enemy-dice .wr-ed-value{color:#ffd23f;font-size:21px;font-weight:800;line-height:1;}',
    '.wr-enemy-dice .wr-ed-raw{color:#d7c6ce;font-weight:600;font-size:12px;}',
    '@media (prefers-reduced-motion:no-preference){.wr-zoom:not([hidden]){animation:wr-zoom-in .1s ease-out both;}@keyframes wr-zoom-in{from{opacity:0;transform:translateY(6px);}to{opacity:1;transform:translateY(0);}}}'
  ].join('\n');
  function makeEl(doc, tag, cls) { var el = doc.createElement(tag); if (cls) el.className = cls; return el; }
  function normalizeOptions(options) {
    options = options || {};
    var zoom = 1.9;
    if (typeof options.zoom === 'number' && isFinite(options.zoom)) zoom = Math.max(1, Math.min(4, options.zoom));
    var top = '24vh';
    if (typeof options.top === 'number' && isFinite(options.top)) top = Math.max(0, Math.min(options.top, 2000)) + 'px';
    else if (typeof options.top === 'string' && options.top.replace(/\s+/g, '')) top = options.top;
    var left = '6vw';
    if (typeof options.left === 'number' && isFinite(options.left)) left = Math.max(0, Math.min(options.left, 3000)) + 'px';
    else if (typeof options.left === 'string' && options.left.replace(/\s+/g, '')) left = options.left;
    var captureScale = 0;
    if (typeof options.captureScale === 'number' && isFinite(options.captureScale)) captureScale = Math.max(1, Math.min(3, options.captureScale));
    return { zoom: zoom, top: top, left: left, captureScale: captureScale };
  }
  function createZoomLayer(doc) {
    var host = doc.createElement('div');
    host.id = 'witch-readability-layer'; host.setAttribute('data-witch-mod', MOD_NAME);
    host.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:2147483000;';
    var shield = host;
    try { if (host.attachShadow) { shield = host.attachShadow({ mode: 'open' }); } } catch (_) { shield = host; }
    var style = makeEl(doc, 'style'); style.textContent = CSS; shield.appendChild(style);
    var article = makeEl(doc, 'article', 'wr-zoom'); article.hidden = true; article.setAttribute('role', 'note'); article.setAttribute('aria-label', '手牌悬停放大');
    var frame = makeEl(doc, 'div', 'wr-zoom-frame'); article.appendChild(frame);
    var canvas = makeEl(doc, 'canvas'); frame.appendChild(canvas);
    shield.appendChild(article);
    var diceBadge = makeEl(doc, 'div', 'wr-enemy-dice'); diceBadge.hidden = true; diceBadge.setAttribute('role', 'status');
    diceBadge.setAttribute('aria-label', '敌方最终点数');
    shield.appendChild(diceBadge);
    return { host: host, shield: shield, article: article, frame: frame, canvas: canvas, diceBadge: diceBadge };
  }

  var mounted = null, lastStartupError = '';
  var diagnostics = { version: VERSION, error: '', runtimeError: '', bound: false, hovered: null, captureError: '', lastCaptureMs: 0, zoom: 1.9, top: '24vh', left: '6vw', captureScale: 1 };
  function noteRuntimeError(e) { diagnostics.runtimeError = String(e && (e.stack || e.message) || e).slice(0, 500); }
  function install(options) {
    options = options || {};
    if (mounted) return mounted.api;
    var doc = root && root.document;
    if (!doc || !doc.body) throw new Error('WitchReadability.install needs a DOM (NW.js game window or preview page)');
    var opts = normalizeOptions(options), zoom = opts.zoom;
    diagnostics.zoom = zoom; diagnostics.top = opts.top; diagnostics.left = opts.left; diagnostics.captureScale = 1;
    var boundUI = null, hovered = null, timer = null, shownSig = '', lastFailSig = '', lastFailAt = 0, disposed = false, enabled = true, boundNodes = [];
    lastStartupError = ''; diagnostics.runtimeError = ''; diagnostics.bound = false; diagnostics.hovered = null; diagnostics.captureError = ''; diagnostics.lastCaptureMs = 0;
    var vm = createZoomLayer(doc);
    vm.article.style.top = opts.top; vm.article.style.left = opts.left;
    doc.body.appendChild(vm.host);
    function hide() { if (!vm.article.hidden) vm.article.hidden = true; if (vm.diceBadge) vm.diceBadge.hidden = true; shownSig = ''; }
    // ---------- v0.3.5: enemy buffed final dice badge (hover our own card) ----------
    function enemyDiceInfo() {
      try {
        var v = root && root.Game && root.Game.player && root.Game.player.variable;
        if (!v || typeof v.getVariable !== 'function') return null;
        var fin = Number(v.getVariable(11));
        if (!isFinite(fin)) return null;
        var raw = Number(v.getVariable(68));
        return { final: fin, raw: isFinite(raw) ? raw : null };
      } catch (_) { return null; }
    }
    function slotIsOwn(slot) {
      return !!slot && (slot.key === 'hand1' || slot.key === 'hand2' || slot.key === 'hand3' || slot.key === 'active1' || slot.key === 'active2');
    }
    function enemySlotDef() { for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].key === 'enemy') return SLOTS[i]; return null; }
    function renderDiceContent(el, info) {
      while (el.firstChild) el.removeChild(el.firstChild);
      var lab = makeEl(doc, 'span', 'wr-ed-label'); lab.textContent = '敌方最终点数'; el.appendChild(lab);
      var val = makeEl(doc, 'b', 'wr-ed-value'); val.textContent = String(info.final); el.appendChild(val);
      var txt = '';
      if (info.raw != null) {
        if (info.raw !== info.final) { var diff = info.final - info.raw; txt = '原始 ' + info.raw + (diff > 0 ? '  +' : '  ') + diff; }
        else txt = '原始 ' + info.raw;
      }
      if (txt) { var rawEl = makeEl(doc, 'span', 'wr-ed-raw'); rawEl.textContent = txt; el.appendChild(rawEl); }
    }
    function placeDiceBadge(ui) {
      var el = vm.diceBadge; if (!el) return;
      var enemyDef = enemySlotDef();
      var stage = ui && ui.stage ? ui.stage : (root && root.Laya ? root.Laya.stage : null);
      var makePoint = root && root.Laya && typeof root.Laya.Point === 'function' ? function (x, y) { return new root.Laya.Point(x, y); } : null;
      var rect = enemyDef ? cardRect(component(ui, enemyDef.card), makePoint) : null;
      var cs = canvasCssScale(doc, stage);
      var vw = root && root.innerWidth ? root.innerWidth : 1280, vh = root && root.innerHeight ? root.innerHeight : 720;
      var left = vw - 150, top = 110;
      if (rect && cs > 0) { left = (rect.x + rect.w / 2) * cs; top = rect.y * cs - 10; }
      left = Math.max(130, Math.min(vw - 130, left)); top = Math.max(70, Math.min(vh - 60, top));
      el.style.left = Math.round(left) + 'px'; el.style.top = Math.round(top) + 'px';
    }
    function updateDiceBadge(slot) {
      var el = vm.diceBadge; if (!el) return;
      if (!slotIsOwn(slot)) { el.hidden = true; return; }
      var info = enemyDiceInfo();
      if (!info) { el.hidden = true; return; }
      renderDiceContent(el, info);
      placeDiceBadge(boundUI);
      el.hidden = false;
      diagnostics.enemyDice = info.final;
    }
    function render(view, slot) {
      var cardNode = component(boundUI, slot.card);
      var stage = boundUI && boundUI.stage ? boundUI.stage : (root && root.Laya ? root.Laya.stage : null);
      var makePoint = root && root.Laya && typeof root.Laya.Point === 'function' ? function (x, y) { return new root.Laya.Point(x, y); } : null;
      var t0 = root && root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now();
      var shot = null, err = '';
      try { shot = captureSlot(doc, stage, cardNode, makePoint, captureScaleFor(stage)); } catch (e) { err = String(e && (e.stack || e.message) || e); }
      var t1 = root && root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now();
      diagnostics.lastCaptureMs = Math.round((t1 - t0) * 10) / 10;
      diagnostics.captureScale = shot && shot.factor ? shot.factor : 1;
      if (shot && shot.error) err = shot.error;
      if (!shot || !shot.canvas) {
        diagnostics.captureError = err || 'capture failed';
        hide();
        return false;
      }
      var ctx = vm.canvas.getContext && vm.canvas.getContext('2d');
      if (!ctx) { diagnostics.captureError = '2d context unavailable'; hide(); return false; }
      vm.canvas.width = shot.canvas.width; vm.canvas.height = shot.canvas.height;
      ctx.clearRect(0, 0, vm.canvas.width, vm.canvas.height);
      ctx.drawImage(shot.canvas, 0, 0);
      var cssScale = canvasCssScale(doc, stage);
      // Snapshot pixels already carry the stage's display scale; convert back to window
      // pixels (they differ only under non-default canvas scaling) and apply zoom.
      var dx = cssScale / (shot.scaleX || 1), dy = cssScale / (shot.scaleY || 1);
      var dw = shot.canvas.width * dx * zoom, dh = shot.canvas.height * dy * zoom;
      var vw = root && root.innerWidth ? root.innerWidth : 1280, vh = root && root.innerHeight ? root.innerHeight : 720;
      // Left-side slot: stay clear of the central dice/points display and the bottom HUD.
      var fit = Math.min(1, (vw * 0.30) / dw, (vh * 0.54) / dh);
      vm.canvas.style.width = Math.round(dw * fit) + 'px';
      vm.canvas.style.height = Math.round(dh * fit) + 'px';
      diagnostics.captureError = '';
      vm.article.hidden = false;
      shownSig = viewSignature(view);
      return true;
    }
    // Auto capture density: enough snapshot pixels for the CSS size the zoom will use
    // (display width = stage px x canvas display scale x zoom), with ~5% headroom.
    function captureScaleFor(stage) {
      if (opts.captureScale >= 1) return opts.captureScale;
      var tr = stage && stage.transform;
      var base = tr && tr.a > 0 ? tr.a : 1;
      var cssScale = canvasCssScale(doc, stage);
      var want = zoom * (cssScale > 0 ? cssScale : base) / base * 1.05;
      return want > 1 ? Math.min(4, want) : 1;
    }
    function getUI() {
      if (options.gameUI) return options.gameUI;
      var g = options.GameUI || root.GameUI;
      if (!g || typeof g.get !== 'function') return null;
      try { return g.get(BATTLE_UI_ID); } catch (_) { return null; }
    }
    function unbind() {
      for (var i = 0; i < boundNodes.length; i++) { try { boundNodes[i].node.off(boundNodes[i].type, api, boundNodes[i].fn); } catch (_) {} }
      boundNodes = []; boundUI = null; hovered = null; diagnostics.bound = false; diagnostics.hovered = null; hide();
    }
    function bind(ui) {
      unbind(); if (!ui) return;
      boundUI = ui;
      for (var i = 0; i < SLOTS.length; i++) {
        (function (slot) {
          var node = component(ui, slot.card); if (!node || typeof node.on !== 'function') return;
          var over = function () { if (disposed || !enabled) return; if (getUI() === boundUI) { hovered = slot.key; safeRefresh(); } };
          var out = function () { if (hovered === slot.key) { hovered = null; hide(); } };
          try { node.on('mouseover', api, over); boundNodes.push({ node: node, type: 'mouseover', fn: over }); node.on('mouseout', api, out); boundNodes.push({ node: node, type: 'mouseout', fn: out }); } catch (_) {}
        }(SLOTS[i]));
      }
    }
    function refresh() {
      if (disposed || !enabled) { hide(); return; }
      var ui = getUI(); if (ui !== boundUI) bind(ui);
      diagnostics.bound = !!boundUI; diagnostics.hovered = hovered;
      if (!hovered || !boundUI || (doc && doc.hidden)) { hide(); return; }
      var slot = null; for (var j = 0; j < SLOTS.length; j++) if (SLOTS[j].key === hovered) slot = SLOTS[j];
      var view = slot ? readSlot(boundUI, slot) : null;
      if (!view || !view.readable) { hovered = null; hide(); return; }
      var sig = viewSignature(view);
      if (sig === shownSig && !vm.article.hidden) { updateDiceBadge(slot); return; }
      if (sig === lastFailSig && Date.now() - lastFailAt < 1000) return;
      if (render(view, slot)) { lastFailSig = ''; updateDiceBadge(slot); }
      else { lastFailSig = sig; lastFailAt = Date.now(); if (vm.diceBadge) vm.diceBadge.hidden = true; }
    }
    function safeRefresh() { if (disposed) return; try { refresh(); } catch (e) { noteRuntimeError(e); hide(); } }
    function tick() { safeRefresh(); }
    function onBlur() { hovered = null; hide(); diagnostics.hovered = null; }
    function onDown() { hovered = null; hide(); diagnostics.hovered = null; }
    function onVisibility() { if (doc.hidden) onBlur(); }
    function onResize() { if (!vm.article.hidden) hide(); }
    root.addEventListener('blur', onBlur);
    root.addEventListener('mousedown', onDown, true); doc.addEventListener('visibilitychange', onVisibility);
    root.addEventListener('resize', onResize);
    timer = root.setInterval(tick, 100);
    var api = {
      version: VERSION, name: MOD_NAME,
      isEnabled: function () { return enabled && !disposed; },
      setEnabled: function (on) { enabled = !!on; if (!enabled) { hovered = null; hide(); diagnostics.hovered = null; } return enabled; },
      refresh: tick,
      uninstall: function () {
        if (disposed) return; disposed = true; enabled = false; if (timer !== null) { root.clearInterval(timer); timer = null; }
        try { root.removeEventListener('blur', onBlur); root.removeEventListener('mousedown', onDown, true); doc.removeEventListener('visibilitychange', onVisibility); root.removeEventListener('resize', onResize); } catch (_) {}
        unbind(); try { if (vm.host.parentNode) vm.host.parentNode.removeChild(vm.host); } catch (_) {}
        if (mounted && mounted.api === api) mounted = null;
      },
      // Read-only diagnostics used by tests / support; never needed for normal use.
      _debug: function () { return { bound: !!boundUI, hovered: hovered, shown: !!shownSig, signature: shownSig, enabled: enabled, zoom: zoom, top: opts.top, left: opts.left, captureError: diagnostics.captureError, lastCaptureMs: diagnostics.lastCaptureMs, captureScale: diagnostics.captureScale }; },
      _adopt: function (ui) { if (ui !== boundUI) bind(ui); return scan(ui); }
    };
    mounted = { api: api };
    if (options.enabled === false) api.setEnabled(false);
    refresh(); // bind immediately when a battle UI instance is already present
    return api;
  }
  function diagnosticsSnapshot() {
    return { version: VERSION, installed: !!mounted, mode: 'card-zoom', nativeArt: 'not-used', error: diagnostics.error, startupError: lastStartupError, runtimeError: diagnostics.runtimeError, bound: diagnostics.bound, hovered: diagnostics.hovered, captureError: diagnostics.captureError, lastCaptureMs: diagnostics.lastCaptureMs, zoom: diagnostics.zoom, top: diagnostics.top, left: diagnostics.left, captureScale: diagnostics.captureScale };
  }

  var api = {
    version: VERSION, name: MOD_NAME, uiId: BATTLE_UI_ID,
    install: install,
    uninstall: function () { if (mounted) mounted.api.uninstall(); },
    isInstalled: function () { return !!mounted; },
    _recordStartupError: function (e) { lastStartupError = String(e && (e.stack || e.message) || e).slice(0, 500); noteRuntimeError(e); },
    getDiagnostics: diagnosticsSnapshot,
    _internals: { slots: SLOTS, plainText: plainText, resolvedText: resolvedText, isReadableText: isReadableText, textRuns: textRuns, readSlot: readSlot, scan: scan, viewSignature: viewSignature, cardRect: cardRect, captureSlot: captureSlot, captureFactor: captureFactor, canvasCssScale: canvasCssScale, snapshotPlan: snapshotPlan, decodeTexture: decodeTexture, createNativeArt: createNativeArt, zoomCss: CSS, normalizeOptions: normalizeOptions }
  };
  return api;
}));
