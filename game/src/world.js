// SKYWARD SORTIE — the island world: terrain heights, rings, runway, landmarks.
// Everything is procedural and deterministic: the same archipelago every sortie,
// so a pilot can learn the coastlines the way real island hoppers do.

export const WORLD = {
  seaLevel: 0,
  ceiling: 620,          // metres; the little plane gets breathless above this
  runway: { x: 0, z: 0, heading: 0, length: 720, width: 46, elevation: 14 },
};

// Island peaks: [x, z, height, radius]. Hand-placed so the ring course threads
// between them and the home runway sits on a friendly green shelf.
const PEAKS = [
  [0, 900, 95, 1500],        // home island, gentle
  [-2600, 3400, 330, 1700],  // big western volcano
  [2400, 4200, 260, 1500],   // eastern ridge island
  [-900, 6400, 210, 1300],
  [1800, 7600, 380, 1800],   // tall snow-capped sentinel
  [-3400, 8200, 240, 1400],
  [600, 10200, 300, 1600],
  [4200, 900, 180, 1200],
  [-4600, 600, 200, 1300],
  [3600, 11800, 320, 1700],
  [-2200, 12400, 270, 1500],
  [0, 15000, 420, 2200],     // far northern giant
];

function ridgeNoise(x, z) {
  // Cheap layered sine noise: craggy enough at a glance, free to evaluate.
  return (
    Math.sin(x * 0.0016 + z * 0.0009) * 14 +
    Math.sin(x * 0.0041 - z * 0.0027) * 7 +
    Math.sin((x + z) * 0.009) * 2.5
  );
}

export function terrainHeight(x, z) {
  let h = -26; // open sea floor
  for (const [px, pz, peak, radius] of PEAKS) {
    const dx = x - px;
    const dz = z - pz;
    const d2 = (dx * dx + dz * dz) / (radius * radius);
    if (d2 < 4) h = Math.max(h, peak * Math.exp(-d2 * 1.35) - 18);
  }
  if (h > 2) h += ridgeNoise(x, z) * Math.min(1, h / 90);
  // Flatten the home shelf so the runway and its apron sit level.
  const rx = Math.abs(x - WORLD.runway.x);
  const rz = Math.abs(z - WORLD.runway.z);
  const shelf = Math.max(rx / 340, rz / 640);
  if (shelf < 1.6) {
    const t = Math.min(1, Math.max(0, (shelf - 0.75) / 0.85));
    h = WORLD.runway.elevation * (1 - t) + h * t;
  }
  return h;
}

export function surfaceKind(height, x, z) {
  if (height < 1.5) return "sea";
  if (height < 7) return "sand";
  if (height < 120) return "grass";
  if (height < 210) return "forest";
  if (height < 300) return "rock";
  return "snow";
}

// The ring course: a slalom north through the archipelago, each ring a little
// higher and tighter, ending with a dive back toward the home strip.
export const RINGS = [
  { x: 0, y: 150, z: 1900, r: 62 },
  { x: -1150, y: 210, z: 3200, r: 56 },
  { x: 650, y: 265, z: 4700, r: 52 },
  { x: 1650, y: 330, z: 6100, r: 48 },
  { x: 250, y: 250, z: 7600, r: 46 },
  { x: -1450, y: 315, z: 9000, r: 44 },
  { x: -350, y: 205, z: 10600, r: 42 },
  { x: 950, y: 160, z: 9200, r: 44 },
  { x: 500, y: 120, z: 5600, r: 48 },
  { x: 0, y: 105, z: 2600, r: 54 },
];

// Landmarks the renderer dresses the coast with: lighthouse, harbour, huts.
export const LANDMARKS = [
  { kind: "lighthouse", x: 520, z: 1250 },
  { kind: "harbour", x: -640, z: 1050 },
  { kind: "village", x: 880, z: 420 },
  { kind: "village", x: -1750, z: 5200 },
  { kind: "lighthouse", x: 2150, z: 6850 },
  { kind: "village", x: 420, z: 9800 },
];

export function makeClouds(count, seed = 7) {
  // Deterministic pseudo-random cloud puffs scattered over the whole map.
  let s = seed * 2654435761 % 4294967296;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const clouds = [];
  for (let i = 0; i < count; i++) {
    clouds.push({
      x: (next() - 0.5) * 15000,
      y: 330 + next() * 260,
      z: next() * 16000 - 1500,
      size: 130 + next() * 260,
      shade: next(),
    });
  }
  return clouds;
}

export function headingName(deg) {
  const names = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return names[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

export function distanceTo(x1, z1, x2, z2) {
  return Math.hypot(x2 - x1, z2 - z1);
}
