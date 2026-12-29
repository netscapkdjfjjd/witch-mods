'use strict';
// Minimal DOM for exercising ui.js in Node. This is not a browser or a renderer.
class FakeElement {
  constructor(tag, doc) { this.tagName = String(tag).toUpperCase(); this.doc = doc; this.parentNode = null; this.children = []; this.attributes = Object.create(null); this.listeners = Object.create(null); this.style = {}; this.className = ''; this.id = ''; this.title = ''; this.type = ''; this.disabled = false; this._text = ''; }
  get textContent() { return this.children.length ? this.children.map(c => c.textContent).join('') : this._text; }
  set textContent(value) { for (const child of this.children) child.parentNode = null; this.children = []; this._text = value === undefined || value === null ? '' : String(value); }
  appendChild(child) { if (!child || !child.tagName) throw new TypeError('appendChild expects an element'); if (child.parentNode) child.parentNode.removeChild(child); this._text = ''; this.children.push(child); child.parentNode = this; return child; }
  removeChild(child) { const i = this.children.indexOf(child); if (i === -1) throw new Error('node is not a child'); this.children.splice(i, 1); child.parentNode = null; return child; }
  setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'id') this.id = String(value); }
  removeAttribute(name) { delete this.attributes[name]; }
  getAttribute(name) { return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null; }
  addEventListener(type, fn, capture) { (this.listeners[type] || (this.listeners[type] = [])).push({ fn, capture: !!capture }); }
  removeEventListener(type, fn, capture) { const a = this.listeners[type]; if (!a) return; this.listeners[type] = a.filter(x => x.fn !== fn || x.capture !== !!capture); }
  dispatchEvent(ev) { ev.target = ev.target || this; let stopped = false; ev.stopPropagation = () => { stopped = true; ev.propagationStopped = true; }; ev.preventDefault = () => { ev.defaultPrevented = true; }; const path = []; for (let n = this; n; n = n.parentNode) path.push(n); const doc = this.doc; if (doc && !path.includes(doc)) path.push(doc); for (const n of path.slice().reverse()) { ev.currentTarget = n; ev.eventPhase = 1; for (const l of (n.listeners && n.listeners[ev.type] || []).slice()) { if (l.capture) l.fn(ev); } } for (const n of path) { ev.currentTarget = n; ev.eventPhase = 2; for (const l of (n.listeners && n.listeners[ev.type] || []).slice()) { if (!l.capture && !stopped) l.fn(ev); } if (stopped) break; } return !ev.defaultPrevented; }
  click() { const ev = { type: 'click' }; this.dispatchEvent(ev); return ev; }
}
class FakeDocument extends FakeElement {
  constructor() { super('#document', null); this.doc = this; this.readyState = 'complete'; this.documentElement = new FakeElement('html', this); this.head = new FakeElement('head', this); this.body = new FakeElement('body', this); this.documentElement.appendChild(this.head); this.documentElement.appendChild(this.body); this.appendChild(this.documentElement); }
  createElement(tag) { return new FakeElement(tag, this); }
  all(predicate) { const out = [], stack = [this.documentElement]; while (stack.length) { const n = stack.shift(); if (predicate(n)) out.push(n); for (const c of n.children) stack.push(c); } return out; }
  byClass(...classes) { return this.all(n => classes.every(c => (' ' + n.className + ' ').includes(' ' + c + ' '))); }
  byTag(tag) { return this.all(n => n.tagName === tag.toUpperCase()); }
  key(key, code) { const ev = { type: 'keydown', key, keyCode: code || 0 }; this.dispatchEvent(ev); return ev; }
}
module.exports = { FakeDocument, FakeElement };
