'use strict';
// Small deterministic host clock/timer environment for the runtime tests. It is
// deliberately not a browser: only the native Date and timer APIs are modelled.
function createFakeEnv(start) {
  const NativeDate = Date;
  let now = start === undefined ? 1700000000000 : start;
  let nextId = 1;
  const timers = new Map();
  const history = new Map();
  const clockState = { get now() { return now; } };
  class FakeDate extends NativeDate {
    constructor(...args) { if (args.length === 0) super(clockState.now); else super(...args); }
    static now() { return clockState.now; }
  }
  function schedule(repeat, fn, delay) {
    if (typeof fn !== 'function') throw new TypeError('timer callback must be a function');
    const id = nextId++;
    const args = Array.prototype.slice.call(arguments, 3);
    const raw = Number(delay);
    const wait = isFinite(raw) && raw > 0 ? raw : 0;
    const rec = { id: id, fn: fn, args: args, at: now + wait, repeat: repeat ? Math.max(1, wait) : 0 };
    timers.set(id, rec); history.set(id, rec); return id;
  }
  function clear(id) { timers.delete(id); }
  const env = {
    Date: FakeDate,
    setTimeout: function (fn, delay) { return schedule(false, fn, delay, ...Array.prototype.slice.call(arguments, 2)); },
    clearTimeout: clear,
    setInterval: function (fn, delay) { return schedule(true, fn, delay, ...Array.prototype.slice.call(arguments, 2)); },
    clearInterval: clear,
    console: console
  };
  function advance(ms) {
    if (!(ms >= 0) || !isFinite(ms)) throw new RangeError('advance needs finite non-negative ms');
    const target = now + ms; let guard = 0;
    while (true) {
      let next = null;
      for (const rec of timers.values()) if (rec.at <= target && (!next || rec.at < next.at || (rec.at === next.at && rec.id < next.id))) next = rec;
      if (!next) break;
      if (++guard > 200000) throw new Error('runaway timers');
      now = next.at;
      if (next.repeat) { next.at += next.repeat; } else timers.delete(next.id);
      next.fn.apply(env, next.args);
      if (next.repeat && !timers.has(next.id)) continue;
      if (!isFinite(now) || now > target + 1) throw new Error('clock escaped target');
    }
    now = target;
  }
  return { env, advance, history, clockState, get now() { return now; }, set now(v) { now = v; }, setNow(v) { now = v; }, pending() { return Array.from(timers.values()); } };
}
module.exports = { createFakeEnv };
