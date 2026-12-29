'use strict';
// Small DOM test double: models only the standard APIs the overlay uses.
// It is not a browser renderer; real in-game layout remains untested.
class FakeText {
  constructor(text, doc) { this.nodeType = 3; this.textContent = String(text); this.parentNode = null; this.ownerDocument = doc; }
  isConnected() { return connected(this); }
}
class FakeNode {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc;
    this.children = []; this.parentNode = null; this.attributes = Object.create(null);
    this.style = Object.create(null); this.className = ''; this.id = ''; this._text = '';
    this.hidden = false; this.value = ''; this.type = ''; this.step = ''; this.autocomplete = '';
    this.listeners = new Map(); this.focused = false; this.shadowRoot = null;
  }
  get textContent() {
    if (!this.children.length) return this._text;
    return this.children.map(function (c) { return c.textContent; }).join('');
  }
  set textContent(v) { this._text = String(v); this.children = []; }
  setAttribute(k, v) {
    this.attributes[String(k)] = String(v);
    if (k === 'id') this.id = String(v);
    if (k === 'class') this.className = String(v);
  }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this; this.children.push(child); return child;
  }
  removeChild(child) {
    const i = this.children.indexOf(child);
    if (i < 0) throw new Error('not a child');
    this.children.splice(i, 1); child.parentNode = null; return child;
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    const list = this.listeners.get(type); if (!list.includes(fn)) list.push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type); if (!list) return;
    const i = list.indexOf(fn); if (i >= 0) list.splice(i, 1);
  }
  dispatch(type, event) {
    const ev = Object.assign({ type: type, target: this, bubbles: true, defaultPrevented: false, propagationStopped: false,
      preventDefault: function () { this.defaultPrevented = true; },
      stopPropagation: function () { this.propagationStopped = true; } }, event || {});
    let node = this;
    while (node && !ev.propagationStopped) {
      const list = node.listeners && node.listeners.get(type);
      if (list) for (const fn of list.slice()) fn.call(node, ev);
      node = node.parentNode;
    }
    return ev;
  }
  click() { return this.dispatch('click'); }
  focus() { this.focused = true; if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  attachShadow(options) {
    if (!options || options.mode !== 'open') throw new Error('only open shadow supported');
    const root = new FakeNode('#shadow-root', this.ownerDocument); root.parentNode = this; root.host = this; this.shadowRoot = root; return root;
  }
  isConnected() { return connected(this); }
}
function connected(node) {
  let n = node;
  while (n.parentNode) n = n.parentNode;
  return !!n.ownerDocument && (n === n.ownerDocument.body || n === n.ownerDocument.documentElement);
}
class FakeDocument {
  constructor() {
    this.documentElement = new FakeNode('html', this); this.body = new FakeNode('body', this);
    this.documentElement.appendChild(this.body); this.activeElement = null; this.created = [];
  }
  createElement(tag) { const node = new FakeNode(tag, this); this.created.push(node); return node; }
  createTextNode(text) { const node = new FakeText(text, this); this.created.push(node); return node; }
}
function walk(root, visit) { visit(root); for (const child of root.children || []) walk(child, visit); }
function byClass(root, cls) {
  let found = null;
  walk(root, function (node) { if (!found && typeof node.className === 'string' && node.className.split(/\s+/).includes(cls)) found = node; });
  return found;
}
function allByClass(root, cls) {
  const found = [];
  walk(root, function (node) { if (typeof node.className === 'string' && node.className.split(/\s+/).includes(cls)) found.push(node); });
  return found;
}
function byTag(root, tag) {
  const found = []; tag = tag.toUpperCase();
  walk(root, function (node) { if (node.tagName === tag) found.push(node); });
  return found;
}
module.exports = { FakeNode, FakeText, FakeDocument, walk, byClass, allByClass, byTag };
