const stage = document.getElementById("stage");
const ctx = stage.getContext("2d");

const startOverlay = document.getElementById("startOverlay");
const lightBtn = document.getElementById("lightBtn");
const livePhone = document.getElementById("livePhone");
const clipVideo = document.getElementById("clipVideo");
const pacmanCanvas = document.getElementById("pacmanFallback");
const pCtx = pacmanCanvas.getContext("2d");
const reactionLayer = document.getElementById("reactionLayer");
const commentStream = document.getElementById("commentStream");
const commentInput = document.getElementById("commentInput");
const sendCommentBtn = document.getElementById("sendCommentBtn");
const modeBtn = document.getElementById("modeBtn");
const muteBtn = document.getElementById("muteBtn");
const unmuteBtn = document.getElementById("unmuteBtn");
const replayBtn = document.getElementById("replayBtn");
const viewerCount = document.getElementById("viewerCount");

let W = 0, H = 0;
function resize() {
  W = stage.width = window.innerWidth;
  H = stage.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

let muted = false;
let mode = "video";
let videoError = false;
let audioCtx = null;
let commentTimer = null;
let viewers = 1420;

clipVideo.addEventListener("error", () => { videoError = true; });

function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
}

function playFountainSound() {
  if (muted) return;
  ensureAudio();
  const now = audioCtx.currentTime;
  const len = audioCtx.sampleRate * 3.2;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (Math.random() > 0.65 ? 1 : 0.2);

  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1600, now);
  filter.frequency.exponentialRampToValueAtTime(3600, now + 1.8);

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.02, now);
  gain.gain.linearRampToValueAtTime(0.22, now + 0.4);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 3.2);

  src.connect(filter).connect(gain).connect(audioCtx.destination);
  src.start(now);
}

function playPacmanChime() {
  if (muted) return;
  ensureAudio();
  const now = audioCtx.currentTime;
  [440, 554.37, 659.25, 880].forEach((f, i) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(f, now + i * 0.14);
    g.gain.setValueAtTime(0.08, now + i * 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.16);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(now + i * 0.14);
    osc.stop(now + i * 0.14 + 0.18);
  });
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance("Happy New Year ebriwan!"));
  }
}

const seedComments = [
  ["KuyaJun", "Ayan na sinindihan na!"],
  ["Bea_dev", "Takbo lods HAHAHA"],
  ["MarcoTV", "HAPPY NEW YEAR EBRIWAN!!"],
  ["Renz01", "Grabe yung camera pan 🔥"],
  ["TitaLina", "Wag lalapit sa fountain!"],
  ["Joms_PH", "Solid entry pang-Claude Pro"]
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
  el.style.left = `${20 + Math.random() * 68}%`;
  reactionLayer.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function startLiveFeed() {
  commentStream.innerHTML = "";
  let idx = 0;
  pushComment(seedComments[0][0], seedComments[0][1]);
  idx = 1;
  clearInterval(commentTimer);
  commentTimer = setInterval(() => {
    const [a, t] = seedComments[idx % seedComments.length];
    pushComment(a, t);
    spawnReaction(["🔥", "😂", "❤️", "🤯"][idx % 4]);
    viewers += Math.floor(Math.random() * 19);
    viewerCount.textContent = `${(viewers / 1000).toFixed(1)}K watching`;
    idx++;
  }, 1500);
}

// Scene states: idle -> lighting -> sprint -> pan -> live
let phase = "idle";
let phaseTime = 0;
let camX = 0;
let camScale = 1;
let sparks = [];
let runnerX = W * 0.28;
const fountainX = () => W * 0.36;
const filmerX = () => W * 0.84;

function resetScene() {
  phase = "idle";
  phaseTime = 0;
  camX = 0;
  camScale = 1;
  sparks = [];
  runnerX = W * 0.28;
  clearInterval(commentTimer);
  startOverlay.classList.remove("hidden");
  livePhone.classList.remove("open");
  livePhone.classList.add("hidden");
  clipVideo.pause();
  clipVideo.currentTime = 0;
}

function ignite() {
  if (phase !== "idle") return;
  ensureAudio();
  phase = "lighting";
  phaseTime = 0;
  startOverlay.classList.add("hidden");
  playFountainSound();
}

lightBtn.addEventListener("click", (e) => { e.stopPropagation(); ignite(); });
stage.addEventListener("click", () => { if (phase === "idle") ignite(); });
replayBtn.addEventListener("click", resetScene);

muteBtn.addEventListener("click", () => {
  muted = !muted;
  muteBtn.textContent = muted ? "Muted" : "Sound On";
  clipVideo.muted = muted;
});
unmuteBtn.addEventListener("click", () => {
  muted = false;
  muteBtn.textContent = "Sound On";
  clipVideo.muted = false;
  clipVideo.play().catch(() => {});
});

function syncPhoneMedia() {
  modeBtn.textContent = mode === "video" ? "Video" : "Pacman";
  if (mode === "pacman" || videoError) {
    clipVideo.pause();
    clipVideo.classList.add("hidden");
    pacmanCanvas.classList.remove("hidden");
    playPacmanChime();
  } else {
    pacmanCanvas.classList.add("hidden");
    clipVideo.classList.remove("hidden");
    clipVideo.muted = muted;
    clipVideo.play().catch(() => {
      clipVideo.muted = true;
      clipVideo.play().catch(() => {});
    });
  }
}

modeBtn.addEventListener("click", () => {
  mode = mode === "video" ? "pacman" : "video";
  if (phase === "live") syncPhoneMedia();
});

document.querySelectorAll(".react-btn").forEach((b) => {
  b.addEventListener("click", () => spawnReaction(b.dataset.emoji));
});

function sendUserComment() {
  const val = commentInput.value.trim();
  if (!val) return;
  pushComment("You", val);
  spawnReaction("🔥");
  commentInput.value = "";
}
sendCommentBtn.addEventListener("click", sendUserComment);
commentInput.addEventListener("keydown", (e) => { if (e.key === "Enter") sendUserComment(); });

function drawDiorama(groundY) {
  // 3D-shaded depth backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, "#070911");
  sky.addColorStop(1, "#181d30");
  ctx.fillStyle = sky;
  ctx.fillRect(-W, -H, W * 4, H * 2);

  // Miniature neighborhood blocks with contact shadows
  const blocks = [
    { x: W * 0.08, w: 150, h: 150, lit: true },
    { x: W * 0.55, w: 180, h: 190, lit: false },
    { x: W * 0.82, w: 160, h: 130, lit: true }
  ];
  for (const b of blocks) {
    ctx.fillStyle = "#101524";
    ctx.fillRect(b.x, groundY - b.h, b.w, b.h);
    ctx.fillStyle = "#1b2338";
    ctx.fillRect(b.x + b.w - 18, groundY - b.h, 18, b.h);
    if (b.lit) {
      ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
      ctx.fillRect(b.x + 24, groundY - b.h + 28, 34, 34);
    }
  }

  // Street floor
  ctx.fillStyle = "#141926";
  ctx.fillRect(-W, groundY, W * 4, H - groundY + 100);
}

function drawStickman(x, y, { facing = 1, run = 0, lighter = false, phone = false, panic = false }) {
  ctx.save();
  ctx.translate(x, y);

  // Ground shadow (2D-in-3D anchor)
  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.ellipse(0, 4, 24, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  const bob = Math.abs(Math.sin(run)) * (panic ? 9 : 2);
  ctx.translate(0, -bob);
  ctx.strokeStyle = "#f4f6fb";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";

  // Ink-line head
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, -76, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Torso
  ctx.beginPath();
  ctx.moveTo(0, -61);
  ctx.lineTo(panic ? 7 * facing : 0, -26);
  ctx.stroke();

  // Legs
  const s = Math.sin(run) * (panic ? 24 : 4);
  ctx.beginPath();
  ctx.moveTo(panic ? 7 * facing : 0, -26);
  ctx.lineTo(-s, 0);
  ctx.moveTo(panic ? 7 * facing : 0, -26);
  ctx.lineTo(s, 0);
  ctx.stroke();

  // Arms
  ctx.beginPath();
  if (lighter) {
    ctx.moveTo(0, -52);
    ctx.lineTo(28 * facing, -38);
    ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(32 * facing, -40, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (phone) {
    ctx.moveTo(0, -52);
    ctx.lineTo(22 * facing, -62);
    ctx.stroke();
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(20 * facing - 5, -76, 11, 18);
  } else if (panic) {
    ctx.moveTo(0, -52);
    ctx.lineTo(-22 * facing, -72);
    ctx.moveTo(0, -52);
    ctx.lineTo(20 * facing, -76);
    ctx.stroke();
  } else {
    ctx.moveTo(0, -52);
    ctx.lineTo(-14, -34);
    ctx.moveTo(0, -52);
    ctx.lineTo(14, -34);
    ctx.stroke();
  }

  ctx.restore();
}

function drawFountain(x, y, lit) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#d97706";
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(-8, -54);
  ctx.lineTo(8, -54);
  ctx.lineTo(22, 0);
  ctx.closePath();
  ctx.fill();

  if (lit) {
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(0, -56, 8 + Math.random() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawPacmanFallback(t) {
  const pw = (pacmanCanvas.width = 360);
  const ph = (pacmanCanvas.height = 600);
  pCtx.fillStyle = "#090d16";
  pCtx.fillRect(0, 0, pw, ph);

  const mouth = 0.14 + Math.abs(Math.sin(t * 12)) * 0.45;
  pCtx.fillStyle = "#facc15";
  pCtx.beginPath();
  pCtx.moveTo(pw / 2, ph * 0.46);
  pCtx.arc(pw / 2, ph * 0.46, 78, mouth, Math.PI * 2 - mouth);
  pCtx.closePath();
  pCtx.fill();

  pCtx.fillStyle = "#f4f6fb";
  pCtx.font = "800 24px system-ui, sans-serif";
  pCtx.textAlign = "center";
  pCtx.fillText("HAPPY NEW YEAR EBRIWAN", pw / 2, ph * 0.75);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (phase !== "idle") phaseTime += dt;

  if (phase === "lighting" && phaseTime > 0.6) phase = "sprint";
  if (phase === "sprint") {
    runnerX -= 280 * dt;
    if (phaseTime > 2.0) phase = "pan";
  }
  if (phase === "pan") {
    const targetX = filmerX() - W * 0.55;
    camX += (targetX - camX) * Math.min(1, dt * 4.5);
    camScale += (1.32 - camScale) * Math.min(1, dt * 3.2);
    if (phaseTime > 3.2) {
      phase = "live";
      livePhone.classList.remove("hidden");
      requestAnimationFrame(() => livePhone.classList.add("open"));
      syncPhoneMedia();
      startLiveFeed();
    }
  }

  const groundY = H * 0.78;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(camScale, camScale);
  ctx.translate(-W / 2 - camX, -H / 2);

  drawDiorama(groundY);
  const lit = phase !== "idle";
  drawFountain(fountainX(), groundY, lit);

  if (lit) {
    for (let i = 0; i < 6; i++) {
      sparks.push({
        x: fountainX(),
        y: groundY - 56,
        vx: (Math.random() - 0.5) * 9,
        vy: -6 - Math.random() * 9,
        life: 1
      });
    }
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.x += s.vx; s.y += s.vy; s.vy += 0.25; s.life -= 0.025;
    if (s.life <= 0) { sparks.splice(i, 1); continue; }
    ctx.globalAlpha = s.life;
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(s.x, s.y, 3.5, 3.5);
  }
  ctx.globalAlpha = 1;

  if (phase === "idle") {
    drawStickman(runnerX, groundY, { facing: 1 });
  } else if (phase === "lighting") {
    drawStickman(fountainX() - 36, groundY, { facing: 1, lighter: true });
  } else {
    drawStickman(runnerX, groundY, { facing: -1, panic: true, run: phaseTime * 18 });
  }

  drawStickman(filmerX(), groundY, { facing: -1, phone: true });
  ctx.restore();

  if (phase === "live" && (mode === "pacman" || videoError)) {
    drawPacmanFallback(now / 1000);
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
