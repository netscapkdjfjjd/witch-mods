'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'witch-flow.js'), 'utf8');

function harness(config) {
  function CommandTrigger() {}
  CommandTrigger.COMMAND_MAIN_TYPE_SCENE = 0;
  CommandTrigger.COMMAND_MAIN_TYPE_SCENE_OBJECT = 1;
  CommandTrigger.COMMAND_MAIN_TYPE_UI = 2;
  CommandTrigger.COMMAND_MAIN_TYPE_CALL_COMMON_EVENT = 3;
  CommandTrigger.COMMAND_MAIN_TYPE_FRAGMENT_EVENT = 4;
  const calls = [];
  CommandTrigger.prototype.waitFrame = function (frames) { calls.push(frames); };
  const ctx = { CommandTrigger, GameBattle: { state: 2 }, calls };
  if (config !== undefined) ctx.WitchFlowConfig = config;
  ctx.window = ctx;
  vm.createContext(ctx);
  function load() { vm.runInContext(source, ctx, { filename: 'witch-flow.js' }); }
  function invoke(mainType, frames) { calls.length = 0; CommandTrigger.prototype.waitFrame.call({ mainType }, frames); return calls[0]; }
  return { ctx, CommandTrigger, calls, load, invoke };
}
function approx(actual, expected, message) { assert.strictEqual(actual, expected, message); }

// Default speed 4: only active-battle CALL_COMMON_EVENT (3) / FRAGMENT_EVENT (4)
// triggers with frame waits >= 5 are shortened. UI (2) triggers are never scaled:
// they run UI scripts interleaved with frame-count attribute tweens, and scaling
// only their waits desynchronises the active-skill card hide/show animation.
{
  const h = harness(); h.load();
  approx(h.ctx.WitchFlow.installed, true, 'installs');
  approx(h.ctx.WitchFlow.getSpeed(), 4, 'battle speed scaling is ON by default');
  for (const type of [3, 4]) {
    approx(h.invoke(type, 30), 8, `type ${type} 30 -> 8`);
    approx(h.invoke(type, 25), 7, `type ${type} 25 -> 7`);
    approx(h.invoke(type, 10), 3, `type ${type} 10 -> 3`);
    approx(h.invoke(type, 5), 2, `type ${type} 5 -> 2`);
  }
  for (const type of [0, 1]) approx(h.invoke(type, 30), 30, `scene type ${type} untouched`);
  for (const n of [5, 10, 25, 30]) approx(h.invoke(2, n), n, `UI type wait ${n} never scaled`);
  for (const n of [1, 2, 3, 4]) for (const type of [2, 3, 4]) approx(h.invoke(type, n), n, `short polling wait ${n} untouched`);
  h.ctx.GameBattle.state = 0; approx(h.invoke(3, 30), 30, 'inactive battle untouched');
  h.ctx.GameBattle.state = 1; approx(h.invoke(3, 30), 30, 'battle not yet active untouched');
  h.ctx.GameBattle.state = 2; approx(h.invoke(2, 30), 30, 'UI stays untouched in active battle');
  approx(h.invoke(3, 30), 8, 'active battle resumes scaling for common events');
  const d = h.ctx.WitchFlow.getDiagnostics().stats;
  approx(d.scaledWaits, 9, 'count scaled waits');
  approx(d.requestedFrames, 170, 'count requested frames');
  approx(d.actualFrames, 48, 'count actual frames');
}
// Enable/disable is immediate and reversible.
{
  const h = harness({ speed: 4 }); h.load();
  h.ctx.WitchFlow.disable(); approx(h.invoke(3, 30), 30, 'disable returns native timing');
  h.ctx.WitchFlow.enable(); approx(h.invoke(3, 30), 8, 'enable restores scaling');
}
// Speed bounds and fractional/invalid values.
{
  const h = harness(); h.load();
  for (const [input, expected] of [[1, 1], [2, 2], [3, 3], [4, 4], [8, 8], [99, 8], [-4, 1], [3.6, 4], ['6', 6], ['nope', 4], [null, 1]]) {
    const value = h.ctx.WitchFlow.setSpeed(input);
    assert.strictEqual(value, expected, `setSpeed(${JSON.stringify(input)})`);
    const actual = h.invoke(3, 30);
    assert.strictEqual(actual, Math.max(1, Math.ceil(30 / expected)), `frame result for speed ${expected}`);
  }
}
// Config enabled:false installs without changing timing.
{
  const h = harness({ speed: 6, enabled: false }); h.load();
  approx(h.ctx.WitchFlow.installed, true, 'disabled config still installs');
  approx(h.ctx.WitchFlow.isEnabled(), false, 'enabled false respected');
  approx(h.invoke(3, 30), 30, 'disabled config leaves native timing');
}
// Uninstall restores the original function by identity; reload remains single-layer.
{
  const h = harness(); const native = h.CommandTrigger.prototype.waitFrame; h.load();
  const firstWrapper = h.CommandTrigger.prototype.waitFrame;
  assert.notStrictEqual(firstWrapper, native, 'wrapper installed');
  h.load();
  assert.notStrictEqual(h.CommandTrigger.prototype.waitFrame, native, 'second load still wrapped');
  approx(h.invoke(3, 30), 8, 'reload does not double-scale');
  approx(h.ctx.WitchFlow.getDiagnostics().stats.scaledWaits, 1, 'one wrapper invocation after reload');
  approx(h.ctx.WitchFlow.uninstall(), true, 'uninstall succeeds');
  assert.strictEqual(h.CommandTrigger.prototype.waitFrame, native, 'native function identity restored');
  approx(h.invoke(3, 30), 30, 'native timing after uninstall');
  approx(h.ctx.__WitchFlowInternals, undefined, 'private state cleaned');
}
console.log('PASS WitchFlow unit tests (4 groups)');
