// SKYWARD SORTIE — entry point: input, game loop, engine sound, staged shots.
// An original island flight game: thread ten sky rings, buzz the lighthouse,
// then bring the little coral-and-teal plane home to runway 36.

import { makeClouds, terrainHeight } from "./world.js";
import { newSortie, stepFlight } from "./flight.js";
import { W, H, drawScene, drawTitle, drawEnd, drawPaused } from "./render.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const clouds = makeClouds(90, 11);

let state = newSortie();
const keys = new Set();
const mouse = { x: W / 2, y: H / 2, active: false };
let soundOn = true;
let audio = null;

function ensureAudio() {
  if (audio || !soundOn) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const osc = ac.createOscillator();
    osc.type = "sawtooth";
    const sub = ac.createOscillator();
    sub.type = "triangle";
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const gain = ac.createGain();
    gain.gain.value = 0.0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    osc.start();
    sub.start();
    audio = { ac, osc, sub, filter, gain };
  } catch (err) {
    audio = null; // silent skies are still flyable
  }
}

function updateAudio() {
  if (!audio) return;
  const flying = state.phase === "flying";
  const rpm = flying ? 46 + state.throttle * 74 + state.speed * 0.22 : 0;
  audio.osc.frequency.setTargetAtTime(rpm, audio.ac.currentTime, 0.08);
  audio.sub.frequency.setTargetAtTime(rpm / 2, audio.ac.currentTime, 0.08);
  audio.filter.frequency.setTargetAtTime(300 + state.throttle * 620, audio.ac.currentTime, 0.1);
  audio.gain.gain.setTargetAtTime(
    flying && soundOn ? 0.028 + state.throttle * 0.03 : 0, audio.ac.currentTime, 0.12);
}

function chime(good) {
  if (!audio || !soundOn) return;
  const t0 = audio.ac.currentTime;
  const notes = good ? [784, 1047] : [220, 165];
  notes.forEach((freq, i) => {
    const osc = audio.ac.createOscillator();
    const gain = audio.ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, t0 + i * 0.11);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.11 + 0.34);
    osc.connect(gain);
    gain.connect(audio.ac.destination);
    osc.start(t0 + i * 0.11);
    osc.stop(t0 + i * 0.11 + 0.38);
  });
}

function takeOff() {
  ensureAudio();
  if (audio && audio.ac.state === "suspended") audio.ac.resume();
  const keepPhase = state.phase;
  state = newSortie();
  state.phase = "flying";
  state.message = "AIRBORNE — RING 1 DEAD AHEAD";
  state.messageT = 3.4;
  if (keepPhase === "title") chime(true);
}

function readInput() {
  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");
  const up = keys.has("ArrowUp") || keys.has("KeyW");
  const down = keys.has("ArrowDown") || keys.has("KeyS");
  let roll = (right ? 1 : 0) - (left ? 1 : 0);
  let pitch = (up ? 1 : 0) - (down ? 1 : 0);
  if (mouse.active && roll === 0 && pitch === 0) {
    roll = Math.max(-1, Math.min(1, (mouse.x - W / 2) / 330));
    pitch = Math.max(-1, Math.min(1, (H / 2 - mouse.y) / 260));
  }
  return {
    roll,
    pitch,
    throttleUp: keys.has("ShiftLeft") || keys.has("ShiftRight"),
    throttleDown: keys.has("ControlLeft") || keys.has("ControlRight"),
  };
}

window.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  keys.add(event.code);
  if (event.code === "Enter" || event.code === "Space") {
    if (state.phase === "title" || state.phase === "landed" || state.phase === "crashed") takeOff();
  }
  if (event.code === "KeyR" && state.phase !== "title") takeOff();
  if (event.code === "KeyP") {
    if (state.phase === "flying") state.phase = "paused";
    else if (state.phase === "paused") state.phase = "flying";
  }
  if (event.code === "KeyM") soundOn = !soundOn;
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
canvas.addEventListener("pointermove", (event) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * W;
  mouse.y = ((event.clientY - rect.top) / rect.height) * H;
  mouse.active = true;
});
canvas.addEventListener("pointerdown", () => {
  if (state.phase === "title" || state.phase === "landed" || state.phase === "crashed") takeOff();
});

// Staged screenshots (?shot=play|title|approach|win): real game states posed
// for the camera, so the dossier shows the sortie at its best moments.
function stageShot(name) {
  state = newSortie();
  if (name === "title") {
    state.phase = "title";
    state.x = -420; state.y = 235; state.z = 1500;
    state.heading = 0.32; state.bank = -0.3; state.pitch = 0.06;
    state.speed = 66; state.agl = 190;
  } else if (name === "approach") {
    state.phase = "flying";
    state.mission = 2; state.ring = 10; state.ringsHit = 10; state.lowPassDone = true;
    state.x = -38; state.y = 68; state.z = -920;
    state.heading = 0.035; state.bank = 0.1; state.pitch = -0.07;
    state.speed = 43; state.throttle = 0.34; state.fuel = 41;
    state.score = 7240; state.time = 214; state.verticalSpeed = -3.1;
    state.message = "FINAL APPROACH — RUNWAY 36, WIND CALM";
    state.messageT = 9;
  } else if (name === "win" || name === "end") {
    state.phase = "landed";
    state.mission = 2; state.ring = 10; state.ringsHit = 10; state.lowPassDone = true;
    state.x = 0; state.y = 34; state.z = -620;
    state.heading = 0; state.bank = 0.04; state.pitch = 0.02;
    state.speed = 38; state.throttle = 0.2; state.fuel = 38;
    state.score = 9412; state.time = 236; state.bestCombo = 6;
    state.fuelBonus = 456; state.timeBonus = 984;
    state.agl = 20;
  } else { // play — the cover: banking toward ring 3 over the eastern ridge
    state.phase = "flying";
    state.ring = 2; state.ringsHit = 2; state.combo = 2; state.bestCombo = 2;
    state.x = 395; state.y = 256; state.z = 4180;
    state.heading = 0.46; state.bank = -0.34; state.pitch = 0.08;
    state.speed = 73; state.throttle = 0.82; state.fuel = 79;
    state.score = 2185; state.time = 74; state.verticalSpeed = 4.6;
    state.message = "RING 2 CLEAN  +612";
    state.messageT = 9;
  }
  state.agl = state.agl ?? Math.max(0, state.y - Math.max(terrainHeight(state.x, state.z), 0));
  return state;
}

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
if (shot) stageShot(shot);

let last = performance.now();
let clock = 0;
let lastRings = 0;
let lastPhase = state.phase;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if (!shot) {
    if (state.phase === "title") {
      // Gentle attract flight behind the title card.
      state.heading += Math.sin(clock * 0.16) * 0.0006;
      state.bank = Math.sin(clock * 0.5) * 0.22;
      state.x += Math.sin(state.heading) * 26 * dt;
      state.z += Math.cos(state.heading) * 26 * dt;
      if (state.z > 9000) { state.z = -800; state.x = 0; }
      state.agl = 190;
    } else {
      stepFlight(state, readInput(), dt);
    }
    if (state.ringsHit > lastRings) { lastRings = state.ringsHit; chime(true); }
    if (state.phase !== lastPhase) {
      if (state.phase === "landed") chime(true);
      if (state.phase === "crashed") chime(false);
      lastPhase = state.phase;
    }
    updateAudio();
  }
  drawScene(ctx, state, clouds, shot ? 2.35 : clock);
  if (state.phase === "title") drawTitle(ctx, state, shot ? 0.4 : clock);
  if (state.phase === "landed" || state.phase === "crashed") drawEnd(ctx, state);
  if (state.phase === "paused") drawPaused(ctx);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
