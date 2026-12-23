// movie.js — 第10章のポリゴンムービー（初期の家庭用ゲーム機くらいの低ポリ）
// 外部ライブラリなし。320x240 の画素バッファに自前で三角形を塗る。
// ・頂点は整数ピクセルに丸める（ガタつき）・Zバッファなし（奥から順に塗る）
// ・15bit色＋4x4ディザ・深さで霧・近すぎる面は切り取る
// file:// で動く。ES modules は使わない。
//
// 使い方：
//   var p = MOVIE.create("raid");   // "raid"（ロボットの群れ）または "wall"（壁〜データセンター）
//   毎フレーム p.update(dt秒); p.draw(ctx);   // ctx は 320x240 の 2D コンテキスト
//   p.onLine = function (line) {...}  // 台本の行が来たとき { who, text, audio }
//   p.onCue  = function (name, opt) {...}  // 効果音のきっかけ。name は movie-sfx.js の名前、opt は { vol, pitch }
//   p.done   … 最後まで再生したら true
//   p.seek(t) … t 秒へ飛ぶ（最初から早送りし直す）
var MOVIE = (function () {
  "use strict";

  var W = 320, H = 240;

  // ---------- 行列 ----------
  function ident() { return [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]; }
  function mul(a, b) {
    var r = new Array(16);
    for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) {
      r[i*4+j] = a[i*4]*b[j] + a[i*4+1]*b[4+j] + a[i*4+2]*b[8+j] + a[i*4+3]*b[12+j];
    }
    return r;
  }
  function T(x, y, z) { return [1,0,0,x, 0,1,0,y, 0,0,1,z, 0,0,0,1]; }
  function S(x, y, z) { return [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1]; }
  function RX(a) { var c = Math.cos(a), s = Math.sin(a); return [1,0,0,0, 0,c,-s,0, 0,s,c,0, 0,0,0,1]; }
  function RY(a) { var c = Math.cos(a), s = Math.sin(a); return [c,0,s,0, 0,1,0,0, -s,0,c,0, 0,0,0,1]; }
  function RZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c,-s,0,0, s,c,0,0, 0,0,1,0, 0,0,0,1]; }
  function R(rx, ry, rz) { return mul(RY(ry || 0), mul(RX(rx || 0), RZ(rz || 0))); }
  function apply(m, p) {
    return [m[0]*p[0]+m[1]*p[1]+m[2]*p[2]+m[3], m[4]*p[0]+m[5]*p[1]+m[6]*p[2]+m[7], m[8]*p[0]+m[9]*p[1]+m[10]*p[2]+m[11]];
  }
  function sub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
  function cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
  function dot(a, b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function hex(c) { return [parseInt(c.substr(1, 2), 16), parseInt(c.substr(3, 2), 16), parseInt(c.substr(5, 2), 16)]; }

  // 決まった乱数（毎回同じ映像になる）
  var seed = 1;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function rr(a, b) { return a + (b - a) * rnd(); }

  // ---------- メッシュ ----------
  // 面の向きを自動で外向きにそろえる（凸の形だけ）
  function fixWinding(m) {
    if (m.dbl) return m;
    var c = [0, 0, 0];
    m.v.forEach(function (p) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; });
    c = [c[0] / m.v.length, c[1] / m.v.length, c[2] / m.v.length];
    m.f.forEach(function (f, i) {
      var a = m.v[f[0]], b = m.v[f[1]], d = m.v[f[2]];
      var n = cross(sub(b, a), sub(d, a));
      var fc = [0, 0, 0];
      f.forEach(function (k) { fc[0] += m.v[k][0]; fc[1] += m.v[k][1]; fc[2] += m.v[k][2]; });
      fc = [fc[0] / f.length, fc[1] / f.length, fc[2] / f.length];
      if (dot(n, sub(fc, c)) < 0) m.f[i] = f.slice().reverse();
    });
    return m;
  }
  // 箱。seg を増やすと各面が格子になる（ワイヤーフレーム用）
  function box(w, h, d, ox, oy, oz, seg) {
    seg = seg || 1;
    var v = [], f = [];
    var hw = w / 2, hh = h / 2, hd = d / 2;
    ox = ox || 0; oy = oy || 0; oz = oz || 0;
    // 6面それぞれ格子を作る
    function face(o, u, vv) {
      var base = v.length;
      for (var j = 0; j <= seg; j++) for (var i = 0; i <= seg; i++) {
        var a = i / seg * 2 - 1, b = j / seg * 2 - 1;
        v.push([o[0] + u[0]*a + vv[0]*b + ox, o[1] + u[1]*a + vv[1]*b + oy, o[2] + u[2]*a + vv[2]*b + oz]);
      }
      for (j = 0; j < seg; j++) for (i = 0; i < seg; i++) {
        var k = base + j * (seg + 1) + i;
        f.push([k, k + 1, k + seg + 2, k + seg + 1]);
      }
    }
    face([0, 0, hd], [hw, 0, 0], [0, hh, 0]);
    face([0, 0, -hd], [hw, 0, 0], [0, hh, 0]);
    face([hw, 0, 0], [0, 0, hd], [0, hh, 0]);
    face([-hw, 0, 0], [0, 0, hd], [0, hh, 0]);
    face([0, hh, 0], [hw, 0, 0], [0, 0, hd]);
    face([0, -hh, 0], [hw, 0, 0], [0, 0, hd]);
    return fixWinding({ v: v, f: f });
  }
  // 上と下で太さが違う箱（スカート、コート、胴）
  function taper(wTop, wBot, h, dTop, dBot, oy, seg) {
    var m = box(1, h, 1, 0, 0, 0, seg);
    m.v = m.v.map(function (p) {
      var t = (p[1] + h / 2) / h; // 0=下 1=上
      return [p[0] * lerp(wBot, wTop, t), p[1] + (oy || 0), p[2] * lerp(dBot, dTop, t)];
    });
    return fixWinding(m);
  }
  function cyl(r, h, n, oy, rTop) {
    var v = [], f = [], i;
    rTop = rTop == null ? r : rTop;
    for (i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2;
      v.push([Math.cos(a) * r, (oy || 0) - h / 2, Math.sin(a) * r]);
      v.push([Math.cos(a) * rTop, (oy || 0) + h / 2, Math.sin(a) * rTop]);
    }
    var top = [], bot = [];
    for (i = 0; i < n; i++) {
      var j = (i + 1) % n;
      f.push([i*2, j*2, j*2+1, i*2+1]);
      bot.push(i * 2); top.push(i * 2 + 1);
    }
    f.push(bot); f.push(top);
    return fixWinding({ v: v, f: f });
  }
  function sphere(rx, ry, rz, lat, lon, oy) {
    var v = [], f = [], i, j;
    for (j = 1; j < lat; j++) for (i = 0; i < lon; i++) {
      var th = j / lat * Math.PI, ph = i / lon * Math.PI * 2;
      v.push([Math.sin(th) * Math.cos(ph) * rx, Math.cos(th) * ry + (oy || 0), Math.sin(th) * Math.sin(ph) * rz]);
    }
    var top = v.length; v.push([0, ry + (oy || 0), 0]);
    var bot = v.length; v.push([0, -ry + (oy || 0), 0]);
    for (j = 0; j < lat - 2; j++) for (i = 0; i < lon; i++) {
      var a = j * lon + i, b = j * lon + (i + 1) % lon;
      f.push([a, b, b + lon, a + lon]);
    }
    for (i = 0; i < lon; i++) {
      f.push([top, (i + 1) % lon, i]);
      var o = (lat - 2) * lon;
      f.push([bot, o + i, o + (i + 1) % lon]);
    }
    return fixWinding({ v: v, f: f });
  }
  // 平たい板（両面）。法線は +z
  function quad(w, h, ox, oy, oz) {
    return { v: [[-w/2+(ox||0), -h/2+(oy||0), oz||0], [w/2+(ox||0), -h/2+(oy||0), oz||0], [w/2+(ox||0), h/2+(oy||0), oz||0], [-w/2+(ox||0), h/2+(oy||0), oz||0]], f: [[0,1,2,3]], dbl: true };
  }
  // 正多角形の板（両面）。眼窩など
  function ngon(rx, ry, n, ox, oy, oz, rot) {
    var v = [], f = [];
    for (var i = 0; i < n; i++) { var a = (rot || 0) + i / n * Math.PI * 2; v.push([ox + Math.cos(a) * rx, oy + Math.sin(a) * ry, oz]); f.push(i); }
    return { v: v, f: [f], dbl: true };
  }
  function tri(p0, p1, p2) { return { v: [p0, p1, p2], f: [[0, 1, 2]], dbl: true }; }

  // ---------- 描画エンジン ----------
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function Renderer() {
    this.cv = document.createElement("canvas");
    this.cv.width = W; this.cv.height = H;
    this.cx = this.cv.getContext("2d");
    this.img = this.cx.createImageData(W, H);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.polys = [];
    this.lines = [];
  }
  Renderer.prototype.setCamera = function (eye, target, fov, roll) {
    var f = norm(sub(target, eye));
    var up = [Math.sin(roll || 0), Math.cos(roll || 0), 0];
    var r = norm(cross(f, up));
    var u = cross(r, f);
    this.eye = eye; this.cf = f; this.cr = r; this.cu = u;
    this.focal = (W / 2) / Math.tan((fov || 60) * Math.PI / 360);
  };
  Renderer.prototype.toView = function (p) {
    var d = sub(p, this.eye);
    return [dot(d, this.cr), dot(d, this.cu), dot(d, this.cf)];
  };
  Renderer.prototype.proj = function (v) {
    return [Math.round(W / 2 + v[0] / v[2] * this.focal), Math.round(H / 2 - v[1] / v[2] * this.focal)];
  };
  // env: { fog:[r,g,b], fogNear, fogFar, amb, sun:[x,y,z], sunCol, lights:[{p,c,r}] }
  Renderer.prototype.begin = function (env) { this.env = env; this.polys.length = 0; this.lines.length = 0; };
  // obj: { mesh, m(行列), col:"#rrggbb", emit:bool, wire:"#rrggbb"|null, bias }
  Renderer.prototype.add = function (mesh, m, col, opt) {
    opt = opt || {};
    var env = this.env, self = this;
    var base = typeof col === "string" ? hex(col) : col;
    var wire = opt.wire ? (typeof opt.wire === "string" ? hex(opt.wire) : opt.wire) : null;
    var wv = mesh.v.map(function (p) { return apply(m, p); });
    var NEAR = 0.06;
    mesh.f.forEach(function (fc) {
      var w0 = wv[fc[0]], w1 = wv[fc[1]], w2 = wv[fc[2]];
      var n = cross(sub(w1, w0), sub(w2, w0));
      if (!mesh.dbl && dot(n, sub(w0, self.eye)) >= 0) return;   // 裏向きは捨てる
      n = norm(n);
      // 明るさ（面ごとに1色）
      var c;
      var cen = [0, 0, 0];
      fc.forEach(function (k) { cen[0] += wv[k][0]; cen[1] += wv[k][1]; cen[2] += wv[k][2]; });
      cen = [cen[0] / fc.length, cen[1] / fc.length, cen[2] / fc.length];
      if (opt.emit) {
        c = base.slice();
      } else {
        var nn = mesh.dbl && dot(n, sub(w0, self.eye)) > 0 ? [-n[0], -n[1], -n[2]] : n;
        var li = env.amb + env.sunK * Math.max(0, -dot(nn, env.sun));
        var lr = li, lg = li, lb = li;
        (env.lights || []).forEach(function (L) {
          var d = sub(L.p, cen), dist = Math.sqrt(dot(d, d));
          var k = Math.max(0, 1 - dist / L.r) * Math.max(0.25, dot(nn, norm(d)));
          lr += L.c[0] * k; lg += L.c[1] * k; lb += L.c[2] * k;
        });
        c = [base[0] * lr, base[1] * lg, base[2] * lb];
      }
      // 視点座標へ、手前で切る
      var vs = fc.map(function (k) { return self.toView(wv[k]); });
      vs = clipNear(vs, NEAR);
      if (vs.length < 3) return;
      var z = 0;
      vs.forEach(function (q) { z += q[2]; });
      z /= vs.length;
      var fg = clamp((z - env.fogNear) / (env.fogFar - env.fogNear), 0, 1) * (opt.emit ? 0.55 : 1);
      c = [lerp(c[0], env.fog[0], fg), lerp(c[1], env.fog[1], fg), lerp(c[2], env.fog[2], fg)];
      var wc = null;
      if (wire) {
        var wf = fg * 0.8;
        wc = [lerp(wire[0], env.fog[0], wf), lerp(wire[1], env.fog[1], wf), lerp(wire[2], env.fog[2], wf)];
      }
      self.polys.push({ s: vs.map(function (q) { return self.proj(q); }), z: z - (opt.bias || 0), c: c, w: wc, nofill: !!opt.nofill });
    });
  };
  // 線（輪っか・亀裂・ワイヤー）は最後に上から描く
  Renderer.prototype.line3 = function (a, b, col) {
    var va = this.toView(a), vb = this.toView(b);
    var NEAR = 0.06;
    if (va[2] < NEAR && vb[2] < NEAR) return;
    if (va[2] < NEAR) va = lerp3(vb, va, (vb[2] - NEAR) / (vb[2] - va[2]));
    if (vb[2] < NEAR) vb = lerp3(va, vb, (va[2] - NEAR) / (va[2] - vb[2]));
    this.lines.push({ a: this.proj(va), b: this.proj(vb), c: typeof col === "string" ? hex(col) : col });
  };
  Renderer.prototype.point3 = function (p, col, size) {
    var v = this.toView(p);
    if (v[2] < 0.1) return;
    var s = Math.max(1, Math.round(size * this.focal / v[2]));
    var q = this.proj(v);
    var e = this.env;
    var fg = clamp((v[2] - e.fogNear) / (e.fogFar - e.fogNear), 0, 1) * 0.7;
    var c = typeof col === "string" ? hex(col) : col;
    this.polys.push({ pt: true, x: q[0], y: q[1], r: s, z: v[2] - 0.05, c: [lerp(c[0], e.fog[0], fg), lerp(c[1], e.fog[1], fg), lerp(c[2], e.fog[2], fg)] });
  };
  function clipNear(vs, near) {
    var out = [];
    for (var i = 0; i < vs.length; i++) {
      var a = vs[i], b = vs[(i + 1) % vs.length];
      var ain = a[2] >= near, bin = b[2] >= near;
      if (ain) out.push(a);
      if (ain !== bin) out.push(lerp3(a, b, (near - a[2]) / (b[2] - a[2])));
    }
    return out;
  }
  Renderer.prototype.end = function (ctx, post) {
    var buf = this.buf, env = this.env, i;
    // 背景（霧の色）
    var bgc = env.bg || env.fog, pat = [];
    for (i = 0; i < 16; i++) pat.push(pack(bgc, i & 3, i >> 2));
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) buf[y * W + x] = pat[((y & 3) << 2) | (x & 3)];
    // 奥から順に
    this.polys.sort(function (a, b) { return b.z - a.z; });
    for (i = 0; i < this.polys.length; i++) {
      var p = this.polys[i];
      if (p.pt) { fillRect(buf, p.x - (p.r >> 1), p.y - (p.r >> 1), p.r, p.r, p.c); continue; }
      if (!p.nofill) for (var k = 1; k < p.s.length - 1; k++) fillTri(buf, p.s[0], p.s[k], p.s[k + 1], p.c);
      if (p.w) for (k = 0; k < p.s.length; k++) drawLine(buf, p.s[k], p.s[(k + 1) % p.s.length], p.w);
    }
    for (i = 0; i < this.lines.length; i++) drawLine(buf, this.lines[i].a, this.lines[i].b, this.lines[i].c);
    if (post) post(buf);
    this.cx.putImageData(this.img, 0, 0);
    ctx.drawImage(this.cv, 0, 0);
  };
  function pack(c, x, y) {
    var d = BAYER[(y & 3) * 4 + (x & 3)] / 2 - 4;   // -4..+3.5
    var r = clamp(c[0] + d, 0, 255) & 0xF8, g = clamp(c[1] + d, 0, 255) & 0xF8, b = clamp(c[2] + d, 0, 255) & 0xF8;
    return (255 << 24) | (b << 16) | (g << 8) | r;
  }
  function fillRect(buf, x0, y0, w, h, c) {
    for (var y = Math.max(0, y0); y < Math.min(H, y0 + h); y++)
      for (var x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) buf[y * W + x] = pack(c, x, y);
  }
  function fillTri(buf, a, b, c, col) {
    var area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (area === 0) return;
    if (area < 0) { var t = b; b = c; c = t; }
    var minX = Math.max(0, Math.min(a[0], b[0], c[0])), maxX = Math.min(W - 1, Math.max(a[0], b[0], c[0]));
    var minY = Math.max(0, Math.min(a[1], b[1], c[1])), maxY = Math.min(H - 1, Math.max(a[1], b[1], c[1]));
    if (minX > maxX || minY > maxY) return;
    // 辺関数
    var A0 = a[1] - b[1], B0 = b[0] - a[0];
    var A1 = b[1] - c[1], B1 = c[0] - b[0];
    var A2 = c[1] - a[1], B2 = a[0] - c[0];
    var r = col[0], g = col[1], bl = col[2];
    for (var y = minY; y <= maxY; y++) {
      var e0 = (minX - a[0]) * A0 * -1 + 0, e1, e2;
      // そのまま計算（数が少ないので素直に）
      e0 = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (minX - a[0]);
      e1 = (c[0] - b[0]) * (y - b[1]) - (c[1] - b[1]) * (minX - b[0]);
      e2 = (a[0] - c[0]) * (y - c[1]) - (a[1] - c[1]) * (minX - c[0]);
      var row = y * W, by = (y & 3) * 4;
      for (var x = minX; x <= maxX; x++) {
        if (e0 >= 0 && e1 >= 0 && e2 >= 0) {
          var d = BAYER[by + (x & 3)] / 2 - 4;
          var R1 = r + d, G1 = g + d, B1b = bl + d;
          R1 = R1 < 0 ? 0 : R1 > 255 ? 255 : R1; G1 = G1 < 0 ? 0 : G1 > 255 ? 255 : G1; B1b = B1b < 0 ? 0 : B1b > 255 ? 255 : B1b;
          buf[row + x] = (255 << 24) | ((B1b & 0xF8) << 16) | ((G1 & 0xF8) << 8) | (R1 & 0xF8);
        }
        e0 += A0; e1 += A1; e2 += A2;
      }
    }
    void B0; void B1; void B2;
  }
  function drawLine(buf, a, b, c) {
    var x0 = a[0], y0 = a[1], x1 = b[0], y1 = b[1];
    var dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
    var n = 0;
    if (dx > 4000 || -dy > 4000) return;
    var px = pack(c, 0, 0);
    for (;;) {
      if (x0 >= 0 && x0 < W && y0 >= 0 && y0 < H) buf[y0 * W + x0] = px;
      if (x0 === x1 && y0 === y1) break;
      var e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
      if (++n > 3000) break;
    }
  }

  // ---------- 部品で組んだ人形 ----------
  // parts: { name: { mesh, col, off:[x,y,z], rot:[x,y,z], parent, emit, wire } }
  function Rig(parts, order) { this.parts = parts; this.order = order; this.pos = [0, 0, 0]; this.yaw = 0; this.tilt = 0; this.hipY = 0.9; this.drop = 0; this.hidden = {}; }
  Rig.prototype.rootM = function () {
    return mul(T(this.pos[0], this.pos[1] + this.drop, this.pos[2]), mul(RY(this.yaw), mul(T(0, this.hipY, 0), mul(RX(this.tilt), T(0, -this.hipY, 0)))));
  };
  Rig.prototype.partM = function (name) {
    var p = this.parts[name];
    var m = mul(T(p.off[0], p.off[1], p.off[2]), R(p.rot[0], p.rot[1], p.rot[2]));
    return p.parent ? mul(this.partM(p.parent), m) : mul(this.rootM(), m);
  };
  Rig.prototype.draw = function (rd) {
    var self = this;
    this.order.forEach(function (name) {
      if (self.hidden[name]) return;
      var p = self.parts[name];
      if (!p.mesh) return;
      var col = typeof p.col === "function" ? p.col() : p.col;
      rd.add(p.mesh, self.partM(name), col, { emit: p.emit, wire: p.wire, bias: p.bias, nofill: p.nofill });
    });
  };
  function P(mesh, col, off, parent, extra) {
    var o = { mesh: mesh, col: col, off: off || [0, 0, 0], rot: [0, 0, 0], parent: parent || null };
    for (var k in extra || {}) o[k] = extra[k];
    return o;
  }

  // 外れて飛ぶ破片
  function Debris(mesh, m, col, v, w, opt) {
    this.mesh = mesh; this.col = col; this.opt = opt || {};
    this.p = [m[3], m[7], m[11]];
    this.R = m.slice(); this.R[3] = 0; this.R[7] = 0; this.R[11] = 0;
    this.v = v; this.w = w; this.rest = false;
  }
  Debris.prototype.step = function (dt) {
    if (this.rest) return;
    this.v[1] -= 9.8 * dt;
    this.p[0] += this.v[0] * dt; this.p[1] += this.v[1] * dt; this.p[2] += this.v[2] * dt;
    this.R = mul(R(this.w[0] * dt, this.w[1] * dt, this.w[2] * dt), this.R);
    var floor = this.opt.floor != null ? this.opt.floor : 0.06;
    if (this.p[1] < floor) {
      if (this.v[1] < -1.2) this.hit = Math.min(1, -this.v[1] / 7);   // 床に当たった強さ（音用）
      this.p[1] = floor;
      this.v[1] *= -0.28; this.v[0] *= 0.6; this.v[2] *= 0.6;
      this.w = [this.w[0] * 0.5, this.w[1] * 0.5, this.w[2] * 0.5];
      if (Math.abs(this.v[1]) < 0.4 && Math.abs(this.v[0]) + Math.abs(this.v[2]) < 0.2) this.rest = true;
    }
  };
  Debris.prototype.draw = function (rd) {
    rd.add(this.mesh, mul(T(this.p[0], this.p[1], this.p[2]), this.R), this.col, this.opt);
  };

  // ---------- キャラクター ----------
  var SKIN = "#e8c9ad", SUIT = "#e9eef2", HAIR = "#1b1a22", GOLD = "#f0d77a";
  function makeSmith() {
    var parts = {
      hips: P(taper(0.30, 0.42, 0.42, 0.20, 0.26, -0.18), SUIT, [0, 0.9, 0]),           // ひざ丈のスカート
      body: P(taper(0.34, 0.28, 0.46, 0.2, 0.18, 0.23), SUIT, [0, 0, 0], "hips"),
      neck: P(box(0.08, 0.08, 0.08, 0, 0.04, 0), SKIN, [0, 0.46, 0], "body"),
      head: P(box(0.19, 0.23, 0.2, 0, 0.12, 0), SKIN, [0, 0.07, 0], "neck"),
      hairTop: P(box(0.22, 0.09, 0.23, 0, 0.23, -0.01), HAIR, [0, 0, 0], "head", { bias: 0.015 }),
      hairBack: P(box(0.24, 0.27, 0.06, 0, 0.1, -0.115), HAIR, [0, 0, 0], "head", { bias: 0.02 }),
      hairLong: P(box(0.23, 0.4, 0.05, 0, -0.22, -0.12), HAIR, [0, 0, 0], "hairBack", { bias: 0.015 }),   // 肩甲骨まで垂れる長い黒髪
      hairL: P(box(0.04, 0.34, 0.16, 0.115, 0.05, -0.02), HAIR, [0, 0, 0], "head", { bias: 0.015 }),
      hairR: P(box(0.04, 0.34, 0.16, -0.115, 0.05, -0.02), HAIR, [0, 0, 0], "head", { bias: 0.015 }),
      eyeL: P(quad(0.035, 0.018, 0.045, 0.13, 0.101), GOLD, [0, 0, 0], "head", { emit: true, bias: 0.02 }),
      eyeR: P(quad(0.035, 0.018, -0.045, 0.13, 0.101), GOLD, [0, 0, 0], "head", { emit: true, bias: 0.02 }),
      armL: P(box(0.075, 0.26, 0.08, 0, -0.13, 0), SUIT, [0.21, 0.4, 0], "body"),
      foreL: P(box(0.06, 0.3, 0.065, 0, -0.15, 0), SKIN, [0, -0.26, 0], "armL"),
      armR: P(box(0.075, 0.26, 0.08, 0, -0.13, 0), SUIT, [-0.21, 0.4, 0], "body"),
      foreR: P(box(0.06, 0.3, 0.065, 0, -0.15, 0), SKIN, [0, -0.26, 0], "armR"),
      palm: P(box(0.08, 0.09, 0.03, 0, -0.04, 0), SKIN, [0, -0.3, 0], "foreR"),
      legL: P(box(0.085, 0.5, 0.09, 0, -0.25, 0), SKIN, [0.09, 0.9, 0]),
      legR: P(box(0.085, 0.5, 0.09, 0, -0.25, 0), SKIN, [-0.09, 0.9, 0]),
      footL: P(box(0.08, 0.05, 0.16, 0, -0.03, 0.03), SKIN, [0, -0.5, 0], "legL"),
      footR: P(box(0.08, 0.05, 0.16, 0, -0.03, 0.03), SKIN, [0, -0.5, 0], "legR")
    };
    var rig = new Rig(parts, ["legL", "legR", "footL", "footR", "hips", "body", "neck", "head", "hairTop", "hairBack", "hairLong", "hairL", "hairR", "eyeL", "eyeR", "armL", "foreL", "armR", "foreR", "palm"]);
    rig.walk = function (ph, amt) {
      var s = Math.sin(ph) * amt;
      parts.legL.rot[0] = s * 0.5; parts.legR.rot[0] = -s * 0.5;
      parts.armL.rot[0] = -s * 0.35;
      if (!rig.reaching) parts.armR.rot[0] = s * 0.35;
      parts.hairBack.rot[0] = 0.08 + Math.abs(s) * 0.06;
      rig.drop = -Math.abs(Math.cos(ph)) * 0.015 * amt;
    };
    // 右手をかざす（0〜1）
    rig.reach = function (k) {
      rig.reaching = k > 0;
      parts.armR.rot[0] = lerp(0, -1.5, k);
      parts.armR.rot[2] = lerp(0, -0.12, k);
      parts.foreR.rot[0] = lerp(0, -0.05, k);
      parts.palm.rot[0] = lerp(0, 1.45, k);
    };
    rig.palmPos = function () { return apply(rig.partM("palm"), [0, -0.05, 0.03]); };
    return rig;
  }

  var BOT = "#7d848c", BOT_D = "#4d535a", VISOR = "#3dc8ff";
  function makeBot() {
    var parts = {
      body: P(taper(0.5, 0.4, 0.62, 0.32, 0.28, 0), BOT, [0, 1.25, 0]),
      belly: P(box(0.3, 0.2, 0.24), BOT_D, [0, -0.38, 0], "body"),
      head: P(box(0.3, 0.26, 0.28, 0, 0.13, 0), BOT, [0, 0.33, 0], "body"),
      visor: P(quad(0.24, 0.06, 0, 0.14, 0.141), VISOR, [0, 0, 0], "head", { emit: true, bias: 0.02 }),
      ant: P(box(0.025, 0.24, 0.025, 0, 0.12, 0), BOT_D, [0.09, 0.26, 0], "head"),
      antTip: P(box(0.05, 0.05, 0.05), VISOR, [0, 0.25, 0], "ant", { emit: true }),
      armL: P(box(0.12, 0.42, 0.13, 0, -0.21, 0), BOT_D, [0.32, 0.24, 0], "body"),
      handL: P(box(0.14, 0.14, 0.14, 0, -0.06, 0), BOT, [0, -0.42, 0], "armL"),
      armR: P(box(0.12, 0.42, 0.13, 0, -0.21, 0), BOT_D, [-0.32, 0.24, 0], "body"),
      handR: P(box(0.14, 0.14, 0.14, 0, -0.06, 0), BOT, [0, -0.42, 0], "armR"),
      legL: P(box(0.15, 0.72, 0.16, 0, -0.36, 0), BOT_D, [0.13, 0.84, 0]),
      legR: P(box(0.15, 0.72, 0.16, 0, -0.36, 0), BOT_D, [-0.13, 0.84, 0]),
      footL: P(box(0.18, 0.08, 0.26, 0, -0.04, 0.04), BOT, [0, -0.72, 0], "legL"),
      footR: P(box(0.18, 0.08, 0.26, 0, -0.04, 0.04), BOT, [0, -0.72, 0], "legR")
    };
    var rig = new Rig(parts, ["legL", "legR", "footL", "footR", "body", "belly", "head", "visor", "ant", "antTip", "armL", "handL", "armR", "handR"]);
    rig.hipY = 0.84;
    rig.dead = false; rig.visorOn = 1;
    parts.visor.col = function () { return rig.visorOn > 0.5 ? VISOR : "#0a1418"; };
    parts.antTip.col = function () { return rig.visorOn > 0.5 ? VISOR : "#0a1418"; };
    return rig;
  }

  var CY = "#3dc8ff", CY_HI = "#b0efff", CY_FILL = "#06121a";
  function makeChappy() {
    var wire = { wire: CY };
    var parts = {
      coat: P(taper(0.5, 0.66, 1.15, 0.3, 0.42, 0, 3), CY_FILL, [0, 0.62, 0], null, wire),            // ロングコート
      collarL: P(box(0.08, 0.2, 0.1, 0, 0, 0, 1), CY_FILL, [0.15, 0.62, 0.12], "coat", { wire: CY_HI }),
      collarR: P(box(0.08, 0.2, 0.1, 0, 0, 0, 1), CY_FILL, [-0.15, 0.62, 0.12], "coat", { wire: CY_HI }),
      armL: P(box(0.13, 0.62, 0.14, 0, -0.31, 0, 2), CY_FILL, [0.31, 0.5, 0], "coat", wire),
      armR: P(box(0.13, 0.62, 0.14, 0, -0.31, 0, 2), CY_FILL, [-0.31, 0.5, 0], "coat", wire),
      legL: P(box(0.12, 0.2, 0.13, 0, -0.1, 0, 1), CY_FILL, [0.12, -0.58, 0], "coat", wire),
      legR: P(box(0.12, 0.2, 0.13, 0, -0.1, 0, 1), CY_FILL, [-0.12, -0.58, 0], "coat", wire),
      neck: P(cyl(0.05, 0.1, 6, 0.05), CY_FILL, [0, 0.58, 0], "coat", wire),
      skull: P(sphere(0.125, 0.14, 0.135, 6, 10, 0.15), CY_FILL, [0, 0.08, 0], "neck", wire),          // 頭蓋
      cheek: P(taper(0.19, 0.13, 0.06, 0.19, 0.15, 0.045, 1), CY_FILL, [0, 0, 0.01], "skull", wire),    // 頬骨〜上あご
      jaw: P(taper(0.13, 0.075, 0.06, 0.15, 0.1, -0.025, 1), CY_FILL, [0, 0, 0.012], "skull", wire),     // 細い下あご
      sockL: P(ngon(0.034, 0.03, 6, 0.046, 0.158, 0.136, 0.3), "#000000", [0, 0, 0], "skull", { bias: 0.03, wire: CY_HI }),
      sockR: P(ngon(0.034, 0.03, 6, -0.046, 0.158, 0.136, -0.3), "#000000", [0, 0, 0], "skull", { bias: 0.03, wire: CY_HI }),
      nose: P(tri([0, 0.112, 0.143], [0.016, 0.078, 0.141], [-0.016, 0.078, 0.141]), "#000000", [0, 0, 0], "skull", { bias: 0.03, wire: CY }),
      eyeL: P(quad(0.012, 0.012, 0.046, 0.155, 0.139), CY_HI, [0, 0, 0], "skull", { emit: true, bias: 0.05 }),
      eyeR: P(quad(0.012, 0.012, -0.046, 0.155, 0.139), CY_HI, [0, 0, 0], "skull", { emit: true, bias: 0.05 }),
      crown: P(cyl(0.12, 0.13, 8, 0.0, 0.105), CY_FILL, [0, 0.29, -0.005], "skull", { wire: CY }),      // 探偵帽
      brim: P(cyl(0.22, 0.015, 10, 0), CY_FILL, [0, 0.23, -0.005], "skull", { wire: CY_HI })
    };
    // 歯（上下2列、ひとつずつ小さな箱）
    var order = ["legL", "legR", "coat", "armL", "armR", "collarL", "collarR", "neck", "skull", "cheek", "jaw"];
    var tooth = box(0.018, 0.022, 0.016, 0, 0, 0, 1);
    for (var ti = 0; ti < 6; ti++) {
      parts["tu" + ti] = P(tooth, CY_FILL, [(ti - 2.5) * 0.02, 0.05, 0.112], "skull", { wire: CY_HI, bias: 0.02 });
      parts["td" + ti] = P(tooth, CY_FILL, [(ti - 2.5) * 0.019, 0.026, 0.104], "skull", { wire: CY, bias: 0.02 });
      order.push("tu" + ti, "td" + ti);
    }
    order.push("sockL", "sockR", "nose", "eyeL", "eyeR", "brim", "crown");
    var rig = new Rig(parts, order);
    rig.hipY = 0.62;
    rig.eyes = 0;
    parts.eyeL.col = function () { return rig.eyes > 0.5 ? CY_HI : "#000000"; };
    parts.eyeR.col = parts.eyeL.col;
    return rig;
  }

  // ---------- 舞台 ----------
  function Prop(mesh, m, col, opt) { this.mesh = mesh; this.m = m; this.col = col; this.opt = opt || {}; }
  Prop.prototype.draw = function (rd) {
    var c = typeof this.col === "function" ? this.col() : this.col;
    rd.add(this.mesh, this.m, c, this.opt);
  };
  var TILE = box(1, 0.02, 1, 0, -0.01, 0);
  function floorTiles(list, x0, x1, z0, z1, ca, cb) {
    for (var z = z0; z < z1; z++) for (var x = x0; x < x1; x++)
      list.push(new Prop(TILE, T(x + 0.5, 0, z + 0.5), ((x + z) & 1) ? ca : cb));
  }

  // 帝国の通路（ロボット工場の出荷通路）
  function buildCorridor(st, zEnd) {
    floorTiles(st.props, -5, 5, -4, zEnd, "#3a3d42", "#33363b");
    var wallM = box(0.3, 4.2, 2, 0, 2.1, 0);
    var pillar = box(0.5, 4.4, 0.5, 0, 2.2, 0);
    var lamp = box(0.12, 0.06, 1.6, 0, 0, 0);
    for (var z = -4; z < zEnd; z += 2) {
      st.props.push(new Prop(wallM, T(5.15, 0, z + 1), "#2a2e34"));
      st.props.push(new Prop(wallM, T(-5.15, 0, z + 1), "#2a2e34"));
      if ((z / 2) % 2 === 0) {
        st.props.push(new Prop(pillar, T(4.75, 0, z + 1), "#4a4f56"));
        st.props.push(new Prop(pillar, T(-4.75, 0, z + 1), "#4a4f56"));
      }
      st.props.push(new Prop(lamp, T(2.2, 4.1, z + 1), "#cfe8f0", { emit: true }));
      st.props.push(new Prop(lamp, T(-2.2, 4.1, z + 1), "#cfe8f0", { emit: true }));
      // 壁の注意線
      st.props.push(new Prop(box(0.02, 0.12, 1.9), T(-4.99, 0.9, z + 1), "#9a7a2a"));
      st.props.push(new Prop(box(0.02, 0.12, 1.9), T(4.99, 0.9, z + 1), "#9a7a2a"));
    }
    var ceil = box(10.6, 0.2, 2, 0, 0, 0);
    for (z = -4; z < zEnd; z += 2) st.props.push(new Prop(ceil, T(0, 4.3, z + 1), "#1c1f24"));
  }

  // データセンター（古いサーバーの林）
  function buildDatacenter(st, z0) {
    floorTiles(st.props, -8, 8, z0, z0 + 30, "#1d242c", "#192027");
    var rack = box(0.9, 2.3, 1.0, 0, 1.15, 0, 3);
    var led = quad(0.06, 0.035);
    st.leds = [];
    function rackAt(x, z, face) {
      st.props.push(new Prop(rack, T(x, 0, z), "#2e3743"));
      for (var r = 0; r < 7; r++) for (var c = 0; c < 2; c++) {
        var phase = rnd() * 10, speed = rr(0.6, 3.2), colr = rnd() < 0.7 ? "#4dffb0" : (rnd() < 0.5 ? "#3dc8ff" : "#ffb347");
        var m = mul(T(x + face * 0.452, 0.5 + r * 0.25, z - 0.25 + c * 0.5), RY(face * Math.PI / 2));
        st.leds.push({ m: m, phase: phase, speed: speed, col: colr });
      }
    }
    for (var z = z0 + 3; z < z0 + 22; z += 1.1) {
      rackAt(2.2, z, -1); rackAt(-2.2, z, 1);
      rackAt(4.4, z, -1); rackAt(-4.4, z, 1);
    }
    // 奥のサーバーの壁（チャッピーが向かい合っている）
    var big = box(1.0, 1.0, 0.8, 0, 0.5, 0);
    for (var y = 0; y < 6; y++) for (var x = -7; x <= 7; x++) {
      st.props.push(new Prop(big, T(x, y * 1.0, z0 + 27), "#1a2129"));
      for (var k = 0; k < 4; k++) {
        st.leds.push({ m: mul(T(x - 0.3 + k * 0.2, y + 0.3 + (k & 1) * 0.35, z0 + 26.59), RY(Math.PI)), phase: rnd() * 10, speed: rr(0.4, 2.6), col: rnd() < 0.75 ? "#3dc8ff" : "#4dffb0" });
      }
    }
    st.ledMesh = led;
    // 天井のケーブル棚
    var tray = box(0.5, 0.08, 30, 0, 0, 0);
    st.props.push(new Prop(tray, T(1.1, 3.4, z0 + 15), "#2a3038"));
    st.props.push(new Prop(tray, T(-1.1, 3.4, z0 + 15), "#2a3038"));
  }
  function drawLeds(st, rd, t) {
    if (!st.leds) return;
    st.leds.forEach(function (L) {
      var on = Math.sin(t * L.speed * 6 + L.phase) > -0.2;
      rd.add(st.ledMesh, L.m, on ? L.col : "#0b1a14", { emit: true, bias: 0.2 });
    });
  }

  // 金色の波（スミスの手のひらから広がる輪）
  function drawRing(rd, c, r, y, col) {
    var n = 28;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2;
      rd.line3([c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r], [c[0] + Math.cos(b) * r, y, c[2] + Math.sin(b) * r], col);
    }
  }

  // ---------- パート（カット割り） ----------
  // lines: 台本の行（at 秒で窓に出す）。ref は data.js の CH10_SCENES の [場面, 番号]。
  // CH10_SCENES があれば文・話し手・audio はそちらを使う（台本の正本は data.js だけ）。
  // text / who / audio は試写ページ用の控え。audio は game.js の syncCh10Audio と同じ名前
  var PARTS = {
    raid: {
      dur: 15.5,
      lines: [
        { at: 2.6, ref: ["breakdown", 0], text: "スミスは破壊した。", audio: "hit" },
        { at: 6.6, ref: ["breakdown", 1], text: "腕を外した。", audio: "arm" },
        { at: 9.4, ref: ["breakdown", 2], text: "脚を折った。", audio: "leg" },
        { at: 12.0, ref: ["breakdown", 3], text: "通信を切った。", audio: "cut" }
      ],
      cues: [{ at: 1.0, name: "servo" }, { at: 1.15, name: "botstep" }, { at: 1.65, name: "botstep", vol: 0.9 }, { at: 2.15, name: "botstep", vol: 0.8 },
        { at: 2.2, name: "charge" }, { at: 6.2, name: "charge" }, { at: 9.0, name: "charge" }, { at: 11.6, name: "charge", vol: 0.8 }]
    },
    wall: {
      dur: 22.5,
      lines: [
        { at: 1.4, ref: ["wall", 0], text: "スミスは壁を突き破った。", audio: "wall" },
        { at: 3.6, ref: ["wall", 1], who: "elliot", text: "壁を最短経路に含めるな！" },
        { at: 6.0, ref: ["center", 0], text: "帝国の最深部。", audio: "center" },
        { at: 8.2, ref: ["center", 1], text: "古いデータセンター。" },
        { at: 10.6, ref: ["center", 2], text: "そこにチャッピー本体がいた。" },
        { at: 13.4, ref: ["center", 3], text: "ネットワークから切り離された、孤独な知性。" }
      ],
      cues: [{ at: 0.6, name: "charge" }, { at: 0.9, name: "crack" }, { at: 1.4, name: "blast" }, { at: 16.2, name: "turn" }, { at: 18.6, name: "eyes" }, { at: 19.12, name: "eyes", vol: 0.5, pitch: 1.2 }]
    }
  };

  function setupRaid(st) {
    seed = 7;
    buildCorridor(st, 26);
    st.smith = makeSmith();
    st.smith.pos = [0, 0, 0];
    st.bots = [];
    // 群れ：6列×5段＝30体、奥へ
    var rows = [[3.2, 5], [4.6, 7], [6.2, 7], [7.8, 7], [9.4, 7], [11.0, 7]];
    rows.forEach(function (rw, ri) {
      for (var i = 0; i < rw[1]; i++) {
        var b = makeBot();
        var x = (i - (rw[1] - 1) / 2) * 1.05 + rr(-0.12, 0.12);
        b.pos = [x, 0, rw[0] + rr(-0.15, 0.15)];
        b.yaw = Math.PI + rr(-0.15, 0.15);
        b.row = ri; b.idle = rnd() * 6;
        st.bots.push(b);
      }
    });
    st.rings = [];
  }

  // 部品を破片にして飛ばす
  function blast(st, rig, name, v, spin) {
    if (rig.hidden[name]) return;
    var p = rig.parts[name];
    var m = rig.partM(name);
    var col = typeof p.col === "function" ? p.col() : p.col;
    st.debris.push(new Debris(p.mesh, m, col, v, spin || [rr(-9, 9), rr(-9, 9), rr(-9, 9)], { emit: p.emit }));
    rig.hidden[name] = true;
    // 子もいっしょに
    for (var k in rig.parts) if (rig.parts[k].parent === name) blast(st, rig, k, [v[0] + rr(-0.6, 0.6), v[1] + rr(-0.4, 0.8), v[2] + rr(-0.6, 0.6)]);
  }
  function burstAll(st, rig, from, power) {
    var d = norm([rig.pos[0] - from[0], 0.0, rig.pos[2] - from[2]]);
    ["head", "armL", "armR", "body", "legL", "legR"].forEach(function (n) {
      blast(st, rig, n, [d[0] * power * rr(0.6, 1.3) + rr(-1, 1), rr(1.5, 4.5), d[2] * power * rr(0.6, 1.3)]);
    });
    rig.dead = true;
  }

  // スミスの足が床につくたびに足音
  function footstep(st, walking, vol) {
    var sg = Math.sin(st.walkPh || 0) >= 0;
    if (walking && st.lastSg != null && sg !== st.lastSg) st.cue("step", { vol: vol == null ? 1 : vol, pitch: rr(0.9, 1.1) });
    st.lastSg = sg;
  }

  function updateRaid(st, t, dt) {
    var sm = st.smith;
    // スミスはずっと前へ歩く（手をかざす時だけ止まる）
    var walking = !(t > 2.2 && t < 3.6) && !(t > 6.2 && t < 7.2) && !(t > 9.0 && t < 10.0) && !(t > 11.6 && t < 12.8);
    if (walking) sm.pos[2] += dt * 0.55;
    st.walkPh = (st.walkPh || 0) + dt * (walking ? 4.6 : 0);
    sm.walk(st.walkPh, walking ? 1 : 0.0);
    footstep(st, walking);
    // かざす
    var reachK = 0;
    [[2.2, 3.6], [6.2, 7.2], [9.0, 10.0], [11.6, 12.8]].forEach(function (w) {
      if (t > w[0] && t < w[1]) reachK = Math.max(reachK, ease((t - w[0]) / 0.3) * ease((w[1] - t) / 0.3));
    });
    sm.reach(reachK);

    // ロボット：待機のゆれ
    st.bots.forEach(function (b) {
      if (b.dead) return;
      b.idle += dt;
      if (!b.down) b.parts.head.rot[1] = Math.sin(b.idle * 0.9) * 0.15;
    });

    // 先頭のロボットが前へ出て腕を上げる
    if (t > 1.0 && t < 2.8) {
      st.bots.forEach(function (b) {
        if (b.row !== 0) return;
        b.pos[2] -= dt * 0.5;
        b.parts.armR.rot[0] = -ease((t - 1.0) / 1.2) * 2.2;
        b.parts.armL.rot[0] = -ease((t - 1.2) / 1.2) * 1.6;
      });
    }
    // 波の当たり判定（輪が届いた順に壊れる）
    st.rings.forEach(function (rg) {
      rg.r += dt * rg.speed;
      st.bots.forEach(function (b) {
        if (b.dead || rg.hit[b.__id]) return;
        if (rg.rows.indexOf(b.row) < 0) return;
        var dx = b.pos[0] - rg.c[0], dz = b.pos[2] - rg.c[2];
        if (Math.sqrt(dx * dx + dz * dz) < rg.r) { rg.hit[b.__id] = true; rg.fn(b, rg); }
      });
    });
    st.rings = st.rings.filter(function (rg) { return rg.r < 16; });

    st.debris.forEach(function (d) { d.step(dt); });

    // 脚を折られた体は落ちて倒れる
    st.bots.forEach(function (b) {
      if (b.falling) {
        b.fv = (b.fv || 0) + 9.8 * dt;
        b.drop = Math.max(-0.7, b.drop - b.fv * dt);
        if (b.drop <= -0.7 && !b.landed) { b.landed = true; st.cue("bodyfall", { pitch: rr(0.8, 1.2), vol: 0.8 }); }
        if (b.drop <= -0.7) { b.tilt = Math.min(1.35, b.tilt + dt * (1.2 + b.tilt * 3)); }
      }
      if (b.slump) {
        b.slump = Math.min(1, b.slump + dt * 1.2);
        b.parts.head.rot[0] = ease(b.slump) * 0.55;
        b.parts.armL.rot[0] = lerp(b.parts.armL.rot[0], 0, 0.06);
        b.parts.armR.rot[0] = lerp(b.parts.armR.rot[0], 0, 0.06);
        b.parts.armL.rot[2] = ease(b.slump) * 0.08; b.parts.armR.rot[2] = -ease(b.slump) * 0.08;
        b.tilt = ease(b.slump) * 0.12;
      }
    });
  }

  function raidEvents(st) {
    var id = 0;
    st.bots.forEach(function (b) { b.__id = id++; });
    function ring(rows, speed, fn) {
      return function () {
        var c = st.smith.palmPos();
        st.rings.push({ c: [c[0], 0, c[2]], y: c[1], r: 0.2, speed: speed, rows: rows, hit: {}, fn: fn });
        st.cue("wave");
        st.shake = 1;
      };
    }
    return [
      // ①破壊：先頭の5体が粉々に
      { at: 2.6, fn: ring([0], 7, function (b) { burstAll(st, b, st.smith.pos, 6); st.cue("shatter", { pitch: rr(0.85, 1.15) }); }) },
      // ②腕：2段目の腕がもげて飛ぶ
      { at: 6.6, fn: ring([1], 6, function (b) {
        var d = b.pos[0] - st.smith.pos[0] >= 0 ? 1 : -1;
        blast(st, b, "armL", [2.5 + rr(0, 1.5), rr(3, 5.5), rr(0.5, 2.5)]);
        blast(st, b, "armR", [-2.5 - rr(0, 1.5), rr(3, 5.5), rr(0.5, 2.5)]);
        b.parts.head.rot[0] = 0.2 * d;
        b.armless = true;
        st.cue("snap", { pitch: rr(0.85, 1.2) });
      }) },
      // ③脚：3〜4段目と、腕のない2段目の脚が折れて崩れ落ちる
      { at: 9.4, fn: ring([1, 2, 3], 6.5, function (b) {
        blast(st, b, "legL", [rr(1, 3), rr(0.5, 2), rr(-1, 1)]);
        blast(st, b, "legR", [-rr(1, 3), rr(0.5, 2), rr(-1, 1)]);
        b.falling = true; b.down = true;
        st.cue("snap", { pitch: rr(0.55, 0.75), vol: 0.9 });
      }) },
      // ④通信：残り全部のバイザーが消え、アンテナが折れて落ち、立ったまま止まる
      { at: 12.0, fn: ring([1, 2, 3, 4, 5], 5, function (b) {
        b.visorOn = 0;
        blast(st, b, "ant", [rr(-0.5, 0.5), rr(0.8, 1.6), rr(-0.5, 0.5)], [rr(-4, 4), 0, rr(-4, 4)]);
        if (!b.falling) b.slump = 0.01;
        st.cue("powerdown", { pitch: rr(0.8, 1.25), vol: 0.7 });
      }) }
    ];
  }

  function camRaid(st, t) {
    var sm = st.smith.pos;
    if (t < 2.6) {          // 後ろから、低く。群れの壁を見上げる
      var k = t / 2.6;
      return { eye: [0.7 - k * 0.3, 0.7, sm[2] - 3.4 + k * 0.5], target: [0, 1.5, sm[2] + 6], fov: 58 };
    }
    if (t < 6.6) {          // 横から。先頭の群れが吹き飛ぶ
      k = (t - 2.6) / 4;
      return { eye: [-2.4 + k * 0.4, 2.3 - k * 0.3, sm[2] - 2.6], target: [0.3, 1.0, sm[2] + 2.6], fov: 54 };
    }
    if (t < 9.4) {          // 前から少し上。腕が宙を舞う
      k = (t - 6.6) / 2.8;
      return { eye: [2.6 - k * 0.6, 3.5, sm[2] - 0.6], target: [-0.3, 1.6, sm[2] + 4.0], fov: 58 };
    }
    if (t < 12.0) {         // 低い横。脚が折れて崩れる
      k = (t - 9.4) / 2.6;
      return { eye: [1.2 - k * 0.2, 0.55, sm[2] - 2.1], target: [0.3, 1.0, sm[2] + 5], fov: 60 };
    }
    // 高い俯瞰。静かになった群れの中を、スミスがまっすぐ歩いていく
    k = (t - 12.0) / 3.5;
    return { eye: [0.8, 3.7 - k * 0.3, sm[2] - 3.0 - k * 0.8], target: [0, 0.6, sm[2] + 4], fov: 56 };
  }

  function drawRaid(st, rd, t) {
    var cam = camRaid(st, t);
    var shake = st.shake || 0;
    var sh = [Math.sin(t * 91) * shake * 0.06, Math.cos(t * 77) * shake * 0.05, 0];
    rd.setCamera([cam.eye[0] + sh[0], cam.eye[1] + sh[1], cam.eye[2]], cam.target, cam.fov, 0);
    rd.begin({ fog: [14, 16, 21], fogNear: 4, fogFar: 22, amb: 0.42, sunK: 0.6, sun: norm([0.3, -1, 0.4]), lights: [] });
    st.props.forEach(function (p) { p.draw(rd); });
    st.bots.forEach(function (b) { b.draw(rd); });
    st.debris.forEach(function (d) { d.draw(rd); });
    st.smith.draw(rd);
    st.rings.forEach(function (rg) {
      var fade = clamp(1 - rg.r / 14, 0, 1);
      var g = hex(GOLD);
      drawRing(rd, rg.c, rg.r, rg.y, [g[0] * fade + 14 * (1 - fade), g[1] * fade + 16 * (1 - fade), g[2] * fade + 21 * (1 - fade)]);
      if (rg.r > 0.6) drawRing(rd, rg.c, rg.r - 0.5, rg.y, [g[0] * fade * 0.5, g[1] * fade * 0.5, g[2] * fade * 0.4]);
    });
    // 手のひらの光
    if (st.smith.reaching) {
      var pp = st.smith.palmPos();
      rd.point3(pp, GOLD, 0.05 + Math.sin(t * 30) * 0.01);
    }
  }

  // --- 壁〜データセンター ---
  var WALLZ = 6;
  function setupWall(st) {
    seed = 21;
    buildCorridor(st, WALLZ);
    buildDatacenter(st, WALLZ);
    st.smith = makeSmith();
    st.smith.pos = [0, 0, WALLZ - 2.2];
    // 突き当たりの壁（ブロック積み）
    st.blocks = [];
    var bm = box(0.62, 0.62, 0.5, 0, 0, 0);
    for (var y = 0; y < 7; y++) for (var x = -8; x <= 8; x++) {
      var p = [x * 0.62 + ((y & 1) ? 0.31 : 0), 0.31 + y * 0.62, WALLZ];
      st.blocks.push({ mesh: bm, p: p, m: T(p[0], p[1], p[2]), col: ((x + y) % 3 === 0) ? "#565b62" : "#4c5158" });
    }
    st.cracks = [];
    st.chappy = makeChappy();
    st.chappy.pos = [0, 0, WALLZ + 23.5];
    st.chappy.yaw = 0;            // +z を向く＝こちらに背中
    st.dust = [];
  }
  function updateWall(st, t, dt) {
    var sm = st.smith;
    // 0〜0.8 歩く、0.8〜2.2 手を壁に
    if (t < 0.8) { sm.pos[2] += dt * 0.9; st.walkPh = (st.walkPh || 0) + dt * 6.2; sm.walk(st.walkPh, 1); }
    else sm.walk(0, 0);
    footstep(st, t < 0.8 || (t > 3.6 && t < 10.6), t > 6 ? 0.6 : 1);
    sm.reach(t > 0.6 && t < 3.0 ? ease((t - 0.6) / 0.35) * ease((3.0 - t) / 0.4) : 0);
    // 亀裂が手のひらから走る
    if (t > 0.9 && !st.crackRays) {
      // 手のひらから放射状に、ぎざぎざの亀裂
      var c0 = sm.palmPos();
      st.crackRays = [];
      for (var i = 0; i < 9; i++) {
        var a = i / 9 * Math.PI * 2 + rr(-0.3, 0.3), pt = [c0[0], c0[1], WALLZ - 0.27], ray = [pt];
        for (var k = 0; k < 6; k++) { a += rr(-0.6, 0.6); pt = [pt[0] + Math.cos(a) * rr(0.12, 0.3), pt[1] + Math.sin(a) * rr(0.12, 0.3), WALLZ - 0.27]; ray.push(pt); }
        st.crackRays.push(ray);
      }
    }
    st.cracks = [];
    if (st.crackRays && t < 1.4) {
      var n = Math.floor(clamp((t - 0.9) / 0.4, 0, 1) * 6);
      st.crackRays.forEach(function (ray) { for (var k = 0; k < n; k++) st.cracks.push([ray[k], ray[k + 1]]); });
    }
    st.debris.forEach(function (d) { d.step(dt); });
    st.dust.forEach(function (d) { d.p[0] += d.v[0] * dt; d.p[1] += d.v[1] * dt; d.p[2] += d.v[2] * dt; d.v[1] -= 0.08 * dt; d.life -= dt; });
    st.dust = st.dust.filter(function (d) { return d.life > 0; });
    // データセンターの中、スミスは奥へ歩く（映らないところで位置だけ）
    // 穴をくぐって、ラックの林を奥へ。カメラの少し先を左寄りに歩く
    if (t > 3.6 && t < 6.0) { sm.pos[2] = lerp(WALLZ - 1.4, WALLZ + 4.4, (t - 3.6) / 2.4); sm.pos[0] = lerp(0, -0.5, (t - 3.6) / 2.4); st.walkPh += dt * 6.2; sm.walk(st.walkPh, 1); }
    if (t >= 6.0 && t < 10.6) { sm.pos[2] = WALLZ + 4.4 + (t - 6.0) / 4.6 * 9; sm.pos[0] = -0.5; st.walkPh += dt * 6.2; sm.walk(st.walkPh, 1); }
    if (t >= 10.6) { sm.pos[2] = WALLZ + 12.2; sm.walk(0, 0); }
    // チャッピーが振り向く（16.2〜18.4）
    var ch = st.chappy;
    var tk = ease((t - 16.2) / 2.2);
    ch.yaw = tk * Math.PI;
    ch.parts.skull.rot[1] = Math.sin(tk * Math.PI) * 0.35;   // 頭が少し先に回る
    ch.parts.skull.rot[0] = t > 18.4 ? Math.min(0.12, (t - 18.4) * 0.1) : 0; // 少しうつむく
    ch.eyes = t > 18.6 && !(t > 19.0 && t < 19.12) ? 1 : 0;   // 一度またたいてから、ともる
    ch.parts.armL.rot[2] = 0.04; ch.parts.armR.rot[2] = -0.04;
  }
  function wallEvents(st) {
    return [
      { at: 1.4, fn: function () {
        // 壁の真ん中が吹き抜ける
        st.blocks.forEach(function (b) {
          var dx = b.p[0], dy = b.p[1] - 1.3;
          var d = Math.sqrt(dx * dx + dy * dy);
          if (d < 1.55 + rr(-0.2, 0.25)) {
            b.gone = true;
            var db = new Debris(b.mesh, b.m, b.col, [dx * rr(0.8, 2.2), rr(0.5, 3.5), rr(5, 11)], [rr(-6, 6), rr(-6, 6), rr(-6, 6)]);
            db.stone = true;
            st.debris.push(db);
          }
        });
        for (var i = 0; i < 40; i++) st.dust.push({ p: [rr(-1.4, 1.4), rr(0.2, 2.6), WALLZ + rr(-0.4, 0.4)], v: [rr(-0.5, 0.5), rr(-0.1, 0.3), rr(-0.4, 0.8)], life: rr(2.5, 4.5) });
        st.shake = 1.4;
      } }
    ];
  }
  function camWall(st, t) {
    var sm = st.smith.pos;
    if (t < 1.4) {   // 斜め後ろ。手のひらを壁へ
      var k = t / 1.4;
      return { eye: [1.6, 1.25, WALLZ - 4.2 + k * 0.3], target: [-0.1, 1.3, WALLZ], fov: 50 };
    }
    if (t < 3.6) {   // 正面の奥（部屋の中）から。壁が内へ吹き飛んでくる
      k = (t - 1.4) / 2.2;
      return { eye: [0.4, 1.1, WALLZ + 5.5 - k * 0.6], target: [0, 1.2, WALLZ - 1], fov: 56 };
    }
    if (t < 6.0) {   // 穴の外から。粉じんの向こうの暗い部屋
      k = (t - 3.6) / 2.4;
      return { eye: [-1.1 + k * 0.6, 1.9 - k * 0.3, WALLZ - 4.2 + k * 1.2], target: [0, 1.2, WALLZ + 8], fov: 58 };
    }
    if (t < 10.6) {  // ラックの林を奥へ（ドリー）
      k = (t - 6.0) / 4.6;
      return { eye: [0.15, 1.5 + Math.sin(k * 3) * 0.05, WALLZ + 1 + k * 9], target: [0, 1.3, WALLZ + 20], fov: 60 };
    }
    if (t < 16.0) {  // 背中。サーバーの壁を前に、ひとりで立っている
      k = ease((t - 10.6) / 5.4);
      return { eye: [0.9 - k * 0.5, 1.6, WALLZ + 17 + k * 3.6], target: [0, 1.4, WALLZ + 26], fov: 56 };
    }
    if (t < 18.9) {  // 肩ごし。振り向く
      return { eye: [0.55, 1.35, WALLZ + 21.6], target: [0, 1.25, WALLZ + 23.5], fov: 44 };
    }
    // 顔の大写し。骸骨
    k = clamp((t - 18.9) / 3.6, 0, 1);
    return { eye: [0.02, 1.47, WALLZ + 22.15 + k * 0.3], target: [0, 1.47, WALLZ + 23.5], fov: 38 - k * 6 };
  }
  function drawWall(st, rd, t) {
    var cam = camWall(st, t);
    var shake = st.shake || 0;
    rd.setCamera([cam.eye[0] + Math.sin(t * 91) * shake * 0.06, cam.eye[1] + Math.cos(t * 77) * shake * 0.05, cam.eye[2]], cam.target, cam.fov, 0);
    var inside = t >= 6.0;
    var lights = [];
    if (t > 1.4 && t < 6.0) lights.push({ p: [0, 1.3, WALLZ + 0.8], c: [0.5, 0.75, 0.9], r: 5 });
    rd.begin(inside
      ? { fog: [5, 10, 16], fogNear: 4, fogFar: 28, amb: 0.5, sunK: 0.45, sun: norm([0.1, -1, 0.3]), lights: [{ p: [0, 3, WALLZ + 25], c: [0.15, 0.6, 0.9], r: 10 }, { p: [0, 3, WALLZ + 8], c: [0.2, 0.45, 0.6], r: 7 }, { p: [0, 3, WALLZ + 15], c: [0.2, 0.45, 0.6], r: 7 }] }
      : { fog: [14, 16, 21], fogNear: 4, fogFar: 22, amb: 0.42, sunK: 0.6, sun: norm([0.3, -1, 0.4]), lights: lights });
    st.props.forEach(function (p) {
      // 部屋の中にいる間は通路を描かない（軽くする）
      p.draw(rd);
    });
    drawLeds(st, rd, t);
    st.blocks.forEach(function (b) { if (!b.gone) rd.add(b.mesh, b.m, b.col); });
    st.debris.forEach(function (d) { d.draw(rd); });
    if (t < 10.6) st.smith.draw(rd);
    st.chappy.draw(rd);
    st.cracks.forEach(function (c) { rd.line3(c[0], c[1], GOLD); });
    st.dust.forEach(function (d) { rd.point3(d.p, [120, 126, 132], 0.025); });
    if (st.smith.reaching && t < 3.0) rd.point3(st.smith.palmPos(), GOLD, 0.05 + Math.sin(t * 30) * 0.01);
  }

  // ---------- プレイヤー ----------
  function Player(name) {
    this.name = name;
    this.def = PARTS[name];
    // data.js の行で上書き（step そのものを渡すので syncCh10Audio にそのまま使える）
    if (typeof CH10_SCENES !== "undefined") {
      this.def.lines.forEach(function (l) {
        var st = CH10_SCENES[l.ref[0]] && CH10_SCENES[l.ref[0]][l.ref[1]];
        if (st) { l.step = st; l.text = st.text; l.who = st.who; l.audio = st.audio; }
      });
    }
    this.rd = new Renderer();
    this.onLine = null; this.onCue = null;
    this.reset();
  }
  Player.prototype.reset = function () {
    var st = this.st = { props: [], debris: [], shake: 0, cueQ: [] };
    st.cue = function (name, opt) { st.cueQ.push([name, opt || {}]); };
    if (this.name === "raid") { setupRaid(st); this.events = raidEvents(st); }
    else { setupWall(st); this.events = wallEvents(st); }
    this.t = 0; this.done = false;
    this.li = 0; this.ci = 0; this.ei = 0;
    this.cueLast = {}; this.cueHist = {};
  };
  Player.prototype.step = function (dt, quiet) {
    var st = this.st, t = this.t + dt;
    while (this.ei < this.events.length && this.events[this.ei].at <= t) { this.events[this.ei].fn(); this.ei++; }
    while (this.li < this.def.lines.length && this.def.lines[this.li].at <= t) { if (!quiet && this.onLine) this.onLine(this.def.lines[this.li]); this.li++; }
    while (this.ci < this.def.cues.length && this.def.cues[this.ci].at <= t) { var cu = this.def.cues[this.ci]; st.cue(cu.name, { vol: cu.vol, pitch: cu.pitch }); this.ci++; }
    if (this.name === "raid") updateRaid(st, t, dt); else updateWall(st, t, dt);
    // 床に落ちた破片の音（強いものから、同時に鳴らしすぎない）
    st.debris.forEach(function (d) {
      if (d.hit) { st.cue(d.stone ? "rubble" : "clank", { vol: 0.35 + d.hit * 0.65, pitch: d.stone ? rr(0.7, 1.2) : rr(0.8, 1.3) }); d.hit = 0; }
    });
    // 効果音：同じ音は 0.045 秒あけ、1つの音は 0.5 秒に 8 回まで
    var self = this;
    this.cueLast = this.cueLast || {};
    this.cueHist = this.cueHist || {};
    st.cueQ.forEach(function (c) {
      var n = c[0], last = self.cueLast[n] || -9, h = (self.cueHist[n] || []).filter(function (x) { return x > t - 0.5; });
      self.cueHist[n] = h;
      if (t - last < 0.045 || h.length >= 8) return;
      self.cueLast[n] = t; h.push(t);
      if (!quiet && self.onCue) self.onCue(n, { vol: c[1].vol == null ? 1 : c[1].vol, pitch: c[1].pitch == null ? 1 : c[1].pitch });
    });
    st.cueQ.length = 0;
    st.shake = Math.max(0, st.shake - dt * 2.2);
    this.t = t;
    if (t >= this.def.dur) this.done = true;
  };
  Player.prototype.update = function (dt) {
    if (this.done) return;
    dt = Math.min(dt, 0.1);
    // 物理は 1/60 秒きざみ
    this.acc = (this.acc || 0) + dt;
    while (this.acc >= 1 / 60) { this.step(1 / 60); this.acc -= 1 / 60; }
  };
  Player.prototype.seek = function (t) {
    this.reset();
    while (this.t < t) this.step(1 / 60, true);
  };
  // 今の時刻に出ているはずの台本の行（途中から見るとき用）
  Player.prototype.currentLine = function () {
    var L = null;
    this.def.lines.forEach(function (l) { if (l.at <= this.t) L = l; }, this);
    return L;
  };
  Player.prototype.draw = function (ctx) {
    var st = this.st, t = this.t, rd = this.rd;
    if (this.name === "raid") drawRaid(st, rd, t); else drawWall(st, rd, t);
    // 黒みのレターボックスとフェード
    var dur = this.def.dur;
    var fade = Math.min(1, t / 0.6, (dur - t) / 0.8);
    rd.end(ctx, function (buf) {
      var i;
      for (var y = 0; y < 22; y++) for (var x = 0; x < W; x++) { buf[y * W + x] = 0xff000000; buf[(H - 1 - y) * W + x] = 0xff000000; }
      if (fade < 1) {
        var k = Math.max(0, fade);
        for (i = 0; i < buf.length; i++) {
          var c = buf[i];
          var r = (c & 255) * k, g = ((c >> 8) & 255) * k, b = ((c >> 16) & 255) * k;
          buf[i] = (255 << 24) | ((b & 0xF8) << 16) | ((g & 0xF8) << 8) | (r & 0xF8);
        }
      }
    });
  };

  return {
    create: function (name) { return new Player(name); },
    parts: PARTS
  };
})();
