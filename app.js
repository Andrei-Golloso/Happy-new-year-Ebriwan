const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");

const promptOverlay = document.getElementById("promptOverlay");
const igniteBtn = document.getElementById("igniteBtn");
const phoneZoom = document.getElementById("phoneZoom");
const memeVideo = document.getElementById("memeVideo");
const pacmanCanvas = document.getElementById("pacmanCanvas");
const pCtx = pacmanCanvas.getContext("2d");
const videoFallback = document.getElementById("videoFallback");
const switchPacmanFallback = document.getElementById("switchPacmanFallback");
const unmuteVideoBtn = document.getElementById("unmuteVideoBtn");
const replayBtn = document.getElementById("replayBtn");
const modeBtn = document.getElementById("modeBtn");
const muteBtn = document.getElementById("muteBtn");
const statusText = document.getElementById("statusText");

let W = 0, H = 0;
function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
}
window.addEventListener("resize", resize);
resize();

let muted = false;
let audioCtx = null;
let phoneMode = "video";
let videoMissing = false;

memeVideo.addEventListener("error", () => {
  videoMissing = true;
});

function ensureAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playFuseAndFountainSFX() {
  if (muted) return;
  ensureAudio();
  const now = audioCtx.currentTime;

  const bufferSize = audioCtx.sampleRate * 3.8;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (Math.random() > 0.7 ? 1 : 0.25);
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;

  const filter = audioCtx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1400, now);
  filter.frequency.linearRampToValueAtTime(3200, now + 1.5);

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.01, now);
  gain.gain.linearRampToValueAtTime(0.24, now + 0.5);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 3.8);

  noise.connect(filter).connect(gain).connect(audioCtx.destination);
  noise.start(now);
}

function playPacmanEbriwanVoice() {
  if (muted) return;
  ensureAudio();
  const now = audioCtx.currentTime;

  const notes = [392, 392, 440, 392, 523.25, 493.88, 587.33, 659.25];
  notes.forEach((freq, idx) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = idx % 2 === 0 ? "square" : "triangle";
    const t = now + idx * 0.22;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.04, t + 0.16);
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  });

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance("Happy New Year ebriwan!");
    utter.rate = 1.08;
    utter.pitch = 1.25;
    window.speechSynthesis.speak(utter);
  }
}

let state = "idle";
let stateTime = 0;
let camX = 0;
let camZoom = 1;
let screenShake = 0;
let particles = [];

const world = {
  fountainX: 0,
  runnerX: 0,
  filmerX: 0
};

function resetWorld() {
  state = "idle";
  stateTime = 0;
  camX = 0;
  camZoom = 1;
  screenShake = 0;
  particles = [];

  world.fountainX = W * 0.34;
  world.runnerX = W * 0.24;
  world.filmerX = W * 0.88;

  promptOverlay.classList.remove("hidden");
  phoneZoom.classList.remove("active");
  phoneZoom.classList.add("hidden");
  memeVideo.pause();
  memeVideo.currentTime = 0;
  statusText.textContent = "Status: Ready to light";
}

function startSequence() {
  if (state !== "idle") return;
  ensureAudio();
  state = "lighting";
  stateTime = 0;
  promptOverlay.classList.add("hidden");
  statusText.textContent = "Status: Sinisindihan ang mitsa...";
  playFuseAndFountainSFX();
}

igniteBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  startSequence();
});

canvas.addEventListener("click", () => {
  if (state === "idle") startSequence();
});

replayBtn.addEventListener("click", () => {
  resetWorld();
});

muteBtn.addEventListener("click", () => {
  muted = !muted;
  muteBtn.textContent = muted ? "🔇 Muted" : "🔊 Sound On";
  memeVideo.muted = muted;
});

unmuteVideoBtn.addEventListener("click", () => {
  muted = false;
  muteBtn.textContent = "🔊 Sound On";
  memeVideo.muted = false;
  memeVideo.play().catch(() => {});
});

function applyPhoneMode() {
  modeBtn.textContent = phoneMode === "video" ? "Mode: Video" : "Mode: Pacman";
  if (phoneMode === "pacman" || videoMissing) {
    memeVideo.pause();
    memeVideo.classList.add("hidden");
    videoFallback.classList.add("hidden");
    pacmanCanvas.classList.remove("hidden");
    if (state === "zoomed") playPacmanEbriwanVoice();
  } else {
    pacmanCanvas.classList.add("hidden");
    memeVideo.classList.remove("hidden");
    memeVideo.muted = muted;
    memeVideo.play().catch(() => {
      memeVideo.muted = true;
      memeVideo.play().catch(() => {
        videoFallback.classList.remove("hidden");
      });
    });
  }
}

modeBtn.addEventListener("click", () => {
  phoneMode = phoneMode === "video" ? "pacman" : "video";
  applyPhoneMode();
});

switchPacmanFallback.addEventListener("click", () => {
  phoneMode = "pacman";
  applyPhoneMode();
});

function spawnFountainSparks(x, y, intensity) {
  const colors = ["#ffd166", "#ff5e1a", "#00f5d4", "#ff2a85", "#ffffff"];
  for (let i = 0; i < intensity; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.72;
    const speed = 5 + Math.random() * 11;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      decay: 0.015 + Math.random() * 0.02,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: 2 + Math.random() * 3
    });
  }
}

function drawStickman(x, y, opts = {}) {
  const {
    runPhase = 0,
    facing = 1,
    holdingLighter = false,
    holdingPhone = false,
    panic = false
  } = opts;

  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "#f4f7ff";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";

  const bounce = Math.abs(Math.sin(runPhase)) * (panic ? 8 : 2);
  ctx.translate(0, -bounce);

  ctx.beginPath();
  ctx.arc(0, -78, 15, 0, Math.PI * 2);
  ctx.stroke();

  if (panic) {
    ctx.fillStyle = "#5ce1e6";
    ctx.beginPath();
    ctx.arc(-18 * facing, -86, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(0, -63);
  ctx.lineTo(panic ? 6 * facing : 0, -28);
  ctx.stroke();

  const stride = Math.sin(runPhase) * (panic ? 22 : 4);
  ctx.beginPath();
  ctx.moveTo(panic ? 6 * facing : 0, -28);
  ctx.lineTo(-stride, 0);
  ctx.moveTo(panic ? 6 * facing : 0, -28);
  ctx.lineTo(stride, 0);
  ctx.stroke();

  if (holdingLighter) {
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.lineTo(26 * facing, -40);
    ctx.stroke();
    ctx.fillStyle = "#ff9f1c";
    ctx.beginPath();
    ctx.arc(30 * facing, -42, 5 + Math.random() * 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (holdingPhone) {
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.lineTo(24 * facing, -62);
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2;
    ctx.fillRect(22 * facing - 6, -78, 12, 22);
    ctx.strokeRect(22 * facing - 6, -78, 12, 22);
  } else if (panic) {
    const wave = Math.sin(runPhase * 1.5) * 14;
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.lineTo(-20 * facing, -72 + wave);
    ctx.moveTo(0, -54);
    ctx.lineTo(20 * facing, -74 - wave);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -54);
    ctx.lineTo(-14, -34);
    ctx.moveTo(0, -54);
    ctx.lineTo(14, -34);
    ctx.stroke();
  }

  ctx.restore();
}

function drawFountain(x, y, lit) {
  ctx.save();
  ctx.translate(x, y);

  const grad = ctx.createLinearGradient(-22, -55, 22, 0);
  grad.addColorStop(0, "#ff2a85");
  grad.addColorStop(0.5, "#ffd166");
  grad.addColorStop(1, "#ff5e1a");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-22, 0);
  ctx.lineTo(-8, -56);
  ctx.lineTo(8, -56);
  ctx.lineTo(22, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#111";
  ctx.fillRect(-15, -30, 30, 12);
  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 7px monospace";
  ctx.textAlign = "center";
  ctx.fillText("EBRIWAN", 0, -22);

  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -56);
  ctx.quadraticCurveTo(8, -68, 16, -64);
  ctx.stroke();

  if (lit) {
    ctx.fillStyle = "#fff3b0";
    ctx.beginPath();
    ctx.arc(0, -58, 7 + Math.random() * 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderPacmanOverlay(t) {
  const pw = (pacmanCanvas.width = 320);
  const ph = (pacmanCanvas.height = 480);

  pCtx.fillStyle = "#090d1a";
  pCtx.fillRect(0, 0, pw, ph);

  pCtx.strokeStyle = "rgba(56, 189, 248, 0.25)";
  pCtx.lineWidth = 2;
  for (let y = ph * 0.68; y < ph; y += 22) {
    pCtx.beginPath();
    pCtx.moveTo(0, y);
    pCtx.lineTo(pw, y);
    pCtx.stroke();
  }

  const cx = pw * 0.5;
  const cy = ph * 0.66;
  const bob = Math.sin(t * 9) * 5;

  pCtx.strokeStyle = "#ffffff";
  pCtx.lineWidth = 5;
  pCtx.lineCap = "round";
  pCtx.beginPath();
  pCtx.moveTo(cx, cy - 60 + bob);
  pCtx.lineTo(cx, cy - 10 + bob);
  pCtx.moveTo(cx, cy - 10 + bob);
  pCtx.lineTo(cx - 18, cy + 38);
  pCtx.moveTo(cx, cy - 10 + bob);
  pCtx.lineTo(cx + 18, cy + 38);
  pCtx.moveTo(cx, cy - 46 + bob);
  pCtx.lineTo(cx - 34, cy - 72 - bob);
  pCtx.moveTo(cx, cy - 46 + bob);
  pCtx.lineTo(cx + 34, cy - 72 - bob);
  pCtx.stroke();

  const mouth = 0.12 + Math.abs(Math.sin(t * 14)) * 0.48;
  pCtx.fillStyle = "#ffd60a";
  pCtx.beginPath();
  pCtx.moveTo(cx, cy - 88 + bob);
  pCtx.arc(cx, cy - 88 + bob, 32, mouth, Math.PI * 2 - mouth);
  pCtx.closePath();
  pCtx.fill();

  pCtx.fillStyle = "#090d1a";
  pCtx.beginPath();
  pCtx.arc(cx + 4, cy - 102 + bob, 4.5, 0, Math.PI * 2);
  pCtx.fill();

  pCtx.fillStyle = "#ffffff";
  pCtx.beginPath();
  pCtx.roundRect(24, 42, pw - 48, 76, 16);
  pCtx.fill();

  pCtx.fillStyle = "#0f172a";
  pCtx.font = "900 20px system-ui, sans-serif";
  pCtx.textAlign = "center";
  pCtx.fillText("HAPPY NEW YEAR", pw / 2, 74);
  pCtx.fillStyle = "#ff5e1a";
  pCtx.fillText("EBRIWAN!! 🎉", pw / 2, 102);
}

let lastTime = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  if (state !== "idle") {
    stateTime += dt;
  }

  if (state === "lighting" && stateTime > 0.65) {
    state = "running";
    statusText.textContent = "Status: TAKBO!! Baka tamaan ng sparks!";
  }

  if (state === "running") {
    world.runnerX -= 270 * dt;
    screenShake = 3.5;
    if (stateTime > 2.2) {
      state = "panning";
      statusText.textContent = "Status: Shifting camera kay tropa...";
    }
  }

  if (state === "panning") {
    const targetCamX = world.filmerX - W * 0.52;
    camX += (targetCamX - camX) * Math.min(1, dt * 4.2);
    camZoom += (1.35 - camZoom) * Math.min(1, dt * 3);
    screenShake = 1.5;

    if (stateTime > 3.5) {
      state = "zoomed";
      statusText.textContent = "Status: HAPPY NEW YEAR EBRIWAN! 🎆";
      phoneZoom.classList.remove("hidden");
      requestAnimationFrame(() => phoneZoom.classList.add("active"));
      applyPhoneMode();
    }
  }

  ctx.fillStyle = "#07090f";
  ctx.fillRect(0, 0, W, H);

  const groundY = H * 0.78;
  const shakeX = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 2 : 0;
  const shakeY = screenShake > 0 ? (Math.random() - 0.5) * screenShake * 2 : 0;
  screenShake = Math.max(0, screenShake - dt * 2);

  ctx.save();
  ctx.translate(W / 2 + shakeX, H / 2 + shakeY);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-W / 2 - camX, -H / 2);

  ctx.fillStyle = "#0e1424";
  ctx.fillRect(W * 0.05, groundY - 140, 170, 140);
  ctx.fillRect(W * 0.68, groundY - 170, 210, 170);
  ctx.fillStyle = "rgba(255, 209, 102, 0.25)";
  ctx.fillRect(W * 0.09, groundY - 110, 32, 36);
  ctx.fillRect(W * 0.74, groundY - 130, 38, 42);

  ctx.fillStyle = "#121829";
  ctx.fillRect(-W, groundY, W * 3, H - groundY);
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.beginPath();
  ctx.moveTo(-W, groundY);
  ctx.lineTo(W * 3, groundY);
  ctx.stroke();

  const fountainLit = state !== "idle";
  drawFountain(world.fountainX, groundY, fountainLit);
  if (fountainLit) {
    spawnFountainSparks(world.fountainX, groundY - 58, state === "running" ? 9 : 4);
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.22;
    p.life -= p.decay;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (state === "idle") {
    drawStickman(world.runnerX, groundY, { facing: 1 });
  } else if (state === "lighting") {
    drawStickman(world.fountainX - 38, groundY, { facing: 1, holdingLighter: true });
  } else {
    drawStickman(world.runnerX, groundY, {
      facing: -1,
      panic: true,
      runPhase: stateTime * 18
    });
  }

  drawStickman(world.filmerX, groundY, {
    facing: -1,
    holdingPhone: true
  });

  ctx.restore();

  if (state === "zoomed" && (phoneMode === "pacman" || videoMissing)) {
    renderPacmanOverlay(now / 1000);
  }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
