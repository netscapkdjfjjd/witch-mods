'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const mod = require('../src/witch-readability.js');
const I = mod._internals;
const SLOTS = I.slots;

function node(visible, text) { return { visible: !!visible, alpha: 1, opacity: 1, text: text === undefined ? '' : text }; }
function fixture(overrides) {
  overrides = overrides || {};
  const ui = { stage: {}, visible: true, alpha: 1, compsIDInfo: {}, _nodes: {} };
  SLOTS.forEach(function (slot, index) {
    const card = node(true);
    const name = node(true, ['灼烧印记', '回环手术', '星屑药剂', '专注凝神', '魔力涌动', '敌方试探'][index]);
    const desc = node(true, ['造成 3 点伤害，并使目标获得 2 层易伤。', '恢复 4 点生命。若本回合已受伤，额外抽 1 张牌。', '获得 50% 护盾，持续 2 回合。', '本回合下一次攻击额外获得 1 点骰点。', '抽 2 张牌。', '造成 5 点伤害。'][index]);
    const cost = node(true, String(index + 1));
    const box1 = node(true), box2 = node(true);
    const kw1 = node(true, ['易伤：受到的伤害提高。', '', '护盾：抵消等量伤害。', '', '', ''][index]);
    const kw2 = node(true, ['', '抽牌：从牌堆摸牌。', '', '', '', ''][index]);
    const put = function (id, n) { ui.compsIDInfo[id] = n; };
    put(slot.card, card); put(slot.fields.name, name); put(slot.fields.description, desc); put(slot.fields.cost, cost);
    put(slot.keywordBoxes.keyword1, box1); put(slot.keywordBoxes.keyword2, box2); put(slot.fields.keyword1, kw1); put(slot.fields.keyword2, kw2);
    slot.masks.forEach(function (id) { put(id, node(false)); });
    ui._mockComponents = ui.compsIDInfo;
    ui._nodes[slot.key] = { card, name, desc, cost, box1, box2, kw1, kw2 };
  });
  if (overrides.ui) overrides.ui(ui);
  return ui;
}

test('UMD export is inert in Node and has no sibling-mod dependency', function () {
  assert.equal(mod.version, '0.3.5');
  assert.equal(mod.isInstalled(), false);
  assert.equal(typeof mod.install, 'function');
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'witch-readability.js'), 'utf8');
  assert.equal(/WitchQoL|WitchPace|witch-qol|witch-pace/.test(source), false);
  assert.equal(source.includes('Game.save'), false);
  assert.equal(source.includes('XMLHttpRequest'), false);
  assert.equal(source.includes('fetch('), false);
});

test('plainText removes display markup without rewriting card copy', function () {
  assert.equal(I.plainText('<span style="color:#ff0">造成 3 点伤害</span><br>抽 1 张牌'), '造成 3 点伤害\n抽 1 张牌');
  assert.equal(I.plainText('<font color="#fff">恢复 4 点</font><BR/>获得 1 层'), '恢复 4 点\n获得 1 层');
  assert.equal(I.plainText('A &amp; B &lt; C&#44; &#x4E00;'), 'A & B < C, 一');
  assert.equal(I.plainText('数值 <3 时不删'), '数值 <3 时不删');
  assert.equal(I.plainText('  第一行  \r\n\t 第二行  '), '第一行\n第二行');
  assert.equal(I.plainText('保留  原文中文标点！？'), '保留 原文中文标点！？');
  assert.equal(I.plainText(null), '');
  assert.equal(I.plainText({}), '');
  assert.equal(I.plainText(NaN), '');
});

test('unresolved native placeholders never become readable copy', function () {
  for (const raw of ['$1067', ' $1051 ', '$1075 $1076', '', '   ', null, undefined]) assert.equal(I.resolvedText(raw), '');
  assert.equal(I.resolvedText('造成$123点伤害'), '', 'partly substituted text is incomplete');
  assert.equal(I.resolvedText('<span>造成 2 点伤害</span>'), '造成 2 点伤害');
  assert.equal(I.resolvedText(0), '0');
});

test('number emphasis is style-only and reconstructs the input exactly', function () {
  const samples = ['造成 3 点伤害，并使目标获得 2 层易伤。', '恢复 +4 点生命；损失 -1；获得 25% 护盾。', '没有数字', '', '第一行 12\n第二行 3.5 倍'];
  for (const s of samples) {
    const runs = I.textRuns(s);
    assert.equal(runs.map(function (r) { return r.text; }).join(''), s);
  }
  assert.deepEqual(I.textRuns('造成 +3 和 25%').filter(function (r) { return r.numeric; }).map(function (r) { return r.text; }), ['+3', '25%']);
});

test('readSlot returns only live visible name, description, cost and keyword fields', function () {
  const ui = fixture();
  const v = I.readSlot(ui, SLOTS[0]);
  assert.deepEqual(v, { readable: true, slot: 'hand1', title: '灼烧印记', description: '造成 3 点伤害，并使目标获得 2 层易伤。', cost: '1', keywords: ['易伤：受到的伤害提高。'] });
  assert.deepEqual(I.scan(ui).map(function (x) { return x.slot; }), ['hand1', 'hand2', 'hand3', 'active1', 'active2', 'enemy']);
  assert.equal(I.scan(ui)[1].cost, '2');
});

test('native markup, placeholders and numeric zero are handled without invention', function () {
  const ui = fixture();
  const n = ui._nodes.hand1;
  n.name.text = '<span style="color:white">灼烧印记</span>';
  n.desc.text = '<span>造成 0 点伤害</span><br>抽 1 张牌';
  n.cost.text = 0;
  n.kw1.text = '$1075';
  n.box2.visible = false; n.kw2.text = '隐藏释义不应出现';
  const v = I.readSlot(ui, SLOTS[0]);
  assert.equal(v.title, '灼烧印记');
  assert.equal(v.description, '造成 0 点伤害\n抽 1 张牌');
  assert.equal(v.cost, '0');
  assert.deepEqual(v.keywords, []);
  n.cost.visible = false; n.cost.text = '9';
  assert.equal(I.readSlot(ui, SLOTS[0]).cost, '', 'hidden cost is omitted, never guessed');
});

test('blind and curse covers fail closed for every slot', function () {
  for (let idx = 0; idx < SLOTS.length; idx++) {
    const slot = SLOTS[idx];
    for (const maskId of slot.masks) {
      for (const state of [true, undefined, 1, 'false']) {
        const ui = fixture();
        const mask = ui.compsIDInfo[maskId];
        if (state === undefined) delete ui.compsIDInfo[maskId]; else mask.visible = state;
        const out = I.readSlot(ui, slot);
        assert.equal(out.readable, false, slot.key + ' must be blocked');
        assert.equal(out.reason, 'masked-or-unverified');
      }
    }
  }
  const ui = fixture();
  ui.compsIDInfo[SLOTS[1].masks[1]].visible = true;
  assert.deepEqual(I.scan(ui).map(function (x) { return x.slot; }), ['hand1', 'hand3', 'active1', 'active2', 'enemy']);
});

test('six slots cover three hand cards, two active cards and the enemy card', function () {
  assert.deepEqual(SLOTS.map(function (s) { return s.key; }), ['hand1', 'hand2', 'hand3', 'active1', 'active2', 'enemy']);
  const enemy = SLOTS.filter(function (s) { return s.key === 'enemy'; })[0];
  assert.equal(enemy.masks.length, 2, 'enemy card keeps both native blind covers');
  assert.equal(SLOTS.filter(function (s) { return s.key === 'active1'; })[0].masks.length, 0);
  const ui = fixture();
  assert.deepEqual(I.scan(ui).map(function (x) { return x.slot; }), ['hand1', 'hand2', 'hand3', 'active1', 'active2', 'enemy']);
  assert.equal(I.readSlot(ui, SLOTS[5]).title, '敌方试探');
  assert.equal(I.readSlot(ui, SLOTS[3]).title, '专注凝神');
});

test('unattached, invisible, fading, hidden-text and unloaded cards are not read', function () {
  const cases = [
    function (ui) { ui.stage = null; }, function (ui) { ui.visible = false; }, function (ui) { ui.alpha = 0; },
    function (ui) { ui._nodes.hand1.card.visible = false; }, function (ui) { ui._nodes.hand1.card.visible = undefined; },
    function (ui) { ui._nodes.hand1.card.alpha = 0; }, function (ui) { ui._nodes.hand1.card.opacity = 0; },
    function (ui) { ui._nodes.hand1.name.visible = false; }, function (ui) { ui._nodes.hand1.desc.visible = false; },
    function (ui) { ui._nodes.hand1.desc.alpha = 0; }, function (ui) { delete ui.compsIDInfo[SLOTS[0].card]; },
    function (ui) { delete ui.compsIDInfo[SLOTS[0].fields.description]; }
  ];
  for (const mutate of cases) { const ui = fixture({ ui: mutate }); assert.equal(I.readSlot(ui, SLOTS[0]).readable, false); }
  const a = fixture(); a._nodes.hand1.name.text = '$1061'; assert.equal(I.readSlot(a, SLOTS[0]).readable, false);
  const b = fixture(); b._nodes.hand1.desc.text = '$1067'; assert.equal(I.readSlot(b, SLOTS[0]).readable, false);
  const c = fixture(); c._nodes.hand1.desc.text = '造成 3 点伤害$1999'; assert.equal(I.readSlot(c, SLOTS[0]).readable, false);
  const d = fixture(); d._nodes.hand1.name.alpha = 0; assert.equal(I.readSlot(d, SLOTS[0]).readable, false);
});

test('each card reads its own keyword nodes, not the first card shared root name', function () {
  const ui = fixture();
  ui._nodes.hand1.kw1.text = '只属于第一张'; ui._nodes.hand2.kw1.text = '只属于第二张'; ui._nodes.hand3.kw1.text = '只属于第三张';
  assert.equal(I.readSlot(ui, SLOTS[0]).keywords[0], '只属于第一张');
  assert.equal(I.readSlot(ui, SLOTS[1]).keywords[0], '只属于第二张');
  assert.equal(I.readSlot(ui, SLOTS[2]).keywords[0], '只属于第三张');
  ui._nodes.hand2.box1.visible = false; assert.equal(I.readSlot(ui, SLOTS[1]).keywords[0], '抽牌：从牌堆摸牌。');
  ui._nodes.hand2.kw2.visible = false; assert.deepEqual(I.readSlot(ui, SLOTS[1]).keywords, []);
  ui._nodes.hand2.box2.visible = true; ui._nodes.hand2.kw2.visible = true; ui._nodes.hand2.kw2.alpha = 0; assert.deepEqual(I.readSlot(ui, SLOTS[1]).keywords, []);
});

test('duplicate native keyword text is shown once per card', function () {
  const ui = fixture();
  ui._nodes.hand2.kw1.text = ui._nodes.hand2.kw2.text = '同一关键词';
  assert.deepEqual(I.readSlot(ui, SLOTS[1]).keywords, ['同一关键词']);
});

test('signature changes when any displayed content changes', function () {
  const ui = fixture(); const a = I.readSlot(ui, SLOTS[0]); const sig = I.viewSignature(a);
  assert.equal(I.viewSignature(I.readSlot(ui, SLOTS[0])), sig);
  ui._nodes.hand1.cost.text = '3'; assert.notEqual(I.viewSignature(I.readSlot(ui, SLOTS[0])), sig);
  ui._nodes.hand1.cost.text = '1'; assert.equal(I.viewSignature(I.readSlot(ui, SLOTS[0])), sig);
  ui._nodes.hand1.kw1.text = '改变'; assert.notEqual(I.viewSignature(I.readSlot(ui, SLOTS[0])), sig);
});

test('independent native texture decoder matches the reference decode (read-only)', { skip: !fs.existsSync('D:/steam/steamapps/common/魔女黏糊笔记/asset/image/UI/状态说明框.png') }, function () {
  const raw = fs.readFileSync('D:/steam/steamapps/common/魔女黏糊笔记/asset/image/UI/状态说明框.png');
  const decoded = I.decodeTexture(raw);
  assert.ok(decoded && decoded[0] === 137 && decoded[1] === 80 && decoded[2] === 78 && decoded[3] === 71);
  const ref = 'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchQoL/research/native-ui-study/状态说明框.png.decoded.png';
  if (fs.existsSync(ref)) assert.equal(crypto.createHash('sha256').update(decoded).digest('hex'), crypto.createHash('sha256').update(fs.readFileSync(ref)).digest('hex'));
  assert.equal(I.decodeTexture(Buffer.from('not-a-png')), null);
  const plain = new Uint8Array([137,80,78,71,13,10,26,10,1,2,3]);
  assert.deepEqual(Array.from(I.decodeTexture(plain)), Array.from(plain));
});

test('cardRect maps card corners through localToGlobal and handles rotation bounding box', function () {
  const card = { width: 207, height: 292, localToGlobal: function (p) { return { x: p.x + 100, y: p.y + 200 }; } };
  assert.deepEqual(I.cardRect(card), { x: 100, y: 200, w: 207, h: 292 });
  const mk = function (x, y) { return { x: x, y: y }; };
  assert.deepEqual(I.cardRect(card, mk), { x: 100, y: 200, w: 207, h: 292 });
  const rotated = { width: 100, height: 50, localToGlobal: function (p) { return { x: p.y + 10, y: p.x + 20 }; } };
  assert.deepEqual(I.cardRect(rotated), { x: 10, y: 20, w: 50, h: 100 });
  assert.equal(I.cardRect(null), null);
  assert.equal(I.cardRect({ width: 0, height: 10, localToGlobal: function (p) { return p; } }), null);
  assert.equal(I.cardRect({ width: 10, height: 10 }), null);
});

test('captureSlot crops the stage snapshot to the card rectangle only', function () {
  const drawn = [];
  const fakeCtx = { drawImage: function () { drawn.push(Array.prototype.slice.call(arguments)); } };
  const doc = { createElement: function (tag) { return { tag: tag, width: 0, height: 0, getContext: function () { return fakeCtx; } }; } };
  let disposed = 0, calls = [];
  const fakeSrc = { width: 1920, height: 1080 };
  const stage = { width: 1920, height: 1080, drawToCanvas: function (w, h, x, y) { calls.push([w, h, x, y]); return { getCanvas: function () { return fakeSrc; }, dispose: function () { disposed++; } }; } };
  const card = { width: 207, height: 292, localToGlobal: function (p) { return { x: p.x + 787, y: p.y + 700 }; } };
  const out = I.captureSlot(doc, stage, card);
  assert.ok(out && out.canvas);
  assert.deepEqual(calls, [[1920, 1080, 0, 0]]);
  assert.equal(out.canvas.width, 207); assert.equal(out.canvas.height, 292);
  assert.equal(drawn.length, 1);
  assert.deepEqual(drawn[0], [fakeSrc, 787, 700, 207, 292, 0, 0, 207, 292]);
  assert.equal(disposed, 1);
  assert.equal(I.captureSlot(doc, {}, card).error, 'drawToCanvas unavailable');
  assert.equal(I.captureSlot(doc, { width: 100, height: 100, drawToCanvas: function () { return { getCanvas: function () { return { width: 50, height: 50 }; } }; } }, card).error, 'card outside stage snapshot');
  const clipped = I.captureSlot(doc, { width: 1920, height: 1080, drawToCanvas: function () { return { getCanvas: function () { return { width: 960, height: 540 }; }, dispose: function () {} }; } }, { width: 100, height: 100, localToGlobal: function (p) { return { x: p.x + 1900, y: p.y + 1060 }; } });
  assert.equal(clipped.canvas.width, 10);
  assert.equal(clipped.canvas.height, 10);
  assert.throws(function () { I.captureSlot(doc, { width: 10, height: 10, drawToCanvas: function () { throw new Error('boom'); } }, { width: 10, height: 10, localToGlobal: function (p) { return p; } }); }, /boom/);
});

test('normalizeOptions clamps zoom and accepts top values', function () {
  assert.equal(I.normalizeOptions({}).zoom, 1.9);
  assert.equal(I.normalizeOptions({ zoom: 0.1 }).zoom, 1);
  assert.equal(I.normalizeOptions({ zoom: 99 }).zoom, 4);
  assert.equal(I.normalizeOptions({ zoom: '3' }).zoom, 1.9);
  assert.equal(I.normalizeOptions({ top: 60 }).top, '60px');
  assert.equal(I.normalizeOptions({ top: '12%' }).top, '12%');
  assert.equal(I.normalizeOptions({ top: '  ' }).top, '24vh');
  assert.equal(I.normalizeOptions({}).left, '6vw');
  assert.equal(I.normalizeOptions({ left: 40 }).left, '40px');
  assert.equal(I.normalizeOptions({ left: '2vw' }).left, '2vw');
  assert.equal(I.normalizeOptions({ left: ' ' }).left, '6vw');
  assert.equal(I.normalizeOptions({}).captureScale, 0);
  assert.equal(I.normalizeOptions({ captureScale: 2 }).captureScale, 2);
  assert.equal(I.normalizeOptions({ captureScale: 0.1 }).captureScale, 1);
  assert.equal(I.normalizeOptions({ captureScale: 9 }).captureScale, 3);
  assert.equal(I.normalizeOptions({ captureScale: '2' }).captureScale, 0);
});

test('captureSlot supersamples through a temporary stage transform and restores it', function () {
  const drawn = [];
  const fakeCtx = { drawImage: function () { drawn.push(Array.prototype.slice.call(arguments)); } };
  const doc = { createElement: function (tag) { return { tag: tag, width: 0, height: 0, getContext: function () { return fakeCtx; } }; } };
  const calls = [];
  const tr = 1600 / 1920;
  const transform = { a: tr, d: tr, tx: 0, ty: 0 };
  const makeStage = function (draw) {
    return { width: 1920, height: 1080, transform: transform, drawToCanvas: draw };
  };
  const stage = makeStage(function (w, h, x, y) {
    calls.push([w, h, x, y]);
    const src = { width: w, height: h };
    return { getCanvas: function () { return src; }, dispose: function () {} };
  });
  const card = { width: 207, height: 292, localToGlobal: function (p) { return { x: p.x + 906.5, y: p.y + 724 }; } };
  const out = I.captureSlot(doc, stage, card, null, 2);
  assert.deepEqual(calls, [[3200, 1800, 0, 0]]);
  assert.equal(transform.a, tr); assert.equal(transform.d, tr); assert.equal(transform.tx, 0); assert.equal(transform.ty, 0);
  assert.equal(out.factor, 2);
  assert.deepEqual([out.canvas.width, out.canvas.height], [346, 488]);
  assert.ok(Math.abs(out.scaleX - tr * 2) < 1e-12);
  assert.equal(I.captureFactor({ width: 1600, height: 900 }, 10), Math.sqrt(6500000 / 1440000));
  assert.equal(I.captureFactor({ width: 1600, height: 900 }, 1), 1);
  assert.equal(I.captureFactor(null, 2), 1);
  // A failing supersampled render falls back to the display-sized snapshot.
  calls.length = 0;
  const flaky = makeStage(function (w, h, x, y) {
    calls.push([w, h, x, y]);
    if (w > 2000) throw new Error('gpu limit');
    const src = { width: w, height: h };
    return { getCanvas: function () { return src; }, dispose: function () {} };
  });
  const fb = I.captureSlot(doc, flaky, card, null, 2);
  assert.deepEqual(calls, [[3200, 1800, 0, 0], [1600, 900, 0, 0]]);
  assert.ok(fb && fb.canvas && fb.factor === 1);
  assert.equal(transform.a, tr);
  // Without a stage transform (offline mocks) the snapshot stays at the requested size.
  const plain = { width: 1920, height: 1080, drawToCanvas: function (w, h, x, y) { calls.push([w, h, x, y]); const src = { width: w, height: h }; return { getCanvas: function () { return src; }, dispose: function () {} }; } };
  calls.length = 0;
  const p = I.captureSlot(doc, plain, card, null, 2);
  assert.deepEqual(calls, [[1920, 1080, 0, 0]]);
  assert.equal(p.factor, 1);
});

test('captureSlot widens RenderState2D.worldClipRect for a supersampled snapshot and restores it', function () {
  const tr = 1600 / 1920;
  const transform = { a: tr, d: tr, tx: 0, ty: 0 };
  const clip = { x: 0, y: 0, width: 1600, height: 900 };
  globalThis.Laya = { RenderState2D: { worldClipRect: clip } };
  const seen = [];
  const stage = {
    width: 1920, height: 1080, transform: transform,
    drawToCanvas: function (w, h) {
      seen.push([clip.width, clip.height]);
      const src = { width: w, height: h };
      return { getCanvas: function () { return src; }, dispose: function () {} };
    }
  };
  const doc = { createElement: function (tag) { return { tag: tag, width: 0, height: 0, getContext: function () { return { drawImage: function () {} }; } }; } };
  const card = { width: 207, height: 292, localToGlobal: function (p) { return { x: p.x + 906.5, y: p.y + 724 }; } };
  const out = I.captureSlot(doc, stage, card, null, 2);
  assert.deepEqual(seen, [[3200, 1800]], 'clip rect widened to the snapshot size during the call');
  assert.deepEqual([clip.x, clip.y, clip.width, clip.height], [0, 0, 1600, 900], 'clip rect restored');
  assert.equal(out.factor, 2);
  assert.deepEqual([out.canvas.width, out.canvas.height], [346, 488]);
  // A fully transparent supersampled crop falls back to the 1:1 snapshot instead of a blank card.
  const blankCtx = { drawImage: function () {}, getImageData: function (x, y, w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; } };
  const doc2 = { createElement: function (tag) { return { tag: tag, width: 0, height: 0, getContext: function () { return blankCtx; } }; } };
  const calls = [];
  const stage2 = {
    width: 1920, height: 1080, transform: transform,
    drawToCanvas: function (w, h) { calls.push([w, h, clip.width, clip.height]); const src = { width: w, height: h }; return { getCanvas: function () { return src; }, dispose: function () {} }; }
  };
  const fb = I.captureSlot(doc2, stage2, card, null, 2);
  assert.deepEqual(calls, [[3200, 1800, 3200, 1800], [1600, 900, 1600, 900]]);
  assert.equal(fb.factor, 1);
  assert.deepEqual([clip.width, clip.height], [1600, 900]);
  delete globalThis.Laya;
});

test('snapshotPlan maps the stage screen-adaptation transform into snapshot pixels', function () {
  const stage = { width: 1920, height: 1080, transform: { a: 0.8333333333333334, d: 0.8333333333333334, tx: 0, ty: 0 } };
  const plan = I.snapshotPlan(stage, 1920, 1080);
  assert.equal(plan.width, 1600); assert.equal(plan.height, 900);
  assert.ok(Math.abs(plan.sx - 0.8333333333333334) < 1e-12); assert.equal(plan.ox, 0);
  const letter = I.snapshotPlan({ width: 1920, height: 1080, transform: { a: 0.625, d: 0.625, tx: 0, ty: 112.5 } }, 1920, 1080);
  assert.equal(letter.width, 1200); assert.equal(letter.height, 788);
  assert.equal(letter.oy, 112.5);
  assert.equal(I.snapshotPlan({ width: 1920, height: 1080 }, 1920, 1080), null);
  assert.equal(I.snapshotPlan({ width: 1920, height: 1080, transform: { a: 0, d: 1, tx: 0, ty: 0 } }, 1920, 1080), null);
});

test('captureSlot asks for display-sized snapshots and crops through the stage transform', function () {
  const drawn = [];
  const fakeCtx = { drawImage: function () { drawn.push(Array.prototype.slice.call(arguments)); } };
  const doc = { createElement: function (tag) { return { tag: tag, width: 0, height: 0, getContext: function () { return fakeCtx; } }; } };
  const calls = [];
  const fakeSrc = { width: 1600, height: 900 };
  const tr = 1600 / 1920;
  const stage = { width: 1920, height: 1080, transform: { a: tr, d: tr, tx: 0, ty: 0 }, drawToCanvas: function (w, h, x, y) { calls.push([w, h, x, y]); return { getCanvas: function () { return fakeSrc; }, dispose: function () {} }; } };
  const card = { width: 207, height: 292, localToGlobal: function (p) { return { x: p.x + 906.5, y: p.y + 724 }; } };
  const out = I.captureSlot(doc, stage, card);
  assert.deepEqual(calls, [[1600, 900, 0, 0]]);
  assert.equal(out.canvas.width, 173); assert.equal(out.canvas.height, 244);
  assert.deepEqual(drawn[0], [fakeSrc, 755, 603, 173, 244, 0, 0, 173, 244]);
  assert.ok(Math.abs(out.scaleX - tr) < 1e-12); assert.equal(out.offsetY, 0);
  assert.equal(out.rect.x, 906.5);
});
