// SKYWARD SORTIE — rendering: projected island terrain, the aircraft in a
// chase view, lit instruments and a HUD a pilot can read at a glance.

import { WORLD, RINGS, LANDMARKS, terrainHeight, surfaceKind, headingName } from "./world.js";
import { MISSIONS, targetOf, gradeFor } from "./flight.js";

export const W = 1280;
export const H = 800;
const FOCAL = 640;

const SURFACE = {
  sea: ["#1e74ad", "#2178b2", "#247cb6"],
  sand: ["#ecd28f", "#e9cd88", "#eed697"],
  grass: ["#55a04a", "#529c47", "#58a34d"],
  forest: ["#337346", "#306e42", "#36784a"],
  rock: ["#8a7a68", "#867663", "#8e7e6d"],
  snow: ["#f4f8fb", "#f0f5f9", "#f7fafc"],
};

function projector(state) {
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);
  const horizon = 392 + state.pitch * 330;
  const roll = -state.bank * 0.52;
  const cosR = Math.cos(roll);
  const sinR = Math.sin(roll);
  return function project(x, y, z) {
    const dx = x - state.x;
    const dz = z - state.z;
    const fwd = dx * sinH + dz * cosH;
    const right = dx * cosH - dz * sinH;
    if (fwd < 14) return null;
    let sx = W / 2 + (right / fwd) * FOCAL;
    let sy = horizon - ((y - state.y) / fwd) * FOCAL;
    const ox = sx - W / 2;
    const oy = sy - H / 2;
    sx = W / 2 + ox * cosR - oy * sinR;
    sy = H / 2 + ox * sinR + oy * cosR;
    return { x: sx, y: sy, fwd, scale: FOCAL / fwd };
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, state, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1d4e89");
  g.addColorStop(0.34, "#4a90c9");
  g.addColorStop(0.55, "#9fd0ee");
  g.addColorStop(0.68, "#f6d9a8");
  g.addColorStop(0.74, "#f2b880");
  g.addColorStop(1, "#1b6fa8");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Sun: fixed in the north-east sky, slides across as you turn.
  const sunBearing = 0.7;
  let rel = sunBearing - state.heading;
  rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  if (Math.abs(rel) < 1.5) {
    const sx = W / 2 + Math.tan(rel) * FOCAL;
    const sy = 250 + state.pitch * 300;
    const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 260);
    glow.addColorStop(0, "rgba(255,244,200,0.95)");
    glow.addColorStop(0.18, "rgba(255,214,140,0.55)");
    glow.addColorStop(1, "rgba(255,190,110,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 270, sy - 270, 540, 540);
    ctx.beginPath();
    ctx.arc(sx, sy, 42, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3cf";
    ctx.fill();
  }
  // A few high birds for life.
  ctx.strokeStyle = "rgba(20,40,60,0.65)";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 317 + t * (14 + i * 3)) % (W + 160)) - 80;
    const by = 120 + i * 34 + Math.sin(t * 2 + i) * 7;
    const flap = Math.sin(t * 7 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }
}

function drawTerrain(ctx, state, project) {
  const sinH = Math.sin(state.heading);
  const cosH = Math.cos(state.heading);
  const rows = [];
  for (let f = 55; f < 6200; f *= 1.16) rows.push(f);
  rows.push(7000);
  const COLS = 34;
  const cellAt = (fwd, col) => {
    const right = (col / COLS - 0.5) * fwd * 2.9;
    const wx = state.x + right * cosH + fwd * sinH;
    const wz = state.z - right * sinH + fwd * cosH;
    const h = terrainHeight(wx, wz);
    return { wx, wz, h, p: project(wx, Math.max(h, 0), wz) };
  };
  // Far rows first so nearer coastlines paint over the haze.
  for (let r = rows.length - 2; r >= 0; r--) {
    const near = rows[r];
    const far = rows[r + 1];
    for (let c = 0; c < COLS; c++) {
      const a = cellAt(near, c);
      const b = cellAt(near, c + 1);
      const d = cellAt(far, c + 1);
      const e = cellAt(far, c);
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const hMid = (a.h + b.h + d.h + e.h) / 4;
      const kind = surfaceKind(hMid, a.wx, a.wz);
      const shade = Math.abs(Math.floor(a.wx / 180) + Math.floor(a.wz / 180)) % 3;
      let fill = SURFACE[kind][shade];
      if (kind === "sea" && (Math.floor(a.wx / 90) + Math.floor(a.wz / 90)) % 7 === 0) {
        fill = "#57a8cf"; // sun glitter lane
      }
      poly(ctx, [a.p, b.p, d.p, e.p], fill);
      if (far > 2600) { // aerial haze on the far archipelago
        ctx.fillStyle = `rgba(190,220,242,${Math.min(0.5, (far - 2600) / 9000)})`;
        ctx.fill();
      }
    }
  }
}

function drawRunway(ctx, state, project) {
  const rw = WORLD.runway;
  const hw = rw.width / 2;
  const hl = rw.length / 2;
  const corners = [
    project(rw.x - hw, rw.elevation + 0.4, rw.z - hl),
    project(rw.x + hw, rw.elevation + 0.4, rw.z - hl),
    project(rw.x + hw, rw.elevation + 0.4, rw.z + hl),
    project(rw.x - hw, rw.elevation + 0.4, rw.z + hl),
  ];
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, "#3c4148");
  // Apron and hangars beside the strip.
  const apron = [
    project(rw.x + hw, rw.elevation + 0.3, rw.z - 190),
    project(rw.x + hw + 130, rw.elevation + 0.3, rw.z - 190),
    project(rw.x + hw + 130, rw.elevation + 0.3, rw.z + 60),
    project(rw.x + hw, rw.elevation + 0.3, rw.z + 60),
  ];
  if (apron.every(Boolean)) poly(ctx, apron, "#9aa0a3");
  // Centreline dashes and threshold bars.
  ctx.fillStyle = "#f5f2e4";
  for (let z = -hl + 46; z < hl - 30; z += 62) {
    const p1 = project(rw.x - 1.6, rw.elevation + 0.6, rw.z + z);
    const p2 = project(rw.x + 1.6, rw.elevation + 0.6, rw.z + z);
    const p3 = project(rw.x + 1.6, rw.elevation + 0.6, rw.z + z + 30);
    const p4 = project(rw.x - 1.6, rw.elevation + 0.6, rw.z + z + 30);
    if (p1 && p2 && p3 && p4) poly(ctx, [p1, p2, p3, p4], "#f5f2e4");
  }
  for (const endZ of [-hl + 14, hl - 34]) {
    for (let i = -2; i <= 2; i++) {
      const cx = rw.x + i * 8.4;
      const p1 = project(cx - 2.4, rw.elevation + 0.6, rw.z + endZ);
      const p2 = project(cx + 2.4, rw.elevation + 0.6, rw.z + endZ);
      const p3 = project(cx + 2.4, rw.elevation + 0.6, rw.z + endZ + 20);
      const p4 = project(cx - 2.4, rw.elevation + 0.6, rw.z + endZ + 20);
      if (p1 && p2 && p3 && p4) poly(ctx, [p1, p2, p3, p4], "#ffffff");
    }
  }
  // Edge lights: amber dots a pilot can pick out on final.
  for (let z = -hl; z <= hl; z += 72) {
    for (const side of [-hw - 3, hw + 3]) {
      const p = project(rw.x + side, rw.elevation + 1.6, rw.z + z);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.6, p.scale * 1.5), 0, Math.PI * 2);
      ctx.fillStyle = "#ffd76a";
      ctx.fill();
    }
  }
  const num = project(rw.x, rw.elevation + 0.7, rw.z - hl + 78);
  if (num && num.fwd < 1500) {
    ctx.save();
    ctx.translate(num.x, num.y);
    ctx.scale(num.scale * 0.9, num.scale * 0.42);
    ctx.font = "900 34px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText("36", 0, 0);
    ctx.restore();
  }
}

function drawLandmarks(ctx, project, t) {
  const sorted = [...LANDMARKS]
    .map((lm) => ({ lm, p: project(lm.x, Math.max(terrainHeight(lm.x, lm.z), 0), lm.z) }))
    .filter((o) => o.p)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { lm, p } of sorted) {
    const s = p.scale;
    if (lm.kind === "lighthouse") {
      const hgt = 46 * s;
      const wdt = Math.max(3, 7 * s);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? "#e2483d" : "#fdfbf4";
        ctx.fillRect(p.x - wdt / 2, p.y - hgt + (hgt / 4) * i, wdt, hgt / 4);
      }
      ctx.fillStyle = "#22303e";
      ctx.fillRect(p.x - wdt * 0.72, p.y - hgt - 7 * s, wdt * 1.44, 8 * s);
      const beam = 0.55 + 0.45 * Math.sin(t * 1.6);
      ctx.beginPath();
      ctx.arc(p.x, p.y - hgt - 3 * s, Math.max(2, 6 * s), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,232,150,${beam})`;
      ctx.fill();
    } else if (lm.kind === "village") {
      for (let i = 0; i < 7; i++) {
        const ox = ((i * 53) % 90 - 45) * s;
        const oy = ((i * 29) % 26) * s * 0.4;
        const bw = Math.max(3, 17 * s);
        const bh = Math.max(3, 12 * s);
        ctx.fillStyle = ["#f3e5c8", "#e8d3ae", "#f7efe0"][i % 3];
        ctx.fillRect(p.x + ox, p.y - bh + oy, bw, bh);
        ctx.beginPath();
        ctx.moveTo(p.x + ox - 2, p.y - bh + oy);
        ctx.lineTo(p.x + ox + bw / 2, p.y - bh - 8 * s + oy);
        ctx.lineTo(p.x + ox + bw + 2, p.y - bh + oy);
        ctx.closePath();
        ctx.fillStyle = "#b5522f";
        ctx.fill();
      }
    } else if (lm.kind === "harbour") {
      for (let i = 0; i < 5; i++) {
        const ox = (i - 2) * 34 * s;
        const bw = Math.max(4, 26 * s);
        ctx.beginPath();
        ctx.moveTo(p.x + ox - bw / 2, p.y);
        ctx.lineTo(p.x + ox + bw / 2, p.y);
        ctx.lineTo(p.x + ox + bw / 3, p.y + 6 * s);
        ctx.lineTo(p.x + ox - bw / 3, p.y + 6 * s);
        ctx.closePath();
        ctx.fillStyle = ["#e2483d", "#2b7f9e", "#f2b33d", "#fdfbf4", "#3d9970"][i];
        ctx.fill();
        ctx.strokeStyle = "#fdfbf4";
        ctx.lineWidth = Math.max(1, 1.6 * s);
        ctx.beginPath();
        ctx.moveTo(p.x + ox, p.y);
        ctx.lineTo(p.x + ox, p.y - 26 * s);
        ctx.lineTo(p.x + ox + 12 * s, p.y - 2 * s);
        ctx.stroke();
      }
    }
  }
}

function drawRings(ctx, state, project, t) {
  const order = RINGS.map((ring, i) => ({ ring, i, p: project(ring.x, ring.y, ring.z) }))
    .filter((o) => o.p)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { ring, i, p } of order) {
    const rPx = ring.r * p.scale;
    if (rPx < 3) continue;
    const isNext = state.mission === 0 && i === state.ring;
    const done = state.mission > 0 || i < state.ring;
    ctx.save();
    ctx.globalAlpha = done ? 0.35 : isNext ? 1 : 0.72;
    if (isNext) {
      const pulse = 1 + Math.sin(t * 4.2) * 0.035;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx * pulse + 9, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,205,70,0.4)";
      ctx.lineWidth = 16;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, rPx, 0, Math.PI * 2);
    ctx.strokeStyle = done ? "#51d88a" : isNext ? "#ffcf3f" : "#ffb35c";
    ctx.lineWidth = Math.max(2.5, rPx * 0.11);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(p.x, p.y, rPx * 0.93, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = Math.max(1.2, rPx * 0.035);
    ctx.setLineDash([rPx * 0.24, rPx * 0.17]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (rPx > 26) {
      ctx.font = `900 ${Math.min(44, rPx * 0.52)}px Trebuchet MS, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(20,34,50,0.85)";
      ctx.fillText(String(i + 1), p.x + 2, p.y + 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(String(i + 1), p.x, p.y);
    }
    // Chevrons on the next ring point the way through.
    if (isNext && rPx > 40) {
      ctx.fillStyle = "#ffcf3f";
      for (const side of [-1, 1]) {
        const cx = p.x + side * (rPx + 26);
        ctx.beginPath();
        ctx.moveTo(cx - side * 10, p.y - 16);
        ctx.lineTo(cx + side * 12, p.y);
        ctx.lineTo(cx - side * 10, p.y + 16);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

function drawClouds(ctx, state, project, clouds) {
  const visible = clouds
    .map((c) => ({ c, p: project(c.x, c.y, c.z) }))
    .filter((o) => o.p && o.p.fwd > 260)
    .sort((a, b) => b.p.fwd - a.p.fwd);
  for (const { c, p } of visible) {
    const r = c.size * p.scale;
    if (r < 6) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(0.92, 900 / p.fwd + 0.35);
    const puffs = [[0, 0, 1], [-0.62, 0.12, 0.72], [0.6, 0.1, 0.78], [-0.25, -0.22, 0.66], [0.3, -0.18, 0.6]];
    for (const [ox, oy, os] of puffs) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * r, p.y + oy * r * 0.55, r * os, r * os * 0.42, 0, 0, Math.PI * 2);
      ctx.fillStyle = c.shade > 0.5 ? "#ffffff" : "#eef5fb";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.2, r * 0.92, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(168,196,222,0.55)";
    ctx.fill();
    ctx.restore();
  }
}

export function drawPlane(ctx, state, t, big = 1) {
  const cx = W / 2;
  const cy = 592 - state.pitch * 46 + Math.sin(t * 2.1) * 3;
  // Ground shadow: shrinks and fades with height above the surface.
  const agl = state.agl ?? 120;
  const shadowScale = Math.max(0.18, 1 - agl / 420);
  ctx.save();
  ctx.globalAlpha = 0.3 * shadowScale + 0.05;
  ctx.beginPath();
  ctx.ellipse(cx + state.bank * 60, Math.min(768, cy + 92 + agl * 0.24),
    235 * shadowScale, 30 * shadowScale, state.bank * 0.4, 0, Math.PI * 2);
  ctx.fillStyle = "#0b2c44";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.bank * 0.78);
  ctx.scale(big, big);

  // Exhaust wisps trailing from the cowling.
  ctx.save();
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 4; i++) {
    const drift = ((t * 90 + i * 26) % 104);
    ctx.beginPath();
    ctx.ellipse(-38 - drift * 0.24, 26 + drift * 0.5, 7 + drift * 0.16, 4 + drift * 0.08, 0.5, 0, Math.PI * 2);
    ctx.fillStyle = "#e8f2f8";
    ctx.fill();
  }
  ctx.restore();

  // Main wing: one broad plank, coral tips, teal cheatline.
  const wing = ctx.createLinearGradient(-300, 0, 300, 0);
  wing.addColorStop(0, "#e2483d");
  wing.addColorStop(0.16, "#fdf6e9");
  wing.addColorStop(0.5, "#fffdf6");
  wing.addColorStop(0.84, "#fdf6e9");
  wing.addColorStop(1, "#e2483d");
  ctx.beginPath();
  ctx.moveTo(-308, 26);
  ctx.quadraticCurveTo(-160, -14, -46, -8);
  ctx.lineTo(46, -8);
  ctx.quadraticCurveTo(160, -14, 308, 26);
  ctx.quadraticCurveTo(310, 44, 288, 46);
  ctx.quadraticCurveTo(140, 30, 44, 34);
  ctx.lineTo(-44, 34);
  ctx.quadraticCurveTo(-140, 30, -288, 46);
  ctx.quadraticCurveTo(-310, 44, -308, 26);
  ctx.closePath();
  ctx.fillStyle = wing;
  ctx.fill();
  ctx.strokeStyle = "rgba(90,60,40,0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Aileron lines and roundels.
  ctx.strokeStyle = "rgba(70,90,110,0.4)";
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 120, 30);
    ctx.quadraticCurveTo(side * 210, 34, side * 292, 44);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(side * 218, 16, 21, 0, Math.PI * 2);
    ctx.fillStyle = "#167a8c";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 218, 16, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#fdf6e9";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(side * 218, 16, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#e2483d";
    ctx.fill();
  }
  // Navigation lights: red port, green starboard, blinking strobe.
  const blink = (t % 1.1) < 0.14;
  for (const [lx, colour] of [[-302, "#ff3b30"], [302, "#2ee66b"]]) {
    ctx.beginPath();
    ctx.arc(lx, 34, blink ? 8 : 5, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
    if (blink) {
      ctx.beginPath();
      ctx.arc(lx, 34, 17, 0, Math.PI * 2);
      ctx.fillStyle = colour + "44";
      ctx.fill();
    }
  }

  // Fuselage tapering away to the nose, seen from behind and above.
  const fuse = ctx.createLinearGradient(-52, 0, 52, 0);
  fuse.addColorStop(0, "#d8cfc0");
  fuse.addColorStop(0.32, "#fffdf6");
  fuse.addColorStop(0.62, "#f7efdd");
  fuse.addColorStop(1, "#cbbfa9");
  ctx.beginPath();
  ctx.moveTo(-30, 96);
  ctx.quadraticCurveTo(-54, 30, -44, -34);
  ctx.quadraticCurveTo(-36, -104, -14, -142);
  ctx.quadraticCurveTo(0, -156, 14, -142);
  ctx.quadraticCurveTo(36, -104, 44, -34);
  ctx.quadraticCurveTo(54, 30, 30, 96);
  ctx.quadraticCurveTo(0, 112, -30, 96);
  ctx.closePath();
  ctx.fillStyle = fuse;
  ctx.fill();
  ctx.strokeStyle = "rgba(90,60,40,0.3)";
  ctx.stroke();
  // Coral cheatline down the spine.
  ctx.beginPath();
  ctx.moveTo(-9, 100);
  ctx.quadraticCurveTo(-13, -20, -6, -138);
  ctx.lineTo(6, -138);
  ctx.quadraticCurveTo(13, -20, 9, 100);
  ctx.quadraticCurveTo(0, 108, -9, 100);
  ctx.closePath();
  ctx.fillStyle = "#e2483d";
  ctx.fill();

  // Canopy glass with a sky reflection and the pilot's helmet inside.
  const glass = ctx.createLinearGradient(-26, -110, 26, -30);
  glass.addColorStop(0, "#bfe6f7");
  glass.addColorStop(0.5, "#4d94c4");
  glass.addColorStop(1, "#1d4e74");
  ctx.beginPath();
  ctx.moveTo(-27, -18);
  ctx.quadraticCurveTo(-30, -86, -10, -112);
  ctx.quadraticCurveTo(0, -120, 10, -112);
  ctx.quadraticCurveTo(30, -86, 27, -18);
  ctx.quadraticCurveTo(0, -4, -27, -18);
  ctx.closePath();
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.strokeStyle = "#fdf6e9";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -52, 13, 0, Math.PI * 2);
  ctx.fillStyle = "#f2b33d";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-11, -82, 6, 20, 0.35, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fill();

  // Propeller blur disc at the far nose.
  ctx.save();
  ctx.globalAlpha = 0.32 + state.throttle * 0.3;
  ctx.beginPath();
  ctx.ellipse(0, -150, 88, 17, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#2c3844";
  ctx.fill();
  ctx.globalAlpha = 0.5;
  for (let i = 0; i < 3; i++) {
    const a = state.propPhase + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 58, -150 + Math.sin(a) * 11, 30, 5.5, Math.sin(a) * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = "#46545f";
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, -150, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#e2483d";
  ctx.fill();

  // Tailplane and fin, closest to the camera, with the registration.
  ctx.beginPath();
  ctx.moveTo(-118, 92);
  ctx.quadraticCurveTo(-52, 72, -18, 78);
  ctx.lineTo(18, 78);
  ctx.quadraticCurveTo(52, 72, 118, 92);
  ctx.quadraticCurveTo(122, 106, 104, 108);
  ctx.quadraticCurveTo(40, 98, 16, 102);
  ctx.lineTo(-16, 102);
  ctx.quadraticCurveTo(-40, 98, -104, 108);
  ctx.quadraticCurveTo(-122, 106, -118, 92);
  ctx.closePath();
  ctx.fillStyle = "#fdf6e9";
  ctx.fill();
  ctx.strokeStyle = "rgba(90,60,40,0.35)";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-7, 104);
  ctx.quadraticCurveTo(-9, 44, -3, 8);
  ctx.quadraticCurveTo(0, -2, 5, 10);
  ctx.quadraticCurveTo(10, 48, 8, 104);
  ctx.closePath();
  ctx.fillStyle = "#167a8c";
  ctx.fill();
  ctx.save();
  ctx.translate(0, 62);
  ctx.rotate(Math.PI / 2);
  ctx.font = "900 15px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("SKY-1", 0, 5);
  ctx.restore();

  // Fixed gear legs and wheel spats.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#5a4a38";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(side * 34, 30);
    ctx.lineTo(side * 58, 74);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(side * 60, 82, 13, 20, side * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = "#e2483d";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(side * 60, 90, 8, 12, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#22282e";
    ctx.fill();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fillStyle = `rgba(8,26,42,${alpha})`;
  ctx.fill();
  ctx.strokeStyle = "rgba(160,215,245,0.5)";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function bar(ctx, x, y, w, frac, colour, warnColour) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, 15, 7);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(8, w * Math.max(0, Math.min(1, frac))), 15, 7);
  ctx.fillStyle = frac < 0.24 && warnColour ? warnColour : colour;
  ctx.fill();
  ctx.restore();
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function drawHud(ctx, state, t) {
  const headingDeg = ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
  const knots = Math.round(state.speed * 1.944);
  const feet = Math.round(state.y * 3.281);

  // Compass tape across the top.
  panel(ctx, 390, 14, 500, 46, 0.5);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(390, 14, 500, 46, 14);
  ctx.clip();
  ctx.font = "800 21px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  for (let d = -70; d <= 70; d += 10) {
    const bearing = Math.round((headingDeg + d) / 10) * 10;
    const off = ((bearing - headingDeg + 540) % 360) - 180;
    const x = 640 + off * 6.4;
    const label = bearing % 90 === 0
      ? ["N", "E", "S", "W"][((bearing % 360) + 360) % 360 / 90]
      : String(((bearing % 360) + 360) % 360 / 10).padStart(2, "0");
    ctx.fillStyle = bearing % 90 === 0 ? "#ffcf3f" : "rgba(230,244,252,0.85)";
    ctx.fillText(label, x, 38);
    ctx.fillRect(x - 1, 44, 2, 9);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(640, 62);
  ctx.lineTo(630, 76);
  ctx.lineTo(650, 76);
  ctx.closePath();
  ctx.fillStyle = "#ffcf3f";
  ctx.fill();

  // The big three: altitude, speed, heading — readable in a thumbnail.
  const gauges = [
    ["ALTITUDE", `${feet.toLocaleString()} ft`, `${Math.round(state.y)} m`],
    ["AIRSPEED", `${knots} kt`, `${Math.round(state.speed * 3.6)} km/h`],
    ["HEADING", `${String(Math.round(headingDeg)).padStart(3, "0")}° ${headingName(headingDeg)}`,
     `V/S ${state.verticalSpeed >= 0 ? "+" : ""}${Math.round((state.verticalSpeed || 0) * 197)} fpm`],
  ];
  gauges.forEach(([label, big, small], i) => {
    const x = 352 + i * 196;
    panel(ctx, x, 84, 184, 86, 0.66);
    ctx.textAlign = "center";
    ctx.font = "800 17px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#9fd0ee";
    ctx.fillText(label, x + 92, 110);
    ctx.font = "900 37px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(big, x + 92, 146);
    ctx.font = "700 16px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#cfe8f7";
    ctx.fillText(small, x + 92, 166);
  });

  // Mission card, top left.
  panel(ctx, 18, 14, 330, 132);
  ctx.textAlign = "left";
  ctx.font = "900 21px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#ffcf3f";
  ctx.fillText(MISSIONS[state.mission].name, 36, 46);
  ctx.font = "600 17px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#eaf6fd";
  const brief = MISSIONS[state.mission].brief;
  ctx.fillText(brief.length > 38 ? brief.slice(0, 38) : brief, 36, 72);
  if (brief.length > 38) ctx.fillText(brief.slice(38), 36, 94);
  ctx.font = "900 26px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(`SCORE ${state.score.toLocaleString()}`, 36, 128);
  ctx.font = "800 19px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#9fd0ee";
  ctx.fillText(`TIME ${fmtTime(state.time)}`, 218, 128);
  if (state.combo > 1) {
    ctx.fillStyle = "#ff9d5c";
    ctx.font = "900 19px Trebuchet MS, sans-serif";
    ctx.fillText(`COMBO ×${state.combo}`, 218, 100);
  }

  // Fuel and airframe, top right.
  panel(ctx, 932, 14, 330, 132);
  ctx.textAlign = "left";
  ctx.font = "800 17px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#9fd0ee";
  ctx.fillText("FUEL", 950, 44);
  ctx.fillText("AIRFRAME", 950, 92);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 20px Trebuchet MS, sans-serif";
  ctx.fillText(`${Math.round(state.fuel)}%`, 1244, 44);
  ctx.fillText(`${100 - Math.round(state.damage)}%`, 1244, 92);
  bar(ctx, 950, 54, 294, state.fuel / 100, "#51d88a", "#ff5147");
  bar(ctx, 950, 102, 294, 1 - state.damage / 100, "#57b8e8", "#ff5147");
  ctx.textAlign = "left";
  ctx.font = "700 15px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#cfe8f7";
  ctx.fillText(`THROTTLE ${Math.round(state.throttle * 100)}%   SHIFT / CTRL`, 950, 136);

  // Artificial horizon, bottom left.
  panel(ctx, 18, 596, 196, 186);
  ctx.save();
  ctx.beginPath();
  ctx.arc(116, 678, 66, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(116, 678);
  ctx.rotate(-state.bank);
  ctx.translate(0, state.pitch * 90);
  ctx.fillStyle = "#3f8fd2";
  ctx.fillRect(-90, -110, 180, 110);
  ctx.fillStyle = "#8a5a33";
  ctx.fillRect(-90, 0, 180, 110);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-90, -2, 180, 4);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(116, 678, 66, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(200,230,248,0.8)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = "#ffcf3f";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(66, 678);
  ctx.lineTo(100, 678);
  ctx.lineTo(116, 690);
  ctx.lineTo(132, 678);
  ctx.lineTo(166, 678);
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.font = "800 15px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#9fd0ee";
  ctx.fillText("ATTITUDE", 116, 766);

  drawMinimap(ctx, state);
  drawTargetMarker(ctx, state, t);

  // Warnings a pilot cannot miss.
  const warnings = [];
  if (state.stalled) warnings.push("STALL — NOSE DOWN, POWER UP");
  if (state.fuel > 0 && state.fuel < 18) warnings.push("LOW FUEL");
  if (state.fuel === 0) warnings.push("ENGINE OUT — GLIDE");
  if ((state.agl ?? 99) < 42 && state.verticalSpeed < -7) warnings.push("SINK RATE");
  warnings.forEach((text, i) => {
    if ((t * 2 + i) % 1 < 0.25) return;
    ctx.font = "900 27px Trebuchet MS, sans-serif";
    const w = ctx.measureText(text).width + 44;
    panel(ctx, 640 - w / 2, 196 + i * 52, w, 44, 0.78);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff6b5e";
    ctx.fillText(text, 640, 228 + i * 52);
  });

  if (state.messageT > 0 && state.message) {
    ctx.font = "900 30px Trebuchet MS, sans-serif";
    const w = ctx.measureText(state.message).width + 56;
    panel(ctx, 640 - w / 2, 716, w, 52, 0.72);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(state.message, 640, 752);
  }
}

function drawMinimap(ctx, state) {
  const x0 = 1046, y0 = 548, w = 216, h = 234;
  panel(ctx, x0, y0, w, h, 0.66);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0, y0, w, h, 14);
  ctx.clip();
  ctx.fillStyle = "#14507e";
  ctx.fillRect(x0, y0, w, h);
  const mapX = (wx) => x0 + w / 2 + wx * 0.016;
  const mapY = (wz) => y0 + h - 26 - wz * 0.0145;
  // Island blobs sampled from the real heightfield.
  for (let gx = -5200; gx <= 5200; gx += 520) {
    for (let gz = -1600; gz <= 14200; gz += 640) {
      const hgt = terrainHeight(gx, gz);
      if (hgt < 2) continue;
      ctx.beginPath();
      ctx.arc(mapX(gx), mapY(gz), 7 + Math.min(9, hgt / 38), 0, Math.PI * 2);
      ctx.fillStyle = hgt > 260 ? "#dfe9ef" : hgt > 110 ? "#3d7d47" : "#6fae56";
      ctx.fill();
    }
  }
  // Runway tick and ring course.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(mapX(0) - 2, mapY(360), 4, mapY(-360) - mapY(360));
  RINGS.forEach((ring, i) => {
    ctx.beginPath();
    ctx.arc(mapX(ring.x), mapY(ring.z), i === state.ring && state.mission === 0 ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i < state.ring || state.mission > 0 ? "#51d88a"
      : i === state.ring ? "#ffcf3f" : "rgba(255,200,120,0.75)";
    ctx.fill();
  });
  // The aircraft, heading up-map.
  ctx.save();
  ctx.translate(mapX(state.x), mapY(state.z));
  ctx.rotate(state.heading);
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e2483d";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.textAlign = "left";
  ctx.font = "800 15px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#9fd0ee";
  ctx.fillText("CHART · N ↑", x0 + 14, y0 + 24);
}

function drawTargetMarker(ctx, state, t) {
  const target = targetOf(state);
  if (!target) return;
  const project = projector(state);
  const p = project(target.x, target.y, target.z);
  const dist = Math.round(Math.hypot(target.x - state.x, target.z - state.z));
  ctx.save();
  if (p && p.x > 30 && p.x < W - 30 && p.y > 190 && p.y < H - 30) {
    const s = 17 + Math.sin(t * 5) * 3;
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.PI / 4);
    ctx.strokeStyle = "#ffcf3f";
    ctx.lineWidth = 4;
    ctx.strokeRect(-s / 1.4, -s / 1.4, s * 1.42, s * 1.42);
    ctx.rotate(-Math.PI / 4);
    ctx.font = "900 19px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(8,26,42,0.75)";
    const label = `${target.label} · ${dist} m`;
    const w = ctx.measureText(label).width + 26;
    ctx.beginPath();
    ctx.roundRect(-w / 2, s + 8, w, 32, 9);
    ctx.fill();
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(label, 0, s + 31);
  } else {
    // Off-screen: an edge arrow so the pilot always knows which way to turn.
    const bearing = Math.atan2(target.x - state.x, target.z - state.z);
    let rel = bearing - state.heading;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    const ex = Math.max(70, Math.min(W - 70, 640 + Math.sin(rel) * 560));
    const ey = rel > 2.4 || rel < -2.4 ? 700 : 300;
    ctx.translate(ex, ey);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(17, 14);
    ctx.lineTo(0, 5);
    ctx.lineTo(-17, 14);
    ctx.closePath();
    ctx.fillStyle = "#ffcf3f";
    ctx.fill();
    ctx.rotate(-rel);
    ctx.font = "900 19px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(`${target.label} ${dist} m`, 0, 48);
  }
  ctx.restore();
}

export function drawScene(ctx, state, clouds, t) {
  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake * 16,
                  (Math.random() - 0.5) * state.shake * 12);
  }
  const project = projector(state);
  drawSky(ctx, state, t);
  drawTerrain(ctx, state, project);
  drawRunway(ctx, state, project);
  drawLandmarks(ctx, project, t);
  drawRings(ctx, state, project, t);
  drawClouds(ctx, state, project, clouds);
  drawPlane(ctx, state, t);
  ctx.restore();
  if (state.phase === "flying" || state.phase === "paused") drawHud(ctx, state, t);
}

function bigTitle(ctx, lines, y, colour = "#ffffff") {
  ctx.textAlign = "center";
  lines.forEach(([text, size, weight], i) => {
    ctx.font = `${weight} ${size}px Trebuchet MS, sans-serif`;
    ctx.fillStyle = "rgba(8,26,42,0.55)";
    ctx.fillText(text, 643, y + i * (size + 14) + 4);
    ctx.fillStyle = colour;
    ctx.fillText(text, 640, y + i * (size + 14));
  });
}

export function drawTitle(ctx, state, t) {
  panel(ctx, 240, 92, 800, 150, 0.55);
  bigTitle(ctx, [["SKYWARD SORTIE", 84, 900]], 178, "#ffffff");
  ctx.textAlign = "center";
  ctx.font = "700 25px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#ffe9a8";
  ctx.fillText("Ten rings · one lighthouse · one runway home", 640, 222);

  panel(ctx, 330, 486, 620, 252, 0.72);
  ctx.font = "900 24px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#ffcf3f";
  ctx.fillText("HOW TO FLY", 640, 528);
  ctx.font = "600 22px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#eaf6fd";
  const rows = [
    "← →  or  A D      bank and turn",
    "↑ ↓  or  W S      climb and dive   (or steer with the mouse)",
    "SHIFT / CTRL      throttle up / down — mind the fuel",
    "P pause · R restart · M sound",
  ];
  rows.forEach((row, i) => ctx.fillText(row, 640, 566 + i * 36));
  if ((t % 1.4) < 1.05) {
    ctx.font = "900 31px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#51d88a";
    ctx.fillText("PRESS ENTER OR CLICK TO TAKE OFF", 640, 716);
  }
  ctx.font = "700 18px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#cfe8f7";
  ctx.fillText("Stall below 58 kt · land under 101 kt, wings level, heading north", 640, 762);
}

export function drawEnd(ctx, state) {
  const landed = state.phase === "landed";
  panel(ctx, 290, 96, 700, 548, 0.78);
  bigTitle(ctx, [[landed ? "SORTIE COMPLETE" : "SORTIE OVER", 58, 900]], 196,
    landed ? "#51d88a" : "#ff8a7a");
  ctx.textAlign = "center";
  ctx.font = "600 23px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#eaf6fd";
  ctx.fillText(landed
    ? "Wheels down on runway 36. The island applauds."
    : state.crashReason || "The sortie ends early.", 640, 244);
  const rows = [
    ["Rings threaded", `${state.ringsHit} / 10`],
    ["Best combo", `×${Math.max(1, state.bestCombo)}`],
    ["Sortie time", fmtTime(state.time)],
    ["Fuel remaining", `${Math.round(state.fuel)}%`],
  ];
  if (landed) {
    rows.push(["Fuel bonus", `+${(state.fuelBonus || 0).toLocaleString()}`]);
    rows.push(["Time bonus", `+${(state.timeBonus || 0).toLocaleString()}`]);
  }
  rows.forEach(([label, value], i) => {
    const y = 292 + i * 38;
    ctx.textAlign = "left";
    ctx.font = "600 23px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#9fd0ee";
    ctx.fillText(label, 410, y);
    ctx.textAlign = "right";
    ctx.font = "900 25px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(value, 870, y);
  });
  const scoreY = 292 + rows.length * 38 + 22;
  ctx.textAlign = "center";
  ctx.font = "900 44px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#ffcf3f";
  ctx.fillText(`SCORE ${state.score.toLocaleString()}`, 640, scoreY);
  if (landed) {
    ctx.font = "900 28px Trebuchet MS, sans-serif";
    ctx.fillStyle = "#51d88a";
    ctx.fillText(gradeFor(state), 640, scoreY + 44);
  }
  ctx.font = "900 26px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#ffffff";
  ctx.fillText("PRESS R OR ENTER TO FLY AGAIN", 640, 624);
}

export function drawPaused(ctx) {
  panel(ctx, 440, 300, 400, 170, 0.8);
  bigTitle(ctx, [["PAUSED", 54, 900]], 378);
  ctx.textAlign = "center";
  ctx.font = "600 22px Trebuchet MS, sans-serif";
  ctx.fillStyle = "#eaf6fd";
  ctx.fillText("P to resume · R to restart", 640, 428);
}
