const $ = (id) => document.getElementById(id);
const stage = $("stage"), ctx = stage.getContext("2d", { alpha: false });
const hero = $("heroOverlay"), phone = $("livePhone"), badge = $("liveBadge"), video = $("clipVideo");
const pauseBadge = $("pauseBadge"), endScreen = $("liveEndedOverlay"), endBtn = $("endedReplayBtn");
const playBtn = $("playPauseBtn"), muteBtn = $("unmuteBtn"), soundBtn = $("soundToggleBtn");
const reactions = $("reactionLayer"), comments = $("commentStream"), input = $("commentInput");

const TAU = Math.PI * 2;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, p) => a + (b - a) * p;
const PAL = ["#ff5e48", "#50dcf0", "#bef264", "#ff78b4", "#ffcd5a", "#a855f7", "#34d399", "#fb923c", "#fffae6"];
const GOLD = 4, WHITE = 8;
const STYLES = ["chrysanthemum", "willow", "ring", "double-ring", "heart", "star", "crossette", "palm", "brocade"];
const color = () => (Math.random() * WHITE) | 0;

let phase = "idle", t = 0, clock = 0, ended = false, userPaused = false, blocked = false, buffering = false, muted = false;
let shake = 0, flash = 0, rocketIn = 0.2, crackleIn = 0, puffIn = 0, feedIn = 0, feedIdx = 0, viewers = 1420;
let rim = 1, rimLevel = 0, playToken = 0, trafficBoost = 1;

/* ---------- cached sprites and scenery ---------- */
function sprite(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d"));
  return c;
}
const GLOW = PAL.map((c) => sprite(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, c + "a0"); r.addColorStop(0.4, c + "38"); r.addColorStop(1, c + "00");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
}));
const MIRROR = PAL.map((c) => sprite(96, 96, (g) => {
  g.fillStyle = c;
  for (let i = 0; i < 7; i++) {
    const w = 80 - i * 9;
    g.globalAlpha = 1 - i * 0.13;
    g.fillRect((96 - w) / 2 + (i % 2 ? 5 : -5), 4 + i * 13, w, 3);
  }
}));

let W = 1, H = 1, dpr = 1, L, bg, bgBox, rimPath, parols = [];
function path(g, points, close) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}
function paintScene(g) {
  const { gy, s } = L;
  const sky = g.createLinearGradient(0, 0, 0, gy);
  sky.addColorStop(0, "#030410"); sky.addColorStop(0.55, "#0f1942"); sky.addColorStop(0.86, "#33245a"); sky.addColorStop(1, "#6a3558");
  g.fillStyle = sky; g.fillRect(-W, -H, W * 3, H * 3);
  g.fillStyle = "#cfd8f5";
  for (let i = 0; i < 150; i++) {
    g.globalAlpha = 0.2 + (i % 5) * 0.12;
    g.fillRect((((i * 0.61803) % 1) * 1.6 - 0.3) * W, ((i * 0.3779) % 1) * gy * 0.75 - H * 0.1, 1.4, 1.4);
  }
  g.globalAlpha = 1;
  g.drawImage(GLOW[WHITE], W * 0.83 - 45, H * 0.13 - 45, 90, 90);
  g.fillStyle = "#f4efd8"; g.beginPath(); g.arc(W * 0.83, H * 0.13, 13, 0, TAU); g.fill();
  g.fillStyle = "#0a1030"; g.beginPath(); g.arc(W * 0.83 + 7, H * 0.13 - 4, 12, 0, TAU); g.fill();

  rimPath = new Path2D();
  for (const [fill, base, vary, width] of [["#2a2b57", 0.2, 0.012, 58], ["#161a3a", 0.12, 0.01, 74]]) {
    g.fillStyle = g.strokeStyle = fill;
    g.lineWidth = 2;
    for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += width * s) {
      const top = gy - H * (base + ((i * 37 + width) % 11) * vary);
      g.fillRect(x, top, width * s - 3, gy - top);
      if (i % 4 === 1) { g.fillRect(x + 12 * s, top - 14 * s, 18 * s, 10 * s); g.fillRect(x + 14 * s, top - 4 * s, 2, 4 * s); g.fillRect(x + 27 * s, top - 4 * s, 2, 4 * s); }
      if (i % 3 === 0) { path(g, [[x + 30 * s, top], [x + 30 * s, top - 22 * s], [x + 22 * s, top - 18 * s], [x + 38 * s, top - 18 * s]]); g.stroke(); }
    }
  }
  const step = 118 * s;
  for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += step) {
    const h = (58 + ((i * 53) % 46)) * s, w = step - 8, roof = gy - h;
    g.fillStyle = "#080a16";
    g.fillRect(x, roof, w, h);
    path(g, [[x - 6, roof], [x + w / 2, roof - 28 * s], [x + w + 6, roof]], true); g.fill();
    rimPath.moveTo(x - 6, roof); rimPath.lineTo(x + w / 2, roof - 28 * s); rimPath.lineTo(x + w + 6, roof);
    for (let j = 0; j < 2; j++) if ((i + j) % 3) {
      const wx = x + (18 + j * 48) * s;
      g.fillStyle = "#e9a850"; g.fillRect(wx, roof + 16 * s, 16 * s, 18 * s);
      g.fillStyle = "#080a16"; g.fillRect(wx + 7 * s, roof + 16 * s, 2 * s, 18 * s); g.fillRect(wx, roof + 24 * s, 16 * s, 2 * s);
    }
  }
  const poles = [W * 0.07, W * 0.94];
  g.strokeStyle = "#02030a"; g.lineWidth = 7 * s;
  for (const x of poles) {
    path(g, [[x, gy], [x, gy - 265 * s]]); g.stroke();
    path(g, [[x - 24 * s, gy - 248 * s], [x + 24 * s, gy - 248 * s]]); g.stroke();
  }
  g.lineWidth = 1.4;
  for (let i = 0; i < 5; i++) {
    const y = gy - (248 - i * 11) * s, sag = (34 + i * 16) * s;
    g.strokeStyle = "rgba(160,175,225,.32)";
    g.beginPath();
    g.moveTo(-W * 0.4, y - 40); g.quadraticCurveTo(-W * 0.1, y + 30, poles[0], y);
    g.quadraticCurveTo(W / 2, y + sag, poles[1], y); g.quadraticCurveTo(W * 1.15, y + 30, W * 1.4, y - 30);
    g.stroke();
    if (i === 4) for (let k = 1; k < 18; k++) {
      const p = k / 18;
      g.fillStyle = PAL[k % 4];
      g.beginPath(); g.arc(lerp(poles[0], poles[1], p), y + 2 * p * (1 - p) * sag + 4, 2.6 * s, 0, TAU); g.fill();
    }
  }
  parols = [[poles[0] + 30 * s, gy - 178 * s], [poles[1] - 30 * s, gy - 160 * s]];
  for (const [px, py] of parols) {
    g.strokeStyle = "#ffcf5c"; g.lineWidth = 2 * s;
    for (const d of [-7, 7]) { path(g, [[px + d * s, py + 12 * s], [px + d * 1.8 * s, py + 36 * s]]); g.stroke(); }
    g.fillStyle = "#ffcf5c";
    path(g, Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * TAU - TAU / 4, r = (i % 2 ? 9 : 22) * s;
      return [px + Math.cos(a) * r, py + Math.sin(a) * r];
    }), true); g.fill();
    g.fillStyle = "#ff5e48"; g.beginPath(); g.arc(px, py, 6 * s, 0, TAU); g.fill();
  }
  const road = g.createLinearGradient(0, gy, 0, H);
  road.addColorStop(0, "#222745"); road.addColorStop(1, "#05060e");
  g.fillStyle = road; g.fillRect(-W, gy, W * 3, H * 2);
  g.fillStyle = "rgba(255,214,120,.22)";
  for (let x = -W * 0.4; x < W * 1.4; x += 70) g.fillRect(x, gy + (H - gy) * 0.55, 34, 3);
}
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 1.5);
  const prevW = W, prevH = H;
  W = stage.clientWidth || innerWidth || 1;
  H = stage.clientHeight || innerHeight || 1;
  stage.width = Math.round(W * dpr);
  stage.height = Math.round(H * dpr);
  L = { s: clamp(Math.min(H / 600, W / 400), 0.7, 1.45), gy: H * 0.84, fx: W * 0.45, cx: W * 0.8 };
  const k = Math.min(dpr, 1.25), mx = W * 0.4, my = H * 0.35;
  bgBox = [-mx, -my, W + mx * 2, H + my * 2];
  bg = sprite(Math.ceil(bgBox[2] * k), Math.ceil(bgBox[3] * k), (g) => { g.scale(k, k); g.translate(mx, my); paintScene(g); });
  cam.x = prevW > 1 ? (cam.x / prevW) * W : W / 2;
  cam.y = prevH > 1 ? (cam.y / prevH) * H : H / 2;
}
const cam = { x: 0, y: 0, z: 1 };
let from = { ...cam };
addEventListener("resize", resize);
resize();

/* ---------- audio: own effects bus and limiter, separate from the video ---------- */
let ac, bus, noiseBuf, voices = 0;
function unlockAudio() {
  try {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      const limit = ac.createDynamicsCompressor();
      limit.threshold.value = -8; limit.knee.value = 6; limit.ratio.value = 12;
      limit.attack.value = 0.003; limit.release.value = 0.12;
      bus = ac.createGain();
      bus.connect(limit).connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      syncVolume();
    }
    if (ac.state !== "running") ac.resume().catch(() => {});
  } catch {}
}
function syncVolume() {
  video.muted = muted;
  video.volume = 0.85;
  muteBtn.textContent = muted ? "Unmute" : "Mute";
  if (soundBtn) {
    soundBtn.textContent = muted ? "Sound: OFF" : "Sound: ON";
    soundBtn.classList.toggle("muted", muted);
    soundBtn.setAttribute("aria-pressed", String(muted));
  }
  if (bus) bus.gain.value = muted ? 0 : phase === "live" ? 0.55 : 0.9;
}
function voice(src, out, vol, dur, at) {
  const g = ac.createGain(), t0 = ac.currentTime + at;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  out.connect(g).connect(bus);
  voices++;
  src.onended = () => { voices--; g.disconnect(); };
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}
function tone(type, f0, f1, vol, dur) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
  voice(o, o, vol, dur, 0);
}
function noise(type, freq, vol, dur, at = 0) {
  const src = ac.createBufferSource(), f = ac.createBiquadFilter();
  src.buffer = noiseBuf;
  f.type = type; f.frequency.value = freq;
  src.connect(f);
  voice(src, f, vol, dur, at);
}
function sfx(kind) {
  if (!ac || ac.state !== "running" || muted || voices > 28) return;
  try {
    if (kind === "whistle") tone("triangle", 750, 2500, 0.17, 0.7);
    else if (kind === "boom") { tone("sine", 160, 42, 0.75, 0.5); noise("lowpass", 1100, 0.5, 0.55); }
    else if (kind === "squeak") tone("triangle", 280, 1100, 0.3, 0.2);
    else if (kind === "whoosh") noise("bandpass", 900, 0.45, 0.5);
    else if (kind === "pop") tone("sine", 620, 210, 0.08, 0.08);
    else for (let i = 0; i < 3; i++) noise("highpass", rand(2500, 5000), rand(0.2, 0.45), 0.03, i * rand(0.02, 0.05));
  } catch {}
}

/* ---------- fireworks: fixed pools, no per-frame array churn ---------- */
const MAX = 1100, sparks = Array.from({ length: MAX }, () => ({ life: 0 }));
const rockets = [], glows = [], puffs = [], pellets = [];
let head = 0, glowHead = 0, puffHead = 0;
function spark(x, y, vx, vy, c, life, g = 90, drag = 1.6, split = false) {
  const p = sparks[head];
  head = (head + 1) % MAX;
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.c = c; p.life = p.max = life; p.g = g; p.drag = drag; p.split = split;
}
function puff(p) { puffs[puffHead++ % 48] = p; }
function launch(x = W * rand(0.08, 0.92), y = H * rand(0.08, 0.4), loud = phase !== "live", style = STYLES[(Math.random() * STYLES.length) | 0]) {
  if (rockets.length >= 14) return;
  const G = 900, y0 = Math.max(H * 0.86, y + 80);
  const vy = -Math.sqrt(2 * G * (y0 - y)), vx = rand(-35, 35);
  rockets.push({ x: x - vx * (-vy / G), y: y0, vx, vy, G, loud, style, c: color(), c2: color() });
  if (loud) sfx("whistle");
}
function burst(n, fn) { for (let i = 0; i < n; i++) fn(i, (i / n) * TAU); }
function detonate({ x, y, style, c, c2, loud }) {
  const k = clamp(Math.min(W, H) / 560, 0.7, 1.4);
  const at = (vx, vy, col = c, life = rand(1, 1.5), g = 85, drag = 1.6, split) => spark(x, y, vx * k, vy * k, col, life, g, drag, split);
  const polar = (a, v, ...rest) => at(Math.cos(a) * v, Math.sin(a) * v, ...rest);
  const tip = (j) => { const a = (j / 10) * TAU - TAU / 4, r = j % 2 ? 140 : 340; return [Math.cos(a) * r, Math.sin(a) * r]; };
  ({
    chrysanthemum: () => burst(84, (i, a) => polar(a, Math.sqrt(Math.random()) * 345, i % 4 ? c : WHITE)),
    willow: () => burst(60, (i, a) => polar(a, rand(100, 300), GOLD, rand(1.8, 2.6), 135)),
    ring: () => burst(48, (i, a) => at(Math.cos(a) * 285, Math.sin(a) * 155)),
    "double-ring": () => burst(36, (i, a) => { polar(a, 320); polar(a, 175, c2); }),
    heart: () => burst(56, (i, a) => at(224 * Math.sin(a) ** 3, -14 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)), c, rand(1.2, 1.7), 65)),
    star: () => burst(60, (i) => {
      const j = (i / 6) | 0, f = (i % 6) / 6, [ax, ay] = tip(j), [bx, by] = tip(j + 1);
      at(lerp(ax, bx, f), lerp(ay, by, f), i % 3 ? c : c2);
    }),
    crossette: () => burst(14, (i, a) => polar(a, 250, c, 0.9, 90, 1.5, true)),
    palm: () => burst(10, (i, a) => { for (let j = 1; j <= 6; j++) at(Math.cos(a) * (75 + j * 48), Math.sin(a) * (75 + j * 48) - 55, j > 4 ? GOLD : c, rand(1.2, 1.8), 175, 1.45); }),
    brocade: () => burst(90, (i) => polar(rand(0, TAU), rand(60, 355), i % 5 ? GOLD : c2, rand(1.5, 2.2), 140, 1.55))
  })[style]();
  rim = style === "willow" || style === "brocade" ? GOLD : c;
  rimLevel = 1;
  glows[glowHead++ % 6] = { x, y, c: rim, life: 1 };
  if (loud) {
    sfx("boom");
    if (!calm) { shake = Math.min(14, shake + 7); flash = 0.12; }
    if (style !== "ring") crackleIn = Math.max(crackleIn, 0.55);
  }
}
function drawFireworks() {
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#ffe28c"; ctx.fillStyle = "#fff"; ctx.lineWidth = 3;
  for (const r of rockets) {
    path(ctx, [[r.x - r.vx * 0.1, r.y - r.vy * 0.1], [r.x, r.y]]); ctx.stroke();
    ctx.fillRect(r.x - 2.5, r.y - 5, 5, 9);
  }
  const paths = [];
  for (const p of sparks) {
    if (p.life <= 0) continue;
    const f = p.life / p.max, key = p.c * 3 + (f > 0.55 ? 0 : f > 0.25 ? 1 : 2);
    const line = paths[key] || (paths[key] = new Path2D());
    line.moveTo(p.x - p.vx * 0.065, p.y - p.vy * 0.065);
    line.lineTo(p.x, p.y + 0.1);
  }
  paths.forEach((line, key) => {
    ctx.strokeStyle = PAL[(key / 3) | 0];
    ctx.globalAlpha = [1, 0.7, 0.35][key % 3];
    ctx.lineWidth = [2.9, 2.2, 1.5][key % 3];
    ctx.stroke(line);
  });
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

/* ---------- idle road traffic & stickman crowd ---------- */
const vehicles = [
  { kind: "truck", lane: 0.92, x: -240, dir: 1, baseSpeed: 135, color: "#f97316" },
  { kind: "tricycle", lane: 0.72, x: 1180, dir: -1, baseSpeed: 115, color: "#38bdf8" },
  { kind: "ebike", lane: 0.54, x: -120, dir: 1, baseSpeed: 98, color: "#a3e635" },
  { kind: "single", lane: 0.35, x: 1360, dir: -1, baseSpeed: 165, color: "#f43f5e" }
];
const walkers = [
  { x: 0.16, dir: 1, speed: 44, shirt: "#bef264", shooter: false, shootCd: 0 },
  { x: 0.34, dir: -1, speed: 38, shirt: "#f472b6", shooter: false, shootCd: 0 },
  { x: 0.62, dir: 1, speed: 48, shirt: "#facc15", shooter: true, shootCd: 0.8 },
  { x: 0.82, dir: -1, speed: 42, shirt: "#60a5fa", shooter: false, shootCd: 0 }
];
function updateTraffic(dt) {
  const targetBoost = phase === "idle" ? 1 : 2.55;
  trafficBoost = lerp(trafficBoost, targetBoost, 1 - Math.exp(-3.5 * dt));
  const roadTop = L.gy + 8, roadSpan = Math.max(36, (H - L.gy) * 0.76);

  for (const v of vehicles) {
    v.x += v.dir * v.baseSpeed * trafficBoost * dt;
    const pad = v.kind === "truck" ? 220 : 120;
    if (v.dir > 0 && v.x > W + pad) v.x = -pad;
    if (v.dir < 0 && v.x < -pad) v.x = W + pad;
    v.y = roadTop + roadSpan * v.lane;
  }

  for (const w of walkers) {
    const panic = phase === "idle" ? 1 : 3.2;
    w.x += (w.dir * w.speed * panic * dt) / Math.max(400, W);
    if (w.x > 1.08) w.x = -0.08;
    if (w.x < -0.08) w.x = 1.08;
    w.phase = (w.phase || 0) + dt * (phase === "idle" ? 10 : 24);
    if (phase === "idle" && w.shooter) {
      w.shootCd -= dt;
      if (w.shootCd <= 0) {
        w.shootCd = rand(0.95, 1.75);
        const px = w.x * W + w.dir * 26 * L.s;
        const py = L.gy - 66 * L.s;
        pellets.push({ x: px, y: py, vx: w.dir * 380, vy: rand(-35, 10), life: 1.1 });
        sfx("pop");
      }
    }
  }

  for (let i = pellets.length - 1; i >= 0; i--) {
    const p = pellets[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
    if (p.life <= 0 || p.x < -40 || p.x > W + 40) pellets.splice(i, 1);
  }
}
function drawWheel(x, y, r, color = "#0f172a") {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = "#cbd5e1"; ctx.stroke();
}
function drawVehicles() {
  const s = clamp(L.s * 0.86, 0.65, 1.15);
  for (const v of vehicles) {
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.scale(s * v.dir, s);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#04050b"; ctx.lineWidth = 3;
    if (v.kind === "truck") {
      ctx.fillStyle = "#334155"; ctx.fillRect(-92, -46, 62, 34); ctx.strokeRect(-92, -46, 62, 34);
      ctx.fillStyle = v.color; ctx.fillRect(-28, -36, 42, 24); ctx.strokeRect(-28, -36, 42, 24);
      ctx.fillStyle = "#bae6fd"; ctx.fillRect(-10, -32, 16, 10);
      drawWheel(-72, -10, 10); drawWheel(-44, -10, 10); drawWheel(2, -10, 10);
    } else if (v.kind === "tricycle") {
      ctx.fillStyle = v.color; path(ctx, [[-34, -14], [-34, -40], [0, -40], [10, -14]], true); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e2e8f0"; ctx.fillRect(-26, -34, 22, 12);
      ctx.fillStyle = "#1e293b"; ctx.fillRect(10, -28, 22, 14); ctx.strokeRect(10, -28, 22, 14);
      drawWheel(-22, -10, 8.5); drawWheel(24, -10, 8.5);
    } else if (v.kind === "ebike") {
      ctx.fillStyle = v.color; path(ctx, [[-24, -14], [-14, -28], [16, -28], [26, -14]], true); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 3; path(ctx, [[12, -28], [20, -44], [28, -44]]); ctx.stroke();
      drawWheel(-16, -10, 8); drawWheel(20, -10, 8);
    } else {
      ctx.fillStyle = v.color; path(ctx, [[-26, -15], [-4, -30], [18, -24], [30, -14]], true); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 3; path(ctx, [[14, -25], [22, -42]]); ctx.stroke();
      drawWheel(-18, -10, 9); drawWheel(22, -10, 9);
    }
    if (trafficBoost > 1.45) {
      ctx.strokeStyle = "rgba(255,245,190,.65)"; ctx.lineWidth = 2;
      path(ctx, [[-44, -24], [-78, -24]]); ctx.stroke();
    }
    ctx.restore();
  }
}
function drawWalkersAndPellets() {
  const s = clamp(L.s * 0.72, 0.55, 1.0);
  const y = L.gy + 4;
  for (const w of walkers) {
    const x = w.x * W;
    const stride = Math.sin(w.phase || 0) * 10;
    const panic = phase !== "idle";
    person(x, y, s, {
      f: w.dir,
      shirt: w.shirt,
      face: panic ? "shock" : "calm",
      lean: panic ? 18 : 4,
      hop: panic ? Math.abs(Math.sin(w.phase || 0)) * 8 : 0,
      legs: [[[-6 + stride, -18], [-10 + stride, 0]], [[6 - stride, -18], [10 - stride, 0]]],
      armB: [[-10, -48], [-16 - stride * 0.4, -36]],
      armF: w.shooter && !panic ? [[16, -54], [34, -56]] : [[14, -48], [22 + stride * 0.4, -38]],
      prop: w.shooter && !panic ? ([px, py]) => {
        ctx.fillStyle = "#0f172a"; ctx.fillRect(px - 2, py - 4, 16, 6);
        ctx.fillStyle = "#facc15"; ctx.fillRect(px + 12, py - 3, 5, 4);
      } : null
    });
    if (panic) shout("TAKBO!", x, y - 92 * s, 20 * s, "#bef264", 1, Math.sin((w.phase || 0) * 0.5) * 0.08);
  }
  ctx.fillStyle = "#fde047";
  for (const p of pellets) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 3.6, 0, TAU); ctx.fill();
  }
}

/* ---------- stick people (posed facing right, mirrored with f) ---------- */
function oval(x, y, rx, ry, fill, line = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
  if (line) { ctx.strokeStyle = "#04050b"; ctx.lineWidth = line; ctx.stroke(); }
}
function limb([a, b, c], fill) {
  ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...b, ...c);
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = 12.5; ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = 5.5; ctx.stroke();
}
function person(x, y, s, { f = 1, sq = 1, lean = 0, crouch = 0, hop = 0, legs, armB, armF, shirt, face = "calm", prop }) {
  ctx.save();
  ctx.translate(x, y);
  oval(0, 4 * s, 28 * s, 6 * s, "rgba(0,0,0,.55)");
  ctx.translate(0, -hop * s);
  ctx.scale(s * f * (2 - sq), s * sq);
  ctx.lineCap = ctx.lineJoin = "round";
  const hip = [0, -36 + crouch], neck = [lean, -70 + crouch * 1.4], sh = [lean, neck[1] + 6];
  const hx = lean * 1.3, hy = -92 + crouch * 1.5;
  for (const [knee, foot] of legs || [[[-9, -18], [-14, 0]], [[9, -18], [14, 0]]]) limb([hip, knee, foot], "#fff");
  limb([sh, ...armB], "#c9d2e8");
  limb([hip, [lean * 0.3, -54 + crouch], neck], shirt);
  oval(hx, hy, 22, 23, "#fff", 4.5);
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = 3;
  for (let i = -1; i < 2; i++) { path(ctx, [[hx + i * 6, hy - 22], [hx + i * 10 - 3, hy - (face === "shock" ? 38 : 31)]]); ctx.stroke(); }
  for (const ex of [hx + 2, hx + 15]) {
    if (face === "shock") { oval(ex + 2, hy - 6, 7.5, 10, "#fff", 2.5); oval(ex + 4, hy - 6, 2, 2, "#04050b"); }
    else if (face === "laugh") { path(ctx, [[ex - 4, hy - 2], [ex, hy - 8], [ex + 4, hy - 2]]); ctx.stroke(); }
    else oval(ex, hy - 4, 2.8, 3.4, "#04050b");
  }
  if (face === "shock") oval(hx + 10, hy + 13, 6, 9, "#04050b");
  else if (face === "laugh") { ctx.beginPath(); ctx.arc(hx + 9, hy + 7, 9, 0, Math.PI); ctx.fillStyle = "#04050b"; ctx.fill(); }
  else { path(ctx, [[hx + 4, hy + 9], [hx + 14, hy + 8]]); ctx.stroke(); }
  limb([sh, ...armF], "#fff");
  prop?.(armF[1]);
  ctx.restore();
}
const lighter = ([x, y]) => { oval(x + 3, y, 5, 4, "#80e8ff", 2); oval(x + 9, y - 5 - Math.random() * 3, 3, 6, "#ffd45c"); };
const camPhone = ([x, y]) => {
  ctx.fillStyle = "#04050b"; ctx.fillRect(x - 7, y - 20, 15, 28);
  ctx.fillStyle = "#80e8ff"; ctx.fillRect(x - 4.5, y - 17, 10, 21);
  oval(x + 1, y - 12, 2.5, 2.5, "#ff3b2f");
};
function shout(text, x, y, size, fill, pop = 1, tilt = 0) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(pop, pop);
  ctx.font = `${size}px "Bebas Neue", Impact, sans-serif`;
  ctx.textAlign = "center"; ctx.lineJoin = "round";
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = 8; ctx.strokeText(text, 0, 0);
  ctx.fillStyle = fill; ctx.fillText(text, 0, 0);
  ctx.restore();
}
const RUN = 1.25;
function runnerX() {
  const home = L.fx - 68 * L.s;
  if (!["sprint", "pan", "live"].includes(phase)) return home;
  const p = phase === "sprint" ? clamp(t / RUN, 0, 1) : 1;
  return lerp(home, W * 0.1, p * p * (2 - p));
}
function drawCast() {
  const { s, gy, cx } = L, x = runnerX(), shirt = "#ff5a4f";
  const breathe = 1 + Math.sin(clock * 3) * 0.025;
  if (phase === "idle") {
    person(x, gy, s, { sq: breathe, shirt, armB: [[-16, -52], [-14, -36]], armF: [[18, -50], [30, -48]], prop: lighter });
  } else if (phase === "windup") {
    const rear = t < 0.22, p = clamp((t - 0.22) / 0.18, 0, 1);
    person(x, gy, s, {
      shirt, lean: rear ? -16 * (t / 0.22) : lerp(-16, 24, p), crouch: rear ? 0 : 17 * p,
      sq: rear ? 1.16 : lerp(1.16, 0.76, p), armB: [[-28, -54], [-36, -40]],
      armF: [[lerp(6, 36, p), lerp(-48, -34, p)], [lerp(10, 54, p), lerp(-56, -32, p)]], prop: lighter
    });
  } else if (phase === "fuse") {
    const p = clamp(t / 0.45, 0, 1), jump = Math.sin(p * Math.PI);
    ctx.strokeStyle = "#ffd45c"; ctx.lineWidth = 4;
    burst(11, (i, a) => { const r = (70 + p * 25) * s; path(ctx, [[x + Math.cos(a) * r, gy - 80 * s + Math.sin(a) * r], [x + Math.cos(a) * (r + 22 * s), gy - 80 * s + Math.sin(a) * (r + 22 * s)]]); ctx.stroke(); });
    person(x, gy, s, { shirt, face: "shock", hop: jump * 46, sq: 1 + 0.4 * jump, lean: -12, armB: [[-36, -70], [-32, -108]], armF: [[32, -72], [34, -112]] });
    shout("!", x, gy - 185 * s, 60 * s, "#ffd45c", 1 + jump * 0.5);
  } else if (phase === "sprint") {
    const c = t * 27, step = (o) => [[Math.sin(c + o) * 17 + 10, -20], [Math.sin(c + o) * 36, -Math.max(0, Math.cos(c + o)) * 28]];
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { const y = gy - (25 + i * 26) * s, dx = x + (42 + (i % 2) * 14) * s; path(ctx, [[dx, y], [dx + rand(30, 75) * s, y]]); ctx.stroke(); }
    person(x, gy, s, {
      f: -1, shirt, face: "shock", lean: 24, sq: 1 + Math.sin(c * 2) * 0.11, hop: Math.abs(Math.sin(c)) * 12, legs: [step(0), step(Math.PI)],
      armB: [[-12, -84], [-26 + Math.cos(c) * 20, -102 + Math.sin(c) * 18]], armF: [[40, -76], [46 + Math.sin(c) * 18, -102 + Math.cos(c) * 20]]
    });
    const pop = t < 0.18 ? 0.3 + (t / 0.18) * 1.2 : 1 + 0.5 * Math.exp(-(t - 0.18) * 12);
    shout("TAKBO!", x + 55 * s, gy - 165 * s, 48 * s, "#bef264", pop, Math.sin(t * 34) * 0.07);
  } else {
    person(x, gy, s, { sq: breathe, shirt, face: "shock", armB: [[-20, -48], [-22, -32]], armF: [[20, -48], [22, -32]] });
  }
  const laughing = phase !== "idle" && phase !== "windup";
  person(cx, gy, s, {
    f: -1, shirt: "#80e8ff", face: laughing ? "laugh" : "calm", sq: laughing ? 1 + Math.sin(clock * 17) * 0.075 : breathe,
    armB: [[-14, -50], [-8, -36]], armF: [[24, -52], [32, -74]], prop: camPhone
  });
  if (phase === "sprint") shout("HAHAHA", cx - 48 * s, gy - 150 * s, 26 * s, "#fff", 1, Math.sin(clock * 22) * 0.09);
}

/* ---------- playback: only the person pauses; the app never fights the browser ---------- */
function updatePlayUI() {
  const live = phase === "live" && !ended;
  const state = !live ? "" : userPaused ? "❚❚ Paused<small>Tap or press Space</small>" : blocked ? "▶ Tap to play" : buffering ? "Loading…" : "";
  pauseBadge.innerHTML = state;
  pauseBadge.classList.toggle("hidden", !state);
  pauseBadge.classList.toggle("loading", state === "Loading…");
  playBtn.textContent = live && !video.paused ? "Pause" : "Play";
}
function playVideo() {
  userPaused = blocked = false;
  const token = ++playToken;
  video.play()?.catch((err) => {
    if (token !== playToken || phase !== "live") return;
    if (video.error) return finish(true);
    if (err.name !== "NotAllowedError") return;
    if (!muted) { muted = true; syncVolume(); playVideo(); }
    else { blocked = true; updatePlayUI(); }
  });
  updatePlayUI();
}
function setBadge(isEnded) {
  ended = isEnded;
  badge.textContent = isEnded ? "ENDED" : "LIVE";
  badge.classList.toggle("ended", isEnded);
  endScreen.classList.toggle("hidden", !isEnded);
}
function finish(failed) {
  setBadge(true);
  $("endedTag").textContent = failed ? "VIDEO UNAVAILABLE" : "LIVE ENDED";
  $("errorNote").classList.toggle("hidden", !failed);
  endBtn.textContent = failed ? "Try again" : "Watch Again";
  comments.textContent = reactions.textContent = "";
  updatePlayUI();
}
function clearFeed() {
  comments.textContent = reactions.textContent = input.value = "";
  viewers = 1420; feedIdx = 0; feedIn = 0;
  $("viewerCount").textContent = "👁 1.4K";
  $("liveTimer").textContent = "0:00";
}
function startFeed() {
  clearFeed();
  setBadge(false);
  buffering = false;
  syncVolume();
  if (video.error) return finish(true);
  if (video.currentTime > 0.05) video.currentTime = 0;
  playVideo();
}
function togglePlay() {
  if (phase !== "live" || ended) return;
  if (video.paused) return playVideo();
  userPaused = true;
  video.pause();
  updatePlayUI();
}

/* ---------- skit ---------- */
function go(next) { phase = next; t = 0; from = { ...cam }; }
function startPutukan() {
  if (phase !== "idle") return;
  unlockAudio();
  go("windup");
  syncVolume();
  video.play()?.catch(() => {});
  video.pause();
  hero.classList.add("hidden");
  launch(W * 0.25, H * 0.24, true, "heart");
  launch(W * 0.74, H * 0.16, true, "star");
}
function openLive() {
  go("live");
  phone.classList.remove("hidden");
  void phone.offsetWidth;
  phone.classList.add("open");
  startFeed();
}
function reset() {
  go("idle");
  playToken++;
  userPaused = blocked = buffering = false;
  video.pause();
  if (video.currentTime > 0) video.currentTime = 0;
  setBadge(false);
  clearFeed();
  phone.classList.remove("open");
  phone.classList.add("hidden");
  hero.classList.remove("hidden");
  puffs.length = puffHead = pellets.length = 0;
  trafficBoost = 1;
  shake = flash = crackleIn = 0;
  Object.assign(cam, { x: W / 2, y: H / 2, z: 1 });
  syncVolume();
  updatePlayUI();
}

/* ---------- live feed ---------- */
const SEED = [
  ["KuyaJun", "Ayan na sinindihan na!"], ["Bea_dev", "TAKBO LODS HAHAHA"], ["MarcoTV", "HAPPY NEW YEAR EBRIWAN!!"],
  ["Renz01", "Daming kwitis sa likod 🔥"], ["TitaLina", "Anak ingat sa paputok!"], ["Joms_PH", "New year, same me… but with Claude Pro."]
];
function comment(author, text) {
  const el = document.createElement("div"), who = document.createElement("span");
  el.className = "comment-item";
  who.className = "comment-author";
  who.textContent = author;
  el.append(who, document.createTextNode(text));
  comments.append(el);
  while (comments.children.length > 5) comments.firstChild.remove();
}
function react(emoji) {
  if (ended || reactions.children.length > 14) return;
  const el = document.createElement("span");
  el.className = "floating-emoji";
  el.textContent = emoji;
  el.style.left = `${rand(55, 85)}%`;
  el.style.setProperty("--drift", `${rand(-30, 20)}px`);
  el.onanimationend = () => el.remove();
  reactions.append(el);
}
function send() {
  const text = input.value.trim();
  if (!text || phase !== "live" || ended) return;
  comment("You", text);
  react("🔥");
  input.value = "";
}

/* ---------- input ---------- */
const skyLaunch = (e) => launch((e.clientX - W / 2) / cam.z + cam.x, Math.min((e.clientY - H / 2) / cam.z + cam.y, H * 0.62), true);
addEventListener("pointerdown", unlockAudio, true);
addEventListener("touchend", unlockAudio, true);
stage.addEventListener("pointerdown", skyLaunch);
phone.addEventListener("pointerdown", (e) => { if (e.target === phone) skyLaunch(e); });
$("putukanBtn").addEventListener("click", startPutukan);
$("videoScreen").addEventListener("click", (e) => { if (!e.target.closest("button")) togglePlay(); });
playBtn.addEventListener("click", () => (ended ? startFeed() : togglePlay()));
const toggleMute = () => { muted = !muted; syncVolume(); };
muteBtn.addEventListener("click", toggleMute);
soundBtn?.addEventListener("click", () => { unlockAudio(); toggleMute(); });
$("replayBtn").addEventListener("click", reset);
endBtn.addEventListener("click", () => { if (video.error) video.load(); startFeed(); });
$("sendCommentBtn").addEventListener("click", send);
input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
document.querySelectorAll(".react-btn").forEach((b) => b.addEventListener("click", () => react(b.dataset.emoji)));
addEventListener("click", (e) => { if (e.detail > 0) e.target.closest("button")?.blur(); });
addEventListener("keydown", (e) => {
  if (e.target === input || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  unlockAudio();
  const k = e.key.toLowerCase();
  if (k === "m") toggleMute();
  else if (k === "r") reset();
  else if (k === "k" || (e.code === "Space" && !e.target.closest("button"))) {
    e.preventDefault();
    phase === "idle" ? startPutukan() : togglePlay();
  }
});
video.addEventListener("playing", () => { buffering = blocked = userPaused = false; updatePlayUI(); });
video.addEventListener("waiting", () => { buffering = true; updatePlayUI(); });
video.addEventListener("canplay", () => { buffering = false; updatePlayUI(); });
video.addEventListener("pause", () => {
  if (phase === "live" && !ended && !userPaused && video.paused && !video.ended) blocked = true;
  updatePlayUI();
});
video.addEventListener("ended", () => { if (phase === "live") finish(false); });
video.addEventListener("error", () => { if (phase === "live") finish(true); });

/* ---------- loop ---------- */
function update(dt) {
  clock += dt;
  t += dt;
  const { s, gy, fx, cx } = L;
  updateTraffic(dt);

  if ((rocketIn -= dt) <= 0) {
    rocketIn = phase === "idle" ? rand(0.75, 1.4) : phase === "live" ? rand(1.4, 2.4) : rand(0.35, 0.65);
    launch();
  }
  if (phase === "windup" && t > 0.65) { go("fuse"); sfx("squeak"); shake = calm ? 0 : 10; }
  else if (phase === "fuse" && t > 0.5) {
    go("sprint");
    burst(9, () => puff({ x: runnerX() + rand(-10, 40) * s, y: gy - rand(0, 12), vx: rand(20, 170), vy: rand(-70, -5), r: rand(7, 13) * s, life: 0.9 }));
  } else if (phase === "sprint" && t > RUN) { go("pan"); sfx("whoosh"); }
  else if (phase === "pan" && t > 0.85) openLive();

  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.vy += r.G * dt; r.x += r.vx * dt; r.y += r.vy * dt;
    if (Math.random() < 0.6) spark(r.x, r.y, rand(-25, 25), rand(30, 90), GOLD, 0.35, 120, 2);
    if (r.vy >= -40) { rockets[i] = rockets[rockets.length - 1]; rockets.pop(); detonate(r); }
  }
  for (const p of sparks) {
    if (p.life <= 0) continue;
    const d = Math.exp(-p.drag * dt);
    p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt;
    if (p.split && p.life <= 0.32) { p.split = false; burst(5, (i, a) => spark(p.x, p.y, Math.cos(a) * 110, Math.sin(a) * 110, WHITE, 0.42, 120, 2.2)); }
  }
  for (const g of glows) g.life -= dt * 1.2;

  const fountain = phase === "fuse" || phase === "sprint" || phase === "pan";
  if (fountain) {
    const n = 220 * dt + Math.random();
    for (let i = 1; i < n; i++) spark(fx, gy - 44 * s, rand(-120, 120) * s, rand(-540, -200) * s, [GOLD, WHITE, 1][i % 3], rand(0.4, 0.9), 520, 0.6);
    crackleIn = Math.max(crackleIn, 0.1);
    if ((puffIn -= dt) <= 0) {
      puffIn = 0.08;
      puff({ x: fx + rand(-12, 12), y: gy - 55 * s, vx: rand(-25, 25), vy: rand(-70, -35), r: 9 * s, life: 1 });
      if (phase === "sprint") {
        const x = runnerX();
        puff({ x: x + 30 * s, y: gy - 6, vx: rand(30, 110), vy: rand(-40, -5), r: 8 * s, life: 0.8 });
        puff({ x, y: gy - 112 * s, vx: rand(70, 190), vy: rand(-130, -40), r: 5.5 * s, life: 0.7, sweat: true });
      }
    }
  }
  if (crackleIn > 0) { crackleIn -= dt; if (Math.random() < dt * 14) sfx("crackle"); }
  for (const p of puffs) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.sweat) p.vy += 420 * dt; else p.r += 18 * dt;
    p.life -= dt * 1.1;
  }

  if (phase === "pan") {
    const p = clamp(t / 0.85, 0, 1), c = 3.6;
    const e = p < 0.5 ? (4 * p * p * ((c + 1) * 2 * p - c)) / 2 : ((2 * p - 2) ** 2 * ((c + 1) * (2 * p - 2) + c) + 2) / 2;
    cam.x = lerp(from.x, cx - 32 * s, calm ? 0 : e);
    cam.y = lerp(from.y, gy - 84 * s, calm ? 0 : e);
    cam.z = calm ? 1 : lerp(from.z, 4.4, e);
  } else {
    let x = W / 2, y = H / 2, z = 1, speed = 5;
    if (!calm && phase === "fuse") { x = fx - 50 * s; y = gy - 100 * s; z = 1.55; speed = 18; }
    if (!calm && phase === "sprint") { x = lerp(runnerX(), W / 2, 0.75); y = gy - 140 * s; z = 1.18; speed = 8; }
    const k = 1 - Math.exp(-speed * dt);
    cam.x = lerp(cam.x, x, k); cam.y = lerp(cam.y, y, k); cam.z = lerp(cam.z, z, k);
  }

  if (phase === "live" && !ended && !video.paused && !buffering) {
    const sec = Math.floor(video.currentTime), label = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    if ($("liveTimer").textContent !== label) $("liveTimer").textContent = label;
    if ((feedIn -= dt) <= 0) {
      feedIn = 1.3;
      comment(...SEED[feedIdx % SEED.length]);
      react(["🔥", "😂", "❤️", "🤯"][feedIdx++ % 4]);
      viewers += rand(20, 90) | 0;
      $("viewerCount").textContent = `👁 ${(viewers / 1000).toFixed(1)}K`;
    }
  }
  rimLevel *= Math.exp(-2.5 * dt);
  shake *= Math.exp(-7 * dt);
  flash *= Math.exp(-9 * dt);
}
function draw() {
  const { s, gy, fx } = L;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#030410";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 + rand(-shake, shake) / 2, H / 2 + rand(-shake, shake) / 2);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(bg, ...bgBox);
  ctx.globalCompositeOperation = "lighter";
  for (const g of glows) if (g.life > 0) { ctx.globalAlpha = g.life * 0.6; ctx.drawImage(GLOW[g.c], g.x - 250, g.y - 250, 500, 500); }
  ctx.globalAlpha = 0.75 + Math.sin(clock * 3) * 0.2;
  for (const [x, y] of parols) ctx.drawImage(GLOW[GOLD], x - 60 * s, y - 60 * s, 120 * s, 120 * s);
  for (const g of glows) if (g.life > 0) { ctx.globalAlpha = g.life * 0.3; ctx.drawImage(MIRROR[g.c], g.x - 48, gy + 5); }
  ctx.globalAlpha = 0.14 + rimLevel * 0.6;
  ctx.strokeStyle = PAL[rim]; ctx.lineWidth = 2;
  ctx.stroke(rimPath);
  ctx.fillStyle = PAL[rim]; ctx.fillRect(-W, gy, W * 3, 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  drawFireworks();

  if (phase === "fuse" || phase === "sprint" || phase === "pan") ctx.drawImage(GLOW[GOLD], fx - 140 * s, gy - 190 * s, 280 * s, 280 * s);
  ctx.save();
  ctx.translate(fx, gy); ctx.scale(s, s);
  ctx.lineJoin = "round";
  path(ctx, [[-18, 0], [-6, -44], [6, -44], [18, 0]], true);
  ctx.fillStyle = "#e8352b"; ctx.fill();
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = "#ffd45c"; ctx.fillRect(-12, -19, 24, 9);
  ctx.restore();
  drawVehicles();
  drawWalkersAndPellets();
  drawCast();
  for (const p of puffs) {
    if (p.life <= 0) continue;
    ctx.globalAlpha = Math.min(1, p.life);
    if (p.sweat) oval(p.x, p.y, p.r * 0.7, p.r, "#9beaff", 2);
    else oval(p.x, p.y, p.r, p.r * 0.85, "#aab2cf", 2);
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  if (phase === "pan" && t > 0.35 && !calm) {
    ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 2;
    burst(30, (i, a) => {
      const r = Math.max(W, H) * rand(0.32, 0.45);
      path(ctx, [[W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r], [W / 2 + Math.cos(a) * r * 2, H / 2 + Math.sin(a) * r * 2]]);
      ctx.stroke();
    });
  }
  if (flash > 0.005) {
    ctx.fillStyle = `rgba(255,244,214,${flash})`;
    ctx.fillRect(0, 0, W, H);
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (phase === "live" && now - last < 30) return;
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
}
requestAnimationFrame(frame);
