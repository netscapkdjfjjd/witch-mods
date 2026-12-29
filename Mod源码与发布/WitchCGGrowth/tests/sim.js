'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'WitchCGGrowth', 'script.js'), 'utf8');

function makeEnv(opts) {
  opts = opts || {};
  const files = Object.assign({
    '/game/asset/.keep': '',
    '/game/mod/WitchCGGrowth/config.json': JSON.stringify(Object.assign({
      enabled: true, debug: false, suppressDefeatCGPoints: true, hideDefeatPlusOne: true,
      firstVictoryPoints: 1, firstEncounterPoints: 0, requireCG: true, excludeActorIds: [1005],
      defeatPointWindowMs: 2500, rewriteStudyHint: true, studyHintText: 'NEW HINT'
    }, opts.config || {}))
  }, opts.files || {});
  // virtual extra illustration files under mod/WitchCGGrowth/cg/
  const CG_DIR = '/game/mod/WitchCGGrowth/cg';
  const cgFiles = (opts.cgFiles !== undefined) ? opts.cgFiles : ['2001_2.png', '2001_3.png'];
  cgFiles.forEach(function (f) { files[CG_DIR + '/' + f] = 'PNGDATA'; });
  const dirs = new Set(['/game', '/game/asset', '/game/mod', '/game/mod/WitchCGGrowth', CG_DIR]);
  const writes = [];
  const fsMock = {
    existsSync(p) { return files[p] !== undefined || dirs.has(p); },
    readFileSync(p) { if (files[p] === undefined) throw new Error('ENOENT ' + p); return files[p]; },
    writeFileSync(p, text) { files[p] = String(text); writes.push({ p, text: String(text) }); const d = p.slice(0, p.lastIndexOf('/')); if (d) dirs.add(d); },
    renameSync(a, b) { if (files[a] === undefined) throw new Error('ENOENT ' + a); files[b] = files[a]; delete files[a]; },
    mkdirSync(p) { dirs.add(p); },
    readdirSync(p) {
      const pre = p.endsWith('/') ? p : p + '/';
      const names = new Set();
      Object.keys(files).forEach(function (k) { if (k.indexOf(pre) === 0) { const rest = k.slice(pre.length); if (rest && rest.indexOf('/') < 0) names.add(rest); } });
      dirs.forEach(function (d) { if (d.indexOf(pre) === 0) { const rest = d.slice(pre.length); if (rest && rest.indexOf('/') < 0) names.add(rest); } });
      return Array.from(names);
    },
    statSync(p) { return { isDirectory: () => dirs.has(p) }; }
  };
  const pathMock = {
    join() { return Array.prototype.slice.call(arguments).filter(Boolean).join('/').replace(/\/+/g, '/'); },
    dirname(p) { const i = p.lastIndexOf('/'); return i > 0 ? p.slice(0, i) : '/'; }
  };

  class Variable {
    constructor() { this.variables = {}; this.switchs = {}; this.strings = {}; }
    getVariable(id) { const v = this.variables[id]; return v == null ? 0 : v; }
    setVariable(id, v) { this.variables[id] = v; }
    getSwitch(id) { const v = this.switchs[id]; return v == null ? 0 : v; }
    setSwitch(id, v) { this.switchs[id] = v; }
    getString(id) { return this.strings[id] == null ? '' : this.strings[id]; }
    setString(id, v) { this.strings[id] = v; }
  }

  const ClientWorld = { variable: new Variable() };
  const Command = { gameWorld: ClientWorld };
  const Game = { player: { variable: new Variable() } };
  const GameBattle = {
    state: 0, resultIsWin: false, battleRound: 0, enemyBattlers: [], removedEnemyBattlers: [],
    init(cp) { this.state = 2; this.resultIsWin = false; this.battleRound = 0; },
    checkBattleIsComplete() { return !!this.__nextComplete; }
  };
  let ui3020 = null;
  // ---- CODE-CG viewer mocks (UI 4005 + UI 2006) ----
  const PAGER_BIG_ID = '161336087832_0.045486459166039994';
  const bigNode = { id: PAGER_BIG_ID, image: '$32', visible: true };
  const CG_CENTER_ID = '161336117002_0.19407249662746828';
  const centerNode = { id: CG_CENTER_ID, scaleX: 0, scaleY: 0, rotation: -18 };
  const ui4005 = { visible: true, compsIDInfo: (function () { const m = {}; m[PAGER_BIG_ID] = bigNode; m[CG_CENTER_ID] = centerNode; return m; })() };
  const ui2006 = { visible: true };
  let ui4005Open = false, ui2006Open = false;
  const GameUI = {
    get(id) {
      if (id === 3020) return ui3020;
      if (id === 10) return opts.defeatUI ? (globalThis.__defeatUI || (globalThis.__defeatUI = {})) : null;
      if (id === 4005) return ui4005Open ? ui4005 : null;
      if (id === 2006) return ui2006Open ? ui2006 : null;
      return null;
    },
    isOpened(id) { if (id === 4005) return ui4005Open; if (id === 2006) return ui2006Open; return false; }
  };
  // ---- GameData actors (cg field) ----
  const GameData = { customModulePresetDatas: { 6: {
    2001: { id: 2001, name: '史莱姆', cg: 'asset/image/事件/cg/史莱姆.png' },
    2002: { id: 2002, name: '果冻菇', cg: 'asset/image/事件/cg/果冻菇.png' },
    2003: { id: 2003, name: '法术蛞蝓群', cg: 'asset/image/事件/cg/法术蛞蝓群.png' }
  } } };
  // ---- Laya minimal mock ----
  class LayaSprite {
    constructor() { this.x = 0; this.y = 0; this.width = 0; this.height = 0; this.visible = true; this.mouseEnabled = true; this.children = []; const self = this; this.graphics = { drawRect() { return self; } }; }
    pos(x, y) { this.x = x; this.y = y; }
    addChild(c) { this.children.push(c); }
  }
  class LayaText extends LayaSprite { constructor() { super(); this.text = ''; } }
  const layaStage = new LayaSprite();
  const Laya = { Sprite: LayaSprite, Text: LayaText, stage: layaStage };
  // ---- DOM mocks (capture listeners) ----
  const docListeners = {}; const winListeners = {};
  const canvasMock = { getBoundingClientRect() { return { left: 0, top: 0, width: 1600, height: 900 }; } };
  const documentMock = {
    addEventListener(type, fn, cap) { (docListeners[type] = docListeners[type] || []).push(fn); },
    getElementById(id) { return id === 'gcCanvas' ? canvasMock : null; },
    querySelector(sel) { return sel === 'canvas' ? canvasMock : null; }
  };

  const ctx = {
    console, JSON, Math, Object, Array, String, Number, Boolean, Date, isFinite, parseInt, parseFloat,
    setTimeout, clearTimeout,
    setInterval() { return 1; }, clearInterval() {},
    Variable, ClientWorld, Command, Game, GameBattle, GameUI, GameData, Laya,
    document: documentMock,
    addEventListener(type, fn, cap) { (winListeners[type] = winListeners[type] || []).push(fn); },
    require(name) { if (name === 'fs') return fsMock; if (name === 'path') return pathMock; throw new Error('no module ' + name); },
    process: { execPath: '/game/魔女黏糊笔记.exe', cwd() { return '/game'; } },
    __files: files, __writes: writes, __GameBattle: GameBattle, __Game: Game, __ClientWorld: ClientWorld
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: 'WitchCGGrowth/script.js' });
  const W = ctx.WitchCGGrowth;
  return {
    ctx, W, files, writes, GB: GameBattle, world: ClientWorld.variable, player: Game.player.variable,
    tick() { W._internal.tick(); },
    startBattle(enemies) {
      GameBattle.init({});
      GameBattle.enemyBattlers.length = 0;
      (enemies || []).forEach(function (e) { GameBattle.enemyBattlers.push({ actor: { id: e.id, name: e.name || '', cg: e.cg || '' }, isEnemy: true, isDead: false }); });
      GameBattle.state = 2; GameBattle.resultIsWin = false;
      W._internal.tick();
    },
    winBattle() { GameBattle.state = 3; GameBattle.resultIsWin = true; GameBattle.__nextComplete = true; const r = GameBattle.checkBattleIsComplete(); GameBattle.__nextComplete = false; return r; },
    setEnemyParty() {},
    bigNode, centerNode,
    openViewer(baseCg) { Game.player.variable.setString(32, baseCg); ui4005Open = true; ui2006Open = true; centerNode.scaleX = 1; centerNode.scaleY = 1; },
    closeViewer() { ui4005Open = false; ui2006Open = false; centerNode.scaleX = 0; centerNode.scaleY = 0; },
    pagerBox() { return layaStage.children.find(function (c) { return c.name === 'WitchCGGrowth_Pager'; }) || null; },
    fireMouse(clientX, clientY) {
      const ev = { clientX, clientY, button: 0, stopped: false, prevented: false, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; } };
      (docListeners['mousedown'] || []).forEach(function (fn) { fn(ev); });
      return ev;
    },
    fireKey(key) {
      const ev = { key, stopped: false, prevented: false, stopPropagation() { this.stopped = true; }, stopImmediatePropagation() { this.stopped = true; }, preventDefault() { this.prevented = true; } };
      (winListeners['keydown'] || []).forEach(function (fn) { fn(ev); });
      return ev;
    }
  };
}

let pass = 0, fail = 0;
function eq(actual, expected, label) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { pass++; } else { fail++; console.log('FAIL', label, '| expected', JSON.stringify(expected), '| actual', JSON.stringify(actual)); }
}

/* ---------- T1 install & info ---------- */
{
  const env = makeEnv();
  env.tick();
  const info = env.W.info();
  eq(info.hooks.variableSet, true, 'T1 variableSet hook');
  eq(info.hooks.variableSwitch, true, 'T1 variableSwitch hook');
  eq(info.hooks.battleComplete, true, 'T1 battleComplete hook');
  eq(info.hooks.battleInit, true, 'T1 battleInit hook');
  eq(info.installed, true, 'T1 installed');
  eq(env.W.getConfig().firstVictoryPoints, 1, 'T1 config loaded');
}

/* ---------- T2 defeat point blocked ---------- */
{
  const env = makeEnv();
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'asset/image/事件/cg/史莱姆.png' }]);
  env.GB.state = 3; env.GB.resultIsWin = false;
  env.world.setVariable(15014, 1);          // defeat settlement +1
  env.player.setSwitch(15039, 1);            // then the "+1" indicator switch
  eq(env.world.getVariable(15014), 0, 'T2 defeat point rolled back');
  eq(env.player.getSwitch(15039), 0, 'T2 +1 indicator switch suppressed');
  eq(env.W.info().stats.defeatPointsBlocked, 1, 'T2 stats blocked');
  eq(env.W.info().points.player66, 0, 'T2 player66 stays 0');
}

/* ---------- T3 repeat defeat after unlock (no +1) ---------- */
{
  const env = makeEnv();
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'x.png' }]);
  env.GB.state = 3; env.GB.resultIsWin = false;
  env.world.setVariable(15014, 2);           // points already existing, no +1
  env.player.setSwitch(15039, 1);
  eq(env.world.getVariable(15014), 2, 'T3 no rollback without preceding +1');
  eq(env.player.getSwitch(15039), 0, 'T3 indicator still hidden');
  eq(env.W.info().stats.defeatPointsBlocked, 0, 'T3 blocked count 0');
}

/* ---------- T4 stray +1 not followed by switch (achievement / refund) ---------- */
{
  const env = makeEnv();
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'x.png' }]);
  env.world.setVariable(15014, 1);           // achievement +1
  env.tick();
  eq(env.world.getVariable(15014), 1, 'T4 achievement +1 kept');
  // spending then refunding +1
  env.world.setVariable(15014, 0);
  env.world.setVariable(15014, 1);
  env.tick();
  eq(env.world.getVariable(15014), 1, 'T4 refund +1 kept');
  // if an unrelated change happens, pending is invalidated for the earlier +1
  env.world.setVariable(15014, 1);
  env.world.setVariable(15014, 4);
  env.player.setSwitch(15039, 1);
  eq(env.world.getVariable(15014), 4, 'T4 mismatched current value means no rollback');
}

/* ---------- T5 first victory reward, once per actor ---------- */
{
  const env = makeEnv();
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }, { id: 2002, name: '果冻菇', cg: 'b.png' }]);
  eq(env.world.getVariable(15014), 0, 'T5 no points on encounter by default');
  env.winBattle();
  eq(env.world.getVariable(15014), 2, 'T5 first victory grants 2 for 2 new enemies');
  eq(env.player.getVariable(66), 2, 'T5 player66 synced');
  eq(env.W.info().progress.defeatedIds.sort(), ['2001', '2002'], 'T5 defeated ids recorded');
  // same two enemies again -> no points
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }, { id: 2002, name: '果冻菇', cg: 'b.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 2, 'T5 repeat victory grants nothing');
  // one old + one new
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }, { id: 3001, name: '幽灵', cg: 'c.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 3, 'T5 only the new enemy counts');
  // enemy without CG -> nothing
  env.startBattle([{ id: 1005, name: '练习纸人', cg: '' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 3, 'T5 no-CG enemy gives nothing');
  // excluded but has CG -> nothing
  env.startBattle([{ id: 5002, name: '星环骑士', cg: 'asset/image/事件/cg/00.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 4, 'T5 CG enemy reward');
  eq(env.W.info().progress.defeated, 4, 'T5 defeated count 4');
}

/* ---------- T6 defeat right after previous points is handled ---------- */
{
  const env = makeEnv();
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 1, 'T6 first win +1');
  env.startBattle([{ id: 2002, name: '果冻菇', cg: 'b.png' }]);
  env.GB.state = 3; env.GB.resultIsWin = false;
  env.world.setVariable(15014, 2);
  env.player.setSwitch(15039, 1);
  eq(env.world.getVariable(15014), 1, 'T6 defeat on a new enemy rolls back only the defeat +1');
}

/* ---------- T7 persistence across reload ---------- */
{
  const env = makeEnv();
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 1, 'T7 first win +1');
  eq(!!env.files['/game/witchcggrowth/progress.json'], true, 'T7 progress file written');
  // reload with the same files
  const env2 = makeEnv({ files: env.files });
  env2.tick();
  const pr = env2.W.info().progress;
  eq(pr.defeated, 1, 'T7 reload keeps defeated count');
  eq(pr.defeatedIds, ['2001'], 'T7 reload keeps defeated ids');
  env2.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  env2.winBattle();
  eq(env2.world.getVariable(15014), 0, 'T7 reloaded progress prevents duplicate reward (fresh run world)');
  eq(env2.W.info().progress.defeated, 1, 'T7 no duplicate entry');
}

/* ---------- T8 firstEncounterPoints option ---------- */
{
  const env = makeEnv({ config: { firstEncounterPoints: 2 } });
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }, { id: 2002, name: '果冻菇', cg: 'b.png' }]);
  eq(env.world.getVariable(15014), 4, 'T8 first encounter grants 2 per new enemy');
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  eq(env.world.getVariable(15014), 4, 'T8 repeated encounter no grant');
  env.winBattle();
  eq(env.world.getVariable(15014), 5, 'T8 first victory still grants separately');
}

/* ---------- T9 reloadConfig ---------- */
{
  const env = makeEnv();
  env.tick();
  env.files['/game/mod/WitchCGGrowth/config.json'] = JSON.stringify({ firstVictoryPoints: 3, debug: false });
  env.W.reloadConfig();
  eq(env.W.getConfig().firstVictoryPoints, 3, 'T9 reloadConfig picks up new value');
  eq(env.W.getConfig().firstEncounterPoints, 0, 'T9 reloadConfig merges defaults');
  env.startBattle([{ id: 3101, name: '死寂子', cg: 'x.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 3, 'T9 new config used for reward');
}

/* ---------- T10 disable / options ---------- */
{
  const env = makeEnv({ config: { suppressDefeatCGPoints: false } });
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  env.GB.state = 3; env.GB.resultIsWin = false;
  env.world.setVariable(15014, 1);
  env.player.setSwitch(15039, 1);
  eq(env.world.getVariable(15014), 1, 'T10 suppression off leaves original +1');
  eq(env.player.getSwitch(15039), 1, 'T10 suppression off leaves indicator');
  // first victory still granted
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 2, 'T10 first victory still granted');
}

/* ---------- T11 UI hint patch ---------- */
{
  const env = makeEnv();
  env.tick();
  // create a persistent fake ui3020 text component as the game does: the text node under compsIDInfo
  const fakeUi = { compsIDInfo: { '161745453525_0.9437532235767236': { text: '每次解锁一张新的战败cg可获取1点粉红粘液,这些功能可随时开关，请随意使用~' } } };
  env.ctx.GameUI.get = function (id) { if (id === 3020) return fakeUi; return null; };
  env.tick();
  eq(fakeUi.compsIDInfo['161745453525_0.9437532235767236'].text, 'NEW HINT', 'T11 study hint rewritten');
  env.tick();
  eq(fakeUi.compsIDInfo['161745453525_0.9437532235767236'].text, 'NEW HINT', 'T11 hint stable on second tick');
}

/* ---------- T12 resetProgress ---------- */
{
  const env = makeEnv();
  env.tick();
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  env.winBattle();
  eq(env.W.info().progress.defeated, 1, 'T12 before reset');
  env.W.resetProgress();
  eq(env.W.info().progress.defeated, 0, 'T12 after reset');
  env.startBattle([{ id: 2001, name: '史莱姆', cg: 'a.png' }]);
  env.winBattle();
  eq(env.world.getVariable(15014), 2, 'T12 reward can be gained again after reset');
}

/* ---------- T13 illustrations: viewer + pages ---------- */
{
  const env = makeEnv();
  env.tick();
  env.openViewer('asset/image/事件/cg/史莱姆.png');
  env.tick();
  let ii = env.W.info().illustrations;
  eq(ii.viewerActive, true, 'T13 viewer active');
  eq(ii.actorId, 2001, 'T13 actor resolved from cg path');
  eq(ii.pages, ['asset/image/事件/cg/史莱姆.png', 'mod/WitchCGGrowth/cg/2001_2.png', 'mod/WitchCGGrowth/cg/2001_3.png'], 'T13 pages = base + auto files');
  eq(ii.index, 0, 'T13 starts at index 0');
  eq(env.bigNode.image, 'asset/image/事件/cg/史莱姆.png', 'T13 page 1 applied');
  eq(env.pagerBox() && env.pagerBox().visible, true, 'T13 pager visible');
  env.W._internal.switchIllustration(1);
  ii = env.W.info().illustrations;
  eq(ii.index, 1, 'T13 next -> index 1');
  eq(env.bigNode.image, 'mod/WitchCGGrowth/cg/2001_2.png', 'T13 next -> image 2001_2');
  eq(env.pagerBox().children[3].text, '2 / 3', 'T13 label updated 2 / 3');
  env.W._internal.switchIllustration(1); env.W._internal.switchIllustration(1);
  eq(env.W.info().illustrations.index, 0, 'T13 wraps to 0');
  env.W._internal.switchIllustration(-1);
  eq(env.W.info().illustrations.index, 2, 'T13 prev from 0 -> last');
  // closing the viewer resets state + hides pager
  env.closeViewer(); env.tick();
  eq(env.W.info().illustrations.viewerActive, false, 'T13 closed -> active false');
  eq(env.W.info().illustrations.index, 0, 'T13 closed -> index reset');
  eq(env.pagerBox().visible, false, 'T13 closed -> pager hidden');
  // reopening starts from page 1 again
  env.openViewer('asset/image/事件/cg/史莱姆.png'); env.tick();
  eq(env.bigNode.image, 'asset/image/事件/cg/史莱姆.png', 'T13 reopen starts at page 1');
  eq(env.pagerBox().visible, true, 'T13 reopen -> pager visible');
}

/* ---------- T14 DOM click + keyboard ---------- */
{
  const env = makeEnv();
  env.tick(); env.openViewer('asset/image/事件/cg/史莱姆.png'); env.tick();
  let ev = env.fireMouse(1038, 828);   // next button centre (client coords)
  eq(env.W.info().illustrations.index, 1, 'T14 next via DOM click');
  eq(ev.stopped, true, 'T14 DOM click consumed');
  ev = env.fireMouse(563, 828);        // prev button centre
  eq(env.W.info().illustrations.index, 0, 'T14 prev via DOM click');
  const ev3 = env.fireMouse(800, 400); // outside pager
  eq(env.W.info().illustrations.index, 0, 'T14 outside click ignored');
  eq(ev3.stopped, false, 'T14 outside click not consumed');
  env.fireKey('ArrowRight');
  eq(env.W.info().illustrations.index, 1, 'T14 ArrowRight -> next');
  env.fireKey('ArrowLeft');
  eq(env.W.info().illustrations.index, 0, 'T14 ArrowLeft -> prev');
}

/* ---------- T15 actor without extras -> no pager ---------- */
{
  const env = makeEnv();
  env.tick(); env.openViewer('asset/image/事件/cg/果冻菇.png'); env.tick();
  const ii = env.W.info().illustrations;
  eq(ii.actorId, 2002, 'T15 actor 2002 resolved');
  eq(ii.pageCount, 1, 'T15 no extras -> pageCount 1');
  eq(env.pagerBox() ? env.pagerBox().visible : false, false, 'T15 single page -> pager hidden');
  eq(env.bigNode.image, '$32', 'T15 single page leaves binding untouched');
}

/* ---------- T16 config illustrations append before auto files ---------- */
{
  const env = makeEnv({ config: { illustrations: { '2001': ['asset/image/事件/cg/999.png'] } } });
  env.tick(); env.openViewer('asset/image/事件/cg/史莱姆.png'); env.tick();
  eq(env.W.info().illustrations.pages, ['asset/image/事件/cg/史莱姆.png', 'asset/image/事件/cg/999.png', 'mod/WitchCGGrowth/cg/2001_2.png', 'mod/WitchCGGrowth/cg/2001_3.png'], 'T16 config extras come before auto files');
}

/* ---------- T17 deleted feature ---------- */
{
  const env = makeEnv({ config: { illustrationsEnabled: false } });
  env.tick(); env.openViewer('asset/image/事件/cg/史莱姆.png'); env.tick();
  eq(env.W.info().illustrations.pageCount, 0, 'T17 disabled -> nothing built');
  eq(env.pagerBox() ? env.pagerBox().visible : false, false, 'T17 disabled -> pager hidden');
}

/* ---------- T18 re-apply page if the game resets image to $32 ---------- */
{
  const env = makeEnv();
  env.tick(); env.openViewer('asset/image/事件/cg/史莱姆.png'); env.tick();
  env.W._internal.switchIllustration(1);
  eq(env.bigNode.image, 'mod/WitchCGGrowth/cg/2001_2.png', 'T18 on page 2');
  env.bigNode.image = '$32';            // simulate game refresh rebinding
  env.tick();
  eq(env.bigNode.image, 'mod/WitchCGGrowth/cg/2001_2.png', 'T18 tick re-applies page 2');
}

/* ---------- T19 selecting another enemy resets paging ---------- */
{
  const env = makeEnv({ cgFiles: ['2001_2.png', '2002_2.png'] });
  env.tick(); env.openViewer('asset/image/事件/cg/史莱姆.png'); env.tick();
  env.W._internal.switchIllustration(1);
  eq(env.W.info().illustrations.index, 1, 'T19 on page 2 of 2001');
  env.player.setString(32, 'asset/image/事件/cg/果冻菇.png');   // game selects 果冻菇
  env.tick();
  const ii = env.W.info().illustrations;
  eq(ii.actorId, 2002, 'T19 actor switches to 2002');
  eq(ii.index, 0, 'T19 index resets on new enemy');
  eq(ii.pageCount, 2, 'T19 2002 has base + 2002_2');
  eq(env.bigNode.image, 'asset/image/事件/cg/果冻菇.png', 'T19 shows new base image');
}

/* ---------- T20 closing the CG (center scale -> 0) while UI stays attached ---------- */
{
  const env = makeEnv();
  env.tick(); env.openViewer('asset/image/事件/cg/史莱姆.png'); env.tick();
  env.W._internal.switchIllustration(1);
  eq(env.W.info().illustrations.index, 1, 'T20 on page 2');
  env.centerNode.scaleX = 0; env.centerNode.scaleY = 0;   // game tweens 战败cg中心 back to 0
  env.tick();
  eq(env.W.info().illustrations.viewerActive, false, 'T20 center scale 0 -> viewer inactive');
  eq(env.pagerBox().visible, false, 'T20 pager hidden');
  env.centerNode.scaleX = 1; env.centerNode.scaleY = 1;
  env.tick();
  eq(env.W.info().illustrations.viewerActive, true, 'T20 reopened -> active');
  eq(env.W.info().illustrations.index, 0, 'T20 reopened -> index reset to 0');
  eq(env.bigNode.image, 'asset/image/事件/cg/史莱姆.png', 'T20 reopened -> page 1 image');
}

console.log('RESULT pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);
