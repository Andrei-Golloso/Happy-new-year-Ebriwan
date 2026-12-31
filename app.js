const $ = (id) => document.getElementById(id);
const stage = $("stage"), ctx = stage.getContext("2d");
const hero = $("heroOverlay"), phone = $("livePhone"), badge = $("liveBadge"), video = $("clipVideo");
const pauseBadge = $("pauseBadge"), endScreen = $("liveEndedOverlay");
const playBtn = $("playPauseBtn"), muteBtn = $("unmuteBtn");
const reactions = $("reactionLayer"), comments = $("commentStream"), input = $("commentInput");

const TAU = Math.PI * 2;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pick = (a) => a[(Math.random() * a.length) | 0];
const lerp = (a, b, p) => a + (b - a) * p;

let W = 1, H = 1, dpr = 1;
const cam = { x: 0.5, y: 0.5, z: 1 };
let phase = "idle", t = 0, clock = 0, ended = false, userPaused = false, buffering = false;
let shake = 0, flash = 0, rocketIn = 0.2, crackleIn = 0, puffIn = 0, feedIn = 0, feedIdx = 0, viewers = 1420;
let rim = "120,180,255", rimLevel = 0;
const rockets = [], sparks = [], puffs = [], glows = [];
const COLORS = [
  "255,94,72", "80,220,240", "190,242,100", "255,120,180",
  "255,205,90", "168,85,247", "52,211,153", "251,146,60"
];
const STYLES = ["chrysanthemum", "willow", "ring", "double-ring", "heart", "star", "crossette", "palm", "brocade"];

function resize() {
  const prevW = W, prevH = H;
  dpr = Math.min(devicePixelRatio || 1, 2);
  W = Math.max(1, stage.clientWidth || innerWidth);
  H = Math.max(1, stage.clientHeight || innerHeight);
  stage.width = Math.round(W * dpr);
  stage.height = Math.round(H * dpr);
  if (phase === "idle" || prevW <= 1 || prevH <= 1) {
    cam.x = W / 2;
    cam.y = H / 2;
  } else {
    cam.x = (cam.x / prevW) * W;
    cam.y = (cam.y / prevH) * H;
  }
}
addEventListener("resize", resize);
resize();

/* ---------- audio: smoothed, compressed, rate-limited Web Audio ---------- */
let ac, master, comp, noiseBuf, muted = false;
let lastWhistle = 0, lastBoom = 0, lastCrackle = 0;
function unlockAudio() {
  try {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 24;
      comp.ratio.value = 6;
      comp.attack.value = 0.015;
      comp.release.value = 0.25;
      master = ac.createGain();
      master.gain.value = 0.8;
      comp.connect(master);
      master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        lp = lp * 0.82 + w * 0.18;
        d[i] = lp * 2.2;
      }
    }
    if (ac.state !== "running") ac.resume().catch(() => {});
  } catch {}
}
function syncVolume() {
  video.muted = muted;
  muteBtn.textContent = muted ? "Unmute" : "Mute";
  if (master) master.gain.value = muted ? 0 : phase === "live" ? 0.16 : 0.85;
}
function envelope(src, out, vol, dur, attack = 0.012) {
  const g = ac.createGain(), now = ac.currentTime;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), now + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  out.connect(g).connect(comp);
  src.start(now);
  src.stop(now + dur + 0.02);
}
function tone(f0, f1, dur, vol, type = "sine", attack = 0.02) {
  const o = ac.createOscillator(), lp = ac.createBiquadFilter();
  o.type = type;
  o.frequency.setValueAtTime(f0, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), ac.currentTime + dur);
  lp.type = "lowpass";
  lp.frequency.value = Math.max(f0, f1) * 1.6;
  o.connect(lp);
  envelope(o, lp, vol, dur, attack);
}
function noise(type, freq, q, dur, vol, attack = 0.02) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter();
  s.buffer = noiseBuf;
  s.loop = true;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  s.connect(f);
  envelope(s, f, vol, dur, attack);
}
function sfx(kind) {
  if (!ac || ac.state !== "running" || muted) return;
  const now = performance.now();
  try {
    if (kind === "whistle") {
      if (now - lastWhistle < 260) return;
      lastWhistle = now;
      tone(520, 1850, 0.72, 0.022, "sine", 0.08);
    } else if (kind === "boom") {
      if (now - lastBoom < 180) return;
      lastBoom = now;
      tone(115, 28, 0.85, 0.16, "sine", 0.008);
      noise("lowpass", 360, 0.7, 0.95, 0.16, 0.01);
    } else if (kind === "squeak") {
      tone(280, 920, 0.22, 0.045, "triangle", 0.02);
    } else {
      if (now - lastCrackle < 95) return;
      lastCrackle = now;
      noise("bandpass", rand(1600, 3200), 1.4, 0.14, rand(0.02, 0.045), 0.015);
    }
  } catch {}
}

/* ---------- fireworks ---------- */
function launch(x = W * rand(0.08, 0.92), y = H * rand(0.08, 0.4), loud = phase !== "live", style = pick(STYLES)) {
  if (rockets.length > 16) return;
  const G = 900, y0 = Math.max(H * 0.86, y + 80);
  const vy = -Math.sqrt(2 * G * (y0 - y)), vx = rand(-35, 35);
  const c = pick(COLORS), c2 = pick(COLORS);
  rockets.push({ x: x - vx * (-vy / G), y: y0, vx, vy, G, loud, c, c2, style, trail: [] });
  if (loud) sfx("whistle");
}
function spark(x, y, vx, vy, c, life, g = 90, drag = 1.6, w = 2.4, opts = {}) {
  if (sparks.length < 2200) {
    sparks.push({
      x, y, vx, vy, c, life, max: life, g, drag, w,
      split: !!opts.split,
      strobe: !!opts.strobe,
      core: !!opts.core,
      phase: rand(0, TAU),
      trail: []
    });
  }
}
function detonate({ x, y, style, c, c2, loud }) {
  const k = clamp(Math.min(W, H) / 560, 0.7, 1.45);
  if (style === "heart") {
    const n = 72;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const hx = 16 * Math.sin(a) ** 3;
      const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      spark(x, y, hx * 14 * k, hy * 14 * k, i % 5 === 0 ? "255,250,230" : c, rand(1.2, 1.75), 65, 1.65, 2.8, { core: i % 8 === 0 });
    }
  } else if (style === "star") {
    const pts = 5, n = 75;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rMod = 0.52 + 0.48 * Math.abs(Math.cos(a * pts * 0.5));
      const v = 320 * rMod * k;
      spark(x, y, Math.cos(a) * v, Math.sin(a) * v, i % 3 === 0 ? c2 : c, rand(1.05, 1.55), 85, 1.65, 2.6, { strobe: i % 6 === 0 });
    }
  } else if (style === "double-ring") {
    const n = 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      spark(x, y, Math.cos(a) * 330 * k, Math.sin(a) * 195 * k, c, 1.3, 75, 1.6, 2.7, { core: i % 6 === 0 });
      spark(x, y, Math.cos(a) * 190 * k, Math.sin(a) * 120 * k, c2, 1.1, 65, 1.7, 2.2, { strobe: i % 4 === 0 });
    }
  } else if (style === "crossette") {
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, v = 245 * k;
      spark(x, y, Math.cos(a) * v, Math.sin(a) * v, c, 0.9, 90, 1.5, 3.2, { split: true, core: true });
    }
  } else if (style === "palm") {
    const fronds = 12;
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * TAU;
      for (let j = 1; j <= 7; j++) {
        const v = (75 + j * 44) * k;
        spark(x, y, Math.cos(a) * v, Math.sin(a) * v - 55 * k, j > 5 ? "255,235,150" : c, rand(1.25, 1.85), 175, 1.45, 2.8);
      }
    }
  } else if (style === "brocade") {
    const n = 110;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(60, 355) * k;
      spark(x, y, Math.cos(a) * v, Math.sin(a) * v, i % 5 === 0 ? c2 : "255,212,110", rand(1.45, 2.25), 140, 1.55, 2.1, { strobe: i % 9 === 0 });
    }
  } else {
    const ring = style === "ring", willow = style === "willow";
    const n = ring ? 60 : 96;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const v = (ring ? 275 : Math.sqrt(Math.random()) * 345) * k;
      spark(
        x, y,
        Math.cos(a) * v,
        Math.sin(a) * v * (ring ? 0.55 : 1),
        willow ? "255,205,90" : i % 4 ? (i % 7 === 0 ? c2 : c) : "255,250,230",
        willow ? rand(1.8, 2.6) : rand(0.95, 1.45),
        willow ? 135 : 85,
        1.6,
        willow ? 1.8 : 2.6,
        { strobe: !willow && i % 8 === 0, core: i % 14 === 0 }
      );
    }
  }
  glows.push({ x, y, c, life: 1.15 });
  rim = style === "willow" ? "255,205,90" : c;
  rimLevel = 1;
  if (loud) {
    sfx("boom");
    if (!calm) { shake = Math.min(14, shake + 7); flash = 0.12; }
    if (style !== "ring") crackleIn = Math.max(crackleIn, 0.55);
  }
}

/* ---------- scene ---------- */
function layout() {
  const s = clamp(Math.min(H / 600, W / 400), 0.7, 1.45);
  return { s, gy: H * 0.84, fx: W * 0.45, cx: W * 0.8 };
}
function runnerX({ s, fx }) {
  const home = fx - 68 * s;
  if (phase !== "sprint" && phase !== "pan" && phase !== "live") return home;
  const p = phase === "sprint" ? clamp(t / 1.4, 0, 1) : 1;
  return lerp(home, W * 0.08, p * p * (2 - p));
}
function path(points, close) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (close) ctx.closePath();
}
function glow(x, y, r, c, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${c},${a})`);
  g.addColorStop(1, `rgba(${c},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawSky(gy) {
  const g = ctx.createLinearGradient(0, 0, 0, gy);
  g.addColorStop(0, "#04050f");
  g.addColorStop(0.6, "#111a3d");
  g.addColorStop(1, "#3a2450");
  ctx.fillStyle = g;
  ctx.fillRect(-W, -H, W * 3, H * 3);
  for (let i = 0; i < 80; i++) {
    ctx.fillStyle = `rgba(246,245,240,${0.2 + 0.6 * Math.abs(Math.sin(clock * 1.3 + i))})`;
    ctx.fillRect(((i * 0.61803) % 1) * W, ((i * 0.3779) % 1) * gy * 0.7, 1.6, 1.6);
  }
  ctx.globalCompositeOperation = "lighter";
  for (const l of glows) glow(l.x, l.y, 330, l.c, l.life * 0.24);
  ctx.globalCompositeOperation = "source-over";
}
function drawFireworks() {
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (const r of rockets) {
    if (r.trail.length > 1) {
      ctx.strokeStyle = `rgba(${r.c},0.48)`;
      ctx.lineWidth = 2.4;
      path(r.trail);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,226,140,.85)";
    ctx.lineWidth = 3;
    path([[r.x - r.vx * 0.08, r.y - r.vy * 0.08], [r.x, r.y]]);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.fillRect(r.x - 2.5, r.y - 5, 5, 9);
  }
  for (const p of sparks) {
    const baseA = Math.min(1, (p.life / p.max) * 1.65);
    const flicker = p.strobe ? (0.35 + 0.65 * Math.abs(Math.sin(clock * 28 + p.phase))) : 1;
    const a = baseA * flicker;
    if (p.trail.length > 1) {
      ctx.strokeStyle = `rgba(${p.c},${a * 0.45})`;
      ctx.lineWidth = Math.max(1, p.w * 0.65);
      path(p.trail);
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(${p.c},${a})`;
    ctx.lineWidth = p.w;
    path([[p.x - p.vx * 0.06, p.y - p.vy * 0.06], [p.x, p.y + 0.1]]);
    ctx.stroke();
    if (p.core && a > 0.35) {
      ctx.fillStyle = `rgba(255,252,240,${a * 0.85})`;
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
  }
  ctx.globalCompositeOperation = "source-over";
}
function drawTown({ gy, s }) {
  const edge = `rgba(${rim},${0.18 + rimLevel * 0.65})`;
  for (let i = -5; i < 24; i++) {
    const x = (i * W) / 18, w = W / 18 + 2, h = H * (0.13 + ((i * 37 + 700) % 13) * 0.012);
    ctx.fillStyle = "#141b3a";
    ctx.fillRect(x, gy - h, w, h);
    ctx.fillStyle = edge;
    ctx.fillRect(x, gy - h, w, 1);
  }
  const step = 118 * s;
  for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += step) {
    const h = (62 + ((i * 53) % 46)) * s, w = step - 8;
    ctx.fillStyle = "#090c1a";
    ctx.fillRect(x, gy - h, w, h);
    path([[x - 6, gy - h], [x + w / 2, gy - h - 28 * s], [x + w + 6, gy - h]], true);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,196,96,.55)";
    for (let j = 0; j < 2; j++) if ((i + j) % 3) ctx.fillRect(x + (18 + j * 48) * s, gy - h + 16 * s, 16 * s, 20 * s);
  }
  const poles = [W * 0.07, W * 0.94];
  ctx.strokeStyle = "#03040a";
  ctx.lineWidth = 7 * s;
  for (const x of poles) {
    path([[x, gy], [x, gy - 260 * s]]); ctx.stroke();
    path([[x - 24 * s, gy - 244 * s], [x + 24 * s, gy - 244 * s]]); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(150,168,215,.3)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const y = gy - (244 - i * 13) * s;
    ctx.beginPath();
    ctx.moveTo(-W * 0.4, y - 40);
    ctx.quadraticCurveTo(-W * 0.1, y + 30, poles[0], y);
    ctx.quadraticCurveTo(W / 2, y + (40 + i * 14) * s, poles[1], y);
    ctx.quadraticCurveTo(W * 1.15, y + 30, W * 1.4, y - 30);
    ctx.stroke();
  }
  const px = poles[0] + 30 * s, py = gy - 180 * s + Math.sin(clock * 1.6) * 2;
  glow(px, py, 55 * s, "255,190,80", 0.45);
  ctx.fillStyle = "#ffcf5c";
  path(Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * TAU - TAU / 4, r = (i % 2 ? 8 : 20) * s;
    return [px + Math.cos(a) * r, py + Math.sin(a) * r];
  }), true);
  ctx.fill();
}
function drawStreet({ gy }) {
  const g = ctx.createLinearGradient(0, gy, 0, H);
  g.addColorStop(0, "#1b2038");
  g.addColorStop(1, "#06070f");
  ctx.fillStyle = g;
  ctx.fillRect(-W, gy, W * 3, H * 2);
  ctx.fillStyle = `rgba(${rim},${0.15 + rimLevel * 0.4})`;
  ctx.fillRect(-W, gy, W * 3, 2);
  ctx.globalCompositeOperation = "lighter";
  for (const l of glows) {
    ctx.fillStyle = `rgba(${l.c},${l.life * 0.18})`;
    for (let i = 0; i < 6; i++) {
      const w = 74 - i * 8;
      ctx.fillRect(l.x - w / 2 + Math.sin(clock * 6 + i) * 5, gy + 9 + i * 13, w, 3);
    }
  }
  ctx.globalCompositeOperation = "source-over";
}
function drawFountain({ fx, gy, s }, lit) {
  ctx.save();
  ctx.translate(fx, gy);
  ctx.scale(s, s);
  if (lit) glow(0, -50, 130, "255,196,80", 0.4 + Math.random() * 0.1);
  ctx.fillStyle = "#e8352b";
  path([[-18, 0], [-6, -44], [6, -44], [18, 0]], true);
  ctx.fill();
  ctx.strokeStyle = "#05060c";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#ffd45c";
  path([[-12, -19], [12, -19], [15, -10], [-15, -10]], true);
  ctx.fill();
  ctx.restore();
}

/* ---------- stick people (posed facing right, mirrored with f) ---------- */
function limb([a, b, c], color) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.quadraticCurveTo(...b, ...c);
  ctx.strokeStyle = "#05060c"; ctx.lineWidth = 11; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.stroke();
}
function oval(x, y, rx, ry, fill, line = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
  if (line) { ctx.strokeStyle = "#05060c"; ctx.lineWidth = line; ctx.stroke(); }
}
function person(x, y, s, { f = 1, sq = 1, lean = 0, crouch = 0, hop = 0, legs, armB, armF, shirt = "#fff", face = "calm", prop }) {
  ctx.save();
  ctx.translate(x, y);
  oval(0, 4 * s, 26 * s, 6 * s, "rgba(0,0,0,.5)");
  ctx.translate(0, -hop * s);
  ctx.scale(s * f * (2 - sq), s * sq);
  ctx.lineCap = ctx.lineJoin = "round";
  const hip = [0, -36 + crouch], neck = [lean, -70 + crouch * 1.4];
  const hx = lean * 1.3, hy = -91 + crouch * 1.5, sh = [neck[0], neck[1] + 6];
  legs = legs || [[[-9, -18], [-13, 0]], [[9, -18], [13, 0]]];
  for (const [knee, foot] of legs) limb([hip, knee, foot], "#fff");
  limb([sh, ...armB], "#c9d2e8");
  limb([hip, [lean * 0.3, -54 + crouch], neck], shirt);
  oval(hx, hy, 21, 22, "#fff", 4);
  ctx.strokeStyle = "#05060c"; ctx.lineWidth = 3;
  for (let i = -1; i < 2; i++) { path([[hx + i * 6, hy - 21], [hx + i * 9 - 3, hy - 30]]); ctx.stroke(); }
  for (const ex of [hx + 3, hx + 14]) {
    if (face === "shock") { oval(ex, hy - 4, 6, 8, "#fff", 2); oval(ex + 1, hy - 4, 2, 2, "#05060c"); }
    else if (face === "laugh") { path([[ex - 4, hy - 2], [ex, hy - 7], [ex + 4, hy - 2]]); ctx.stroke(); }
    else oval(ex, hy - 4, 2.6, 3.2, "#05060c");
  }
  if (face === "shock") oval(hx + 9, hy + 11, 5, 7, "#05060c");
  else if (face === "laugh") { ctx.beginPath(); ctx.arc(hx + 9, hy + 7, 7, 0, Math.PI); ctx.fillStyle = "#05060c"; ctx.fill(); }
  else { path([[hx + 4, hy + 9], [hx + 14, hy + 8]]); ctx.stroke(); }
  limb([sh, ...armF], "#fff");
  if (prop) prop(armF[1]);
  ctx.restore();
}
const lighter = ([x, y]) => {
  oval(x + 3, y, 5, 4, "#80e8ff", 2);
  oval(x + 9, y - 5 - Math.random() * 3, 3, 6, "#ffd45c");
};
const camPhone = ([x, y]) => {
  ctx.fillStyle = "#05060c"; ctx.fillRect(x - 7, y - 20, 15, 28);
  ctx.fillStyle = "#80e8ff"; ctx.fillRect(x - 4.5, y - 17, 10, 21);
  oval(x + 1, y - 12, 2.5, 2.5, "#ff3b2f");
};
function shout(text, x, y, size, color = "#fff") {
  ctx.font = `${size}px "Bebas Neue", Impact, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#05060c"; ctx.lineWidth = 6; ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function drawCast(L) {
  const { s, gy, fx, cx } = L, x = runnerX(L);
  const breathe = 1 + Math.sin(clock * 3) * 0.02;
  if (phase === "idle") {
    person(x, gy, s, { sq: breathe, shirt: "#ff5a4f", armB: [[-16, -52], [-14, -36]], armF: [[18, -50], [30, -48]], prop: lighter });
  } else if (phase === "windup") {
    const rear = t < 0.28, p = clamp((t - 0.28) / 0.4, 0, 1);
    person(x, gy, s, {
      shirt: "#ff5a4f", lean: rear ? -10 * (t / 0.28) : lerp(-10, 20, p), crouch: rear ? 0 : 13 * p,
      sq: rear ? 1.08 : lerp(1.08, 0.88, p), armB: [[-24, -54], [-30, -40]],
      armF: rear ? [[6, -46], [12, -52]] : [[lerp(10, 36, p), -36], [lerp(14, 52, p), lerp(-50, -34, p)]], prop: lighter
    });
  } else if (phase === "fuse") {
    const p = clamp(t / 0.5, 0, 1), jump = Math.sin(p * Math.PI);
    person(x, gy, s, {
      shirt: "#ff5a4f", face: "shock", hop: jump * 34, sq: 1 + 0.28 * jump, lean: -10,
      armB: [[-34, -70], [-30, -104]], armF: [[30, -72], [30, -108]]
    });
    shout("!", x, gy - 155 * s, 46 * s, "#ffd45c");
  } else if (phase === "sprint") {
    const c = t * 23, step = (o) => [[Math.sin(c + o) * 15 + 9, -20], [Math.sin(c + o) * 30, -Math.max(0, Math.cos(c + o)) * 22]];
    person(x, gy, s, {
      f: -1, shirt: "#ff5a4f", face: "shock", lean: 18, sq: 1 + Math.sin(c * 2) * 0.07, hop: Math.abs(Math.sin(c)) * 9,
      legs: [step(0), step(Math.PI)],
      armB: [[-12, -84], [-22 + Math.cos(c) * 16, -100 + Math.sin(c) * 14]],
      armF: [[38, -76], [42 + Math.sin(c) * 14, -100 + Math.cos(c) * 16]]
    });
    shout("TAKBO!", x + 60 * s, gy - 150 * s - Math.sin(t * 30) * 3, 40 * s, "#bef264");
  } else {
    person(x, gy, s, { sq: breathe, shirt: "#ff5a4f", face: "shock", armB: [[-20, -48], [-22, -32]], armF: [[20, -48], [22, -32]] });
  }
  const laughing = phase !== "idle" && phase !== "windup";
  person(cx, gy, s, {
    f: -1, shirt: "#80e8ff", face: laughing ? "laugh" : "calm", sq: laughing ? 1 + Math.sin(clock * 15) * 0.04 : breathe,
    armB: [[-14, -50], [-8, -36]], armF: [[24, -52], [32, -74]], prop: camPhone
  });
}

/* ---------- skit state machine ---------- */
function go(next) { phase = next; t = 0; }
function startPutukan() {
  if (phase !== "idle") return;
  unlockAudio();
  userPaused = false;
  buffering = false;
  video.muted = muted;
  video.preload = "auto";
  video.load();
  hero.classList.add("hidden");
  go("windup");
  syncVolume();
  launch(W * 0.25, H * 0.24, true, "heart");
  launch(W * 0.74, H * 0.16, true, "star");
}
function updatePlayUI() {
  const showPause = phase === "live" && !ended && userPaused && video.paused;
  pauseBadge.classList.toggle("hidden", !showPause);
  playBtn.textContent = video.paused ? "Play" : "Pause";
}
function playVideo() {
  userPaused = false;
  const p = video.play();
  if (p) p.catch((err) => {
    if (err.name === "NotAllowedError" && !muted) { muted = true; syncVolume(); playVideo(); }
    else updatePlayUI();
  });
}
function setBadge(isEnded) {
  ended = isEnded;
  badge.textContent = isEnded ? "ENDED" : "LIVE";
  badge.classList.toggle("ended", isEnded);
  endScreen.classList.toggle("hidden", !isEnded);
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
  userPaused = false;
  buffering = false;
  video.currentTime = 0;
  syncVolume();
  playVideo();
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
  userPaused = false;
  buffering = false;
  video.pause();
  video.currentTime = 0;
  setBadge(false);
  clearFeed();
  phone.classList.remove("open");
  phone.classList.add("hidden");
  pauseBadge.classList.add("hidden");
  hero.classList.remove("hidden");
  rockets.length = sparks.length = puffs.length = glows.length = 0;
  shake = flash = crackleIn = 0;
  Object.assign(cam, { x: W / 2, y: H / 2, z: 1 });
  syncVolume();
}
function togglePlay() {
  if (phase !== "live") return;
  if (ended) return startFeed();
  if (video.paused) {
    playVideo();
  } else {
    userPaused = true;
    video.pause();
    updatePlayUI();
  }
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
  if (reactions.children.length > 24) return;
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
  if (!text || phase !== "live") return;
  comment("You", text);
  react("🔥");
  input.value = "";
}

/* ---------- input ---------- */
const skyLaunch = (e) => launch((e.clientX - W / 2) / cam.z + cam.x, Math.min((e.clientY - H / 2) / cam.z + cam.y, H * 0.62), true);
stage.addEventListener("pointerdown", skyLaunch);
phone.addEventListener("pointerdown", (e) => { if (e.target === phone) skyLaunch(e); });
addEventListener("pointerdown", unlockAudio, true);
$("putukanBtn").addEventListener("click", startPutukan);
$("videoScreen").addEventListener("click", (e) => { if (!e.target.closest("button")) !ended && togglePlay(); });
playBtn.addEventListener("click", togglePlay);
muteBtn.addEventListener("click", () => { muted = !muted; syncVolume(); });
$("replayBtn").addEventListener("click", reset);
$("endedReplayBtn").addEventListener("click", startFeed);
$("sendCommentBtn").addEventListener("click", send);
input.addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
document.querySelectorAll(".react-btn").forEach((b) => b.addEventListener("click", () => react(b.dataset.emoji)));
addEventListener("click", (e) => { if (e.detail > 0) e.target.closest("button")?.blur(); });
addEventListener("keydown", (e) => {
  if (e.target === input || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  unlockAudio();
  const k = e.key.toLowerCase();
  if (k === "m") { muted = !muted; syncVolume(); }
  else if (k === "r") reset();
  else if (k === "k" || (e.code === "Space" && !e.target.closest("button"))) {
    e.preventDefault();
    phase === "idle" ? startPutukan() : togglePlay();
  }
});
video.addEventListener("volumechange", () => {
  muted = video.muted;
  muteBtn.textContent = muted ? "Unmute" : "Mute";
});
video.addEventListener("playing", () => { buffering = false; userPaused = false; updatePlayUI(); });
video.addEventListener("waiting", () => { buffering = true; });
video.addEventListener("stalled", () => { buffering = true; });
video.addEventListener("canplay", () => {
  if (phase === "live" && !ended && !userPaused && buffering && video.paused) playVideo();
});
video.addEventListener("pause", () => {
  if (phase === "live" && !ended && !userPaused) {
    setTimeout(() => {
      if (phase === "live" && !ended && !userPaused && video.paused) playVideo();
    }, 120);
  }
  updatePlayUI();
});
video.addEventListener("ended", () => {
  if (phase !== "live") return;
  userPaused = false;
  setBadge(true);
  updatePlayUI();
});
video.addEventListener("error", () => {
  if (phase !== "live") return;
  userPaused = false;
  setBadge(true);
  updatePlayUI();
});

/* ---------- loop ---------- */
function update(dt) {
  clock += dt;
  t += dt;
  const L = layout();

  if ((rocketIn -= dt) <= 0) {
    rocketIn = phase === "idle" ? rand(0.75, 1.4) : phase === "live" ? rand(1.2, 2.1) : rand(0.32, 0.65);
    launch();
  }
  if (phase === "windup" && t > 0.85) { go("fuse"); sfx("squeak"); }
  else if (phase === "fuse" && t > 0.55) go("sprint");
  else if (phase === "sprint" && t > 1.4) go("pan");
  else if (phase === "pan" && t > 0.95) openLive();

  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.trail.push([r.x, r.y]);
    if (r.trail.length > 7) r.trail.shift();
    r.vy += r.G * dt; r.x += r.vx * dt; r.y += r.vy * dt;
    if (Math.random() < 0.55) spark(r.x, r.y, rand(-25, 25), rand(30, 90), "255,190,90", 0.35, 120, 2, 1.4);
    if (r.vy >= -40) { rockets.splice(i, 1); detonate(r); }
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i], d = Math.exp(-p.drag * dt);
    p.trail.push([p.x, p.y]);
    if (p.trail.length > 4) p.trail.shift();
    p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt;
    if (p.split && p.life <= 0.32) {
      p.split = false;
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * TAU;
        spark(p.x, p.y, Math.cos(a) * 110, Math.sin(a) * 110, "255,250,230", 0.42, 120, 2.2, 1.8);
      }
    }
    if (p.life <= 0) sparks.splice(i, 1);
  }
  for (let i = glows.length - 1; i >= 0; i--) if ((glows[i].life -= dt * 1.2) <= 0) glows.splice(i, 1);

  const fountain = phase === "fuse" || phase === "sprint" || phase === "pan";
  if (fountain) {
    const n = 260 * dt + Math.random();
    for (let i = 1; i < n; i++) spark(L.fx, L.gy - 44 * L.s, rand(-110, 110) * L.s, rand(-520, -200) * L.s, pick(["255,215,110", "255,250,230", "80,220,240"]), rand(0.4, 0.9), 520, 0.6, 2);
    crackleIn = Math.max(crackleIn, 0.1);
  }
  if (crackleIn > 0) { crackleIn -= dt; if (Math.random() < dt * 22) sfx("crackle"); }

  if ((puffIn -= dt) <= 0 && phase !== "idle" && phase !== "live") {
    puffIn = 0.07;
    const x = runnerX(L);
    if (fountain) puffs.push({ x: L.fx + rand(-12, 12), y: L.gy - 55 * L.s, vx: rand(-25, 25), vy: rand(-70, -35), r: 9 * L.s, life: 1 });
    if (phase === "sprint" && t < 1.3) {
      puffs.push({ x: x + 30 * L.s, y: L.gy - 6, vx: rand(30, 90), vy: rand(-30, -5), r: 7 * L.s, life: 0.8 });
      puffs.push({ x, y: L.gy - 105 * L.s, vx: rand(60, 140), vy: rand(-90, -30), r: 4 * L.s, life: 0.6, sweat: true });
    }
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.sweat) p.vy += 420 * dt; else p.r += 18 * dt;
    if ((p.life -= dt * 1.1) <= 0) puffs.splice(i, 1);
  }

  if (phase === "pan") {
    const p = clamp(t / 0.95, 0, 1), c = 2.6;
    const e = p < 0.5 ? (4 * p * p * ((c + 1) * 2 * p - c)) / 2 : ((2 * p - 2) ** 2 * ((c + 1) * (2 * p - 2) + c) + 2) / 2;
    cam.x = lerp(W / 2, L.cx - 32 * L.s, e);
    cam.y = lerp(H / 2, L.gy - 84 * L.s, e);
    cam.z = calm ? 1 : 1 + 3.2 * e;
  } else {
    const k = 1 - Math.exp(-5 * dt);
    cam.x = lerp(cam.x, W / 2, k); cam.y = lerp(cam.y, H / 2, k); cam.z = lerp(cam.z, 1, k);
  }

  if (phase === "live" && !ended && !video.paused) {
    const sec = Math.floor(video.currentTime);
    $("liveTimer").textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
    if ((feedIn -= dt) <= 0) {
      feedIn = 1.3;
      comment(...SEED[feedIdx % SEED.length]);
      react(["🔥", "😂", "❤️", "🤯"][feedIdx++ % 4]);
      viewers += (rand(20, 90)) | 0;
      $("viewerCount").textContent = `👁 ${(viewers / 1000).toFixed(1)}K`;
    }
  }
  rimLevel *= Math.exp(-2.5 * dt);
  shake *= Math.exp(-7 * dt);
  flash *= Math.exp(-9 * dt);
}

function draw() {
  const L = layout(), fountain = phase === "fuse" || phase === "sprint" || phase === "pan";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.translate(W / 2 + rand(-shake, shake) / 2, H / 2 + rand(-shake, shake) / 2);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  drawSky(L.gy);
  drawTown(L);
  drawStreet(L);
  drawFireworks();
  drawFountain(L, fountain);
  drawCast(L);
  for (const p of puffs) {
    ctx.globalAlpha = Math.min(1, p.life);
    if (p.sweat) oval(p.x, p.y, p.r * 0.7, p.r, "#9beaff", 2);
    else oval(p.x, p.y, p.r, p.r * 0.85, "rgba(205,212,232,.45)", 1.5);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (phase === "pan" && t > 0.35 && !calm) {
    ctx.strokeStyle = "rgba(255,255,255,.35)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 22; i++) {
      const y = rand(0, H), x = rand(-W * 0.2, W);
      path([[x, y], [x + rand(60, 220), y]]);
      ctx.stroke();
    }
  }
  if (flash > 0.005) {
    ctx.fillStyle = `rgba(255,244,214,${flash})`;
    ctx.fillRect(0, 0, W, H);
  }
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
