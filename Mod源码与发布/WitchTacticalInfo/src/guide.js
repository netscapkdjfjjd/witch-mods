(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchTacticalInfoGuide = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';
  var VERSION = '0.1.0';
  var ROOT_ID = 'witch-tactical-info-root';
  var PANEL_ID = 'wti-guide-panel';

  function createGuide(options) {
    options = options || {};
    var root = options.root;
    if (!root) throw new Error('WitchTacticalInfo: root window is required');
    var doc = options.document || root.document || null;
    var rules = options.rules || root.WitchTacticalInfoRules;
    var style = options.style || root.WitchTacticalInfoStyle;
    if (!rules || !rules.RULES || !rules.compareDice) throw new Error('WitchTacticalInfo: rules module is missing');
    if (!style || typeof style.buildCss !== 'function') throw new Error('WitchTacticalInfo: style module is missing');
    var pollMs = 200;
    if (typeof options.pollMs === 'number' && isFinite(options.pollMs) && options.pollMs >= 0) pollMs = options.pollMs;
    var state = {
      disposed: false, started: false, timer: null, node: null, surface: null, parent: null, shadow: false,
      toggle: null, panel: null, close: null, mineInput: null, enemyInput: null, clear: null, output: null,
      fonts: options.fonts || null, listeners: [], battleVisible: false, open: false,
      mine: null, enemy: null, relation: null, errorCount: 0, lastError: null
    };

    function errorInfo(error, where) {
      return {
        name: String(error && error.name || 'Error'), message: String(error && error.message || error),
        where: String(where || 'internal')
      };
    }
    function report(error, where) {
      state.errorCount++;
      state.lastError = errorInfo(error, where);
    }
    function el(tag, cls, text) {
      var node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined && text !== null) node.textContent = String(text);
      return node;
    }
    function attr(node, key, value) {
      if (node && typeof node.setAttribute === 'function') node.setAttribute(key, String(value));
    }
    function append(parent, child) { parent.appendChild(child); return child; }
    function listen(target, type, fn) {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn);
      state.listeners.push({ target: target, type: type, fn: fn });
    }
    function focus(node) {
      if (node && typeof node.focus === 'function') { try { node.focus(); } catch (_) {} }
    }

    function setOutput(text, kind) {
      if (!state.output) return;
      state.output.textContent = String(text);
      attr(state.output, 'data-state', kind);
    }
    function resetCalculator() {
      if (state.mineInput) state.mineInput.value = '';
      if (state.enemyInput) state.enemyInput.value = '';
      state.mine = null;
      state.enemy = null;
      state.relation = null;
      setOutput(rules.RULES.calc.empty, 'hint');
    }
    function updateCalculator() {
      var rawMine = state.mineInput && state.mineInput.value != null ? String(state.mineInput.value) : '';
      var rawEnemy = state.enemyInput && state.enemyInput.value != null ? String(state.enemyInput.value) : '';
      state.mine = null;
      state.enemy = null;
      state.relation = null;
      if (!rawMine.trim() || !rawEnemy.trim()) { setOutput(rules.RULES.calc.empty, 'hint'); return; }
      var mine = rules.parseDice(rawMine), enemy = rules.parseDice(rawEnemy);
      if (mine === null || enemy === null) { setOutput(rules.RULES.calc.invalid, 'invalid'); return; }
      state.mine = mine;
      state.enemy = enemy;
      state.relation = rules.compareDice(mine, enemy);
      setOutput(rules.comparisonText(mine, enemy), 'ready');
    }
    function onToggle() {
      if (state.disposed || !state.battleVisible) return;
      setOpen(!state.open);
    }
    function onClose() { setOpen(false); focus(state.toggle); }
    function onClear() { resetCalculator(); }
    function onInput() { updateCalculator(); }
    function onKeydown(event) {
      if (!state.open || !event) return;
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      try { if (typeof event.preventDefault === 'function') event.preventDefault(); } catch (_) {}
      try { if (typeof event.stopPropagation === 'function') event.stopPropagation(); } catch (_) {}
      setOpen(false);
      focus(state.toggle);
    }

    function makeField(text, aria, key) {
      var label = el('label', 'wti-field');
      label.appendChild(doc.createTextNode(text + ' '));
      var input = el('input', 'wti-input');
      input.type = 'number';
      input.step = '1';
      input.value = '';
      input.autocomplete = 'off';
      attr(input, 'inputmode', 'numeric');
      attr(input, 'aria-label', aria);
      attr(input, 'autocomplete', 'off');
      attr(input, 'data-wti', key);
      append(label, input);
      return { label: label, input: input };
    }

    function mountDom() {
      if (state.node) return true;
      if (!doc) doc = options.document || root.document || null;
      if (!doc || typeof doc.createElement !== 'function') return false;
      var body = doc.body || doc.documentElement;
      if (!body || typeof body.appendChild !== 'function') return false;
      var host = el('div', 'wti-host');
      host.id = ROOT_ID;
      attr(host, 'data-witch-tactical-info', VERSION);
      attr(host, 'aria-hidden', 'true');
      // Only our own transparent viewport-sized host is non-interactive; the small
      // disclosure button and an opened panel explicitly restore pointer events.
      host.style.position = 'fixed';
      host.style.left = '0'; host.style.top = '0'; host.style.right = '0'; host.style.bottom = '0';
      host.style.width = '100%'; host.style.height = '100%';
      host.style.zIndex = '2147482010';
      host.style.pointerEvents = 'none';
      host.style.display = 'none';
      host.style.background = 'transparent';
      host.style.border = '0';
      var surface = host;
      if (typeof host.attachShadow === 'function') {
        try {
          var shadowRoot = host.attachShadow({ mode: 'open' });
          if (shadowRoot && typeof shadowRoot.appendChild === 'function') { surface = shadowRoot; state.shadow = true; }
        } catch (error) { report(error, 'mount.shadow'); surface = host; state.shadow = false; }
      }
      var styleNode = el('style', 'wti-style');
      styleNode.textContent = style.buildCss(state.fonts);
      append(surface, styleNode);

      var toggle = el('button', 'wti-toggle', '? 骰点速查');
      toggle.type = 'button';
      attr(toggle, 'aria-label', '打开或收起骰点速查');
      attr(toggle, 'aria-expanded', 'false');
      attr(toggle, 'aria-controls', PANEL_ID);
      attr(toggle, 'title', '可选的新手速记；不改变出牌、数值或规则');
      append(surface, toggle);

      var panel = el('section', 'wti-panel');
      panel.id = PANEL_ID;
      attr(panel, 'role', 'dialog');
      attr(panel, 'aria-modal', 'false');
      attr(panel, 'aria-label', '骰点速查：公开玩家攻略速记');
      panel.hidden = true;
      var head = append(panel, el('div', 'wti-head'));
      var heading = append(head, el('div', 'wti-heading'));
      append(heading, el('div', 'wti-kicker', rules.RULES.kicker));
      append(heading, el('h2', 'wti-title', rules.RULES.title));
      var close = append(head, el('button', 'wti-x', '×'));
      close.type = 'button';
      attr(close, 'aria-label', '关闭速查');
      attr(close, 'title', '关闭（Esc）');
      append(panel, el('p', 'wti-lead', rules.RULES.lead));

      var bands = append(panel, el('ul', 'wti-bands'));
      attr(bands, 'aria-label', '三种骰点关系');
      rules.RULES.bands.forEach(function (band) {
        var item = append(bands, el('li', 'wti-band wti-band-' + band.key));
        attr(item, 'data-relation', band.key);
        append(item, el('div', 'wti-rel', band.relation));
        var copy = append(item, el('div', 'wti-copy'));
        append(copy, el('h3', 'wti-band-title', band.title));
        band.points.forEach(function (point) {
          var p = append(copy, el('p', 'wti-point'));
          append(p, el('b', '', point[0] + '：'));
          append(p, doc.createTextNode(point[1]));
        });
      });

      var notes = append(panel, el('div', 'wti-notes'));
      attr(notes, 'aria-label', '说明与边界');
      rules.RULES.notes.forEach(function (note) { append(notes, el('p', 'wti-note', note)); });

      var calc = append(panel, el('div', 'wti-calc'));
      var calcHead = append(calc, el('div', 'wti-calc-head'));
      append(calcHead, el('span', 'wti-calc-title', rules.RULES.calc.title));
      append(calcHead, el('span', 'wti-calc-hint', rules.RULES.calc.hint));
      var row = append(calc, el('div', 'wti-calc-row'));
      var mine = makeField('我', '手动填入：我亮出的骰点（不是实时读数）', 'mine');
      append(row, mine.label);
      append(row, el('span', 'wti-vs', '对'));
      var enemy = makeField('敌', '手动填入：对手亮出的骰点（不是实时读数）', 'enemy');
      append(row, enemy.label);
      var clear = append(row, el('button', 'wti-clear', rules.RULES.calc.clear));
      clear.type = 'button';
      attr(clear, 'aria-label', '清空手动试算');
      var output = append(calc, el('output', 'wti-output', rules.RULES.calc.empty));
      attr(output, 'aria-live', 'polite');
      attr(output, 'data-state', 'hint');
      append(surface, panel);

      body.appendChild(host);
      state.node = host;
      state.surface = surface;
      state.parent = body;
      state.toggle = toggle;
      state.panel = panel;
      state.close = close;
      state.mineInput = mine.input;
      state.enemyInput = enemy.input;
      state.clear = clear;
      state.output = output;
      listen(toggle, 'click', onToggle);
      listen(close, 'click', onClose);
      listen(clear, 'click', onClear);
      listen(mine.input, 'input', onInput);
      listen(enemy.input, 'input', onInput);
      listen(host, 'keydown', onKeydown);
      return true;
    }

    function setOpen(next) {
      next = !!next;
      if (state.disposed || !state.battleVisible) next = false;
      state.open = next;
      if (state.panel) state.panel.hidden = !next;
      if (state.toggle) attr(state.toggle, 'aria-expanded', next ? 'true' : 'false');
      if (!next) resetCalculator();
    }

    // The ONLY game property we read is the original engine's active-battle flag.
    // No hands, played cards, intents, dice, curses, randomness or actors are read.
    function isBattleActive() {
      try {
        var battle = root.GameBattle;
        return !!(battle && battle.state === 2);
      } catch (error) { report(error, 'isBattleActive'); return false; }
    }

    function syncVisibility() {
      var active = isBattleActive();
      state.battleVisible = active;
      if (state.node) {
        state.node.style.display = active ? 'block' : 'none';
        attr(state.node, 'aria-hidden', active ? 'false' : 'true');
      }
      if (!active && state.open) setOpen(false);
    }

    function tick() {
      if (state.disposed) return getState();
      try {
        syncVisibility();
        if (!state.node && mountDom()) syncVisibility();
      } catch (error) { report(error, 'tick'); }
      return getState();
    }

    function timerHost() { return options.timers || root; }
    function schedule() {
      if (state.disposed || state.timer !== null || pollMs === 0) return;
      var host = timerHost();
      try {
        if (typeof host.setInterval !== 'function') return;
        var id = host.setInterval(function () { tick(); }, pollMs);
        state.timer = id === undefined ? null : id;
      } catch (error) { state.timer = null; report(error, 'schedule'); }
    }
    function unschedule() {
      if (state.timer === null) return;
      var host = timerHost(), id = state.timer;
      state.timer = null;
      try { if (typeof host.clearInterval === 'function') host.clearInterval(id); } catch (error) { report(error, 'unschedule'); }
    }
    function start() {
      if (state.disposed) return false;
      if (state.started) return true;
      state.started = true;
      tick();
      schedule();
      return true;
    }
    function toggle() {
      if (!state.disposed && state.battleVisible && state.node) setOpen(!state.open);
      return getState();
    }
    function open() {
      if (!state.disposed && state.battleVisible && state.node) setOpen(true);
      return getState();
    }
    function close() {
      if (!state.disposed) setOpen(false);
      return getState();
    }
    function getState() {
      var phase = 'waiting';
      if (state.disposed) phase = 'disposed';
      else if (state.started && state.node) phase = state.open ? 'open' : 'available';
      return {
        version: VERSION, phase: phase, disposed: state.disposed, started: state.started,
        mounted: !!state.node, shadow: state.shadow, battleVisible: state.battleVisible, open: state.open,
        manual: { mine: state.mine, enemy: state.enemy, relation: state.relation },
        writesSave: false, hooksGameMethods: false, errorCount: state.errorCount,
        lastError: state.lastError ? { name: state.lastError.name, message: state.lastError.message, where: state.lastError.where } : null
      };
    }
    function dispose() {
      if (state.disposed) return getState();
      state.disposed = true;
      state.started = false;
      unschedule();
      while (state.listeners.length) {
        var item = state.listeners.pop();
        try { if (typeof item.target.removeEventListener === 'function') item.target.removeEventListener(item.type, item.fn); } catch (_) {}
      }
      state.open = false;
      state.battleVisible = false;
      var node = state.node;
      state.node = null; state.surface = null; state.parent = null;
      state.toggle = null; state.panel = null; state.close = null; state.mineInput = null; state.enemyInput = null; state.clear = null; state.output = null;
      if (node) {
        try { if (node.parentNode) node.parentNode.removeChild(node); } catch (_) {}
      }
      state.mine = null; state.enemy = null; state.relation = null;
      return getState();
    }
    return Object.freeze({ version: VERSION, start: start, tick: tick, toggle: toggle, open: open, close: close, getState: getState, dispose: dispose });
  }
  return Object.freeze({ version: VERSION, ROOT_ID: ROOT_ID, PANEL_ID: PANEL_ID, createGuide: createGuide });
}));
