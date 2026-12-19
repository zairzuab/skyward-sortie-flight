// SKYWARD SORTIE — flight model, missions, fuel and damage.
// Arcade-true: throttle, pitch and bank all matter, a stall really drops the
// nose, and a sortie is a chain of decisions about fuel, height and nerve.

import { WORLD, RINGS, terrainHeight, distanceTo } from "./world.js";

export const MISSIONS = [
  { id: "rings", name: "MISSION 1 · RING RUN",
    brief: "Thread all 10 sky rings over the archipelago" },
  { id: "lowpass", name: "MISSION 2 · HARBOUR LOW PASS",
    brief: "Buzz the harbour lighthouse below 90 m" },
  { id: "landing", name: "MISSION 3 · BRING HER HOME",
    brief: "Land gently on the home runway, heading north" },
];

export function newSortie() {
  return {
    phase: "title",            // title | flying | paused | landed | crashed
    mission: 0,
    ring: 0,
    score: 0,
    time: 0,
    message: "",
    messageT: 0,
    // Aircraft state. Heading 0 = north (+z), altitude in metres.
    x: 0, y: 165, z: -1250,
    heading: 0, pitch: 0, bank: 0,
    speed: 58,                 // m/s
    throttle: 0.72,
    fuel: 100,
    damage: 0,
    stalled: false,
    lowPassDone: false,
    ringsHit: 0,
    bestCombo: 0,
    combo: 0,
    comboT: 0,
    touchdown: null,
    shake: 0,
    propPhase: 0,
  };
}

export function targetOf(state) {
  if (state.mission === 0) {
    const r = RINGS[state.ring];
    return r ? { x: r.x, y: r.y, z: r.z, label: `RING ${state.ring + 1}/10` } : null;
  }
  if (state.mission === 1) {
    return { x: 520, y: 70, z: 1250, label: "LIGHTHOUSE < 90 m" };
  }
  return { x: WORLD.runway.x, y: WORLD.runway.elevation + 8, z: WORLD.runway.z + 120,
           label: "HOME RUNWAY" };
}

function say(state, text) {
  state.message = text;
  state.messageT = 3.2;
}

export function stepFlight(state, input, dt) {
  if (state.phase !== "flying") return;
  state.time += dt;
  state.messageT = Math.max(0, state.messageT - dt);
  state.comboT = Math.max(0, state.comboT - dt);
  if (state.comboT === 0) state.combo = 0;
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.propPhase += dt * (6 + state.throttle * 46);

  // --- Controls: bank turns, pitch climbs, throttle is life. ---
  const bankTarget = input.roll * 0.95;
  state.bank += (bankTarget - state.bank) * Math.min(1, dt * 3.4);
  const pitchTarget = input.pitch * 0.42;
  state.pitch += (pitchTarget - state.pitch) * Math.min(1, dt * 2.6);
  if (input.throttleUp) state.throttle = Math.min(1, state.throttle + dt * 0.55);
  if (input.throttleDown) state.throttle = Math.max(0, state.throttle - dt * 0.55);

  const turnRate = Math.sin(state.bank) * 0.52 * Math.min(1.25, 62 / Math.max(28, state.speed));
  state.heading += turnRate * dt;

  // --- Energy: engine pushes, drag and gravity argue back. ---
  const thrust = state.fuel > 0 ? state.throttle * 21 : 0;
  const drag = 0.0038 * state.speed * state.speed + Math.abs(state.bank) * 2.2;
  const gravityAlong = -Math.sin(state.pitch) * 16;
  state.speed += (thrust - drag + gravityAlong) * dt;
  state.speed = Math.max(9, Math.min(118, state.speed));

  state.stalled = state.speed < 30 && state.y > terrainHeight(state.x, state.z) + 26;
  const liftSink = state.stalled ? -13 : 0;
  const climb = Math.sin(state.pitch) * state.speed * 0.82 + liftSink
    - Math.max(0, state.y - WORLD.ceiling) * 0.05;

  const vx = Math.sin(state.heading) * state.speed;
  const vz = Math.cos(state.heading) * state.speed;
  const prevX = state.x, prevY = state.y, prevZ = state.z;
  state.x += vx * dt;
  state.z += vz * dt;
  state.y += climb * dt;
  state.verticalSpeed = climb;

  // Fuel burn makes the long way home a real choice.
  state.fuel = Math.max(0, state.fuel - dt * (0.32 + state.throttle * 0.85));
  if (state.fuel === 0 && !state.fuelWarned) {
    state.fuelWarned = true;
    say(state, "TANK DRY — GLIDE HER HOME, PILOT");
  }

  checkRing(state, prevX, prevY, prevZ);
  checkLowPass(state);
  checkGround(state, climb);
}

function checkRing(state, prevX, prevY, prevZ) {
  if (state.mission !== 0) return;
  const ring = RINGS[state.ring];
  if (!ring) return;
  // Did the flight path cross the ring's plane inside its radius?
  const crossed = (prevZ - ring.z) * (state.z - ring.z) <= 0
    && Math.abs(state.z - ring.z) < 90;
  const near = Math.hypot(state.x - ring.x, state.y - ring.y) < ring.r
    && Math.abs(state.z - ring.z) < 46;
  if (crossed && near) {
    state.ringsHit += 1;
    state.combo += 1;
    state.comboT = 14;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    const centreBonus = Math.round(120 * (1 - Math.hypot(state.x - ring.x, state.y - ring.y) / ring.r));
    const gained = 400 + centreBonus + (state.combo - 1) * 75;
    state.score += gained;
    state.ring += 1;
    if (state.ring >= RINGS.length) {
      state.mission = 1;
      say(state, "RING RUN COMPLETE — NOW BUZZ THE LIGHTHOUSE");
    } else {
      say(state, `RING ${state.ring} CLEAN  +${gained}`);
    }
  } else if (state.z > ring.z + 260 && prevZ <= ring.z + 260
             && Math.hypot(state.x - ring.x, state.y - ring.y) >= ring.r) {
    // Sailed past it: combo dies, ring stays live so you can circle back.
    if (state.combo > 0) say(state, "RING MISSED — CIRCLE BACK FOR IT");
    state.combo = 0;
  }
}

function checkLowPass(state) {
  if (state.mission !== 1 || state.lowPassDone) return;
  const d = distanceTo(state.x, state.z, 520, 1250);
  if (d < 150 && state.y < 90) {
    state.lowPassDone = true;
    state.mission = 2;
    const gained = 900 + Math.round(state.speed * 4);
    state.score += gained;
    say(state, `LOW PASS! THE KEEPER WAVES  +${gained}`);
  }
}

function checkGround(state, climb) {
  const ground = Math.max(terrainHeight(state.x, state.z), 0);
  const agl = state.y - ground;
  state.agl = agl;
  if (agl > 3.2) return;

  const rw = WORLD.runway;
  const onRunway = Math.abs(state.x - rw.x) < rw.width / 2 + 6
    && Math.abs(state.z - rw.z) < rw.length / 2;
  const headingDeg = ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
  const aligned = headingDeg < 24 || headingDeg > 336;
  const gentle = climb > -6.5 && state.speed < 52 && Math.abs(state.bank) < 0.34;

  if (onRunway && aligned && gentle && state.mission === 2) {
    state.phase = "landed";
    state.touchdown = { speed: state.speed, sink: climb, fuel: state.fuel };
    const fuelBonus = Math.round(state.fuel) * 12;
    const timeBonus = Math.max(0, 2400 - Math.round(state.time) * 6);
    state.score += 1500 + fuelBonus + timeBonus;
    state.fuelBonus = fuelBonus;
    state.timeBonus = timeBonus;
    return;
  }
  if (onRunway && gentle && state.mission < 2) {
    // Touch-and-go: bounce back into the sky with a bruise and a lesson.
    state.y = ground + 9;
    state.pitch = Math.max(state.pitch, 0.12);
    state.damage = Math.min(100, state.damage + 14);
    state.shake = 0.8;
    say(state, "TOUCH-AND-GO! FINISH THE MISSIONS FIRST");
    return;
  }
  // Everything else is a crash: sea, hillside, or a runway arrival gone wrong.
  state.phase = "crashed";
  state.damage = 100;
  state.shake = 1.6;
  state.crashReason = ground <= 0.5
    ? "You ditched in the sea. The harbour launch fishes you out."
    : onRunway
      ? "Too fast, too steep, or crooked — the strip collects its toll."
      : "The island reached up and grabbed you.";
}

export function gradeFor(state) {
  if (state.phase !== "landed") return "—";
  if (state.score >= 9800) return "S · SKYWARD ACE";
  if (state.score >= 8200) return "A · ISLAND HOPPER";
  if (state.score >= 6600) return "B · STEADY HAND";
  if (state.score >= 5000) return "C · HOME SAFE";
  return "D · ANY LANDING YOU WALK AWAY FROM";
}
