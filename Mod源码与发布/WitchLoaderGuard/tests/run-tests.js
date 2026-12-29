/*
 * Isolated verification for witch-loader-guard-v3.
 *
 * Safety:
 *  - Opens the real game script.js and real AllAssets only for reading/copying.
 *  - Installs only into copies under tests/.work/.
 *  - Never launches the game or modifies the installed game files.
 *  - The only real third-party mod source executed is a copy of AllAssets,
 *    inside a Node vm context.
 */
'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const rootDir = path.resolve(__dirname, '..');
const guard = require(path.join(rootDir, 'src', 'loader-guard.js'));
const installerPath = path.join(rootDir, 'install.ps1');
const realGameDir = process.env.WITCH_GUARD_REAL_GAME_DIR || 'D:\\steam\\steamapps\\common\\魔女黏糊笔记';
const realRootPath = path.join(realGameDir, 'script.js');
const realAllAssetsPath = process.env.WITCH_GUARD_REAL_ALLASSETS ||
  'D:\\steam\\steamapps\\workshop\\content\\3265880\\3394892706\\script.js';
const decodedReferencePath = process.env.WITCH_GUARD_DECODED_REFERENCE ||
  'D:\\360\\witch-click\\lab\\mod-framework-decoded.js';

const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '');
const workRoot = path.join(__dirname, '.work', `run-${stamp}-${process.pid}`);
const resultsDir = path.join(__dirname, 'results');
const logLines = [];
let passed = 0;
const failures = [];
const tests = [];

function log(message) {
  const line = message === undefined ? '' : String(message);
  logLines.push(line);
  process.stdout.write(line + '\n');
}

function test(name, fn) {
  tests.push({ name, fn });
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function latin1(bytes) {
  return bytes.toString('latin1');
}

function writeFixture(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

function writeLogFile() {
  fs.mkdirSync(resultsDir, { recursive: true });
  fs.writeFileSync(path.join(resultsDir, 'latest.log'), logLines.join('\n') + '\n', 'utf8');
}

function runPowerShell(args) {
  const outcome = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', installerPath, ...args],
    { encoding: 'utf8', timeout: 120000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }
  );
  return {
    status: outcome.status,
    stdout: outcome.stdout || '',
    stderr: outcome.stderr || '',
    error: outcome.error
  };
}

function runInstaller(args, expectedStatus = 0) {
  log('$ powershell.exe -NoProfile -ExecutionPolicy Bypass -File install.ps1 ' + args.join(' '));
  const outcome = runPowerShell(args);
  if (outcome.stdout.trim()) log(outcome.stdout.trim());
  if (outcome.stderr.trim()) log('[stderr] ' + outcome.stderr.trim());
  if (outcome.error) throw outcome.error;
  assert.equal(outcome.status, expectedStatus, `installer exit status; stdout=${outcome.stdout}; stderr=${outcome.stderr}`);
  return outcome;
}

function receiptFiles(backupDir) {
  if (!fs.existsSync(backupDir)) return [];
  return fs.readdirSync(backupDir).filter((name) => /^state-[0-9a-f]{16}\.json$/.test(name)).sort();
}

function backupFiles(backupDir) {
  if (!fs.existsSync(backupDir)) return [];
  return fs.readdirSync(backupDir).filter((name) => name.endsWith('.bak')).sort();
}

function readReceipt(backupDir) {
  const names = receiptFiles(backupDir);
  assert.equal(names.length, 1, 'exactly one state receipt expected');
  return JSON.parse(fs.readFileSync(path.join(backupDir, names[0]), 'utf8'));
}

function saveLogAndMaybeCleanup() {
  log('');
  log(`SUMMARY: passed=${passed}, failed=${failures.length}, total=${tests.length}`);
  if (failures.length > 0) log(`WORKDIR_KEPT_FOR_DEBUG=${workRoot}`);
  else if (!process.env.WITCH_GUARD_KEEP_WORK) log(`Temporary work directory cleaned: ${workRoot}`);
  else log(`WORKDIR_KEPT_BY_REQUEST=${workRoot}`);
  writeLogFile();
  if (failures.length === 0 && !process.env.WITCH_GUARD_KEEP_WORK) {
    fs.rmSync(workRoot, { recursive: true, force: true });
  }
}

fs.mkdirSync(workRoot, { recursive: true });
log('魔女黏糊笔记 · witch-loader-guard-v3 隔离验证');
log(`time(UTC)=${new Date().toISOString()} node=${process.version}`);
log(`installer=${installerPath}`);
log(`work=${workRoot}`);
log('');

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test('真实输入只读检查：根脚本、参考 loader、AllAssets', () => {
  for (const [label, file] of [['script.js', realRootPath], ['参考 loader', decodedReferencePath], ['AllAssets', realAllAssetsPath]]) {
    assert.ok(fs.statSync(file).isFile(), `${label} exists: ${file}`);
  }
  const rootBytes = fs.readFileSync(realRootPath);
  const rootBefore = sha256(rootBytes);
  const classification = guard.classifyEncodedRoot(latin1(rootBytes));
  assert.equal(classification.status, 'original-vulnerable');
  assert.equal(classification.markers.startCount, 1);
  assert.equal(classification.markers.endCount, 1);
  assert.equal(classification.execLoopOriginalCount, 2);
  assert.equal(classification.execLoopGuardedCount, 0);
  assert.equal(classification.indexRefOriginalInTail, 5);
  assert.equal(classification.indexRefGuardedInTail, 0);

  const allAssetsSource = fs.readFileSync(realAllAssetsPath, 'utf8');
  assert.ok(allAssetsSource.includes('for(var i in fileLS)'));
  assert.ok(allAssetsSource.includes('var fileLS=getAllFilesWithWorkshop('));
  assert.ok(allAssetsSource.includes('var Apply=function'));
  assert.ok(allAssetsSource.includes('if(!this.JSON_print_0)'));
  assert.ok(allAssetsSource.includes('var print_cnt=true'));

  log(`root: ${rootBytes.length} bytes, sha256=${rootBefore}`);
  log(`start marker at char ${classification.markers.startAt}, end marker at char ${classification.markers.endAt}`);
  log(`root classification=${classification.status}: loopOriginal=${classification.execLoopOriginalCount}, loopGuarded=${classification.execLoopGuardedCount}, refOriginalTail=${classification.indexRefOriginalInTail}`);
  log(`AllAssets: ${fs.statSync(realAllAssetsPath).size} bytes, sha256=${sha256(fs.readFileSync(realAllAssetsPath))}`);
});

test('参考源码变换：只重命名执行循环游标与 5 处 [i]，可逆且不碰别的代码', () => {
  const reference = fs.readFileSync(decodedReferencePath, 'utf8').replace(/\r/g, '');
  assert.equal(guard.countOccurrences(reference, guard.EXEC_LOOP_ORIGINAL), 2);
  assert.equal(guard.countOccurrences(reference, guard.EXEC_LOOP_GUARDED), 0);
  const guarded = guard.guardDecodedLoader(reference);
  assert.equal(guarded.changed, true);

  const at = reference.lastIndexOf(guard.EXEC_LOOP_ORIGINAL);
  const expectedTail = reference.slice(at)
    .replace(guard.EXEC_LOOP_ORIGINAL, () => guard.EXEC_LOOP_GUARDED)
    .split(guard.INDEX_REF_ORIGINAL).join(guard.INDEX_REF_GUARDED);
  assert.equal(guarded.source, reference.slice(0, at) + expectedTail);
  assert.ok(guarded.source.slice(0, at) === reference.slice(0, at), 'prefix before execution loop untouched (parse loop still uses var i)');
  assert.equal(guard.countOccurrences(guarded.source, guard.EXEC_LOOP_ORIGINAL), 1);
  assert.equal(guard.countOccurrences(guarded.source, guard.EXEC_LOOP_GUARDED), 1);
  assert.equal(guard.countOccurrences(guarded.source.slice(guarded.source.indexOf(guard.EXEC_LOOP_GUARDED)), guard.INDEX_REF_ORIGINAL), 0);
  assert.equal(guard.countOccurrences(guarded.source.slice(guarded.source.indexOf(guard.EXEC_LOOP_GUARDED)), guard.INDEX_REF_GUARDED), 5);
  assert.throws(() => guard.guardDecodedLoader(guarded.source), /already-guarded/);

  const reversed = guard.unguardDecodedLoader(guarded.source);
  assert.equal(reversed.source, reference);
  assert.throws(() => guard.unguardDecodedLoader(reference), /guarded execution-loop header/);

  const encoded = guard.encodedTokens();
  assert.equal(encoded.execLoopOriginal, 'for(var%20i%3D0%3Bi%3CmodList.length%3Bi%2B%2B)%7B');
  assert.equal(
    encoded.execLoopGuarded,
    'for(var%20__witchLoaderIndex_9f3c__%3D0%3B__witchLoaderIndex_9f3c__%3CmodList.length%3B__witchLoaderIndex_9f3c__%2B%2B)%7B'
  );
  assert.equal(encoded.indexRefOriginal, '%5Bi%5D');
  assert.equal(encoded.indexRefGuarded, '%5B__witchLoaderIndex_9f3c__%5D');
  log(`decoded loader: ${reference.length} chars`);
  log(`renamed: 1 execution-loop header + 5 [i] references; parse-loop header and all other bytes untouched; round-trip exact`);
});

test('安装器生命周期：真实根脚本副本的 DryRun/安装/幂等/校验/卸载/升级/异常', () => {
  const base = path.join(workRoot, 'installer');
  const gameDir = path.join(base, 'game');
  const backupDir = path.join(base, 'backups');
  const scriptPath = path.join(gameDir, 'script.js');
  fs.mkdirSync(gameDir, { recursive: true });
  const original = fs.readFileSync(realRootPath);
  fs.writeFileSync(scriptPath, original);
  const originalHash = sha256(original);
  const originalLatin = latin1(original);
  const tokens = guard.encodedTokens();
  const expectedPatched = Buffer.from(guard.guardEncodedLatin(originalLatin).text, 'latin1');
  const expectedPatchedHash = sha256(expectedPatched);
  const baseArgs = ['-GameDir', gameDir, '-BackupDir', backupDir];

  log(`fixture script copy: ${scriptPath}`);
  log(`source sha256=${originalHash}; expected patched bytes=${expectedPatched.length} (delta=+${expectedPatched.length - original.length})`);

  // Read-only check.
  let result = runInstaller([...baseArgs, '-Check']);
  assert.ok(result.stdout.includes('loader status: original-vulnerable'));
  assert.ok(fs.readFileSync(scriptPath).equals(original));
  assert.equal(fs.existsSync(backupDir), false);

  // DryRun computes the patched state without creating backups or touching the copy.
  result = runInstaller([...baseArgs, '-DryRun']);
  assert.ok(result.stdout.includes('DRY-RUN'));
  assert.ok(result.stdout.includes(expectedPatchedHash));
  assert.ok(fs.readFileSync(scriptPath).equals(original));
  assert.equal(fs.existsSync(backupDir), false);

  // Install.
  result = runInstaller(baseArgs);
  assert.ok(result.stdout.includes('已安装 v3 索引隔离补丁'));
  const firstPatched = fs.readFileSync(scriptPath);
  const classification = guard.classifyEncodedRoot(latin1(firstPatched));
  assert.equal(classification.status, 'patched');
  assert.equal(classification.execLoopOriginalCount, 1);
  assert.equal(classification.execLoopGuardedCount, 1);
  assert.equal(classification.indexRefOriginalInTail, 0);
  assert.equal(classification.indexRefGuardedInTail, 5);
  assert.ok(firstPatched.equals(expectedPatched), 'installer output must equal guardEncodedLatin expected bytes');
  assert.equal(sha256(firstPatched), expectedPatchedHash);
  assert.equal(firstPatched.length - original.length, 192);
  // Only the execution-loop region may differ; prefix/suffix outside the loader stay byte-identical.
  const startAt = classification.markers.startAt;
  const endAt = classification.markers.endAt;
  assert.ok(original.subarray(0, startAt).equals(firstPatched.subarray(0, startAt)), 'bytes before loader start marker untouched');
  const delta = firstPatched.length - original.length;
  assert.ok(original.subarray(endAt).equals(firstPatched.subarray(endAt + delta)), 'bytes after loader end marker untouched');

  let backups = backupFiles(backupDir);
  assert.equal(backups.length, 1);
  let receipt = readReceipt(backupDir);
  const backupPath = path.join(backupDir, receipt.backupFile);
  assert.ok(fs.readFileSync(backupPath).equals(original));
  assert.equal(receipt.schema, 1);
  assert.equal(receipt.patchId, 'witch-loader-guard-v3');
  assert.equal(receipt.scriptPath, scriptPath);
  assert.equal(receipt.originalSha256, originalHash);
  assert.equal(receipt.patchedSha256, expectedPatchedHash);
  assert.equal(receipt.originalLength, original.length);
  assert.equal(receipt.patchedLength, expectedPatched.length);
  assert.equal(receipt.restoredAtUtc, null);
  assert.ok(!Number.isNaN(Date.parse(receipt.installedAtUtc)));
  log(`patched bytes=${firstPatched.length}; delta=+${firstPatched.length - original.length}; exactly equals guardEncodedLatin output`);
  log('backup verified byte-for-byte; receipt restoredAtUtc=null');

  // Idempotent reinstall.
  const rawReceiptAfterFirst = fs.readFileSync(path.join(backupDir, receiptFiles(backupDir)[0]), 'utf8');
  result = runInstaller(baseArgs);
  assert.ok(result.stdout.includes('幂等'));
  assert.equal(sha256(fs.readFileSync(scriptPath)), expectedPatchedHash);
  assert.deepEqual(backupFiles(backupDir), backups);
  assert.equal(fs.readFileSync(path.join(backupDir, receiptFiles(backupDir)[0]), 'utf8'), rawReceiptAfterFirst);
  result = runInstaller([...baseArgs, '-Check']);
  assert.ok(result.stdout.includes('loader status: patched'));
  assert.ok(result.stdout.includes('backupExists=True, backupValid=True'));

  // Uninstall from the verified backup.
  result = runInstaller([...baseArgs, '-Uninstall']);
  assert.ok(result.stdout.includes('逐字节还原'));
  assert.ok(fs.readFileSync(scriptPath).equals(original));
  assert.equal(sha256(fs.readFileSync(scriptPath)), originalHash);
  assert.deepEqual(backupFiles(backupDir), backups, 'uninstall keeps backups');
  receipt = readReceipt(backupDir);
  assert.ok(receipt.restoredAtUtc && !Number.isNaN(Date.parse(receipt.restoredAtUtc)));
  log('uninstall restored exact original hash; backup and receipt retained');

  // Uninstall is idempotent on an unpatched script.
  result = runInstaller([...baseArgs, '-Uninstall']);
  assert.ok(result.stdout.includes('无需卸载'));
  assert.ok(fs.readFileSync(scriptPath).equals(original));

  // Reinstall cycle creates a new backup and works again.
  runInstaller(baseArgs);
  assert.equal(sha256(fs.readFileSync(scriptPath)), expectedPatchedHash);
  assert.equal(backupFiles(backupDir).length, 2);
  log('second install cycle succeeded; backup count=2');

  // Simulate a game update overwriting script.js with a new unpatched loader.
  const updatedUpstream = Buffer.concat([
    original,
    Buffer.from('\n/* simulated upstream update append; NOT written to real game */\n', 'latin1')
  ]);
  fs.writeFileSync(scriptPath, updatedUpstream);
  result = runInstaller([...baseArgs, '-Uninstall']);
  assert.ok(result.stdout.includes('已是原始未修复布局'));
  assert.ok(fs.readFileSync(scriptPath).equals(updatedUpstream), 'old receipt must not roll back an updated unpatched file');

  // Install over the simulated update.
  runInstaller(baseArgs);
  const updatedPatched = fs.readFileSync(scriptPath);
  assert.equal(guard.classifyEncodedRoot(latin1(updatedPatched)).status, 'patched');
  assert.equal(backupFiles(backupDir).length, 3);
  receipt = readReceipt(backupDir);
  assert.equal(receipt.originalSha256, sha256(updatedUpstream));
  assert.equal(receipt.patchedSha256, sha256(updatedPatched));
  log('simulated updated upstream: old receipt ignored safely; new backup captures updated file and install succeeds');

  // Missing backup: exact guarded-token reversal must still restore the updated upstream bytes.
  fs.unlinkSync(path.join(backupDir, receipt.backupFile));
  result = runInstaller([...baseArgs, '-Uninstall']);
  assert.ok(result.stdout.includes('备份文件缺失'));
  assert.ok(result.stdout.includes('精确反向替换'));
  assert.ok(result.stdout.includes('v3 索引标记'));
  assert.ok(fs.readFileSync(scriptPath).equals(updatedUpstream));
  log('missing-backup fallback restored exact updated-upstream bytes');

  // Reinstall, then mutate the patched script as a later local updater might.
  const backupsBeforeReinstall = backupFiles(backupDir).length;
  runInstaller(baseArgs);
  assert.equal(backupFiles(backupDir).length, backupsBeforeReinstall + 1);
  const localSuffix = Buffer.from('\n/* simulated local edit after patch */\n', 'latin1');
  fs.appendFileSync(scriptPath, localSuffix);
  result = runInstaller([...baseArgs, '-Uninstall']);
  assert.ok(result.stdout.includes('精确反向替换'));
  const expectedSurgical = Buffer.concat([updatedUpstream, localSuffix]);
  assert.ok(fs.readFileSync(scriptPath).equals(expectedSurgical), 'mismatched hash must not overwrite newer bytes with old backup');
  assert.equal(guard.classifyEncodedRoot(latin1(fs.readFileSync(scriptPath))).status, 'original-vulnerable');
  log('hash-mismatch fallback reversed only the v3 index markers and preserved later local suffix');

  // Unknown layouts: refuse install/check/uninstall without touching bytes, backups, or receipt.
  const brokenLatin = originalLatin.replace(
    tokens.execLoopOriginal,
    'for(var%20i%3D1%3Bi%3CmodList.length%3Bi%2B%2B)%7B'
  );
  assert.notEqual(brokenLatin, originalLatin);
  const broken = Buffer.from(brokenLatin, 'latin1');
  fs.writeFileSync(scriptPath, broken);
  assert.equal(guard.classifyEncodedRoot(latin1(broken)).status, 'unknown');
  const backupsBeforeUnknown = backupFiles(backupDir);
  const receiptsBeforeUnknown = receiptFiles(backupDir);
  const receiptRawBeforeUnknown = fs.readFileSync(path.join(backupDir, receiptsBeforeUnknown[0]), 'utf8');
  result = runInstaller(baseArgs, 2);
  assert.ok(result.stdout.includes('拒绝安装'));
  assert.ok(fs.readFileSync(scriptPath).equals(broken));
  result = runInstaller([...baseArgs, '-Check'], 2);
  assert.ok(result.stdout.includes('loader status: unknown'));
  result = runInstaller([...baseArgs, '-Uninstall'], 2);
  assert.ok(result.stdout.includes('拒绝卸载'));
  assert.ok(fs.readFileSync(scriptPath).equals(broken));
  assert.deepEqual(backupFiles(backupDir), backupsBeforeUnknown);
  assert.deepEqual(receiptFiles(backupDir), receiptsBeforeUnknown);
  assert.equal(fs.readFileSync(path.join(backupDir, receiptsBeforeUnknown[0]), 'utf8'), receiptRawBeforeUnknown);
  log('unknown loader layout: install/check/uninstall returned 2 and left all files byte-identical');
  log('INSTALLER_LIFECYCLE_OK');
});

test('真实 loader + 真实 AllAssets：原版跳过后续 mod，v3 全部执行且跨 mod 全局共享不变', () => {
  const reference = fs.readFileSync(decodedReferencePath, 'utf8').replace(/\r/g, '');
  const guardedLoader = guard.guardDecodedLoader(reference).source;
  const realAllAssetsSource = fs.readFileSync(realAllAssetsPath);

  // Fixture workshop for AllAssets's getAllFilesWithWorkshop('AllAssetsBy_print_0').
  // Loader cwd is <workRoot>/<mode>/game, so ../../workshop points at workRoot/workshop.
  const workshopRoot = path.join(workRoot, 'workshop', 'content', '3265880');
  const itemDir = path.join(workshopRoot, '9000000001');
  fs.mkdirSync(itemDir, { recursive: true });
  writeFixture(path.join(itemDir, 'AllFilesIsInFlag_AllAssetsBy_print_0'), '');
  for (let n = 1; n <= 30; n++) {
    writeFixture(path.join(itemDir, 'image', `fixture_${String(n).padStart(2, '0')}.png`), Buffer.from([0x89, 0x50, 0x4e, 0x47, n]));
  }
  for (let n = 1; n <= 4; n++) {
    writeFixture(path.join(itemDir, 'json', `fixture_${n}.json`), JSON.stringify({ fixture: n, ok: true }));
  }
  assert.equal(1 + 30 + 4, 35);
  log('fixture workshop asset files: 35 (flag=1, image=30, json=4)');

  const names = [
    'Prelude',
    'AllAssets',
    'AfterCardInheritProbe',
    'AfterSurrenderProbe',
    'AfterStartingLoadoutProbe',
    'ExplicitCursorPolluter',
    'LastProbe'
  ];
  const scripts = {
    Prelude: [
      'window.__events.push("Prelude");',
      'var sharedFromPrelude = "shared-prelude";'
    ].join('\n'),
    AllAssets: realAllAssetsSource.toString('utf8'),
    AfterCardInheritProbe: [
      'window.__events.push("AfterCardInheritProbe");',
      'window.__probe.card = {',
      '  JSONprintType: typeof JSON_print_0,',
      '  ApplyType: typeof Apply,',
      '  stackType: typeof stack,',
      '  printCntType: typeof print_cnt,',
      '  jsonKeys: (typeof JSON_print_0 === "object" && JSON_print_0) ? Object.keys(JSON_print_0).length : -1,',
      '  sharedFromPrelude: (typeof sharedFromPrelude === "undefined") ? null : sharedFromPrelude',
      '};'
    ].join('\n'),
    AfterSurrenderProbe: [
      'window.__events.push("AfterSurrenderProbe");',
      'var exportedByAfter = "after-export";'
    ].join('\n'),
    AfterStartingLoadoutProbe: [
      'window.__events.push("AfterStartingLoadoutProbe");',
      'window.__probe.after = {',
      '  exportedByAfter: (typeof exportedByAfter === "undefined") ? null : exportedByAfter,',
      '  sharedFromPrelude: (typeof sharedFromPrelude === "undefined") ? null : sharedFromPrelude',
      '};'
    ].join('\n'),
    ExplicitCursorPolluter: [
      'window.__events.push("ExplicitCursorPolluter");',
      'var i = "explicit-polluted";',
      'for (var i = 0; i < 2; i++) {}',
      'for (var i in {a: 1, b: 2, c: 3}) {}'
    ].join('\n'),
    LastProbe: [
      'window.__events.push("LastProbe");',
      'window.__probe.last = {',
      '  exportedByAfter: (typeof exportedByAfter === "undefined") ? null : exportedByAfter,',
      '  JSONprintType: typeof JSON_print_0,',
      '  ApplyType: typeof Apply',
      '};'
    ].join('\n')
  };

  function makeFixture(modeName) {
    const gameDir = path.join(workRoot, modeName, 'game');
    fs.mkdirSync(gameDir, { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'mod.txt'), names.map((name) => `${name}:on`).join('\n'));
    for (const name of names) {
      writeFixture(path.join(gameDir, 'mod', name, 'script.js'), scripts[name]);
    }
    return gameDir;
  }

  const debugExpression = [
    'this.__loaderDebug = {',
    '  cursorType: typeof __witchLoaderIndex_9f3c__,',
    '  cursorValue: (typeof __witchLoaderIndex_9f3c__ === "undefined") ? null : __witchLoaderIndex_9f3c__,',
    '  globalIType: typeof i,',
    '  globalIValue: (typeof i === "undefined") ? null : i,',
    '  JSONprintType: typeof JSON_print_0,',
    '  ApplyType: typeof Apply,',
    '  stackType: typeof stack,',
    '  printCntType: typeof print_cnt,',
    '  sharedFromPrelude: (typeof sharedFromPrelude === "undefined") ? null : sharedFromPrelude,',
    '  exportedByAfter: (typeof exportedByAfter === "undefined") ? null : exportedByAfter',
    '};'
  ].join('\n');

  const originalRun = runLoaderAtRealTopLevel(reference, makeFixture('real-original'), debugExpression);
  assert.deepEqual(originalRun.events, ['Prelude']);
  assert.equal(originalRun.alerts.length, 0);
  assert.equal(typeof originalRun.sandbox.SteamSDK.safeTest, 'function', 'AllAssets executed in original');
  assert.equal(typeof originalRun.sandbox.Loader.prototype.onLoaded, 'function', 'AllAssets patched Loader.prototype in original');
  assert.equal(originalRun.debug.JSONprintType, 'object', 'AllAssets exported JSON_print_0 in original');
  assert.equal(originalRun.debug.ApplyType, 'function');
  assert.equal(originalRun.debug.globalIType, 'number');
  assert.ok(originalRun.debug.globalIValue > names.length, `original loop cursor was derailed: ${originalRun.debug.globalIValue}`);
  assert.equal(originalRun.debug.exportedByAfter, null);
  log(`ORIGINAL real loader: events=${JSON.stringify(originalRun.events)} (following mods skipped), alerts=0`);
  log(`ORIGINAL AllAssets executed: safeTest=${typeof originalRun.sandbox.SteamSDK.safeTest}, onLoaded=${typeof originalRun.sandbox.Loader.prototype.onLoaded}, JSON_print_0=${originalRun.debug.JSONprintType}, Apply=${originalRun.debug.ApplyType}; derailed i=${JSON.stringify(originalRun.debug.globalIValue)}`);

  const guardedRun = runLoaderAtRealTopLevel(guardedLoader, makeFixture('real-guarded'), debugExpression);
  const expectedEvents = names.filter((name) => name !== 'AllAssets');
  assert.deepEqual(guardedRun.events, expectedEvents);
  assert.equal(guardedRun.alerts.length, 0);
  assert.equal(typeof guardedRun.sandbox.SteamSDK.safeTest, 'function', 'AllAssets executed under v3');
  assert.equal(typeof guardedRun.sandbox.Loader.prototype.onLoaded, 'function', 'AllAssets patched Loader.prototype under v3');
  assert.deepEqual(guardedRun.probe.card, {
    JSONprintType: 'object',
    ApplyType: 'function',
    stackType: 'object',
    printCntType: 'boolean',
    jsonKeys: 4,
    sharedFromPrelude: 'shared-prelude'
  });
  assert.deepEqual(guardedRun.probe.after, {
    exportedByAfter: 'after-export',
    sharedFromPrelude: 'shared-prelude'
  });
  assert.equal(guardedRun.probe.last.exportedByAfter, 'after-export');
  assert.equal(guardedRun.probe.last.JSONprintType, 'object');
  assert.equal(guardedRun.probe.last.ApplyType, 'function');
  assert.equal(guardedRun.debug.cursorType, 'number');
  assert.equal(guardedRun.debug.cursorValue, names.length, 'v3 cursor finishes at normal final length');
  assert.equal(guardedRun.debug.JSONprintType, 'object');
  assert.equal(guardedRun.debug.ApplyType, 'function');
  assert.equal(guardedRun.debug.sharedFromPrelude, 'shared-prelude');
  assert.equal(guardedRun.debug.exportedByAfter, 'after-export');
  log(`GUARDED real loader: events=${JSON.stringify(guardedRun.events)}, alerts=0`);
  log(`GUARDED AllAssets executed: safeTest=${typeof guardedRun.sandbox.SteamSDK.safeTest}, onLoaded=${typeof guardedRun.sandbox.Loader.prototype.onLoaded}`);
  log(`GUARDED v3 cursor after loop=${guardedRun.debug.cursorValue} (modcount=${names.length}); global i left by mods=${JSON.stringify(guardedRun.debug.globalIValue)} (harmless)`);
  log(`GUARDED cross-mod globals: JSON_print_0=${guardedRun.debug.JSONprintType} (jsonKeys=${guardedRun.probe.card.jsonKeys}), Apply=${guardedRun.debug.ApplyType}, stack=${guardedRun.debug.stackType}, print_cnt=${guardedRun.debug.printCntType}, sharedFromPrelude=${guardedRun.debug.sharedFromPrelude}, exportedByAfter=${guardedRun.debug.exportedByAfter}`);
  log('REAL_ALLASSETS_CARDINHERIT_DEPENDENCIES_OK');
});

test('通用污染与严格模式：for-in / 显式 var i 不再破坏循环，严格模式语义不变', () => {
  const reference = fs.readFileSync(decodedReferencePath, 'utf8').replace(/\r/g, '');
  const guardedLoader = guard.guardDecodedLoader(reference).source;

  const names = ['A_Pre', 'B_StrictProbe', 'C_ForInPolluter', 'D_AfterPolluter', 'E_Last'];
  const scripts = {
    A_Pre: 'window.__events.push("A_Pre");',
    B_StrictProbe: [
      '"use strict";',
      'window.__events.push("B_StrictProbe");',
      'window.__probe.strict = { thisIsWindow: (this === window), hasLocalVar: (typeof strictMarker === "undefined") };',
      'var strictMarker = "strict-local";'
    ].join('\n'),
    C_ForInPolluter: [
      'window.__events.push("C_ForInPolluter");',
      'var bag = { alpha: 1, beta: 2, gamma: 3, delta: 4, epsilon: 5 };',
      'for (var i in bag) {}'
    ].join('\n'),
    D_AfterPolluter: 'window.__events.push("D_AfterPolluter");',
    E_Last: [
      'window.__events.push("E_Last");',
      'window.__probe.last = { strictMarkerType: typeof strictMarker };'
    ].join('\n')
  };
  function makeFixture(modeName) {
    const gameDir = path.join(workRoot, modeName, 'game');
    fs.mkdirSync(gameDir, { recursive: true });
    fs.writeFileSync(path.join(gameDir, 'mod.txt'), names.map((name) => `${name}:on`).join('\n'));
    for (const name of names) writeFixture(path.join(gameDir, 'mod', name, 'script.js'), scripts[name]);
    return gameDir;
  }
  const debugExpression = [
    'this.__loaderDebug = {',
    '  cursorValue: (typeof __witchLoaderIndex_9f3c__ === "undefined") ? null : __witchLoaderIndex_9f3c__,',
    '  globalIType: typeof i,',
    '  globalIValue: (typeof i === "undefined") ? null : i',
    '};'
  ].join('\n');

  const originalRun = runLoaderAtRealTopLevel(reference, makeFixture('generic-original'), debugExpression);
  assert.deepEqual(originalRun.events, ['A_Pre', 'B_StrictProbe', 'C_ForInPolluter']);
  assert.equal(originalRun.alerts.length, 0);
  assert.equal(originalRun.probe.strict.thisIsWindow, true);
  assert.ok(Number.isNaN(originalRun.debug.globalIValue), 'original cursor derailed to NaN');
  assert.ok(!originalRun.probe.last, 'following mods skipped in original');

  const guardedRun = runLoaderAtRealTopLevel(guardedLoader, makeFixture('generic-guarded'), debugExpression);
  assert.deepEqual(guardedRun.events, names);
  assert.equal(guardedRun.alerts.length, 0);
  assert.equal(guardedRun.probe.strict.thisIsWindow, true);
  assert.equal(guardedRun.debug.cursorValue, names.length);
  assert.equal(guardedRun.probe.last.strictMarkerType, 'undefined', 'strict-mode var does not leak to later mods, same as original');
  log(`ORIGINAL generic: events=${JSON.stringify(originalRun.events)}; global i=${originalRun.debug.globalIValue} (NaN)`);
  log(`GUARDED generic: events=${JSON.stringify(guardedRun.events)}; cursor=${guardedRun.debug.cursorValue}; strict this===window; strict var isolated`);
  log('GENERIC_AND_STRICT_OK');
});

// ---------------------------------------------------------------------------
// VM helpers
// ---------------------------------------------------------------------------

function makeSandbox() {
  const sandbox = {
    console,
    require,
    alerts: [],
    __events: [],
    __probe: {},
    SteamSDK: {},
    Loader: function Loader() {},
    ClientMain: function ClientMain() {},
    FileUtils: {}
  };
  sandbox.alert = function (message) {
    sandbox.alerts.push(String(message));
  };
  vm.createContext(sandbox);
  // Make window/global/self the actual vm global object inside the context.
  vm.runInContext('this.window = this; this.global = this; this.self = this; this.document = { title: "" };', sandbox);
  return sandbox;
}

// Run the loader as a classic script at global scope, like the game does.
function runLoaderAtRealTopLevel(loaderSource, fixtureGameDir, debugExpression) {
  const sandbox = makeSandbox();
  const originalCwd = process.cwd();
  process.chdir(fixtureGameDir);
  try {
    new vm.Script(loaderSource + '\n' + debugExpression, {
      filename: `witch-loader-guard-toplevel-${path.basename(path.dirname(fixtureGameDir))}.js`
    }).runInContext(sandbox, { timeout: 15000 });
  } finally {
    process.chdir(originalCwd);
  }
  return {
    sandbox,
    alerts: Array.from(sandbox.alerts),
    events: Array.from(sandbox.__events),
    probe: JSON.parse(JSON.stringify(sandbox.__probe || {})),
    debug: sandbox.__loaderDebug || null
  };
}

// ---------------------------------------------------------------------------
// Run sequentially; always persist the log.
// ---------------------------------------------------------------------------

for (const item of tests) {
  log(`TEST ${item.name}`);
  try {
    item.fn();
    passed++;
    log('RESULT PASS');
  } catch (error) {
    failures.push({ name: item.name, error });
    log('RESULT FAIL');
    log(error && error.stack ? error.stack : String(error));
  }
  log('');
}

saveLogAndMaybeCleanup();
if (failures.length > 0) {
  process.exitCode = 1;
}
