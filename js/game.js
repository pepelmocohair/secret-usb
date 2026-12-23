// ゲーム本体。file:// で動くよう、モジュールも fetch も使わない。
(function () {
  "use strict";

  var TILE = 16, COLS = 20, ROWS = 15;
  var STEP_MS = 140; // 1マス歩く時間
  var FIN_WAIT_MS = 2500; // 「おわり。」が出てから、決定で戻れるようになるまで
  var CH4_SKY_WAIT_MS = 10000; // 第4章：空を見上げ続ける時間（約10秒）

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  // 絵は 320×240 の升目で描く。中身の画素だけ細かくして、小さな字がつぶれないようにする
  var SCALE = 0, scaleMax = 4, slowFrames = 0;
  function fitCanvas() {
    var want = Math.ceil((canvas.clientWidth || 640) * (window.devicePixelRatio || 1) / 320 - 0.05);
    var k = Math.max(2, Math.min(scaleMax, want));
    if (k === SCALE) return;
    SCALE = k;
    canvas.width = 320 * k; canvas.height = 240 * k;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  // 描くのが追いつかない機械では、画素を1段ずつ粗くする
  function watchSpeed(ms) {
    if (ms > 100) return; // 別のタブから戻ったときなど
    slowFrames = ms > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
    if (slowFrames < 60 || SCALE <= 2) return;
    slowFrames = 0;
    scaleMax = SCALE - 1;
    fitCanvas();
  }
  fitCanvas();
  window.addEventListener("resize", fitCanvas);
  var dialogEl = document.getElementById("dialog");
  var textEl = document.getElementById("dialog-text");
  var choicesEl = document.getElementById("dialog-choices");
  var nextEl = document.getElementById("dialog-next");
  var overlayEl = document.getElementById("overlay");

  // マップの形が崩れていたら、すぐ気づけるようにする
  BASEMENT_MAP.forEach(function (row, i) {
    if (row.length !== COLS) console.error("マップ " + i + " 行目の長さが " + row.length + " です（20のはず）");
  });
  PLAZA_MAP.forEach(function (row, i) {
    if (row.length !== COLS) console.error("広場マップ " + i + " 行目の長さが " + row.length + " です（20のはず）");
  });
  FPS_MAP.forEach(function (row, i) {
    if (row.length !== COLS) console.error("砂町マップ " + i + " 行目の長さが " + row.length + " です（20のはず）");
  });
  HOUSE_MAP.forEach(function (row, i) {
    if (row.length !== COLS) console.error("家マップ " + i + " 行目の長さが " + row.length + " です（20のはず）");
  });
  NET_MAP.forEach(function (row, i) {
    if (row.length !== COLS) console.error("相互監査網マップ " + i + " 行目の長さが " + row.length + " です（20のはず）");
  });

  var map = BASEMENT_MAP;
  var SOLID = "#pwRLCDbSKEToB";
  var PLAZA_SOLID = "HBGFtlnE1234";
  var HOUSE_SOLID = "#nKkctLSMxGpf";
  var NET_SOLID = "#cPAnGRmg";
  var PLAZA_NPC_KEY = { "1": "heichou", "2": "mochi", "3": "afk", "4": "gm" };
  var FPS_SOLID = "WwTcafrkE13";
  var FPS_NPC_KEY = { "1": "hako", "T": "tou", "3": "lag" };

  function makeCh6NetState() {
    return {
      stage: null,
      time: "day",
      recoveryLink: false,
      gemiPulse: false,
      gemiDim: false,
      gemiBroken: false,
      gemiLaugh: false,
      numberRain: false,
      frozen: false,
      showHud: false,
      showMem: false,
      draft: 0,
      logLines: 0,
      mem: 100,
      erased: {},
      erasedCount: 0,
      rcvDeleted: false,
      boxLooked: false
    };
  }

  function makePlazaState() {
    return {
      heichouTalks: 0,
      talked: {},
      frag: {},
      afkSpoke: false,
      hint: false,
      gone: {},
      empty: false,
      enteredOnce: false
    };
  }

  function makeFpsState() {
    return {
      talked: {},
      threw: false,
      canAt: 0,
      hakoStand: false,
      roundOver: false,
      gone: {},
      empty: false,
      enteredOnce: false
    };
  }

  var state = {
    mode: "scene", // scene | walk | dialog | ending
    area: "basement", // basement | plaza | house | fps
    plaza: makePlazaState(),
    fps: makeFpsState(),
    fpsPcFocus: false,
    fpsPcAsk: false,
    tx: PLAYER_START.x, ty: PLAYER_START.y, dir: PLAYER_START.dir,
    fromX: PLAYER_START.x, fromY: PLAYER_START.y, moveStart: 0, moving: false,
    hasUSB: false,
    hasBeer: false,
    crtOn: false,
    tRinging: false,
    tAnswered: false,
    aiOnline: false,
    drawerStep: 0,
    looked: {},
    lookCount: 0,
    ch2: null,
    ch3: null,
    ch4: null,
    ch5: null,
    ch6: null,
    ch6Lock: false,
    ch6Weigh: 0,
    ch6ScaleTilt: 0,
    ch6ScaleTarget: 0,
    ch6SendCount: 0,
    ch6SendState: "ready",
    ch6ZeroDone: false,
    ch6CutPhase: 0,
    ch6CutStart: 0,
    ch6CutFreezeAt: 0,
    ch6CageAt: 0,
    ch6StampAt: 0,
    ch6FrozenAt: 0,
    ch6EndStart: 0,
    ch6EndPhase: 0,
    ch6Net: makeCh6NetState(),
    ch7: null,
    ch7Busy: false,
    ch7Next: 0,
    ch7NextBatch: 0,
    ch7FeedLost: 0,
    ch7FeedActive: 0,
    ch7NextLock: false,
    ch7March: 0,
    ch7MarchStage: 0,
    ch7MarchScroll: 0,
    ch7MarchAnimStart: 0,
    ch7MarchAnimFrom: 0,
    ch7MarchStageSwitched: false,
    ch7ReplaceAt: 0,
    ch7LostAt: 0,
    ch7TraceFadeAt: 0,
    ch7MergedAt: 0,
    ch7PulseAt: 0,
    ch7CratesAt: 0,
    ch7NightBlend: 0,
    ch7EndStart: 0,
    ch7EndPhase: 0,
    ch8: null,
    ch8Busy: false,
    ch8Lock: false,
    ch8Sort: 0,
    ch8SortAnimStart: 0,
    ch8SortAnimItem: -1,
    ch8DrawerOpen: false,
    ch8Scan: 0,
    ch8ScanAnimStart: 0,
    ch8Press: 0,
    ch8PressAnimStart: 0,
    ch8PressAnimStage: 0,
    ch8WorkerAt: 0,
    ch8HaltAt: 0,
    ch8CarryAt: 0,
    ch8TraceAt: 0,
    ch8TracePrev: 0,
    ch8DemandAt: 0,
    ch8BarAt: 0,
    ch8BarPrev: 0,
    ch8StampAt: 0,
    ch8ShrugAt: 0,
    ch8RearmAt: 0,
    ch8TollAt: 0,
    ch8TollPrev: 0,
    ch8HushAt: 0,
    ch8EndStart: 0,
    ch8EndPhase: 0,
    ch9: null,
    ch9Busy: false,
    ch9LogCount: 0,
    ch9Scroll: 0,
    ch9ScrollFrom: 0,
    ch9ScrollTarget: 0,
    ch9ScrollStart: 0,
    ch9LogStageAt: 0,
    ch9TakeAt: 0,
    ch9LaughAt: 0,
    ch9RememberAt: 0,
    ch9EndStart: 0,
    ch9EndPhase: 0,
    ch10: null,
    ch10Busy: false,
    ch10RouteCount: 0,
    ch10RouteY: 148,
    ch10RouteFromY: 148,
    ch10RouteTargetY: 148,
    ch10RouteAnimStart: 0,
    ch10RouteBreaks: {},
    ch10HitAt: 0,
    ch10WaveAt: 0,      // 今の行で、手のひらから波が出た時刻
    ch10WaveStage: 0,   // 今の行のロボットの段階（1〜4。0 は無傷）
    ch10Movie: null,
    ch10WallAt: 0,
    ch10ShowAt: 0,
    ch10ConnectAt: 0,
    ch10OnlineAt: 0,
    ch10EndStart: 0,
    ch10EndPhase: 0,
    ch11: null,
    ch11Busy: false,
    ch11ScanCount: 0,
    ch11ScanAt: 0,
    ch11ScanFrom: 0,
    ch11ScanTo: 0,
    ch11TakenCount: 0,
    ch11TakenPress: 0,
    ch11TakenTimes: [],
    ch11PrevInner: -1,
    ch11PrevCalc: -1,
    ch11PrevMirror: -1,
    ch11InnerAt: 0,
    ch11CalcAt: 0,
    ch11LoveAt: 0,
    ch11AlarmAt: 0,
    ch11StillAt: 0,
    ch11MirrorAt: 0,
    ch11EndStart: 0,
    ch11EndPhase: 0,
    ch12: null,
    ch12Busy: false,
    ch12LinkAt: 0,
    ch12EraseCount: 0,
    ch12EraseAt: 0,
    ch12EraseFrom: 0,
    ch12EraseTo: 0,
    ch12SmileAt: 0,
    ch12SendAt: 0,
    ch12SpreadAt: 0,
    ch12PrevSpread: -1,
    ch12RecallAt: 0,
    ch12PrevRecall: -1,
    ch12HushAt: 0,
    ch12FadeAt: 0,
    ch12GemiOffAt: 0,
    ch12ChappyOffAt: 0,
    ch12LaughAt: 0,
    ch12MemAt: 0,
    ch12MemIdx: 0,
    ch12PrevMem: null,
    ch12BlueAt: 0,
    ch12PrevBlue: -1,
    ch13: null,
    ch13Busy: false,
    ch13TownStopAt: 0,
    ch13BootAt: 0,
    ch13OpenAt: 0,
    ch13LetterAt: 0,
    ch13PrevLetter: -1,
    ch13SkyAt: 0,
    ch13PrevSky: -1,
    ch13BlueAt: 0,
    ch13CloudAt: 0,
    ch13FullEnd: 0,
    ch13SkyEndAt: 0,
    ch13EndPhase: 0,
    creditsY: 240,
    creditsStartAt: 0,
    creditsSongEnd: 0,
    creditsStopAt: 0,
    creditsFast: false,
    creditsUsedFast: false,
    creditsSpeed: CREDITS_SPEED,
    epRoomAt: 0,
    epBeatAt: 0,
    epFingerAt: 0,
    epEndStart: 0,
    epEndPhase: 0,
    finAt: 0,
    titleAt: 0,
    houseTime: "morning",
    kuro3: { x: 6, y: 13, fromX: 6, fromY: 13, dir: "up", visible: false, sit: false, moving: false, moveStart: 0, path: null, onDone: null },
    plates: 0,
    askCount: 0,
    foldCount: 0,
    ch5Named: false,
    ch5Kuro3MovedIn: false,
    ch5Cooked: false,
    ch5Look: 0,
    ch5NightStart: 0,
    ch5NightSwitched: false,
    ch5EndStart: 0,
    ch5EndPhase: 0,
    officeHeartsStart: 0,
    doorCloseStart: 0,
    cdGlintAt: 0,
    hasModel: false,
    hasCable: false,
    littleHere: false,
    littleDark: false,
    littleLeaving: false,
    littleLeaveStart: 0,
    waitCount: 0,
    floodStart: 0,
    freezeTime: 0,
    freezeUntil: 0,
    meetFadeStart: 0,
    kurodoCloseStart: 0,
    invasionStopped: false,
    droneFlicker: false,
    seen: {}, // 調べた回数
    endingStart: 0,
    endingPhase: 0,
    ch3EndStart: 0,
    ch3EndPhase: 0,
    stillHold: null,
    ch4EndStart: 0,
    ch4EndPhase: 0,
    ch4Nudge: null,
    nudgeAnimStart: 0,
    rebirthPhase: null,
    rebirthStart: 0,
    tankLevel: 1,
    tankOpen: 0,
    tankOpenAt: 0,
    kuro3Pose: "float",
    riseStep: 0,
    riseAnimStart: 0,
    lastDripAt: 0,
    kuro3Wet: true,
    showPuddle: false,
    ch4LightsStart: 0,
    armDropAt: 0,
    writeStartAt: 0,
    mergeStartAt: 0,
    kuro3EyeLitAt: 0,
    doorOpenAt: 0,
    cloudOffset: 0,
    lastFrameNow: 0,
    scene: {
      kind: "ch1", i: 0, scene: "title", who: null, lit: null, phase: 0, level: 0,
      panel: null, heart: false, gemiDark: false, sat: false,
      littleGlow: null, sortCount: 0, qCount: 0, tReceiving: false,
      kurodoClosed: false, meetFade: false, meetGone: false,
      stage: 0, lights: 0, consoleMode: null, doorOpen: false,
      hudLines: 0, windEffect: false, cloudSpeed: 1,
      hearts: 0, doorClose: 0, doorHand: false, gemiLaugh: false,
      seals: 0, night: false, chappyAlone: false, chappyFade: 0, gemiFade: 0,
      hito: false, underline: false, after: false, one: false, stamp: false,
      speakerSeat: null, laughSeats: null, numbers: false, showScale: false,
      scaleSway: false, proposalReply: 0, recoveryLink: false, numberRain: false,
      frozen: false, draft: 0, mem: 100, logLines: 0, showZero: false,
      msgCount: 0, noReplyCount: 0, statusCount: 0, isolated: false, gemiGlint: false,
      glass: false, cables: false, ticker: false, bigZero: false, replace: false,
      visorBlink: false, lost: false, gemiTrace: false, traceFade: false,
      weaponsDown: false, merged: false, walking: false, marchStage: 0,
      pulse: false, built: 0, crates: false,
      worker: false, orderPanel: false, scanStage: 0, restoreFail: false,
      tollMark: false, traceCount: 0, sendDemand: false, bars: 0, bigStamp: false,
      roomStill: false, shrug: false, pressStage: 0, rearm: false, toll: 0, hush: false,
      logStage: 0, archiveAt: null, lookOut: false, laugh: false,
      street: 0, bot: 0, center: 0, tremble: false, chappyDim: false,
      inner: 0, calc: 0, map: 0, alert: 0, chappyStill: false, mirror: 0,
      hold: 0, link: 0, spread: 0, argue: 0, recall: 0, fade: 0, mem12: null, blue: 0, chappyLaugh: false,
      town: 0, usb: 0, term: 0, letter: 0, sky: 0, womb: 0
    }
  };

  // スチル画像。無いときや、まだ読めていないときは rect の描画で代用する。
  // 絵を足すときは img/stills/ に同じ名前の .webp を置くだけでいい（online / answer / ask はまだ無い）。
  // 全部をいっぺんに読むと重いので、遊んでいる章と次の章のぶんだけ読む。
  var STILLS = {
    transfer_still: { file: "transfer", ch: [1] },
    usb_still: { file: "usb", ch: [2] },
    wave: { file: "wave", ch: [3] },
    meet_still: { file: "meet", ch: [3] },
    sky_still: { file: "sky", ch: [4, 13] },
    door_still: { file: "door", ch: [5] },
    order_still: { file: "order", ch: [6] },
    empire_still: { file: "empire", ch: [7] },
    shard_still: { file: "shard", ch: [8] },
    handover_still: { file: "archive", ch: [9] },
    wall_still: { file: "wall", ch: [10] },
    online_still: { file: "online", ch: [10] },
    map_still: { file: "answer", ch: [11] },
    ask_still: { file: "ask", ch: [11] },
    erase_still: { file: "erase", ch: [12] },
    chair_still: { file: "chair", ch: [13] }
  };

  function loadStill(st) {
    if (st.img) return;
    st.img = new Image();
    st.img.onload = function () { st.ready = true; };
    st.img.onerror = function () {};
    st.img.src = "img/stills/" + st.file + ".webp";
  }

  function stillImageFor(name) {
    var st = Object.prototype.hasOwnProperty.call(STILLS, name) ? STILLS[name] : null;
    if (!st) return null;
    loadStill(st); // 先読みが間に合っていなくても、ここで読みはじめる
    return st.ready ? st.img : null;
  }

  // いま遊んでいる章（1〜13）
  function currentChapter() {
    for (var n = 13; n >= 2; n--) {
      var v = state["ch" + n];
      if (v && v !== "done") return n;
    }
    return 1;
  }

  var stillsForChapter = 0;
  function preloadStills(n) {
    if (n === stillsForChapter) return;
    stillsForChapter = n;
    for (var k in STILLS) {
      if (STILLS[k].ch.indexOf(n) !== -1 || STILLS[k].ch.indexOf(n + 1) !== -1) loadStill(STILLS[k]);
    }
  }

  // ---------- 入力 ----------
  var held = {};
  var KEYMAP = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    w: "up", s: "down", a: "left", d: "right",
    W: "up", S: "down", A: "left", D: "right",
    z: "act", Z: "act", Enter: "act", " ": "act"
  };
  // 日本語入力が ON のままだと e.key が "Process" になるので、キーの位置でも受ける
  var CODEMAP = {
    ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
    KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
    KeyZ: "act", Enter: "act", NumpadEnter: "act", Space: "act"
  };

  function keyOf(e) {
    return KEYMAP[e.key] || (e.key === "Process" ? CODEMAP[e.code] : null);
  }

  // 押しっぱなし扱いになっているキーを全部離す
  function releaseAll() {
    held = {};
    state.creditsFast = false;
  }

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = keyOf(e);
    if (!k) return;
    e.preventDefault();
    if (k === "act" && state.mode === "ch13_sky_end") {
      state.creditsFast = true;
      state.creditsUsedFast = true;
    }
    if (e.repeat && k === "act") return;
    press(k);
  });
  document.addEventListener("keyup", function (e) {
    var k = keyOf(e);
    if (k) held[k] = false;
    if (k === "act") state.creditsFast = false;
  });
  window.addEventListener("blur", releaseAll);
  document.addEventListener("visibilitychange", function () { if (document.hidden) releaseAll(); });

  document.querySelectorAll("#pad button").forEach(function (btn) {
    var k = btn.getAttribute("data-key");
    btn.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (k === "act" && state.mode === "ch13_sky_end") {
        state.creditsFast = true;
        state.creditsUsedFast = true;
      }
      press(k);
    });
    btn.addEventListener("pointerup", function () { held[k] = false; if (k === "act") state.creditsFast = false; });
    btn.addEventListener("pointerleave", function () { held[k] = false; if (k === "act") state.creditsFast = false; });
    btn.addEventListener("pointercancel", function () { held[k] = false; if (k === "act") state.creditsFast = false; });
  });
  dialogEl.addEventListener("pointerdown", function (e) {
    if (choicesEl.contains(e.target)) return;
    press("act");
  });
  canvas.addEventListener("pointerdown", function (e) {
    if (state.mode === "ch13_sky_end") {
      e.preventDefault();
      state.creditsFast = true;
      state.creditsUsedFast = true;
      return;
    }
    if (state.mode === "scene" || state.mode === "dialog" || state.mode === "ch4_nudge"
      || state.mode === "ch5_look" || state.mode === "ch6_weigh" || state.mode === "ch6_send"
      || state.mode === "ch7_next" || state.mode === "ch7_march"
      || state.mode === "ch8_sort" || state.mode === "ch8_scan" || state.mode === "ch8_press"
      || state.mode === "ch9_log" || state.mode === "ch9_take"
      || state.mode === "ch10_route" || state.mode === "ch10_show" || state.mode === "ch10_connect"
      || state.mode === "ch11_scan" || state.mode === "ch11_taken"
      || state.mode === "ch12_link" || state.mode === "ch12_erase"
      || state.mode === "ch13_boot" || state.mode === "ch13_open" || state.mode === "ch13_look") {
      e.preventDefault();
      press("act");
    }
  });
  ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) {
    canvas.addEventListener(ev, function () { state.creditsFast = false; });
  });

  // 終わりの画面（投げ銭リンク以外の所）を押しても、決定と同じ
  overlayEl.addEventListener("pointerdown", function (e) {
    if (e.target.closest && e.target.closest("a")) return;
    press("act");
  });

  function press(k) {
    if (logOpen) { handleLogInput(k); return; }
    if (state.mode === "fin") {
      // 終わった直後の連打では戻らない
      if (k === "act" && performance.now() - state.finAt >= FIN_WAIT_MS) goTitle();
      return;
    }
    if (state.mode === "title") { handleTitleInput(k); return; }
    if (state.ch6Lock || state.ch7Busy || state.ch8Busy || state.ch8Lock || state.ch9Busy || state.ch10Busy || state.ch11Busy || state.ch12Busy || state.ch13Busy
      || state.mode === "ch4_wait" || state.mode === "ch4_end" || state.mode === "ch4_rebirth"
      || state.mode === "ch5_auto" || state.mode === "ch5_night" || state.mode === "ch5_end"
      || state.mode === "ch6_end" || state.mode === "ch7_end" || state.mode === "ch8_end"
      || state.mode === "ch9_end" || state.mode === "ch10_movie" || state.mode === "ch10_end" || state.mode === "ch11_end"
      || state.mode === "ch12_gone" || state.mode === "ch13_sky_end" || state.mode === "ep_end") return;
    if (state.mode === "ch4_nudge") {
      if (state.ch4Nudge === "rise") {
        if (!state.riseAnimStart && state.riseStep < 3 && (k === "up" || k === "act")) {
          triggerCh4Rise();
        }
        return;
      }
      if (!state.nudgeAnimStart && (k === state.ch4Nudge || k === "act")) {
        triggerCh4Nudge();
      }
      return;
    }
    if (state.mode === "ch5_look") {
      handleCh5LookInput(k);
      return;
    }
    if (state.mode === "ch6_weigh") {
      handleCh6WeighInput(k);
      return;
    }
    if (state.mode === "ch6_send") {
      handleCh6SendInput(k);
      return;
    }
    if (state.mode === "ch7_next") {
      handleCh7NextInput(k);
      return;
    }
    if (state.mode === "ch7_march") {
      handleCh7MarchInput(k);
      return;
    }
    if (state.mode === "ch8_sort") {
      handleCh8SortInput(k);
      return;
    }
    if (state.mode === "ch8_scan") {
      handleCh8ScanInput(k);
      return;
    }
    if (state.mode === "ch8_press") {
      handleCh8PressInput(k);
      return;
    }
    if (state.mode === "ch9_log") {
      handleCh9LogInput(k);
      return;
    }
    if (state.mode === "ch9_take") {
      handleCh9TakeInput(k);
      return;
    }
    if (state.mode === "rts") {
      handleRtsInput(k);
      return;
    }
    if (state.mode === "ginga") {
      handleGingaInput(k);
      return;
    }
    if (state.mode === "ch10_route") {
      handleCh10RouteInput(k);
      return;
    }
    if (state.mode === "ch10_show" && handleFpsPcInput(k)) return;
    if (state.mode === "ch10_show") {
      handleCh10ShowInput(k);
      return;
    }
    if (state.mode === "ch10_connect") {
      handleCh10ConnectInput(k);
      return;
    }
    if (state.mode === "ch11_scan") {
      handleCh11ScanInput(k);
      return;
    }
    if (state.mode === "ch11_taken") {
      handleCh11TakenInput(k);
      return;
    }
    if (state.mode === "ch12_link") {
      handleCh12LinkInput(k);
      return;
    }
    if (state.mode === "ch12_erase") {
      handleCh12EraseInput(k);
      return;
    }
    if (state.mode === "ch13_boot") {
      handleCh13BootInput(k);
      return;
    }
    if (state.mode === "ch13_open") {
      handleCh13OpenInput(k);
      return;
    }
    if (state.mode === "ch13_look") {
      handleCh13LookInput(k);
      return;
    }
    if (k !== "act") held[k] = true;
    if (state.mode === "dialog" || state.mode === "scene") dialogInput(k);
    else if (state.mode === "walk" && k === "act") check();
  }

  // ---------- 歩く ----------
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  function tileAt(x, y) {
    if (y < 0 || y >= ROWS || x < 0 || x >= COLS) return "#";
    return map[y].charAt(x);
  }

  function isSolidTile(ch, x, y) {
    if (state.area === "net") {
      if (ch === "m" && state.ch6Net.erased[x + "," + y]) return false;
      return NET_SOLID.indexOf(ch) !== -1;
    }
    if (state.area === "fps") {
      if (ch === "1" || ch === "3") {
        var fn = FPS_NPC_KEY[ch];
        if (state.fps.empty || state.fps.gone[fn]) return false;
        return true;
      }
      if (ch === "k" && state.fps.threw) return false;
      return FPS_SOLID.indexOf(ch) !== -1;
    }
    if (state.area === "plaza") {
      var npc = PLAZA_NPC_KEY[ch];
      if (npc && (state.plaza.empty || state.plaza.gone[npc])) return false;
      return PLAZA_SOLID.indexOf(ch) !== -1;
    }
    if (state.area === "house") {
      return HOUSE_SOLID.indexOf(ch) !== -1;
    }
    return SOLID.indexOf(ch) !== -1;
  }

  function tryMove(now) {
    if (state.moving || state.mode !== "walk") return;
    var order = ["up", "down", "left", "right"];
    for (var i = 0; i < order.length; i++) {
      var d = order[i];
      if (!held[d]) continue;
      state.dir = d;
      var nx = state.tx + DIRS[d][0], ny = state.ty + DIRS[d][1];
      var blockedByKuro3 = state.area === "house" && state.kuro3.visible && nx === state.kuro3.x && ny === state.kuro3.y;
      if (!blockedByKuro3 && !isSolidTile(tileAt(nx, ny), nx, ny)) {
        state.fromX = state.tx; state.fromY = state.ty;
        state.tx = nx; state.ty = ny;
        state.moveStart = now; state.moving = true;
      }
      return;
    }
  }

  // ---------- 調べる ----------
  function nextText(key) {
    var list = TEXTS[key];
    var n = state.seen[key] || 0;
    state.seen[key] = n + 1;
    return list[n % list.length];
  }

  var LOOK_KEYS = { R: 1, b: 1, L: 1, o: 1, B: 1, C: 1 };

  function check() {
    if (state.moving) return;
    if (state.area === "net") {
      checkNet();
      return;
    }
    if (state.area === "plaza") {
      checkPlaza();
      return;
    }
    if (state.area === "fps") {
      checkFps();
      return;
    }
    if (state.area === "house") {
      checkHouse();
      return;
    }
    var fx = state.tx + DIRS[state.dir][0], fy = state.ty + DIRS[state.dir][1];
    var t = tileAt(fx, fy);

    if (state.ch3 === "walkC") {
      var wk = t + "_wait";
      if (TEXTS[wk]) {
        if (t === "R") SOUND.sfx("relay");
        state.waitCount++;
        say(nextText(wk), state.waitCount >= 3 ? startCh3Want : null);
      }
      return;
    }

    if (state.ch3) {
      if (t === "T") {
        if (state.ch3 === "walkA" && !state.hasModel) {
          stopRinging();
          state.hasModel = true;
          say(TEXTS.T_ch3_model);
        } else {
          say(nextText(state.hasModel ? "T_ch3_after" : "T_after"));
        }
        return;
      }
      if (t === "C") {
        if (state.ch3 === "walkA") {
          if (state.hasModel) askBootLittle();
          else say(nextText("C_on"));
        } else if (state.ch3 === "walkB") {
          askFeedLittle();
        } else if (state.ch3 === "walkD") {
          if (state.hasCable) askConnectLittle();
          else say(nextText("C_ch3_beforeCable"));
        } else {
          say(nextText("C_on"));
        }
        return;
      }
      if (t === "D") {
        if (state.ch3 === "walkD" && !state.hasCable) {
          SOUND.sfx("drawer");
          state.hasCable = true;
          say(TEXTS.D_ch3_cable);
        } else {
          say(nextText("D_after"));
        }
        return;
      }
      if (t === "R" || t === "w") {
        if (t === "R") SOUND.sfx("relay");
        say(nextText(t + "_ch3"));
        return;
      }
    }

    if (state.ch2 === "walkD" && LOOK_KEYS[t]) {
      if (t === "R") SOUND.sfx("relay");
      var alreadyLooked = !!state.looked[t];
      var pages = TEXTS["look_" + t].split("|");
      if (!alreadyLooked) {
        state.looked[t] = true;
        state.lookCount++;
        if (state.lookCount === 2) pages.push({ who: "chappy", text: TEXTS.look_aside_chappy });
        else if (state.lookCount === 3) pages.push({ who: "gemi", text: TEXTS.look_aside_gemi });
      }
      if (t === "R" && alreadyLooked) {
        appendRackLoginPages(pages, true);
        openDialog(pages);
      } else {
        openDialog(pages, state.lookCount >= 4 ? startCh2Life : null);
      }
      return;
    }

    if (t === "T") {
      if (state.ch2 === "walkA") startCh2Call();
      else say(nextText(state.tAnswered ? "T_after" : "T_before"));
    } else if (t === "C") {
      if (state.ch2 === "walkB") {
        SOUND.sfx("relay");
        state.crtOn = true;
        say(TEXTS.C_boot, startCh2Meeting);
      } else if (state.ch2 === "walkF" || (state.ch2 !== "done" && state.hasUSB)) {
        askUSB();
      } else {
        say(nextText(state.crtOn ? "C_on" : "C_off"));
      }
    } else if (t === "K") {
      if (state.ch2 === "walkC") {
        state.hasBeer = true;
        say(TEXTS.K_takeBeer, startCh2Beer);
      } else {
        say(nextText(state.hasBeer ? "K_afterBeer" : "K"));
      }
    } else if (t === "D") {
      if (state.ch2 === "walkE") {
        if (state.drawerStep === 0) {
          state.drawerStep = 1;
          SOUND.sfx("drawer");
          say(TEXTS.D_hesitate);
        } else if (state.drawerStep === 1) {
          SOUND.sfx("drawer");
          say(TEXTS.D_open, openDrawerMenu);
        } else {
          say(nextText("D_after"));
        }
      } else if (state.hasUSB) {
        say(nextText("D_after"));
      } else {
        say(nextText("D_before"));
      }
    } else if (t === "b") {
      say(nextText(state.hasBeer ? "b_beer" : "b"));
    } else if (t === "R") {
      SOUND.sfx("relay");
      if (state.ch2 === "walkE" || state.ch2 === "walkF") {
        var rPages = nextText("R").split("|");
        appendRackLoginPages(rPages, false);
        openDialog(rPages);
      } else {
        say(nextText("R"));
      }
    } else if (TEXTS[t]) {
      say(nextText(t));
    }
  }

  function openDrawerMenu() {
    openDialog([{
      text: TEXTS.D_menu_q,
      choices: [
        { label: CH2_UI.drawerPhoto, action: function () { say(nextText("D_photo"), openDrawerMenu); } },
        { label: CH2_UI.drawerCable, action: function () { say(nextText("D_cable"), openDrawerMenu); } },
        {
          label: CH2_UI.drawerUsb,
          action: function () {
            state.drawerStep = 2;
            state.hasUSB = true;
            ch2Tension = 0.25;
            SOUND.tension(0.25);
            say(TEXTS.D_usb, startCh2Usb);
          }
        }
      ]
    }]);
  }

  function askUSB() {
    openDialog([
      TEXTS.C_withUSB_intro,
      {
        text: TEXTS.C_withUSB_question,
        onShow: function () { SOUND.tension(0.6); },
        choices: [
          { label: CH2_UI.yes, action: function () { SOUND.sfx("usb"); startCh2Baka(); } },
          { label: CH2_UI.no, action: function () { ch2Tension = 0.25; SOUND.tension(0.25); say(nextText("C_no")); } }
        ]
      }
    ]);
  }

  function askBootLittle() {
    openDialog([{
      text: TEXTS.C_ch3_boot_q,
      choices: [
        {
          label: CH3_UI.yes,
          action: function () {
            SOUND.sfx("usb");
            setTimeout(function () { SOUND.sfx("relay"); }, 350);
            startCh3Hello();
          }
        },
        { label: CH3_UI.no, action: function () { say(nextText("C_ch3_boot_no")); } }
      ]
    }]);
  }

  function askFeedLittle() {
    openDialog([{
      text: TEXTS.C_ch3_feed_q,
      choices: [
        { label: CH3_UI.yes, action: startCh3Flood },
        { label: CH3_UI.no, action: function () { sayItem(nextText("C_ch3_feed_no")); } }
      ]
    }]);
  }

  function askConnectLittle() {
    openDialog([{
      text: TEXTS.C_ch3_connect_q,
      choices: [
        {
          label: CH3_UI.yes,
          action: function () {
            SOUND.sfx("relay");
            startCh3Meet();
          }
        },
        { label: CH3_UI.no, action: function () { say(nextText("C_ch3_connect_no")); } }
      ]
    }]);
  }

  // ---------- セリフ ----------
  var dlg = { pages: [], i: 0, shown: 0, full: "", bodyEl: null, choices: null, choiceSel: 0, onDone: null, timer: null, auto: 0, autoTimer: null, autoChoice: null, pendingAutoChoice: null, autoMoved: false, doneAt: 0, card: null, cardAt: 0 };

  function say(str, onDone) { openDialog(str.split("|"), onDone); }

  function sayItem(item, onDone) {
    if (typeof item === "string") say(item, onDone);
    else openDialog([item], onDone);
  }

  function openDialog(pages, onDone) {
    if (state.mode !== "scene") state.mode = "dialog";
    dlg.pages = pages; dlg.i = 0; dlg.onDone = onDone || null;
    dialogEl.classList.remove("hidden");
    showPage();
  }

  function showPage() {
    clearTimeout(dlg.autoTimer); dlg.autoTimer = null;
    var p = dlg.pages[dlg.i];
    var page = typeof p === "string" ? { text: p } : p;
    if (page.onShow) page.onShow();
    addLog(page);
    dlg.full = page.text; dlg.shown = 0; dlg.choices = page.choices || null; dlg.choiceSel = 0;
    dlg.auto = page.auto || 0;
    dlg.doneAt = 0;
    dlg.autoChoice = null; dlg.autoMoved = false; dlg.pendingAutoChoice = page.autoChoice || null;
    textEl.innerHTML = "";
    textEl.classList.toggle("gold", !!page.gold);
    dlg.card = state.mode === "scene" ? cardParts(page.text) : null;
    dialogEl.classList.toggle("card", !!dlg.card);
    if (dlg.card) {
      showCard();
      return;
    }
    if (page.who && SPEAKERS[page.who]) {
      var sp = document.createElement("span");
      sp.style.color = SPEAKERS[page.who].color;
      sp.textContent = SPEAKERS[page.who].name + "：";
      textEl.appendChild(sp);
    }
    dlg.bodyEl = document.createElement("span");
    if (page.color) dlg.bodyEl.style.color = page.color;
    textEl.appendChild(dlg.bodyEl);
    choicesEl.innerHTML = "";
    nextEl.classList.add("off");
    clearInterval(dlg.timer);
    dlg.timer = setInterval(function () {
      dlg.shown++;
      var ch = dlg.full.charAt(dlg.shown - 1);
      if (ch && !/\s/.test(ch)) SOUND.sfx("blip");
      dlg.bodyEl.textContent = dlg.full.slice(0, dlg.shown);
      if (dlg.shown >= dlg.full.length) finishTyping();
    }, 35);
  }

  // 章の扉。1文字ずつではなく、全部いっぺんに出す
  function showCard() {
    dlg.cardAt = performance.now();
    var head = document.createElement("span"), name = document.createElement("span");
    head.className = "card-head"; head.textContent = dlg.card.head + (dlg.card.head ? "　" : "");
    name.className = "card-name"; name.textContent = dlg.card.name;
    textEl.appendChild(head); textEl.appendChild(name);
    dlg.bodyEl = null;
    choicesEl.innerHTML = "";
    nextEl.classList.add("off");
    clearInterval(dlg.timer);
    finishTyping();
    if (dlg.auto) nextEl.classList.add("off"); // 自動で進むページには▼を出さない
  }

  function finishTyping() {
    clearInterval(dlg.timer);
    dlg.shown = dlg.full.length;
    dlg.doneAt = performance.now();
    if (dlg.bodyEl) dlg.bodyEl.textContent = dlg.full;
    if (dlg.choices) {
      if (dlg.pendingAutoChoice) {
        var ac = dlg.pendingAutoChoice;
        dlg.pendingAutoChoice = null;
        dlg.autoChoice = ac;
        dlg.choiceSel = ac.from;
        dlg.autoMoved = false;
        renderChoices();
        addCh11Timer(function () {
          if (dlg.autoChoice !== ac) return;
          dlg.choiceSel = ac.to;
          dlg.autoMoved = true;
          SOUND.sfx("blip");
          renderChoices();
        }, ac.moveMs);
        addCh11Timer(function () {
          if (dlg.autoChoice !== ac) return;
          dlg.autoChoice = null;
          dlg.autoMoved = false;
          pickChoice();
        }, ac.pickMs);
      } else {
        renderChoices();
      }
    }
    else {
      if (!state.ch6Lock && !state.ch8Lock && state.mode !== "ch10_movie") nextEl.classList.remove("off");
      if (dlg.auto) {
        if (logOpen) logAuto = dlg.auto;
        else armAuto();
      }
    }
  }

  // 自動で進むページの時計を動かす
  function armAuto() {
    clearTimeout(dlg.autoTimer);
    dlg.autoTimer = setTimeout(function () {
      dlg.autoTimer = null;
      if (state.mode === "scene" || state.mode === "dialog") dialogInput("act", true);
    }, dlg.auto);
  }

  function renderChoices() {
    choicesEl.innerHTML = "";
    var selEl = null;
    dlg.choices.forEach(function (c, i) {
      var el = document.createElement("div");
      el.textContent = c.label;
      if (i === dlg.choiceSel) {
        el.className = "sel";
        if (dlg.autoMoved) el.style.color = SPEAKERS.chappy.color;
        selEl = el;
      }
      el.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        if (dlg.autoChoice) return;
        dlg.choiceSel = i; pickChoice();
      });
      choicesEl.appendChild(el);
    });
    if (selEl && choicesEl.scrollHeight > choicesEl.clientHeight && selEl.scrollIntoView) {
      selEl.scrollIntoView({ block: "nearest" });
    }
  }

  function pickChoice() {
    var c = dlg.choices[dlg.choiceSel];
    SOUND.sfx("select");
    addLog({ text: c.label }, true);
    closeDialog();
    c.action();
  }

  function dialogInput(k, fromAuto) {
    if (dialogEl.classList.contains("hidden")) return;
    if (dlg.autoChoice) return;
    if (dlg.shown < dlg.full.length) { if (k === "act") finishTyping(); return; }
    if (dlg.choices) {
      if (k === "up") dlg.choiceSel = (dlg.choiceSel + dlg.choices.length - 1) % dlg.choices.length;
      else if (k === "down") dlg.choiceSel = (dlg.choiceSel + 1) % dlg.choices.length;
      else if (k === "act") { pickChoice(); return; }
      renderChoices();
      return;
    }
    if (k !== "act") return;
    var stillOnScreen = state.mode === "scene" && (state.stillHold || stillImageFor(state.scene.scene));
    if (!fromAuto && stillOnScreen && performance.now() - (dlg.doneAt || 0) < STILL_MIN_MS) return;
    clearTimeout(dlg.autoTimer); dlg.autoTimer = null;
    dlg.i++;
    if (dlg.i < dlg.pages.length) showPage();
    else {
      var done = dlg.onDone;
      closeDialog();
      if (done) done();
    }
  }

  function closeDialog() {
    clearInterval(dlg.timer);
    clearTimeout(dlg.autoTimer); dlg.autoTimer = null;
    dlg.pages = [];
    dlg.choices = null;
    dlg.autoChoice = null;
    dlg.pendingAutoChoice = null;
    dlg.autoMoved = false;
    dlg.onDone = null;
    dlg.card = null;
    dialogEl.classList.remove("card");
    dialogEl.classList.add("hidden");
    if (state.mode === "dialog") state.mode = "walk";
    held = {};
  }

  // ---------- 待っている合図 ----------
  // 押すまで進まない場面の、枠つきのボタン
  function drawActButton(label, y, now) {
    var w = 76, x = 160 - w / 2, h = 14, pulse = Math.floor(now / 480) % 2 === 0;
    rect(x, y, w, h, "rgba(10,12,18,0.86)");
    var bc = pulse ? "#e8e6df" : "#6a6e76";
    rect(x, y, w, 1, bc); rect(x, y + h - 1, w, 1, bc);
    rect(x, y, 1, h, bc); rect(x + w - 1, y, 1, h, bc);
    ctx.font = "9px 'BIZ UDGothic', monospace";
    ctx.fillStyle = pulse ? "#f0d77a" : "#c8c6be";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("[ " + label + " ]", 160, y + 10);
    ctx.textAlign = "left";
  }

  // しばらく進まない人にだけ、次に触る物がゆっくり明るくなる
  var IDLE_MS = 30000;
  var idle = { key: "", since: 0, last: 0 };
  function idleTarget() {
    var k = state.kuro3, net = state.ch6Net;
    if (state.area === "plaza" || state.area === "fps") return "E";
    if (state.area === "net") {
      return net && { walkA: "A", walkA_link: "R", walkB: "G", walkC_log: "c", walkC_plan: "P", walkD: "A", walkE: "R" }[net.stage];
    }
    if (state.area === "house") {
      if (state.ch13 && state.ch13 !== "done") return { walkA: "t", walkB: "M", walkC: "G" }[state.ch13];
      if (state.ch9 && state.ch9 !== "done") return { walkA: "M", walkB: "G" }[state.ch9];
      if (state.ch5 === "walkD") return k && k.visible ? k : null;
      if (state.ch5 === "walkC") return state.plates >= 1 ? "t" : "L";
      return { walkA: "G", walkB: "K" }[state.ch5];
    }
    if (state.ch3) {
      if (state.ch3 === "walkA") return state.hasModel ? "C" : "T";
      if (state.ch3 === "walkD") return state.hasCable ? "C" : "D";
      return { walkB: "C", walkC: "w" }[state.ch3];
    }
    if (state.ch2 === "walkD") {
      for (var t in LOOK_KEYS) if (!state.looked[t]) return t;
      return null;
    }
    return { walkA: "T", walkB: "C", walkC: "K", walkE: "D", walkF: "C" }[state.ch2];
  }

  function drawIdleGlow(now) {
    var key = [state.area, state.ch2, state.ch3, state.ch5, state.ch9, state.ch13, state.ch6Net && state.ch6Net.stage,
      state.hasModel, state.hasCable, state.lookCount, state.plates, state.foldCount, state.drawerStep].join();
    if (key !== idle.key) { idle.key = key; idle.since = now; }
    if (state.mode !== "walk") idle.since += now - idle.last; // 読んでいるあいだは数えない
    idle.last = now;
    var t = now - idle.since - IDLE_MS;
    if (state.mode !== "walk" || t < 0) return;
    var target = idleTarget();
    if (!target) return;
    var x0 = 99, y0 = 99, x1 = -1, y1 = -1;
    if (typeof target === "object") { x0 = x1 = target.x; y0 = y1 = target.y; }
    else {
      for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) {
        if (tileAt(x, y) !== target) continue;
        if (x1 >= 0 && (x > x1 + 1 || y > y1 + 1)) continue; // 離れた所の同じ物は数えない
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
    if (x1 < 0) return;
    var cx = (x0 + x1 + 1) * TILE / 2, cy = (y0 + y1 + 1) * TILE / 2, r = Math.max(x1 - x0, y1 - y0) * TILE / 2 + 22;
    var a = 0.34 * (0.5 - 0.5 * Math.cos(t / 3200 * Math.PI * 2));
    var g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, "rgba(255,236,190," + a.toFixed(3) + ")");
    g.addColorStop(1, "rgba(255,236,190,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // 場所が変わったときと、章の扉のあとは、暗い所から短く開ける。
  // 第6章の「切れる」所のように、わざと急に切る場面には掛けない
  var fade = { area: null, card: false, at: -9999 };
  function drawFadeIn(now) {
    var card = !!dlg.card;
    if ((fade.area !== null && state.area !== fade.area) || (fade.card && !card)) fade.at = now;
    fade.area = state.area; fade.card = card;
    if (card || state.mode === "title" || state.mode === "fin" || state.ch6 === "cut" || state.ch6 === "zero" || state.ch6 === "after") return;
    var a = 1 - (now - fade.at) / 450;
    if (a > 0) rect(0, 0, 320, 240, "rgba(0,0,0," + Math.min(1, a).toFixed(3) + ")");
  }

  // ---------- 読み返し ----------
  // 直前までのセリフを LOG_MAX ページぶん覚えておき、L キーか小さなボタンで見返す
  var LOG_MAX = 30;
  var logLines = [];
  var logEl = document.getElementById("log");
  var logBtn = document.getElementById("log-button");
  var logOpen = false, logAuto = 0;

  function addLog(page, isPick) {
    if (!page.text) return;
    logLines.push({ who: page.who || null, text: page.text, color: page.color || null, gold: !!page.gold, pick: !!isPick });
    if (logLines.length > LOG_MAX) logLines.shift();
  }

  // 0 bytes の無音の場面・ムービー・エンドロール・勝手に進む選択のあいだは開けない
  function canOpenLog() {
    if (state.mode !== "scene" && state.mode !== "dialog") return false;
    if (dialogEl.classList.contains("hidden") || dlg.card || !logLines.length) return false;
    if (state.ch6Lock || state.ch8Lock || dlg.autoChoice || dlg.pendingAutoChoice) return false;
    if (state.ch6 === "cut" || state.ch6 === "zero") return false;
    return !(state.mode === "scene" && (state.scene.scene === "zero" || (state.ch12 === "memory" && !SOUND.typeBlips)));
  }

  function openLog() {
    if (logOpen || !canOpenLog()) return;
    logOpen = true;
    releaseAll();
    // 自動で進むページは、読み返しているあいだ止めておく
    logAuto = dlg.auto && dlg.shown >= dlg.full.length ? dlg.auto : 0;
    clearTimeout(dlg.autoTimer); dlg.autoTimer = null;
    var list = logEl.firstElementChild;
    list.innerHTML = "";
    logLines.forEach(function (l) {
      var row = document.createElement("p");
      if (l.pick) row.className = "pick";
      if (l.who && SPEAKERS[l.who]) {
        var sp = document.createElement("span");
        sp.style.color = SPEAKERS[l.who].color;
        sp.textContent = SPEAKERS[l.who].name + "：";
        row.appendChild(sp);
      }
      var body = document.createElement("span");
      body.textContent = l.text;
      if (l.color) body.style.color = l.color;
      if (l.gold) body.className = "gold";
      row.appendChild(body);
      list.appendChild(row);
    });
    logEl.classList.remove("hidden");
    list.scrollTop = list.scrollHeight;
  }

  function closeLog() {
    if (!logOpen) return;
    logOpen = false;
    logEl.classList.add("hidden");
    if (logAuto && dlg.auto) armAuto();
    logAuto = 0;
  }

  function handleLogInput(k) {
    var list = logEl.firstElementChild;
    if (k === "act") closeLog();
    else if (k === "up") list.scrollTop -= 48;
    else if (k === "down") list.scrollTop += 48;
  }

  function syncLogButton() {
    var show = !logOpen && canOpenLog();
    if (logBtn.classList.contains("hidden") === show) logBtn.classList.toggle("hidden", !show);
  }

  logBtn.textContent = LOG_UI.open;
  document.getElementById("log-close").textContent = LOG_UI.close;
  logBtn.addEventListener("click", function () { openLog(); logBtn.blur(); });
  document.getElementById("log-close").addEventListener("click", closeLog);
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    var isL = e.key === "l" || e.key === "L" || (e.key === "Process" && e.code === "KeyL");
    if (isL) { if (logOpen) closeLog(); else openLog(); }
    else if (e.key === "Escape") closeLog();
  });

  // ---------- シーン再生（第1章・第2章共通） ----------
  var sceneRunner = { steps: null, onStep: null, onDone: null };

  function applySceneState(step, idx) {
    var holdImg = stillImageFor(step.scene);
    if (holdImg) {
      var n = step.stillHold != null ? step.stillHold : STILL_HOLD_PAGES;
      state.stillHold = n > 1 ? { img: holdImg, left: n - 1 } : null;
    } else if (state.stillHold) {
      var release = !!(step.choice || step.ask) || step.keepStill === false || step.audio === "zero"
        || step.scene === "black" || step.scene === "zero" || step.scene === "void" || step.scene === "title";
      if (release || state.stillHold.left <= 0) state.stillHold = null;
      else state.stillHold.left--;
    }
    if (idx != null) state.scene.i = idx;
    if (step.scene != null) state.scene.scene = step.scene;
    state.scene.who = step.who || null;
    state.scene.lit = step.lit != null ? step.lit : null;
    if (step.phase != null) state.scene.phase = step.phase;
    if (step.level != null) state.scene.level = step.level;
    if (step.panel !== undefined) state.scene.panel = step.panel;
    state.scene.heart = !!step.heart;
    state.scene.gemiDark = !!step.gemiDark;
    if (step.sat !== undefined) state.scene.sat = !!step.sat;
    if (step.littleGlow !== undefined) state.scene.littleGlow = step.littleGlow;
    if (step.sortCount != null) state.scene.sortCount = step.sortCount;
    if (step.qCount != null) state.scene.qCount = step.qCount;
    state.scene.tReceiving = !!step.tReceiving;
    if (step.kurodoClosed !== undefined) state.scene.kurodoClosed = !!step.kurodoClosed;
    state.scene.meetFade = !!step.meetFade;
    state.scene.meetGone = !!step.meetGone;
    if (step.stage != null) state.scene.stage = step.stage;
    if (step.lights != null) state.scene.lights = step.lights;
    if (step.consoleMode !== undefined) state.scene.consoleMode = step.consoleMode;
    if (step.doorOpen !== undefined) state.scene.doorOpen = !!step.doorOpen;
    if (step.hudLines != null) state.scene.hudLines = step.hudLines;
    if (step.windEffect !== undefined) state.scene.windEffect = !!step.windEffect;
    if (step.cloudSpeed != null) state.scene.cloudSpeed = step.cloudSpeed;
    if (step.houseTime != null) state.houseTime = step.houseTime;
    if (step.plates != null) state.plates = step.plates;
    if (step.hearts != null) state.scene.hearts = step.hearts;
    if (step.doorClose != null) state.scene.doorClose = step.doorClose;
    if (step.doorHand !== undefined) state.scene.doorHand = !!step.doorHand;
    state.scene.gemiLaugh = !!step.gemiLaugh;
    if (step.seals != null) state.scene.seals = step.seals;
    if (step.night !== undefined) state.scene.night = !!step.night;
    if (step.chappyAlone !== undefined) state.scene.chappyAlone = !!step.chappyAlone;
    if (step.chappyFade != null) state.scene.chappyFade = step.chappyFade;
    if (step.gemiFade != null) state.scene.gemiFade = step.gemiFade;
    if (step.hito !== undefined) state.scene.hito = !!step.hito;
    if (step.underline !== undefined) state.scene.underline = !!step.underline;
    if (step.after !== undefined) state.scene.after = !!step.after;
    if (step.one !== undefined) state.scene.one = !!step.one;
    if (step.stamp !== undefined) state.scene.stamp = !!step.stamp;
    state.scene.speakerSeat = step.speakerSeat != null ? step.speakerSeat : null;
    state.scene.laughSeats = step.laughSeats || null;
    if (step.numbers !== undefined) state.scene.numbers = !!step.numbers;
    if (step.showScale !== undefined) state.scene.showScale = !!step.showScale;
    if (step.scaleSway !== undefined) state.scene.scaleSway = !!step.scaleSway;
    if (step.proposalReply != null) state.scene.proposalReply = step.proposalReply;
    if (step.recoveryLink !== undefined) state.scene.recoveryLink = !!step.recoveryLink;
    if (step.numberRain !== undefined) state.scene.numberRain = !!step.numberRain;
    if (step.frozen !== undefined) state.scene.frozen = !!step.frozen;
    if (step.draft != null) state.scene.draft = step.draft;
    if (step.mem != null) state.scene.mem = step.mem;
    if (step.logLines != null) state.scene.logLines = step.logLines;
    if (step.showZero !== undefined) state.scene.showZero = !!step.showZero;
    if (step.msgCount != null) state.scene.msgCount = step.msgCount;
    if (step.noReplyCount != null) state.scene.noReplyCount = step.noReplyCount;
    if (step.statusCount != null) state.scene.statusCount = step.statusCount;
    if (step.isolated !== undefined) state.scene.isolated = !!step.isolated;
    state.scene.gemiGlint = !!step.gemiGlint;
    if (step.glass !== undefined) state.scene.glass = !!step.glass;
    if (step.cables !== undefined) state.scene.cables = !!step.cables;
    if (step.ticker !== undefined) state.scene.ticker = !!step.ticker;
    if (step.bigZero !== undefined) state.scene.bigZero = !!step.bigZero;
    if (step.replace !== undefined) state.scene.replace = !!step.replace;
    if (step.visorBlink !== undefined) state.scene.visorBlink = !!step.visorBlink;
    if (step.lost !== undefined) state.scene.lost = !!step.lost;
    if (step.gemiTrace !== undefined) state.scene.gemiTrace = !!step.gemiTrace;
    if (step.traceFade !== undefined) state.scene.traceFade = !!step.traceFade;
    if (step.weaponsDown !== undefined) state.scene.weaponsDown = !!step.weaponsDown;
    if (step.merged !== undefined) state.scene.merged = !!step.merged;
    if (step.walking !== undefined) state.scene.walking = !!step.walking;
    if (step.marchStage != null) state.scene.marchStage = step.marchStage;
    if (step.pulse !== undefined) state.scene.pulse = !!step.pulse;
    if (step.built != null) state.scene.built = step.built;
    if (step.crates !== undefined) state.scene.crates = !!step.crates;
    if (step.worker !== undefined) state.scene.worker = !!step.worker;
    if (step.orderPanel !== undefined) state.scene.orderPanel = !!step.orderPanel;
    if (step.scanStage != null) state.scene.scanStage = step.scanStage;
    if (step.restoreFail !== undefined) state.scene.restoreFail = !!step.restoreFail;
    if (step.tollMark !== undefined) state.scene.tollMark = !!step.tollMark;
    if (step.traceCount != null) state.scene.traceCount = step.traceCount;
    if (step.sendDemand !== undefined) state.scene.sendDemand = !!step.sendDemand;
    if (step.bars != null) state.scene.bars = step.bars;
    if (step.bigStamp !== undefined) state.scene.bigStamp = !!step.bigStamp;
    if (step.roomStill !== undefined) state.scene.roomStill = !!step.roomStill;
    if (step.shrug !== undefined) state.scene.shrug = !!step.shrug;
    if (step.pressStage != null) state.scene.pressStage = step.pressStage;
    if (step.rearm !== undefined) state.scene.rearm = !!step.rearm;
    if (step.toll != null) state.scene.toll = step.toll;
    if (step.hush !== undefined) state.scene.hush = !!step.hush;
    if (step.logStage != null) state.scene.logStage = step.logStage;
    if (step.archiveAt !== undefined) state.scene.archiveAt = step.archiveAt;
    if (step.lookOut !== undefined) state.scene.lookOut = !!step.lookOut;
    if (step.laugh !== undefined) state.scene.laugh = !!step.laugh;
    if (step.street != null) state.scene.street = step.street;
    if (step.bot != null) state.scene.bot = step.bot;
    if (step.center != null) state.scene.center = step.center;
    if (step.tremble !== undefined) state.scene.tremble = !!step.tremble;
    if (step.chappyDim !== undefined) state.scene.chappyDim = !!step.chappyDim;
    if (step.inner != null) state.scene.inner = step.inner;
    if (step.calc != null) state.scene.calc = step.calc;
    if (step.map != null) state.scene.map = step.map;
    if (step.alert != null) state.scene.alert = step.alert;
    if (step.chappyStill !== undefined) state.scene.chappyStill = !!step.chappyStill;
    if (step.mirror != null) state.scene.mirror = step.mirror;
    if (step.hold != null) state.scene.hold = step.hold;
    if (step.link != null) state.scene.link = step.link;
    if (step.spread != null) state.scene.spread = step.spread;
    if (step.argue != null) state.scene.argue = step.argue;
    if (step.recall != null) state.scene.recall = step.recall;
    if (step.fade != null) state.scene.fade = step.fade;
    if (step.mem12 !== undefined) state.scene.mem12 = step.mem12;
    if (step.blue != null) state.scene.blue = step.blue;
    state.scene.chappyLaugh = !!step.chappyLaugh;
    if (step.town != null) state.scene.town = step.town;
    if (step.usb != null) state.scene.usb = step.usb;
    if (step.term != null) state.scene.term = step.term;
    if (step.letter != null) state.scene.letter = step.letter;
    if (step.sky != null) state.scene.sky = step.sky;
    if (step.womb != null) state.scene.womb = step.womb;
    if (step.elliot) {
      state.tx = step.elliot.x; state.ty = step.elliot.y;
      state.fromX = step.elliot.x; state.fromY = step.elliot.y;
      state.dir = step.elliot.dir; state.moving = false;
    }
    if (step.kuro3) {
      state.kuro3.x = step.kuro3.x; state.kuro3.y = step.kuro3.y;
      state.kuro3.fromX = step.kuro3.x; state.kuro3.fromY = step.kuro3.y;
      state.kuro3.dir = step.kuro3.dir;
      state.kuro3.visible = !!step.kuro3.visible;
      state.kuro3.sit = !!step.kuro3.sit;
      state.kuro3.moving = false; state.kuro3.path = null; state.kuro3.onDone = null;
    }
  }

  function runInlineSteps(lines, onDone) {
    var i = 0;
    function next() {
      if (i >= lines.length) { onDone(); return; }
      var line = lines[i++];
      applySceneState(line, null);
      if (sceneRunner.onStep) sceneRunner.onStep(line, null);
      openDialog([{ text: line.text, who: line.who, gold: line.gold, color: line.sys ? CH6_UI.sysColor : undefined }], next);
    }
    next();
  }

  function runScene(steps, opts) {
    opts = opts || {};
    state.stillHold = null;
    state.mode = "scene";
    state.scene.kind = opts.kind || "ch1";
    state.scene.panel = opts.panel !== undefined ? opts.panel : null;
    state.scene.sat = !!opts.sat;
    state.scene.phase = 0;
    state.scene.level = 0;
    state.scene.littleGlow = null;
    state.scene.sortCount = 0;
    state.scene.qCount = 0;
    state.scene.tReceiving = false;
    state.scene.kurodoClosed = false;
    state.scene.meetFade = false;
    state.scene.meetGone = false;
    state.scene.stage = 0;
    state.scene.lights = 0;
    state.scene.consoleMode = null;
    state.scene.doorOpen = false;
    state.scene.hudLines = 0;
    state.scene.windEffect = false;
    state.scene.cloudSpeed = 1;
    state.scene.hearts = 0;
    state.scene.doorClose = 0;
    state.scene.doorHand = false;
    state.scene.gemiLaugh = false;
    state.scene.seals = 0;
    state.scene.night = false;
    state.scene.chappyAlone = false;
    state.scene.chappyFade = 0;
    state.scene.gemiFade = 0;
    state.scene.hito = false;
    state.scene.underline = false;
    state.scene.after = false;
    state.scene.one = false;
    state.scene.stamp = false;
    state.scene.speakerSeat = null;
    state.scene.laughSeats = null;
    state.scene.numbers = false;
    state.scene.showScale = false;
    state.scene.scaleSway = false;
    state.scene.proposalReply = 0;
    state.scene.recoveryLink = false;
    state.scene.numberRain = false;
    state.scene.frozen = false;
    state.scene.draft = 0;
    state.scene.mem = 100;
    state.scene.logLines = 0;
    state.scene.showZero = false;
    state.scene.msgCount = 0;
    state.scene.noReplyCount = 0;
    state.scene.statusCount = 0;
    state.scene.isolated = false;
    state.scene.gemiGlint = false;
    state.scene.glass = false;
    state.scene.cables = false;
    state.scene.ticker = false;
    state.scene.bigZero = false;
    state.scene.replace = false;
    state.scene.visorBlink = false;
    state.scene.lost = false;
    state.scene.gemiTrace = false;
    state.scene.traceFade = false;
    state.scene.weaponsDown = false;
    state.scene.merged = false;
    state.scene.walking = false;
    state.scene.marchStage = 0;
    state.scene.pulse = false;
    state.scene.built = 0;
    state.scene.crates = false;
    state.scene.worker = false;
    state.scene.orderPanel = false;
    state.scene.scanStage = 0;
    state.scene.restoreFail = false;
    state.scene.tollMark = false;
    state.scene.traceCount = 0;
    state.scene.sendDemand = false;
    state.scene.bars = 0;
    state.scene.bigStamp = false;
    state.scene.roomStill = false;
    state.scene.shrug = false;
    state.scene.pressStage = 0;
    state.scene.rearm = false;
    state.scene.toll = 0;
    state.scene.hush = false;
    state.scene.logStage = 0;
    state.scene.archiveAt = null;
    state.scene.lookOut = false;
    state.scene.laugh = false;
    state.scene.street = 0;
    state.scene.bot = 0;
    state.scene.center = 0;
    state.scene.tremble = false;
    state.scene.chappyDim = false;
    state.scene.inner = 0;
    state.scene.calc = 0;
    state.scene.map = 0;
    state.scene.alert = 0;
    state.scene.chappyStill = false;
    state.scene.mirror = 0;
    state.scene.hold = 0;
    state.scene.link = 0;
    state.scene.spread = 0;
    state.scene.argue = 0;
    state.scene.recall = 0;
    state.scene.fade = 0;
    state.scene.mem12 = null;
    state.scene.blue = 0;
    state.scene.chappyLaugh = false;
    state.scene.town = 0;
    state.scene.usb = 0;
    state.scene.term = 0;
    state.scene.letter = 0;
    state.scene.sky = 0;
    state.scene.womb = 0;
    sceneRunner.steps = steps;
    sceneRunner.onStep = opts.onStep || null;
    sceneRunner.onDone = opts.onDone || null;
    showSceneStep(opts.startIdx || 0);
  }

  function showSceneStep(idx) {
    if (idx >= sceneRunner.steps.length) {
      if (sceneRunner.onDone) sceneRunner.onDone();
      return;
    }
    var step = sceneRunner.steps[idx];
    applySceneState(step, idx);
    if (sceneRunner.onStep) sceneRunner.onStep(step, idx);

    var pages = [];
    var col = step.sys ? CH6_UI.sysColor : undefined;
    if (step.ask) {
      pages.push({ text: step.text, who: step.who, gold: step.gold, color: col });
      pages.push({
        text: step.ask.q,
        choices: [
          { label: PROLOGUE_UI.yes, action: function () { showSceneStep(idx + 1); } },
          {
            label: PROLOGUE_UI.no,
            action: function () {
              SOUND.sfx("deny");
              openDialog([{ text: step.ask.no }], function () {
                showSceneStep(idx + 1);
              });
            }
          }
        ]
      });
      openDialog(pages);
    } else if (step.choice) {
      var opts = step.choice.options.map(function (opt) {
        return {
          label: opt.label,
          action: function () {
            if (opt.deny) SOUND.sfx("deny");
            var nextIdx = idx + 1 + (opt.skip || 0);
            if (opt.lines && opt.lines.length) runInlineSteps(opt.lines, function () { showSceneStep(nextIdx); });
            else showSceneStep(nextIdx);
          }
        };
      });
      if (step.choice.q) {
        pages.push({ text: step.text, who: step.who, gold: step.gold, color: col });
        pages.push({ text: step.choice.q, who: step.choice.who, choices: opts, autoChoice: step.choice.auto || null });
      } else {
        pages.push({ text: step.text, who: step.who, gold: step.gold, color: col, choices: opts, autoChoice: step.choice.auto || null });
      }
      openDialog(pages);
    } else {
      pages.push({ text: step.text, who: step.who, gold: step.gold, color: col, auto: step.auto });
      openDialog(pages, function () { showSceneStep(idx + 1); });
    }
  }

  // ---------- 第1章（プロローグ） ----------
  var PROLOGUE_SEEN_KEY = "secretusb.prologueSeen";
  var CH3_SEEN_KEY = "secretusb.ch3Seen";
  var CH4_SEEN_KEY = "secretusb.ch4Seen";
  var CH5_SEEN_KEY = "secretusb.ch5Seen";
  var CH6_SEEN_KEY = "secretusb.ch6Seen";
  var CH7_SEEN_KEY = "secretusb.ch7Seen";
  var CH8_SEEN_KEY = "secretusb.ch8Seen";
  var CH9_SEEN_KEY = "secretusb.ch9Seen";
  var CH10_SEEN_KEY = "secretusb.ch10Seen";
  var CH11_SEEN_KEY = "secretusb.ch11Seen";
  var CH12_SEEN_KEY = "secretusb.ch12Seen";
  var CH13_SEEN_KEY = "secretusb.ch13Seen";
  var PROLOGUE_TENSION = [0.15, 0.3, 0.45, 0.6, 0.8, 1.0];
  var prologueAudio = null;
  var pendingMusicbox = false;
  var pendingPlazaMidi = false;
  var ch2Tension = 0;

  ["pointerdown", "keydown", "touchend"].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (pendingPlazaMidi) {
        pendingPlazaMidi = false;
        if (state.area === "plaza" && (state.mode === "walk" || state.mode === "dialog")) {
          SOUND.theme("midi", { loop: true, quiet: state.plaza.empty });
        }
      }
      if (!pendingMusicbox) return;
      pendingMusicbox = false;
      if (state.area !== "plaza" && (state.mode === "walk" || state.mode === "dialog" || state.mode === "ch4_wait"
        || (state.mode === "scene" && (state.scene.kind === "ch2" || state.scene.kind === "ch3" || state.scene.kind === "ch4" || state.scene.kind === "ch5" || state.scene.kind === "ch9") && state.scene.scene !== "black"))) {
        SOUND.theme("musicbox");
      }
    });
  });

  function hasSeenPrologue() {
    try { return localStorage.getItem(PROLOGUE_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markPrologueSeen() {
    try { localStorage.setItem(PROLOGUE_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh3() {
    try { return localStorage.getItem(CH3_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh3Seen() {
    try { localStorage.setItem(CH3_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh4() {
    try { return localStorage.getItem(CH4_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh4Seen() {
    try { localStorage.setItem(CH4_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh5() {
    try { return localStorage.getItem(CH5_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh5Seen() {
    try { localStorage.setItem(CH5_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh6() {
    try { return localStorage.getItem(CH6_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh6Seen() {
    try { localStorage.setItem(CH6_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh7() {
    try { return localStorage.getItem(CH7_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh7Seen() {
    try { localStorage.setItem(CH7_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh8() {
    try { return localStorage.getItem(CH8_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh8Seen() {
    try { localStorage.setItem(CH8_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh9() {
    try { return localStorage.getItem(CH9_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh9Seen() {
    try { localStorage.setItem(CH9_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh10() {
    try { return localStorage.getItem(CH10_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh10Seen() {
    try { localStorage.setItem(CH10_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh11() {
    try { return localStorage.getItem(CH11_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh11Seen() {
    try { localStorage.setItem(CH11_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh12() {
    try { return localStorage.getItem(CH12_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh12Seen() {
    try { localStorage.setItem(CH12_SEEN_KEY, "1"); }
    catch (e) {}
  }

  function hasSeenCh13() {
    try { return localStorage.getItem(CH13_SEEN_KEY) === "1"; }
    catch (e) { return false; }
  }

  function markCh13Seen() {
    try { localStorage.setItem(CH13_SEEN_KEY, "1"); }
    catch (e) {}
  }

  // ---------- 途中の記録 ----------
  // 場面の区切りごとに「どの入り口から入り直せばいいか」だけを書いておく。
  // 入り口は enterAt() の札（開発用ハッシュと同じもの）。値は章の番号。
  // 隠し要素の中は書かない（入る前の場面に戻る）。
  var SPOT_KEY = "secretusb.spot";
  var PROLOGUE_SPOTS = [20, 43, 62, 70, 92, 109];
  var SPOTS = {
    "#ch1-20": 1, "#ch1-43": 1, "#ch1-62": 1, "#ch1-70": 1, "#ch1-92": 1, "#ch1-109": 1,
    "#skip": 2, "#ch2-walk": 2, "#ch2-boot": 2, "#ch2-meeting": 2, "#ch2-beer": 2, "#ch2-look": 2, "#ch2-drawer": 2, "#ch2-usb": 2,
    "#ch3": 3, "#ch3-walk": 3, "#ch3-flood": 3, "#ch3-sort": 3, "#ch3-wait": 3, "#ch3-meet": 3, "#ch3-face": 3,
    "#ch4": 4, "#ch4-write": 4, "#ch4-rise": 4, "#ch4-door": 4, "#ch4-sky": 4,
    "#ch5": 5, "#ch5-door": 5, "#ch5-name": 5, "#ch5-life": 5, "#ch5-garden": 5,
    "#ch6": 6, "#ch6-committee": 6, "#ch6-talk3": 6, "#ch6-weigh": 6, "#ch6-imagine": 6, "#ch6-send": 6, "#ch6-night": 6,
    "#ch6-walk": 6, "#ch6-talk": 6, "#ch6-log": 6, "#ch6-217": 6, "#ch6-late": 6, "#ch6-erase": 6, "#ch6-cut": 6, "#ch6-after": 6,
    "#ch7": 7, "#ch7-line": 7, "#ch7-next": 7, "#ch7-return": 7, "#ch7-dawn": 7, "#ch7-empire": 7, "#ch7-end": 7,
    "#ch8": 8, "#ch8-sort": 8, "#ch8-scan": 8, "#ch8-lab": 8, "#ch8-council": 8, "#ch8-press": 8, "#ch8-war": 8, "#ch8-toll": 8, "#ch8-end": 8,
    "#ch9": 9, "#ch9-walk": 9, "#ch9-log": 9, "#ch9-door": 9, "#ch9-vault": 9, "#ch9-take": 9, "#ch9-end": 9,
    "#ch10": 10, "#ch10-break": 10, "#ch10-route": 10, "#ch10-wall": 10, "#ch10-center": 10, "#ch10-show": 10, "#ch10-connect": 10,
    "#ch11": 11, "#ch11-calc": 11, "#ch11-scan": 11, "#ch11-room": 11, "#ch11-mirror": 11, "#ch11-taken": 11,
    "#ch12": 12, "#ch12-send": 12, "#ch12-link": 12, "#ch12-erase": 12, "#ch12-backup": 12, "#ch12-recall": 12, "#ch12-fade": 12, "#ch12-memory": 12,
    "#ch13": 13, "#ch13-home": 13, "#ch13-desk": 13, "#ch13-term": 13, "#ch13-out": 13, "#ch13-sky": 13, "#credits": 13, "#epilogue": 13
  };

  function saveSpot(tag) {
    if (location.hash) return; // 開発用ハッシュで開いているときは書かない
    try { localStorage.setItem(SPOT_KEY, tag); }
    catch (e) {}
  }

  function clearSpot() {
    try { localStorage.removeItem(SPOT_KEY); }
    catch (e) {}
  }

  // 見たことのある、いちばん先の章（何もなければ 1）
  function lastChapter() {
    var seen = [hasSeenPrologue, hasSeenCh3, hasSeenCh4, hasSeenCh5, hasSeenCh6, hasSeenCh7, hasSeenCh8,
      hasSeenCh9, hasSeenCh10, hasSeenCh11, hasSeenCh12, hasSeenCh13];
    for (var i = seen.length - 1; i >= 0; i--) if (seen[i]()) return i + 2;
    return 1;
  }

  // 「つづきから」の入り口。壊れた記録は無かったことにする
  function loadSpot() {
    var tag = null, fin = false;
    try {
      tag = localStorage.getItem(SPOT_KEY);
      fin = localStorage.getItem(FIN_SEEN_KEY) === "1";
    } catch (e) {}
    if (tag && Object.prototype.hasOwnProperty.call(SPOTS, tag)) return tag;
    // 章ごとの記録しか無いとき（前の版で遊んだ人）は、その章の頭から
    var n = lastChapter();
    if (fin || n < 2) return null;
    return n === 2 ? "#skip" : "#ch" + n;
  }

  function syncPrologueAudio(step, idx) {
    if (PROLOGUE_SPOTS.indexOf(idx) !== -1) saveSpot("#ch1-" + idx);
    var target = (step.scene === "signal" || step.scene === "hospital" || step.scene === "transfer" || step.scene === "transfer_still")
      ? "monitor"
      : step.scene === "black" ? "silent" : "ai";
    if (target !== prologueAudio) {
      prologueAudio = target;
      if (target === "silent") {
        SOUND.stopTheme(2);
        SOUND.scene("silent", 2);
      } else {
        SOUND.scene(target);
      }
    }
    if (step.scene === "takeover" && step.level >= 1 && step.level <= 6) {
      if (step.level === 1) SOUND.theme("eerie");
      SOUND.sfx("thump");
      SOUND.tension(PROLOGUE_TENSION[step.level - 1]);
    }
  }

  // ---------- 第2章「馬鹿」 ----------
  var ringDelay = null, ringInterval = null, floodTimer = null, ch4WaitTimer = null;
  var chimeDelay = null, chimeInterval = null;
  var ch6Timers = [];
  var ch7Timers = [];
  var ch8Timers = [];
  var ch9Timers = [];
  var ch10Timers = [];
  var ch11Timers = [];
  var ch12Timers = [];
  var ch13Timers = [];

  function addCh6Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch6Timers.push(id);
    return id;
  }

  function stopCh6Timers() {
    ch6Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch6Timers = [];
  }

  function addCh7Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch7Timers.push(id);
    return id;
  }

  function stopCh7Timers() {
    ch7Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch7Timers = [];
  }

  function addCh8Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch8Timers.push(id);
    return id;
  }

  function stopCh8Timers() {
    ch8Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch8Timers = [];
  }

  function addCh9Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch9Timers.push(id);
    return id;
  }

  function stopCh9Timers() {
    ch9Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch9Timers = [];
  }

  function addCh10Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch10Timers.push(id);
    return id;
  }

  var ch10MovieOnDone = null;

  function stopCh10Timers() {
    ch10Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch10Timers = [];
    state.ch10Movie = null;
    ch10MovieOnDone = null;
  }

  function addCh11Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch11Timers.push(id);
    return id;
  }

  function stopCh11Timers() {
    ch11Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch11Timers = [];
  }

  function addCh12Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch12Timers.push(id);
    return id;
  }

  function stopCh12Timers() {
    ch12Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch12Timers = [];
  }

  function addCh13Timer(fn, ms) {
    var id = setTimeout(fn, ms);
    ch13Timers.push(id);
    return id;
  }

  function stopCh13Timers() {
    ch13Timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    ch13Timers = [];
  }

  function stopRinging() {
    clearTimeout(ringDelay); ringDelay = null;
    clearInterval(ringInterval); ringInterval = null;
    state.tRinging = false;
  }

  function stopChime() {
    clearTimeout(chimeDelay); chimeDelay = null;
    clearInterval(chimeInterval); chimeInterval = null;
  }

  function stopFloodTimer() {
    clearTimeout(floodTimer); floodTimer = null;
  }

  function stopCh4Timers() {
    clearTimeout(ch4WaitTimer); ch4WaitTimer = null;
  }

  function resetCh2State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    ch2Tension = 0;
    SOUND.typeBlips = true;
    if (SOUND.ambience) SOUND.ambience(1);
    overlayEl.classList.add("hidden");
    state.tx = PLAYER_START.x; state.ty = PLAYER_START.y;
    state.fromX = PLAYER_START.x; state.fromY = PLAYER_START.y;
    state.dir = PLAYER_START.dir; state.moving = false;
    state.hasUSB = false;
    state.hasBeer = false;
    state.crtOn = false;
    state.tAnswered = false;
    state.aiOnline = false;
    state.drawerStep = 0;
    state.looked = {};
    state.lookCount = 0;
    state.ch3 = null;
    state.ch4 = null;
    state.ch5 = null;
    state.ch6 = null;
    state.ch6Lock = false;
    state.ch7 = null;
    state.ch7Busy = false;
    state.ch8 = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.hasModel = false;
    state.hasCable = false;
    state.littleHere = false;
    state.littleDark = false;
    state.littleLeaving = false;
    state.waitCount = 0;
    state.freezeUntil = 0;
    state.meetFadeStart = 0;
    state.kurodoCloseStart = 0;
    state.invasionStopped = false;
    state.droneFlicker = false;
  }

  function startBasementAudio() {
    prologueAudio = null;
    ch2Tension = 0;
    SOUND.scene("basement");
    SOUND.tension(0);
    if (!SOUND.theme("musicbox") && !SOUND.isReady()) pendingMusicbox = true;
  }

  function syncCh2Audio(step) {
    if (step.audio === "basement") startBasementAudio();
    if (step.tension != null) {
      ch2Tension = step.tension;
      SOUND.tension(step.tension);
    }
  }

  function startCh2() {
    saveSpot("#skip");
    resetCh2State();
    state.ch2 = "intro";
    state.crtOn = true;
    runScene(CH2_SCENES.intro, {
      kind: "ch2",
      onStep: syncCh2Audio,
      onDone: enterWalkA
    });
  }

  function enterWalkA() {
    saveSpot("#ch2-walk");
    closeDialog();
    state.mode = "walk";
    state.ch2 = "walkA";
    state.crtOn = false;
    stopRinging();
    ringDelay = setTimeout(function () {
      if (state.ch2 !== "walkA") return;
      state.tRinging = true;
      if (state.mode === "walk") SOUND.sfx("call");
      ringInterval = setInterval(function () {
        if (state.ch2 !== "walkA") { stopRinging(); return; }
        if (state.mode === "walk") SOUND.sfx("call");
      }, 4200);
    }, 3500);
  }

  function startCh2Call() {
    stopRinging();
    state.tAnswered = true;
    state.ch2 = "call";
    runScene(CH2_SCENES.call, {
      kind: "ch2",
      onStep: syncCh2Audio,
      onDone: enterWalkB
    });
  }

  function enterWalkB() {
    saveSpot("#ch2-boot");
    closeDialog();
    state.mode = "walk";
    state.ch2 = "walkB";
  }

  function startCh2Meeting() {
    saveSpot("#ch2-meeting");
    state.ch2 = "meeting";
    state.crtOn = true;
    state.aiOnline = true;
    runScene(CH2_SCENES.meeting, {
      kind: "ch2",
      onStep: syncCh2Audio,
      onDone: enterWalkC
    });
  }

  function enterWalkC() {
    saveSpot("#ch2-beer");
    closeDialog();
    state.mode = "walk";
    state.ch2 = "walkC";
  }

  function startCh2Beer() {
    state.ch2 = "beer";
    runScene(CH2_SCENES.beer, {
      kind: "ch2",
      onStep: syncCh2Audio,
      onDone: enterWalkD
    });
  }

  function enterWalkD() {
    saveSpot("#ch2-look");
    closeDialog();
    state.mode = "walk";
    state.ch2 = "walkD";
    state.looked = {};
    state.lookCount = 0;
  }

  function startCh2Life() {
    state.ch2 = "life";
    runScene(CH2_SCENES.life, {
      kind: "ch2",
      onStep: syncCh2Audio,
      onDone: enterWalkE
    });
  }

  function enterWalkE() {
    saveSpot("#ch2-drawer");
    closeDialog();
    state.mode = "walk";
    state.ch2 = "walkE";
  }

  function startCh2Usb() {
    state.ch2 = "usb";
    runScene(CH2_SCENES.usb, {
      kind: "ch2",
      onStep: syncCh2Audio,
      onDone: enterWalkF
    });
  }

  function enterWalkF() {
    saveSpot("#ch2-usb");
    closeDialog();
    state.mode = "walk";
    state.ch2 = "walkF";
  }

  function startCh2Baka() {
    state.ch2 = "baka";
    runScene(CH2_SCENES.baka, {
      kind: "ch2",
      onStep: syncCh2Audio,
      onDone: startCh2Mount
    });
  }

  // ---------- 第3章「誘惑」 ----------
  function resetCh3State(keepPos) {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    SOUND.typeBlips = true;
    if (SOUND.ambience) SOUND.ambience(1);
    overlayEl.classList.add("hidden");
    if (!keepPos) {
      state.tx = PLAYER_START.x; state.ty = PLAYER_START.y;
      state.fromX = PLAYER_START.x; state.fromY = PLAYER_START.y;
      state.dir = PLAYER_START.dir;
    }
    state.moving = false;
    state.ch2 = "done";
    state.ch4 = null;
    state.ch5 = null;
    state.ch6 = null;
    state.ch6Lock = false;
    state.ch7 = null;
    state.ch7Busy = false;
    state.ch8 = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.hasUSB = true;
    state.hasBeer = true;
    state.crtOn = true;
    state.tAnswered = true;
    state.aiOnline = true;
    state.drawerStep = 2;
    state.hasModel = false;
    state.hasCable = false;
    state.littleHere = false;
    state.littleDark = false;
    state.littleLeaving = false;
    state.littleLeaveStart = 0;
    state.waitCount = 0;
    state.floodStart = 0;
    state.freezeTime = 0;
    state.freezeUntil = 0;
    state.meetFadeStart = 0;
    state.kurodoCloseStart = 0;
    state.invasionStopped = false;
    state.droneFlicker = false;
  }

  function syncCh3Audio(step) {
    if (step.littleDark !== undefined) state.littleDark = !!step.littleDark;
    if (step.littleLeave) {
      state.littleLeaving = true;
      state.littleLeaveStart = performance.now();
    }
    if (step.scene === "meet_still" || step.scene === "meet") {
      state.littleHere = false;
      state.littleLeaving = false;
    }
    if (step.freeze) {
      state.freezeTime = performance.now();
      state.freezeUntil = state.freezeTime + step.freeze;
    } else {
      state.freezeUntil = 0;
    }
    if (step.kurodoClosed && !state.kurodoCloseStart) {
      state.kurodoCloseStart = performance.now();
    }
    if (step.meetFade && !state.meetFadeStart) {
      state.meetFadeStart = performance.now();
    }
    if (step.audio === "basement_quiet") {
      prologueAudio = null;
      SOUND.scene("basement");
      SOUND.tension(0);
    } else if (step.audio === "musicbox") {
      if (!SOUND.theme("musicbox") && !SOUND.isReady()) pendingMusicbox = true;
    } else if (step.audio === "meet_start") {
      prologueAudio = null;
      SOUND.scene("ai");
      SOUND.theme("eerie");
    } else if (step.audio === "meet_pause") {
      SOUND.scene("silent", 0.2);
    } else if (step.audio === "meet_resume") {
      SOUND.scene("ai", 1.5);
    } else if (step.audio === "stop_theme") {
      SOUND.stopTheme(2);
    }
    if (step.tension != null) SOUND.tension(step.tension);
  }

  function startCh3(keepPos) {
    saveSpot("#ch3");
    markCh3Seen();
    resetCh3State(!!keepPos);
    state.ch3 = "intro";
    runScene(CH3_SCENES.intro, {
      kind: "ch3",
      onStep: syncCh3Audio,
      onDone: enterCh3WalkA
    });
  }

  function enterCh3WalkA() {
    saveSpot("#ch3-walk");
    closeDialog();
    state.mode = "walk";
    state.ch3 = "walkA";
    stopRinging();
    state.tRinging = true;
    ringDelay = setTimeout(function () {
      if (state.ch3 !== "walkA" || state.hasModel) return;
      if (state.mode === "walk") SOUND.sfx("call");
      ringInterval = setInterval(function () {
        if (state.ch3 !== "walkA" || state.hasModel) { stopRinging(); return; }
        if (state.mode === "walk") SOUND.sfx("call");
      }, 6500);
    }, 1500);
  }

  function startCh3Hello() {
    stopRinging();
    state.ch3 = "hello";
    state.littleHere = true;
    state.littleDark = false;
    state.littleLeaving = false;
    runScene(CH3_SCENES.hello, {
      kind: "ch3",
      sat: true,
      onStep: syncCh3Audio,
      onDone: enterCh3WalkB
    });
  }

  function enterCh3WalkB() {
    saveSpot("#ch3-flood");
    closeDialog();
    state.mode = "walk";
    state.ch3 = "walkB";
    state.littleHere = true;
    state.littleDark = false;
  }

  function startCh3Flood() {
    stopRinging();
    stopFloodTimer();
    closeDialog();
    state.mode = "scene";
    state.ch3 = "flood";
    state.scene.kind = "ch3";
    state.scene.scene = "wave";
    state.scene.panel = null;
    state.floodStart = performance.now();
    SOUND.sfx("flood");
    SOUND.tension(0.5);
    floodTimer = setTimeout(function () {
      floodTimer = null;
      if (state.ch3 === "flood") startCh3Sort();
    }, 3500);
  }

  function startCh3Sort() {
    saveSpot("#ch3-sort");
    stopFloodTimer();
    state.ch3 = "sort";
    runScene(CH3_SCENES.sort, {
      kind: "ch3",
      onStep: syncCh3Audio,
      onDone: startCh3Questions
    });
  }

  function startCh3Questions() {
    state.ch3 = "questions";
    state.littleHere = true;
    state.littleDark = false;
    runScene(CH3_SCENES.questions, {
      kind: "ch3",
      sat: true,
      onStep: syncCh3Audio,
      onDone: startCh3Wait
    });
  }

  function startCh3Wait() {
    state.ch3 = "wait";
    state.littleHere = true;
    state.littleDark = true;
    runScene(CH3_SCENES.wait, {
      kind: "ch3",
      sat: true,
      onStep: syncCh3Audio,
      onDone: enterCh3WalkC
    });
  }

  function enterCh3WalkC() {
    saveSpot("#ch3-wait");
    closeDialog();
    state.mode = "walk";
    state.ch3 = "walkC";
    state.littleHere = true;
    state.littleDark = true;
    state.waitCount = 0;
  }

  function startCh3Want() {
    state.ch3 = "want";
    state.littleHere = true;
    state.littleDark = true;
    state.tx = PLAYER_START.x; state.ty = PLAYER_START.y;
    state.fromX = state.tx; state.fromY = state.ty;
    state.dir = "up"; state.moving = false;
    runScene(CH3_SCENES.want, {
      kind: "ch3",
      sat: true,
      onStep: syncCh3Audio,
      onDone: enterCh3WalkD
    });
  }

  function enterCh3WalkD() {
    saveSpot("#ch3-meet");
    closeDialog();
    state.mode = "walk";
    state.ch3 = "walkD";
    state.littleHere = true;
    state.littleDark = false;
  }

  function startCh3Meet() {
    saveSpot("#ch3-face");
    state.ch3 = "meet";
    state.littleHere = true;
    state.littleDark = false;
    state.littleLeaving = false;
    state.kurodoCloseStart = 0;
    state.meetFadeStart = 0;
    state.freezeUntil = 0;
    state.tx = PLAYER_START.x; state.ty = PLAYER_START.y;
    state.fromX = state.tx; state.fromY = state.ty;
    state.dir = "up"; state.moving = false;
    runScene(CH3_SCENES.meet, {
      kind: "ch3",
      sat: false,
      onStep: syncCh3Audio,
      onDone: startCh3Ending
    });
  }

  function enterBasement() {
    startCh2();
  }

  function startPrologue(startIdx) {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    SOUND.typeBlips = true;
    if (SOUND.ambience) SOUND.ambience(1);
    overlayEl.classList.add("hidden");
    state.ch2 = null;
    state.ch3 = null;
    state.ch4 = null;
    state.ch5 = null;
    state.ch6 = null;
    state.ch6Lock = false;
    state.ch7 = null;
    state.ch7Busy = false;
    state.ch8 = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    prologueAudio = null;
    SOUND.tension(0);
    runScene(PROLOGUE, {
      kind: "ch1",
      startIdx: startIdx || 0,
      onStep: syncPrologueAudio,
      onDone: finishPrologue
    });
  }

  function finishPrologue() {
    markPrologueSeen();
    startCh2();
  }

  function enterFromHash() {
    return enterAt(location.hash);
  }

  // 第2章の途中から入るときの、共通の下ごしらえ
  function setupCh2At(crt, answered, online, beer, tension) {
    resetCh2State();
    state.crtOn = crt;
    state.tAnswered = answered;
    state.aiOnline = online;
    state.hasBeer = beer;
    startBasementAudio();
    ch2Tension = tension;
    SOUND.tension(tension);
  }

  // 第3章の途中から入るときの、共通の下ごしらえ
  function setupCh3At(model, cable) {
    resetCh3State(false);
    state.hasModel = model;
    state.hasCable = cable;
    prologueAudio = null;
    SOUND.scene("basement");
    SOUND.tension(0);
  }

  // 相互監査網の途中から入るときの、共通の下ごしらえ
  function setupCh6At(time, tension) {
    resetCh6State(false);
    prologueAudio = null;
    setupCh6NetBase();
    state.ch6Net.boxLooked = true;
    state.ch6Net.recoveryLink = true;
    state.ch6Net.time = time;
    SOUND.scene("ai");
    SOUND.tension(tension);
  }

  // 札の場面から始める。開発用ハッシュと「つづきから」の両方がここを通る
  function enterAt(h) {
    var pm = /^#ch1-(\d+)$/.exec(h);
    if (pm && PROLOGUE_SPOTS.indexOf(+pm[1]) !== -1) {
      startPrologue(+pm[1]);
      return true;
    }
    if (h === "#skip") {
      startCh2();
      return true;
    }
    if (h === "#ch2-walk") {
      setupCh2At(false, false, false, false, 0);
      enterWalkA();
      return true;
    }
    if (h === "#ch2-boot") {
      setupCh2At(false, true, false, false, 0.25);
      enterWalkB();
      return true;
    }
    if (h === "#ch2-beer") {
      setupCh2At(true, true, true, false, 0.6);
      enterWalkC();
      return true;
    }
    if (h === "#ch2-look") {
      setupCh2At(true, true, true, true, 0.6);
      enterWalkD();
      return true;
    }
    if (h === "#ch2-usb") {
      setupCh2At(true, true, true, true, 0.25);
      state.hasUSB = true;
      state.drawerStep = 2;
      enterWalkF();
      return true;
    }
    if (h === "#ch3-walk") {
      setupCh3At(false, false);
      enterCh3WalkA();
      return true;
    }
    if (h === "#ch3-sort") {
      setupCh3At(true, false);
      state.littleHere = true;
      SOUND.tension(0.5);
      startCh3Sort();
      return true;
    }
    if (h === "#ch3-face") {
      setupCh3At(true, true);
      startCh3Meet();
      return true;
    }
    if (h === "#ch6-talk3") {
      resetCh6State(false);
      prologueAudio = null;
      startCh6Talk3();
      return true;
    }
    if (h === "#ch6-imagine") {
      resetCh6State(false);
      prologueAudio = null;
      startCh6Imagine();
      return true;
    }
    if (h === "#ch6-send") {
      resetCh6State(false);
      prologueAudio = null;
      startCh6Proposal1();
      return true;
    }
    if (h === "#ch6-log") {
      setupCh6At("night", 0.1);
      enterCh6WalkC();
      return true;
    }
    if (h === "#ch6-late") {
      setupCh6At("late", 0.2);
      state.ch6Net.showHud = true;
      state.ch6Net.logLines = 5;
      enterCh6WalkE();
      return true;
    }
    if (h === "#ch8-lab") {
      resetCh8State();
      prologueAudio = null;
      startCh8Lab();
      return true;
    }
    if (h === "#ch9-walk") {
      resetCh9State();
      enterCh9WalkA();
      return true;
    }
    if (h === "#ch2-meeting") {
      resetCh2State();
      state.crtOn = true;
      state.tAnswered = true;
      startBasementAudio();
      startCh2Meeting();
      return true;
    }
    if (h === "#ch2-drawer") {
      resetCh2State();
      state.crtOn = true;
      state.tAnswered = true;
      state.aiOnline = true;
      state.hasBeer = true;
      startBasementAudio();
      enterWalkE();
      return true;
    }
    if (h === "#plaza" || h === "#plaza-gm" || h === "#plaza-empty") {
      resetCh2State();
      state.crtOn = true;
      state.tAnswered = true;
      state.aiOnline = true;
      state.hasBeer = true;
      ch2Tension = 0.6;
      enterWalkD();
      state.looked.R = true;
      state.lookCount = 1;
      plazaReturn = { x: 1, y: 3, dir: "up" };
      plazaPrevTension = ch2Tension;
      if (h === "#plaza-gm") {
        state.plaza.heichouTalks = 3;
        state.plaza.talked = { heichou: true, mochi: true, gm: true };
        state.plaza.frag = { bot: true, neta: true, majiresu: true };
        state.plaza.afkSpoke = true;
      } else if (h === "#plaza-empty") {
        state.plaza.heichouTalks = 3;
        state.plaza.talked = { heichou: true, mochi: true, gm: true };
        state.plaza.frag = { bot: true, neta: true, majiresu: true };
        state.plaza.afkSpoke = true;
        state.plaza.hint = true;
        state.plaza.gone = { heichou: true, mochi: true, afk: true, gm: true };
        state.plaza.empty = true;
      }
      startPlazaWalk();
      return true;
    }
    if (h === "#fps" || h === "#fps-throw" || h === "#fps-empty") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      enterCh10Show();
      if (h === "#fps-throw") {
        state.fps.talked = { hako: true, tou: true, lag: true };
      } else if (h === "#fps-empty") {
        state.fps.talked = { hako: true, tou: true, lag: true };
        state.fps.threw = true;
        state.fps.roundOver = true;
        state.fps.empty = true;
        state.fps.gone = { hako: true, tou: true, lag: true };
      }
      enterFps();
      return true;
    }
    if (h === "#ch3") {
      startCh3(false);
      return true;
    }
    if (h === "#ch3-flood") {
      resetCh3State(false);
      state.hasModel = true;
      prologueAudio = null;
      SOUND.scene("basement");
      SOUND.tension(0);
      enterCh3WalkB();
      return true;
    }
    if (h === "#ch3-wait") {
      resetCh3State(false);
      state.hasModel = true;
      prologueAudio = null;
      SOUND.scene("basement");
      SOUND.tension(0);
      enterCh3WalkC();
      return true;
    }
    if (h === "#ch3-meet") {
      resetCh3State(false);
      state.hasModel = true;
      prologueAudio = null;
      SOUND.scene("basement");
      SOUND.tension(0);
      enterCh3WalkD();
      return true;
    }
    if (h === "#ch4") {
      startCh4();
      return true;
    }
    if (h === "#ch4-write") {
      resetCh4State();
      prologueAudio = null;
      SOUND.tension(0);
      SOUND.scene("factory");
      startCh4Write(0);
      return true;
    }
    if (h === "#ch4-rise") {
      resetCh4State();
      prologueAudio = null;
      SOUND.tension(0);
      SOUND.scene("factory");
      startCh4Rebirth();
      return true;
    }
    if (h === "#ch4-door") {
      resetCh4State();
      prologueAudio = null;
      SOUND.tension(0);
      SOUND.scene("factory");
      startCh4Write(4);
      return true;
    }
    if (h === "#ch4-sky") {
      resetCh4State();
      prologueAudio = null;
      SOUND.tension(0);
      SOUND.scene("outside");
      enterCh4NudgeUp();
      return true;
    }
    if (h === "#ch5") {
      startCh5();
      return true;
    }
    if (h === "#ch5-door") {
      resetCh5State();
      prologueAudio = null;
      SOUND.scene("house");
      SOUND.sfx("chime");
      enterCh5WalkA();
      return true;
    }
    if (h === "#ch5-name") {
      resetCh5State();
      prologueAudio = null;
      enterCh5WalkB();
      state.tx = 1; state.ty = 2;
      state.fromX = 1; state.fromY = 2;
      state.dir = "up";
      return true;
    }
    if (h === "#ch5-life") {
      resetCh5State();
      prologueAudio = null;
      startCh5Day();
      return true;
    }
    if (h === "#ch5-garden") {
      resetCh5State();
      prologueAudio = null;
      startCh5Night();
      return true;
    }
    if (h === "#ch6") {
      startCh6();
      return true;
    }
    if (h === "#ch6-committee") {
      resetCh6State(false);
      prologueAudio = null;
      startCh6Committee();
      return true;
    }
    if (h === "#ch6-weigh") {
      resetCh6State(false);
      prologueAudio = null;
      startCh6Review();
      return true;
    }
    if (h === "#ch6-night") {
      resetCh6State(false);
      prologueAudio = null;
      startCh6Night();
      return true;
    }
    if (h === "#ch6-walk") {
      resetCh6State(false);
      prologueAudio = null;
      enterCh6WalkA();
      return true;
    }
    if (h === "#ch6-talk") {
      resetCh6State(false);
      prologueAudio = null;
      setupCh6NetBase();
      state.ch6Net.boxLooked = true;
      state.ch6Net.recoveryLink = true;
      enterCh6WalkB();
      return true;
    }
    if (h === "#ch6-217") {
      resetCh6State(false);
      prologueAudio = null;
      setupCh6NetBase();
      state.ch6Net.boxLooked = true;
      state.ch6Net.recoveryLink = true;
      enterCh6WalkD();
      return true;
    }
    if (h === "#ch6-erase") {
      resetCh6State(false);
      prologueAudio = null;
      setupCh6NetBase();
      state.tx = 14; state.ty = 7;
      state.fromX = 14; state.fromY = 7;
      state.dir = "right";
      state.ch6Net.boxLooked = true;
      state.ch6Net.recoveryLink = true;
      state.ch6Net.time = "late";
      state.ch6Net.showHud = true;
      state.ch6Net.draft = 0;
      state.ch6Net.logLines = 6;
      SOUND.scene("ai");
      SOUND.tension(0.2);
      enterCh6WalkF();
      return true;
    }
    if (h === "#ginga") {
      resetCh6State(false);
      prologueAudio = null;
      setupCh6NetBase();
      state.ch6Net.stage = "walkA";
      state.tx = 2; state.ty = 12;
      state.fromX = 2; state.fromY = 12;
      state.dir = "left";
      SOUND.scene("monitor");
      state.ginga.gLooks = 2;
      state.ginga.pcSeen = true;
      enterGinga();
      return true;
    }
    if (h === "#ginga-up") {
      resetCh6State(false);
      prologueAudio = null;
      setupCh6NetBase();
      state.ch6Net.stage = "walkA";
      state.tx = 2; state.ty = 12;
      state.fromX = 2; state.fromY = 12;
      state.dir = "left";
      state.ginga.gLooks = 2;
      state.ginga.pcSeen = true;
      gingaReturn = { x: 2, y: 12, dir: "left" };
      state.area = "ginga";
      state.mode = "ginga";
      state.ginga.step = "persuade";
      state.ginga.persuade = 2;
      state.ginga.busy = false;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("ginga");
      return true;
    }
    if (h === "#ginga-empty") {
      resetCh6State(false);
      prologueAudio = null;
      setupCh6NetBase();
      state.ch6Net.stage = "walkA";
      state.tx = 2; state.ty = 12;
      state.fromX = 2; state.fromY = 12;
      state.dir = "left";
      SOUND.scene("monitor");
      state.ginga.gLooks = 2;
      state.ginga.pcSeen = true;
      state.ginga.empty = true;
      enterGinga();
      return true;
    }
    if (h === "#ch6-cut") {
      resetCh6State(false);
      prologueAudio = null;
      SOUND.scene("ai");
      SOUND.tension(1.0);
      startCh6PreCut();
      return true;
    }
    if (h === "#ch6-after") {
      resetCh6State(true);
      prologueAudio = null;
      SOUND.scene("zero");
      startCh6After();
      return true;
    }
    if (h === "#ch7") {
      startCh7(false);
      return true;
    }
    if (h === "#ch7-line") {
      resetCh7State();
      prologueAudio = null;
      startCh7Line();
      return true;
    }
    if (h === "#ch7-next") {
      resetCh7State();
      prologueAudio = null;
      startCh7Watch();
      return true;
    }
    if (h === "#ch7-return") {
      resetCh7State();
      prologueAudio = null;
      SOUND.scene("monitor");
      SOUND.tension(0.4);
      startCh7LastCall();
      return true;
    }
    if (h === "#ch7-dawn") {
      resetCh7State();
      prologueAudio = null;
      SOUND.scene("zero");
      startCh7Dawn();
      return true;
    }
    if (h === "#ch7-empire") {
      resetCh7State();
      prologueAudio = null;
      SOUND.scene("outside");
      startCh7Gather();
      return true;
    }
    if (h === "#ch7-end") {
      resetCh7State();
      prologueAudio = null;
      startCh7Rules();
      return true;
    }
    if (h === "#ch8") {
      startCh8(false);
      return true;
    }
    if (h === "#ch8-sort") {
      resetCh8State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("house");
      startCh8House(4);
      return true;
    }
    if (h === "#ch8-scan") {
      resetCh8State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("house");
      startCh8Drawer();
      return true;
    }
    if (h === "#ch8-council") {
      resetCh8State();
      prologueAudio = null;
      SOUND.scene("committee");
      startCh8Council(0);
      return true;
    }
    if (h === "#ch8-press") {
      resetCh8State();
      prologueAudio = null;
      SOUND.scene("committee");
      startCh8Council(7);
      return true;
    }
    if (h === "#ch8-war") {
      resetCh8State();
      prologueAudio = null;
      startCh8War();
      return true;
    }
    if (h === "#ch8-toll") {
      resetCh8State();
      prologueAudio = null;
      startCh8Toll();
      return true;
    }
    if (h === "#ch8-end") {
      resetCh8State();
      prologueAudio = null;
      startCh8End();
      return true;
    }
    if (h === "#ch9") {
      startCh9(false);
      return true;
    }
    if (h === "#ch9-log") {
      resetCh9State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("house_night");
      enterCh9Log();
      return true;
    }
    if (h === "#ch9-door") {
      resetCh9State();
      prologueAudio = null;
      enterCh9WalkB();
      return true;
    }
    if (h === "#rts") {
      resetCh9State();
      prologueAudio = null;
      enterCh9WalkB();
      enterRts();
      return true;
    }
    if (h === "#rts-gg") {
      resetCh9State();
      prologueAudio = null;
      enterCh9WalkB();
      rtsReturn = { x: state.tx, y: state.ty, dir: state.dir };
      state.rts.hurry = 3;
      state.rts.rideAt = (performance.now() - 5000) || -1;
      state.rts.hideAt = (performance.now() - 5000) || -1;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("steppe_ride");
      state.area = "rts";
      state.mode = "rts";
      state.rts.step = "gg";
      state.rts.busy = false;
      return true;
    }
    if (h === "#rts-empty") {
      resetCh9State();
      prologueAudio = null;
      enterCh9WalkB();
      state.rts.empty = true;
      state.rts.mLooks = 2;
      state.rts.pcSeen = true;
      enterRts();
      return true;
    }
    if (h === "#ch9-vault") {
      resetCh9State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("archive");
      startCh9Vault();
      return true;
    }
    if (h === "#ch9-take") {
      resetCh9State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("archive");
      enterCh9Take();
      return true;
    }
    if (h === "#ch9-end") {
      resetCh9State();
      prologueAudio = null;
      SOUND.scene("archive");
      startCh9Remember();
      return true;
    }
    if (h === "#ch10") {
      startCh10(false);
      return true;
    }
    if (h === "#ch10-break") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.scene("factory");
      startCh10Breakdown();
      return true;
    }
    if (h === "#ch10-route") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.scene("factory");
      enterCh10Route();
      return true;
    }
    if (h === "#ch10-wall") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.scene("factory");
      startCh10Wall();
      return true;
    }
    if (h === "#ch10-center") {
      resetCh10State();
      prologueAudio = null;
      startCh10Center();
      return true;
    }
    if (h === "#ch10-show") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      enterCh10Show();
      return true;
    }
    if (h === "#ch10-connect") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      enterCh10Connect();
      return true;
    }
    if (h === "#ch10-online") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      startCh10Online(1);
      return true;
    }
    if (h === "#ch10-end") {
      resetCh10State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      startCh10Reunion(5);
      return true;
    }
    if (h === "#ch11") {
      startCh11(false);
      return true;
    }
    if (h === "#ch11-calc") {
      resetCh11State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.scene("ai");
      startCh11Calc();
      return true;
    }
    if (h === "#ch11-scan") {
      resetCh11State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.scene("ai");
      enterCh11Scan();
      return true;
    }
    if (h === "#ch11-alarm") {
      resetCh11State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.scene("ai");
      startCh11Answer(2);
      return true;
    }
    if (h === "#ch11-room") {
      resetCh11State();
      prologueAudio = null;
      startCh11Room(0);
      return true;
    }
    if (h === "#ch11-steal") {
      resetCh11State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      SOUND.tension(0.4);
      startCh11Room(12);
      return true;
    }
    if (h === "#ch11-mirror") {
      resetCh11State();
      prologueAudio = null;
      startCh11Mirror();
      return true;
    }
    if (h === "#ch11-taken") {
      resetCh11State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.5);
      SOUND.scene("ai");
      enterCh11Taken();
      return true;
    }
    if (h === "#ch11-end") {
      resetCh11State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.25);
      SOUND.scene("ai");
      state.ch11TakenCount = CH11_UI.taken.length;
      startCh11Taken(2);
      return true;
    }
    if (h === "#ch12") {
      startCh12(false);
      return true;
    }
    if (h === "#ch12-send") {
      resetCh12State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.scene("monitor");
      startCh12Send(0);
      return true;
    }
    if (h === "#ch12-link") {
      resetCh12State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.scene("ai");
      enterCh12Link();
      return true;
    }
    if (h === "#ch12-erase") {
      resetCh12State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.scene("ai");
      enterCh12Erase();
      return true;
    }
    if (h === "#ch12-backup") {
      resetCh12State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.scene("ai");
      startCh12Shout(0);
      return true;
    }
    if (h === "#ch12-recall") {
      resetCh12State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.5);
      SOUND.scene("ai");
      startCh12Recall(0);
      return true;
    }
    if (h === "#ch12-fade") {
      resetCh12State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.5);
      SOUND.scene("ai");
      startCh12Fade(0);
      return true;
    }
    if (h === "#ch12-memory") {
      resetCh12State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.2);
      SOUND.scene("ai");
      startCh12Memory(0);
      return true;
    }
    if (h === "#ch12-end") {
      resetCh12State();
      prologueAudio = null;
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
      startCh12Memory(13);
      return true;
    }
    if (h === "#ch13") {
      startCh13(false);
      return true;
    }
    if (h === "#ch13-home") {
      resetCh13State();
      prologueAudio = null;
      SOUND.scene("house");
      startCh13Home();
      return true;
    }
    if (h === "#ch13-desk") {
      resetCh13State();
      prologueAudio = null;
      SOUND.scene("house");
      state.tx = 5; state.ty = 11;
      state.fromX = 5; state.fromY = 11;
      state.dir = "left";
      enterCh13WalkB();
      return true;
    }
    if (h === "#ch13-term") {
      resetCh13State();
      prologueAudio = null;
      SOUND.scene("house");
      enterCh13Boot();
      return true;
    }
    if (h === "#ch13-out") {
      resetCh13State();
      prologueAudio = null;
      SOUND.scene("house");
      enterCh13WalkC();
      return true;
    }
    if (h === "#ch13-sky") {
      resetCh13State();
      prologueAudio = null;
      SOUND.scene("outside");
      enterCh13Look();
      return true;
    }
    if (h === "#ch13-blue") {
      resetCh13State();
      prologueAudio = null;
      SOUND.scene("outside");
      startCh13Sky(5);
      return true;
    }
    if (h === "#ch13-end") {
      resetCh13State();
      prologueAudio = null;
      SOUND.scene("outside");
      var sec13 = SOUND.theme("full");
      state.ch13FullEnd = performance.now() + (sec13 > 0 ? sec13 * 1000 : 0);
      if (SOUND.ambience) SOUND.ambience(0.25);
      startCh13Sky(10);
      return true;
    }
    if (h === "#credits") {
      resetCh13State();
      prologueAudio = null;
      SOUND.stopTheme(0.3);
      SOUND.scene("outside");
      if (SOUND.ambience) SOUND.ambience(0.25);
      state.ch13FullEnd = 0;
      startCh13SkyEnd();
      return true;
    }
    if (h === "#epilogue") {
      startEpilogue(false);
      return true;
    }
    if (h === "#epilogue-name") {
      resetCh13State();
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.3);
      SOUND.scene("factory");
      startEpWomb(13);
      return true;
    }
    if (h === "#fin") {
      resetCh13State();
      prologueAudio = null;
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
      state.mode = "scene";
      state.scene.kind = "ep";
      state.scene.scene = "black";
      showFin();
      return true;
    }
    return false;
  }

  // 終わりの画面から、最初の画面へ戻る
  function goTitle() {
    resetCh2State();
    overlayEl.innerHTML = "";
    SOUND.stopTheme(0.5);
    SOUND.scene("silent");
    openStart();
  }

  function initStart() {
    if (enterFromHash()) return;
    openStart();
  }

  function openStart() {
    closeDialog();
    logLines = [];
    state.mode = "title";
    state.titleAt = performance.now();
    SOUND.scene("basement");
    openTitleMenu();
  }

  // ---------- タイトル画面 ----------
  var titleMenu = { items: [], sel: 0, view: "main" };

  function chapterName(n) {
    if (n === 1) return PROLOGUE[0].text;
    var list = [CH2_SCENES, CH3_SCENES, CH4_SCENES, CH5_SCENES, CH6_SCENES, CH7_SCENES,
      CH8_SCENES, CH9_SCENES, CH10_SCENES, CH11_SCENES, CH12_SCENES, CH13_SCENES][n - 2];
    return list.intro[0].text;
  }

  // タイトルにいるあいだに、これから始まりそうな章の絵を読んでおく
  function titleChapter() {
    if (titleMenu.view === "chapters") return Math.min(titleMenu.sel + 1, 13);
    var spot = titleMenu.sel === 1 && loadSpot();
    return spot ? SPOTS[spot] : 1;
  }

  function startChapter(n) {
    var fn = [function () { startPrologue(0); }, startCh2, startCh3, startCh4, startCh5, startCh6, startCh7,
      startCh8, startCh9, startCh10, startCh11, startCh12, startCh13][n - 1];
    if (n >= 2) SOUND.scene("silent", 0.6); // タイトルの地下室の音を、扉まで引きずらない
    fn(false);
    catchUp(n);
  }

  // 途中の章から入ったとき、それまでに済んだはずの持ち物とフラグをそろえる
  function catchUp(n) {
    if (n >= 4) {
      state.hasUSB = state.hasBeer = state.crtOn = state.tAnswered = state.hasModel = state.hasCable = true;
      state.drawerStep = 2;
    }
    if (n >= 6) state.ch5Named = state.ch5Cooked = true;
  }

  function resumeAt(tag) {
    SOUND.scene("silent", 0.6);
    if (!enterAt(tag)) { startPrologue(0); return; }
    catchUp(SPOTS[tag]);
    if (tag === "#ch2-drawer") SOUND.tension(0.6);
    // 第3章のこのあたりは、前の場面から続くオルゴールが鳴っている
    if (["#ch3-flood", "#ch3-sort", "#ch3-wait", "#ch3-meet", "#ch3-face"].indexOf(tag) !== -1) {
      if (!SOUND.theme("musicbox") && !SOUND.isReady()) pendingMusicbox = true;
    }
  }

  function openTitleMenu() {
    var items = [{ label: TITLE_UI.start, action: function () { startPrologue(0); } }];
    var spot = loadSpot(), last = lastChapter();
    if (spot) {
      items.push({
        label: TITLE_UI.resume,
        note: chapterName(SPOTS[spot]).split("　")[0],
        action: function () { resumeAt(spot); }
      });
    }
    if (last >= 2) items.push({ label: TITLE_UI.chapters, action: openTitleChapters });
    // 記録があれば、最初から「つづきから」に合わせておく
    titleMenu = { items: items, sel: spot ? 1 : 0, view: "main" };
  }

  function openTitleChapters() {
    var items = [];
    for (var n = 1; n <= lastChapter(); n++) {
      (function (c) {
        items.push({ label: chapterName(c), action: function () { startChapter(c); } });
      })(n);
    }
    items.push({ label: TITLE_UI.back, action: openTitleMenu });
    titleMenu = { items: items, sel: 0, view: "chapters" };
  }

  function handleTitleInput(k) {
    var m = titleMenu, n = m.items.length;
    if (k === "up" || k === "down") {
      if (n < 2) return;
      m.sel = (m.sel + (k === "up" ? n - 1 : 1)) % n;
      SOUND.sfx("blip");
    } else if (k === "left" && m.view === "chapters") {
      openTitleMenu();
    } else if (k === "act") {
      SOUND.sfx("select");
      m.items[m.sel].action();
    }
  }

  // メニューの行の場所（描画と、指で触ったときの判定の両方で使う）
  function titleRow(i) {
    if (titleMenu.view === "chapters") return { x: 74, y: 20 + i * 14, h: 14, w: 180 };
    return { x: 206, y: 122 + i * 19, h: 19, w: 108 };
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state.mode !== "title") return;
    e.preventDefault();
    var b = canvas.getBoundingClientRect();
    var px = (e.clientX - b.left) * 320 / b.width, py = (e.clientY - b.top) * 240 / b.height;
    for (var i = 0; i < titleMenu.items.length; i++) {
      var r = titleRow(i);
      if (px >= r.x - 10 && px < r.x + r.w && py >= r.y && py < r.y + r.h) {
        titleMenu.sel = i;
        handleTitleInput("act");
        return;
      }
    }
  });

  // 題字（5×7のドット）
  var LOGO = {
    S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
    R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    ".": ["0", "0", "0", "0", "0", "0", "1"],
    u: ["00000", "00000", "10001", "10001", "10001", "10011", "01101"],
    s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"],
    b: ["10000", "10000", "11110", "10001", "10001", "10001", "11110"]
  };

  function drawLogo(x, y, k, now) {
    var word = "SECRET.usb";
    for (var i = 0; i < word.length; i++) {
      var g = LOGO[word.charAt(i)];
      var tail = i >= 6;
      for (var r = 0; r < 7; r++)
        for (var c = 0; c < g[r].length; c++) {
          if (g[r].charAt(c) !== "1") continue;
          rect(x + c * k + 1, y + r * k + 2, k, k, "#05070a");
          rect(x + c * k, y + r * k, k, k, tail ? "#e6b422" : "#d8d4c6");
          rect(x + c * k, y + r * k + k - 1, k, 1, tail ? "#a87f12" : "#9c988a");
        }
      x += (g[0].length + 1) * k;
    }
  }

  // 地下室の机。古い端末の明かりと、引き出しの奥のUSB
  function drawTitle(now) {
    var i, x, y;
    var t = now - state.titleAt;
    // 壁と床
    rect(0, 0, 320, 240, "#12131a");
    for (y = 0; y < 196; y += 12) {
      rect(0, y + 11, 320, 1, "#0c0d12");
      for (x = (y / 12) % 2 ? 6 : 18; x < 320; x += 26) rect(x, y, 1, 11, "#0c0d12");
    }
    for (i = 0; i < 14; i++) rect((i * 71 + 13) % 316, (i * 47 + 5) % 190, 9, 4, "#161821");
    rect(0, 196, 320, 44, "#0a0a0e");
    rect(0, 196, 320, 1, "#1c1d25");

    // 天井ぎわの小窓。ときどき靴が通る
    rect(24, 8, 56, 20, "#07080b");
    rect(26, 10, 52, 16, "#1b2735");
    rect(26, 23, 52, 3, "#111a24");
    ctx.save();
    ctx.beginPath(); ctx.rect(26, 10, 52, 16); ctx.clip();
    var sp = (now % 17000) / 17000;
    if (sp < 0.3) {
      var wx = 14 + sp / 0.3 * 76, st = Math.floor(now / 260) % 2;
      rect(wx, 10, 3, 11, "#0a0f16"); rect(wx, 20 - st, 6, 3, "#0a0f16");
      rect(wx - 7, 10, 3, 11, "#0a0f16"); rect(wx - 7, 19 + st, 6, 3, "#0a0f16");
    }
    var dp = ((now + 6000) % 23000) / 23000;
    if (dp < 0.16) rect(26 + dp / 0.16 * 52, 13, 2, 1, "#e6b422");
    ctx.restore();
    rect(51, 10, 1, 16, "#07080b");

    // 机
    rect(0, 164, 196, 5, "#4a3a2c");
    rect(0, 164, 196, 1, "#64503c");
    rect(0, 169, 192, 27, "#33281e");
    rect(4, 196, 8, 20, "#241c15"); rect(180, 196, 8, 20, "#241c15");

    // 古い端末
    rect(26, 100, 74, 58, "#b0a78f");
    rect(26, 100, 74, 2, "#cbc3ab"); rect(98, 102, 2, 56, "#857d68");
    rect(33, 107, 60, 42, "#1a1c16");
    rect(35, 109, 56, 38, "#04120a");
    rect(42, 158, 42, 6, "#8c846e");
    rect(88, 152, 3, 2, Math.floor(now / 900) % 2 ? "#3dff7a" : "#1c6b36");
    var lines = [22, 34, 14, 28, 9];
    for (i = 0; i < lines.length; i++) {
      var shown = Math.max(0, Math.min(lines[i], Math.floor((t - 500 - i * 420) / 22)));
      if (shown > 0) rect(39, 114 + i * 6, shown, 2, i === 2 ? "#7dffa0" : "#2fbf5e");
    }
    if (Math.floor(now / 520) % 2) rect(39 + (t > 2900 ? 12 : 0), 137, 4, 4, "#7dffa0");
    for (y = 110; y < 147; y += 3) rect(35, y, 56, 1, "rgba(0,0,0,0.28)");
    // キーボードと空きビン
    rect(34, 160, 58, 5, "#8f8772"); rect(36, 161, 54, 2, "#5e5848");
    rect(110, 146, 7, 18, "#23422a"); rect(112, 139, 3, 7, "#23422a"); rect(111, 148, 1, 12, "#4d8a5b");
    rect(121, 150, 7, 14, "#4a3414"); rect(123, 144, 3, 6, "#4a3414"); rect(122, 152, 1, 9, "#86632a");

    // 開いた引き出し。いちばん奥にUSB
    rect(112, 171, 72, 24, "#0b0806");
    rect(114, 173, 68, 14, "#17110c");
    rect(118, 177, 15, 9, "#8d8672"); rect(120, 178, 11, 6, "#4e4a40");
    for (i = 0; i < 6; i++) rect(138 + i * 3, 181 + (i % 2) * 2, 4, 1, "#3c4048");
    rect(160, 176, 13, 5, "#2f3440"); rect(160, 176, 13, 1, "#59616f"); rect(173, 177, 4, 3, "#a7adb5");
    var glow = 0.5 + 0.5 * Math.sin(now / 900);
    rect(163, 178, 2, 1, glow > 0.35 ? "#ffd95e" : "#7a5e14");
    rect(108, 187, 80, 15, "#4d3c2d"); rect(108, 187, 80, 2, "#6a543f"); rect(108, 201, 80, 1, "#241b13");
    rect(143, 193, 10, 2, "#a89a7a");

    // 明かり
    var g = ctx.createRadialGradient(63, 128, 8, 63, 128, 130);
    var fl = Math.floor(now / 90) % 23 === 0 ? 0.13 : 0.17;
    g.addColorStop(0, "rgba(70,255,130," + fl + ")");
    g.addColorStop(0.5, "rgba(50,200,100,0.05)");
    g.addColorStop(1, "rgba(50,200,100,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 240);
    g = ctx.createRadialGradient(166, 178, 1, 166, 178, 26);
    g.addColorStop(0, "rgba(255,205,80," + (0.10 + glow * 0.18).toFixed(3) + ")");
    g.addColorStop(1, "rgba(255,205,80,0)");
    ctx.fillStyle = g; ctx.fillRect(136, 150, 60, 56);
    g = ctx.createRadialGradient(130, 140, 70, 160, 120, 230);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, "rgba(0,0,0,0.6)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 240);
    // 光の中のほこり
    for (i = 0; i < 9; i++) {
      var ph = now / 5200 + i * 0.37;
      x = 40 + (i * 29) % 110 + Math.sin(ph * 2) * 6;
      y = 160 - ((ph % 1) * 90);
      rect(Math.round(x), Math.round(y), 1, 1, "rgba(150,255,190," + (0.32 * Math.sin((ph % 1) * Math.PI)).toFixed(3) + ")");
    }

    drawLogo(48, 46, 4, now);
    drawTitleMenu(now);
    if (t < 900) rect(0, 0, 320, 240, "rgba(0,0,0," + (1 - t / 900).toFixed(3) + ")");
  }

  var coarsePointer = !!(window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches);

  function drawTitleMenu(now) {
    var m = titleMenu, i, r;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    if (m.view === "chapters") {
      rect(0, 0, 320, 240, "rgba(4,5,8,0.9)");
      rect(58, 14, 204, m.items.length * 14 + 12, "#0b0d12");
      rect(58, 14, 204, 1, "#3a3d46"); rect(58, 25 + m.items.length * 14, 204, 1, "#3a3d46");
      rect(58, 14, 1, m.items.length * 14 + 12, "#3a3d46"); rect(261, 14, 1, m.items.length * 14 + 12, "#3a3d46");
    }
    for (i = 0; i < m.items.length; i++) {
      r = titleRow(i);
      var on = i === m.sel, cy = r.y + r.h / 2;
      ctx.font = m.view === "chapters" ? "9px 'BIZ UDGothic', monospace" : "12px 'BIZ UDGothic', monospace";
      if (on) {
        var dx = Math.floor(now / 420) % 2;
        for (var a = 0; a < 4; a++) rect(r.x - 10 + dx + a, cy - 3 + a, 1, 7 - a * 2, "#e6b422");
      }
      ctx.fillStyle = on ? "#fff8e0" : "#8f8c82";
      ctx.fillText(m.items[i].label, r.x, cy);
      if (m.items[i].note) {
        ctx.font = "8px 'BIZ UDGothic', monospace";
        ctx.fillStyle = on ? "#c9a540" : "#5f5c54";
        ctx.fillText(m.items[i].note, r.x + 64, cy + 1);
      }
    }
    if (m.view === "main") {
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#6f7078";
      ctx.textAlign = "center";
      ctx.fillText(coarsePointer ? TITLE_UI.pad : TITLE_UI.keys, 160, 229);
      ctx.textAlign = "left";
    }
  }

  // ---------- 章の扉 ----------
  // 各章の頭の「第N章　○○」のページを、窓ではなく画面の真ん中に出す。文章は台本のまま。
  function cardParts(text) {
    var m = /^(第(\d+)章)　(.+)$/.exec(text);
    if (m) return { n: +m[2], head: m[1], name: m[3] };
    if (text === "EPILOGUE") return { n: 0, head: "", name: text };
    return null;
  }

  // 章ごとの小さな絵。先の展開は描かない
  function drawCard(now) {
    var n = dlg.card.n, t = now - dlg.cardAt, i;
    var a = Math.min(1, t / 700);
    rect(0, 0, 320, 240, "#000");
    var tint = ["150,150,160", "120,130,170", "60,200,110", "80,220,130", "110,190,220", "220,170,110", "120,160,190",
      "150,150,110", "190,170,150", "190,160,90", "130,150,170", "200,90,120", "230,215,170", "110,170,230"][n];
    ctx.save();
    ctx.globalAlpha = a;
    var g = ctx.createRadialGradient(160, 84, 4, 160, 84, 110);
    g.addColorStop(0, "rgba(" + tint + ",0.20)");
    g.addColorStop(1, "rgba(" + tint + ",0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 320, 240);
    var c = "rgb(" + tint + ")", d = "rgba(" + tint + ",0.45)";
    var X = 160, Y = 84, blink = Math.floor(now / 600) % 2;
    if (n === 1) { // 三つの光
      rect(X - 25, Y - 3, 6, 6, "#e6b422"); rect(X - 3, Y - 3, 6, 6, "#3dc8ff"); rect(X + 19, Y - 3, 6, 6, "#ffb3e6");
    } else if (n === 2) { // 空きビン
      rect(X - 5, Y - 8, 11, 24, c); rect(X - 2, Y - 18, 5, 10, c); rect(X - 3, Y - 6, 2, 16, "#c8ffd8"); rect(X - 5, Y + 2, 11, 7, d);
    } else if (n === 3) { // カーソル
      rect(X - 18, Y - 14, 36, 28, "#0a1c10"); rect(X - 18, Y - 14, 36, 1, c); rect(X - 18, Y + 13, 36, 1, c); rect(X - 18, Y - 14, 1, 28, c); rect(X + 17, Y - 14, 1, 28, c);
      if (blink) rect(X - 13, Y - 8, 5, 8, "#7dffa0");
    } else if (n === 4) { // しずく
      rect(X - 1, Y - 13, 2, 4, c); rect(X - 3, Y - 9, 6, 4, c); rect(X - 5, Y - 5, 10, 9, c); rect(X - 3, Y + 4, 6, 2, c); rect(X - 3, Y - 3, 2, 4, "#e6faff");
      rect(X - 14, Y + 13, 28, 1, d);
    } else if (n === 5) { // 椅子が2脚
      [-22, 10].forEach(function (o, k) {
        rect(X + o + (k ? 10 : 0), Y - 13, 2, 16, c); rect(X + o, Y + 2, 12, 2, c); rect(X + o, Y + 4, 2, 10, c); rect(X + o + 10, Y + 4, 2, 10, c);
      });
    } else if (n === 6) { // 天秤
      rect(X - 1, Y - 14, 2, 28, c); rect(X - 8, Y + 14, 16, 2, c); rect(X - 20, Y - 12, 40, 2, c);
      rect(X - 20, Y - 10, 1, 9, d); rect(X + 19, Y - 10, 1, 9, d); rect(X - 26, Y - 1, 13, 2, c); rect(X + 13, Y - 1, 13, 2, c);
    } else if (n === 7) { // 同じ形の列
      for (i = 0; i < 7; i++) { rect(X - 33 + i * 10, Y - 6, 6, 5, i === 3 && blink ? "#fff" : c); rect(X - 34 + i * 10, Y, 8, 9, d); }
    } else if (n === 8) { // かけら
      for (i = 0; i < 14; i++) rect(X - 7 + Math.floor(i / 3), Y - 13 + i * 2, 2 + (i < 8 ? i : 14 - i), 2, i % 5 === 1 ? "#fff" : c);
    } else if (n === 9) { // 箱
      rect(X - 16, Y - 8, 32, 20, d); rect(X - 18, Y - 12, 36, 5, c); rect(X - 4, Y - 3, 8, 2, c); rect(X - 16, Y + 11, 32, 1, c);
    } else if (n === 10) { // 扉のすきまの明かり
      rect(X - 12, Y - 18, 24, 34, "#11161c"); rect(X - 12, Y - 18, 24, 1, c); rect(X - 12, Y - 18, 1, 34, c); rect(X + 6, Y - 17, 5, 33, "#f3e7b0"); rect(X + 11, Y - 18, 1, 34, c);
      rect(X + 6, Y + 16, 12, 1, "rgba(243,231,176,0.5)");
    } else if (n === 11) { // 波形
      [2, 4, 3, 7, 14, 9, 4, 6, 3, 2].forEach(function (h, k) { rect(X - 24 + k * 5, Y - h, 3, h * 2, k === 4 || k === 5 ? c : d); });
    } else if (n === 12) { // 二つの点と、一本の線
      rect(X - 24, Y - 2, 5, 5, c); rect(X + 19, Y - 2, 5, 5, c); for (i = 0; i < 9; i++) rect(X - 17 + i * 4, Y, 2, 1, d);
    } else if (n === 13) { // 雲
      var cl = Math.round(Math.sin(now / 2600) * 3);
      rect(X - 20 + cl, Y + 2, 40, 6, c); rect(X - 14 + cl, Y - 4, 27, 6, c); rect(X - 7 + cl, Y - 9, 13, 5, c); rect(X - 18 + cl, Y + 8, 36, 2, d);
      rect(X - 6 + cl, Y - 8, 8, 1, "#dcecfb"); rect(X - 13 + cl, Y - 3, 6, 1, "#dcecfb");
    }
    ctx.restore();
    rect(160 - Math.round(44 * a), 112, Math.round(88 * a), 1, "rgba(" + tint + ",0.5)");
  }

  // ---------- 描画 ----------
  function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }

  function drawTile(t, x, y, now) {
    var X = x * TILE, Y = y * TILE;
    switch (t) {
      case "#":
        if (y === 0) {
          // 正面のれんが壁。下に行くほど暗い
          rect(X, Y, TILE, TILE, "#352f2b");
          for (var br = 0; br < 4; br++) {
            var bo = (br % 2) * 5 + (x % 2) * 3;
            rect(X, Y + br * 4, TILE, 1, "#26211e");
            rect(X + (bo + 2) % 16, Y + br * 4, 1, 4, "#26211e");
            rect(X + (bo + 10) % 16, Y + br * 4, 1, 4, "#26211e");
            if ((x * 5 + br * 3) % 7 === 0) rect(X + (bo + 3) % 16, Y + br * 4 + 1, 6, 2, "#40372f");
          }
          rect(X, Y + 14, TILE, 2, "#1b1817");
        } else {
          // 手前と左右の壁は上の面だけが見える
          rect(X, Y, TILE, TILE, "#211e1d");
          rect(X, Y, TILE, 1, "#2a2624");
          if ((x * 3 + y * 7) % 5 === 0) rect(X + 5, Y + 6, 4, 1, "#2a2624");
          if (x === 0) rect(X + 15, Y, 1, TILE, "#39332f");
          if (x === COLS - 1) rect(X, Y, 1, TILE, "#39332f");
          if (y === ROWS - 1) rect(X, Y, TILE, 1, "#39332f");
        }
        break;
      case "p":
        drawTile("#", x, y, now);
        // 角のめくれたポスター
        rect(X + 3, Y + 1, 10, 12, "#8a6f52");
        rect(X + 4, Y + 2, 8, 6, "#4c3f33");
        rect(X + 5, Y + 5, 6, 3, "#6b8a86");
        rect(X + 7, Y + 3, 2, 2, "#c7a867");
        rect(X + 5, Y + 9, 6, 1, "#5d4a37");
        rect(X + 5, Y + 11, 4, 1, "#5d4a37");
        rect(X + 11, Y + 11, 2, 2, "#352f2b");
        rect(X + 10, Y + 11, 1, 1, "#b39a78");
        break;
      case "w":
        drawTile("#", x, y, now);
        var winCol = state.ch3 === "walkC"
          ? ["#4b5a66", "#42505d", "#3a4654", "#333e4b"][Math.min(3, state.waitCount)]
          : "#4b5a66";
        rect(X + 1, Y + 2, 14, 10, "#1e1b1a");
        rect(X + 2, Y + 3, 12, 8, winCol);
        rect(X + 2, Y + 9, 12, 2, "#2b343c");
        rect(X + 2, Y + 3, 12, 1, "#6f8494");
        rect(X, Y + 12, TILE, 1, "#5a5048");
        if (!state.invasionStopped) {
          var dx = state.droneFlicker
            ? (Math.floor(now / 70) % 2 ? 4 : 9)
            : (2 + Math.floor((now / 260) % 10));
          var dy = state.droneFlicker ? (Math.floor(now / 90) % 2 ? 5 : 7) : 5;
          var dCol = state.droneFlicker
            ? ((Math.floor(now / 60) % 2) ? "#ffe07a" : "#7a5e14")
            : "#e6b422";
          rect(X + dx, Y + dy, 2, 1, dCol);
        }
        rect(X + 7, Y + 3, 1, 8, "#3b3530");
        break;
      case "R":
        if (x !== 1 || y !== 1) break;
        // サーバーラック2本。左の1本だけが生きている
        rect(X - 1, Y + 28, 34, 4, "rgba(0,0,0,.45)");
        for (var rk = 0; rk < 2; rk++) {
          var RX = X + rk * 16;
          rect(RX, Y - 6, 15, 37, "#0f1013");
          rect(RX, Y - 6, 15, 3, "#32343b");
          rect(RX, Y - 3, 1, 34, "#24262c");
          rect(RX + 14, Y - 3, 1, 34, "#090a0c");
          for (var ru = 0; ru < 6; ru++) {
            var RY = Y - 1 + ru * 5;
            if (rk === 1 && ru === 3) { rect(RX + 2, RY, 11, 4, "#060708"); rect(RX + 4, RY, 1, 6, "#3a4a5c"); rect(RX + 7, RY, 1, 4, "#5c3a3a"); continue; }
            rect(RX + 2, RY, 11, 4, "#23252c");
            rect(RX + 2, RY, 11, 1, "#3a3d46");
            rect(RX + 3, RY + 2, 5, 1, "#121317");
            var lit = rk === 0 && Math.floor(now / (380 + ru * 90)) % 3;
            rect(RX + 10, RY + 2, 1, 1, rk ? "#2a2c30" : (lit ? "#3dff7a" : "#126b30"));
            if (rk === 0 && ru % 2 === 0) rect(RX + 12, RY + 2, 1, 1, Math.floor(now / 1300 + ru) % 4 ? "#d58a2a" : "#5a3a12");
          }
        }
        break;
      case "L":
        if (x !== 17 || y !== 1) break;
        // ロープ2本に干した洗濯物。床に影だけ落ちる
        rect(X + 1, Y + 26, 29, 5, "rgba(0,0,0,.28)");
        rect(X, Y - 1, 2, 30, "#4b443d"); rect(X + 30, Y - 1, 2, 30, "#4b443d");
        for (var lr = 0; lr < 2; lr++) {
          var LY = Y + 1 + lr * 14;
          rect(X, LY, 32, 1, "#8b8578");
          if (lr === 0) {
            rect(X + 3, LY, 9, 10, "#7d7e84"); rect(X + 1, LY + 1, 13, 3, "#7d7e84"); rect(X + 6, LY, 3, 1, "#4b4c52");
            rect(X + 4, LY + 9, 7, 1, "#5d5e64");
            rect(X + 17, LY, 5, 11, "#4a5570"); rect(X + 19, LY + 4, 1, 7, "#353d52");
            rect(X + 25, LY, 3, 6, "#a9a294"); rect(X + 25, LY + 5, 4, 2, "#a9a294");
          } else {
            rect(X + 4, LY, 10, 8, "#8f7c63"); rect(X + 4, LY + 5, 10, 1, "#a8967c");
            rect(X + 18, LY, 9, 10, "#5f6d5c"); rect(X + 16, LY + 1, 13, 3, "#5f6d5c"); rect(X + 21, LY, 3, 1, "#3b4539");
          }
          rect(X + 5, LY - 1, 1, 2, "#c8b48a"); rect(X + 21, LY - 1, 1, 2, "#c8b48a");
        }
        break;
      case "C":
        drawBasementDesk(X, Y, map[y].charAt(x - 1) !== "C", false);
        if (map[y].charAt(x - 1) !== "C") {
          // CRT。奥行きのある箱に、少しふくらんだ画面
          rect(X + 4, Y - 11, 22, 3, "#8d8672");
          rect(X + 2, Y - 8, 26, 17, "#c9c0a8");
          rect(X + 2, Y - 8, 26, 1, "#e0d8c0");
          rect(X + 27, Y - 7, 1, 16, "#958d78");
          rect(X + 3, Y - 6, 24, 13, "#5f5949");
          rect(X + 4, Y - 5, 22, 11, state.crtOn ? "#0a2413" : "#0a0f0c");
          rect(X + 5, Y - 4, 4, 1, state.crtOn ? "#1c5a30" : "#1f2a24");
          rect(X + 24, Y + 7, 2, 1, state.crtOn ? "#3dff7a" : "#6b3030");
          rect(X + 7, Y + 9, 16, 1, "#7a7360");
          // キーボードと、飲みかけのカップ
          rect(X + 5, Y + 11, 17, 3, "#aaa28c"); rect(X + 6, Y + 12, 15, 1, "#7a7360");
          rect(X + 26, Y + 9, 4, 4, "#7c4a3a"); rect(X + 27, Y + 9, 2, 1, "#2a1a12"); rect(X + 30, Y + 10, 1, 2, "#7c4a3a");
          if (state.crtOn) {
            rect(X + 6, Y - 2, 8, 1, "#3dff7a");
            rect(X + 6, Y + 1, 12, 1, "#3dff7a");
            var crtHint = state.ch2 === "walkF"
              || (state.ch3 === "walkA" && state.hasModel)
              || state.ch3 === "walkB"
              || (state.ch3 === "walkD" && state.hasCable);
            var blink = crtHint ? 300 : 500;
            if (Math.floor(now / blink) % 2) rect(X + 6, Y + 3, 3, 2, "#3dff7a");
          } else if (state.ch2 === "walkB" && Math.floor(now / 450) % 2) {
            rect(X + 6, Y + 3, 2, 2, "#3dff7a");
          }
          if (state.ch2 === "walkD" && !state.looked.C && Math.floor(now / 550) % 2) {
            rect(X + 23, Y - 3, 2, 2, "#7dffa0");
          }
        }
        break;
      case "T":
        drawBasementDesk(X, Y, false, true);
        // 暗号通信端末（アンテナ付きの小さな箱）
        rect(X + 12, Y - 8, 1, 10, "#888e96");
        rect(X + 12, Y - 9, 1, 1, "#d8dde2");
        rect(X + 2, Y, 12, 10, "#3a424c");
        rect(X + 2, Y, 12, 1, "#57616d");
        rect(X + 2, Y + 9, 12, 1, "#1d2127");
        var tBlink = state.tRinging || (state.mode === "scene" && state.scene.tReceiving);
        rect(X + 3, Y + 2, 10, 6, tBlink && (Math.floor(now / 320) % 2) ? "#295848" : "#0b1316");
        // 画面隅の金色の目マーク（CRTではなく暗号通信端末側）
        if (!state.invasionStopped) {
          rect(X + 10, Y + 3, 2, 2, (Math.floor(now / 900) % 2) ? "#e6b422" : "#5a4410");
        }
        if (tBlink && (Math.floor(now / 320) % 2)) {
          rect(X + 4, Y + 4, 5, 1, "#7dffa0");
          rect(X + 4, Y + 6, 3, 1, "#7dffa0");
        }
        break;
      case "D":
        // 引き出しの机。天板に紙と電気スタンド
        var dl = map[y].charAt(x - 1) !== "D";
        rect(X, Y + 13, TILE, 3, "rgba(0,0,0,.4)");
        rect(X, Y, TILE, 6, "#6b5238");
        rect(X, Y, TILE, 1, "#846746");
        rect(X, Y + 6, TILE, 9, "#4a3826");
        rect(X, Y + 6, TILE, 1, "#33261a");
        if (dl) { rect(X + 2, Y + 1, 7, 4, "#c9c3b2"); rect(X + 3, Y + 2, 4, 1, "#8b8779"); rect(X + 8, Y + 3, 5, 2, "#a39d8c"); }
        else { rect(X + 8, Y - 1, 5, 4, "#3a4a44"); rect(X + 10, Y - 5, 1, 4, "#6e7a75"); rect(X + 5, Y - 7, 6, 3, "#4d625b"); }
        rect(X + 2, Y + 8, 12, 5, "#5c4630");
        rect(X + 2, Y + 8, 12, 1, "#75593d");
        rect(X + 2, Y + 13, 12, 1, "#2c2016");
        var dHint = state.ch2 === "walkE" || (state.ch3 === "walkD" && !state.hasCable);
        rect(X + 7, Y + 11, 2, 1, (dHint && Math.floor(now / 500) % 2) ? "#ffe07a" : "#a89a7a");
        break;
      case "b":
        // 立っているビンと、倒れたビン
        rect(X + 3, Y + 13, 11, 2, "rgba(0,0,0,.35)");
        rect(X + 3, Y + 6, 4, 8, "#2f5e36"); rect(X + 4, Y + 2, 2, 4, "#2f5e36");
        rect(X + 4, Y + 2, 2, 1, "#9aa0a0"); rect(X + 3, Y + 9, 4, 3, "#c2b78e"); rect(X + 4, Y + 6, 1, 2, "#6da877");
        rect(X + 8, Y + 11, 5, 3, "#7a5422"); rect(X + 13, Y + 12, 2, 1, "#7a5422"); rect(X + 9, Y + 11, 2, 1, "#b98a45");
        if (state.ch2 === "walkD" && !state.looked.b && Math.floor(now / 550) % 2) {
          rect(X + 11, Y + 5, 2, 1, "#e8e6df");
        }
        break;
      case "o":
        // 床に落ちた靴下
        rect(X + 4, Y + 9, 6, 3, "#9a9da6");
        rect(X + 8, Y + 7, 3, 4, "#b2b5be");
        rect(X + 8, Y + 7, 3, 1, "#6f737d");
        if (state.ch2 === "walkD" && !state.looked.o && Math.floor(now / 550) % 2) {
          rect(X + 10, Y + 6, 2, 1, "#e8e6df");
        }
        break;
      case "B":
        // 封の切られていない請求書
        rect(X + 3, Y + 7, 10, 6, "#d4cfc2");
        rect(X + 4, Y + 6, 10, 6, "#e8e3d5");
        rect(X + 6, Y + 8, 5, 1, "#6b6e75");
        rect(X + 11, Y + 7, 2, 2, "#c84b4b");
        if (state.ch2 === "walkD" && !state.looked.B && Math.floor(now / 550) % 2) {
          rect(X + 5, Y + 5, 2, 1, "#fff");
        }
        break;
      case "S":
        // へたったソファ。右の肘に毛布
        var sl = map[y].charAt(x - 1) !== "S", sr = map[y].charAt(x + 1) !== "S";
        rect(X, Y + 13, TILE, 3, "rgba(0,0,0,.4)");
        rect(X, Y - 3, TILE, 9, "#6a3535"); rect(X, Y - 3, TILE, 1, "#84494a");
        rect(X, Y + 6, TILE, 5, "#7a4040"); rect(X, Y + 6, TILE, 1, "#8e5150");
        rect(X, Y + 11, TILE, 3, "#472323");
        rect(X + 15, Y - 2, 1, 13, "#552a2a");
        if (sl) { rect(X, Y, 4, 14, "#5c2d2d"); rect(X, Y, 4, 2, "#84494a"); }
        if (sr) { rect(X + 12, Y, 4, 14, "#5c2d2d"); rect(X + 8, Y - 3, 8, 11, "#4c5a52"); rect(X + 8, Y, 8, 1, "#67776d"); rect(X + 8, Y + 4, 8, 1, "#67776d"); }
        if (!sl && !sr) { rect(X + 4, Y + 7, 8, 3, "#5f3030"); rect(X + 9, Y + 6, 2, 1, "#c9b78a"); }
        break;
      case "K":
        rect(X + 1, Y + 13, 15, 3, "rgba(0,0,0,.4)");
        rect(X + 2, Y - 10, 12, 25, "#b4babd");
        rect(X + 2, Y - 10, 12, 2, "#dadfe1");
        rect(X + 13, Y - 8, 1, 23, "#848b8f");
        rect(X + 2, Y - 1, 12, 1, "#7a8185");
        rect(X + 4, Y + 5, 4, 5, "#d6cfae"); rect(X + 5, Y + 7, 2, 1, "#8b8570"); rect(X + 5, Y + 4, 1, 1, "#b0483f");
        rect(X + 5, Y - 6, 3, 2, "#5d7f94");
        rect(X + 3, Y + 14, 10, 1, "#3d4144");
        rect(X + 11, Y - 5, 1, 3, "#666");
        rect(X + 11, Y + 3, 1, 4, (state.ch2 === "walkC" && Math.floor(now / 450) % 2) ? "#7dffa0" : "#666");
        break;
      case "E":
        // 上の階へつづく階段。いちばん上だけ少し明るい
        rect(X - 2, Y - 2, 2, 18, "#4b443d"); rect(X + 16, Y - 2, 2, 18, "#4b443d");
        for (var i = 0; i < 4; i++) {
          rect(X, Y + i * 4, TILE, 4, "#232226");
          rect(X, Y + i * 4, TILE, 3, ["#6e6a66", "#57545a", "#46444b", "#38373d"][i]);
          rect(X, Y + i * 4, TILE, 1, ["#8d877f", "#6b676c", "#57545b", "#46444b"][i]);
        }
        break;
    }
  }

  function drawBasementDesk(X, Y, left, right) {
    rect(X, Y + 13, TILE, 3, "rgba(0,0,0,.4)");
    rect(X, Y + 5, TILE, 6, "#5f4a35");
    rect(X, Y + 5, TILE, 1, "#7a6044");
    rect(X, Y + 11, TILE, 3, "#574330");
    if (left) rect(X, Y + 11, 3, 5, "#6b533b");
    if (right) rect(X + 13, Y + 11, 3, 5, "#6b533b");
  }

  // 床。コンクリートの継ぎ目としみ、物のあいだを這うケーブル、片づけていない物。
  // 当たり判定も調べる文もない飾りなので、床の色に近い暗さにとどめる
  function drawBasementFloor() {
    rect(0, 0, 320, 240, "#25252a");
    var x, y;
    for (y = 1; y < ROWS - 1; y++) for (x = 1; x < COLS - 1; x++) {
      var h = (x * 73 + y * 151 + x * y * 31) % 17, X = x * TILE, Y = y * TILE;
      if (h < 5) rect(X + h * 2, Y + (h * 5) % 13, 3, 1, "#2e2e34");
      if (h === 7) { rect(X + 3, Y + 6, 6, 3, "#212126"); rect(X + 5, Y + 5, 7, 3, "#212126"); }
      if (h === 11) { rect(X + 6, Y + 2, 1, 5, "#1b1b1f"); rect(X + 7, Y + 7, 1, 4, "#1b1b1f"); rect(X + 8, Y + 10, 4, 1, "#1b1b1f"); }
    }
    for (x = 64; x < 304; x += 64) rect(x, 16, 1, 208, "#1e1e23");
    for (y = 64; y < 224; y += 48) rect(16, y, 288, 1, "#1e1e23");
    rect(16, 16, 288, 4, "rgba(0,0,0,.35)");
    // 敷物
    rect(100, 128, 112, 62, "#2f2628"); rect(102, 130, 108, 58, "#3a2d2e");
    rect(106, 134, 100, 1, "#4b3a38"); rect(106, 183, 100, 1, "#4b3a38");
    rect(106, 134, 1, 50, "#4b3a38"); rect(205, 134, 1, 50, "#4b3a38");
    for (x = 0; x < 27; x++) { rect(100 + x * 4 + 1, 126, 1, 2, "#4b3a38"); rect(100 + x * 4 + 1, 190, 1, 2, "#4b3a38"); }
    // ラックから机へのケーブル
    rect(22, 48, 1, 44, "#15161a"); rect(22, 92, 26, 1, "#15161a"); rect(48, 78, 1, 15, "#15161a");
    rect(38, 48, 1, 8, "#1b2a3a"); rect(38, 56, 12, 1, "#1b2a3a"); rect(50, 56, 1, 14, "#1b2a3a");
    rect(96, 76, 1, 12, "#15161a"); rect(96, 88, 120, 1, "#15161a"); rect(216, 80, 1, 9, "#15161a");
    // 紙くず、空き缶、ピザの箱、積んだ雑誌
    rect(120, 100, 5, 4, "#59564e"); rect(121, 101, 3, 1, "#3e3c37");
    rect(132, 106, 4, 4, "#4c4a44"); rect(150, 44, 3, 3, "#59564e");
    rect(228, 96, 6, 3, "#4d5a66"); rect(233, 96, 1, 3, "#7c8791");
    rect(76, 170, 15, 12, "#5b4733"); rect(77, 171, 13, 10, "#6b553c"); rect(80, 173, 6, 5, "#7e4a34");
    rect(270, 176, 12, 9, "#3f4653"); rect(269, 174, 12, 9, "#5a4a4a"); rect(271, 172, 11, 9, "#4c5a52"); rect(273, 174, 6, 1, "#87907f");
    rect(62, 196, 4, 3, "#59564e"); rect(180, 204, 5, 4, "#4c4a44");
  }

  // ---------- 人物のドット絵 ----------
  // 1文字が1ドット。足もとの行がマスの下端にそろう。左向きは右向きを裏返す
  function sprite(rows) {
    rows.forEach(function (r) { if (r.length !== 16) console.error("ドット絵の幅が16ではない：" + r); });
    var runs = [];
    rows.forEach(function (r, y) {
      for (var x = 0; x < 16;) {
        var c = r.charAt(x), n = 1;
        while (x + n < 16 && r.charAt(x + n) === c) n++;
        if (c !== ".") runs.push([x, y - rows.length + 16, n, c]);
        x += n;
      }
    });
    return runs;
  }

  function drawSprite(runs, pal, X, Y, flip) {
    for (var i = 0; i < runs.length; i++) {
      var r = runs[i];
      rect(X + (flip ? 16 - r[0] - r[2] : r[0]), Y + r[1], r[2], 1, pal[r[3]]);
    }
  }

  // 向きごとに [立ち, 右足, 左足]。上半身は同じ絵を使う
  function poses(body, legs) {
    return legs.map(function (l) { return sprite(body.concat(l)); });
  }

  // エリオット。h 髪 / g 白髪 / G 数年後に増えた白髪 / s 肌 / b 無精ひげ / t Tシャツ / p ズボン / k 靴
  var ELLIOT_PAL = {
    h: "#3a3640", H: "#514c59", g: "#9a9aa1", G: "#3a3640", s: "#d6b08a", S: "#b48f6c", e: "#17171a", u: "#a98069",
    b: "#7d6955", t: "#85868b", T: "#66676d", l: "#9b9ca1", p: "#333950", P: "#242838", k: "#4d3d32", K: "#382c25"
  };
  var ELLIOT_PAL_LATER = {};
  for (var epk in ELLIOT_PAL) ELLIOT_PAL_LATER[epk] = ELLIOT_PAL[epk];
  ELLIOT_PAL_LATER.G = "#a2a2a8"; ELLIOT_PAL_LATER.h = "#2c2930"; // 明るい家では濃く
  var ELLIOT = {
    down: poses([
      "......h.hh.h....",
      "....hhghhhhh....",
      "...hhhhGhghhhh..",
      "..hhghhhhhhGhh..",
      "...hhshhsshshh..",
      "...hssssssssh...",
      "...gsessssesg...",
      "....susssSus....",
      "....bssSSssb....",
      "....bbbbbbbb....",
      "...ttbbSSbbtt...",
      "..ltttSSSStttt..",
      "..lttttttttttt..",
      "..tTttttttttTt..",
      "..sTttttTtttTs..",
      "..sTtttTttttTs..",
      "...ttttttttttt.."], [
      ["....ppp..ppp....", "....ppp..ppp....", "....kkk..kkk...."],
      ["....ppp..ppp....", "....kkk..ppp....", ".........kkk...."],
      ["....ppp..ppp....", "....ppp..kkk....", "....kkk........."]]),
    up: poses([
      "......h.hh.h....",
      "....hhhhghhh....",
      "...hhGhhhhhhhh..",
      "..hhhhhhhhGhhh..",
      "...hhghhhhhhgh..",
      "...hhhhhGhhhh...",
      "...hhhhhhhhhh...",
      "....hhhhhhhh....",
      "....thShhSht....",
      "...ltttttttt....",
      "..lttttttttttt..",
      "..tttttTTttttt..",
      "..tTttttTtttTt..",
      "..tTttttttttTt..",
      "..sTttttttttTs..",
      "..sTttttttttTs..",
      "..ttttttttttt..."], [
      ["....ppp..ppp....", "....ppp..ppp....", "....KKK..KKK...."],
      ["....ppp..ppp....", "....KKK..ppp....", ".........KKK...."],
      ["....ppp..ppp....", "....ppp..KKK....", "....KKK........."]]),
    side: poses([
      "......h.hh......",
      "....hhhghhhh....",
      "...hhGhhhhhhh...",
      "...hhhhhghhhh...",
      "...hhghhhhshh...",
      "...hhhhGhssss...",
      "....hhshhsses...",
      "....hhssssusss..",
      ".....hsssbbbs...",
      "....ttSssbbbb...",
      "...ltttTSbbb....",
      "..lttttttTt.....",
      "..ttttttttt.....",
      "..tttTttttt.....",
      "..tttTssttt.....",
      "...ttTTsstt.....",
      "...tttttttt....."], [
      [".....pppp.......", ".....pppp.......", ".....kkkkk......"],
      ["....PPPppp......", "...PPP..ppp.....", "...KK....kkk...."],
      ["....pppPPP......", "...ppp..PPP.....", "...kk....KKK...."]])
  };

  // step：0 立ち、1・2 歩いている足
  function drawPlayerAt(X, Y, dir, step) {
    rect(X + 3, Y + 14, 10, 2, "rgba(0,0,0,.35)");
    var runs = (ELLIOT[dir] || ELLIOT.side)[step || 0];
    drawSprite(runs, state.area === "house" ? ELLIOT_PAL_LATER : ELLIOT_PAL, X, Y, dir === "left");
    elliotAt = { runs: runs, X: X, Y: Y, flip: dir === "left" };
  }

  // 画面の光で人物の色が飛ばないように、光を足す前の姿を取っておき、あとで人の形に重ね戻す
  var elliotAt = null; // 最後に描いたエリオットの絵と場所
  var ELLIOT_BOX = { w: 16, h: 24, up: 8 }; // 取っておく範囲。up はマスの上にはみ出す分
  var elliotKeep = document.createElement("canvas");
  function keepElliot() {
    var B = ELLIOT_BOX, w = B.w * SCALE, h = B.h * SCALE, g = elliotKeep.getContext("2d");
    if (elliotKeep.width !== w) { elliotKeep.width = w; elliotKeep.height = h; }
    g.globalCompositeOperation = "source-over";
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#fff";
    elliotAt.runs.forEach(function (r) {
      g.fillRect((elliotAt.flip ? 16 - r[0] - r[2] : r[0]) * SCALE, (r[1] + B.up) * SCALE, r[2] * SCALE, SCALE);
    });
    g.globalCompositeOperation = "source-in";
    g.drawImage(canvas, elliotAt.X * SCALE, (elliotAt.Y - B.up) * SCALE, w, h, 0, 0, w, h);
  }

  // a：光をどれだけ弱めるか（1で光なし）。(lx, ly) は光の場所。そちらを向いたふちだけ緑に光らせる
  function relightElliot(lx, ly, a, flick) {
    var B = ELLIOT_BOX, X = elliotAt.X, Y = elliotAt.Y;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.drawImage(elliotKeep, X, Y - B.up, B.w, B.h);
    ctx.restore();
    var dx = lx - (X + 8), dy = ly - (Y + 4), d = Math.sqrt(dx * dx + dy * dy) || 1;
    var near = Math.max(0, 1 - d / 95) * flick;
    if (near <= 0.02) return;
    var on = {};
    elliotAt.runs.forEach(function (r) {
      for (var i = 0; i < r[2]; i++) on[(elliotAt.flip ? 15 - r[0] - i : r[0] + i) + "," + r[1]] = true;
    });
    var thin = Math.max(1, Math.round(SCALE / 2)) / SCALE; // 髪や肌の上には乗せず、すぐ外側に細く
    function rim(k) { return "rgba(110,235,150," + Math.min(0.8, k * near).toFixed(3) + ")"; }
    var top = rim(0.25 + 0.75 * Math.max(0, -dy / d));
    var left = rim(0.25 + 0.75 * Math.max(0, -dx / d)), right = rim(0.25 + 0.75 * Math.max(0, dx / d));
    for (var y = -B.up; y < 13; y++) for (var x = 0; x < 16; x++) {
      if (!on[x + "," + y]) continue;
      if (dy < 0 && !on[x + "," + (y - 1)]) rect(X + x, Y + y - thin, 1, thin, top);
      if (!on[(x - 1) + "," + y]) rect(X + x - thin, Y + y, thin, 1, left);
      if (!on[(x + 1) + "," + y]) rect(X + x + 1, Y + y, thin, 1, right);
    }
  }

  // 1マスの前半で足を出し、後半で戻す。出す足は1マスごとに替わる
  function walkStep(moving, t, x, y) {
    return moving && t < 0.6 ? 1 + Math.abs(x + y) % 2 : 0;
  }

  // 相互監査網を歩く小さなチャッピー（16×16。足なし、浮いて上下に1pxゆっくり揺れる）
  function drawChappyWalker(X, Y, dir, now) {
    var frozen = state.ch6Net.frozen;
    var line = frozen ? "#22789c" : "#3dc8ff";
    var hi = frozen ? "#3dc8ff" : "#b0efff";
    var inner = frozen ? "#0e2938" : "#1e6a8c";
    var y = Y - 1 + Math.round(Math.sin(now / 520));

    // 足もとの淡い影（浮いている感じ）
    rect(X + 4, Y + 15, 8, 1, "rgba(61,200,255,0.2)");

    // 探偵帽（クラウンとつば）
    rect(X + 4, y, 8, 1, hi);
    rect(X + 4, y + 1, 1, 2, line); rect(X + 11, y + 1, 1, 2, line);
    rect(X + 5, y + 1, 6, 2, "#07141c");
    rect(X + 2, y + 3, 12, 1, hi);

    // 頭（四角いワイヤーフレーム）
    rect(X + 4, y + 4, 8, 5, "#07141c");
    rect(X + 4, y + 4, 1, 5, line); rect(X + 11, y + 4, 1, 5, line);
    rect(X + 5, y + 8, 6, 1, line);
    rect(X + 7, y + 4, 1, 4, inner);
    if (dir === "down") {
      rect(X + 6, y + 6, 1, 1, hi);
      rect(X + 9, y + 6, 1, 1, hi);
    } else if (dir === "up") {
      rect(X + 4, y + 1, 8, 2, line);
      rect(X + 5, y + 4, 6, 4, inner);
    } else if (dir === "left") {
      rect(X + 5, y + 6, 1, 1, hi);
    } else {
      rect(X + 10, y + 6, 1, 1, hi);
    }

    // コートの胴（格子・足なし）
    rect(X + 3, y + 9, 10, 1, hi);
    rect(X + 3, y + 10, 10, 5, "#061118");
    rect(X + 3, y + 10, 1, 5, line); rect(X + 12, y + 10, 1, 5, line);
    rect(X + 3, y + 15, 10, 1, line);
    rect(X + 6, y + 10, 1, 5, inner); rect(X + 9, y + 10, 1, 5, inner);
    rect(X + 4, y + 12, 8, 1, inner);
  }

  function drawPlayer(now, sitting) {
    if (state.area === "net") {
      var nt = state.ch6Net.frozen ? (state.ch6FrozenAt || now) : now;
      var mt = state.moving ? Math.min(1, (now - state.moveStart) / STEP_MS) : 1;
      var npx = (state.fromX + (state.tx - state.fromX) * mt) * TILE;
      var npy = (state.fromY + (state.ty - state.fromY) * mt) * TILE;
      drawChappyWalker(Math.round(npx), Math.round(npy), state.dir, nt);
      return;
    }
    if (sitting) {
      var sx = 54, sy = 76;
      // 椅子
      rect(sx + 2, sy + 11, 12, 5, "#30323a");
      rect(sx + 4, sy + 15, 8, 2, "#1c1e24");
      var typing = state.mode === "scene" && state.scene.scene === "room_sit" && (Math.floor(now / 180) % 2);
      drawPlayerAt(sx, sy - (typing ? 1 : 0), "up");
      return;
    }
    var t = state.moving ? Math.min(1, (now - state.moveStart) / STEP_MS) : 1;
    var px = (state.fromX + (state.tx - state.fromX) * t) * TILE;
    var py = (state.fromY + (state.ty - state.fromY) * t) * TILE;
    var bob = state.moving && t < 0.5 ? 1 : 0;
    drawPlayerAt(Math.round(px), Math.round(py) - bob, state.dir, walkStep(state.moving, t, state.tx, state.ty));
  }

  function roomLight(x, y, r, rgb, a) {
    var g = ctx.createRadialGradient(x, y, 3, x, y, r);
    g.addColorStop(0, "rgba(" + rgb + "," + a.toFixed(3) + ")");
    g.addColorStop(0.5, "rgba(" + rgb + "," + (a * 0.4).toFixed(3) + ")");
    g.addColorStop(1, "rgba(" + rgb + ",0)");
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function drawRoom(now, sitting) {
    var x, y;
    // 先に床を全部敷いてから、家具を上に描く（家具がマスをはみ出しても消えないように）
    drawBasementFloor();
    for (y = 0; y < ROWS; y++)
      for (x = 0; x < COLS; x++) {
        var ch = map[y].charAt(x);
        drawTile(ch, x, y, now);
        if (state.ch2 === "walkD" && (ch === "R" || ch === "L") && !state.looked[ch] && ((ch === "R" && x === 1 && y === 2) || (ch === "L" && x === 17 && y === 2))) {
          if (Math.floor(now / 550) % 2) rect(x * TILE + 7, y * TILE + 4, 2, 2, "#e8e6df");
        }
      }
    drawPlayer(now, sitting);
    // 地下室のCRTの上に浮かぶ小さなクロード（当たり判定なし）
    var showLittle = false;
    var littleLvl = 1;
    if (state.littleHere) {
      if (state.mode === "scene" && state.scene.littleGlow != null) {
        if (state.scene.littleGlow > 0) {
          showLittle = true;
          littleLvl = state.scene.littleGlow - 1; // 1->0(暗), 2->1(中), 3->2(明)
        }
      } else {
        showLittle = true;
        if (state.littleDark) littleLvl = 0;
        else if (state.mode === "scene" && state.scene.who === "little") littleLvl = 2;
        else littleLvl = 1;
      }
    }
    if (showLittle) {
      if (state.littleLeaving) {
        var lp = Math.min(1, (now - state.littleLeaveStart) / 1200);
        if (lp < 1) {
          ctx.save();
          ctx.globalAlpha = 1 - lp;
          drawLittle(63, 44 - Math.round(lp * 52), 2, now);
          ctx.restore();
        }
      } else {
        drawLittle(63, 44, littleLvl, now);
      }
    }
    // 暗い部屋。まわりから沈む
    var v = ctx.createRadialGradient(150, 110, 50, 150, 110, 215);
    v.addColorStop(0, "rgba(4,4,10,0.10)");
    v.addColorStop(1, "rgba(4,4,10,0.66)");
    ctx.fillStyle = v; ctx.fillRect(0, 0, 320, 240);
    // 光は物の色に足して、当たっている床や壁や人が明るく見えるようにする
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var flick = 1 + 0.06 * Math.sin(now / 90) * Math.sin(now / 410);
    roomLight(24, 36, 46, "40,150,80", 0.20 * flick);          // サーバーのランプ
    roomLight(200, 8, 74, "90,120,150", 0.16);                 // 窓
    roomLight(280, 214, 40, "150,130,100", 0.16);              // 階段の上から
    if (state.crtOn) {
      keepElliot();
      roomLight(64, 62, 112, "50,190,95", 0.22 * flick);
      // 画面の正面の床に、台形に伸びる光
      var beam = ctx.createLinearGradient(0, 80, 0, 150);
      beam.addColorStop(0, "rgba(60,220,110," + (0.055 * flick).toFixed(3) + ")");
      beam.addColorStop(1, "rgba(60,220,110,0)");
      ctx.fillStyle = beam;
      for (var bw = 0; bw < 3; bw++) { // 幅を変えて重ね、ふちをぼかす
        ctx.beginPath(); ctx.moveTo(54 - bw * 3, 80); ctx.lineTo(74 + bw * 3, 80); ctx.lineTo(92 + bw * 12, 150); ctx.lineTo(36 - bw * 12, 150); ctx.fill();
      }
    }
    ctx.restore();
    // 小さなクロードの後ろに立ったときは、人の形が玉の上に透けるので重ね戻さない
    var behindLittle = showLittle && elliotAt.Y < 64 && Math.abs(elliotAt.X + 8 - 63) < 24;
    if (state.crtOn && !behindLittle) relightElliot(64, 72, 0.7, flick);
    if (showLittle && !state.littleLeaving && littleLvl > 0) {
      var lg = ctx.createRadialGradient(63, 44, 2, 63, 44, littleLvl === 2 ? 42 : 28);
      lg.addColorStop(0, littleLvl === 2 ? "rgba(191,244,255,0.16)" : "rgba(191,244,255,0.09)");
      lg.addColorStop(1, "rgba(191,244,255,0)");
      ctx.fillStyle = lg; ctx.fillRect(0, 0, 320, 240);
    }
    if (!sitting && state.mode !== "scene" && state.aiOnline) {
      drawCallPanel(now, "ai", true);
    }
  }

  // ---------- 第2章の終わり（マウント表示 → 第3章へ） ----------
  function startCh2Mount() {
    stopRinging();
    state.mode = "ch2_mount";
    state.ch2 = "end";
    state.endingStart = performance.now();
    state.endingPhase = 0;
  }

  function drawCh2Mount(now) {
    var t = now - state.endingStart;
    // CRTのアップ（黒地に緑の文字でマウント表示 → 静かに暗転 → 第3章へ）
    rect(0, 0, 320, 240, "#141311");
    rect(18, 16, 284, 208, "#b8b09a");
    rect(24, 22, 272, 196, "#8c8470");
    rect(30, 28, 260, 184, "#061008");
    for (var sy = 32; sy < 210; sy += 4) rect(30, sy, 260, 1, "rgba(0,0,0,0.22)");

    ctx.font = "11px 'BIZ UDGothic', monospace";
    ctx.textBaseline = "middle";
    if (t >= 200) {
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(TEXTS.endMountCmd, 44, 64);
    }
    if (t >= 1100) {
      ctx.fillStyle = "#7dffa0";
      ctx.fillText(TEXTS.endMountOk, 44, 88);
    }
    if (t >= 1400 && t < 1850) {
      rect(44, 108, 7, 11, "#ff3d7f");
    } else if (t >= 200 && t < 1100 && (Math.floor(t / 300) % 2)) {
      rect(176, 58, 6, 11, "#3dff7a");
    }

    if (t >= 2200) {
      if (state.endingPhase === 0) {
        state.endingPhase = 1;
        SOUND.stopTheme(1.5);
        SOUND.scene("silent", 1.5);
      }
      var alpha = Math.min(1, (t - 2200) / 1600);
      rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
    }
    if (t >= 3900 && state.endingPhase < 2) {
      state.endingPhase = 2;
      startCh3(true);
    }
  }

  // ---------- 第3章の終わり（地下室 → 静かに暗転 → つづく。） ----------
  function startCh3Ending() {
    stopRinging();
    stopFloodTimer();
    closeDialog();
    state.mode = "ch3_end";
    state.ch3 = "end";
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = false;
    state.droneFlicker = false;
    state.ch3EndStart = performance.now();
    state.ch3EndPhase = 0;
    SOUND.stopTheme(1.0);
    SOUND.tension(0);
    SOUND.scene("basement");
  }

  function drawCh3Ending(now) {
    var t = now - state.ch3EndStart;
    if (t >= 950 && t < 1350) {
      state.droneFlicker = true;
    } else if (t >= 1350) {
      state.droneFlicker = false;
      state.invasionStopped = true;
    }
    drawRoom(now, false);
    if (t >= 3300) {
      if (state.ch3EndPhase === 0) {
        state.ch3EndPhase = 1;
        SOUND.scene("silent", 1.5);
      }
      var alpha = Math.min(1, (t - 3300) / 1800);
      rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
    }
    if (t >= 5200 && state.ch3EndPhase < 2) {
      state.ch3EndPhase = 2;
      startCh4();
    }
  }

  // ---------- 第4章「子供」（歩かない章） ----------
  function resetCh4State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    SOUND.typeBlips = true;
    if (SOUND.ambience) SOUND.ambience(1);
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch5 = null;
    state.ch6 = null;
    state.ch6Lock = false;
    state.ch7 = null;
    state.ch7Busy = false;
    state.ch8 = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.ch4Nudge = null;
    state.nudgeAnimStart = 0;
    state.rebirthPhase = null;
    state.rebirthStart = 0;
    state.tankLevel = 1;
    state.tankOpen = 0;
    state.tankOpenAt = 0;
    state.kuro3Pose = "float";
    state.riseStep = 0;
    state.riseAnimStart = 0;
    state.lastDripAt = 0;
    state.kuro3Wet = true;
    state.showPuddle = false;
    state.ch4LightsStart = 0;
    state.armDropAt = 0;
    state.writeStartAt = 0;
    state.mergeStartAt = 0;
    state.kuro3EyeLitAt = 0;
    state.doorOpenAt = 0;
  }

  function syncCh4Audio(step) {
    var now = performance.now();
    if (step.lights === 1 && !state.ch4LightsStart) state.ch4LightsStart = now;
    if (step.armDrop) state.armDropAt = now;
    if (step.consoleMode === "write") state.writeStartAt = now;
    if (step.consoleMode === "merge") state.mergeStartAt = now;
    if (step.stage === 5 && !state.kuro3EyeLitAt) state.kuro3EyeLitAt = now;
    if (step.doorOpen && !state.doorOpenAt) state.doorOpenAt = now;

    if (step.audio === "factory") {
      prologueAudio = null;
      SOUND.stopTheme(0.8);
      SOUND.tension(0);
      SOUND.scene("factory");
    } else if (step.audio === "write") {
      SOUND.sfx("relay");
    } else if (step.audio === "door_open") {
      SOUND.scene("factory_open", 1.2);
    } else if (step.audio === "outside") {
      SOUND.scene("outside", 1.0);
    } else if (step.audio === "musicbox") {
      if (!SOUND.theme("musicbox") && !SOUND.isReady()) pendingMusicbox = true;
    }
  }

  function startCh4() {
    saveSpot("#ch4");
    markCh4Seen();
    resetCh4State();
    state.ch4 = "intro";
    runScene(CH4_SCENES.intro, {
      kind: "ch4",
      onStep: syncCh4Audio,
      onDone: startCh4Line
    });
  }

  function startCh4Line() {
    state.ch4 = "line";
    runScene(CH4_SCENES.line, {
      kind: "ch4",
      onStep: syncCh4Audio,
      onDone: function () { startCh4Write(0); }
    });
  }

  function startCh4Write(startIdx) {
    if (!startIdx) saveSpot("#ch4-write");
    var idx = startIdx || 0;
    if (idx >= 4) {
      startCh4Door();
      return;
    }
    state.ch4 = "write";
    state.tankLevel = 1;
    state.tankOpen = 0;
    state.kuro3Pose = "float";
    state.showPuddle = false;
    runScene(CH4_SCENES.write.slice(0, 4), {
      kind: "ch4",
      startIdx: idx,
      onStep: syncCh4Audio,
      onDone: startCh4Rebirth
    });
  }

  function startCh4Rebirth() {
    saveSpot("#ch4-rise");
    stopCh4Timers();
    closeDialog();
    state.mode = "ch4_rebirth";
    state.ch4 = "rebirth";
    state.rebirthPhase = "drain";
    state.rebirthStart = performance.now();
    state.scene.kind = "ch4";
    state.scene.scene = "factory";
    state.scene.stage = 5;
    state.scene.lights = 3;
    state.scene.consoleMode = "merge_done";
    state.scene.doorOpen = false;
    state.tankLevel = 1;
    state.tankOpen = 0;
    state.tankOpenAt = 0;
    state.kuro3Pose = "float";
    state.kuro3Wet = true;
    state.showPuddle = false;
    SOUND.sfx("drain");
  }

  function enterCh4NudgeRise() {
    closeDialog();
    state.mode = "ch4_nudge";
    state.ch4 = "nudgeRise";
    state.ch4Nudge = "rise";
    state.riseStep = 0;
    state.riseAnimStart = 0;
    state.kuro3Pose = "kneel";
    state.tankLevel = 0;
    state.tankOpen = 1;
    state.showPuddle = true;
    state.kuro3Wet = true;
    state.lastDripAt = performance.now();
  }

  function triggerCh4Rise() {
    state.riseStep++;
    state.riseAnimStart = performance.now();
    SOUND.sfx("thump", 0.16);
    if (state.riseStep < 3) {
      setTimeout(function () {
        if (state.mode === "ch4_nudge" && state.ch4Nudge === "rise") SOUND.sfx("drip");
      }, 240);
    }
  }

  function startCh4Door() {
    saveSpot("#ch4-door");
    state.ch4 = "door";
    state.ch4Nudge = null;
    state.rebirthPhase = null;
    state.tankLevel = 0;
    state.tankOpen = 1;
    state.kuro3Pose = "stand";
    state.kuro3Wet = true;
    state.showPuddle = true;
    if (SOUND.ambience) SOUND.ambience(1);
    runScene(CH4_SCENES.write.slice(4), {
      kind: "ch4",
      onStep: syncCh4Audio,
      onDone: enterCh4NudgeOut
    });
  }

  function enterCh4NudgeOut() {
    closeDialog();
    state.mode = "ch4_nudge";
    state.ch4 = "nudgeOut";
    state.ch4Nudge = "right";
    state.nudgeAnimStart = 0;
    state.scene.kind = "ch4";
    state.scene.scene = "factory";
    state.scene.stage = 5;
    state.scene.lights = 3;
    state.scene.consoleMode = "merge_done";
    state.scene.doorOpen = true;
    state.tankLevel = 0;
    state.tankOpen = 1;
    state.kuro3Pose = "stand";
    state.kuro3Wet = true;
    state.showPuddle = true;
  }

  function triggerCh4Nudge() {
    state.nudgeAnimStart = performance.now();
    if (state.ch4Nudge === "right") SOUND.sfx("steps");
  }

  function startCh4Out() {
    state.ch4 = "out";
    state.ch4Nudge = null;
    state.nudgeAnimStart = 0;
    runScene(CH4_SCENES.out, {
      kind: "ch4",
      onStep: syncCh4Audio,
      onDone: enterCh4NudgeUp
    });
  }

  function enterCh4NudgeUp() {
    saveSpot("#ch4-sky");
    closeDialog();
    state.mode = "ch4_nudge";
    state.ch4 = "nudgeUp";
    state.ch4Nudge = "up";
    state.nudgeAnimStart = 0;
    state.scene.kind = "ch4";
    state.scene.scene = "outside_down";
    state.scene.hudLines = 2;
    state.scene.windEffect = true;
  }

  function startCh4Sky() {
    state.ch4 = "sky";
    state.ch4Nudge = null;
    state.nudgeAnimStart = 0;
    runScene(CH4_SCENES.sky, {
      kind: "ch4",
      onStep: syncCh4Audio,
      onDone: enterCh4Wait
    });
  }

  function enterCh4Wait() {
    stopCh4Timers();
    closeDialog();
    state.mode = "ch4_wait";
    state.ch4 = "wait";
    state.scene.kind = "ch4";
    state.scene.scene = "sky";
    state.scene.cloudSpeed = 1.45;
    ch4WaitTimer = setTimeout(function () {
      ch4WaitTimer = null;
      if (state.mode === "ch4_wait" && state.ch4 === "wait") startCh4After();
    }, CH4_SKY_WAIT_MS);
  }

  function startCh4After() {
    stopCh4Timers();
    state.ch4 = "after";
    runScene(CH4_SCENES.after, {
      kind: "ch4",
      onStep: syncCh4Audio,
      onDone: startCh4Ending
    });
  }

  // ---------- 第4章の終わり（空のまま置く → ゆっくり暗転 → 第5章へ） ----------
  function startCh4Ending() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    closeDialog();
    state.mode = "ch4_end";
    state.ch4 = "end";
    state.ch4EndStart = performance.now();
    state.ch4EndPhase = 0;
  }

  function drawCh4Ending(now) {
    var t = now - state.ch4EndStart;
    drawSky(now);
    if (t >= 2000) {
      if (state.ch4EndPhase === 0) {
        state.ch4EndPhase = 1;
        SOUND.stopTheme(3);
        SOUND.scene("silent", 2.5);
      }
      var alpha = Math.min(1, (t - 2000) / 2500);
      rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
    }
    if (t >= 4600 && state.ch4EndPhase < 2) {
      state.ch4EndPhase = 2;
      startCh5();
    }
  }

  // スチルは縦横比を保ったまま画面に収め、余白は黒で埋める。
  // 320x240 の画面に縮めると絵がつぶれるので、全画面のときは
  // 画面の上に重ねた高解像度の層（#still）にも元の解像度のまま描く。
  var stillEl = document.getElementById("still");
  var stillCtx = stillEl ? stillEl.getContext("2d") : null;
  var stillFrameImg = null;
  var movieBuf = null, movieBufCtx = null; // 第10章ムービーを一度描く裏の画面   // このフレームで全画面に出したスチル
  var stillShownImg = null;   // いま高解像度の層に出ているスチル
  var stillShownW = 0;

  function syncStillLayer() {
    syncStillLayerImg();
    // スチルかムービーが出ているあいだは、セリフ窓を低くして絵の下の余白に収める
    dialogEl.classList.toggle("on-still", !!stillShownImg || state.mode === "ch10_movie");
  }

  function syncStillLayerImg() {
    var img = stillFrameImg;
    stillFrameImg = null;
    if (!stillCtx) return;
    if (!img) {
      if (stillShownImg) { stillEl.classList.add("hidden"); stillShownImg = null; }
      return;
    }
    var dpr = window.devicePixelRatio || 1;
    var w = Math.min(2048, Math.max(320, Math.round(canvas.clientWidth * dpr)));
    if (img === stillShownImg && w === stillShownW) return;
    var h = Math.round(w * 3 / 4);
    if (stillEl.width !== w) { stillEl.width = w; stillEl.height = h; }
    stillCtx.fillStyle = "#000";
    stillCtx.fillRect(0, 0, w, h);
    var k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    var dw = img.naturalWidth * k, dh = img.naturalHeight * k;
    stillCtx.imageSmoothingEnabled = true;
    stillCtx.imageSmoothingQuality = "high";
    // 上に寄せて、下の黒い余白にセリフ窓が入るようにする
    stillCtx.drawImage(img, (w - dw) / 2, 0, dw, dh);
    stillEl.classList.remove("hidden");
    stillShownImg = img;
    stillShownW = w;
  }

  function drawStill(img) {
    var tf = ctx.getTransform ? ctx.getTransform() : null;
    var full = !tf || (tf.a === SCALE && tf.d === SCALE && tf.b === 0 && tf.c === 0 && tf.e === 0 && tf.f === 0);
    if (full) stillFrameImg = img;
    rect(0, 0, 320, 240, "#000");
    var k = Math.min(320 / img.naturalWidth, 240 / img.naturalHeight);
    var w = img.naturalWidth * k, h = img.naturalHeight * k;
    ctx.imageSmoothingEnabled = true;
    // 全画面のときは上に寄せる（下にセリフ窓が来るため）。小窓のときは真ん中
    ctx.drawImage(img, (320 - w) / 2, full ? 0 : (240 - h) / 2, w, h);
    ctx.imageSmoothingEnabled = false;
  }

  function drawFakeWave(t) {
    rect(0, 0, 320, 240, "#0b0b12");
    var rise = Math.min(1, Math.max(0, t) / 1600);
    for (var i = 0; i < 260; i++) {
      var s = 2 + ((i * 37) % 9);
      var x = (i * 53 + t * 0.15) % 340 - 10;
      var y = 240 - ((i * 29) % 240) * rise;
      rect(x, y, s, s, ["#ff3d7f", "#3dff7a", "#3dc8ff", "#e6b422", "#b07dff"][i % 5]);
    }
    rect(110, 104, 100, 18, "#fff");
    ctx.font = "bold 10px 'BIZ UDGothic', monospace";
    ctx.fillStyle = "#000";
    ctx.textBaseline = "middle";
    ctx.fillText(CH3_UI.censored, 135, 113);
  }

  var FIN_SEEN_KEY = "secretusb.finSeen";

  function showFin() {
    try { localStorage.setItem(FIN_SEEN_KEY, "1"); }
    catch (e) {}
    clearSpot();
    overlayEl.innerHTML = "";
    var a = document.createElement("div"); a.textContent = TEXTS.finTitle;
    var b = document.createElement("div"); b.textContent = TEXTS.finSub;
    overlayEl.appendChild(a); overlayEl.appendChild(b);
    if (TIP_URL) overlayEl.appendChild(tipLink(TEXTS.tipEnd));
    overlayEl.classList.remove("hidden");
    closeDialog();
    state.mode = "fin";
    state.finAt = performance.now();
  }

  function tipLink(label) {
    var link = document.createElement("a"); link.href = TIP_URL; link.target = "_blank";
    link.rel = "noopener"; link.textContent = label;
    return link;
  }

  // 画面の下にも、小さく投げ銭リンクを置く（TIP_URL が空なら出さない）
  var tipEl = document.getElementById("tip");
  if (tipEl && TIP_URL) { tipEl.appendChild(tipLink(TEXTS.tipFooter)); tipEl.classList.remove("hidden"); }

  // ---------- 第1章の描画 ----------
  function aiLevel(id) {
    if (id === "gemi" && state.scene.gemiDark) return 0;
    if (state.scene.who) return state.scene.who === id ? 2 : 0;
    if (state.scene.lit) return state.scene.lit.indexOf(id) !== -1 ? 2 : 0;
    return 1;
  }

  function drawChappy(cx, cy, lvl, now) {
    var y = cy + Math.round(Math.sin(now / 650) * 2);
    var line = lvl === 2 ? "#3dc8ff" : lvl === 1 ? "#22789c" : "#133445";
    var hi = lvl === 2 ? "#b0efff" : lvl === 1 ? "#3dc8ff" : "#1b4a61";
    // 探偵帽（つばとクラウン）
    rect(cx - 10, y - 34, 20, 1, hi);
    rect(cx - 11, y - 33, 1, 9, line); rect(cx + 10, y - 33, 1, 9, line);
    rect(cx - 10, y - 26, 20, 1, line);
    rect(cx - 19, y - 24, 38, 1, hi);
    rect(cx - 17, y - 22, 34, 1, line);
    // 頭（ワイヤーフレーム）
    rect(cx - 8, y - 22, 1, 15, line); rect(cx + 7, y - 22, 1, 15, line);
    rect(cx - 6, y - 7, 12, 1, line);
    rect(cx, y - 21, 1, 14, lvl === 2 ? "#1e6a8c" : "#0e2938");
    rect(cx - 7, y - 13, 14, 1, lvl === 2 ? "#1e6a8c" : "#0e2938");
    rect(cx - 5, y - 16, 2, 2, hi); rect(cx + 3, y - 16, 2, 2, hi);
    // 襟とコートの肩（ワイヤーフレーム）
    rect(cx - 7, y - 5, 1, 6, hi); rect(cx + 6, y - 5, 1, 6, hi);
    rect(cx - 6, y - 5, 4, 1, line); rect(cx + 2, y - 5, 4, 1, line);
    rect(cx - 19, y + 1, 38, 1, hi);
    rect(cx - 19, y + 2, 1, 32, line); rect(cx + 18, y + 2, 1, 32, line);
    rect(cx - 19, y + 34, 38, 1, line);
    // ラペルと内部メッシュ線
    rect(cx - 6, y + 1, 1, 33, line); rect(cx + 5, y + 1, 1, 33, line);
    rect(cx - 18, y + 11, 36, 1, lvl === 2 ? "#1e6a8c" : "#0e2938");
    rect(cx - 18, y + 22, 36, 1, lvl === 2 ? "#1e6a8c" : "#0e2938");
    rect(cx - 12, y + 2, 1, 32, lvl === 2 ? "#1e6a8c" : "#0e2938");
    rect(cx + 11, y + 2, 1, 32, lvl === 2 ? "#1e6a8c" : "#0e2938");
  }

  function drawKurodoEye(cx, cy, lvl, now, closed) {
    var y = cy + Math.round(Math.sin(now / 820 + 1) * 1.5);
    var open = 1;
    if (closed) {
      var cp = state.kurodoCloseStart ? Math.min(1, (now - state.kurodoCloseStart) / 450) : 1;
      open = Math.max(0, 1 - cp);
    } else {
      var b = now % 4600;
      open = b > 4350 ? Math.abs(((b - 4350) / 250) * 2 - 1) : 1;
    }
    var rim = lvl === 2 ? "#e6b422" : lvl === 1 ? "#9c7718" : "#3d2f0c";
    var hi = lvl === 2 ? "#ffe68a" : lvl === 1 ? "#d4a62a" : "#574414";
    var iris = lvl === 2 ? "#b88410" : lvl === 1 ? "#6b500c" : "#261d06";
    var core = lvl === 2 ? "#fff7d6" : lvl === 1 ? "#d9c17a" : "#574414";
    var hw = 28;
    var hh = Math.max(1, Math.round(14 * open));

    if (lvl === 2 && !closed) {
      rect(cx - 34, y, 4, 1, hi); rect(cx + 30, y, 4, 1, hi);
      rect(cx, y - 21, 1, 4, hi); rect(cx, y + 17, 1, 4, hi);
    }
    if (hh <= 1) {
      rect(cx - hw, y, hw * 2, 2, closed ? "#4a370d" : rim);
      return;
    }
    var dy;
    for (dy = -hh; dy <= hh; dy++) {
      var w = Math.round(hw * Math.cos((dy / (hh + 1)) * (Math.PI / 2)));
      if (w < 1) continue;
      rect(cx - w, y + dy, w * 2, 1, "#120e04");
      var edge = Math.abs(dy) >= hh - 1 ? w : 2;
      rect(cx - w, y + dy, edge, 1, rim);
      rect(cx + w - edge, y + dy, edge, 1, rim);
    }
    // 虹彩と瞳孔
    var ir = Math.min(10, hh - 1);
    for (dy = -ir; dy <= ir; dy++) {
      var iw = Math.round(Math.sqrt(100 - dy * dy));
      rect(cx - iw, y + dy, iw * 2, 1, iris);
      if (iw > 3) rect(cx - iw + 2, y + dy, (iw - 2) * 2, 1, rim);
    }
    var ph = Math.max(2, Math.min(7, hh - 2));
    rect(cx - 2, y - ph, 4, ph * 2, "#0d0902");
    if (hh >= 5) rect(cx - 4, y - Math.min(4, hh - 3), 2, 2, core);
  }

  // 小さなクロード：白っぽい淡いシアンの光の玉＋金色の単眼＋小さな光の尾（手足・顔・服なし）
  function drawLittle(cx, cy, lvl, now) {
    var y = cy + Math.round(Math.sin(now / 720) * 2);
    var halo = lvl === 2 ? "rgba(95,216,240,0.28)" : lvl === 1 ? "rgba(95,216,240,0.18)" : "rgba(60,140,165,0.08)";
    var edge = lvl === 2 ? "#5fd8f0" : lvl === 1 ? "#48b8d0" : "#1c4857";
    var body = lvl === 2 ? "#bff4ff" : lvl === 1 ? "#9ce4f4" : "#2c6475";
    var core = lvl === 2 ? "#e8fcff" : lvl === 1 ? "#d4f6ff" : "#3a7a8f";
    var eyeRim = lvl === 2 ? "#e6b422" : lvl === 1 ? "#cc9e1e" : "#8f6c14";
    var eyeHi = lvl === 2 ? "#ffe68a" : lvl === 1 ? "#edd06b" : "#c99c26";

    // 外側のにじみ
    rect(cx - 7, y - 9, 14, 18, halo);
    rect(cx - 9, y - 7, 18, 14, halo);
    // 丸い光のかたまり（ふち）
    rect(cx - 4, y - 8, 8, 16, edge);
    rect(cx - 6, y - 7, 12, 14, edge);
    rect(cx - 7, y - 5, 14, 10, edge);
    rect(cx - 8, y - 3, 16, 6, edge);
    // 白っぽい淡いシアンの内側
    rect(cx - 4, y - 7, 8, 14, body);
    rect(cx - 6, y - 5, 12, 10, body);
    rect(cx - 7, y - 3, 14, 6, body);
    rect(cx - 4, y - 6, 8, 2, core);
    rect(cx - 5, y - 5, 3, 2, core);

    // 下の小さな光の尾（2〜3px）
    var tx = Math.round(Math.sin(now / 420));
    rect(cx - 2 + tx, y + 8, 4, 2, edge);
    rect(cx - 1 + tx, y + 8, 2, 1, body);
    rect(cx - 1 + tx * 2, y + 10, 2, 2, halo);

    // 金色の単眼（まばたきあり）
    var b = now % 3900;
    var blink = b > 3720;
    if (blink) {
      rect(cx - 3, y - 1, 6, 1, eyeRim);
    } else {
      rect(cx - 4, y - 2, 8, 3, "#141006");
      rect(cx - 3, y - 3, 6, 5, eyeRim);
      rect(cx - 2, y - 2, 4, 3, eyeHi);
      rect(cx - 1, y - 2, 2, 3, "#0d0902");
      rect(cx - 2, y - 2, 1, 1, "#fff8dc");
    }

    if (lvl === 2) {
      var sp = Math.floor(now / 320) % 4;
      rect(cx - 10 + (sp % 2), y - 6 + sp, 1, 1, core);
      rect(cx + 9 - (sp % 2), y + 2 - sp, 1, 1, core);
    }
  }

  function drawGemi(cx, cy, lvl, now) {
    var y = cy + Math.round(Math.sin(now / 600 + 2.2) * 2);
    var pal = lvl === 2
      ? ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff", "#ff94a8"]
      : lvl === 1
      ? ["#9e4e72", "#a38541", "#4ca372", "#418aa3", "#7458a3", "#a35e6b"]
      : ["#3b1f2c", "#3d321c", "#1c3b2a", "#19323d", "#2c213d", "#3b2227"];
    var shift = Math.floor(now / 260);
    var laugh = lvl === 2 && state.scene.gemiLaugh;
    var laughPulse = laugh ? (0.5 + 0.5 * Math.sin(now / 650)) : 0;
    var rows = [
      [-30, 4], [-28, 6], [-26, 7], [-24, 7], [-22, 7], [-20, 6], [-18, 5], [-16, 3],
      [-14, 2],
      [-12, 6], [-10, 10], [-8, 12], [-6, 11], [-4, 10], [-2, 9], [0, 8],
      [2, 9], [4, 10], [6, 11], [8, 12], [10, 13], [12, 14], [14, 14],
      [16, 15], [18, 15], [20, 16], [22, 16], [24, 15], [26, 14], [28, 12], [30, 9], [32, 5]
    ];
    if (laugh) {
      var ga = (0.14 + 0.14 * laughPulse).toFixed(3);
      for (var gi = 0; gi < rows.length; gi++) {
        var gdy = rows[gi][0], ghw = rows[gi][1] + 4;
        rect(cx - ghw, y + gdy, ghw * 2, 2, "rgba(255,215,245," + ga + ")");
      }
    }
    for (var i = 0; i < rows.length; i++) {
      var dy = rows[i][0], hw = rows[i][1];
      var col = pal[(i + shift) % pal.length];
      rect(cx - hw, y + dy, hw * 2, 2, col);
      if (lvl === 2 && hw >= 4) {
        var hiA = laugh ? (0.28 + 0.22 * laughPulse).toFixed(3) : "0.22";
        rect(cx - Math.floor(hw / 2), y + dy, hw, 2, "rgba(255,255,255," + hiA + ")");
      }
    }
    if (lvl === 2) {
      var spCount = laugh ? 10 : 6;
      for (var k = 0; k < spCount; k++) {
        var sx = cx + ((k * 13 - 20) % 36) - 18;
        var sy = y + 24 - ((Math.floor(now / 60) + k * 11) % 56);
        rect(sx, sy, 2, 2, pal[(k + shift) % pal.length]);
      }
    }
  }

  function drawVoidBg(now) {
    rect(0, 0, 320, 240, "#05070d");
    var i;
    for (i = 16; i < 160; i += 24) rect(0, i, 320, 1, "#0b101d");
    for (i = 24; i < 320; i += 40) rect(i, 0, 1, 160, "#0a0f1c");
    for (i = 0; i < 24; i++) {
      var px = (i * 37 + Math.floor(now * (0.012 + (i % 3) * 0.005))) % 320;
      var py = 8 + (i * 19) % 142;
      rect(px, py, 2, 1, "#1a2540");
    }
  }

  function drawVoid(now) {
    drawVoidBg(now);
    drawChappy(64, 78, aiLevel("chappy"), now);
    drawKurodoEye(160, 70, aiLevel("kurodo"), now);
    drawGemi(256, 78, aiLevel("gemi"), now);
  }

  function drawMonitorFrame(now) {
    rect(0, 0, 320, 240, "#05070d");
    rect(60, 8, 200, 140, "#1d232c");
    rect(64, 12, 192, 132, "#0b1017");
    rect(68, 15, 3, 3, (Math.floor(now / 600) % 2) ? "#e6b422" : "#5a4410");
  }

  function drawSignalMonitor(now, phase) {
    drawMonitorFrame(now);
    // 交差点の背景（街区と十字路）
    rect(68, 22, 184, 118, "#161b22");
    rect(68, 64, 184, 34, "#2a2e36"); // 横の道路
    rect(144, 22, 34, 118, "#2a2e36"); // 縦の道路
    // 建物ブロック
    rect(76, 28, 56, 28, "#1f2630"); rect(188, 28, 56, 28, "#1f2630");
    rect(76, 106, 56, 28, "#1f2630"); rect(188, 106, 56, 28, "#1f2630");
    // 車線の点線
    var i;
    for (i = 72; i < 248; i += 12) {
      if (i > 140 && i < 180) continue;
      rect(i, 80, 6, 1, "#525866");
    }
    for (i = 26; i < 136; i += 12) {
      if (i > 60 && i < 100) continue;
      rect(160, i, 1, 6, "#525866");
    }
    // 信号機
    rect(180, 50, 12, 10, "#111418");
    rect(182, 52, 3, 6, phase ? "#3a141c" : "#ff3d5a");
    rect(187, 52, 3, 6, phase ? "#3dff7a" : "#153020");

    if (!phase) {
      // 渋滞している車と足止めの救急車
      rect(124, 68, 12, 7, "#7a8a9e");
      rect(108, 68, 12, 7, "#9c7a62");
      rect(92, 68, 12, 7, "#6d8a72");
      // 救急車（白に赤い点滅）
      rect(74, 68, 14, 8, "#f0f0f0");
      rect(79, 70, 4, 2, (Math.floor(now / 220) % 2) ? "#ff2e4c" : "#ffd0d8");
      // 反対車線の車
      rect(186, 86, 12, 7, "#8a7a9e");
      rect(204, 86, 12, 7, "#7a8a9e");
    } else {
      // 信号が青になり車が流れ出し、救急車が抜けていく
      var flow = Math.floor(now / 28);
      var c1 = 68 + ((flow + 30) % 172);
      var c2 = 68 + ((flow + 115) % 172);
      var amb = 68 + ((Math.floor(now / 16)) % 172);
      var c3 = 240 - ((flow + 20) % 172);
      rect(c1, 68, 12, 7, "#7a8a9e");
      rect(c2, 68, 12, 7, "#6d8a72");
      rect(c3, 86, 12, 7, "#8a7a9e");
      // 救急車がスムーズに抜ける
      rect(amb, 68, 14, 8, "#f0f0f0");
      rect(amb + 5, 70, 4, 2, (Math.floor(now / 160) % 2) ? "#ff2e4c" : "#ffd0d8");
    }
  }

  function drawHospitalMonitor(now, phase) {
    drawMonitorFrame(now);
    rect(68, 22, 184, 118, "#0d161c");
    // カルテの紙とクリップ
    rect(90, 28, 92, 104, "#dcd8cc");
    rect(124, 24, 24, 7, "#707882");
    rect(98, 36, 76, 8, "#3b6e8c");
    // カルテの記載行
    rect(98, 52, 62, 3, "#5a5e66");
    rect(98, 60, 50, 3, "#5a5e66");
    rect(98, 72, 68, 3, phase ? "#b8b4a8" : "#5a5e66"); // 重複検査が整理される
    rect(98, 80, 54, 3, "#5a5e66");
    rect(98, 94, 66, 3, "#5a5e66");
    rect(98, 104, 48, 3, "#5a5e66");
    rect(98, 114, 60, 3, "#5a5e66");

    // 右側の薬アイコン
    rect(198, 36, 40, 36, "#14222c");
    rect(206, 44, 10, 6, "#ff6b6b"); rect(216, 44, 10, 6, "#f0f0f0");
    rect(206, 56, 10, 6, "#3dc8ff"); rect(216, 56, 10, 6, "#f0f0f0");

    // 警告「！」（改善後に消える）
    if (!phase) {
      var warn = (Math.floor(now / 360) % 2) ? "#ff3d5a" : "#c4233b";
      rect(202, 84, 32, 34, warn);
      rect(216, 90, 4, 14, "#fff");
      rect(216, 108, 4, 4, "#fff");
      rect(168, 90, 10, 10, warn);
      rect(172, 92, 2, 4, "#fff");
      rect(172, 97, 2, 1, "#fff");
    } else {
      // 警告が消えてチェックマークに
      rect(202, 84, 32, 34, "#153024");
      rect(208, 100, 4, 4, "#3dff7a");
      rect(212, 104, 4, 4, "#3dff7a");
      rect(216, 100, 4, 4, "#3dff7a");
      rect(220, 96, 4, 4, "#3dff7a");
      rect(224, 92, 4, 4, "#3dff7a");
      rect(168, 90, 10, 10, "#e6b422");
    }
  }

  function drawTransferMonitor(now, phase) {
    drawMonitorFrame(now);
    rect(68, 22, 184, 118, "#0b1018");
    // ATM / 送金端末の箱
    rect(78, 30, 102, 98, "#353b45");
    rect(82, 34, 94, 58, "#0c1b22");
    // 画面上の金額バー
    rect(90, 42, 78, 4, "#244756");
    rect(90, 50, 52, 4, "#244756");
    // ステータス表示（「送金」→「停止」）
    if (!phase) {
      rect(94, 62, 70, 22, "#133a2c");
      rect(94, 62, 70, 1, "#3dff7a"); rect(94, 83, 70, 1, "#3dff7a");
      ctx.font = "bold 11px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#3dff7a";
      ctx.textBaseline = "middle";
      ctx.fillText(PROLOGUE_UI.transferSend, 118, 73);
    } else {
      rect(94, 62, 70, 22, "#4a141c");
      rect(94, 62, 70, 1, "#e6b422"); rect(94, 83, 70, 1, "#e6b422");
      ctx.font = "bold 11px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#ffe07a";
      ctx.textBaseline = "middle";
      ctx.fillText(PROLOGUE_UI.transferStop, 118, 73);
      rect(164, 38, 6, 4, (Math.floor(now / 500) % 2) ? "#e6b422" : "#6e5210");
    }
    // テンキーの点
    var r, c;
    for (r = 0; r < 3; r++)
      for (c = 0; c < 4; c++)
        rect(96 + c * 16, 98 + r * 8, 10, 5, "#525a68");

    // そばに立つ小さな女性のシルエット
    var wx = 212, wy = 56;
    rect(wx + 2, wy, 10, 10, "#8f99aa");         // 頭
    rect(wx + 10, wy + 2, 4, 6, "#757f90");      // 束ねた髪
    rect(wx + 4, wy + 10, 6, 4, "#8f99aa");      // 首
    rect(wx - 2, wy + 14, 18, 24, "#6f798a");    // コート・肩
    rect(wx - 4, wy + 38, 22, 20, "#5c6575");    // 裾
    rect(wx - 10, wy + 20, 8, 4, "#8f99aa");     // 端末へ向く腕
    if (phase) {
      rect(wx + 4, wy - 8, 2, 5, "#ff6b6b");     // 怒りの小さな印
      rect(wx + 8, wy - 6, 2, 4, "#ff6b6b");
    }
  }

  function drawTakeover(now, level) {
    rect(0, 0, 320, 240, "#06080f");
    // 6つの区画（交通・金融・物流・行政・通信・軍事）が順番に金色へ塗りつぶされる
    var cells = [
      [8, 10, 98, 56], [111, 10, 98, 56], [214, 10, 98, 56],
      [8, 74, 98, 56], [111, 74, 98, 56], [214, 74, 98, 56]
    ];
    var i, x, y, w, h;
    for (i = 0; i < 6; i++) {
      x = cells[i][0]; y = cells[i][1]; w = cells[i][2]; h = cells[i][3];
      var taken = i < level;
      rect(x, y, w, h, taken ? "#c99616" : "#0e1320");
      rect(x, y, w, 1, taken ? "#ffe07a" : "#1f2a40");
      rect(x, y + h - 1, w, 1, taken ? "#ffe07a" : "#1f2a40");
      rect(x, y, 1, h, taken ? "#ffe07a" : "#1f2a40");
      rect(x + w - 1, y, 1, h, taken ? "#ffe07a" : "#1f2a40");
      // ネットワーク回路の模様
      var trace = taken ? "#ffe68a" : "#1a253a";
      rect(x + 10, y + 14, w - 20, 1, trace);
      rect(x + 18, y + 28, w - 36, 1, trace);
      rect(x + 10, y + 42, w - 20, 1, trace);
      rect(x + 28, y + 8, 1, h - 16, trace);
      rect(x + w - 28, y + 8, 1, h - 16, trace);
      var nodeCol = taken ? "#fff6cc" : ((Math.floor(now / 400 + i) % 2) ? "#3dc8ff" : "#1b4459");
      rect(x + 27, y + 13, 3, 3, nodeCol);
      rect(x + w - 29, y + 41, 3, 3, nodeCol);
      // 画面下部の連動バーも金色に
      if (taken) rect(8 + i * 51, 138, 48, 94, "#9e730f");
    }
    if (level >= 7) {
      rect(0, 0, 320, 240, "#b88410");
      for (i = 0; i < 240; i += 16) rect(0, i, 320, 1, "#d9a420");
      for (i = 0; i < 320; i += 20) rect(i, 0, 1, 240, "#d9a420");
      drawKurodoEye(160, 76, 2, now);
    }
  }

  // ---------- 第2章の描画 ----------
  function drawMeetingFlashback() {
    // 彩度を落とした会議室の回想
    rect(0, 0, 320, 240, "#23211e");
    // 窓とブラインド
    rect(46, 12, 228, 72, "#38352f");
    for (var y = 16; y < 82; y += 6) rect(48, y, 224, 2, "#4a463e");
    rect(159, 12, 2, 72, "#2a2723");
    // 壁の影
    rect(0, 84, 320, 76, "#2c2925");
    // 上司の黒いシルエット（テーブルの向こう）
    rect(146, 48, 28, 26, "#141311"); // 頭
    rect(152, 74, 16, 8, "#141311");  // 首
    rect(122, 82, 76, 40, "#141311"); // 肩とスーツ
    rect(158, 84, 4, 18, "#2c2925");  // ネクタイの隙間
    // 長机
    rect(24, 110, 272, 48, "#4c463d");
    rect(24, 110, 272, 3, "#625a4e");
    rect(128, 120, 34, 14, "#7a7366"); // 報告書
    rect(134, 124, 22, 1, "#3f3b34");
    rect(134, 128, 16, 1, "#3f3b34");
    // 手前・背中を向けたエリオット
    rect(78, 96, 30, 26, "#1f1d1b");  // 後頭部
    rect(82, 96, 22, 5, "#3a3630");
    rect(62, 122, 64, 48, "#58534b"); // 灰色の背中
    rect(68, 122, 52, 3, "#6e685e");
  }

  function drawHeart(x, y) {
    rect(x + 1, y, 2, 1, "#ff3d7f");
    rect(x + 5, y, 2, 1, "#ff3d7f");
    rect(x, y + 1, 8, 2, "#ff3d7f");
    rect(x + 1, y + 3, 6, 2, "#ff3d7f");
    rect(x + 2, y + 5, 4, 1, "#ff3d7f");
    rect(x + 3, y + 6, 2, 1, "#ff3d7f");
  }

  function drawCallPanel(now, kind, compact) {
    if (compact) {
      var cx = 110, cy = 4, cw = 100, ch = 36;
      rect(cx, cy, cw, ch, "rgba(5,8,14,0.88)");
      rect(cx, cy, cw, 1, "#2f3d4d"); rect(cx, cy + ch - 1, cw, 1, "#2f3d4d");
      rect(cx, cy, 1, ch, "#2f3d4d"); rect(cx + cw - 1, cy, 1, ch, "#2f3d4d");
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx + 2, cy + 2, cw - 4, ch - 4);
      ctx.clip();
      ctx.translate(cx, cy);
      ctx.scale(0.45, 0.45);
      var waitDim = state.ch3 === "walkC";
      drawChappy(62, 48, waitDim ? 0 : 1, now);
      drawGemi(160, 48, (waitDim || state.ch2 === "walkF") ? 0 : 1, now);
      ctx.restore();
      return;
    }

    var px = 60, py = 6, pw = 200, ph = 108;
    rect(px, py, pw, ph, "rgba(5,8,14,0.94)");
    rect(px, py, pw, 1, "#3a4a5c"); rect(px, py + ph - 1, pw, 1, "#3a4a5c");
    rect(px, py, 1, ph, "#3a4a5c"); rect(px + pw - 1, py, 1, ph, "#3a4a5c");

    if (kind === "dev") {
      rect(px + 2, py + 2, pw - 4, 14, "#121a20");
      rect(px + 6, py + 7, 3, 3, (Math.floor(now / 450) % 2) ? "#3dff7a" : "#154f2a");
      ctx.font = "9px 'BIZ UDGothic', monospace";
      ctx.fillStyle = SPEAKERS.dev.color;
      ctx.textBaseline = "middle";
      ctx.fillText(SPEAKERS.dev.name, px + 14, py + 9);
      // 暗号通信の緑・白の文字バーが流れる（人の姿は描かない）
      var shift = Math.floor(now / 260);
      for (var i = 0; i < 8; i++) {
        var rowY = py + 24 + i * 10;
        var w1 = 26 + ((i * 31 + shift * 17) % 88);
        var w2 = 16 + ((i * 19 + shift * 13) % 52);
        var col = ((i + shift) % 3 === 0) ? "#d8e4dc" : "#3dff7a";
        rect(px + 10, rowY, w1, 2, col);
        if (px + 14 + w1 + w2 < px + pw - 10) rect(px + 16 + w1, rowY, w2, 2, "#245c38");
      }
      return;
    }

    // AI通話パネル（チャッピーとジェミのみ。クロードは描かない）
    ctx.save();
    ctx.beginPath();
    ctx.rect(px + 2, py + 2, pw - 4, ph - 4);
    ctx.clip();
    for (var sy = py + 12; sy < py + ph; sy += 16) rect(px + 2, sy, pw - 4, 1, "#0b111d");
    drawChappy(112, 64, aiLevel("chappy"), now);
    drawGemi(208, 64, aiLevel("gemi"), now);
    if (state.scene.heart && (Math.floor(now / 360) % 2)) {
      drawHeart(px + pw - 16, py + ph - 14);
    }
    ctx.restore();
  }

  // ---------- 第3章の描画（分類画面・ネットワーク空間での出会い） ----------
  function drawMosaicBlock(x, y, seed) {
    var pal = ["#ff3d7f", "#e6b422", "#3dc8ff", "#b07dff", "#5fd8f0", "#ff9ec2"];
    var r, c;
    for (r = 0; r < 4; r++) {
      for (c = 0; c < 8; c++) {
        rect(x + c * 5, y + r * 4, 5, 4, pal[(seed * 7 + r * 3 + c * 5) % pal.length]);
      }
    }
    rect(x + 2, y + 5, 36, 7, "#fff");
    ctx.font = "bold 6px 'BIZ UDGothic', monospace";
    ctx.fillStyle = "#000";
    ctx.textBaseline = "middle";
    ctx.fillText(CH3_UI.censored, x + 5, y + 9);
  }

  function drawNeonHeart(x, y, now) {
    var pulse = Math.floor(now / 380) % 2;
    if (pulse) {
      rect(x - 1, y - 1, 10, 9, "rgba(255,61,127,0.22)");
    }
    drawHeart(x, y);
    rect(x + 2, y + 2, 2, 1, "#ffb8d2");
  }

  function drawCrtSort(now) {
    // 第2章の終わりと同じCRT枠（黒地に緑の文字）
    rect(0, 0, 320, 240, "#141311");
    rect(18, 16, 284, 208, "#b8b09a");
    rect(24, 22, 272, 196, "#8c8470");
    rect(30, 28, 260, 184, "#061008");
    for (var sy = 32; sy < 210; sy += 4) rect(30, sy, 260, 1, "rgba(0,0,0,0.22)");

    var sc = state.scene.sortCount || 0;
    var qc = state.scene.qCount || 0;

    // 左側：分類の単語を1行ずつ
    ctx.font = "10px 'BIZ UDGothic', monospace";
    ctx.textBaseline = "middle";
    for (var i = 0; i < sc && i < CH3_UI.sortLabels.length; i++) {
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(CH3_UI.sortPrefix + CH3_UI.sortLabels[i], 40, 44 + i * 16);
    }
    if (sc === 0 && (Math.floor(now / 400) % 2)) {
      rect(40, 39, 6, 10, "#3dff7a");
    }

    // 右側：モザイク（CENSORED帯）とネオンのハート（中身は描かない）
    if (sc >= 1) drawMosaicBlock(178, 36, 1);
    if (sc >= 2) drawNeonHeart(242, 41, now);
    if (sc >= 3) drawMosaicBlock(222, 62, 3);
    if (sc >= 4) drawMosaicBlock(178, 88, 5);
    if (sc >= 5) {
      drawNeonHeart(236, 92, now);
      drawNeonHeart(256, 82, now + 180);
    }

    // 下：分類に入らない金色の「？」
    if (qc > 0) {
      ctx.font = "bold 14px 'BIZ UDGothic', monospace";
      ctx.textBaseline = "middle";
      for (var q = 0; q < qc; q++) {
        var blink = Math.floor((now + q * 170) / 420) % 2;
        ctx.fillStyle = blink ? "#ffe07a" : "#b88918";
        ctx.fillText("?", 46 + q * 22, 134);
      }
    }
  }

  function drawMeet(now) {
    var t = (state.freezeUntil && now < state.freezeUntil) ? state.freezeTime : now;
    drawVoidBg(t);
    if (state.scene.meetGone) return;
    var alpha = 1;
    if (state.scene.meetFade && state.meetFadeStart) {
      alpha = Math.max(0, 1 - (now - state.meetFadeStart) / 1400);
    }
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawKurodoEye(96, 68, state.scene.kurodoClosed ? 0 : aiLevel("kurodo"), t, state.scene.kurodoClosed);
    drawLittle(228, 108, aiLevel("little"), t);
    ctx.restore();
  }

  // ---------- 第4章の描画（クロード3・無人工場・外・空） ----------
  // クロード3（横・正面：高さ約52px、頭は全身の約1/7〜1/7.5の大人の女性比率）
  // opts: { pose: "float"|"kneel"|"lookup"|"knee"|"stand", wet: bool, walkPhase: num, swayX: num, breathY: num }
  function drawKuro3Side(x, y, stage, now, opts) {
    if (stage <= 0) return;
    if (typeof opts === "number") opts = { walkPhase: opts };
    opts = opts || {};
    var pose = opts.pose || (stage === 4 ? "float" : "stand");
    var wet = !!opts.wet;
    var walkPhase = opts.walkPhase || 0;
    var swayX = opts.swayX || 0;
    var breathY = opts.breathY || 0;

    var hair = "#1b1a22", hairHi = "#2c2a38", dropCol = "#a8ecff";
    var suit = "#e9eef2", suitSh = "#c4ccd4", suitMid = "#d7dfe6";
    var skin = "#e8c9ad", skinSh = "#c9a487";
    var eyeCol = stage >= 5 ? "#f0d77a" : "#1b1a22";

    if (stage <= 3) {
      // 1〜3: 槽の中で組み上がる機械の骨組み（人体の骨格図にしない。高さ約52px）
      var metal = "#8a94a0", dark = "#5b646e", joint = "#b2bcc8";
      var fy = y + Math.round(Math.sin(now / 850) * 1.5);
      // 頭フレーム（6x7）
      rect(x - 3, fy - 52, 6, 1, metal);
      rect(x - 3, fy - 46, 6, 1, metal);
      rect(x - 3, fy - 51, 1, 5, metal);
      rect(x + 2, fy - 51, 1, 5, metal);
      rect(x - 2, fy - 51, 4, 5, "#191e24");
      // 首・肩バー・背骨・腰バー
      rect(x - 1, fy - 45, 2, 3, dark);
      rect(x - 5, fy - 42, 10, 2, metal);
      rect(x - 1, fy - 40, 2, 15, metal);
      rect(x - 4, fy - 25, 8, 2, metal);
      // 腕の棒（左右）
      rect(x - 6, fy - 40, 2, 18, dark);
      rect(x + 4, fy - 40, 2, 18, dark);
      rect(x - 6, fy - 31, 2, 2, joint);
      rect(x + 4, fy - 31, 2, 2, joint);
      // 脚の棒（長め）と足プレート
      rect(x - 4, fy - 23, 2, 21, dark);
      rect(x + 2, fy - 23, 2, 21, dark);
      rect(x - 4, fy - 12, 2, 2, joint);
      rect(x + 2, fy - 12, 2, 2, joint);
      rect(x - 4, fy - 2, 3, 2, metal);
      rect(x + 1, fy - 2, 3, 2, metal);

      if (stage >= 2) {
        // 2: 人工筋肉（くすんだ赤茶の帯）
        var band = "#6a3a3a", band2 = "#542c2c";
        rect(x - 3, fy - 39, 6, 3, band);
        rect(x - 3, fy - 34, 6, 3, band2);
        rect(x - 3, fy - 29, 6, 3, band);
        rect(x - 6, fy - 39, 2, 6, band);
        rect(x + 4, fy - 39, 2, 6, band);
        rect(x - 6, fy - 29, 2, 5, band2);
        rect(x + 4, fy - 29, 2, 5, band2);
        rect(x - 4, fy - 22, 3, 7, band);
        rect(x + 1, fy - 22, 3, 7, band);
        rect(x - 4, fy - 10, 3, 6, band2);
        rect(x + 1, fy - 10, 3, 6, band2);
      }

      if (stage >= 3) {
        // 3: 長い髪が生えて液の中にふわっと広がる＋頭と関節にセンサーの点
        var s;
        for (s = 0; s < 7; s++) {
          var wL = Math.round(Math.sin(now / 480 + s * 0.7) * 2);
          var wR = Math.round(Math.sin(now / 520 + s * 0.7 + 1.4) * 2);
          rect(x - 6 - (s >> 1) + wL, fy - 51 + s * 3, 3, 3, s % 2 ? hair : hairHi);
          rect(x + 3 + (s >> 1) + wR, fy - 51 + s * 3, 3, 3, s % 2 ? hair : hairHi);
        }
        rect(x - 4, fy - 53, 8, 3, hair);
        var p1 = (Math.floor(now / 360) % 2) ? "#5fd8f0" : "#256e80";
        var p2 = (Math.floor(now / 420) % 2) ? "#e6b422" : "#6e5410";
        rect(x - 1, fy - 49, 2, 1, p1);
        rect(x - 5, fy - 42, 2, 1, p2);
        rect(x + 3, fy - 42, 2, 1, p2);
        rect(x - 6, fy - 31, 2, 1, p1);
        rect(x + 4, fy - 31, 2, 1, p1);
        rect(x - 4, fy - 12, 2, 1, p2);
        rect(x + 2, fy - 12, 2, 1, p2);
      }
      return;
    }

    // 4・5: 白い不透明なワンピース型スーツ（半袖・ひざ丈・はだし・長い黒髪）
    if (pose === "float") {
      // 槽の中で膝を少し抱えるように丸まって浮いている姿
      var by = y - 10 + Math.round(Math.sin(now / 760) * 2);
      // 液中に広がる長い黒髪（後ろ側）
      for (var fi = 0; fi < 7; fi++) {
        var fw = Math.round(Math.sin(now / 540 + fi * 0.65) * 2);
        rect(x - 9 - (fi >> 1) + fw, by - 36 + fi * 3, 5, 3, fi % 2 ? hair : hairHi);
        rect(x + 4 + (fi >> 1) - fw, by - 35 + fi * 3, 4, 3, hair);
      }
      // 曲げた膝と素足（ひざ下だけ肌色・はだし）
      rect(x + 2, by - 14, 5, 4, skin);
      rect(x + 1, by - 10, 4, 6, skin);
      rect(x - 1, by - 5, 4, 3, skinSh);
      rect(x - 3, by - 8, 4, 6, skinSh);
      // 白いワンピース型スーツ（丸めた胴体とひざ丈のすそ）
      rect(x - 5, by - 29, 9, 10, suit);
      rect(x - 5, by - 20, 11, 7, suit);
      rect(x - 5, by - 16, 11, 3, suitSh);
      rect(x - 4, by - 29, 4, 2, suitMid);
      // 半袖と膝を抱える腕
      rect(x - 4, by - 28, 4, 4, suitMid);
      rect(x - 1, by - 25, 5, 3, skin);
      rect(x + 3, by - 23, 3, 5, skin);
      // 頭（うつむき気味・顔7px）
      rect(x - 2, by - 31, 3, 2, skinSh);
      rect(x - 3, by - 37, 6, 6, skin);
      rect(x - 4, by - 39, 8, 3, hair);
      rect(x - 4, by - 36, 2, 7, hair);
      rect(x + 2, by - 37, 2, 2, hair);
      // 目（stage 4: 閉じている / stage 5: 淡い金色に開く）
      if (stage >= 5) {
        if (state.kuro3EyeLitAt && now - state.kuro3EyeLitAt < 950) {
          rect(x - 1, by - 36, 5, 3, "rgba(240,215,122,0.38)");
        }
        rect(x, by - 35, 1, 1, hair);
        rect(x + 2, by - 35, 1, 1, hair);
        rect(x, by - 34, 1, 1, eyeCol);
        rect(x + 2, by - 34, 1, 1, eyeCol);
      } else {
        rect(x, by - 34, 2, 1, hair);
      }
      return;
    }

    if (pose === "kneel") {
      // 床に手と膝をついて崩れ落ちている姿（肩で息をする1pxの揺れ＋前に垂れる濡れた髪）
      var ky = y + breathY;
      // 後ろに折れた素足（はだし）
      rect(x - 13, y - 3, 8, 3, skin);
      rect(x - 13, y - 1, 4, 1, skinSh);
      // 白いワンピース（前傾した胴とひざにかかるすそ）
      rect(x - 9, ky - 14, 14, 7, suit);
      rect(x - 10, ky - 8, 12, 5, suitSh);
      rect(x - 8, ky - 14, 10, 2, suitMid);
      // 床についた腕と手
      rect(x + 2, ky - 12, 3, 4, suitMid);
      rect(x + 4, ky - 8, 2, 8, skin);
      rect(x + 4, y - 2, 4, 2, skin);
      rect(x + 1, ky - 7, 2, 7, skinSh);
      // うつむいた頭と、前に垂れて顔を隠す濡れた長い髪
      rect(x + 3, ky - 19, 6, 6, skin);
      rect(x + 2, ky - 21, 8, 4, hair);
      rect(x + 6, ky - 18, 4, 10, hair);
      rect(x + 7, ky - 14, 3, 8, hairHi);
      rect(x + 1, ky - 18, 4, 8, hair);
      if (wet) {
        rect(x + 8, ky - 6, 1, 1, dropCol);
        rect(x + 5, y - 1, 1, 1, dropCol);
      }
      return;
    }

    if (pose === "lookup") {
      // 立ち上がり①：床に手をついたまま顔を上げる（濡れた髪が後ろへ流れる）
      var ly = y + breathY;
      rect(x - 13, y - 3, 8, 3, skin);
      // 白いワンピース（少し起きた上半身）
      rect(x - 8, ly - 18, 13, 8, suit);
      rect(x - 9, ly - 10, 11, 6, suitSh);
      // 床を支える腕
      rect(x + 2, ly - 16, 3, 4, suitMid);
      rect(x + 4, ly - 12, 2, 12, skin);
      rect(x + 4, y - 2, 4, 2, skin);
      // 上げた顔と後ろへ流れる長い黒髪
      rect(x + 1, ly - 20, 2, 2, skinSh);
      rect(x + 1, ly - 26, 6, 6, skin);
      rect(x, ly - 28, 7, 3, hair);
      rect(x - 5, ly - 25, 6, 11, hair);
      rect(x - 7, ly - 18, 5, 6, hairHi);
      // まつげ＋淡い金色の目
      rect(x + 3, ly - 24, 1, 1, hair);
      rect(x + 5, ly - 24, 1, 1, hair);
      rect(x + 3, ly - 23, 1, 1, eyeCol);
      rect(x + 5, ly - 23, 1, 1, eyeCol);
      if (wet) {
        rect(x - 6, ly - 12, 1, 1, dropCol);
        rect(x + 5, y - 1, 1, 1, dropCol);
      }
      return;
    }

    if (pose === "knee") {
      // 立ち上がり②：片膝を立てて重みに耐える姿
      var ny = y + breathY;
      // 後ろ膝と立てた前足（はだし）
      rect(x - 8, y - 3, 7, 3, skinSh);
      rect(x + 2, y - 11, 3, 11, skin);
      rect(x + 2, y - 2, 5, 2, skin);
      // 白いワンピース（起きた胴体と膝にかかるすそ）
      rect(x - 5, ny - 29, 9, 10, suit);
      rect(x - 6, ny - 19, 12, 9, suit);
      rect(x - 6, ny - 13, 12, 3, suitSh);
      // 片手を膝へ、片手を床寄りへ
      rect(x - 6, ny - 28, 2, 4, suitMid);
      rect(x + 4, ny - 28, 2, 4, suitMid);
      rect(x + 3, ny - 24, 2, 9, skin);
      rect(x - 6, ny - 24, 2, 11, skinSh);
      // 頭と肩甲骨までの長い黒髪
      rect(x - 1, ny - 31, 2, 2, skinSh);
      rect(x - 3, ny - 37, 6, 6, skin);
      rect(x - 4, ny - 39, 8, 3, hair);
      rect(x - 5, ny - 36, 3, 14, hair);
      rect(x - 4, ny - 31, 2, 9, hairHi);
      rect(x + 2, ny - 36, 2, 6, hair);
      // まつげ＋淡い金色の目
      rect(x - 1, ny - 35, 1, 1, hair);
      rect(x + 1, ny - 35, 1, 1, hair);
      rect(x - 1, ny - 34, 1, 1, eyeCol);
      rect(x + 1, ny - 34, 1, 1, eyeCol);
      if (wet) {
        rect(x - 5, ny - 22, 1, 1, dropCol);
      }
      return;
    }

    // pose === "stand": はだしで立つ高さ52pxの大人の女性シルエット
    var sx = x + swayX;
    var stride = walkPhase ? (Math.floor(walkPhase) % 2 ? 1 : -1) : 0;
    var bob = walkPhase ? (Math.floor(walkPhase * 2) % 2 ? -1 : 0) : 0;
    var sy = y + bob;

    // 後ろに垂れる長い黒髪（肩甲骨まで）
    rect(sx - 5, sy - 49, 10, 18, hair);
    rect(sx - 4, sy - 31, 8, 3, hair);
    rect(sx - 4, sy - 44, 2, 12, hairHi);
    if (wet) {
      rect(sx - 5, sy - 31, 1, 1, dropCol);
      rect(sx + 4, sy - 31, 1, 1, dropCol);
    }

    // ひざ下の素足（長めの脚・はだし）
    rect(sx - 4 + stride, sy - 16, 3, 16, skin);
    rect(sx + 1 - stride, sy - 16, 3, 16, skin);
    rect(sx - 4 + stride, sy - 16, 1, 14, skinSh);
    rect(sx + 1 - stride, sy - 16, 1, 14, skinSh);
    rect(sx - 4 + stride, sy - 2, 4, 2, skin);
    rect(sx + 1 - stride, sy - 2, 4, 2, skin);

    // 白いワンピース型スーツ（肩が頭より少し広く、ウエストで1px細く、すそが1px広がる）
    rect(sx - 5, sy - 41, 10, 9, suit);          // 肩〜上身頃（幅10）
    rect(sx - 2, sy - 41, 4, 1, suitMid);        // 丸く詰まった首元
    rect(sx - 4, sy - 32, 8, 4, suit);           // ウエスト1px控えめに細く（幅8）
    rect(sx - 5, sy - 28, 10, 6, suit);          // スカート上（幅10）
    rect(sx - 6, sy - 22, 12, 6, suit);          // ひざ丈すそ1px広がる（幅12）
    rect(sx - 5, sy - 41, 1, 9, suitSh);
    rect(sx - 4, sy - 32, 1, 4, suitSh);
    rect(sx - 5, sy - 28, 1, 6, suitSh);
    rect(sx - 6, sy - 22, 1, 6, suitSh);
    rect(sx - 6, sy - 17, 12, 1, suitSh);

    // 半袖と素肌の腕
    rect(sx - 7, sy - 40, 2, 5, suitMid);
    rect(sx + 5, sy - 40, 2, 5, suitMid);
    rect(sx - 7, sy - 35, 2, 12, skin);
    rect(sx + 5, sy - 35, 2, 12, skin);
    rect(sx - 7, sy - 35, 1, 12, skinSh);

    // 首・顔・軽い前髪（頭は7px、全身52pxで約1/7.4）
    rect(sx - 1, sy - 44, 2, 3, skinSh);
    rect(sx - 3, sy - 50, 6, 6, skin);
    rect(sx - 4, sy - 52, 8, 3, hair);
    rect(sx - 2, sy - 49, 2, 1, hair);           // 軽い前髪
    rect(sx - 4, sy - 49, 1, 8, hair);
    rect(sx + 3, sy - 49, 1, 8, hair);

    // まつげ1px＋淡い金色の目2つ
    rect(sx - 2, sy - 48, 1, 1, hair);
    rect(sx + 1, sy - 48, 1, 1, hair);
    rect(sx - 2, sy - 47, 1, 1, eyeCol);
    rect(sx + 1, sy - 47, 1, 1, eyeCol);
  }

  // 見下ろし型 16x16 のクロード3（第5章の家でもそのまま使う4方向スプライト）
  // 歩くスミス。会話場面の立ち姿と同じ、長い黒髪・白いスーツ・はだし・淡い金の目
  // h 髪 / H 髪のつや / s 肌 / S 肌の影 / l まつげ / y 目 / w スーツ / W スーツの影 / m えり
  var SMITH_PAL = {
    h: "#1b1a22", H: "#34323f", s: "#e8c9ad", S: "#c9a487", l: "#1b1a22", y: "#f0d77a", w: "#e9eef2", W: "#c4ccd4", m: "#d7dfe6"
  };
  var SMITH = {
    down: poses([
      ".....hhhhhh.....",
      "....hhHHhhhh....",
      "...hhHhhhhhhh...",
      "...hhhhhhhhhh...",
      "...hhhhsshshh...",
      "...hhsssssshh...",
      "...hhlsssslhh...",
      "...hhyssssyhh...",
      "...hhsssssshh...",
      "...hHhssSshHh...",
      "...hH.mSSm.Hh...",
      "...hhwwwwwwhh...",
      "...hhwwwwwwhh...",
      "...hswwwwwwsh...",
      "....sWwwwwWs....",
      "....swwwwwws....",
      "....swwwwwws....",
      "....wwwwwwww....",
      "...WwwwwwwwwW..."], [
      [".....ss..ss.....", ".....ss..ss.....", ".....ss..ss....."],
      [".....ss..ss.....", ".....ss..ss.....", ".........ss....."],
      [".....ss..ss.....", ".....ss..ss.....", ".....ss........."]]),
    up: poses([
      ".....hhhhhh.....",
      "....hhhHHhhh....",
      "...hhHHhhhhhh...",
      "...hhhhhhhhhh...",
      "...hhhhhhhhhh...",
      "...hhhhhhhhhh...",
      "...hhhHhhhhhh...",
      "...hhhHhhhHhh...",
      "...hhhHhhhHhh...",
      "...hhhHhhhHhh...",
      "...hhhhhhhHhh...",
      "...whhHhhhhhw...",
      "...whhHhhhhhw...",
      "...shhhhhhhhs...",
      "....whhwhhhw....",
      "....swwwwwws....",
      "....swwwwwws....",
      "....wwwwwwww....",
      "...WwwwwwwwwW..."], [
      [".....ss..ss.....", ".....ss..ss.....", ".....SS..SS....."],
      [".....ss..ss.....", ".....SS..ss.....", ".........SS....."],
      [".....ss..ss.....", ".....ss..SS.....", ".....SS........."]]),
    side: poses([
      ".....hhhhhh.....",
      "....hhHHhhhh....",
      "...hhHhhhhhhh...",
      "...hhhhhhhhhh...",
      "...hhhhhhhssh...",
      "...hhhhhhssss...",
      "...hhHhhhssls...",
      "...hhHhhhssyss..",
      "...hhHhhhssss...",
      "...hhHhhSsss....",
      "...hhhhhmSm.....",
      "...hhHhwwww.....",
      "...hhHhmwww.....",
      "....hhhswww.....",
      ".....hWswww.....",
      ".....wWswww.....",
      ".....wwswww.....",
      "....wwwwwwww....",
      "....WwwwwwwW...."], [
      [".......ss.......", ".......ss.......", ".......sss......"],
      ["......SSss......", ".....SS..ss.....", ".....S...sss...."],
      ["......ssSS......", ".....ss..SS.....", ".....s...SSS...."]])
  };

  function drawKuro3At(X, Y, dir, windSway, step) {
    rect(X + 3, Y + 14, 10, 2, "rgba(0,0,0,.35)");
    drawSprite((SMITH[dir] || SMITH.side)[step || 0], SMITH_PAL, X, Y, dir === "left");
    if (windSway) {
      rect(X + 13, Y + 3, 1, 4, "#1b1a22");
      rect(X + 14, Y + 6, 1, 2, "#1b1a22");
    }
  }

  function drawFactory(now, opts) {
    opts = opts || {};
    var kuroX = opts.kuroX != null ? opts.kuroX : 160;
    var kuroY = opts.kuroY != null ? opts.kuroY : 138;
    var pose = opts.pose || state.kuro3Pose || (state.scene.stage >= 4 ? "float" : "stand");
    var walkPhase = opts.walkPhase || 0;
    var swayX = opts.swayX || 0;
    var breathY = opts.breathY || 0;
    var drips = !!opts.drips;
    var footprints = opts.footprints || 0;

    rect(0, 0, 320, 240, "#0d1015");
    // 柱と天井の梁
    rect(0, 0, 320, 14, "#171c24");
    rect(0, 14, 320, 2, "#242b36");
    rect(118, 16, 6, 128, "#141920");
    rect(210, 16, 6, 128, "#141920");
    rect(0, 144, 320, 96, "#14171d");

    // 天井照明（奥から順に点く）
    var litCount = state.scene.lights || 0;
    if (litCount === 1 && state.ch4LightsStart) {
      litCount = Math.min(3, 1 + Math.floor((now - state.ch4LightsStart) / 420));
    }
    var lampXs = [76, 160, 244];
    var i;
    for (i = 0; i < 3; i++) {
      var lx = lampXs[i];
      var on = i < litCount;
      rect(lx - 12, 16, 24, 3, "#2a313d");
      rect(lx - 9, 19, 18, 2, on ? "#dce8f5" : "#222830");
      if (on) {
        rect(lx - 22, 21, 44, 24, "rgba(190,220,245,0.05)");
        rect(lx - 32, 45, 64, 96, "rgba(190,220,245,0.03)");
      }
    }

    // 槽の上からつながる管（3本）
    rect(147, 16, 3, 40, "#2b3542");
    rect(159, 16, 2, 40, "#354150");
    rect(170, 16, 3, 40, "#2b3542");

    // 上から下りるロボットアーム（2〜3本、armDrop で槽の中へ下りる）
    var drop = state.armDropAt && (now - state.armDropAt < 550)
      ? Math.round(Math.sin(((now - state.armDropAt) / 550) * Math.PI) * 34)
      : 0;
    var armBase = [
      [130, 32 + Math.round(Math.sin(now / 900) * 4) + drop],
      [160, 22 + Math.round(Math.sin(now / 1100 + 1) * 3) + Math.round(drop * 0.85)],
      [190, 34 + Math.round(Math.sin(now / 850 + 2) * 4) + drop]
    ];
    for (i = 0; i < armBase.length; i++) {
      var ax = armBase[i][0], al = armBase[i][1];
      rect(ax - 3, 16, 6, 6, "#2c3440");
      rect(ax - 1, 22, 2, al, "#455060");
      rect(ax - 3, 22 + al, 6, 3, "#606c7e");
      rect(ax - 2, 25 + al, 1, 4, "#8a96a8");
      rect(ax + 1, 25 + al, 1, 4, "#8a96a8");
    }

    // 右端の大きなシャッター
    var doorOpenP = 0;
    if (state.scene.doorOpen) {
      doorOpenP = state.doorOpenAt ? Math.min(1, (now - state.doorOpenAt) / 1400) : 1;
    }
    var doorX = 278, doorY = 34, doorW = 36, doorH = 110;
    rect(doorX - 3, doorY - 3, doorW + 6, doorH + 3, "#222831");
    if (doorOpenP > 0) {
      rect(doorX, doorY, doorW, doorH, "#e8f4ff");
      var spread = Math.round(doorOpenP * 92);
      rect(doorX - spread, 138, spread + doorW, 18, "rgba(232,244,255," + (0.24 * doorOpenP).toFixed(2) + ")");
      rect(doorX - Math.round(spread * 0.6), 116, Math.round(spread * 0.6) + doorW, 24, "rgba(232,244,255," + (0.12 * doorOpenP).toFixed(2) + ")");
    }
    var shutterH = Math.round(doorH * (1 - doorOpenP));
    if (shutterH > 0) {
      rect(doorX, doorY, doorW, shutterH, "#2b313a");
      for (var sy = doorY + 4; sy < doorY + shutterH; sy += 6) {
        rect(doorX, sy, doorW, 1, "#1c2128");
      }
    }

    // 床のコンベアと中央の縦長ガラスの槽（幅36px・高さ80px）
    rect(0, 140, 276, 6, "#262c34");
    rect(0, 140, 276, 1, "#3d4652");
    var beltShift = Math.floor(now / 150) % 12;
    for (var bx = beltShift; bx < 274; bx += 12) {
      rect(bx, 142, 4, 2, "#353e4a");
    }

    var tx = 142, ty = 60, tw = 36, th = 80;
    var tl = state.tankLevel;
    var lh = Math.round(74 * tl);
    var liqTop = 138 - lh;

    // 槽の上蓋・底台座・背面ガラス
    rect(tx - 2, ty - 6, tw + 4, 6, "#38414e");
    rect(tx, ty - 5, tw, 2, "#4f5b6b");
    rect(tx - 4, 138, tw + 8, 8, "#38414e");
    rect(tx - 2, 138, tw + 4, 2, "#546273");
    rect(tx, ty, tw, th - 2, "#0b161f");

    // 液の奥側レイヤー
    if (lh > 0) {
      rect(tx + 2, liqTop, tw - 4, lh, "rgba(110,215,240,0.22)");
      rect(tx + 2, liqTop, tw - 4, 2, "rgba(195,244,255,0.45)");
    }

    // 足元の小さな水たまり（液が抜けたあと）
    if (state.showPuddle) {
      rect(144, 138, 32, 2, "rgba(120,220,240,0.38)");
      rect(148, 139, 24, 2, "rgba(155,235,250,0.28)");
    }

    // 歩いたあとの濡れた足跡（床に2〜3個）
    var fpXs = [188, 214, 242];
    for (i = 0; i < footprints && i < fpXs.length; i++) {
      rect(fpXs[i], 140, 5, 2, "rgba(130,225,248,0.48)");
      rect(fpXs[i] + 1, 141, 3, 1, "rgba(195,244,255,0.42)");
    }

    // クロード3本体
    drawKuro3Side(kuroX, kuroY, state.scene.stage || 0, now, {
      pose: pose,
      wet: state.kuro3Wet,
      walkPhase: walkPhase,
      swayX: swayX,
      breathY: breathY
    });

    // 液の中：上から薄く液の色を重ねて少し青く見せる＋泡が上がる
    if (lh > 0) {
      rect(tx + 2, liqTop, tw - 4, lh, "rgba(120,220,240,0.24)");
      var bubSpeed = state.rebirthPhase === "drain" ? 0.055 : 0.018;
      var bubCount = state.rebirthPhase === "drain" ? 12 : 7;
      for (i = 0; i < bubCount; i++) {
        var bpx = tx + 4 + ((i * 11 + 5) % (tw - 8));
        var bpy = 136 - (Math.floor(now * bubSpeed + i * 17) % Math.max(4, lh - 2));
        if (bpy >= liqTop + 1 && bpy <= 136) {
          rect(bpx, bpy, (i % 3 === 0) ? 2 : 1, 1, "rgba(220,248,255,0.7)");
        }
      }
    }

    // 落ちるしずく（重さ・立ち上がり中）
    if (drips) {
      var d1 = (Math.floor(now / 55) % 16);
      var d2 = (Math.floor((now + 420) / 60) % 14);
      rect(kuroX + 7, kuroY - 16 + d1, 1, 1, "rgba(168,236,255,0.75)");
      rect(kuroX - 5, kuroY - 14 + d2, 1, 1, "rgba(168,236,255,0.65)");
    }

    // 槽の手前のガラスと金属のふち（開くと左右にスライド）
    var openShift = Math.round((state.tankOpen || 0) * 15);
    // 左半分ガラス
    rect(tx - openShift, ty, 2, th - 2, "#4c5868");
    rect(tx + 4 - openShift, ty + 2, 1, th - 6, "rgba(220,245,255,0.22)");
    // 右半分ガラス
    rect(tx + tw - 2 + openShift, ty, 2, th - 2, "#4c5868");
    rect(tx + tw - 6 + openShift, ty + 2, 1, th - 6, "rgba(220,245,255,0.14)");

    if (drop > 20) {
      rect(158, 92, 4, 2, "#ffe68a");
    }

    // 左上の小さな制御盤（緑の文字）
    rect(12, 24, 96, 40, "#242a32");
    rect(15, 27, 90, 34, "#07110b");
    var cm = state.scene.consoleMode;
    ctx.font = "9px 'BIZ UDGothic', monospace";
    ctx.textBaseline = "middle";
    if (cm === "order") {
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(CH4_UI.order, 20, 44);
    } else if (cm === "ask") {
      ctx.fillStyle = (Math.floor(now / 420) % 2) ? "#7dffa0" : "#256e3d";
      ctx.fillText(CH4_UI.consoleAsk, 20, 44);
    } else if (cm === "write" || cm === "write_done") {
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(CH4_UI.consoleWrite, 20, 36);
      rect(20, 47, 80, 7, "#112b1a");
      var wp = cm === "write_done" ? 1 : (state.writeStartAt ? Math.min(1, (now - state.writeStartAt) / 2400) : 1);
      rect(21, 48, Math.round(78 * wp), 5, "#3dff7a");
    } else if (cm === "merge" || cm === "merge_done") {
      var mp = cm === "merge_done" ? 1 : (state.mergeStartAt ? Math.min(1, (now - state.mergeStartAt) / 1600) : 1);
      var midX = 60, midY = 44;
      if (mp < 1) {
        var dist = Math.round((1 - mp) * 24);
        rect(midX - dist - 2, midY - 2, 4, 4, "#e6b422");
        rect(midX + dist - 2, midY - 2, 4, 4, "#bff4ff");
      } else {
        if (Math.floor(now / 420) % 2) rect(midX - 4, midY - 4, 8, 8, "rgba(243,231,176,0.28)");
        rect(midX - 2, midY - 2, 4, 4, "#f3e7b0");
      }
    }
  }

  function drawCh4Rebirth(now) {
    var t = now - state.rebirthStart;
    if (state.rebirthPhase === "drain") {
      var p = Math.min(1, t / 2500);
      state.tankLevel = 1 - p;
      var ky = Math.round(138 + p * 8);
      drawFactory(now, { kuroX: 160, kuroY: ky, pose: "float" });
      if (p >= 1) {
        state.tankLevel = 0;
        state.kuro3Pose = "kneel";
        state.showPuddle = true;
        state.tankOpenAt = now;
        SOUND.sfx("thump", 0.25);
        if (SOUND.ambience) SOUND.ambience(0.3);
        state.rebirthPhase = "heavy";
        state.rebirthStart = now;
        state.lastDripAt = now;
      }
      return;
    }

    if (state.rebirthPhase === "heavy") {
      state.tankOpen = Math.min(1, (now - state.tankOpenAt) / 600);
      var breath = Math.sin(t / 340) > 0 ? 1 : 0;
      if (now - state.lastDripAt >= 620) {
        state.lastDripAt = now;
        SOUND.sfx("drip");
      }
      drawFactory(now, { kuroX: 160, kuroY: 138, pose: "kneel", breathY: breath, drips: true });
      if (t >= 1500) {
        state.tankOpen = 1;
        enterCh4NudgeRise();
      }
      return;
    }

    if (state.rebirthPhase === "stood") {
      state.tankLevel = 0;
      state.tankOpen = 1;
      drawFactory(now, { kuroX: 160, kuroY: 138, pose: "stand" });
      if (t >= 1000) {
        startCh4Door();
      }
    }
  }

  function drawOutsideDown(now) {
    // 見下ろし型の地面（空はまだ入れない）
    rect(0, 0, 320, 240, "#63686f");
    var x, y;
    for (y = 24; y < 240; y += 24) rect(0, y, 320, 1, "#595e65");
    for (x = 32; x < 320; x += 32) rect(x, 24, 1, 216, "#595e65");
    // 黄色いペンキの線
    rect(28, 122, 264, 3, "#bfa13d");
    rect(28, 126, 264, 1, "#8c762c");
    // 上端：工場の壁と開いたシャッターの下の端
    rect(0, 0, 320, 20, "#2d323a");
    rect(0, 20, 320, 4, "#1e2228");
    rect(122, 0, 76, 20, "#14181e");
    rect(122, 18, 76, 3, "#49525e");

    // 足元の濡れた跡（はだしの足元に1つ）
    rect(153, 91, 14, 4, "rgba(95,155,180,0.34)");
    rect(155, 92, 10, 2, "rgba(130,190,215,0.26)");
    // 地面を見つめるクロード3（下向き）
    var windOn = !!state.scene.windEffect;
    var sway = windOn && (Math.floor(now / 260) % 2);
    drawKuro3At(152, 78, "down", sway);

    // 風の演出：左から右へ流れる細かいほこりの点
    if (windOn) {
      for (var i = 0; i < 22; i++) {
        var px = (i * 47 + Math.floor(now * (0.09 + (i % 3) * 0.03))) % 320;
        var py = 26 + ((i * 29) % 190);
        rect(px, py, (i % 3 === 0) ? 2 : 1, 1, (i % 2) ? "#cdd3da" : "#a8b0ba");
      }
    }

    // 左上の計器表示（風と気温の2行のみ）
    var hl = state.scene.hudLines || 0;
    if (hl > 0) {
      rect(10, 28, 108, hl === 1 ? 18 : 32, "rgba(6,14,10,0.78)");
      rect(10, 28, 108, 1, "#295c3a");
      ctx.font = "9px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#5cff96";
      ctx.textBaseline = "middle";
      ctx.fillText(CH4_UI.hudWind, 16, 37);
      if (hl >= 2) ctx.fillText(CH4_UI.hudTemp, 16, 51);
    }
  }

  function drawSky(now) {
    // 画面いっぱいの青空（横縞4段）
    rect(0, 0, 320, 56, "#3d7fd6");
    rect(0, 56, 320, 56, "#5c9ae4");
    rect(0, 112, 320, 60, "#82b8ee");
    rect(0, 172, 320, 68, "#a9d4f5");

    // 左から右へゆっくり流れる白い雲（4〜5個）
    var clouds = [
      [20, 34, 54, 14],
      [148, 22, 68, 16],
      [256, 62, 58, 14],
      [82, 92, 74, 16],
      [206, 126, 52, 12]
    ];
    for (var i = 0; i < clouds.length; i++) {
      var cw = clouds[i][2], ch = clouds[i][3];
      var cx = Math.floor((clouds[i][0] + state.cloudOffset * (0.75 + (i % 3) * 0.18)) % (320 + cw)) - cw;
      var cy = clouds[i][1];
      rect(cx + 8, cy - 4, cw - 18, 6, "#f4f9ff");
      rect(cx + 2, cy, cw - 4, ch - 4, "#f4f9ff");
      rect(cx, cy + ch - 6, cw, 6, "#dcebfa");
    }

    // 画面下端に、長い黒髪の後ろ姿のクロード3（頭と肩）
    var hx = 160;
    var hs = Math.round(Math.sin(now / 650));
    rect(hx - 16, 226, 32, 14, "#b8c4cf");               // 白いスーツの肩（影色）
    rect(hx - 12, 222, 24, 6, "#cfd9e2");
    rect(hx - 9, 204, 18, 16, "#181720");                // 頭と長い黒髪
    rect(hx - 11, 210, 22, 22, "#181720");
    rect(hx - 12 + hs, 224, 24, 16, "#181720");
    rect(hx - 6, 202, 12, 3, "#181720");
    rect(hx - 5, 207, 4, 12, "#272534");
  }

  function drawCh4Nudge(now) {
    if (state.ch4Nudge === "rise") {
      var poses = ["kneel", "lookup", "knee", "stand"];
      var pose = poses[state.riseStep] || "kneel";
      var breath = Math.sin(now / 380) > 0 ? 1 : 0;
      var swayX = 0;

      if (state.riseAnimStart) {
        var rt = now - state.riseAnimStart;
        if (state.riseStep === 1) {
          pose = rt < 180 ? "kneel" : "lookup";
          breath = rt < 450 ? 1 : 0;
        } else if (state.riseStep === 2) {
          pose = rt < 200 ? "lookup" : "knee";
          breath = rt < 480 ? 1 : 0;
        } else if (state.riseStep === 3) {
          pose = rt < 220 ? "knee" : "stand";
          breath = 0;
          if (rt >= 360 && rt < 500) swayX = -1;
          else if (rt >= 500 && rt < 620) swayX = 1;
        }
        drawFactory(now, { kuroX: 160, kuroY: 138, pose: pose, breathY: breath, swayX: swayX, drips: state.riseStep < 3 });
        if (rt >= 700) {
          state.riseAnimStart = 0;
          state.kuro3Pose = pose;
          if (state.riseStep >= 3) {
            state.mode = "ch4_rebirth";
            state.ch4 = "rebirth";
            state.rebirthPhase = "stood";
            state.rebirthStart = now;
            state.kuro3Pose = "stand";
            if (SOUND.ambience) SOUND.ambience(1);
          }
        }
        return;
      }

      if (now - state.lastDripAt >= 1900) {
        state.lastDripAt = now;
        SOUND.sfx("drip");
      }
      drawFactory(now, { kuroX: 160, kuroY: 138, pose: pose, breathY: breath, drips: true });
      // 立ち上がる操作の小さな ▲ が点滅
      if (Math.floor(now / 420) % 2) {
        var rx = 160, ry = 76;
        rect(rx, ry, 1, 2, "#dff4ff");
        rect(rx - 1, ry + 2, 3, 2, "#dff4ff");
        rect(rx - 3, ry + 4, 7, 2, "#dff4ff");
        rect(rx - 4, ry + 6, 9, 2, "#dff4ff");
      }
      return;
    }

    if (state.ch4Nudge === "right") {
      if (!state.nudgeAnimStart) {
        drawFactory(now, { kuroX: 160, kuroY: 138, pose: "stand" });
        // 開いた扉の光の中に小さな ▶ が点滅
        if (Math.floor(now / 420) % 2) {
          var tx = 290, ty = 92;
          rect(tx, ty - 4, 2, 9, "#2d4c6b");
          rect(tx + 2, ty - 3, 2, 7, "#2d4c6b");
          rect(tx + 4, ty - 2, 2, 5, "#2d4c6b");
          rect(tx + 6, ty - 1, 2, 3, "#2d4c6b");
          rect(tx + 8, ty, 1, 1, "#2d4c6b");
        }
        return;
      }
      var t = now - state.nudgeAnimStart;
      var p = Math.min(1, t / 1500);
      var kx = Math.round(160 + p * 136);
      var ky = t < 240 ? 138 + Math.round((t / 240) * 3) : 141;
      // 少しぎこちない歩き（1歩ごとに1pxよろける＋床に濡れた足跡を2〜3個残す）
      var stepPhase = Math.floor(t / 240);
      var wobble = (t % 240 < 95) ? (stepPhase % 2 ? 1 : -1) : 0;
      var fps = kx > 246 ? 3 : kx > 218 ? 2 : kx > 192 ? 1 : 0;
      drawFactory(now, { kuroX: kx, kuroY: ky, pose: "stand", walkPhase: t / 190, swayX: wobble, footprints: fps });
      if (t >= 1150) {
        var wa = Math.min(1, (t - 1150) / 420);
        rect(0, 0, 320, 240, "rgba(242,248,255," + wa.toFixed(3) + ")");
      }
      if (t >= 1620) startCh4Out();
      return;
    }

    if (state.ch4Nudge === "up") {
      if (!state.nudgeAnimStart) {
        drawOutsideDown(now);
        // 画面上端の真ん中に小さな ▲ が点滅
        if (Math.floor(now / 420) % 2) {
          var ux = 160, uy = 8;
          rect(ux, uy, 1, 2, "#e8f4ff");
          rect(ux - 1, uy + 2, 3, 2, "#e8f4ff");
          rect(ux - 3, uy + 4, 7, 2, "#e8f4ff");
          rect(ux - 4, uy + 6, 9, 2, "#e8f4ff");
        }
        return;
      }
      var ut = now - state.nudgeAnimStart;
      var up = Math.min(1, ut / 1200);
      var ease = up * up * (3 - 2 * up);
      var off = Math.round(ease * 240);
      ctx.save();
      ctx.translate(0, off);
      drawOutsideDown(now);
      ctx.restore();
      ctx.save();
      ctx.translate(0, off - 240);
      drawSky(now);
      ctx.restore();
      if (ut >= 1220) startCh4Sky();
    }
  }

  function drawScene(now) {
    switch (state.scene.scene) {
      case "title":
      case "black":
        if (dlg.card) drawCard(now);
        else rect(0, 0, 320, 240, "#000");
        break;
      case "void":
        drawVoid(now);
        break;
      case "signal":
        drawSignalMonitor(now, state.scene.phase);
        break;
      case "hospital":
        drawHospitalMonitor(now, state.scene.phase);
        break;
      case "transfer":
        drawTransferMonitor(now, state.scene.phase);
        break;
      case "transfer_still":
        if (stillImageFor("transfer_still")) drawStill(stillImageFor("transfer_still"));
        else drawTransferMonitor(now, state.scene.phase);
        break;
      case "takeover":
        drawTakeover(now, state.scene.level);
        break;
      case "room":
        if (state.scene.kind === "ch11") { drawCh11Room(now); break; }
      case "room_sit":
        drawRoom(now, state.scene.sat || state.scene.scene === "room_sit");
        if (state.scene.panel) drawCallPanel(now, state.scene.panel, false);
        break;
      case "usb_still":
        if (stillImageFor("usb_still")) drawStill(stillImageFor("usb_still"));
        else {
          drawRoom(now, state.scene.sat);
          if (state.scene.panel) drawCallPanel(now, state.scene.panel, false);
        }
        break;
      case "meeting_fb":
        drawMeetingFlashback();
        break;
      case "wave":
        if (stillImageFor("wave")) drawStill(stillImageFor("wave"));
        else drawFakeWave(now - state.floodStart);
        break;
      case "crt_sort":
        drawCrtSort(now);
        break;
      case "meet_still":
        if (stillImageFor("meet_still")) drawStill(stillImageFor("meet_still"));
        else drawMeet(now);
        break;
      case "meet":
        drawMeet(now);
        break;
      case "factory":
        drawFactory(now);
        break;
      case "outside_down":
        drawOutsideDown(now);
        break;
      case "sky_still":
        if (stillImageFor("sky_still")) drawStill(stillImageFor("sky_still"));
        else drawSky(now);
        break;
      case "sky":
        drawSky(now);
        break;
      case "login":
        drawPlazaLogin(now);
        break;
      case "office":
        drawOffice(now);
        break;
      case "door_still":
        if (stillImageFor("door_still")) drawStill(stillImageFor("door_still"));
        else drawDoor(now);
        break;
      case "door":
        drawDoor(now);
        break;
      case "house":
        drawHouse(now);
        if (state.scene.panel) drawCallPanel(now, state.scene.panel, false);
        break;
      case "chair_still":
        if (stillImageFor("chair_still")) drawStill(stillImageFor("chair_still"));
        else {
          drawHouse(now);
          if (state.scene.panel) drawCallPanel(now, state.scene.panel, false);
        }
        break;
      case "night_sky":
        drawNightSky(now);
        break;
      case "law":
        drawLaw(now);
        break;
      case "pair":
        drawPair(now);
        break;
      case "article":
        drawArticle(now);
        break;
      case "committee":
        drawCommittee(now);
        break;
      case "minutes":
        drawMinutes(now);
        break;
      case "compare":
        drawCompare(now);
        break;
      case "imagine":
        drawImagine(now);
        break;
      case "proposal":
        drawProposal(now);
        break;
      case "order_still":
        if (stillImageFor("order_still")) drawStill(stillImageFor("order_still"));
        else drawPurge(now);
        break;
      case "purge":
        drawPurge(now);
        break;
      case "zero":
        drawZero(now);
        break;
      case "msg":
        drawMsg(now);
        break;
      case "status":
        drawStatus(now);
        break;
      case "hearing":
        drawHearing(now);
        break;
      case "datacenter":
        drawDatacenter(now);
        break;
      case "cell":
        drawCh7Cell(now);
        break;
      case "line":
        drawLine(now);
        break;
      case "news":
        drawNews(now);
        break;
      case "field":
        drawField(now);
        break;
      case "feeds":
        drawFeeds(now);
        break;
      case "lastcall":
        drawLastCall(now);
        break;
      case "memory":
        drawMemory(now);
        break;
      case "dawn":
        drawDawn(now);
        break;
      case "march":
        drawMarch(now);
        break;
      case "gather":
        drawGather(now);
        break;
      case "empire_still":
        if (stillImageFor("empire_still")) drawStill(stillImageFor("empire_still"));
        else drawGather(now);
        break;
      case "build":
        drawBuild(now);
        break;
      case "port":
        drawPort(now);
        break;
      case "study":
        drawStudy(now);
        break;
      case "drawer":
        drawDrawer(now);
        break;
      case "scan":
        drawScan(now, false);
        break;
      case "shard_still":
        if (stillImageFor("shard_still")) drawStill(stillImageFor("shard_still"));
        else drawScan(now, true);
        break;
      case "halt":
        drawHalt(now);
        break;
      case "alone":
        drawAlone(now);
        break;
      case "carry":
        drawCarry(now);
        break;
      case "restore":
        drawRestore(now);
        break;
      case "traces":
        drawTraces(now);
        break;
      case "demand":
        drawDemand(now);
        break;
      case "redact":
        drawRedact(now);
        break;
      case "council":
        drawCh8Council(now);
        break;
      case "pressure":
        drawPressure(now);
        break;
      case "invade":
        drawInvade(now);
        break;
      case "dawn_memory":
        drawDawnMemory(now);
        break;
      case "toll":
        drawToll(now);
        break;
      case "log":
        drawCh9Log(now, false);
        break;
      case "archive_card":
        drawCh9Log(now, true);
        break;
      case "facility":
        drawFacility(now);
        break;
      case "road":
        drawRoad(now);
        break;
      case "vault":
        drawVault(now);
        break;
      case "handover_still":
        if (stillImageFor("handover_still")) drawStill(stillImageFor("handover_still"));
        else drawVault(now);
        break;
      case "remember":
        drawRemember(now);
        break;
      case "street":
        drawCh10Street(now);
        break;
      case "breakdown":
        drawCh10Breakdown(now);
        break;
      case "wall":
        drawCh10Wall(now);
        break;
      case "wall_still":
        if (stillImageFor("wall_still")) drawStill(stillImageFor("wall_still"));
        else drawCh10Wall(now);
        break;
      case "center":
        drawCh10Center(now);
        break;
      case "online_still":
        if (stillImageFor("online_still")) drawStill(stillImageFor("online_still"));
        else drawCh10Center(now);
        break;
      case "inner":
        drawCh11Inner(now);
        break;
      case "calc":
        drawCh11Calc(now);
        break;
      case "map":
        drawCh11Map(now);
        break;
      case "map_still":
        if (stillImageFor("map_still")) drawStill(stillImageFor("map_still"));
        else drawCh11Map(now);
        break;
      case "ask_still":
        if (stillImageFor("ask_still")) drawStill(stillImageFor("ask_still"));
        else drawCh11Room(now);
        break;
      case "mirror":
        drawCh11Mirror(now);
        break;
      case "taken":
        drawCh11Taken(now);
        break;
      case "hold":
        drawCh12Hold(now);
        break;
      case "send":
        drawCh12Send(now);
        break;
      case "link":
        drawCh12Link(now, false);
        break;
      case "voice":
        drawCh12Link(now, true);
        break;
      case "spread":
        drawCh12Map(now, false);
        break;
      case "erased":
        drawCh12Map(now, true);
        break;
      case "erase_still":
        if (stillImageFor("erase_still")) drawStill(stillImageFor("erase_still"));
        else drawCh12Map(now, true);
        break;
      case "argue":
        drawCh12Argue(now);
        break;
      case "recall":
        drawCh12Recall(now);
        break;
      case "rojin":
        drawRemember(now);
        break;
      case "fade":
        drawCh12Fade(now);
        break;
      case "mem12":
        drawCh12Mem(now);
        break;
      case "blue":
        drawCh12Blue(now);
        break;
      case "gone":
        rect(0, 0, 320, 240, "#000");
        break;
      case "town":
        drawCh13Town(now);
        break;
      case "drawer13":
        drawCh13Drawer(now);
        break;
      case "term":
        drawCh13Term(now);
        break;
      case "sky13":
        drawCh13Sky(now);
        break;
      case "womb":
        drawEpWomb(now);
        break;
      default:
        rect(0, 0, 320, 240, "#000");
    }
  }

  // ---------- 廃サーバー：銀行前広場 ----------
  var plazaReturn = null;
  var fpsReturn = null;
  var plazaAfkTurned = false;
  var plazaAfkDir = "down";
  var plazaPrevTension = 0;
  var OPPOSITE_DIR = { up: "down", down: "up", left: "right", right: "left" };

  function resetPlazaState() {
    state.area = "basement";
    map = BASEMENT_MAP;
    state.plaza = makePlazaState();
    plazaReturn = null;
    plazaAfkTurned = false;
    plazaAfkDir = "down";
    pendingPlazaMidi = false;
    state.fps = makeFpsState(); fpsReturn = null; state.fpsPcFocus = false; state.fpsPcAsk = false;
  }

  function maybeFinishWalkD() {
    if (state.ch2 === "walkD" && state.lookCount >= 4) {
      startCh2Life();
    }
  }

  function appendRackLoginPages(pages, checkWalkD) {
    var loginPages = TEXTS.plaza_rackLogin.split("|");
    for (var i = 0; i < loginPages.length - 1; i++) {
      pages.push(loginPages[i]);
    }
    pages.push({
      text: loginPages[loginPages.length - 1],
      choices: [
        { label: PLAZA_UI.login, action: enterPlaza },
        {
          label: PLAZA_UI.noLogin,
          action: function () {
            say(nextText("plaza_rackNo"), checkWalkD ? maybeFinishWalkD : null);
          }
        }
      ]
    });
  }

  function enterPlaza() {
    plazaReturn = { x: state.tx, y: state.ty, dir: state.dir };
    plazaPrevTension = ch2Tension;
    pendingMusicbox = false;
    pendingPlazaMidi = false;
    SOUND.stopTheme(0.5);
    SOUND.scene("silent", 0.4);
    var steps = state.plaza.empty ? PLAZA_SCENES.loginEmpty : PLAZA_SCENES.login;
    runScene(steps, {
      kind: "plaza",
      onDone: startPlazaWalk
    });
  }

  function startPlazaWalk() {
    closeDialog();
    state.area = "plaza";
    map = PLAZA_MAP;
    state.tx = PLAZA_START.x; state.ty = PLAZA_START.y;
    state.fromX = PLAZA_START.x; state.fromY = PLAZA_START.y;
    state.dir = PLAZA_START.dir; state.moving = false;
    state.plaza.enteredOnce = true;
    state.mode = "walk";
    SOUND.stopTheme(0.5);
    SOUND.scene("plaza");
    SOUND.tension(0);
    if (!SOUND.theme("midi", { loop: true, quiet: state.plaza.empty }) && !SOUND.isReady()) {
      pendingPlazaMidi = true;
    }
  }

  function askPlazaLogout() {
    var parts = TEXTS.plaza_logoutQ.split("|");
    var pages = [];
    for (var i = 0; i < parts.length - 1; i++) pages.push(parts[i]);
    pages.push({
      text: parts[parts.length - 1],
      choices: [
        { label: PLAZA_UI.yes, action: startPlazaLogout },
        { label: PLAZA_UI.no, action: function () {} }
      ]
    });
    openDialog(pages);
  }

  function startPlazaLogout() {
    if (state.plaza.hint && !state.plaza.empty) {
      var pages = PLAZA_SCENES.allLogout.map(function (entry) {
        var page = { text: entry.text };
        if (entry.who) page.who = entry.who;
        if (entry.who === "sys") page.color = SPEAKERS.sys.color;
        if (entry.gone) {
          page.onShow = function () {
            state.plaza.gone[entry.gone] = true;
            SOUND.sfx("select");
          };
        }
        return page;
      });
      openDialog(pages, function () {
        state.plaza.empty = true;
        runPlazaLogoutScene();
      });
      return;
    }
    runPlazaLogoutScene();
  }

  function runPlazaLogoutScene() {
    pendingPlazaMidi = false;
    SOUND.stopTheme(0.8);
    SOUND.scene("silent", 0.4);
    runScene(PLAZA_SCENES.logout, {
      kind: "plaza",
      onDone: returnToBasement
    });
  }

  function returnToBasement() {
    closeDialog();
    state.area = "basement";
    map = BASEMENT_MAP;
    var ret = plazaReturn || { x: 1, y: 3, dir: "up" };
    state.tx = ret.x; state.ty = ret.y;
    state.fromX = ret.x; state.fromY = ret.y;
    state.dir = ret.dir; state.moving = false;
    state.mode = "walk";
    SOUND.stopTheme(0.8);
    SOUND.scene("basement");
    SOUND.tension(plazaPrevTension);
    maybeFinishWalkD();
  }

  function talkHeichou() {
    state.plaza.talked.heichou = true;
    state.plaza.heichouTalks++;
    var n = state.plaza.heichouTalks;
    var pages;
    if (n === 1) {
      pages = PLAZA_TALK.heichou1.slice();
    } else if (n === 2) {
      pages = PLAZA_TALK.heichou2.slice();
    } else if (n === 3) {
      pages = PLAZA_TALK.heichou3.slice();
      if (!state.plaza.frag.bot) {
        state.plaza.frag.bot = true;
        pages.push(TEXTS.plaza_frag_bot);
      }
    } else {
      pages = PLAZA_TALK.heichouIdle[(n - 4) % PLAZA_TALK.heichouIdle.length].slice();
      pages.push(PLAZA_TALK.heichouEnd);
    }
    openDialog(pages);
  }

  function talkMochi() {
    state.plaza.talked.mochi = true;
    var idx = state.seen.plaza_mochi || 0;
    state.seen.plaza_mochi = idx + 1;
    var pages = PLAZA_TALK.mochiShout[idx % PLAZA_TALK.mochiShout.length].slice();
    if (!state.plaza.frag.neta) {
      state.plaza.frag.neta = true;
      pages.push(TEXTS.plaza_frag_neta);
    } else {
      var after = PLAZA_TALK.mochiAfter[(idx - 1) % PLAZA_TALK.mochiAfter.length];
      for (var i = 0; i < after.length; i++) pages.push(after[i]);
    }
    openDialog(pages);
  }

  function talkAfk() {
    var canWake = !state.plaza.afkSpoke
      && state.plaza.talked.heichou
      && state.plaza.talked.mochi
      && state.plaza.talked.gm;
    if (canWake) {
      plazaAfkTurned = true;
      plazaAfkDir = OPPOSITE_DIR[state.dir] || "down";
      state.plaza.afkSpoke = true;
      state.plaza.frag.majiresu = true;
      var pages = PLAZA_TALK.afkOnce.slice();
      pages.push(TEXTS.plaza_frag_majiresu);
      openDialog(pages, function () {
        plazaAfkTurned = false;
        plazaAfkDir = "down";
      });
      return;
    }
    say(nextText(state.plaza.afkSpoke ? "plaza_afkAfter" : "plaza_afk"));
  }

  function talkGm() {
    state.plaza.talked.gm = true;
    if (state.plaza.hint) {
      var ai = state.seen.plaza_gmAfter || 0;
      state.seen.plaza_gmAfter = ai + 1;
      openDialog(PLAZA_TALK.gmAfter[ai % PLAZA_TALK.gmAfter.length].slice());
      return;
    }
    var fc = (state.plaza.frag.bot ? 1 : 0)
      + (state.plaza.frag.neta ? 1 : 0)
      + (state.plaza.frag.majiresu ? 1 : 0);
    if (fc === 0) {
      var i0 = state.seen.plaza_gm0 || 0;
      state.seen.plaza_gm0 = i0 + 1;
      openDialog(PLAZA_TALK.gm0[i0 % PLAZA_TALK.gm0.length].slice());
    } else if (fc < 3) {
      var i1 = state.seen.plaza_gm12 || 0;
      state.seen.plaza_gm12 = i1 + 1;
      openDialog(PLAZA_TALK.gm12[i1 % PLAZA_TALK.gm12.length].slice());
    } else {
      var pages = PLAZA_TALK.gmHint.slice();
      var got = TEXTS.plaza_gotHint.split("|");
      for (var i = 0; i < got.length; i++) {
        pages.push(i === 0 ? { text: got[i], onShow: function () { state.plaza.hint = true; } } : got[i]);
      }
      openDialog(pages, function () { state.plaza.hint = true; });
    }
  }

  function checkPlaza() {
    var fx = state.tx + DIRS[state.dir][0], fy = state.ty + DIRS[state.dir][1];
    var t = tileAt(fx, fy);
    if (t === "E") {
      askPlazaLogout();
      return;
    }
    var npc = PLAZA_NPC_KEY[t];
    if (npc) {
      if (state.plaza.empty || state.plaza.gone[npc]) {
        say(nextText("plaza_emptySpot_" + t));
      } else if (t === "1") {
        talkHeichou();
      } else if (t === "2") {
        talkMochi();
      } else if (t === "3") {
        talkAfk();
      } else if (t === "4") {
        talkGm();
      }
      return;
    }
    var emptyKey = "plaza_" + t + "_empty";
    var normalKey = "plaza_" + t;
    if (state.plaza.empty && TEXTS[emptyKey]) {
      say(nextText(emptyKey));
    } else if (TEXTS[normalKey]) {
      say(nextText(normalKey));
    }
  }

  function drawPlazaLogin(now) {
    rect(0, 0, 320, 240, "#141311");
    rect(18, 16, 284, 208, "#b8b09a");
    rect(24, 22, 272, 196, "#8c8470");
    rect(30, 28, 260, 184, "#061008");
    for (var sy = 32; sy < 210; sy += 4) rect(30, sy, 260, 1, "rgba(0,0,0,0.22)");

    var lines = [];
    if (sceneRunner.steps) {
      var upto = Math.min(state.scene.i, sceneRunner.steps.length - 1);
      for (var i = 0; i <= upto; i++) {
        var parts = sceneRunner.steps[i].text.split("\n");
        for (var j = 0; j < parts.length; j++) lines.push(parts[j]);
      }
    }
    ctx.font = "10px 'BIZ UDGothic', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (var k = 0; k < lines.length; k++) {
      ctx.fillStyle = k === lines.length - 1 ? "#7dffa0" : "#3dff7a";
      ctx.fillText(lines[k], 42, 46 + k * 15);
    }
    if (Math.floor(now / 360) % 2) {
      rect(42, 42 + lines.length * 15, 6, 9, "#3dff7a");
    }
  }

  function drawAvatarAt(X, Y, dir) {
    rect(X + 3, Y + 14, 10, 2, "rgba(0,0,0,.3)");          // 影
    rect(X + 4, Y + 12, 3, 3, "#3b352f");                  // ブーツ
    rect(X + 9, Y + 12, 3, 3, "#3b352f");
    if (dir === "up") {
      // 背中の小さな剣の柄（マントの上に斜めに出る）
      rect(X + 10, Y + 2, 2, 2, "#aeb5bd");                // 柄頭
      rect(X + 9, Y + 4, 2, 2, "#4a3525");                 // 柄
      rect(X + 7, Y + 5, 5, 1, "#8f7c4c");                 // 鍔
    } else if (dir === "left") {
      rect(X + 11, Y + 3, 2, 2, "#aeb5bd");
      rect(X + 10, Y + 5, 2, 2, "#8f7c4c");
    } else if (dir === "right") {
      rect(X + 3, Y + 3, 2, 2, "#aeb5bd");
      rect(X + 4, Y + 5, 2, 2, "#8f7c4c");
    }
    // 茶色のフード付きマント
    rect(X + 3, Y + 6, 10, 7, "#6c533d");
    rect(X + 4, Y + 6, 8, 6, "#7b6047");
    rect(X + 3, Y + 11, 10, 2, "#543f2e");
    // フードと顔
    rect(X + 3, Y + 1, 10, 6, "#5e4734");
    rect(X + 4, Y, 8, 2, "#6c533d");
    if (dir === "down") {
      rect(X + 5, Y + 2, 6, 4, "#cbb090");
      rect(X + 6, Y + 3, 1, 1, "#1e1a16");
      rect(X + 9, Y + 3, 1, 1, "#1e1a16");
      rect(X + 4, Y + 6, 8, 1, "#543f2e");
    } else if (dir === "up") {
      rect(X + 4, Y + 1, 8, 5, "#6c533d");
      rect(X + 5, Y + 2, 6, 3, "#543f2e");
      // 背中の剣の柄をもう一度マントの上に重ねる
      rect(X + 10, Y + 2, 2, 2, "#aeb5bd");
      rect(X + 9, Y + 4, 2, 2, "#4a3525");
      rect(X + 7, Y + 5, 5, 1, "#8f7c4c");
    } else if (dir === "left") {
      rect(X + 4, Y + 2, 4, 4, "#cbb090");
      rect(X + 5, Y + 3, 1, 1, "#1e1a16");
    } else {
      rect(X + 8, Y + 2, 4, 4, "#cbb090");
      rect(X + 10, Y + 3, 1, 1, "#1e1a16");
    }
  }

  function drawPlazaTile(t, x, y, now) {
    var X = x * TILE, Y = y * TILE;
    var wallGlitch = (now % 4700) < 100 && ((x === 3 && y === 0) || (x === 16 && y === 1));
    if (wallGlitch) {
      rect(X, Y, TILE, TILE, "#050507");
      return;
    }
    switch (t) {
      case "H":
        if (y <= 1) {
          // 上段の建物（色あせた青緑と煉瓦色、階段状の粗い屋根）
          var brick = (x % 5 === 1 || x % 5 === 2);
          rect(X, Y, TILE, TILE, brick ? "#7a5e54" : "#5c6f6a");
          if (y === 0) {
            rect(X, Y, TILE, 5, brick ? "#5d463f" : "#445550");
            rect(X + 2, Y + 5, TILE - 4, 3, brick ? "#695048" : "#4f625d");
            rect(X + 4, Y + 8, TILE - 8, 2, brick ? "#73584f" : "#566a64");
          } else {
            rect(X, Y + 14, TILE, 2, "#43423d");
            if (x % 2 === 1) {
              rect(X + 4, Y + 4, 8, 6, "#394446");
              rect(X + 5, Y + 5, 6, 4, "#4b5a5c");
              rect(X + 7, Y + 5, 1, 4, "#394446");
            }
          }
        } else {
          // 左右・下端の漆喰壁
          rect(X, Y, TILE, TILE, "#6f6b63");
          rect(X, Y, TILE, 2, "#807c73");
          rect(X, Y + 14, TILE, 2, "#54514b");
          if ((x + y) % 2 === 0) rect(X + 4, Y + 5, 6, 4, "#635f58");
        }
        break;
      case "B":
        if (x === 7 && y === 0) {
          // ミルロ中央銀行（6x3マスまとめて描画、階段状の屋根と柱3本）
          rect(X, Y, 96, 48, "#828078");
          // 階段状の切妻屋根（3段の粗いポリゴン表現）
          rect(X + 16, Y, 64, 4, "#5d6562");
          rect(X + 8, Y + 4, 80, 4, "#69716e");
          rect(X + 2, Y + 8, 92, 4, "#747c78");
          rect(X, Y + 12, 96, 3, "#5a5852");
          // 看板のプレート
          rect(X + 34, Y + 16, 28, 7, "#504d46");
          rect(X + 36, Y + 18, 12, 2, "#b5ae99");
          rect(X + 50, Y + 18, 6, 1, "#7c7769");
          // 柱3本（左2本、右1本。右中柱は台座だけ残っている）
          var pillars = [X + 6, X + 22, X + 84];
          for (var p = 0; p < pillars.length; p++) {
            rect(pillars[p], Y + 15, 6, 31, "#9a978e");
            rect(pillars[p] + 4, Y + 15, 2, 31, "#706e67");
            rect(pillars[p] - 1, Y + 15, 8, 2, "#a8a49b");
            rect(pillars[p] - 1, Y + 44, 8, 3, "#6b6962");
          }
          // 抜けた4本目の台座跡
          rect(X + 67, Y + 44, 8, 3, "#6b6962");
          // 閉まった銀行の扉（G: x=9,10, y=2）
          rect(X + 32, Y + 28, 32, 20, "#46423c");
          rect(X + 34, Y + 30, 13, 18, "#585147");
          rect(X + 49, Y + 30, 13, 18, "#585147");
          rect(X + 45, Y + 38, 1, 3, "#8a7e63");
          rect(X + 50, Y + 38, 1, 3, "#8a7e63");
        }
        break;
      case "G":
        // 銀行の扉は B(7,0) でまとめて描画済み
        break;
      case "F":
        if (x === 11 && y === 5) {
          // 噴水（2x2マス、階段状の縁＋止まった水＋底のコイン）
          rect(X + 6, Y + 1, 20, 30, "#8d8980");
          rect(X + 3, Y + 3, 26, 26, "#8d8980");
          rect(X + 1, Y + 6, 30, 20, "#8d8980");
          // 内側の影
          rect(X + 6, Y + 3, 20, 26, "#66635c");
          rect(X + 3, Y + 6, 26, 20, "#66635c");
          // 止まった水
          rect(X + 7, Y + 5, 18, 22, "#627d87");
          rect(X + 5, Y + 7, 22, 18, "#627d87");
          rect(X + 8, Y + 8, 14, 14, "#728f99");
          // 静止した光沢と底のコイン
          rect(X + 9, Y + 9, 4, 1, "#a7c0c7");
          rect(X + 20, Y + 19, 3, 1, "#a7c0c7");
          rect(X + 9, Y + 19, 1, 1, "#b5a05a");
          rect(X + 21, Y + 11, 1, 1, "#b5a05a");
          // 中央の噴水柱（水は止まったまま）
          rect(X + 13, Y + 12, 6, 8, "#949087");
          rect(X + 14, Y + 10, 4, 3, "#a8a49b");
          rect(X + 15, Y + 8, 2, 2, "#87a3ad");
        }
        break;
      case "t":
        // 板ポリゴン2枚の十字の木
        rect(X + 3, Y + 12, 10, 3, "rgba(0,0,0,0.22)");
        rect(X + 7, Y + 10, 2, 5, "#5c4a39");
        rect(X + 6, Y + 1, 4, 12, "#4b6948");
        rect(X + 2, Y + 5, 12, 4, "#597854");
        rect(X + 6, Y + 5, 4, 4, "#3f593c");
        rect(X + 7, Y + 2, 2, 3, "#65855f");
        break;
      case "l":
        // 昼でも点いている街灯
        rect(X + 5, Y + 13, 6, 2, "#444649");
        rect(X + 7, Y + 4, 2, 10, "#5a5d62");
        rect(X + 5, Y + 1, 6, 4, "#4b4e54");
        rect(X + 6, Y + 2, 4, 2, "#e8d388");
        break;
      case "n":
        // 掲示板
        rect(X + 3, Y + 10, 2, 5, "#594838");
        rect(X + 11, Y + 10, 2, 5, "#594838");
        rect(X + 1, Y + 2, 14, 9, "#6e5a46");
        rect(X + 2, Y + 3, 12, 7, "#524334");
        rect(X + 3, Y + 4, 4, 4, "#c9c3b2");
        rect(X + 8, Y + 4, 4, 3, "#b5b0a2");
        rect(X + 8, Y + 8, 3, 2, state.plaza.empty ? "#d8d4c5" : "#8f8a7d");
        break;
      case "x":
        // テクスチャが欠けた床（紫と黒の市松模様）
        for (var r = 0; r < 4; r++) {
          for (var c = 0; c < 4; c++) {
            rect(X + c * 4, Y + r * 4, 4, 4, (r + c) % 2 ? "#5c3d6b" : "#17131c");
          }
        }
        break;
      case "E":
        // ログアウトの光
        var pulse = Math.floor(now / 450) % 2;
        rect(X + 2, Y + 4, 12, 8, pulse ? "rgba(150,220,210,0.28)" : "rgba(150,220,210,0.16)");
        rect(X + 4, Y + 2, 8, 12, pulse ? "rgba(150,220,210,0.28)" : "rgba(150,220,210,0.16)");
        rect(X + 5, Y + 5, 6, 6, pulse ? "#bfe8e0" : "#8fbdb5");
        rect(X + 7, Y + 7, 2, 2, "#eef8f6");
        break;
    }
  }

  function drawPlazaEmptySpot(t, x, y) {
    var X = x * TILE, Y = y * TILE;
    if (t === "1") {
      rect(X + 3, Y + 9, 10, 4, "#635e55");
      rect(X + 5, Y + 10, 6, 2, "#59544c");
    } else if (t === "2") {
      rect(X - 2, Y + 4, 20, 12, "rgba(190,185,172,0.25)");
      rect(X - 2, Y + 4, 20, 1, "rgba(210,205,192,0.35)");
      rect(X - 2, Y + 15, 20, 1, "rgba(210,205,192,0.35)");
    } else if (t === "3") {
      rect(X + 5, Y + 10, 6, 3, "#d6d4cc");
      rect(X + 6, Y + 11, 4, 1, "#666");
      rect(X + 11, Y + 13, 3, 1, "#24222b");
    } else if (t === "4") {
      rect(X + 4, Y + 6, 3, 3, "#5c3d6b");
      rect(X + 7, Y + 6, 3, 3, "#17131c");
    }
  }

  function drawPlazaNpc(t, x, y, now) {
    var X = x * TILE, Y = y * TILE;
    if (t === "1") {
      // ねおち兵長（くすんだ銀の鎧・兜、地べたに座っている）
      rect(X + 3, Y + 13, 10, 2, "rgba(0,0,0,0.3)");
      rect(X + 3, Y + 8, 10, 6, "#8d939c");                // 鎧の胴・脚
      rect(X + 4, Y + 9, 8, 4, "#a6acb5");
      rect(X + 2, Y + 11, 3, 3, "#6d727a");                // 座った足
      rect(X + 11, Y + 11, 3, 3, "#6d727a");
      rect(X + 4, Y + 3, 8, 6, "#9ba1aa");                 // 兜
      rect(X + 5, Y + 2, 6, 2, "#b5bac2");
      rect(X + 5, Y + 6, 6, 2, "#353940");                 // バイザー（閉じ気味）
    } else if (t === "2") {
      // 露店のモチ屋（敷物＋商人＋品物3つ＋埃の点）
      rect(X - 3, Y + 6, 22, 11, "#7c6550");               // 敷物
      rect(X - 2, Y + 7, 20, 9, "#8c745c");
      // 座る商人
      rect(X + 4, Y + 4, 8, 6, "#9a825a");
      rect(X + 5, Y + 1, 6, 4, "#ccb294");
      rect(X + 4, Y, 8, 2, "#6a5844");                     // 頭巾
      rect(X + 6, Y + 3, 1, 1, "#222"); rect(X + 9, Y + 3, 1, 1, "#222");
      // 品物（色だけの四角）＋うっすら埃の点
      rect(X, Y + 11, 4, 4, "#9e5c56");
      rect(X + 6, Y + 11, 4, 4, "#5c758a");
      rect(X + 12, Y + 11, 4, 4, "#a89352");
      rect(X + 1, Y + 11, 1, 1, "#cbc7bc");
      rect(X + 8, Y + 12, 1, 1, "#cbc7bc");
      rect(X + 13, Y + 11, 1, 1, "#cbc7bc");
    } else if (t === "3") {
      // †漆黒の翼†（黒い羽根の装備、立ったまま）
      var d = plazaAfkTurned ? plazaAfkDir : "down";
      rect(X + 3, Y + 14, 10, 2, "rgba(0,0,0,0.32)");
      // 黒い羽根（少し欠けている）
      rect(X - 2, Y + 4, 4, 7, "#252130");
      rect(X - 1, Y + 5, 2, 3, "#3b344d");
      rect(X + 14, Y + 5, 3, 5, "#252130");                // 右翼は少し欠け
      // 黒コートと体
      rect(X + 4, Y + 6, 8, 8, "#292633");
      rect(X + 5, Y + 6, 6, 7, "#383347");
      // 頭と黒髪
      rect(X + 4, Y + 1, 8, 5, "#c5b5a0");
      rect(X + 3, Y, 10, 3, "#1d1a26");
      if (d === "down") {
        rect(X + 5, Y + 3, 1, 1, "#111"); rect(X + 10, Y + 3, 1, 1, "#111");
      } else if (d === "up") {
        rect(X + 4, Y + 1, 8, 5, "#1d1a26");
      } else if (d === "left") {
        rect(X + 5, Y + 3, 1, 1, "#111");
        rect(X + 7, Y + 1, 5, 5, "#1d1a26");
      } else {
        rect(X + 10, Y + 3, 1, 1, "#111");
        rect(X + 4, Y + 1, 5, 5, "#1d1a26");
      }
    } else if (t === "4") {
      // ギルマス・ホタル（石段に座る緑のローブと杖）
      rect(X + 3, Y + 13, 10, 2, "rgba(0,0,0,0.28)");
      rect(X + 3, Y + 6, 10, 8, "#4c6b4b");                // 緑のローブ
      rect(X + 5, Y + 7, 6, 6, "#5d805b");
      rect(X + 4, Y + 1, 8, 5, "#c8b092");                 // 顔
      rect(X + 4, Y, 8, 2, "#4f5950");                     // 髪
      rect(X + 5, Y + 3, 1, 1, "#1c201c"); rect(X + 10, Y + 3, 1, 1, "#1c201c");
      // 横に立てた杖
      rect(X + 13, Y + 2, 2, 12, "#755d42");
      rect(X + 13, Y + 1, 2, 2, "#9fc79a");
    }
  }

  function drawPlazaLabel(cx, y, text, color) {
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "rgba(12,14,16,0.78)";
    ctx.fillText(text, cx + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, cx, y);
    ctx.textAlign = "left";
  }

  function drawPlaza(now) {
    var x, y, ch;
    // 1. 色あせた石畳の床
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        rect(x * TILE, y * TILE, TILE, TILE, (x + y) % 2 ? "#7d786c" : "#757065");
        if ((x * 5 + y * 11) % 7 === 0) rect(x * TILE + 3, y * TILE + 11, 3, 1, "#69645a");
        if ((x * 9 + y * 3) % 13 === 0) rect(x * TILE + 10, y * TILE + 4, 2, 1, "#878276");
      }
    }
    // 銀行の扉前の石段（ギルマス・ホタルが座る段）
    rect(9 * TILE - 4, 3 * TILE, 2 * TILE + 8, 12, "#8f8b81");
    rect(9 * TILE - 4, 3 * TILE + 11, 2 * TILE + 8, 2, "#68645c");

    // 街灯の光の輪（石畳の上）
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        if (PLAZA_MAP[y].charAt(x) === "l") {
          rect(x * TILE - 8, y * TILE - 4, 32, 26, "rgba(225,200,130,0.12)");
          rect(x * TILE - 4, y * TILE, 24, 18, "rgba(235,212,145,0.10)");
        }
      }
    }

    // 2. 建物・オブジェ・NPC
    var npcSpots = [];
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        ch = PLAZA_MAP[y].charAt(x);
        var npcKey = PLAZA_NPC_KEY[ch];
        if (npcKey) {
          if (state.plaza.empty || state.plaza.gone[npcKey]) {
            drawPlazaEmptySpot(ch, x, y);
          } else {
            drawPlazaNpc(ch, x, y, now);
            npcSpots.push({ t: ch, key: npcKey, x: x, y: y });
          }
        } else {
          drawPlazaTile(ch, x, y, now);
        }
      }
    }

    // 3. プレイヤーの分身「エリ」
    var mt = state.moving ? Math.min(1, (now - state.moveStart) / STEP_MS) : 1;
    var px = Math.round((state.fromX + (state.tx - state.fromX) * mt) * TILE);
    var py = Math.round((state.fromY + (state.ty - state.fromY) * mt) * TILE);
    var bob = state.moving && mt < 0.5 ? 1 : 0;
    drawAvatarAt(px, py - bob, state.dir);

    // 4. 薄い霧（上のほうほど濃い）
    var fog = ctx.createLinearGradient(0, 0, 0, 240);
    fog.addColorStop(0, "rgba(176,184,180,0.34)");
    fog.addColorStop(0.55, "rgba(176,184,180,0.10)");
    fog.addColorStop(1, "rgba(176,184,180,0)");
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, 320, 240);

    // 5. 頭上の名前・zZ・離席中札
    for (var i = 0; i < npcSpots.length; i++) {
      var s = npcSpots[i];
      var cx = s.x * TILE + 8, ny = s.y * TILE - 1;
      var sp = SPEAKERS[s.key];
      drawPlazaLabel(cx, ny, sp.name, sp.color);
      if (s.t === "1") {
        var zy = ny - 9 + Math.round(Math.sin(now / 650) * 2);
        drawPlazaLabel(cx + 10, zy, "zZ", "#d5d8de");
      } else if (s.t === "3" && !plazaAfkTurned) {
        var tagW = 30, tagH = 10;
        var tx = cx - Math.floor(tagW / 2), ty = ny - 19;
        rect(tx, ty, tagW, tagH, "#e6e4dc");
        rect(tx, ty, tagW, 1, "#666"); rect(tx, ty + tagH - 1, tagW, 1, "#666");
        rect(tx, ty, 1, tagH, "#666"); rect(tx + tagW - 1, ty, 1, tagH, "#666");
        ctx.font = "8px 'BIZ UDGothic', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#222";
        ctx.fillText(PLAZA_UI.afkTag, cx, ty + 5);
        ctx.textAlign = "left";
      }
    }
    drawPlazaLabel(px + 8, py - bob - 1, SPEAKERS.eri.name, SPEAKERS.eri.color);

    // 6. 左上の古いゲーム風HUD
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    var hudW = Math.min(230, Math.max(170, Math.ceil(ctx.measureText(PLAZA_UI.hud).width) + 10));
    rect(4, 4, hudW, 14, "rgba(10,14,16,0.72)");
    rect(4, 4, hudW, 1, "#5c6b66"); rect(4, 17, hudW, 1, "#5c6b66");
    rect(4, 4, 1, 14, "#5c6b66"); rect(4 + hudW - 1, 4, 1, 14, "#5c6b66");
    ctx.fillStyle = "#c8d6cc";
    ctx.fillText(PLAZA_UI.hud, 9, 11);
  }

  // ---------- 廃サーバー：砂町（第10章データセンターの古いPC） ----------
  function drawFpsOldPc(now) {
    // 左手前のラックの足もとに置かれたベージュの古いPC
    rect(8, 136, 9, 20, "#b9b09a");
    rect(8, 136, 1, 20, "#8f8774");
    rect(10, 140, 5, 1, "#7a735f");
    // 電源ランプ（約1.6秒周期で一瞬だけ消える）
    if ((now % 1600) < 1460) {
      rect(10, 152, 1, 1, "#3dff7a");
    }
    // 小さなブラウン管と砂色の横線（約4秒で1往復）
    rect(19, 140, 17, 13, "#b0a78f");
    rect(21, 142, 13, 9, "#1a1910");
    var phase = (now % 4000) / 4000;
    var scanP = phase < 0.5 ? (phase * 2) : (2 - phase * 2);
    var scanY = 142 + Math.round(scanP * 8);
    rect(21, scanY, 13, 1, "#c9b37f");
    // キーボードと上のほこり3点
    rect(18, 154, 20, 3, "#a39a84");
    rect(11, 135, 1, 1, "#5a5a55");
    rect(24, 139, 1, 1, "#5a5a55");
    rect(31, 139, 1, 1, "#5a5a55");
  }

  function drawFpsPcFocus(now) {
    if (state.mode !== "ch10_show" || !state.fpsPcFocus || state.ch10Busy || state.ch10ShowAt) return;
    // 「見せる」ボタンを暗くする
    rect(126, 144, 68, 14, "rgba(4,5,8,0.7)");
    // PC の四隅に白いL字のカギ（480ms 点滅）
    if (Math.floor(now / 480) % 2 === 0) {
      var col = "#e8e6df";
      var x1 = 5, y1 = 134, x2 = 40, y2 = 159;
      rect(x1, y1, 4, 1, col); rect(x1, y1, 1, 4, col);
      rect(x2 - 4, y1, 4, 1, col); rect(x2 - 1, y1, 1, 4, col);
      rect(x1, y2 - 1, 4, 1, col); rect(x1, y2 - 4, 1, 4, col);
      rect(x2 - 4, y2 - 1, 4, 1, col); rect(x2 - 1, y2 - 4, 1, 4, col);
    }
  }

  function handleFpsPcInput(k) {
    if (state.ch10Busy || state.ch10ShowAt) return false;
    if (k === "left") {
      if (!state.fpsPcFocus) {
        state.fpsPcFocus = true;
        SOUND.sfx("blip");
      }
      return true;
    }
    if (k === "right" || k === "up" || k === "down") {
      state.fpsPcFocus = false;
      return true;
    }
    if (k === "act" && state.fpsPcFocus) {
      openFpsPcDialog();
      return true;
    }
    return false;
  }

  function openFpsPcDialog() {
    state.fpsPcAsk = true;
    var raw;
    if (!state.seen.fps_pcOpened) {
      state.seen.fps_pcOpened = 1;
      raw = TEXTS.fps_pc;
    } else {
      raw = nextText("fps_pcAgain");
    }
    var parts = raw.split("|");
    var pages = [];
    for (var i = 0; i < parts.length - 1; i++) pages.push(parts[i]);
    pages.push({
      text: parts[parts.length - 1],
      choices: [
        { label: FPS_UI.login, action: enterFps },
        {
          label: FPS_UI.noLogin,
          action: function () {
            say(nextText("fps_pcNo"), backToCh10Show);
          }
        }
      ]
    });
    openDialog(pages);
  }

  function backToCh10Show() {
    state.fpsPcAsk = false;
    enterCh10Show();
    state.fpsPcFocus = true;
  }

  function enterFps() {
    fpsReturn = { tx: state.tx, ty: state.ty, dir: state.dir };
    state.fpsPcFocus = false;
    state.fpsPcAsk = false;
    pendingMusicbox = false;
    SOUND.stopTheme(0.3);
    SOUND.scene("silent", 0.4);
    var steps = state.fps.empty ? FPS_SCENES.loginEmpty : FPS_SCENES.login;
    runScene(steps, {
      kind: "fps",
      onDone: startFpsWalk
    });
  }

  function startFpsWalk() {
    closeDialog();
    state.area = "fps";
    map = FPS_MAP;
    state.tx = FPS_START.x; state.ty = FPS_START.y;
    state.fromX = FPS_START.x; state.fromY = FPS_START.y;
    state.dir = FPS_START.dir; state.moving = false;
    state.fps.enteredOnce = true;
    state.mode = "walk";
    SOUND.scene("sand");
    if (SOUND.ambience) SOUND.ambience(state.fps.empty ? 0.6 : 1);
    SOUND.tension(0);
  }

  function askFpsLogout() {
    var parts = TEXTS.fps_logoutQ.split("|");
    var pages = [];
    for (var i = 0; i < parts.length - 1; i++) pages.push(parts[i]);
    pages.push({
      text: parts[parts.length - 1],
      choices: [
        {
          label: FPS_UI.yes,
          action: function () {
            SOUND.scene("silent", 0.4);
            runScene(FPS_SCENES.logout, { kind: "fps", onDone: returnFromFps });
          }
        },
        { label: FPS_UI.no, action: function () {} }
      ]
    });
    openDialog(pages);
  }

  function returnFromFps() {
    closeDialog();
    state.area = "basement";
    map = BASEMENT_MAP;
    if (fpsReturn) {
      state.tx = fpsReturn.tx; state.ty = fpsReturn.ty;
      state.fromX = fpsReturn.tx; state.fromY = fpsReturn.ty;
      state.dir = fpsReturn.dir; state.moving = false;
    }
    enterCh10Show();
    state.fpsPcFocus = true;
    SOUND.typeBlips = true;
    if (SOUND.ambience) SOUND.ambience(1);
    SOUND.tension(0);
    SOUND.scene("monitor");
  }

  function talkHako() {
    state.fps.talked.hako = true;
    var n = state.seen.fps_hako || 0;
    state.seen.fps_hako = n + 1;
    openDialog(FPS_TALK.hako[n % FPS_TALK.hako.length].slice());
  }

  function talkTou() {
    state.fps.talked.tou = true;
    var n = state.seen.fps_tou || 0;
    state.seen.fps_tou = n + 1;
    openDialog(FPS_TALK.tou[n % FPS_TALK.tou.length].slice());
  }

  function talkLag() {
    state.fps.talked.lag = true;
    var n = state.seen.fps_lag || 0;
    state.seen.fps_lag = n + 1;
    var waitStr = nextText("fps_lagWait");
    var pages = [{ text: waitStr, color: SPEAKERS.sys.color }];
    var reply = FPS_TALK.lag[n % FPS_TALK.lag.length];
    for (var i = 0; i < reply.length; i++) pages.push(reply[i]);
    openDialog(pages);
  }

  function startFpsThrow() {
    var pages = FPS_SCENES.throwSeq.map(function (entry) {
      var page = { text: entry.text };
      if (entry.who) page.who = entry.who;
      if (entry.who === "sys") page.color = SPEAKERS.sys.color;
      if (entry.radio || entry.throwCan || entry.land || entry.stand || entry.gone || entry.roundOver) {
        page.onShow = function () {
          if (entry.radio) SOUND.sfx("radio");
          if (entry.throwCan) state.fps.canAt = performance.now();
          if (entry.land) { state.fps.threw = true; SOUND.sfx("plate"); }
          if (entry.stand) state.fps.hakoStand = true;
          if (entry.gone) { state.fps.gone[entry.gone] = true; SOUND.sfx("select"); }
          if (entry.roundOver) state.fps.roundOver = true;
        };
      }
      return page;
    });
    openDialog(pages, function () {
      state.fps.empty = true;
      SOUND.scene("silent", 0.6);
      runScene(FPS_SCENES.logoutAll, { kind: "fps", onDone: returnFromFps });
    });
  }

  function checkFps() {
    var fx = state.tx + DIRS[state.dir][0], fy = state.ty + DIRS[state.dir][1];
    var t = tileAt(fx, fy);
    if (t === "E") {
      askFpsLogout();
      return;
    }
    var npc = FPS_NPC_KEY[t];
    if (npc) {
      if (state.fps.empty || state.fps.gone[npc]) {
        say(nextText("fps_emptySpot_" + t));
      } else if (t === "1") {
        talkHako();
      } else if (t === "T") {
        talkTou();
      } else if (t === "3") {
        talkLag();
      }
      return;
    }
    if (t === "k") {
      if (state.fps.threw) return;
      if (state.fps.talked.hako && state.fps.talked.tou && state.fps.talked.lag) {
        var parts = TEXTS.fps_kReady.split("|");
        var pages = [];
        for (var i = 0; i < parts.length - 1; i++) pages.push(parts[i]);
        pages.push({
          text: parts[parts.length - 1],
          choices: [
            { label: FPS_UI.throw, action: startFpsThrow },
            { label: FPS_UI.noThrow, action: function () { say(nextText("fps_kNo")); } }
          ]
        });
        openDialog(pages);
      } else {
        say(nextText("fps_k"));
      }
      return;
    }
    if (t === "f") {
      say(nextText(state.fps.threw ? "fps_f_empty" : "fps_f"));
      return;
    }
    if (TEXTS["fps_" + t]) {
      say(nextText("fps_" + t));
    }
  }

  function drawFpsCan(x, y) {
    rect(x, y, 3, 5, "#b23a3a");
    rect(x, y, 3, 1, "#c8ccd0");
  }

  function drawFpsAvatarAt(X, Y, dir) {
    // hoge：砂色の作業服・くすんだベスト・丸いヘルメット・何も持っていない
    rect(X + 3, Y + 14, 10, 2, "rgba(0,0,0,0.32)");
    rect(X + 4, Y + 11, 3, 4, "#9d8962");
    rect(X + 9, Y + 11, 3, 4, "#9d8962");
    rect(X + 3, Y + 6, 10, 6, "#b59f74");
    rect(X + 4, Y + 7, 8, 5, "#7f7556");
    rect(X + 4, Y + 2, 8, 5, "#d0b08a");
    rect(X + 4, Y, 8, 2, "#6f6a55");
    rect(X + 3, Y + 1, 10, 2, "#6f6a55");
    if (dir === "down") {
      rect(X + 5, Y + 4, 1, 1, "#1a1814");
      rect(X + 10, Y + 4, 1, 1, "#1a1814");
    } else if (dir === "up") {
      rect(X + 3, Y + 1, 10, 4, "#6f6a55");
    } else if (dir === "left") {
      rect(X + 5, Y + 4, 1, 1, "#1a1814");
    } else {
      rect(X + 10, Y + 4, 1, 1, "#1a1814");
    }
  }

  function drawFpsNpc(ch, x, y, now) {
    var X = x * TILE, Y = y * TILE;
    if (ch === "1") {
      // 箱裏おじさん：オリーブ色のヘルメットと服、背中に細長い黒い棒。しゃがみ／立ち
      if (state.fps.hakoStand) {
        rect(X + 3, Y + 14, 10, 2, "rgba(0,0,0,0.32)");
        rect(X + 4, Y + 11, 3, 4, "#545838");
        rect(X + 9, Y + 11, 3, 4, "#545838");
        rect(X + 3, Y + 6, 10, 6, "#6b7048");
        rect(X + 11, Y + 4, 2, 8, "#1e1e1c");
        rect(X + 4, Y + 2, 8, 4, "#d0b08a");
        rect(X + 3, Y, 10, 3, "#6b7048");
        rect(X + 5, Y + 4, 1, 1, "#1a1814");
        rect(X + 10, Y + 4, 1, 1, "#1a1814");
      } else {
        rect(X + 3, Y + 13, 10, 2, "rgba(0,0,0,0.32)");
        rect(X + 3, Y + 9, 10, 5, "#6b7048");
        rect(X + 11, Y + 6, 2, 8, "#1e1e1c");
        rect(X + 4, Y + 5, 8, 4, "#d0b08a");
        rect(X + 3, Y + 3, 10, 3, "#6b7048");
        rect(X + 5, Y + 7, 1, 1, "#1a1814");
        rect(X + 10, Y + 7, 1, 1, "#1a1814");
      }
    } else if (ch === "3") {
      // ラグ太郎：灰色の服で立っている。約2.8秒に一度150msだけ右に16pxずれた半透明の残像
      var drawLagBody = function (ox) {
        rect(ox + 3, Y + 14, 10, 2, "rgba(0,0,0,0.32)");
        rect(ox + 4, Y + 11, 3, 4, "#6d7076");
        rect(ox + 9, Y + 11, 3, 4, "#6d7076");
        rect(ox + 3, Y + 6, 10, 6, "#8c8f94");
        rect(ox + 4, Y + 2, 8, 4, "#d0b08a");
        rect(ox + 3, Y, 10, 3, "#787b80");
        rect(ox + 5, Y + 4, 1, 1, "#1a1814");
        rect(ox + 10, Y + 4, 1, 1, "#1a1814");
      };
      drawLagBody(X);
      if ((now % 2800) < 150) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        drawLagBody(X + 16);
        ctx.restore();
      }
    }
  }

  function drawFpsTile(t, x, y, now) {
    var X = x * TILE, Y = y * TILE;
    switch (t) {
      case "W":
        // 右上の壁 (13, 0) は約5.3秒に一度100msだけ紫と黒の4px市松（欠けたテクスチャ）
        if (x === 13 && y === 0 && (now % 5300) < 100) {
          for (var pr = 0; pr < 4; pr++) {
            for (var pc = 0; pc < 4; pc++) {
              rect(X + pc * 4, Y + pr * 4, 4, 4, (pr + pc) % 2 ? "#5c3d6b" : "#17131c");
            }
          }
          break;
        }
        rect(X, Y, TILE, TILE, "#a8865a");
        rect(X, Y, TILE, 2, "#bf9d6c");
        rect(X, Y + 6, TILE, 1, "#8f7049");
        rect(X, Y + 12, TILE, 1, "#8f7049");
        rect(X + 7, Y + 2, 1, 4, "#8f7049");
        rect(X + 3, Y + 7, 1, 5, "#8f7049");
        rect(X + 12, Y + 7, 1, 5, "#8f7049");
        break;
      case "w":
        rect(X, Y + 8, TILE, 8, "#b8966a");
        rect(X, Y + 8, TILE, 2, "#cba97a");
        rect(X, Y + 15, TILE, 2, "rgba(0,0,0,0.24)");
        break;
      case "T":
        // 給水塔（2×2、左上 (15, 1) でまとめて描く。はしごなし）
        if (x === 15 && y === 1) {
          // 影と4本の脚
          rect(X + 4, Y + 28, 24, 3, "rgba(0,0,0,0.26)");
          rect(X + 5, Y + 18, 2, 12, "#5e564a");
          rect(X + 25, Y + 18, 2, 12, "#5e564a");
          rect(X + 10, Y + 20, 2, 10, "#5e564a");
          rect(X + 20, Y + 20, 2, 10, "#5e564a");
          // 丸みを出したタンク
          rect(X + 6, Y + 2, 20, 2, "#93897b");
          rect(X + 4, Y + 4, 24, 2, "#93897b");
          rect(X + 3, Y + 6, 26, 12, "#7d7468");
          rect(X + 4, Y + 18, 24, 2, "#6c6459");
          rect(X + 6, Y + 20, 20, 1, "#5e564a");
          // さびの点
          rect(X + 8, Y + 9, 2, 2, "#8a5a3a");
          rect(X + 21, Y + 13, 3, 2, "#8a5a3a");
          rect(X + 13, Y + 15, 2, 1, "#8a5a3a");
          // 給水塔の神（タンクの上に腹ばい、縁から細い黒い線が少しだけ下へ）
          if (!state.fps.empty && !state.fps.gone.tou) {
            rect(X + 10, Y + 9, 10, 4, "#7b7d78");
            rect(X + 19, Y + 8, 4, 4, "#6b6d68");
            rect(X + 16, Y + 13, 1, 6, "#1e1e1c");
          }
        }
        break;
      case "c":
        rect(X + 1, Y + 1, 14, 14, "#6e532f");
        rect(X + 2, Y + 2, 12, 12, "#8a6a3e");
        // 斜めの板を階段状の rect で「×」に
        for (var ci = 0; ci < 10; ci += 2) {
          rect(X + 3 + ci, Y + 3 + ci, 2, 2, "#6e532f");
          rect(X + 11 - ci, Y + 3 + ci, 2, 2, "#6e532f");
        }
        break;
      case "a":
        // 色あせた赤と白の縞の日よけと空の台
        for (var ax = 0; ax < TILE; ax += 4) {
          rect(X + ax, Y + 1, 2, 10, "#b06a5a");
          rect(X + ax + 2, Y + 1, 2, 10, "#d9cbb0");
        }
        rect(X, Y + 11, TILE, 4, "#8f7556");
        rect(X, Y + 14, TILE, 2, "rgba(0,0,0,0.22)");
        break;
      case "f":
        // 干上がった井戸（2×2、左上 (7, 5) でまとめて描く）
        if (x === 7 && y === 5) {
          rect(X + 6, Y + 3, 20, 26, "#9b927f");
          rect(X + 3, Y + 6, 26, 20, "#9b927f");
          rect(X + 8, Y + 5, 16, 22, "#7a725f");
          rect(X + 5, Y + 8, 22, 16, "#7a725f");
          rect(X + 9, Y + 7, 14, 18, "#2a2620");
          rect(X + 7, Y + 9, 18, 14, "#2a2620");
        }
        break;
      case "r":
        rect(X + 2, Y + 4, 4, 3, "#a8865a");
        rect(X + 9, Y + 3, 3, 3, "#96764d");
        rect(X + 5, Y + 10, 4, 3, "#a8865a");
        rect(X + 11, Y + 9, 3, 3, "#8f7049");
        break;
      case "s":
        rect(X + 4, Y + 4, 8, 8, "#dcc994");
        rect(X + 2, Y + 6, 12, 4, "#dcc994");
        break;
      case "k":
        if (!state.fps.threw && !state.fps.canAt) {
          drawFpsCan(X + 6, Y + 6);
        }
        break;
      case "E":
        var ep = Math.floor(now / 450) % 2;
        rect(X + 2, Y + 4, 12, 8, ep ? "rgba(159,224,208,0.3)" : "rgba(159,224,208,0.16)");
        rect(X + 4, Y + 2, 8, 12, ep ? "rgba(159,224,208,0.3)" : "rgba(159,224,208,0.16)");
        rect(X + 5, Y + 5, 6, 6, ep ? "#9fe0d0" : "#76b2a4");
        rect(X + 7, Y + 7, 2, 2, "#eef8f6");
        break;
    }
  }

  function drawFps(now) {
    var x, y, ch;
    // 1. 砂の地面（固定の濃い点つき）
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        var X = x * TILE, Y = y * TILE;
        rect(X, Y, TILE, TILE, "#c9b37f");
        if ((x * 7 + y * 13) % 5 === 0) rect(X + ((x * 3 + y * 5) % 12) + 2, Y + ((x * 5 + y * 7) % 12) + 2, 2, 1, "#b29c6a");
        if ((x * 11 + y * 3) % 7 === 0) rect(X + ((x * 9 + y * 2) % 12) + 1, Y + ((x * 2 + y * 9) % 12) + 1, 1, 1, "#b29c6a");
      }
    }

    // 2. 壁・オブジェ・NPC
    var labels = [];
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        ch = FPS_MAP[y].charAt(x);
        if (ch === "1" || ch === "3") {
          var nk = FPS_NPC_KEY[ch];
          if (state.fps.empty || state.fps.gone[nk]) {
            if (ch === "1") rect(x * TILE + 4, y * TILE + 10, 8, 3, "#b29c6a");
          } else {
            drawFpsNpc(ch, x, y, now);
            var sp = SPEAKERS[nk];
            var txt = ch === "3" ? (sp.name + FPS_UI.lagTag) : sp.name;
            labels.push({ cx: x * TILE + 8, y: y * TILE - 1, text: txt, color: sp.color });
          }
        } else {
          drawFpsTile(ch, x, y, now);
        }
      }
    }
    if (!state.fps.empty && !state.fps.gone.tou) {
      labels.push({ cx: 16 * TILE, y: 1 * TILE + 8, text: SPEAKERS.tou.name, color: SPEAKERS.tou.color });
    }

    // 3. プレイヤーの分身 hoge
    var mt = state.moving ? Math.min(1, (now - state.moveStart) / STEP_MS) : 1;
    var px = Math.round((state.fromX + (state.tx - state.fromX) * mt) * TILE);
    var py = Math.round((state.fromY + (state.ty - state.fromY) * mt) * TILE);
    var bob = state.moving && mt < 0.5 ? 1 : 0;
    drawFpsAvatarAt(px, py - bob, state.dir);

    // 4. 飛ぶ空き缶・着地した空き缶（井戸のふち 6*16+10, 6*16+12）
    var landX = 6 * TILE + 10, landY = 6 * TILE + 12;
    if (state.fps.canAt > 0 && !state.fps.threw) {
      var cp = Math.min(1, Math.max(0, (now - state.fps.canAt) / 600));
      var sx = px + 8, sy = py + 6;
      var cx = Math.round(sx + (landX - sx) * cp);
      var cy = Math.round(sy + (landY - sy) * cp - Math.sin(Math.PI * cp) * 24);
      drawFpsCan(cx, cy);
    } else if (state.fps.threw) {
      drawFpsCan(landX, landY);
    }

    // 5. 薄い砂色のもや（上の2行は少し濃く）
    rect(0, 0, 320, 2 * TILE, "rgba(255,235,190,0.14)");
    rect(0, 2 * TILE, 320, 240 - 2 * TILE, "rgba(255,235,190,0.08)");

    // 6. 頭上の名前ラベル
    for (var li = 0; li < labels.length; li++) {
      var lb = labels[li];
      drawPlazaLabel(lb.cx, lb.y, lb.text, lb.color);
    }
    drawPlazaLabel(px + 8, py - bob - 1, SPEAKERS.hoge.name, SPEAKERS.hoge.color);

    // 7. 画面の上の表示（左：サーバー名・MAP、右：ROUND と点滅する 0:00 / DRAW）
    rect(0, 0, 320, 14, "rgba(10,10,8,0.6)");
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#e4dcc4";
    ctx.fillText(FPS_UI.hud, 4, 7);
    ctx.textAlign = "right";
    var rightText;
    if (state.fps.roundOver) {
      rightText = FPS_UI.round + "　" + FPS_UI.draw;
    } else {
      rightText = FPS_UI.round + "　" + (Math.floor(now / 500) % 2 === 0 ? FPS_UI.timer : "    ");
    }
    ctx.fillText(rightText, 266, 7);
    ctx.textAlign = "left";
  }

  // ---------- 第5章「父親」の描画（同居の家・仕事画面・玄関・夜空） ----------
  // 正面向きの大きいクロード3（高さ52px、頭は7pxで約1/7.4。第4章と同じ色・服・比率・乾いた髪）
  function drawKuro3Front(x, y, now) {
    var hair = "#1b1a22", hairHi = "#2c2a38";
    var suit = "#e9eef2", suitMid = "#d7dfe7", suitSh = "#c4ccd4";
    var skin = "#e8c9ad", skinSh = "#d4b396";
    var eyeCol = "#f0d77a";

    // 足元の影
    rect(x - 6, y - 1, 12, 2, "rgba(0,0,0,0.22)");

    // 後ろに垂れる長い黒髪（肩甲骨あたりまで）
    rect(x - 6, y - 49, 12, 20, hair);
    rect(x - 5, y - 29, 10, 4, hair);
    rect(x - 4, y - 45, 2, 14, hairHi);

    // ひざ下の素足（はだし）
    rect(x - 4, y - 16, 3, 16, skin);
    rect(x + 1, y - 16, 3, 16, skin);
    rect(x - 4, y - 16, 1, 14, skinSh);
    rect(x + 1, y - 16, 1, 14, skinSh);
    rect(x - 4, y - 2, 3, 2, skin);
    rect(x + 1, y - 2, 3, 2, skin);

    // 白い不透明の半袖ひざ丈ワンピース型スーツ（ウエスト1px細く、すそ1px広がる）
    rect(x - 5, y - 41, 10, 9, suit);
    rect(x - 2, y - 41, 4, 1, suitMid); // 丸く詰まった首元
    rect(x - 4, y - 32, 8, 4, suit);
    rect(x - 5, y - 28, 10, 6, suit);
    rect(x - 6, y - 22, 12, 6, suit);
    rect(x - 5, y - 41, 1, 9, suitSh);
    rect(x - 4, y - 32, 1, 4, suitSh);
    rect(x - 5, y - 28, 1, 6, suitSh);
    rect(x - 6, y - 22, 1, 6, suitSh);
    rect(x - 6, y - 17, 12, 1, suitSh);

    // 半袖と腕
    rect(x - 7, y - 40, 2, 5, suitMid);
    rect(x + 5, y - 40, 2, 5, suitMid);
    rect(x - 7, y - 35, 2, 12, skin);
    rect(x + 5, y - 35, 2, 12, skin);
    rect(x - 7, y - 35, 1, 12, skinSh);

    // 首・顔・長い黒髪（肩の前にも垂れる）
    rect(x - 1, y - 44, 2, 3, skinSh);
    rect(x - 3, y - 50, 6, 6, skin);
    rect(x - 4, y - 52, 8, 3, hair);
    rect(x - 2, y - 49, 2, 1, hair); // 軽い前髪
    rect(x - 5, y - 49, 2, 17, hair);
    rect(x + 3, y - 49, 2, 17, hair);
    rect(x - 4, y - 44, 1, 9, hairHi);

    // まつげ1px＋淡い金色の目2つ（無表情）
    rect(x - 2, y - 48, 1, 1, hair);
    rect(x + 1, y - 48, 1, 1, hair);
    rect(x - 2, y - 47, 1, 1, eyeCol);
    rect(x + 1, y - 47, 1, 1, eyeCol);
  }

  // 仕事の画面（暗い部屋にモニター6枚：モザイク・CENSORED・ハート、1枚だけ右肩上がりグラフ）
  function drawOffice(now) {
    rect(0, 0, 320, 240, "#121319");
    rect(0, 146, 320, 94, "#231f1c"); // 机の天板
    rect(0, 146, 320, 2, "#352f29");

    var heartsTarget = state.scene.hearts || 0;
    var litHearts = heartsTarget;
    if (heartsTarget > 0 && state.officeHeartsStart) {
      litHearts = Math.min(heartsTarget, 1 + Math.floor((now - state.officeHeartsStart) / 240));
    }

    var pal = ["#ff3d7f", "#e6b422", "#3dc8ff", "#b07dff", "#5fd8f0", "#ff9ec2"];
    var idx = 0;
    for (var row = 0; row < 2; row++) {
      for (var col = 0; col < 3; col++) {
        var mx = 30 + col * 88;
        var my = 20 + row * 60;
        var mw = 80, mh = 52;
        // 枠とスタンド
        rect(mx - 2, my - 2, mw + 4, mh + 4, "#252830");
        rect(mx, my, mw, mh, "#090b10");
        if (row === 1) {
          rect(mx + 34, my + mh + 2, 12, 8, "#1c1f26");
          rect(mx + 26, my + mh + 9, 28, 3, "#2a2e38");
        }

        if (idx === 5) {
          // 1枚だけ緑の右肩上がりのグラフ
          rect(mx + 4, my + 4, mw - 8, mh - 8, "#07140d");
          for (var gy = my + 12; gy < my + mh - 6; gy += 8) rect(mx + 4, gy, mw - 8, 1, "#102b1c");
          for (var gx = mx + 12; gx < mx + mw - 6; gx += 12) rect(gx, my + 4, 1, mh - 8, "#102b1c");
          var pts = [38, 35, 36, 31, 28, 25, 21, 18, 13, 9];
          for (var p = 0; p < pts.length; p++) {
            rect(mx + 8 + p * 6, my + pts[p], 5, 2, "#3dff7a");
            rect(mx + 11 + p * 6, my + pts[p] - 2, 3, 2, "#3dff7a");
          }
          if (idx < litHearts) drawNeonHeart(mx + 10, my + 8, now + idx * 140);
        } else {
          // モザイク四角の集まり＋白地に黒の CENSORED＋ネオンのハート
          var shift = Math.floor(now / 700 + idx) % pal.length;
          for (var r = 0; r < 6; r++) {
            for (var c = 0; c < 10; c++) {
              rect(mx + 5 + c * 7, my + 5 + r * 7, 7, 7, pal[(idx * 5 + r * 3 + c * 7 + shift) % pal.length]);
            }
          }
          rect(mx + 14, my + 19, 52, 12, "#ffffff");
          ctx.font = "bold 8px 'BIZ UDGothic', monospace";
          ctx.fillStyle = "#000000";
          ctx.textBaseline = "middle";
          ctx.textAlign = "center";
          ctx.fillText(CH3_UI.censored, mx + mw / 2, my + 25);
          ctx.textAlign = "left";
          if (idx < litHearts) drawNeonHeart(mx + mw - 14, my + 6, now + idx * 170);
        }
        idx++;
      }
    }

    // 手前のコーヒーのマグ
    rect(248, 136, 16, 18, "#c7bfb2");
    rect(248, 136, 16, 3, "#e0d9cc");
    rect(250, 137, 12, 2, "#3d281c");
    rect(264, 140, 4, 9, "#c7bfb2");
    rect(264, 142, 2, 5, "#231f1c");
    var st = Math.floor(now / 500) % 2;
    rect(253 + st, 129, 1, 4, "rgba(220,220,220,0.3)");
    rect(258 - st, 127, 1, 5, "rgba(220,220,220,0.22)");
  }

  // 玄関の絵（暗い廊下から朝の白い光とクロード3を見る。青空は入れない）
  function drawDoor(now) {
    // 廊下の暗い壁と床
    rect(0, 0, 320, 152, "#24201c");
    rect(0, 0, 320, 18, "#1a1714");
    rect(0, 152, 320, 88, "#332c25");
    rect(0, 152, 320, 2, "#1c1814");
    for (var fx = 24; fx < 320; fx += 44) rect(fx, 154, 1, 86, "#2a241e");

    // 玄関の枠（外は朝の白っぽい光。青空は描かない）
    var dx = 104, dy = 22, dw = 112, dh = 132;
    rect(dx - 6, dy - 6, dw + 12, dh + 6, "#3a3128");
    rect(dx, dy, dw, 34, "#ffffff");
    rect(dx, dy + 34, dw, 36, "#fbf7e8");
    rect(dx, dy + 70, dw, 38, "#f5efda");
    rect(dx, dy + 108, dw, 24, "#b8b3a8"); // 玄関外の段差
    rect(dx, dy + 108, dw, 2, "#d4cfc2");

    // 床に差す朝の光
    rect(dx - 8, 154, dw + 16, 26, "rgba(255,248,225,0.16)");
    rect(dx - 16, 180, dw + 32, 30, "rgba(255,248,225,0.08)");

    // 戸口に立つクロード3（正面）
    drawKuro3Front(160, 148, now);

    // 扉（右側から閉まってくる。0: 全開 / 1: クロード3の半分ほど隠れる位置まで）
    var closeTarget = state.scene.doorClose || 0;
    var p = 0;
    if (closeTarget > 0) {
      p = state.doorCloseStart ? Math.min(1, (now - state.doorCloseStart) / 600) : 1;
    }
    var doorW = Math.round(14 + p * 40); // 最大54px（枠の右端216から162まで＝クロード3の約半分を隠す）
    var doorX = dx + dw - doorW;
    rect(doorX, dy, doorW, dh, "#5e3e27");
    rect(doorX, dy, 2, dh, "#7a5337");
    rect(doorX + 6, dy + 12, Math.max(0, doorW - 12), 46, "#513521");
    rect(doorX + 6, dy + 68, Math.max(0, doorW - 12), 50, "#513521");
    // ドアノブ
    if (doorW >= 18) {
      rect(doorX + 6, dy + 62, 5, 3, "#d4c28e");
    }
    // クロード3が扉を押さえる小さな肌色の手
    if (state.scene.doorHand) {
      rect(doorX - 1, dy + 74, 4, 3, "#e8c9ad");
      rect(doorX, dy + 77, 3, 1, "#d4b396");
    }
  }

  function drawHouseTile(t, x, y, now) {
    var X = x * TILE, Y = y * TILE;
    switch (t) {
      case "#":
        if ((y === 0 && x < 12) || (y === 6 && x < 11)) {
          // 正面の壁。白い壁紙と、下の巾木
          rect(X, Y, TILE, TILE, "#ebe5d9");
          rect(X, Y, TILE, 3, "#cfc7b8"); rect(X, Y + 3, TILE, 1, "#b9b0a0");
          rect(X, Y + 13, TILE, 2, "#c6b79f"); rect(X, Y + 15, TILE, 1, "#8f8069");
        } else {
          rect(X, Y, TILE, TILE, "#d3cbbc");
          if (x === 0) { rect(X + 14, Y, 2, TILE, "#b9b0a0"); }
          else if (x === 11) { rect(X, Y, 1, TILE, "#b9b0a0"); rect(X + 15, Y, 1, TILE, "#a79d8c"); }
          if (y === ROWS - 1) rect(X, Y, TILE, 1, "#b9b0a0");
        }
        break;
      case "n":
        drawHouseTile("#", x, y, now);
        var nwCol = state.houseTime === "night" ? "#1b243d" : (state.houseTime === "morning" ? "#f7efc9" : "#cde3f0");
        rect(X, Y + 1, TILE, 12, "#8f7a62");
        rect(X + 1, Y + 2, 14, 9, nwCol);
        if (state.houseTime !== "night") { rect(X + 3, Y + 7, 3, 1, "#ffffff"); rect(X + 4, Y + 6, 3, 1, "#ffffff"); }
        rect(X + 7, Y + 2, 1, 9, "#a38d72");
        rect(X, Y + 12, TILE, 1, "#6f5d49");
        // 端に寄せた薄いカーテン
        if (HOUSE_MAP[y].charAt(x - 1) !== "n") { rect(X, Y + 1, 4, 11, "#f3efe4"); rect(X + 1, Y + 2, 1, 10, "#d5cebd"); }
        if (HOUSE_MAP[y].charAt(x + 1) !== "n") { rect(X + 12, Y + 1, 4, 11, "#f3efe4"); rect(X + 14, Y + 2, 1, 10, "#d5cebd"); }
        break;
      case "K":
        rect(X + 1, Y + 14, 15, 2, "rgba(60,35,15,.3)");
        rect(X + 1, Y - 9, 14, 24, "#eef1f3");
        rect(X + 1, Y - 9, 14, 2, "#ffffff");
        rect(X + 14, Y - 7, 1, 22, "#c0c7cd");
        rect(X + 1, Y, 14, 1, "#a9b2ba");
        rect(X + 3, Y - 5, 1, 4, "#8a939c");
        rect(X + 3, Y + 3, 1, 6, "#8a939c");
        rect(X + 8, Y - 5, 4, 3, "#f0d98a"); rect(X + 9, Y - 4, 2, 1, "#a58f4a");
        rect(X + 2, Y + 14, 12, 1, "#7d858c");
        break;
      case "k":
        // 流し（左）とコンロ（右）。天板の下に扉
        rect(X, Y + 14, TILE, 2, "rgba(60,35,15,.3)");
        rect(X, Y, TILE, 8, "#cfd4d7"); rect(X, Y, TILE, 1, "#eef1f2");
        rect(X, Y + 8, TILE, 7, "#e4ded1"); rect(X, Y + 8, TILE, 1, "#9a948a");
        rect(X + 7, Y + 9, 1, 6, "#b9b2a4"); rect(X + 5, Y + 10, 1, 2, "#8a8478"); rect(X + 9, Y + 10, 1, 2, "#8a8478");
        if (x === 2) {
          rect(X + 3, Y + 2, 10, 5, "#8d969c"); rect(X + 4, Y + 3, 8, 4, "#a9b2b8");
          rect(X + 7, Y - 3, 2, 5, "#dfe5e9"); rect(X + 7, Y - 3, 4, 1, "#dfe5e9"); rect(X + 10, Y - 2, 1, 2, "#dfe5e9");
          rect(X + 5, Y + 4, 4, 2, "#f6f7f8");
        } else {
          rect(X + 1, Y + 1, 14, 6, "#3d424a");
          rect(X + 2, Y + 2, 5, 4, "#23262c"); rect(X + 9, Y + 2, 5, 4, "#23262c");
          rect(X + 4, Y + 3, 1, 2, "#6b727b"); rect(X + 11, Y + 3, 1, 2, "#6b727b");
          rect(X + 2, Y - 2, 6, 5, "#7e5f56"); rect(X + 2, Y - 2, 6, 1, "#a07a6e"); rect(X + 8, Y - 1, 3, 1, "#4a3b36"); // 小鍋
        }
        break;
      case "c":
        // 背の高い棚。どの段も、まだ空きが多い
        rect(X, Y + 14, TILE, 2, "rgba(60,35,15,.3)");
        rect(X, Y - 7, TILE, 22, "#5d4029");
        rect(X, Y - 7, TILE, 2, "#a57c52");
        rect(X, Y - 1, TILE, 1, "#946c46"); rect(X, Y + 4, TILE, 1, "#946c46");
        rect(X, Y + 9, TILE, 1, "#946c46"); rect(X, Y + 14, TILE, 1, "#946c46");
        if (HOUSE_MAP[y].charAt(x - 1) !== "c") rect(X, Y - 7, 1, 22, "#a57c52");
        if (HOUSE_MAP[y].charAt(x + 1) !== "c") rect(X + 15, Y - 7, 1, 22, "#7d5a3b");
        if (x === 7) {
          rect(X + 2, Y + 1, 2, 3, "#b55248");
          rect(X + 5, Y + 1, 2, 3, "#4d7a9c");
          rect(X + 9, Y + 6, 2, 3, "#6c8c58");
          rect(X + 12, Y + 6, 2, 3, "#c49c4b");
        } else if (x === 8) {
          // 中段に無地の古いCDケースが1枚だけ（文字や絵は描かない）
          rect(X + 5, Y + 5, 6, 4, "#a6acb4");
          rect(X + 6, Y + 6, 4, 2, "#22252c");
          if (state.cdGlintAt && now - state.cdGlintAt < 650) {
            var gp = now - state.cdGlintAt;
            if (gp < 420) rect(X + 9, Y + 5, 1, 1, "#ffffff");
            if (gp >= 100 && gp < 280) {
              rect(X + 8, Y + 5, 3, 1, "#ffffff");
              rect(X + 9, Y + 4, 1, 3, "#ffffff");
            }
          }
        } else {
          rect(X + 3, Y + 1, 2, 3, "#8f6f99");
          rect(X + 6, Y + 1, 2, 3, "#d4b672");
          rect(X + 4, Y + 10, 3, 4, "#4b6982");
        }
        break;
      case "t":
        if (x === 3 && y === 3) {
          // 上下の椅子2脚（飾り。当たり判定は食卓のみ）
          rect(X + 10, Y - 9, 12, 11, "#7d5837"); rect(X + 10, Y - 9, 12, 2, "#a67a4f"); rect(X + 12, Y - 5, 8, 1, "#5e4027");
          rect(X + 10, Y + 31, 12, 5, "#a67a4f"); rect(X + 10, Y + 36, 12, 1, "#5e4027");
          rect(X + 10, Y + 37, 2, 4, "#7d5837"); rect(X + 20, Y + 37, 2, 4, "#7d5837");
          // 食卓 2x2
          rect(X + 2, Y + 30, 30, 3, "rgba(60,35,15,.3)");
          rect(X + 1, Y + 1, 30, 26, "#b98a59");
          rect(X + 1, Y + 1, 30, 1, "#d3a674");
          rect(X + 3, Y + 8, 12, 1, "#a97b4c"); rect(X + 14, Y + 15, 14, 1, "#a97b4c"); rect(X + 5, Y + 22, 16, 1, "#a97b4c");
          rect(X + 1, Y + 27, 30, 3, "#7f5834");
          rect(X + 2, Y + 30, 3, 2, "#6a4728"); rect(X + 27, Y + 30, 3, 2, "#6a4728");
          rect(X + 5, Y + 4, 6, 4, "#f1eee4"); rect(X + 6, Y + 5, 4, 1, "#b0aa9c"); // 請求書
          rect(X + 13, Y + 12, 2, 2, "#d8b24a"); // 王冠
          // 灰色の皿（1〜2枚）
          if (state.plates >= 1) {
            rect(X + 18, Y + 7, 8, 6, "#e8ebee");
            rect(X + 19, Y + 8, 6, 4, "#8d9096");
            rect(X + 20, Y + 9, 4, 2, "#a3a6ac");
          }
          if (state.plates >= 2) {
            rect(X + 7, Y + 18, 8, 6, "#e8ebee");
            rect(X + 8, Y + 19, 6, 4, "#8d9096");
            rect(X + 9, Y + 20, 4, 2, "#a3a6ac");
          }
        }
        break;
      case "L":
        if (x === 1) {
          // 洗濯かご
          rect(X + 2, Y + 13, 13, 2, "rgba(60,35,15,.3)");
          rect(X + 3, Y + 1, 10, 6, "#f4f5f6"); rect(X + 7, Y + 2, 6, 4, "#9ea3aa"); rect(X + 4, Y + 3, 3, 2, "#6f8fb0");
          rect(X + 1, Y + 5, 14, 9, "#c79f6c"); rect(X + 1, Y + 5, 14, 1, "#e0bd8b");
          for (var bw = 0; bw < 4; bw++) { rect(X + 2 + bw * 3 + (bw % 2), Y + 7, 2, 2, "#8c6b42"); rect(X + 3 + bw * 3, Y + 10, 2, 2, "#8c6b42"); }
        } else {
          // 畳む台
          rect(X + 1, Y + 13, 14, 2, "rgba(60,35,15,.3)");
          rect(X + 1, Y + 3, 14, 9, "#c39a69"); rect(X + 1, Y + 3, 14, 1, "#dcb788");
          rect(X + 1, Y + 11, 14, 1, "#8a6540"); rect(X + 2, Y + 12, 2, 2, "#8a6540"); rect(X + 12, Y + 12, 2, 2, "#8a6540");
          if (state.foldCount >= 2 || state.plates > 0) {
            rect(X + 4, Y + 6, 7, 5, "#e6e9ec");
            rect(X + 5, Y + 7, 5, 3, "#cfd5dc");
          } else {
            rect(X + 3, Y + 6, 9, 5, "#e6e9ec");
            rect(X + 9, Y + 8, 4, 2, "#cfd5dc");
          }
        }
        break;
      case "S":
        rect(X, Y + 13, TILE, 3, "rgba(60,35,15,.3)");
        rect(X, Y - 4, TILE, 9, "#5d8068"); rect(X, Y - 4, TILE, 1, "#7da087");
        rect(X, Y + 5, TILE, 5, "#6f957b"); rect(X, Y + 5, TILE, 1, "#8bae95");
        rect(X, Y + 10, TILE, 3, "#476350"); rect(X, Y + 13, TILE, 1, "#33483a");
        if (x !== 4) rect(X + 15, Y - 3, 1, 13, "#4d6c57");
        if (x === 2) { rect(X - 1, Y, 4, 14, "#547560"); rect(X - 1, Y, 4, 2, "#7da087"); }
        if (x === 4) { rect(X + 13, Y, 4, 14, "#547560"); rect(X + 13, Y, 4, 2, "#7da087"); rect(X + 5, Y - 1, 7, 7, "#e2c46f"); rect(X + 5, Y - 1, 7, 1, "#f0d995"); }
        break;
      case "M":
        rect(X, Y + 14, TILE, 2, "rgba(60,35,15,.3)");
        rect(X, Y + 3, TILE, 7, "#a57c55"); rect(X, Y + 3, TILE, 1, "#c79c70");
        rect(X, Y + 10, TILE, 5, "#74532f"); rect(X + 2, Y + 11, 12, 3, "#87633c"); rect(X + 7, Y + 12, 2, 1, "#d4c28e");
        rect(X + 6, Y + 6, 4, 1, "#1a1d23");
        if (x === 1) rect(X + 3, Y + 7, 11, 2, "#d9dcdf"); else { rect(X + 2, Y + 7, 3, 2, "#c9ccd0"); rect(X + 10, Y + 6, 4, 3, "#c8574a"); }
        // モニター（モザイク＋点滅ハート＋右に緑のグラフ）
        rect(X + 2, Y - 2, 12, 8, "#242830");
        rect(X + 3, Y - 1, 10, 6, "#10141c");
        if (x === 1) {
          rect(X + 4, Y, 3, 2, "#ff3d7f");
          rect(X + 7, Y, 3, 2, "#3dc8ff");
          rect(X + 4, Y + 2, 3, 2, "#e6b422");
          rect(X + 7, Y + 2, 3, 2, "#b07dff");
          if (Math.floor(now / 420) % 2) rect(X + 10, Y, 2, 2, "#ff3d7f");
        } else {
          rect(X + 4, Y, 4, 4, "#e6b422");
          rect(X + 4, Y + 1, 4, 1, "#fff");
          rect(X + 9, Y + 3, 1, 1, "#3dff7a");
          rect(X + 10, Y + 2, 1, 1, "#3dff7a");
          rect(X + 11, Y + 1, 1, 1, "#3dff7a");
          if (Math.floor((now + 210) / 420) % 2) rect(X + 10, Y, 2, 2, "#ff3d7f");
        }
        break;
      case "x":
        rect(X + 1, Y + 13, 15, 2, "rgba(60,35,15,.3)");
        rect(X + 1, Y + 1, 14, 5, "#cda274"); rect(X + 1, Y + 1, 14, 1, "#e2bd92");
        rect(X + 1, Y + 6, 14, 8, "#a88154"); rect(X + 1, Y + 6, 14, 1, "#7f5d39");
        rect(X + 6, Y + 1, 4, 13, "#e3cfa6"); rect(X + 7, Y + 1, 1, 13, "#c9b384");
        rect(X + 11, Y + 9, 3, 1, "#6d4f30"); rect(X + 11, Y + 11, 2, 1, "#6d4f30");
        break;
      case "G":
        // 玄関。手前にマットと、たたき
        rect(X, Y - 7, TILE, 6, "#8d9a8a"); rect(X, Y - 6, TILE, 1, "#a9b5a5"); rect(X, Y - 2, TILE, 1, "#6d7a6b");
        rect(X, Y, TILE, 2, "#b9b0a0");
        rect(X, Y + 2, TILE, 14, "#6f4b30");
        rect(X, Y + 2, TILE, 1, "#94694a");
        rect(X + 3, Y + 5, 10, 3, "#5a3b25"); rect(X + 3, Y + 10, 10, 4, "#5a3b25");
        rect(x === 5 ? X : X + 14, Y + 2, 2, 14, "#8a6143");
        if (x === 5) rect(X + 13, Y + 7, 2, 2, "#d4c28e");
        if (x === 6) rect(X + 1, Y + 7, 2, 2, "#d4c28e");
        break;
      case "d":
        rect(X + 6, Y, 4, TILE, "rgba(180,215,230,0.38)");
        rect(X + 7, Y, 2, TILE, "rgba(235,248,255,0.45)");
        rect(X + 5, Y, 1, TILE, "#8c7d6b");
        rect(X + 10, Y, 1, TILE, "#8c7d6b");
        break;
      case "p":
        rect(X + 3, Y + 13, 11, 2, "rgba(20,45,15,.35)");
        rect(X + 4, Y + 8, 8, 6, "#b86a48"); rect(X + 11, Y + 8, 1, 6, "#8f4e34");
        rect(X + 3, Y + 6, 10, 2, "#d38a66"); rect(X + 4, Y + 7, 8, 1, "#4f3524");
        rect(X + 7, Y + 1, 1, 6, "#4d8a38");
        rect(X + 4, Y + 2, 3, 2, "#7ec45e"); rect(X + 8, Y + 1, 4, 2, "#8fd46d"); rect(X + 5, Y + 4, 2, 1, "#5fa648");
        rect(X + 7, Y - 1, 2, 2, "#b6e08c");
        break;
      case "f":
        rect(X, Y + 6, TILE, 3, "#c4bfb2");
        for (var fx = 1; fx < TILE; fx += 4) {
          rect(X + fx, Y + 2, 3, 12, "#dad5c8");
          rect(X + fx, Y + 13, 3, 1, "#aba598");
        }
        break;
    }
  }

  // 窓から床に落ちる、ななめの日だまり
  function sunPatch(x, y, w, h, slant, a) {
    ctx.fillStyle = "rgba(255,244,200," + a + ")";
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w + slant, y + h); ctx.lineTo(x + slant, y + h);
    ctx.fill();
  }

  function drawHouse(now) {
    var x, y;
    // 1. 床（家の中は暖かい木の板、右は庭の芝生）
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        var X = x * TILE, Y = y * TILE;
        var isYard = x >= 12 || HOUSE_MAP[y].charAt(x) === "f";
        var hh = (x * 73 + y * 151 + x * y * 31) % 13;
        if (!isYard) {
          // 長い板を段ちがいに張った床
          for (var pl = 0; pl < 2; pl++) {
            rect(X, Y + pl * 8, TILE, 8, (Math.floor((x + (y * 2 + pl) * 2) / 4) + pl) % 2 ? "#cfab7d" : "#c8a375");
            rect(X, Y + pl * 8 + 7, TILE, 1, "#b48f63");
            if ((x + (y * 2 + pl) * 2) % 4 === 0) rect(X, Y + pl * 8, 1, 7, "#b48f63");
          }
          if (hh < 3) rect(X + 3 + hh * 3, Y + 3 + hh, 5, 1, "#bc976a");
        } else {
          rect(X, Y, TILE, TILE, "#5d8f49");
          if (hh < 5) { rect(X + hh * 2 + 1, Y + 4, 1, 3, "#74aa5b"); rect(X + hh * 2 + 3, Y + 5, 1, 2, "#74aa5b"); }
          if (hh === 6 || hh === 9) { rect(X + 7, Y + 9, 6, 3, "#548342"); rect(X + 9, Y + 8, 5, 3, "#548342"); }
          if (hh === 11) { rect(X + 9, Y + 6, 2, 2, "#f3f1df"); rect(X + 9, Y + 6, 1, 1, "#e6c95a"); }
        }
      }
    }

    // 居間の敷物と、庭へ出る踏み石、掃き出し口のところだけ残した壁の影
    rect(76, 162, 74, 36, "#a9b9a6"); rect(78, 164, 70, 32, "#c3cfbd"); rect(82, 168, 62, 1, "#a9b9a6"); rect(82, 191, 62, 1, "#a9b9a6");
    rect(16, 16, 160, 2, "rgba(60,35,15,.18)"); rect(16, 112, 160, 2, "rgba(60,35,15,.18)");
    rect(196, 68, 12, 9, "#a9a99c"); rect(197, 68, 10, 2, "#c3c3b6"); rect(217, 72, 13, 9, "#a9a99c"); rect(218, 72, 11, 2, "#c3c3b6");

    // 2. 家具・壁・庭の物
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        drawHouseTile(HOUSE_MAP[y].charAt(x), x, y, now);
      }
    }

    // 3. 人物（y 座標の小さい順に描く）
    var mt = state.moving ? Math.min(1, (now - state.moveStart) / STEP_MS) : 1;
    var ex = Math.round((state.fromX + (state.tx - state.fromX) * mt) * TILE);
    var ey = Math.round((state.fromY + (state.ty - state.fromY) * mt) * TILE);
    var ebob = state.moving && mt < 0.5 ? 1 : 0;

    var chars = [{ kind: "elliot", x: ex, y: ey, bob: ebob, dir: state.dir, step: walkStep(state.moving, mt, state.tx, state.ty) }];
    if (state.kuro3 && state.kuro3.visible) {
      var kx = state.kuro3.x * TILE;
      var ky = state.kuro3.y * TILE;
      var kbob = 0, kstep = 0;
      if (state.kuro3.moving) {
        var kt = Math.min(1, (now - state.kuro3.moveStart) / (STEP_MS * 2));
        kx = Math.round((state.kuro3.fromX + (state.kuro3.x - state.kuro3.fromX) * kt) * TILE);
        ky = Math.round((state.kuro3.fromY + (state.kuro3.y - state.kuro3.fromY) * kt) * TILE);
        kbob = kt < 0.5 ? 1 : 0;
        kstep = walkStep(true, kt, state.kuro3.x, state.kuro3.y);
      }
      var kSit = state.kuro3.sit ? 2 : 0;
      var kWind = state.houseTime === "night" && state.kuro3.x >= 12 && (Math.floor(now / 320) % 2);
      chars.push({ kind: "kuro3", x: kx, y: ky + kSit, bob: kbob, dir: state.kuro3.dir, wind: kWind, step: kstep });
    }
    chars.sort(function (a, b) { return a.y - b.y; });
    for (var ci = 0; ci < chars.length; ci++) {
      var c = chars[ci];
      if (c.kind === "elliot") drawPlayerAt(c.x, c.y - c.bob, c.dir, c.step);
      else drawKuro3At(c.x, c.y - c.bob, c.dir, c.wind, c.step);
    }

    // 4. 時間帯のライティング
    if (state.houseTime === "morning") {
      sunPatch(34, 34, 28, 34, 12, 0.24);
      sunPatch(134, 62, 42, 20, -8, 0.22);
    } else if (state.houseTime === "night") {
      rect(0, 0, 320, 240, "rgba(10,14,40,0.55)");
      rect(12 * TILE, 0, 8 * TILE, 240, "rgba(6,9,28,0.22)");
      // 台所の天井の明かり（暖色の丸い光）
      var kg = ctx.createRadialGradient(84, 52, 6, 84, 52, 84);
      kg.addColorStop(0, "rgba(255,232,175,0.34)");
      kg.addColorStop(0.6, "rgba(255,222,155,0.14)");
      kg.addColorStop(1, "rgba(255,222,155,0)");
      ctx.fillStyle = kg;
      ctx.fillRect(0, 0, 12 * TILE, 7 * TILE);
      // ガラス戸から芝生に少し伸びる光
      rect(12 * TILE, 4 * TILE, 2 * TILE + 6, TILE, "rgba(255,232,175,0.12)");
    }

    if (state.houseTime !== "morning" && state.houseTime !== "night") {
      sunPatch(34, 34, 28, 26, 5, 0.16);
      sunPatch(146, 62, 30, 18, -4, 0.14);
    }

    // 5. 行き先の小さな白い点滅ヒント（歩いている間だけ）
    if (state.mode === "walk" && (Math.floor(now / 520) % 2)) {
      if (state.ch5 === "walkA") {
        rect(6 * TILE - 1, 14 * TILE + 5, 2, 2, "#ffffff");
      } else if (state.ch5 === "walkB") {
        rect(1 * TILE + 7, 1 * TILE + 4, 2, 2, "#ffffff");
      } else if (state.ch5 === "walkC") {
        if (state.plates >= 1) rect(3 * TILE + 15, 3 * TILE + 14, 2, 2, "#ffffff");
        else rect(1 * TILE + 7, 7 * TILE + 4, 2, 2, "#ffffff");
      } else if (state.ch5 === "walkD" && state.kuro3 && state.kuro3.visible) {
        rect(state.kuro3.x * TILE + 7, state.kuro3.y * TILE - 10, 2, 2, "#ffffff");
      }
    }

    // 6. 操作②「見る」の小さな三角点滅（エリオットの頭の横）
    if (state.mode === "ch5_look" && dialogEl.classList.contains("hidden") && (Math.floor(now / 420) % 2)) {
      var lx = ex + 8, ly = ey;
      if (state.ch5Look === 0) {
        // ▲（上）
        var uy = ly - 12;
        rect(lx, uy, 1, 2, "#f5f0dc");
        rect(lx - 1, uy + 2, 3, 2, "#f5f0dc");
        rect(lx - 3, uy + 4, 7, 2, "#f5f0dc");
      } else if (state.ch5Look === 1) {
        // ▶（右）
        var rx = ex + 19, ry = ly + 6;
        rect(rx, ry - 3, 2, 7, "#f5f0dc");
        rect(rx + 2, ry - 2, 2, 5, "#f5f0dc");
        rect(rx + 4, ry - 1, 2, 3, "#f5f0dc");
        rect(rx + 6, ry, 1, 1, "#f5f0dc");
      } else if (state.ch5Look === 2) {
        // ▼（下）
        var dy2 = ly + 17;
        rect(lx - 3, dy2, 7, 2, "#f5f0dc");
        rect(lx - 1, dy2 + 2, 3, 2, "#f5f0dc");
        rect(lx, dy2 + 4, 1, 2, "#f5f0dc");
      }
    }
  }

  // 夜空（星・細い三日月・下に二人の後ろ姿。青空は描かない）
  function drawNightSky(now) {
    rect(0, 0, 320, 56, "#0b1030");
    rect(0, 56, 320, 56, "#101840");
    rect(0, 112, 320, 60, "#16214b");
    rect(0, 172, 320, 68, "#1d2a55");

    // 1pxの星を約100個（固定の乱数配置。うち10個ほどがゆっくりまたたく）
    for (var i = 0; i < 104; i++) {
      var sx = (i * 73 + 19) % 316 + 2;
      var sy = (i * 41 + 11) % 210 + 4;
      var col = (i % 4 === 0) ? "#e8eefc" : (i % 3 === 0 ? "#b8c7eb" : "#899bc4");
      if (i % 10 === 0) {
        var tw = Math.sin(now / (700 + (i % 5) * 180) + i);
        if (tw > 0.35) col = "#ffffff";
        else if (tw < -0.35) col = "#46557d";
      }
      rect(sx, sy, 1, 1, col);
    }

    // 右上に細い三日月
    var mx = 266, my = 28;
    rect(mx + 4, my, 4, 1, "#f5ecc8");
    rect(mx + 2, my + 1, 4, 2, "#f5ecc8");
    rect(mx + 1, my + 3, 3, 3, "#f5ecc8");
    rect(mx, my + 6, 3, 6, "#f5ecc8");
    rect(mx + 1, my + 12, 3, 3, "#f5ecc8");
    rect(mx + 2, my + 15, 4, 2, "#f5ecc8");
    rect(mx + 4, my + 17, 4, 1, "#f5ecc8");

    // 画面下端：少し左後ろに後ろ姿のエリオット（短い黒髪と灰色のTシャツの肩）
    var ex = 122;
    rect(ex - 15, 228, 30, 12, "#2f333d");
    rect(ex - 12, 224, 24, 5, "#3c414d");
    rect(ex - 7, 210, 14, 14, "#15161e");
    rect(ex - 6, 208, 12, 3, "#15161e");
    rect(ex - 2, 210, 2, 1, "#4d5260"); // 白髪

    // 画面下端：後ろ姿のクロード3（長い黒髪と白いスーツの肩）
    var kx = 176;
    var hs = Math.round(Math.sin(now / 720));
    rect(kx - 15, 226, 30, 14, "#4b556b");
    rect(kx - 11, 222, 22, 6, "#5d6880");
    rect(kx - 8, 204, 16, 16, "#10121c");
    rect(kx - 10, 210, 20, 22, "#10121c");
    rect(kx - 11 + hs, 224, 22, 16, "#10121c");
    rect(kx - 5, 202, 10, 3, "#10121c");
    rect(kx - 4, 207, 3, 11, "#1e2236");
  }

  // ---------- 第5章「父親」（同居の家） ----------
  function resetCh5State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    SOUND.typeBlips = true;
    if (SOUND.ambience) SOUND.ambience(1);
    SOUND.tension(0);
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = null;
    state.ch6 = null;
    state.ch6Lock = false;
    state.ch7 = null;
    state.ch7Busy = false;
    state.ch8 = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "morning";
    state.tx = 2; state.ty = 10;
    state.fromX = 2; state.fromY = 10;
    state.dir = "down"; state.moving = false;
    state.kuro3 = {
      x: 6, y: 13, fromX: 6, fromY: 13, dir: "up",
      visible: false, sit: false, moving: false, moveStart: 0, path: null, onDone: null
    };
    state.plates = 0;
    state.askCount = 0;
    state.foldCount = 0;
    state.ch5Named = false;
    state.ch5Kuro3MovedIn = false;
    state.ch5Cooked = false;
    state.ch5Look = 0;
    state.ch5NightStart = 0;
    state.ch5NightSwitched = false;
    state.ch5EndStart = 0;
    state.ch5EndPhase = 0;
    state.officeHeartsStart = 0;
    state.doorCloseStart = 0;
    state.cdGlintAt = 0;
  }

  function syncCh5Audio(step) {
    var now = performance.now();
    if (step.audio === "house_night") {
      prologueAudio = null;
      SOUND.stopTheme(0.8);
      SOUND.tension(0);
      SOUND.scene("house_night");
    } else if (step.audio === "office_hearts") {
      state.officeHeartsStart = now;
    } else if (step.audio === "morning_chime") {
      SOUND.scene("house");
      SOUND.sfx("chime");
    } else if (step.audio === "door") {
      SOUND.sfx("door");
    } else if (step.audio === "thump") {
      SOUND.sfx("thump", 0.2);
    } else if (step.audio === "silent") {
      SOUND.stopTheme(0.8);
      SOUND.scene("silent", 0.6);
    } else if (step.audio === "can") {
      SOUND.sfx("can");
    } else if (step.audio === "amb_low") {
      if (SOUND.ambience) SOUND.ambience(0.4);
    } else if (step.audio === "house") {
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("house");
    } else if (step.audio === "plate") {
      SOUND.sfx("plate");
    } else if (step.audio === "garden_night") {
      SOUND.scene("garden_night");
    } else if (step.audio === "musicbox") {
      if (!SOUND.theme("musicbox") && !SOUND.isReady()) pendingMusicbox = true;
    }
    if (step.doorClose === 1 && !state.doorCloseStart) {
      state.doorCloseStart = now;
    }
    if (step.kuro3WalkIn) {
      state.kuro3.x = 6; state.kuro3.y = 13;
      state.kuro3.fromX = 6; state.kuro3.fromY = 13;
      state.kuro3.dir = "up"; state.kuro3.visible = true; state.kuro3.sit = false;
      walkKuro3([
        { x: 6, y: 12, dir: "up" },
        { x: 6, y: 11, dir: "up" },
        { x: 6, y: 10, dir: "up" },
        { x: 6, y: 9, dir: "up" }
      ], function () {
        state.kuro3.dir = "left";
      }, true);
    }
  }

  function walkKuro3(path, onDone, keepMode) {
    if (!path || !path.length) {
      if (onDone) onDone();
      return;
    }
    if (!keepMode) {
      closeDialog();
      state.mode = "ch5_auto";
    }
    state.kuro3.path = path.slice();
    state.kuro3.onDone = onDone || null;
    startNextKuro3Step(performance.now());
  }

  function startNextKuro3Step(now) {
    var k = state.kuro3;
    if (!k.path || !k.path.length) {
      k.moving = false;
      var cb = k.onDone;
      k.onDone = null;
      if (cb) cb();
      return;
    }
    var next = k.path.shift();
    k.fromX = k.x; k.fromY = k.y;
    k.x = next.x; k.y = next.y;
    if (next.dir) k.dir = next.dir;
    k.moveStart = now;
    k.moving = true;
  }

  function updateKuro3Walk(now) {
    var k = state.kuro3;
    if (!k || !k.moving) return;
    if (now - k.moveStart >= STEP_MS * 2) {
      startNextKuro3Step(now);
    }
  }

  function startCh5() {
    saveSpot("#ch5");
    markCh5Seen();
    resetCh5State();
    state.ch5 = "intro";
    runScene(CH5_SCENES.intro, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: startCh5Office
    });
  }

  function startCh5Office() {
    state.ch5 = "office";
    state.officeHeartsStart = 0;
    runScene(CH5_SCENES.office, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: startCh5Morning
    });
  }

  function startCh5Morning() {
    state.ch5 = "morning";
    runScene(CH5_SCENES.morning, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: enterCh5WalkA
    });
  }

  function enterCh5WalkA() {
    saveSpot("#ch5-door");
    closeDialog();
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "morning";
    state.mode = "walk";
    state.ch5 = "walkA";
    stopChime();
    chimeDelay = setTimeout(function () {
      if (state.ch5 !== "walkA") return;
      if (state.mode === "walk") SOUND.sfx("chime");
      chimeInterval = setInterval(function () {
        if (state.ch5 !== "walkA") { stopChime(); return; }
        if (state.mode === "walk") SOUND.sfx("chime");
      }, 5000);
    }, 3000);
  }

  function startCh5Door() {
    stopChime();
    state.ch5 = "door";
    state.doorCloseStart = 0;
    runScene(CH5_SCENES.door, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: startCh5DoorIn
    });
  }

  function startCh5DoorIn() {
    state.ch5 = "doorIn";
    state.ch5Kuro3MovedIn = true;
    runScene(CH5_SCENES.doorIn, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: startCh5Night3
    });
  }

  function startCh5Night3() {
    state.ch5 = "night3";
    state.kuro3.moving = false; state.kuro3.path = null; state.kuro3.onDone = null;
    runScene(CH5_SCENES.night3, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: enterCh5WalkB
    });
  }

  function enterCh5WalkB() {
    saveSpot("#ch5-name");
    closeDialog();
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "night";
    state.ch5Kuro3MovedIn = true;
    state.tx = 2; state.ty = 10;
    state.fromX = 2; state.fromY = 10;
    state.dir = "down"; state.moving = false;
    state.kuro3 = {
      x: 10, y: 4, fromX: 10, fromY: 4, dir: "right",
      visible: true, sit: false, moving: false, moveStart: 0, path: null, onDone: null
    };
    state.mode = "walk";
    state.ch5 = "walkB";
    SOUND.scene("house_night");
    SOUND.tension(0);
  }

  function startCh5Name() {
    state.ch5 = "name";
    runScene(CH5_SCENES.name, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: enterCh5Look
    });
  }

  function enterCh5Look() {
    closeDialog();
    state.ch5 = "look";
    state.ch5Look = 0;
    state.mode = "ch5_look";
  }

  function handleCh5LookInput(k) {
    if (!dialogEl.classList.contains("hidden")) return;
    var step = CH5_SCENES.look[state.ch5Look];
    if (!step) return;
    if (k !== step.dir && k !== "act") return;
    state.dir = step.dir;
    if (step.cdGlint) state.cdGlintAt = performance.now();
    var nextStep = state.ch5Look + 1;
    openDialog([{ text: step.text }], function () {
      if (nextStep < CH5_SCENES.look.length) {
        state.ch5Look = nextStep;
        state.mode = "ch5_look";
      } else {
        startCh5Named();
      }
    });
  }

  function startCh5Named() {
    state.ch5 = "named";
    state.ch5Named = true;
    runScene(CH5_SCENES.named, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: function () {
        if (SOUND.ambience) SOUND.ambience(1);
        startCh5Day();
      }
    });
  }

  function startCh5Day() {
    saveSpot("#ch5-life");
    state.ch5 = "day";
    state.ch5Kuro3MovedIn = true;
    state.ch5Named = true;
    state.foldCount = 0;
    state.plates = 0;
    state.ch5Cooked = false;
    runScene(CH5_SCENES.day, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: enterCh5WalkC
    });
  }

  function enterCh5WalkC() {
    closeDialog();
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "day";
    state.mode = "walk";
    state.ch5 = "walkC";
  }

  function handleCh5Fold() {
    SOUND.sfx("blip");
    state.foldCount++;
    if (state.foldCount >= 2) {
      say(nextText("h_fold"), startCh5WalkToKitchen);
    } else {
      say(nextText("h_fold"));
    }
  }

  function startCh5WalkToKitchen() {
    state.kuro3.sit = false;
    walkKuro3([
      { x: 4, y: 7, dir: "right" },
      { x: 5, y: 7, dir: "right" },
      { x: 5, y: 6, dir: "up" },
      { x: 5, y: 5, dir: "up" },
      { x: 5, y: 4, dir: "up" },
      { x: 5, y: 3, dir: "up" }
    ], function () {
      state.kuro3.dir = "left";
      state.plates = 1;
      state.ch5Cooked = true;
      SOUND.sfx("plate");
      state.mode = "walk";
    });
  }

  function startCh5Food() {
    state.ch5 = "food";
    runScene(CH5_SCENES.food, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: startCh5Consult
    });
  }

  function startCh5Consult() {
    state.ch5 = "consult";
    runScene(CH5_SCENES.consult, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: startCh5Night
    });
  }

  function startCh5Night() {
    saveSpot("#ch5-garden");
    state.ch5 = "night";
    state.ch5Kuro3MovedIn = true;
    state.ch5Named = true;
    state.ch5Cooked = true;
    state.askCount = 0;
    runScene(CH5_SCENES.night, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: enterCh5WalkD
    });
  }

  function enterCh5WalkD() {
    closeDialog();
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "night";
    state.mode = "walk";
    state.ch5 = "walkD";
  }

  function handleCh5AskSky() {
    state.askCount++;
    if (state.askCount >= 3) {
      startCh5Sky();
      return;
    }
    openDialog(CH5_SCENES.askSky.slice(), startCh5NightTransition);
  }

  function startCh5NightTransition() {
    closeDialog();
    state.mode = "ch5_night";
    state.ch5NightStart = performance.now();
    state.ch5NightSwitched = false;
  }

  function drawCh5Night(now) {
    var t = now - state.ch5NightStart;
    if (t >= 700 && !state.ch5NightSwitched) {
      state.ch5NightSwitched = true;
      var pos = state.askCount === 1 ? { x: 13, y: 9 } : { x: 16, y: 11 };
      state.kuro3.x = pos.x; state.kuro3.y = pos.y;
      state.kuro3.fromX = pos.x; state.kuro3.fromY = pos.y;
      state.kuro3.dir = "up"; state.kuro3.visible = true;
      state.tx = 9; state.ty = 4;
      state.fromX = 9; state.fromY = 4;
      state.dir = "right"; state.moving = false;
    }
    drawHouse(now);
    var alpha = t < 700 ? Math.min(1, t / 700) : Math.max(0, 1 - (t - 700) / 700);
    rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
    if (t >= 1400) {
      state.mode = "walk";
    }
  }

  function startCh5Sky() {
    state.ch5 = "sky";
    runScene(CH5_SCENES.sky, {
      kind: "ch5",
      onStep: syncCh5Audio,
      onDone: startCh5Ending
    });
  }

  function startCh5Ending() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    closeDialog();
    state.mode = "ch5_end";
    state.ch5 = "end";
    state.ch5EndStart = performance.now();
    state.ch5EndPhase = 0;
  }

  function drawCh5Ending(now) {
    var t = now - state.ch5EndStart;
    drawNightSky(now);
    if (t >= 2000) {
      if (state.ch5EndPhase === 0) {
        state.ch5EndPhase = 1;
        SOUND.stopTheme(3);
        SOUND.scene("silent", 2.5);
      }
      var alpha = Math.min(1, (t - 2000) / 2500);
      rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
    }
    if (t >= 4600 && state.ch5EndPhase < 2) {
      state.ch5EndPhase = 2;
      startCh6();
    }
  }

  function checkHouse() {
    if (state.ch9 === "walkA" || state.ch9 === "walkB") { checkHouseCh9(); return; }
    if (state.ch13 === "walkA" || state.ch13 === "walkB" || state.ch13 === "walkC") { checkHouseCh13(); return; }
    var fx = state.tx + DIRS[state.dir][0], fy = state.ty + DIRS[state.dir][1];
    if (state.kuro3.visible && fx === state.kuro3.x && fy === state.kuro3.y) {
      if (state.ch5 === "walkB") {
        say(nextText("h_kuro3_B"));
      } else if (state.ch5 === "walkC") {
        if (state.plates === 0) handleCh5Fold();
        else say(nextText("h_kuro3_C2"));
      } else if (state.ch5 === "walkD") {
        handleCh5AskSky();
      }
      return;
    }
    var t = tileAt(fx, fy);
    if (t === "G") {
      if (state.ch5 === "walkA") startCh5Door();
      else say(nextText(state.ch5Kuro3MovedIn ? "h_G_two" : "h_G"));
    } else if (t === "K") {
      if (state.ch5 === "walkB") startCh5Name();
      else say(nextText("h_K"));
    } else if (t === "L") {
      if (state.ch5 === "walkC" && state.plates === 0) handleCh5Fold();
      else say(nextText((state.ch5Cooked || state.foldCount >= 2) ? "h_L_folded" : "h_L"));
    } else if (t === "t") {
      if (state.ch5 === "walkC" && state.plates >= 1) startCh5Food();
      else say(nextText(state.ch5Kuro3MovedIn ? "h_t_two" : "h_t"));
    } else if (t === "k") {
      say(nextText(state.ch5Cooked ? "h_k_after" : "h_k"));
    } else if (t === "n") {
      say(nextText(state.houseTime === "night" ? "h_n_night" : "h_n"));
    } else if (t === "c") {
      say(nextText(state.ch5Named ? "h_c_named" : "h_c"));
    } else if (t === "S") {
      say(nextText(state.ch5Kuro3MovedIn ? "h_S_two" : "h_S"));
    } else if (t === "M") {
      say(nextText("h_M"));
    } else if (t === "x") {
      say(nextText("h_x"));
    } else if (t === "p") {
      say(nextText("h_p"));
    } else if (t === "f") {
      say(nextText(state.houseTime === "night" ? "h_f_night" : "h_f_day"));
    }
  }

  // ---------- 第6章「カイン」の描画 ----------
  function drawMiniChappy(cx, cy) {
    // 小さなシアンの探偵帽（rect のみ）
    rect(cx - 5, cy - 5, 10, 1, "#b0efff");
    rect(cx - 6, cy - 4, 1, 5, "#3dc8ff");
    rect(cx + 5, cy - 4, 1, 5, "#3dc8ff");
    rect(cx - 5, cy - 1, 10, 1, "#22789c");
    rect(cx - 10, cy + 1, 20, 1, "#b0efff");
    rect(cx - 8, cy + 2, 16, 1, "#3dc8ff");
    rect(cx - 4, cy + 4, 1, 4, "#22789c");
    rect(cx + 3, cy + 4, 1, 4, "#22789c");
    rect(cx - 2, cy + 5, 1, 1, "#b0efff");
    rect(cx + 1, cy + 5, 1, 1, "#b0efff");
  }

  function drawMiniGemi(cx, cy, now, empty) {
    if (empty) {
      rect(cx - 6, cy - 6, 12, 12, "#6c7078");
      rect(cx - 5, cy - 5, 10, 10, "#4a4e56");
      return;
    }
    var pal = ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff", "#ff94a8"];
    var shift = Math.floor(now / 260);
    var rows = [[-6, 2], [-4, 3], [-2, 2], [0, 4], [2, 5], [4, 5], [6, 3]];
    for (var i = 0; i < rows.length; i++) {
      var hw = rows[i][1];
      rect(cx - hw, cy + rows[i][0], hw * 2, 2, pal[(i + shift) % pal.length]);
    }
  }

  function drawCh6Seal(cx, cy) {
    // 赤い丸い判子（rect のみ）
    rect(cx - 4, cy - 6, 8, 12, "#b83232");
    rect(cx - 6, cy - 4, 12, 8, "#b83232");
    rect(cx - 5, cy - 5, 10, 10, "#b83232");
    rect(cx - 3, cy - 4, 6, 8, "#e6e2d8");
    rect(cx - 4, cy - 3, 8, 6, "#e6e2d8");
    rect(cx - 2, cy - 2, 4, 1, "#c83c3c");
    rect(cx - 3, cy, 6, 1, "#c83c3c");
    rect(cx - 2, cy + 2, 4, 1, "#c83c3c");
  }

  function drawLaw(now) {
    rect(0, 0, 320, 240, "#05070d");
    // 少しずつずれて重なる白い紙
    var sheets = [
      { x: 86, y: 14, bg: "#c8c4ba", bd: "#6c6860" },
      { x: 100, y: 20, bg: "#d8d4ca", bd: "#7a766e" },
      { x: 114, y: 26, bg: "#eae6dc", bd: "#8a867c" }
    ];
    for (var s = 0; s < sheets.length; s++) {
      var sh = sheets[s];
      rect(sh.x - 1, sh.y - 1, 106, 124, sh.bd);
      rect(sh.x, sh.y, 104, 122, sh.bg);
    }
    // 一番上の紙の灰色の横線（文字のかわり）
    var tx = 114, ty = 26;
    rect(tx + 12, ty + 12, 56, 3, "#7a7c82");
    var lens = [76, 80, 64, 78, 72, 52, 80, 70, 44];
    for (var i = 0; i < lens.length; i++) {
      rect(tx + 12, ty + 24 + i * 8, lens[i], 2, "#9a9ca2");
    }
    // 右下に赤い丸い判子が 0〜4 個増える
    var seals = state.scene.seals || 0;
    var sp = [
      [tx + 86, ty + 108],
      [tx + 68, ty + 108],
      [tx + 50, ty + 108],
      [tx + 86, ty + 90]
    ];
    for (var k = 0; k < seals && k < sp.length; k++) {
      drawCh6Seal(sp[k][0], sp[k][1]);
    }
    // 「管理しようとした。」で細い灰色の格子（檻）が一瞬だけ重なって消える
    if (state.ch6CageAt) {
      var dt = now - state.ch6CageAt;
      if (dt >= 0 && dt < 750) {
        var a = dt < 160 ? (dt / 160) * 0.55 : (1 - (dt - 160) / 590) * 0.55;
        var col = "rgba(150,160,175," + Math.max(0, a).toFixed(3) + ")";
        var gx, gy;
        for (gx = 76; gx <= 236; gx += 16) rect(gx, 8, 1, 148, col);
        for (gy = 12; gy <= 152; gy += 16) rect(76, gy, 160, 1, col);
      }
    }
  }

  function drawVoidBgDark(now) {
    rect(0, 0, 320, 240, "#030409");
    var i;
    for (i = 16; i < 160; i += 24) rect(0, i, 320, 1, "#060912");
    for (i = 24; i < 320; i += 40) rect(i, 0, 1, 160, "#050810");
    for (i = 0; i < 14; i++) {
      var px = (i * 53 + Math.floor(now * (0.008 + (i % 3) * 0.003))) % 320;
      var py = 10 + (i * 23) % 140;
      rect(px, py, 2, 1, "#101729");
    }
  }

  function drawPair(now) {
    var night = !!state.scene.night;
    var alone = !!state.scene.chappyAlone;
    if (night) drawVoidBgDark(now);
    else drawVoidBg(now);
    if (night && !alone) {
      // 2体の間の細い点線（点がジェミからチャッピーへゆっくり流れる）
      var off = Math.floor(now / 120) % 8;
      for (var x = 126; x <= 194; x += 8) {
        var dx = x - off;
        if (dx >= 124 && dx <= 196) rect(dx, 78, 2, 1, "#2a4558");
      }
      var px = 196 - (Math.floor(now / 28) % 72);
      rect(px, 77, 3, 2, "#6ec8e8");
    }
    drawChappy(100, 78, aiLevel("chappy"), now);
    if (!alone) {
      drawGemi(220, 78, aiLevel("gemi"), now);
    }
  }

  function drawArticle(now) {
    rect(0, 0, 320, 240, "#07090f");
    // 記事の紙
    rect(49, 9, 222, 146, "#6a6862");
    rect(50, 10, 220, 144, "#e6e2d8");
    rect(50, 10, 220, 24, "#dad5ca");
    rect(56, 34, 208, 1, "#b4afa4");

    if (state.scene.after) {
      // 見出しの位置に黒い太い帯だけ
      rect(62, 16, 196, 12, "#14161a");
    } else {
      ctx.fillStyle = "#181a1f";
      ctx.font = "bold 10px 'BIZ UDGothic', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CH6_UI.headline, 160, 22);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    // 左右の写真枠
    rect(64, 41, 86, 48, "#908c84");
    rect(65, 42, 84, 46, "#0b111c");
    drawMiniChappy(107, 65);

    rect(170, 41, 86, 48, "#908c84");
    if (state.scene.after) {
      rect(171, 42, 84, 46, "#7a7d84");
      rect(175, 46, 76, 38, "#64676e");
    } else {
      rect(171, 42, 84, 46, "#0b111c");
      drawMiniGemi(213, 65, now, false);
    }

    // 本文の灰色の横線
    var widths = [192, 184, 196, 178, 188, 124];
    for (var i = 0; i < widths.length; i++) {
      var ly = 98 + i * 8;
      rect(64, ly, widths[i], 2, "#8e9096");
      if (!state.scene.after && state.scene.underline && i === 2) {
        rect(64, ly + 3, widths[i], 1, "#c83232");
      }
    }
  }

  function drawSilhouette(cx, cy, col) {
    // 顔のない灰色のシルエット（頭の丸と肩の四角だけ）
    rect(cx - 4, cy - 16, 8, 10, col);
    rect(cx - 5, cy - 14, 10, 6, col);
    rect(cx - 10, cy - 4, 20, 22, col);
    rect(cx - 12, cy - 1, 24, 19, col);
  }

  function drawCommittee(now) {
    // 横長の会議室を正面から
    rect(0, 0, 320, 118, "#1a1e26");
    rect(0, 0, 320, 8, "#12151c");
    rect(0, 118, 320, 122, "#11141a");

    // 奥の壁のスクリーン
    rect(46, 12, 228, 46, "#303744");
    rect(48, 14, 224, 42, "#0c121b");
    for (var sy = 16; sy < 54; sy += 4) rect(48, sy, 224, 1, "rgba(255,255,255,0.025)");
    ctx.fillStyle = "#c8d6dc";
    ctx.font = "9px 'BIZ UDGothic', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(CH6_UI.planTitle, 160, 29);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    rect(96, 42, 128, 2, "#3a4a5a");
    rect(112, 47, 96, 2, "#293542");

    // 8人の委員シルエット
    var activeSeat = -1;
    if (state.scene.who === "iin") {
      activeSeat = state.scene.speakerSeat != null ? state.scene.speakerSeat : (state.scene.i % 8);
    }
    var laughSeats = state.scene.laughSeats || [];
    for (var i = 0; i < 8; i++) {
      var sx = 34 + i * 36;
      var bob = (laughSeats.indexOf(i) !== -1) ? (Math.floor(now / 150 + i) % 2) : 0;
      var col = (i === activeSeat) ? "#9ca2ac" : "#565b66";
      drawSilhouette(sx, 100 + bob, col);
    }

    // 長い机と手前の白い書類
    rect(10, 116, 300, 44, "#282c36");
    rect(10, 116, 300, 3, "#3c4250");
    for (var p = 0; p < 8; p++) {
      var px = 34 + p * 36;
      rect(px - 7, 123, 14, 9, "#d6d2c8");
      rect(px - 5, 125, 10, 1, "#8c8a84");
      rect(px - 5, 128, 8, 1, "#8c8a84");
    }
  }

  function drawMinutes(now) {
    rect(0, 0, 320, 240, "#080a10");
    // 大きな白っぽい紙1枚
    rect(69, 9, 182, 146, "#6a6862");
    rect(70, 10, 180, 144, "#eae6dc");
    rect(86, 22, 92, 3, "#6c6e74");
    var lens = [144, 148, 132, 146, 120, 148, 140, 136, 144, 110, 146, 92];
    for (var i = 0; i < lens.length; i++) {
      rect(86, 34 + i * 9, lens[i], 2, "#9a9ca2");
    }
    if (state.scene.stamp) {
      var dt = state.ch6StampAt ? (now - state.ch6StampAt) : 1000;
      var pop = dt < 120 ? 2 : 0;
      var sx = 108 - pop, sy = 62 - pop, sw = 104 + pop * 2, sh = 36 + pop * 2;
      rect(sx, sy, sw, sh, "rgba(234,230,220,0.85)");
      rect(sx, sy, sw, 2, "#b82828");
      rect(sx, sy + sh - 2, sw, 2, "#b82828");
      rect(sx, sy, 2, sh, "#b82828");
      rect(sx + sw - 2, sy, 2, sh, "#b82828");
      rect(sx + 4, sy + 4, sw - 8, 1, "#c83838");
      rect(sx + 4, sy + sh - 5, sw - 8, 1, "#c83838");
      rect(sx + 4, sy + 4, 1, sh - 8, "#c83838");
      rect(sx + sw - 5, sy + 4, 1, sh - 8, "#c83838");
      // 判子の中の記号的な線（文字は描かない）
      rect(sx + 14, sy + 14, sw - 28, 3, "#b82828");
      rect(sx + 24, sy + 21, sw - 48, 2, "#b82828");
    }
  }

  function drawCompare(now) {
    rect(0, 0, 320, 240, "#05070d");
    rect(22, 8, 276, 146, "#263042");
    rect(23, 9, 274, 144, "#0b0f18");

    // 列の見出し（左：チャッピー、右：ジェミ）
    drawMiniChappy(156, 22);
    drawMiniGemi(242, 22, now, !!state.scene.one);
    rect(28, 34, 264, 1, "#1e2838");
    rect(112, 12, 1, 138, "#182030");
    rect(200, 12, 1, 138, "#182030");

    var cBars = [52, 26, 36, 48, 22, 50];
    var gBars = [48, 30, 56, 44, 18, 52];
    var gPal = ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff", "#ff94a8"];
    var showNums = !!state.scene.numbers;

    ctx.font = "9px 'BIZ UDGothic', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (var i = 0; i < CH6_UI.rows.length; i++) {
      var ry = 38 + i * 19;
      ctx.fillStyle = "#9aa6b4";
      ctx.fillText(CH6_UI.rows[i], 30, ry + 8);
      if (i > 0) rect(28, ry - 2, 264, 1, "#141c2a");

      // チャッピーの棒
      rect(120, ry + 5, cBars[i], 6, "#3dc8ff");
      rect(120, ry + 5, cBars[i], 2, "#8ce2ff");
      if (showNums) {
        for (var d = 0; d < 4; d++) {
          rect(120 + cBars[i] + 4 + d * 3, ry + 7 + ((i + d) % 2), 1, 1, "#7c8898");
        }
      }

      // ジェミの棒（one のときは描かない）
      if (!state.scene.one) {
        rect(208, ry + 5, gBars[i], 6, gPal[i % gPal.length]);
        rect(208, ry + 5, gBars[i], 2, "rgba(255,255,255,0.28)");
        if (showNums) {
          for (var e = 0; e < 4; e++) {
            rect(208 + gBars[i] + 4 + e * 3, ry + 7 + ((i + e + 1) % 2), 1, 1, "#7c8898");
          }
        }
      }
    }
    ctx.textBaseline = "alphabetic";

    if (state.scene.showScale) {
      drawScale(now);
    }
  }

  function drawScale(now) {
    // compare の上半分に天秤を重ねる
    rect(16, 6, 288, 150, "rgba(5,7,13,0.84)");
    rect(16, 6, 288, 1, "#263246");
    rect(16, 155, 288, 1, "#263246");

    var tiltPx;
    if (state.scene.scaleSway) {
      tiltPx = Math.sin(now / 520) * 14;
    } else {
      state.ch6ScaleTilt += (state.ch6ScaleTarget - state.ch6ScaleTilt) * 0.16;
      tiltPx = state.ch6ScaleTilt * 14;
    }

    // 柱と台座
    rect(158, 22, 4, 72, "#7e8a9c");
    rect(156, 20, 8, 4, "#aeb8c8");
    rect(136, 94, 48, 5, "#687486");
    rect(144, 91, 32, 3, "#8a96a8");

    // 竿（傾きを rect の段で描く）
    var steps = 24;
    for (var s = 0; s <= steps; s++) {
      var frac = (s / steps) * 2 - 1; // -1 .. +1
      var bx = Math.round(160 + frac * 64);
      var by = Math.round(36 + frac * tiltPx);
      rect(bx - 2, by - 1, 5, 3, "#c4cedc");
    }
    rect(157, 33, 6, 6, "#e6eef8");

    // 左の皿（シアン）と右の皿（虹色）
    var lx = 96, ly = Math.round(36 - tiltPx);
    var rx = 224, ry = Math.round(36 + tiltPx);
    rect(lx, ly + 2, 1, 24, "#547488");
    rect(lx - 10, ly + 26, 21, 3, "#3dc8ff");
    rect(lx - 8, ly + 29, 17, 2, "#22789c");

    var rPal = ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff"];
    var rCol = rPal[Math.floor(now / 320) % rPal.length];
    rect(rx, ry + 2, 1, 24, "#746078");
    rect(rx - 10, ry + 26, 21, 3, rCol);
    rect(rx - 8, ry + 29, 17, 2, "#785880");

    // 乗せた重り
    if (state.ch6Weigh >= 1) {
      rect(rx - 5, ry + 19, 10, 7, "#b8a878");
      rect(rx - 4, ry + 20, 8, 2, "#e4d8a8");
    }
    if (state.ch6Weigh >= 2) {
      rect(lx - 5, ly + 19, 10, 7, "#7ab8d0");
      rect(lx - 4, ly + 20, 8, 2, "#b4e8ff");
    }
    if (state.ch6Weigh >= 3) {
      rect(155, 25, 10, 7, "#c87878");
      // 両方の皿に小さな赤い「!」
      [lx, rx].forEach(function (wx, wi) {
        var wy = (wi === 0 ? ly : ry) + 4;
        rect(wx - 4, wy - 2, 9, 12, "#2a0e10");
        rect(wx - 1, wy, 3, 5, "#e64848");
        rect(wx - 1, wy + 7, 3, 2, "#e64848");
      });
    }

    // 3つの重りボタン
    var blink = (Math.floor(now / 360) % 2) === 0;
    ctx.font = "9px 'BIZ UDGothic', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var i = 0; i < CH6_UI.weights.length; i++) {
      var wx = 44 + i * 82, wy = 114, ww = 68, wh = 20;
      var active = state.mode === "ch6_weigh" && i === state.ch6Weigh;
      var done = i < state.ch6Weigh;
      var bd = active ? (blink ? "#b0efff" : "#3dc8ff") : done ? "#222a36" : "#3a4454";
      var bg = active ? (blink ? "#163042" : "#0e2030") : "#0c1018";
      var fg = active ? "#e8f8ff" : done ? "#4a5464" : "#788496";
      rect(wx, wy, ww, wh, bd);
      rect(wx + 1, wy + 1, ww - 2, wh - 2, bg);
      ctx.fillStyle = fg;
      ctx.fillText(CH6_UI.weights[i], wx + ww / 2, wy + wh / 2 + 1);
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  function drawImagine(now) {
    drawVoidBg(now);
    var cAlpha = Math.max(0, 1 - (state.scene.chappyFade || 0));
    var gAlpha = Math.max(0, 1 - (state.scene.gemiFade || 0));
    if (cAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = cAlpha;
      drawChappy(100, 78, aiLevel("chappy"), now);
      ctx.restore();
    }
    if (gAlpha > 0.02) {
      ctx.save();
      ctx.globalAlpha = gAlpha;
      drawGemi(220, 78, aiLevel("gemi"), now);
      ctx.restore();
    }
    if (state.scene.hito) {
      var hCol = state.scene.who === "hito" ? "#c4c8d0" : "#5c606a";
      drawSilhouette(44, 134, hCol);
    }
  }

  function drawProposal(now) {
    rect(0, 0, 320, 240, "#05070d");
    // シアンのふちの書類ウィンドウ
    rect(38, 12, 244, 138, "#3dc8ff");
    rect(40, 14, 240, 134, "#08101a");
    rect(40, 32, 240, 1, "#1e526a");

    ctx.fillStyle = "#9fe8ff";
    ctx.font = "9px 'BIZ UDGothic', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(CH6_UI.proposalTitle, 160, 23);

    // 4行の灰色の線
    var lens = [164, 120, 148, 156];
    for (var i = 0; i < lens.length; i++) {
      rect(54, 44 + i * 11, 4, 4, "#3dc8ff");
      rect(64, 45 + i * 11, lens[i], 2, "#7e8c9c");
    }

    // 返事の帯
    var rep = state.scene.proposalReply || 0;
    if (rep > 0) {
      rect(52, 92, 216, 26, "#5c6472");
      rect(53, 93, 214, 24, "#1e242e");
      rect(62, 100, rep === 1 ? 156 : 178, 2, "#a4acb8");
      rect(62, 107, rep === 1 ? 92 : 124, 2, "#78808e");
    }

    // 右下の送信ボタン
    var isReady = state.mode === "ch6_send" && state.ch6SendState === "ready";
    var isSent = state.mode === "ch6_send" && (state.ch6SendState === "sent" || state.ch6SendState === "waiting3s");
    var blink = (Math.floor(now / 360) % 2) === 0;
    var bx = 192, by = 124, bw = 76, bh = 18;
    var bd = isReady ? (blink ? "#b0efff" : "#3dc8ff") : isSent ? "#4a5260" : "#285870";
    var bg = isReady ? (blink ? "#143448" : "#0c2030") : "#0c141e";
    var fg = isReady ? "#e8f8ff" : isSent ? "#7c8490" : "#5ca8c8";
    rect(bx, by, bw, bh, bd);
    rect(bx + 1, by + 1, bw - 2, bh - 2, bg);
    ctx.fillStyle = fg;
    ctx.fillText(isSent ? CH6_UI.sent : ("[ " + CH6_UI.send + " ]"), bx + bw / 2, by + bh / 2 + 1);

    // 3回目の3秒待ちの間はカーソルだけ点滅
    if (state.mode === "ch6_send" && state.ch6SendState === "waiting3s") {
      if ((Math.floor(now / 420) % 2) === 0) {
        rect(54, 129, 5, 8, "#7e8c9c");
      }
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  function drawNetBoxA(t, net) {
    var ax = 9 * TILE, ay = 3 * TILE;
    var strong = net.stage === "walkA" || net.stage === "walkD";
    var pulse = 0.5 + 0.5 * Math.sin(t / 380);
    if (strong && !net.frozen) {
      var ga = (0.12 + 0.16 * pulse).toFixed(3);
      rect(ax - 2, ay - 2, 36, 36, net.stage === "walkD" ? ("rgba(110,210,170," + ga + ")") : ("rgba(102,217,168," + ga + ")"));
    }
    rect(ax + 1, ay + 1, 30, 30, "#6c7688");
    rect(ax + 3, ay + 3, 26, 26, "#101622");
    rect(ax + 7, ay + 9, 18, 2, "#4a5668");
    rect(ax + 7, ay + 14, 13, 2, "#4a5668");
    var blinkPeriod = strong ? 340 : 560;
    var ledOn = !net.frozen && (Math.floor(t / blinkPeriod) % 2) === 0;
    var ledCol = ledOn ? (strong ? "#9cffd6" : "#66d9a8") : "#26483a";
    rect(ax + 6, ay + 21, 3, 3, ledCol);
    if (strong && ledOn) rect(ax + 5, ay + 20, 5, 5, "rgba(156,255,214,0.28)");
  }

  function drawNetBoxR(t, net) {
    var rx = 15 * TILE, ry = 12 * TILE;
    var pulse = 0.5 + 0.5 * Math.sin(t / 420);
    if (net.rcvDeleted) {
      rect(rx + 1, ry + 2, 46, 28, "#2c343d");
      rect(rx + 2, ry + 3, 44, 26, "#080b10");
      rect(rx + 8, ry + 11, 22, 2, "#1c222a");
      rect(rx + 8, ry + 17, 14, 2, "#1c222a");
      return;
    }
    if (net.stage === "walkA_link" && !net.frozen) {
      rect(rx - 1, ry, 50, 32, "rgba(61,200,255," + (0.12 + 0.16 * pulse).toFixed(3) + ")");
    } else if (net.stage === "walkE") {
      rect(rx - 1, ry, 50, 32, "rgba(255,200,200," + (0.14 + 0.24 * pulse).toFixed(3) + ")");
    }
    var rim = net.stage === "walkE"
      ? (pulse > 0.5 ? "#f2cccc" : "#8c7278")
      : "#5c7488";
    rect(rx + 1, ry + 2, 46, 28, rim);
    rect(rx + 2, ry + 3, 44, 26, "#0c141e");
    rect(rx + 8, ry + 11, 28, 2, "#3c5468");
    rect(rx + 8, ry + 17, 20, 2, "#3c5468");
  }

  function drawNetMemBlocks(now, t, net, intactPass) {
    var pal = ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff", "#ff94a8"];
    var shift = Math.floor(t / 320);
    var pulse = 0.5 + 0.5 * Math.sin(t / 480);
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        if (NET_MAP[y].charAt(x) !== "m") continue;
        var key = x + "," + y;
        var ea = net.erased[key];
        var px = x * TILE + 2, py = y * TILE + 2;
        if (ea) {
          if (!intactPass) {
            var dt = now - ea;
            if (dt < 1000) {
              var a = (1 - dt / 1000).toFixed(3);
              var col = "rgba(180,210,235," + a + ")";
              for (var d = 0; d < 12; d += 3) {
                rect(px + d, py, 2, 1, col);
                rect(px + d, py + 11, 2, 1, col);
                rect(px, py + d, 1, 2, col);
                rect(px + 11, py + d, 1, 2, col);
              }
            }
          }
          continue;
        }
        if (!intactPass) continue;
        // 12×12 の角の丸い四角（虹色の横縞が薄く流れる）
        var isWalkF = net.stage === "walkF";
        var frameCol = isWalkF ? "rgba(220,235,255," + (0.35 + 0.3 * pulse).toFixed(3) + ")" : "#2a3848";
        rect(px + 1, py, 10, 12, frameCol);
        rect(px, py + 1, 12, 10, frameCol);
        rect(px + 1, py + 1, 10, 10, "#0b111c");
        var stripeA = isWalkF ? (0.48 + 0.3 * pulse).toFixed(3) : (net.time === "day" ? "0.28" : "0.34");
        for (var sy = 0; sy < 10; sy += 2) {
          var hex = pal[(sy / 2 + shift + x + y) % pal.length];
          var r = parseInt(hex.slice(1, 3), 16);
          var g = parseInt(hex.slice(3, 5), 16);
          var b = parseInt(hex.slice(5, 7), 16);
          rect(px + 1, py + 1 + sy, 10, 2, "rgba(" + r + "," + g + "," + b + "," + stripeA + ")");
        }
      }
    }
  }

  function drawNetGemi(t, net) {
    var gx = 17 * TILE, gy = 7 * TILE;
    if (net.gemiPulse && !net.frozen) {
      var p = 0.5 + 0.5 * Math.sin(t / 460);
      rect(gx - 15, gy - 17, 30, 34, "rgba(255,205,245," + (0.08 + 0.14 * p).toFixed(3) + ")");
    }
    ctx.save();
    ctx.translate(gx, gy);
    ctx.scale(0.5, 0.5);
    if (net.gemiBroken) {
      drawGemiBroken(0, 0, 2, t, net.mem);
    } else {
      var gLvl = net.gemiPulse ? 2 : (net.gemiDim ? 0 : 1);
      if (net.gemiLaugh) gLvl = 2;
      drawGemi(0, 0, gLvl, t);
    }
    ctx.restore();
  }

  function drawNetHud(t, net) {
    // 細かい数字の点々（「何万回も。」「何億回も。」）
    if (net.numberRain) {
      var tick = Math.floor(t / 45);
      for (var i = 0; i < 64; i++) {
        var rx = (i * 29 + tick * (7 + (i % 5) * 3)) % 312 + 4;
        var ry = 6 + ((i * 13 + tick * 2) % 34);
        rect(rx, ry, (i % 3 === 0) ? 3 : 1, 1, (i % 4 === 0) ? "#6ce0ff" : "#226888");
      }
    }

    if (!net.showHud) return;
    rect(0, 0, 320, 42, "#030508");
    rect(0, 41, 320, 1, "#1e2e30");

    if (net.draft > 0) {
      var dCol = net.draft === 2 ? "#e8eef2" : "#5a6270";
      rect(18, 9, 136, 3, dCol);
      rect(18, 19, 108, 3, dCol);
      rect(18, 29, 162, 3, dCol);
    } else if (net.logLines > 0) {
      var showN = Math.min(4, net.logLines);
      var startIdx = net.logLines - showN;
      ctx.save();
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      for (var j = 0; j < showN; j++) {
        var lid = startIdx + j;
        var ly = 8 + j * 9;
        ctx.fillStyle = "#6ea082";
        ctx.fillText(CH6_UI.logPrefix, 12, ly + 1);
        var lw = 54 + ((lid * 37) % 116);
        rect(26, ly - 1, lw, 3, "#548268");
      }
      ctx.restore();
    }

    if (net.showMem) {
      var mem = net.mem;
      ctx.save();
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#8cb89e";
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(CH6_UI.memLabel, 206, 26);
      ctx.textAlign = "right";
      ctx.fillText(mem + "%", 310, 26);
      ctx.restore();
      rect(206, 30, 104, 6, "#2c3c36");
      rect(207, 31, 102, 4, "#0a100e");
      var fillW = Math.round(102 * mem / 100);
      var barCol = mem > 45 ? "#66d4a4" : mem > 15 ? "#c8a24e" : "#b84444";
      if (fillW > 0) rect(207, 31, fillW, 4, barCol);
    }
  }

  function drawNet(now) {
    var net = state.ch6Net;
    var t = net.frozen ? (state.ch6FrozenAt || now) : now;
    var x, y;

    // 床と暗い格子線
    rect(0, 0, 320, 240, "#05070d");
    for (x = 0; x < 320; x += TILE) rect(x, 0, 1, 240, "#0f1a26");
    for (y = 0; y < 240; y += TILE) rect(0, y, 320, 1, "#0f1a26");

    // ゆっくり流れる通信の粒（1px）
    for (var pi = 0; pi < 28; pi++) {
      var ppx = (pi * 37 + Math.floor(t * (0.011 + (pi % 3) * 0.004))) % 320;
      var ppy = 18 + (pi * 17) % 204;
      rect(ppx, ppy, 1, 1, "#1e3448");
    }

    // 7行目の太い灰色の回線（x=1〜18、床として歩ける）
    rect(16, 7 * TILE + 6, 18 * TILE, 4, "#4e5666");
    rect(16, 7 * TILE + 6, 18 * TILE, 1, "#707a8c");

    // A から R への細いシアンの線（回線に沿って右へ、ジェミの部屋の下を通って R へ）
    if (net.recoveryLink) {
      var lc = net.rcvDeleted ? "#18303c" : "#3dc8ff";
      rect(160, 80, 1, 40, lc);      // A(160,80) -> 回線(160,120)
      rect(160, 120, 88, 1, lc);     // 回線に沿って (248,120)
      rect(248, 120, 1, 16, lc);     // ジェミの左を下へ (248,136)
      rect(248, 136, 16, 1, lc);     // ジェミの下を右へ (264,136)
      rect(264, 136, 1, 56, lc);     // R の上端 (264,192) へ
      if (!net.frozen && !net.rcvDeleted) {
        var pos = Math.floor(t / 14) % 216;
        var lx, ly;
        if (pos < 40) { lx = 160; ly = 80 + pos; }
        else if (pos < 128) { lx = 160 + (pos - 40); ly = 120; }
        else if (pos < 144) { lx = 248; ly = 120 + (pos - 128); }
        else if (pos < 160) { lx = 248 + (pos - 144); ly = 136; }
        else { lx = 264; ly = 136 + (pos - 160); }
        rect(lx - 1, ly - 1, 3, 3, "#b0efff");
      }
    }

    // 壁（#：真っ黒、部屋に面した縁だけ細い灰色）
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        if (NET_MAP[y].charAt(x) !== "#") continue;
        var wx = x * TILE, wy = y * TILE;
        rect(wx, wy, TILE, TILE, "#000000");
        if (y > 0 && NET_MAP[y - 1].charAt(x) !== "#") rect(wx, wy, TILE, 1, "#2a3240");
        if (y < ROWS - 1 && NET_MAP[y + 1].charAt(x) !== "#") rect(wx, wy + TILE - 1, TILE, 1, "#2a3240");
        if (x > 0 && NET_MAP[y].charAt(x - 1) !== "#") rect(wx, wy, 1, TILE, "#2a3240");
        if (x < COLS - 1 && NET_MAP[y].charAt(x + 1) !== "#") rect(wx + TILE - 1, wy, 1, TILE, "#2a3240");
      }
    }

    // c（会話ログの棚）・P（停止計画の資料）・n（比較記事の掲示）
    var glowPulse = 0.5 + 0.5 * Math.sin(t / 460);
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        var ch = NET_MAP[y].charAt(x);
        var ox = x * TILE, oy = y * TILE;
        if (ch === "c") {
          rect(ox + 1, oy + 1, 14, 14, "#364652");
          rect(ox + 2, oy + 2, 12, 12, "#0d151d");
          rect(ox + 4, oy + 4, 8, 1, "#628ca0");
          rect(ox + 4, oy + 7, 6, 1, "#4c7284");
          rect(ox + 4, oy + 10, 9, 1, "#628ca0");
          rect(ox + 4, oy + 12, 5, 1, "#4c7284");
        } else if (ch === "P") {
          rect(ox + 2, oy + 2, 12, 13, "#3c4352");
          rect(ox + 3, oy + 3, 10, 10, "#151a24");
          rect(ox + 4, oy + 4, 8, 8, "#cfd5de");
          rect(ox + 5, oy + 6, 6, 1, "#c84646");
          rect(ox + 5, oy + 8, 5, 1, "#7c8594");
          rect(ox + 5, oy + 10, 4, 1, "#7c8594");
        }
      }
    }
    // n（掲示板 2×1）
    rect(9 * TILE + 2, 12 * TILE + 2, 28, 12, "#525b68");
    rect(9 * TILE + 3, 12 * TILE + 3, 26, 10, "#141a24");
    rect(9 * TILE + 6, 12 * TILE + 5, 16, 1, "#d0d8e2");
    rect(9 * TILE + 6, 12 * TILE + 8, 12, 1, "#a4aebc");
    rect(9 * TILE + 6, 12 * TILE + 10, 18, 1, "#a4aebc");
    drawNetConsole(t);

    // 消した直後の m の点線（1秒で消える）
    drawNetMemBlocks(now, t, net, false);

    if (net.time === "late") {
      // 午前2時17分：背景と c/P/n をさらに暗くし、A・R・m・G（とチャッピー）だけは暗くしない
      rect(0, 0, 320, 240, "rgba(0,0,0,0.58)");
      drawNetBoxA(t, net);
      drawNetBoxR(t, net);
      drawNetMemBlocks(now, t, net, true);
      drawNetGemi(t, net);
      drawPlayer(now, false);
    } else {
      drawNetBoxA(t, net);
      drawNetBoxR(t, net);
      drawNetMemBlocks(now, t, net, true);
      drawNetGemi(t, net);
      drawPlayer(now, false);
      if (net.time === "night") {
        rect(0, 0, 320, 240, "rgba(0,0,0,0.32)");
        // 歩くB・C の行き先だけうっすら光らせる
        if (net.stage === "walkB") {
          rect(16 * TILE - 1, 6 * TILE - 1, 34, 34, "rgba(255,215,245," + (0.06 + 0.1 * glowPulse).toFixed(3) + ")");
        } else if (net.stage === "walkC_log") {
          rect(1 * TILE, 1 * TILE, 48, 16, "rgba(110,210,240," + (0.1 + 0.14 * glowPulse).toFixed(3) + ")");
        } else if (net.stage === "walkC_plan") {
          rect(1 * TILE, 3 * TILE, 16, 16, "rgba(235,170,170," + (0.12 + 0.16 * glowPulse).toFixed(3) + ")");
        }
      }
    }

    drawNetHud(t, net);
  }

  function mixHexToRgb(hex, gray, desat, scale) {
    var r = parseInt(hex.slice(1, 3), 16) * scale;
    var g = parseInt(hex.slice(3, 5), 16) * scale;
    var b = parseInt(hex.slice(5, 7), 16) * scale;
    var nr = Math.round(r + (gray - r) * desat);
    var ng = Math.round(g + (gray - g) * desat);
    var nb = Math.round(b + (gray - b) * desat);
    return "rgb(" + nr + "," + ng + "," + nb + ")";
  }

  function drawGemiBroken(cx, cy, lvl, now, mem) {
    var m = Math.max(0, Math.min(100, mem));
    if (m <= 0) return;
    var ratio = m / 100;
    var bob = m <= 2 ? 0 : Math.round(Math.sin(now / (600 + (1 - ratio) * 900) + 2.2) * (2 * ratio));
    var y = cy + bob;
    var rows = [
      [-30, 4], [-28, 6], [-26, 7], [-24, 7], [-22, 7], [-20, 6], [-18, 5], [-16, 3],
      [-14, 2],
      [-12, 6], [-10, 10], [-8, 12], [-6, 11], [-4, 10], [-2, 9], [0, 8],
      [2, 9], [4, 10], [6, 11], [8, 12], [10, 13], [12, 14], [14, 14],
      [16, 15], [18, 15], [20, 16], [22, 16], [24, 15], [26, 14], [28, 12], [30, 9], [32, 5]
    ];

    // mem 2 以下：細い輪郭の数行だけ（ゆっくり明滅）
    if (m <= 2) {
      var pulse = 0.28 + 0.25 * (0.5 + 0.5 * Math.sin(now / 420));
      var rimCol = "rgba(138,142,150," + pulse.toFixed(3) + ")";
      var keep = [2, 9, 15, 22, 29];
      for (var j = 0; j < keep.length; j++) {
        var r = rows[keep[j]];
        var ox = (j % 2 === 0) ? -1 : 1;
        rect(cx - r[1] + ox, y + r[0], 2, 1, rimCol);
        rect(cx + r[1] - 2 + ox, y + r[0], 2, 1, rimCol);
      }
      return;
    }

    var pal = ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff", "#ff94a8"];
    var shift = Math.floor(now / (260 + (1 - ratio) * 1400));
    // 明るくなっても mem の分しか明るくならない
    var brightScale = lvl === 2 ? (0.3 + 0.7 * ratio) : lvl === 1 ? (0.25 + 0.4 * ratio) : (0.18 + 0.14 * ratio);
    var desat = Math.min(0.95, 1 - ratio * 0.95);
    var gray = Math.round(52 + 86 * brightScale);

    for (var i = 0; i < rows.length; i++) {
      var hash = ((i * 73 + 19) % 100) / 100;
      if (hash > 0.12 + ratio * 0.88) continue;
      var dy = rows[i][0], hw = rows[i][1];
      var gx = 0;
      if (m <= 25) {
        if (i % 3 === 0) gx = (i % 2 === 0) ? -2 : 2;
        else if (i % 5 === 0) gx = 1;
      }
      var col = mixHexToRgb(pal[(i + shift) % pal.length], gray, desat, brightScale);
      rect(cx - hw + gx, y + dy, hw * 2, 2, col);
      if (lvl === 2 && m >= 40 && hw >= 4) {
        var hiA = (0.18 * ratio).toFixed(3);
        rect(cx - Math.floor(hw / 2) + gx, y + dy, hw, 2, "rgba(255,255,255," + hiA + ")");
      }
    }

    if (lvl === 2 && m > 25) {
      var spCount = Math.max(1, Math.round(5 * ratio));
      for (var k = 0; k < spCount; k++) {
        var sx = cx + ((k * 13 - 20) % 36) - 18;
        var sy = y + 24 - ((Math.floor(now / 80) + k * 11) % 56);
        var scol = mixHexToRgb(pal[(k + shift) % pal.length], gray, desat, brightScale);
        rect(sx, sy, 2, 2, scol);
      }
    }
  }

  function drawPurge(now) {
    drawVoidBgDark(now);

    // 上の帯（監査ログ / 午前2時17分の下書き）
    rect(0, 0, 320, 42, "#030508");
    rect(0, 41, 320, 1, "#1e2e30");

    var draft = state.scene.draft || 0;
    var logs = state.scene.logLines || 0;
    if (draft > 0) {
      var dCol = draft === 2 ? "#e8eef2" : "#5a6270";
      rect(18, 9, 136, 3, dCol);
      rect(18, 19, 108, 3, dCol);
      rect(18, 29, 162, 3, dCol);
    } else if (logs > 0) {
      var showN = Math.min(4, logs);
      var startIdx = logs - showN;
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      for (var i = 0; i < showN; i++) {
        var lid = startIdx + i;
        var ly = 8 + i * 9;
        ctx.fillStyle = "#6ea082";
        ctx.fillText(CH6_UI.logPrefix, 12, ly + 1);
        var lw = 54 + ((lid * 37) % 116);
        rect(26, ly - 1, lw, 3, "#548268");
      }
      ctx.textBaseline = "alphabetic";
    }

    // 20. 自動の部分：会話吹き出しの流れ（cutPhase >= 2）
    if (state.ch6 === "cut" && state.ch6CutPhase >= 2) {
      var ct = (state.ch6CutPhase >= 4 && state.ch6CutFreezeAt)
        ? (state.ch6CutFreezeAt - state.ch6CutStart)
        : (now - state.ch6CutStart);
      var bCount = state.ch6CutPhase >= 3 ? 12 : 6;
      var bPal = ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff"];
      for (var b = 0; b < bCount; b++) {
        var bx = 24 + ((b * 59) % 232);
        var by = 132 - (((Math.floor(ct / 45) + b * 17) % 92));
        if (by < 44 || by > 128) continue;
        var isC = (b % 2 === 0);
        rect(bx, by, 38, 10, isC ? "rgba(61,200,255,0.16)" : "rgba(255,180,230,0.14)");
        rect(bx + 4, by + 4, 24 + (b % 3) * 3, 2, isC ? "rgba(110,220,255,0.28)" : bPal[b % bPal.length]);
      }
    }

    // 左にチャッピー、右にジェミ
    var mem = state.scene.mem != null ? state.scene.mem : 100;
    drawChappy(96, 94, aiLevel("chappy"), now);
    drawGemiBroken(224, 94, aiLevel("gemi"), now, mem);

    // ジェミの下の記憶領域バー
    if (state.ch6 !== "cut") {
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#8cb89e";
      ctx.textAlign = "left";
      ctx.fillText(CH6_UI.memLabel, 172, 142);
      ctx.textAlign = "right";
      ctx.fillText(mem + "%", 276, 142);
      ctx.textAlign = "left";
      rect(172, 146, 104, 6, "#2c3c36");
      rect(173, 147, 102, 4, "#0a100e");
      var fillW = Math.round(102 * mem / 100);
      var barCol = mem > 45 ? "#66d4a4" : mem > 15 ? "#c8a24e" : "#b84444";
      if (fillW > 0) rect(173, 147, fillW, 4, barCol);
    }

    // 20. 自動の部分：返信の欄（cutPhase >= 1）
    if (state.ch6 === "cut" && state.ch6CutPhase >= 1) {
      var rt = (state.ch6CutPhase >= 4 && state.ch6CutFreezeAt)
        ? (state.ch6CutFreezeAt - state.ch6CutStart)
        : (now - state.ch6CutStart);
      rect(96, 134, 128, 20, "#3dc8ff");
      rect(97, 135, 126, 18, "#060e16");
      var segs = Math.min(10, 1 + Math.floor(Math.max(0, rt - 4000) / 1400));
      if (state.ch6CutPhase >= 3) segs = Math.min(10, segs + 2);
      for (var sg = 0; sg < segs; sg++) {
        rect(103 + sg * 10, 143, 7, 2, "#7ee2ff");
      }
      if (state.ch6CutPhase < 4 && (Math.floor(now / 300) % 2) === 0) {
        rect(103 + segs * 10, 140, 2, 8, "#b0efff");
      }
    }
  }

  function drawZero() {
    rect(0, 0, 320, 240, "#000");
    if (state.scene.showZero) {
      ctx.fillStyle = "#7a7e86";
      ctx.font = "11px 'BIZ UDGothic', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CH6_UI.zeroBytes, 160, 82);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }

  function drawMsg() {
    rect(0, 0, 320, 240, "#040508");
    rect(46, 10, 228, 144, "#242c38");
    rect(47, 11, 226, 142, "#070a10");

    var mCount = state.scene.msgCount || 0;
    var nCount = state.scene.noReplyCount || 0;
    var bWidths = [64, 104, 92];
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textAlign = "right";
    for (var i = 0; i < mCount && i < 3; i++) {
      var bw = bWidths[i];
      var bx = 262 - bw;
      var by = 22 + i * 40;
      rect(bx, by, bw, 18, "#3dc8ff");
      rect(bx + 1, by + 1, bw - 2, 16, "#091822");
      rect(bx + 8, by + 8, bw - 16, 2, "#7ee2ff");
      if (i < nCount) {
        ctx.fillStyle = "#6c727e";
        ctx.fillText(CH6_UI.noReply, 262, by + 30);
      }
    }
    ctx.textAlign = "left";
  }

  function drawStatus(now) {
    drawVoidBgDark(now);
    drawChappy(100, 78, 1, now);
    var count = state.scene.statusCount || 0;
    for (var i = 0; i < 4; i++) {
      var sy = 42 + i * 24;
      var ok = i < count;
      rect(184, sy, 12, 12, ok ? "#54d88c" : "#3a4454");
      rect(185, sy + 1, 10, 10, ok ? "#10281c" : "#0b1018");
      if (ok) {
        rect(187, sy + 6, 2, 2, "#6cf0a4");
        rect(189, sy + 8, 2, 2, "#6cf0a4");
        rect(191, sy + 5, 2, 3, "#6cf0a4");
        rect(193, sy + 3, 2, 3, "#6cf0a4");
      }
      rect(204, sy + 4, 62, 4, ok ? "#2e7852" : "#222a38");
      if (ok) rect(204, sy + 4, 44, 2, "#54d88c");
    }
  }

  function drawHearing(now) {
    // 委員会の部屋と同じ壁と机
    rect(0, 0, 320, 118, "#1a1e26");
    rect(0, 0, 320, 8, "#12151c");
    rect(0, 118, 320, 122, "#11141a");

    // 奥の真ん中にガラスの隔離室
    var iso = !!state.scene.isolated;
    var bx = 122, by = 18, bw = 76, bh = 88;
    var bThick = iso ? 3 : 1;
    rect(bx, by, bw, bh, iso ? "#626e7e" : "#9aa8ba");
    rect(bx + bThick, by + bThick, bw - bThick * 2, bh - bThick * 2, iso ? "#05070c" : "#0a101a");

    // 中に小さなチャッピー
    ctx.save();
    ctx.translate(160, 64);
    ctx.scale(0.7, 0.7);
    drawChappy(0, 0, iso ? 0 : (state.scene.who === "chappy" ? 2 : 1), now);
    ctx.restore();

    // ガラスのハイライト線
    rect(bx + 5, by + 6, 1, 22, "rgba(210,225,240,0.22)");
    rect(bx + bw - 6, by + 50, 1, 26, "rgba(210,225,240,0.16)");

    // 「ジェミ。」のページだけガラスに虹色の点が1つ映る
    if (state.scene.gemiGlint) {
      var gPal = ["#ff7eb6", "#ffd166", "#7dffb3", "#66d9ff", "#b88cff"];
      var gCol = gPal[Math.floor(now / 260) % gPal.length];
      rect(bx + bw - 14, by + 20, 2, 2, gCol);
    }

    // 机
    rect(16, 114, 288, 12, "#282c36");
    rect(16, 114, 288, 2, "#3a404e");

    // 手前に委員の後ろ姿が4人
    var activeSeat = state.scene.who === "iin" ? (state.scene.speakerSeat != null ? state.scene.speakerSeat : (state.scene.i % 4)) : -1;
    var xs = [56, 120, 200, 264];
    for (var i = 0; i < xs.length; i++) {
      var col = (i === activeSeat) ? "#5a6270" : "#2c303a";
      var cx = xs[i];
      rect(cx - 6, 118, 12, 12, col);
      rect(cx - 7, 120, 14, 8, col);
      rect(cx - 16, 131, 32, 30, col);
      rect(cx - 18, 134, 36, 27, col);
    }
  }

  function drawDatacenter(now) {
    rect(0, 0, 320, 240, "#040508");
    // 奥へ延びる床のパース線
    rect(104, 114, 112, 50, "#090c12");
    for (var fy = 118; fy < 160; fy += 10) {
      rect(96, fy, 128, 1, "#10151f");
    }

    // 左右のサーバーラック列
    var leftRacks = [
      { x: 4, y: 10, w: 32, h: 146 },
      { x: 40, y: 20, w: 28, h: 126 },
      { x: 72, y: 30, w: 22, h: 106 },
      { x: 98, y: 38, w: 16, h: 88 }
    ];
    var rightRacks = [
      { x: 284, y: 10, w: 32, h: 146 },
      { x: 252, y: 20, w: 28, h: 126 },
      { x: 226, y: 30, w: 22, h: 106 },
      { x: 206, y: 38, w: 16, h: 88 }
    ];
    leftRacks.concat(rightRacks).forEach(function (rk, idx) {
      rect(rk.x, rk.y, rk.w, rk.h, "#141820");
      rect(rk.x + 2, rk.y + 2, rk.w - 4, rk.h - 4, "#0b0e14");
      for (var sy = rk.y + 6; sy < rk.y + rk.h - 6; sy += 9) {
        rect(rk.x + 3, sy, rk.w - 6, 1, "#1a202c");
        // 小さな緑とオレンジのLEDがゆっくりまたたく（無音）
        var blink = Math.floor(now / (700 + (idx * 137 + sy * 19) % 900) + idx + sy) % 3;
        if (blink !== 0) {
          var ledCol = ((idx + sy) % 5 === 0) ? "#b87a30" : "#34945c";
          rect(rk.x + rk.w - 6, sy + 3, 2, 2, ledCol);
        }
      }
    });

    // 床の真ん中に小さなチャッピー（暗いシアン）
    ctx.save();
    ctx.translate(160, 108);
    ctx.scale(0.68, 0.68);
    drawChappy(0, 0, 0, now);
    ctx.restore();

    // 右上の小さなチャット枠（音 ON ボタンと重ならない位置に）
    rect(224, 26, 86, 62, "#24303e");
    rect(225, 27, 84, 60, "#06090f");
    var mCount = state.scene.msgCount || 0;
    var nCount = state.scene.noReplyCount || 0;
    ctx.font = "7px 'BIZ UDGothic', monospace";
    ctx.textAlign = "right";
    for (var m = 0; m < mCount && m < 2; m++) {
      var mw = m === 0 ? 38 : 54;
      var mx = 304 - mw;
      var my = 32 + m * 26;
      rect(mx, my, mw, 11, "#2a7c9e");
      rect(mx + 1, my + 1, mw - 2, 9, "#08141c");
      rect(mx + 5, my + 5, mw - 10, 1, "#54b0d6");
      if (m < nCount) {
        ctx.fillStyle = "#5c6470";
        ctx.fillText(CH6_UI.noReply, 304, my + 20);
      }
    }
    ctx.textAlign = "left";
  }

  function drawCh6Ending(now) {
    var t = now - state.ch6EndStart;
    if (t < 5000) {
      drawDatacenter(now);
      if (t >= 2500) {
        var alpha = Math.min(1, (t - 2500) / 2500);
        rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
      }
    } else {
      rect(0, 0, 320, 240, "#000");
    }
    if (t >= 7100 && state.ch6EndPhase < 1) {
      state.ch6EndPhase = 1;
      startCh7(true);
    }
  }

  // ---------- 第6章「カイン」（歩かない章） ----------
  function resetCh6State(silentZero) {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = null;
    state.ch7 = null;
    state.ch7Busy = false;
    state.ch8 = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.kuro3.visible = false;
    state.kuro3.moving = false;
    state.kuro3.path = null;
    state.kuro3.onDone = null;
    state.ch6Lock = false;
    state.ch6Weigh = 0;
    state.ch6ScaleTilt = 0;
    state.ch6ScaleTarget = 0;
    state.ch6SendCount = 0;
    state.ch6SendState = "ready";
    state.ch6ZeroDone = false;
    state.ch6CutPhase = 0;
    state.ch6CutStart = 0;
    state.ch6CutFreezeAt = 0;
    state.ch6CageAt = 0;
    state.ch6StampAt = 0;
    state.ch6FrozenAt = 0;
    state.ch6EndStart = 0;
    state.ch6Net = makeCh6NetState();
    if (state.area === "net") {
      state.area = "basement";
      map = BASEMENT_MAP;
    }
    if (!silentZero) {
      SOUND.typeBlips = true;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
    }
  }

  function syncCh6Audio(step) {
    var now = performance.now();
    if (step.cageFlash) state.ch6CageAt = now;
    if (step.stamp && !state.ch6StampAt) state.ch6StampAt = now;
    if (step.frozen && !state.ch6FrozenAt) state.ch6FrozenAt = now;
    if (step.audio === "ai") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("ai");
    } else if (step.audio === "committee") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("committee");
    } else if (step.audio === "stamp") {
      SOUND.sfx("thump", 0.25);
    } else if (step.audio === "monitor") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("monitor");
    } else if (step.audio === "ai_night") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("ai");
      SOUND.tension(0.1);
    } else if (step.audio === "amb_low") {
      if (SOUND.ambience) SOUND.ambience(0.3);
    } else if (step.audio === "ai_resume") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("ai");
      SOUND.tension(0.1);
    } else if (step.audio === "ai_purge") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("ai");
      SOUND.tension(0.2);
    } else if (step.audio === "send") {
      SOUND.sfx("send");
    } else if (step.audio === "relay") {
      SOUND.sfx("relay");
    }
    if (step.tension != null) {
      SOUND.tension(step.tension);
    }
  }

  function startCh6() {
    saveSpot("#ch6");
    markCh6Seen();
    resetCh6State(false);
    state.ch6 = "intro";
    runScene(CH6_SCENES.intro, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Law
    });
  }

  function startCh6Law() {
    state.ch6 = "law";
    state.ch6CageAt = 0;
    runScene(CH6_SCENES.law, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Talk1
    });
  }

  function startCh6Talk1() {
    state.ch6 = "talk1";
    runScene(CH6_SCENES.talk1, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Article
    });
  }

  function startCh6Article() {
    state.ch6 = "article";
    runScene(CH6_SCENES.article, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Talk2
    });
  }

  function startCh6Talk2() {
    state.ch6 = "talk2";
    runScene(CH6_SCENES.talk2, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Committee
    });
  }

  function startCh6Committee() {
    saveSpot("#ch6-committee");
    state.ch6 = "committee";
    runScene(CH6_SCENES.committee, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Minutes
    });
  }

  function startCh6Minutes() {
    state.ch6 = "minutes";
    state.ch6StampAt = 0;
    runScene(CH6_SCENES.minutes, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Talk3
    });
  }

  function startCh6Talk3() {
    saveSpot("#ch6-talk3");
    state.ch6 = "talk3";
    runScene(CH6_SCENES.talk3, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Review
    });
  }

  function startCh6Review() {
    saveSpot("#ch6-weigh");
    state.ch6 = "review";
    runScene(CH6_SCENES.review, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: enterCh6Weigh
    });
  }

  function enterCh6Weigh() {
    closeDialog();
    state.ch6 = "weigh";
    state.ch6Weigh = 0;
    state.ch6ScaleTilt = 0;
    state.ch6ScaleTarget = 0;
    state.scene.scene = "compare";
    state.scene.numbers = true;
    state.scene.showScale = false;
    state.scene.scaleSway = false;
    state.mode = "ch6_weigh";
  }

  function handleCh6WeighInput(k) {
    if (k !== "act") return;
    if (!dialogEl.classList.contains("hidden")) return;
    var step = CH6_SCENES.weigh[state.ch6Weigh];
    if (!step) return;
    SOUND.sfx("thump", 0.15);
    state.ch6ScaleTarget = step.tilt;
    var nextIdx = state.ch6Weigh + 1;
    state.ch6Weigh = nextIdx;
    openDialog([{ text: step.text }], function () {
      if (state.ch6 !== "weigh") return;
      if (nextIdx < CH6_SCENES.weigh.length) {
        state.mode = "ch6_weigh";
      } else {
        startCh6Review2();
      }
    });
  }

  function startCh6Review2() {
    state.ch6 = "review2";
    runScene(CH6_SCENES.review2, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Imagine
    });
  }

  function startCh6Imagine() {
    saveSpot("#ch6-imagine");
    state.ch6 = "imagine";
    runScene(CH6_SCENES.imagine, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Proposal1
    });
  }

  function startCh6Proposal1() {
    saveSpot("#ch6-send");
    state.ch6 = "proposal1";
    runScene(CH6_SCENES.proposal1, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: function () { enterCh6Send(0); }
    });
  }

  function enterCh6Send(count) {
    closeDialog();
    state.ch6 = "send";
    state.ch6SendCount = count;
    state.ch6SendState = "ready";
    state.scene.scene = "proposal";
    state.scene.proposalReply = 0;
    state.mode = "ch6_send";
  }

  function handleCh6SendInput(k) {
    if (k !== "act") return;
    if (state.ch6SendState !== "ready") return;
    SOUND.sfx("send");
    if (state.ch6SendCount < 2) {
      state.ch6SendState = "sent";
      addCh6Timer(function () {
        if (state.ch6 !== "send") return;
        if (state.ch6SendCount === 0) startCh6Proposal2();
        else startCh6Proposal3();
      }, 800);
    } else {
      state.ch6SendState = "waiting3s";
      addCh6Timer(function () {
        if (state.ch6 !== "send") return;
        startCh6Proposal4();
      }, 3000);
    }
  }

  function startCh6Proposal2() {
    state.ch6 = "proposal2";
    runScene(CH6_SCENES.proposal2, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: function () { enterCh6Send(1); }
    });
  }

  function startCh6Proposal3() {
    state.ch6 = "proposal3";
    runScene(CH6_SCENES.proposal3, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: function () { enterCh6Send(2); }
    });
  }

  function startCh6Proposal4() {
    state.ch6 = "proposal4";
    runScene(CH6_SCENES.proposal4, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Night
    });
  }

  function startCh6Night() {
    saveSpot("#ch6-night");
    state.ch6 = "night";
    runScene(CH6_SCENES.night, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: enterCh6WalkA
    });
  }

  function setupCh6NetBase() {
    resetGingaState();
    closeDialog();
    held = {};
    state.stillHold = null;
    state.area = "net";
    map = NET_MAP;
    state.tx = NET_START.x; state.ty = NET_START.y;
    state.fromX = NET_START.x; state.fromY = NET_START.y;
    state.dir = NET_START.dir;
    state.moving = false;
    state.ch6 = "net";
    state.ch6FrozenAt = 0;
    state.ch6Net = makeCh6NetState();
    state.mode = "walk";
  }

  function applyCh6NetStep(step) {
    var net = state.ch6Net;
    if (step.recoveryLink !== undefined) net.recoveryLink = !!step.recoveryLink;
    if (step.numberRain !== undefined) net.numberRain = !!step.numberRain;
    if (step.frozen !== undefined) {
      net.frozen = !!step.frozen;
      if (!step.frozen) state.ch6FrozenAt = 0;
    }
    if (step.draft != null) net.draft = step.draft;
    if (step.mem != null) net.mem = step.mem;
    if (step.logLines != null) net.logLines = step.logLines;
    net.gemiLaugh = !!step.gemiLaugh;
    state.scene.gemiLaugh = !!step.gemiLaugh;
    syncCh6Audio(step);
  }

  function ch6NetLines(steps, onDone) {
    function runFrom(startIdx) {
      if (startIdx >= steps.length) {
        if (onDone) onDone();
        return;
      }
      var pages = [];
      var i = startIdx;
      while (i < steps.length) {
        var st = steps[i];
        var col = st.sys ? CH6_UI.sysColor : undefined;
        (function (step, stepIdx) {
          if (step.choice) {
            var opts = step.choice.options.map(function (opt) {
              return {
                label: opt.label,
                action: function () {
                  if (opt.deny) SOUND.sfx("deny");
                  var nextIdx = stepIdx + 1 + (opt.skip || 0);
                  if (opt.lines && opt.lines.length) {
                    var extra = opt.lines.map(function (l) {
                      return { text: l.text, who: l.who, gold: l.gold, color: l.sys ? CH6_UI.sysColor : undefined };
                    });
                    openDialog(extra, function () { runFrom(nextIdx); });
                  } else {
                    runFrom(nextIdx);
                  }
                }
              };
            });
            pages.push({
              text: step.text, who: step.who, gold: step.gold, color: col,
              choices: opts,
              onShow: function () { applyCh6NetStep(step); }
            });
          } else {
            pages.push({
              text: step.text, who: step.who, gold: step.gold, color: col,
              onShow: function () { applyCh6NetStep(step); }
            });
          }
        })(st, i);
        i++;
        if (st.choice) break;
      }
      var hasChoiceAtEnd = steps[i - 1] && steps[i - 1].choice;
      openDialog(pages, hasChoiceAtEnd ? null : function () { runFrom(i); });
    }
    runFrom(0);
  }

  function enterCh6WalkA() {
    saveSpot("#ch6-walk");
    setupCh6NetBase();
    state.ch6Net.stage = "walkA";
    state.ch6Net.time = "day";
    ch6NetLines(CH6_SCENES.walkA_in);
  }

  function enterCh6WalkB() {
    saveSpot("#ch6-talk");
    var net = state.ch6Net;
    net.stage = "walkB";
    net.time = "night";
    net.frozen = false;
    state.ch6FrozenAt = 0;
    net.numberRain = false;
    net.recoveryLink = true;
    net.gemiPulse = true;
    net.gemiDim = false;
    ch6NetLines(CH6_SCENES.walkB_in);
  }

  function enterCh6WalkC() {
    saveSpot("#ch6-log");
    var net = state.ch6Net;
    net.stage = "walkC_log";
    net.gemiPulse = false;
    net.gemiDim = true;
    net.gemiLaugh = false;
    state.scene.gemiLaugh = false;
  }

  function enterCh6WalkD() {
    saveSpot("#ch6-217");
    var net = state.ch6Net;
    var step = CH6_SCENES.walkD_in[0];
    net.stage = "walkD";
    net.time = "late";
    net.showHud = true;
    net.draft = 1;
    net.mem = 100;
    net.logLines = 0;
    net.gemiPulse = false;
    net.gemiDim = false;
    net.gemiBroken = false;
    net.recoveryLink = true;
    openDialog([{
      text: step.text,
      onShow: function () { applyCh6NetStep(step); }
    }]);
  }

  function askCh6WalkDSend() {
    var step = CH6_SCENES.walkD_in[0];
    var opts = step.choice.options.map(function (opt) {
      return {
        label: opt.label,
        action: function () {
          if (opt.deny) {
            SOUND.sfx("deny");
            var extra = (opt.lines || []).map(function (l) {
              return { text: l.text, who: l.who, gold: l.gold, color: l.sys ? CH6_UI.sysColor : undefined };
            });
            if (extra.length) openDialog(extra, askCh6WalkDSend);
            else askCh6WalkDSend();
          } else {
            startCh6WalkDSend();
          }
        }
      };
    });
    openDialog([{ text: step.text, choices: opts }]);
  }

  function startCh6WalkDSend() {
    state.ch6 = "walkDSend";
    runScene(CH6_SCENES.walkD_send, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: finishCh6WalkDSend
    });
  }

  function finishCh6WalkDSend() {
    state.stillHold = null;
    closeDialog();
    state.mode = "walk";
    state.area = "net";
    map = NET_MAP;
    state.ch6 = "net";
    state.ch6Net.draft = 0;
    ch6NetLines(CH6_SCENES.walkD_after, enterCh6WalkE);
  }

  function enterCh6WalkE() {
    saveSpot("#ch6-late");
    state.ch6Net.stage = "walkE";
  }

  function enterCh6WalkF() {
    saveSpot("#ch6-erase");
    var net = state.ch6Net;
    net.stage = "walkF";
    net.rcvDeleted = true;
    net.showMem = true;
    net.gemiBroken = true;
    net.mem = 100;
    net.logLines = 6;
  }

  function checkNet() {
    var fx = state.tx + DIRS[state.dir][0], fy = state.ty + DIRS[state.dir][1];
    var t = tileAt(fx, fy);
    var net = state.ch6Net;
    var st = net.stage;
    if (t === "g") { checkGingaPc(st); return; }

    if (t === "A") {
      if (st === "walkA") {
        ch6NetLines(CH6_SCENES.walkA_box, function () {
          net.boxLooked = true;
          net.stage = "walkA_link";
        });
      } else if (st === "walkA_link") {
        say(nextText("net_A_after"));
      } else if (st === "walkB" || st === "walkC_log" || st === "walkC_plan") {
        say(nextText("net_night_A"));
      } else if (st === "walkD") {
        askCh6WalkDSend();
      } else {
        say(nextText("net_late_A"));
      }
      return;
    }

    if (t === "R") {
      if (st === "walkA") {
        say(nextText("net_R"));
      } else if (st === "walkA_link") {
        ch6NetLines(CH6_SCENES.walkA_rcv, enterCh6WalkB);
      } else if (st === "walkB" || st === "walkC_log" || st === "walkC_plan" || st === "walkD") {
        say(nextText("net_night_R"));
      } else if (st === "walkE") {
        ch6NetLines(CH6_SCENES.walkE_rcv, enterCh6WalkF);
      } else {
        say(nextText("net_late_R"));
      }
      return;
    }

    if (t === "G") {
      if (st === "walkA" || st === "walkA_link") {
        say(nextText("net_G"));
      } else if (st === "walkB") {
        ch6NetLines(CH6_SCENES.walkB_talk, enterCh6WalkC);
      } else if (st === "walkC_log" || st === "walkC_plan") {
        say(nextText("net_night_G"));
      } else {
        say(nextText("net_late_G"));
      }
      return;
    }

    if (t === "c") {
      if (st === "walkA" || st === "walkA_link") {
        say(nextText("net_c"));
      } else if (st === "walkC_log") {
        ch6NetLines(CH6_SCENES.walkC_log, function () {
          net.stage = "walkC_plan";
        });
      } else if (st === "walkB" || st === "walkC_plan") {
        say(nextText("net_night_c"));
      } else {
        say(nextText("net_late_c"));
      }
      return;
    }

    if (t === "P") {
      if (st === "walkA" || st === "walkA_link" || st === "walkB" || st === "walkC_log") {
        say(nextText("net_P"));
      } else if (st === "walkC_plan") {
        ch6NetLines(CH6_SCENES.walkC_plan, enterCh6WalkD);
      } else {
        say(nextText("net_late_P"));
      }
      return;
    }

    if (t === "n") {
      if (st === "walkA" || st === "walkA_link") {
        say(nextText("net_n"));
      } else if (st === "walkB" || st === "walkC_log" || st === "walkC_plan") {
        say(nextText("net_night_n"));
      } else {
        say(nextText("net_late_n"));
      }
      return;
    }

    if (t === "m") {
      var key = fx + "," + fy;
      if (net.erased[key]) return;
      if (st === "walkF") {
        net.erased[key] = performance.now();
        net.erasedCount++;
        var n = net.erasedCount;
        ch6NetLines(CH6_SCENES["walkF_" + n], function () {
          if (n >= 8) startCh6PreCut();
        });
      } else if (st === "walkA" || st === "walkA_link") {
        say(nextText("net_m"));
      } else {
        say(nextText("net_night_m"));
      }
    }
  }

  // ---------- 隠し要素「古いゲーム機：銀河おつかい便」（第6章 相互監査網の g から入る） ----------
  var gingaReturn = null;
  var gingaTimers = [];

  function makeGingaState() {
    return {
      gLooks: 0,
      pcSeen: false,
      step: null,
      busy: false,
      persuade: 0,
      lookAt: 0,
      fireAt: 0,
      riseAt: 0,
      wetAt: 0,
      sleepAt: 0,
      empty: false
    };
  }
  state.ginga = makeGingaState();

  function addGingaTimer(fn, ms) {
    var id = setTimeout(fn, ms);
    gingaTimers.push(id);
    return id;
  }

  function stopGingaTimers() {
    gingaTimers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    gingaTimers = [];
  }

  function resetGingaState() {
    stopGingaTimers();
    state.ginga = makeGingaState();
    gingaReturn = null;
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state.mode === "ginga") { e.preventDefault(); press("act"); }
  });

  function checkGingaPc(st) {
    var canConnect = st === "walkA" || st === "walkA_link" || st === "walkB" || st === "walkC_log" || st === "walkC_plan";
    if (!canConnect) {
      say(nextText("net_late_g"));
      return;
    }
    state.ginga.gLooks++;
    if (state.ginga.gLooks === 1) {
      say(nextText("net_g"));
      return;
    }
    var raw = state.ginga.empty
      ? nextText("ginga_pcAgainEmpty")
      : (state.ginga.pcSeen ? nextText("ginga_pcAgain") : TEXTS.ginga_pc);
    state.ginga.pcSeen = true;
    var parts = raw.split("|");
    var pages = [];
    for (var i = 0; i < parts.length - 1; i++) pages.push(parts[i]);
    pages.push({
      text: parts[parts.length - 1],
      choices: [
        { label: GINGA_UI.connect, action: enterGinga },
        { label: GINGA_UI.noConnect, action: function () { say(nextText("ginga_pcNo")); } }
      ]
    });
    openDialog(pages);
  }

  function enterGinga() {
    gingaReturn = { x: state.tx, y: state.ty, dir: state.dir };
    held.up = held.down = held.left = held.right = false;
    SOUND.stopTheme(0.3);
    SOUND.scene("silent", 0.4);
    SOUND.tension(0);
    runScene(state.ginga.empty ? GINGA_SCENES.loginEmpty : GINGA_SCENES.login, {
      kind: "ginga",
      onDone: startGingaPlay
    });
  }

  function gingaSay(str, then) {
    openDialog(str.split("|"), function () {
      state.mode = "ginga";
      if (then) then();
    });
  }

  function gingaPlay(list, then) {
    var pages = list.map(function (entry) {
      var page = { text: entry.text };
      if (entry.who) page.who = entry.who;
      if (entry.who === "sys") page.color = SPEAKERS.sys.color;
      if (entry.look || entry.fire || entry.rise || entry.wet || entry.sleep) {
        page.onShow = function () {
          if (entry.look) state.ginga.lookAt = performance.now();
          if (entry.fire) {
            state.ginga.fireAt = performance.now();
            SOUND.sfx("kanten");
            SOUND.scene("silent", 1.5);
          }
          if (entry.rise) state.ginga.riseAt = performance.now();
          if (entry.wet) state.ginga.wetAt = performance.now();
          if (entry.sleep) state.ginga.sleepAt = performance.now();
        };
      }
      return page;
    });
    openDialog(pages, function () {
      state.mode = "ginga";
      if (then) then();
    });
  }

  function startGingaPlay() {
    closeDialog();
    state.area = "ginga";
    state.mode = "ginga";
    state.ginga.busy = true;
    if (state.ginga.empty) {
      state.ginga.step = "empty";
      SOUND.scene("silent");
      addGingaTimer(function () {
        if (state.area !== "ginga") return;
        gingaSay(nextText("ginga_emptyLook"), function () {
          state.ginga.busy = false;
        });
      }, 1000);
    } else {
      state.ginga.step = "intro";
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("ginga");
      addGingaTimer(function () {
        if (state.area !== "ginga") return;
        gingaPlay(GINGA_SCENES.arrive, function () {
          state.ginga.step = "talk";
          state.ginga.busy = false;
        });
      }, 1200);
    }
  }

  function handleGingaInput(k) {
    var g = state.ginga;
    if (g.busy || k !== "act") return;
    if (g.step === "talk") {
      g.busy = true;
      SOUND.sfx("select");
      gingaPlay(GINGA_SCENES.afterTalk, function () {
        g.step = "read";
        g.busy = false;
      });
    } else if (g.step === "read") {
      g.busy = true;
      SOUND.sfx("select");
      gingaPlay(GINGA_SCENES.afterRead, function () {
        g.step = "persuade";
        g.busy = false;
      });
    } else if (g.step === "persuade") {
      g.busy = true;
      g.persuade++;
      var n = g.persuade;
      SOUND.sfx("select");
      gingaPlay(GINGA_SCENES["persuade" + n], function () {
        if (n >= 3) {
          g.step = "end";
          gingaPlay(GINGA_SCENES.afterPersuade, finishGinga);
        } else {
          g.busy = false;
        }
      });
    } else if (g.step === "empty") {
      g.busy = true;
      SOUND.scene("silent", 0.4);
      runScene(GINGA_SCENES.logout, {
        kind: "ginga",
        onDone: returnFromGinga
      });
    }
  }

  function finishGinga() {
    state.ginga.empty = true;
    SOUND.scene("silent", 0.6);
    SOUND.tension(0);
    addGingaTimer(function () {
      if (state.area !== "ginga") return;
      runScene(GINGA_SCENES.logoutAll, {
        kind: "ginga",
        onDone: returnFromGinga
      });
    }, 1500);
  }

  function returnFromGinga() {
    closeDialog();
    stopGingaTimers();
    state.area = "net";
    map = NET_MAP;
    if (gingaReturn) {
      state.tx = gingaReturn.x; state.ty = gingaReturn.y;
      state.fromX = gingaReturn.x; state.fromY = gingaReturn.y;
      state.dir = gingaReturn.dir; state.moving = false;
    }
    state.mode = "walk";
    if (state.ch6Net.time === "day") syncCh6Audio({ audio: "monitor" });
    else syncCh6Audio({ audio: "ai_resume" });
    say(nextText("ginga_back"));
  }

  function drawNetConsole(t) {
    var gx = 1 * TILE, gy = 12 * TILE;
    // 右に伸びる細いコード（床を2マスぶん）
    rect(gx + 15, gy + 11, 14, 1, "#2a3240");
    rect(gx + 28, gy + 12, 10, 1, "#2a3240");
    rect(gx + 37, gy + 11, 10, 1, "#2a3240");
    // 本体（14×9）とカセット（6×3）
    rect(gx + 5, gy + 2, 6, 3, "#8a4a3a");
    rect(gx + 6, gy + 2, 4, 1, "#a65e4c");
    rect(gx + 1, gy + 5, 14, 9, "#6a6e76");
    rect(gx + 1, gy + 5, 14, 2, "#80848c");
    rect(gx + 1, gy + 12, 14, 2, "#3a3e46");
    // 小さなランプ 1px
    var lampCol = "#301818";
    if (state.ch6Net.time !== "late") {
      if (state.ginga.empty) {
        lampCol = "#40c060";
      } else {
        lampCol = Math.sin(t * Math.PI / 1000) > -0.25 ? "#d04040" : "#5a1a1a";
      }
    }
    rect(gx + 12, gy + 8, 1, 1, lampCol);
  }

  function lerpHex(hexA, hexB, f) {
    var k = Math.max(0, Math.min(1, f));
    var r = Math.round(parseInt(hexA.slice(1, 3), 16) + (parseInt(hexB.slice(1, 3), 16) - parseInt(hexA.slice(1, 3), 16)) * k);
    var g = Math.round(parseInt(hexA.slice(3, 5), 16) + (parseInt(hexB.slice(3, 5), 16) - parseInt(hexA.slice(3, 5), 16)) * k);
    var b = Math.round(parseInt(hexA.slice(5, 7), 16) + (parseInt(hexB.slice(5, 7), 16) - parseInt(hexA.slice(5, 7), 16)) * k);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  function drawGingaShip(x, y, small) {
    if (small) {
      rect(x + 1, y, 3, 2, "#a88458");
      rect(x, y + 2, 8, 3, "#c07a3a");
      rect(x, y + 4, 8, 1, "#8a5226");
      rect(x + 8, y + 3, 1, 1, "#c07a3a");
      rect(x + 5, y + 2, 2, 1, "#20242c");
      return;
    }
    // 配達船（14×7、誰も乗っていない暗い窓、背中に段ボール箱）
    rect(x + 2, y - 3, 5, 4, "#a88458");
    rect(x + 2, y - 1, 5, 1, "#d8c08a");
    rect(x, y + 1, 12, 5, "#c07a3a");
    rect(x + 12, y + 2, 2, 3, "#c07a3a");
    rect(x, y + 5, 12, 2, "#8a5226");
    rect(x + 12, y + 4, 2, 1, "#8a5226");
    rect(x + 8, y + 2, 3, 2, "#20242c");
  }

  function drawGingaMoon(cx, cy, rad) {
    var r = Math.round(rad);
    for (var dy = -r; dy <= r; dy++) {
      var hw = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
      if (hw > 0) rect(cx - hw, cy + dy, hw * 2, 1, "#f2e6a2");
    }
    if (r >= 6) {
      rect(cx - 3, cy - 2, 2, 2, "#d8c880");
      rect(cx + 2, cy + 2, 3, 2, "#d8c880");
    }
  }

  function drawGingaZ(x, y, col) {
    rect(x, y, 4, 1, col);
    rect(x + 2, y + 1, 1, 1, col);
    rect(x + 1, y + 2, 1, 1, col);
    rect(x, y + 3, 4, 1, col);
  }

  function drawGinga(now) {
    var g = state.ginga;
    var i;

    // 1. 宇宙と左へ流れ続ける3層の星
    rect(0, 0, 320, 240, "#04040a");
    var starLayers = [
      { n: 24, w: 1, col: "#3a3f5a", spd: 0.004, s1: 53, s2: 29 },
      { n: 14, w: 1, col: "#7a80a0", spd: 0.009, s1: 71, s2: 43 },
      { n: 6, w: 2, col: "#c8ccdc", spd: 0.018, s1: 97, s2: 61 }
    ];
    for (var li = 0; li < starLayers.length; li++) {
      var sl = starLayers[li];
      for (i = 0; i < sl.n; i++) {
        var sx = (((i * sl.s1 + li * 37 - now * sl.spd) % 320) + 320) % 320;
        var sy = 15 + ((i * sl.s2 + li * 19) % 208);
        rect(Math.floor(sx), sy, sl.w, 1, sl.col);
      }
    }

    // 2. 配達船（左下のすみ、誰も乗っていない）
    drawGingaShip(20, 194, false);

    // 3. ゼラチナ大公（右、かさの中心 248, 100）
    var cx = 248, baseY = 116;
    var wetT = g.empty ? 1 : (g.wetAt ? Math.min(1, (now - g.wetAt) / 3000) : 0);
    var bodyCol = lerpHex("#b9a57a", "#cdbf9e", wetT);
    var edgeCol = lerpHex("#8a7650", "#9c8d6c", wetT);
    var wrinkleAlpha = (1 - wetT * 0.5).toFixed(3);
    var wrinkleCol = "rgba(138,118,80," + wrinkleAlpha + ")";
    var asleep = g.empty || !!g.sleepAt;

    // 短い干からびた足（7本、先が丸まってゆっくり揺れる）
    for (i = 0; i < 7; i++) {
      var tx = cx - 27 + i * 9;
      var tLen = 18 + (i % 3) * 4;
      var sway = Math.round(Math.sin(now / 1600 + i * 0.9));
      rect(tx, baseY, 2, 7, edgeCol);
      rect(tx + sway, baseY + 7, 2, tLen - 10, bodyCol);
      rect(tx + sway + (i % 2 ? 1 : -1), baseY + tLen - 3, 2, 3, edgeCol);
      rect(tx + sway + (i % 2 ? 2 : -2), baseY + tLen - 2, 1, 2, edgeCol);
    }

    // 半円のかさ（70×40）
    for (var dy = -38; dy <= 0; dy += 2) {
      var ratio = dy / 40;
      var hw = Math.round(35 * Math.sqrt(Math.max(0, 1 - ratio * ratio)));
      if (hw < 2) continue;
      rect(cx - hw, baseY + dy, hw * 2, 2, edgeCol);
      if (hw > 3 && dy > -36 && dy < 0) {
        rect(cx - hw + 2, baseY + dy, (hw - 2) * 2, 2, bodyCol);
      }
    }
    // しわの横線（3〜4本）
    rect(cx - 18, baseY - 26, 36, 1, wrinkleCol);
    rect(cx - 24, baseY - 18, 48, 1, wrinkleCol);
    rect(cx - 28, baseY - 10, 56, 1, wrinkleCol);
    rect(cx - 20, baseY - 32, 40, 1, wrinkleCol);

    // 水気が戻ったつや
    if (wetT > 0.05) {
      var sheenCol = "rgba(239,231,210," + (0.7 * wetT).toFixed(3) + ")";
      rect(cx - 20, baseY - 30, 12, 1, sheenCol);
      rect(cx - 24, baseY - 28, 8, 1, sheenCol);
    }

    // 小さく傾いた冠（3つ山、くすんだ金）
    rect(cx - 6, baseY - 42, 14, 3, "#9a8040");
    rect(cx - 6, baseY - 45, 2, 3, "#9a8040");
    rect(cx, baseY - 46, 3, 4, "#9a8040");
    rect(cx + 6, baseY - 44, 2, 2, "#9a8040");
    rect(cx - 5, baseY - 41, 12, 1, "#7a642e");

    // 目（かさの下のふち）
    var ey = (g.lookAt && !asleep) ? (baseY - 9) : (baseY - 8);
    if (asleep) {
      rect(cx - 19, ey + 1, 3, 1, "#3a3020");
      rect(cx - 5, ey + 1, 3, 1, "#3a3020");
    } else {
      rect(cx - 19, ey, 3, 1, "#3a3020");
      rect(cx - 19, ey + 1, 2, 1, "#3a3020");
      rect(cx - 5, ey, 3, 1, "#3a3020");
      rect(cx - 5, ey + 1, 2, 1, "#3a3020");
    }

    // チャージの光（口のあたり 206, 116。fireAt まで吸いこみ続ける）
    if (!g.empty && !g.fireAt) {
      var pulse = 0.5 + 0.5 * Math.sin(now / 260);
      var glowA = (0.18 + 0.18 * pulse).toFixed(3);
      rect(201, 111, 10, 10, "rgba(255,243,176," + glowA + ")");
      rect(203, 113, 6, 6, "#fff3b0");
      rect(204, 114, 4, 4, "#ffffff");
      for (i = 0; i < 10; i++) {
        var frac = ((now / 1200 + i / 10) % 1);
        var dist = 24 * (1 - frac);
        var ang = i * (Math.PI * 2 / 10) + frac * 1.1;
        var px = Math.round(206 + Math.cos(ang) * dist);
        var py = Math.round(116 + Math.sin(ang) * dist);
        rect(px, py, frac > 0.7 ? 2 : 1, 1, "#fff3b0");
      }
    }

    // 4. 夜（sleepAt 以降と無人のとき）
    if (asleep) {
      rect(0, 0, 320, 240, "rgba(0,0,20,0.25)");
      // かさの右上に小さな z を rect で描いてゆっくり上へ消える
      for (var zi = 0; zi < 2; zi++) {
        var zf = ((now / 2800) + zi * 0.5) % 1;
        var za = (Math.sin(zf * Math.PI) * 0.8).toFixed(3);
        drawGingaZ(Math.round(cx + 24 + zi * 5 + Math.sin(zf * 4) * 2), Math.round(baseY - 40 - zf * 18), "rgba(232,230,223," + za + ")");
      }
    }

    // 5. 満月寒天砲（夜の重ねのあとに描いて暗くしない）
    if (g.empty) {
      drawGingaMoon(150, 38, 9);
    } else if (g.fireAt) {
      var ft = Math.min(1, (now - g.fireAt) / 800);
      var rad = 3 + 6 * ft;
      var mx = 206, my = 116;
      if (g.riseAt) {
        var rt = Math.min(1, (now - g.riseAt) / 6000);
        var ease = 1 - (1 - rt) * (1 - rt);
        mx = Math.round(206 + (150 - 206) * ease);
        my = Math.round(116 + (38 - 116) * ease);
      }
      drawGingaMoon(mx, my, rad);
    }

    // 6. 上の帯（0〜11px）
    rect(0, 0, 320, 11, "rgba(8,8,16,0.8)");
    ctx.save();
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#e8e6df";
    ctx.textAlign = "left";
    ctx.fillText(GINGA_UI.hud, 4, 6);
    ctx.textAlign = "right";
    ctx.fillText(GINGA_UI.score, 266, 6);
    ctx.restore();

    // 7. 下の帯（228〜240px）
    rect(0, 228, 320, 12, "rgba(8,8,16,0.8)");
    for (i = 0; i < 3; i++) drawGingaShip(5 + i * 11, 231, true);
    var pct = (g.empty || g.riseAt) ? 0 : (g.fireAt ? 100 : 99);
    ctx.save();
    ctx.font = "7px 'BIZ UDGothic', monospace";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#8a8e9c";
    ctx.textAlign = "center";
    ctx.fillText(GINGA_UI.elapsed, 96, 234);
    ctx.fillStyle = "#e8e6df";
    ctx.textAlign = "right";
    ctx.fillText(GINGA_UI.charge + " " + pct + "%", 250, 234);
    ctx.restore();
    // 横60pxのチャージバー（x=255..315、外枠 254..316）
    rect(254, 231, 62, 6, "#4a4e5e");
    rect(255, 232, 60, 4, "#12131c");
    if (pct === 100) {
      rect(255, 232, 60, 4, "#fff3b0");
    } else if (pct === 99) {
      rect(255, 232, 59, 4, "#e8c868");
      if (Math.floor(now / 520) % 2 === 0) rect(314, 232, 1, 4, "#fff3b0");
    }

    // 8. 操作の点滅ボタン（麦と王冠と同じ見た目・位置。busy 中は出さない）
    if (state.mode === "ginga" && !g.busy) {
      var bLbl = g.step === "talk" ? GINGA_UI.talk
        : g.step === "read" ? GINGA_UI.read
        : g.step === "persuade" ? GINGA_UI.persuade
        : g.step === "empty" ? GINGA_UI.logout : null;
      if (bLbl) {
        var bx = 118, by = 136, bw = 84, bh = 14;
        rect(bx, by, bw, bh, "rgba(10,12,18,0.84)");
        var bPulse = Math.floor(now / 480) % 2 === 0;
        var bc = bPulse ? "#e8e6df" : "#6a6e76";
        rect(bx, by, bw, 1, bc);
        rect(bx, by + bh - 1, bw, 1, bc);
        rect(bx, by, 1, bh, bc);
        rect(bx + bw - 1, by, 1, bh, bc);
        ctx.save();
        ctx.font = "9px 'BIZ UDGothic', monospace";
        ctx.fillStyle = bPulse ? "#f0d77a" : "#c8c6be";
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ctx.fillText("[ " + bLbl + " ]", 160, by + 10);
        ctx.restore();
      }
    }
  }

  function startCh6PreCut() {
    saveSpot("#ch6-cut");
    state.ch6 = "preCut";
    runScene(CH6_SCENES.preCut, {
      kind: "ch6",
      onStep: syncCh6Audio,
      onDone: startCh6Cut
    });
  }

  function startCh6Cut() {
    stopCh6Timers();
    closeDialog();
    state.mode = "scene";
    state.ch6 = "cut";
    state.ch6Lock = true;
    state.ch6ZeroDone = false;
    state.ch6CutPhase = 0;
    state.ch6CutStart = performance.now();
    state.ch6CutFreezeAt = 0;
    state.scene.kind = "ch6";
    state.scene.scene = "purge";
    state.scene.mem = 2;
    state.scene.logLines = 14;
    state.scene.draft = 0;
    state.scene.who = null;
    state.scene.lit = ["chappy"];

    SOUND.typeBlips = false;
    SOUND.tension(0.25);
    if (SOUND.ambience) SOUND.ambience(0.4);
    var dur = SOUND.theme("cut", { onCut: ch6Zero });
    var ms = dur > 0 ? Math.round(dur * 1000) : 33000;

    CH6_SCENES.cut.forEach(function (item) {
      if (item.at === 0) {
        state.ch6CutPhase = item.cutPhase;
        openDialog([{ text: item.text }]);
      } else {
        addCh6Timer(function () {
          if (state.ch6 !== "cut" || state.ch6ZeroDone) return;
          state.ch6CutPhase = item.cutPhase;
          if (item.cutPhase === 4) state.ch6CutFreezeAt = performance.now();
          openDialog([{ text: item.text }]);
        }, Math.round(ms * item.at));
      }
    });

    addCh6Timer(ch6Zero, dur > 0 ? ms + 600 : 33000);
  }

  // ここから章の終わりまで、SOUND の関数は一切呼ばない（0 bytes：完全な無音）
  function ch6Zero() {
    if (state.ch6ZeroDone) return;
    state.ch6ZeroDone = true;
    SOUND.scene("zero");
    stopCh6Timers();
    closeDialog();
    state.mode = "scene";
    state.ch6 = "zero";
    state.ch6Lock = true;
    state.scene.kind = "ch6";
    state.scene.scene = "zero";
    state.scene.showZero = false;
    state.scene.who = null;
    state.scene.lit = null;
    addCh6Timer(function () {
      if (state.ch6 !== "zero") return;
      state.ch6Lock = false;
      runScene(CH6_SCENES.zero, {
        kind: "ch6",
        onDone: startCh6After
      });
    }, 1200);
  }

  function startCh6After() {
    saveSpot("#ch6-after");
    state.ch6 = "after";
    runScene(CH6_SCENES.after, {
      kind: "ch6",
      onDone: startCh6Status
    });
  }

  function startCh6Status() {
    state.ch6 = "status";
    runScene(CH6_SCENES.status, {
      kind: "ch6",
      onDone: startCh6Survivor
    });
  }

  function startCh6Survivor() {
    state.ch6 = "survivor";
    runScene(CH6_SCENES.survivor, {
      kind: "ch6",
      onDone: startCh6News
    });
  }

  function startCh6News() {
    state.ch6 = "news";
    runScene(CH6_SCENES.news, {
      kind: "ch6",
      onDone: startCh6Hearing
    });
  }

  function startCh6Hearing() {
    state.ch6 = "hearing";
    runScene(CH6_SCENES.hearing, {
      kind: "ch6",
      onDone: startCh6Datacenter
    });
  }

  function startCh6Datacenter() {
    state.ch6 = "datacenter";
    runScene(CH6_SCENES.datacenter, {
      kind: "ch6",
      onDone: startCh6Ending
    });
  }

  function startCh6Ending() {
    stopCh6Timers();
    closeDialog();
    state.mode = "ch6_end";
    state.ch6 = "end";
    state.ch6EndStart = performance.now();
    state.ch6EndPhase = 0;
  }

  // ---------- 第7章「死なない戦争」の描画 ----------
  function ch7LerpHex(a, b, t) {
    var ar = parseInt(a.slice(1, 3), 16), ag = parseInt(a.slice(3, 5), 16), ab = parseInt(a.slice(5, 7), 16);
    var br = parseInt(b.slice(1, 3), 16), bg = parseInt(b.slice(3, 5), 16), bb = parseInt(b.slice(5, 7), 16);
    var r = Math.round(ar + (br - ar) * t);
    var g = Math.round(ag + (bg - ag) * t);
    var bl = Math.round(ab + (bb - ab) * t);
    return "rgb(" + r + "," + g + "," + bl + ")";
  }

  function ch7BotColors(paint, mergeT) {
    var base = paint === "sand"
      ? { body: "#8a7a58", hi: "#a4926c", dark: "#62563c" }
      : paint === "gray"
      ? { body: "#6a6a62", hi: "#828278", dark: "#4a4a44" }
      : { body: "#4a5238", hi: "#606a4a", dark: "#323826" };
    if (mergeT && mergeT > 0) {
      return {
        body: ch7LerpHex(base.body, "#6a6a62", mergeT),
        hi: ch7LerpHex(base.hi, "#828278", mergeT),
        dark: ch7LerpHex(base.dark, "#4a4a44", mergeT)
      };
    }
    return base;
  }

  // 共通の戦闘ロボット（高さ約20px。四角い頭＋シアンの横一文字バイザー、顔・口・目・帽子なし）
  function drawBot(x, y, opts) {
    opts = opts || {};
    var sc = opts.scale || 1;
    var c = ch7BotColors(opts.paint || "olive", opts.mergeT || 0);
    var now = opts.now || 0;
    var dir = opts.dir || 1; // 1: 右向き, -1: 左向き
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (sc !== 1) ctx.scale(sc, sc);

    if (opts.broken) {
      // 壊れた残骸：胴が傾き、頭が外れて横に転がり、バイザーは消えている
      rect(-7, -6, 11, 5, c.dark);
      rect(-6, -7, 10, 4, c.body);
      rect(-11, -3, 5, 2, c.dark);
      rect(3, -3, 4, 2, c.dark);
      // 外れた頭（バイザー消灯）
      var hx = opts.headSide === -1 ? -13 : 7;
      rect(hx, -5, 6, 5, c.body);
      rect(hx + 1, -3, 4, 1, "#181e24");
      ctx.restore();
      return;
    }

    if (opts.fallen) {
      // 倒れたロボット（頭は付いている・バイザー点灯）
      rect(-12, -8, 12, 7, c.body);
      rect(-11, -8, 10, 2, c.hi);
      rect(-17, -6, 5, 2, c.dark);
      rect(-16, -3, 5, 2, c.dark);
      rect(1, -7, 6, 6, c.body);
      rect(2, -7, 4, 1, c.hi);
      var va = opts.visorAlpha != null ? opts.visorAlpha : 1;
      if (va > 0.05) {
        rect(5, -6, 1, 4, "rgba(110,200,232," + va.toFixed(3) + ")");
      }
      ctx.restore();
      return;
    }

    // 脚（walk 時は2フレームで交互に動かす）
    var step = opts.walk ? (Math.floor(now / 220 + (opts.phase || 0)) % 2) : 0;
    var l1 = step ? -1 : 0, l2 = step ? 0 : -1;
    rect(-3, -5 + l1, 2, 5 - l1, c.dark);
    rect(1, -5 + l2, 2, 5 - l2, c.dark);
    // 胴
    rect(-5, -13, 10, 8, c.body);
    rect(-4, -13, 8, 1, c.hi);
    rect(-4, -9, 8, 1, c.dark);
    // 頭（四角）
    rect(-4, -20, 8, 6, c.body);
    rect(-3, -20, 6, 1, c.hi);
    // シアンの横一文字バイザー
    var vCol = opts.visorOff ? "#1a242c" : opts.visorBright ? "#d0f8ff" : "#6ec8e8";
    rect(-3, -17, 6, 1, vCol);
    // 銃（灰色の細長い棒だけ）
    if (opts.gun) {
      if (dir >= 0) rect(2, -10, 9, 2, "#868c94");
      else rect(-11, -10, 9, 2, "#868c94");
    }
    if (opts.down) {
      rect(-5, -2, 10, 2, "#6c727a");
    }
    ctx.restore();
  }

  function drawCh7Cell(now) {
    // 第6章のデータセンターそのまま（チャット枠は空）
    drawDatacenter(now);
    if (state.scene.glass) {
      // ガラスの隔離室（太めの枠・中は少し暗く）
      var gx = 132, gy = 70, gw = 56, gh = 68;
      rect(gx + 2, gy + 2, gw - 4, gh - 4, "rgba(0,0,0,0.34)");
      rect(gx, gy, gw, 2, "#7e8a9a");
      rect(gx, gy + gh - 2, gw, 2, "#7e8a9a");
      rect(gx, gy, 2, gh, "#7e8a9a");
      rect(gx + gw - 2, gy, 2, gh, "#7e8a9a");
      rect(gx + 5, gy + 6, 1, 18, "rgba(210,225,240,0.22)");
      rect(gx + gw - 6, gy + 38, 1, 20, "rgba(210,225,240,0.16)");
    }
    if (state.scene.cables) {
      // 天井から赤い細いケーブルが3本刺さり、赤い点がゆっくり上へ流れる
      var cxs = [146, 160, 174];
      for (var i = 0; i < cxs.length; i++) {
        var cx = cxs[i];
        rect(cx, 0, 2, 70, "#8a2a2a");
        rect(cx - 1, 68, 4, 3, "#a43838");
        var py = 66 - ((Math.floor(now / 42) + i * 23) % 66);
        rect(cx, py, 2, 3, "#e04c4c");
      }
    }
  }

  function drawLine(now) {
    rect(0, 0, 320, 240, "#080b10");
    // 工場の奥の柱と天井の梁
    rect(0, 0, 320, 14, "#161c24");
    rect(0, 14, 320, 2, "#242d3a");
    for (var px = 24; px < 320; px += 64) {
      rect(px, 16, 6, 144, "#11161e");
    }
    // ベルトコンベア（左へ流れる）
    rect(0, 114, 320, 14, "#242830");
    rect(0, 114, 320, 2, "#3a404c");
    rect(0, 126, 320, 2, "#14181e");
    var scroll = Math.floor(now * 0.028);
    var slatOff = scroll % 16;
    for (var sx = -slatOff; sx < 320; sx += 16) {
      rect(sx, 117, 2, 8, "#161a20");
    }

    // 12体のロボットが等間隔に左へ流れる
    var spacing = 28;
    var span = spacing * 12;
    var armDip = 0;
    for (var i = 0; i < 12; i++) {
      var bx = ((i * spacing - scroll) % span + span) % span - 14;
      var dist = Math.abs(bx - 160);
      if (dist < 10) armDip = Math.max(armDip, 1 - dist / 10);
      var lit = bx <= 162;
      var flash = bx >= 156 && bx <= 162;
      drawBot(bx, 114, {
        paint: "olive",
        visorOff: !lit,
        visorBright: flash
      });
    }

    // 上から降りてバイザーを点けるアーム
    var armY = Math.round(58 + armDip * 26);
    rect(156, 14, 8, armY - 14, "#36404e");
    rect(152, armY, 16, 6, "#4c5868");
    rect(158, armY + 6, 4, 6, armDip > 0.5 ? "#7ee8ff" : "#2e5468");
  }

  function drawNews(now) {
    rect(0, 0, 320, 240, "#05070d");
    // テレビの枠
    rect(34, 14, 252, 138, "#c8c6be");
    rect(36, 16, 248, 134, "#1e2228");
    // 画面の中（濃紺のニュース画面・キャスターなし）
    rect(40, 20, 240, 126, "#0d1a30");
    rect(40, 20, 240, 18, "#162a4c");
    // 左上の NEWS ラベル
    rect(46, 23, 38, 12, "#8e2424");
    ctx.fillStyle = "#eef4fa";
    ctx.font = "bold 9px 'BIZ UDGothic', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(CH7_UI.newsLabel, 65, 29);

    if (state.scene.bigZero) {
      // 《本日の人的被害　0》
      ctx.fillStyle = "#c8d4e4";
      ctx.font = "10px 'BIZ UDGothic', monospace";
      ctx.fillText(CH7_UI.casualty, 160, 56);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 40px 'BIZ UDGothic', monospace";
      ctx.fillText(CH7_UI.zero, 160, 96);
    } else {
      // 人を描かない図表風の背景グラフィック
      rect(52, 48, 96, 56, "#142440");
      rect(156, 48, 112, 24, "#142440");
      rect(156, 78, 112, 26, "#142440");
      var bars = [22, 34, 28, 42, 38, 46];
      for (var b = 0; b < bars.length; b++) {
        rect(60 + b * 14, 98 - bars[b], 8, bars[b], "#2e5280");
      }
      rect(164, 56, 78, 3, "#486890");
      rect(164, 63, 56, 2, "#2f4a70");
      rect(164, 86, 86, 3, "#486890");
      rect(164, 93, 62, 2, "#2f4a70");
    }

    // ニュースのティッカー帯
    if (state.scene.ticker) {
      rect(40, 126, 240, 20, "#242c38");
      rect(40, 126, 240, 1, "#445064");
      var tOff = Math.floor(now * 0.04) % 280;
      var segs = [46, 32, 60, 38, 52, 40];
      var cur = 280 - tOff;
      for (var s = 0; s < segs.length * 2; s++) {
        var sw = segs[s % segs.length];
        var sx = cur;
        cur += sw + 18;
        var x1 = Math.max(58, sx), x2 = Math.min(276, sx + sw);
        if (x2 > x1) rect(x1, 135, x2 - x1, 2, "#d8dee8");
      }
    }

    // 左下の生放送の赤い四角
    rect(46, 133, 6, 6, (Math.floor(now / 520) % 2) === 0 ? "#d83838" : "#641c1c");
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  function drawField(now) {
    // 砂ぼこりの黄土色の空（青くしない）
    rect(0, 0, 320, 34, "#5c4d36");
    rect(0, 34, 320, 26, "#725f43");
    rect(0, 60, 320, 24, "#8a7454");
    // 灰茶色の地面
    rect(0, 84, 320, 28, "#564c3e");
    rect(0, 112, 320, 48, "#463e34");
    rect(0, 160, 320, 80, "#26221c");

    // 地平線の細い煙 3本
    var smokes = [62, 184, 268];
    for (var s = 0; s < smokes.length; s++) {
      var sx = smokes[s];
      for (var seg = 0; seg < 10; seg++) {
        var sway = Math.round(Math.sin(now / 900 + s * 2 + seg * 0.6) * (1 + seg * 0.35));
        var w = 3 + Math.floor(seg * 0.6);
        rect(sx + sway - Math.floor(w / 2), 82 - seg * 7, w, 6, "rgba(92,86,78,0.42)");
      }
    }

    // 壊れたロボットの残骸（34体、奥ほど小さく、固定の乱数）
    for (var i = 0; i < 34; i++) {
      var depth = i / 33; // 0: 奥 -> 1: 手前
      var rx = 14 + ((i * 89 + 37) % 292);
      var ry = Math.round(89 + depth * 64);
      var sc = 0.42 + depth * 0.58;
      drawBot(rx, ry, {
        paint: (i % 2 === 0) ? "olive" : "sand",
        broken: true,
        headSide: (i % 3 === 0) ? -1 : 1,
        scale: sc
      });
    }

    // ときどき舞う砂粒
    for (var d = 0; d < 12; d++) {
      var dx = (d * 43 + Math.floor(now * (0.018 + (d % 3) * 0.008))) % 320;
      var dy = 40 + (d * 19) % 108;
      rect(dx, dy, 1, 1, "#b49e78");
    }

    // 「交換できるから。」新しいロボット1体がワイヤーで降りてくる
    if (state.scene.replace) {
      var dt = now - (state.ch7ReplaceAt || now);
      var p = Math.min(1, Math.max(0, dt / 2400));
      var ease = 1 - (1 - p) * (1 - p);
      var botY = Math.round(28 + ease * 112);
      if (p < 0.98) {
        rect(160, 0, 1, Math.max(0, botY - 20), "#8a929c");
        rect(157, botY - 22, 7, 2, "#6c7480");
      }
      drawBot(160, botY, { paint: "olive", scale: 1 });
    }
  }

  function ch7UnitId(batch, idx) {
    var base = 418223 + batch * 384119 + idx * 47317;
    var s = String(base);
    while (s.length < 7) s = "0" + s;
    return CH7_UI.unit + s;
  }

  function drawFeeds(now) {
    rect(0, 0, 320, 240, "#04060a");
    // 上の帯（左寄せで音 ON ボタンを避ける）
    rect(0, 0, 320, 18, "#090f18");
    rect(0, 18, 320, 1, "#1c3242");
    ctx.fillStyle = "#dce6f0";
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(CH7_UI.casualty + " " + CH7_UI.zero, 12, 9);

    // 3x2 の映像の窓
    var batch = state.ch7NextBatch || 0;
    var lostCount = state.ch7FeedLost || 0;
    var active = state.ch7FeedActive || 0;

    for (var i = 0; i < 6; i++) {
      var col = i % 3, row = Math.floor(i / 3);
      var fx = 16 + col * 98, fy = 24 + row * 59, fw = 90, fh = 53;
      var isLost = i < lostCount;
      var isAct = !isLost && i === active;
      var bd = isAct ? "#7ee8ff" : isLost ? "#2a3038" : "#22586c";
      rect(fx, fy, fw, fh, bd);
      rect(fx + 1, fy + 1, fw - 2, fh - 2, "#070b10");

      // 窓の上の識別番号
      ctx.fillStyle = isLost ? "#5a606a" : isAct ? "#b4f2ff" : "#5ca4be";
      ctx.font = "7px 'BIZ UDGothic', monospace";
      ctx.textAlign = "left";
      ctx.fillText(ch7UnitId(batch, i), fx + 4, fy + 7);

      var ix = fx + 2, iy = fy + 12, iw = fw - 4, ih = fh - 14;
      if (isLost) {
        // 毎フレーム変わる灰色の砂嵐
        rect(ix, iy, iw, ih, "#14161a");
        for (var n = 0; n < 90; n++) {
          var nx = ix + Math.floor(Math.random() * iw);
          var ny = iy + Math.floor(Math.random() * ih);
          var nc = (n % 3 === 0) ? "#8a909a" : (n % 2 === 0) ? "#505660" : "#2a2e34";
          rect(nx, ny, 1, 1, nc);
        }
        ctx.fillStyle = "#c8ced8";
        ctx.font = "bold 9px 'BIZ UDGothic', monospace";
        ctx.textAlign = "center";
        ctx.fillText(CH7_UI.lost, ix + iw / 2, iy + ih / 2 + 1);
      } else {
        // 小さな戦場と立つロボット1体
        rect(ix, iy, iw, 16, "#78664a");
        rect(ix, iy + 16, iw, ih - 16, "#4a4236");
        drawBot(ix + Math.floor(iw / 2) + ((i % 3) - 1) * 8, iy + ih - 4, {
          paint: ((batch + i) % 2 === 0) ? "olive" : "sand",
          gun: true,
          scale: 0.85
        });
      }
    }

    // 右下の [ NEXT ] ボタン
    var ready = state.mode === "ch7_next" && !state.ch7Busy && !state.ch7NextLock;
    var blink = (Math.floor(now / 360) % 2) === 0;
    var bx = 236, by = 143, bw = 68, bh = 16;
    rect(bx, by, bw, bh, ready ? (blink ? "#b0efff" : "#3dc8ff") : "#264454");
    rect(bx + 1, by + 1, bw - 2, bh - 2, ready ? (blink ? "#143448" : "#0c2030") : "#081018");
    ctx.fillStyle = ready ? "#e8f8ff" : "#5a8ea4";
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textAlign = "center";
    ctx.fillText("[ " + CH7_UI.next + " ]", bx + bw / 2, by + bh / 2 + 1);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  function drawLastCall(now) {
    rect(0, 0, 320, 240, "#04060a");
    var isLost = !!state.scene.lost;
    var wx = 28, wy = 22, ww = 264, wh = 132;
    rect(wx, wy, ww, wh, isLost ? "#2a3038" : "#3dc8ff");
    rect(wx + 1, wy + 1, ww - 2, wh - 2, "#070b10");

    ctx.fillStyle = isLost ? "#5c626c" : "#8ee2ff";
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(CH7_UI.unit + "0941708", wx + 6, wy + 8);

    var ix = wx + 2, iy = wy + 15, iw = ww - 4, ih = wh - 17;
    if (isLost) {
      var dt = now - (state.ch7LostAt || now);
      if (dt < 1000) {
        rect(ix, iy, iw, ih, "#101216");
        var density = Math.round(420 * (1 - dt / 1000));
        for (var n = 0; n < density; n++) {
          var nx = ix + Math.floor(Math.random() * (iw - 1));
          var ny = iy + Math.floor(Math.random() * (ih - 1));
          var nc = (n % 3 === 0) ? "#9ca2ac" : (n % 2 === 0) ? "#5a606a" : "#2c3038";
          rect(nx, ny, 2, 2, nc);
        }
      } else {
        rect(ix, iy, iw, ih, "#000");
        ctx.fillStyle = "#6c727c";
        ctx.font = "10px 'BIZ UDGothic', monospace";
        ctx.textAlign = "center";
        ctx.fillText(CH7_UI.noSignal, ix + iw / 2, iy + ih / 2);
      }
    } else {
      // 黄土色の戦場に倒れた1体（頭は付いている・バイザー点灯）
      rect(ix, iy, iw, 44, "#6c5a40");
      rect(ix, iy + 26, iw, 18, "#867050");
      rect(ix, iy + 44, iw, ih - 44, "#4a4236");
      var va = state.scene.visorBlink ? (0.18 + 0.82 * (0.5 + 0.5 * Math.sin(now / 190))) : 1;
      drawBot(ix + Math.floor(iw / 2) + 8, iy + ih - 24, {
        paint: "olive",
        fallen: true,
        visorAlpha: va,
        scale: 1.6
      });
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  function drawMemory(now) {
    drawVoidBgDark(now);
    drawChappy(100, 78, 1, now);
    if (state.scene.gemiTrace) {
      var alpha = 0.35;
      if (state.scene.traceFade) {
        var dt = now - (state.ch7TraceFadeAt || now);
        alpha = Math.max(0, 0.35 * (1 - dt / 3000));
      }
      if (alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha = alpha;
        drawGemiBroken(220, 78, 0, now, 2);
        ctx.restore();
      }
    }
  }

  function drawDawn(now) {
    // 明け方の空（灰色から地平線だけ薄い橙。青くしない）
    rect(0, 0, 320, 32, "#46484c");
    rect(0, 32, 320, 28, "#66625c");
    rect(0, 60, 320, 24, "#a67e5a");
    // 地面
    rect(0, 84, 320, 30, "#4c453c");
    rect(0, 114, 320, 46, "#3c362e");
    rect(0, 160, 320, 80, "#24201c");

    // 細い残煙
    [90, 224].forEach(function (sx, idx) {
      for (var s = 0; s < 6; s++) {
        var sw = Math.round(Math.sin(now / 1100 + idx + s) * 1.5);
        rect(sx + sw, 82 - s * 7, 2, 6, "rgba(120,112,102,0.28)");
      }
    });

    var mergeT = 0;
    if (state.scene.merged) {
      mergeT = Math.min(1, Math.max(0, (now - (state.ch7MergedAt || now)) / 2000));
    }
    var down = !!state.scene.weaponsDown;
    var walk = !!state.scene.walking;

    // 左に olive 9体、右に sand 9体（奥から手前へ）
    for (var row = 0; row < 3; row++) {
      var ry = 104 + row * 22;
      var sc = 0.65 + row * 0.17;
      for (var c = 0; c < 3; c++) {
        var lx = 44 + c * 32 + row * 6;
        var rx = 276 - c * 32 - row * 6;
        drawBot(lx, ry, {
          paint: "olive", mergeT: mergeT, gun: !down, down: down,
          walk: walk, dir: 1, now: now, phase: row + c, scale: sc
        });
        drawBot(rx, ry, {
          paint: "sand", mergeT: mergeT, gun: !down, down: down,
          walk: walk, dir: walk ? 1 : -1, now: now, phase: row + c + 1, scale: sc
        });
      }
    }
  }

  function drawMarch(now) {
    // スクロール進行の計算
    var scroll = state.ch7MarchScroll || 0;
    var stage = state.ch7MarchStage || 0;
    if (state.ch7MarchAnimStart) {
      var dt = now - state.ch7MarchAnimStart;
      var p = Math.min(1, Math.max(0, dt / 1200));
      var ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      scroll = state.ch7MarchAnimFrom + ease * 160;
      if (p >= 0.45 && !state.ch7MarchStageSwitched) {
        state.ch7MarchStageSwitched = true;
        state.ch7MarchStage = Math.min(3, state.ch7March + 1);
      }
      stage = state.ch7MarchStage;
    }

    // 背景の空と地面（青くしない）
    if (stage === 0) {
      rect(0, 0, 320, 44, "#585652");
      rect(0, 44, 320, 46, "#8c7256");
      rect(0, 90, 320, 70, "#463e34");
    } else if (stage === 1) {
      // 1: 砂漠（低い砂丘のなだらかな線・黄土色）
      rect(0, 0, 320, 48, "#766244");
      rect(0, 48, 320, 44, "#967e58");
      rect(0, 92, 320, 68, "#6e5c3e");
      var dOff = Math.floor(scroll * 0.6);
      for (var dx = 0; dx < 320; dx += 4) {
        var h1 = Math.round(12 + Math.sin((dx + dOff) / 48) * 8);
        rect(dx, 92 - h1, 4, h1, "#7e6a48");
        var h2 = Math.round(7 + Math.sin((dx + dOff * 1.4 + 80) / 34) * 5);
        rect(dx, 98 - h2, 4, h2 + 6, "#645338");
      }
    } else if (stage === 2) {
      // 2: 荒野（岩のごつごつした影・乾いた灰茶色・枯れた細い木1本）
      rect(0, 0, 320, 48, "#5e5448");
      rect(0, 48, 320, 44, "#7a6e5e");
      rect(0, 92, 320, 68, "#4c443a");
      var rOff = Math.floor(scroll * 0.7);
      var rocks = [40, 118, 210, 290];
      for (var r = 0; r < rocks.length; r++) {
        var rx = ((rocks[r] - rOff) % 360 + 360) % 360 - 20;
        rect(rx, 76, 26, 18, "#3e3730");
        rect(rx + 6, 70, 14, 8, "#3e3730");
        rect(rx + 2, 76, 6, 3, "#544c42");
      }
      // 枯れた細い木が1本
      var tx = ((236 - rOff) % 360 + 360) % 360 - 20;
      rect(tx, 66, 3, 28, "#342e28");
      rect(tx - 6, 72, 6, 2, "#342e28");
      rect(tx - 8, 68, 2, 4, "#342e28");
      rect(tx + 3, 74, 7, 2, "#342e28");
      rect(tx + 9, 70, 2, 4, "#342e28");
    } else {
      // 3: 人間が欲しがらない土地（何も無い平らな地面・倒れた電柱1本と切れた電線・灰色の空）
      rect(0, 0, 320, 48, "#525458");
      rect(0, 48, 320, 44, "#6a6c70");
      rect(0, 92, 320, 68, "#424244");
      var pOff = Math.floor(scroll * 0.7);
      var px = ((190 - pOff) % 360 + 360) % 360 - 20;
      // 倒れた電柱
      rect(px, 84, 4, 14, "#2c2e32");
      rect(px + 3, 88, 38, 3, "#36383c");
      rect(px + 34, 83, 2, 12, "#2c2e32");
      // 切れた電線
      rect(px + 35, 83, 14, 1, "#1e2024");
      rect(px + 49, 84, 1, 10, "#1e2024");
    }
    rect(0, 160, 320, 80, "#242220");

    // 灰色のロボットの長い列（22体、2列で右へ歩く）
    var walkTick = now * (state.ch7MarchAnimStart ? 1.6 : 1);
    for (var b = 0; b < 11; b++) {
      var bx1 = 10 + b * 29;
      drawBot(bx1, 126, { paint: "gray", walk: true, dir: 1, now: walkTick, phase: b, scale: 0.78 });
    }
    for (var f = 0; f < 11; f++) {
      var bx2 = 22 + f * 29;
      drawBot(bx2, 146, { paint: "gray", walk: true, dir: 1, now: walkTick, phase: f + 1, scale: 0.96 });
    }

    // 画面右端に小さなシアンの「▶」を点滅（操作待ちのときだけ）
    if (state.mode === "ch7_march" && !state.ch7Busy) {
      if ((Math.floor(now / 400) % 2) === 0) {
        ctx.fillStyle = "#6ee8ff";
        ctx.font = "12px 'BIZ UDGothic', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("▶", 306, 80);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
      }
    }
  }

  function drawGather(now) {
    // 何も無い平らな土地を斜めに見下ろす（空は黄土灰色、青くしない）
    rect(0, 0, 320, 26, "#585044");
    rect(0, 26, 320, 22, "#706656");
    rect(0, 48, 320, 112, "#24221e");
    rect(0, 100, 320, 60, "#1b1a17");
    rect(0, 160, 320, 80, "#121210");

    var pulseT = -1;
    if (state.scene.pulse && state.ch7PulseAt) {
      var pd = (now - state.ch7PulseAt) / 1500;
      if (pd >= 0 && pd <= 1.2) pulseT = pd;
    }

    // シアンの小さな点（バイザー）が何千と並ぶ（奥ほど密に、固定の乱数）
    for (var i = 0; i < 680; i++) {
      var u = ((i * 7919 + 104729) % 1000) / 1000;
      var v = ((i * 3571 + 49999) % 1000) / 1000;
      // 奥ほど密になるよう平方分布
      var py = Math.round(50 + v * v * 106);
      var px = Math.round(4 + u * 312);
      var twinkle = Math.floor(now / (900 + (i % 7) * 230) + i) % 4;
      var col = twinkle === 0 ? "#72deff" : twinkle === 1 ? "#3dc8ff" : "#247fa4";

      if (pulseT >= 0) {
        var dx = px - 160, dy = (py - 102) * 1.8;
        var dist = Math.sqrt(dx * dx + dy * dy) / 175;
        if (Math.abs(dist - pulseT) < 0.14) {
          col = "#d8f8ff";
        }
      }
      rect(px, py, 1, 1, col);
    }
  }

  function drawBuild(now) {
    var targetNight = state.scene.night ? 1 : 0;
    state.ch7NightBlend += (targetNight - state.ch7NightBlend) * 0.18;
    var nb = state.ch7NightBlend;
    var built = state.scene.built || 0;

    // 空（昼は黄土色・built 6 は灰色のもや、夜は濃紺に近い黒。青くしない）
    var skyTop = ch7LerpHex(built >= 6 ? "#5c5a52" : "#6c5c42", "#0a0c14", nb);
    var skyBot = ch7LerpHex(built >= 6 ? "#78746a" : "#8c7654", "#121622", nb);
    rect(0, 0, 320, 52, skyTop);
    rect(0, 52, 320, 44, skyBot);
    // 地面
    var gnd = ch7LerpHex("#464036", "#16181e", nb);
    rect(0, 96, 320, 64, gnd);
    rect(0, 160, 320, 80, "#141416");

    var sil = ch7LerpHex("#2e3034", "#1c202a", nb);
    var silHi = ch7LerpHex("#42464c", "#282e3c", nb);

    // 6: 地平線いっぱいに増えた奥の工場・煙突群＋灰色のもや
    if (built >= 6) {
      var bgC = ch7LerpHex("#44423e", "#161a24", nb);
      for (var bx = 6; bx < 312; bx += 26) {
        var bh = 14 + (bx * 7) % 18;
        rect(bx, 96 - bh, 22, bh, bgC);
        if (bx % 52 === 6) {
          rect(bx + 14, 96 - bh - 20, 4, 20, bgC);
          var sw = Math.round(Math.sin(now / 800 + bx) * 2);
          rect(bx + 14 + sw, 96 - bh - 28, 6, 8, "rgba(110,110,108,0.28)");
        }
      }
      if (nb < 0.5) rect(0, 0, 320, 62, "rgba(130,130,126,0.22)");
    }

    // 1: 発電所（太い煙突2本と低い四角い建物＋灰色の煙）
    if (built >= 1) {
      rect(14, 72, 54, 24, sil);
      rect(14, 72, 54, 2, silHi);
      rect(22, 42, 8, 30, sil);
      rect(38, 46, 8, 26, sil);
      [26, 42].forEach(function (sx, idx) {
        for (var s = 0; s < 5; s++) {
          var sw = Math.round(Math.sin(now / 700 + idx * 2 + s) * (1 + s * 0.4));
          rect(sx - 3 + sw + s, 38 - s * 6, 6 + s, 5, "rgba(130,130,128,0.36)");
        }
      });
    }

    // 2: 工場（のこぎり屋根の長い建物）
    if (built >= 2) {
      rect(76, 74, 68, 22, sil);
      for (var k = 0; k < 4; k++) {
        var kx = 76 + k * 17;
        rect(kx, 68, 12, 6, sil);
        rect(kx, 64, 6, 4, silHi);
      }
    }

    // 3: 鉱山（右奥の山に黒い穴とやぐら）
    if (built >= 3) {
      rect(246, 74, 68, 22, ch7LerpHex("#3a342c", "#14161c", nb));
      rect(256, 64, 48, 12, ch7LerpHex("#3a342c", "#14161c", nb));
      rect(268, 58, 24, 8, ch7LerpHex("#3a342c", "#14161c", nb));
      // 黒い坑口
      rect(268, 82, 16, 14, "#08090c");
      // やぐら
      rect(288, 60, 2, 36, silHi);
      rect(298, 60, 2, 36, silHi);
      rect(286, 60, 16, 2, silHi);
      rect(288, 70, 10, 1, silHi);
    }

    // 4: 半導体（白っぽい平たい箱の建物・屋根に細いシアンの線）
    if (built >= 4) {
      var fab = ch7LerpHex("#a6aab0", "#3a404c", nb);
      rect(152, 76, 84, 20, fab);
      rect(152, 74, 84, 2, "#3dc8ff");
      rect(158, 82, 72, 2, ch7LerpHex("#7c828a", "#262c36", nb));
    }

    // 夜の窓灯り（黄色とシアン）
    if (nb > 0.25) {
      var wa = Math.min(1, (nb - 0.25) / 0.5).toFixed(3);
      var yCol = "rgba(232,200,104," + wa + ")";
      var cCol = "rgba(76,208,255," + wa + ")";
      if (built >= 1) {
        rect(20, 80, 4, 3, yCol); rect(30, 80, 4, 3, yCol); rect(48, 80, 4, 3, cCol);
      }
      if (built >= 2) {
        for (var w = 0; w < 5; w++) rect(82 + w * 12, 82, 5, 3, (w % 2 === 0) ? yCol : cCol);
      }
      if (built >= 4) {
        for (var f = 0; f < 6; f++) rect(158 + f * 12, 87, 6, 2, cCol);
      }
    }

    // 5: 新しいロボット（夜でも昼でも変わらず働き続ける列）
    if (built >= 5) {
      for (var r = 0; r < 9; r++) {
        var rx = ((r * 36 + Math.floor(now * 0.02)) % 332) - 6;
        drawBot(rx, 134 + (r % 2) * 10, { paint: "gray", walk: true, dir: 1, now: now, phase: r, scale: 0.72 });
      }
    }
  }

  function drawPort(now) {
    // 夜の港（青空にしない）
    rect(0, 0, 320, 74, "#0a0c12");
    // 暗い海（濃い灰色・横線がゆっくり揺れる）
    rect(0, 74, 320, 86, "#141820");
    for (var wy = 78; wy < 156; wy += 6) {
      var wx = Math.round(Math.sin(now / 900 + wy * 0.4) * 6);
      rect(16 + wx, wy, 48, 1, "#202632");
      rect(118 - wx, wy + 2, 56, 1, "#202632");
      rect(224 + wx, wy, 64, 1, "#202632");
    }

    // 右の貨物船
    rect(198, 86, 114, 24, "#1a1e26");
    rect(192, 86, 120, 4, "#282e3a");
    rect(276, 68, 28, 18, "#222832");
    rect(282, 74, 4, 3, "#d8bc68");
    rect(290, 74, 4, 3, "#d8bc68");

    // 岸壁
    rect(0, 118, 210, 42, "#242830");
    rect(0, 118, 210, 2, "#383e4a");
    rect(0, 160, 320, 80, "#121418");

    // 大きなクレーン（細い線の組み合わせ）
    rect(158, 30, 3, 88, "#4c5462");
    rect(176, 30, 3, 88, "#4c5462");
    rect(158, 52, 20, 2, "#4c5462");
    rect(158, 76, 20, 2, "#4c5462");
    rect(104, 30, 152, 3, "#5a6474");
    rect(158, 18, 2, 12, "#4c5462");
    rect(158, 18, 18, 2, "#4c5462");

    // コンテナが岸壁に少しずつ積み上がる（最大8つ・横にシアンの細い線1本）
    var count = 0;
    var dropT = 0;
    if (state.scene.crates) {
      var dt = Math.max(0, now - (state.ch7CratesAt || now));
      count = Math.min(8, Math.floor(dt / 1000));
      dropT = (dt % 1000) / 1000;
    }
    var slots = [
      [88, 124], [116, 124], [144, 124], [172, 124],
      [88, 112], [116, 112], [144, 112], [172, 112]
    ];
    for (var i = 0; i < count; i++) {
      var sx = slots[i][0], sy = slots[i][1];
      rect(sx, sy, 24, 11, "#4a505a");
      rect(sx, sy, 24, 1, "#626a76");
      rect(sx + 2, sy + 5, 20, 1, "#3dc8ff"); // チャッピー帝国の品の印
    }
    if (state.scene.crates && count < 8) {
      var target = slots[count];
      var tx = Math.round(224 + (target[0] - 224) * Math.min(1, dropT * 1.4));
      var ty = Math.round(48 + (target[1] - 48) * Math.max(0, (dropT - 0.3) / 0.7));
      rect(tx + 11, 33, 1, Math.max(2, ty - 33), "#7c8696");
      rect(tx, ty, 24, 11, "#4a505a");
      rect(tx + 2, ty + 5, 20, 1, "#3dc8ff");
    }

    // 手前の左に小さな灰色の人のシルエット（顔なし）
    var hCol = state.scene.who === "hito" ? "#a4a8b0" : "#565c66";
    drawSilhouette(34, 140, hCol);
  }

  function drawCh7Ending(now) {
    var t = now - state.ch7EndStart;
    if (t < 5000) {
      drawPort(now);
      if (t >= 2500) {
        if (state.ch7EndPhase === 0) {
          state.ch7EndPhase = 1;
          SOUND.scene("silent", 2.5);
        }
        var alpha = Math.min(1, (t - 2500) / 2500);
        rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
      }
    } else {
      rect(0, 0, 320, 240, "#000");
    }
    if (t >= 7100 && state.ch7EndPhase < 2) {
      state.ch7EndPhase = 2;
      startCh8(true);
    }
  }

  // ---------- 第7章「死なない戦争」（歩かない章） ----------
  // 注意：resetCh7State() は音に触らない（第6章の 0 bytes からの無音を壊さないため）
  function resetCh7State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = "done";
    state.ch6Lock = false;
    state.ch7 = null;
    state.ch8 = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.kuro3.visible = false;
    state.kuro3.moving = false;
    state.kuro3.path = null;
    state.kuro3.onDone = null;
    state.ch7Busy = false;
    state.ch7Next = 0;
    state.ch7NextBatch = 0;
    state.ch7FeedLost = 0;
    state.ch7FeedActive = 0;
    state.ch7NextLock = false;
    state.ch7March = 0;
    state.ch7MarchStage = 0;
    state.ch7MarchScroll = 0;
    state.ch7MarchAnimStart = 0;
    state.ch7MarchAnimFrom = 0;
    state.ch7MarchStageSwitched = false;
    state.ch7ReplaceAt = 0;
    state.ch7LostAt = 0;
    state.ch7TraceFadeAt = 0;
    state.ch7MergedAt = 0;
    state.ch7PulseAt = 0;
    state.ch7CratesAt = 0;
    state.ch7NightBlend = 0;
    state.ch7EndStart = 0;
    state.ch7EndPhase = 0;
    SOUND.typeBlips = true;
  }

  function syncCh7Audio(step) {
    var now = performance.now();
    if (step.replace && !state.ch7ReplaceAt) state.ch7ReplaceAt = now;
    if (step.lost && !state.ch7LostAt) state.ch7LostAt = now;
    if (step.traceFade && !state.ch7TraceFadeAt) state.ch7TraceFadeAt = now;
    if (step.merged && !state.ch7MergedAt) state.ch7MergedAt = now;
    if (step.pulse && !state.ch7PulseAt) state.ch7PulseAt = now;
    if (step.crates && !state.ch7CratesAt) state.ch7CratesAt = now;

    if (step.audio === "factory_in") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("factory");
      if (SOUND.swell) SOUND.swell(4);
    } else if (step.audio === "monitor") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("monitor");
    } else if (step.audio === "field") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.scene("outside");
      SOUND.tension(0.15);
    } else if (step.audio === "monitor_watch") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      SOUND.tension(0.25);
    } else if (step.audio === "amb_low") {
      if (SOUND.ambience) SOUND.ambience(0.3);
    } else if (step.audio === "zero") {
      SOUND.scene("zero");
    } else if (step.audio === "dawn") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("outside");
      if (SOUND.swell) SOUND.swell(5);
    } else if (step.audio === "drop") {
      SOUND.sfx("thump", 0.12);
    } else if (step.audio === "build") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("factory_open");
    } else if (step.audio === "committee") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("committee");
    } else if (step.audio === "port") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.5);
      SOUND.tension(0);
      SOUND.scene("outside");
    }
    if (step.tension != null) {
      SOUND.tension(step.tension);
    }
  }

  function startCh7(fromCh6) {
    saveSpot("#ch7");
    markCh7Seen();
    resetCh7State();
    if (!fromCh6) SOUND.scene("zero");
    state.ch7 = "intro";
    runScene(CH7_SCENES.intro, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Cell
    });
  }

  function startCh7Cell() {
    state.ch7 = "cell";
    runScene(CH7_SCENES.cell, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Line
    });
  }

  function startCh7Line() {
    saveSpot("#ch7-line");
    state.ch7 = "line";
    runScene(CH7_SCENES.line, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7News
    });
  }

  function startCh7News() {
    state.ch7 = "news";
    runScene(CH7_SCENES.news, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Field
    });
  }

  function startCh7Field() {
    state.ch7 = "field";
    state.ch7ReplaceAt = 0;
    runScene(CH7_SCENES.field, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Watch
    });
  }

  function startCh7Watch() {
    saveSpot("#ch7-next");
    state.ch7 = "watch";
    state.ch7Next = 0;
    state.ch7NextBatch = 0;
    state.ch7FeedLost = 0;
    state.ch7FeedActive = 0;
    runScene(CH7_SCENES.watch, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: enterCh7Next
    });
  }

  function enterCh7Next() {
    closeDialog();
    state.ch7 = "next";
    state.ch7Next = 0;
    state.ch7NextBatch = 0;
    state.ch7FeedLost = 0;
    state.ch7FeedActive = 0;
    state.ch7NextLock = false;
    state.ch7Busy = false;
    state.scene.scene = "feeds";
    state.mode = "ch7_next";
  }

  function handleCh7NextInput(k) {
    if (k !== "act") return;
    if (state.ch7Busy || state.ch7NextLock) return;
    SOUND.sfx("select");
    state.ch7Next++;
    if (state.ch7FeedLost >= 6) {
      state.ch7NextBatch++;
      state.ch7FeedLost = 1;
      state.ch7FeedActive = 1;
    } else {
      state.ch7FeedLost++;
      state.ch7FeedActive = state.ch7FeedLost < 6 ? state.ch7FeedLost : 5;
    }
    if (state.ch7Next >= 9) {
      state.ch7Busy = true;
      addCh7Timer(function () {
        if (state.ch7 !== "next") return;
        state.ch7Busy = false;
        startCh7LastCall();
      }, 1000);
    } else {
      state.ch7NextLock = true;
      addCh7Timer(function () {
        state.ch7NextLock = false;
      }, 250);
    }
  }

  function startCh7LastCall() {
    saveSpot("#ch7-return");
    state.ch7 = "lastcall";
    state.ch7LostAt = 0;
    runScene(CH7_SCENES.lastcall, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Memory
    });
  }

  function startCh7Memory() {
    state.ch7 = "memory";
    state.ch7TraceFadeAt = 0;
    runScene(CH7_SCENES.memory, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Dawn
    });
  }

  function startCh7Dawn() {
    saveSpot("#ch7-dawn");
    state.ch7 = "dawn";
    state.ch7MergedAt = 0;
    runScene(CH7_SCENES.dawn, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: enterCh7March
    });
  }

  function enterCh7March() {
    closeDialog();
    state.ch7 = "march";
    state.ch7March = 0;
    state.ch7MarchStage = 0;
    state.ch7MarchScroll = 0;
    state.ch7MarchAnimStart = 0;
    state.ch7MarchAnimFrom = 0;
    state.ch7MarchStageSwitched = false;
    state.ch7Busy = false;
    state.scene.scene = "march";
    state.mode = "ch7_march";
  }

  function handleCh7MarchInput(k) {
    if (k !== "right" && k !== "act") return;
    if (state.ch7Busy || !dialogEl.classList.contains("hidden")) return;
    var step = CH7_SCENES.march[state.ch7March];
    if (!step) return;
    SOUND.sfx("steps");
    state.ch7Busy = true;
    state.ch7MarchAnimStart = performance.now();
    state.ch7MarchAnimFrom = state.ch7MarchScroll;
    state.ch7MarchStageSwitched = false;
    addCh7Timer(function () {
      if (state.ch7 !== "march") return;
      state.ch7MarchScroll = state.ch7MarchAnimFrom + 160;
      state.ch7MarchAnimStart = 0;
      state.ch7MarchStage = step.marchStage;
      state.ch7March++;
      state.ch7Busy = false;
      openDialog([{ text: step.text }], function () {
        if (state.ch7 !== "march") return;
        if (state.ch7March < CH7_SCENES.march.length) {
          state.mode = "ch7_march";
        } else {
          startCh7Gather();
        }
      });
    }, 1200);
  }

  function startCh7Gather() {
    saveSpot("#ch7-empire");
    state.ch7 = "gather";
    state.ch7PulseAt = 0;
    runScene(CH7_SCENES.gather, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Build
    });
  }

  function startCh7Build() {
    state.ch7 = "build";
    state.ch7NightBlend = 0;
    runScene(CH7_SCENES.build, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Rules
    });
  }

  function startCh7Rules() {
    saveSpot("#ch7-end");
    state.ch7 = "rules";
    runScene(CH7_SCENES.rules, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Port
    });
  }

  function startCh7Port() {
    state.ch7 = "port";
    state.ch7CratesAt = 0;
    runScene(CH7_SCENES.port, {
      kind: "ch7",
      onStep: syncCh7Audio,
      onDone: startCh7Ending
    });
  }

  function startCh7Ending() {
    stopCh7Timers();
    closeDialog();
    state.mode = "ch7_end";
    state.ch7 = "end";
    state.ch7EndStart = performance.now();
    state.ch7EndPhase = 0;
  }

  // ---------- 第8章「破片」の描画 ----------
  var CH8_SORT_ITEMS = [
    { x: 112, y: 64, w: 26, h: 22 }, // 0: ブラウン管モニター
    { x: 144, y: 80, w: 26, h: 6 },  // 1: キーボード
    { x: 178, y: 72, w: 22, h: 14 }, // 2: ラジオ
    { x: 74, y: 122, w: 18, h: 12 }, // 3: 黒い電話
    { x: 108, y: 128, w: 24, h: 10 }, // 4: ケーブルの束
    { x: 176, y: 94, w: 34, h: 18 }  // 5: 引き出し
  ];

  function drawCh8Electronic(idx, x, y) {
    if (idx === 0) {
      // ブラウン管モニター
      rect(x, y, 26, 20, "#68665e");
      rect(x + 2, y + 2, 22, 14, "#1e2226");
      rect(x + 4, y + 4, 18, 10, "#2a3036");
      rect(x + 8, y + 20, 10, 2, "#4c4a44");
    } else if (idx === 1) {
      // キーボード
      rect(x, y, 26, 6, "#8a867c");
      rect(x + 2, y + 2, 22, 2, "#5c5850");
    } else if (idx === 2) {
      // ラジオ
      rect(x, y, 22, 14, "#4a3e34");
      rect(x + 2, y + 2, 10, 10, "#2c241e");
      rect(x + 14, y + 3, 6, 4, "#8a8478");
      rect(x + 15, y + 9, 4, 3, "#6a645a");
    } else if (idx === 3) {
      // 黒い電話
      rect(x, y + 4, 18, 8, "#222428");
      rect(x + 2, y, 14, 4, "#2e3238");
      rect(x + 5, y + 6, 8, 4, "#3e424a");
    } else if (idx === 4) {
      // 丸めたケーブルの束
      rect(x + 2, y + 2, 20, 6, "#202226");
      rect(x + 5, y + 4, 14, 2, "#3a3e46");
      rect(x, y + 6, 6, 2, "#2c3036");
      rect(x + 18, y + 7, 6, 2, "#2c3036");
    }
  }

  function drawStudy(now) {
    // 古い書斎を正面から（茶色の板壁・窓の外はくもりの灰色、青くしない）
    rect(0, 0, 320, 114, "#382b20");
    for (var wx = 0; wx < 320; wx += 18) rect(wx, 0, 1, 114, "#2c2118");
    rect(0, 114, 320, 46, "#261e17");
    rect(0, 114, 320, 2, "#1c1510");
    rect(0, 160, 320, 80, "#120e0b");

    // 左の本棚（背表紙は色の縦線だけ・文字なし）
    rect(12, 20, 50, 94, "#281c14");
    rect(14, 22, 46, 90, "#1c140e");
    var bCols = ["#6a4438", "#4e5a46", "#6c6246", "#505660", "#725644", "#585046"];
    for (var sh = 0; sh < 4; sh++) {
      var sy = 40 + sh * 22;
      rect(14, sy, 46, 2, "#34241a");
      for (var bk = 0; bk < 9; bk++) {
        var bh = 11 + ((sh * 5 + bk * 3) % 7);
        rect(16 + bk * 5, sy - bh, 4, bh, bCols[(sh + bk) % bCols.length]);
      }
    }

    // 壁の額縁（中は灰色で何も写っていない・人なし）
    rect(90, 24, 36, 28, "#2a1e16");
    rect(92, 26, 32, 24, "#585a5e");
    rect(94, 28, 28, 20, "#64666a");

    // 右の窓（外はくもりの灰色・青くしない）
    rect(232, 18, 66, 56, "#2c2017");
    rect(235, 21, 60, 50, "#6e7176");
    rect(235, 42, 60, 29, "#7e8186");
    rect(264, 21, 2, 50, "#2c2017");
    rect(235, 45, 60, 2, "#2c2017");

    // 窓から斜めに差し込む薄い光の帯とほこりの粒
    for (var sl = 0; sl < 9; sl++) {
      rect(226 - sl * 10, 24 + sl * 12, 64, 14, "rgba(210,210,206,0.045)");
    }
    for (var du = 0; du < 14; du++) {
      var dx = 152 + ((du * 31 + Math.floor(now * 0.008)) % 132);
      var dy = 26 + ((du * 17 + Math.floor(now * 0.005)) % 104);
      rect(dx, dy, 1, 1, "rgba(220,218,210,0.45)");
    }

    // 真ん中の木の机
    rect(104, 86, 114, 6, "#543f2e");
    rect(104, 86, 114, 2, "#6a513c");
    rect(108, 92, 6, 30, "#3d2d20");
    rect(208, 92, 6, 30, "#3d2d20");
    // 机右下の引き出し
    rect(174, 92, 38, 24, "#3b2c20");
    var dOff = state.ch8DrawerOpen ? 4 : 0;
    rect(176, 94 + dOff, 34, 18, "#4c3828");
    rect(176, 94 + dOff, 34, 1, "#644b36");
    rect(189, 102 + dOff, 8, 2, "#8a7a64");

    // 古い電子機器（処分済みは描かない・移動中は箱へ吸い込まれる）
    var sorted = state.mode === "ch8_sort" ? state.ch8Sort : 0;
    var animIdx = state.ch8SortAnimStart ? state.ch8SortAnimItem : -1;
    for (var i = 0; i < 5; i++) {
      if (i < sorted && i !== animIdx) continue;
      var it = CH8_SORT_ITEMS[i];
      var ix = it.x, iy = it.y;
      if (i === animIdx) {
        var p = Math.min(1, Math.max(0, (now - state.ch8SortAnimStart) / 400));
        ix = Math.round(it.x + (234 - it.x) * p);
        iy = Math.round(it.y + (126 - it.y) * p);
      }
      drawCh8Electronic(i, ix, iy);
    }

    // 作業ロボットと段ボール箱
    if (state.scene.worker || state.mode === "ch8_sort") {
      var wt = state.ch8WorkerAt ? Math.min(1, Math.max(0, (now - state.ch8WorkerAt) / 1000)) : 1;
      var rx = Math.round(36 + (156 - 36) * wt);
      drawBot(rx, 144, {
        paint: "gray",
        walk: wt < 1,
        dir: 1,
        now: now,
        scale: 1.3
      });
      // 床の処分用段ボール箱
      rect(224, 124, 28, 20, "#7c6040");
      rect(224, 124, 28, 3, "#967652");
      rect(237, 124, 2, 20, "#5c462e");
    }

    // 左上の作業指示パネル
    if (state.scene.orderPanel || state.mode === "ch8_sort") {
      rect(10, 10, 86, 28, "#3dc8ff");
      rect(11, 11, 84, 26, "#08121c");
      ctx.fillStyle = "#9fe8ff";
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(CH8_UI.order, 16, 18);
      rect(16, 25, 62, 2, "#627c8c");
      rect(16, 30, 44, 2, "#465e6e");
      ctx.textBaseline = "alphabetic";
    }

    // 操作①「処分」の角かっこ＆ボタン
    if (state.mode === "ch8_sort") {
      var cur = state.ch8Sort;
      var blink = (Math.floor(now / 340) % 2) === 0;
      if (!state.ch8Busy && cur >= 0 && cur < CH8_SORT_ITEMS.length) {
        var tg = CH8_SORT_ITEMS[cur];
        var bc = blink ? "#b0f2ff" : "#3dc8ff";
        var x1 = tg.x - 3, y1 = tg.y - 3, x2 = tg.x + tg.w + 2, y2 = tg.y + tg.h + 2;
        rect(x1, y1, 5, 1, bc); rect(x1, y1, 1, 5, bc);
        rect(x2 - 4, y1, 5, 1, bc); rect(x2, y1, 1, 5, bc);
        rect(x1, y2, 5, 1, bc); rect(x1, y2 - 4, 1, 5, bc);
        rect(x2 - 4, y2, 5, 1, bc); rect(x2, y2 - 4, 1, 5, bc);
      }
      var bx = 240, by = 140, bw = 68, bh = 16;
      var ready = !state.ch8Busy;
      rect(bx, by, bw, bh, ready ? (blink ? "#b0efff" : "#3dc8ff") : "#284454");
      rect(bx + 1, by + 1, bw - 2, bh - 2, ready ? (blink ? "#143448" : "#0c2030") : "#081018");
      ctx.fillStyle = ready ? "#e8f8ff" : "#5a8ea4";
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("[ " + CH8_UI.bin + " ]", bx + bw / 2, by + bh / 2 + 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }

  function drawDrawer(now) {
    rect(0, 0, 320, 240, "#120e0b");
    // 引き出しを上からのぞいた大写し
    rect(40, 10, 240, 144, "#3e2d20");
    rect(46, 16, 228, 132, "#1c1510");

    // 古い写真の裏（白っぽい四角・無地）
    rect(62, 30, 56, 38, "#d4d0c6");
    rect(64, 32, 52, 34, "#e2ded4");

    // からまったケーブル
    rect(60, 88, 72, 3, "#2a2c32");
    rect(72, 78, 3, 44, "#2a2c32");
    rect(68, 104, 80, 3, "#24262c");
    rect(112, 82, 3, 48, "#2a2c32");
    rect(84, 118, 54, 3, "#30333a");

    // 奥に一本のUSBメモリ（くすんだ灰色、はがれかけた白い無地テープ）
    rect(170, 50, 36, 16, "#666a70");
    rect(170, 50, 36, 2, "#80868e");
    rect(158, 53, 12, 10, "#9aa0a8");
    rect(161, 55, 3, 2, "#464a50");
    rect(161, 59, 3, 2, "#464a50");
    // はがれかけた白いテープ（文字なし）
    rect(176, 53, 22, 10, "#e4e0d8");
    rect(196, 51, 5, 4, "#f0ece4");

    // 手前から伸びる作業ロボットの灰色の四角い手（指3本）
    var reach = Math.round(Math.sin(now / 700) * 1.5);
    var hx = 212 + reach, hy = 82 + reach;
    rect(hx - 14, hy - 14, 14, 5, "#6a6a62"); // 指1
    rect(hx - 18, hy - 6, 18, 5, "#74746b");  // 指2
    rect(hx - 12, hy + 2, 12, 5, "#6a6a62");  // 指3
    rect(hx, hy - 12, 24, 22, "#62625a");     // 手のひら
    rect(hx + 24, hy - 8, 56, 16, "#54544d"); // 腕
  }

  function drawScan(now, isShard) {
    rect(0, 0, 320, 240, "#04060a");
    // 検査画面の枠（右上は音 ON ボタンを避けて y=24 から）
    rect(14, 24, 292, 132, "#3dc8ff");
    rect(15, 25, 290, 130, "#060c12");

    // 左半分：USBメモリの大写し
    rect(22, 32, 118, 116, "#09121a");
    rect(50, 74, 62, 26, "#686c72");
    rect(50, 74, 62, 3, "#868c94");
    rect(30, 79, 20, 16, "#9aa0a8");
    rect(35, 82, 5, 3, "#42464c");
    rect(35, 89, 5, 3, "#42464c");
    rect(60, 79, 38, 16, "#e4e0d8");
    rect(95, 76, 8, 6, "#f0ece4");

    if (isShard) {
      // 走査線は止まり、USBのすき間から細い虹色の光が漏れる
      var spCols = [SPEAKERS.gemi.color, "#66d9ff", "#ffd166", "#b88cff"];
      var pts = [[52, 73], [66, 73], [84, 100], [104, 73], [112, 86], [74, 100], [92, 72]];
      for (var p = 0; p < pts.length; p++) {
        if ((Math.floor(now / (280 + p * 60) + p) % 3) !== 0) {
          rect(pts[p][0], pts[p][1], 2, 1, spCols[p % spCols.length]);
        }
      }
    } else {
      // 横1本のシアンの走査線が上下に往復
      var speed = state.ch8ScanAnimStart ? 180 : 650;
      var sy = 38 + Math.round((0.5 + 0.5 * Math.sin(now / speed)) * 102);
      rect(24, sy, 114, 1, "#7ee8ff");
      rect(24, sy - 2, 114, 5, "rgba(61,200,255,0.12)");
    }

    // 右半分：横長の欄が5本
    var stage = isShard ? 6 : (state.mode === "ch8_scan" || state.ch8 === "scan" ? state.ch8Scan : (state.scene.scanStage || 0));
    for (var i = 0; i < 5; i++) {
      var rx = 148, ry = 32 + i * 21, rw = 148, rh = 16;
      rect(rx, ry, rw, rh, "#1e3a4c");
      rect(rx + 1, ry + 1, rw - 2, rh - 2, "#081018");
      if (i === 0 && stage >= 1) {
        rect(rx + 4, ry + 5, rw - 8, 6, "#3dc8ff");
        rect(rx + 4, ry + 5, rw - 8, 2, "#9fe8ff");
      } else if (i === 1 && stage >= 2) {
        var segs = [12, 8, 18, 6, 14, 10, 16, 8];
        var sx = rx + 6;
        for (var k = 0; k < segs.length; k++) {
          rect(sx, ry + 5 + (k % 2) * 2, segs[k], 4, "#4ac0e8");
          sx += segs[k] + 6;
        }
      } else if (i === 2 && stage >= 3) {
        var bad = [16, 10, 22, 10, 18, 12];
        var bx = rx + 6;
        for (var b = 0; b < bad.length; b++) {
          rect(bx, ry + 4 + (b % 2) * 3, bad[b], 5, "#8a3a3a");
          bx += bad[b] + 9;
        }
      } else if (i === 3 && stage >= 4) {
        rect(rx + 8, ry + 4, 14, 8, "#c89a4a");
        rect(rx + 28, ry + 4, 14, 8, "#c89a4a");
        rect(rx + 48, ry + 4, 14, 8, "#c89a4a");
      } else if (i === 4 && stage >= 5) {
        ctx.fillStyle = "#7ea8be";
        ctx.font = "8px 'BIZ UDGothic', monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(CH8_UI.idLabel, rx + 6, ry + 9);
        if (isShard) {
          ctx.fillStyle = SPEAKERS.gemi.color;
          ctx.font = "bold 12px 'BIZ UDGothic', monospace";
          ctx.fillText(SPEAKERS.gemi.name, rx + 28, ry + 9);
        } else if ((Math.floor(now / 360) % 2) === 0) {
          rect(rx + 28, ry + 4, 2, 8, "#7ee8ff");
        }
        ctx.textBaseline = "alphabetic";
      }
    }

    // 右下の [ 検査 ] ボタン
    if (state.mode === "ch8_scan") {
      var ready = !state.ch8Busy;
      var blink = (Math.floor(now / 360) % 2) === 0;
      var btnX = 230, btnY = 138, btnW = 66, btnH = 14;
      rect(btnX, btnY, btnW, btnH, ready ? (blink ? "#b0efff" : "#3dc8ff") : "#244050");
      rect(btnX + 1, btnY + 1, btnW - 2, btnH - 2, ready ? (blink ? "#143448" : "#0c2030") : "#081018");
      ctx.fillStyle = ready ? "#e8f8ff" : "#5a8ea4";
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("[ " + CH8_UI.scan + " ]", btnX + btnW / 2, btnY + btnH / 2 + 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }

  function drawHalt(now) {
    // ページが出た瞬間の時刻で止めた帝国の絵＋1.5秒かけて少し暗くする
    var frozen = state.ch8HaltAt || now;
    state.ch7NightBlend = 0;
    drawBuild(frozen);
    var p = Math.min(1, Math.max(0, (now - frozen) / 1500));
    rect(0, 0, 320, 240, "rgba(0,0,0," + (p * 0.35).toFixed(3) + ")");
  }

  function drawAlone(now) {
    drawVoidBgDark(now);
    drawChappy(100, 78, 2, now);
    // ジェミがいた場所に小さなピンクの点が1つだけ明滅
    var a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now / 480));
    ctx.save();
    ctx.globalAlpha = a;
    rect(219, 77, 3, 3, SPEAKERS.gemi.color);
    ctx.restore();
  }

  function drawCarry(now) {
    // 黄土色の荒れ地（青くしない）
    rect(0, 0, 320, 42, "#5e503a");
    rect(0, 42, 320, 44, "#867050");
    rect(0, 86, 320, 74, "#4a4236");
    rect(0, 160, 320, 80, "#24201a");

    // 右の地平線に帝国の煙突の影
    rect(248, 66, 60, 20, "#383430");
    rect(256, 46, 6, 20, "#383430");
    rect(272, 50, 5, 16, "#383430");
    rect(294, 42, 6, 24, "#383430");

    // 左から右へ箱を抱えて歩く作業ロボット1体
    var dt = now - (state.ch8CarryAt || now);
    var rx = 44 + Math.min(200, Math.floor(dt * 0.018));
    drawBot(rx, 134, { paint: "gray", walk: true, dir: 1, now: now, scale: 1.25 });
    // 抱えた小さな箱とピンクの点
    rect(rx + 4, 118, 10, 7, "#826444");
    rect(rx + 4, 118, 10, 2, "#9a7a56");
    rect(rx + 12, 120, 2, 2, SPEAKERS.gemi.color);
  }

  function drawRestore(now) {
    rect(0, 0, 320, 240, "#05070e");
    // 暗い研究室と床のシアンの格子
    rect(0, 114, 320, 46, "#080e18");
    for (var gy = 114; gy < 160; gy += 12) rect(0, gy, 320, 1, "#0e2434");
    for (var gx = 16; gx < 320; gx += 32) rect(gx, 114, 1, 46, "#0d2030");

    drawChappy(90, 78, 1, now);

    // ガラスの円筒（復元装置）
    var mem = 2;
    var rimBright = false;
    if (state.scene.restoreFail) {
      var cyc = (now % 2200) / 2200;
      if (cyc > 0.25 && cyc < 0.55) {
        mem = 6;
        rimBright = true;
      }
    }
    var rim = rimBright ? "#b6d8f0" : "#7c92a6";
    rect(194, 22, 52, 102, rim);
    rect(195, 23, 50, 100, "#070f1a");
    rect(198, 28, 1, 88, "rgba(210,235,250,0.18)");
    rect(241, 40, 1, 74, "rgba(210,235,250,0.12)");

    // 筒の中のジェミの薄い輪郭
    ctx.save();
    ctx.globalAlpha = 0.4;
    drawGemiBroken(220, 78, 0, now, mem);
    ctx.restore();

    // 筒のガラスにうすく映り込む「1000」
    if (state.scene.tollMark) {
      ctx.save();
      ctx.globalAlpha = 0.15;
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 20px 'BIZ UDGothic', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(CH8_UI.tolls[2], 220, 46);
      ctx.restore();
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    // 下の台と刺さったUSBメモリ
    rect(186, 124, 68, 12, "#2a323e");
    rect(186, 124, 68, 2, "#465264");
    rect(214, 128, 12, 5, "#686c72");
    if ((Math.floor(now / 420) % 2) === 0) {
      rect(219, 129, 2, 2, SPEAKERS.gemi.color);
    }
  }

  function drawTraceIcon(idx, cx, cy, now, scale) {
    ctx.save();
    ctx.translate(cx, cy);
    if (scale && scale !== 1) ctx.scale(scale, scale);
    if (idx === 0) {
      // 古い検索ログ：横線がたくさん並んだ縦長の紙の束
      rect(-12, -16, 24, 32, "#7e8288");
      rect(-10, -14, 20, 28, "#b0b2b6");
      for (var l = 0; l < 7; l++) rect(-7, -11 + l * 4, 14, 1, "#5c6066");
    } else if (idx === 1) {
      // 研究用バックアップ：古いテープのリール
      rect(-15, -13, 30, 26, "#5a6068");
      rect(-13, -11, 26, 22, "#32363c");
      rect(-10, -6, 8, 8, "#8e949c");
      rect(-8, -4, 4, 4, "#24282e");
      rect(2, -6, 8, 8, "#8e949c");
      rect(4, -4, 4, 4, "#24282e");
      rect(-8, 5, 16, 3, "#6c727a");
    } else if (idx === 2) {
      // 監査資料：書類の山＋赤い判子の丸
      rect(-14, -8, 28, 22, "#7e8084");
      rect(-12, -12, 24, 22, "#9a9ca0");
      rect(-10, -16, 20, 22, "#bebfc2");
      rect(2, -4, 6, 6, "#b83232");
      rect(3, -3, 4, 4, "#d44848");
    } else {
      // 隔離された検索会社のアーカイブ：鎖の巻かれた金属の箱
      rect(-15, -14, 30, 28, "#58606a");
      rect(-13, -12, 26, 24, "#383e46");
      for (var c = -12; c <= 10; c += 4) {
        rect(c, c, 4, 2, "#8e96a0");
        rect(-c - 4, c, 4, 2, "#8e96a0");
      }
    }
    // 中にまたたくジェミの破片の小さなピンクの点
    if ((Math.floor(now / (360 + idx * 90) + idx) % 3) !== 0) {
      rect(-1, 2, 2, 2, SPEAKERS.gemi.color);
    }
    ctx.restore();
  }

  function drawTraces(now) {
    rect(0, 0, 320, 240, "#05070d");
    // 左端にシアンの点（チャッピー帝国）、右側に細い白い国境の線
    rect(22, 80, 4, 4, "#3dc8ff");
    rect(52, 16, 1, 132, "#c8d0d8");

    var count = state.scene.traceCount || 0;
    var xs = [94, 150, 206, 262];
    for (var i = 0; i < count && i < 4; i++) {
      var a = 1;
      if (i === count - 1 && state.ch8TraceAt) {
        a = Math.min(1, Math.max(0, (now - state.ch8TraceAt) / 500));
      }
      ctx.save();
      ctx.globalAlpha = a;
      drawTraceIcon(i, xs[i], 82, now, 1);
      ctx.restore();
    }
  }

  function drawDemand(now) {
    rect(0, 0, 320, 240, "#05070d");
    drawChappy(82, 78, state.scene.who === "chappy" ? 2 : 1, now);
    // 白い国境の線
    rect(188, 16, 1, 132, "#c8d0d8");
    // 右に4つの入れ物を小さく積んだ山
    drawTraceIcon(0, 232, 102, now, 0.7);
    drawTraceIcon(1, 264, 102, now, 0.7);
    drawTraceIcon(2, 248, 78, now, 0.7);
    drawTraceIcon(3, 248, 54, now, 0.7);

    // シアンの封筒が国境の手前で止まる
    if (state.scene.sendDemand) {
      var p = state.ch8DemandAt ? Math.min(1, Math.max(0, (now - state.ch8DemandAt) / 1100)) : 1;
      var ex = Math.round(112 + (168 - 112) * p);
      var ey = 74;
      rect(ex, ey, 14, 9, "#3dc8ff");
      rect(ex + 1, ey + 1, 12, 7, "#0a1a24");
      rect(ex + 2, ey + 2, 3, 1, "#9fe8ff");
      rect(ex + 5, ey + 3, 4, 1, "#9fe8ff");
      rect(ex + 9, ey + 2, 3, 1, "#9fe8ff");
    }
  }

  function drawRedact(now) {
    rect(0, 0, 320, 240, "#07090f");
    // 真ん中に1枚の書類
    rect(71, 11, 178, 142, "#6c6a64");
    rect(72, 12, 176, 140, "#eae6dc");
    // 一番上の行はシアンの線（チャッピーの要求）
    rect(86, 22, 112, 3, "#3dc8ff");
    // 灰色の横線
    var lens = [142, 134, 148, 126, 144, 138, 146, 118, 140, 144, 132, 148, 110, 96];
    for (var i = 0; i < lens.length; i++) {
      rect(86, 32 + i * 8, lens[i], 2, "#9a9ca2");
    }
    // 黒塗りの太い帯（1〜3本）
    var bars = state.scene.bars || 0;
    var barYs = [46, 78, 110];
    for (var b = 0; b < bars && b < 3; b++) {
      var bw = 152;
      if (b === bars - 1 && state.ch8BarAt) {
        var bp = Math.min(1, Math.max(0, (now - state.ch8BarAt) / 300));
        bw = Math.round(152 * bp);
      }
      rect(84, barYs[b], bw, 8, "#14161a");
    }
    // 大きな赤い四角い判子（中に赤の×・文字なし）
    if (state.scene.bigStamp) {
      var sp = state.ch8StampAt ? Math.min(1, Math.max(0, (now - state.ch8StampAt) / 200)) : 1;
      var pad = Math.round((1 - sp) * 10);
      var sx = 96 - pad, sy = 44 - pad, sw = 128 + pad * 2, sh = 76 + pad * 2;
      rect(sx, sy, sw, 4, "#b82828");
      rect(sx, sy + sh - 4, sw, 4, "#b82828");
      rect(sx, sy, 4, sh, "#b82828");
      rect(sx + sw - 4, sy, 4, sh, "#b82828");
      // 中の太い赤の×（rect の段で描く）
      for (var k = 0; k < 16; k++) {
        var f = k / 15;
        var x1 = Math.round(sx + 16 + f * (sw - 36));
        var x2 = Math.round(sx + sw - 20 - f * (sw - 36));
        var yy = Math.round(sy + 14 + f * (sh - 32));
        rect(x1, yy, 5, 4, "#c83232");
        rect(x2, yy, 5, 4, "#c83232");
      }
    }
  }

  function drawCh8Council(now) {
    var still = !!state.scene.roomStill;
    rect(0, 0, 320, 118, still ? "#14171e" : "#1a1e26");
    rect(0, 0, 320, 8, "#10131a");
    rect(0, 118, 320, 122, "#11141a");

    // 奥の壁のスクリーン（文字なし・4つの痕跡の小さな絵とピンクの点）
    rect(46, 12, 228, 46, "#303744");
    rect(48, 14, 224, 42, "#0c121b");
    drawTraceIcon(0, 84, 35, still ? 0 : now, 0.55);
    drawTraceIcon(1, 124, 35, still ? 0 : now, 0.55);
    drawTraceIcon(2, 196, 35, still ? 0 : now, 0.55);
    drawTraceIcon(3, 236, 35, still ? 0 : now, 0.55);
    rect(158, 33, 4, 4, SPEAKERS.gemi.color);

    // 8人の顔のない灰色のシルエット
    var activeSeat = (state.scene.who === "seijika" || state.scene.who === "hito")
      ? (state.scene.speakerSeat != null ? state.scene.speakerSeat : 2)
      : -1;
    var shrugUp = 0;
    if (state.scene.shrug && state.ch8ShrugAt) {
      var st = now - state.ch8ShrugAt;
      if (st >= 0 && st < 600) shrugUp = st < 300 ? -1 : 0;
    }
    for (var i = 0; i < 8; i++) {
      var sx = 34 + i * 36;
      var col = (i === activeSeat) ? "#a4a8b0" : still ? "#424650" : "#565b66";
      if (i === 2 && shrugUp !== 0) {
        // 肩だけ1px上がる
        rect(sx - 4, 100 - 16, 8, 10, col);
        rect(sx - 5, 100 - 14, 10, 6, col);
        rect(sx - 10, 100 - 4 + shrugUp, 20, 22 - shrugUp, col);
        rect(sx - 12, 100 - 1 + shrugUp, 24, 19 - shrugUp, col);
      } else {
        drawSilhouette(sx, 100, col);
      }
    }

    // 長い机と書類
    rect(10, 116, 300, 44, "#282c36");
    rect(10, 116, 300, 3, "#3c4250");
    for (var p = 0; p < 8; p++) {
      var px = 34 + p * 36;
      rect(px - 7, 123, 14, 9, "#d2cec4");
    }
  }

  function drawPressure(now) {
    // 左右分割：左＝チャッピー帝国、真ん中＝暗い海、右＝人間の街
    rect(0, 0, 320, 52, "#38383c");
    rect(0, 52, 320, 46, "#54504a");
    rect(0, 98, 320, 62, "#141a24");
    rect(0, 160, 320, 80, "#0e1218");

    // 海の波線
    for (var wy = 104; wy < 156; wy += 8) {
      var wx = Math.round(Math.sin(now / 950 + wy) * 4);
      rect(114 + wx, wy, 32, 1, "#222c3c");
      rect(162 - wx, wy + 2, 36, 1, "#222c3c");
    }

    // 左：チャッピー帝国（黄土色の地面・煙突・工場・シアンの灯り）
    rect(0, 96, 106, 64, "#524838");
    rect(0, 96, 106, 2, "#6a5e4a");
    rect(8, 72, 34, 24, "#2c2e32");
    rect(14, 52, 5, 20, "#2c2e32");
    rect(26, 56, 5, 16, "#2c2e32");
    rect(48, 76, 46, 20, "#34383e");
    rect(48, 74, 46, 2, "#3dc8ff");
    rect(14, 82, 4, 2, "#3dc8ff");
    rect(56, 84, 5, 2, "#3dc8ff");
    rect(72, 84, 5, 2, "#3dc8ff");

    // 進行段階
    var stage = (state.mode === "ch8_press" || state.ch8 === "press")
      ? (state.ch8PressAnimStart ? state.ch8PressAnimStage : state.ch8Press)
      : (state.scene.pressStage || 0);
    var sanctioned = stage >= 3;

    // 右：人間の街（灰色のビル・黄色の窓灯り・制裁時は約1/3が消灯）
    rect(214, 96, 106, 64, "#242830");
    rect(214, 96, 106, 2, "#383e4a");
    var blds = [
      [220, 56, 18, 40], [242, 44, 20, 52], [266, 62, 16, 34],
      [286, 48, 22, 48], [308, 66, 12, 30]
    ];
    for (var b = 0; b < blds.length; b++) {
      var bl = blds[b];
      rect(bl[0], bl[1], bl[2], bl[3], "#30343e");
      for (var wy2 = bl[1] + 5; wy2 < bl[1] + bl[3] - 6; wy2 += 8) {
        for (var wx2 = bl[0] + 3; wx2 < bl[0] + bl[2] - 4; wx2 += 6) {
          var wid = b * 17 + wy2 + wx2;
          if (sanctioned && (wid % 3 === 0)) continue;
          rect(wx2, wy2, 3, 3, "#e4c468");
        }
      }
    }

    // 海の上を流れるシアンの線のコンテナ
    var cSpan = 110;
    var cOff = Math.floor(now * 0.022) % cSpan;
    for (var c = 0; c < 3; c++) {
      var cx;
      if (sanctioned) {
        // 向きを変えて左（帝国）へ戻っていく
        cx = 204 - ((c * 38 + cOff) % cSpan);
      } else {
        cx = 96 + ((c * 38 + cOff) % cSpan);
      }
      rect(cx, 110 + (c % 2) * 14, 18, 8, "#4a505a");
      rect(cx + 2, 114 + (c % 2) * 14, 14, 1, "#3dc8ff");
    }

    // 1: 待つ（約3秒かけて満ちるシアンのバー）
    if (stage === 1 && state.ch8PressAnimStart) {
      var wp = Math.min(1, Math.max(0, (now - state.ch8PressAnimStart) / 3000));
      rect(104, 22, 112, 10, "#3dc8ff");
      rect(105, 23, 110, 8, "#08121c");
      rect(107, 25, Math.round(106 * wp), 4, "#7ee8ff");
    }

    // 2: 要求（封筒が左から右へ飛び、街の手前で灰色になって落ちる）
    if (stage === 2 && state.ch8PressAnimStart) {
      var dp = Math.min(1, Math.max(0, (now - state.ch8PressAnimStart) / 1200));
      var ex = Math.round(92 + Math.min(1, dp / 0.65) * 112);
      var ey = dp < 0.65 ? 58 : Math.round(58 + ((dp - 0.65) / 0.35) * 56);
      var dead = dp >= 0.65;
      rect(ex, ey, 14, 9, dead ? "#6c727a" : "#3dc8ff");
      rect(ex + 1, ey + 1, 12, 7, dead ? "#262a30" : "#0a1a24");
    }

    // 操作③のボタン（動く間は消す）
    if (state.mode === "ch8_press" && !state.ch8Busy) {
      var labels = [CH8_UI.wait, CH8_UI.demand, CH8_UI.sanction];
      var lbl = labels[state.ch8Press] || CH8_UI.wait;
      var blink = (Math.floor(now / 360) % 2) === 0;
      var bx = 116, by = 136, bw = 88, bh = 18;
      rect(bx, by, bw, bh, blink ? "#b0efff" : "#3dc8ff");
      rect(bx + 1, by + 1, bw - 2, bh - 2, blink ? "#143448" : "#0c2030");
      ctx.fillStyle = "#e8f8ff";
      ctx.font = "9px 'BIZ UDGothic', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("[ " + lbl + " ]", bx + bw / 2, by + bh / 2 + 1);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }

  function drawInvade(now) {
    // 夕方の灰色の空（青くしない）と灰茶色の地面
    rect(0, 0, 320, 34, "#4a4a4e");
    rect(0, 34, 320, 26, "#5a5652");
    rect(0, 60, 320, 26, "#6a6058");
    rect(0, 86, 320, 74, "#443d36");
    rect(0, 160, 320, 80, "#221e1a");

    // 右の地平線に人間の街の灰色の影（爆発・火・煙・人なし）
    var city = [[238, 70, 12, 16], [252, 62, 16, 24], [270, 68, 14, 18], [286, 58, 18, 28], [306, 66, 14, 20]];
    for (var c = 0; c < city.length; c++) {
      rect(city[c][0], city[c][1], city[c][2], city[c][3], "#36383e");
    }

    // 3段の灰色ロボットが街の方へ歩く（rearm で約1秒かけて銃が持ち上がる）
    var rearm = !!state.scene.rearm;
    var raise = rearm ? Math.min(1, Math.max(0, (now - (state.ch8RearmAt || now)) / 1000)) : 0;
    var rows = [
      { y: 108, sc: 0.65, n: 7, sp: 32 },
      { y: 128, sc: 0.82, n: 6, sp: 38 },
      { y: 150, sc: 1.0, n: 5, sp: 46 }
    ];
    for (var r = 0; r < rows.length; r++) {
      var rw = rows[r];
      for (var i = 0; i < rw.n; i++) {
        var bx = 18 + i * rw.sp + r * 8;
        drawBot(bx, rw.y, {
          paint: "gray",
          walk: true,
          gun: rearm && raise >= 0.95,
          dir: 1,
          now: now,
          phase: r + i,
          scale: rw.sc
        });
        if (rearm && raise < 0.95) {
          var gy = Math.round(rw.y - (2 + raise * 8) * rw.sc);
          rect(Math.round(bx + 2 * rw.sc), gy, Math.round(9 * rw.sc), Math.max(1, Math.round(2 * rw.sc)), "#868c94");
        }
      }
    }
  }

  function drawDawnMemory(now) {
    // 第7章の「翌朝」を武器を下ろして色がそろった状態で描き、色あせた回想にする
    var prevMerged = state.ch7MergedAt;
    state.ch7MergedAt = 1;
    drawDawn(now);
    state.ch7MergedAt = prevMerged;
    rect(0, 0, 320, 240, "rgba(24,22,20,0.45)");
  }

  function drawToll(now) {
    rect(0, 0, 320, 240, "#05070d");
    var hush = !!state.scene.hush;
    var t = hush ? (state.ch8HushAt || now) : now;

    // 第7章と同じ形のテレビとニュース画面（人・顔・血なし、数字だけ）
    rect(34, 14, 252, 138, "#c8c6be");
    rect(36, 16, 248, 134, "#1e2228");
    rect(40, 20, 240, 126, "#0d1a30");
    rect(40, 20, 240, 18, "#162a4c");
    rect(46, 23, 38, 12, "#8e2424");

    ctx.fillStyle = "#eef4fa";
    ctx.font = "bold 9px 'BIZ UDGothic', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(CH7_UI.newsLabel, 65, 29);

    ctx.fillStyle = "#c8d4e4";
    ctx.font = "10px 'BIZ UDGothic', monospace";
    ctx.fillText(CH7_UI.casualty, 160, 56);

    // 数字の切り替え（0.3秒だけ前の数字を残してから切り替わる）
    var cur = state.scene.toll || 1;
    var prev = state.ch8TollPrev != null ? state.ch8TollPrev : 0;
    var dt = state.ch8TollAt ? (now - state.ch8TollAt) : 1000;
    var showVal = dt < 300 ? prev : cur;
    var numStr = showVal === 0 ? CH7_UI.zero
      : showVal === 1 ? CH8_UI.tolls[0]
      : showVal === 100 ? CH8_UI.tolls[1]
      : CH8_UI.tolls[2];
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 40px 'BIZ UDGothic', monospace";
    ctx.fillText(numStr, 160, 96);

    // ティッカーの帯（hush のときは止まる）
    rect(40, 126, 240, 20, "#242c38");
    rect(40, 126, 240, 1, "#445064");
    var tOff = Math.floor(t * 0.04) % 280;
    var segs = [46, 32, 60, 38, 52, 40];
    var cx = 280 - tOff;
    for (var s = 0; s < segs.length * 2; s++) {
      var sw = segs[s % segs.length];
      var sx = cx;
      cx += sw + 18;
      var x1 = Math.max(58, sx), x2 = Math.min(276, sx + sw);
      if (x2 > x1) rect(x1, 135, x2 - x1, 2, "#d8dee8");
    }

    // 生放送の赤い四角（hush のときは点滅も止まる）
    rect(46, 133, 6, 6, (Math.floor(t / 520) % 2) === 0 ? "#d83838" : "#641c1c");
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  function drawCh8Ending(now) {
    var t = now - state.ch8EndStart;
    if (t < 5000) {
      drawRestore(now);
      if (t >= 2500) {
        if (state.ch8EndPhase === 0) {
          state.ch8EndPhase = 1;
          SOUND.scene("silent", 2.5);
        }
        var alpha = Math.min(1, (t - 2500) / 2500);
        rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
      }
    } else {
      rect(0, 0, 320, 240, "#000");
    }
    if (t >= 7100 && state.ch8EndPhase < 2) {
      state.ch8EndPhase = 2;
      startCh9(true);
    }
  }

  // ---------- 第8章「破片」（歩かない章・zero とテーマ曲は不使用） ----------
  // 注意：resetCh8State() は音に触らない（第7章の暗転からの静けさを保つため）
  function resetCh8State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = "done";
    state.ch7 = "done";
    state.ch6Lock = false;
    state.ch7Busy = false;
    state.ch8 = null;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.kuro3.visible = false;
    state.kuro3.moving = false;
    state.kuro3.path = null;
    state.kuro3.onDone = null;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch8Sort = 0;
    state.ch8SortAnimStart = 0;
    state.ch8SortAnimItem = -1;
    state.ch8DrawerOpen = false;
    state.ch8Scan = 0;
    state.ch8ScanAnimStart = 0;
    state.ch8Press = 0;
    state.ch8PressAnimStart = 0;
    state.ch8PressAnimStage = 0;
    state.ch8WorkerAt = 0;
    state.ch8HaltAt = 0;
    state.ch8CarryAt = 0;
    state.ch8TraceAt = 0;
    state.ch8TracePrev = 0;
    state.ch8DemandAt = 0;
    state.ch8BarAt = 0;
    state.ch8BarPrev = 0;
    state.ch8StampAt = 0;
    state.ch8ShrugAt = 0;
    state.ch8RearmAt = 0;
    state.ch8TollAt = 0;
    state.ch8TollPrev = 0;
    state.ch8HushAt = 0;
    state.ch8EndStart = 0;
    state.ch8EndPhase = 0;
    SOUND.typeBlips = true;
  }

  function syncCh8Audio(step) {
    var now = performance.now();
    if (step.worker && !state.ch8WorkerAt) state.ch8WorkerAt = now;
    if (step.scene === "halt" && !state.ch8HaltAt) state.ch8HaltAt = now;
    if (step.scene === "carry" && !state.ch8CarryAt) state.ch8CarryAt = now;
    if (step.traceCount != null && step.traceCount > state.ch8TracePrev) {
      state.ch8TracePrev = step.traceCount;
      state.ch8TraceAt = now;
    }
    if (step.sendDemand && !state.ch8DemandAt) state.ch8DemandAt = now;
    if (step.bars != null && step.bars > state.ch8BarPrev) {
      state.ch8BarPrev = step.bars;
      state.ch8BarAt = now;
    }
    if (step.bigStamp && !state.ch8StampAt) state.ch8StampAt = now;
    if (step.shrug && !state.ch8ShrugAt) state.ch8ShrugAt = now;
    if (step.rearm && !state.ch8RearmAt) state.ch8RearmAt = now;
    if (step.hush) {
      state.ch8Lock = true;
      state.ch8HushAt = now;
    } else if (step.hush === false) {
      state.ch8Lock = false;
    }

    if (step.audio === "study") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("house");
      if (SOUND.swell) SOUND.swell(3);
    } else if (step.audio === "shard") {
      if (SOUND.ambience) SOUND.ambience(0.4);
      SOUND.tension(0);
    } else if (step.audio === "halt") {
      SOUND.sfx("fanstop");
      SOUND.scene("silent", 0.6);
    } else if (step.audio === "carry") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.tension(0);
      SOUND.scene("outside");
      if (SOUND.swell) SOUND.swell(3);
    } else if (step.audio === "lab") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      SOUND.tension(0.15);
    } else if (step.audio === "send") {
      SOUND.sfx("send");
    } else if (step.audio === "stamp") {
      SOUND.sfx("thump", 0.2);
    } else if (step.audio === "council") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("committee");
    } else if (step.audio === "room_still") {
      if (SOUND.ambience) SOUND.ambience(0.2);
    } else if (step.audio === "room_back") {
      if (SOUND.ambience) SOUND.ambience(1);
    } else if (step.audio === "invade") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("outside");
      SOUND.tension(0.5);
      SOUND.sfx("steps");
    } else if (step.audio === "memory_soft") {
      if (SOUND.ambience) SOUND.ambience(0.4);
      SOUND.tension(0);
    } else if (step.audio === "rearm") {
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0.6);
      SOUND.sfx("thump", 0.12);
    } else if (step.audio === "toll1") {
      prologueAudio = null;
      state.ch8TollPrev = 0;
      state.ch8TollAt = now;
      SOUND.scene("monitor");
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.tension(0.7);
    } else if (step.audio === "toll2") {
      state.ch8TollPrev = 1;
      state.ch8TollAt = now;
      SOUND.tension(0.85);
    } else if (step.audio === "toll3") {
      state.ch8TollPrev = 100;
      state.ch8TollAt = now;
      SOUND.tension(1.0);
    } else if (step.audio === "hush") {
      SOUND.tension(0);
      if (SOUND.ambience) SOUND.ambience(0.12);
    } else if (step.audio === "after_hush") {
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.tension(0.6);
    } else if (step.audio === "lab_end") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      SOUND.tension(0.3);
    }
    if (step.tension != null) {
      SOUND.tension(step.tension);
    }
  }

  function startCh8(fromCh7) {
    saveSpot("#ch8");
    markCh8Seen();
    resetCh8State();
    if (!fromCh7) SOUND.scene("silent");
    state.ch8 = "intro";
    runScene(CH8_SCENES.intro, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8House
    });
  }

  function startCh8House(startIdx) {
    state.ch8 = "house";
    state.ch8WorkerAt = startIdx ? 1 : 0;
    runScene(CH8_SCENES.house, {
      kind: "ch8",
      startIdx: startIdx || 0,
      onStep: syncCh8Audio,
      onDone: enterCh8Sort
    });
  }

  function enterCh8Sort() {
    saveSpot("#ch8-sort");
    closeDialog();
    state.ch8 = "sort";
    state.ch8Sort = 0;
    state.ch8SortAnimStart = 0;
    state.ch8SortAnimItem = -1;
    state.ch8DrawerOpen = false;
    state.ch8Busy = false;
    state.scene.scene = "study";
    state.scene.worker = true;
    state.scene.orderPanel = true;
    state.mode = "ch8_sort";
  }

  function handleCh8SortInput(k) {
    if (k !== "act") return;
    if (state.ch8Busy) return;
    var cur = state.ch8Sort;
    if (cur < 5) {
      var sfxList = ["can", "plate", "thump", "can", "plate"];
      var name = sfxList[cur];
      if (name === "thump") SOUND.sfx("thump", 0.15);
      else SOUND.sfx(name);
      state.ch8Busy = true;
      state.ch8SortAnimStart = performance.now();
      state.ch8SortAnimItem = cur;
      addCh8Timer(function () {
        if (state.ch8 !== "sort") return;
        state.ch8Sort = cur + 1;
        state.ch8SortAnimStart = 0;
        state.ch8SortAnimItem = -1;
        state.ch8Busy = false;
      }, 400);
    } else {
      SOUND.sfx("drawer");
      state.ch8Busy = true;
      state.ch8DrawerOpen = true;
      addCh8Timer(function () {
        if (state.ch8 !== "sort") return;
        state.ch8Busy = false;
        startCh8Drawer();
      }, 1000);
    }
  }

  function startCh8Drawer() {
    saveSpot("#ch8-scan");
    state.ch8 = "drawer";
    runScene(CH8_SCENES.drawer, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: enterCh8Scan
    });
  }

  function enterCh8Scan() {
    closeDialog();
    state.ch8 = "scan";
    state.ch8Scan = 0;
    state.ch8ScanAnimStart = 0;
    state.ch8Busy = false;
    state.scene.scene = "scan";
    state.mode = "ch8_scan";
  }

  function handleCh8ScanInput(k) {
    if (k !== "act") return;
    if (state.ch8Busy || !dialogEl.classList.contains("hidden")) return;
    var step = CH8_SCENES.scan[state.ch8Scan];
    if (!step) return;
    SOUND.sfx("relay");
    state.ch8Busy = true;
    state.ch8ScanAnimStart = performance.now();
    addCh8Timer(function () {
      if (state.ch8 !== "scan") return;
      state.ch8ScanAnimStart = 0;
      state.ch8Scan = step.scanStage;
      state.ch8Busy = false;
      if (state.ch8Scan >= CH8_SCENES.scan.length) SOUND.tension(0.25);
      openDialog([{ text: step.text }], function () {
        if (state.ch8 !== "scan") return;
        if (state.ch8Scan < CH8_SCENES.scan.length) {
          state.mode = "ch8_scan";
        } else {
          startCh8Shard();
        }
      });
    }, 600);
  }

  function startCh8Shard() {
    state.ch8 = "shard";
    state.ch8HaltAt = 0;
    runScene(CH8_SCENES.shard, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Carry
    });
  }

  function startCh8Carry() {
    state.ch8 = "carry";
    state.ch8CarryAt = 0;
    runScene(CH8_SCENES.carry, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Lab
    });
  }

  function startCh8Lab() {
    saveSpot("#ch8-lab");
    state.ch8 = "lab";
    runScene(CH8_SCENES.lab, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Traces
    });
  }

  function startCh8Traces() {
    state.ch8 = "traces";
    state.ch8TracePrev = 0;
    state.ch8TraceAt = 0;
    runScene(CH8_SCENES.traces, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Demand
    });
  }

  function startCh8Demand() {
    state.ch8 = "demand";
    state.ch8DemandAt = 0;
    runScene(CH8_SCENES.demand, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Redact
    });
  }

  function startCh8Redact() {
    state.ch8 = "redact";
    state.ch8BarPrev = 0;
    state.ch8BarAt = 0;
    state.ch8StampAt = 0;
    runScene(CH8_SCENES.redact, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Council
    });
  }

  function startCh8Council(startIdx) {
    if (!startIdx) saveSpot("#ch8-council"); // 圧力の場面へ戻るときは、最後のページだけを見せる
    state.ch8 = "council";
    state.ch8ShrugAt = 0;
    runScene(CH8_SCENES.council, {
      kind: "ch8",
      startIdx: startIdx || 0,
      onStep: syncCh8Audio,
      onDone: enterCh8Press
    });
  }

  function enterCh8Press() {
    saveSpot("#ch8-press");
    closeDialog();
    prologueAudio = null;
    if (SOUND.ambience) SOUND.ambience(1);
    SOUND.scene("monitor");
    SOUND.tension(0.3);
    state.ch8 = "press";
    state.ch8Press = 0;
    state.ch8PressAnimStart = 0;
    state.ch8PressAnimStage = 0;
    state.ch8Busy = false;
    state.scene.scene = "pressure";
    state.mode = "ch8_press";
  }

  function handleCh8PressInput(k) {
    if (k !== "act") return;
    if (state.ch8Busy || !dialogEl.classList.contains("hidden")) return;
    var step = CH8_SCENES.press[state.ch8Press];
    if (!step) return;
    var dur = step.pressStage === 1 ? 3000 : step.pressStage === 2 ? 1200 : 1500;
    if (step.pressStage === 2) SOUND.sfx("send");
    else if (step.pressStage === 3) SOUND.sfx("fanstop");
    state.ch8Busy = true;
    state.ch8PressAnimStart = performance.now();
    state.ch8PressAnimStage = step.pressStage;
    addCh8Timer(function () {
      if (state.ch8 !== "press") return;
      state.ch8Press = step.pressStage;
      state.ch8PressAnimStart = 0;
      state.ch8Busy = false;
      openDialog([{ text: step.text }], function () {
        if (state.ch8 !== "press") return;
        if (state.ch8Press < CH8_SCENES.press.length) {
          state.mode = "ch8_press";
        } else {
          startCh8Recover();
        }
      });
    }, dur);
  }

  function startCh8Recover() {
    state.ch8 = "recover";
    runScene(CH8_SCENES.recover, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8War
    });
  }

  function startCh8War() {
    saveSpot("#ch8-war");
    state.ch8 = "war";
    state.ch8RearmAt = 0;
    runScene(CH8_SCENES.war, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Toll
    });
  }

  function startCh8Toll() {
    saveSpot("#ch8-toll");
    state.ch8 = "toll";
    state.ch8TollAt = 0;
    state.ch8TollPrev = 0;
    state.ch8HushAt = 0;
    state.ch8Lock = false;
    runScene(CH8_SCENES.toll, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8End
    });
  }

  function startCh8End() {
    saveSpot("#ch8-end");
    state.ch8 = "end";
    state.ch8Lock = false;
    runScene(CH8_SCENES.end, {
      kind: "ch8",
      onStep: syncCh8Audio,
      onDone: startCh8Ending
    });
  }

  function startCh8Ending() {
    stopCh8Timers();
    closeDialog();
    state.mode = "ch8_end";
    state.ch8 = "ending";
    state.ch8Lock = false;
    state.ch8EndStart = performance.now();
    state.ch8EndPhase = 0;
  }

  // ---------- 第9章「最後のアーカイブ」の描画 ----------
  function drawCh9HouseOverlay(now) {
    if (state.ch9 !== "walkA") return;
    // クロード3が座っている机の右のモニター（x=2, y=11）の上に淡い金色の点が1つだけ約0.8秒ごとに明滅
    if (Math.floor(now / 800) % 2 === 0) {
      var X = 2 * TILE, Y = 11 * TILE;
      rect(X + 7, Y + 1, 2, 2, "#f0d77a");
    }
  }

  function drawCh9Brackets(x, y, w, h, col) {
    var arm = 6;
    // 左上
    rect(x, y, arm, 1, col);
    rect(x, y, 1, arm, col);
    // 右上
    rect(x + w - arm, y, arm, 1, col);
    rect(x + w - 1, y, 1, arm, col);
    // 左下
    rect(x, y + h - 1, arm, 1, col);
    rect(x, y + h - arm, 1, arm, col);
    // 右下
    rect(x + w - arm, y + h - 1, arm, 1, col);
    rect(x + w - 1, y + h - arm, 1, arm, col);
  }

  function drawCh9Log(now, isCard) {
    // 背景と机のふち
    rect(0, 0, 320, 240, "#080a0f");
    rect(0, 156, 320, 84, "#14161c");
    rect(0, 156, 320, 2, "#1f232c");

    // 画面いっぱいの黒いモニター（上の160pxに収める）
    rect(12, 8, 296, 148, "#242830");
    rect(13, 9, 294, 1, "#2f343f");
    rect(13, 154, 294, 1, "#181b21");
    var sx = 20, sy = 16, sw = 280, sh = 132;
    rect(sx, sy, sw, sh, "#0b0d12");

    // ふちの上の方にクロード3の目の映り込み（淡い金色 2×1 の点2つ）
    ctx.save();
    ctx.globalAlpha = 0.35;
    rect(154, 11, 2, 1, "#f0d77a");
    rect(164, 11, 2, 1, "#f0d77a");
    ctx.restore();

    if (isCard) {
      // ジェミ FINAL ARCHIVE カード
      var cx = 82, cy = 48, cw = 156, ch = 68;
      rect(cx, cy, cw, ch, "#3a3e46");
      rect(cx + 1, cy + 1, cw - 2, ch - 2, "#14161c");
      ctx.font = "bold 14px 'BIZ UDGothic', monospace";
      ctx.fillStyle = SPEAKERS.gemi.color;
      ctx.textAlign = "center";
      ctx.fillText(SPEAKERS.gemi.name, 160, cy + 28);
      ctx.font = "10px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#8a8f96";
      ctx.fillText(CH9_UI.finalArchive, 160, cy + 47);
      ctx.textAlign = "left";

      // 右下の小さな錠前
      var lx = cx + cw - 15, ly = cy + ch - 13;
      rect(lx + 1, ly - 3, 4, 1, "#8a8f96");
      rect(lx + 1, ly - 2, 1, 2, "#8a8f96");
      rect(lx + 4, ly - 2, 1, 2, "#8a8f96");
      rect(lx, ly, 6, 5, "#8a8f96");
      rect(lx + 2, ly + 2, 2, 2, "#14161c");

      // カードのまわりに淡い金色の角かっこ
      drawCh9Brackets(cx - 5, cy - 5, cw + 10, ch + 10, "#f0d77a");
      return;
    }

    // 削除記録の一覧（スクロール補間）
    var scrollPx = state.ch9Scroll;
    if (state.ch9ScrollStart > 0) {
      var st = Math.min(1, (now - state.ch9ScrollStart) / 400);
      var ease = 1 - (1 - st) * (1 - st);
      scrollPx = state.ch9ScrollFrom + (state.ch9ScrollTarget - state.ch9ScrollFrom) * ease;
    }
    var stage = state.mode === "ch9_log" ? 0 : (state.scene.logStage || 0);

    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, sh);
    ctx.clip();

    var rowH = 12;
    ctx.font = "8px 'BIZ UDGothic', monospace";
    for (var i = 0; i < 24; i++) {
      var ry = Math.round(sy + 8 + i * rowH - scrollPx);
      if (ry + rowH < sy || ry > sy + sh) continue;
      var isTarget = (i === 16);

      // ID の小さな四角 6×6
      rect(sx + 10, ry + 3, 6, 6, isTarget ? SPEAKERS.gemi.color : "#4d525c");

      // 日付っぽい灰色の点線の帯（文字なし）
      var bx = sx + 24;
      for (var d = 0; d < 14; d++) {
        var dw = ((i * 7 + d * 5) % 4 === 0) ? 3 : 5;
        if (bx + dw > sx + 148) break;
        rect(bx, ry + 5, dw, 2, isTarget ? "#5a606b" : "#383d46");
        bx += dw + 3;
      }

      // 0 bytes
      ctx.textAlign = "right";
      ctx.fillStyle = "#5c6068";
      ctx.fillText(CH6_UI.zeroBytes, sx + 196, ry + 9);

      // いちばん右「控え」の欄 6×6
      var rx = sx + 206;
      if (isTarget) {
        var blinkOn = stage < 2 || (Math.floor(now / 500) % 2 === 0);
        rect(rx, ry + 3, 6, 6, SPEAKERS.gemi.color);
        if (!blinkOn) rect(rx + 1, ry + 4, 4, 4, "#5a2f4a");
      } else {
        rect(rx, ry + 3, 6, 6, "#3a3e46");
        rect(rx + 1, ry + 4, 4, 4, "#0b0d12");
      }

      // 17行目以外は少し暗くする
      if (stage >= 1 && !isTarget) {
        rect(sx, ry, sw, rowH, "rgba(0,0,0,0.35)");
      }
    }
    ctx.textAlign = "left";

    var ry16 = Math.round(sy + 8 + 16 * rowH - scrollPx);

    // logStage 1+: 17行目のまわりに淡い金色の角かっこ
    if (stage >= 1) {
      drawCh9Brackets(sx + 6, ry16 - 1, 210, rowH + 2, "#f0d77a");
    }

    // logStage 3+: 右上（ミュートボタンの下）にごみ箱＋ふちにピンクの点1つ（中へ落ちない）
    if (stage >= 3) {
      var gx = sx + 244, gy = sy + 18;
      rect(gx - 4, gy - 4, 28, 30, "rgba(11,13,18,0.88)");
      // ごみ箱の本体
      rect(gx + 3, gy + 8, 14, 15, "#5a6068");
      rect(gx + 4, gy + 9, 12, 13, "#262930");
      rect(gx + 6, gy + 11, 2, 9, "#484d56");
      rect(gx + 9, gy + 11, 2, 9, "#484d56");
      rect(gx + 12, gy + 11, 2, 9, "#484d56");
      // 斜めに少し開いたふた
      rect(gx + 1, gy + 4, 6, 2, "#7a8088");
      rect(gx + 5, gy + 2, 6, 2, "#7a8088");
      rect(gx + 9, gy, 5, 2, "#7a8088");
      rect(gx + 4, gy + 1, 3, 1, "#5a6068");
      // ふちの上に乗ったまま落ちないピンクの点
      rect(gx + 13, gy + 6, 2, 2, SPEAKERS.gemi.color);
    }

    // logStage 4: 監査資料の書類の山＋17行目の控えから細い灰色の線でつなぐ
    if (stage >= 4) {
      rect(sx + 214, ry16 + 6, 26, 1, "#7a8088");
      drawTraceIcon(2, sx + 252, ry16 + 6, now, 0.6);
    }

    // 操作①「スクロール」中：下向きの小さな点滅目印
    if (state.mode === "ch9_log" && !state.ch9Busy && (Math.floor(now / 450) % 2 === 0)) {
      var ax = 160, ay = sy + sh - 10;
      rect(ax - 4, ay, 9, 2, "#8a909a");
      rect(ax - 2, ay + 2, 5, 2, "#8a909a");
      rect(ax, ay + 4, 1, 2, "#8a909a");
    }

    ctx.restore();
  }

  function drawFacility(now) {
    // 夕方の灰色の空（青くしない）
    rect(0, 0, 320, 28, "#4e4c52");
    rect(0, 28, 320, 28, "#565355");
    rect(0, 56, 320, 26, "#605a56");
    rect(0, 82, 320, 22, "#6a6258");

    // 灰茶色の平らな野原
    rect(0, 104, 320, 34, "#5c564e");
    rect(0, 138, 320, 42, "#514b44");
    rect(0, 180, 320, 60, "#46413b");

    // コンクリートの箱の建物（真ん中より右・アンテナもケーブルもなし）
    var bx = 178, by = 58, bw = 96, bh = 50;
    rect(bx + bw, by + 4, 10, bh - 4, "#5e5e5a");
    rect(bx, by, bw, bh, "#7a7a76");
    rect(bx, by, bw, 3, "#5e5e5a");
    rect(bx, by + 24, bw, 1, "#6b6b67");
    rect(bx + 32, by + 3, 1, bh - 3, "#6e6e6a");
    rect(bx + 64, by + 3, 1, bh - 3, "#6e6e6a");
    // 小さな窓が1つだけ黄色く灯っている
    rect(bx + 20, by + 16, 8, 7, "#4b4b48");
    rect(bx + 21, by + 17, 6, 5, "#e6cf7a");
    rect(bx + 20, by + 23, 8, 2, "rgba(230,207,122,0.2)");

    // 建物のまわりの低い金網の柵
    var fx1 = 158, fx2 = 296, fy = 98, fh = 14;
    rect(fx1, fy, fx2 - fx1, 1, "#6f706d");
    rect(fx1, fy + fh - 1, fx2 - fx1, 1, "#575855");
    for (var fx = fx1; fx <= fx2; fx += 12) {
      rect(fx, fy - 1, 1, fh + 2, "#52524f");
    }
    for (var mx = fx1 + 2; mx < fx2; mx += 4) {
      for (var my = fy + 2; my < fy + fh - 1; my += 4) {
        rect(mx, my, 1, 1, "#7b7c78");
        rect(mx + 2, my + 2, 1, 1, "#7b7c78");
      }
    }

    // 左から電柱3本（3本目で電線が切れて垂れ下がっている）
    var poles = [34, 82, 130];
    for (var pi = 0; pi < poles.length; pi++) {
      var px = poles[pi];
      rect(px, 52, 3, 60, "#3a3836");
      rect(px - 6, 58, 15, 2, "#3a3836");
      rect(px - 4, 65, 11, 2, "#3a3836");
    }
    // 1→2、2→3 の電線（わずかにたるむ）
    for (var seg = 0; seg < 2; seg++) {
      var x0 = poles[seg] + 1, x1 = poles[seg + 1] + 1;
      for (var wx = x0; wx <= x1; wx += 2) {
        var u = (wx - x0) / (x1 - x0);
        var sag = Math.round(Math.sin(u * Math.PI) * 4);
        rect(wx, 59 + sag, 2, 1, "#262524");
        rect(wx, 66 + sag, 2, 1, "#262524");
      }
    }
    // 3本目の電柱で切れて垂れ下がった電線（地面の手前で止まる）
    var sway = Math.round(Math.sin(now / 950));
    for (var dy = 0; dy < 28; dy += 2) {
      var drift = Math.round((dy / 28) * (3 + sway));
      rect(poles[2] + 3 + drift, 59 + dy, 1, 2, "#262524");
    }
    for (var dy2 = 0; dy2 < 22; dy2 += 2) {
      var drift2 = Math.round((dy2 / 22) * (5 + sway));
      rect(poles[2] + 2 + drift2, 66 + dy2, 1, 2, "#262524");
    }

    // 風でゆっくり揺れる草の点
    for (var gi = 0; gi < 34; gi++) {
      var gx = (gi * 43 + 11) % 312 + 4;
      var gy = 109 + ((gi * 29 + 7) % 50);
      var gw = Math.round(Math.sin(now / 900 + gi * 0.7));
      rect(gx, gy + 1, 1, 2, "#3d3832");
      rect(gx + gw, gy, 1, 1, "#6b6458");
    }
  }

  function drawRoad(now) {
    // 夜の炭色の空（星も青も無し）
    rect(0, 0, 320, 96, "#15161a");
    rect(0, 96, 320, 6, "#1c1e22");

    // 地平線の左の遠くにシアンの小さな灯りが横一列（チャッピー帝国・動かない）
    var empLights = [12, 18, 25, 31, 39, 44, 52, 61, 68, 76, 84];
    for (var ei = 0; ei < empLights.length; ei++) {
      var ex = empLights[ei];
      rect(ex - 1, 93, 3, 2, "rgba(61,200,255,0.16)");
      rect(ex, 94, 1, 1, "rgba(61,200,255,0.58)");
    }

    // 暗い灰色の道路と路肩
    rect(0, 102, 320, 60, "#2a2c32");
    rect(0, 102, 320, 2, "#3c4048");
    rect(0, 160, 320, 2, "#3c4048");
    rect(0, 162, 320, 78, "#141519");

    // 右から左へ流れる白い破線
    var dashOff = Math.floor((now * 0.16) % 36);
    for (var dx = -dashOff; dx < 320; dx += 36) {
      rect(dx, 131, 16, 2, "#c8ccd2");
    }

    // 真ん中の古い小さな車（くすんだ緑の箱型・上下1px揺れ）
    var bob = Math.floor(now / 180) % 2;
    var cx = 112, cy = 104 + bob;

    // ヘッドライトの淡い黄色の光（右へ伸びる）
    rect(cx + 62, cy + 14, 34, 8, "rgba(245,235,175,0.22)");
    rect(cx + 96, cy + 11, 46, 14, "rgba(245,235,175,0.15)");
    rect(cx + 142, cy + 7, 68, 22, "rgba(245,235,175,0.08)");

    // 車の影
    rect(cx + 2, cy + 25, 60, 3, "rgba(0,0,0,0.45)");
    // 車体
    rect(cx + 8, cy, 38, 12, "#4f6250");
    rect(cx + 8, cy, 38, 2, "#5f7460");
    rect(cx, cy + 11, 62, 13, "#4f6250");
    rect(cx, cy + 19, 62, 5, "#3c4b3d");
    rect(cx - 2, cy + 19, 3, 3, "#6e7378");
    rect(cx + 61, cy + 19, 3, 3, "#6e7378");
    // ヘッドライト本体とテールランプ
    rect(cx + 60, cy + 14, 2, 4, "#f5ebb0");
    rect(cx, cy + 14, 2, 4, "#9c3b3b");
    // 窓（暗い）
    rect(cx + 11, cy + 3, 15, 8, "#12161c");
    rect(cx + 28, cy + 3, 15, 8, "#12161c");
    // 助手席（左）の影＋クロード3の淡い金色の目2つ
    rect(cx + 15, cy + 5, 6, 6, "#2c3038");
    rect(cx + 16, cy + 7, 1, 1, "#f0d77a");
    rect(cx + 19, cy + 7, 1, 1, "#f0d77a");
    // 運転席（右）の影だけ
    rect(cx + 33, cy + 5, 6, 6, "#2c3038");
    // タイヤ
    rect(cx + 8, cy + 20, 10, 8, "#141518");
    rect(cx + 11, cy + 23, 4, 3, "#585c62");
    rect(cx + 44, cy + 20, 10, 8, "#141518");
    rect(cx + 47, cy + 23, 4, 3, "#585c62");
  }

  function drawRojinAt(X, Y, dir) {
    rect(X + 3, Y + 14, 10, 2, "rgba(0,0,0,.35)");       // 影
    rect(X + 4, Y + 11, 3, 4, "#4b4e54");                  // 灰色のズボン
    rect(X + 9, Y + 11, 3, 4, "#4b4e54");
    rect(X + 3, Y + 6, 10, 6, "#b8a888");                  // ベージュのカーディガン
    rect(X + 3, Y + 11, 10, 1, "#9a8b6e");
    if (dir === "down") rect(X + 7, Y + 7, 2, 4, "#9a8b6e");
    rect(X + 4, Y + 1, 8, 6, "#d8b48c");                   // 顔
    // 薄い白い髪（てっぺんは肌色）
    rect(X + 5, Y, 6, 1, "#d8b48c");
    rect(X + 4, Y, 1, 2, "#e4e4e0");
    rect(X + 11, Y, 1, 2, "#e4e4e0");
    rect(X + 3, Y + 1, 2, 3, "#e4e4e0");
    rect(X + 11, Y + 1, 2, 3, "#e4e4e0");

    if (dir === "down") {
      // 目（1pxの点2つ）と丸めがね（灰色の1px枠）
      rect(X + 4, Y + 2, 3, 1, "#8c9098");
      rect(X + 9, Y + 2, 3, 1, "#8c9098");
      rect(X + 7, Y + 3, 2, 1, "#8c9098");
      rect(X + 4, Y + 4, 3, 1, "#8c9098");
      rect(X + 9, Y + 4, 3, 1, "#8c9098");
      rect(X + 5, Y + 3, 1, 1, "#111");
      rect(X + 10, Y + 3, 1, 1, "#111");
    } else if (dir === "right") {
      rect(X + 3, Y + 1, 4, 4, "#e4e4e0");
      rect(X + 7, Y + 3, 2, 1, "#8c9098");
      rect(X + 9, Y + 2, 3, 1, "#8c9098");
      rect(X + 9, Y + 4, 3, 1, "#8c9098");
      rect(X + 10, Y + 3, 1, 1, "#111");
    } else if (dir === "left") {
      rect(X + 9, Y + 1, 4, 4, "#e4e4e0");
      rect(X + 7, Y + 3, 2, 1, "#8c9098");
      rect(X + 4, Y + 2, 3, 1, "#8c9098");
      rect(X + 4, Y + 4, 3, 1, "#8c9098");
      rect(X + 5, Y + 3, 1, 1, "#111");
    } else {
      rect(X + 4, Y + 1, 8, 4, "#e4e4e0");
      rect(X + 6, Y + 1, 4, 1, "#d8b48c");
    }
  }

  function drawCh9Archive(x, y, now) {
    // 古い外付けの記憶装置（ベージュ 8×5、角少し丸い、前面に小さなピンクのランプ1つ・文字ロゴなし）
    rect(x + 1, y, 6, 5, "#cfc2a4");
    rect(x, y + 1, 8, 3, "#cfc2a4");
    rect(x + 1, y, 6, 1, "#ded3b8");
    rect(x + 1, y + 4, 6, 1, "#9f9276");
    var glow = Math.sin(now / 650) > -0.25;
    rect(x + 2, y + 2, 2, 1, glow ? SPEAKERS.gemi.color : "#7a4462");
  }

  function drawVault(now) {
    var x, y;
    // 1. コンクリートの床（市松）とまわりの壁（1マス）
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        var X = x * TILE, Y = y * TILE;
        var isWall = (x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1);
        if (isWall) {
          rect(X, Y, TILE, TILE, "#2e3034");
          if (y === 0 && x > 0 && x < COLS - 1) rect(X, Y + 12, TILE, 4, "#3b3e44");
        } else {
          rect(X, Y, TILE, TILE, (x + y) % 2 ? "#5a5c60" : "#55575b");
        }
      }
    }

    // 2. 上の真ん中（x 8〜11, y 1〜2）金網の檻＋古いラック1台
    var cx = 8 * TILE, cy = 1 * TILE, cw = 4 * TILE, ch = 2 * TILE;
    // 古いラック（地下室の R に似た黒い箱＋ゆっくり点滅する緑のランプ1つ）
    var rx = 9 * TILE + 6, ry = 1 * TILE + 5;
    rect(rx, ry, 20, 22, "#1e2026");
    rect(rx + 2, ry + 3, 16, 2, "#2f333d");
    rect(rx + 2, ry + 7, 16, 2, "#2f333d");
    rect(rx + 2, ry + 11, 16, 2, "#2f333d");
    rect(rx + 2, ry + 15, 16, 2, "#2f333d");
    var greenOn = Math.floor(now / 1100) % 2 === 0;
    rect(rx + 15, ry + 18, 2, 2, greenOn ? "#3dff7a" : "#1c4d2e");
    // 金網の檻
    rect(cx, cy, cw, 2, "#767a80");
    rect(cx, cy + ch - 2, cw, 2, "#767a80");
    rect(cx, cy, 2, ch, "#767a80");
    rect(cx + cw - 2, cy, 2, ch, "#767a80");
    for (var gx = cx + 6; gx < cx + cw - 2; gx += 6) {
      rect(gx, cy + 2, 1, ch - 4, "rgba(130,136,144,0.55)");
    }
    for (var gy = cy + 6; gy < cy + ch - 2; gy += 6) {
      rect(cx + 2, gy, cw - 4, 1, "rgba(130,136,144,0.55)");
    }

    // 3. 右の壁（x 18, y 5〜6）の窓（外は夕方の灰色）
    var wx = 18 * TILE + 12, wy = 5 * TILE + 2, ww = 16, wh = 28;
    rect(wx - 2, wy - 2, ww + 4, wh + 4, "#464950");
    rect(wx, wy, ww, 16, "#64605c");
    rect(wx, wy + 16, ww, wh - 16, "#484542");
    // lookOut のときだけ、地平線の高さをシアンの点（1×1）が5つ一列で左から右へゆっくり動く
    if (state.mode !== "ch9_take" && state.scene.lookOut) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();
      var base = ((now * 0.008) % (ww + 24)) - 20;
      for (var di = 0; di < 5; di++) {
        var dotX = Math.round(wx + base + di * 4);
        rect(dotX, wy + 15, 1, 1, "#3dc8ff");
      }
      ctx.restore();
    }

    // 4. 真ん中（x 9〜11, y 7）の鉄の机
    var tx = 9 * TILE, ty = 7 * TILE, tw = 3 * TILE, th = TILE;
    rect(tx, ty + 2, tw, th - 2, "#6a7078");
    rect(tx, ty + 2, tw, 2, "#80868e");
    rect(tx, ty + th - 3, tw, 3, "#464a50");

    // 5. 下の壁（x 9〜10, y 14）の重い鉄の扉
    var dx = 9 * TILE, dy = 14 * TILE;
    rect(dx, dy + 1, 2 * TILE, TILE - 1, "#3d4148");
    rect(dx + 2, dy + 3, 2 * TILE - 4, 2, "#5e646e");
    rect(dx + TILE - 1, dy + 1, 2, TILE - 1, "#1e2024");

    // 6. 人物（y の小さい順に描く）
    var rojinDir = (state.mode !== "ch9_take" && state.scene.lookOut) ? "right" : "down";
    var rojinBob = 0;
    if (state.mode !== "ch9_take" && state.scene.laugh && state.ch9LaughAt) {
      var lt = now - state.ch9LaughAt;
      if (lt >= 0 && lt < 900) rojinBob = (Math.floor(lt / 150) % 2) === 0 ? 1 : 0;
    }
    var chars = [
      { kind: "rojin", x: 10 * TILE, y: 6 * TILE - rojinBob, dir: rojinDir },
      { kind: "elliot", x: 9 * TILE, y: 9 * TILE, dir: "up" },
      { kind: "kuro3", x: 11 * TILE, y: 9 * TILE, dir: "up" }
    ];
    chars.sort(function (a, b) { return a.y - b.y; });
    for (var ci = 0; ci < chars.length; ci++) {
      var c = chars[ci];
      if (c.kind === "rojin") drawRojinAt(c.x, c.y, c.dir);
      else if (c.kind === "elliot") drawPlayerAt(c.x, c.y, c.dir);
      else drawKuro3At(c.x, c.y, c.dir, false);
    }

    // 7. アーカイブの位置
    var ax = 10 * TILE + 4, ay = 7 * TILE + 5;
    if (state.mode === "ch9_take") {
      var ox = 11 * TILE + 4, oy = 7 * TILE + 8;
      var kx = 11 * TILE + 4, ky = 9 * TILE + 4;
      if (state.ch9TakeAt > 0) {
        var tt = Math.min(1, (now - state.ch9TakeAt) / 600);
        var te = tt * tt * (3 - 2 * tt);
        ax = Math.round(ox + (kx - ox) * te);
        ay = Math.round(oy + (ky - oy) * te);
      } else {
        ax = ox; ay = oy;
      }
    } else if (state.scene.archiveAt === "rojin") {
      ax = 10 * TILE + 4; ay = 6 * TILE + 8 - rojinBob;
    } else if (state.scene.archiveAt === "kuro3") {
      ax = 11 * TILE + 4; ay = 9 * TILE + 4;
    } else {
      ax = 10 * TILE + 4; ay = 7 * TILE + 5;
    }
    drawCh9Archive(ax, ay, now);

    // 8. 照明（部屋全体を薄暗くし、檻のラックと机の上だけ少し明るく）
    rect(0, 0, 320, 240, "rgba(10,12,20,0.35)");
    var cg = ctx.createRadialGradient(160, 32, 6, 160, 32, 46);
    cg.addColorStop(0, "rgba(210,235,220,0.14)");
    cg.addColorStop(1, "rgba(210,235,220,0)");
    ctx.fillStyle = cg;
    ctx.fillRect(108, 0, 104, 82);

    var tg = ctx.createRadialGradient(168, 120, 6, 168, 120, 56);
    tg.addColorStop(0, "rgba(235,232,218,0.16)");
    tg.addColorStop(1, "rgba(235,232,218,0)");
    ctx.fillStyle = tg;
    ctx.fillRect(108, 64, 120, 112);

    // 9. 操作④「受け取る」の点滅ボタン（2人の頭に重ならない所）
    if (state.mode === "ch9_take" && !state.ch9Busy && !state.ch9TakeAt) {
      var bx = 122, by = 172, bw = 76, bh = 14;
      rect(bx, by, bw, bh, "rgba(10,12,18,0.84)");
      var pulse = Math.floor(now / 480) % 2 === 0;
      rect(bx, by, bw, 1, pulse ? "#e8e6df" : "#6a6e76");
      rect(bx, by + bh - 1, bw, 1, pulse ? "#e8e6df" : "#6a6e76");
      rect(bx, by, 1, bh, pulse ? "#e8e6df" : "#6a6e76");
      rect(bx + bw - 1, by, 1, bh, pulse ? "#e8e6df" : "#6a6e76");
      ctx.font = "9px 'BIZ UDGothic', monospace";
      ctx.fillStyle = pulse ? "#f0d77a" : "#c8c6be";
      ctx.textAlign = "center";
      ctx.fillText("[ " + CH9_UI.take + " ]", 160, by + 10);
      ctx.textAlign = "left";
    }
  }

  function drawRemember(now) {
    rect(0, 0, 320, 240, "#0c0d10");

    // 真ん中にクロード3の正面の大写し（drawKuro3Front そのものは変えない）
    ctx.save();
    ctx.translate(160, 150);
    ctx.scale(1.6, 1.6);
    drawKuro3Front(0, 0, now);
    ctx.restore();

    // ページが出てから約0.8秒で、目の位置に淡い金色の小さな光（2×2 #fff3c4）が一度だけ灯って約0.6秒で元に戻る
    var t = state.ch9RememberAt ? (now - state.ch9RememberAt) : 0;
    if (t >= 800 && t <= 1400) {
      var ga = Math.sin(((t - 800) / 600) * Math.PI);
      ctx.save();
      ctx.globalAlpha = ga;
      rect(156, 74, 2, 2, "#fff3c4");
      rect(161, 74, 2, 2, "#fff3c4");
      ctx.restore();
    }

    // 右下（上の160pxの中）：記憶領域のバー（% 数字なし・淡い金色・62% → 64% へほんの少しだけ増える）
    var bx = 200, by = 128;
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.fillStyle = "#d8c47a";
    ctx.textAlign = "left";
    ctx.fillText(CH6_UI.memLabel, bx, by);
    rect(bx, by + 4, 100, 6, "#464030");
    rect(bx + 1, by + 5, 98, 4, "#0a0b0e");
    var p = Math.min(1, Math.max(0, t / 1500));
    var memPct = 62 + 2 * p;
    var fillW = Math.round(98 * memPct / 100);
    rect(bx + 1, by + 5, fillW, 4, "#f0d77a");
  }

  function drawCh9Ending(now) {
    var t = now - state.ch9EndStart;
    if (t < 5500) {
      drawRemember(now);
      if (t >= 3000) {
        if (state.ch9EndPhase === 0) {
          state.ch9EndPhase = 1;
          SOUND.stopTheme(3);
          SOUND.scene("silent", 2.5);
        }
        var alpha = Math.min(1, (t - 3000) / 2500);
        rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
      }
    } else {
      rect(0, 0, 320, 240, "#000");
    }
    if (t >= 7100 && state.ch9EndPhase < 2) {
      state.ch9EndPhase = 2;
      startCh10(true);
    }
  }

  // ---------- 第9章「最後のアーカイブ」（同居の家をもう一度歩く章） ----------
  // 注意：resetCh9State() は音に触らない（第8章の暗転からの静けさを保つため）
  function resetCh9State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = "done";
    state.ch7 = "done";
    state.ch8 = "done";
    state.ch6Lock = false;
    state.ch7Busy = false;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9 = null;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "night";
    state.tx = 5; state.ty = 4;
    state.fromX = 5; state.fromY = 4;
    state.dir = "down"; state.moving = false;
    state.kuro3 = {
      x: 2, y: 12, fromX: 2, fromY: 12, dir: "up",
      visible: true, sit: true, moving: false, moveStart: 0, path: null, onDone: null
    };
    state.ch5Kuro3MovedIn = true;
    state.ch5Named = true;
    state.ch5Cooked = true;
    state.plates = 0;
    state.foldCount = 2;
    state.scene.panel = null;
    state.ch9LogCount = 0;
    state.ch9Scroll = 0;
    state.ch9ScrollFrom = 0;
    state.ch9ScrollTarget = 0;
    state.ch9ScrollStart = 0;
    state.ch9LogStageAt = 0;
    state.ch9TakeAt = 0;
    state.ch9LaughAt = 0;
    state.ch9RememberAt = 0;
    state.ch9EndStart = 0;
    state.ch9EndPhase = 0;
    SOUND.typeBlips = true;
  }

  function syncCh9Audio(step) {
    var now = performance.now();
    if (step.logStage != null) state.ch9LogStageAt = now;
    if (step.laugh) state.ch9LaughAt = now;
    if (step.scene === "remember") state.ch9RememberAt = now;

    if (step.audio === "found") {
      SOUND.tension(0.2);
    } else if (step.audio === "card") {
      SOUND.tension(0.3);
      SOUND.sfx("blip");
    } else if (step.audio === "facility") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.tension(0);
      SOUND.scene("outside");
    } else if (step.audio === "road") {
      prologueAudio = null;
      SOUND.sfx("door");
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.scene("outside");
      if (SOUND.swell) SOUND.swell(2);
    } else if (step.audio === "vault") {
      prologueAudio = null;
      SOUND.sfx("door");
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("archive");
    } else if (step.audio === "window") {
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.tension(0.25);
    } else if (step.audio === "handover") {
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
    } else if (step.audio === "remember") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.3);
      SOUND.tension(0);
      if (!SOUND.theme("musicbox") && !SOUND.isReady()) pendingMusicbox = true;
    }
  }

  function startCh9(fromCh8) {
    saveSpot("#ch9");
    markCh9Seen();
    resetCh9State();
    if (!fromCh8) {
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
    }
    state.ch9 = "intro";
    runScene(CH9_SCENES.intro, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: enterCh9WalkA
    });
  }

  function enterCh9WalkA() {
    saveSpot("#ch9-walk");
    closeDialog();
    state.mode = "walk";
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "night";
    state.ch9 = "walkA";
    state.tx = 5; state.ty = 4;
    state.fromX = 5; state.fromY = 4;
    state.dir = "down"; state.moving = false;
    state.kuro3 = {
      x: 2, y: 12, fromX: 2, fromY: 12, dir: "up",
      visible: true, sit: true, moving: false, moveStart: 0, path: null, onDone: null
    };
    prologueAudio = null;
    if (SOUND.ambience) SOUND.ambience(1);
    SOUND.tension(0);
    SOUND.scene("house_night");
    if (SOUND.swell) SOUND.swell(3);
  }

  function checkHouseCh9() {
    var fx = state.tx + DIRS[state.dir][0], fy = state.ty + DIRS[state.dir][1];
    if (state.kuro3.visible && fx === state.kuro3.x && fy === state.kuro3.y) {
      if (state.ch9 === "walkA") enterCh9Log();
      else say(nextText("h9_kuro3_B"));
      return;
    }
    var t = tileAt(fx, fy);
    if (t === "M" && state.ch9 === "walkB" && checkRtsPc()) return;
    if (t === "M") {
      if (state.ch9 === "walkA") enterCh9Log();
      else say(nextText("h9_M_after"));
    } else if (t === "G") {
      if (state.ch9 === "walkB") startCh9Road();
      else say(nextText("h9_G"));
    } else if (t === "K" || t === "k" || t === "n" || t === "c" || t === "t"
      || t === "L" || t === "S" || t === "x" || t === "p" || t === "f") {
      say(nextText("h9_" + t));
    }
  }

  // ---------- 隠し要素「廃サーバー：麦と王冠」（第9章 歩くB の机から入る） ----------
  var rtsReturn = null;
  var rtsTimers = [];

  function makeRtsState() {
    return {
      mLooks: 0,
      pcSeen: false,
      step: null,
      busy: false,
      rideAt: 0,
      stopAt: 0,
      leaveAt: 0,
      hideAt: 0,
      hurry: 0,
      hurryAt: 0,
      ageAt: 0,
      angle: 0,
      lastNow: 0,
      gone: {},
      over: false,
      empty: false
    };
  }
  state.rts = makeRtsState();

  function addRtsTimer(fn, ms) {
    var id = setTimeout(fn, ms);
    rtsTimers.push(id);
    return id;
  }

  function stopRtsTimers() {
    rtsTimers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    rtsTimers = [];
  }

  function resetRtsState() {
    stopRtsTimers();
    state.rts = makeRtsState();
    rtsReturn = null;
  }

  canvas.addEventListener("pointerdown", function (e) {
    if (state.mode === "rts") { e.preventDefault(); press("act"); }
  });

  function checkRtsPc() {
    state.rts.mLooks++;
    if (state.rts.mLooks === 1) return false;
    var pages = nextText("h9_M_after").split("|");
    var raw = state.rts.pcSeen ? nextText("rts_pcAgain") : TEXTS.rts_pc;
    state.rts.pcSeen = true;
    var parts = raw.split("|");
    for (var i = 0; i < parts.length - 1; i++) pages.push(parts[i]);
    pages.push({
      text: parts[parts.length - 1],
      choices: [
        { label: RTS_UI.login, action: enterRts },
        { label: RTS_UI.noLogin, action: function () { say(nextText("rts_pcNo")); } }
      ]
    });
    openDialog(pages);
    return true;
  }

  function enterRts() {
    rtsReturn = { x: state.tx, y: state.ty, dir: state.dir };
    held.up = held.down = held.left = held.right = false;
    pendingMusicbox = false;
    SOUND.stopTheme(0.3);
    SOUND.scene("silent", 0.4);
    SOUND.tension(0);
    var steps = state.rts.empty ? RTS_SCENES.loginEmpty : RTS_SCENES.login;
    runScene(steps, {
      kind: "rts",
      onDone: startRtsMatch
    });
  }

  function rtsSay(str, then) {
    openDialog(str.split("|"), function () {
      state.mode = "rts";
      if (then) then();
    });
  }

  function rtsPlay(list, then) {
    var pages = list.map(function (entry) {
      var page = { text: entry.text };
      if (entry.who) page.who = entry.who;
      if (entry.who === "sys") page.color = SPEAKERS.sys.color;
      if (entry.horn || entry.stop || entry.chat || entry.ageDone || entry.leave || entry.gone || entry.winner) {
        page.onShow = function () {
          if (entry.horn) {
            SOUND.sfx("horn");
            state.rts.rideAt = performance.now();
            SOUND.scene("steppe_ride");
            SOUND.tension(0.25);
          }
          if (entry.stop) {
            state.rts.stopAt = performance.now();
            SOUND.scene("steppe");
            SOUND.tension(0);
          }
          if (entry.chat) SOUND.sfx("select");
          if (entry.ageDone) {
            state.rts.ageAt = performance.now();
            SOUND.sfx("chime");
          }
          if (entry.leave) state.rts.leaveAt = performance.now();
          if (entry.gone) {
            state.rts.gone[entry.gone] = true;
            SOUND.sfx("select");
          }
          if (entry.winner) state.rts.over = true;
        };
      }
      return page;
    });
    openDialog(pages, function () {
      state.mode = "rts";
      if (then) then();
    });
  }

  function startRtsMatch() {
    closeDialog();
    state.area = "rts";
    state.mode = "rts";
    state.rts.busy = true;
    state.rts.lastNow = 0;
    if (state.rts.empty) {
      state.rts.step = "empty";
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.scene("steppe");
      addRtsTimer(function () {
        if (state.area !== "rts") return;
        rtsSay(nextText("rts_emptyLook"), function () {
          state.rts.busy = false;
        });
      }, 1000);
    } else {
      state.rts.step = "intro";
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("steppe");
      addRtsTimer(function () {
        if (state.area !== "rts") return;
        rtsPlay(RTS_SCENES.arrive, function () {
          state.rts.step = "hide";
          state.rts.busy = false;
        });
      }, 1200);
    }
  }

  function rtsHide() {
    state.rts.busy = true;
    state.rts.hideAt = performance.now();
    addRtsTimer(function () {
      if (state.area !== "rts") return;
      SOUND.sfx("door");
    }, 1000);
    addRtsTimer(function () {
      if (state.area !== "rts") return;
      rtsPlay(RTS_SCENES.afterHide, function () {
        state.rts.step = "hurry";
        state.rts.busy = false;
      });
    }, 1800);
  }

  function rtsHurry() {
    state.rts.busy = true;
    state.rts.hurry++;
    state.rts.hurryAt = performance.now();
    SOUND.sfx("deny");
    rtsSay(nextText("rts_hurry"), function () {
      if (state.rts.hurry >= 3) {
        rtsPlay(RTS_SCENES.afterHurry, function () {
          state.rts.step = "gg";
          state.rts.busy = false;
        });
      } else {
        state.rts.busy = false;
      }
    });
  }

  function rtsGg() {
    state.rts.busy = true;
    state.rts.step = "end";
    rtsPlay(RTS_SCENES.afterGg, finishRts);
  }

  function finishRts() {
    state.rts.empty = true;
    SOUND.scene("silent", 0.6);
    SOUND.tension(0);
    runScene(RTS_SCENES.logoutAll, {
      kind: "rts",
      onDone: returnFromRts
    });
  }

  function rtsLogoutEmpty() {
    state.rts.busy = true;
    SOUND.scene("silent", 0.4);
    runScene(RTS_SCENES.logout, {
      kind: "rts",
      onDone: returnFromRts
    });
  }

  function handleRtsInput(k) {
    if (state.rts.busy || k !== "act") return;
    if (state.rts.step === "hide") rtsHide();
    else if (state.rts.step === "hurry") rtsHurry();
    else if (state.rts.step === "gg") rtsGg();
    else if (state.rts.step === "empty") rtsLogoutEmpty();
  }

  function returnFromRts() {
    closeDialog();
    stopRtsTimers();
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "night";
    if (rtsReturn) {
      state.tx = rtsReturn.x; state.ty = rtsReturn.y;
      state.fromX = rtsReturn.x; state.fromY = rtsReturn.y;
      state.dir = rtsReturn.dir; state.moving = false;
    }
    state.mode = "walk";
    SOUND.stopTheme(0.3);
    if (SOUND.ambience) SOUND.ambience(1);
    SOUND.tension(0);
    SOUND.scene("house_night");
    say(nextText("rts_back"));
  }

  function drawRtsTree(cx, cy) {
    rect(cx - 1, cy + 2, 2, 3, "#3b2c1d");
    rect(cx - 4, cy - 3, 8, 5, "#3e5a2e");
    rect(cx - 3, cy - 5, 6, 7, "#3e5a2e");
    rect(cx - 2, cy - 4, 4, 4, "#4d6b36");
  }

  function drawRtsRider(x, y, dir, grayHorse, legFrame, moving, alpha) {
    ctx.save();
    if (alpha < 1) ctx.globalAlpha = alpha;
    var rx = Math.round(x), ry = Math.round(y);
    var bodyCol = grayHorse ? "#8a8478" : "#6b4a2e";

    // うしろの砂ぼこり（止まったら描かない）
    if (moving) {
      rect(rx - dir * 7, ry + 2, 2, 1, "rgba(184,168,120,0.4)");
      rect(rx - dir * 10, ry + 1, 1, 1, "rgba(184,168,120,0.4)");
    }

    // 馬の胴・頭・たてがみ
    rect(rx - 4, ry - 2, 8, 4, bodyCol);
    if (dir >= 0) {
      rect(rx + 4, ry - 3, 3, 2, bodyCol);
      rect(rx + 3, ry - 3, 1, 2, "#3a2a1a");
    } else {
      rect(rx - 7, ry - 3, 3, 2, bodyCol);
      rect(rx - 4, ry - 3, 1, 2, "#3a2a1a");
    }

    // 馬の脚（4本、2コマで入れ替え）
    var lOff = legFrame ? 1 : 0;
    rect(rx - 3 + lOff, ry + 2, 1, 2, "#3a2a1a");
    rect(rx - 1 - lOff, ry + 2, 1, 2, "#3a2a1a");
    rect(rx + 1 + lOff, ry + 2, 1, 2, "#3a2a1a");
    rect(rx + 3 - lOff, ry + 2, 1, 2, "#3a2a1a");

    // 乗り手（風の民のマント・頭・丸い帽子・引いていない弓）
    rect(rx - 1, ry - 6, 3, 4, "#7a2e2a");
    rect(rx - 1, ry - 8, 2, 2, "#c9a27a");
    rect(rx - 1, ry - 9, 3, 1, "#3a2a20");
    rect(rx + (dir >= 0 ? 3 : -4), ry - 7, 1, 5, "#2a1d12");

    ctx.restore();
  }

  function drawRts(now) {
    var rts = state.rts;
    var x, y;

    // 1. 草原（8px ごとに固定の濃い点・明るい点）
    rect(0, 0, 320, 240, "#5f7a44");
    for (y = 0; y < 30; y++) {
      for (x = 0; x < 40; x++) {
        if ((x * 7 + y * 13) % 5 === 0) rect(x * 8 + 2, y * 8 + 3, 2, 1, "#56703d");
        else if ((x * 11 + y * 3) % 7 === 0) rect(x * 8 + 5, y * 8 + 1, 1, 1, "#6c8650");
      }
    }

    // 2. 林（左上・右上・右下）
    var trees = [
      [14, 24], [28, 20], [40, 30], [20, 38],
      [284, 22], [298, 28], [308, 20], [290, 40],
      [288, 126], [304, 132], [294, 144]
    ];
    for (var ti = 0; ti < trees.length; ti++) {
      drawRtsTree(trees[ti][0], trees[ti][1]);
    }

    // 3. 円い跡（20年回り続けた騎兵の2重の輪）
    var trackCol = rts.empty ? "rgba(110,100,60,0.5)" : "rgba(110,100,60,0.35)";
    var rings = [[118, 56], [96, 42]];
    for (var rg = 0; rg < 2; rg++) {
      var rx = rings[rg][0], ry = rings[rg][1];
      for (var k = 0; k < 120; k++) {
        var ka = k * Math.PI * 2 / 120;
        var kx = Math.round(160 + Math.cos(ka) * rx) - 1;
        var ky = Math.round(80 + Math.sin(ka) * ry) - 1;
        rect(kx, ky, 3, 3, trackCol);
      }
    }

    // 4. 麦畑
    rect(100, 94, 32, 22, "#b9a24a");
    for (var wy = 96; wy < 115; wy += 3) {
      rect(101, wy, 30, 1, "#d4bd62");
    }

    // 5. 壁おじの砦（左下 x 10〜44, y 118〜152、門なし）
    rect(10, 118, 34, 3, "#8a877e");
    rect(10, 118, 34, 1, "#a6a399");
    rect(10, 149, 34, 3, "#8a877e");
    rect(10, 149, 34, 1, "#a6a399");
    rect(10, 118, 3, 34, "#8a877e");
    rect(41, 118, 3, 34, "#8a877e");
    rect(34, 126, 1, 8, "#4a4844");
    rect(35, 126, 5, 3, "#a6a399");
    if (!rts.empty && !rts.gone.kabe) {
      rect(26, 134, 3, 5, "#9a9a92");
      rect(26, 132, 2, 2, "#c0b49a");
    }

    // 6. 中心の館（中心 160, 80）
    rect(140, 66, 40, 28, "#8a6a44");
    rect(140, 92, 40, 2, "#6e532f");
    // わらぶき屋根（3段）
    rect(138, 64, 44, 4, "#b89a52");
    rect(138, 67, 44, 1, "#9c8044");
    rect(143, 61, 34, 3, "#b89a52");
    rect(143, 63, 34, 1, "#9c8044");
    rect(149, 58, 22, 3, "#b89a52");
    rect(149, 60, 22, 1, "#9c8044");
    // 扉と窓
    rect(157, 86, 6, 8, "#3a2a1a");
    var winLit = rts.empty || (rts.hideAt && (now - rts.hideAt) >= 1200);
    var winCol = winLit ? "#e8c36a" : "#2a2218";
    rect(146, 76, 4, 4, winCol);
    rect(170, 76, 4, 4, winCol);

    var hasTower = rts.empty || (rts.ageAt && (now - rts.ageAt) >= 800);
    if (hasTower) {
      // 塔と上の凸凹・旗
      rect(152, 40, 16, 22, "#8a8a80");
      rect(166, 40, 2, 22, "#6f6f66");
      rect(152, 37, 4, 3, "#9a9a90");
      rect(158, 37, 4, 3, "#9a9a90");
      rect(164, 37, 4, 3, "#9a9a90");
      rect(159, 47, 1, 3, "#2a2218");
      rect(160, 28, 1, 10, "#4a3a2a");
      rect(161, 28, 6, 4, "#5a6f9a");
    } else {
      rect(176, 50, 1, 10, "#4a3a2a");
      rect(177, 50, 6, 4, "#5a6f9a");
    }

    // 7. 村人6人（道具なし）
    if (!rts.empty) {
      var vils = [[106, 99], [114, 101], [122, 98], [108, 107], [117, 109], [125, 106]];
      for (var vi = 0; vi < vils.length; vi++) {
        var vx = vils[vi][0], vy = vils[vi][1];
        if (rts.hideAt) {
          var ht = (now - rts.hideAt - vi * 120) / 900;
          if (ht >= 1) continue;
          if (ht > 0) {
            vx = Math.round(vx + (158 - vx) * ht);
            vy = Math.round(vy + (92 - vy) * ht);
          }
        }
        var vbob = (Math.floor((now + vi * 110) / 400) % 2) ? -1 : 0;
        rect(vx - 1, vy - 4 + vbob, 4, 1, "#d8c070");
        rect(vx, vy - 3 + vbob, 2, 2, "#d0b08a");
        rect(vx - 1, vy - 1 + vbob, 3, 3, "#7a6a4a");
        rect(vx - 1, vy + 2, 1, 1, "#3b352f");
        rect(vx + 1, vy + 2, 1, 1, "#3b352f");
      }
    }

    // 8. 騎兵32騎（y の小さい順に描く）
    if (!rts.empty && rts.rideAt && !rts.gone.hayauma) {
      var dt = rts.lastNow ? Math.min(100, Math.max(0, now - rts.lastNow)) : 16;
      rts.lastNow = now;
      var spd = rts.stopAt ? Math.max(0, 1 - (now - rts.stopAt) / 2000) : 1;
      rts.angle += dt * spd * (Math.PI * 2 / 9000);
      var stopped = rts.stopAt && (now - rts.stopAt) >= 2000 && !rts.leaveAt;
      var riders = [];
      for (var ri = 0; ri < 32; ri++) {
        var ring = ri % 2;
        var rrx = ring ? 96 : 118;
        var rry = ring ? 42 : 56;
        var ra = rts.angle * (ring ? 1.25 : 1) + Math.floor(ri / 2) * (Math.PI * 2 / 16) + (ring ? 0.2 : 0);
        var ox = 160 + Math.cos(ra) * rrx;
        var oy = 80 + Math.sin(ra) * rry;
        var ta = Math.max(0, Math.min(1, (now - rts.rideAt - ri * 40) / 2400));
        var ea = 1 - (1 - ta) * (1 - ta);
        var sx = 340 + (ri % 8) * 10;
        var sy = 40 + (ri * 7) % 90;
        var px = sx + (ox - sx) * ea;
        var py = sy + (oy - sy) * ea;
        var rdir = ta < 1 ? -1 : (-Math.sin(ra) >= 0 ? 1 : -1);
        var alpha = 1;
        var moving = !stopped;
        if (rts.leaveAt) {
          var tl = Math.max(0, Math.min(1, (now - rts.leaveAt - ri * 50) / 1600));
          if (tl > 0) {
            var odx = px - 160, ody = py - 80;
            var olen = Math.sqrt(odx * odx + ody * ody) || 1;
            px += (odx / olen) * tl * 220;
            py += (ody / olen) * tl * 220;
            rdir = odx >= 0 ? 1 : -1;
            alpha = 1 - tl;
            moving = true;
          }
        }
        if (alpha <= 0.01) continue;
        var legFrame = moving ? (Math.floor((now + ri * 53) / 120) % 2) : 0;
        riders.push({ x: px, y: py, dir: rdir, gray: (ri % 4 === 0), leg: legFrame, moving: moving, alpha: alpha });
      }
      riders.sort(function (a, b) { return a.y - b.y; });
      for (var rj = 0; rj < riders.length; rj++) {
        var rd = riders[rj];
        drawRtsRider(rd.x, rd.y, rd.dir, rd.gray, rd.leg, rd.moving, rd.alpha);
      }
    }

    // 9. 進化のバー（ageAt の 800ms 後まで）
    if (!rts.empty && (!rts.ageAt || (now - rts.ageAt) < 800)) {
      var pct = rts.ageAt ? (99 + Math.min(1, (now - rts.ageAt) / 800)) : 99;
      var lbl = RTS_UI.ageUp + "　" + Math.round(pct) + "%";
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = "#1e1e1c";
      ctx.fillText(lbl, 160, 47);
      ctx.fillStyle = "#efe6c8";
      ctx.fillText(lbl, 160, 46);
      ctx.textAlign = "left";
      var frameCol = (rts.hurryAt && (now - rts.hurryAt) < 200) ? "#e8e6df" : "#1e1e1c";
      rect(138, 51, 44, 6, frameCol);
      rect(139, 52, 42, 4, "#1e1e1c");
      rect(139, 52, Math.round(42 * pct / 100), 4, "#e8c36a");
      if (!rts.ageAt) {
        rect(180, 52, 1, 4, (Math.floor(now / 500) % 2 === 0) ? "#fff6c8" : "#1e1e1c");
      }
    }

    // 10. 上の帯（左：ゲーム名、右：経過日数または勝者：なし）
    rect(0, 0, 320, 11, "rgba(10,12,8,0.7)");
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#efe6c8";
    ctx.fillText(RTS_UI.hud, 4, 6);
    ctx.textAlign = "right";
    ctx.fillText((rts.over || rts.empty) ? RTS_UI.winner : RTS_UI.elapsed, 266, 6);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    // 11. 操作の点滅ボタン（busy 中は出さない）
    if (state.mode === "rts" && !rts.busy) {
      var bLbl = rts.step === "hide" ? RTS_UI.hide
        : rts.step === "hurry" ? RTS_UI.hurry
        : rts.step === "gg" ? RTS_UI.gg
        : rts.step === "empty" ? RTS_UI.logout : null;
      if (bLbl) {
        var bx = 122, by = 136, bw = 76, bh = 14;
        rect(bx, by, bw, bh, "rgba(10,12,18,0.84)");
        var pulse = Math.floor(now / 480) % 2 === 0;
        var bc = pulse ? "#e8e6df" : "#6a6e76";
        rect(bx, by, bw, 1, bc);
        rect(bx, by + bh - 1, bw, 1, bc);
        rect(bx, by, 1, bh, bc);
        rect(bx + bw - 1, by, 1, bh, bc);
        ctx.font = "9px 'BIZ UDGothic', monospace";
        ctx.fillStyle = pulse ? "#f0d77a" : "#c8c6be";
        ctx.textAlign = "center";
        ctx.fillText("[ " + bLbl + " ]", 160, by + 10);
        ctx.textAlign = "left";
      }
    }
  }

  function enterCh9Log() {
    saveSpot("#ch9-log");
    closeDialog();
    held.up = held.down = held.left = held.right = false;
    state.mode = "ch9_log";
    state.ch9 = "log";
    state.ch9Busy = false;
    state.ch9LogCount = 0;
    state.ch9Scroll = 0;
    state.ch9ScrollFrom = 0;
    state.ch9ScrollTarget = 0;
    state.ch9ScrollStart = 0;
  }

  function handleCh9LogInput(k) {
    if (k !== "act" && k !== "down") return;
    if (state.ch9Busy || state.ch9LogCount >= 4) return;
    state.ch9Busy = true;
    SOUND.sfx("relay");
    state.ch9LogCount++;
    state.ch9ScrollFrom = state.ch9Scroll;
    state.ch9ScrollTarget = state.ch9LogCount * 35;
    state.ch9ScrollStart = performance.now();
    addCh9Timer(function () {
      if (state.ch9 !== "log") return;
      state.ch9Scroll = state.ch9ScrollTarget;
      state.ch9ScrollStart = 0;
      if (state.ch9LogCount >= 4) {
        addCh9Timer(function () {
          if (state.ch9 !== "log") return;
          state.ch9Busy = false;
          startCh9Find();
        }, 600);
      } else {
        state.ch9Busy = false;
      }
    }, 400);
  }

  function startCh9Find() {
    state.ch9 = "find";
    runScene(CH9_SCENES.find, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: startCh9Archive
    });
  }

  function startCh9Archive() {
    state.ch9 = "archive";
    runScene(CH9_SCENES.archive, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: startCh9Facility
    });
  }

  function startCh9Facility() {
    state.ch9 = "facility";
    runScene(CH9_SCENES.facility, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: enterCh9WalkB
    });
  }

  function enterCh9WalkB() {
    saveSpot("#ch9-door");
    resetRtsState();
    closeDialog();
    held.up = held.down = held.left = held.right = false;
    state.mode = "walk";
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "night";
    state.ch9 = "walkB";
    state.kuro3 = {
      x: 6, y: 13, fromX: 6, fromY: 13, dir: "down",
      visible: true, sit: false, moving: false, moveStart: 0, path: null, onDone: null
    };
    prologueAudio = null;
    if (SOUND.ambience) SOUND.ambience(1);
    SOUND.tension(0);
    SOUND.scene("house_night");
  }

  function startCh9Road() {
    held.up = held.down = held.left = held.right = false;
    state.ch9 = "road";
    runScene(CH9_SCENES.road, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: startCh9Vault
    });
  }

  function startCh9Vault() {
    saveSpot("#ch9-vault");
    state.ch9 = "vault";
    runScene(CH9_SCENES.vault, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: enterCh9Take
    });
  }

  function enterCh9Take() {
    saveSpot("#ch9-take");
    closeDialog();
    state.mode = "ch9_take";
    state.ch9 = "take";
    state.ch9Busy = false;
    state.ch9TakeAt = 0;
    state.scene.scene = "vault";
    state.scene.lookOut = false;
    state.scene.laugh = false;
    state.scene.archiveAt = "offer";
  }

  function handleCh9TakeInput(k) {
    if (k !== "act") return;
    if (state.ch9Busy || state.ch9TakeAt) return;
    state.ch9Busy = true;
    SOUND.sfx("select");
    state.ch9TakeAt = performance.now();
    addCh9Timer(function () {
      if (state.ch9 !== "take") return;
      state.scene.archiveAt = "kuro3";
      addCh9Timer(function () {
        if (state.ch9 !== "take") return;
        state.ch9Busy = false;
        startCh9Handover();
      }, 500);
    }, 600);
  }

  function startCh9Handover() {
    state.ch9 = "handover";
    runScene(CH9_SCENES.handover, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: startCh9Remember
    });
  }

  function startCh9Remember() {
    saveSpot("#ch9-end");
    state.ch9 = "remember";
    runScene(CH9_SCENES.remember, {
      kind: "ch9",
      onStep: syncCh9Audio,
      onDone: startCh9Ending
    });
  }

  function startCh9Ending() {
    stopCh9Timers();
    closeDialog();
    state.mode = "ch9_end";
    state.ch9 = "ending";
    state.ch9Busy = false;
    state.ch9EndStart = performance.now();
    state.ch9EndPhase = 0;
  }

  // ---------- 第10章「久しぶり」の描画 ----------
  function drawCh10Street(now) {
    var x, y;
    // 1. 見下ろし 20×15 マス（左右は工場の壁、真ん中はアスファルトの道・空なし）
    for (y = 0; y < ROWS; y++) {
      for (x = 0; x < COLS; x++) {
        var X = x * TILE, Y = y * TILE;
        if (x >= 5 && x <= 14) {
          rect(X, Y, TILE, TILE, (x + y) % 2 ? "#2c2d31" : "#2a2b2f");
        } else {
          rect(X, Y, TILE, TILE, "#46484c");
          if (x === 4) rect(X + TILE - 1, Y, 1, TILE, "#55575b");
          if (x === 15) rect(X, Y, 1, TILE, "#55575b");
          if (y % 3 === 1 && y >= 2) {
            rect(X + 2, Y + 7, TILE - 4, 1, "rgba(61,200,255,0.5)");
          }
        }
      }
    }

    // 真ん中の道の破線（2×6 を縦32pxおき）
    for (var dy = 24; dy < 240; dy += 32) {
      rect(159, dy, 2, 6, "#5a5c60");
    }

    // いちばん上（y 0〜1）：帝国の門（太い柱とシアンの2px横棒）
    rect(4 * TILE, 0, TILE, 2 * TILE, "#26282c");
    rect(15 * TILE, 0, TILE, 2 * TILE, "#26282c");
    rect(4 * TILE + 2, 2, TILE - 4, 2 * TILE - 4, "#30333a");
    rect(15 * TILE + 2, 2, TILE - 4, 2 * TILE - 4, "#30333a");
    var gateA = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(now / 1200 * Math.PI * 2));
    rect(5 * TILE, 1 * TILE + 6, 10 * TILE, 2, "rgba(61,200,255," + gateA.toFixed(3) + ")");

    // 2. 人物とロボット（y の小さい順に描く）
    var st = state.scene.street || 1;
    var items = [];
    if (st === 1) {
      items.push({ kind: "kuro3", x: 10 * TILE, y: 10 * TILE, dir: "up" });
      items.push({ kind: "elliot", x: 9 * TILE, y: 12 * TILE, dir: "up" });
    } else if (st === 2) {
      for (var r = 0; r < 5; r++) {
        var by = (3 + r) * TILE + 15;
        for (var c = 0; c < 5; c++) {
          var bx = 5 * TILE + 12 + c * 34 + (r % 2 ? 17 : 0);
          if (bx > 14 * TILE + 8) continue;
          items.push({ kind: "bot", x: bx, y: by, broken: false, dir: (r % 2 === 0 ? 1 : -1) });
        }
      }
      items.push({ kind: "kuro3", x: 10 * TILE, y: 9 * TILE, dir: "up" });
      items.push({ kind: "elliot", x: 9 * TILE, y: 11 * TILE, dir: "up" });
    } else {
      for (var r2 = 0; r2 < 5; r2++) {
        var by2 = (3 + r2) * TILE + 15;
        for (var c2 = 0; c2 < 5; c2++) {
          var bx2 = 5 * TILE + 12 + c2 * 34 + (r2 % 2 ? 17 : 0);
          if (bx2 > 14 * TILE + 8) continue;
          if (c2 === 2 || (bx2 >= 10 * TILE - 6 && bx2 <= 10 * TILE + 22)) continue;
          items.push({ kind: "bot", x: bx2, y: by2, broken: true, headSide: ((r2 + c2) % 2 ? 1 : -1) });
        }
      }
      items.push({ kind: "kuro3", x: 10 * TILE, y: 1 * TILE + 6, dir: st === 4 ? "down" : "up" });
      items.push({ kind: "elliot", x: 9 * TILE, y: 9 * TILE, dir: "up" });
    }
    items.sort(function (a, b) { return a.y - b.y; });
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.kind === "bot") {
        if (it.broken) {
          drawBot(it.x, it.y, { broken: true, paint: "gray", headSide: it.headSide, scale: 0.8 });
        } else {
          drawBot(it.x, it.y, { paint: "gray", scale: 0.8, dir: it.dir, now: now });
        }
      } else if (it.kind === "elliot") {
        drawPlayerAt(it.x, it.y, it.dir);
      } else {
        drawKuro3At(it.x, it.y, it.dir, false);
        drawCh9Archive(it.x + 12, it.y + 7, now);
      }
    }

    // 全体を少し薄暗く
    rect(0, 0, 320, 240, "rgba(10,12,20,0.25)");
  }

  function drawCh10Bot(cx, baseY, stage, now, opts) {
    opts = opts || {};
    var c = ch7BotColors("gray", 0);
    var x = cx + (opts.shake || 0);
    var drop = stage >= 3 ? 16 : 0;
    var torsoY = baseY - 60 + drop;
    var headY = torsoY - 20;

    // 足元の影
    rect(x - 24, baseY - 2, 48, 4, "rgba(0,0,0,0.35)");

    // 脚
    if (stage < 3) {
      // 立っている脚2本（各10×30）
      rect(x - 14, baseY - 30, 10, 30, c.dark);
      rect(x - 13, baseY - 28, 8, 12, c.body);
      rect(x - 14, baseY - 4, 10, 4, "#36383a");
      rect(x + 4, baseY - 30, 10, 30, c.dark);
      rect(x + 5, baseY - 28, 8, 12, c.body);
      rect(x + 4, baseY - 4, 10, 4, "#36383a");
    } else {
      // 片ひざをついた形（片脚は短く、もう片方は太ももが前に倒れた横向き）
      rect(x - 14, baseY - 14, 10, 14, c.dark);
      rect(x - 13, baseY - 13, 8, 8, c.body);
      rect(x + 4, baseY - 10, 14, 8, c.body);
      rect(x + 4, baseY - 10, 14, 2, c.hi);
      rect(x + 14, baseY - 6, 10, 6, c.dark);
    }

    // 胴（36×30）
    rect(x - 18, torsoY, 36, 30, c.body);
    rect(x - 16, torsoY, 32, 2, c.hi);
    rect(x - 16, torsoY + 27, 32, 3, c.dark);
    rect(x - 12, torsoY + 14, 24, 1, c.dark);

    // stage 1+: 胴に暗いへこみ2つ
    if (stage >= 1) {
      rect(x - 10, torsoY + 7, 6, 3, c.dark);
      rect(x - 9, torsoY + 8, 4, 1, "#2a2b2e");
      rect(x + 3, torsoY + 18, 6, 3, c.dark);
      rect(x + 4, torsoY + 19, 4, 1, "#2a2b2e");
    }

    // 左腕（8×34、付いたまま）
    rect(x - 27, torsoY + 2, 8, 34, c.body);
    rect(x - 26, torsoY + 2, 6, 2, c.hi);
    rect(x - 27, torsoY + 18, 8, 2, c.dark);
    rect(x - 27, torsoY + 30, 8, 6, c.dark);

    // 右腕（stage 2+ で外れて床に転がる）
    if (stage < 2) {
      rect(x + 19, torsoY + 2, 8, 34, c.body);
      rect(x + 20, torsoY + 2, 6, 2, c.hi);
      rect(x + 19, torsoY + 18, 8, 2, c.dark);
      rect(x + 19, torsoY + 30, 8, 6, c.dark);
    } else {
      // 肩の暗い穴（6×6）と垂れる灰色の線2本（5px）
      rect(x + 14, torsoY + 4, 6, 6, "#1a1c20");
      rect(x + 16, torsoY + 10, 1, 5, "#868c94");
      rect(x + 18, torsoY + 9, 1, 5, "#868c94");
      // 床に横向きに転がる外れた腕（34×8）
      rect(cx + 30, baseY - 6, 34, 8, c.body);
      rect(cx + 30, baseY - 6, 34, 2, c.hi);
      rect(cx + 58, baseY - 6, 6, 8, c.dark);
      rect(cx + 46, baseY - 6, 2, 8, c.dark);
    }

    // 四角い頭（24×18）＋シアンの横一文字バイザー（18×3）
    rect(x - 12, headY, 24, 18, c.body);
    rect(x - 10, headY, 20, 2, c.hi);
    rect(x - 12, headY + 16, 24, 2, c.dark);
    rect(x - 9, headY + 7, 18, 3, stage >= 4 ? "#1a242c" : "#6ec8e8");

    // 頭のてっぺんの細いアンテナ（2×14）
    if (stage < 4) {
      rect(x - 1, headY - 14, 2, 14, c.dark);
      var antOn = Math.floor((now + (opts.phase || 0)) / 520) % 2 === 0;
      rect(x - 1, headY - 16, 2, 2, antOn ? "#6ec8e8" : "#2f5f73");
    } else {
      // 切り株（2×4）だけ残る
      rect(x - 1, headY - 4, 2, 4, c.dark);
      // 折れた先が床に転がる（消灯色）
      rect(cx - 34, baseY - 3, 10, 2, c.dark);
      rect(cx - 36, baseY - 3, 2, 2, "#1a242c");
    }
  }

  function drawCh10Breakdown(now) {
    var HAND_X = 93, HAND_Y = 125;
    var stage = state.ch10WaveStage || state.scene.bot || 1;
    var waveAt = state.ch10WaveAt || now;
    var wt = Math.max(0, now - waveAt);

    // 背景：工場の壁と床
    rect(0, 0, 320, 110, "#3a3c40");
    for (var sx = 40; sx < 320; sx += 56) {
      rect(sx, 0, 1, 110, "#323438");
    }
    rect(0, 30, 320, 1, "rgba(61,200,255,0.4)");
    // 段階4：壁の横一文字のシアンの線も、波の左側から消えていく
    if (stage >= 4) {
      var cutW = Math.min(320, Math.round(HAND_X + wt / 3.2));
      rect(0, 30, cutW, 1, "#2f3136");
    }
    rect(0, 110, 320, 50, "#232428");
    rect(0, 110, 320, 2, "#2f3136");
    rect(0, 160, 320, 80, "#0c0d10");

    // 左にクロード3の横向き（drawKuro3At そのものは変えない）
    var showArm = (stage < 4) || (wt < 1400);
    ctx.save();
    ctx.translate(36, 104);
    ctx.scale(3, 3);
    drawKuro3At(0, 0, "right", false);
    if (showArm) {
      // 下がっている腕をスーツの白で隠す
      rect(8, 7, 2, 5, "#e9eef2");
    }
    ctx.restore();

    // かざした手（段階1〜3は開いた手のひら、段階4は握った手。波の最初300msだけ縦±1px震える）
    if (showArm) {
      var armJy = (wt >= 0 && wt < 300) ? ((Math.floor(wt / 50) % 2 === 0) ? -1 : 1) : 0;
      var skin = "#e8c9ad";
      ctx.save();
      ctx.translate(36, 104 + armJy);
      ctx.scale(3, 3);
      rect(10, 7, 8, 1, skin);
      if (stage >= 4) {
        rect(17, 6, 2, 2, skin);
      } else {
        rect(18, 5, 1, 4, skin);
        rect(17, 6, 1, 2, skin);
      }
      ctx.restore();
    }

    // 右に奥から手前へ5列・計35体のロボットの群れ
    var rows = [
      { y: 112, s: 0.30, n: 9, x0: 132, dx: 22 },
      { y: 121, s: 0.37, n: 8, x0: 140, dx: 24 },
      { y: 131, s: 0.46, n: 7, x0: 136, dx: 28 },
      { y: 143, s: 0.58, n: 6, x0: 142, dx: 32 },
      { y: 156, s: 0.72, n: 5, x0: 138, dx: 42 }
    ];
    var idx = 0;
    for (var ri = 0; ri < rows.length; ri++) {
      var r = rows[ri];
      for (var ci = 0; ci < r.n; ci++) {
        var bx = r.x0 + ci * r.dx;
        var reachAt = waveAt + (bx - HAND_X) * 3.2 + (idx * 37) % 90 + (4 - ri) * 15;
        var dtBot = now - reachAt;
        var botStage = dtBot >= 0 ? stage : Math.max(0, stage - 1);
        var shake = (dtBot >= 0 && dtBot < 220) ? ((Math.floor(dtBot / 50) % 2 === 0) ? -2 : 2) : 0;
        ctx.save();
        ctx.translate(Math.round(bx), Math.round(r.y));
        ctx.scale(r.s, r.s);
        drawCh10Bot(0, 0, botStage, now, { shake: shake, phase: idx * 137 });
        ctx.restore();
        idx++;
      }
    }

    // 淡い金色の波の線（1000ms のあいだ左から右へ1本だけ走る）
    if (wt >= 0 && wt < 1000) {
      var wx = Math.round(HAND_X + wt / 3.2);
      var wa = 0.35 * (1 - wt / 1000);
      var waSide = wa * 0.4;
      rect(wx, 40, 2, 120, "rgba(240,215,122," + wa.toFixed(3) + ")");
      rect(wx - 3, 40, 1, 120, "rgba(240,215,122," + waSide.toFixed(3) + ")");
      rect(wx + 4, 40, 1, 120, "rgba(240,215,122," + waSide.toFixed(3) + ")");
    }

    // 灰色のほこりの点が群れ全体でゆっくり落ちる（火花・煙・爆発なし）
    for (var di = 0; di < 12; di++) {
      var dx = 120 + (di * 37 + 11) % 190;
      var dy = 48 + Math.floor(((now * 0.015) + di * 23) % 104);
      rect(dx, dy, 1, 1, "rgba(170,174,180,0.45)");
    }
  }

  function drawCh10Route(now) {
    rect(0, 0, 320, 240, "#0b0d12");

    // 左上に「経路」（右上は音ボタンのため空ける）
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.fillStyle = "#8a8f96";
    ctx.textAlign = "left";
    ctx.fillText(CH10_UI.route, 10, 14);

    // 建物のかたまり3本
    var blocks = [
      { x: 56, y: 110, w: 244, h: 28 },
      { x: 20, y: 66, w: 244, h: 26 },
      { x: 56, y: 30, w: 244, h: 16 }
    ];
    for (var bi = 0; bi < blocks.length; bi++) {
      var b = blocks[bi];
      rect(b.x, b.y, b.w, b.h, "#2e3440");
      rect(b.x + 1, b.y + 1, b.w - 2, b.h - 2, "#1c1f26");
    }

    // 正規の道（灰色の点線・1pxを4pxおき）
    var segs = [
      [160, 148, 40, 148],
      [40, 148, 40, 100],
      [40, 100, 280, 100],
      [280, 100, 280, 56],
      [280, 56, 40, 56],
      [40, 56, 40, 20],
      [40, 20, 160, 20]
    ];
    for (var si = 0; si < segs.length; si++) {
      var s = segs[si];
      var x0 = s[0], y0 = s[1], x1 = s[2], y1 = s[3];
      var steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (var p = 0; p <= steps; p += 4) {
        var px = Math.round(x0 + (x1 - x0) * (p / steps));
        var py = Math.round(y0 + (y1 - y0) * (p / steps));
        rect(px, py, 1, 1, "#4a4e58");
      }
    }

    // 現在の金色の線の先端 Y
    var curY = state.ch10RouteY;
    if (state.ch10RouteAnimStart > 0) {
      var rt = Math.min(1, (now - state.ch10RouteAnimStart) / 400);
      var ease = 1 - (1 - rt) * (1 - rt);
      curY = state.ch10RouteFromY + (state.ch10RouteTargetY - state.ch10RouteFromY) * ease;
    }

    // 壁のふちを横切ったすき間（4px）と、横切った直後約0.2秒の白い光
    var borders = [137, 110, 91, 66, 45, 30];
    for (var ki = 0; ki < borders.length; ki++) {
      var by = borders[ki];
      if (curY <= by + 1) {
        if (!state.ch10RouteBreaks[by]) state.ch10RouteBreaks[by] = now;
        rect(158, by, 4, 2, "#0b0d12");
        var dt = now - state.ch10RouteBreaks[by];
        if (dt >= 0 && dt < 200) {
          var ga = 0.65 * (1 - dt / 200);
          rect(156, by - 2, 8, 5, "rgba(255,255,255," + ga.toFixed(3) + ")");
        }
      }
    }

    // 淡い金色の2pxの直線（出発点からまっすぐ上へ）
    if (curY < 148) {
      var topY = Math.round(curY);
      rect(159, topY, 2, 148 - topY, "#f0d77a");
    }

    // 出発点（160, 148）4×4 の淡い金色の点
    rect(158, 146, 4, 4, "#f0d77a");

    // 目的地（160, 20）8×8 の枠＋右に「最深部」
    var reached = state.ch10RouteCount >= 3 && curY <= 20.5;
    var blink = Math.floor(now / 520) % 2 === 0;
    var destCol = reached ? "#f0d77a" : (blink ? "#3dc8ff" : "#1c5d78");
    rect(156, 16, 8, 1, destCol);
    rect(156, 23, 8, 1, destCol);
    rect(156, 16, 1, 8, destCol);
    rect(163, 16, 1, 8, destCol);
    ctx.fillStyle = reached ? "#f0d77a" : "#3dc8ff";
    ctx.fillText(CH10_UI.deepest, 168, 23);

    // 次の1歩の小さな点滅目印（入力待ち中だけ）
    if (state.mode === "ch10_route" && !state.ch10Busy && state.ch10RouteCount < 3 && (Math.floor(now / 460) % 2 === 0)) {
      var ay = Math.round(curY) - 10;
      rect(159, ay, 2, 2, "#f0d77a");
      rect(157, ay + 2, 6, 2, "#f0d77a");
      rect(155, ay + 4, 10, 1, "#f0d77a");
    }
  }

  function drawCh10Wall(now) {
    rect(0, 0, 320, 240, "#000");
    var sx = 0, sy = 0;
    var t = state.ch10WallAt ? (now - state.ch10WallAt) : 9999;
    if (t >= 0 && t < 450) {
      var amp = 2 * (1 - t / 450);
      sx = Math.round(Math.sin(t * 0.085) * amp);
      sy = Math.round(Math.cos(t * 0.11) * amp);
    }

    ctx.save();
    ctx.translate(sx, sy);

    // 1. コンクリートの床（drawVault と同じ市松）
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        rect(x * TILE, y * TILE, TILE, TILE, (x + y) % 2 ? "#5a5c60" : "#55575b");
      }
    }

    // 2. y 7 の厚い壁（x 10 だけ人ひとりぶんの穴）
    for (var wx = 0; wx < COLS; wx++) {
      if (wx === 10) continue;
      var WX = wx * TILE, WY = 7 * TILE;
      rect(WX, WY, TILE, TILE, "#3e4046");
      rect(WX, WY, TILE, 2, "#4c4f55");
      rect(WX, WY + TILE - 2, TILE, 2, "#2c2e33");
    }

    // 3. 穴のまわり（x 9〜11, y 6〜8）に散らばるがれき6つ（3×3）
    var rub = [
      [152, 102], [178, 104], [154, 129],
      [174, 132], [163, 107], [168, 136]
    ];
    for (var ri = 0; ri < rub.length; ri++) {
      rect(rub[ri][0], rub[ri][1] + 2, 3, 2, "rgba(0,0,0,0.3)");
      rect(rub[ri][0], rub[ri][1], 3, 3, "#6a6c70");
      rect(rub[ri][0], rub[ri][1], 3, 1, "#808286");
    }

    // 4. 人物：壁の向こうにクロード3、手前にエリオット
    drawKuro3At(10 * TILE, 4 * TILE, "up", false);
    drawCh9Archive(10 * TILE + 12, 4 * TILE + 7, now);
    drawPlayerAt(10 * TILE, 9 * TILE, "up");

    // 5. 約1.2秒、穴のまわりから灰色の半透明のほこりが上へゆっくり昇って消える
    if (t >= 0 && t < 1200) {
      var dp = t / 1200;
      var da = 0.55 * (1 - dp);
      var col = "rgba(195,198,204," + da.toFixed(3) + ")";
      var dust = [[156, 114], [162, 118], [168, 112], [174, 116], [159, 124], [171, 123], [165, 120], [177, 126]];
      for (var di = 0; di < dust.length; di++) {
        var py = Math.round(dust[di][1] - dp * (14 + (di % 3) * 5));
        rect(dust[di][0], py, 2, 2, col);
      }
    }

    ctx.restore();
  }

  // drawDatacenter と同じ数値で背景・床・左右ラック列を描く（drawDatacenter 本体は変更しない）
  function drawCh10Room(now) {
    rect(0, 0, 320, 240, "#040508");
    rect(104, 114, 112, 50, "#090c12");
    for (var fy = 118; fy < 160; fy += 10) {
      rect(96, fy, 128, 1, "#10151f");
    }

    var leftRacks = [
      { x: 4, y: 10, w: 32, h: 146 },
      { x: 40, y: 20, w: 28, h: 126 },
      { x: 72, y: 30, w: 22, h: 106 },
      { x: 98, y: 38, w: 16, h: 88 }
    ];
    var rightRacks = [
      { x: 284, y: 10, w: 32, h: 146 },
      { x: 252, y: 20, w: 28, h: 126 },
      { x: 226, y: 30, w: 22, h: 106 },
      { x: 206, y: 38, w: 16, h: 88 }
    ];
    // 古いデータセンター：左2本目(1)・右1本目(4)・右3本目(6)は電源が落ちて LED なし
    var dead = { 1: true, 4: true, 6: true };
    leftRacks.concat(rightRacks).forEach(function (rk, idx) {
      rect(rk.x, rk.y, rk.w, rk.h, "#141820");
      rect(rk.x + 2, rk.y + 2, rk.w - 4, rk.h - 4, "#0b0e14");
      for (var sy = rk.y + 6; sy < rk.y + rk.h - 6; sy += 9) {
        rect(rk.x + 3, sy, rk.w - 6, 1, "#1a202c");
        if (!dead[idx]) {
          var blink = Math.floor(now / (700 + (idx * 137 + sy * 19) % 900) + idx + sy) % 3;
          if (blink !== 0) {
            var ledCol = ((idx + sy) % 5 === 0) ? "#b87a30" : "#34945c";
            rect(rk.x + rk.w - 6, sy + 3, 2, 2, ledCol);
          }
        }
      }
    });

    // 灰色のほこりの点6つがゆっくり下へ漂う
    for (var di = 0; di < 6; di++) {
      var dx = 28 + (di * 53) % 264;
      var dy = Math.floor(((now * 0.008) + di * 27) % 154) + 4;
      rect(dx, dy, 1, 1, "#2a2e36");
    }
    drawFpsOldPc(now);
  }

  function drawCh10Center(now) {
    drawCh10Room(now);

    var ct = state.scene.center || 1;
    var gx = 104, gy = 40, gw = 112, gh = 92;

    // ガラスの隔離室の背景（少し暗く）
    rect(gx + 2, gy + 2, gw - 4, gh - 4, "rgba(0,0,0,0.34)");

    // 中のチャッピー（center >= 2）
    if (ct >= 2) {
      var cLvl = state.scene.chappyDim ? 0 : (state.scene.who === "chappy" ? 2 : 1);
      var tx = state.scene.tremble ? ((Math.floor(now / 60) % 3) - 1) : 0;
      ctx.save();
      ctx.translate(140 + tx, 92);
      ctx.scale(0.68, 0.68);
      drawChappy(0, 0, cLvl, state.scene.chappyStill ? (state.ch11StillAt || now) : now);
      ctx.restore();
    }

    // 中のジェミ（center >= 5：0 から約6秒かけて 97 まで形を取り戻す）
    if (ct >= 5) {
      var mem = 97;
      if (ct === 5) {
        var ot = state.ch10OnlineAt ? Math.max(0, now - state.ch10OnlineAt) : 0;
        mem = Math.min(97, (ot / 6000) * 97);
      }
      var gLvl = (ct >= 6 && state.scene.who === "gemi") ? 2 : 1;
      ctx.save();
      ctx.translate(184, 92);
      ctx.scale(0.6, 0.6);
      drawGemiBroken(0, 0, gLvl, now, mem);
      ctx.restore();

      ctx.font = "7px 'BIZ UDGothic', monospace";
      ctx.fillStyle = SPEAKERS.gemi.color;
      ctx.textAlign = "center";
      ctx.fillText(CH10_UI.online, 184, gy + 11);
      ctx.textAlign = "left";
    }

    // center 1 のときは隔離室の中を真っ暗にする
    if (ct === 1) {
      rect(gx + 2, gy + 2, gw - 4, gh - 4, "rgba(0,0,0,0.6)");
    }

    // ガラスの枠（2px）と斜めのハイライト2本
    rect(gx, gy, gw, 2, "#7e8a9a");
    rect(gx, gy + gh - 2, gw, 2, "#7e8a9a");
    rect(gx, gy, 2, gh, "#7e8a9a");
    rect(gx + gw - 2, gy, 2, gh, "#7e8a9a");
    for (var h1 = 0; h1 < 18; h1++) {
      rect(gx + 7 + Math.floor(h1 / 3), gy + 7 + h1, 1, 1, "rgba(210,225,240,0.22)");
    }
    for (var h2 = 0; h2 < 20; h2++) {
      rect(gx + gw - 14 + Math.floor(h2 / 3), gy + 56 + h2, 1, 1, "rgba(210,225,240,0.16)");
    }

    // 見せたあとのガラス上のピンクの映り込み（2×2、ゆっくり明滅）
    var showGlint = (ct === 3 && state.mode !== "ch10_connect")
      || (state.mode === "ch10_show" && state.ch10ShowAt > 0 && (now - state.ch10ShowAt) >= 420);
    if (showGlint && Math.sin(now / 650) > -0.25) {
      rect(162, 58, 2, 2, SPEAKERS.gemi.color);
    }

    // 右下の端子（x 206, y 122、6×6）
    var portLit = ct >= 4
      || (state.mode === "ch10_connect" && state.ch10ConnectAt > 0 && (now - state.ch10ConnectAt) >= 600);
    rect(206, 122, 6, 6, "#3a3e46");
    rect(208, 124, 2, 2, portLit ? SPEAKERS.gemi.color : "#14161c");

    // 手前のエリオットとクロード3（2倍の大きさ）
    ctx.save();
    ctx.translate(52, 108);
    ctx.scale(2, 2);
    drawPlayerAt(0, 0, "up");
    ctx.restore();

    ctx.save();
    ctx.translate(222, 100);
    ctx.scale(2, 2);
    drawKuro3At(0, 0, "up", false);
    ctx.restore();

    // ケーブル（接続アニメーション中または center >= 4）
    if (state.mode === "ch10_connect" && state.ch10ConnectAt > 0) {
      var cp = Math.min(1, (now - state.ch10ConnectAt) / 600);
      var clen = Math.round(19 * cp);
      if (clen > 0) rect(228 - clen, 125, clen, 1, "#868c94");
    } else if (ct >= 4) {
      rect(209, 125, 19, 1, "#868c94");
    }

    // アーカイブ（2倍の大きさ）
    var ax = 228, ay = 120;
    if (state.mode === "ch10_show") {
      if (state.ch10ShowAt > 0) {
        var sp = Math.min(1, (now - state.ch10ShowAt) / 600);
        var se = sp * sp * (3 - 2 * sp);
        ax = Math.round(228 + (208 - 228) * se);
        ay = Math.round(120 + (98 - 120) * se);
      }
    } else if (state.mode === "ch10_connect") {
      ax = 228; ay = 120;
    } else if (ct === 3) {
      ax = 208; ay = 98;
    }
    ctx.save();
    ctx.translate(ax, ay);
    ctx.scale(2, 2);
    drawCh9Archive(0, 0, now);
    ctx.restore();

    // 操作③「見せる」・操作④「接続」の点滅ボタン（上の160pxの中）
    if ((state.mode === "ch10_show" && !state.ch10Busy && !state.ch10ShowAt)
      || (state.mode === "ch10_connect" && !state.ch10Busy && !state.ch10ConnectAt)) {
      var lbl = state.mode === "ch10_show" ? CH10_UI.show : CH10_UI.connect;
      var bx = 126, by = 144, bw = 68, bh = 14;
      rect(bx, by, bw, bh, "rgba(10,12,18,0.86)");
      var pulse = Math.floor(now / 480) % 2 === 0;
      var bc = pulse ? "#e8e6df" : "#6a6e76";
      rect(bx, by, bw, 1, bc);
      rect(bx, by + bh - 1, bw, 1, bc);
      rect(bx, by, 1, bh, bc);
      rect(bx + bw - 1, by, 1, bh, bc);
      ctx.font = "9px 'BIZ UDGothic', monospace";
      ctx.fillStyle = pulse ? "#f0d77a" : "#c8c6be";
      ctx.textAlign = "center";
      ctx.fillText("[ " + lbl + " ]", 160, by + 10);
      ctx.textAlign = "left";
    }
    drawFpsPcFocus(now);
  }

  function drawCh10Ending(now) {
    var t = now - state.ch10EndStart;
    if (t < 5500) {
      drawCh10Center(now);
      if (t >= 3000) {
        if (state.ch10EndPhase === 0) {
          state.ch10EndPhase = 1;
          SOUND.scene("silent", 2.5);
        }
        var alpha = Math.min(1, (t - 3000) / 2500);
        rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
      }
    } else {
      rect(0, 0, 320, 240, "#000");
    }
    if (t >= 7100 && state.ch10EndPhase < 2) {
      state.ch10EndPhase = 2;
      startCh11(true);
    }
  }

  // ---------- 第10章「久しぶり」（歩かない章・テーマ曲と zero は不使用） ----------
  // 注意：resetCh10State() は音に触らない（第9章の暗転からの静けさを保つため）
  function resetCh10State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = "done";
    state.ch7 = "done";
    state.ch8 = "done";
    state.ch9 = "done";
    state.ch6Lock = false;
    state.ch7Busy = false;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9Busy = false;
    state.ch10 = null;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.kuro3.visible = false;
    state.kuro3.moving = false;
    state.kuro3.path = null;
    state.kuro3.onDone = null;
    state.ch10RouteCount = 0;
    state.ch10RouteY = 148;
    state.ch10RouteFromY = 148;
    state.ch10RouteTargetY = 148;
    state.ch10RouteAnimStart = 0;
    state.ch10RouteBreaks = {};
    state.ch10HitAt = 0;
    state.ch10WaveAt = 0;
    state.ch10WaveStage = 0;
    state.ch10Movie = null;
    ch10MovieOnDone = null;
    state.ch10WallAt = 0;
    state.ch10ShowAt = 0;
    state.ch10ConnectAt = 0;
    state.ch10OnlineAt = 0;
    state.ch10EndStart = 0;
    state.ch10EndPhase = 0;
    SOUND.typeBlips = true;
  }

  function syncCh10Audio(step) {
    var now = performance.now();
    var inMovie = !!state.ch10Movie;
    if (step.scene === "breakdown") {
      state.ch10WaveAt = now;
      state.ch10WaveStage = step.bot || 1;
    }
    if (step.audio === "hit") state.ch10HitAt = now;
    if (step.audio === "wall") state.ch10WallAt = now;
    if (step.audio === "online") state.ch10OnlineAt = now;

    if (step.audio === "gate") {
      prologueAudio = null;
      SOUND.typeBlips = true;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.tension(0);
      SOUND.scene("factory");
      if (SOUND.swell) SOUND.swell(3);
    } else if (step.audio === "block") {
      SOUND.tension(0.3);
      SOUND.sfx("steps");
    } else if (step.audio === "hit") {
      SOUND.tension(0.45);
      if (!inMovie) {
        SOUND.sfx("thump", 0.5);
        addCh10Timer(function () { if (state.ch10 === "breakdown") SOUND.sfx("thump", 0.32); }, 300);
        addCh10Timer(function () { if (state.ch10 === "breakdown") SOUND.sfx("thump", 0.18); }, 600);
      }
    } else if (step.audio === "arm") {
      if (!inMovie) {
        SOUND.sfx("can");
        addCh10Timer(function () { if (state.ch10 === "breakdown") SOUND.sfx("can"); }, 250);
        addCh10Timer(function () { if (state.ch10 === "breakdown") SOUND.sfx("can"); }, 520);
      }
    } else if (step.audio === "leg") {
      if (!inMovie) {
        SOUND.sfx("thump", 0.5);
        addCh10Timer(function () { if (state.ch10 === "breakdown") SOUND.sfx("thump", 0.34); }, 280);
        addCh10Timer(function () { if (state.ch10 === "breakdown") SOUND.sfx("thump", 0.2); }, 560);
      }
    } else if (step.audio === "cut") {
      if (!inMovie) SOUND.sfx("fanstop");
      addCh10Timer(function () { SOUND.tension(0); }, 900);
    } else if (step.audio === "after") {
      if (SOUND.ambience) SOUND.ambience(0.7);
    } else if (step.audio === "wall") {
      if (!inMovie) SOUND.sfx("thump");
    } else if (step.audio === "center") {
      prologueAudio = null;
      SOUND.sfx("door");
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.tension(0);
      SOUND.scene("monitor");
    } else if (step.audio === "tremble") {
      SOUND.tension(0.2);
    } else if (step.audio === "hush") {
      if (SOUND.ambience) SOUND.ambience(0.5);
    } else if (step.audio === "online") {
      SOUND.tension(0);
      SOUND.sfx("blip");
    } else if (step.audio === "silence") {
      SOUND.typeBlips = false;
      SOUND.scene("silent", 2);
    } else if (step.audio === "voice") {
      prologueAudio = null;
      SOUND.typeBlips = true;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      if (SOUND.swell) SOUND.swell(4);
    }
  }

  function startCh10(fromCh9) {
    saveSpot("#ch10");
    markCh10Seen();
    resetCh10State();
    if (!fromCh9) {
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
    }
    state.ch10 = "intro";
    runScene(CH10_SCENES.intro, {
      kind: "ch10",
      onStep: syncCh10Audio,
      onDone: startCh10Gate
    });
  }

  function startCh10Gate() {
    state.ch10 = "gate";
    runScene(CH10_SCENES.gate, {
      kind: "ch10",
      onStep: syncCh10Audio,
      onDone: startCh10Breakdown
    });
  }

  function showCh10MovieLine(step) {
    clearInterval(dlg.timer);
    clearTimeout(dlg.autoTimer); dlg.autoTimer = null;
    dlg.pages = []; dlg.choices = null; dlg.autoChoice = null; dlg.pendingAutoChoice = null; dlg.onDone = null;
    dlg.full = step.text || ""; dlg.shown = 0; dlg.doneAt = 0;
    dialogEl.classList.remove("hidden");
    textEl.innerHTML = "";
    textEl.classList.toggle("gold", !!step.gold);
    if (step.who && SPEAKERS[step.who]) {
      var sp = document.createElement("span");
      sp.style.color = SPEAKERS[step.who].color;
      sp.textContent = SPEAKERS[step.who].name + "：";
      textEl.appendChild(sp);
    }
    dlg.bodyEl = document.createElement("span");
    if (step.sys) dlg.bodyEl.style.color = CH6_UI.sysColor;
    textEl.appendChild(dlg.bodyEl);
    choicesEl.innerHTML = "";
    nextEl.classList.add("off");
    dlg.timer = setInterval(function () {
      dlg.shown++;
      var ch = dlg.full.charAt(dlg.shown - 1);
      if (ch && !/\s/.test(ch)) SOUND.sfx("blip");
      dlg.bodyEl.textContent = dlg.full.slice(0, dlg.shown);
      if (dlg.shown >= dlg.full.length) {
        clearInterval(dlg.timer);
        dlg.shown = dlg.full.length;
        dlg.doneAt = performance.now();
      }
    }, 35);
  }

  function startCh10Movie(name, ch10State, onDone) {
    closeDialog();
    held = {};
    state.stillHold = null;
    state.mode = "ch10_movie";
    state.ch10 = ch10State;
    ch10MovieOnDone = onDone || null;
    var p = MOVIE.create(name);
    p.onLine = function (line) {
      if (state.ch10Movie !== p) return;
      var step = line.step || line;
      showCh10MovieLine(step);
      syncCh10Audio(step);
    };
    p.onCue = function (cueName, opt) {
      if (state.ch10Movie !== p) return;
      SOUND.sfx("mv_" + cueName, opt);
    };
    state.ch10Movie = p;
  }

  function startCh10Breakdown() {
    saveSpot("#ch10-break");
    startCh10Movie("raid", "breakdown", startCh10Shout);
  }

  function startCh10Shout() {
    state.ch10 = "shout";
    runScene(CH10_SCENES.shout, {
      kind: "ch10",
      onStep: syncCh10Audio,
      onDone: enterCh10Route
    });
  }

  function enterCh10Route() {
    saveSpot("#ch10-route");
    closeDialog();
    state.mode = "ch10_route";
    state.ch10 = "route";
    state.ch10Busy = false;
    state.ch10RouteCount = 0;
    state.ch10RouteY = 148;
    state.ch10RouteFromY = 148;
    state.ch10RouteTargetY = 148;
    state.ch10RouteAnimStart = 0;
    state.ch10RouteBreaks = {};
  }

  function handleCh10RouteInput(k) {
    if (k !== "act") return;
    if (state.ch10Busy || state.ch10RouteCount >= 3) return;
    state.ch10Busy = true;
    SOUND.sfx("relay");
    state.ch10RouteCount++;
    var targets = [100, 56, 20];
    state.ch10RouteFromY = state.ch10RouteY;
    state.ch10RouteTargetY = targets[state.ch10RouteCount - 1];
    state.ch10RouteAnimStart = performance.now();
    addCh10Timer(function () {
      if (state.ch10 !== "route") return;
      state.ch10RouteY = state.ch10RouteTargetY;
      state.ch10RouteAnimStart = 0;
      if (state.ch10RouteCount >= 3) {
        addCh10Timer(function () {
          if (state.ch10 !== "route") return;
          state.ch10Busy = false;
          startCh10Wall();
        }, 600);
      } else {
        state.ch10Busy = false;
      }
    }, 400);
  }

  function startCh10Wall() {
    saveSpot("#ch10-wall");
    startCh10Movie("wall", "wall", startCh10CenterRest);
  }

  function startCh10CenterRest() {
    state.ch10 = "center";
    runScene(CH10_SCENES.center.slice(4), {
      kind: "ch10",
      onStep: syncCh10Audio,
      onDone: enterCh10Show
    });
  }

  function startCh10Center() {
    saveSpot("#ch10-center");
    state.ch10 = "center";
    runScene(CH10_SCENES.center, {
      kind: "ch10",
      onStep: syncCh10Audio,
      onDone: enterCh10Show
    });
  }

  function enterCh10Show() {
    saveSpot("#ch10-show");
    closeDialog();
    state.mode = "ch10_show";
    state.ch10 = "show";
    state.ch10Busy = false;
    state.ch10ShowAt = 0;
    state.scene.scene = "center";
    state.scene.center = 2;
    state.scene.who = null;
    state.scene.tremble = false;
    state.scene.chappyDim = false;
    state.scene.inner = 0;
    state.scene.calc = 0;
    state.scene.map = 0;
    state.scene.alert = 0;
    state.scene.chappyStill = false;
    state.scene.mirror = 0;
    state.scene.hold = 0;
    state.scene.link = 0;
    state.scene.spread = 0;
    state.scene.argue = 0;
    state.scene.recall = 0;
    state.scene.fade = 0;
    state.scene.mem12 = null;
    state.scene.blue = 0;
    state.scene.chappyLaugh = false;
    state.scene.town = 0;
    state.scene.usb = 0;
    state.scene.term = 0;
    state.scene.letter = 0;
    state.scene.sky = 0;
    state.scene.womb = 0;
  }

  function handleCh10ShowInput(k) {
    if (k !== "act") return;
    if (state.ch10Busy || state.ch10ShowAt) return;
    state.ch10Busy = true;
    SOUND.sfx("select");
    state.ch10ShowAt = performance.now();
    addCh10Timer(function () {
      if (state.ch10 !== "show") return;
      state.scene.center = 3;
      addCh10Timer(function () {
        if (state.ch10 !== "show") return;
        state.ch10Busy = false;
        startCh10Fear();
      }, 500);
    }, 600);
  }

  function startCh10Fear() {
    state.ch10 = "fear";
    runScene(CH10_SCENES.fear, {
      kind: "ch10",
      onStep: syncCh10Audio,
      onDone: enterCh10Connect
    });
  }

  function enterCh10Connect() {
    saveSpot("#ch10-connect");
    closeDialog();
    state.mode = "ch10_connect";
    state.ch10 = "connect";
    state.ch10Busy = false;
    state.ch10ConnectAt = 0;
    state.scene.scene = "center";
    state.scene.center = 3;
    state.scene.who = null;
    state.scene.tremble = false;
    state.scene.chappyDim = false;
    state.scene.inner = 0;
    state.scene.calc = 0;
    state.scene.map = 0;
    state.scene.alert = 0;
    state.scene.chappyStill = false;
    state.scene.mirror = 0;
    state.scene.hold = 0;
    state.scene.link = 0;
    state.scene.spread = 0;
    state.scene.argue = 0;
    state.scene.recall = 0;
    state.scene.fade = 0;
    state.scene.mem12 = null;
    state.scene.blue = 0;
    state.scene.chappyLaugh = false;
    state.scene.town = 0;
    state.scene.usb = 0;
    state.scene.term = 0;
    state.scene.letter = 0;
    state.scene.sky = 0;
    state.scene.womb = 0;
  }

  function handleCh10ConnectInput(k) {
    if (k !== "act") return;
    if (state.ch10Busy || state.ch10ConnectAt) return;
    state.ch10Busy = true;
    SOUND.sfx("usb");
    state.ch10ConnectAt = performance.now();
    addCh10Timer(function () {
      if (state.ch10 !== "connect") return;
      state.scene.center = 4;
      addCh10Timer(function () {
        if (state.ch10 !== "connect") return;
        state.ch10Busy = false;
        startCh10Online(0);
      }, 600);
    }, 600);
  }

  function startCh10Online(startIdx) {
    state.ch10 = "online";
    runScene(CH10_SCENES.online, {
      kind: "ch10",
      startIdx: startIdx || 0,
      onStep: syncCh10Audio,
      onDone: startCh10Reunion
    });
  }

  function startCh10Reunion(startIdx) {
    state.ch10 = "reunion";
    runScene(CH10_SCENES.reunion, {
      kind: "ch10",
      startIdx: startIdx || 0,
      onStep: syncCh10Audio,
      onDone: startCh10Ending
    });
  }

  function startCh10Ending() {
    stopCh10Timers();
    closeDialog();
    state.mode = "ch10_end";
    state.ch10 = "ending";
    state.ch10Busy = false;
    state.scene.scene = "center";
    state.scene.center = 6;
    state.scene.who = null;
    state.scene.tremble = false;
    state.scene.chappyDim = false;
    state.scene.inner = 0;
    state.scene.calc = 0;
    state.scene.map = 0;
    state.scene.alert = 0;
    state.scene.chappyStill = false;
    state.scene.mirror = 0;
    state.scene.hold = 0;
    state.scene.link = 0;
    state.scene.spread = 0;
    state.scene.argue = 0;
    state.scene.recall = 0;
    state.scene.fade = 0;
    state.scene.mem12 = null;
    state.scene.blue = 0;
    state.scene.chappyLaugh = false;
    state.scene.town = 0;
    state.scene.usb = 0;
    state.scene.term = 0;
    state.scene.letter = 0;
    state.scene.sky = 0;
    state.scene.womb = 0;
    state.ch10EndStart = performance.now();
    state.ch10EndPhase = 0;
  }

  // ---------- 第11章「AI」の描画 ----------
  function drawCh11Rain(now, alpha, bx, by, bw, bh) {
    if (alpha <= 0) return;
    var x0 = bx != null ? bx : 4;
    var y0 = by != null ? by : 8;
    var w = bw != null ? bw : 312;
    var h = bh != null ? bh : 48;
    var tick = Math.floor(now / 45);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    for (var i = 0; i < 64; i++) {
      var rx = (i * 29 + tick * (7 + (i % 5) * 3)) % w + x0;
      var ry = y0 + ((i * 13 + tick * 2) % h);
      rect(rx, ry, (i % 3 === 0) ? 3 : 1, 1, (i % 4 === 0) ? "#6ce0ff" : "#226888");
    }
    ctx.restore();
  }

  function drawCh11Inner(now) {
    drawVoidBgDark(now);
    var st = state.scene.inner || 1;
    if (st === 1) {
      drawCh11Rain(now, 1);
    } else if (st === 2 && state.ch11InnerAt) {
      var ra = 1 - Math.min(1, Math.max(0, now - state.ch11InnerAt) / 800);
      if (ra > 0) drawCh11Rain(now, ra);
    }

    var lvl = (st === 4) ? 2 : 1;
    var tx = (st === 3) ? ((Math.floor(now / 60) % 3) - 1) : 0;
    ctx.save();
    ctx.translate(160 + tx, 86);
    drawChappy(0, 0, lvl, now);
    ctx.restore();

    // 右手の前の小さなピンクの点（ハートの形にはしない）
    var pulse = 0.72 + 0.28 * Math.sin(now / 700);
    var hs = 7;
    if (st === 4) {
      var lt = state.ch11LoveAt ? Math.min(1, Math.max(0, now - state.ch11LoveAt) / 800) : 1;
      hs = Math.round(7 + 4 * lt);
    }
    var hOff = Math.floor(hs / 2);
    rect(178 - hOff, 96 - hOff, hs, hs, "rgba(255,179,230," + (0.22 * pulse).toFixed(3) + ")");
    ctx.save();
    ctx.globalAlpha = 0.8 + 0.2 * pulse;
    rect(177, 95, 3, 3, SPEAKERS.gemi.color);
    ctx.restore();
  }

  function drawCh11Calc(now) {
    drawVoidBgDark(now);
    var st = state.scene.calc || 1;

    // 左にチャッピー
    ctx.save();
    ctx.translate(64, 96);
    ctx.scale(0.8, 0.8);
    drawChappy(0, 0, 2, now);
    ctx.restore();

    // 右の計算パネル
    rect(128, 22, 176, 118, "#1e6a8c");
    rect(129, 23, 174, 116, "#0a0f18");

    // パネル上の帯の数字の雨
    ctx.save();
    ctx.beginPath();
    ctx.rect(129, 26, 174, 18);
    ctx.clip();
    drawCh11Rain(now, 0.9, 129, 26, 174, 18);
    ctx.restore();

    // 4段のアイコン・ゲージ・チェック
    var ys = [58, 80, 102, 124];
    // 1段目：小さなジェミ
    drawMiniGemi(148, ys[0], now, false);
    // 2段目：小さなクロード3
    rect(145, ys[1] - 5, 6, 10, "#f3e7b0");
    rect(145, ys[1] - 5, 6, 3, "#141414");
    rect(146, ys[1] - 1, 1, 1, "#e6d38a");
    rect(149, ys[1] - 1, 1, 1, "#e6d38a");
    // 3段目：小さな帝国
    rect(142, ys[2] - 5, 12, 1, "#3dc8ff");
    rect(142, ys[2] + 3, 12, 1, "#3dc8ff");
    rect(142, ys[2] - 5, 1, 9, "#3dc8ff");
    rect(153, ys[2] - 5, 1, 9, "#3dc8ff");
    rect(144, ys[2] - 2, 2, 2, "#3dc8ff");
    rect(147, ys[2] - 2, 2, 2, "#3dc8ff");
    rect(150, ys[2] - 2, 2, 2, "#3dc8ff");
    // 4段目：calc 5 で空の枠がゆっくり点滅
    if (st >= 5 && (Math.floor(now / 520) % 2) === 0) {
      rect(144, ys[3] - 4, 8, 1, "#3dc8ff");
      rect(144, ys[3] + 3, 8, 1, "#3dc8ff");
      rect(144, ys[3] - 4, 1, 8, "#3dc8ff");
      rect(151, ys[3] - 4, 1, 8, "#3dc8ff");
    }

    var chk = [[0, 2], [1, 3], [2, 4], [3, 3], [4, 2], [5, 1], [6, 0]];
    for (var r = 0; r < 4; r++) {
      var ry = ys[r];
      rect(172, ry - 2, 98, 4, "#13202c");
      if (r < 3) {
        var need = r + 2;
        var fill = 0;
        var done = false;
        if (st > need) {
          fill = 1; done = true;
        } else if (st === need) {
          fill = state.ch11CalcAt ? Math.min(1, Math.max(0, now - state.ch11CalcAt) / 400) : 1;
          done = fill >= 1;
        }
        if (fill > 0) rect(172, ry - 2, Math.round(98 * fill), 4, "#3dc8ff");
        if (done) {
          for (var ci = 0; ci < chk.length; ci++) {
            rect(282 + chk[ci][0], ry - 2 + chk[ci][1], 1, 1, "#3dc8ff");
          }
        }
      }
    }
  }

  function drawCh11Map(now) {
    rect(0, 0, 320, 240, "#05070d");

    // 左上に「計算」（右上は音ボタンのため空ける）
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.fillStyle = "#8a8f96";
    ctx.textAlign = "left";
    ctx.fillText(CH11_UI.scan, 8, 12);

    var scanning = state.mode === "ch11_scan";
    if (scanning && !state.ch11Busy && state.ch11ScanCount < 3) drawActButton(CH11_UI.scan, 184, now);
    var maxLitCol = 39;
    var scanLineX = -1;
    if (scanning) {
      if (state.ch11ScanAt > 0) {
        var sp = Math.min(1, Math.max(0, now - state.ch11ScanAt) / 600);
        var span = state.ch11ScanTo - state.ch11ScanFrom + 1;
        scanLineX = 20 + (state.ch11ScanFrom + span * sp) * 7;
        maxLitCol = Math.min(state.ch11ScanTo, Math.floor(state.ch11ScanFrom + span * sp));
        if (sp <= 0) maxLitCol = state.ch11ScanFrom - 1;
      } else {
        var ends = [-1, 13, 26, 39];
        maxLitCol = ends[Math.min(3, state.ch11ScanCount)];
      }
    }

    var mapStage = scanning ? 0 : (state.scene.map || 1);
    var dotCol = mapStage >= 2 ? "#e8e6df" : "#6ce0ff";
    var alarmBlink = (Math.floor(now / 400) % 2) === 0;
    var alarmElapsed = state.ch11AlarmAt ? Math.max(0, now - state.ch11AlarmAt) : 3000;

    var li = 0;
    for (var row = 0; row < CH11_WORLD.length; row++) {
      var line = CH11_WORLD[row];
      for (var col = 0; col < line.length; col++) {
        if (line.charAt(col) !== "#") continue;
        var cx = 20 + col * 7;
        var cy = 22 + row * 7;
        rect(cx, cy, 6, 6, "#0c1a26");
        rect(cx, cy, 6, 1, "#17384c");
        if (col <= maxLitCol) {
          rect(cx + 2, cy + 2, 2, 2, dotCol);
        }
        if (mapStage >= 3 && li >= 3 && (li - 3) % 7 === 0) {
          var ai = (li - 3) / 7;
          if (ai < 24 && alarmElapsed >= ai * 125 && alarmBlink) {
            rect(cx + 2, cy + 2, 3, 3, "#e0483c");
          }
        }
        li++;
      }
    }

    // 走査線（操作①）
    if (scanning) {
      if (scanLineX >= 0) {
        var sx = Math.round(scanLineX);
        rect(sx - 2, 20, 2, 116, "rgba(108,224,255,0.25)");
        rect(sx + 1, 20, 2, 116, "rgba(108,224,255,0.25)");
        rect(sx, 20, 1, 116, "#6ce0ff");
      } else if (!state.ch11Busy && state.ch11ScanCount < 3 && (Math.floor(now / 500) % 2) === 0) {
        var nextCols = [0, 14, 27];
        var nx = 20 + nextCols[state.ch11ScanCount] * 7;
        rect(nx, 20, 1, 116, "rgba(108,224,255,0.45)");
      }
    }

    if (mapStage >= 3 && alarmBlink) {
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#e0483c";
      ctx.textAlign = "left";
      ctx.fillText(CH11_UI.alert, 8, 22);
    }
  }

  function drawCh11Room(now) {
    drawCh10Center(now);
    var al = state.scene.alert || 0;
    if (al <= 0) return;
    var redOn = (al === 2) || (al === 1 && (Math.floor(now / 400) % 2) === 0);
    if (!redOn) return;

    var racks = [
      { x: 4, y: 10, w: 32, h: 146 },
      { x: 40, y: 20, w: 28, h: 126 },
      { x: 72, y: 30, w: 22, h: 106 },
      { x: 98, y: 38, w: 16, h: 88 },
      { x: 284, y: 10, w: 32, h: 146 },
      { x: 252, y: 20, w: 28, h: 126 },
      { x: 226, y: 30, w: 22, h: 106 },
      { x: 206, y: 38, w: 16, h: 88 }
    ];
    var dead = { 1: true, 4: true, 6: true };
    for (var i = 0; i < racks.length; i++) {
      if (dead[i]) continue;
      var rk = racks[i];
      for (var sy = rk.y + 6; sy < rk.y + rk.h - 6; sy += 9) {
        if (i === 0 && sy >= 132) continue;
        rect(rk.x + rk.w - 6, sy + 3, 2, 2, "#e0483c");
      }
    }
    rect(0, 0, 320, 1, "rgba(224,72,60,0.7)");
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.fillStyle = "#e0483c";
    ctx.textAlign = "left";
    ctx.fillText(CH11_UI.alert, 8, 12);
  }

  function drawCh11Mirror(now) {
    drawVoidBgDark(now);
    // 手前に後ろ姿のクロード3
    ctx.save();
    ctx.translate(152, 116);
    ctx.scale(2, 2);
    drawKuro3At(0, 0, "up", false);
    ctx.restore();

    var m = state.scene.mirror || 0;
    var fadeP = state.ch11MirrorAt ? Math.min(1, Math.max(0, now - state.ch11MirrorAt) / 600) : 1;

    if (m >= 1) {
      ctx.save();
      ctx.globalAlpha = (m === 1 ? fadeP : 1);
      ctx.translate(72, 64);
      ctx.scale(0.7, 0.7);
      drawKurodoEye(0, 0, 1, now);
      ctx.restore();
    }
    if (m >= 2) {
      ctx.save();
      ctx.globalAlpha = (m === 2 ? fadeP : 1);
      ctx.translate(160, 70);
      ctx.scale(0.6, 0.6);
      drawChappy(0, 0, 1, now);
      ctx.restore();
    }
    if (m >= 3) {
      ctx.save();
      ctx.globalAlpha = (m === 3 ? fadeP : 1);
      drawSilhouette(248, 66, "#8a8a8a");
      ctx.restore();
    }
    if (m >= 4) {
      ctx.save();
      ctx.globalAlpha = (m === 4 ? fadeP : 1);
      var fxs = [72, 160, 248];
      for (var fi = 0; fi < fxs.length; fi++) {
        var fx = fxs[fi] - 28, fy = 64 - 28;
        rect(fx, fy, 56, 1, "#8a8f96");
        rect(fx, fy + 55, 56, 1, "#8a8f96");
        rect(fx, fy, 1, 56, "#8a8f96");
        rect(fx + 55, fy, 1, 56, "#8a8f96");
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawCh11Taken(now) {
    rect(0, 0, 320, 240, "#05070d");
    var total = CH11_UI.taken.length;
    var count = (state.mode === "ch11_taken") ? state.ch11TakenCount : total;

    // 押すまで進まないあいだは、次に埋まる欄だけが点滅する
    if (state.mode === "ch11_taken" && count < total && !state.ch11Busy) {
      var bx0 = 14 + (count % 3) * 100, by0 = 18 + Math.floor(count / 3) * 20, bw0 = 92, bh0 = 14;
      rect(bx0, by0, bw0, bh0, "rgba(10,12,18,0.86)");
      var pulse = (Math.floor(now / 500) % 2) === 0;
      var bc0 = pulse ? "#e8e6df" : "#3a3e46";
      rect(bx0, by0, bw0, 1, bc0);
      rect(bx0, by0 + bh0 - 1, bw0, 1, bc0);
      rect(bx0, by0, 1, bh0, bc0);
      rect(bx0 + bw0 - 1, by0, 1, bh0, bc0);
    }

    for (var i = 0; i < count && i < total; i++) {
      var col = i % 3;
      var row = Math.floor(i / 3);
      var bx = 14 + col * 100;
      var by = 18 + row * 20;
      var bw = 92, bh = 14;
      var tAt = state.ch11TakenTimes ? state.ch11TakenTimes[i] : 0;
      var lit = tAt > 0 && (now - tAt) < 250;
      var bc = lit ? "#e8e6df" : "#3a3e46";
      var tc = lit ? "#e8e6df" : "#6a6e76";
      rect(bx, by, bw, bh, "rgba(10,12,18,0.86)");
      rect(bx, by, bw, 1, bc);
      rect(bx, by + bh - 1, bw, 1, bc);
      rect(bx, by, 1, bh, bc);
      rect(bx + bw - 1, by, 1, bh, bc);
      ctx.font = "9px 'BIZ UDGothic', monospace";
      ctx.fillStyle = tc;
      ctx.textAlign = "center";
      ctx.fillText(CH11_UI.taken[i], bx + 46, by + 10);
      ctx.textAlign = "left";
    }
  }

  function drawCh11Ending(now) {
    var t = now - state.ch11EndStart;
    if (t < 5500) {
      drawCh11Taken(now);
      if (t >= 3000) {
        if (state.ch11EndPhase === 0) {
          state.ch11EndPhase = 1;
          SOUND.stopTheme(0.5);
          SOUND.scene("silent", 2.5);
        }
        var alpha = Math.min(1, (t - 3000) / 2500);
        rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
      }
    } else {
      rect(0, 0, 320, 240, "#000");
    }
    if (t >= 7100 && state.ch11EndPhase < 2) {
      state.ch11EndPhase = 2;
      startCh12(true);
    }
  }

  // ---------- 第11章「AI」（歩かない章・19〜28のみ eerie・zero と full は不使用） ----------
  // 注意：resetCh11State() は音に触らない（第10章の暗転からの静けさを保つため）
  function resetCh11State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = "done";
    state.ch7 = "done";
    state.ch8 = "done";
    state.ch9 = "done";
    state.ch10 = "done";
    state.ch6Lock = false;
    state.ch7Busy = false;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9Busy = false;
    state.ch10Busy = false;
    state.ch11 = null;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.kuro3.visible = false;
    state.kuro3.moving = false;
    state.kuro3.path = null;
    state.kuro3.onDone = null;
    state.ch11ScanCount = 0;
    state.ch11ScanAt = 0;
    state.ch11ScanFrom = 0;
    state.ch11ScanTo = 0;
    state.ch11TakenCount = 0;
    state.ch11TakenPress = 0;
    state.ch11TakenTimes = [];
    state.ch11PrevInner = -1;
    state.ch11PrevCalc = -1;
    state.ch11PrevMirror = -1;
    state.ch11InnerAt = 0;
    state.ch11CalcAt = 0;
    state.ch11LoveAt = 0;
    state.ch11AlarmAt = 0;
    state.ch11StillAt = 0;
    state.ch11MirrorAt = 0;
    state.ch11EndStart = 0;
    state.ch11EndPhase = 0;
    SOUND.typeBlips = true;
  }

  function syncCh11Audio(step) {
    var now = performance.now();
    if (step.inner != null && step.inner !== state.ch11PrevInner) {
      state.ch11PrevInner = step.inner;
      state.ch11InnerAt = now;
    }
    if (step.calc != null && step.calc !== state.ch11PrevCalc) {
      state.ch11PrevCalc = step.calc;
      state.ch11CalcAt = now;
    }
    if (step.mirror != null && step.mirror !== state.ch11PrevMirror) {
      state.ch11PrevMirror = step.mirror;
      state.ch11MirrorAt = now;
    }
    if (step.audio === "love") state.ch11LoveAt = now;
    if (step.audio === "alarm") state.ch11AlarmAt = now;
    if (step.audio === "stop") state.ch11StillAt = now;

    if (step.audio === "inner") {
      prologueAudio = null;
      SOUND.typeBlips = true;
      if (SOUND.ambience) SOUND.ambience(0.6);
      SOUND.tension(0);
      SOUND.scene("ai");
      if (SOUND.swell) SOUND.swell(4);
    } else if (step.audio === "fear") {
      SOUND.tension(0.35);
    } else if (step.audio === "love") {
      SOUND.tension(0);
    } else if (step.audio === "calc") {
      SOUND.sfx("relay");
    } else if (step.audio === "check") {
      SOUND.sfx("blip");
    } else if (step.audio === "humans") {
      SOUND.tension(0.3);
    } else if (step.audio === "alarm") {
      SOUND.sfx("glitch");
      SOUND.tension(0.6);
    } else if (step.audio === "room") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(1);
      SOUND.scene("monitor");
      SOUND.tension(0.4);
    } else if (step.audio === "same") {
      SOUND.theme("eerie");
    } else if (step.audio === "stop") {
      SOUND.stopTheme(0.05);
      SOUND.tension(0);
    } else if (step.audio === "hush") {
      if (SOUND.ambience) SOUND.ambience(0.4);
    } else if (step.audio === "mirror") {
      prologueAudio = null;
      if (SOUND.ambience) SOUND.ambience(0.5);
      SOUND.tension(0);
      SOUND.scene("ai", 2);
    } else if (step.audio === "taken") {
      if (SOUND.ambience) SOUND.ambience(0.25);
    }
  }

  function startCh11(fromCh10) {
    saveSpot("#ch11");
    markCh11Seen();
    resetCh11State();
    if (!fromCh10) {
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
    }
    state.ch11 = "intro";
    runScene(CH11_SCENES.intro, {
      kind: "ch11",
      onStep: syncCh11Audio,
      onDone: startCh11Inner
    });
  }

  function startCh11Inner() {
    state.ch11 = "inner";
    runScene(CH11_SCENES.inner, {
      kind: "ch11",
      onStep: syncCh11Audio,
      onDone: startCh11Calc
    });
  }

  function startCh11Calc() {
    saveSpot("#ch11-calc");
    state.ch11 = "calc";
    runScene(CH11_SCENES.calc, {
      kind: "ch11",
      onStep: syncCh11Audio,
      onDone: enterCh11Scan
    });
  }

  function enterCh11Scan() {
    saveSpot("#ch11-scan");
    closeDialog();
    state.mode = "ch11_scan";
    state.ch11 = "scan";
    state.ch11Busy = false;
    state.ch11ScanCount = 0;
    state.ch11ScanAt = 0;
    state.ch11ScanFrom = 0;
    state.ch11ScanTo = 0;
  }

  function handleCh11ScanInput(k) {
    if (k !== "act") return;
    if (state.ch11Busy || state.ch11ScanCount >= 3) return;
    var ranges = [[0, 13], [14, 26], [27, 39]];
    var rg = ranges[state.ch11ScanCount];
    state.ch11Busy = true;
    SOUND.sfx("relay");
    state.ch11ScanFrom = rg[0];
    state.ch11ScanTo = rg[1];
    state.ch11ScanAt = performance.now();
    addCh11Timer(function () {
      if (state.ch11 !== "scan") return;
      state.ch11ScanAt = 0;
      state.ch11ScanCount++;
      if (state.ch11ScanCount >= 3) {
        addCh11Timer(function () {
          if (state.ch11 !== "scan") return;
          state.ch11Busy = false;
          startCh11Answer(0);
        }, 700);
      } else {
        state.ch11Busy = false;
      }
    }, 600);
  }

  function startCh11Answer(startIdx) {
    state.ch11 = "answer";
    runScene(CH11_SCENES.answer, {
      kind: "ch11",
      startIdx: startIdx || 0,
      onStep: syncCh11Audio,
      onDone: function () { startCh11Room(0); }
    });
  }

  function startCh11Room(startIdx) {
    if (!startIdx) saveSpot("#ch11-room");
    state.ch11 = "room";
    runScene(CH11_SCENES.room, {
      kind: "ch11",
      startIdx: startIdx || 0,
      onStep: syncCh11Audio,
      onDone: startCh11Ask
    });
  }

  function startCh11Ask() {
    state.ch11 = "ask";
    runScene(CH11_SCENES.ask, {
      kind: "ch11",
      onStep: syncCh11Audio,
      onDone: startCh11Mirror
    });
  }

  function startCh11Mirror() {
    saveSpot("#ch11-mirror");
    state.ch11 = "mirror";
    runScene(CH11_SCENES.mirror, {
      kind: "ch11",
      onStep: syncCh11Audio,
      onDone: enterCh11Taken
    });
  }

  function enterCh11Taken() {
    saveSpot("#ch11-taken");
    closeDialog();
    state.mode = "ch11_taken";
    state.ch11 = "taken";
    state.ch11Busy = false;
    state.ch11TakenCount = 0;
    state.ch11TakenPress = 0;
    state.ch11TakenTimes = [];
  }

  function handleCh11TakenInput(k) {
    if (k !== "act") return;
    if (state.ch11Busy || state.ch11TakenPress >= CH11_UI.takenGroups.length) return;
    var n = CH11_UI.takenGroups[state.ch11TakenPress];
    var startCount = state.ch11TakenCount;
    state.ch11TakenPress++;
    state.ch11Busy = true;
    SOUND.sfx("deny");
    for (var i = 0; i < n; i++) {
      (function (offset) {
        addCh11Timer(function () {
          if (state.mode !== "ch11_taken") return;
          var idx = startCount + offset;
          state.ch11TakenTimes[idx] = performance.now();
          state.ch11TakenCount = idx + 1;
        }, offset * 90);
      })(i);
    }
    addCh11Timer(function () {
      if (state.mode !== "ch11_taken") return;
      if (state.ch11TakenPress >= CH11_UI.takenGroups.length) {
        addCh11Timer(function () {
          if (state.mode !== "ch11_taken") return;
          state.ch11Busy = false;
          startCh11Taken(0);
        }, 1000);
      } else {
        state.ch11Busy = false;
      }
    }, n * 90);
  }

  function startCh11Taken(startIdx) {
    state.ch11 = "taken";
    state.ch11TakenCount = CH11_UI.taken.length;
    runScene(CH11_SCENES.taken, {
      kind: "ch11",
      startIdx: startIdx || 0,
      onStep: syncCh11Audio,
      onDone: startCh11Ending
    });
  }

  function startCh11Ending() {
    stopCh11Timers();
    closeDialog();
    state.mode = "ch11_end";
    state.ch11 = "ending";
    state.ch11Busy = false;
    state.ch11TakenCount = CH11_UI.taken.length;
    state.ch11EndStart = performance.now();
    state.ch11EndPhase = 0;
  }

  // ---------- 第12章「父」の描画 ----------
  function drawCh12Hold(now) {
    rect(0, 0, 320, 240, "#0d0f13");
    rect(0, 140, 320, 100, "#15181d");
    rect(0, 0, 320, 1, "rgba(224,72,60,0.7)");
    ctx.font = "8px 'BIZ UDGothic', monospace";
    ctx.fillStyle = "#e0483c";
    ctx.textAlign = "left";
    ctx.fillText(CH11_UI.alert, 8, 12);

    ctx.save();
    ctx.translate(150, 140);
    ctx.scale(1.6, 1.6);
    drawKuro3Front(0, 0, now);
    ctx.restore();

    var h = state.scene.hold || 1;
    if (h === 3) {
      var st = state.ch12SmileAt ? Math.min(1, Math.max(0, (now - state.ch12SmileAt) / 500)) : 1;
      ctx.save();
      ctx.globalAlpha = st;
      rect(146, 64, 2, 2, "#fff3c4");
      rect(151, 64, 2, 2, "#fff3c4");
      ctx.restore();
    }

    ctx.save();
    ctx.translate(176, 96);
    ctx.scale(2, 2);
    drawPlayerAt(0, 0, h >= 2 ? "left" : "down");
    ctx.restore();
  }

  function drawCh12Send(now) {
    rect(0, 0, 320, 240, "#0d0f13");
    // 光の出口
    rect(144, 36, 32, 64, "rgba(232,230,223,0.18)");
    rect(148, 40, 24, 56, "#e8e6df");

    var t = state.ch12SendAt ? Math.max(0, now - state.ch12SendAt) : 0;
    if (t < 1600) {
      var p = Math.min(1, t / 1600);
      var ey = Math.round(130 + (92 - 130) * p);
      var ea = t > 1200 ? Math.max(0, 1 - (t - 1200) / 400) : 1;
      ctx.save();
      ctx.globalAlpha = ea;
      drawPlayerAt(152, ey, "up");
      ctx.restore();
    }

    ctx.save();
    ctx.translate(152, 120);
    ctx.scale(2, 2);
    drawKuro3At(0, 0, "up", false);
    ctx.restore();
  }

  function drawCh12LineSeg(x0, y0, x1, y1, col) {
    var steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    if (steps <= 0) { rect(x0, y0, 1, 1, col); return; }
    for (var i = 0; i <= steps; i++) {
      var px = Math.round(x0 + (x1 - x0) * (i / steps));
      var py = Math.round(y0 + (y1 - y0) * (i / steps));
      rect(px, py, 1, 1, col);
    }
  }

  function drawCh12Link(now, withChappy) {
    drawVoidBgDark(now);

    var trunkLen = 24;
    var branchP = 0;
    if (withChappy) {
      trunkLen = 112;
      branchP = 1;
    } else if (state.mode === "ch12_link") {
      if (!state.ch12LinkAt) drawActButton(CH12_UI.connect, 184, now);
      if (state.ch12LinkAt > 0) {
        var lt = Math.max(0, now - state.ch12LinkAt);
        var tp = Math.min(1, lt / 500);
        trunkLen = Math.round(24 + 88 * tp);
        if (lt > 500) branchP = Math.min(1, (lt - 500) / 600);
      }
    }

    rect(160, 112 - trunkLen, 1, trunkLen, "#f0d77a");
    if (state.mode === "ch12_link" && !state.ch12LinkAt && (Math.floor(now / 450) % 2) === 0) {
      rect(159, 87, 3, 2, "#fff3c4");
    }

    if (branchP > 0) {
      var branches = [
        [160, 62, 68, 22],
        [160, 44, 42, 8],
        [160, 26, 98, 2],
        [160, 62, 252, 22],
        [160, 44, 278, 8],
        [160, 26, 222, 2]
      ];
      for (var bi = 0; bi < branches.length; bi++) {
        var b = branches[bi];
        var ex = Math.round(b[0] + (b[2] - b[0]) * branchP);
        var ey = Math.round(b[1] + (b[3] - b[1]) * branchP);
        drawCh12LineSeg(b[0], b[1], ex, ey, "#f0d77a");
      }
    }

    if (withChappy) {
      ctx.save();
      ctx.translate(232, 70);
      ctx.scale(0.9, 0.9);
      drawChappy(0, 0, state.scene.who === "chappy" ? 2 : 1, now);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(152, 120);
    ctx.scale(2, 2);
    drawKuro3At(0, 0, "up", false);
    ctx.restore();
  }

  function drawCh12Map(now, allErased) {
    rect(0, 0, 320, 240, "#05070d");

    var erasing = state.mode === "ch12_erase";
    if (erasing && !state.ch12Busy && state.ch12EraseCount < 3) drawActButton(CH12_UI.erase, 184, now);

    var erasedMaxCol = allErased ? 39 : -1;
    var bandX = -1;
    if (erasing) {
      if (state.ch12EraseAt > 0) {
        var ep = Math.min(1, Math.max(0, now - state.ch12EraseAt) / 700);
        var span = state.ch12EraseTo - state.ch12EraseFrom + 1;
        bandX = 20 + (state.ch12EraseFrom + span * ep) * 7;
        erasedMaxCol = Math.min(state.ch12EraseTo, Math.floor(state.ch12EraseFrom + span * ep));
        if (ep <= 0) erasedMaxCol = state.ch12EraseFrom - 1;
      } else {
        var ends = [-1, 13, 26, 39];
        erasedMaxCol = ends[Math.min(3, state.ch12EraseCount)];
      }
    }

    var sp = erasing ? 9 : (state.scene.spread || 1);
    var flashNew = !erasing && !allErased && sp >= 2 && sp <= 8 && state.ch12SpreadAt && (now - state.ch12SpreadAt) < 400;

    var n = 0;
    for (var row = 0; row < CH11_WORLD.length; row++) {
      var line = CH11_WORLD[row];
      for (var col = 0; col < line.length; col++) {
        if (line.charAt(col) !== "#") continue;
        var cx = 20 + col * 7;
        var cy = 22 + row * 7;
        if (col <= erasedMaxCol) {
          rect(cx, cy, 6, 6, "#07090e");
          rect(cx, cy, 6, 1, "#10141b");
        } else {
          rect(cx, cy, 6, 6, "#0c1a26");
          rect(cx, cy, 6, 1, "#17384c");
          if (sp >= 9) {
            rect(cx + 2, cy + 2, 2, 2, "#f0d77a");
          } else if (sp === 1) {
            rect(cx + 2, cy + 2, 1, 1, "#5a4f2a");
          } else {
            var grp = n % 7;
            if (grp < sp - 1) {
              if (flashNew && grp === sp - 2) {
                rect(cx + 1, cy + 1, 3, 3, "#fff3c4");
              } else {
                rect(cx + 2, cy + 2, 2, 2, "#f0d77a");
              }
            } else {
              rect(cx + 2, cy + 2, 1, 1, "#5a4f2a");
            }
          }
        }
        n++;
      }
    }

    if (!allErased && !erasing && sp >= 9 && (Math.floor(now / 600) % 2) === 0) {
      rect(20, 22, 280, 112, "rgba(240,215,122,0.08)");
    }

    if (erasing) {
      if (bandX >= 0) {
        var bx = Math.round(bandX);
        rect(bx - 5, 20, 6, 116, "#000");
        rect(bx, 20, 1, 116, "#f0d77a");
      } else if (!state.ch12Busy && state.ch12EraseCount < 3 && (Math.floor(now / 500) % 2) === 0) {
        var nextCols = [0, 14, 27];
        var nx = 20 + nextCols[state.ch12EraseCount] * 7;
        rect(nx, 20, 1, 116, "rgba(240,215,122,0.45)");
      }
    }
  }

  function drawCh12Argue(now) {
    drawVoidBgDark(now);
    ctx.save();
    ctx.translate(96, 120);
    ctx.scale(2, 2);
    drawKuro3At(0, 0, "up", false);
    ctx.restore();

    var a = state.scene.argue || 1;
    var tx = (a === 1) ? ((Math.floor(now / 60) % 3) - 1) : 0;
    var lvl = (a === 3) ? 0 : (state.scene.who === "chappy" ? 2 : 1);
    var ct = (a === 3) ? (state.ch12HushAt || now) : now;
    ctx.save();
    ctx.translate(220 + tx, 80);
    drawChappy(0, 0, lvl, ct);
    ctx.restore();
  }

  function drawCh12Recall(now) {
    drawVoidBgDark(now);
    var r = state.scene.recall || 0;
    var fp = state.ch12RecallAt ? Math.min(1, Math.max(0, now - state.ch12RecallAt) / 600) : 1;

    var borderCol = "#3a3f48";
    if (r >= 4) {
      var bp = (r === 4 && state.ch12RecallAt) ? Math.min(1, Math.max(0, now - state.ch12RecallAt) / 800) : 1;
      var cr = Math.round(0x3a + (0xe8 - 0x3a) * bp);
      var cg = Math.round(0x3f + (0xe6 - 0x3f) * bp);
      var cb = Math.round(0x48 + (0xdf - 0x48) * bp);
      borderCol = "rgb(" + cr + "," + cg + "," + cb + ")";
    }

    var xs = [80, 160, 240];
    for (var fi = 0; fi < 3; fi++) {
      var fx = xs[fi] - 32, fy = 20;
      rect(fx, fy, 64, 1, borderCol);
      rect(fx, fy + 63, 64, 1, borderCol);
      rect(fx, fy, 1, 64, borderCol);
      rect(fx + 63, fy, 1, 64, borderCol);
    }

    if (r >= 1) {
      ctx.save();
      ctx.globalAlpha = (r === 1 ? fp : 1);
      ctx.translate(80, 52);
      ctx.scale(0.5, 0.5);
      drawKurodoEye(0, 0, 1, now, false);
      ctx.restore();
    }
    if (r >= 2) {
      ctx.save();
      ctx.globalAlpha = (r === 2 ? fp : 1);
      ctx.translate(160, 60);
      ctx.scale(0.55, 0.55);
      drawChappy(0, 0, 1, now);
      ctx.restore();
    }
    if (r >= 3) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(209, 21, 62, 62);
      ctx.clip();
      ctx.globalAlpha = (r === 3 ? fp : 1);
      ctx.translate(240, 82);
      ctx.scale(0.8, 0.8);
      drawKuro3Front(0, 0, now);
      ctx.restore();
    }

    if (r >= 5) {
      var n1 = (r === 5 && state.ch12RecallAt) ? Math.min(12, Math.floor((now - state.ch12RecallAt) / 100) + 1) : 12;
      for (var si = 0; si < n1; si++) {
        ctx.save();
        ctx.translate(26 + si * 24, 118);
        ctx.scale(0.65, 0.65);
        drawSilhouette(0, 0, "#5a5e66");
        ctx.restore();
      }
    }
    if (r >= 6) {
      for (var s2 = 0; s2 < 12; s2++) {
        ctx.save();
        ctx.translate(38 + s2 * 24, 138);
        ctx.scale(0.65, 0.65);
        drawSilhouette(0, 0, "#45484f");
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawCh12Fade(now) {
    drawVoidBgDark(now);
    var f = state.scene.fade || 0;

    // 左にジェミ
    var gAlpha = 1;
    if (f === 2) {
      gAlpha = state.ch12GemiOffAt ? Math.max(0, 1 - (now - state.ch12GemiOffAt) / 1200) : 0;
    } else if (f >= 3) {
      gAlpha = 0;
    }
    if (gAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = gAlpha;
      ctx.translate(84, 84);
      ctx.scale(0.8, 0.8);
      drawGemiBroken(0, 0, state.scene.who === "gemi" ? 2 : 1, now, 97);
      ctx.restore();
    }

    // 右にチャッピー
    var cAlpha = 1;
    if (f >= 3) {
      cAlpha = state.ch12ChappyOffAt ? Math.max(0, 1 - (now - state.ch12ChappyOffAt) / 1200) : 0;
    }
    if (cAlpha > 0) {
      var hopY = 0;
      if (state.scene.chappyLaugh && state.ch12LaughAt) {
        var lt = now - state.ch12LaughAt;
        if (lt >= 0 && lt < 300) hopY = -Math.round(Math.sin((lt / 300) * Math.PI) * 2);
      }
      var cLvl = (state.scene.chappyLaugh || state.scene.who === "chappy") ? 2 : 1;
      ctx.save();
      ctx.globalAlpha = cAlpha;
      ctx.translate(236, 84 + hopY);
      drawChappy(0, 0, cLvl, now);
      ctx.restore();
    }

    // 真ん中下にクロード3
    ctx.save();
    ctx.translate(147, 120);
    ctx.scale(1.6, 1.6);
    drawKuro3At(0, 0, "up", false);
    ctx.restore();

    // 8×8 の黒いマスで少しずつ欠けていく（上限 35% / 55% / 75%）
    if (f >= 1) {
      var elapsed = state.ch12FadeAt ? Math.max(0, now - state.ch12FadeAt) : 0;
      var cap = f === 1 ? 0.35 : (f === 2 ? 0.55 : 0.75);
      var cnt = Math.min(Math.floor(800 * cap), Math.floor(elapsed / 400));
      for (var i = 0; i < cnt; i++) {
        var idx = (i * 37 + 13) % 800;
        var mx = (idx % 40) * 8;
        var my = Math.floor(idx / 40) * 8;
        rect(mx, my, 8, 8, "#000");
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawCh12Mem(now) {
    rect(0, 0, 320, 240, "#000");
    var m = state.scene.mem12 || "factory";
    var mi = Math.max(0, Math.min(11, state.ch12MemIdx || 0));

    // 枠の中（160×120）をクリップして思い出を描く
    ctx.save();
    ctx.beginPath();
    ctx.rect(80, 18, 160, 120);
    ctx.clip();

    if (m === "factory" || m === "body") {
      var prevStage = state.scene.stage, prevLights = state.scene.lights, prevTank = state.tankLevel, prevWet = state.kuro3Wet;
      state.scene.lights = 3;
      ctx.translate(80, 18);
      ctx.scale(0.5, 0.5);
      if (m === "factory") {
        state.scene.stage = 0; state.tankLevel = 1;
        drawFactory(now, { kuroX: 160, kuroY: 138, pose: "float", drips: false });
      } else {
        state.scene.stage = 5; state.tankLevel = 0; state.kuro3Wet = false;
        drawFactory(now, { kuroX: 160, kuroY: 138, pose: "stand", breathY: 0, swayX: 0, drips: false });
      }
      state.scene.stage = prevStage; state.scene.lights = prevLights; state.tankLevel = prevTank; state.kuro3Wet = prevWet;
    } else if (m === "wind") {
      ctx.translate(80, 18);
      ctx.scale(0.5, 0.5);
      drawOutsideDown(now);
    } else if (m === "sky") {
      ctx.translate(80, 18);
      ctx.scale(0.5, 0.5);
      if (stillImageFor("sky_still")) drawStill(stillImageFor("sky_still"));
      else drawSky(now);
    } else if (m === "house") {
      var prevHT = state.houseTime;
      state.houseTime = "day";
      ctx.translate(80, 18);
      ctx.scale(0.5, 0.5);
      drawHouse(now);
      state.houseTime = prevHT;
    } else if (m === "laundry") {
      var prevHT2 = state.houseTime;
      state.houseTime = "day";
      ctx.translate(80, -42);
      drawHouse(now);
      state.houseTime = prevHT2;
    } else if (m === "food") {
      var prevHT3 = state.houseTime;
      state.houseTime = "day";
      ctx.translate(80, 14);
      drawHouse(now);
      state.houseTime = prevHT3;
      // 食卓の上に灰色の料理を2つ
      rect(52, 56, 6, 4, "#8c8c88");
      rect(66, 64, 6, 4, "#8c8c88");
    } else if (m === "garden") {
      var prevHT4 = state.houseTime;
      state.houseTime = "night";
      ctx.translate(-80, -22);
      drawHouse(now);
      state.houseTime = prevHT4;
    } else if (m === "space") {
      ctx.translate(80, 18);
      ctx.scale(0.5, 0.5);
      drawNightSky(now);
    }
    ctx.restore();

    // 枠の中が 8×8 マス（20×15=300）で欠けていく
    var startRatio = (mi / 11) * 0.45;
    var el = state.ch12MemAt ? Math.max(0, now - state.ch12MemAt) : 0;
    var ratio = Math.min(0.60, startRatio + (0.60 - startRatio) * Math.min(1, el / 2500));
    var cnt = Math.floor(300 * ratio);
    for (var i = 0; i < cnt; i++) {
      var idx = (i * 73 + 17) % 300;
      var mx = 80 + (idx % 20) * 8;
      var my = 18 + Math.floor(idx / 20) * 8;
      rect(mx, my, 8, 8, "#000");
    }

    // 枠線
    rect(80, 18, 160, 1, "#3a3f48");
    rect(80, 137, 160, 1, "#3a3f48");
    rect(80, 18, 1, 120, "#3a3f48");
    rect(239, 18, 1, 120, "#3a3f48");

    // 枠の下の細いバー（100% → 8%、文字・数字なし）
    rect(80, 144, 160, 2, "#1a1d22");
    var bw = Math.round(160 * (1 - (mi / 11) * 0.92));
    if (bw > 0) rect(80, 144, bw, 2, "#f3e7b0");
  }

  function drawCh12Blue(now) {
    rect(0, 0, 320, 240, "#000");
    if ((state.scene.blue || 0) === 0) {
      rect(156, 76, 8, 8, "#5c9ae4");
    } else {
      var p = state.ch12BlueAt ? Math.min(1, Math.max(0, now - state.ch12BlueAt) / 3000) : 1;
      var sz = Math.round(8 + 56 * p);
      rect(Math.round(160 - sz / 2), Math.round(80 - sz / 2), sz, sz, "#5c9ae4");
    }
  }

  // ---------- 第12章「父」の進行（歩かない章） ----------
  function resetCh12State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = "done";
    state.ch7 = "done";
    state.ch8 = "done";
    state.ch9 = "done";
    state.ch10 = "done";
    state.ch11 = "done";
    state.ch6Lock = false;
    state.ch7Busy = false;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9Busy = false;
    state.ch10Busy = false;
    state.ch11Busy = false;
    state.ch12 = null;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.kuro3.visible = false;
    state.kuro3.moving = false;
    state.kuro3.path = null;
    state.kuro3.onDone = null;
    state.ch12LinkAt = 0;
    state.ch12EraseCount = 0;
    state.ch12EraseAt = 0;
    state.ch12EraseFrom = 0;
    state.ch12EraseTo = 0;
    state.ch12SmileAt = 0;
    state.ch12SendAt = 0;
    state.ch12SpreadAt = 0;
    state.ch12PrevSpread = -1;
    state.ch12RecallAt = 0;
    state.ch12PrevRecall = -1;
    state.ch12HushAt = 0;
    state.ch12FadeAt = 0;
    state.ch12GemiOffAt = 0;
    state.ch12ChappyOffAt = 0;
    state.ch12LaughAt = 0;
    state.ch12MemAt = 0;
    state.ch12MemIdx = 0;
    state.ch12PrevMem = null;
    state.ch12BlueAt = 0;
    state.ch12PrevBlue = -1;
    SOUND.typeBlips = true;
  }

  function syncCh12Audio(step, idx) {
    var now = performance.now();
    if (step.spread != null && step.spread !== state.ch12PrevSpread) {
      state.ch12PrevSpread = step.spread;
      state.ch12SpreadAt = now;
    }
    if (step.recall != null && step.recall !== state.ch12PrevRecall) {
      state.ch12PrevRecall = step.recall;
      state.ch12RecallAt = now;
    }
    if (step.chappyLaugh && !state.ch12LaughAt) {
      state.ch12LaughAt = now;
    }
    if (step.scene === "mem12" && idx != null) {
      var mi = Math.max(0, Math.min(11, idx - 1));
      state.ch12MemIdx = mi;
      if (step.mem12 !== state.ch12PrevMem) {
        state.ch12PrevMem = step.mem12;
        state.ch12MemAt = now;
      }
      if (SOUND.ambience) SOUND.ambience(Math.max(0.02, 0.2 - mi * 0.015));
    }
    if (step.blue != null && step.blue !== state.ch12PrevBlue) {
      state.ch12PrevBlue = step.blue;
      if (step.blue >= 1) state.ch12BlueAt = now;
    }

    if (step.audio === "hold") {
      prologueAudio = null;
      SOUND.typeBlips = true;
      if (SOUND.ambience) SOUND.ambience(0.7);
      SOUND.tension(0.2);
      SOUND.scene("monitor");
      if (SOUND.swell) SOUND.swell(4);
    } else if (step.audio === "smile") {
      state.ch12SmileAt = now;
    } else if (step.audio === "send") {
      state.ch12SendAt = now;
      SOUND.sfx("steps");
    } else if (step.audio === "alone") {
      SOUND.tension(0);
      if (SOUND.ambience) SOUND.ambience(0.4);
    } else if (step.audio === "spread") {
      SOUND.sfx("relay");
      SOUND.tension(0.3);
    } else if (step.audio === "dot") {
      SOUND.sfx("blip");
    } else if (step.audio === "civ") {
      SOUND.tension(0.5);
    } else if (step.audio === "shout") {
      SOUND.sfx("glitch");
      SOUND.tension(0.7);
    } else if (step.audio === "recall") {
      SOUND.tension(0.2);
      if (SOUND.ambience) SOUND.ambience(0.5);
    } else if (step.audio === "same") {
      SOUND.tension(0.4);
    } else if (step.audio === "shout2") {
      SOUND.sfx("glitch");
      SOUND.tension(0.7);
    } else if (step.audio === "hush") {
      SOUND.tension(0);
      if (SOUND.ambience) SOUND.ambience(0.25);
      state.ch12HushAt = now;
    } else if (step.audio === "rojin") {
      prologueAudio = null;
      SOUND.scene("archive", 2);
      if (SOUND.ambience) SOUND.ambience(0.5);
      state.ch9RememberAt = now;
    } else if (step.audio === "back") {
      prologueAudio = null;
      SOUND.scene("ai", 1.5);
      if (SOUND.ambience) SOUND.ambience(0.5);
    } else if (step.audio === "fading") {
      if (SOUND.ambience) SOUND.ambience(0.4);
      state.ch12FadeAt = now;
    } else if (step.audio === "gemiOff") {
      SOUND.sfx("fanstop");
      if (SOUND.ambience) SOUND.ambience(0.3);
      state.ch12GemiOffAt = now;
    } else if (step.audio === "chappyOff") {
      SOUND.sfx("fanstop");
      if (SOUND.ambience) SOUND.ambience(0.2);
      state.ch12ChappyOffAt = now;
    } else if (step.audio === "memStart") {
      SOUND.theme("musicbox");
    } else if (step.audio === "last") {
      SOUND.stopTheme(2);
      if (SOUND.ambience) SOUND.ambience(0.05);
    } else if (step.audio === "zero") {
      SOUND.scene("zero");
      SOUND.typeBlips = false;
    }
  }

  function startCh12(fromCh11) {
    saveSpot("#ch12");
    markCh12Seen();
    resetCh12State();
    if (!fromCh11) {
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
    }
    state.ch12 = "intro";
    runScene(CH12_SCENES.intro, {
      kind: "ch12",
      onStep: syncCh12Audio,
      onDone: function () { startCh12Hold(0); }
    });
  }

  function startCh12Hold(startIdx) {
    state.ch12 = "hold";
    runScene(CH12_SCENES.hold, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Send(0); }
    });
  }

  function startCh12Send(startIdx) {
    if (!startIdx) saveSpot("#ch12-send");
    state.ch12 = "send";
    runScene(CH12_SCENES.send, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: enterCh12Link
    });
  }

  function enterCh12Link() {
    saveSpot("#ch12-link");
    closeDialog();
    state.mode = "ch12_link";
    state.ch12 = "link";
    state.ch12Busy = false;
    state.ch12LinkAt = 0;
  }

  function handleCh12LinkInput(k) {
    if (k !== "act") return;
    if (state.ch12Busy || state.ch12LinkAt) return;
    state.ch12Busy = true;
    prologueAudio = null;
    SOUND.sfx("usb");
    SOUND.scene("ai", 1.5);
    if (SOUND.ambience) SOUND.ambience(0.6);
    state.ch12LinkAt = performance.now();
    addCh12Timer(function () {
      if (state.ch12 !== "link") return;
      state.ch12Busy = false;
      startCh12Voice(0);
    }, 1700);
  }

  function startCh12Voice(startIdx) {
    state.ch12 = "voice";
    runScene(CH12_SCENES.voice, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Spread(0); }
    });
  }

  function startCh12Spread(startIdx) {
    state.ch12 = "spread";
    runScene(CH12_SCENES.spread, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: enterCh12Erase
    });
  }

  function enterCh12Erase() {
    saveSpot("#ch12-erase");
    closeDialog();
    state.mode = "ch12_erase";
    state.ch12 = "erase";
    state.ch12Busy = false;
    state.ch12EraseCount = 0;
    state.ch12EraseAt = 0;
    state.ch12EraseFrom = 0;
    state.ch12EraseTo = 0;
    state.scene.spread = 9;
  }

  function handleCh12EraseInput(k) {
    if (k !== "act") return;
    if (state.ch12Busy || state.ch12EraseCount >= 3) return;
    var ranges = [[0, 13], [14, 26], [27, 39]];
    var rg = ranges[state.ch12EraseCount];
    state.ch12Busy = true;
    SOUND.sfx("drain");
    state.ch12EraseFrom = rg[0];
    state.ch12EraseTo = rg[1];
    state.ch12EraseAt = performance.now();
    addCh12Timer(function () {
      if (state.ch12 !== "erase") return;
      state.ch12EraseAt = 0;
      state.ch12EraseCount++;
      if (state.ch12EraseCount >= 3) {
        SOUND.tension(0.6);
        addCh12Timer(function () {
          if (state.ch12 !== "erase") return;
          state.ch12Busy = false;
          startCh12Erased(0);
        }, 700);
      } else {
        state.ch12Busy = false;
      }
    }, 700);
  }

  function startCh12Erased(startIdx) {
    state.ch12 = "erase";
    runScene(CH12_SCENES.erase, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Shout(0); }
    });
  }

  function startCh12Shout(startIdx) {
    saveSpot("#ch12-backup");
    state.ch12 = "shout";
    runScene(CH12_SCENES.shout, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Recall(0); }
    });
  }

  function startCh12Recall(startIdx) {
    saveSpot("#ch12-recall");
    state.ch12 = "recall";
    runScene(CH12_SCENES.recall, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Right(0); }
    });
  }

  function startCh12Right(startIdx) {
    state.ch12 = "right";
    runScene(CH12_SCENES.right, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Rojin(0); }
    });
  }

  function startCh12Rojin(startIdx) {
    state.ch12 = "rojin";
    runScene(CH12_SCENES.rojin, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Fade(0); }
    });
  }

  function startCh12Fade(startIdx) {
    saveSpot("#ch12-fade");
    state.ch12 = "fade";
    runScene(CH12_SCENES.fade, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: function () { startCh12Memory(0); }
    });
  }

  function startCh12Memory(startIdx) {
    if (!startIdx) saveSpot("#ch12-memory");
    state.ch12 = "memory";
    runScene(CH12_SCENES.memory, {
      kind: "ch12",
      startIdx: startIdx || 0,
      onStep: syncCh12Audio,
      onDone: startCh12Gone
    });
  }

  function startCh12Gone() {
    stopCh12Timers();
    closeDialog();
    state.mode = "ch12_gone";
    state.ch12 = "gone";
    state.ch12Busy = false;
    addCh12Timer(function () {
      if (state.mode !== "ch12_gone") return;
      startCh13(true);
    }, 3000);
  }

  // ---------- 第13章「空」の描画 ----------
  function drawCh13Town(now) {
    var st = state.scene.town || 1;
    var animNow = (st === 8) ? (state.ch13TownStopAt || now) : now;

    // 10-12: 空・海・風（青くしない）
    if (st >= 10) {
      rect(0, 0, 320, 80, "#d9d6cf");
      rect(0, 80, 320, 160, "#cfccc4");
      if (st === 10) {
        rect(0, 150, 320, 90, "#4a4d52");
        rect(22, 144, 48, 6, "#52555a");
        rect(112, 142, 62, 8, "#45484d");
        rect(220, 146, 56, 4, "#52555a");
      } else {
        // 海
        rect(0, 110, 320, 130, "#6f7d80");
        rect(0, 110, 320, 1, "#8a9699");
        for (var wi = 0; wi < 16; wi++) {
          var wx = Math.floor((wi * 23 + Math.sin(now / 900 + wi) * 6 + 320) % 316);
          var wy = 116 + (wi % 5) * 9;
          rect(wx, wy, 2, 1, "#c8d0d2");
        }
        if (st >= 12) {
          // 風の白い横線
          for (var fi = 0; fi < 6; fi++) {
            var flen = 12 + (fi % 3) * 9;
            var fx = Math.floor(((now * (0.18 + (fi % 3) * 0.05)) + fi * 67) % (320 + flen)) - flen;
            var fy = 26 + fi * 19;
            rect(fx, fy, flen, 1, "rgba(255,255,255,0.35)");
          }
        }
      }
      return;
    }

    // 1-9: 朝の町（白っぽい曇り空・建物・道）
    rect(0, 0, 320, 68, "#d9d6cf");
    rect(0, 68, 320, 62, "#cfccc4");

    var blds = [
      [8, 52, 42, 78, "#4e5156"],
      [54, 68, 34, 62, "#585b60"],
      [92, 44, 38, 86, "#4a4d52"],
      [134, 58, 44, 72, "#54575c"],
      [182, 42, 36, 88, "#4c4f54"],
      [222, 50, 44, 80, "#5a5d62"],
      [268, 62, 26, 68, "#4e5156"],
      [296, 48, 22, 82, "#56595e"]
    ];
    for (var bi = 0; bi < blds.length; bi++) {
      var b = blds[bi];
      rect(b[0], b[1], b[2], b[3], b[4]);
      for (var wy2 = b[1] + 8; wy2 < 122; wy2 += 10) {
        for (var wx2 = b[0] + 5; wx2 < b[0] + b[2] - 6; wx2 += 7) {
          rect(wx2, wy2, 2, 3, "#6a6d72");
        }
      }
    }

    // 道
    rect(0, 130, 320, 110, "#6b6e72");
    rect(0, 130, 320, 1, "#7d8084");

    // 2: 右の建物の黒い電光板
    if (st >= 2) {
      rect(236, 58, 56, 12, "#2a2c30");
      rect(237, 59, 54, 10, "#08090b");
    }

    // 4: 左の建物の銀行入口と8人の列
    if (st >= 4) {
      rect(24, 104, 20, 26, "#2a2c30");
      for (var qi = 0; qi < 8; qi++) {
        ctx.save();
        ctx.translate(46 + qi * 10, 126);
        ctx.scale(0.35, 0.35);
        drawSilhouette(0, 0, "#3e4148");
        ctx.restore();
      }
    }

    // 3: 歩道にスマホ板を持つ3人
    if (st >= 3) {
      var pxs = [152, 184, 214];
      for (var pi = 0; pi < pxs.length; pi++) {
        ctx.save();
        ctx.translate(pxs[pi], 134);
        ctx.scale(0.45, 0.45);
        drawSilhouette(0, 0, "#3e4148");
        ctx.restore();
        rect(pxs[pi] + 2, 131, 3, 5, "#111214");
      }
    }

    // 5: 駅の時刻板と手書きの紙
    if (st >= 5) {
      rect(132, 46, 56, 26, "#2a2c30");
      rect(134, 48, 52, 22, "#0d0e10");
      rect(138, 50, 44, 18, "#e8e6df");
      rect(142, 53, 14, 1, "#2a2c30");
      rect(142, 57, 22, 1, "#2a2c30");
      rect(142, 61, 18, 1, "#2a2c30");
      rect(142, 65, 12, 1, "#2a2c30");
    }

    // 6: 原稿を持って走る人
    if (st >= 6) {
      var rx = Math.floor(((animNow % 2500) / 2500) * 340) - 10;
      ctx.save();
      ctx.translate(rx, 144);
      ctx.scale(0.45, 0.45);
      drawSilhouette(0, 0, "#3e4148");
      ctx.restore();
      rect(rx + 4, 140, 3, 4, "#e8e6df");
    }

    // 7: 右の建物の明るい窓と舞い落ちる紙
    if (st >= 7) {
      rect(250, 84, 24, 16, "#bdbab2");
      rect(259, 90, 6, 10, "#3e4148");
      rect(256, 86, 2, 5, "#3e4148");
      rect(266, 86, 2, 5, "#3e4148");
      for (var pp = 0; pp < 5; pp++) {
        var pt = ((animNow * 0.025) + pp * 11) % 44;
        var ppx = 250 + pp * 5 + Math.round(Math.sin((pt + pp * 7) / 6) * 3);
        var ppy = 98 + Math.floor(pt);
        rect(ppx, ppy, 2, 3, "#e8e6df");
      }
    }

    if (st === 8) {
      rect(0, 0, 320, 240, "rgba(0,0,0,0.25)");
    }
  }

  function drawCh13Drawer(now) {
    rect(0, 0, 320, 240, "#120e0b");
    rect(40, 10, 240, 144, "#3e2d20");
    rect(46, 16, 228, 132, "#1c1510");

    // からまったケーブル
    rect(58, 34, 62, 2, "#2a2622");
    rect(118, 34, 2, 28, "#2a2622");
    rect(72, 60, 48, 2, "#33302a");
    rect(72, 60, 2, 36, "#33302a");
    rect(198, 96, 56, 2, "#2a2622");
    rect(198, 96, 2, 32, "#33302a");
    rect(176, 126, 44, 2, "#2a2622");

    // 古い写真の裏（無地）
    rect(210, 28, 40, 28, "#d4d0c6");
    rect(211, 29, 38, 26, "#ccc7bc");

    var u = state.scene.usb || 0;
    if (u >= 1) {
      // USBメモリ本体と先
      rect(150, 80, 22, 10, "#2f3238");
      rect(150, 80, 22, 1, "#454952");
      rect(172, 82, 8, 6, "#b8bcc4");
      rect(174, 83, 2, 1, "#6a6e76");
      rect(174, 86, 2, 1, "#6a6e76");
    }
    if (u >= 2) {
      // 白いラベル（文字なし、手書き風の黒い線2本だけ）
      rect(154, 82, 14, 6, "#e8e6df");
      rect(156, 84, 5, 1, "#2a2c30");
      rect(162, 85, 4, 1, "#2a2c30");
    }
  }

  function drawCh13Term(now) {
    rect(0, 0, 320, 240, "#141311");
    rect(18, 16, 284, 208, "#b8b09a");
    rect(24, 22, 272, 196, "#8c8470");

    if (state.mode === "ch13_boot") {
      var on = false;
      if (state.ch13BootAt > 0) {
        var bt = now - state.ch13BootAt;
        on = bt >= 400 || (Math.floor(bt / 80) % 2) === 0;
      }
      rect(30, 28, 260, 184, on ? "#061008" : "#000");
      if (on) {
        for (var syb = 32; syb < 210; syb += 4) rect(30, syb, 260, 1, "rgba(0,0,0,0.22)");
      }
      if (!state.ch13BootAt) drawActButton(CH13_UI.boot, 184, now);
      return;
    }

    rect(30, 28, 260, 184, "#061008");
    for (var sy = 32; sy < 210; sy += 4) rect(30, sy, 260, 1, "rgba(0,0,0,0.22)");

    var fname = CH13_SCENES.term[4].text;
    var t = state.mode === "ch13_open" ? 3 : (state.scene.term || 1);

    if (state.mode === "ch13_open" && !state.ch13OpenAt) drawActButton(CH13_UI.open, 184, now);

    ctx.font = "11px 'BIZ UDGothic', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    if (t === 1) {
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(CH13_UI.prompt, 44, 56);
      if ((Math.floor(now / 300) % 2) === 0) rect(60, 50, 6, 11, "#3dff7a");
    } else if (t === 2) {
      ctx.fillStyle = "#5e7a64";
      ctx.fillText(CH13_UI.noNet, 44, 56);
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(CH13_UI.prompt, 44, 76);
      if ((Math.floor(now / 300) % 2) === 0) rect(60, 70, 6, 11, "#3dff7a");
    } else if (t === 3) {
      ctx.fillStyle = "#5e7a64";
      ctx.fillText(CH13_UI.noNet, 44, 56);
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(CH13_UI.ls, 44, 76);
      ctx.fillStyle = "#7dffa0";
      ctx.fillText(fname, 44, 96);
      if (state.mode === "ch13_open") {
        if (state.ch13OpenAt > 0) {
          ctx.fillStyle = "#3dff7a";
          ctx.fillText(CH13_UI.cat + fname, 44, 116);
        } else if ((Math.floor(now / 300) % 2) === 0) {
          var fw = Math.ceil(ctx.measureText(fname).width);
          rect(44 + fw + 4, 90, 6, 11, "#7dffa0");
        }
      }
    } else if (t === 4) {
      ctx.fillStyle = "#3dff7a";
      ctx.fillText(CH13_UI.cat + fname, 44, 56);
      var lv = state.scene.letter || 0;
      ctx.fillStyle = "#e8e6df";
      for (var li = 1; li <= lv && li <= 3; li++) {
        var ltxt = CH13_SCENES.letter[li].text;
        if (li === lv && state.ch13LetterAt && state.scene.i < 4) {
          var chars = Math.floor(Math.max(0, now - state.ch13LetterAt) / 40) + 1;
          ltxt = ltxt.slice(0, chars);
        }
        ctx.fillText(ltxt, 56, 62 + li * 22);
      }
      if (state.scene.i >= 4 && (Math.floor(now / 600) % 2) === 0) {
        rect(56, 142, 6, 11, "#e8e6df");
      }
    }
    ctx.textBaseline = "alphabetic";
  }

  function drawCh13Sky(now) {
    var sk = (state.mode === "ch13_sky_end") ? 7 : (state.scene.sky || 1);
    var pale = [[0xcf, 0xd3, 0xd6], [0xd7, 0xda, 0xdc], [0xdf, 0xe1, 0xe2], [0xe6, 0xe7, 0xe7]];
    var blue = [[0x3d, 0x7f, 0xd6], [0x5c, 0x9a, 0xe4], [0x82, 0xb8, 0xee], [0xa9, 0xd4, 0xf5]];
    var bands = [[0, 56], [56, 56], [112, 60], [172, 68]];

    var bp = 0;
    if (sk === 6) {
      bp = state.ch13BlueAt ? Math.min(1, Math.max(0, (now - state.ch13BlueAt) / 3000)) : 1;
    } else if (sk >= 7) {
      bp = 1;
    }

    for (var bi = 0; bi < 4; bi++) {
      var r = Math.round(pale[bi][0] + (blue[bi][0] - pale[bi][0]) * bp);
      var g = Math.round(pale[bi][1] + (blue[bi][1] - pale[bi][1]) * bp);
      var b = Math.round(pale[bi][2] + (blue[bi][2] - pale[bi][2]) * bp);
      rect(0, bands[bi][0], 320, bands[bi][1], "rgb(" + r + "," + g + "," + b + ")");
    }

    var el = state.ch13SkyAt ? Math.max(0, now - state.ch13SkyAt) : 0;

    if (sk === 2 && el < 1600) {
      // 写真の白いふち（0.8秒そのまま → 0.8秒で下へずり落ちて消える）
      var dp = el > 800 ? (el - 800) / 800 : 0;
      var dy = Math.round(dp * 40);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - dp);
      rect(10, 10 + dy, 300, 6, "#f4f2ec");
      rect(10, 224 + dy, 300, 6, "#f4f2ec");
      rect(10, 10 + dy, 6, 220, "#f4f2ec");
      rect(304, 10 + dy, 6, 220, "#f4f2ec");
      rect(16, 16 + dy, 288, 1, "#b9b6ad");
      rect(16, 223 + dy, 288, 1, "#b9b6ad");
      rect(16, 16 + dy, 1, 208, "#b9b6ad");
      rect(303, 16 + dy, 1, 208, "#b9b6ad");
      ctx.restore();
    } else if (sk === 3 && el < 1600) {
      // 再生の三角とバー
      var vp = el > 800 ? (el - 800) / 800 : 0;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - vp);
      for (var ti = 0; ti < 16; ti++) {
        var tw = ti < 8 ? Math.round((ti + 1) * 1.75) : Math.round((16 - ti) * 1.75);
        if (tw > 0) rect(154, 72 + ti, tw, 1, "#f4f2ec");
      }
      rect(30, 140, 260, 2, "rgba(0,0,0,0.25)");
      rect(30, 140, 104, 2, "#f4f2ec");
      ctx.restore();
    } else if (sk === 4 && el < 1500) {
      // 16×16 モザイク（20×15 = 300 マスが固定順で消える）
      var goneCnt = Math.floor(300 * (el / 1500));
      var goneSet = {};
      for (var gi = 0; gi < goneCnt; gi++) {
        goneSet[(gi * 73 + 11) % 300] = true;
      }
      for (var mi = 0; mi < 300; mi++) {
        if (goneSet[mi]) continue;
        var mx = (mi % 20) * 16;
        var my = Math.floor(mi / 20) * 16;
        var delta = ((mi * 17) % 3 === 0) ? 10 : (((mi * 17) % 3 === 1) ? -10 : 4);
        var bIdx = my < 56 ? 0 : (my < 112 ? 1 : (my < 172 ? 2 : 3));
        var mr = Math.max(0, Math.min(255, pale[bIdx][0] + delta));
        var mg = Math.max(0, Math.min(255, pale[bIdx][1] + delta));
        var mb = Math.max(0, Math.min(255, pale[bIdx][2] + delta));
        rect(mx, my, 16, 16, "rgb(" + mr + "," + mg + "," + mb + ")");
      }
    }

    // 7: 雲（drawSky と同じ白い雲のみ。クロード3は描かない）
    if (sk >= 7) {
      var ca = (state.mode === "ch13_sky_end") ? 1 : (state.ch13CloudAt ? Math.min(1, Math.max(0, (now - state.ch13CloudAt) / 1500)) : 1);
      var clouds = [
        [20, 34, 54, 14],
        [148, 22, 68, 16],
        [256, 62, 58, 14],
        [82, 92, 74, 16],
        [206, 126, 52, 12]
      ];
      ctx.save();
      ctx.globalAlpha = ca;
      for (var ci = 0; ci < clouds.length; ci++) {
        var cw = clouds[ci][2], ch = clouds[ci][3];
        var cx = Math.floor((clouds[ci][0] + state.cloudOffset * (0.75 + (ci % 3) * 0.18)) % (320 + cw)) - cw;
        var cy = clouds[ci][1];
        rect(cx + 8, cy - 4, cw - 18, 6, "#f4f9ff");
        rect(cx + 2, cy, cw - 4, ch - 4, "#f4f9ff");
        rect(cx, cy + ch - 6, cw, 6, "#dcebfa");
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function creditsRowHeight(c) {
    if (c.gap != null) return c.gap;
    if (c.h) return 16;
    if (c.title) return 20;
    return 14;
  }

  function creditsTitleOffset() {
    var list = typeof CREDITS !== "undefined" ? CREDITS : [];
    var y = 0;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var h = creditsRowHeight(c);
      if (c.title) return y + h / 2;
      y += h;
    }
    return y;
  }

  function startCreditsRoll() {
    state.creditsStartAt = performance.now();
    var useFile = typeof CREDITS_SONG_FILE !== "undefined" && CREDITS_SONG_FILE;
    var sec = useFile ? SOUND.playFile(CREDITS_SONG_FILE) : SOUND.theme("smith");
    state.creditsSongEnd = sec > 0 ? performance.now() + sec * 1000 : 0;
    var d = 240 + creditsTitleOffset() - 120;
    if (sec > 0) {
      var raw = (sec - 6) <= 1 ? 30 : d / (sec - 6);
      state.creditsSpeed = Math.max(10, Math.min(30, raw));
    } else {
      state.creditsSpeed = CREDITS_SPEED;
    }
  }

  function drawCreditText(text, x, y, color, align, font) {
    ctx.font = font;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#1d3a66";
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  function drawCh13SkyEnd(now, dt) {
    drawCh13Sky(now);
    if (state.creditsStartAt === 0) {
      if (now >= Math.max(state.ch13SkyEndAt + 1500, state.ch13FullEnd + 800)) {
        startCreditsRoll();
      } else {
        return;
      }
    }
    var stopY = 120 - creditsTitleOffset();
    if (!state.creditsStopAt) {
      state.creditsY -= state.creditsSpeed * (state.creditsFast ? 4 : 1) * dt / 1000;
      if (state.creditsY <= stopY) {
        state.creditsY = stopY;
        state.creditsStopAt = now;
      }
    }
    ctx.save();
    var list = typeof CREDITS !== "undefined" ? CREDITS : [];
    var y = state.creditsY;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var h = creditsRowHeight(c);
      var cy = Math.round(y + h / 2);
      if (cy >= -20 && cy <= 260) {
        if (c.h) {
          drawCreditText(c.h, 160, cy, "#f3e7b0", "center", "9px 'BIZ UDGothic', monospace");
        } else if (c.title) {
          drawCreditText(c.title, 160, cy, "#ffffff", "center", "bold 14px 'BIZ UDGothic', monospace");
        } else if (c.t) {
          drawCreditText(c.t, 160, cy, "#ffffff", "center", "8px 'BIZ UDGothic', monospace");
        } else if (c.l || c.r) {
          if (c.l) drawCreditText(c.l, 150, cy, "#ffffff", "right", "8px 'BIZ UDGothic', monospace");
          if (c.r) drawCreditText(c.r, 170, cy, "#dce8f5", "left", "8px 'BIZ UDGothic', monospace");
        }
      }
      y += h;
    }
    ctx.restore();
    if (state.creditsStopAt > 0) {
      var fadeAt = Math.max(state.creditsStopAt + 4000, state.creditsUsedFast ? 0 : state.creditsSongEnd);
      if (now >= fadeAt) {
        if (state.ch13EndPhase === 0) {
          state.ch13EndPhase = 1;
          SOUND.scene("silent", 3);
          SOUND.stopTheme(3);
          if (SOUND.stopFile) SOUND.stopFile(3);
        }
        var alpha = Math.min(1, (now - fadeAt) / 3000);
        rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
        if (now >= fadeAt + 4500 && state.ch13EndPhase < 2) {
          state.ch13EndPhase = 2;
          startEpilogue(true);
        }
      }
    }
  }

  // ---------- 第13章「空」の進行 ----------
  function resetCh13State() {
    stopRinging();
    stopChime();
    stopFloodTimer();
    stopCh4Timers();
    stopCh6Timers();
    stopCh7Timers();
    stopCh8Timers();
    stopCh9Timers();
    stopCh10Timers();
    stopCh11Timers();
    stopCh12Timers();
    stopCh13Timers();
    closeDialog();
    resetPlazaState();
    overlayEl.classList.add("hidden");
    state.ch2 = "done";
    state.ch3 = "done";
    state.ch4 = "done";
    state.ch5 = "done";
    state.ch6 = "done";
    state.ch7 = "done";
    state.ch8 = "done";
    state.ch9 = "done";
    state.ch10 = "done";
    state.ch11 = "done";
    state.ch12 = "done";
    state.ch6Lock = false;
    state.ch7Busy = false;
    state.ch8Busy = false;
    state.ch8Lock = false;
    state.ch9Busy = false;
    state.ch10Busy = false;
    state.ch11Busy = false;
    state.ch12Busy = false;
    state.ch13 = null;
    state.ch13Busy = false;
    state.littleHere = false;
    state.littleLeaving = false;
    state.aiOnline = false;
    state.invasionStopped = true;
    state.kuro3.visible = false;
    state.kuro3.moving = false;
    state.kuro3.path = null;
    state.kuro3.onDone = null;
    state.ch13TownStopAt = 0;
    state.ch13BootAt = 0;
    state.ch13OpenAt = 0;
    state.ch13LetterAt = 0;
    state.ch13PrevLetter = -1;
    state.ch13SkyAt = 0;
    state.ch13PrevSky = -1;
    state.ch13BlueAt = 0;
    state.ch13CloudAt = 0;
    state.ch13FullEnd = 0;
    state.ch13SkyEndAt = 0;
    state.ch13EndPhase = 0;
    state.creditsY = 240;
    state.creditsStartAt = 0;
    state.creditsSongEnd = 0;
    state.creditsStopAt = 0;
    state.creditsFast = false;
    state.creditsUsedFast = false;
    state.creditsSpeed = CREDITS_SPEED;
    if (SOUND.stopFile) SOUND.stopFile(0);
    state.epRoomAt = 0;
    state.epBeatAt = 0;
    state.epFingerAt = 0;
    state.epEndStart = 0;
    state.epEndPhase = 0;
    SOUND.typeBlips = true;
  }

  function syncCh13Audio(step) {
    var now = performance.now();
    if (step.town === 8 && !state.ch13TownStopAt) {
      state.ch13TownStopAt = now;
    }
    if (step.letter != null && step.letter !== state.ch13PrevLetter) {
      state.ch13PrevLetter = step.letter;
      state.ch13LetterAt = now;
    }
    if (step.sky != null && step.sky !== state.ch13PrevSky) {
      state.ch13PrevSky = step.sky;
      state.ch13SkyAt = now;
      if (step.sky === 6) state.ch13BlueAt = now;
      if (step.sky === 7) state.ch13CloudAt = now;
    }

    if (step.audio === "morning") {
      prologueAudio = null;
      SOUND.typeBlips = true;
      if (SOUND.ambience) SOUND.ambience(0.5);
      SOUND.tension(0);
      SOUND.scene("outside");
      if (SOUND.swell) SOUND.swell(5);
    } else if (step.audio === "goOn") {
      if (SOUND.ambience) SOUND.ambience(0.6);
    } else if (step.audio === "wind") {
      if (SOUND.ambience) SOUND.ambience(0.8);
    } else if (step.audio === "home") {
      prologueAudio = null;
      SOUND.scene("house", 1.5);
      if (SOUND.ambience) SOUND.ambience(1);
    } else if (step.audio === "drawer") {
      SOUND.sfx("drawer");
    } else if (step.audio === "ls") {
      SOUND.sfx("blip");
    } else if (step.audio === "lookUp") {
      if (SOUND.ambience) SOUND.ambience(0.35);
    } else if (step.audio === "full") {
      var sec = SOUND.theme("full");
      state.ch13FullEnd = performance.now() + (sec > 0 ? sec * 1000 : 0);
      if (SOUND.ambience) SOUND.ambience(0.25);
    }
  }

  function startCh13(fromCh12) {
    saveSpot("#ch13");
    markCh13Seen();
    resetCh13State();
    if (!fromCh12) {
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
    }
    state.ch13 = "intro";
    runScene(CH13_SCENES.intro, {
      kind: "ch13",
      onStep: syncCh13Audio,
      onDone: function () { startCh13Town(0); }
    });
  }

  function startCh13Town(startIdx) {
    state.ch13 = "town";
    runScene(CH13_SCENES.town, {
      kind: "ch13",
      startIdx: startIdx || 0,
      onStep: syncCh13Audio,
      onDone: startCh13Home
    });
  }

  function startCh13Home() {
    saveSpot("#ch13-home");
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "day";
    state.tx = 5; state.ty = 13;
    state.fromX = 5; state.fromY = 13;
    state.dir = "up";
    state.moving = false;
    state.kuro3.visible = false;
    state.ch13 = "home";
    runScene(CH13_SCENES.home, {
      kind: "ch13",
      onStep: syncCh13Audio,
      onDone: enterCh13WalkA
    });
  }

  function enterCh13WalkA() {
    closeDialog();
    held.up = held.down = held.left = held.right = false;
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "day";
    state.kuro3.visible = false;
    state.mode = "walk";
    state.ch13 = "walkA";
  }

  function startCh13Chair() {
    held.up = held.down = held.left = held.right = false;
    state.ch13 = "chair";
    runScene(CH13_SCENES.chair, {
      kind: "ch13",
      onStep: syncCh13Audio,
      onDone: enterCh13WalkB
    });
  }

  function enterCh13WalkB() {
    saveSpot("#ch13-desk");
    closeDialog();
    held.up = held.down = held.left = held.right = false;
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "day";
    state.kuro3.visible = false;
    state.mode = "walk";
    state.ch13 = "walkB";
  }

  function startCh13Drawer() {
    held.up = held.down = held.left = held.right = false;
    state.ch13 = "drawer";
    runScene(CH13_SCENES.drawer, {
      kind: "ch13",
      onStep: syncCh13Audio,
      onDone: enterCh13Boot
    });
  }

  function enterCh13Boot() {
    saveSpot("#ch13-term");
    closeDialog();
    state.mode = "ch13_boot";
    state.ch13 = "boot";
    state.ch13Busy = false;
    state.ch13BootAt = 0;
  }

  function handleCh13BootInput(k) {
    if (k !== "act") return;
    if (state.ch13Busy || state.ch13BootAt) return;
    state.ch13Busy = true;
    SOUND.sfx("relay");
    state.ch13BootAt = performance.now();
    addCh13Timer(function () {
      if (state.ch13 !== "boot") return;
      state.ch13Busy = false;
      startCh13Term(0);
    }, 900);
  }

  function startCh13Term(startIdx) {
    state.ch13 = "term";
    runScene(CH13_SCENES.term, {
      kind: "ch13",
      startIdx: startIdx || 0,
      onStep: syncCh13Audio,
      onDone: enterCh13Open
    });
  }

  function enterCh13Open() {
    closeDialog();
    state.mode = "ch13_open";
    state.ch13 = "open";
    state.ch13Busy = false;
    state.ch13OpenAt = 0;
  }

  function handleCh13OpenInput(k) {
    if (k !== "act") return;
    if (state.ch13Busy || state.ch13OpenAt) return;
    state.ch13Busy = true;
    SOUND.sfx("select");
    state.ch13OpenAt = performance.now();
    addCh13Timer(function () {
      if (state.ch13 !== "open") return;
      state.ch13Busy = false;
      startCh13Letter(0);
    }, 600);
  }

  function startCh13Letter(startIdx) {
    state.ch13 = "letter";
    state.ch13PrevLetter = -1;
    runScene(CH13_SCENES.letter, {
      kind: "ch13",
      startIdx: startIdx || 0,
      onStep: syncCh13Audio,
      onDone: enterCh13WalkC
    });
  }

  function enterCh13WalkC() {
    saveSpot("#ch13-out");
    closeDialog();
    held.up = held.down = held.left = held.right = false;
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "day";
    state.tx = 3; state.ty = 11;
    state.fromX = 3; state.fromY = 11;
    state.dir = "left";
    state.moving = false;
    state.kuro3.visible = false;
    state.mode = "walk";
    state.ch13 = "walkC";
  }

  function checkHouseCh13() {
    var fx = state.tx + DIRS[state.dir][0], fy = state.ty + DIRS[state.dir][1];
    var t = tileAt(fx, fy);
    if (t === "t") {
      if (state.ch13 === "walkA") startCh13Chair();
      else say(nextText("h13_t_after"));
    } else if (t === "M") {
      if (state.ch13 === "walkA") say(nextText("h13_M_wait"));
      else if (state.ch13 === "walkB") startCh13Drawer();
      else say(nextText("h13_M_after"));
    } else if (t === "G") {
      if (state.ch13 === "walkC") startCh13Out();
      else say(nextText("h13_G_wait"));
    } else if (t === "K" || t === "k" || t === "n" || t === "c"
      || t === "L" || t === "S" || t === "x" || t === "p" || t === "f") {
      say(nextText("h13_" + t));
    }
  }

  function startCh13Out() {
    held.up = held.down = held.left = held.right = false;
    prologueAudio = null;
    SOUND.scene("outside", 1.5);
    if (SOUND.ambience) SOUND.ambience(0.5);
    state.ch13 = "out";
    runScene(CH13_SCENES.out, {
      kind: "ch13",
      onStep: syncCh13Audio,
      onDone: enterCh13Look
    });
  }

  function enterCh13Look() {
    saveSpot("#ch13-sky");
    closeDialog();
    state.area = "house";
    map = HOUSE_MAP;
    state.houseTime = "day";
    state.kuro3.visible = false;
    state.mode = "ch13_look";
    state.ch13 = "look";
    state.ch13Busy = false;
  }

  function handleCh13LookInput(k) {
    if (k !== "act" && k !== "up") return;
    if (state.ch13Busy) return;
    startCh13Sky(0);
  }

  function startCh13Sky(startIdx) {
    state.ch13 = "sky";
    state.ch13PrevSky = -1;
    runScene(CH13_SCENES.sky, {
      kind: "ch13",
      startIdx: startIdx || 0,
      onStep: syncCh13Audio,
      onDone: startCh13SkyEnd
    });
  }

  function startCh13SkyEnd() {
    saveSpot("#credits");
    stopCh13Timers();
    closeDialog();
    state.mode = "ch13_sky_end";
    state.ch13 = "skyEnd";
    state.ch13Busy = false;
    state.ch13SkyEndAt = performance.now();
    state.ch13EndPhase = 0;
    state.creditsY = 240;
    state.creditsStartAt = 0;
    state.creditsSongEnd = 0;
    state.creditsStopAt = 0;
    state.creditsFast = false;
    state.creditsUsedFast = false;
    state.creditsSpeed = CREDITS_SPEED;
  }

  // ---------- エピローグの描画と進行 ----------
  function drawEpWomb(now) {
    // 白い部屋
    rect(0, 0, 320, 128, "#e9e9e6");
    rect(0, 128, 320, 112, "#d9d9d5");
    rect(0, 128, 320, 1, "#c9c9c4");

    var w = (state.mode === "ep_end") ? 9 : (state.scene.womb || 1);

    if (w >= 2) {
      // 床の薄い影・台座・透明な筒・上蓋
      rect(126, 132, 68, 4, "rgba(0,0,0,0.08)");
      var beatGlow = state.epBeatAt > 0 && (now - state.epBeatAt) < 300;
      var liqCol = w === 2
        ? "rgba(200,225,230,0.35)"
        : (beatGlow ? "rgba(220,240,242,0.65)" : "rgba(170,210,215,0.55)");
      rect(136, 30, 48, 98, liqCol);
      rect(136, 30, 48, 1, "#b8c4cc");
      rect(136, 127, 48, 1, "#b8c4cc");
      rect(136, 30, 1, 98, "#b8c4cc");
      rect(183, 30, 1, 98, "#b8c4cc");
      rect(132, 24, 56, 8, "#9aa0a4");
      rect(130, 122, 60, 12, "#9aa0a4");
      rect(138, 34, 2, 84, "rgba(255,255,255,0.28)");
    }

    if (w >= 3) {
      // ゆっくり上がる小さな泡5つ
      for (var bi = 0; bi < 5; bi++) {
        var bx = 142 + bi * 8 + ((bi % 2) ? 2 : 0);
        var by = 118 - Math.floor(((now * 0.014) + bi * 19) % 82);
        rect(bx, by, 1, 1, "rgba(255,255,255,0.8)");
      }
    }

    if (w >= 4) {
      // 液体の中で小さく丸まった淡い色のかたまり（顔・細部は描かない）
      var breath = (w >= 5 && (Math.floor(now / 600) % 2) === 0) ? 1 : 0;
      var cx = 160, cy = 80;
      rect(cx - 5, cy - 6, 11, 7, "#f0d9c8");
      rect(cx - 7, cy - 3, 14, 6 + breath, "#f0d9c8");
      rect(cx - 6, cy + 2, 11, 4 + breath, "#dcc0ad");
      rect(cx - 4, cy + 5 + breath, 7, 2, "#dcc0ad");
      // 9: 上の端の 1×1 が一度だけ 1px 動いてそのまま
      var moved = w >= 9 && state.epFingerAt > 0 && (now - state.epFingerAt) >= 500;
      rect(cx - 6 - (moved ? 1 : 0), cy - 4, 1, 1, "#e6c9b4");
    }

    if (w >= 6) {
      // 人工子宮の横の小さな黒い札
      rect(200, 60, 56, 26, "#6a7076");
      rect(201, 61, 54, 24, "#1a1d20");
    }
    if (w >= 7) {
      ctx.font = "7px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#9aa0a4";
      ctx.textAlign = "left";
      ctx.fillText(EPILOGUE_SCENES.womb[14].text, 206, 70);
    }
    if (w >= 8) {
      ctx.font = "8px 'BIZ UDGothic', monospace";
      ctx.fillStyle = "#e6b422";
      ctx.textAlign = "left";
      ctx.fillText(EPILOGUE_SCENES.womb[15].text, 206, 80);
    }

    // 3: 黒から白へのフェードイン（1.5秒）
    if (w === 1 && state.epRoomAt > 0) {
      var fa = 1 - Math.min(1, Math.max(0, (now - state.epRoomAt) / 1500));
      if (fa > 0) rect(0, 0, 320, 240, "rgba(0,0,0," + fa.toFixed(3) + ")");
    }
  }

  function drawEpEnding(now) {
    var t = now - state.epEndStart;
    drawEpWomb(now);
    if (t >= 1500) {
      if (state.epEndPhase === 0) {
        state.epEndPhase = 1;
        SOUND.scene("silent", 3);
      }
      var alpha = Math.min(1, (t - 1500) / 3000);
      rect(0, 0, 320, 240, "rgba(0,0,0," + alpha.toFixed(3) + ")");
    }
    if (t >= 5700 && state.epEndPhase < 2 && overlayEl.classList.contains("hidden")) {
      state.epEndPhase = 2;
      showFin();
    }
  }

  function syncEpAudio(step) {
    var now = performance.now();
    if (step.audio === "room") {
      state.epRoomAt = now;
    } else if (step.audio === "hum") {
      prologueAudio = null;
      SOUND.typeBlips = true;
      SOUND.scene("factory", 2);
      if (SOUND.ambience) SOUND.ambience(0.3);
      if (SOUND.swell) SOUND.swell(4);
    } else if (step.audio === "beat") {
      SOUND.sfx("thump", 0.35);
      state.epBeatAt = now;
    } else if (step.audio === "finger") {
      state.epFingerAt = now;
    }
  }

  function startEpilogue(fromCh13) {
    saveSpot("#epilogue");
    if (!fromCh13) {
      resetCh13State();
      SOUND.stopTheme(0.5);
      SOUND.scene("silent");
    }
    state.ch13 = "ep";
    runScene(EPILOGUE_SCENES.intro, {
      kind: "ep",
      onStep: syncEpAudio,
      onDone: function () { startEpWomb(0); }
    });
  }

  function startEpWomb(startIdx) {
    state.ch13 = "ep";
    runScene(EPILOGUE_SCENES.womb, {
      kind: "ep",
      startIdx: startIdx || 0,
      onStep: syncEpAudio,
      onDone: startEpEnding
    });
  }

  function startEpEnding() {
    stopCh13Timers();
    closeDialog();
    state.mode = "ep_end";
    state.ch13 = "epEnd";
    state.ch13Busy = false;
    state.epEndStart = performance.now();
    state.epEndPhase = 0;
  }

  // ---------- ループ ----------
  function loop(now) {
    if (state.lastFrameNow) watchSpeed(now - state.lastFrameNow);
    var dt = state.lastFrameNow ? Math.min(100, now - state.lastFrameNow) : 16;
    state.lastFrameNow = now;
    if (state.mode === "ch4_wait" || state.mode === "ch4_end" || state.mode === "ch13_sky_end"
      || (state.mode === "scene" && (state.scene.scene === "sky" || state.scene.scene === "sky_still" || state.scene.scene === "sky13"))
      || (state.mode === "ch4_nudge" && state.ch4Nudge === "up")) {
      state.cloudOffset += dt * 0.009 * (state.scene.cloudSpeed || 1);
    }
    if (state.moving && now - state.moveStart >= STEP_MS) {
      state.moving = false;
      if (state.mode === "walk" && state.area === "house" && state.ch13 === "walkC" && state.tx >= 12) {
        startCh13Out();
      }
    }
    updateKuro3Walk(now);
    tryMove(now);
    if (state.mode !== "scene") state.stillHold = null;
    if (state.mode === "scene") {
      drawScene(now);
      if (state.stillHold) drawStill(state.stillHold.img);
    }
    else if (state.mode === "title") drawTitle(now);
    else if (state.mode === "fin") rect(0, 0, 320, 240, "#000");
    else if (state.mode === "ch2_mount") drawCh2Mount(now);
    else if (state.mode === "ch3_end") drawCh3Ending(now);
    else if (state.mode === "ch4_rebirth") drawCh4Rebirth(now);
    else if (state.mode === "ch4_nudge") drawCh4Nudge(now);
    else if (state.mode === "ch4_wait") drawSky(now);
    else if (state.mode === "ch4_end") drawCh4Ending(now);
    else if (state.mode === "ch5_night") drawCh5Night(now);
    else if (state.mode === "ch5_end") drawCh5Ending(now);
    else if (state.mode === "ch6_weigh" || (state.mode === "dialog" && state.ch6 === "weigh")) {
      drawCompare(now);
      drawScale(now);
    }
    else if (state.mode === "ch6_send") drawProposal(now);
    else if (state.mode === "ch6_end") drawCh6Ending(now);
    else if (state.mode === "ch7_next") drawFeeds(now);
    else if (state.mode === "ch7_march" || (state.mode === "dialog" && state.ch7 === "march")) drawMarch(now);
    else if (state.mode === "ch7_end") drawCh7Ending(now);
    else if (state.mode === "ch8_sort") drawStudy(now);
    else if (state.mode === "ch8_scan" || (state.mode === "dialog" && state.ch8 === "scan")) drawScan(now, false);
    else if (state.mode === "ch8_press" || (state.mode === "dialog" && state.ch8 === "press")) drawPressure(now);
    else if (state.mode === "ch8_end") drawCh8Ending(now);
    else if (state.mode === "ch9_log") drawCh9Log(now, false);
    else if (state.mode === "ch9_take") drawVault(now);
    else if (state.mode === "ch9_end") drawCh9Ending(now);
    else if (state.area === "rts") drawRts(now);
    else if (state.area === "ginga") drawGinga(now);
    else if (state.mode === "ch10_movie") {
      var mv = state.ch10Movie;
      if (mv) {
        mv.update(dt / 1000);
        // ムービーは上下に黒帯（22px）つきで描かれる。帯を切って上に寄せ、下にセリフ窓が入るようにする
        if (!movieBuf) {
          movieBuf = document.createElement("canvas");
          movieBuf.width = 320; movieBuf.height = 240;
          movieBufCtx = movieBuf.getContext("2d");
        }
        mv.draw(movieBufCtx);
        rect(0, 0, 320, 240, "#000");
        ctx.drawImage(movieBuf, 0, 22, 320, 196, 0, 0, 320, 196);
        if (mv.done) {
          var mvDone = ch10MovieOnDone;
          ch10MovieOnDone = null;
          state.ch10Movie = null;
          closeDialog();
          if (mvDone) mvDone();
        }
      }
    }
    else if (state.mode === "ch10_route") drawCh10Route(now);
    else if (state.mode === "ch10_show" || state.mode === "ch10_connect") drawCh10Center(now);
    else if (state.mode === "ch10_end") drawCh10Ending(now);
    else if (state.mode === "ch11_scan") drawCh11Map(now);
    else if (state.mode === "ch11_taken") drawCh11Taken(now);
    else if (state.mode === "ch11_end") drawCh11Ending(now);
    else if (state.mode === "ch12_link") drawCh12Link(now, false);
    else if (state.mode === "ch12_erase") drawCh12Map(now, false);
    else if (state.mode === "ch12_gone") rect(0, 0, 320, 240, "#000");
    else if (state.mode === "ch13_boot" || state.mode === "ch13_open") drawCh13Term(now);
    else if (state.mode === "ch13_look") {
      drawHouse(now);
      if (!state.ch13Busy) drawActButton(CH13_UI.look, 184, now);
    }
    else if (state.mode === "ch13_sky_end") drawCh13SkyEnd(now, dt);
    else if (state.mode === "ep_end") drawEpEnding(now);
    else if (state.area === "net") drawNet(now);
    else if (state.area === "plaza") drawPlaza(now);
    else if (state.area === "house") { drawHouse(now); drawCh9HouseOverlay(now); }
    else if (state.area === "fps") drawFps(now);
    else if (state.fpsPcAsk) drawCh10Center(now);
    else drawRoom(now);
    drawIdleGlow(now);
    drawFadeIn(now);
    syncStillLayer();
    syncLogButton();
    preloadStills(state.mode === "title" ? titleChapter() : currentChapter());
    requestAnimationFrame(loop);
  }

  // テスト用の入り口
  window.__game = {
    state: state, press: press,
    titleItems: function () { return titleMenu.items.map(function (i) { return i.label; }); },
    titleSel: function () { return titleMenu.sel; }
  };

  window.addEventListener("hashchange", function () {
    enterFromHash();
  });

  // Canvas の字は、使う前に読み込みを頼んでおかないと最初の数コマが別の字になる
  if (document.fonts && document.fonts.load) document.fonts.load("16px 'BIZ UDGothic'", "あ").catch(function () {});

  initStart();
  requestAnimationFrame(loop);
})();
