'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../src/core.js');

function raw(over) {
  const base = {
    active: true, engineState: 2, turnPhase: 3, round: 1,
    playerControlEnabled: false, dialogOpen: false, menuOpen: false,
    action: { inAction: false, actorSide: 'ally', actorIndex: 0, commandType: 0, currentHitTarget: 0, totalHitTarget: 1, currentHitTimes: 0, totalHitTimes: 1 },
    ai: { isInAction: false, actorSide: 'enemy', actorIndex: 0, commandType: 0 },
    controller: { stage: 0, operationSide: null, operationIndex: null },
    scheduler: { actionTaskRunning: true, actionQueueLength: 2 },
    units: [{ side: 'ally', index: 0, dead: false, hp: 20, sp: 5 }, { side: 'enemy', index: 0, dead: false, hp: 12, sp: 0 }]
  };
  return Object.assign(base, over || {});
}

// Native polling is periodic. Gaps above maxGapMs are deliberately discarded.
function drive(m, observation, fromMs, toMs, stepMs) {
  let state = m.getState();
  stepMs = stepMs || 500;
  for (let t = fromMs + stepMs; t <= toMs; t += stepMs) state = m.tick(observation, t);
  return state;
}

test('malformed, hostile-shaped and empty observations normalise to inert unknowns', () => {
  for (const x of [undefined, null, 7, 'x', [], { active: 'yes', round: NaN, units: [null, 3, { hp: Infinity }] }]) {
    assert.doesNotThrow(() => Core.normalizeObservation(x));
  }
  const n = Core.normalizeObservation({ active: 1, action: { inAction: 1 }, units: [{ hp: NaN }, { hp: Infinity, side: 'enemy' }] });
  assert.equal(n.active, false);
  assert.equal(n.action.inAction, null);
  assert.equal(n.units[0].hp, null);
  assert.equal(n.units[1].side, 'enemy');
  assert.equal(Core.createMonitor().tick(null, 0).status, 'idle');
});

test('only exact native booleans mark player input; null is not treated as false', () => {
  assert.equal(Core.classify(Core.normalizeObservation(raw({ playerControlEnabled: 1 }))), 'flowing');
  assert.equal(Core.classify(Core.normalizeObservation(raw({ playerControlEnabled: true }))), 'waiting');
  assert.equal(Core.classify(Core.normalizeObservation(raw({ playerControlEnabled: null }))), 'flowing');
  assert.equal(Core.normalizeObservation(raw({ playerControlEnabled: 1 })).playerControlEnabled, null);
});

test('short silence stays flowing; default engineering threshold is 10,000 ms', () => {
  const m = Core.createMonitor();
  assert.equal(m.tick(raw(), 0).status, 'flowing');
  assert.equal(m.tick(raw(), 500).elapsedMs, 500);
  assert.equal(drive(m, raw(), 500, 9500).status, 'flowing');
  assert.equal(m.tick(raw(), 10000).status, 'long-no-change');
  assert.equal(m.tick(raw(), 10000).elapsedMs, 10000);
});

test('waiting for the player, dialog or menu suspends counting regardless of duration', () => {
  for (const over of [{ playerControlEnabled: true }, { dialogOpen: true }, { menuOpen: true }]) {
    const m = Core.createMonitor();
    m.tick(raw(), 0);
    assert.equal(drive(m, raw(), 500, 9500).status, 'flowing');
    assert.equal(m.tick(raw(), 10000).status, 'long-no-change');
    const w = m.tick(raw(over), 10500);
    assert.equal(w.status, 'waiting');
    assert.equal(w.elapsedMs, 0);
    assert.equal(drive(m, raw(over), 11000, 90000).status, 'waiting');
    assert.equal(m.getState().elapsedMs, 0);
    // Leaving a waiting state is a new signature; the observer starts fresh.
    const f = m.tick(raw(), 90500);
    assert.equal(f.status, 'flowing');
    assert.equal(f.elapsedMs, 0);
    assert.equal(drive(m, raw(), 91000, 100500).status, 'long-no-change');
  }
});

test('an observed native change resets elapsed and creates a fresh episode', () => {
  const m = Core.createMonitor();
  m.tick(raw(), 0);
  assert.equal(drive(m, raw(), 500, 9500).elapsedMs, 9500);
  const moved = raw({ units: [{ side: 'ally', index: 0, dead: false, hp: 20, sp: 5 }, { side: 'enemy', index: 0, dead: false, hp: 11, sp: 0 }] });
  const s = m.tick(moved, 10000);
  assert.equal(s.status, 'flowing');
  assert.equal(s.elapsedMs, 0);
  assert.equal(s.episode, 2);
  assert.equal(drive(m, moved, 10500, 19500).status, 'flowing');
  assert.equal(m.tick(moved, 20000).status, 'long-no-change');
});

test('every scheduler/command/phase/round category is part of the signature', () => {
  const variants = [
    raw({ round: 2 }), raw({ turnPhase: 2 }), raw({ playerControlEnabled: true }), raw({ dialogOpen: true }),
    raw({ action: { inAction: true, actorSide: 'enemy', actorIndex: 0, commandType: 1 } }),
    raw({ action: { inAction: false, currentHitTimes: 1 } }), raw({ ai: { commandType: 2 } }),
    raw({ controller: { stage: 2, operationSide: 'ally', operationIndex: 0 } }),
    raw({ scheduler: { actionTaskRunning: false, actionQueueLength: 1 } }),
    raw({ units: [{ side: 'ally', index: 0, dead: true, hp: 0, sp: 5 }] })
  ];
  const baseSig = Core.signatureOf(Core.normalizeObservation(raw()));
  for (const v of variants) assert.notEqual(Core.signatureOf(Core.normalizeObservation(v)), baseSig);
});

test('observer stalls, background gaps and backwards clocks never masquerade as game silence', () => {
  const m = Core.createMonitor();
  m.tick(raw(), 0);
  let s = m.tick(raw(), 2600); // > 2500 default max gap: skipped
  assert.equal(s.elapsedMs, 0);
  assert.equal(s.ignoredGaps, 1);
  assert.equal(s.status, 'flowing');
  s = m.tick(raw(), 3100);
  assert.equal(s.elapsedMs, 500);
  s = m.tick(raw(), 2500); // backwards: reset, no negative credit
  assert.equal(s.elapsedMs, 0);
  assert.equal(s.ignoredGaps, 2);
  s = m.tick(raw(), 3000);
  assert.equal(s.elapsedMs, 500);
  s = m.tick(raw({ active: true, suspended: true }), 100000);
  assert.equal(s.status, 'suspended');
  assert.equal(s.elapsedMs, 0);
  s = m.tick(raw(), 100500);
  assert.equal(s.status, 'flowing');
  assert.equal(s.elapsedMs, 0);
});

test('non-finite clock becomes an observer error, not an alarm about the game', () => {
  const m = Core.createMonitor();
  assert.equal(m.tick(raw(), NaN).status, 'error');
  assert.equal(m.tick(raw(), Infinity).status, 'error');
  assert.equal(m.tick(raw(), undefined).status, 'error');
});

test('reset only clears observer state and is idempotent', () => {
  const m = Core.createMonitor();
  m.tick(raw(), 0);
  drive(m, raw(), 500, 10000);
  const before = m.tick(raw(), 10500);
  assert.equal(before.status, 'long-no-change');
  const reset = m.reset();
  assert.equal(reset.status, 'idle');
  assert.equal(reset.elapsedMs, 0);
  assert.equal(reset.signature, null);
  const again = m.tick(raw(), 11000);
  assert.equal(again.status, 'flowing');
  assert.equal(again.elapsedMs, 0);
  assert.equal(drive(m, raw(), 11500, 21000).status, 'long-no-change');
  // Resetting does not rewind the observation episode; a new signature is a fresh episode.
  assert.equal(m.getState().episode, before.episode + 1);
});

test('custom thresholds are sanitised and the boundary is inclusive', () => {
  assert.equal(Core.createMonitor({ stallMs: 999 }).stallMs, 10000);
  assert.equal(Core.createMonitor({ stallMs: NaN }).stallMs, 10000);
  const m = Core.createMonitor({ stallMs: 2000, maxGapMs: 500 });
  m.tick(raw(), 0);
 assert.equal(m.tick(raw(), 500).flowing, undefined);
  assert.equal(m.tick(raw(), 500).status, 'flowing');
  assert.equal(m.tick(raw(), 1000).status, 'flowing');
  assert.equal(m.tick(raw(), 1500).status, 'flowing');
  assert.equal(m.tick(raw(), 2000).status, 'long-no-change');
});

test('presentation distinguishes waiting, flowing and long silence without declaring a crash', () => {
  const m = Core.createMonitor();
  let p = Core.present(m.tick(raw(), 0));
  assert.equal(p.tone, 'flowing');
  assert.match(p.detail, /短时间内没有变化可能是正常/);
  p = Core.present(m.tick(raw({ playerControlEnabled: true }), 500));
  assert.equal(p.tone, 'waiting');
  assert.match(p.title, /等待你的操作/);
  assert.match(p.elapsedLine, /不计时/);
  assert.equal(m.tick(raw(), 1000).status, 'flowing');
  p = Core.present(drive(m, raw(), 1000, 11000));
  assert.equal(p.tone, 'alert');
  assert.match(p.title, /没看到状态变化/);
  assert.match(p.detail, /不等于确认卡死/);
  assert.match(p.detail, /不会代打、跳过或结束战斗/);
  assert.match(p.short, /查看/);
  assert.match(p.actionLine, /当前没有进行中的行动演出/);
});

test('action detail exposes raw counters without inventing a card or target', () => {
  const m = Core.createMonitor();
  const o = raw({ action: { inAction: true, actorSide: 'enemy', actorIndex: 1, commandType: null, currentHitTarget: 0, totalHitTarget: 2, currentHitTimes: 0, totalHitTimes: 3 }, ai: { isInAction: true, actorSide: 'enemy', actorIndex: 1, commandType: null } });
  m.tick(o, 0);
  const p = Core.present(m.getState());
  assert.match(p.actionLine, /敌方#2/);
  assert.match(p.actionLine, /尚未选定/);
  assert.match(p.actionLine, /连击计数 0\/3/);
  assert.match(p.actionLine, /目标段 1\/2/);
  assert.match(Core.present(m.tick(raw({ action: {} }), 500)).actionLine, /未读到行动标记/);
  m.tick(raw({ units: [{ side: 'ally', index: 0, dead: false, hp: 2 }] }), 1000);
  assert.match(Core.present(m.getState()).unitsLine, /我方存活 1 \/ 敌方存活 未读到（仅显示，不判定胜负）/);
});

test('snapshot is whitelisted JSON, contains no actor names or paths, and keeps a neutral advisory', () => {
  const m = Core.createMonitor({ stallMs: 2000 });
  m.tick(raw(), 1700000000000);
  const state = m.tick(raw(), 1700000002000);
  const snap = Core.makeSnapshot(state, { now: 1700000002500, pollMs: 500, uiAttached: true });
  const txt = Core.stringifySnapshot(state, { now: 1700000002500 });
  assert.doesNotThrow(() => JSON.parse(txt));
  assert.equal(snap.schema, 'witch-stability.snapshot/1');
  assert.equal(snap.verdict, 'long-no-change');
  assert.match(snap.advisory, /not proof of a game defect/);
 assert.equal(snap.observer.nativeMethodsReplaced, false);
  assert.equal(snap.observer.nativeMethodsReplaced, false);
  assert.equal(snap.observer.nativeGettersObserved, true);
  assert.equal(snap.observer.nativeMethodsCalledDirectly, false);
  assert.equal(snap.observer.nativeWrites, false);
  assert.equal(snap.observer.writesToDisk, false);
  assert.equal(snap.observer.automaticRecovery, false);
  assert.equal(snap.capturedAt, '2023-11-14T22:13:22.500Z');
  assert.deepEqual(Object.keys(snap.observation).sort(), ['action', 'active', 'ai', 'controller', 'dialogOpen', 'engineState', 'menuOpen', 'playerControlEnabled', 'round', 'scheduler', 'turnPhase', 'units']);
  assert.equal(snap.observation.action.actorSide, 'ally');
  assert.equal(snap.observation.action.actorIndex, 0);
  assert.doesNotMatch(txt, /魔女|角色名|C:\\\\|D:\\\\|\/storage\/|token|cookie|password/i);
 assert.equal(JSON.parse(txt).observation.units[0].hp, 20);
});

test('phase labels match nextStep dispatch order: newTurn, player control, battler action, settlement', () => {
  assert.equal(Core.VERSION, '0.2.0');
  assert.deepEqual(Core.PHASE_LABELS, ['回合开始 / 回合事件', '我方指令阶段', '行动演出 / 行动阶段', '回合结算 / 切换']);
  const m = Core.createMonitor();
  for (let phase = 0; phase < 4; phase++) {
    const p = Core.present(m.tick(raw({ turnPhase: phase }), phase * 500));
    assert.ok(p.phaseLine.startsWith(Core.PHASE_LABELS[phase] + '（' + phase + '）'));
  }
  assert.equal(Core.present(m.tick(raw({ turnPhase: null }), 2000)).phaseLine, '未读到阶段');
  assert.equal(Core.present(m.tick(raw({ turnPhase: 9 }), 2500)).phaseLine, '未知阶段（9）');
});

test('an action without a command type never borrows the AI slot, even when both point at the same battler', () => {
  const m = Core.createMonitor();
  const same = { action: { inAction: true, actorSide: 'ally', actorIndex: 0, commandType: null }, ai: { isInAction: false, actorSide: 'ally', actorIndex: 0, commandType: 1 } };
  let p = Core.present(m.tick(raw(same), 0));
  assert.match(p.actionLine, /^我方#1 · 尚未选定/);
  const different = { action: { inAction: true, actorSide: 'ally', actorIndex: 0, commandType: null }, ai: { isInAction: true, actorSide: 'enemy', actorIndex: 0, commandType: 2 } };
  p = Core.present(m.tick(raw(different), 500));
  assert.match(p.actionLine, /^我方#1 · 尚未选定/);
  assert.doesNotMatch(p.actionLine, /道具|技能/);
  p = Core.present(m.tick(raw({ action: { inAction: true, actorSide: 'enemy', actorIndex: 0, commandType: 1 }, ai: { commandType: null } }), 1000));
  assert.match(p.actionLine, /^敌方#1 · 技能/);
  assert.doesNotMatch(Core.present(m.tick(raw({ action: { inAction: false, commandType: 1 }, ai: { commandType: 2 } }), 1500)).actionLine, /技能|道具/);
});
