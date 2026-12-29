  // ----------------------------------------------- in-game settings menu row

  function readSavedSpeed() {
    try {
      if (!root.localStorage) return null;
      var raw = root.localStorage.getItem('witchflow.speed');
      if (raw == null || raw === '') return null;
      var n = Number(raw);
      return isFinite(n) ? clampSpeed(n) : null;
    } catch (_) { return null; }
  }

  function writeSavedSpeed(value) {
    try { if (root.localStorage) root.localStorage.setItem('witchflow.speed', String(value)); } catch (_) {}
  }

  // Rendered as DOM on top of the game's own 设置 (system settings) UI, on the
  // same row as the native "战斗加速" switch. Only visible while UI 6 is open.
  var FLOW_CSS = [
    '.wf-settings{position:fixed;left:0;top:0;z-index:2147483600;display:none;align-items:center;gap:5px;padding:4px 6px;border-radius:10px;background:rgba(20,8,20,.82);border:1.5px solid rgba(255,95,162,.7);box-shadow:0 4px 14px rgba(0,0,0,.45);font-family:"Microsoft YaHei","PingFang SC",sans-serif;user-select:none;transform-origin:0 0;pointer-events:auto}',
    '.wf-settings.wf-open{display:flex}',
    '.wf-settings *{box-sizing:border-box}',
    '.wf-settings .wf-tier{min-width:38px;height:28px;padding:0 8px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:rgba(255,255,255,.08);color:#fff0dc;font-family:inherit;font-size:13px;font-weight:700;line-height:24px;cursor:pointer;outline:none}',
    '.wf-settings .wf-tier:hover{background:rgba(255,95,162,.3)}',
    '.wf-settings .wf-tier.wf-on{border-color:#ffbe00;background:#ffbe00;color:#1b0d16}'
  ].join('');

  var flowUi = null;
  var SETTINGS_UI_ID = '6';

  function gameSettingsUi() {
    try { return root.GameUI && root.GameUI.uiDatas ? root.GameUI.uiDatas[SETTINGS_UI_ID] : null; } catch (_) { return null; }
  }

  function settingsUiOpen() {
    var u = gameSettingsUi();
    if (!u) return false;
    if (u.visible === false || u.isOpen === false || u._displayedInStage === false) return false;
    return true;
  }

  // Global (stage) position of the game's own "战斗加速" label in settings UI.
  function settingsRowAnchor() {
    try {
      var u = gameSettingsUi();
      if (!u) return null;
      var hit = null;
      function walk(n, depth) {
        if (!n || hit || depth > 6) return;
        var tx = null;
        try { tx = n.text; } catch (_) {}
        if (tx === '战斗加速') { hit = n; return; }
        var ch = n._childs || [];
        for (var i = 0; i < ch.length; i++) walk(ch[i], depth + 1);
      }
      walk(u, 0);
      if (hit && typeof hit.localToGlobal === 'function' && root.Laya && root.Laya.Point) {
        var p = hit.localToGlobal(new root.Laya.Point(0, 0));
        if (p && isFinite(p.x) && isFinite(p.y)) return { x: p.x, y: p.y };
      }
    } catch (_) {}
    return null;
  }

  function positionFlowUi() {
    if (!flowUi) return;
    try {
      var doc = flowUi.doc;
      var canvas = doc.getElementById('gcCanvas');
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      var stage = root.Laya && root.Laya.stage;
      var sw = (stage && stage.width) || 1920;
      var sh = (stage && stage.height) || 1080;
      var sx = rect.width / sw;
      var sy = rect.height / sh;
      var anchor = settingsRowAnchor() || { x: 111, y: 501 };
      // Right of the native switch (label x=111, switch x=264): start at ~326.
      flowUi.host.style.left = Math.round(rect.left + (anchor.x + 215) * sx) + 'px';
      flowUi.host.style.top = Math.round(rect.top + (anchor.y + 4) * sy) + 'px';
      flowUi.host.style.transform = 'scale(' + (sx || 1) + ')';
    } catch (_) {}
  }

  function renderFlowUi() {
    if (!flowUi) return;
    var on = enabled && speed > 1;
    for (var i = 0; i < flowUi.tiers.length; i++) {
      var t = flowUi.tiers[i];
      var active = (t.value === 1) ? !on : (on && t.value === speed);
      t.el.className = 'wf-tier' + (active ? ' wf-on' : '');
    }
  }

  function syncFlowUi() {
    if (!flowUi) return;
    var open = settingsUiOpen();
    flowUi.open = open;
    flowUi.host.className = 'wf-settings' + (open ? ' wf-open' : '');
    if (open) positionFlowUi();
  }

  function applyFlowSpeed(value) {
    speed = clampSpeed(value);
    enabled = true;
    writeSavedSpeed(speed);
    renderFlowUi();
    return speed;
  }

  function unmountFlowUi() {
    if (!flowUi) return;
    var ui = flowUi;
    flowUi = null;
    try { if (ui.timer != null) root.clearInterval(ui.timer); } catch (_) {}
    try { if (ui.host && ui.host.parentNode) ui.host.parentNode.removeChild(ui.host); } catch (_) {}
    try { if (ui.styleEl && ui.styleEl.parentNode) ui.styleEl.parentNode.removeChild(ui.styleEl); } catch (_) {}
  }

  function mountFlowUi() {
    if (flowUi) return;
    try {
      var doc = root.document;
      if (!doc || !doc.body || typeof doc.createElement !== 'function') return;
      var styleEl = doc.createElement('style');
      styleEl.setAttribute('data-witchflow', 'styles');
      styleEl.textContent = FLOW_CSS;
      (doc.head || doc.body).appendChild(styleEl);
      var host = doc.createElement('div');
      host.className = 'wf-settings';
      host.id = 'witchflow-settings';
      host.title = 'WitchFlow 战斗加速（仅作用于战斗内公共事件 / 片段事件的固定帧等待）';
      var tiers = [];
      for (var i = 0; i < SPEED_TIERS.length; i++) {
        (function (v) {
          var b = doc.createElement('button');
          b.type = 'button';
          b.className = 'wf-tier';
          b.textContent = v === 1 ? '关' : (v + '×');
          b.title = v === 1 ? '关闭 WitchFlow 战斗加速（原速）' : ('WitchFlow 战斗加速 ' + v + '×（仅公共事件 / 片段事件）');
          b.addEventListener('click', function (ev) {
            if (ev) { if (ev.stopPropagation) ev.stopPropagation(); if (ev.preventDefault) ev.preventDefault(); }
            applyFlowSpeed(v);
          });
          host.appendChild(b);
          tiers.push({ value: v, el: b });
        })(SPEED_TIERS[i]);
      }
      var stopEvents = ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'wheel', 'touchstart', 'touchend', 'contextmenu'];
      for (var s = 0; s < stopEvents.length; s++) {
        host.addEventListener(stopEvents[s], function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation(); });
      }
      doc.body.appendChild(host);
      flowUi = { doc: doc, host: host, styleEl: styleEl, tiers: tiers, open: false, timer: null };
      flowUi.timer = root.setInterval(syncFlowUi, 200);
      renderFlowUi();
      syncFlowUi();
    } catch (_) { flowUi = null; }
  }

