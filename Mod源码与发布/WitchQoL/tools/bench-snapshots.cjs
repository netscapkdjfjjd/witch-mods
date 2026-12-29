'use strict';
// Temp-fixture benchmark for the native-save snapshot hot path. Never touches
// real saves or the game directory: everything is created under diagnostics/.
// Usage: node tools/bench-snapshots.cjs [path-to-core.js] [label]
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const corePath = path.resolve(process.argv[2] || path.join(root, 'src', 'core.js'));
const label = process.argv[3] || path.basename(corePath);
const Core = require(corePath);

const BACKUPS = 24;
const SAVES = 12;
const REPEAT_LIST = 20;
const SIZE_LIFE = 190 * 1024;
const SIZE_DATA = 260 * 1024; // ~450 KB per snapshot

function ms(start) { return Number(process.hrtime.bigint() - start) / 1e6; }
function round(n, p = 2) { const f = Math.pow(10, p); return Math.round(n * f) / f; }
function stats(values) {
  const s = values.slice().sort((a, b) => a - b);
  const sum = s.reduce((a, b) => a + b, 0);
  return {
    avg: round(sum / s.length), min: round(s[0]), p50: round(s[Math.floor(s.length / 2)]),
    p95: round(s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]), max: round(s[s.length - 1])
  };
}

const fixture = fs.mkdtempSync(path.join(root, 'diagnostics', 'bench-snapshots-'));
const savedata = path.join(fixture, 'savedata');
fs.mkdirSync(savedata, { recursive: true });
let clock = Date.UTC(2026, 11, 28, 0, 0, 0);
const opts = { gameRoot: fixture, now: () => clock, randomBytes: () => crypto.randomBytes(2) };
function writeSave(version) {
  const life = Buffer.alloc(SIZE_LIFE, version & 0xff);
  const data = Buffer.alloc(SIZE_DATA, ((version * 7) + 3) & 0xff);
  life.writeUInt32BE(version, 0);
  data.writeUInt32BE(version, 0);
  fs.writeFileSync(path.join(savedata, 'life.gcdata'), life);
  fs.writeFileSync(path.join(savedata, 'gamedata1.gcdata'), data);
}

try {
  // Build 24 immutable auto snapshots (~450 KB each) in the temp fixture.
  for (let i = 0; i < BACKUPS; i++) {
    clock += 1000;
    writeSave(i + 1);
    Core.createSnapshot('auto', 'fixture ' + i, opts, { autoKeep: BACKUPS, dedupe: false });
  }
  // Age the fixture backups (mtime 60 s in the past) so the result reflects a
  // normal play session where historical backups are already mature. A backup
  // created during the hot loop stays "fresh" and is fully re-hashed, as in game.
  const past = new Date(Date.now() - 60000);
  for (const name of fs.readdirSync(opts.gameRoot + '/witchqol/backups')) {
    const dir = path.join(fixture, 'witchqol', 'backups', name);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isFile()) fs.utimesSync(p, past, past);
    }
  }
  if (typeof Core.clearInspectCache === 'function') Core.clearInspectCache();
  clock += 1000;

  // Cold start: first full listing of all backups (first-run integrity check).
  const coldStart = process.hrtime.bigint();
  const coldList = Core.listBackups(opts);
  const coldMs = ms(coldStart);
  if (coldList.length !== BACKUPS) throw new Error('fixture list mismatch: ' + coldList.length);
  const statsAfterCold = typeof Core.getCacheStats === 'function' ? Core.getCacheStats() : null;

  // Warm refresh: repeated listBackups (what refreshBackups does after capture).
  const warmSamples = [];
  for (let i = 0; i < REPEAT_LIST; i++) {
    const t = process.hrtime.bigint();
    Core.listBackups(opts);
    warmSamples.push(ms(t));
  }
  const statsAfterWarm = typeof Core.getCacheStats === 'function' ? Core.getCacheStats() : null;

  // Hot path of one native save: dedupe+create+prune, then runtime refresh.
  const hotSamples = [];
  const dedupeSamples = [];
  const createSamples = [];
  const pruneListSamples = [];
  const refreshSamples = [];
  let version = BACKUPS + 1;
  for (let i = 0; i < SAVES; i++) {
    clock += 1000;
    writeSave(version++);
    // dedupe's internal listBackups is equivalent to one listBackups call.
    let t = process.hrtime.bigint();
    Core.listBackups(opts);
    dedupeSamples.push(ms(t));

    t = process.hrtime.bigint();
    const created = Core.createSnapshot('auto', 'native-progress save ' + i, opts, {
      autoKeep: BACKUPS, dedupe: true, meta: { api: 'saveGlobalData' }
    });
    createSamples.push(ms(t));
    if (!created || !created.ok) throw new Error('snapshot creation failed');

    // pruneAuto already listed backups internally; runtime refreshBackups does this:
    t = process.hrtime.bigint();
    Core.listBackups(opts);
    pruneListSamples.push(ms(t));

    t = process.hrtime.bigint();
    Core.listBackups(opts);
    refreshSamples.push(ms(t));

    // Runtime-equivalent hot path of captureNative + refreshBackups:
    // createSnapshot('auto', dedupe) already includes its internal listBackups
    // calls (dedupe + pruneAuto); the runtime then calls refreshBackups once.
    hotSamples.push(createSamples[i] + refreshSamples[i]);
  }
  const statsAfterHot = typeof Core.getCacheStats === 'function' ? Core.getCacheStats() : null;

  const result = {
    label, core: corePath,
    coreSha256: crypto.createHash('sha256').update(fs.readFileSync(corePath)).digest('hex').slice(0, 16),
    fixture: { backups: BACKUPS, saveBytes: SIZE_LIFE + SIZE_DATA, saves: SAVES, repeatList: REPEAT_LIST },
    coldListMs: round(coldMs),
    warmListMs: stats(warmSamples),
    dedupeListMs: stats(dedupeSamples),
    createSnapshotMs: stats(createSamples),
    postPruneListMs: stats(pruneListSamples),
    refreshListMs: stats(refreshSamples),
    hotPathMs: stats(hotSamples),
    cache: {
      afterCold: statsAfterCold, afterWarm: statsAfterWarm, afterHot: statsAfterHot,
      warmDelta: statsAfterCold && statsAfterWarm ? {
        hits: statsAfterWarm.hits - statsAfterCold.hits, misses: statsAfterWarm.misses - statsAfterCold.misses,
        hashedFiles: statsAfterWarm.hashedFiles - statsAfterCold.hashedFiles,
        hashedBytes: statsAfterWarm.hashedBytes - statsAfterCold.hashedBytes
      } : null,
      hotDelta: statsAfterWarm && statsAfterHot ? {
        hits: statsAfterHot.hits - statsAfterWarm.hits, misses: statsAfterHot.misses - statsAfterWarm.misses,
        hashedFiles: statsAfterHot.hashedFiles - statsAfterWarm.hashedFiles,
        hashedBytes: statsAfterHot.hashedBytes - statsAfterWarm.hashedBytes
      } : null
    }
  };
  const outFile = path.join(root, 'diagnostics', 'bench-' + label + '.json');
  fs.writeFileSync(outFile, JSON.stringify(result, null, 2) + '\n', 'utf8');
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
} finally {
  try { fs.rmSync(fixture, { recursive: true, force: true }); } catch (_) {}
}
