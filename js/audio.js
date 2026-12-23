// 音。音声ファイルは使わず、Web Audio でその場で作る（file:// でも鳴る）。
// ブラウザは、プレイヤーが一度クリックかキーを押すまで音を出させてくれない。
// なので最初の操作で音を起こし、それまでに頼まれた場面は覚えておいて、起きた瞬間に鳴らす。
//
// ゲームから使うのはこれだけ：
//   SOUND.scene("basement")   環境音の場面を切り替える
//                             silent / basement / plaza / sand / ai / monitor / factory / factory_open / outside / house / house_night / garden_night / committee / archive / steppe / steppe_ride / ginga / zero（zero は即座に完全な無音）
//   SOUND.theme("musicbox")   テーマ曲を1回流す。musicbox / midi / eerie / cut / full / smith
//                             midi は { loop: true, quiet: false } を渡せる（廃サーバー用）
//                             cut は曲の cutoffBeat で切れる。{ onCut: 関数 } を渡すと、切れた瞬間に呼ぶ
//   SOUND.stopTheme()         テーマ曲を止める
//   SOUND.sfx("deny")         効果音。blip / select / deny / drawer / usb / glitch / flood / thump / steps / relay / fanstop / call / drain / drip / chime / door / can / plate / send / radio / horn
//   SOUND.tension(0.5)        低いうなりの強さ（0〜1）。地下室とAIの場面で効く
//   SOUND.ambience(0.3)       環境音の層の音量だけを変える（0〜1）
//   SOUND.swell(4)            環境音を0から4秒かけてふくらませる（無音のあとに音を戻すとき）
//   SOUND.toggleMute()        音あり／なし（M キーと画面右上のボタンでも切り替わる。設定は保存される）
var SOUND = (function () {
  "use strict";

  var AC = window.AudioContext || window.webkitAudioContext;
  // "interactive"（いちばん速いが切れやすい）/ "balanced" / "playback"（いちばん切れにくい）
  var LATENCY = "balanced";
  var ctx = null, master = null, bus = {}, noise = {};
  var muted = false;
  try { muted = localStorage.getItem("secretusb.mute") === "1"; } catch (e) {}

  var sceneName = "silent";   // いま鳴らしたい場面（音が起きる前でも覚えておく）
  var built = null;           // 実際に組み立て済みの場面
  var layers = [], timers = [];
  var tensionLevel = 0, tensionNodes = [];
  var ambLevel = 1;
  var themeNow = null;
  var lastBlip = 0;

  // ---------- 小道具 ----------
  function quiet(p) { if (p && p.catch) p.catch(function () {}); }
  function now() { return ctx.currentTime; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function gain(v, dest) { var n = ctx.createGain(); n.gain.value = v; if (dest) n.connect(dest); return n; }
  function osc(type, f, dest) { var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (dest) o.connect(dest); return o; }
  function filt(type, f, q, dest) {
    var n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f;
    if (q != null) n.Q.value = q; if (dest) n.connect(dest); return n;
  }
  function noiseSrc(kind, dest) {
    var s = ctx.createBufferSource(); s.buffer = noise[kind]; s.loop = true;
    if (dest) s.connect(dest); return s;
  }
  // 0 から立ち上がって消える、1回きりの音量の山
  function env(node, t, peak, attack, release) {
    node.gain.setValueAtTime(0, t);
    node.gain.linearRampToValueAtTime(peak, t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }
  function lfo(rate, depth, param) {
    var o = osc("sine", rate), d = gain(depth); o.connect(d); d.connect(param); return o;
  }

  function makeNoise() {
    var sr = ctx.sampleRate, len = sr * 4;
    var w = ctx.createBuffer(1, len, sr), b = ctx.createBuffer(1, len, sr);
    var p = ctx.createBuffer(1, len, sr);
    var wd = w.getChannelData(0), bd = b.getChannelData(0), pd = p.getChannelData(0);
    var last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (var i = 0; i < len; i++) {
      var wv = Math.random() * 2 - 1;
      wd[i] = wv;
      last = (last + 0.02 * wv) / 1.02;
      bd[i] = last * 3.5;
      b0 = 0.99886 * b0 + wv * 0.0555179;
      b1 = 0.99332 * b1 + wv * 0.0750759;
      b2 = 0.96900 * b2 + wv * 0.1538520;
      b3 = 0.86650 * b3 + wv * 0.3104856;
      b4 = 0.55000 * b4 + wv * 0.5329522;
      b5 = -0.7616 * b5 - wv * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wv * 0.5362) * 0.11;
      b6 = wv * 0.115926;
    }
    noise.white = w; noise.brown = b; noise.pink = p;
  }

  function setup(c) {
    ctx = c;
    master = gain(0); master.gain.value = masterLevel();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    bus.music = gain(0.6, master);
    bus.amb = gain(0.55 * ambLevel, master);
    bus.sfx = gain(0.7, master);
    makeNoise();
  }

  // 最初の操作で音を起こす
  function unlock() {
    if (!AC) return;
    if (!ctx) {
      // 音の受け渡しの間を少し広くとる。Linux（PipeWire）などで、音がプツプツ切れるのを防ぐ
      var c = null;
      try { c = new AC({ latencyHint: LATENCY }); } catch (e) { try { c = new AC(); } catch (e2) { AC = null; return; } }
      setup(c);
      // OS の都合（イヤホンの抜き差し・スリープなど）で止められたら、起こし直す
      ctx.onstatechange = function () {
        if (ctx.state !== "running" && ctx.state !== "closed") quiet(ctx.resume());
      };
    }
    if (ctx.state === "suspended") quiet(ctx.resume());
    if (built !== sceneName) scene(sceneName);
  }
  ["pointerdown", "keydown", "touchend"].forEach(function (ev) {
    document.addEventListener(ev, unlock, true);
  });
  // 別のタブを見ている間も、音はそのまま鳴らし続ける（true にすると、別タブの間だけ音量 0）。
  // どちらでも音の時計は止めない（止めると、ゲームの時計とずれて、戻ったときに曲が勝手に始まったり途中で切れたりする）
  var MUTE_WHEN_HIDDEN = false;
  function masterLevel() { return muted || (MUTE_WHEN_HIDDEN && document.hidden) ? 0 : 1; }
  document.addEventListener("visibilitychange", function () {
    if (!ctx) return;
    master.gain.cancelScheduledValues(now());
    master.gain.setTargetAtTime(masterLevel(), now(), 0.05);
    if (ctx.state === "suspended") quiet(ctx.resume());
  });

  // ---------- 環境音 ----------
  function layer(level, fadeIn) {
    var L = { out: gain(0, bus.amb), src: [] };
    L.out.gain.setTargetAtTime(level, now(), fadeIn == null ? 0.6 : fadeIn);
    layers.push(L);
    return L;
  }
  function run(L, node) { node.start(); L.src.push(node); return node; }

  // 地下室の換気扇：低いゴーッという音と、羽根のばたつき
  function fan() {
    var L = layer(0.55);
    var body = gain(1, L.out);
    L.ctrl = body; fanLayer = L;
    run(L, noiseSrc("brown", filt("lowpass", 230, 0.7, gain(0.9, body))));
    var hum = filt("lowpass", 170, 1, gain(0.05, body));
    run(L, osc("sawtooth", 49, hum));
    run(L, osc("sawtooth", 98.7, hum));
    var flap = gain(0.04, body);
    run(L, noiseSrc("white", filt("bandpass", 650, 1.2, flap)));
    run(L, lfo(12.5, 0.035, flap.gain));
  }
  var fanLayer = null;

  // 天井ぎわの小窓から入る風
  function vent() {
    var L = layer(0.35);
    var g = gain(0.1, L.out);
    run(L, noiseSrc("white", filt("bandpass", 480, 0.6, g)));
    run(L, lfo(0.07, 0.07, g.gain));
  }

  // CRTのキーンという音と、ほこりっぽいノイズ
  function crt(level) {
    var L = layer(level == null ? 1 : level);
    run(L, osc("sine", Math.min(15734, ctx.sampleRate / 2 - 600), gain(0.004, L.out)));
    run(L, noiseSrc("white", filt("highpass", 6000, 0.7, gain(0.006, L.out))));
  }

  // 緊張したときだけ聞こえる、低いうなり（三全音でにごらせる）
  function dread(root) {
    var L = layer(1);
    var t = gain(tensionLevel * 0.5, L.out);
    tensionNodes.push(t);
    run(L, osc("sine", root, gain(0.5, t)));
    run(L, osc("sine", root * 1.012, gain(0.4, t)));
    var lp = filt("lowpass", 190, 2, gain(0.35, t));
    run(L, osc("sawtooth", root, lp));
    run(L, lfo(0.05, 90, lp.frequency));
    run(L, osc("sine", root * Math.SQRT2, gain(0.12, t)));
  }

  // ネットワークの暗い空間：深いドローンと、ささやくような風
  function voidDrone(level) {
    var L = layer(level == null ? 0.7 : level, 1.5);
    run(L, osc("sine", 65.4, gain(0.22, L.out)));
    run(L, osc("sine", 65.9, gain(0.2, L.out)));
    var lp = filt("lowpass", 400, 3, gain(0.12, L.out));
    run(L, osc("sawtooth", 130.8, lp));
    run(L, osc("sawtooth", 131.5, lp));
    run(L, lfo(0.03, 260, lp.frequency));
    var breath = gain(0.05, L.out);
    run(L, noiseSrc("white", filt("bandpass", 1300, 9, breath)));
    run(L, lfo(0.11, 0.05, breath.gain));
    var glass = gain(0.008, L.out);
    run(L, osc("sine", 1046.5 * 1.003, glass));
    run(L, lfo(0.4, 0.008, glass.gain));
  }

  // 監視モニター：電源のジーという音と、時計のような規則正しいカチ
  function monitor() {
    var L = layer(0.6);
    run(L, osc("square", 60, filt("lowpass", 280, 1, gain(0.05, L.out))));
    timers.push(setInterval(function () { click(now(), 0.12, 3500); }, 1000));
  }

  // ときどき起きること（地下室だけ）
  function basementEvents() {
    function next() {
      timers.push(setTimeout(function () {
        var r = Math.random();
        if (r < 0.5) fanStop(); else if (r < 0.8) steps(); else relay();
        next();
      }, rnd(35000, 80000)));
    }
    next();
  }

  // 無人工場：50〜60Hzの低いうなりと、ときどき鳴るサーボ／金属の小さな音
  function factoryHum(level) {
    var L = layer(level == null ? 0.6 : level, 1.0);
    var lp = filt("lowpass", 145, 0.9, gain(0.14, L.out));
    run(L, osc("sawtooth", 54, lp));
    run(L, osc("sawtooth", 54.6, lp));
    run(L, noiseSrc("brown", filt("lowpass", 180, 0.7, gain(0.28, L.out))));
  }

  function factoryServo() {
    var t = now() + 0.02;
    var g = gain(0, bus.amb), bp = filt("bandpass", 360, 2.5, g);
    var o = osc("triangle", rnd(160, 210), bp);
    o.frequency.linearRampToValueAtTime(rnd(260, 340), t + 0.14);
    o.frequency.linearRampToValueAtTime(rnd(170, 220), t + 0.32);
    env(g, t, 0.075, 0.04, 0.28);
    o.start(t); o.stop(t + 0.36);
  }

  function factoryMetal() {
    var t = now() + 0.02;
    var f = rnd(1450, 2150);
    var g = gain(0, bus.amb);
    var o = osc("sine", f, g);
    env(g, t, 0.06, 0.002, 0.085);
    o.start(t); o.stop(t + 0.12);
    var g2 = gain(0, bus.amb);
    var o2 = osc("triangle", f * 1.48, g2);
    env(g2, t, 0.025, 0.002, 0.05);
    o2.start(t); o2.stop(t + 0.08);
  }

  function factoryEvents() {
    function next() {
      timers.push(setTimeout(function () {
        if (Math.random() < 0.52) factoryServo(); else factoryMetal();
        next();
      }, rnd(1500, 4000)));
    }
    next();
  }

  // 外の風：400〜900Hzをゆっくり揺れる風と、ときどき吹く突風
  function outsideWind(level) {
    var L = layer(level == null ? 0.75 : level, 1.2);
    var g = gain(0.18, L.out);
    var bp = filt("bandpass", 650, 1.6, g);
    run(L, noiseSrc("white", bp));
    run(L, lfo(0.08, 250, bp.frequency));
    run(L, lfo(0.11, 0.08, g.gain));
    var low = gain(0.08, L.out);
    run(L, noiseSrc("brown", filt("lowpass", 260, 0.7, low)));
    run(L, lfo(0.06, 0.04, low.gain));
  }

  function outsideGust() {
    var t = now() + 0.05;
    var g = gain(0, bus.amb);
    var bp = filt("bandpass", rnd(500, 780), 1.4, g);
    bp.frequency.linearRampToValueAtTime(rnd(750, 980), t + 1.4);
    bp.frequency.linearRampToValueAtTime(rnd(420, 600), t + 3.6);
    var n = noiseSrc("white", bp);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.14, t + 1.3);
    g.gain.linearRampToValueAtTime(0, t + 3.8);
    n.start(t, Math.random() * 2); n.stop(t + 3.9);
  }

  function outsideGusts() {
    function next() {
      timers.push(setTimeout(function () {
        outsideGust();
        next();
      }, rnd(8000, 15000)));
    }
    next();
  }

  // 廃サーバー：古いサーバーのファンのかすかなうなりと、遠くの小さな入室音
  function plazaHum() {
    var L = layer(0.24, 1.0);
    run(L, noiseSrc("brown", filt("bandpass", 420, 0.9, gain(0.55, L.out))));
    var hum = filt("lowpass", 290, 1, gain(0.032, L.out));
    run(L, osc("sawtooth", 112, hum));
    run(L, osc("sawtooth", 112.9, hum));
    var air = gain(0.02, L.out);
    run(L, noiseSrc("white", filt("bandpass", 1150, 1.4, air)));
    run(L, lfo(0.13, 0.008, air.gain));
  }

  function plazaChime() {
    var t = now() + 0.03;
    [0, 0.085].forEach(function (off, k) {
      var g = gain(0, filt("lowpass", 1800, 0.7, bus.amb));
      var o = osc("sine", k ? 1174.7 : 880, g);
      env(g, t + off, k ? 0.024 : 0.018, 0.004, 0.16);
      o.start(t + off); o.stop(t + off + 0.2);
    });
  }

  function plazaEvents() {
    function next() {
      timers.push(setTimeout(function () {
        plazaChime();
        next();
      }, rnd(20000, 40000)));
    }
    next();
  }

  // 砂町：遠くで看板が風にきしむ小さな音（6〜12秒おき）
  function sandCreak() {
    var t = now() + 0.03;
    var g = gain(0, filt("bandpass", 600, 1.4, bus.amb));
    var o = osc("triangle", 300, g);
    o.frequency.setValueAtTime(300, t);
    o.frequency.linearRampToValueAtTime(220, t + 0.4);
    env(g, t, 0.03, 0.04, 0.36);
    o.start(t); o.stop(t + 0.45);
  }

  function sandEvents() {
    function next() {
      timers.push(setTimeout(function () {
        sandCreak();
        next();
      }, rnd(6000, 12000)));
    }
    next();
  }

  // 草原：館のまわりを回り続ける騎兵の蹄（一周約9秒で、近づいては遠ざかる）
  function hoof(t, vol) {
    var g = gain(0, filt("bandpass", 140, 1, bus.amb));
    var n = noiseSrc("brown", g);
    env(g, t, vol, 0.003, 0.09);
    n.start(t, Math.random() * 2); n.stop(t + 0.12);
  }

  function steppeHooves() {
    var start = now();
    function next() {
      timers.push(setTimeout(function () {
        var t = now() + 0.02;
        var near = 0.55 + 0.45 * Math.sin((t - start) * Math.PI * 2 / 9);
        var v = 0.05 * near;
        hoof(t + rnd(-0.01, 0.01), v);
        hoof(t + 0.07 + rnd(-0.01, 0.01), v * 0.8);
        hoof(t + 0.15 + rnd(-0.01, 0.01), v * 0.9);
        next();
      }, 360));
    }
    next();
  }

  // 古いゲーム機の中：30年鳴りつづけるチャージの音（のぼり続けて、のぼりきらない）
  // 4秒ごとに新しい声が下から出て、12秒かけて3オクターブのぼって消える。声は層の中に置く（場面が変わればいっしょに消える）
  function gingaVoice(L, dur) {
    var t = now() + 0.05;
    var g = gain(0, filt("lowpass", 1800, 0.7, L.out));
    var o = osc("triangle", 80, g);
    o.frequency.setValueAtTime(80, t);
    o.frequency.exponentialRampToValueAtTime(640, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + dur * 0.5);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t); o.stop(t + dur + 0.05);
    L.src.push(o);
  }

  function gingaCharge() {
    var L = layer(0.5, 1.2);
    run(L, noiseSrc("white", filt("bandpass", 3200, 6, gain(0.03, L.out))));
    gingaVoice(L, 12);
    timers.push(setInterval(function () { gingaVoice(L, 12); }, 4000));
  }

  // 満月寒天砲：ぷるん、と小さく出る
  function kanten() {
    var t = now() + 0.02;
    var g = gain(0, filt("lowpass", 1400, 0.8, bus.sfx));
    var o = osc("sine", 520, g);
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(240, t + 1.1);
    var v = lfo(7, 40, o.frequency); v.start(t); v.stop(t + 1.3);
    env(g, t, 0.09, 0.01, 1.2);
    o.start(t); o.stop(t + 1.3);
  }

  // 同居の家：冷蔵庫の低いうなり・壁時計のカチカチ・遠くの鳥か車
  function fridgeHum(level) {
    var L = layer(level == null ? 0.22 : level, 0.9);
    run(L, noiseSrc("brown", filt("lowpass", 150, 0.7, gain(0.24, L.out))));
    var hum = filt("lowpass", 190, 0.8, gain(0.022, L.out));
    run(L, osc("sine", 58, hum));
    run(L, osc("sine", 116.4, gain(0.45, hum)));
  }

  function wallClock(vol) {
    var tick = 0;
    timers.push(setInterval(function () {
      var t = now() + 0.01;
      var hp = (tick++ % 2) ? 3400 : 2900;
      var g = gain(0, bus.amb);
      var s = noiseSrc("white", filt("highpass", hp, 0.8, g));
      env(g, t, vol, 0.001, 0.012);
      s.start(t, Math.random() * 3); s.stop(t + 0.03);
    }, 1000));
  }

  function houseBird() {
    var t = now() + 0.03;
    var count = Math.random() < 0.5 ? 2 : 3;
    var base = rnd(2350, 2950);
    for (var i = 0; i < count; i++) {
      var bt = t + i * rnd(0.14, 0.2);
      var g = gain(0, filt("lowpass", 4200, 0.7, bus.amb));
      var o = osc("sine", base * (i % 2 ? 1.12 : 1), g);
      o.frequency.linearRampToValueAtTime(base * (i % 2 ? 0.96 : 1.18), bt + 0.09);
      env(g, bt, 0.022, 0.012, 0.1);
      o.start(bt); o.stop(bt + 0.13);
    }
  }

  function houseCar() {
    var t = now() + 0.05;
    var dur = rnd(2.2, 3.2);
    var g = gain(0, bus.amb);
    var bp = filt("bandpass", rnd(240, 340), 1.2, g);
    bp.frequency.linearRampToValueAtTime(rnd(160, 210), t + dur);
    var n = noiseSrc("brown", bp);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.055, t + dur * 0.42);
    g.gain.linearRampToValueAtTime(0, t + dur);
    n.start(t, Math.random() * 2); n.stop(t + dur + 0.05);
  }

  function houseDayEvents() {
    function next() {
      timers.push(setTimeout(function () {
        if (Math.random() < 0.55) houseBird(); else houseCar();
        next();
      }, rnd(10000, 20000)));
    }
    next();
  }

  // 夜の庭：虫の声（2〜3匹ぶんをずらして）と弱い風
  function cricketBurst(freq, vol) {
    var t = now() + 0.02;
    var pulses = 4 + Math.floor(Math.random() * 4);
    for (var i = 0; i < pulses; i++) {
      var pt = t + i * 0.052;
      var g = gain(0, filt("bandpass", freq, 3.5, bus.amb));
      var o = osc("sine", freq, g);
      env(g, pt, vol, 0.004, 0.032);
      o.start(pt); o.stop(pt + 0.044);
    }
  }

  function gardenCrickets() {
    var voices = [
      { f: 4250, v: 0.016, min: 700, max: 1400 },
      { f: 4680, v: 0.013, min: 950, max: 1900 },
      { f: 5040, v: 0.01, min: 1300, max: 2500 }
    ];
    voices.forEach(function (v, idx) {
      function next(first) {
        timers.push(setTimeout(function () {
          cricketBurst(v.f + rnd(-45, 45), v.v);
          next(false);
        }, first ? (250 + idx * 420) : rnd(v.min, v.max)));
      }
      next(true);
    });
  }

  // 会議室：空調の低いうなり（ピンクノイズ 200Hz ローパス）と、15〜25秒おきに紙をめくる音
  function committeeHum() {
    var L = layer(0.2, 1.0);
    run(L, noiseSrc("pink", filt("lowpass", 200, 0.7, gain(0.28, L.out))));
  }

  function committeePaper() {
    var t = now() + 0.02;
    var g = gain(0, bus.amb);
    var bp = filt("bandpass", rnd(2700, 3300), 1.4, g);
    var n = noiseSrc("white", bp);
    env(g, t, 0.045, 0.015, 0.105);
    n.start(t, Math.random() * 2); n.stop(t + 0.15);
  }

  function committeeEvents() {
    function next() {
      timers.push(setTimeout(function () {
        committeePaper();
        next();
      }, rnd(15000, 25000)));
    }
    next();
  }

  var SCENES = {
    silent: [],
    zero: [],
    basement: [fan, vent, function () { crt(1); }, function () { dread(55); }, basementEvents],
    plaza: [plazaHum, plazaEvents],
    sand: [function () { outsideWind(0.4); }, outsideGusts, sandEvents],
    ai: [function () { voidDrone(0.7); }, function () { dread(41.2); }],
    monitor: [monitor, function () { crt(0.6); }, function () { voidDrone(0.35); }],
    factory: [function () { factoryHum(0.6); }, factoryEvents],
    factory_open: [function () { factoryHum(0.32); }, function () { outsideWind(0.28); }],
    outside: [function () { outsideWind(0.75); }, outsideGusts],
    house: [function () { fridgeHum(0.22); }, function () { wallClock(0.032); }, houseDayEvents],
    house_night: [function () { fridgeHum(0.26); }, function () { wallClock(0.05); }],
    garden_night: [function () { outsideWind(0.2); }, gardenCrickets],
    committee: [committeeHum, committeeEvents],
    archive: [fan, function () { outsideWind(0.15); }, function () { wallClock(0.03); }],
    steppe: [function () { outsideWind(0.32); }, outsideGusts],
    steppe_ride: [function () { outsideWind(0.32); }, steppeHooves],
    ginga: [gingaCharge]
  };

  function teardown(fade) {
    var t = now();
    layers.forEach(function (L) {
      L.out.gain.cancelScheduledValues(t);
      L.out.gain.setValueAtTime(L.out.gain.value, t);
      L.out.gain.linearRampToValueAtTime(0, t + fade);
      L.src.forEach(function (s) { try { s.stop(t + fade + 0.05); } catch (e) {} });
    });
    layers = []; tensionNodes = []; fanLayer = null;
    timers.forEach(function (id) { clearTimeout(id); clearInterval(id); });
    timers = [];
  }

  function scene(name, fade) {
    if (!SCENES[name]) return;
    sceneName = name;
    if (!ctx) return; // 音が起きたら unlock() が組み立てる
    if (name === built && name !== "zero") return; // 同じ場面を頼まれても、組み直さない（一瞬切れるので）
    built = name;
    var t = now();
    if (name === "zero") {
      // 0 bytes：一瞬で、全部消す
      teardown(0.015);
      stopTheme(0.015);
      bus.sfx.gain.cancelScheduledValues(t);
      bus.sfx.gain.setValueAtTime(bus.sfx.gain.value, t);
      bus.sfx.gain.linearRampToValueAtTime(0, t + 0.015);
      return;
    }
    teardown(fade == null ? 0.8 : fade);
    bus.sfx.gain.cancelScheduledValues(t);
    bus.sfx.gain.setTargetAtTime(0.7, t, 0.05);
    SCENES[name].forEach(function (fn) { fn(); });
  }

  function tension(v) {
    tensionLevel = Math.max(0, Math.min(1, v));
    if (!ctx) return;
    tensionNodes.forEach(function (n) { n.gain.setTargetAtTime(tensionLevel * 0.5, now(), 1.2); });
  }

  function ambience(v) {
    ambLevel = Math.max(0, Math.min(1, v));
    if (!ctx || !bus.amb) return;
    bus.amb.gain.setTargetAtTime(0.55 * ambLevel, now(), 0.35);
  }

  function swell(sec) {
    if (!ctx || !bus.amb) return;
    var t = now(), g = bus.amb.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(0.55 * ambLevel, t + (sec || 3));
  }

  // ---------- 効果音 ----------
  function click(t, vol, hp) {
    var g = gain(0, bus.sfx), s = noiseSrc("white", filt("highpass", hp || 2500, 0.7, g));
    env(g, t, vol, 0.001, 0.01);
    s.start(t, Math.random() * 3); s.stop(t + 0.03);
  }

  function thump(t, vol) {
    var g = gain(0, filt("lowpass", 260, 0.7, bus.sfx));
    var o = osc("sine", 75, g);
    o.frequency.setValueAtTime(75, t);
    o.frequency.exponentialRampToValueAtTime(34, t + 0.25);
    env(g, t, vol, 0.005, 0.3);
    o.start(t); o.stop(t + 0.4);
    var ng = gain(0, filt("lowpass", 180, 0.7, bus.sfx)), n = noiseSrc("brown", ng);
    env(ng, t, vol * 0.8, 0.003, 0.12);
    n.start(t, Math.random() * 3); n.stop(t + 0.2);
  }

  // 上の階を誰かが歩く
  function steps() {
    var t = now() + 0.05, k = 2 + Math.floor(Math.random() * 3);
    for (var i = 0; i < k; i++) thump(t + i * rnd(0.5, 0.65), 0.22);
  }

  // サーバーラックのリレーが勝手に鳴る
  function relay() {
    var t = now() + 0.05, k = 2 + Math.floor(Math.random() * 3);
    for (var i = 0; i < k; i++) click(t + i * rnd(0.07, 0.2), 0.1, 1800);
  }

  // 換気扇が、ふっと止まる。止まっている間がいちばん静か
  function fanStop() {
    if (!fanLayer) return;
    var p = fanLayer.ctrl.gain, t = now();
    p.cancelScheduledValues(t);
    p.setValueAtTime(p.value, t);
    p.linearRampToValueAtTime(0, t + 0.5);
    p.setValueAtTime(0, t + 3.2);
    p.linearRampToValueAtTime(1, t + 5.5);
  }

  function blip() {
    var t = now();
    if (t - lastBlip < 0.045) return;
    lastBlip = t;
    var g = gain(0, filt("lowpass", 3000, 0.7, bus.sfx));
    var o = osc("triangle", rnd(1180, 1280), g);
    env(g, t, 0.05, 0.002, 0.03);
    o.start(t); o.stop(t + 0.05);
  }

  function select() {
    var t = now(), g = gain(0, filt("lowpass", 2600, 0.7, bus.sfx));
    var o = osc("square", 660, g);
    o.frequency.setValueAtTime(990, t + 0.05);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.005);
    g.gain.setValueAtTime(0.05, t + 0.09);
    g.gain.linearRampToValueAtTime(0, t + 0.11);
    o.start(t); o.stop(t + 0.12);
  }

  // 却下：低いブザー
  function deny() {
    var t = now(), g = gain(0, filt("lowpass", 700, 1, bus.sfx));
    [98, 103.8].forEach(function (f) {
      var o = osc("sawtooth", f, g);
      o.frequency.setValueAtTime(f, t + 0.2);
      o.frequency.linearRampToValueAtTime(f * 0.94, t + 0.5);
      o.start(t); o.stop(t + 0.55);
    });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.01);
    g.gain.setValueAtTime(0.28, t + 0.32);
    g.gain.linearRampToValueAtTime(0, t + 0.5);
  }

  function drawer() {
    var t = now(), g = gain(0, bus.sfx), bp = filt("bandpass", 300, 3, g);
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.linearRampToValueAtTime(900, t + 0.35);
    var n = noiseSrc("white", bp);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.05);
    g.gain.linearRampToValueAtTime(0, t + 0.36);
    n.start(t); n.stop(t + 0.4);
    thump(t + 0.38, 0.35);
  }

  function usb() {
    var t = now();
    click(t, 0.4, 2000); click(t + 0.06, 0.3, 2000);
    var g = gain(0, bus.sfx), o = osc("sine", 220, g);
    o.frequency.setValueAtTime(220, t + 0.15);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.35);
    env(g, t + 0.15, 0.25, 0.005, 0.25);
    o.start(t + 0.15); o.stop(t + 0.5);
    // 何かが、読み込まれはじめる
    var g2 = gain(0, filt("lowpass", 3000, 4, bus.sfx)), o2 = osc("square", 300, g2);
    o2.frequency.setValueAtTime(300, t + 0.35);
    o2.frequency.exponentialRampToValueAtTime(2400, t + 1.2);
    g2.gain.setValueAtTime(0, t + 0.35);
    g2.gain.linearRampToValueAtTime(0.04, t + 0.5);
    g2.gain.linearRampToValueAtTime(0, t + 1.25);
    o2.start(t + 0.35); o2.stop(t + 1.3);
  }

  // 画面が割れる音：細切れの電子音とノイズが、だんだん詰まっていく
  function glitch(dur) {
    dur = dur || 1.6;
    var t0 = now(), t = t0;
    while (t < t0 + dur) {
      var p = (t - t0) / dur, len = rnd(0.03, 0.09) * (1 - p * 0.6), r = Math.random();
      if (r < 0.45) {
        var g = gain(0, bus.sfx), o = osc(Math.random() < 0.5 ? "square" : "sawtooth", rnd(80, 2200), g);
        g.gain.setValueAtTime(0.1, t); g.gain.setValueAtTime(0, t + len);
        o.start(t); o.stop(t + len + 0.01);
      } else if (r < 0.8) {
        var ng = gain(0, filt(Math.random() < 0.5 ? "highpass" : "bandpass", rnd(400, 5000), 1, bus.sfx));
        var n = noiseSrc("white", ng);
        ng.gain.setValueAtTime(0.25, t); ng.gain.setValueAtTime(0, t + len);
        n.start(t, Math.random() * 3); n.stop(t + len + 0.01);
      }
      t += len;
    }
  }

  // 欲望データの津波：せり上がるノイズと、無数の小さなデータ音
  function flood(dur) {
    dur = dur || 2.6;
    var t = now(), g = gain(0, bus.sfx), bp = filt("bandpass", 200, 2, g);
    bp.frequency.setValueAtTime(200, t);
    bp.frequency.exponentialRampToValueAtTime(4000, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.4, t + dur);
    var n = noiseSrc("white", bp); n.start(t); n.stop(t + dur + 0.05);
    var rg = gain(0, filt("lowpass", 120, 1, bus.sfx)), ro = osc("sawtooth", 41, rg);
    rg.gain.setValueAtTime(0, t); rg.gain.linearRampToValueAtTime(0.35, t + dur);
    ro.start(t); ro.stop(t + dur + 0.05);
    for (var i = 0; i < 70; i++) {
      var bt = t + Math.pow(Math.random(), 0.6) * dur;
      var bg = gain(0, bus.sfx), bo = osc("sine", rnd(1500, 5200), bg);
      env(bg, bt, 0.035, 0.002, 0.05);
      bo.start(bt); bo.stop(bt + 0.08);
    }
  }

  // 暗号通信端末の呼び出し音：小さめの2音の電子音
  function call() {
    var t = now();
    [0, 0.14].forEach(function (off, k) {
      var g = gain(0, filt("lowpass", 2800, 0.7, bus.sfx));
      var o = osc("sine", k ? 1320 : 880, g);
      env(g, t + off, 0.08, 0.005, 0.1);
      o.start(t + off); o.stop(t + off + 0.12);
    });
  }

  // 槽の液が抜ける音：900Hz→150Hzへ下がるノイズと、ときどき鳴る短いゴボッ
  function drain(dur) {
    dur = dur || 2.5;
    var t = now(), g = gain(0, bus.sfx), lp = filt("lowpass", 900, 1.4, g);
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(150, t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.18);
    g.gain.setValueAtTime(0.28, t + dur * 0.72);
    g.gain.linearRampToValueAtTime(0, t + dur);
    var n = noiseSrc("white", lp);
    n.start(t, Math.random() * 2); n.stop(t + dur + 0.05);
    var b = noiseSrc("brown", filt("lowpass", 220, 0.8, g));
    b.start(t, Math.random() * 2); b.stop(t + dur + 0.05);
    [0.25, 0.62, 1.05, 1.42, 1.85, 2.18].forEach(function (off) {
      if (off >= dur) return;
      var bt = t + off + rnd(-0.05, 0.05);
      var bg = gain(0, filt("lowpass", 420, 2, bus.sfx));
      var f0 = rnd(95, 150);
      var bo = osc("sine", f0, bg);
      bo.frequency.setValueAtTime(f0, bt);
      bo.frequency.exponentialRampToValueAtTime(f0 * 1.45, bt + 0.09);
      env(bg, bt, 0.12, 0.01, 0.1);
      bo.start(bt); bo.stop(bt + 0.13);
    });
  }

  // しずく：高めのサイン波を一瞬、わずかに下げながら小さく
  function drip() {
    var t = now() + 0.01;
    var f = rnd(1500, 2500);
    var g = gain(0, bus.sfx);
    var o = osc("sine", f, g);
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.045);
    env(g, t, 0.04, 0.002, 0.045);
    o.start(t); o.stop(t + 0.06);
  }

  // 玄関のチャイム：柔らかいサイン波の2音（高→低）
  function chime() {
    var t = now() + 0.01;
    var notes = [[640, 0], [508, 0.34]];
    notes.forEach(function (n) {
      var g = gain(0, filt("lowpass", 2200, 0.7, bus.sfx));
      var o = osc("sine", n[0], g);
      env(g, t + n[1], 0.14, 0.008, 0.52);
      o.start(t + n[1]); o.stop(t + n[1] + 0.58);
      var g2 = gain(0, filt("lowpass", 2400, 0.7, bus.sfx));
      var o2 = osc("sine", n[0] * 2, g2);
      env(g2, t + n[1], 0.025, 0.005, 0.26);
      o2.start(t + n[1]); o2.stop(t + n[1] + 0.3);
    });
  }

  // 玄関の扉が開く：低い木の「コッ」と短い風の抜け
  function door() {
    var t = now() + 0.01;
    var g = gain(0, filt("lowpass", 420, 1.2, bus.sfx));
    var o = osc("triangle", 135, g);
    o.frequency.exponentialRampToValueAtTime(72, t + 0.07);
    env(g, t, 0.24, 0.003, 0.08);
    o.start(t); o.stop(t + 0.1);
    var ng = gain(0, filt("bandpass", 520, 1.0, bus.sfx));
    var n = noiseSrc("white", ng);
    env(ng, t + 0.04, 0.09, 0.03, 0.24);
    n.start(t + 0.04, Math.random() * 2); n.stop(t + 0.34);
  }

  // 缶を開ける「プシュ」：高域ノイズ 0.15秒
  function can() {
    var t = now() + 0.01;
    click(t, 0.14, 3400);
    var g = gain(0, filt("highpass", 3600, 0.7, bus.sfx));
    var n = noiseSrc("white", g);
    env(g, t + 0.015, 0.2, 0.006, 0.15);
    n.start(t + 0.015, Math.random() * 2); n.stop(t + 0.19);
  }

  // 皿を置く音：高めの短いクリック2つ（陶器っぽく）
  function plate() {
    var t = now() + 0.01;
    [0, 0.055].forEach(function (off, k) {
      click(t + off, k ? 0.1 : 0.14, 3200);
      var g = gain(0, bus.sfx);
      var o = osc("sine", k ? 2950 : 2280, g);
      env(g, t + off, k ? 0.045 : 0.065, 0.001, 0.042);
      o.start(t + off); o.stop(t + off + 0.055);
    });
  }

  // 送信：短いクリック1つと、600Hz→1100Hz へ 0.09秒で上がる小さなサイン波
  function send() {
    var t = now() + 0.01;
    click(t, 0.12, 2600);
    var g = gain(0, bus.sfx);
    var o = osc("sine", 600, g);
    o.frequency.setValueAtTime(600, t + 0.015);
    o.frequency.exponentialRampToValueAtTime(1100, t + 0.105);
    env(g, t + 0.015, 0.075, 0.006, 0.09);
    o.start(t + 0.015); o.stop(t + 0.13);
  }

  // 無線：押すクリック、短いザッという雑音、離すクリック
  function radio() {
    var t = now() + 0.01;
    click(t, 0.1, 1800);
    var g = gain(0, filt("bandpass", 1600, 1.2, bus.sfx));
    var n = noiseSrc("white", g);
    env(g, t + 0.01, 0.09, 0.004, 0.12);
    n.start(t + 0.01, Math.random() * 2); n.stop(t + 0.16);
    click(t + 0.18, 0.08, 1400);
  }

  // 角笛：低い音が少しだけ上がって、長くのびて消える
  function horn() {
    var t = now() + 0.02;
    var out = gain(0, filt("lowpass", 700, 0.8, bus.sfx));
    [110, 110.6].forEach(function (f) {
      var o = osc("sawtooth", f, out);
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 4 / 3, t + 0.5);
      var v = lfo(5, 2, o.frequency); v.start(t); v.stop(t + 1.6);
      o.start(t); o.stop(t + 1.6);
    });
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.07, t + 0.25);
    out.gain.setValueAtTime(0.07, t + 1.0);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
  }

  var SFX = {
    blip: blip, select: select, deny: deny, drawer: drawer, usb: usb,
    glitch: glitch, flood: flood, steps: steps, relay: relay, fanstop: fanStop,
    call: call, drain: drain, drip: drip, chime: chime, door: door, can: can, plate: plate,
    send: send, radio: radio, horn: horn, kanten: kanten,
    thump: function (v) { thump(now() + 0.01, v == null ? 0.5 : v); }
  };

  function movieSfxKit(H) {
    "use strict";
    function R(a, b) { return a + Math.random() * (b - a); }
    function O(o) { o = o || {}; return { vol: o.vol == null ? 1 : o.vol, pitch: o.pitch == null ? 1 : o.pitch }; }
    // 帯域を絞ったノイズの一発
    function burst(t, kind, type, f, q, vol, att, rel, dest) {
      var g = H.gain(0, dest || H.out());
      var n = H.noiseSrc(kind, H.filt(type, f, q, g));
      H.env(g, t, vol, att, rel);
      n.start(t, Math.random() * 3); n.stop(t + att + rel + 0.05);
      return g;
    }
    // 金属の鳴り（不協和な倍音をいくつか重ねる）
    function ring(t, base, vol, rel, dest) {
      [1, 2.76, 5.4, 8.93].forEach(function (m, i) {
        var g = H.gain(0, dest || H.out());
        var o = H.osc("sine", base * m * R(0.98, 1.02), g);
        H.env(g, t, vol / (1 + i * 0.9), 0.002, rel / (1 + i * 0.5));
        o.start(t); o.stop(t + rel + 0.05);
      });
    }
    function boom(t, f0, f1, vol, rel) {
      var g = H.gain(0, H.filt("lowpass", 300, 0.7, H.out()));
      var o = H.osc("sine", f0, g);
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(f1, t + rel * 0.8);
      H.env(g, t, vol, 0.004, rel);
      o.start(t); o.stop(t + rel + 0.05);
    }

    return {
      // はだしの足音（金属の床、ぺたり）
      step: function (o) {
        o = O(o); var t = H.now() + 0.005;
        burst(t, "pink", "bandpass", 420 * o.pitch, 1.2, 0.09 * o.vol, 0.003, 0.06);
        burst(t + 0.004, "white", "highpass", 3000, 0.7, 0.015 * o.vol, 0.001, 0.02);
      },
      // ロボットの重い足音＋サーボ
      botstep: function (o) {
        o = O(o); var t = H.now() + 0.005;
        boom(t, 90, 45, 0.35 * o.vol, 0.22);
        burst(t, "brown", "lowpass", 500, 0.7, 0.25 * o.vol, 0.003, 0.12);
        ring(t + 0.01, 310 * o.pitch, 0.03 * o.vol, 0.25);
      },
      // サーボが唸って腕が上がる
      servo: function (o) {
        o = O(o); var t = H.now() + 0.01;
        var g = H.gain(0, H.filt("bandpass", 900, 2, H.out()));
        var s = H.osc("sawtooth", 140 * o.pitch, g);
        s.frequency.setValueAtTime(140 * o.pitch, t);
        s.frequency.linearRampToValueAtTime(260 * o.pitch, t + 0.7);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.06 * o.vol, t + 0.1);
        g.gain.setValueAtTime(0.06 * o.vol, t + 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
        s.start(t); s.stop(t + 0.95);
      },
      // 手をかざす：手のひらに金色がたまる（高い倍音がふくらむ）
      charge: function (o) {
        o = O(o); var t = H.now() + 0.01;
        [1, 1.5, 2.01].forEach(function (m) {
          var g = H.gain(0, H.out());
          var s = H.osc("sine", 660 * m * o.pitch, g);
          s.frequency.setValueAtTime(660 * m * o.pitch, t);
          s.frequency.exponentialRampToValueAtTime(990 * m * o.pitch, t + 0.4);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.025 * o.vol, t + 0.38);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
          s.start(t); s.stop(t + 0.55);
        });
      },
      // 金色の輪が広がる：低い衝撃と、空気を裂くスイープ
      wave: function (o) {
        o = O(o); var t = H.now() + 0.01;
        boom(t, 70, 28, 0.6 * o.vol, 0.9);
        var g = H.gain(0, H.out());
        var f = H.filt("bandpass", 4000, 1.5, g);
        var n = H.noiseSrc("white", f);
        f.frequency.setValueAtTime(5000, t);
        f.frequency.exponentialRampToValueAtTime(300, t + 0.9);
        H.env(g, t, 0.18 * o.vol, 0.01, 0.9);
        n.start(t, Math.random() * 3); n.stop(t + 1.0);
      },
      // ロボットが粉々になる
      shatter: function (o) {
        o = O(o); var t = H.now() + 0.005;
        boom(t, 110, 40, 0.4 * o.vol, 0.3);
        burst(t, "white", "bandpass", 2200 * o.pitch, 0.8, 0.22 * o.vol, 0.002, 0.25);
        ring(t, 420 * o.pitch, 0.05 * o.vol, 0.6);
        ring(t + 0.03, 610 * o.pitch, 0.035 * o.vol, 0.4);
      },
      // 腕がもげる：ボルトが弾けて、金属がねじ切れる
      snap: function (o) {
        o = O(o); var t = H.now() + 0.005;
        burst(t, "white", "highpass", 2500, 0.7, 0.2 * o.vol, 0.001, 0.04);
        var g = H.gain(0, H.filt("bandpass", 1200 * o.pitch, 3, H.out()));
        var s = H.osc("sawtooth", 320 * o.pitch, g);
        s.frequency.setValueAtTime(320 * o.pitch, t);
        s.frequency.exponentialRampToValueAtTime(90 * o.pitch, t + 0.18);
        H.env(g, t, 0.09 * o.vol, 0.003, 0.18);
        s.start(t); s.stop(t + 0.25);
        ring(t + 0.01, 780 * o.pitch, 0.03 * o.vol, 0.3);
      },
      // 部品が床に落ちる（カラン）
      clank: function (o) {
        o = O(o); var t = H.now() + 0.005;
        burst(t, "white", "highpass", 1800, 0.7, 0.07 * o.vol, 0.001, 0.03);
        ring(t, R(380, 900) * o.pitch, 0.05 * o.vol, R(0.2, 0.45));
      },
      // 脚を失った胴体が床に落ちる
      bodyfall: function (o) {
        o = O(o); var t = H.now() + 0.005;
        boom(t, 80, 35, 0.45 * o.vol, 0.35);
        burst(t, "brown", "lowpass", 700, 0.7, 0.3 * o.vol, 0.003, 0.25);
        ring(t + 0.02, 200 * o.pitch, 0.04 * o.vol, 0.5);
      },
      // バイザーが消える（電源が落ちる、下がっていく電子音）
      powerdown: function (o) {
        o = O(o); var t = H.now() + 0.005;
        var g = H.gain(0, H.filt("lowpass", 2400, 0.7, H.out()));
        var s = H.osc("square", 880 * o.pitch, g);
        s.frequency.setValueAtTime(880 * o.pitch, t);
        s.frequency.exponentialRampToValueAtTime(60 * o.pitch, t + 0.5);
        g.gain.setValueAtTime(0.03 * o.vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        s.start(t); s.stop(t + 0.6);
      },
      // 石の壁に亀裂が走る（パチパチ）
      crack: function (o) {
        o = O(o); var t = H.now() + 0.005;
        for (var i = 0; i < 14; i++) {
          var tt = t + i * R(0.02, 0.045);
          burst(tt, "white", "bandpass", R(1500, 5000), 2, R(0.05, 0.14) * o.vol, 0.001, R(0.01, 0.03));
        }
        boom(t, 60, 40, 0.15 * o.vol, 0.5);
      },
      // 壁が吹き飛ぶ
      blast: function (o) {
        o = O(o); var t = H.now() + 0.005;
        boom(t, 55, 22, 0.9 * o.vol, 1.6);
        burst(t, "brown", "lowpass", 900, 0.7, 0.6 * o.vol, 0.005, 1.4);
        burst(t, "white", "bandpass", 1800, 0.6, 0.18 * o.vol, 0.003, 0.5);
        for (var i = 0; i < 10; i++) burst(t + R(0.2, 1.5), "pink", "bandpass", R(300, 1200), 1.5, R(0.05, 0.14) * o.vol, 0.003, R(0.05, 0.15));
      },
      // 石のかけらが床に落ちる（ゴトッ）
      rubble: function (o) {
        o = O(o); var t = H.now() + 0.005;
        burst(t, "brown", "lowpass", 600 * o.pitch, 0.7, 0.18 * o.vol, 0.002, 0.08);
        burst(t, "pink", "bandpass", 1400 * o.pitch, 1.5, 0.05 * o.vol, 0.001, 0.04);
      },
      // チャッピーが振り向く：低い電気のうなりがふくらんで、ザッとノイズ
      turn: function (o) {
        o = O(o); var t = H.now() + 0.01;
        var g = H.gain(0, H.filt("lowpass", 500, 1, H.out()));
        var s = H.osc("sawtooth", 49, g), s2 = H.osc("sawtooth", 49.6, g);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.09 * o.vol, t + 1.8);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
        s.start(t); s.stop(t + 2.5); s2.start(t); s2.stop(t + 2.5);
        var ng = H.gain(0, H.filt("bandpass", 3000, 0.8, H.out()));
        var n = H.noiseSrc("white", ng);
        ng.gain.setValueAtTime(0, t + 1.2);
        ng.gain.linearRampToValueAtTime(0.03 * o.vol, t + 2.0);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
        n.start(t + 1.2, Math.random() * 3); n.stop(t + 2.4);
      },
      // 骸骨の目がともる：小さな高い「チッ」と、足もとから沈む低い音
      eyes: function (o) {
        o = O(o); var t = H.now() + 0.005;
        var g = H.gain(0, H.out());
        var s = H.osc("sine", 3520 * o.pitch, g);
        H.env(g, t, 0.05 * o.vol, 0.001, 0.06);
        s.start(t); s.stop(t + 0.1);
        boom(t + 0.05, 46, 30, 0.35 * o.vol, 2.2);
      }
    };
  }
  var MV = movieSfxKit({ now: now, out: function () { return bus.sfx; }, gain: gain, osc: osc, filt: filt, noiseSrc: noiseSrc, env: env });
  for (var mvk in MV) SFX["mv_" + mvk] = MV[mvk];
  function sfx(name, arg) {
    if (!ctx || ctx.state !== "running" || !SFX[name]) return;
    if (name === "blip" && !api.typeBlips) return;
    SFX[name](arg);
  }

  // ---------- テーマ曲 ----------
  var PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(name) {
    var m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
    return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  }
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function currentSong() {
    if (typeof THEMES === "undefined") return null;
    return THEMES[typeof THEME_PICK !== "undefined" ? THEME_PICK : "GLASS"] || null;
  }

  // オルゴールの1音：すぐ消える正弦波と、金属っぽい倍音
  function vBox(t, f, det, vol, out) {
    var g = gain(0, out), o = osc("sine", f, g);
    o.detune.value = det;
    env(g, t, vol, 0.004, 1.8);
    o.start(t); o.stop(t + 1.9);
    var g2 = gain(0, out), o2 = osc("sine", f * 4, g2);
    o2.detune.value = det;
    env(g2, t, vol * 0.22, 0.002, 0.22);
    o2.start(t); o2.stop(t + 0.3);
    var g3 = gain(0, out), o3 = osc("sine", f * 6.6, g3);
    env(g3, t, vol * 0.06, 0.002, 0.08);
    o3.start(t); o3.stop(t + 0.12);
  }

  // 不気味版の1音：にごった低いノコギリ波が、ゆっくり出てきて、最後に沈む
  function vEerie(t, f, dur, out) {
    var g = gain(0, out), lp = filt("lowpass", 300, 2, g);
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(950, t + 0.4);
    lp.frequency.linearRampToValueAtTime(420, t + dur);
    [-9, 9].forEach(function (d) {
      var o = osc("sawtooth", f, lp);
      o.detune.value = d;
      o.frequency.setValueAtTime(f, t + dur * 0.6);
      o.frequency.linearRampToValueAtTime(f * 0.97, t + dur + 0.8);
      o.start(t); o.stop(t + dur + 1.3);
    });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.085, t + 0.35);
    g.gain.setValueAtTime(0.085, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 1.2);
    // 三全音下の影
    var sg = gain(0, out), so = osc("sine", f / Math.SQRT2, sg);
    sg.gain.setValueAtTime(0, t);
    sg.gain.linearRampToValueAtTime(0.06, t + 0.5);
    sg.gain.linearRampToValueAtTime(0, t + dur + 1);
    so.start(t); so.stop(t + dur + 1.1);
  }

  // 完奏版の主旋律：三角波に少し矩形波を混ぜ、のばすとビブラートがかかる
  function vLead(t, f, dur, out) {
    var g = gain(0, out), lp = filt("lowpass", 2400, 0.7, g);
    var a = osc("triangle", f, lp), b = osc("square", f, gain(0.12, lp));
    var vib = osc("sine", 5.5), vd = gain(0);
    vib.connect(vd); vd.connect(a.frequency); vd.connect(b.frequency);
    vd.gain.setValueAtTime(0, t);
    vd.gain.linearRampToValueAtTime(0, t + 0.25);
    vd.gain.linearRampToValueAtTime(f * 0.006, t + 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.linearRampToValueAtTime(0.11, t + 0.2);
    g.gain.setValueAtTime(0.11, t + dur * 0.92);
    g.gain.linearRampToValueAtTime(0, t + dur * 0.92 + 0.12);
    [a, b, vib].forEach(function (o) { o.start(t); o.stop(t + dur + 0.2); });
  }

  function vPad(t, notes, dur, out, vol) {
    var g = gain(0, filt("lowpass", 1500, 0.7, out));
    notes.forEach(function (m) { var o = osc("triangle", hz(m), g); o.start(t); o.stop(t + dur + 0.6); });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.15);
    g.gain.setValueAtTime(vol, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.5);
  }

  function vBass(t, m, dur, out) {
    var g = gain(0, out), o = osc("triangle", hz(m), g);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.06, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
    o.start(t); o.stop(t + dur + 0.1);
  }

  // 古いMIDI音源風の主旋律（矩形波＋少しの三角波、リバーブなし）
  function vMidiLead(t, f, dur, det, out) {
    var g = gain(0, out);
    var a = osc("square", f, gain(0.055, g));
    var b = osc("triangle", f, gain(0.04, g));
    a.detune.value = det; b.detune.value = det;
    var hold = Math.max(0.06, dur * 0.88);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.008);
    g.gain.linearRampToValueAtTime(0.75, t + Math.min(0.14, hold));
    g.gain.setValueAtTime(0.75, t + hold);
    g.gain.linearRampToValueAtTime(0, t + hold + 0.06);
    a.start(t); a.stop(t + hold + 0.08);
    b.start(t); b.stop(t + hold + 0.08);
  }

  // 古いMIDI音源風のピチカート伴奏（短い三角波）
  function vMidiPluck(t, f, det, out) {
    var g = gain(0, out), o = osc("triangle", f, g);
    o.detune.value = det;
    env(g, t, 0.085, 0.004, 0.24);
    o.start(t); o.stop(t + 0.3);
  }

  // 古いMIDI音源風の低音（小節の頭だけ）
  function vMidiBass(t, f, dur, det, out) {
    var g = gain(0, out), o = osc("triangle", f, g);
    o.detune.value = det;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.14, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.04, t + dur * 0.85);
    g.gain.linearRampToValueAtTime(0, t + dur * 0.95);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // ---------- エンドロール（smith）：小さな声だけ ----------
  // 小さな声：平たく、息まじりで、少しだけ音を外す。言葉はない（ハミング）
  var VOWEL = [[650, 1, 7], [1080, 0.5, 9], [2650, 0.16, 12], [3500, 0.07, 14]];
  function vVoice(t, f, dur, vol, out, off) {
    var g = gain(0, out), soft = filt("lowpass", 2600, 0.5), src = gain(1, soft);
    VOWEL.forEach(function (v) { var bp = filt("bandpass", v[0], v[2], gain(v[1], g)); soft.connect(bp); });
    var saw = osc("sawtooth", f, gain(0.5, src)), sine = osc("sine", f, gain(0.8, g));
    // 出だしは下からすくい上げて、外れた高さに落ち着く
    [saw, sine].forEach(function (o) {
      o.detune.setValueAtTime(off - 55, t);
      o.detune.linearRampToValueAtTime(off, t + 0.11);
    });
    // のばした音にだけ、ほんの少しの揺れ
    if (dur > 0.7) {
      var vib = osc("sine", 4.6), vd = gain(0);
      vib.connect(vd); vd.connect(saw.detune); vd.connect(sine.detune);
      vd.gain.setValueAtTime(0, t + 0.4);
      vd.gain.linearRampToValueAtTime(9, t + Math.min(dur, 1.4));
      vib.start(t); vib.stop(t + dur + 0.4);
    }
    // 息
    var bg = gain(0, g), br = noiseSrc("white", filt("bandpass", 3200, 0.8, bg));
    bg.gain.setValueAtTime(0, t);
    bg.gain.linearRampToValueAtTime(0.05, t + 0.05);
    bg.gain.linearRampToValueAtTime(0.018, t + 0.3);
    bg.gain.linearRampToValueAtTime(0, t + dur + 0.2);
    br.start(t); br.stop(t + dur + 0.3);
    // 音量：やわらかく入って、語尾は息が抜けるように消える
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.12);
    g.gain.setValueAtTime(vol, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(vol * 0.55, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.22);
    saw.start(t); sine.start(t); saw.stop(t + dur + 0.3); sine.stop(t + dur + 0.3);
  }
  // 小さな部屋の残響（その場でノイズから作る）
  function roomVerb(out, sec) {
    var sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr);
    for (var c = 0; c < 2; c++) {
      var d = b.getChannelData(c);
      for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    }
    var cv = ctx.createConvolver(); cv.buffer = b; cv.connect(out);
    return cv;
  }

  function stopTheme(fade) {
    if (!themeNow) return;
    var th = themeNow; themeNow = null;
    th.timers.forEach(clearTimeout);
    if (!ctx) return;
    var t = now(), f = fade == null ? 0.4 : fade;
    th.out.gain.cancelScheduledValues(t);
    th.out.gain.setValueAtTime(th.out.gain.value, t);
    th.out.gain.linearRampToValueAtTime(0, t + f);
    setTimeout(function () { th.out.disconnect(); }, (f + 0.1) * 1000);
  }

  // style: musicbox（地下室・壊れたオルゴール） / midi（廃サーバー・古いMIDI音源）
  //        eerie（クロードの場面・低くゆっくり） / cut（cutoffBeat で詰まって切れて 0 bytes）
  //        full（青空・全部の音がそろって最後まで）
  //        smith（エンドロール・伴奏なしの小さな声だけ。言葉はない）
  // 戻り値：鳴り終わるまでの秒数（cut は切れるまでの秒数）
  function theme(style, opts) {
    opts = opts || {};
    var song = opts.song || currentSong();
    if (!ctx || !song || sceneName === "zero") return 0;
    stopTheme(0.3);
    var th = { out: gain(style === "midi" && opts.quiet ? 0.6 : 1, bus.music), timers: [] };
    themeNow = th;
    var out = th.out, spb = 60 / song.bpm, bpb = song.beatsPerBar;
    var mel = song.melody, harp = song.harp || [], chords = song.chords || [];
    var total = song.totalBeats || (mel[mel.length - 1][0] + mel[mel.length - 1][1]);
    var warped = song.warpedIndices || [];
    var t0 = now() + 0.15, i;

    if (style === "midi") {
      var midiBus = filt("lowpass", 2500, 0.7, out);
      var schedulePass = function (passT0) {
        if (themeNow !== th || !ctx || sceneName === "zero") return;
        for (var j = 0; j < mel.length; j++) {
          if (Math.random() < 0.05) continue; // まれに音が抜ける
          vMidiLead(passT0 + mel[j][0] * spb, hz(midi(mel[j][2])), mel[j][1] * spb, rnd(-6, 6), midiBus);
        }
        for (var k = 0; k < harp.length; k++) {
          if (Math.random() >= 0.05) {
            vMidiPluck(passT0 + harp[k][0] * spb, hz(midi(harp[k][2])), rnd(-6, 6), midiBus);
          }
          if (harp[k][0] % bpb === 0 && Math.random() >= 0.05) {
            vMidiBass(passT0 + harp[k][0] * spb, hz(midi(harp[k][2]) - 12), spb * 1.4, rnd(-6, 6), midiBus);
          }
        }
        if (opts.loop) {
          var nextT0 = passT0 + total * spb;
          var waitMs = Math.max(200, (nextT0 - now() - 0.25) * 1000);
          th.timers.push(setTimeout(function () {
            if (themeNow !== th) return;
            schedulePass(Math.max(nextT0, now() + 0.05));
          }, waitMs));
        }
      };
      schedulePass(t0);
      return t0 + total * spb - now();
    }

    if (style === "musicbox") {
      // 後半になるほど、ゼンマイが切れて遅くなり、音程が下がっていく
      var h = total / 2;
      var at = function (b) {
        if (b <= h) return t0 + b * spb;
        return t0 + spb * (b + 0.45 * (b - h) * (b - h) / (2 * h));
      };
      var lateOf = function (b) { return Math.max(0, (b - h) / h); };
      for (i = 0; i < mel.length; i++) {
        var b = mel[i][0], late = lateOf(b);
        if (late > 0.5 && Math.random() < 0.12) continue; // 歯が欠けて、音が抜ける
        var det = rnd(-8, 8) - late * 65 + (warped.indexOf(i) >= 0 ? -42 : 0);
        vBox(at(b), hz(midi(mel[i][2])), det, 0.22, out);
      }
      // 伴奏は小節の頭の1音だけ、低く小さく
      for (i = 0; i < harp.length; i++) {
        if (harp[i][0] % bpb !== 0) continue;
        if (lateOf(harp[i][0]) > 0.5 && Math.random() < 0.12) continue;
        vBox(at(harp[i][0]), hz(midi(harp[i][2])), rnd(-8, 8) - lateOf(harp[i][0]) * 65, 0.09, out);
      }
      return at(total) + 1.8 - now();
    }

    if (style === "eerie") {
      var slow = spb * 1.8, end = t0 + total * slow;
      var dg = gain(0, out), d = hz(midi(song.drone));
      var dl = filt("lowpass", 160, 1, dg);
      var d1 = osc("sawtooth", d, dl), d2 = osc("sine", d * 1.006, dg);
      d1.start(t0); d2.start(t0); d1.stop(end + 3.2); d2.stop(end + 3.2);
      dg.gain.setValueAtTime(0, t0);
      dg.gain.linearRampToValueAtTime(0.15, t0 + 3);
      dg.gain.setValueAtTime(0.15, end);
      dg.gain.linearRampToValueAtTime(0, end + 3);
      for (i = 0; i < mel.length; i++) {
        vEerie(t0 + mel[i][0] * slow, hz(midi(mel[i][2]) - 24), mel[i][1] * slow, out);
      }
      return end + 3 - now();
    }

    if (style === "cut") {
      var cutB = opts.cutoffBeat || song.cutoffBeat || total * 0.6, lastN = null;
      for (i = 0; i < mel.length && mel[i][0] < cutB; i++) {
        vBox(t0 + mel[i][0] * spb, hz(midi(mel[i][2])), rnd(-6, 6), 0.22, out);
        lastN = mel[i][2];
      }
      for (i = 0; i < harp.length && harp[i][0] < cutB; i++) {
        if (harp[i][0] % bpb === 0) vBox(t0 + harp[i][0] * spb, hz(midi(harp[i][2])), rnd(-6, 6), 0.09, out);
      }
      // 同じ音が引っかかって、詰まって、消える
      var t = t0 + cutB * spb, f = hz(midi(lastN));
      [0.16, 0.12, 0.09, 0.06, 0.045, 0.03, 0.02].forEach(function (gp, k) {
        var g = gain(0, out), o = osc(k < 2 ? "sine" : "square", f * (1 - k * 0.04), g);
        g.gain.setValueAtTime(0.18, t); g.gain.setValueAtTime(0, t + gp * 0.8);
        o.start(t); o.stop(t + gp);
        t += gp;
      });
      var ng = gain(0, out), n = noiseSrc("white", ng);
      ng.gain.setValueAtTime(0.2, t); ng.gain.setValueAtTime(0, t + 0.04);
      n.start(t); n.stop(t + 0.05);
      t += 0.04;
      // 鳴り残っているオルゴールの余韻も、ここで断ち切る
      out.gain.setValueAtTime(1, t);
      out.gain.linearRampToValueAtTime(0, t + 0.01);
      if (opts.onCut) th.timers.push(setTimeout(opts.onCut, (t - now()) * 1000));
      return t - now();
    }

    if (style === "full") {
      // 和音をのばし、一番下の音をベースに、ハープの分散和音を全部、旋律は2つの音色で重ねる
      for (i = 0; i < chords.length; i++) {
        var cb = t0 + chords[i][0] * spb, cl = chords[i][1] * spb, last = i === chords.length - 1;
        var ms = chords[i][2].map(midi);
        vPad(cb, ms, last ? cl + 2.5 : cl * 0.95, out, 0.03);
        vBass(cb, Math.min.apply(null, ms) - 12, last ? cl + 2 : spb * 0.9, out);
      }
      for (i = 0; i < harp.length; i++) {
        vBox(t0 + harp[i][0] * spb, hz(midi(harp[i][2])), 0, 0.1, out);
      }
      for (i = 0; i < mel.length; i++) {
        var lb = t0 + mel[i][0] * spb, ll = mel[i][1] * spb, m0 = midi(mel[i][2]);
        vLead(lb, hz(m0), i === mel.length - 1 ? ll + 2 : ll, out);
        vBox(lb, hz(m0 + 12), 0, 0.07, out);
      }
      return t0 + total * spb + 3 - now();
    }
    if (style === "smith") {
      // エンドロール：伴奏なし。小さな声だけが旋律をなぞる。言葉はない
      // 声で1回 → 少し息をついて → 後半をもう一度（だんだん遅く）
      var sspb = 60 / 70;
      var dry = gain(1.2, out), wet = gain(0.45, out), verb = roomVerb(wet, 2.2);
      var voiceBus = gain(1, dry); voiceBus.connect(verb);
      var segs = [], cur = 0;
      segs.push({ from: 0, to: total, at: cur }); cur += total + 2;
      segs.push({ from: total / 2, to: total, at: cur }); cur += total / 2;
      var ritFrom = cur - total / 2;
      var sat = function (b) {   // 拍 → 秒（最後の段はだんだん遅く）
        if (b <= ritFrom) return t0 + b * sspb;
        var x = b - ritFrom;
        return t0 + sspb * (b + 0.32 * x * x / (total / 2));
      };
      var endT = t0;
      segs.forEach(function (sg) {
        for (var j = 0; j < mel.length; j++) {
          var mb = mel[j][0];
          if (mb < sg.from || mb >= sg.to) continue;
          var vb = sg.at + mb - sg.from, vt = sat(vb), vd = sat(vb + mel[j][1]) - vt;
          var lastNote = j === mel.length - 1;
          // 外し方：たいてい少しだけ低い。ときどき、はっきり外す
          var off = Math.random() < 0.18 ? rnd(-45, 35) : rnd(-22, 12);
          var len = lastNote ? vd + 2.5 : vd * 0.94;
          vVoice(vt + rnd(0.01, 0.07), hz(midi(mel[j][2])), len, 0.07, voiceBus, off);
          endT = Math.max(endT, vt + len);
        }
      });
      return endT + 3 - now();
    }
    return 0;
  }

  // 録音した音声ファイルを鳴らす（エンドロールの歌の差し替え用。CREDITS_SONG_FILE が空なら使われない）
  var fileNow = null;
  function playFile(src) {
    stopFile(0);
    var a = new Audio(src);
    a.volume = muted ? 0 : 0.8;
    var p = a.play(); if (p && p.catch) p.catch(function () {});
    fileNow = a;
    return 100;
  }
  function stopFile(fade) {
    if (!fileNow) return;
    var a = fileNow; fileNow = null;
    var steps = Math.max(1, Math.round((fade || 0) * 10)), v0 = a.volume, k = 0;
    var id = setInterval(function () {
      k++; a.volume = Math.max(0, v0 * (1 - k / steps));
      if (k >= steps) { clearInterval(id); a.pause(); }
    }, 100);
  }

  // ---------- 音あり／なし ----------
  var btn = null;
  function setMuted(v) {
    muted = v;
    try { localStorage.setItem("secretusb.mute", v ? "1" : "0"); } catch (e) {}
    if (ctx) { master.gain.cancelScheduledValues(now()); master.gain.setTargetAtTime(masterLevel(), now(), 0.05); }
    if (fileNow) fileNow.volume = v ? 0 : 0.8;
    if (btn) btn.textContent = label();
  }
  function label() {
    var T = typeof TEXTS !== "undefined" ? TEXTS : {};
    return muted ? (T.soundOff || "♪ OFF") : (T.soundOn || "♪ ON");
  }
  function toggleMute() { setMuted(!muted); return muted; }

  document.addEventListener("keydown", function (e) {
    if (e.key === "m" || e.key === "M") toggleMute();
  });
  var screenEl = document.getElementById("screen");
  if (screenEl) {
    btn = document.createElement("button");
    btn.id = "sound-toggle";
    btn.type = "button";
    btn.textContent = label();
    btn.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
    btn.addEventListener("click", function () { toggleMute(); btn.blur(); });
    screenEl.appendChild(btn);
  }

  var api = {
    scene: scene, theme: theme, stopTheme: stopTheme, sfx: sfx, tension: tension,
    ambience: ambience, swell: swell, playFile: playFile, stopFile: stopFile,
    toggleMute: toggleMute, isMuted: function () { return muted; },
    isReady: function () { return !!ctx; }, // 最初の操作で音が起きたあとは true
    typeBlips: true, // 文字送りのピッという音。うるさければ false
    _setup: setup     // テスト用：OfflineAudioContext を差し込む
  };
  return api;
})();
