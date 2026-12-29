'use strict';
// Isolated stub test for WitchBalance v0.3.2 cluster (status 27) per-battle gain cap.
// Runs script.js inside vm with a fake GameCreator root; no game / no file writes.
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const SCRIPT = path.join(__dirname, '..', 'script.js');

function makeRoot() {
  function plainAddStatus(targetBattler, statusID, fromBattler, force) {
    const actor = targetBattler.actor;
    let st = actor.status.find(s => s.id === statusID);
    if (st) {
      st.currentLayer += 1;
      if (st.currentLayer > st.maxlayer) st.currentLayer = st.maxlayer;
    } else {
      st = { id: statusID, currentLayer: 1, currentDuration: 999, totalDuration: 999, maxlayer: 999, statusHit: 100 };
      actor.status.push(st);
    }
    st.currentDuration = st.totalDuration;
    return true;
  }
  const preset = {
    6: { 1001: { id: 1001, dropGold: 0, dropExp: 0 } },
    10: {
      27: { id: 27, name: '集群', intro: '【集群】生命归零时立即回满生命，并失去一层集群。', maxlayer: 999, currentLayer: 1, totalDuration: 999, statusHit: 100 }
    },
    12: []
  };
  const root = {
    MathUtils: { rand: () => 50 },
    GameData: { customModulePresetDatas: preset, newModuleData: (mod, id) => JSON.parse(JSON.stringify(preset[mod][id] || {})) },
    GameBattleData: {
      addStatus: plainAddStatus,
      getHitResult: function () { return true; },
      EVENT_ADD_STATUS: 'add'
    },
    GameBattle: { state: 2, battleRound: 1 },
    Game: { player: { variable: { getVariable: () => 0, setVariable: () => {} } } },
    GameCommand: { startUICommand: function () {} }
  };
  return root;
}

function load() {
  const root = makeRoot();
  const noop = () => 0;
  const sandbox = {
    window: root,
    require: require,
    process: process,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setInterval: noop, clearInterval: () => {}, setTimeout: noop, clearTimeout: () => {}, Date, JSON, Math
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SCRIPT, 'utf8'), sandbox, { filename: 'script.js' });
  return { root, wb: root.WitchBalance };
}

function battler(maxHp, isEnemy) {
  return { isEnemy: !!isEnemy, inBattleID: 1, actor: { MaxHP: maxHp, maxHP: maxHp, hp: maxHp, HIT: 100, DOD: 5, status: [], selfImmuneStatus: [], id: 200 } };
}
function layer(b) { const s = b.actor.status.find(x => x.id === 27); return s ? s.currentLayer : 0; }
function gain(root, b) { return root.GameBattleData.addStatus(b, 27, b, true); }
function consume(b) { const s = b.actor.status.find(x => x.id === 27); s.currentLayer -= 1; }

const { root, wb } = load();
assert.ok(wb, 'WitchBalance API present');
assert.strictEqual(wb.info().version, '0.3.2');
assert.strictEqual(wb.installed, true);
const cfg = wb.getConfig();
assert.strictEqual(cfg.status.clusterMaxStacks, 2);
assert.strictEqual(cfg.status.clusterTotalGainCap.enabled, true);
assert.strictEqual(cfg.status.clusterTotalGainCap.mode, 'hp');
assert.strictEqual(cfg.status.clusterTotalGainCap.hpThreshold, 10);
assert.strictEqual(cfg.status.clusterTotalGainCap.highHpGains, 5);
assert.strictEqual(cfg.status.clusterTotalGainCap.lowHpGains, 3);
const s27 = root.GameData.customModulePresetDatas[10][27];
assert.ok(s27.intro.indexOf('最多 2 层') >= 0, 'stack cap note');
assert.ok(s27.intro.indexOf('每场战斗最多获得 5 层（生命上限 ≤10 时为 3 层）') >= 0, 'gain cap note: ' + s27.intro);

// --- 1) high HP battler (MaxHP 20 > 10): 5 total gains per battle, stack cap 2 in between
{
  const b = battler(20, true);
  assert.strictEqual(gain(root, b), true); assert.strictEqual(layer(b), 1);
  assert.strictEqual(gain(root, b), true); assert.strictEqual(layer(b), 2);
  // stack cap blocks a third simultaneous layer
  const cappedBefore = wb.info().counters.clusterCapped;
  assert.strictEqual(gain(root, b), false, 'stack cap blocks 3rd layer');
  assert.strictEqual(wb.info().counters.clusterCapped, cappedBefore + 1);
  const seq = [];
  for (let i = 0; i < 4; i++) { consume(b); seq.push(gain(root, b)); }
  assert.deepStrictEqual(seq, [true, true, true, false], 'gains 3,4,5 allowed then blocked');
  // after the 5th gain and a consume there is one layer left, next gain must be refused by the per-battle cap
  assert.strictEqual(layer(b), 1);
  consume(b);
  assert.strictEqual(layer(b), 0);
  const blockedBefore = wb.info().counters.clusterGainsBlocked;
  assert.strictEqual(gain(root, b), false, '6th gain blocked by total cap');
  assert.strictEqual(wb.info().counters.clusterGainsBlocked, blockedBefore + 1);
  assert.strictEqual(layer(b), 0);
}

// --- 2) low HP battler (MaxHP 6 <= 10): 3 total gains per battle
{
  const b = battler(6, true);
  assert.strictEqual(gain(root, b), true); assert.strictEqual(layer(b), 1);
  assert.strictEqual(gain(root, b), true); assert.strictEqual(layer(b), 2);
  consume(b);
  assert.strictEqual(gain(root, b), true); assert.strictEqual(layer(b), 2);
  consume(b);
  assert.strictEqual(gain(root, b), false, '4th gain blocked for low-HP battler');
  // A different battler has its own budget
  const b2 = battler(5, true);
  assert.strictEqual(gain(root, b2), true);
  assert.strictEqual(gain(root, b2), true);
}

// --- 3) threshold boundary: 10 -> low(3), 11 -> high(5)
{
  const b10 = battler(10, true);
  for (let i = 0; i < 3; i++) { assert.strictEqual(gain(root, b10), true); if (i < 2) consume(b10); }
  consume(b10);
  assert.strictEqual(gain(root, b10), false, 'MaxHP 10 uses low-HP cap (3)');
  const b11 = battler(11, true);
  for (let i = 0; i < 5; i++) { assert.strictEqual(gain(root, b11), true); if (i < 4) consume(b11); }
  consume(b11);
  assert.strictEqual(gain(root, b11), false, 'MaxHP 11 uses high-HP cap (5)');
}

// --- 4) new battle resets the budget (same battler object, round goes back to 1, or new GameBattle)
{
  const b = battler(8, true); // low cap 3
  for (let i = 0; i < 3; i++) { gain(root, b); consume(b); }
  assert.strictEqual(gain(root, b), false, 'budget used up in battle 1');
  // next battle: fresh GameBattle object
  root.GameBattle = { state: 2, battleRound: 1 };
  assert.strictEqual(gain(root, b), true, 'new battle object resets the budget');
  // round reset with same GameBattle object: advance to round 3 then new battle round 1
  root.GameBattle.battleRound = 3;
  gain(root, b); // raise layer to 2 (gained 2) and let the state track round 3
  consume(b);    // free a stack slot so the stack cap is not what blocks
  root.GameBattle.battleRound = 1;
  assert.strictEqual(gain(root, b), true, 'round reset resets the budget');
}

// --- 5) dodge guard still off by default, dodge penalty 0 (v0.3.1 rollback retained)
assert.strictEqual(cfg.dodgeGuard.enabled, false);
assert.strictEqual(cfg.dodgeCards.pointPenalty, 0);

console.log('PASS cluster-cap tests (v' + wb.info().version + '): high=5 / low=3 / stack=2 / per-battler / battle reset / intro note');
