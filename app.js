const stage = document.getElementById("stage");
const ctx = stage.getContext("2d");

const heroOverlay = document.getElementById("heroOverlay");
const putukanBtn = document.getElementById("putukanBtn");
const livePhone = document.getElementById("livePhone");
const liveBadge = document.getElementById("liveBadge");
const videoScreen = document.getElementById("videoScreen");
const clipVideo = document.getElementById("clipVideo");
const pauseBadge = document.getElementById("pauseBadge");
const liveEndedOverlay = document.getElementById("liveEndedOverlay");
const endedReplayBtn = document.getElementById("endedReplayBtn");
const playPauseBtn = document.getElementById("playPauseBtn");
const reactionLayer = document.getElementById("reactionLayer");
const commentStream = document.getElementById("commentStream");
const commentInput = document.getElementById("commentInput");
const sendCommentBtn = document.getElementById("sendCommentBtn");
const unmuteBtn = document.getElementById("unmuteBtn");
const replayBtn = document.getElementById("replayBtn");
const viewerCount = document.getElementById("viewerCount");

let W = 0, H = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  stage.width = Math.floor(W * dpr);
  stage.height = Math.floor(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

// Audio SFX
let audioCtx = null;
let isAudioUnlocked = false;
function ensureAudio() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    isAudioUnlocked = true;
  } catch (_) {}
}

function playKwitisWhistle() {
  if (!audioCtx || !isAudioUnlocked) return;
  try {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(2650, now + 0.65);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.7);
  } catch (_) {}
}

function playExplosion(intensity = 1) {
  if (!audioCtx || !isAudioUnlocked) return;
  try {
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
    g.gain.setValueAtTime(0.22 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.62);
  } catch (_) {}
}

// Sky, buildings, cables
const stars = Array.from({ length: 90 }, () => ({
  x: Math.random(),
  y: Math.random() * 0.62,
  r: 0.6 + Math.random() * 1.6,
  phase: Math.random() * Math.PI * 2
}));

const farBuildings = Array.from({ length: 18 }, (_, i) => ({
  x: i / 18,
  w: 0.055 + (i % 3) * 0.02,
  h: 0.16 + ((i * 37) % 14) * 0.015
}));

const palettes = [
  ["#ff4d3e", "#ff9e5e", "#fff3a1"],
  ["#22d3ee", "#67e8f9", "#ecfeff"],
  ["#a3e635", "#fde047", "#ffffff"],
  ["#fb7185", "#f43f5e", "#ffe4e6"]
];

let rockets = [];
let particles = [];
let smokes = [];
let shake = 0;
let flashAlpha = 0;

function launchKwitis(x = W * (0.14 + Math.random() * 0.72), peakY = H * (0.13 + Math.random() * 0.25)) {
  const styles = ["chrysanthemum", "willow", "ring"];
  rockets.push({
    x,
    y: H * 0.84,
    vx: (Math.random() - 0.5) * 2.6,
    vy: -(11.5 + Math.random() * 3.5),
    peakY,
    trail: [],
    style: styles[Math.floor(Math.random() * styles.length)],
    colors: palettes[Math.floor(Math.random() * palettes.length)]
  });
  playKwitisWhistle();
}

function detonate(x, y, style, colors) {
  playExplosion(style === "ring" ? 1.15 : 0.9);
  shake = Math.min(14, shake + 6.5);
  flashAlpha = 0.11;
  const count = style === "ring" ? 48 : 74;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (style === "ring" ? 0 : (Math.random() - 0.5) * 0.35);
    const spd = style === "ring" ? 5.6 : 1.8 + Math.random() * 6.4;
    particles.push({
      x, y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      gravity: style === "willow" ? 0.15 : 0.085,
      drag: style === "willow" ? 0.955 : 0.972,
      life: 1,
      decay: style === "willow" ? 0.01 : 0.014 + Math.random() * 0.01,
      color: colors[i % colors.length],
      size: style === "willow" ? 2.4 : 3.2,
      trail: []
    });
  }
}

function spawnSmoke(x, y, vx = 0, vy = -1.2) {
  smokes.push({ x, y, vx, vy, r: 6 + Math.random() * 8, life: 1 });
}

// Scene state & Rick Clips timing
let phase = "idle";
let phaseTime = 0;
let kwitisTimer = 0.6;
let camX = 0;
let camScale = 1;
let runnerX = 0.27;
let runnerSquash = 1;
let liveEnded = false;
let commentTimer = null;
let viewers = 1420;

const seedComments = [
  ["KuyaJun", "Ayan na sinindihan na!"],
  ["Bea_dev", "Takbo lods HAHAHA"],
  ["MarcoTV", "HAPPY NEW YEAR EBRIWAN!!"],
  ["Renz01", "Daming kwitis sa likod 🔥"],
  ["TitaLina", "New year, same me… but with Claude Pro."],
  ["Joms_PH", "Mas malinis na yung animation!"]
];

function pushComment(author, text) {
  const el = document.createElement("div");
  el.className = "comment-item";
  el.innerHTML = `<span class="comment-author">${author}</span><span>${text}</span>`;
  commentStream.appendChild(el);
  while (commentStream.children.length > 5) commentStream.removeChild(commentStream.firstChild);
}

function spawnReaction(emoji) {
  const el = document.createElement("span");
  el.className = "floating-emoji";
  el.textContent = emoji;
  el.style.left = `${18 + Math.random() * 68}%`;
  reactionLayer.appendChild(el);
  setTimeout(() => el.remove(), 2100);
}

function startLiveFeed() {
  commentStream.innerHTML = "";
  pushComment(seedComments[0][0], seedComments[0][1]);
  let idx = 1;
  clearInterval(commentTimer);
  commentTimer = setInterval(() => {
    if (liveEnded) return;
    const [a, t] = seedComments[idx % seedComments.length];
    pushComment(a, t);
    spawnReaction(["🔥", "😂", "❤️", "🤯"][idx % 4]);
    viewers += Math.floor(Math.random() * 19);
    viewerCount.textContent = `${(viewers / 1000).toFixed(1)}K watching`;
    idx++;
  }, 1500);
}

function toggleVideoPlayback() {
  if (livePhone.classList.contains("hidden") || liveEnded) return;
  if (clipVideo.paused) {
    clipVideo.play().catch(() => {});
    pauseBadge.classList.add("hidden");
    playPauseBtn.textContent = "Pause";
  } else {
    clipVideo.pause();
    pauseBadge.classList.remove("hidden");
    playPauseBtn.textContent = "Play";
  }
}

function startPutukan() {
  if (phase !== "idle") return;
  ensureAudio();
  phase = "lighting";
  phaseTime = 0;
  heroOverlay.classList.add("hidden");
  launchKwitis(W * 0.52, H * 0.22);
  setTimeout(() => launchKwitis(W * 0.28, H * 0.28), 260);
}

function resetScene() {
  phase = "idle";
  phaseTime = 0;
  camX = 0;
  camScale = 1;
  runnerX = 0.27;
  runnerSquash = 1;
  liveEnded = false;
  clearInterval(commentTimer);
  liveBadge.textContent = "LIVE";
  liveBadge.classList.remove("ended");
  liveEndedOverlay.classList.add("hidden");
  heroOverlay.classList.remove("hidden");
  livePhone.classList.remove("open");
  livePhone.classList.add("hidden");
  pauseBadge.classList.add("hidden");
  playPauseBtn.textContent = "Pause";
  clipVideo.pause();
  clipVideo.currentTime = 0;
}

putukanBtn.addEventListener("click", (e) => { e.stopPropagation(); startPutukan(); });
stage.addEventListener("click", (e) => { ensureAudio(); launchKwitis(e.clientX, Math.min(e.clientY, H * 0.52)); });
videoScreen.addEventListener("click", (e) => { e.stopPropagation(); toggleVideoPlayback(); });
playPauseBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleVideoPlayback(); });
replayBtn.addEventListener("click", resetScene);
endedReplayBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  liveEnded = false;
  liveBadge.textContent = "LIVE";
  liveBadge.classList.remove("ended");
  liveEndedOverlay.classList.add("hidden");
  clipVideo.currentTime = 0;
  clipVideo.muted = !isAudioUnlocked;
  clipVideo.play().catch(() => {});
  startLiveFeed();
});
unmuteBtn.addEventListener("click", () => { ensureAudio(); clipVideo.muted = false; clipVideo.play().catch(() => {}); });
document.querySelectorAll(".react-btn").forEach((b) => b.addEventListener("click", () => spawnReaction(b.dataset.emoji)));

function sendComment() {
  const val = commentInput.value.trim();
  if (!val) return;
  pushComment("You", val);
  spawnReaction("🔥");
  commentInput.value = "";
}
sendCommentBtn.addEventListener("click", sendComment);
commentInput.addEventListener("keydown", (e) => { if (e.key === "Enter") sendComment(); });

clipVideo.addEventListener("ended", () => {
  liveEnded = true;
  clearInterval(commentTimer);
  liveBadge.textContent = "ENDED";
  liveBadge.classList.add("ended");
  pauseBadge.classList.add("hidden");
  playPauseBtn.textContent = "Play";
  liveEndedOverlay.classList.remove("hidden");
});

window.addEventListener("keydown", (e) => {
  if (document.activeElement === commentInput) return;
  if (e.code === "Space" || e.key.toLowerCase() === "k") {
    if (!livePhone.classList.contains("hidden") && !liveEnded) { e.preventDefault(); toggleVideoPlayback(); }
    else if (phase === "idle") { e.preventDefault(); startPutukan(); }
  } else if (e.key.toLowerCase() === "m") { clipVideo.muted = !clipVideo.muted; }
  else if (e.key.toLowerCase() === "r") { resetScene(); }
});

function drawEnvironment(groundY, nowSec) {
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, "#05070e");
  sky.addColorStop(0.55, "#0d1326");
  sky.addColorStop(1, "#181d33");
  ctx.fillStyle = sky;
  ctx.fillRect(-W, -H, W * 3, H * 2);

  // Twinkling stars
  for (const s of stars) {
    const a = 0.25 + 0.75 * Math.abs(Math.sin(nowSec * 1.8 + s.phase));
    ctx.fillStyle = `rgba(246,245,240,${a.toFixed(2)})`;
    ctx.beginPath(); ctx.arc(s.x * W, s.y * groundY, s.r, 0, Math.PI * 2); ctx.fill();
  }

  // Rim-lit Philippine skyline silhouettes
  for (const b of farBuildings) {
    const bx = b.x * W;
    const bw = b.w * W;
    const bh = b.h * H;
    ctx.fillStyle = "#0b0f1d";
    ctx.fillRect(bx, groundY - bh, bw, bh);
    ctx.fillStyle = "rgba(34, 211, 238, 0.14)";
    ctx.fillRect(bx, groundY - bh, bw, 2);
  }

  // Overhead electric cables
  ctx.strokeStyle = "rgba(167, 180, 204, 0.16)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 2; i++) {
    const y0 = groundY - H * (0.34 + i * 0.07);
    ctx.beginPath();
    ctx.moveTo(-W * 0.2, y0);
    ctx.quadraticCurveTo(W * 0.5, y0 + 36, W * 1.2, y0 - 8);
    ctx.stroke();
  }

  // Asphalt street & center line
  const road = ctx.createLinearGradient(0, groundY, 0, H + 120);
  road.addColorStop(0, "#121726");
  road.addColorStop(1, "#070910");
  ctx.fillStyle = road;
  ctx.fillRect(-W, groundY, W * 3, H - groundY + 140);

  ctx.strokeStyle = "rgba(255, 209, 102, 0.28)";
  ctx.setLineDash([24, 22]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-W * 0.5, groundY + 34);
  ctx.lineTo(W * 1.6, groundY + 34);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawFountain(x, y, lit, nowSec) {
  ctx.save();
  ctx.translate(x, y);

  // Ground glow
  if (lit) {
    const rad = ctx.createRadialGradient(0, -35, 6, 0, -35, 110);
    rad.addColorStop(0, "rgba(255, 196, 61, 0.35)");
    rad.addColorStop(1, "rgba(255, 59, 47, 0)");
    ctx.fillStyle = rad;
    ctx.beginPath(); ctx.arc(0, -35, 110, 0, Math.PI * 2); ctx.fill();
  }

  // Cone body
  const grad = ctx.createLinearGradient(-22, 0, 22, 0);
  grad.addColorStop(0, "#991b1b");
  grad.addColorStop(0.5, "#ff3b2f");
  grad.addColorStop(1, "#7f1d1d");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-22, 0); ctx.lineTo(-8, -56); ctx.lineTo(8, -56); ctx.lineTo(22, 0);
  ctx.closePath();
  ctx.fill();

  if (lit) {
    const pulse = 9 + Math.sin(nowSec * 45) * 4;
    ctx.fillStyle = "#fef08a";
    ctx.beginPath(); ctx.arc(0, -58, pulse, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawRickCharacter(x, y, { facing = 1, run = 0, lighter = false, phone = false, panic = false, squash = 1 }) {
  ctx.save();
  ctx.translate(x, y);

  // Contact shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.beginPath(); ctx.ellipse(0, 5, 24, 6, 0, 0, Math.PI * 2); ctx.fill();

  const hop = Math.abs(Math.sin(run)) * (panic ? 13 : 2.5);
  ctx.translate(0, -hop);
  ctx.scale(1 / Math.sqrt(squash), squash);

  const lean = panic ? 0.24 * facing : 0;
  ctx.rotate(lean);

  ctx.strokeStyle = "#06080e";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const swing = Math.sin(run) * (panic ? 28 : 4);
  // Legs
  ctx.beginPath();
  ctx.moveTo(0, -34); ctx.lineTo(-swing, 0);
  ctx.moveTo(0, -34); ctx.lineTo(swing, 0);
  ctx.stroke();

  // Torso
  ctx.beginPath(); ctx.moveTo(0, -70); ctx.lineTo(0, -34); ctx.stroke();

  // Arms
  ctx.beginPath();
  if (lighter) {
    ctx.moveTo(0, -58); ctx.lineTo(30 * facing, -44);
    ctx.stroke();
    ctx.fillStyle = "#ff5247";
    ctx.beginPath(); ctx.arc(36 * facing, -46, 7, 0, Math.PI * 2); ctx.fill();
  } else if (phone) {
    ctx.moveTo(0, -58); ctx.lineTo(22 * facing, -72);
    ctx.stroke();
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(20 * facing - 6, -88, 12, 20);
  } else if (panic) {
    ctx.moveTo(0, -58); ctx.lineTo(-24 * facing, -82);
    ctx.moveTo(0, -58); ctx.lineTo(24 * facing, -88);
    ctx.stroke();
  } else {
    ctx.moveTo(0, -58); ctx.lineTo(-15, -38);
    ctx.moveTo(0, -58); ctx.lineTo(15, -38);
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(0, -90, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // Expressive eyes
  ctx.fillStyle = "#06080e";
  const eyeShift = 5 * facing;
  ctx.beginPath();
  ctx.arc(eyeShift - 4.5, -93, panic ? 3.4 : 2.6, 0, Math.PI * 2);
  ctx.arc(eyeShift + 4.5, -93, panic ? 3.4 : 2.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const nowSec = now / 1000;
  if (phase !== "idle") phaseTime += dt;

  // Background kwitis cadence
  kwitisTimer += dt;
  if (kwitisTimer > (phase === "idle" ? 1.85 : 1.15)) {
    kwitisTimer = 0;
    launchKwitis();
  }

  // Phase progression
  if (phase === "lighting" && phaseTime > 0.65) {
    phase = "sprint";
    runnerSquash = 1.18;
  }
  if (phase === "sprint") {
    runnerX -= 0.23 * dt;
    runnerSquash += (1 - runnerSquash) * Math.min(1, dt * 14);
    if (Math.random() < 0.45) spawnSmoke(runnerX * W + 24, H * 0.84 - 6, 1.4, -0.8);
    if (phaseTime > 1.95) phase = "pan";
  }
  if (phase === "pan") {
    const targetX = W * 0.84 - W * 0.56;
    camX += (targetX - camX) * Math.min(1, dt * 4.2);
    camScale += (1.35 - camScale) * Math.min(1, dt * 3.1);
    if (phaseTime > 3.05) {
      phase = "live";
      liveEnded = false;
      liveBadge.textContent = "LIVE";
      liveBadge.classList.remove("ended");
      liveEndedOverlay.classList.add("hidden");
      livePhone.classList.remove("hidden");
      requestAnimationFrame(() => livePhone.classList.add("open"));
      clipVideo.currentTime = 0;
      clipVideo.muted = !isAudioUnlocked;
      clipVideo.play().catch(() => { clipVideo.muted = true; clipVideo.play().catch(() => {}); });
      startLiveFeed();
    }
  }

  const groundY = H * 0.84;
  const shakeX = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
  const shakeY = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
  shake *= Math.pow(0.08, dt);

  ctx.save();
  ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
  ctx.scale(camScale, camScale);
  ctx.translate(-W / 2 - camX, -H / 2);

  drawEnvironment(groundY, nowSec);

  // Smoke puffs
  for (let i = smokes.length - 1; i >= 0; i--) {
    const sm = smokes[i];
    sm.x += sm.vx; sm.y += sm.vy; sm.r += 0.35; sm.life -= 0.022;
    if (sm.life <= 0) { smokes.splice(i, 1); continue; }
    ctx.fillStyle = `rgba(180, 192, 214, ${(sm.life * 0.22).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); ctx.fill();
  }

  // Rockets with glowing trails
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.trail.push({ x: r.x, y: r.y });
    if (r.trail.length > 12) r.trail.shift();
    r.x += r.vx; r.y += r.vy; r.vy += 0.14;

    ctx.strokeStyle = "rgba(255, 236, 153, 0.72)";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    r.trail.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(r.x, r.y, 3.5, 0, Math.PI * 2); ctx.fill();

    if (r.y <= r.peakY || r.vy >= -0.8) {
      detonate(r.x, r.y, r.style, r.colors);
      rockets.splice(i, 1);
    }
  }

  // Burst particles with ribbon trails
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > 5) p.trail.shift();
    p.vx *= p.drag;
    p.vy = p.vy * p.drag + p.gravity;
    p.x += p.vx; p.y += p.vy;
    p.life -= p.decay;
    if (p.life <= 0) { particles.splice(i, 1); continue; }

    ctx.globalAlpha = p.life;
    ctx.strokeStyle = p.color;
    ctx.lineWidth = p.size * 0.75;
    ctx.beginPath();
    p.trail.forEach((pt, idx) => idx ? ctx.lineTo(pt.x, pt.y) : ctx.moveTo(pt.x, pt.y));
    ctx.stroke();
  }
  ctx.restore();

  const lit = phase !== "idle";
  const fountainX = W * 0.37;
  drawFountain(fountainX, groundY, lit, nowSec);

  if (lit) {
    for (let i = 0; i < 6; i++) {
      particles.push({
        x: fountainX, y: groundY - 58,
        vx: (Math.random() - 0.5) * 9,
        vy: -7 - Math.random() * 9,
        gravity: 0.26, drag: 0.99,
        life: 0.95, decay: 0.032,
        color: i % 2 ? "#22d3ee" : "#fde047",
        size: 2.5, trail: []
      });
    }
  }

  if (phase === "idle") {
    drawRickCharacter(runnerX * W, groundY, { facing: 1 });
  } else if (phase === "lighting") {
    drawRickCharacter(fountainX - 44, groundY, { facing: 1, lighter: true });
  } else {
    drawRickCharacter(runnerX * W, groundY, { facing: -1, panic: true, run: phaseTime * 19, squash: runnerSquash });
  }

  drawRickCharacter(W * 0.84, groundY, { facing: -1, phone: true });

  if (flashAlpha > 0.005) {
    ctx.fillStyle = `rgba(255, 244, 214, ${flashAlpha.toFixed(3)})`;
    ctx.fillRect(-W, -H, W * 3, H * 2);
    flashAlpha *= 0.88;
  }

  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
