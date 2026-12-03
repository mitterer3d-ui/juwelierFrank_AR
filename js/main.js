// Ring-Anprobe AR – Phase 1 (Prototyp)
// Ablauf pro Bild: Kamerabild -> MediaPipe-Handpunkte -> Glättung -> Ringlage berechnen -> 3D-Ring zeichnen
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { CATALOG } from './catalog.js';
import { RingScene, METALS } from './ringScene.js';
import { LandmarkSmoother } from './oneEuro.js';
import { computeRingPose, FINGERS } from './pose.js';
import { MockHand, mockLandmarks } from './mockHand.js';
import { createHandTracker } from './handTracker.js';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const $ = (id) => document.getElementById(id);

const stage = $('stage');
const video = $('cam');
const dbgCanvas = $('debugLayer'); // nicht 'dbg' nennen: kollidiert mit MediaPipe (globale Variable)
const dbg = dbgCanvas.getContext('2d');

const state = {
  ring: CATALOG[0],
  metal: CATALOG[0].defaultMetal ?? 'gelbgold',
  finger: 'ring',
  fit: 1,
  facing: 'environment',
  mirrored: false,
  mock: false,
  running: false,
};

const ringScene = new RingScene($('gl'));
const smoother = new LandmarkSmoother(CONFIG.smoothing);
let tracker = null;          // { landmarker, delegate }
let detectErrors = 0;
let everDetected = false;
let trackerStartedAt = 0;
let switchingDelegate = false;
let fps = 0, fpsFrames = 0, fpsSince = 0;
let stream = null;
let mockHand = null;
let lostFrames = 0;
let lastVideoTime = -1;
let frameCount = 0;
let lastPoints = null;
let lastHand = '';
let W = 0, H = 0;

init();

// ---------------------------------------------------------------- Start

async function init() {
  $('brandName').textContent = CONFIG.brandName;
  $('startBrand').textContent = CONFIG.brandName;
  document.title = `${CONFIG.brandName} – Ring-Anprobe`;

  buildUI();
  resize();
  window.addEventListener('resize', resize);

  $('btnStart').addEventListener('click', () => start(false));
  $('btnDemo').addEventListener('click', () => start(true));
  $('btnFlip').addEventListener('click', flipCamera);
  $('btnShot').addEventListener('click', takePhoto);
  $('btnClosePhoto').addEventListener('click', () => $('photo').classList.add('hidden'));
  $('btnHome').addEventListener('click', goHome);
  $('sheetToggle').addEventListener('click', () => setSheetOpen($('sheet').classList.contains('collapsed')));

  ringScene.setMetal(state.metal);
  requestAnimationFrame(loop);

  try {
    await selectRing(state.ring);
    const thumbs = await ringScene.renderThumbnails(CATALOG);
    for (const [id, url] of Object.entries(thumbs)) {
      const img = document.querySelector(`[data-ring="${id}"] img`);
      if (img) img.src = url;
    }
  } catch (err) {
    console.error(err);
    setStatus('Ringmodell konnte nicht geladen werden.', true);
  }

  if (params.has('mock')) start(true);
}

async function start(mock) {
  $('btnStart').disabled = true;
  setStatus(mock ? 'Demo wird geladen …' : 'Kamera und Handerkennung werden gestartet …');
  try {
    if (mock) {
      state.mock = true;
      stage.classList.add('mock');
      mockHand ??= new MockHand(ringScene.scene);
      mockHand.group.visible = true;
      ringScene.occluder.visible = false; // die Demo-Hand verdeckt den Ring selbst
    } else {
      if (!window.isSecureContext) {
        throw new Error('Die Kamera funktioniert nur über HTTPS (z. B. GitHub Pages) oder auf localhost.');
      }
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Dieser Browser unterstützt keinen Kamerazugriff.');
      const [t] = await Promise.all([
        tracker ? Promise.resolve(tracker) : createHandTracker(params.has('cpu') ? 'CPU' : 'GPU'),
        startCamera(state.facing),
      ]);
      tracker = t;
      trackerStartedAt = performance.now();
      $('btnFlip').classList.remove('hidden');
      showHint(true);
    }
    state.running = true;
    $('btnHome').classList.remove('hidden');
    $('start').classList.add('hidden');
  } catch (err) {
    console.error(err);
    $('btnStart').disabled = false;
    setStatus(explainError(err), true);
  }
}

function explainError(err) {
  if (err?.name === 'NotAllowedError') return 'Kamerazugriff wurde abgelehnt. Bitte in den Browser-Einstellungen erlauben.';
  if (err?.name === 'NotFoundError') return 'Keine Kamera gefunden.';
  if (err?.name === 'NotReadableError') return 'Die Kamera wird gerade von einer anderen App verwendet.';
  return err?.message || 'Unbekannter Fehler beim Start.';
}

function setStatus(text, isError = false) {
  const el = $('startStatus');
  el.textContent = text;
  el.classList.toggle('error', isError);
}

// ---------------------------------------------------------------- Kamera

async function startCamera(facing) {
  stopCamera();
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    // Seitenverhältnis wie der Bildschirm anfordern (Hochformat am Handy), sonst zeigt
    // object-fit: cover nur einen schmalen, stark gezoomten Streifen des Kamerabilds
    video: window.innerHeight > window.innerWidth
      ? { facingMode: { ideal: facing }, width: { ideal: 720 }, height: { ideal: 1280 }, aspectRatio: { ideal: 9 / 16 } }
      : { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 } },
  });
  video.srcObject = stream;
  await video.play();
  state.facing = facing;

  // Frontkamera (und Webcams am PC) spiegeln, damit es sich wie ein Spiegel anfühlt
  const reported = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  state.mirrored = reported ? reported === 'user' : (facing === 'user' || !isMobile);
  stage.classList.toggle('mirrored', state.mirrored);

  smoother.reset();
  lastVideoTime = -1;
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

async function flipCamera() {
  try {
    await startCamera(state.facing === 'environment' ? 'user' : 'environment');
  } catch (err) {
    console.error(err);
  }
}

// ---------------------------------------------------------------- Hauptschleife

function loop(now) {
  requestAnimationFrame(loop);

  if (state.running && state.mock) {
    // Demo-Hand in den Bereich über dem Bedienfeld setzen (auf dem Handy liegt es unten quer)
    const sheet = $('sheet').getBoundingClientRect();
    const visibleH = sheet.width > W * 0.9 ? sheet.top + 30 : H;
    const { points, pxPerCm } = mockLandmarks(now / 1000, W, visibleH);
    mockHand.update(points, pxPerCm);
    handleHand(points, true, 1);
  } else if (state.running && tracker && !switchingDelegate && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    const result = detect(now);
    countFps(now);
    if (result?.landmarks?.length) {
      everDetected = true;
      const points = smoother.filter(toScreen(result.landmarks[0]), now);
      const cat = result.handedness?.[0]?.[0];
      let isRight = cat ? cat.categoryName === 'Right' : null;
      if (isRight !== null && CONFIG.handednessInverted) isRight = !isRight;
      handleHand(points, isRight, cat?.score ?? 0);
    } else {
      handleLost();
    }
    if (++frameCount % 15 === 0) updateExposure();
  }

  if (state.running && !state.mock) updateStatusLine();
  if (DEBUG) drawDebug();
  ringScene.render();
}

// Erkennung mit Fehlerbehandlung: Fehler oder eine stumme GPU (keine Hand nach 8 s) -> auf CPU umschalten
let lastTimestamp = 0;
function detect(now) {
  const ts = Math.max(now, lastTimestamp + 1); // Zeitstempel müssen streng steigen
  lastTimestamp = ts;
  try {
    const result = tracker.landmarker.detectForVideo(video, ts);
    detectErrors = 0;
    if (tracker.delegate === 'GPU' && !everDetected && performance.now() - trackerStartedAt > 8000) {
      switchDelegate('CPU', 'Keine Hand gefunden – Handerkennung auf CPU umgestellt.');
    }
    return result;
  } catch (err) {
    console.error('Handerkennung fehlgeschlagen:', err);
    if (++detectErrors >= 3) {
      if (tracker.delegate === 'GPU') switchDelegate('CPU', 'GPU-Fehler – Handerkennung auf CPU umgestellt.');
      else showToast(`Fehler bei der Handerkennung: ${err?.message ?? err}`, 8000);
    }
    return null;
  }
}

async function switchDelegate(delegate, message) {
  if (switchingDelegate) return;
  switchingDelegate = true;
  showToast(message);
  try {
    const old = tracker;
    tracker = await createHandTracker(delegate);
    old?.landmarker?.close?.();
    trackerStartedAt = performance.now();
    everDetected = false;
    detectErrors = 0;
  } catch (err) {
    console.error(err);
    showToast(`Handerkennung konnte nicht gestartet werden: ${err?.message ?? err}`, 8000);
  } finally {
    switchingDelegate = false;
  }
}

function countFps(now) {
  fpsFrames++;
  if (now - fpsSince >= 1000) { fps = Math.round((fpsFrames * 1000) / (now - fpsSince)); fpsFrames = 0; fpsSince = now; }
}

// Kleine Statuszeile im Hinweis – hilft bei der Fehlersuche am Gerät
let statusUpdatedAt = 0;
function updateStatusLine() {
  const now = performance.now();
  if (now - statusUpdatedAt < 500) return;
  statusUpdatedAt = now;
  const parts = [tracker ? `Erkennung: ${tracker.delegate}` : 'Erkennung lädt …'];
  if (fps) parts.push(`${fps} fps`);
  if (video.videoWidth) parts.push(`Kamera ${video.videoWidth}×${video.videoHeight}`);
  $('hintSub').textContent = parts.join(' · ');
}

let toastTimer = 0;
function showToast(text, ms = 4000) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
}

// MediaPipe liefert normierte Koordinaten (0..1) im Kamerabild -> Pixel auf dem Bildschirm
// (das Video wird mit object-fit: cover dargestellt, also gleich skalieren und zuschneiden)
function toScreen(landmarks) {
  const vw = video.videoWidth, vh = video.videoHeight;
  const s = Math.max(W / vw, H / vh);
  const ox = (W - vw * s) / 2, oy = (H - vh * s) / 2;
  return landmarks.map((p) => new THREE.Vector3(
    p.x * vw * s + ox,
    -(p.y * vh * s + oy),
    -p.z * vw * s, // MediaPipe: kleiner z = näher an der Kamera
  ));
}

function handleHand(points, isRight, score) {
  lastPoints = points;
  lastHand = isRight == null ? '?' : (isRight ? 'rechts' : 'links') + ` (${score.toFixed(2)})`;
  lostFrames = 0;
  showHint(false);
  if (!ringScene.current) return;
  const pose = computeRingPose(points, {
    isRight: score >= CONFIG.handednessMinScore ? isRight : null,
    finger: state.finger,
    fit: state.fit,
    innerRadiusMM: ringScene.current.innerRadius,
    along: CONFIG.ringPosition,
    width: CONFIG.fingerWidth,
  });
  ringScene.setPose(pose);
}

function handleLost() {
  if (++lostFrames < CONFIG.lostFramesToHide) return;
  ringScene.setPose(null);
  smoother.reset();
  lastPoints = null;
  showHint(true);
}

function showHint(visible) {
  $('hint').classList.toggle('hidden', !visible || state.mock);
}

// Helligkeit des Kamerabilds grob messen und die Belichtung des Rings anpassen
const lumCanvas = document.createElement('canvas');
lumCanvas.width = lumCanvas.height = 16;
const lumCtx = lumCanvas.getContext('2d', { willReadFrequently: true });
function updateExposure() {
  try {
    lumCtx.drawImage(video, 0, 0, 16, 16);
    const d = lumCtx.getImageData(0, 0, 16, 16).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    const lum = sum / (d.length / 4) / 255;
    ringScene.setExposure(THREE.MathUtils.clamp(0.7 + lum * 0.7, 0.75, 1.35));
  } catch { /* Video noch nicht bereit */ }
}

// ---------------------------------------------------------------- Oberfläche

function goHome() {
  state.running = false;
  stopCamera();
  video.srcObject = null;
  ringScene.setPose(null);
  if (mockHand) mockHand.group.visible = false;
  ringScene.occluder.visible = true;
  state.mock = false;
  stage.classList.remove('mock', 'mirrored');
  smoother.reset();
  lastPoints = null;
  lostFrames = 0;
  showHint(false);
  $('btnFlip').classList.add('hidden');
  $('btnHome').classList.add('hidden');
  $('photo').classList.add('hidden');
  $('btnStart').disabled = false;
  setStatus('');
  $('start').classList.remove('hidden');
}

function setSheetOpen(open) {
  $('sheet').classList.toggle('collapsed', !open);
  $('sheetToggle').setAttribute('aria-expanded', String(open));
  $('sheetActionText').textContent = open ? 'Ausblenden' : 'Auswahl';
}

function updateSheetTitle() {
  $('sheetTitle').textContent = state.ring.name;
}

function buildUI() {
  const list = $('ringList');
  for (const item of CATALOG) {
    const card = document.createElement('button');
    card.className = 'ring-card';
    card.dataset.ring = item.id;
    card.innerHTML = `<img class="ring-thumb" alt="">
      <div class="ring-name"></div><div class="ring-meta"></div>${item.price ? '<div class="ring-price"></div>' : ''}`;
    card.querySelector('.ring-name').textContent = item.name;
    card.querySelector('.ring-meta').textContent = item.meta ?? '';
    if (item.price) card.querySelector('.ring-price').textContent = item.price;
    card.addEventListener('click', () => selectRing(item).catch(console.error));
    list.appendChild(card);
  }

  const metals = $('metalChips');
  for (const [key, m] of Object.entries(METALS)) {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.dataset.metal = key;
    chip.innerHTML = `<span class="swatch" style="background:#${m.color.toString(16).padStart(6, '0')}"></span>${m.label}`;
    chip.addEventListener('click', () => selectMetal(key));
    metals.appendChild(chip);
  }

  const fingers = $('fingerChips');
  for (const [key, f] of Object.entries(FINGERS)) {
    const chip = document.createElement('button');
    chip.className = 'chip';
    chip.dataset.finger = key;
    chip.textContent = f.label;
    chip.addEventListener('click', () => selectFinger(key));
    fingers.appendChild(chip);
  }

  $('fit').addEventListener('input', (e) => { state.fit = parseFloat(e.target.value); });
  markActive();
}

async function selectRing(item) {
  state.ring = item;
  markActive();
  await ringScene.setRing(item);
}

function selectMetal(key) {
  state.metal = key;
  ringScene.setMetal(key);
  markActive();
}

function selectFinger(key) {
  state.finger = key;
  markActive();
}

function markActive() {
  updateSheetTitle();
  document.querySelectorAll('[data-ring]').forEach((el) => el.classList.toggle('active', el.dataset.ring === state.ring.id));
  document.querySelectorAll('[data-metal]').forEach((el) => el.classList.toggle('active', el.dataset.metal === state.metal));
  document.querySelectorAll('[data-finger]').forEach((el) => el.classList.toggle('active', el.dataset.finger === state.finger));
}

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  ringScene.resize(W, H);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  dbgCanvas.width = W * dpr;
  dbgCanvas.height = H * dpr;
  dbg.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// ---------------------------------------------------------------- Foto

async function takePhoto() {
  if (!state.running) return;
  ringScene.render(); // im selben Schritt zeichnen, damit das WebGL-Bild lesbar ist
  const glCanvas = ringScene.renderer.domElement;
  const out = document.createElement('canvas');
  out.width = glCanvas.width;
  out.height = glCanvas.height;
  const ctx = out.getContext('2d');

  ctx.save();
  if (state.mirrored) { ctx.translate(out.width, 0); ctx.scale(-1, 1); }
  if (state.mock) {
    const g = ctx.createRadialGradient(out.width / 2, out.height * 0.35, 0, out.width / 2, out.height * 0.35, out.height);
    g.addColorStop(0, '#4a4038'); g.addColorStop(0.55, '#221d1a'); g.addColorStop(1, '#121010');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, out.width, out.height);
  } else {
    // gleicher Bildausschnitt wie auf dem Bildschirm (object-fit: cover)
    const vw = video.videoWidth, vh = video.videoHeight;
    const s = Math.max(W / vw, H / vh);
    const sw = W / s, sh = H / s;
    ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, out.width, out.height);
  }
  ctx.drawImage(glCanvas, 0, 0, out.width, out.height);
  ctx.restore();

  // Schriftzug unten
  const scale = out.width / W;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, out.height - 54 * scale, out.width, 54 * scale);
  ctx.fillStyle = '#f4f1ea';
  ctx.font = `${20 * scale}px Georgia, serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(CONFIG.brandName, 16 * scale, out.height - 27 * scale);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#c9a45c';
  ctx.font = `${14 * scale}px -apple-system, Segoe UI, Roboto, sans-serif`;
  ctx.fillText(`${state.ring.name} · ${METALS[state.metal].label}`, out.width - 16 * scale, out.height - 27 * scale);

  const blob = await new Promise((res) => out.toBlob(res, 'image/jpeg', 0.92));
  const url = URL.createObjectURL(blob);
  $('photoImg').src = url;
  $('btnDownload').href = url;
  const file = new File([blob], 'ring-anprobe.jpg', { type: 'image/jpeg' });
  const canShare = navigator.canShare?.({ files: [file] });
  $('btnShare').classList.toggle('hidden', !canShare);
  $('btnShare').onclick = () => navigator.share({ files: [file], title: CONFIG.brandName, text: `${state.ring.name} – wie gefällt dir der Ring?` }).catch(() => {});
  $('photo').classList.remove('hidden');
}

// ---------------------------------------------------------------- Debug (?debug in der URL)

function drawDebug() {
  dbg.clearRect(0, 0, W, H); // die Debug-Ebene wird per CSS mit dem Video gespiegelt
  if (lastPoints) {
    dbg.fillStyle = '#39ff9e';
    for (const p of lastPoints) { dbg.beginPath(); dbg.arc(p.x, -p.y, 3, 0, Math.PI * 2); dbg.fill(); }
    const f = FINGERS[state.finger];
    dbg.strokeStyle = '#ff3b8d';
    dbg.lineWidth = 2;
    dbg.beginPath();
    dbg.moveTo(lastPoints[f.mcp].x, -lastPoints[f.mcp].y);
    dbg.lineTo(lastPoints[f.pip].x, -lastPoints[f.pip].y);
    dbg.stroke();
  }
  dbg.save();
  if (state.mirrored) { dbg.translate(W, 0); dbg.scale(-1, 1); }
  dbg.fillStyle = 'rgba(0,0,0,0.6)';
  dbg.fillRect(8, 80, 220, 46);
  dbg.fillStyle = '#fff';
  dbg.font = '12px monospace';
  dbg.fillText(`Hand: ${lastPoints ? lastHand : '–'}`, 16, 98);
  dbg.fillText(`Innenradius: ${ringScene.current?.innerRadius.toFixed(2) ?? '–'} mm`, 16, 116);
  dbg.restore();
}
