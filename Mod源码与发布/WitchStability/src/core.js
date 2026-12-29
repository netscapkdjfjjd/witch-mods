/*!
 * WitchStability / 战斗观察哨 — passive battle observation core.
 * No DOM, no timers, no access to game objects: feed it plain observations.
  * This module never calls a game method and never changes game state.
 * Native getters are only read by runtime.js; this file handles plain data.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WitchStabilityCore = factory();
}(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this), function () {
  'use strict';

  var VERSION = '0.2.0';
  var NAME = 'WitchStability';
  var TITLE = '战斗观察哨';
  var DEFAULT_POLL_MS = 500;
  var DEFAULT_STALL_MS = 10000;
  // If the observer itself did not run for a while (minimised window, busy or
  // suspended renderer), that gap is not evidence about the game. Do not count it.
  var DEFAULT_MAX_GAP_MS = 2500;
  var STATUSES = ['idle', 'flowing', 'waiting', 'long-no-change', 'suspended', 'error'];
  // GameBattle.nextStep dispatching order, verified in the audited native code:
  // 0 newTurnStep, 1 playerControlStep, 2 battlerActionStep, 3 settlementStep.
  var PHASE_LABELS = ['回合开始 / 回合事件', '我方指令阶段', '行动演出 / 行动阶段', '回合结算 / 切换'];
  var COMMAND_LABELS = { '0': '普通攻击', '1': '技能', '2': '道具' };

  function numberOrNull(value) {
    return typeof value === 'number' && isFinite(value) ? value : null;
  }
  function booleanOrNull(value) {
    return value === true || value === false ? value : null;
  }
  function safeLabel(list, index) {
    return typeof index === 'number' && index >= 0 && index < list.length ? list[index] : null;
  }
  function actorText(side, index) {
    if ((side !== 'ally' && side !== 'enemy') || typeof index !== 'number' || index < 0) return '角色未知';
    return (side === 'ally' ? '我方' : '敌方') + '#' + (index + 1);
  }
  function commandText(type) {
    if (type === null || type === undefined) return '尚未选定';
    return Object.prototype.hasOwnProperty.call(COMMAND_LABELS, String(type)) ? COMMAND_LABELS[String(type)] : '其他 / 未识别类型';
  }

  // The runtime creates this shape. Normalising here keeps the duration logic
  // total: malformed native data becomes "unknown", never an exception.
  function normalizeObservation(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var action = raw.action && typeof raw.action === 'object' ? raw.action : {};
    var ai = raw.ai && typeof raw.ai === 'object' ? raw.ai : {};
    var controller = raw.controller && typeof raw.controller === 'object' ? raw.controller : {};
    var scheduler = raw.scheduler && typeof raw.scheduler === 'object' ? raw.scheduler : {};
    var units = Array.isArray(raw.units) ? raw.units.map(function (u, i) {
      u = u && typeof u === 'object' ? u : {};
      var side = u.side === 'ally' || u.side === 'enemy' ? u.side : 'unknown';
      return { side: side, index: numberOrNull(u.index), dead: booleanOrNull(u.dead), hp: numberOrNull(u.hp), sp: numberOrNull(u.sp) };
    }) : [];
    var turnPhase = numberOrNull(raw.turnPhase);
    return {
      active: raw.active === true,
      engineState: numberOrNull(raw.engineState),
      turnPhase: turnPhase,
      round: numberOrNull(raw.round),
      playerControlEnabled: booleanOrNull(raw.playerControlEnabled),
      dialogOpen: booleanOrNull(raw.dialogOpen),
      menuOpen: booleanOrNull(raw.menuOpen),
      action: {
        inAction: booleanOrNull(action.inAction),
        actorSide: action.actorSide === 'ally' || action.actorSide === 'enemy' ? action.actorSide : null,
        actorIndex: numberOrNull(action.actorIndex),
        commandType: numberOrNull(action.commandType),
        currentHitTarget: numberOrNull(action.currentHitTarget),
        totalHitTarget: numberOrNull(action.totalHitTarget),
        currentHitTimes: numberOrNull(action.currentHitTimes),
        totalHitTimes: numberOrNull(action.totalHitTimes)
      },
      ai: {
        isInAction: booleanOrNull(ai.isInAction),
        actorSide: ai.actorSide === 'ally' || ai.actorSide === 'enemy' ? ai.actorSide : null,
        actorIndex: numberOrNull(ai.actorIndex),
        commandType: numberOrNull(ai.commandType)
      },
      controller: {
        stage: numberOrNull(controller.stage),
        operationSide: controller.operationSide === 'ally' || controller.operationSide === 'enemy' ? controller.operationSide : null,
        operationIndex: numberOrNull(controller.operationIndex)
      },
      scheduler: {
        actionTaskRunning: booleanOrNull(scheduler.actionTaskRunning),
        actionQueueLength: numberOrNull(scheduler.actionQueueLength)
      },
      units: units
    };
  }

  // Only native scheduler/command/unit fields participate. Animation frames,
  // wall clock, HP-bar tweens and observer metadata deliberately do not.
  function signatureOf(obs) {
    return JSON.stringify([
      obs.engineState, obs.turnPhase, obs.round, obs.playerControlEnabled,
      obs.dialogOpen, obs.menuOpen,
      obs.action.inAction, obs.action.actorSide, obs.action.actorIndex,
      obs.action.commandType, obs.action.currentHitTarget, obs.action.totalHitTarget,
      obs.action.currentHitTimes, obs.action.totalHitTimes,
      obs.ai.isInAction, obs.ai.actorSide, obs.ai.actorIndex, obs.ai.commandType,
      obs.controller.stage, obs.controller.operationSide, obs.controller.operationIndex,
      obs.scheduler.actionTaskRunning, obs.scheduler.actionQueueLength,
      obs.units.map(function (u) { return [u.side, u.index, u.dead, u.hp, u.sp]; })
    ]);
  }

  // Looking like the game's player-input stage is enough to suppress alerts.
  // This is deliberately conservative: an unknown custom die UI cannot make us
  // declare an error. A snapshot is still available to the player at all times.
  function classify(obs) {
    if (!obs.active) return 'idle';
    if (obs.dialogOpen === true) return 'waiting';
    if (obs.menuOpen === true) return 'waiting';
    if (obs.playerControlEnabled === true) return 'waiting';
    return 'flowing';
  }

  function createMonitor(options) {
    options = options || {};
    var stallMs = typeof options.stallMs === 'number' && isFinite(options.stallMs) && options.stallMs >= 1000 ? options.stallMs : DEFAULT_STALL_MS;
    var maxGapMs = typeof options.maxGapMs === 'number' && isFinite(options.maxGapMs) && options.maxGapMs >= 100 ? options.maxGapMs : DEFAULT_MAX_GAP_MS;
    var signature = null;
    var episode = 0;
    var lastSampleAt = null;
    var elapsedMs = 0;
    var countedSamples = 0;
    var ignoredGaps = 0;
    var observation = normalizeObservation(null);
    var status = 'idle';
    var lastProgressAt = null;

    function clearTracking() {
      signature = null;
      lastSampleAt = null;
      elapsedMs = 0;
      countedSamples = 0;
    }

    // observation: normalised or raw observation; atMs: real monotonic-enough
    // wall milliseconds supplied by the runtime (injectable for tests).
    function tick(raw, atMs) {
      var obs = normalizeObservation(raw);
      observation = obs;
      var now = numberOrNull(atMs);
      // A non-finite clock cannot justify a duration. Treat as observer error
      // regardless of whether the last visible state looked busy or idle.
      if (now === null) {
        clearTracking();
        status = 'error';
        return getState();
      }
      if (obs.active && raw && raw.suspended === true) {
        clearTracking();
        status = 'suspended';
        return getState();
      }
      var natural = classify(obs);
      if (natural === 'idle' || natural === 'waiting') {
        clearTracking();
        status = natural;
        return getState();
      }
      var sig = signatureOf(obs);
      if (signature === null || sig !== signature) {
        signature = sig;
        lastSampleAt = now;
        elapsedMs = 0;
        countedSamples = 1;
        lastProgressAt = now;
        episode += 1;
      } else if (lastSampleAt !== null) {
        var gap = now - lastSampleAt;
        if (gap < 0) {
          // Clock went backwards: restart this observation, no negative credit.
          lastSampleAt = now;
          elapsedMs = 0;
          countedSamples = 1;
          ignoredGaps += 1;
        } else if (gap > maxGapMs) {
          // Observer was not reliably running across this interval.
          lastSampleAt = now;
          ignoredGaps += 1;
        } else {
          elapsedMs += gap;
          if (gap > 0) countedSamples += 1;
          lastSampleAt = now;
        }
      }
      status = elapsedMs >= stallMs ? 'long-no-change' : 'flowing';
      return getState();
    }

    function reset() {
      // Observer-only reset. The runtime never tells the game anything happened.
      clearTracking();
      status = 'idle';
      observation = normalizeObservation(null);
      lastProgressAt = null;
      return getState();
    }

    function getState() {
      return {
        version: VERSION,
        status: status,
        signature: signature,
        elapsedMs: elapsedMs,
        stallMs: stallMs,
        maxGapMs: maxGapMs,
        episode: episode,
        countedSamples: countedSamples,
        ignoredGaps: ignoredGaps,
        lastProgressAt: lastProgressAt,
        observation: observation
      };
    }

    return { tick: tick, reset: reset, getState: getState, stallMs: stallMs, maxGapMs: maxGapMs };
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function formatSeconds(ms) {
    var total = Math.max(0, ms || 0) / 1000;
    return total < 10 ? total.toFixed(1) : String(Math.round(total));
  }
  function formatClock(ms) {
    if (typeof ms !== 'number' || !isFinite(ms)) return '—';
    var d = new Date(ms);
    if (!isFinite(d.getTime())) return '—';
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  // Human-readable projection for the mod panel. All wording describes only
  // observable local facts; it never asserts a root cause or a game-level stall.
  function present(state) {
    var obs = state.observation;
    var phaseLabel = obs.turnPhase === null ? '未读到阶段' : (safeLabel(PHASE_LABELS, obs.turnPhase) || '未知阶段') + '（' + obs.turnPhase + '）';
    var actor = actorText(obs.action.actorSide, obs.action.actorIndex);
    var actionLine;
    if (obs.action.inAction === true) {
      var cmd = obs.action.commandType;
      // action.commandType comes from action.fromBattler. Do not borrow from
      // GameBattleAI.currentBattler, which may be a stale, different battler.
      actionLine = actor + ' · ' + commandText(cmd);
      if (obs.action.totalHitTimes !== null && obs.action.totalHitTimes > 1) {
        actionLine += ' · 连击计数 ' + (obs.action.currentHitTimes === null ? '?' : obs.action.currentHitTimes) + '/' + obs.action.totalHitTimes;
      }
      if (obs.action.totalHitTarget !== null && obs.action.totalHitTarget > 1) {
        actionLine += ' · 目标段 ' + (obs.action.currentHitTarget === null ? '?' : obs.action.currentHitTarget + 1) + '/' + obs.action.totalHitTarget;
      }
    } else if (obs.action.inAction === false) {
      actionLine = '当前没有进行中的行动演出';
    } else {
      actionLine = '未读到行动标记';
    }
    var inputLine;
    if (obs.playerControlEnabled === true) inputLine = '已开放（等待玩家）';
    else if (obs.playerControlEnabled === false) inputLine = '未开放';
    else inputLine = '未读到';
    var taskLine;
    if (obs.scheduler.actionTaskRunning === true) taskLine = 'battlersActionTask 正在执行';
    else if (obs.scheduler.actionTaskRunning === false) taskLine = '未在执行';
    else taskLine = '未读到队列标志';
    if (obs.scheduler.actionQueueLength !== null) taskLine += ' · 队列 ' + obs.scheduler.actionQueueLength + ' 项';
    var aliveAllies = 0, aliveEnemies = 0, knownAllies = 0, knownEnemies = 0;
    obs.units.forEach(function (u) {
      if (u.dead === null || u.dead === undefined) return;
      if (u.side === 'ally') { knownAllies += 1; if (!u.dead) aliveAllies += 1; }
      else if (u.side === 'enemy') { knownEnemies += 1; if (!u.dead) aliveEnemies += 1; }
    });
    var unitsLine;
    if (!knownAllies && !knownEnemies) unitsLine = '未读到存活标记';
    else unitsLine = '我方存活 ' + (knownAllies ? aliveAllies : '未读到') + ' / 敌方存活 ' + (knownEnemies ? aliveEnemies : '未读到') + '（仅显示，不判定胜负）';
    var title, detail, short, tone;
    if (state.status === 'long-no-change') {
      tone = 'alert'; short = '久未变化 · 查看';
      title = '已有一段时间没看到状态变化';
      detail = '这不等于确认卡死：可能仍在播放长动画、剧情，或等待未识别的界面。观察哨不会代打、跳过或结束战斗。';
    } else if (state.status === 'waiting') {
      tone = 'waiting'; short = obs.dialogOpen === true || obs.menuOpen === true ? '对话 / 菜单中' : '等待你出牌';
      title = obs.dialogOpen === true || obs.menuOpen === true ? '剧情或菜单正在进行' : '正在等待你的操作';
      detail = '等待出牌、对话或菜单时不作停滞判断。若此刻游戏确实没有响应，仍可复制下方只读快照供排查。';
    } else if (state.status === 'flowing') {
      tone = 'flowing'; short = '战斗观察中';
      title = '战斗状态仍有变化';
      detail = '只读观察中。短时间内没有变化可能是正常动画或长招式；超过观察阈值后会给出中性提示。';
    } else if (state.status === 'suspended') {
      tone = 'waiting'; short = '观察已暂停';
      title = '窗口不可见，观察已暂停';
      detail = '后台或最小化期间不计时，返回战场后重新观察。';
    } else if (state.status === 'error') {
      tone = 'alert'; short = '观察哨异常';
      title = '观察哨没有取得有效结果';
      detail = '诊断本身不可用，不代表游戏故障。可尝试收起后重新打开，或卸载此 Mod。';
    } else {
      tone = 'waiting'; short = ''; title = '未处于活动战斗'; detail = '';
    }
    return {
      tone: tone, short: short, title: title, detail: detail, actionLine: actionLine, inputLine: inputLine, taskLine: taskLine, unitsLine: unitsLine,
      phaseLine: phaseLabel, roundLine: obs.round === null ? '未读到' : String(obs.round),
      elapsedLine: (state.status === 'flowing' || state.status === 'long-no-change') ? '已累计约 ' + formatSeconds(state.elapsedMs) + ' 秒未见变化' : '等待或暂停期间不计时'
    };
  }

  // A deliberately small, self-contained, JSON-only report. No actor names,
  // chat text, file paths, cookies, system information or save contents.
  function makeSnapshot(state, meta) {
    meta = meta || {};
    var obs = normalizeObservation(state.observation);
    var capturedAtMs = numberOrNull(meta.now);
    var dateText = null;
    if (capturedAtMs !== null) {
      var capturedDate = new Date(capturedAtMs);
      if (isFinite(capturedDate.getTime())) dateText = capturedDate.toISOString();
    }
    return {
      schema: 'witch-stability.snapshot/1',
      mod: NAME,
      version: VERSION,
      capturedAt: dateText,
      capturedAtLocal: formatClock(capturedAtMs),
      verdict: state.status,
      advisory: state.status === 'long-no-change'
        ? 'Long interval without an observed signature change; not proof of a game defect. No game action was attempted.'
        : 'Passive observation only; no game action was attempted.',
      tracker: {
        elapsedWithoutObservedChangeMs: state.elapsedMs,
        thresholdMs: state.stallMs,
        maxCountedSampleGapMs: state.maxGapMs,
        episode: state.episode,
        countedSamples: state.countedSamples,
        ignoredGaps: state.ignoredGaps
      },
      observation: obs,
      observer: {
        pollMs: numberOrNull(meta.pollMs),
        uiAttached: meta.uiAttached === true,
        nativeMethodsReplaced: false,
        // Reading GameBattleHelper.isOpendBattleMenu, GameDialog.isInDialog
        // and their .stage chain executes audited native accessors; see README.
        nativeGettersObserved: true,
        nativeMethodsCalledDirectly: false,
        nativeWrites: false,
        writesToDisk: false,
        automaticRecovery: false
      }
    };
  }
  function stringifySnapshot(state, meta) {
    return JSON.stringify(makeSnapshot(state, meta), null, 2);
  }

  return Object.freeze({
    VERSION: VERSION, NAME: NAME, TITLE: TITLE,
    DEFAULT_POLL_MS: DEFAULT_POLL_MS, DEFAULT_STALL_MS: DEFAULT_STALL_MS, DEFAULT_MAX_GAP_MS: DEFAULT_MAX_GAP_MS,
    STATUSES: STATUSES, PHASE_LABELS: PHASE_LABELS,
    normalizeObservation: normalizeObservation, signatureOf: signatureOf, classify: classify,
    createMonitor: createMonitor, present: present, makeSnapshot: makeSnapshot, stringifySnapshot: stringifySnapshot,
    actorText: actorText, commandText: commandText, formatSeconds: formatSeconds, formatClock: formatClock
  });
}));
