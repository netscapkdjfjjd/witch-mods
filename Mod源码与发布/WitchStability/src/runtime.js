/*!
 * WitchStability / 战斗观察哨 — read-only native-state adapter and overlay.
 * It does not wrap, replace, pause or invoke any native game method.
 * It does not call, wrap, replace or pause native methods. Reading two purely
 * computed native getters (helper menu flag, dialog flag) does run their audited
 * accessors and the Laya .stage getter; see README for the exact chain.
 * The only timer is the observer's own setInterval; nothing is written to disk.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root, require('./core.js'));
  else root.WitchStabilityRuntime = factory(root, root.WitchStabilityCore);
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function (defaultRoot, Core) {
  'use strict';
  var VERSION = '0.2.0';
  var TASK_NAME = 'battlersActionTask';
  var STYLE_ID = 'witch-stability-style';
  var ROOT_ID = 'witch-stability-root';

  function isObjectish(v) { return v !== null && (typeof v === 'object' || typeof v === 'function'); }
  function prop(obj, key) {
    if (!isObjectish(obj)) return undefined;
    try { return obj[key]; } catch (_) { return undefined; }
  }
  function num(value) { return typeof value === 'number' && isFinite(value) ? value : null; }
  function bool(value) { return value === true || value === false ? value : null; }
  function arr(value) { return Array.isArray(value) ? value : null; }
  function errText(e) { return e && e.message ? String(e.message) : String(e); }

  // Read only data fields confirmed in the reliable static engine analysis.
  // No native method is explicitly invoked. Two native getters are read by
  // design: GameBattleHelper.isOpendBattleMenu (calls GameUI.get and reads
  // .stage) and GameDialog.isInDialog (reads .stage). Audited as side-effect
  // free apart from UI lookup/stage access; no logger/writer is on that chain.
  // Battler.isDead is deliberately NOT read: actor.dead is the underlying data.
  // Guarded property access tolerates missing or partially initialised objects.
  function actorRef(battle, battler) {
    if (!isObjectish(battler)) return { side: null, index: null };
    var players = arr(prop(battle, 'playerBattlers'));
    var enemies = arr(prop(battle, 'enemyBattlers'));
    var i;
    if (players) { for (i = 0; i < players.length; i++) if (players[i] === battler) return { side: 'ally', index: i }; }
    if (enemies) { for (i = 0; i < enemies.length; i++) if (enemies[i] === battler) return { side: 'enemy', index: i }; }
    return { side: null, index: null };
  }

  function readObservation(root) {
    var blank = Core.normalizeObservation(null);
    try {
      var battle = prop(root, 'GameBattle');
      var state = num(prop(battle, 'state'));
      if (!isObjectish(battle) || state === null) return blank;
      var active = state === 2;
      var action = prop(root, 'GameBattleAction');
      var ai = prop(root, 'GameBattleAI');
      var controller = prop(root, 'GameBattleController');
      var helper = prop(root, 'GameBattleHelper');
      var dialog = prop(root, 'GameDialog');
      var sync = prop(root, 'SyncTask');
      var from = prop(action, 'fromBattler');
      var aiActor = prop(ai, 'currentBattler');
      var operated = prop(controller, 'currentOperationBattler');
      var fromRef = actorRef(battle, from);
      var aiRef = actorRef(battle, aiActor);
      var opRef = actorRef(battle, operated);
      var cmd = num(prop(from, 'battleCommandType'));
      // Never substitute GameBattleAI.currentBattler's command type: it can be
      // a stale reference to another battler and would misattribute this action.
      var flags = prop(sync, 'taskExecuteing');
      var lists = prop(sync, 'taskLists');
      var queue = prop(lists, TASK_NAME);
      var units = [];
      function collect(list, side) {
        var a = arr(list);
        if (!a) return;
        for (var i = 0; i < a.length; i++) {
          var b = a[i];
          if (!isObjectish(b)) continue;
          var actor = prop(b, 'actor');
          var hp = num(prop(actor, 'hp'));
          var sp = num(prop(actor, 'sp'));
          // Native isDead is a getter returning actor.dead. Read the plain actor
          // field directly and do not fall back to unverified battler.hp. If an
          // actor is absent/partial, its unit fields remain unknown (null).
          units.push({ side: side, index: i, dead: bool(prop(actor, 'dead')), hp: hp, sp: sp });
        }
      }
      collect(prop(battle, 'playerBattlers'), 'ally');
      collect(prop(battle, 'enemyBattlers'), 'enemy');
      var menuFlag = prop(helper, 'isOpendBattleMenu');
      var dialogFlag = prop(dialog, 'isInDialog');
      return Core.normalizeObservation({
        active: active,
        engineState: state,
        turnPhase: num(prop(battle, 'inTurnStage')),
        round: num(prop(battle, 'battleRound')),
        playerControlEnabled: bool(prop(battle, 'playerControlEnabled')),
        dialogOpen: bool(dialogFlag),
        menuOpen: bool(menuFlag),
        action: {
          inAction: bool(prop(action, 'inAction')),
          actorSide: fromRef.side, actorIndex: fromRef.index, commandType: cmd,
          currentHitTarget: num(prop(action, 'currentHitTarget')),
          totalHitTarget: num(prop(action, 'totalHitTarget')),
          currentHitTimes: num(prop(action, 'currentHitTimes')),
          totalHitTimes: num(prop(action, 'totalHitTimes'))
        },
        ai: { isInAction: bool(prop(ai, 'isInAction')), actorSide: aiRef.side, actorIndex: aiRef.index, commandType: num(prop(aiActor, 'battleCommandType')) },
        controller: { stage: num(prop(controller, 'playerControlBattlerStage')), operationSide: opRef.side, operationIndex: opRef.index },
        scheduler: { actionTaskRunning: bool(prop(flags, TASK_NAME)), actionQueueLength: num(prop(queue, 'length')) },
        units: units
      });
    } catch (_) {
      return blank;
    }
  }

  var CSS = [
    "@font-face{font-family:'WitchStabilityNativeTitle';src:url('asset/font/站酷快乐体2016修订版.ttf') format('truetype');font-display:swap;}",
    "#witch-stability-root{position:fixed;right:18px;bottom:18px;z-index:2147483000;display:none;flex-direction:column;align-items:flex-end;gap:9px;max-width:calc(100vw - 24px);color:#fff0d2;font-family:'Source Han Sans','Microsoft YaHei','PingFang SC',sans-serif;font-size:13px;line-height:1.55;text-align:left;pointer-events:none;isolation:isolate;letter-spacing:.1px;}",
    "#witch-stability-root.ws-visible{display:flex;}",
    "#witch-stability-root *{box-sizing:border-box;}",
    ".ws-pill,.ws-panel{pointer-events:auto;}",
    ".ws-pill{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:7px;min-height:38px;padding:5px 13px 5px 7px;border:2.5px solid #170f1c;border-radius:999px;background:linear-gradient(160deg,#472a50 0%,#2b1933 100%);color:#fff0d2;font:700 13px/1.2 'Source Han Sans','Microsoft YaHei',sans-serif;letter-spacing:.3px;box-shadow:inset 0 0 0 1px rgba(255,205,110,.18),0 3px 0 #140b18,0 7px 16px rgba(0,0,0,.38);cursor:pointer;transition:transform .12s ease,filter .12s ease;}",
    ".ws-pill:hover{filter:brightness(1.08);transform:translateY(-1px);}",
    ".ws-pill:active{transform:translateY(2px);box-shadow:0 1px 0 #140b18;}",
    ".ws-pill:focus-visible,.ws-btn:focus-visible,.ws-report:focus-visible{outline:3px solid #ffe39b;outline-offset:2px;}",
    ".ws-pill-icon{width:25px;height:25px;flex:0 0 25px;border-radius:50%;background:#fff2d9 url('icon.png') center/contain no-repeat;border:2px solid #170f1c;box-shadow:0 1px 0 rgba(0,0,0,.35);}",
    ".ws-pill-dot{width:8px;height:8px;flex:0 0 8px;border-radius:50%;background:#ffc44d;box-shadow:0 0 0 2px rgba(255,196,77,.16);}",
    ".ws-pill-text{white-space:nowrap;}",
    ".ws-pill-chev{margin-left:1px;color:#ffc44d;font-size:15px;line-height:1;transform:translateY(-1px);}",
    ".ws-root.ws-alert .ws-pill{border-color:#170f1c;background:linear-gradient(160deg,#5a284d 0%,#351a38 100%);box-shadow:inset 0 0 0 1.5px #ff6eac,0 3px 0 #140b18,0 0 18px rgba(255,77,156,.25);}",
    ".ws-root.ws-alert .ws-pill-dot{background:#ff6eac;box-shadow:0 0 0 3px rgba(255,110,172,.16);animation:ws-beacon 1.8s ease-in-out infinite;}",
    ".ws-root.ws-waiting .ws-pill-dot{background:#ff9bc4;box-shadow:0 0 0 2px rgba(255,155,196,.15);}",
    "@keyframes ws-beacon{0%,100%{box-shadow:0 0 0 2px rgba(255,110,172,.16);}50%{box-shadow:0 0 0 5px rgba(255,110,172,.05);}}",
    ".ws-panel{width:352px;max-width:calc(100vw - 28px);max-height:calc(100vh - 86px);overflow:auto;padding:15px 16px 14px;border:2.5px solid #170f1c;border-radius:21px;background:radial-gradient(120% 80% at 100% 0%,rgba(255,91,163,.11) 0%,rgba(255,91,163,0) 48%),linear-gradient(155deg,#3b2444 0%,#27192f 58%,#302038 100%);box-shadow:inset 0 0 0 1px rgba(255,210,132,.17),0 4px 0 #140b18,0 12px 26px rgba(0,0,0,.46);scrollbar-width:thin;scrollbar-color:#795280 transparent;}",
    ".ws-panel[hidden],.ws-report[hidden]{display:none!important;}",
    ".ws-root.ws-alert .ws-panel{box-shadow:inset 0 0 0 1.5px rgba(255,126,180,.62),0 4px 0 #140b18,0 12px 26px rgba(0,0,0,.46);}",
    ".ws-head{display:flex;align-items:center;gap:10px;margin-bottom:8px;}",
    ".ws-panel-icon{width:42px;height:42px;flex:0 0 42px;border-radius:15px;background:#fff2d9 url('icon.png') center/contain no-repeat;border:2.5px solid #170f1c;box-shadow:0 2px 0 rgba(0,0,0,.32);transform:rotate(-3deg);}",
    ".ws-title-box{min-width:0;flex:1;}",
    ".ws-title{font-family:'WitchStabilityNativeTitle','站酷快乐体2016修订版','Microsoft YaHei',sans-serif;font-size:23px;font-weight:700;line-height:1.15;color:#ffe293;letter-spacing:1px;text-shadow:0 2px 0 #170f1c,1px 0 0 #170f1c,-1px 0 0 #170f1c;white-space:nowrap;}",
    ".ws-subtitle{font-size:10.5px;color:#e2c2df;letter-spacing:.7px;margin-top:2px;}",
    ".ws-badge{flex:0 0 auto;align-self:flex-start;padding:2px 8px;border-radius:8px;border:1.5px solid #170f1c;background:#ff68aa;color:#241329;font-size:10.5px;font-weight:800;letter-spacing:.5px;box-shadow:0 1.5px 0 #170f1c;transform:rotate(2deg);}",
    ".ws-headline{margin:1px 0 4px;font-size:16px;line-height:1.45;font-weight:800;color:#ffe4a3;letter-spacing:.25px;}",
    ".ws-root.ws-flowing .ws-headline{color:#bdf1cb;}",
    ".ws-root.ws-alert .ws-headline{color:#ffd0e4;}",
    ".ws-detail{margin:0 0 10px;color:#ead4e5;font-size:12px;line-height:1.65;}",
    ".ws-facts{margin:0;padding:8px 10px;border-radius:13px;border:1.5px solid rgba(255,210,132,.19);background:rgba(20,11,25,.38);display:grid;grid-template-columns:62px minmax(0,1fr);column-gap:8px;row-gap:4px;font-size:12px;line-height:1.6;}",
    ".ws-facts dt{color:#d6aed5;white-space:nowrap;}",
    ".ws-facts dd{margin:0;color:#fff0d2;overflow-wrap:anywhere;}",
    ".ws-root.ws-alert .ws-elapsed{color:#ffc9df;font-weight:800;}",
    ".ws-copy-status{min-height:0;margin:0;color:#bdf1cb;font-size:11.5px;line-height:1.5;overflow-wrap:anywhere;}",
    ".ws-copy-status.ws-show{margin-top:8px;}",
    ".ws-copy-status.ws-bad{color:#ffc1d8;}",
    ".ws-report{display:block;width:100%;height:150px;margin-top:8px;padding:8px;border:1.5px solid #ffc44d;border-radius:11px;background:#180f1e;color:#ffe4b0;font:11px/1.5 Consolas,'Source Han Sans',monospace;resize:vertical;user-select:text;-webkit-user-select:text;}",
    ".ws-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:11px;align-items:center;}",
    ".ws-btn{appearance:none;-webkit-appearance:none;min-height:32px;padding:5px 11px;border:2px solid #170f1c;border-radius:999px;font:700 12px/1.25 'Source Han Sans','Microsoft YaHei',sans-serif;letter-spacing:.15px;cursor:pointer;transition:transform .1s ease,filter .1s ease;}",
    ".ws-btn:hover{filter:brightness(1.08);}",
    ".ws-btn:active{transform:translateY(2px);box-shadow:none!important;}",
    ".ws-btn-primary{color:#2a172e;background:linear-gradient(180deg,#ffd86a 0%,#ffc44d 100%);box-shadow:0 2.5px 0 #170f1c;}",
    ".ws-btn-quiet{color:#ffe4cf;background:rgba(95,59,111,.72);box-shadow:0 2px 0 #170f1c;}",
    ".ws-foot{margin-top:9px;padding-top:8px;border-top:1px dashed rgba(255,210,132,.23);font-size:10.5px;line-height:1.6;color:#cdb0cf;letter-spacing:.15px;}",
    "@media (prefers-reduced-motion:reduce){.ws-pill,.ws-btn{transition:none;}.ws-root.ws-alert .ws-pill-dot{animation:none;}}"
  ].join('\n');

  function createOverlay(doc, root, monitor, env) {
    var els = {};
    var expanded = false;
    var visible = false;
    var lastAutoEpisode = null;
    var autoOpened = false;
    var attached = false;
    var statusTimer = null;
    var lastText = {};
    var cssNode = null, container = null;

    function make(tag, className, text) {
      var n = doc.createElement(tag);
      if (className) n.className = className;
      if (text !== undefined && text !== null) n.textContent = text;
      return n;
    }
    function setText(node, key, value) {
      value = String(value);
      if (lastText[key] === value) return;
      lastText[key] = value;
      node.textContent = value;
    }
    function setClass(node, key, value) {
      if (lastText[key] === value) return;
      lastText[key] = value;
      node.className = value;
    }
    function attr(node, k, v) { try { node.setAttribute(k, v); } catch (_) {} }
    function append(parent, child) { parent.appendChild(child); return child; }

    function clearStatusTimer() { if (statusTimer !== null) { try { env.clearTimeout(statusTimer); } catch (_) {} statusTimer = null; } }
    function setCopyStatus(text, bad) {
      clearStatusTimer();
      els.copyStatus.textContent = text || '';
      els.copyStatus.className = 'ws-copy-status' + (text ? ' ws-show' : '') + (bad ? ' ws-bad' : '');
      if (text && !bad) {
        statusTimer = env.setTimeout(function () { statusTimer = null; try { els.copyStatus.textContent = ''; els.copyStatus.className = 'ws-copy-status'; } catch (_) {} }, 6000);
      }
    }

    function meta() { return { now: env.now(), pollMs: env.pollMs, uiAttached: attached }; }
    function currentReport() { return Core.stringifySnapshot(monitor.getState(), meta()); }

    function copySucceeded() {
      els.report.hidden = true;
      setCopyStatus('已复制只读快照。只包含本 Mod 的状态字段，不含角色名、剧情或存档。', false);
      els.btnCopy.textContent = '已复制 ✓';
      // One expiry resets both the confirmation and the button label.
      clearStatusTimer();
      statusTimer = env.setTimeout(function () { statusTimer = null; try { els.copyStatus.textContent = ''; els.copyStatus.className = 'ws-copy-status'; els.btnCopy.textContent = '复制只读快照'; } catch (_) {} }, 4500);
    }
    function copyFailed() {
      els.report.hidden = false;
      setCopyStatus('浏览器未允许写入剪贴板。下方文本已选中，请按 Ctrl+C 手动复制。', true);
      try { els.report.focus(); els.report.select(); if (els.report.setSelectionRange) els.report.setSelectionRange(0, els.report.value.length); } catch (_) {}
    }
    function copySnapshot() {
      var text;
      try { text = currentReport(); } catch (e) { setCopyStatus('生成快照失败：' + errText(e), true); return false; }
      els.report.value = text;
      var nav = prop(root, 'navigator');
      var clip = prop(nav, 'clipboard');
      if (clip && typeof clip.writeText === 'function') {
        try {
          var pending = clip.writeText(text);
          if (pending && typeof pending.then === 'function') {
            pending.then(copySucceeded, copyFailed);
            setCopyStatus('正在复制只读快照…', false);
            return true;
          }
        } catch (_) { /* fall through to the local copy command */ }
      }
      // Legacy/file-origin fallback: only touches our own textarea and clipboard.
      try {
        els.report.hidden = false;
        els.report.focus();
        els.report.select();
        if (els.report.setSelectionRange) els.report.setSelectionRange(0, els.report.value.length);
        var ok = typeof doc.execCommand === 'function' && doc.execCommand('copy') === true;
        if (ok) { copySucceeded(); return true; }
      } catch (_) {}
      copyFailed();
      return false;
    }

    function recount() {
      // Observer-only. No callback or method on any game object is called.
      monitor.reset();
      lastAutoEpisode = null;
      expanded = false;
      autoOpened = false;
      clearStatusTimer();
      els.btnCopy.textContent = '复制只读快照';
      setCopyStatus('', false);
      els.report.hidden = true;
      env.retick();
    }

    function attach() {
      if (attached) return;
      if (!doc || !doc.head || !doc.body || typeof doc.createElement !== 'function') throw new Error('DOM is not ready');
      var existing = doc.getElementById ? doc.getElementById(ROOT_ID) : null;
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      cssNode = make('style');
      cssNode.textContent = CSS;
      attr(cssNode, 'id', STYLE_ID);
      append(doc.head, cssNode);

      container = make('div', 'ws-root');
      attr(container, 'id', ROOT_ID);
      attr(container, 'lang', 'zh-CN');
      var panel = make('section', 'ws-panel');
      panel.hidden = true;
      attr(panel, 'role', 'region');
      attr(panel, 'aria-label', '战斗观察哨：只读战斗状态');
      append(container, panel);

      var head = append(panel, make('div', 'ws-head'));
      append(head, make('div', 'ws-panel-icon'));
      var titleBox = append(head, make('div', 'ws-title-box'));
      append(titleBox, make('div', 'ws-title', Core.TITLE));
      append(titleBox, make('div', 'ws-subtitle', '黏糊冒险 · 只读战场观察'));
      append(head, make('span', 'ws-badge', 'READ ONLY'));
      els.headline = append(panel, make('div', 'ws-headline'));
      attr(els.headline, 'aria-live', 'polite');
      els.detail = append(panel, make('p', 'ws-detail'));
      var facts = append(panel, make('dl', 'ws-facts'));
      els.fact = {};
      var rows = [['elapsed', '观察'], ['phase', '阶段'], ['round', '回合'], ['action', '行动'], ['input', '玩家输入'], ['task', '行动队列'], ['units', '单位']];
      rows.forEach(function (r) {
        append(facts, make('dt', '', r[1]));
        els.fact[r[0]] = append(facts, make('dd'));
      });
      els.copyStatus = append(panel, make('div', 'ws-copy-status'));
      attr(els.copyStatus, 'role', 'status');
      els.report = append(panel, make('textarea', 'ws-report'));
      els.report.hidden = true;
      attr(els.report, 'readonly', 'readonly');
      attr(els.report, 'aria-label', '只读诊断快照，可手动选择复制');
      attr(els.report, 'spellcheck', 'false');
      var actions = append(panel, make('div', 'ws-actions'));
      els.btnCopy = append(actions, make('button', 'ws-btn ws-btn-primary', '复制只读快照'));
      attr(els.btnCopy, 'type', 'button');
      els.btnRecount = append(actions, make('button', 'ws-btn ws-btn-quiet', '重新计时'));
      attr(els.btnRecount, 'type', 'button');
      attr(els.btnRecount, 'title', '只重置观察哨自己的计时，不改动游戏');
      els.btnCollapse = append(actions, make('button', 'ws-btn ws-btn-quiet', '收起'));
      attr(els.btnCollapse, 'type', 'button');
      append(panel, make('div', 'ws-foot', '只读 · 不代打 · 不跳过 · 不结束战斗 · 不写存档。阈值只是观察参数，不是故障诊断，更不是对玩家或角色的评价。'));

      var pill = append(container, make('button', 'ws-pill'));
      attr(pill, 'type', 'button');
      attr(pill, 'aria-label', '展开或收起战斗观察哨（只读）');
      attr(pill, 'aria-expanded', 'false');
      attr(pill, 'title', '点击展开只读战斗快照；不会向游戏发送任何操作');
      append(pill, make('span', 'ws-pill-icon'));
      append(pill, make('span', 'ws-pill-dot'));
      els.pillText = append(pill, make('span', 'ws-pill-text', '战斗观察中'));
      append(pill, make('span', 'ws-pill-chev', '▴'));
      els.panel = panel;
      els.pill = pill;

      function toggle() {
        expanded = !expanded;
        autoOpened = false;
        render(monitor.getState());
      }
      function stop(e) { if (e && typeof e.stopPropagation === 'function') e.stopPropagation(); }
      ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu', 'wheel', 'keydown', 'keyup', 'keypress'].forEach(function (evt) { container.addEventListener(evt, stop, false); });
      pill.addEventListener('click', toggle, false);
      els.btnCopy.addEventListener('click', copySnapshot, false);
      els.btnCollapse.addEventListener('click', toggle, false);
      els.btnRecount.addEventListener('click', recount, false);
      els.report.addEventListener('click', function (e) { stop(e); try { els.report.select(); } catch (_) {} }, false);
      append(doc.body, container);
      attached = true;
    }

    function render(state) {
      if (!attached) return;
      var v = Core.present(state);
      visible = state.status !== 'idle' && state.status !== 'error';
      if (state.status === 'idle') {
        expanded = false;
        lastAutoEpisode = null;
        autoOpened = false;
        clearStatusTimer();
        els.btnCopy.textContent = '复制只读快照';
        setCopyStatus('', false);
        els.report.hidden = true;
      }
      if (state.status === 'long-no-change' && lastAutoEpisode !== state.episode) {
        expanded = true;
        autoOpened = true;
        lastAutoEpisode = state.episode;
      } else if (state.status !== 'long-no-change') {
        // Only an automatic inspection panel retracts when progress resumes;
        // a panel opened manually by the player is left where they put it.
        if (autoOpened) { expanded = false; autoOpened = false; }
        lastAutoEpisode = null;
      }
      var cls = 'ws-root ' + (visible ? 'ws-visible ' : '') + 'ws-' + v.tone + (expanded ? ' ws-expanded' : '');
      setClass(container, 'rootClass', cls);
      setText(els.pillText, 'pill', v.short || Core.TITLE);
      attr(els.pill, 'aria-expanded', expanded ? 'true' : 'false');
      els.panel.hidden = !(visible && expanded);
      setText(els.headline, 'headline', v.title);
      setText(els.detail, 'detail', v.detail);
      setText(els.fact.elapsed, 'elapsed', v.elapsedLine);
      els.fact.elapsed.className = 'ws-elapsed';
      setText(els.fact.phase, 'phase', v.phaseLine);
      setText(els.fact.round, 'round', v.roundLine);
      setText(els.fact.action, 'action', v.actionLine);
      setText(els.fact.input, 'input', v.inputLine);
      setText(els.fact.task, 'task', v.taskLine);
      setText(els.fact.units, 'units', v.unitsLine);
    }

    function dispose() {
      clearStatusTimer();
      try { if (container && container.parentNode) container.parentNode.removeChild(container); else if (container && container.remove) container.remove(); } catch (_) {}
      try { if (cssNode && cssNode.parentNode) cssNode.parentNode.removeChild(cssNode); } catch (_) {}
      attached = false;
      container = null;
      cssNode = null;
    }

    return { attach: attach, render: render, dispose: dispose, copySnapshot: copySnapshot, recount: recount, isAttached: function () { return attached; } };
  }

  function createRuntime(options) {
    options = options || {};
    var env = options.root || defaultRoot;
    if (!Core) throw new Error('WitchStability core is missing');
    if (!env) throw new Error('No window available');
    var doc = options.document || env.document || null;
    var NativeDate = env.Date || Date;
    var realNow = function () { return NativeDate.now ? NativeDate.now() : new NativeDate().getTime(); };
    var now = options.now || realNow;
    var nativeSetInterval = typeof env.setInterval === 'function' ? env.setInterval.bind(env) : null;
    var nativeClearInterval = typeof env.clearInterval === 'function' ? env.clearInterval.bind(env) : null;
    var nativeSetTimeout = typeof env.setTimeout === 'function' ? env.setTimeout.bind(env) : null;
    var nativeClearTimeout = typeof env.clearTimeout === 'function' ? env.clearTimeout.bind(env) : null;
    var pollMs = typeof options.pollMs === 'number' && isFinite(options.pollMs) && options.pollMs >= 50 ? Math.floor(options.pollMs) : Core.DEFAULT_POLL_MS;
    var monitor = Core.createMonitor({ stallMs: options.stallMs, maxGapMs: options.maxGapMs });
    var started = false, disposed = false, timer = null, overflow = null, runtimeError = null, uiError = null;
    var overlay = null;

    function nowMs() {
      try { var n = Number(now()); return isFinite(n) ? n : null; } catch (_) { return null; }
    }
    function snapshotMeta() { return { now: nowMs(), pollMs: pollMs, uiAttached: !!(overlay && overlay.isAttached()) }; }
    function isPageHidden() { return !!doc && (doc.hidden === true || doc.visibilityState === 'hidden'); }

    function tickNow() {
      if (disposed) return monitor.getState();
      var state;
      try {
        var raw = readObservation(env);
        raw.suspended = isPageHidden();
        var at = nowMs();
        if (at === null) throw new Error('Clock returned a non-finite value');
        state = monitor.tick(raw, at);
        runtimeError = null;
      } catch (e) {
        runtimeError = errText(e);
        // The diagnostic itself failed; do not leave an old flow/alarm status
        // on screen. This only invalidates the observer's own tracking.
        state = monitor.tick(null, NaN);
      }
      if (overlay) { try { overlay.render(state); } catch (e) { uiError = errText(e); } }
      return state;
    }

    function start() {
      if (disposed) throw new Error('This runtime instance has been disposed; create a new one');
      if (started) return api;
      started = true;
      try { overlay = createOverlay(doc, env, monitor, { now: nowMs, pollMs: pollMs, retick: tickNow, setTimeout: nativeSetTimeout, clearTimeout: nativeClearTimeout }); overlay.attach(); }
      catch (e) { uiError = errText(e); overlay = null; }
      try {
        tickNow();
        if (typeof nativeSetInterval !== 'function') throw new Error('setInterval is unavailable');
        timer = nativeSetInterval(tickNow, pollMs);
        if (timer && typeof timer === 'object' && typeof timer.unref === 'function') timer.unref();
      } catch (e) { runtimeError = errText(e); timer = null; }
      return api;
    }

    function stop() {
      if (timer !== null) { try { nativeClearInterval(timer); } catch (_) {} timer = null; }
      return api;
    }

    function dispose() {
      if (disposed) return getState();
      disposed = true;
      stop();
      if (overflow !== null) { try { if (nativeClearTimeout) nativeClearTimeout(overflow); } catch (_) {} overflow = null; }
      if (overlay) { try { overlay.dispose(); } catch (_) {} overlay = null; }
      monitor.reset();
      try { if (env.__WitchStabilityRuntime === api) delete env.__WitchStabilityRuntime; } catch (_) {}
      return getState();
    }

    function getState() {
      return {
        mod: Core.NAME, version: VERSION, started: started, disposed: disposed, timerActive: timer !== null,
        pollMs: pollMs, uiAttached: !!(overlay && overlay.isAttached()), uiError: uiError, runtimeError: runtimeError,
        monitor: monitor.getState(), writesToDisk: false, automaticRecovery: false, nativeMethodsReplaced: false,
        nativeGettersObserved: true, nativeMethodsCalledDirectly: false, nativeWrites: false
      };
    }
    function getSnapshot() { return Core.makeSnapshot(monitor.getState(), snapshotMeta()); }
    function getSnapshotText() { return Core.stringifySnapshot(monitor.getState(), snapshotMeta()); }

    var api = {
      version: VERSION, start: start, stop: stop, dispose: dispose, getState: getState, getSnapshot: getSnapshot, getSnapshotText: getSnapshotText,
      tickNow: tickNow, resetObservation: function () { monitor.reset(); return tickNow(); }, core: Core
    };
    return api;
  }

  function createPublicApi(root) {
    root = root || defaultRoot;
    var runtime = null;
    var bootError = null;
    function noteBootError(e) { bootError = errText(e); try { root.__WitchStabilityBootError = bootError; } catch (_) {} }
    function autoStart() {
      try {
        if (runtime && runtime.getState().started && !runtime.getState().disposed) return runtime;
        runtime = createRuntime({ root: root });
        root.__WitchStabilityRuntime = runtime;
        runtime.start();
        bootError = null;
        return runtime;
      } catch (e) { bootError = errText(e); try { root.__WitchStabilityBootError = bootError; } catch (_) {} return null; }
    }
    function dispose() {
      var result = runtime ? runtime.dispose() : null;
      try { if (root.__WitchStabilityRuntime === runtime) delete root.__WitchStabilityRuntime; } catch (_) {}
      try { if (root.__WitchStabilityApi === publicApi) delete root.__WitchStabilityApi; } catch (_) {}
      runtime = null;
      return result;
    }
    var publicApi = Object.freeze({
      version: VERSION, name: Core.NAME, title: Core.TITLE,
      autoStart: autoStart, dispose: dispose, noteBootError: noteBootError,
      getRuntime: function () { return runtime; }, getBootError: function () { return bootError; },
      getState: function () { return runtime ? runtime.getState() : { started: false, disposed: false, bootError: bootError }; },
      getSnapshot: function () { return runtime ? runtime.getSnapshot() : null; },
      getSnapshotText: function () { return runtime ? runtime.getSnapshotText() : ''; },
      createRuntime: createRuntime, readObservation: readObservation, core: Core
    });
    return publicApi;
  }
  function shouldAutoStart(root) {
    return !!(root && root.document && typeof root.document.createElement === 'function' && root.__WITCH_STABILITY_NO_AUTO__ !== true);
  }

  return Object.freeze({ VERSION: VERSION, readObservation: readObservation, createRuntime: createRuntime, createPublicApi: createPublicApi, shouldAutoStart: shouldAutoStart, CSS: CSS });
}));
