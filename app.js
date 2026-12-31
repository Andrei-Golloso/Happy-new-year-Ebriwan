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
let rim = 1, rimLevel = 0, playToken = 0;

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

  // far haze layer: hazy rooftops plus a Monumento-style obelisk
  const haze = (a) => {
    const h = g.createLinearGradient(0, gy - H * 0.22, 0, gy);
    h.addColorStop(0, "rgba(190,110,150,0)"); h.addColorStop(1, `rgba(190,110,150,${a})`);
    g.fillStyle = h; g.fillRect(-W, gy - H * 0.22, W * 3, H * 0.22);
  };
  g.fillStyle = "#453663";
  for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += 44 * s) {
    const top = gy - H * (0.23 + ((i * 29) % 13) * 0.009);
    g.fillRect(x, top, 40 * s, gy - top);
    if (i % 5 === 2) g.fillRect(x + 18 * s, top - 26 * s, 2, 26 * s);
  }
  const mx = W * 0.29, my = gy - H * 0.47;
  path(g, [[mx - 9 * s, gy], [mx - 4 * s, my], [mx, my - 14 * s], [mx + 4 * s, my], [mx + 9 * s, gy]], true); g.fill();
  g.fillRect(mx - 22 * s, gy - H * 0.3, 44 * s, H * 0.3);
  g.fillStyle = "rgba(255,206,130,.5)";
  for (let i = 0; i < 90; i++) g.fillRect((((i * 0.61803) % 1) * 1.8 - 0.4) * W, gy - H * (0.14 + ((i * 0.317) % 1) * 0.09), 2 * s, 3 * s);
  haze(0.4);

  rimPath = new Path2D();
  for (const [fill, base, vary, width] of [["#2a2b57", 0.2, 0.012, 58], ["#161a3a", 0.12, 0.01, 74]]) {
    g.fillStyle = g.strokeStyle = fill;
    g.lineWidth = 2;
    for (let i = 0, x = -W * 0.4; x < W * 1.4; i++, x += width * s) {
      const top = gy - H * (base + ((i * 37 + width) % 11) * vary);
      g.fillRect(x, top, width * s - 3, gy - top);
      if (i % 4 === 1) { g.fillRect(x + 12 * s, top - 14 * s, 18 * s, 10 * s); g.fillRect(x + 14 * s, top - 4 * s, 2, 4 * s); g.fillRect(x + 27 * s, top - 4 * s, 2, 4 * s); }
      if (i % 2) for (let k = 0; k < 4; k++) {
        g.fillStyle = k % 3 ? "#d99a58" : "#8fd8ef";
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
    g.fillStyle = "#080a16";
    g.fillRect(x, roof, w, h);
    path(g, [[x - 6, roof], [x + w / 2, roof - 28 * s], [x + w + 6, roof]], true); g.fill();
    rimPath.moveTo(x - 6, roof); rimPath.lineTo(x + w / 2, roof - 28 * s); rimPath.lineTo(x + w + 6, roof);
    for (let j = 0; j < 2; j++) if ((i + j) % 3) {
      const wx = x + (18 + j * 48) * s;
      lit.push(wx + 8 * s);
      g.globalAlpha = 0.6; g.drawImage(GLOW[GOLD], wx - 18 * s, roof - s, 52 * s, 52 * s); g.globalAlpha = 1;
      g.fillStyle = "#ffc266"; g.fillRect(wx, roof + 16 * s, 16 * s, 18 * s);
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
  // parol hang points; the lanterns themselves sway in draw()
  parols = [[poles[0] + 30 * s, gy - 228 * s, 1], [poles[1] - 30 * s, gy - 222 * s, 0.9], [W * 0.34, gy - 196 * s, 0.55], [W * 0.66, gy - 192 * s, 0.6]];
  const road = g.createLinearGradient(0, gy, 0, H);
  road.addColorStop(0, "#222745"); road.addColorStop(1, "#05060e");
  g.fillStyle = road; g.fillRect(-W, gy, W * 3, H * 2);
  g.fillStyle = "rgba(255,214,120,.22)";
  for (let x = -W * 0.4; x < W * 1.4; x += 70) g.fillRect(x, gy + (H - gy) * 0.55, 34, 3);
  g.fillStyle = "rgba(255,190,100,.13)";
  for (const x of lit) for (let k = 0; k < 7; k++) g.fillRect(x - (9 - k) * s + (k % 2) * 4 * s, gy + (7 + k * 9) * s, (18 - k * 2) * s, 3 * s);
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

/* ---------- live sky and street extras ---------- */
const CLOUD = sprite(256, 96, (g) => {
  for (const [x, y, r] of [[70, 56, 40], [118, 44, 44], [170, 54, 42], [208, 62, 28]]) {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, "rgba(150,140,200,.34)"); f.addColorStop(1, "rgba(150,140,200,0)");
    g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
});
// vehicles are drawn once, facing right; only their wheels are drawn live
function ride(paint) {
  return sprite(300, 140, (g) => {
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
  });
}
const RIDES = {
  jeep: { speed: 0.2, r: 10, wheels: [32, 112], img: ride((g, box) => {
    box(8, 8, 104, 8, "#e8352b"); box(10, 16, 100, 34, "#c9d2e8"); box(110, 30, 30, 20, "#e8352b");
    for (let x = 16; x < 100; x += 21) box(x, 20, 16, 14, "#ffcf6b");
    box(10, 38, 130, 6, "#2f6fe0"); box(138, 40, 8, 8, "#fff3b0");
  }) },
  tricycle: { speed: 0.17, r: 9, wheels: [30, 80, 122], img: ride((g, box, line, rider) => {
    rider(78, 38, "#22a06b", 106, 30);
    line("#8b93ad", 4, [[68, 58], [86, 42], [108, 42], [122, 58]]); line("#8b93ad", 3, [[122, 58], [108, 28]]);
    box(10, 16, 60, 7, "#ffd45c"); box(14, 23, 52, 33, "#2f6fe0"); box(21, 27, 28, 16, "#ffcf6b"); box(122, 40, 7, 7, "#fff3b0");
  }) },
  ebike: { speed: 0.14, r: 9, wheels: [46, 108], img: ride((g, box, line, rider) => {
    rider(64, 36, "#f472b6", 96, 28);
    line("#34d399", 9, [[46, 54], [66, 44], [84, 56], [100, 54]]); line("#34d399", 6, [[108, 58], [96, 27]]);
    box(36, 34, 17, 14, "#34d399"); box(94, 30, 8, 8, "#fff3b0");
  }) },
  single: { speed: 0.3, r: 12, wheels: [40, 112], img: ride((g, box, line, rider) => {
    rider(64, 36, "#fb923c", 96, 32);
    line("#8b93ad", 4, [[20, 54], [46, 54]]); line("#e8352b", 12, [[46, 42], [70, 45], [92, 40]]);
    line("#8b93ad", 5, [[40, 58], [72, 52], [90, 42]]); line("#c9d2e8", 4, [[112, 58], [96, 31]]); box(99, 33, 8, 8, "#fff3b0");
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
  // once the cake is lit, traffic turns away from it and speeds off too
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
  ctx.drawImage(BEAM, 66, -42, 100, 38);
  ctx.drawImage(r.img, -75, -68 + (calm ? 0 : Math.sin(clock * 21) * 0.9), 150, 70);
  for (const wx of r.wheels) {
    oval(wx - 75, -r.r, r.r, r.r, "#14161f", 3);
    oval(wx - 75, -r.r, r.r * 0.55, r.r * 0.55, "#8b93ad");
    const dx = Math.cos(v.spin) * r.r * 0.55, dy = Math.sin(v.spin) * r.r * 0.55;
    stroke("#14161f", 2, [[wx - 75 - dx, -r.r - dy], [wx - 75 + dx, -r.r + dy]]);
    stroke("#14161f", 2, [[wx - 75 + dy, -r.r - dx], [wx - 75 - dy, -r.r + dx]]);
  }
  ctx.restore();
}

function drawSky() {
  for (let i = 0; i < 3; i++) {
    const span = W * 1.8, x = ((i * span) / 3 + clock * (7 + i * 3)) % span - W * 0.4;
    ctx.globalAlpha = 0.5 + rimLevel * 0.4;
    ctx.drawImage(CLOUD, x, H * (0.1 + i * 0.11), 300 * L.s, 90 * L.s);
  }
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = calm ? 0.4 : Math.max(0, Math.sin(clock * (1.3 + (i % 5) * 0.4) + i * 2.4)) * 0.9;
    ctx.fillRect(((i * 0.7548) % 1) * W, ((i * 0.5698) % 1) * H * 0.42, 2, 2);
  }
  // faraway neighbors' fireworks: cached sprites, so they cost no particles
  for (let i = 0; i < 2; i++) {
    const at = clock / 2.9 + i * 0.5, n = Math.floor(at), p = (at - n) * 2.2;
    if (p >= 1) continue;
    const size = (30 + 80 * Math.sqrt(p)) * L.s;
    ctx.globalAlpha = (1 - p) * 0.8;
    ctx.drawImage(FARBURST[(n * 3 + i) % 8], ((n * 0.618 + i * 0.37) % 1) * W - size / 2, H * (0.36 + ((n * 0.37) % 1) * 0.16) - size / 2, size, size);
  }
  // shooting star every few seconds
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
  // banderitas: one Path2D per color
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
// plays one recorded clip; returns false so the synth sound can stand in until decoding finishes
function play(name, vol, rate = 1, delay = 0) {
  const buf = samples[name];
  if (!buf) return false;
  if (samplesOn >= 6) return true;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol;
  src.connect(g).connect(bus);
  samplesOn++;
  src.onended = () => { samplesOn--; g.disconnect(); };
  src.start(ac.currentTime + delay);
  return true;
}
function sfx(kind) {
  if (!ac || ac.state !== "running" || muted || voices > 28) return;
  try {
    if (kind === "whistle") tone("triangle", 750, 2500, 0.17, 0.7);
    else if (kind === "boom") {
      tone("sine", 120, 40, 0.3, 0.45);
      if (!play(`boom${1 + ((Math.random() * 6) | 0)}`, rand(0.55, 0.8), rand(0.86, 1.12), rand(0, 0.12))) noise("lowpass", 1100, 0.5, 0.55);
    }
    else if (kind === "squeak") tone("triangle", 280, 1100, 0.3, 0.2);
    else if (kind === "whoosh") noise("bandpass", 900, 0.45, 0.5);
    else if (kind === "thump") { tone("sine", 210, 60, 0.4, 0.18); if (!play("boom5", 0.3, 1.6)) noise("lowpass", 700, 0.25, 0.14); }
    else if (kind === "crackle" && samples.crackle) {
      if (ac.currentTime >= crackleUntil && play("crackle", 0.6, rand(0.95, 1.08))) crackleUntil = ac.currentTime + 2.6;
    }
    else if (kind === "torotot") tone("sawtooth", 390, 560, 0.14, 0.18);
    else for (let i = 0; i < 3; i++) noise("highpass", rand(2500, 5000), rand(0.2, 0.45), 0.03, i * rand(0.02, 0.05));
  } catch {}
}

/* ---------- fireworks: fixed pools, no per-frame array churn ---------- */
const MAX = 1100, sparks = Array.from({ length: MAX }, () => ({ life: 0 }));
const rockets = [], glows = [], puffs = [];
let head = 0, glowHead = 0, puffHead = 0;
let liveSparks = 0, thin = 0, lastTap = 0;
function spark(x, y, vx, vy, c, life, g = 90, drag = 1.6, split = false) {
  // busy sky: thin new sparks so the frame cost levels off
  if (liveSparks > 600 && ++thin % (liveSparks > 850 ? 3 : 2) !== 0) return;
  liveSparks++;
  const p = sparks[head];
  head = (head + 1) % MAX;
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.c = c; p.life = p.max = life; p.g = g; p.drag = drag; p.split = split;
}
function puff(p) { puffs[puffHead++ % 64] = p; }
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
  glows[glowHead++ % 4] = { x, y, c: rim, life: 1 };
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
  // glitter: dying sparks twinkle
  ctx.fillStyle = "#fff"; ctx.globalAlpha = 0.9;
  for (let i = (Math.random() * 7) | 0; i < MAX; i += 7) {
    const p = sparks[i];
    if (p.life > 0 && p.life < p.max * 0.4) ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

/* ---------- aerial cake at L.fx ---------- */
const CAKE = sprite(192, 144, (g) => {
  g.scale(2, 2); g.translate(48, 68);
  g.strokeStyle = "#04050b"; g.lineWidth = 3; g.lineJoin = "round";
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h); };
  for (let i = 0; i < 5; i++) { box(-31 + i * 13, -52 + (i % 2) * 4, 10, 24, i % 2 ? "#2f6fe0" : "#c9a15a"); box(-32 + i * 13, -54 + (i % 2) * 4, 12, 5, "#22252f"); }
  box(-37, -34, 74, 33, "#e8352b");
  box(-37, -24, 74, 13, "#ffd45c");
  g.fillStyle = "#04050b"; g.font = "bold 9px Impact, sans-serif"; g.textAlign = "center"; g.fillText("HAPPY 2027", 0, -14);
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

/* ---------- passing crowd (4 people) and one cat ---------- */
const OUTFITS = [
  { fit: "hoodie", shirt: "#8b5cf6", trim: "#efe7ff", pants: "#3b3f63", shoe: "#c4b5fd" },
  { fit: "windbreaker", shirt: "#14b8a6", trim: "#fde047", pants: "#1f4e5f", shoe: "#fde047" },
  { fit: "jersey", shirt: "#f97316", trim: "#ffffff", pants: "#2d4a8a", shoe: "#fb923c" },
  { fit: "apron", shirt: "#f472b6", trim: "#65a30d", pants: "#6b4a3a", shoe: "#a3e635" }
];
// +1 or -1: the direction that increases distance from the cake
const away = (x) => (x * W - L.fx >= 0 ? 1 : -1);
function makeCrowdMember(i, x, dir = Math.random() < 0.5 ? 1 : -1) {
  return {
    x, dir: phase === "idle" ? dir : away(x), look: OUTFITS[i],
    speed: rand(34, 54), hasTorotot: i % 2 === 0, hornColor: PAL[(Math.random() * 6) | 0],
    blowTimer: rand(0.2, 2.1), phase: rand(0, TAU), scared: false, startle: 0, gone: false, dust: 0
  };
}
const makeCrowd = () => OUTFITS.map((_, i) => makeCrowdMember(i, (i + 0.5) / 4 + rand(-0.07, 0.07)));
const makeCat = () => ({ x: rand(0.58, 0.72), dir: -1, phase: 0, scared: false, startle: 0, gone: false, dust: 0 });
let crowd = makeCrowd(), cat = makeCat();

// shared flee logic: startle (anticipation), turn away, run, never come back until reset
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
    if (m.hasTorotot && (m.blowTimer -= dt * (m.scared ? 2.2 : 1)) <= 0) {
      m.blowTimer = rand(0.95, 2.2);
      if (phase !== "live") sfx("torotot");
      puff({ x: m.x * W + m.dir * 34 * L.s, y: L.gy - 74 * L.s, vx: m.dir * rand(60, 140), vy: rand(-45, -10), r: 5.5 * L.s, life: 0.55 });
    }
    if (m.x > 1.12 || m.x < -0.12) {
      if (m.scared) m.gone = true;
      else crowd[i] = makeCrowdMember(i, m.dir > 0 ? -0.09 : 1.09, m.dir);
    }
  });
  if (cat.gone) return;
  flee(cat, dt, 30, 215, L.gy + 16 * L.s);
  cat.phase += dt * (cat.scared ? 17 : 6.5);
  if (cat.x > 1.12 || cat.x < -0.12) {
    if (cat.scared) cat.gone = true;
    else cat.x = cat.dir > 0 ? -0.09 : 1.09;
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
    const blowing = m.hasTorotot && m.blowTimer > 0.65;
    const step = (v, u) => run ? [[v * 14 + 8, -20], [v * 28, -Math.max(0, u) * 22]] : [[v * 7, -18], [v * 12, -Math.max(0, u) * 7]];
    if (run) speedLines(x, y, m.dir, s);
    person(x, y, s, {
      ...m.look, f: m.dir,
      face: m.scared ? "shock" : blowing ? "laugh" : "calm",
      lean: jolt ? -13 : run ? 19 + c * 3 : 3,
      crouch: jolt ? 9 : 0,
      sq: jolt ? 0.86 : 1 + Math.sin(m.phase * 2) * (run ? 0.09 : 0.025),
      hop: run ? Math.abs(w) * 10 : Math.abs(c) * 2,
      legs: jolt ? null : [step(w, c), step(-w, -c)],
      armB: jolt ? [[-30, -70], [-28, -100]] : [[-14 - w * 4, -50], [-18 - w * (run ? 22 : 9), -40 - (run ? 30 : 0)]],
      armF: blowing ? [[18, -56], [30, -68]] : jolt ? [[30, -70], [30, -102]] : [[14 + w * 4, -48], [22 + w * (run ? 22 : 9), -40 - (run ? 34 : 0)]],
      prop: blowing ? ([hx, hy]) => {
        ctx.fillStyle = m.hornColor;
        path(ctx, [[hx + 2, hy - 9], [hx + 26, hy - 17], [hx + 26, hy + 5], [hx + 2, hy - 3]], true); ctx.fill();
        ctx.strokeStyle = "#04050b"; ctx.lineWidth = 2.5; ctx.stroke();
      } : null
    });
    if (m.scared) shout(jolt || i % 2 ? "!" : "TAKBO!", x, y - 138 * s, (jolt ? 34 : 21) * s, i % 2 ? "#ff5e48" : "#65a30d", 1, w * 0.07);
  });
}
function drawCat() {
  if (cat.gone) return;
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
  const sway = Math.sin(clock * 4) * 9, puffed = cat.scared ? 14 : 9;
  line([-17, -18, -38, -20 - (cat.scared ? 18 : 0), -34 + sway * 0.4, -38 - (cat.scared ? 12 : sway * 0.5)], puffed, "#e9963f");
  [-13, -7, 9, 15].forEach((lx, i) => {
    const reach = run ? (i < 2 ? -1 : 1) * (6 + w * 11) : Math.sin(cat.phase + i * 1.7) * (jolt ? 0 : 5);
    line([lx, -14, lx + reach * 0.3, -6, lx + reach, -1 - (run ? Math.max(0, w) * 7 : 0)], 8, i % 2 ? "#e9963f" : "#c9782c");
  });
  oval(0, -18 - (jolt ? 5 : 0), 21, jolt ? 15 : 11, "#e9963f", 3);
  const hy = -29 + (run ? w * 2 : 0), twitch = Math.max(0, Math.sin(clock * 2.3)) ** 12 * 5;
  ctx.fillStyle = "#e9963f"; ctx.strokeStyle = "#04050b"; ctx.lineWidth = 3;
  for (const [a, tip] of [[12, -twitch], [23, 0]]) { path(ctx, [[a, hy - 6], [a + 2 + tip + (run ? -6 : 0), hy - 19 + (run ? 5 : 0)], [a + 10, hy - 8]], true); ctx.fill(); ctx.stroke(); }
  oval(21, hy, 12, 10.5, "#e9963f", 3);
  for (const ex of [20, 28]) {
    if (cat.scared) { oval(ex, hy - 2, 3.6, 4.4, "#fff", 1.5); oval(ex + 1, hy - 2, 1.2, 1.2, "#04050b"); }
    else oval(ex, hy - 2, 1.6, 2.4, "#04050b");
  }
  oval(31, hy + 3, 2, 1.6, "#ff8fa3");
  ctx.restore();
}

/* ---------- stick people (posed facing right, mirrored with f) ---------- */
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
function outfit(fit, trim, nx, ny, hx, hy) {
  if (fit === "hoodie") {
    for (const d of [-4, 6]) { stroke(trim, 2.2, [[nx + d, ny + 4], [nx + d * 1.3, ny + 17]]); oval(nx + d * 1.3, ny + 18, 1.8, 1.8, trim); }
    stroke("#04050b", 2.2, [[hx - 11, hy - 3], [hx - 7, hy - 11], [hx + 8, hy - 11], [hx + 12, hy - 3]]);
  } else if (fit === "windbreaker") {
    stroke(trim, 3.5, [[nx + 1, ny + 3], [hx + 1, hy - 1]]);
    stroke(trim, 3, [[nx - 13, ny + 13], [nx + 13, ny + 13]]);
    ctx.fillStyle = trim; ctx.strokeStyle = "#04050b"; ctx.lineWidth = 2;
    for (const d of [-1, 1]) { path(ctx, [[nx, ny + 6], [nx + d * 13, ny - 3], [nx + d * 14, ny + 7]], true); ctx.fill(); ctx.stroke(); }
  } else if (fit === "jersey") {
    for (const d of [-9, 9]) stroke(trim, 3, [[nx + d, ny + 6], [hx + d * 0.8, hy - 1]]);
    stroke(trim, 3, [[nx - 7, ny + 2], [nx, ny + 10], [nx + 7, ny + 2]]);
  } else if (fit === "apron") {
    stroke(trim, 3, [[nx - 9, ny + 2], [nx - 7, ny + 14]]); stroke(trim, 3, [[nx + 9, ny + 2], [nx + 7, ny + 14]]);
    ctx.fillStyle = trim; ctx.strokeStyle = "#04050b"; ctx.lineWidth = 2.5;
    path(ctx, [[nx - 8, ny + 12], [nx + 8, ny + 12], [hx + 14, hy + 7], [hx - 14, hy + 7]], true); ctx.fill(); ctx.stroke();
    stroke("#04050b", 2, [[hx - 6, hy - 6], [hx + 6, hy - 6]]);
  }
}
function person(x, y, s, { f = 1, sq = 1, lean = 0, crouch = 0, hop = 0, legs, armB, armF, shirt, face = "calm", prop, fit, trim, pants = "#343a52", shoe = "#e5e7f0" }) {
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
    limb([[hipX, hipY], knee, foot], pants);
    oval(foot[0] + 4, foot[1] - 1, 8.5, 4.8, shoe, 3);
  }
  limb([sh, ...armB], sleeve);
  oval(armB[1][0], armB[1][1], 4.5, 4.5, "#dfe4f2", 2.5);
  if (fit === "hoodie") oval(hx - 8, hy + 3, 23, 24, shirt, 4.5);
  ctx.beginPath();
  ctx.moveTo(nx - 13, ny + 2);
  ctx.quadraticCurveTo(nx, ny - 4, nx + 13, ny + 2);
  ctx.lineTo(hipX + 13, hipY + 2); ctx.lineTo(hipX - 13, hipY + 2); ctx.closePath();
  ctx.fillStyle = shirt; ctx.fill();
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = 4.5; ctx.stroke();
  stroke("rgba(4,5,11,.22)", 6, [[nx - 8, ny + 6], [hipX - 8, hipY - 3]]);
  outfit(fit, trim, nx, ny, hipX, hipY);
  oval(hx, hy, 22, 23, "#fff", 5);
  ctx.beginPath(); ctx.arc(hx, hy, 19.5, TAU * 0.22, TAU * 0.6); ctx.quadraticCurveTo(hx - 7, hy + 8, hx + 4, hy + 19);
  ctx.fillStyle = "rgba(110,125,180,.28)"; ctx.fill();
  // hair trails behind the lean for follow-through
  const lag = -lean * 0.55 + Math.sin(clock * 11 + x * 0.05) * 1.6, tall = face === "shock" ? 17 : 11;
  ctx.beginPath(); ctx.moveTo(hx - 17, hy - 15);
  ctx.quadraticCurveTo(hx - 13 + lag, hy - 24 - tall, hx - 4 + lag, hy - 22);
  ctx.quadraticCurveTo(hx + 2 + lag, hy - 26 - tall, hx + 8 + lag, hy - 21);
  ctx.quadraticCurveTo(hx + 18, hy - 27, hx + 16, hy - 16);
  ctx.quadraticCurveTo(hx, hy - 25, hx - 17, hy - 15);
  ctx.fillStyle = ctx.strokeStyle = "#04050b"; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
  const lift = face === "shock" ? -19 : -13;
  stroke("#04050b", 3, [[hx - 3, hy + lift], [hx + 6, hy + lift - (face === "calm" ? 0 : 3)]]);
  stroke("#04050b", 3, [[hx + 11, hy + lift - (face === "calm" ? 0 : 3)], [hx + 20, hy + lift]]);
  ctx.strokeStyle = "#04050b"; ctx.lineWidth = 3;
  for (const ex of [hx + 2, hx + 15]) {
    if (face === "shock") { oval(ex + 1, hy - 4, 6.5, 8.5, "#fff", 2.5); oval(ex + 3, hy - 4, 2, 2, "#04050b"); }
    else if (face === "laugh") { path(ctx, [[ex - 4, hy - 2], [ex, hy - 8], [ex + 4, hy - 2]]); ctx.stroke(); }
    else if ((clock + shirt.charCodeAt(1) * 0.37) % 3.4 < 0.13) stroke("#04050b", 2.5, [[ex - 3, hy - 4], [ex + 3, hy - 4]]);
    else oval(ex, hy - 4, 2.8, 3.6, "#04050b");
  }
  if (face === "shock") { oval(hx + 10, hy + 12, 6, 8, "#04050b"); oval(hx + 10, hy + 16, 3.5, 2.5, "#ff6b7a"); }
  else if (face === "laugh") { ctx.beginPath(); ctx.arc(hx + 9, hy + 6, 9, 0, Math.PI); ctx.closePath(); ctx.fillStyle = "#04050b"; ctx.fill(); oval(hx + 9, hy + 12, 4.5, 2.4, "#ff6b7a"); }
  else { path(ctx, [[hx + 4, hy + 9], [hx + 14, hy + 8]]); ctx.stroke(); }
  if (face === "shock") oval(hx - 20, hy - 6 + ((clock * 26) % 9), 3, 5, "#9beaff", 2);
  limb([sh, ...armF], sleeve);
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
  const { s, gy, cx } = L, x = runnerX(), shirt = "#ff4a3d";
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
    shout("!", x, gy - 190 * s, 52 * s, "#ff5e48", 1 + jump * 0.5);
  } else if (phase === "sprint") {
    const c = t * 27, step = (o) => [[Math.sin(c + o) * 17 + 10, -20], [Math.sin(c + o) * 36, -Math.max(0, Math.cos(c + o)) * 28]];
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) { const y = gy - (25 + i * 26) * s, dx = x + (42 + (i % 2) * 14) * s; path(ctx, [[dx, y], [dx + rand(30, 75) * s, y]]); ctx.stroke(); }
    person(x, gy, s, {
      f: -1, shirt, face: "shock", lean: 24, sq: 1 + Math.sin(c * 2) * 0.11, hop: Math.abs(Math.sin(c)) * 12, legs: [step(0), step(Math.PI)],
      armB: [[-12, -84], [-26 + Math.cos(c) * 20, -102 + Math.sin(c) * 18]], armF: [[40, -76], [46 + Math.sin(c) * 18, -102 + Math.cos(c) * 20]]
    });
    const pop = t < 0.18 ? 0.3 + (t / 0.18) * 1.2 : 1 + 0.5 * Math.exp(-(t - 0.18) * 12);
    shout("TAKBO!", x + 55 * s, gy - 165 * s, 42 * s, "#65a30d", pop, Math.sin(t * 34) * 0.07);
  } else {
    person(x, gy, s, { sq: breathe, shirt, face: "shock", armB: [[-20, -48], [-22, -32]], armF: [[20, -48], [22, -32]] });
  }
  const laughing = phase !== "idle" && phase !== "windup";
  person(cx, gy, s, {
    f: -1, shirt: "#38bdf8", fit: "windbreaker", trim: "#f8fafc", face: laughing ? "laugh" : "calm", sq: laughing ? 1 + Math.sin(clock * 17) * 0.075 : breathe,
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
  puffs.length = puffHead = 0;
  crowd = makeCrowd();
  cat = makeCat();
  vehicle = null; vehicleIn = 1.5;
  rockets.length = glowHead = 0;
  glows.length = 0;
  cakeIn = 0.1; shot = 0;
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
function react(emoji, btn, count = 1) {
  const box = reactions.getBoundingClientRect(), b = btn?.getBoundingClientRect();
  for (let i = 0; i < count; i++) {
    while (reactions.children.length >= 60) reactions.firstChild.remove();
    const el = document.createElement("span");
    el.className = "floating-emoji";
    el.textContent = emoji;
    el.style.left = b && box.width ? `${clamp(((b.left + b.width / 2 - box.left) / box.width) * 100 + rand(-4, 4), 7, 93)}%` : `${rand(58, 90)}%`;
    reactions.append(el);
    const drift = rand(-34, 34), rise = box.height * (calm ? 0.3 : rand(0.5, 0.82)) || 200;
    const at = (x, y, k) => `translate(${calm ? 0 : x}px, ${-y}px) scale(${k})`;
    el.animate([
      { transform: at(0, 0, 0.4), opacity: 0 },
      { transform: at(-drift * 0.4, rise * 0.18, 1.3), opacity: 1, offset: 0.15 },
      { transform: at(drift, rise * 0.6, 1), opacity: 0.95, offset: 0.6 },
      { transform: at(-drift * 0.3, rise, 0.85), opacity: 0 }
    ], { duration: rand(1800, 2600), delay: i * 90, easing: "ease-out", fill: "both" }).onfinish = () => el.remove();
  }
}
function send() {
  const text = input.value.trim();
  if (!text || phase !== "live" || ended) return;
  comment("You", text);
  react("🔥");
  input.value = "";
}

/* ---------- input ---------- */
const skyLaunch = (e) => performance.now() - lastTap > 90 && (lastTap = performance.now()) && launch((e.clientX - W / 2) / cam.z + cam.x, Math.min((e.clientY - H / 2) / cam.z + cam.y, H * 0.62), true);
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
  updateCrowd(dt);
  updateVehicle(dt);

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
    // low crackling arcs off both sides; a few split into white pops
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
  drawSky();
  ctx.globalCompositeOperation = "lighter";
  for (const g of glows) if (g.life > 0) { ctx.globalAlpha = g.life * 0.6; ctx.drawImage(GLOW[g.c], g.x - 250, g.y - 250, 500, 500); }
  for (const g of glows) if (g.life > 0) { ctx.globalAlpha = g.life * 0.3; ctx.drawImage(MIRROR[g.c], g.x - 48, gy + 5); }
  ctx.globalAlpha = 0.14 + rimLevel * 0.6;
  ctx.strokeStyle = PAL[rim]; ctx.lineWidth = 2;
  ctx.stroke(rimPath);
  ctx.fillStyle = PAL[rim]; ctx.fillRect(-W, gy, W * 3, 2);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  parols.forEach(([x, y, k], i) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(calm ? 0 : Math.sin(clock * 1.7 + i * 1.9) * 0.13);
    const d = s * k;
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.75 + Math.sin(clock * 3 + i) * 0.2;
    ctx.drawImage(GLOW[GOLD], -60 * d, -22 * d, 120 * d, 120 * d);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.drawImage(PAROL, -30 * d, 0, 60 * d, 84 * d);
    ctx.restore();
  });
  drawStreet();
  drawFireworks();
  // hot core at the start of each burst
  ctx.globalCompositeOperation = "lighter";
  for (const g of glows) if (g.life > 0.75) { ctx.globalAlpha = (g.life - 0.75) * 4; ctx.drawImage(GLOW[WHITE], g.x - 90, g.y - 90, 180, 180); }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";

  if (phase === "fuse" || phase === "sprint" || phase === "pan") ctx.drawImage(GLOW[GOLD], fx - 140 * s, gy - 190 * s, 280 * s, 280 * s);
  ctx.drawImage(CAKE, fx - 48 * s, gy - 68 * s, 96 * s, 72 * s);
  drawCrowd();
  drawCast();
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
