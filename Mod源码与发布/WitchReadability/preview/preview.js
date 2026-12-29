/* Offline mock only: reuses the shipped card-zoom module against a real battle screenshot. */
(function () {
  'use strict';
  var qs = new URLSearchParams(location.search), demo = qs.get('demo');
  if (qs.get('clean') === '1') { var note = document.querySelector('.offline'); if (note) note.style.display = 'none'; }
  var mod = window.WitchReadability, I = mod._internals;
  var BASE_W = 1616, BASE_H = 939;
  // Measured in preview/assets/battle-base.png (window screenshot of a live battle).
  // Slot order: hand1, hand2, hand3, active1, active2 (off-screen in this frame), enemy.
  var RECTS = [[583, 634, 172, 243], [763, 634, 173, 244], [944, 634, 173, 244], [1229, 664, 172, 243], [-999, -999, 172, 243], [1376, 166, 172, 243]];
  var stageEl = document.getElementById('stage'), canvas = document.getElementById('layaCanvas');
  var ctx = canvas.getContext('2d');
  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight, s = Math.min(vw / BASE_W, vh / BASE_H);
    stageEl.style.width = Math.round(BASE_W * s) + 'px';
    stageEl.style.height = Math.round(BASE_H * s) + 'px';
  }
  window.addEventListener('resize', fit); fit();

  function fakeNode(v, t) {
    var ls = [];
    return {
      visible: v, alpha: 1, opacity: 1, text: t,
      on: function (type, caller, fn) { ls.push({ type: type, caller: caller, fn: fn }); },
      off: function (type, caller, fn) { ls = ls.filter(function (l) { return !(l.type === type && l.caller === caller && l.fn === fn); }); },
      emit: function (type) { ls.filter(function (l) { return l.type === type; }).forEach(function (l) { l.fn.call(l.caller, {}); }); }
    };
  }

  var ui = { stage: null, visible: true, alpha: 1, compsIDInfo: {} };
  var stage = {
    width: BASE_W, height: BASE_H,
    drawToCanvas: function () { return { getCanvas: function () { return canvas; }, dispose: function () {} }; }
  };
  ui.stage = stage;
  window.Laya = { Point: function (x, y) { this.x = x; this.y = y; }, stage: stage };

  // Sample copy matching the visible screenshot for the hand cards; active/enemy samples are
  // offline placeholders that only drive the visibility checks (the zoom itself is real pixels).
  var samples = [
    { name: '物理魔法', desc: '造成1倍点数的物理伤害。', cost: '1', kw1: '', kw2: '' },
    { name: '一般攻击魔法', desc: '造成1.5倍点数的法术伤害。', cost: '2', kw1: '', kw2: '法术牌' },
    { name: '随便扭扭', desc: '闪避', cost: '0', kw1: '', kw2: '闪避牌' },
    { name: '示例主动牌', desc: '离线预览样例，不是真实卡牌说明。', cost: '1', kw1: '', kw2: '' },
    { name: '示例主动牌二', desc: '离线预览样例，不是真实卡牌说明。', cost: '0', kw1: '', kw2: '' },
    { name: '示例敌方牌', desc: '离线预览样例，不代表真实规则。', cost: '0', kw1: '', kw2: '' }
  ];
  var cards = [];
  I.slots.forEach(function (slot, i) {
    var r = RECTS[i], d = samples[i];
    var put = function (id, n) { ui.compsIDInfo[id] = n; };
    var card = fakeNode(true, ''); card.width = r[2]; card.height = r[3];
    card.localToGlobal = function (p) { return { x: p.x + r[0], y: p.y + r[1] }; };
    cards.push(card);
    put(slot.card, card);
    put(slot.fields.name, fakeNode(true, d.name));
    put(slot.fields.description, fakeNode(true, d.desc));
    put(slot.fields.cost, fakeNode(true, d.cost));
    var b1 = fakeNode(true), b2 = fakeNode(true);
    put(slot.keywordBoxes.keyword1, b1); put(slot.keywordBoxes.keyword2, b2);
    put(slot.fields.keyword1, fakeNode(true, d.kw1)); put(slot.fields.keyword2, fakeNode(true, d.kw2));
    slot.masks.forEach(function (id) { put(id, fakeNode(false)); });
    var el = document.getElementById('mock-' + slot.key);
    if (el) {
      el.style.left = (r[0] / BASE_W * 100) + '%';
      el.style.top = (r[1] / BASE_H * 100) + '%';
      el.style.width = (r[2] / BASE_W * 100) + '%';
      el.style.height = (r[3] / BASE_H * 100) + '%';
      el.addEventListener('mouseenter', function () { el.classList.add('hot'); card.emit('mouseover'); });
      el.addEventListener('mouseleave', function () { el.classList.remove('hot'); card.emit('mouseout'); });
    }
  });

  var img = new Image();
  img.onload = function () {
    ctx.drawImage(img, 0, 0, BASE_W, BASE_H);
    try { mod.install({ gameUI: ui }); } catch (e) { console.error(e); }
    if (demo) {
      var idx = 1;
      for (var i = 0; i < I.slots.length; i++) if (I.slots[i].key === demo) idx = i;
      window.setTimeout(function () {
        var el = document.getElementById('mock-' + I.slots[idx].key);
        if (el) el.classList.add('hot');
        cards[idx].emit('mouseover');
      }, 300);
    }
  };
  img.onerror = function () { var el = document.querySelector('.offline'); if (el) el.textContent = '预览底图加载失败：preview/assets/battle-base.png'; };
  img.src = 'assets/battle-base.png';
  window.__wrPreview = { mod: mod, ui: ui, cards: cards };
  window.addEventListener('beforeunload', function () { mod.uninstall(); });
}());
