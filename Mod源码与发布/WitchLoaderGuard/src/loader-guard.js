/*
 * witch-loader-guard-v3
 *
 * The game's mod loader runs each enabled mod with a direct eval() in the
 * loader's own scope. Because mods are ordinary sloppy-mode scripts, a
 * top-level `var i` (or `for(var i in ...)`) in one mod overwrites the
 * loader's own loop cursor `i`. AllAssets does exactly that, which makes the
 * execution loop skip every mod listed after it.
 *
 * v1/v2 wrapped each eval in a fresh function scope. That stopped the cursor
 * clobbering but also hid every mod's top-level `var`/function declarations
 * from later mods. Real mods rely on those shared declarations (for example
 * CardInherit reads Apply/stack/print_cnt/JSON_print_0 exported by AllAssets),
 * so the game reached a black screen with the UI empty.
 *
 * v3 leaves the direct eval and the shared scope exactly as they were, and
 * only renames the loader execution loop's own cursor to a unique identifier,
 * updating the five `modList[i]` references inside that loop. Mod top-level
 * declarations stay shared, strict/sloppy semantics are untouched, and the
 * loader's loop can no longer be derailed by a mod's `var i`.
 *
 * This file is the readable source/reference for the transform. install.ps1
 * applies the same ASCII token replacements directly to the URL-encoded loader
 * embedded in the game's script.js, without requiring Node.js.
 */
'use strict';

var PATCH_ID = 'witch-loader-guard-v3';
var LOADER_INDEX_NAME = '__witchLoaderIndex_9f3c__';
var START_MARKER = '%2F*mod_start*%2F';
var END_MARKER = '%2F*mod_end*%2F';

// Decoded loader tokens (as seen in a decoded mod-framework source).
var EXEC_LOOP_ORIGINAL = 'for(var i=0;i<modList.length;i++){';
var EXEC_LOOP_GUARDED = 'for(var ' + LOADER_INDEX_NAME + '=0;' +
  LOADER_INDEX_NAME + '<modList.length;' + LOADER_INDEX_NAME + '++){';
var INDEX_REF_ORIGINAL = '[i]';
var INDEX_REF_GUARDED = '[' + LOADER_INDEX_NAME + ']';

// Encoded (URL-encoded) loader tokens embedded in the game's script.js.
var ENCODED_EXEC_LOOP_ORIGINAL = 'for(var%20i%3D0%3Bi%3CmodList.length%3Bi%2B%2B)%7B';
var ENCODED_EXEC_LOOP_GUARDED = 'for(var%20' + LOADER_INDEX_NAME + '%3D0%3B' +
  LOADER_INDEX_NAME + '%3CmodList.length%3B' + LOADER_INDEX_NAME + '%2B%2B)%7B';
var ENCODED_INDEX_REF_ORIGINAL = '%5Bi%5D';
var ENCODED_INDEX_REF_GUARDED = '%5B' + LOADER_INDEX_NAME + '%5D';

function countOccurrences(text, needle) {
  if (typeof text !== 'string' || typeof needle !== 'string' || needle.length === 0) {
    throw new TypeError('text and a non-empty needle are required');
  }
  var count = 0;
  var from = 0;
  while (true) {
    var at = text.indexOf(needle, from);
    if (at < 0) break;
    count++;
    from = at + needle.length;
  }
  return count;
}

function lastIndexOfOccurrence(text, needle) {
  if (typeof text !== 'string' || typeof needle !== 'string' || needle.length === 0) {
    throw new TypeError('text and a non-empty needle are required');
  }
  return text.lastIndexOf(needle);
}

function requireCount(text, needle, expected, label) {
  var actual = countOccurrences(text, needle);
  if (actual !== expected) {
    throw new Error(label + ': expected ' + expected + ' occurrence(s), found ' + actual);
  }
}

// Transform a decoded loader source. The parse loop earlier in the loader also
// uses `for(var i=...)`, but it finishes before any mod runs, so only the LAST
// loop header (the mod-execution loop) is renamed. All five `[i]` references
// in that execution loop (including the catch-block alert) are renamed too.
function guardDecodedLoader(source) {
  if (typeof source !== 'string') {
    throw new TypeError('loader source must be a string');
  }
  requireCount(source, EXEC_LOOP_GUARDED, 0, 'already-guarded check');
  requireCount(source, EXEC_LOOP_ORIGINAL, 2, 'unguarded execution-loop header');
  var at = lastIndexOfOccurrence(source, EXEC_LOOP_ORIGINAL);
  var tail = source.slice(at);
  requireCount(tail, INDEX_REF_ORIGINAL, 5, 'execution-loop [i] references');
  requireCount(tail, INDEX_REF_GUARDED, 0, 'execution-loop guarded references');
  var newTail = tail
    .replace(EXEC_LOOP_ORIGINAL, function () { return EXEC_LOOP_GUARDED; })
    .split(INDEX_REF_ORIGINAL).join(INDEX_REF_GUARDED);
  return { source: source.slice(0, at) + newTail, changed: true };
}

function unguardDecodedLoader(source) {
  if (typeof source !== 'string') {
    throw new TypeError('loader source must be a string');
  }
  requireCount(source, EXEC_LOOP_GUARDED, 1, 'guarded execution-loop header');
  requireCount(source, EXEC_LOOP_ORIGINAL, 1, 'remaining parse-loop header');
  var at = source.indexOf(EXEC_LOOP_GUARDED);
  var tail = source.slice(at);
  requireCount(tail, INDEX_REF_GUARDED, 5, 'guarded execution-loop references');
  requireCount(tail, INDEX_REF_ORIGINAL, 0, 'unguarded execution-loop references');
  var newTail = tail
    .replace(EXEC_LOOP_GUARDED, function () { return EXEC_LOOP_ORIGINAL; })
    .split(INDEX_REF_GUARDED).join(INDEX_REF_ORIGINAL);
  return { source: source.slice(0, at) + newTail, changed: true };
}

// Classify the URL-encoded loader embedded in a Latin-1 view of script.js.
// Only the execution loop tail (from the last execution-loop header to the end
// marker) is inspected, so the parse loop's own `[i]` references are ignored.
function classifyEncodedRoot(latinText) {
  if (typeof latinText !== 'string') {
    throw new TypeError('latin text must be a string');
  }
  var startCount = countOccurrences(latinText, START_MARKER);
  var endCount = countOccurrences(latinText, END_MARKER);
  var startAt = startCount === 1 ? latinText.indexOf(START_MARKER) : -1;
  var endAt = endCount === 1 ? latinText.indexOf(END_MARKER) : -1;
  var result = {
    status: 'unknown',
    markers: { startCount: startCount, endCount: endCount, startAt: startAt, endAt: endAt },
    execLoopOriginalCount: 0,
    execLoopGuardedCount: 0,
    indexRefOriginalInTail: 0,
    indexRefGuardedInTail: 0
  };
  if (startCount !== 1 || endCount !== 1 || endAt <= startAt) return result;

  var region = latinText.slice(startAt, endAt + END_MARKER.length);
  var origLoopCount = countOccurrences(region, ENCODED_EXEC_LOOP_ORIGINAL);
  var guardLoopCount = countOccurrences(region, ENCODED_EXEC_LOOP_GUARDED);
  result.execLoopOriginalCount = origLoopCount;
  result.execLoopGuardedCount = guardLoopCount;

  var origLast = region.lastIndexOf(ENCODED_EXEC_LOOP_ORIGINAL);
  var guardAt = region.indexOf(ENCODED_EXEC_LOOP_GUARDED);

  if (origLoopCount === 2 && guardLoopCount === 0 && origLast >= 0) {
    var tail = region.slice(origLast);
    result.indexRefOriginalInTail = countOccurrences(tail, ENCODED_INDEX_REF_ORIGINAL);
    result.indexRefGuardedInTail = countOccurrences(tail, ENCODED_INDEX_REF_GUARDED);
    if (result.indexRefOriginalInTail === 5 && result.indexRefGuardedInTail === 0) {
      result.status = 'original-vulnerable';
    }
  } else if (origLoopCount === 1 && guardLoopCount === 1 && guardAt > origLast) {
    var guardedTail = region.slice(guardAt);
    result.indexRefOriginalInTail = countOccurrences(guardedTail, ENCODED_INDEX_REF_ORIGINAL);
    result.indexRefGuardedInTail = countOccurrences(guardedTail, ENCODED_INDEX_REF_GUARDED);
    if (result.indexRefOriginalInTail === 0 && result.indexRefGuardedInTail === 5) {
      result.status = 'patched';
    }
  }
  return result;
}

// Encode the decoded transforms for callers that patch raw Latin-1 bytes.
function guardEncodedLatin(latinText) {
  if (typeof latinText !== 'string') throw new TypeError('latin text must be a string');
  var state = classifyEncodedRoot(latinText);
  if (state.status !== 'original-vulnerable') {
    throw new Error('expected exactly one unguarded execution loop (status=' + state.status + ')');
  }
  var endAt = latinText.indexOf(END_MARKER);
  var loopAt = latinText.lastIndexOf(ENCODED_EXEC_LOOP_ORIGINAL, endAt);
  var tail = latinText.slice(loopAt, endAt + END_MARKER.length);
  var newTail = tail
    .replace(ENCODED_EXEC_LOOP_ORIGINAL, function () { return ENCODED_EXEC_LOOP_GUARDED; })
    .split(ENCODED_INDEX_REF_ORIGINAL).join(ENCODED_INDEX_REF_GUARDED);
  return {
    text: latinText.slice(0, loopAt) + newTail + latinText.slice(endAt + END_MARKER.length),
    changed: true,
    loopAt: loopAt,
    delta: newTail.length - tail.length
  };
}

function unguardEncodedLatin(latinText) {
  if (typeof latinText !== 'string') throw new TypeError('latin text must be a string');
  var state = classifyEncodedRoot(latinText);
  if (state.status !== 'patched') {
    throw new Error('expected exactly one guarded execution loop (status=' + state.status + ')');
  }
  var endAt = latinText.indexOf(END_MARKER);
  var loopAt = latinText.lastIndexOf(ENCODED_EXEC_LOOP_GUARDED, endAt);
  var tail = latinText.slice(loopAt, endAt + END_MARKER.length);
  var newTail = tail
    .replace(ENCODED_EXEC_LOOP_GUARDED, function () { return ENCODED_EXEC_LOOP_ORIGINAL; })
    .split(ENCODED_INDEX_REF_GUARDED).join(ENCODED_INDEX_REF_ORIGINAL);
  return {
    text: latinText.slice(0, loopAt) + newTail + latinText.slice(endAt + END_MARKER.length),
    changed: true,
    loopAt: loopAt,
    delta: newTail.length - tail.length
  };
}

function encodedTokens() {
  return {
    execLoopOriginal: ENCODED_EXEC_LOOP_ORIGINAL,
    execLoopGuarded: ENCODED_EXEC_LOOP_GUARDED,
    indexRefOriginal: ENCODED_INDEX_REF_ORIGINAL,
    indexRefGuarded: ENCODED_INDEX_REF_GUARDED
  };
}

module.exports = {
  PATCH_ID: PATCH_ID,
  LOADER_INDEX_NAME: LOADER_INDEX_NAME,
  START_MARKER: START_MARKER,
  END_MARKER: END_MARKER,
  EXEC_LOOP_ORIGINAL: EXEC_LOOP_ORIGINAL,
  EXEC_LOOP_GUARDED: EXEC_LOOP_GUARDED,
  INDEX_REF_ORIGINAL: INDEX_REF_ORIGINAL,
  INDEX_REF_GUARDED: INDEX_REF_GUARDED,
  countOccurrences: countOccurrences,
  guardDecodedLoader: guardDecodedLoader,
  unguardDecodedLoader: unguardDecodedLoader,
  classifyEncodedRoot: classifyEncodedRoot,
  guardEncodedLatin: guardEncodedLatin,
  unguardEncodedLatin: unguardEncodedLatin,
  encodedTokens: encodedTokens
};
