const $ = (id) => document.getElementById(id);
const stage = $("stage");
let ctx = stage.getContext("2d", { alpha: false });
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
const STYLES = ["chrysanthemum", "willow", "ring", "double-ring", "heart", "star", "crossette", "palm", "brocade", "peony", "spiral", "year", "changing", "crackle", "saturn", "kamuro", "rosette", "fountain"];
const color = () => (Math.random() * WHITE) | 0;

let phase = "idle", t = 0, clock = 0, ended = false, userPaused = false, blocked = false, buffering = false, muted = false;
let shake = 0, flash = 0, rocketIn = 0.2, crackleIn = 0, puffIn = 0, feedIn = 0, feedIdx = 0, viewers = 1420;
let rim = 1, rimLevel = 0, playToken = 0;

function sprite(w, h, paint, opaque) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d", { alpha: !opaque }));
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
  const day = (night, daytime) => (light ? daytime : night);
  const { gy, s } = L;
  const sky = g.createLinearGradient(0, 0, 0, gy);
  (light ? ["#1f6fc4", "#5aa9e6", "#ffd2a1", "#ffab7a"] : ["#030410", "#0f1942", "#33245a", "#6a3558"]).forEach((c, i) => sky.addColorStop([0, 0.55, 0.86, 1][i], c));
  g.fillStyle = sky; g.fillRect(-W, -H, W * 3, H * 3);
  if (light) {
    g.drawImage(GLOW[GOLD], W * 0.83 - 80, H * 0.13 - 80, 160, 160);
    g.fillStyle = "#fff0a8"; g.beginPath(); g.arc(W * 0.83, H * 0.13, 20, 0, TAU); g.fill();
  } else {
  g.fillStyle = "#cfd8f5";
  for (let i = 0; i < 150; i++) {
    g.globalAlpha = 0.2 + (i % 5) * 0.12;
    g.fillRect((((i * 0.61803) % 1) * 1.6 - 0.3) * W, ((i * 0.3779) % 1) * gy * 0.75 - H * 0.1, 1.4, 1.4);
  }
  g.globalAlpha = 1;
  g.drawImage(GLOW[WHITE], W * 0.83 - 45, H * 0.13 - 45, 90, 90);
  g.fillStyle = "#f4efd8"; g.beginPath(); g.arc(W * 0.83, H * 0.13, 13, 0, TAU); g.fill();
  g.fillStyle = "#0a1030"; g.beginPath(); g.arc(W * 0.83 + 7, H * 0.13 - 4, 12, 0, TAU); g.fill();

  g.save();
  for (let i = 0; i < 420; i++) {
    const u = (i * 0.61803) % 1, off = Math.sin(i * 12.9898) * Math.cos(i * 4.1414);
    g.globalAlpha = 0.12 + ((i * 7) % 10) * 0.035; g.fillStyle = i % 9 ? "#dfe6ff" : "#ffe4b5";
    g.fillRect(u * W, H * 0.34 - u * H * 0.3 + off * H * 0.09, i % 13 ? 1.2 : 2.2, i % 13 ? 1.2 : 2.2);
  }
  g.globalAlpha = 1;
  }
  const dawn = g.createRadialGradient(W / 2, gy, 0, W / 2, gy, W * 0.62);
  dawn.addColorStop(0, "rgba(255,140,90,.26)"); dawn.addColorStop(1, "rgba(255,140,90,0)");
  g.fillStyle = dawn; g.fillRect(-W * 0.4, 0, W * 1.8, gy);
  for (const [color, base, amp, seed] of [[day("#2b2a58", "#5f8f84"), 0.4, 0.07, 1.7], [day("#352f60", "#4f8a5c"), 0.33, 0.05, 4.2]]) {
    g.fillStyle = color; g.beginPath(); g.moveTo(-W * 0.4, gy);
    for (let x = -W * 0.4; x <= W * 1.4; x += W / 24) g.lineTo(x, gy - H * (base + amp * Math.sin(x / (W * 0.13) + seed) * Math.cos(x / (W * 0.31) + seed)));
    g.lineTo(W * 1.4, gy); g.closePath(); g.fill();
  }
  g.restore();

  const haze = (a) => {
    const h = g.createLinearGradient(0, gy - H * 0.22, 0, gy);
    h.addColorStop(0, "rgba(190,110,150,0)"); h.addColorStop(1, `rgba(190,110,150,${a})`);
    g.fillStyle = h; g.fillRect(-W, gy - H * 0.22, W * 3, H * 0.22);
  };
  g.fillStyle = day("#453663", "#a8b4c8");
  for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += 44 * s) {
    const top = gy - H * (0.23 + ((i * 29) % 13) * 0.009);
    g.fillRect(x, top, 40 * s, gy - top);
    if (i % 5 === 2) g.fillRect(x + 18 * s, top - 26 * s, 2, 26 * s);
  }
  const mx = W * 0.29, my = gy - H * 0.47;
  path(g, [[mx - 9 * s, gy], [mx - 4 * s, my], [mx, my - 14 * s], [mx + 4 * s, my], [mx + 9 * s, gy]], true); g.fill();
  g.fillRect(mx - 22 * s, gy - H * 0.3, 44 * s, H * 0.3);
  g.fillStyle = light ? "rgba(30,45,75,.55)" : "rgba(255,206,130,.5)";
  for (let i = 0; i < 90; i++) g.fillRect((((i * 0.61803) % 1) * 1.8 - 0.4) * W, gy - H * (0.14 + ((i * 0.317) % 1) * 0.09), 2 * s, 3 * s);
  haze(0.4);

  g.save();
  g.lineCap = "round";
  const chx = W * 0.8, chy = gy - H * 0.22;
  g.fillStyle = day("#2a2450", "#dccba6");
  g.fillRect(chx, chy, 78 * s, gy - chy); path(g, [[chx, chy], [chx + 39 * s, chy - 34 * s], [chx + 78 * s, chy]], true); g.fill();
  g.fillRect(chx + 78 * s, chy - 58 * s, 28 * s, gy - chy + 58 * s);
  path(g, [[chx + 76 * s, chy - 58 * s], [chx + 92 * s, chy - 96 * s], [chx + 108 * s, chy - 58 * s]], true); g.fill();
  g.strokeStyle = "#ffe29a"; g.lineWidth = 2.5 * s;
  path(g, [[chx + 92 * s, chy - 112 * s], [chx + 92 * s, chy - 96 * s]]); g.stroke(); path(g, [[chx + 86 * s, chy - 107 * s], [chx + 98 * s, chy - 107 * s]]); g.stroke();
  g.fillStyle = light ? "#46597a" : "#ffd27a";
  g.beginPath(); g.arc(chx + 39 * s, chy - 4 * s, 10 * s, 0, TAU); g.fill();
  for (const [x, y] of [[14, 20], [36, 20], [58, 20], [87, -40], [87, -12]]) g.fillRect(chx + x * s, chy + y * s, 7 * s, 14 * s);
  for (const [u, tall] of [[0.12, 0.31], [0.47, 0.27], [0.74, 0.29]]) {
    const x = W * u, y = gy - H * tall;
    g.strokeStyle = day("#191a38", "#7a5230"); g.lineWidth = 5 * s;
    g.beginPath(); g.moveTo(x - 8 * s, gy); g.quadraticCurveTo(x - 10 * s, gy - H * tall * 0.5, x, y); g.stroke();
    g.lineWidth = 3.5 * s; g.strokeStyle = day("#191a38", "#2e7d36");
    for (const [dx, dy] of [[-34, 8], [-26, -14], [-4, -24], [20, -18], [34, 4], [14, 16]]) {
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dx * s * 0.6, y + (dy - 14) * s, x + dx * s, y + dy * s); g.stroke();
    }
  }
  g.restore();

  const fx = W * 0.37, fy = gy - H * 0.27, fr = H * 0.115;
  g.save();
  g.strokeStyle = day("#5a4d8c", "#eef2fb"); g.lineWidth = 2.5 * s; g.lineCap = "round";
  path(g, [[fx - fr * 0.6, gy], [fx, fy], [fx + fr * 0.6, gy]]); g.stroke();
  g.beginPath(); g.arc(fx, fy, fr, 0, TAU); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU, x = fx + Math.cos(a) * fr, y = fy + Math.sin(a) * fr;
    path(g, [[fx, fy], [x, y]]); g.stroke();
    g.fillStyle = PAL[i % 6]; g.fillRect(x - 4 * s, y - 2 * s, 8 * s, 8 * s);
    if (!light) { g.globalAlpha = 0.5; g.drawImage(GLOW[i % 6], x - 11 * s, y - 9 * s, 22 * s, 22 * s); g.globalAlpha = 1; }
  }
  g.restore();

  rimPath = new Path2D();
  for (const [fill, base, vary, width] of [[day("#2a2b57", "#b9a6a0"), 0.2, 0.012, 58], [day("#161a3a", "#c9a27e"), 0.12, 0.01, 74]]) {
    g.fillStyle = g.strokeStyle = fill;
    g.lineWidth = 2;
    for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += width * s) {
      const top = gy - H * (base + ((i * 37 + width) % 11) * vary);
      g.fillRect(x, top, width * s - 3, gy - top);
      if (i % 4 === 1) { g.fillRect(x + 12 * s, top - 14 * s, 18 * s, 10 * s); g.fillRect(x + 14 * s, top - 4 * s, 2, 4 * s); g.fillRect(x + 27 * s, top - 4 * s, 2, 4 * s); }
      if (i % 2) for (let k = 0; k < 4; k++) {
        g.fillStyle = light ? "#3d5272" : k % 3 ? "#d99a58" : "#8fd8ef";
        g.fillRect(x + (9 + (k % 2) * 24) * s, top + (10 + (k >> 1) * 17) * s, 6 * s, 8 * s);
        g.fillStyle = fill;
      }
      if (i % 3 === 0) { path(g, [[x + 30 * s, top], [x + 30 * s, top - 22 * s], [x + 22 * s, top - 18 * s], [x + 38 * s, top - 18 * s]]); g.stroke(); }
    }
  }
  haze(0.22);
  const step = 118 * s, lit = [];
  for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += step) {
    const h = (58 + ((i * 53) % 46)) * s, w = step - 8, roof = gy - h;
    g.fillStyle = day("#080a16", ["#e8b05c", "#79b8ad", "#e08a6c", "#d6cf8a"][i % 4]);
    g.fillRect(x, roof, w, h);
    g.fillStyle = day("#080a16", i % 2 ? "#a8432f" : "#6d7f8c");
    path(g, [[x - 6, roof], [x + w / 2, roof - 28 * s], [x + w + 6, roof]], true); g.fill();
    rimPath.moveTo(x - 6, roof); rimPath.lineTo(x + w / 2, roof - 28 * s); rimPath.lineTo(x + w + 6, roof);
    for (let j = 0; j < 2; j++) if ((i + j) % 3) {
      const wx = x + (18 + j * 48) * s;
      lit.push(wx + 8 * s);
      if (!light) { g.globalAlpha = 0.6; g.drawImage(GLOW[GOLD], wx - 18 * s, roof - s, 52 * s, 52 * s); g.globalAlpha = 1; }
      g.fillStyle = light ? "#52698c" : "#ffc266"; g.fillRect(wx, roof + 16 * s, 16 * s, 18 * s);
      g.fillStyle = day("#080a16", "#f1ead8"); g.fillRect(wx + 7 * s, roof + 16 * s, 2 * s, 18 * s); g.fillRect(wx, roof + 24 * s, 16 * s, 2 * s);
    }
  }
  if (light) {
    g.fillStyle = "rgba(255,255,255,.88)";
    for (const [u, v, k] of [[0.1, 0.2, 1], [0.42, 0.09, 0.7], [0.68, 0.27, 0.85]]) {
      g.beginPath();
      for (const [dx, dy, r] of [[0, 0, 18], [22, -9, 23], [48, -2, 19], [24, 5, 20]]) {
        const x = W * u + dx * s * k, y = H * v + dy * s * k;
        g.moveTo(x + r * s * k, y); g.arc(x, y, r * s * k, 0, TAU);
      }
      g.fill();
    }
    g.strokeStyle = "#2c3e63"; g.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const x = W * (0.2 + i * 0.035), y = H * (0.16 + (i % 2) * 0.03);
      path(g, [[x - 6, y - 3], [x, y], [x + 6, y - 3]]); g.stroke();
    }
  }
  g.save();
  g.lineCap = "round";
  const bx2 = W * 0.71, by2 = gy - H * 0.255;
  g.fillStyle = day("#20254a", "#6d7891"); g.fillRect(bx2 + 14 * s, by2, 4 * s, 46 * s); g.fillRect(bx2 + 92 * s, by2, 4 * s, 46 * s);
  g.fillStyle = day("#3b1d5e", "#c2410c"); g.fillRect(bx2, by2 - 34 * s, 110 * s, 36 * s);
  g.strokeStyle = day("#f472b6", "#fff3c4"); g.lineWidth = 2 * s; g.strokeRect(bx2 + 3 * s, by2 - 31 * s, 104 * s, 30 * s);
  g.fillStyle = day("#fde047", "#fff8e1"); g.font = `900 ${17 * s}px sans-serif`; g.textAlign = "center"; g.fillText("HELLO 2027", bx2 + 55 * s, by2 - 10 * s);
  for (const u of [0.22, 0.87]) {
    const x = W * u, y = gy - 112 * s;
    if (!light) {
      const pool = g.createRadialGradient(x + 18 * s, y, 0, x + 18 * s, y, 90 * s);
      pool.addColorStop(0, "rgba(255,214,140,.34)"); pool.addColorStop(1, "rgba(255,214,140,0)");
      g.fillStyle = pool; g.fillRect(x - 72 * s, y - 90 * s, 180 * s, 180 * s);
    }
    g.strokeStyle = day("#262c52", "#4b5563"); g.lineWidth = 4 * s;
    g.beginPath(); g.moveTo(x, gy); g.lineTo(x, y); g.quadraticCurveTo(x + 2 * s, y - 12 * s, x + 18 * s, y - 6 * s); g.stroke();
    g.fillStyle = day("#ffe8a8", "#cbd5e1"); g.beginPath(); g.arc(x + 19 * s, y - 2 * s, 5 * s, 0, TAU); g.fill();
  }
  const lx = W * 0.5, ly = gy - 98 * s;
  g.strokeStyle = day("rgba(210,215,240,.35)", "#55607a"); g.lineWidth = 1;
  g.beginPath(); g.moveTo(lx, ly); g.quadraticCurveTo(lx + 60 * s, ly + 14 * s, lx + 120 * s, ly); g.stroke();
  ["#ef4444", "#38bdf8", "#f8fafc", "#facc15", "#a78bfa"].forEach((color, i) => {
    const x = lx + (12 + i * 21) * s, y = ly + Math.sin(((i + 0.7) / 5.4) * Math.PI) * 7 * s;
    g.fillStyle = color; g.globalAlpha = light ? 1 : 0.6;
    path(g, [[x, y], [x + 4 * s, y + 2 * s], [x + 13 * s, y], [x + 16 * s, y + 7 * s], [x + 12 * s, y + 9 * s], [x + 12 * s, y + 18 * s], [x + 3 * s, y + 18 * s], [x + 3 * s, y + 8 * s], [x - 1 * s, y + 6 * s]], true);
    g.fill();
  });
  g.restore();
  if (light) {
    for (const [u, v, fill] of [[0.2, 0.3, "#ef4444"], [0.86, 0.24, "#facc15"], [0.6, 0.14, "#22c55e"]]) {
      const x = W * u, y = H * v, k = 16 * s;
      g.strokeStyle = "rgba(30,45,75,.5)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y + k); g.quadraticCurveTo(x - 20 * s, y + 70 * s, x - 50 * s, y + 130 * s); g.stroke();
      g.fillStyle = fill; path(g, [[x, y - k], [x + k * 0.75, y], [x, y + k], [x - k * 0.75, y]], true); g.fill();
      g.strokeStyle = "#1f2a44"; g.lineWidth = 1.5; g.stroke();
      path(g, [[x, y - k], [x, y + k]]); g.stroke(); path(g, [[x - k * 0.75, y], [x + k * 0.75, y]]); g.stroke();
    }
  } else {
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const [u, tilt, rgb] of [[0.18, 0.22, "150,190,255"], [0.76, -0.26, "255,170,220"]]) {
      const x = W * u, beam = g.createLinearGradient(0, gy - H * 0.2, 0, 0);
      beam.addColorStop(0, `rgba(${rgb},.16)`); beam.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = beam;
      path(g, [[x - 5 * s, gy - H * 0.18], [x + W * tilt - 55 * s, 0], [x + W * tilt + 55 * s, 0], [x + 5 * s, gy - H * 0.18]], true); g.fill();
    }
    g.restore();
  }
  for (const [u, up] of [[0.04, 0.212], [0.18, 0.2], [0.555, 0.205]]) {
    const x = W * u, y = gy - H * up;
    g.fillStyle = day("#0d0f22", "#3b3f55");
    for (const d of [0, 15]) {
      g.beginPath(); g.arc(x + d * s, y - 16 * s, 4.5 * s, 0, TAU); g.fill();
      g.fillRect(x + (d - 4) * s, y - 12 * s, 8 * s, 13 * s);
    }
    g.strokeStyle = g.fillStyle; g.lineWidth = 2.5 * s; path(g, [[x + 17 * s, y - 9 * s], [x + 24 * s, y - 20 * s]]); g.stroke();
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
      g.fillStyle = day(PAL[k % 4], "#4a5266");
      g.beginPath(); g.arc(lerp(poles[0], poles[1], p), y + 2 * p * (1 - p) * sag + 4, 2.6 * s, 0, TAU); g.fill();
    }
  }
  parols = [[poles[0] + 30 * s, gy - 228 * s, 1], [poles[1] - 30 * s, gy - 222 * s, 0.9], [W * 0.34, gy - 196 * s, 0.55], [W * 0.66, gy - 192 * s, 0.6]];
  g.save();
  g.lineCap = g.lineJoin = "round";
  for (const [u, up] of [[0.06, 0.2], [0.55, 0.215], [0.93, 0.19]]) {
    const x = W * u, y = gy - H * up;
    g.strokeStyle = "#161a33"; g.lineWidth = 3 * s;
    path(g, [[x - 9 * s, y + 30 * s], [x - 6 * s, y]]); g.stroke();
    path(g, [[x + 9 * s, y + 30 * s], [x + 6 * s, y]]); g.stroke();
    g.fillStyle = "#2b3154"; g.fillRect(x - 13 * s, y - 22 * s, 26 * s, 23 * s);
    g.fillStyle = "#454d7a"; g.fillRect(x - 13 * s, y - 22 * s, 26 * s, 3 * s);
    path(g, [[x + 26 * s, y + 20 * s], [x + 26 * s, y - 26 * s]]); g.stroke();
    for (let k = 0; k < 2; k++) { path(g, [[x + (17 + k * 2) * s, y - (24 - k * 7) * s], [x + (35 - k * 2) * s, y - (24 - k * 7) * s]]); g.stroke(); }
  }
  const sx = W * 0.67, box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(sx + x * s, gy - y * s, w * s, h * s); };
  box(0, 74, 92, 74, "#1b2140"); box(-6, 84, 104, 13, "#b83a34"); box(10, 54, 72, 30, light ? "#6b5a52" : "#ffcb6e");
  for (let i = 0; i < 6; i++) box(14 + i * 11, 36 + (i % 2) * 4, 8, 12 + (i % 2) * 4, ["#e8574a", "#3aa7d8", "#6dbb5a"][i % 3]);
  for (let i = 0; i < 7; i++) box(10 + i * 12, 54, 1.5, 30, "#4a3050");
  g.fillStyle = "#fff6cf"; g.font = `800 ${9 * s}px sans-serif`; g.textAlign = "center"; g.fillText("SARI-SARI STORE", sx + 46 * s, gy - 74 * s);
  const hx = W * 0.17;
  g.strokeStyle = "#20264a"; g.lineWidth = 5 * s; path(g, [[hx, gy], [hx, gy - 118 * s]]); g.stroke();
  g.fillStyle = "#c5cbe0"; g.fillRect(hx - 4 * s, gy - 134 * s, 34 * s, 24 * s);
  g.strokeStyle = "#ff7a2f"; g.lineWidth = 3 * s; path(g, [[hx + 14 * s, gy - 113 * s], [hx + 36 * s, gy - 113 * s]]); g.stroke();
  g.restore();

  g.save();
  g.globalAlpha = 0.55;
  for (let i = 0; i < 3; i++) g.drawImage(CLOUD, W * (0.02 + i * 0.36), H * (0.1 + i * 0.11), 300 * s, 90 * s);
  g.globalCompositeOperation = "lighter";
  g.globalAlpha = 0.8;
  if (!light) for (const [x, y, k] of parols) g.drawImage(GLOW[GOLD], x - 60 * s * k, y - 22 * s * k, 120 * s * k, 120 * s * k);
  g.restore();
  g.save();
  const bx = W * 0.3, by = gy - 66 * s;
  g.fillStyle = "#1d4ed8"; g.fillRect(bx, by, 104 * s, 34 * s);
  g.strokeStyle = "#ffd45c"; g.lineWidth = 2 * s; g.strokeRect(bx + 3 * s, by + 3 * s, 98 * s, 28 * s);
  g.fillStyle = "#fff"; g.textAlign = "center"; g.font = `800 ${10 * s}px sans-serif`;
  g.fillText("MANIGONG", bx + 52 * s, by + 15 * s); g.fillText("BAGONG TAON!", bx + 52 * s, by + 27 * s);
  for (let i = 0, x = -W * 0.2; x < W * 1.2; i++, x += 17 * s) {
    g.fillStyle = light ? "#3c4560" : PAL[i % 6]; g.globalAlpha = 0.9;
    g.beginPath(); g.arc(x, gy - 92 * s + Math.sin(i * 0.55) * 6 * s, 2.2 * s, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  for (const u of [0.02, 0.4, 0.8, 0.99]) {
    const x = W * u, y = gy - 46 * s;
    g.fillStyle = light ? "#6d84a6" : "#ffd58a"; g.fillRect(x, y, 26 * s, 24 * s);
    g.fillStyle = "#241a33"; g.beginPath(); g.arc(x + 13 * s, y + 13 * s, 6 * s, 0, TAU); g.fill(); g.fillRect(x + 6 * s, y + 18 * s, 14 * s, 6 * s);
    g.fillStyle = "#2f8a55"; for (const d of [-4, 1, 6]) { g.beginPath(); g.arc(x + (28 + d) * s, gy - (7 + (d === 1 ? 5 : 0)) * s, 6 * s, 0, TAU); g.fill(); }
  }
  g.restore();

  const road = g.createLinearGradient(0, gy, 0, H);
  road.addColorStop(0, day("#222745", "#8a8884")); road.addColorStop(1, day("#05060e", "#55565a"));
  g.fillStyle = road; g.fillRect(-W, gy, W * 3, H * 2);
  g.fillStyle = day("#2b3050", "#b9b4aa"); g.fillRect(-W, gy + 2, W * 3, 7 * s);
  g.fillStyle = day("#151a33", "#8d887f");
  for (let x = -W * 0.4; x < W * 1.4; x += 30 * s) g.fillRect(x, gy + 2, 2, 7 * s);
  g.fillStyle = "rgba(255,214,120,.22)";
  for (let x = -W * 0.4; x < W * 1.4; x += 70) g.fillRect(x, gy + (H - gy) * 0.55, 34, 3);
  g.fillStyle = "rgba(255,190,100,.13)";
  if (!light) for (const x of lit) for (let k = 0; k < 7; k++) g.fillRect(x - (9 - k) * s + (k % 2) * 4 * s, gy + (7 + k * 9) * s, (18 - k * 2) * s, 3 * s);
}
const CLOUD = sprite(256, 96, (g) => {
  for (const [x, y, r] of [[70, 56, 40], [118, 44, 44], [170, 54, 42], [208, 62, 28]]) {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, "rgba(150,140,200,.34)"); f.addColorStop(1, "rgba(150,140,200,0)");
    g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});
let light = false;
try { light = localStorage.getItem("ebriwan-theme") === "light"; } catch {}
function resize() {
  const prevW = W, prevH = H;
  W = stage.clientWidth || innerWidth || 1;
  H = stage.clientHeight || innerHeight || 1;
  dpr = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(1e6 / (W * H))));
  stage.width = Math.round(W * dpr);
  stage.height = Math.round(H * dpr);
  L = { s: clamp(Math.min(H / 600, W / 400), 0.7, 1.45), gy: H * 0.84, fx: W * 0.45, cx: W * 0.8 };
  const k = dpr, mx = W * 0.4, my = H * 0.35;
  bgBox = [-mx, -my, W + mx * 2, H + my * 2];
  bg = sprite(Math.ceil(bgBox[2] * k), Math.ceil(bgBox[3] * k), (g) => { g.scale(k, k); g.translate(mx, my); paintScene(g);
    if (light) { g.globalCompositeOperation = "screen"; g.fillStyle = "rgb(16,24,32)"; g.fillRect(-W, -H, W * 3, H * 3); }
  }, true);
  cam.x = prevW > 1 ? (cam.x / prevW) * W : W / 2;
  cam.y = prevH > 1 ? (cam.y / prevH) * H : H / 2;
}
const cam = { x: 0, y: 0, z: 1 };
let from = { ...cam };
addEventListener("resize", resize);
resize();

const PAROL = sprite(120, 168, (g) => {
  g.scale(2, 2); g.lineCap = g.lineJoin = "round";
  g.strokeStyle = "#ffcf5c"; g.lineWidth = 1.5;
  path(g, [[30, 0], [30, 18]]); g.stroke();
  for (const d of [-9, 9]) { g.lineWidth = 3; path(g, [[30 + d, 48], [30 + d * 1.9, 78]]); g.stroke(); }
  for (const [r, fill] of [[26, "#ffcf5c"], [17, "#ff5e48"], [8, "#fff3b0"]]) {
    g.fillStyle = fill;
    path(g, Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * TAU - TAU / 4, q = i % 2 ? r * 0.45 : r;
      return [30 + Math.cos(a) * q, 42 + Math.sin(a) * q];
    }), true); g.fill();
  }
});

function ride(paint) {
  const made = [];
  return () => (made[+light] ||= sprite(300, 140, (g) => {
    g.scale(2, 2); g.strokeStyle = "#04050b"; g.lineWidth = 3; g.lineJoin = g.lineCap = "round";
    const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); };
    const line = (color, width, pts) => { path(g, pts); g.strokeStyle = "#04050b"; g.lineWidth = width + 4; g.stroke(); g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.strokeStyle = "#04050b"; g.lineWidth = 3; };
    const rider = (x, y, shirt, hx, hy) => {
      line("#343a52", 4, [[x, y], [x + 14, y + 3], [x + 16, y + 14]]);
      line(shirt, 8, [[x, y], [x + 5, y - 17]]);
      line(shirt, 3, [[x + 4, y - 14], [hx, hy]]);
      g.beginPath(); g.arc(x + 7, y - 27, 9, 0, TAU); g.fillStyle = "#fff"; g.fill(); g.stroke();
      g.fillStyle = "#04050b"; g.fillRect(x + 9, y - 30, 2.5, 3); g.fillRect(x + 4, y - 37, 7, 4);
    };
    paint(g, box, line, rider);
  }));
}
const RIDES = {
  jeep: { speed: 0.2, r: 10, wheels: [32, 112], img: ride((g, box) => {
    box(8, 8, 104, 8, "#e8352b"); box(10, 16, 100, 34, "#c9d2e8"); box(110, 30, 30, 20, "#e8352b");
    for (let x = 16; x < 100; x += 21) box(x, 20, 16, 14, light ? "#8fb7d8" : "#ffcf6b");
    box(10, 38, 130, 6, "#2f6fe0"); box(138, 40, 8, 8, "#fff3b0");
    ["#a4552a", "#1b1020", "#5b3a29"].forEach((hair, i) => {
      const x = 24 + i * 21;
      g.fillStyle = "#fff"; g.beginPath(); g.arc(x, 29, 5, 0, TAU); g.fill();
      g.fillStyle = hair; g.beginPath(); g.arc(x, 27, 5.5, Math.PI, TAU); g.fill();
      g.fillStyle = "#04050b"; g.fillRect(x + 1, 29, 1.5, 2);
    });
    box(30, 3, 62, 9, "#ffd45c"); g.fillStyle = "#04050b"; g.font = "800 7px sans-serif"; g.textAlign = "center"; g.fillText("MABUHAY 2027", 61, 10);
    for (let x = 14; x < 108; x += 8) { g.fillStyle = x % 16 > 7 ? "#e8352b" : "#22a06b"; g.fillRect(x, 46, 5, 3); }
    box(132, 23, 3, 7, "#ffd45c");
    box(104, 20, 4, 9, "#c9d2e8"); box(114, 34, 20, 9, "#9fc6e6"); box(120, 45, 18, 4, "#eef2fb");
    for (let x = 122; x < 136; x += 4) box(x, 45, 1, 4, "#8b93ad");
    box(14, 44, 22, 6, "#fff"); g.fillStyle = "#04050b"; g.font = "800 5px sans-serif"; g.fillText("EBR 2027", 25, 49);
    g.fillStyle = "rgba(255,255,255,.5)"; for (let x = 18; x < 100; x += 21) g.fillRect(x, 22, 3, 9);
  }) },
  tricycle: { speed: 0.17, r: 9, wheels: [30, 80, 122], img: ride((g, box, line, rider) => {
    rider(78, 38, "#22a06b", 106, 30);
    line("#8b93ad", 4, [[68, 58], [86, 42], [108, 42], [122, 58]]); line("#8b93ad", 3, [[122, 58], [108, 28]]);
    box(10, 16, 60, 7, "#ffd45c"); box(14, 23, 52, 33, "#2f6fe0"); box(21, 27, 28, 16, light ? "#8fb7d8" : "#ffcf6b");
    box(14, 46, 52, 4, "#e8352b"); box(52, 27, 10, 25, "#1e4ea8"); box(20, 12, 40, 4, "#c9d2e8"); g.fillStyle = "rgba(255,255,255,.5)"; g.fillRect(24, 29, 3, 12); g.fillStyle = "#fff"; g.beginPath(); g.arc(35, 36, 6, 0, TAU); g.fill(); g.fillStyle = "#a4552a"; g.beginPath(); g.arc(34, 34, 7, Math.PI * 0.8, TAU); g.fill(); box(122, 40, 7, 7, "#fff3b0");
  }) },
  ebike: { speed: 0.14, r: 9, wheels: [46, 108], img: ride((g, box, line, rider) => {
    rider(64, 36, "#38bdf8", 96, 28);
    line("#34d399", 9, [[46, 54], [66, 44], [84, 56], [100, 54]]); line("#34d399", 6, [[108, 58], [96, 27]]);
    box(30, 30, 23, 18, "#c9a15a"); for (let i = 1; i < 4; i++) box(30 + i * 5.5, 30, 1, 18, "#6b4a2a"); box(84, 44, 10, 5, "#fff"); line("#c9d2e8", 2, [[96, 27], [88, 20]]); box(83, 17, 6, 5, "#c9d2e8"); box(94, 30, 8, 8, "#fff3b0");
  }) },
  single: { speed: 0.3, r: 12, wheels: [40, 112], img: ride((g, box, line, rider) => {
    rider(64, 36, "#fb923c", 96, 32);
    line("#8b93ad", 4, [[20, 54], [46, 54]]); line("#e8352b", 12, [[46, 42], [70, 45], [92, 40]]);
    line("#8b93ad", 5, [[40, 58], [72, 52], [90, 42]]); line("#c9d2e8", 4, [[112, 58], [96, 31]]); line("#c9d2e8", 4, [[18, 60], [60, 60]]); box(62, 44, 26, 4, "#ffd45c"); box(16, 42, 12, 10, "#fff"); line("#c9d2e8", 2, [[96, 31], [89, 22]]); box(84, 19, 6, 5, "#c9d2e8"); box(99, 33, 8, 8, "#fff3b0");
  }) }
};
const BEAM = sprite(128, 48, (g) => {
  const f = g.createLinearGradient(0, 0, 128, 0);
  f.addColorStop(0, "rgba(255,240,180,.4)"); f.addColorStop(1, "rgba(255,240,180,0)");
  g.fillStyle = f; path(g, [[0, 18], [128, 0], [128, 48], [0, 28]], true); g.fill();
});
const FARBURST = PAL.map((c) => sprite(128, 128, (g) => {
  g.fillStyle = c;
  for (let i = 0; i < 26; i++) for (const r of [34, 46, 58]) {
    const a = (i / 26) * TAU + r;
    g.globalAlpha = 90 / r - 0.7; g.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2.5, 2.5);
  }
}));

let vehicle = null, vehicleIn = 1.5, lastRide = "";
function updateVehicle(dt) {
  if (!vehicle) {
    if (phase !== "idle" || (vehicleIn -= dt) > 0) return;
    const kinds = Object.keys(RIDES).filter((k) => k !== lastRide);
    lastRide = kinds[(Math.random() * kinds.length) | 0];
    const dir = Math.random() < 0.5 ? 1 : -1;
    vehicle = { kind: lastRide, dir, x: dir > 0 ? -0.25 : 1.25, speed: RIDES[lastRide].speed * rand(0.85, 1.2), scared: false, spin: 0, smoke: 0 };
  }
  const v = vehicle;
  if (phase !== "idle" && !v.scared) { v.scared = true; v.dir = away(v.x); v.speed = Math.max(0.3, v.speed * 2); }
  v.x += v.dir * v.speed * dt;
  v.spin += (dt * v.speed * W) / (RIDES[v.kind].r * L.s);
  if (v.kind !== "ebike" && (v.smoke -= dt) <= 0) {
    v.smoke = 0.22;
    puff({ x: v.x * W - v.dir * 70 * L.s, y: L.gy - 10 * L.s, vx: -v.dir * rand(15, 45), vy: rand(-25, -8), r: 4 * L.s, life: 0.6 });
  }
  if (v.x > 1.3 || v.x < -0.3) { vehicle = null; vehicleIn = rand(1.5, 6); }
}
function drawVehicle() {
  if (!vehicle) return;
  const { s, gy } = L, v = vehicle, r = RIDES[v.kind];
  ctx.save();
  ctx.translate(v.x * W, gy + 2);
  ctx.scale(s * v.dir, s);
  oval(0, 0, 68, 5, "rgba(0,0,0,.45)");
  if (!light) ctx.drawImage(BEAM, 66, -42, 100, 38);
  const back = r.wheels[0] - 75 - r.r - 4;
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 3; i++) stroke("#cbd5ff", 2, [[back - 8 - i * 4, -16 - i * 13], [back - 30 - v.speed * 90 - (i % 2) * 14, -16 - i * 13]]);
  ctx.globalAlpha = 0.35; oval(back + 4, -24, 13, 9, "#ff2d2d");
  ctx.globalAlpha = 1; oval(back + 4, -24, 3.5, 4.5, "#ff4d4d", 2);
  ctx.drawImage(r.img(), -75, -68 + (calm ? 0 : Math.sin(clock * 21) * 0.9), 150, 70);
  for (const wx of r.wheels) {
    oval(wx - 75, -r.r, r.r, r.r, "#14161f", 3);
    oval(wx - 75, -r.r, r.r * 0.55, r.r * 0.55, "#c9d2e8", 1.5);
    const dx = Math.cos(v.spin) * r.r * 0.55, dy = Math.sin(v.spin) * r.r * 0.55;
    stroke("#14161f", 2, [[wx - 75 - dx, -r.r - dy], [wx - 75 + dx, -r.r + dy]]);
    stroke("#14161f", 2, [[wx - 75 + dy, -r.r - dx], [wx - 75 - dy, -r.r + dx]]);
  }
  ctx.restore();
}

function drawSky() {
  if (light) return;
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = calm ? 0.4 : Math.max(0, Math.sin(clock * (1.3 + (i % 5) * 0.4) + i * 2.4)) * 0.9;
    ctx.fillRect(((i * 0.7548) % 1) * W, ((i * 0.5698) % 1) * H * 0.42, 2, 2);
  }
  for (let i = 0; i < 2; i++) {
    const at = clock / 2.9 + i * 0.5, n = Math.floor(at), p = (at - n) * 2.2;
    if (p >= 1) continue;
    const size = (30 + 80 * Math.sqrt(p)) * L.s;
    ctx.globalAlpha = (1 - p) * 0.8;
    ctx.drawImage(FARBURST[(n * 3 + i) % 8], ((n * 0.618 + i * 0.37) % 1) * W - size / 2, H * (0.36 + ((n * 0.37) % 1) * 0.16) - size / 2, size, size);
  }
  const q = (clock % 7) / 0.8;
  if (q < 1 && !calm) {
    const x = ((Math.floor(clock / 7) * 0.43 + 0.15) % 0.8) * W + q * 170, y = H * 0.07 + q * 70;
    ctx.globalAlpha = 1 - q;
    stroke("#fff", 2, [[x, y], [x - 46, y - 19]]);
  }
  ctx.globalAlpha = 1;
}
function drawStreet() {
  const { s, gy } = L;
  drawVehicle();
  const flags = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], n = Math.ceil((W * 1.2) / (24 * s));
  const y0 = gy - 290 * s;
  ctx.strokeStyle = "rgba(220,225,255,.3)"; ctx.lineWidth = 1; ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = -W * 0.1 + u * W * 1.2, y = y0 + Math.sin(u * Math.PI * 3) ** 2 * 26 * s;
    ctx[i ? "lineTo" : "moveTo"](x, y);
    const f = flags[i % 4], wave = calm ? 0 : Math.sin(clock * 4 + i * 0.8) * 3 * s;
    f.moveTo(x, y); f.lineTo(x + 13 * s, y); f.lineTo(x + 6 * s + wave, y + 15 * s); f.closePath();
  }
  ctx.stroke();
  ctx.globalAlpha = 0.75;
  flags.forEach((f, i) => { ctx.fillStyle = PAL[i]; ctx.fill(f); });
  ctx.globalAlpha = 1;
}
const PAROL_OFF = sprite(120, 168, (g) => {
  g.drawImage(PAROL, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = "rgba(55,75,115,.5)"; g.fillRect(0, 0, 120, 168);
});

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
      for (const [name, data] of Object.entries(window.SOUND_DATA || (typeof SOUND_DATA === "object" ? SOUND_DATA : {}))) {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        ac.decodeAudioData(bytes.buffer, (buf) => (samples[name] = buf), () => {});
      }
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
const samples = {};
let crackleUntil = 0, samplesOn = 0;
function play(name, vol, rate = 1, delay = 0) {
  const buf = samples[name];
  if (!buf) return false;
  if (samplesOn >= 4) return true;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol;
  src.connect(g).connect(bus);
  samplesOn++;
  src.onended = () => { samplesOn--; g.disconnect(); };
  src.start(ac.currentTime + delay);
  return true;
}
const lastSfx = {};
function sfx(kind) {
  if (!ac || ac.state !== "running" || muted || voices > 16) return;
  const now = performance.now();
  if ((kind === "boom" || kind === "whistle") && now - (lastSfx[kind] || 0) < 180) return;
  lastSfx[kind] = now;
  try {
    if (kind === "boom") play(`boom${1 + ((Math.random() * 6) | 0)}`, rand(0.55, 0.8), rand(0.86, 1.12));
    else if (kind === "squeak") tone("triangle", 280, 1100, 0.3, 0.2);
    else if (kind === "whoosh") noise("bandpass", 900, 0.45, 0.5);
    else if (kind === "thump") play("boom5", 0.3, 1.6);
    else if (kind === "crackle" && samples.crackle) {
      if (ac.currentTime >= crackleUntil && play("crackle", 0.6, rand(0.95, 1.08))) crackleUntil = ac.currentTime + 2.6;
    }
  } catch {}
}

const MAX = 1100, sparks = Array.from({ length: MAX }, () => ({ life: 0 }));
const rockets = [], glows = [], puffs = Array.from({ length: 64 }, () => ({ life: 0 }));
let head = 0, glowHead = 0, puffHead = 0;
let liveSparks = 0, thin = 0, lastTap = 0;
function spark(x, y, vx, vy, c, life, g = 90, drag = 1.6, split = false) {
  if (liveSparks > 300 && (liveSparks > 460 || ++thin % 2 !== 0)) return;
  liveSparks++;
  const p = sparks[head];
  head = (head + 1) % MAX;
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.c = c; p.life = p.max = life; p.g = g; p.drag = drag; p.split = split; p.later = undefined;
  return p;
}
function puff(p) { Object.assign(puffs[puffHead++ % 64], { sweat: false }, p); }
let cue = 0;
const CUES = [1.3, 2.7, 4, 5.7, 7.9, 9.4, 10.7, 12.1, 13.5, 15, 16.5];
function syncCues() {
  if (phase !== "live" || ended || video.paused) return;
  const n = CUES.filter((c) => c <= video.currentTime).length;
  if (n === cue + 1) {
    rim = color(); rimLevel = 1;
    sfx("crackle");
    react(["🔥", "❤️", "😂", "🤯", "🎉"][n % 5], null, 3);
  }
  cue = n;
}
function launch(x = W * rand(0.08, 0.92), y = H * rand(0.08, 0.4), loud = phase !== "live", style = STYLES[(Math.random() * STYLES.length) | 0], G = 900) {
  if (rockets.length >= 14) return;
  const y0 = Math.max(H * 0.86, y + 80);
  const vy = -Math.sqrt(2 * G * (y0 - y)), vx = rand(-35, 35);
  rockets.push({ x: x - vx * (-vy / G), y: y0, vx, vy, G, loud, style, c: color(), c2: color() });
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
    peony: () => { burst(70, (i, a) => polar(a, rand(270, 330), c, rand(1.1, 1.5))); burst(34, (i, a) => polar(a, rand(110, 160), c2, rand(0.9, 1.3))); },
    changing: () => burst(84, (i, a) => { const p = polar(a, rand(240, 300), c, rand(1.5, 1.9)); if (p) p.later = c2; }),
    crackle: () => burst(48, (i, a) => { const v = rand(120, 300); at(Math.cos(a) * v, Math.sin(a) * v, GOLD, rand(0.9, 1.5), 90, 1.8, i % 2 === 0); }),
    spiral: () => burst(90, (i) => polar((i / 90) * TAU * 3, 70 + i * 3.2, i % 2 ? c : c2, 1 + i / 150, 60)),
    year: () => YEAR.forEach(([px, py]) => spark(x, y, px * 26, py * 26, GOLD, rand(1.7, 2), 14, 5)),
    saturn: () => {
      burst(40, (i, a) => polar(a, rand(60, 120), c2, rand(0.9, 1.3)));
      burst(56, (i, a) => at(Math.cos(a) * 340, Math.sin(a) * 90 + Math.cos(a) * 110, c, rand(1.2, 1.6), 40));
    },
    kamuro: () => burst(80, (i) => polar(rand(0, TAU), rand(90, 260), i % 3 ? GOLD : WHITE, rand(2.2, 2.9), 120, 2.1)),
    rosette: () => burst(96, (i, a) => { const r = 150 + Math.abs(Math.sin(a * 3)) * 190; polar(a, r, i % 2 ? c : c2, rand(1.3, 1.7), 60); }),
    fountain: () => burst(70, (i) => polar(-Math.PI / 2 + rand(-0.9, 0.9), rand(160, 380), i % 4 ? GOLD : c, rand(1.4, 2), 240, 1.4)),
    brocade: () => burst(90, (i) => polar(rand(0, TAU), rand(60, 355), i % 5 ? GOLD : c2, rand(1.5, 2.2), 140, 1.55))
  })[style]();
  rim = style === "willow" || style === "brocade" ? GOLD : c;
  rimLevel = 1;
  glows[glowHead++ % 2] = { x, y, c: rim, life: 1 };
  if (loud) {
    sfx("boom");
    if (!calm && phase !== "idle") { shake = Math.min(14, shake + 7); flash = 0.12; }
    if (style !== "ring") crackleIn = Math.max(crackleIn, 0.55);
  }
}
const YEAR = (() => {
  const c = document.createElement("canvas"); c.width = 48; c.height = 18;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.font = "900 17px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("2027", 24, 10);
  const d = g.getImageData(0, 0, 48, 18).data, dots = [];
  for (let y = 0; y < 18; y += 2) for (let x = 0; x < 48; x += 2) if (d[(y * 48 + x) * 4 + 3] > 100) dots.push([x - 24, y - 9]);
  return dots;
})();
function drawFireworks() {
  ctx.globalCompositeOperation = light ? "source-over" : "lighter";
  ctx.lineCap = "butt";
  ctx.strokeStyle = "#ffe28c"; ctx.fillStyle = "#fff"; ctx.lineWidth = 3;
  for (const r of rockets) {
    path(ctx, [[r.x - r.vx * 0.1, r.y - r.vy * 0.1], [r.x, r.y]]); ctx.stroke();
    ctx.fillRect(r.x - 2.5, r.y - 5, 5, 9);
  }
  const paths = [], hot = new Path2D();
  for (const p of sparks) {
    if (p.life <= 0) continue;
    const f = p.life / p.max, key = p.c * 3 + (f > 0.55 ? 0 : f > 0.25 ? 1 : 2);
    const line = paths[key] || (paths[key] = new Path2D());
    const tail = f > 0.55 ? 0.09 : 0.06;
    line.moveTo(p.x - p.vx * tail, p.y - p.vy * tail);
    const dot = Math.abs(p.vx) + Math.abs(p.vy) < 45 ? 3.5 : 0.1;
    line.lineTo(p.x, p.y + dot);
    if (f > 0.7) { hot.moveTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022); hot.lineTo(p.x, p.y + dot); }
  }
  paths.forEach((line, key) => {
    ctx.strokeStyle = PAL[(key / 3) | 0];
    ctx.globalAlpha = [1, 0.7, 0.35][key % 3];
    ctx.lineWidth = [2.9, 2.2, 1.5][key % 3];
    ctx.stroke(line);
  });
  ctx.globalAlpha = 0.85; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.stroke(hot);
  for (const g of glows) if (g.life > 0.7) { ctx.globalAlpha = (g.life - 0.7) * 3; ctx.drawImage(GLOW[WHITE], g.x - 60, g.y - 60, 120, 120); }
  ctx.fillStyle = "#fff"; ctx.globalAlpha = 0.9;
  for (let i = (Math.random() * 7) | 0; i < MAX; i += 7) {
    const p = sparks[i];
    if (p.life > 0 && p.life < p.max * 0.4) ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

const CAKE = sprite(192, 144, (g) => {
  g.scale(2, 2); g.translate(48, 68);
  g.strokeStyle = "#04050b"; g.lineWidth = 3; g.lineJoin = "round";
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); };
  for (let i = 0; i < 5; i++) { box(-31 + i * 13, -52 + (i % 2) * 4, 10, 24, i % 2 ? "#2f6fe0" : "#c9a15a"); box(-32 + i * 13, -54 + (i % 2) * 4, 12, 5, "#22252f"); }
  box(-37, -34, 74, 33, "#e8352b");
  box(-37, -24, 74, 13, "#ffd45c");
  g.fillStyle = "#04050b"; g.font = "bold 9px Impact, sans-serif"; g.textAlign = "center"; g.fillText("BUG BUSTER 2027", 0, -14, 70);
  g.beginPath(); g.moveTo(-37, -8); g.quadraticCurveTo(-48, -10, -46, 0); g.stroke();
});
const TUBES = [2, 0, 4, 1, 3];
let cakeIn = 0.1, shot = 0;
function mortar(i) {
  if (rockets.length >= 18) return;
  const { s, gy, fx } = L, x = fx + (i - 2) * 13 * s, y = gy - 54 * s, G = 1500;
  const vy = -Math.sqrt(2 * G * Math.max(60, y - H * rand(0.16, 0.46)));
  rockets.push({ x, y, vx: (i - 2) * rand(30, 60) + rand(-20, 20), vy, G, loud: true, style: STYLES[(shot * 4 + i) % STYLES.length], c: color(), c2: color() });
  for (let k = 0; k < 12; k++) spark(x, y, rand(-70, 70), rand(-330, -90), k % 3 ? GOLD : WHITE, rand(0.15, 0.4), 300, 2);
  sfx("thump");
  if (!calm) shake = Math.min(14, shake + 3);
}

const OUTFITS = [
  { hair: "curls", hairColor: "#1b1020", fit: "hoodie", shirt: "#8b5cf6", trim: "#efe7ff", pants: "#2f3350", shoe: "#f8fafc" },
  { hair: "long", fit: "windbreaker", shirt: "#facc15", trim: "#f8fafc", pants: "#2b4c8c", shoe: "#f8fafc", girl: true, hairColor: "#a4552a" },
  { hair: "pony", fit: "tee", shirt: "#ec4899", trim: "#ffffff", pants: "#7c3aed", shoe: "#fda4af", girl: true, skirt: true, hairColor: "#c2782e" },
  { hair: "sidepart", hairColor: "#5b3a29", fit: "bomber", shirt: "#334e8f", trim: "#e2e8f0", pants: "#3f3f46", shoe: "#f8fafc" }
];
const away = (x) => (x * W - L.fx >= 0 ? 1 : -1);
function makeCrowdMember(i, x, dir = Math.random() < 0.5 ? 1 : -1) {
  return {
    x, dir: phase === "idle" ? dir : away(x), look: OUTFITS[i],
    speed: rand(34, 54), giggles: i % 2 === 0,
    laughTimer: rand(0.2, 2.1), phase: rand(0, TAU), scared: false, startle: 0, gone: false, dust: 0
  };
}
const makeCrowd = () => OUTFITS.map((_, i) => makeCrowdMember(i, (i + 0.5) / 4 + rand(-0.07, 0.07)));
const makeCat = () => ({ coat: coat("cat"), x: rand(0.58, 0.72), dir: -1, phase: 0, scared: false, startle: 0, gone: false, dust: 0, loaf: 0, next: rand(3, 6) });
const COATS = {
  cat: [["#e9963f", "#c9782c", "#9a5418", "#fff1dc"], ["#565a70", "#41455a", "#2c2f40", "#eef0fa"], ["#f4f1ea", "#d9d4c8", "#b9b2a2", "#ffffff"],
    ["#9aa3b5", "#7d869a", "#535b6e", "#f3f5fa"], ["#a8714a", "#87583a", "#5a3822", "#f6e3c5"], ["#f2d7a6", "#d98b3f", "#4a3528", "#fffaf0"]],
  dog: [["#b97b46", "#6b4026", "#6b4026", "#f6e3c5"], ["#f4f1ea", "#7a5138", "#7a5138", "#ffffff"], ["#4a4658", "#2b2836", "#2b2836", "#d9b48a"],
    ["#e8b85c", "#b9842f", "#b9842f", "#fff0cf"], ["#9aa0ae", "#5c6170", "#5c6170", "#f1f3f7"]]
};
const lastCoat = {};
function coat(kind) {
  let i = (Math.random() * (COATS[kind].length - 1)) | 0;
  if (i >= (lastCoat[kind] ?? 99)) i++;
  lastCoat[kind] = i;
  return COATS[kind][i];
}
const makeDog = () => ({ coat: coat("dog"), x: rand(0.14, 0.26), dir: 1, phase: 0, scared: false, startle: 0, gone: false, dust: 0, loaf: 0, next: rand(6, 10) });
let crowd = makeCrowd(), cat = makeCat(), dog = makeDog();

function flee(m, dt, walk, run, dustY) {
  if (phase !== "idle" && !m.scared) { m.scared = true; m.startle = rand(0.16, 0.34); m.dir = away(m.x); }
  if (m.startle > 0) { m.startle -= dt; return; }
  m.x += (m.dir * (m.scared ? run : walk) * dt) / Math.max(420, W);
  if (m.scared && (m.dust -= dt) <= 0) {
    m.dust = 0.17;
    puff({ x: m.x * W - m.dir * 20 * L.s, y: dustY, vx: -m.dir * rand(20, 80), vy: rand(-35, -5), r: rand(4, 8) * L.s, life: 0.6 });
  }
}
function updateCrowd(dt) {
  crowd.forEach((m, i) => {
    if (m.gone) return;
    flee(m, dt, m.speed, m.speed * 3.4, L.gy);
    m.phase += dt * (m.scared ? 21 : 9.5);
    if (m.giggles && (m.laughTimer -= dt) <= 0) m.laughTimer = rand(0.95, 2.2);
    if (m.x > 1.12 || m.x < -0.12) {
      if (m.scared) m.gone = true;
      else crowd[i] = makeCrowdMember(i, m.dir > 0 ? -0.09 : 1.09, m.dir);
    }
  });
  updatePet(cat, dt, 30, 215, 16, 6.5);
  updatePet(dog, dt, 36, 195, 9, 8);
}
function updatePet(pet, dt, walk, run, depth, pace) {
  if (pet.gone) return;
  if (phase !== "idle") pet.loaf = 0;
  else if (pet.loaf > 0) { pet.loaf -= dt; return; }
  else if ((pet.next -= dt) <= 0 && pet.x > 0.08 && pet.x < 0.92 && Math.abs(pet.x - 0.45) > 0.12) {
    pet.loaf = Math.random() < 0.15 ? 60 : rand(5, 12);
    pet.next = rand(7, 15);
    return;
  }
  flee(pet, dt, walk, run, L.gy + depth * L.s);
  pet.phase += dt * (pet.scared ? 17 : pace);
  if (pet.x > 1.12 || pet.x < -0.12) {
    if (pet.scared) pet.gone = true;
    else { pet.x = pet.dir > 0 ? -0.09 : 1.09; pet.coat = coat(pet === cat ? "cat" : "dog"); }
  }
}
function speedLines(x, y, dir, s) {
  ctx.strokeStyle = "rgba(235,240,255,.6)"; ctx.lineWidth = 2.5; ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = x - dir * (34 + (i % 2) * 12) * s, ly = y - (22 + i * 24) * s;
    ctx.moveTo(a, ly); ctx.lineTo(a - dir * rand(22, 52) * s, ly);
  }
  ctx.stroke();
}
function drawCrowd() {
  const y = L.gy + 4, s = clamp(L.s * 0.72, 0.55, 1);
  crowd.forEach((m, i) => {
    if (m.gone) return;
    const x = m.x * W, w = Math.sin(m.phase), c = Math.cos(m.phase);
    const jolt = m.startle > 0, run = m.scared && !jolt;
    const laughing = m.giggles && m.laughTimer > 0.65;
    const step = (v, u) => run ? [[v * 14 + 8, -20], [v * 28, -Math.max(0, u) * 22]] : [[v * 7, -18], [v * 12, -Math.max(0, u) * 7]];
    if (run) speedLines(x, y, m.dir, s);
    person(x, y, s, {
      ...m.look, f: m.dir,
      face: m.scared ? "shock" : laughing ? "laugh" : "calm",
      lean: jolt ? -13 : run ? 19 + c * 3 : 3,
      crouch: jolt ? 9 : 0,
      sq: jolt ? 0.86 : 1 + Math.sin(m.phase * 2) * (run ? 0.09 : 0.025),
      hop: run ? Math.abs(w) * 10 : Math.abs(c) * 2,
      legs: jolt ? null : [step(w, c), step(-w, -c)],
      armB: jolt ? [[-30, -70], [-28, -100]] : [[-14 - w * 4, -50], [-18 - w * (run ? 22 : 9), -40 - (run ? 30 : 0)]],
      armF: jolt ? [[30, -70], [30, -102]] : [[14 + w * 4, -48], [22 + w * (run ? 22 : 9), -40 - (run ? 34 : 0)]]
    });
    if (m.scared) shout(jolt || i % 2 ? "!" : "TAKBO!", x, y - 138 * s, (jolt ? 34 : 21) * s, i % 2 ? "#ff5e48" : "#65a30d", 1, w * 0.07);
  });
}
function drawLoaf() {
  const [fur, , mark, light] = cat.coat;
  const { s, gy } = L, breathe = 1 + Math.sin(clock * 2.2) * 0.035;
  ctx.save();
  ctx.translate(cat.x * W, gy + 16 * s);
  ctx.scale(s * cat.dir, s);
  ctx.lineCap = ctx.lineJoin = "round";
  oval(0, 1, 30, 4, "rgba(0,0,0,.5)");
  oval(-3, -13, 25, 14 * breathe, fur, 3);
  for (const sx of [-16, -7, 2]) stroke(mark, 3, [[sx, -25 * breathe], [sx + 3, -18]]);
  ctx.fillStyle = fur; ctx.strokeStyle = "#04050b"; ctx.lineWidth = 3;
  for (const a of [11, 22]) { path(ctx, [[a, -25], [a + 2, -38], [a + 10, -27]], true); ctx.fill(); ctx.stroke(); }
  oval(21, -19, 13, 11, fur, 3);
  oval(26, -14, 7, 4, light);
  for (const ex of [18, 28]) stroke("#04050b", 2, [[ex - 3, -21], [ex, -19], [ex + 3, -21]]);
  oval(30, -16, 1.8, 1.4, "#ff8fa3");
  for (const x of [13, 22]) oval(x, -2, 5, 3.5, light, 2);
  stroke("#04050b", 11, [[-25, -10], [-20, -2], [4, -2]]);
  stroke(fur, 6, [[-25, -10], [-20, -2], [4, -2]]);
  ctx.restore();
  ctx.fillStyle = "#cfe3ff"; ctx.font = `800 ${11 * s}px sans-serif`;
  const rise = (clock * 0.6) % 1;
  ctx.globalAlpha = 1 - rise;
  ctx.fillText("z z", cat.x * W + cat.dir * 26 * s, gy - (24 + rise * 18) * s);
  ctx.globalAlpha = 1;
}
function drawDog() {
  if (dog.gone) return;
  const { s, gy } = L, x = dog.x * W, y = gy + 9 * s;
  const jolt = dog.startle > 0, run = dog.scared && !jolt, rest = dog.loaf > 0, w = Math.sin(dog.phase);
  const [FUR, DARK, , CREAM] = dog.coat;
  if (run) speedLines(x, y + 8 * s, dog.dir, s * 0.7);
  oval(x, y + 2, 30 * s, 4 * s, "rgba(0,0,0,.5)");
  ctx.save();
  ctx.translate(x, y - (jolt ? 14 : run ? Math.abs(w) * 12 : 0) * s);
  ctx.scale(s * dog.dir, s);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.save();
  ctx.translate(rest ? -18 : -20, rest ? -7 : -26);
  ctx.rotate(rest ? -0.75 + Math.sin(clock * 12) * 0.35 : Math.sin(clock * 8) * 0.45);
  stroke("#04050b", 10, [[0, 0], [-10, -9], [-11, -22]]);
  stroke(FUR, 5, [[0, 0], [-10, -9], [-11, -22]]);
  ctx.restore();
  if (rest) {
    stroke("#04050b", 10, [[11, -27], [12, -3]]); stroke(DARK, 5, [[11, -27], [12, -3]]);
    ctx.save(); ctx.translate(2, -22); ctx.rotate(-0.85); oval(0, 0, 22, 12.5, FUR, 3); ctx.restore();
    oval(13, -23, 6, 10, CREAM);
    oval(-9, -11, 13, 11.5, FUR, 3);
    oval(1, -3, 10, 4, FUR, 3);
    stroke("#04050b", 10, [[19, -28], [20, -3]]); stroke(FUR, 5, [[19, -28], [20, -3]]);
    for (const px of [14, 22]) oval(px, -2, 5, 3.5, CREAM, 2);
    ctx.translate(-3, -8);
  } else {
  [-15, -7, 11, 18].forEach((lx, i) => {
    const reach = run ? (i < 2 ? -1 : 1) * (7 + w * 11) : jolt ? 0 : Math.sin(dog.phase + i * 1.7) * 6;
    stroke("#04050b", 10, [[lx, -18], [lx + reach, -2]]);
    stroke(i % 2 ? FUR : DARK, 5, [[lx, -18], [lx + reach, -2]]);
  });
  oval(1, -23, 23, 12, FUR, 3);
  oval(8, -19, 11, 6, CREAM);
  }
  stroke("#2563eb", 4, [[18, -30], [27, -24]]);
  oval(25, -38, 14, 13, FUR, 3);
  oval(36, -34, 9, 7, CREAM, 2.5);
  oval(43, -36, 3.2, 2.8, "#04050b");
  if (!dog.scared) oval(37, -26 + Math.sin(clock * 8), 3, 4.5, "#ff7d92", 2);
  if (dog.scared || jolt) { oval(29, -42, 4, 5, "#fff", 2); oval(30, -42, 1.8, 2.4, "#04050b"); }
  else { oval(29, -41, 2.6, 3.2, "#04050b"); oval(30, -42, 0.9, 0.9, "#fff"); }
  ctx.save(); ctx.translate(17, -46); ctx.rotate((run ? 1.1 : 0.35) + Math.sin(clock * 5) * 0.08); oval(0, 7, 6.5, 11, DARK, 3); ctx.restore();
  ctx.restore();
}
function drawCat() {
  const [fur, dark, mark, light] = cat.coat;
  if (cat.gone) return;
  if (cat.loaf > 0) return drawLoaf();
  const { s, gy } = L, x = cat.x * W, y = gy + 16 * s;
  const jolt = cat.startle > 0, run = cat.scared && !jolt, w = Math.sin(cat.phase);
  if (run) speedLines(x, y + 10 * s, cat.dir, s * 0.6);
  oval(x, y + 2, 24 * s, 4 * s, "rgba(0,0,0,.5)");
  ctx.save();
  ctx.translate(x, y - (jolt ? 16 : run ? Math.abs(w) * 14 : 0) * s);
  ctx.scale(s * cat.dir, s);
  if (run) ctx.rotate(-w * 0.14);
  ctx.lineCap = ctx.lineJoin = "round";
  const line = (pts, ink, fill) => {
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); ctx.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
    ctx.strokeStyle = "#04050b"; ctx.lineWidth = ink; ctx.stroke();
    ctx.strokeStyle = fill; ctx.lineWidth = ink - 4; ctx.stroke();
  };
  const sway = Math.sin(clock * 4) * 9, puffed = cat.scared || jolt ? 15 : 10;
  line([-17, -18, -38, -20 - (cat.scared ? 18 : 0), -34 + sway * 0.4, -38 - (cat.scared ? 12 : sway * 0.5)], puffed, fur);
  [-13, -7, 9, 15].forEach((lx, i) => {
    const reach = run ? (i < 2 ? -1 : 1) * (6 + w * 11) : Math.sin(cat.phase + i * 1.7) * (jolt ? 0 : 5);
    line([lx, -14, lx + reach * 0.3, -6, lx + reach, -1 - (run ? Math.max(0, w) * 7 : 0)], 8, i % 2 ? fur : dark);
  });
  oval(0, -18 - (jolt ? 5 : 0), 21, jolt ? 15 : 11, fur, 3);
  const hy = -29 + (run ? w * 2 : 0), twitch = Math.max(0, Math.sin(clock * 2.3)) ** 12 * 5;
  ctx.fillStyle = fur; ctx.strokeStyle = "#04050b"; ctx.lineWidth = 3;
  for (const [a, tip] of [[12, -twitch], [23, 0]]) { path(ctx, [[a, hy - 6], [a + 2 + tip + (run ? -6 : 0), hy - 19 + (run ? 5 : 0)], [a + 10, hy - 8]], true); ctx.fill(); ctx.stroke(); }
  oval(21, hy, 12, 10.5, fur, 3);
  for (const [a, tip] of [[12, -twitch], [23, 0]]) { path(ctx, [[a + 3, hy - 8], [a + 3 + tip + (run ? -5 : 0), hy - 15 + (run ? 4 : 0)], [a + 7, hy - 9]], true); oval(a + 5, hy - 10, 1.5, 2, "#ff8fa3"); }
  stroke("#e8352b", 3.5, [[14, hy + 9], [25, hy + 10]]);
  oval(19, hy + 12, 2.6, 2.6, "#ffd45c", 1.5);
  oval(27, hy + 5, 7.5, 4.5, light);
  oval(4, -13, 11, 4, light);
  for (const sx of [-12, -4, 4]) stroke(mark, 3, [[sx, -28], [sx + 3, -21]]);
  const wide = cat.scared || jolt;
  for (const ex of [19, 28]) {
    if (!wide && clock % 3.1 < 0.12) stroke("#04050b", 2, [[ex - 3, hy - 2], [ex + 3, hy - 2]]);
    else {
      oval(ex, hy - 2, wide ? 4.6 : 3.6, wide ? 5.4 : 4, "#bef264", 1.8);
      oval(ex + 0.8, hy - 2, wide ? 2.6 : 1.1, wide ? 3 : 3.2, "#04050b");
      oval(ex + 2, hy - 4, 1, 1, "#fff");
    }
  }
  for (const d of [-1, 3]) stroke("#f8fafc", 1, [[29, hy + 4 + d], [41, hy + 3 + d * 2]]);
  oval(31, hy + 3, 2, 1.6, "#ff8fa3");
  ctx.restore();
}

function oval(x, y, rx, ry, fill, line = 0) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
  if (line) { ctx.strokeStyle = "#04050b"; ctx.lineWidth = line; ctx.stroke(); }
}
function limb([a, b, c], fill, wide = 6) {
  ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...b, ...c);
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = wide + 7; ctx.stroke();
  ctx.strokeStyle = fill; ctx.lineWidth = wide; ctx.stroke();
}
const stroke = (color, width, points) => { ctx.strokeStyle = color; ctx.lineWidth = width; path(ctx, points); ctx.stroke(); };
function chestText(text, x, y, color, f) {
  ctx.save(); ctx.translate(x, y); ctx.scale(f, 1);
  ctx.fillStyle = color; ctx.font = "900 9px Arial, sans-serif"; ctx.textAlign = "center"; ctx.fillText(text, 0, 0);
  ctx.restore();
}
function star(x, y, r, color) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - TAU / 4, q = i % 2 ? r * 0.45 : r;
    ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function outfit(fit, trim, nx, ny, hx, hy, f) {
  const mx = (nx + hx) / 2, my = (ny + hy) / 2;
  if (fit === "hoodie") {
    stroke("#04050b", 7, [[nx - 10, ny], [nx, ny + 6], [nx + 10, ny]]);
    stroke("#22d3ee", 3.5, [[nx - 10, ny], [nx, ny + 6], [nx + 10, ny]]);
    for (const d of [-10, 10]) oval(nx + d, ny + 1, 4, 5, "#22d3ee", 2);
    for (const d of [-4, 5]) { stroke(trim, 2, [[nx + d, ny + 3], [nx + d * 1.2, ny + 12]]); oval(nx + d * 1.2, ny + 13, 1.6, 1.6, trim); }
    chestText("2027", mx, my + 6, "#fde047", f);
    stroke("#04050b", 2, [[hx - 11, hy - 3], [hx - 7, hy - 10], [hx + 8, hy - 10], [hx + 12, hy - 3]]);
    stroke("#5b33b8", 4, [[hx - 12, hy], [hx + 12, hy]]);
  } else if (fit === "windbreaker") {
    stroke("#2b4c8c", 9, [[hx - 10, hy - 6], [hx + 10, hy - 6]]);
    stroke("#ef4444", 2.5, [[hx - 12, hy - 12], [hx + 12, hy - 12]]);
    stroke(trim, 3, [[nx + 1, ny + 3], [hx + 1, hy - 1]]);
    stroke("#7c2d12", 3, [[nx - 11, ny + 3], [hx + 11, hy - 6]]);
    ctx.fillStyle = trim; ctx.strokeStyle = "#04050b"; ctx.lineWidth = 2;
    for (const d of [-1, 1]) { path(ctx, [[nx, ny + 6], [nx + d * 12, ny - 3], [nx + d * 13, ny + 6]], true); ctx.fill(); ctx.stroke(); }
    oval(hx + 11, hy - 3, 6, 5, "#b45309", 2);
  } else if (fit === "tee") {
    stroke(trim, 2.5, [[nx - 7, ny + 2], [nx, ny + 7], [nx + 7, ny + 2]]);
    for (const d of [13, 25]) stroke("rgba(255,255,255,.75)", 2.5, [[nx - 11, ny + d], [nx + 11, ny + d]]);
    star(mx, my + 2, 6.5, "#fde047");
    for (const d of [-1, 1]) oval(hx + d * 5, hy - 5, 5, 3, "#22d3ee", 1.5);
    oval(hx, hy - 5, 2.5, 2.5, "#f8fafc", 1.5);
    oval(nx, ny + 9, 2, 2, "#fde047", 1);
  } else if (fit === "bomber") {
    stroke("#04050b", 9, [[nx - 9, ny + 1], [nx, ny + 5], [nx + 9, ny + 1]]);
    stroke("#dc2626", 5, [[nx - 9, ny + 1], [nx, ny + 5], [nx + 9, ny + 1]]);
    stroke("#dc2626", 5, [[nx + 5, ny + 5], [nx + 9, ny + 19]]);
    stroke(trim, 3, [[nx, ny + 3], [hx, hy - 4]]);
    stroke(trim, 5, [[hx - 12, hy - 2], [hx + 12, hy - 2]]);
    stroke("#04050b", 1.5, [[hx - 12, hy - 2], [hx + 12, hy - 2]]);
    stroke(trim, 4, [[nx - 10, ny + 1], [nx, ny + 4], [nx + 10, ny + 1]]);
    star(mx - 6, my - 5, 4.5, "#fde047");
    for (const d of [-7, 7]) stroke("#04050b", 2, [[mx + d - 3, my + 7], [mx + d + 2, my + 5]]);
    for (const d of [8, 16, 24]) oval(mx + 2.5, ny + d, 1.4, 1.4, "#f8fafc");
  } else if (fit === "jersey") {
    for (const d of [-9, 9]) stroke(trim, 3, [[nx + d, ny + 6], [hx + d * 0.8, hy - 1]]);
    stroke(trim, 3, [[nx - 7, ny + 2], [nx, ny + 10], [nx + 7, ny + 2]]);
    chestText("27", mx, my + 5, trim, f);
    stroke("#ef4444", 2.5, [[nx - 7, ny + 1], [mx, my - 6], [nx + 7, ny + 1]]);
  } else if (fit === "jacket") {
    stroke("#111827", 2, [[nx - 8, ny + 1], [mx + 1, my + 3], [nx + 9, ny + 1]]);
    oval(mx + 1, my + 6, 4, 5, "#f8fafc", 1.5);
    ctx.fillStyle = "#f8fafc"; path(ctx, [[nx - 6, ny], [nx + 7, ny], [hx + 3, hy], [hx - 2, hy]], true); ctx.fill();
    stroke("#04050b", 2, [[nx - 7, ny], [hx - 3, hy]]); stroke("#04050b", 2, [[nx + 8, ny], [hx + 4, hy]]);
    for (const d of [-9, 10]) stroke(trim, 3, [[mx + d - 3, my + 6], [mx + d + 2, my + 6]]);
    oval(mx - 8, my - 6, 2.5, 2.5, "#fde047", 1);
  }
}
const HEADS = new Map();
function headSprite(hair, color, face, hat, hatColor) {
  const key = hair + color + face + hat + hatColor;
  let img = HEADS.get(key);
  if (img) return img;
  const main = ctx;
  img = sprite(270, 270, (g) => {
    ctx = g;
    g.scale(3, 3); g.translate(45, 55); g.lineCap = g.lineJoin = "round";
    paintHead(hair, color, face, hat, hatColor);
  });
  ctx = main;
  HEADS.set(key, img);
  return img;
}
function paintHead(hair, color, face, hat, hatColor) {
  const INK = "#04050b";
  const shape = (draw, line = 3) => { ctx.beginPath(); draw(ctx); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = line; ctx.stroke(); };
  oval(0, 0, 22, 23, "#fff", 5);
  ctx.beginPath(); ctx.arc(0, 0, 19.5, TAU * 0.22, TAU * 0.6); ctx.quadraticCurveTo(-7, 8, 4, 19);
  ctx.fillStyle = "rgba(110,125,180,.28)"; ctx.fill();
  const happy = face === "laugh" || face === "wow";
  if (hair === "curls") {
    for (const [x, y, r] of [[-19, -6, 8], [-17, -17, 10], [-6, -24, 11], [8, -24, 10], [18, -16, 8]]) oval(x, y, r, r, color, 3);
    for (const [x, y] of [[-12, -18], [0, -24], [12, -20]]) stroke("rgba(255,255,255,.28)", 2, [[x - 3, y], [x, y - 3], [x + 3, y - 1]]);
  } else if (hair === "long" || hair === "pony") {
    shape((g) => {
      g.moveTo(-22, 4); g.bezierCurveTo(-30, -34, 24, -38, 23, -6);
      g.quadraticCurveTo(10, -10, 5, -19); g.quadraticCurveTo(-6, -8, -14, -8);
      g.quadraticCurveTo(-13, 10, hair === "long" ? -18 : -22, hair === "long" ? 22 : 8);
    }, 3.5);
    oval(-8, -23, 5, 4, hair === "long" ? "#f472b6" : "#22d3ee", 2);
    stroke("rgba(255,255,255,.35)", 2, [[-2, -25], [9, -24], [16, -17]]);
  } else if (hair === "sidepart") {
    shape((g) => { g.moveTo(-22, 2); g.bezierCurveTo(-28, -30, 0, -36, 12, -28); g.quadraticCurveTo(28, -24, 22, -9); g.quadraticCurveTo(8, -22, -10, -14); g.lineTo(-15, -2); });
    stroke("rgba(255,255,255,.4)", 2, [[-9, -30], [-6, -18]]);
  } else if (hair === "none") {
    stroke(color, 4, [[-19, -10], [-18, 1]]);
  } else {
    shape((g) => { [[-21, -5], [-20, -19], [-16, -33], [-7, -23], [0, -39], [7, -24], [21, -34], [17, -13], [2, -18], [-13, -15]].forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); }, 2);
  }
  if (hat) {
    ctx.beginPath(); ctx.arc(0, -9, 21, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath();
    ctx.fillStyle = hatColor; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.stroke();
    oval(-22, -13, 11, 4, hatColor, 3); oval(0, -30, 3, 2.5, "#f8fafc", 2);
  }
  const brow = face === "shock" ? -19 : -13, tilt = face === "shock" ? 3 : happy ? 2 : 0;
  stroke(INK, 3, [[-3, brow], [6, brow - tilt]]);
  stroke(INK, 3, [[11, brow - tilt], [20, brow]]);
  for (const ex of [2, 15]) {
    if (face === "shock") { oval(ex + 1, -4, 6.5, 8.5, "#fff", 2.5); oval(ex + 3, -4, 2, 2, INK); }
    else if (face === "laugh") stroke(INK, 3, [[ex - 4, -2], [ex, -8], [ex + 4, -2]]);
    else if (face === "blink") stroke(INK, 2.5, [[ex - 3, -4], [ex + 3, -4]]);
    else {
      const big = face === "wow";
      oval(ex, -4, big ? 4.6 : 3, big ? 5.6 : 3.8, INK);
      oval(ex + 1.2, -6, big ? 1.8 : 1, big ? 1.8 : 1, "#fff");
      if (hair === "long" || hair === "pony") stroke(INK, 2, [[ex - 2, -8], [ex - 6, -10]]);
    }
  }
  if (happy || face === "calm" || face === "blink") for (const cx of [-5, 19]) oval(cx, 5, 4.5, 2.8, "rgba(255,110,130,.45)");
  if (face === "shock") { oval(10, 12, 6, 8, INK); oval(10, 16, 3.5, 2.5, "#ff6b7a"); }
  else if (happy) { ctx.beginPath(); ctx.arc(9, 6, 9, 0, Math.PI); ctx.closePath(); ctx.fillStyle = INK; ctx.fill(); oval(9, 12, 4.5, 2.4, "#ff6b7a"); stroke("#fff", 2, [[3, 7.5], [15, 7.5]]); }
  else { ctx.beginPath(); ctx.moveTo(3, 8); ctx.quadraticCurveTo(9, 13, 15, 8); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke(); }
}
function wrist([elbow, hand], color) {
  const at = (k) => [elbow[0] + (hand[0] - elbow[0]) * k, elbow[1] + (hand[1] - elbow[1]) * k];
  stroke(color, 6, [at(0.6), at(0.74)]);
}
function person(x, y, s, { f = 1, sq = 1, lean = 0, crouch = 0, hop = 0, legs, armB, armF, shirt, face = "calm", prop, fit, trim, hat, hatColor, skirt, hair = "quiff", hairColor = "#0b0a12", pants = "#343a52", shoe = "#e5e7f0" }) {
  ctx.save();
  ctx.translate(x, y);
  const air = 1 - Math.min(0.45, hop / 90);
  oval(0, 4 * s, 29 * s * air, 6 * s * air, "rgba(0,0,0,.55)");
  ctx.translate(0, -hop * s);
  ctx.scale(s * f * (2 - sq), s * sq);
  ctx.lineCap = ctx.lineJoin = "round";
  const hipX = 0, hipY = -36 + crouch, nx = lean, ny = -70 + crouch * 1.4, sh = [lean, ny + 7];
  const hx = lean * 1.3, hy = -94 + crouch * 1.5, sleeve = fit === "jersey" ? "#fff" : shirt;
  for (const [knee, foot] of legs || [[[-9, -18], [-14, 0]], [[9, -18], [14, 0]]]) {
    limb([[hipX, hipY], knee, foot], skirt ? "#fff" : pants);
    oval(foot[0] + 1, foot[1] - 6, 3.6, 2.6, trim || "#f8fafc");
    if (fit === "bomber" || fit === "jersey") stroke("#cbd5e1", 2, [[knee[0] - 3, knee[1]], [knee[0] + 3, knee[1] + 1]]);
    stroke("rgba(255,255,255,.2)", 1.5, [[hipX + 1, hipY + 5], knee]);
    oval(foot[0] + 4, foot[1] - 1, 8.5, 4.8, shoe, 3);
    oval(foot[0] + 9, foot[1] - 1, 3, 3, "#f8fafc");
    stroke("#fff", 1.8, [[foot[0] - 2, foot[1] + 1], [foot[0] + 10, foot[1] + 1]]);
    stroke("#04050b", 1.3, [[foot[0] + 1, foot[1] - 5], [foot[0] + 5, foot[1] - 2]]);
  }
  if (hair === "long" || hair === "pony") {
    const flow = -lean * 1.1 + Math.sin(clock * 7 + x * 0.04) * 4;
    ctx.beginPath();
    if (hair === "long") {
      ctx.moveTo(hx + 8, hy - 20);
      ctx.bezierCurveTo(hx - 30, hy - 28, hx - 30 + flow * 0.3, hy + 14, hx - 36 + flow, hy + 52);
      ctx.quadraticCurveTo(hx - 22 + flow, hy + 46, hx - 14 + flow, hy + 58);
      ctx.quadraticCurveTo(hx - 8 + flow * 0.4, hy + 36, hx + 4, hy + 18);
    } else {
      ctx.moveTo(hx - 14, hy - 16);
      ctx.bezierCurveTo(hx - 46 + flow * 0.3, hy - 30, hx - 50 + flow, hy + 4, hx - 36 + flow, hy + 32);
      ctx.bezierCurveTo(hx - 34 + flow, hy + 8, hx - 28, hy - 2, hx - 14, hy - 4);
    }
    ctx.closePath();
    ctx.fillStyle = hairColor; ctx.fill(); ctx.strokeStyle = "#04050b"; ctx.lineWidth = 4; ctx.stroke();
  }
  const cuffColor = fit === "tee" || fit === "jersey" ? null : fit === "hoodie" ? "#5b33b8" : trim;
  if (fit === "hoodie" || fit === "tee") {
    oval(nx - 13, ny + 17, 9, 13, fit === "hoodie" ? "#f97316" : "#a78bfa", 3);
    stroke("#04050b", 2, [[nx - 18, ny + 18], [nx - 8, ny + 18]]);
  }
  limb([sh, ...armB], sleeve);
  if (cuffColor) wrist(armB, cuffColor);
  oval(armB[1][0], armB[1][1], 4.5, 4.5, "#dfe4f2", 2.5);
  if (fit === "hoodie") oval(hx - 8, hy + 3, 23, 24, shirt, 4.5);
  ctx.beginPath();
  ctx.moveTo(nx - 13, ny + 2);
  ctx.quadraticCurveTo(nx, ny - 4, nx + 13, ny + 2);
  ctx.lineTo(hipX + 13, hipY + 2); ctx.lineTo(hipX - 13, hipY + 2); ctx.closePath();
  ctx.fillStyle = shirt; ctx.fill();
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = 4.5; ctx.stroke();
  stroke("rgba(4,5,11,.22)", 6, [[nx - 8, ny + 6], [hipX - 8, hipY - 3]]);
  stroke("rgba(255,255,255,.28)", 3, [[nx + 9, ny + 7], [hipX + 9, hipY - 5]]);
  outfit(fit, trim, nx, ny, hipX, hipY, f);
  if (fit === "jersey" || fit === "jacket") {
    const [[ex, ey], [hx2, hy2]] = armF;
    oval(ex + (hx2 - ex) * 0.7, ey + (hy2 - ey) * 0.7, 4, 4, "#111827", 1.5);
  }
  if (!skirt) {
    stroke("#17121f", 4, [[hipX - 12, hipY + 1], [hipX + 12, hipY + 1]]);
    stroke("#fcd34d", 4, [[hipX - 1, hipY + 1], [hipX + 3, hipY + 1]]);
    stroke("rgba(4,5,11,.45)", 1.6, [[hipX - 10, hipY + 4], [hipX - 5, hipY + 9]]);
    stroke("rgba(4,5,11,.45)", 1.6, [[hipX + 10, hipY + 4], [hipX + 5, hipY + 9]]);
  } else for (const d of [-9, 0, 9]) stroke("rgba(4,5,11,.35)", 2, [[hipX + d * 0.6, hipY], [hipX + d * 1.4, hipY + 13]]);
  if (skirt) {
    path(ctx, [[hipX - 13, hipY - 5], [hipX + 13, hipY - 5], [hipX + 22, hipY + 15], [hipX - 22, hipY + 15]], true);
    ctx.fillStyle = pants; ctx.fill(); ctx.strokeStyle = "#04050b"; ctx.lineWidth = 3.5; ctx.stroke();
  }
  const blink = face === "calm" && (clock + shirt.charCodeAt(1) * 0.37) % 3.4 < 0.13;
  ctx.save();
  ctx.translate(hx, hy + 18);
  ctx.rotate(-lean * 0.004 + Math.sin(clock * 3 + shirt.charCodeAt(2)) * 0.045);
  ctx.drawImage(headSprite(hair, hairColor, blink ? "blink" : face, hat, hatColor), -45, -73, 90, 90);
  ctx.restore();
  if (face === "shock") oval(hx - 22, hy - 6 + ((clock * 26) % 9), 3, 5, "#9beaff", 2);
  limb([sh, ...armF], sleeve);
  if (cuffColor) wrist(armF, cuffColor);
  else if (fit === "tee") wrist(armF, "#22d3ee");
  oval(armF[1][0], armF[1][1], 5, 5, "#fff", 2.5);
  prop?.(armF[1]);
  ctx.restore();
}
const lighter = ([x, y]) => { oval(x + 3, y, 5, 4, "#80e8ff", 2); oval(x + 9, y - 5 - Math.random() * 3, 3, 6, "#ffd45c"); };
const camPhone = ([x, y]) => {
  ctx.fillStyle = "#04050b"; ctx.fillRect(x - 7, y - 20, 15, 28);
  ctx.fillStyle = "#80e8ff"; ctx.fillRect(x - 4.5, y - 17, 10, 21);
  oval(x + 1, y - 12, 2.5, 2.5, "#ff3b2f");
};
const CALLS = new Map();
document.fonts?.addEventListener("loadingdone", () => CALLS.clear());
function callSprite(text, fill) {
  let c = CALLS.get(text + fill);
  if (!c) CALLS.set(text + fill, (c = sprite(320, 200, (g) => {
    g.translate(160, 100);
    g.font = '64px "Bebas Neue", Impact, sans-serif';
    g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.strokeStyle = "#04050b";
    if (text !== "HAHAHA") {
      const rx = g.measureText(text).width / 2 + 34;
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU, r = i % 2 ? 0.8 : 1.08;
        g[i ? "lineTo" : "moveTo"](Math.cos(a) * rx * r, Math.sin(a) * 68 * r);
      }
      g.closePath(); g.lineWidth = 7; g.fillStyle = "#fff6cf"; g.fill(); g.stroke();
    }
    g.lineWidth = 11; g.strokeText(text, 0, 3);
    g.fillStyle = fill; g.fillText(text, 0, 3);
  })));
  return c;
}
function shout(text, x, y, size, fill, pop = 1, tilt = 0) {
  ctx.save();
  ctx.translate(x, y - size * 0.35); ctx.rotate(tilt);
  const k = (pop * size) / 64;
  ctx.scale(k, k);
  ctx.drawImage(callSprite(text, fill), -160, -100);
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
  const { s, gy, cx } = L, x = runnerX(), shirt = "#16a34a", me = { shirt, hat: "cap", hatColor: "#dc2626", hair: "none", fit: "jersey", trim: "#fde047", pants: "#3b5b8c", shoe: "#dc2626" };
  const breathe = 1 + Math.sin(clock * 3) * 0.025;
  if (phase === "idle") {
    person(x, gy, s, { sq: breathe, ...me, armB: [[-16, -52], [-14, -36]], armF: [[18, -50], [30, -48]], prop: lighter });
  } else if (phase === "windup") {
    const rear = t < 0.22, p = clamp((t - 0.22) / 0.18, 0, 1);
    person(x, gy, s, {
      ...me, lean: rear ? -16 * (t / 0.22) : lerp(-16, 24, p), crouch: rear ? 0 : 17 * p,
      sq: rear ? 1.16 : lerp(1.16, 0.76, p), armB: [[-28, -54], [-36, -40]],
      armF: [[lerp(6, 36, p), lerp(-48, -34, p)], [lerp(10, 54, p), lerp(-56, -32, p)]], prop: lighter
    });
  } else if (phase === "fuse") {
    const p = clamp(t / 0.45, 0, 1), jump = Math.sin(p * Math.PI);
    ctx.strokeStyle = "#ffd45c"; ctx.lineWidth = 4;
    burst(11, (i, a) => { const r = (70 + p * 25) * s; path(ctx, [[x + Math.cos(a) * r, gy - 80 * s + Math.sin(a) * r], [x + Math.cos(a) * (r + 22 * s), gy - 80 * s + Math.sin(a) * (r + 22 * s)]]); ctx.stroke(); });
    person(x, gy, s, { ...me, face: "shock", hop: jump * 46, sq: 1 + 0.4 * jump, lean: -12, armB: [[-36, -70], [-32, -108]], armF: [[32, -72], [34, -112]] });
    shout("!", x, gy - 190 * s, 52 * s, "#ff5e48", 1 + jump * 0.5);
  } else if (phase === "sprint") {
    const c = t * 27, step = (o) => [[Math.sin(c + o) * 17 + 10, -20], [Math.sin(c + o) * 36, -Math.max(0, Math.cos(c + o)) * 28]];
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { const y = gy - (25 + i * 26) * s, dx = x + (42 + (i % 2) * 14) * s; path(ctx, [[dx, y], [dx + rand(30, 75) * s, y]]); ctx.stroke(); }
    person(x, gy, s, {
      f: -1, ...me, face: "shock", lean: 24, sq: 1 + Math.sin(c * 2) * 0.11, hop: Math.abs(Math.sin(c)) * 12, legs: [step(0), step(Math.PI)],
      armB: [[-12, -84], [-26 + Math.cos(c) * 20, -102 + Math.sin(c) * 18]], armF: [[40, -76], [46 + Math.sin(c) * 18, -102 + Math.cos(c) * 20]]
    });
    const pop = t < 0.18 ? 0.3 + (t / 0.18) * 1.2 : 1 + 0.5 * Math.exp(-(t - 0.18) * 12);
    shout("TAKBO!", x + 55 * s, gy - 165 * s, 42 * s, "#65a30d", pop, Math.sin(t * 34) * 0.07);
  } else {
    person(x, gy, s, { sq: breathe, ...me, face: "shock", armB: [[-20, -48], [-22, -32]], armF: [[20, -48], [22, -32]] });
  }
  const laughing = phase !== "idle" && phase !== "windup";
  person(cx, gy, s, {
    f: -1, shirt: "#38bdf8", hair: "sidepart", hairColor: "#0b0a12", fit: "jacket", trim: "#1e3a8a", pants: "#7c6a4f", face: laughing ? "laugh" : "calm", sq: laughing ? 1 + Math.sin(clock * 17) * 0.075 : breathe,
    armB: [[-14, -50], [-8, -36]], armF: [[24, -52], [32, -74]], prop: camPhone
  });
  if (phase === "sprint") shout("HAHAHA", cx - 48 * s, gy - 150 * s, 26 * s, "#fff", 1, Math.sin(clock * 22) * 0.09);
}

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
  $("viewerCount").textContent = "1.4K";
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
  puffs.forEach((p) => (p.life = 0));
  cue = 0;
  crowd = makeCrowd();
  cat = makeCat();
  dog = makeDog();
  vehicle = null; vehicleIn = 1.5;
  rockets.length = glowHead = 0;
  glows.length = 0;
  cakeIn = 0.1; shot = 0;
  shake = flash = crackleIn = 0;
  Object.assign(cam, { x: W / 2, y: H / 2, z: 1 });
  syncVolume();
  updatePlayUI();
}

const SEED = [
  ["KuyaJun", "Ayan na sinindihan na!"], ["Bea_dev", "TAKBO LODS HAHAHA"], ["MarcoTV", "HAPPY NEW YEAR EBRIWAN!!"],
  ["Renz01", "Daming kwitis sa likod 🔥"], ["TitaLina", "Anak ingat sa paputok!"], ["Joms_PH", "New year, same me… but with Claude Pro."]
];
const CPOOL = Array.from({ length: 5 }, () => {
  const el = document.createElement("div"), who = document.createElement("span"), body = document.createTextNode("");
  el.className = "comment-item"; who.className = "comment-author"; el.append(who, body);
  return { el, who, body };
});
let commentHead = 0, lastReact = 0;
function comment(author, text) {
  const c = CPOOL[commentHead++ % CPOOL.length];
  c.who.textContent = author; c.body.nodeValue = text;
  comments.append(c.el);
}
const RPOOL = Array.from({ length: 30 }, () => Object.assign(document.createElement("span"), { className: "floating-emoji" }));
let reactHead = 0, boxH = 0;
addEventListener("resize", () => (boxH = 0));
function react(emoji, btn, count = 1) {
  if (btn && performance.now() - lastReact < 120) return;
  if (btn) lastReact = performance.now();
  boxH ||= reactions.clientHeight;
  for (let i = 0; i < count; i++) {
    const el = RPOOL[reactHead++ % RPOOL.length];
    el.getAnimations().forEach((a) => a.cancel());
    el.textContent = emoji;
    el.style.left = `${rand(78, 91)}%`;
    if (!el.isConnected) reactions.append(el);
    const drift = calm ? 0 : rand(-26, 20), rise = (boxH || 400) * (calm ? 0.3 : rand(0.45, 0.78));
    const size = rand(0.75, 1.3), spin = calm ? 0 : rand(-28, 28);
    const at = (x, y, k, r = 0) => `translate(${x}px, ${-y}px) scale(${k * size}) rotate(${r}deg)`;
    el.animate([
      { transform: at(0, 0, 0.3), opacity: 0 },
      { transform: at(-drift * 0.4, rise * 0.18, 1.5), opacity: 1, offset: 0.14 },
      { transform: at(drift, rise * 0.6, 1, spin), opacity: 0.95, offset: 0.6 },
      { transform: at(-drift * 0.3, rise, 0.8, -spin), opacity: 0 }
    ], { duration: rand(1700, 2500), delay: i * 80, easing: "ease-out", fill: "both" });
  }
}
function send() {
  const text = input.value.trim();
  if (!text || phase !== "live" || ended) return;
  comment("You", text);
  react("🔥");
  input.value = "";
}

function tapShot(x, y) {
  for (let i = 0; i < 6; i++) spark(x, y, Math.cos((i / 6) * TAU) * 120, Math.sin((i / 6) * TAU) * 120, WHITE, 0.25, 0, 3);
  launch(x, y, true, undefined, 3200);
}
const skyLaunch = (e) => performance.now() - lastTap > 110 && rockets.length < 6 && (lastTap = performance.now()) && tapShot((e.clientX - W / 2) / cam.z + cam.x, Math.min((e.clientY - H / 2) / cam.z + cam.y, H * 0.62), true);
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
document.querySelectorAll(".react-btn").forEach((b) => b.addEventListener("click", () => {
  react(b.dataset.emoji, b, 3);
  b.animate([{ transform: "scale(1)" }, { transform: "scale(1.45)" }, { transform: "scale(1)" }], 220);
}));
addEventListener("click", (e) => { if (e.detail > 0) e.target.closest("button")?.blur(); });
addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  unlockAudio();
  const k = e.key.toLowerCase();
  if (k === "m") toggleMute();
  else if (k === "t") toggleTheme();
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

function update(dt) {
  clock += dt;
  t += dt;
  const { s, gy, fx, cx } = L;
  updateCrowd(dt);
  updateVehicle(dt);
  syncCues();

  if ((rocketIn -= dt) <= 0) {
    rocketIn = phase === "idle" ? rand(0.75, 1.4) : phase === "live" ? rand(1.4, 2.4) : rand(0.8, 1.3);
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
  liveSparks = 0;
  for (const p of sparks) {
    if (p.life <= 0) continue;
    const d = Math.exp(-p.drag * dt);
    p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.life -= dt;
    if (p.later !== undefined && p.life < p.max * 0.55) { p.c = p.later; p.later = undefined; }
    liveSparks++;
    if (p.split && p.life <= 0.32) { p.split = false; burst(5, (i, a) => spark(p.x, p.y, Math.cos(a) * 110, Math.sin(a) * 110, WHITE, 0.42, 120, 2.2)); }
  }
  for (const g of glows) g.life -= dt * 1.2;

  const fountain = phase === "fuse" || phase === "sprint" || phase === "pan";
  if (fountain) {
    if ((cakeIn -= dt) <= 0) {
      cakeIn = 0.23;
      mortar(TUBES[shot % 5]);
      if (shot % 5 === 4) mortar(2);
      shot++;
    }
    if (Math.random() < dt * 26) spark(fx, gy - 50 * s, rand(-240, 240) * s, rand(-230, -60) * s, GOLD, rand(0.5, 0.8), 520, 0.8, Math.random() < 0.45);
    const n = 150 * dt + Math.random();
    for (let i = 1; i < n; i++) spark(fx, gy - 50 * s, rand(-110, 110) * s, rand(-540, -200) * s, [GOLD, WHITE, 1][i % 3], rand(0.4, 0.9), 520, 0.6);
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
      $("viewerCount").textContent = `${(viewers / 1000).toFixed(1)}K`;
    }
  }
  rimLevel *= Math.exp(-2.5 * dt);
  shake *= Math.exp(-7 * dt);
  flash *= Math.exp(-9 * dt);
}
function draw() {
  const { s, gy, fx } = L;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.save();
  ctx.translate(W / 2 + rand(-shake, shake) / 2, H / 2 + rand(-shake, shake) / 2);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  ctx.drawImage(bg, ...bgBox);
  drawSky();
  ctx.globalCompositeOperation = "lighter";
    for (const g of glows) if (g.life > 0) { ctx.globalAlpha = g.life * 0.6; ctx.drawImage(GLOW[g.c], g.x - 170, g.y - 170, 340, 340);
    for (const g of glows) if (g.life > 0) { ctx.globalAlpha = g.life * 0.3; ctx.drawImage(MIRROR[g.c], g.x - 48, gy + 5); } }
  if (!light) {
  ctx.globalAlpha = 0.14 + rimLevel * 0.6;
  ctx.strokeStyle = PAL[rim]; ctx.lineWidth = 2;
  ctx.stroke(rimPath);
  ctx.fillStyle = PAL[rim]; ctx.fillRect(-W, gy, W * 3, 2);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  parols.forEach(([x, y, k], i) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(calm ? 0 : Math.sin(clock * 1.7 + i * 1.9) * 0.13);
    const d = s * k;
    ctx.drawImage(light ? PAROL_OFF : PAROL, -30 * d, 0, 60 * d, 84 * d);
    ctx.restore();
  });
  drawStreet();
  ctx.globalAlpha = 1;
  drawFireworks();
  if (phase === "fuse" || phase === "sprint" || phase === "pan") ctx.drawImage(GLOW[GOLD], fx - 140 * s, gy - 190 * s, 280 * s, 280 * s);
  ctx.drawImage(CAKE, fx - 48 * s, gy - 68 * s, 96 * s, 72 * s);
  drawCrowd();
  drawCast();
  drawDog();
  drawCat();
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
  if (flash > 0.02) {
    ctx.fillStyle = `rgba(255,244,214,${flash})`;
    ctx.fillRect(0, 0, W, H);
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < (phase === "live" ? 30 : 14)) return;
  const dt = clamp((now - last) / 1000, 0, 0.1);
  last = now;
  update(dt);
  draw();
}
requestAnimationFrame(frame);

const themeBtn = $("themeBtn");
function applyTheme() {
  document.body.classList.toggle("light", light);
  themeBtn.textContent = light ? "Dark" : "Light";
  themeBtn.setAttribute("aria-pressed", String(light));
}
function toggleTheme() {
  light = !light;
  try { localStorage.setItem("ebriwan-theme", light ? "light" : "dark"); } catch {}
  applyTheme();
  resize();
}
themeBtn.addEventListener("click", toggleTheme);
applyTheme();

const SITE = "https://andrei-golloso.github.io/Happy-new-year-Ebriwan/";

let statusTimer = 0;
async function shareLink(url, text, status) {
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (status.textContent = ""), 3500);
  try {
    if (navigator.share) {
      await navigator.share({ title: "Happy New Year 2027", text, url });
      return;
    }
  } catch (err) {
    if (err.name === "AbortError") return;
  }
  try {
    await navigator.clipboard.writeText(url);
    status.textContent = "Link copied! Paste it in your chat.";
  } catch {
    status.textContent = url;
  }
}

$("shareBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  shareLink(SITE, "Sindihan mo na! Happy New Year 2027", $("shareStatus"));
});
