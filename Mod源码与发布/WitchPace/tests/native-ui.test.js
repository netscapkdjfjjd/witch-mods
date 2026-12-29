'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SOURCE = path.join(__dirname, '..', 'src', 'native-ui.js');
const BUNDLE = fs.readFileSync(SOURCE, 'utf8');
const { createNativeUI, DEFAULT_LAYOUT, DEFAULT_MODES } = require(SOURCE);
const NAMESPACE = require(SOURCE);

class FakeTimers {
  constructor() { this.next = 1; this.intervals = new Map(); }
  setInterval(fn, ms) { const id = this.next++; this.intervals.set(id, { fn, ms }); return id; }
  clearInterval(id) { this.intervals.delete(id); }
  fire() { for (const entry of Array.from(this.intervals.values())) entry.fn(); }
  get size() { return this.intervals.size; }
}

class FakeText {
  constructor() {
    this.name = '';
    this.parent = null;
    this.children = [];
    this.handlers = [];
    this.destroyed = false;
    this.destroyCalls = 0;
    this.text = '';
    this.font = '';
    this.fontSize = 0;
    this.color = '';
    this.align = '';
    this.valign = '';
    this.mouseEnabled = false;
    this.x = this.y = 0;
    this.width = this.height = 0;
    this.offThrows = false;
    this.offCalls = 0;
    FakeText.instances.push(this);
  }
  pos(x, y) { this.x = x; this.y = y; return this; }
  size(w, h) { this.width = w; this.height = h; return this; }
  on(type, caller, fn) { this.handlers.push({ type, caller, fn }); }
  off(type, caller, fn) {
    this.offCalls++;
    if (this.offThrows) throw new Error('off unavailable for ' + type);
    const index = this.handlers.findIndex((h) => h.type === type && h.caller === caller && h.fn === fn);
    if (index >= 0) this.handlers.splice(index, 1);
  }
  fire(type) {
    const event = { type, stopped: 0, stopPropagation() { this.stopped++; } };
    for (const h of this.handlers.filter((entry) => entry.type === type)) h.fn.call(h.caller, event);
    return event;
  }
  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.destroyCalls++;
    this.handlers = [];
    if (this.parent) this.parent.detach(this);
  }
}
FakeText.instances = [];

class GUI_Setting {
  constructor() {
    this.name = 'settings-fixture';
    this.children = [];
    this.width = 1920;
    this.height = 1080;
    this.stage = {};
    this.visible = true;
    this.addAttempts = 0;
    this.addCalls = 0;
    this.addFailures = 0;
    this.removeCalls = 0;
    this.removeThrows = false;
    this.disposed = false;
  }
  addChild(node) {
    this.addAttempts++;
    if (this.addFailures > 0) { this.addFailures--; throw new Error('addChild failed'); }
    this.children.push(node);
    node.parent = this;
    this.addCalls++;
    return node;
  }
  detach(node) {
    const index = this.children.indexOf(node);
    if (index >= 0) this.children.splice(index, 1);
    if (node.parent === this) node.parent = null;
  }
  removeChild(node) {
    this.removeCalls++;
    if (this.removeThrows) throw new Error('removeChild failed');
    const index = this.children.indexOf(node);
    if (index < 0) throw new Error('removeChild: node is not attached');
    this.children.splice(index, 1);
    node.parent = null;
    return node;
  }
  dispose() {
    this.disposed = true;
    for (const node of this.children.slice()) {
      if (node && typeof node.destroy === 'function') node.destroy(true);
    }
    this.children = [];
  }
}

function harness() {
  FakeText.instances = [];
  let current = new GUI_Setting();
  const timers = new FakeTimers();
  const logs = [];
  const Laya = { Text: FakeText, stage: { width: 1920, height: 1080 } };
  const UIComponent = { UIBitmap: function UIBitmap() {} };
  const GameUI = { get(id) { return id === 6 ? current : undefined; } };
  const api = { GameUI, GUI_Setting, Laya, UIComponent };
  return {
    api, timers, logs, Laya, UIComponent, UIComponentCtor: UIComponent.UIBitmap,
    get ui() { return current; },
    setUI(next) { assert.ok(next instanceof GUI_Setting); current = next; },
    options(overrides) {
      return Object.assign({ getGameAPI: () => api, timers, log: (line) => logs.push(line) }, overrides || {});
    }
  };
}

function mount(t, h, overrides) {
  const controller = createNativeUI(h.options(overrides));
  t.after(() => controller.dispose());
  return controller;
}

test('UMD 暴露稳定接口，无宿主全局依赖且不触碰 WitchQoL 或游戏状态', () => {
  assert.equal(typeof createNativeUI, 'function');
  assert.ok(Object.isFrozen(NAMESPACE));
  assert.equal(typeof NAMESPACE.createNativeUI, 'function');
  assert.deepEqual(JSON.parse(JSON.stringify(DEFAULT_MODES)), [
    { value: 'native', label: '原生' }, { value: 'light', label: '轻量加速' }
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(DEFAULT_LAYOUT)), {
    x: 416, y: 610, width: 272, height: 48, font: '荆南波波黑-Bold', fontSize: 24,
    color: '#ffffff', hoverColor: '#ff7dbb'
  });
  assert.doesNotMatch(BUNDLE, /\brequire\s*\(/);
  assert.doesNotMatch(BUNDLE, /WitchQoL|compsIDInfo|accelerat|fastMode|speedMultiplier|localStorage/i);
});

test('浏览器分支可从 window 自动取 API 和计时器', (t) => {
  const h = harness();
  const browser = Object.assign({}, h.api, {
    setInterval: h.timers.setInterval.bind(h.timers),
    clearInterval: h.timers.clearInterval.bind(h.timers)
  });
  const sandbox = { window: browser };
  vm.runInNewContext(BUNDLE, sandbox, { filename: SOURCE });
  assert.equal(typeof browser.WitchPaceNativeUI.createNativeUI, 'function');
  const controller = browser.WitchPaceNativeUI.createNativeUI({ onChange() {} });
  t.after(() => controller.dispose());
  assert.equal(controller.getState().phase, 'mounted', JSON.stringify(controller.getState()));
  assert.equal(FakeText.instances.length, 1);
});

test('依赖缺失保持等待，补齐后挂载且定时器只建一次', (t) => {
  const h = harness();
  const savedLaya = h.api.Laya;
  const savedComponent = h.api.UIComponent;
  delete h.api.Laya;
  delete h.api.UIComponent;
  const controller = mount(t, h, { autoStart: false, pollMs: 125 });
  let state = controller.tick();
  assert.equal(state.phase, 'stopped');
  assert.equal(state.mounted, false);
  assert.ok(state.waitingFor.includes('Laya.Text'));
  assert.ok(state.waitingFor.includes('UIBitmap'));
  assert.equal(FakeText.instances.length, 0);
  assert.equal(h.timers.size, 0);

  h.api.Laya = savedLaya;
  state = controller.tick();
  assert.ok(state.waitingFor.includes('UIBitmap'));
  assert.equal(FakeText.instances.length, 0);
  assert.equal(h.ui.addAttempts, 0);

  h.api.UIComponent = savedComponent;
  controller.start();
  state = controller.getState();
  assert.equal(state.phase, 'mounted');
  assert.deepEqual(Array.from(state.waitingFor), []);
  assert.equal(FakeText.instances.length, 1);
  assert.equal(h.ui.addCalls, 1);
  assert.equal(h.timers.size, 1);
  assert.equal(Array.from(h.timers.intervals.values())[0].ms, 125);
  assert.equal(controller.start(), true);
  controller.refresh();
  h.timers.fire();
  h.timers.fire();
  assert.equal(h.timers.size, 1);
  assert.equal(h.ui.addCalls, 1);
  assert.equal(FakeText.instances.length, 1);
});

test('默认样式挂在 UI#6 根节点，动态 getter 驱动文案且点击即时回调', (t) => {
  const h = harness();
  const nativeSibling = { name: 'native-sibling-marker' };
  h.ui.addChild(nativeSibling);
  const host = { value: 'native' };
  const changes = [];
  let controller;
  controller = mount(t, h, {
    getValue: () => host.value,
    onChange(next, meta) {
      changes.push({ next, meta, textInCallback: FakeText.instances[0].text });
      host.value = next;
    }
  });
  assert.equal(FakeText.instances.length, 1);
  const node = FakeText.instances[0];
  assert.equal(node.parent, h.ui);
  assert.deepEqual(h.ui.children, [nativeSibling, node]);
  assert.equal(h.ui.compsIDInfo, undefined);
  assert.equal(h.ui.name, 'settings-fixture');
  assert.equal(node.name, 'WitchPace:出牌节奏');
  assert.equal(node.font, '荆南波波黑-Bold');
  assert.equal(node.fontSize, 24);
  assert.equal(node.color, '#ffffff');
  assert.equal(node.align, 'left');
  assert.equal(node.valign, 'middle');
  assert.equal(node.mouseEnabled, true);
  assert.equal(node.text, '出牌节奏：原生  >');
  assert.deepEqual([node.x, node.y, node.width, node.height], [416, 610, 272, 48]);
  assert.equal(node.handlers.length, 5);

  const over = node.fire('mouseover');
  assert.equal(over.stopped, 0);
  assert.equal(node.color, '#ff7dbb');
  assert.equal(controller.getState().hovering, true);
  node.fire('mouseout');
  assert.equal(node.color, '#ffffff');
  const down = node.fire('mousedown');
  assert.equal(down.stopped, 1);
  assert.equal(changes.length, 0);
  const up = node.fire('mouseup');
  assert.equal(up.stopped, 1);
  assert.equal(changes.length, 0);
  const click = node.fire('click');
  assert.equal(click.stopped, 1);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].next, 'light');
  assert.equal(changes[0].textInCallback, '出牌节奏：轻量加速  >');
  assert.deepEqual({ previous: changes[0].meta.previous, index: changes[0].meta.index,
    label: changes[0].meta.label, title: changes[0].meta.title, text: changes[0].meta.text,
    source: changes[0].meta.source },
    { previous: 'native', index: 1, label: '轻量加速', title: '出牌节奏', text: '出牌节奏：轻量加速  >', source: 'click' });
  assert.equal(node.text, '出牌节奏：轻量加速  >');

  host.value = 'native';
  controller.tick();
  assert.equal(node.text, '出牌节奏：原生  >');
  assert.equal(node.x, 416);

  assert.equal(controller.setValue('light'), true);
  assert.equal(changes.length, 1);
  assert.equal(node.text, '出牌节奏：轻量加速  >');
  assert.equal(controller.setValue('light', { notify: true }), true);
  assert.equal(changes.length, 2);
  assert.equal(changes[1].meta.source, 'host');
  assert.equal(node.text, '出牌节奏：轻量加速  >');
  assert.equal(controller.setValue('does-not-exist'), false);
  assert.equal(controller.setValue('does-not-exist', { notify: true }), false);
  assert.equal(changes.length, 2);
  assert.equal(node.offCalls, 0);
  assert.equal(h.ui.addCalls, 2);
});

test('无 getter 时本地轮询；可从第二档起步并回绕到首档', (t) => {
  const h = harness();
  const seen = [];
  const controller = mount(t, h, { value: 'light', onChange: (next) => seen.push(next) });
  const node = FakeText.instances[0];
  assert.equal(node.text, '出牌节奏：轻量加速  >');
  assert.equal(seen.length, 0);
  node.fire('click');
  assert.equal(node.text, '出牌节奏：原生  >');
  assert.deepEqual(seen, ['native']);
  node.fire('click');
  assert.deepEqual(seen, ['native', 'light']);
});

test('自定义标签与未知宿主值：显示未知值，但点击只进入配置档位', (t) => {
  const h = harness();
  const host = { value: 'external-turbo' };
  const changes = [];
  const controller = mount(t, h, {
    title: '节奏', modes: ['native', 'light', 'turbo'],
    labels: { native: '原生节奏', light: '加速', turbo: '极速' },
    getValue: () => host.value, onChange(next, meta) { changes.push(meta); host.value = next; }
  });
  const node = FakeText.instances[0];
  assert.equal(node.text, '节奏：external-turbo  >');
  assert.equal(controller.getState().index, -1);
  node.fire('click');
  assert.equal(node.text, '节奏：原生节奏  >');
  assert.equal(changes.length, 1);
  assert.equal(changes[0].index, 0);
  assert.equal(controller.setValue('turbo'), true);
  assert.equal(node.text, '节奏：极速  >');
  assert.equal(controller.getState().index, 2);
});

test('隐藏/显示复用缓存不重复挂钩；换 UI 只清理自有节点；被外部销毁后可重建', (t) => {
  const h = harness();
  const oldUI = h.ui;
  const nativeSibling = { name: 'native-needed-later' };
  oldUI.addChild(nativeSibling);
  const controller = mount(t, h, { autoStart: false });
  controller.tick();
  const first = FakeText.instances[0];
  oldUI.stage = null;
  oldUI.visible = false;
  controller.tick();
  assert.equal(controller.getState().mounted, true);
  assert.equal(FakeText.instances.length, 1);
  assert.equal(first.parent, oldUI);
  assert.equal(oldUI.addCalls, 2);
  oldUI.stage = {};
  oldUI.visible = true;
  controller.tick();
  assert.equal(FakeText.instances.length, 1);
  assert.equal(first.destroyed, false);

  const replacement = new GUI_Setting();
  h.setUI(replacement);
  // Detection is poll-driven; the old view remains mounted until the next tick.
  controller.tick();
  assert.equal(controller.getState().mounted, true);
  assert.equal(first.destroyed, true);
  assert.equal(first.destroyCalls, 1);
  assert.equal(first.offCalls, 5);
  assert.equal(first.handlers.length, 0);
  assert.deepEqual(oldUI.children, [nativeSibling]);
  assert.equal(oldUI.disposed, false);
  assert.equal(FakeText.instances.length, 2);
  const second = FakeText.instances[1];
  assert.equal(second.parent, replacement);
  assert.deepEqual(replacement.children, [second]);
  assert.equal(controller.getState().mounted, true);

  second.destroy(true);
  assert.equal(second.destroyed, true);
  controller.tick();
  assert.equal(oldUI.removeCalls, 1);
  assert.equal(replacement.removeCalls, 0);
  assert.deepEqual(oldUI.children, [nativeSibling]);
  assert.equal(FakeText.instances.length, 3);
  const third = FakeText.instances[2];
  assert.equal(third.parent, replacement);
  assert.deepEqual(replacement.children, [third]);
  controller.tick();
  assert.equal(FakeText.instances.length, 3);
  assert.equal(replacement.addCalls, 2);
});

test('可见缓存被真实 dispose 销毁后能挂到下一次 GameUI.get(6)', (t) => {
  const h = harness();
  const oldUI = h.ui;
  const controller = mount(t, h, { autoStart: false });
  controller.tick();
  const oldNode = FakeText.instances[0];
  oldUI.dispose();
  assert.equal(oldNode.destroyed, true);
  h.setUI(new GUI_Setting());
  controller.tick();
  assert.equal(FakeText.instances.length, 2);
  assert.equal(controller.getState().mounted, true);
  assert.equal(FakeText.instances[1].parent, h.ui);
});

test('按 UI 尺寸等比调整位置并支持静态或动态样式覆盖', (t) => {
  const h = harness();
  const first = mount(t, h, { autoStart: false });
  first.tick();
  const node = FakeText.instances[0];
  h.ui.width = 1600;
  h.ui.height = 900;
  first.tick();
  assert.deepEqual([node.x, node.y, node.width, node.height], [347, 508, 272, 48]);
  assert.equal(node.fontSize, 24);
  first.dispose();

  const h2 = harness();
  const second = mount(t, h2, { autoStart: false, layout: {
    x: 20, y: 30, width: 300, height: 56, font: '测试字体', fontSize: 26, color: '#123456', hoverColor: '#abcdef'
  } });
  second.tick();
  const custom = FakeText.instances[0];
  assert.deepEqual([custom.x, custom.y, custom.width, custom.height], [20, 30, 300, 56]);
  assert.equal(custom.font, '测试字体');
  assert.equal(custom.fontSize, 26);
  assert.equal(custom.color, '#123456');
  custom.fire('mouseover');
  assert.equal(custom.color, '#abcdef');
  custom.fire('mouseout');
  assert.equal(custom.color, '#123456');
  second.dispose();

  const h3 = harness();
  let large = false;
  const third = mount(t, h3, { autoStart: false, layout: (ctx) => ({ x: ctx.ui.width - 500, y: 700, width: 300,
    height: large ? 60 : 42, fontSize: large ? 28 : 22, font: large ? '动态字体' : '初始字体' }) });
  third.tick();
  const dynamic = FakeText.instances[0];
  assert.equal(dynamic.fontSize, 22);
  assert.equal(dynamic.height, 42);
  large = true;
  third.tick();
  assert.equal(dynamic.fontSize, 28);
  assert.equal(dynamic.font, '动态字体');
  assert.equal(dynamic.height, 60);
});

test('getter 与 onChange 抛错不冒泡：回调前已显示点击目标，恢复后跟随宿主', (t) => {
  const h = harness();
  const host = { value: 'native' };
  let failGet = true;
  let failChange = true;
  let calls = 0;
  const controller = mount(t, h, {
    getValue() { if (failGet) throw new Error('getter down'); return host.value; },
    onChange() { calls++; if (failChange) throw new Error('host callback failed'); host.value = 'light'; }
  });
  let state = controller.getState();
  assert.equal(state.mounted, true);
  assert.equal(state.value, 'native');
  assert.ok(state.errorCount >= 1);
  assert.equal(state.lastError.where, 'getValue');
  assert.ok(h.logs.some((line) => line.includes('[getValue] getter down')));
  const node = FakeText.instances[0];
  node.fire('click');
  assert.equal(calls, 1);
  assert.equal(calls === 1 && node.text, '出牌节奏：轻量加速  >');
  assert.ok(h.logs.some((line) => line.includes('[onChange] host callback failed')));
  assert.equal(node.destroyed, false);
  assert.equal(h.timers.size, 1);
  failGet = false;
  controller.tick();
  state = controller.getState();
  assert.equal(host.value, 'native');
  assert.equal(node.text, '出牌节奏：原生  >');
  assert.equal(state.value, 'native');
  assert.equal(state.hovering, false);
  failChange = false;
  node.fire('click');
  assert.equal(host.value, 'light');
  assert.equal(node.text, '出牌节奏：轻量加速  >');
  assert.equal(controller.getState().value, 'light');
});

test('API/provider 抛错进入可恢复等待；坏标签回退默认标签', (t) => {
  const h = harness();
  let broken = true;
  let calls = 0;
  const controller = mount(t, h, {
    getGameAPI() { calls++; if (broken) throw new Error('bootstrap not ready'); return h.api; },
    labels: { get native() { throw new Error('bad label'); } }
  });
  let state = controller.getState();
  assert.equal(calls, 1);
  assert.equal(state.mounted, false);
  assert.equal(controller.tick().mounted, false);
  state = controller.getState();
  assert.equal(calls, 2);
  assert.equal(state.lastError.where, 'getGameAPI');
  assert.equal(state.lastError.message, 'bootstrap not ready');
  assert.ok(state.errorCount >= 2);
  broken = false;
  state = controller.tick();
  assert.equal(state.mounted, true);
  assert.equal(FakeText.instances[0].text, '出牌节奏：原生  >');
  assert.ok(h.logs.some((line) => line.includes('[labels] bad label')));
  assert.ok(h.logs.some((line) => line.includes('[getGameAPI] bootstrap not ready')));
});

test('挂载失败会回收已创建的节点与监听，下一次 tick 重试', (t) => {
  const h = harness();
  h.ui.addFailures = 1;
  const controller = mount(t, h);
  let state = controller.getState();
  assert.equal(state.mounted, false);
  assert.equal(state.phase, 'waiting');
  assert.equal(state.lastError.where, 'mount');
  assert.equal(FakeText.instances.length, 1);
  const failedNode = FakeText.instances[0];
  assert.equal(failedNode.destroyed, true);
  assert.equal(failedNode.handlers.length, 0);
  assert.equal(h.ui.children.length, 0);
  assert.equal(h.ui.removeCalls, 0);
  assert.equal(FakeText.instances[0].offCalls, 5);
  controller.tick();
  state = controller.getState();
  assert.equal(state.mounted, true);
  assert.equal(state.lastError.where, 'mount');
  assert.equal(FakeText.instances.length, 2);
  assert.equal(h.ui.children.length, 1);
  assert.equal(h.ui.addAttempts, 2);
});

test('回调内同步 dispose：不复活，不重复销毁，事件传播已停止', () => {
  const h = harness();
  let controller;
  controller = createNativeUI(h.options({ onChange() { controller.dispose(); } }));
  const node = FakeText.instances[0];
  const click = node.fire('click');
  assert.equal(click.stopped, 1);
  assert.equal(node.destroyed, true);
  assert.equal(node.destroyCalls, 1);
  assert.equal(node.handlers.length, 0);
  assert.equal(node.offCalls, 5);
  assert.deepEqual(h.ui.children, []);
  assert.equal(h.timers.size, 0);
  const state = controller.getState();
  assert.equal(state.phase, 'disposed');
  assert.equal(state.mounted, false);
  assert.equal(controller.start(), false);
  assert.equal(controller.setValue('light', { notify: true }), false);
  controller.tick();
  assert.equal(FakeText.instances.length, 1);
  assert.equal(controller.dispose().phase, 'disposed');
  assert.equal(node.destroyCalls, 1);
});

test('卸载容错：父 removeChild 或节点 off 抛错时仍摘除/销毁自有节点', (t) => {
  const h = harness();
  const nativeSibling = { name: 'native-still-there' };
  h.ui.addChild(nativeSibling);
  const controller = mount(t, h);
  const node = FakeText.instances[0];
  h.ui.removeThrows = true;
  node.offThrows = true;
  const state = controller.dispose();
  assert.equal(state.phase, 'disposed');
  assert.equal(node.destroyed, true);
  assert.deepEqual(h.ui.children, [nativeSibling]);
  assert.equal(state.lastError.where, 'cleanup.remove');
  assert.ok(state.errorCount >= 6);
  assert.ok(h.logs.some((line) => line.includes('[cleanup.remove] removeChild failed')));
  assert.equal(controller.dispose().errorCount, state.errorCount);
  assert.equal(node.destroyCalls, 1);
});
