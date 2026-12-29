'use strict';
// Minimal DOM + timer fixtures for testing our own overlay. They do not claim
// to emulate Chromium layout, CSS, or the game's browser runtime.
class FakeElement {
  constructor(tag, ownerDocument) {
    this.tagName = String(tag).toUpperCase();
    this.ownerDocument = ownerDocument;
    this.attributes = Object.create(null);
    this.children = [];
    this.parentNode = null;
    this.listeners = Object.create(null);
    this.className = '';
    this.textContent = '';
    this.value = '';
    this.hidden = false;
    this.focused = false;
    this.selected = false;
    this.selectionRange = null;
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    this.children.push(child); child.parentNode = this; return child;
  }
  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i >= 0) this.children.splice(i, 1);
    child.parentNode = null; return child;
  }
  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }
  dispatchEvent(ev) {
    if (!ev || !ev.type) throw new Error('event.type required');
    if (!ev.target) ev.target = this;
    let stopped = false;
    ev.stopPropagation = () => { stopped = true; };
    ev.preventDefault = () => { ev.defaultPrevented = true; };
    let node = this;
    while (node && !stopped) {
      ev.currentTarget = node;
      const handlers = (node.listeners && node.listeners[ev.type]) ? node.listeners[ev.type].slice() : [];
      for (const fn of handlers) fn.call(node, ev);
      if (!ev.bubbles) break;
      node = node.parentNode;
    }
    return !ev.defaultPrevented;
  }
  click() { return this.dispatchEvent({ type: 'click', bubbles: true }); }
  focus() { this.focused = true; }
  select() { this.selected = true; }
  setSelectionRange(a, b) { this.selectionRange = [a, b]; }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
}
class FakeDocument {
  constructor() {
    this.hidden = false;
    this.visibilityState = 'visible';
    this.head = new FakeElement('head', this);
    this.body = new FakeElement('body', this);
    this.copyCommands = [];
  }
  createElement(tag) { return new FakeElement(tag, this); }
  getElementById(id) {
    function walk(node) {
      if (node.attributes && node.attributes.id === id) return node;
      for (const child of node.children || []) { const hit = walk(child); if (hit) return hit; }
      return null;
    }
    return walk(this.head) || walk(this.body);
  }
  execCommand(command) { this.copyCommands.push(command); return command === 'copy'; }
}
function makeClock(startMs) {
  let current = startMs === undefined ? 0 : startMs;
  let nextId = 1;
  const intervals = new Map();
  const timeouts = new Map();
  const clock = {
    get now() { return current; },
    intervals, timeouts,
    setInterval(fn, ms) {
      const token = { id: nextId++, active: true, ms, runs: 0, unrefed: false, unref() { this.unrefed = true; return this; } };
      intervals.set(token.id, { token, fn }); return token;
    },
    clearInterval(token) { if (token) { token.active = false; intervals.delete(token.id); } },
    setTimeout(fn, ms) {
      const token = { id: nextId++, active: true, due: current + ms, ms, fn };
      timeouts.set(token.id, token); return token;
    },
    clearTimeout(token) { if (token) { token.active = false; timeouts.delete(token.id); } },
    advance(toMs, fireInterval) {
      if (!(toMs >= current)) throw new Error('clock cannot go backwards');
      current = toMs;
      for (const { token, fn } of Array.from(intervals.values())) {
        if (token.active) { token.runs++; if (fireInterval !== false) fn(); }
      }
      for (const token of Array.from(timeouts.values())) {
        if (token.active && token.due <= current) { token.active = false; timeouts.delete(token.id); token.fn(); }
      }
    }
  };
  return clock;
}
function walk(node, predicate, out) {
  out = out || [];
  if (predicate(node)) out.push(node);
  for (const child of node.children || []) walk(child, predicate, out);
  return out;
}
function byClass(docOrNode, cls) { return walk(docOrNode, n => n.className && (' ' + n.className + ' ').includes(' ' + cls + ' ')); }
function oneByClass(docOrNode, cls) { const a = byClass(docOrNode, cls); if (a.length !== 1) throw new Error('expected one .' + cls + ', found ' + a.length); return a[0]; }
function oneByTag(docOrNode, tag) { const a = walk(docOrNode, n => n.tagName === tag.toUpperCase()); if (a.length !== 1) throw new Error('expected one <' + tag + '>, found ' + a.length); return a[0]; }
function button(docOrNode, text) { const hits = walk(docOrNode, n => n.tagName === 'BUTTON' && n.textContent === text); if (hits.length !== 1) throw new Error('expected one button "' + text + '", found ' + hits.length); return hits[0]; }
module.exports = { FakeElement, FakeDocument, makeClock, walk, byClass, oneByClass, oneByTag, button };
