// All drawing for Sporebound Hollow: mushroom-hedge walls, radial fog,
// the moth and her beetle wardens, the exit beacon, HUD sidebar and the
// minimap that fills in as the hollow is explored. Canvas 2D, no assets.

import { TILE, keyOf } from "./maze.js";
import { FEATS, formatClock } from "./levels.js";
import { tileHash } from "./rng.js";

export const VIEW = { w: 1280, h: 720, playW: 936, sideX: 936, sideW: 344, tile: 46 };
const CAP_COLORS = ["#ff4fa3", "#2de2c5", "#9b5cff", "#ffb340", "#ff7a59"];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
  }

  draw(s) {
    const { ctx } = this;
    ctx.save();
    if (s.shake > 0) {
      ctx.translate((Math.random() - 0.5) * s.shake * 14, (Math.random() - 0.5) * s.shake * 14);
    }
    this.drawWorld(s);
    ctx.restore();
    this.drawSidebar(s);
    if (s.flash > 0) {
      ctx.fillStyle = `rgba(255,64,80,${Math.min(0.34, s.flash * 0.5)})`;
      ctx.fillRect(0, 0, VIEW.playW, VIEW.h);
    }
    if (s.mode === "title") this.drawTitle(s);
    if (s.mode === "paused") this.drawPause(s);
    if (s.mode === "complete") this.drawComplete(s);
    if (s.mode === "won") this.drawWon(s);
    if (s.toast && s.now < s.toast.until) this.drawToast(s);
  }

  camera(s) {
    const t = VIEW.tile;
    const worldW = s.maze.width * t, worldH = s.maze.height * t;
    const cx = s.player.x * t - VIEW.playW / 2;
    const cy = s.player.y * t - VIEW.h / 2;
    return {
      x: worldW <= VIEW.playW ? (worldW - VIEW.playW) / 2 : Math.max(0, Math.min(worldW - VIEW.playW, cx)),
      y: worldH <= VIEW.h ? (worldH - VIEW.h) / 2 : Math.max(0, Math.min(worldH - VIEW.h, cy)),
    };
  }

  drawWorld(s) {
    const { ctx } = this;
    const t = VIEW.tile;
    const cam = this.camera(s);
    s.cam = cam;
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    grad.addColorStop(0, "#0a0f33");
    grad.addColorStop(1, "#05071c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.playW, VIEW.h);

    const x0 = Math.max(0, Math.floor(cam.x / t) - 1);
    const y0 = Math.max(0, Math.floor(cam.y / t) - 1);
    const x1 = Math.min(s.maze.width - 1, Math.ceil((cam.x + VIEW.playW) / t) + 1);
    const y1 = Math.min(s.maze.height - 1, Math.ceil((cam.y + VIEW.h) / t) + 1);

    // Floor: deep indigo moss with glowing speckles.
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (s.maze.grid[y * s.maze.width + x] === TILE.WALL) continue;
        const px = x * t - cam.x, py = y * t - cam.y;
        ctx.fillStyle = (x + y) % 2 ? "#16255c" : "#13204f";
        ctx.fillRect(px, py, t, t);
        const h1 = tileHash(x, y, 3);
        if (h1 > 0.45) {
          ctx.fillStyle = h1 > 0.82 ? "rgba(45,226,197,0.5)" : "rgba(155,92,255,0.35)";
          ctx.beginPath();
          ctx.arc(px + 8 + h1 * 30, py + 8 + tileHash(x, y, 4) * 30, h1 > 0.82 ? 2.2 : 1.5, 0, 7);
          ctx.fill();
        }
      }
    }

    this.drawChalk(s, cam);
    this.drawSpores(s, cam);
    if (s.maze.key && !s.maze.key.taken) this.drawKey(s, cam);
    if (s.maze.door && !s.maze.door.open) this.drawDoor(s, cam);

    // Walls: mushroom hedges, caps hashed per tile so they never shimmer.
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (s.maze.grid[y * s.maze.width + x] !== TILE.WALL) continue;
        this.drawWallTile(s, x, y, x * t - cam.x, y * t - cam.y);
      }
    }

    for (const w of s.wardens) this.drawWarden(s, w, cam);
    this.drawParticles(s, cam);
    this.drawPlayer(s, cam);
    this.drawFog(s, cam, x0, y0, x1, y1);
    // The exit beacon pierces the fog: the way out is always marked.
    this.drawExit(s, cam);
    this.drawObjective(s);
    this.drawBeaconArrow(s, cam);
    this.drawFloaters(s, cam);
  }

  drawWallTile(s, x, y, px, py) {
    const { ctx } = this;
    const t = VIEW.tile;
    ctx.fillStyle = "#241457";
    roundRect(ctx, px + 1, py + 1, t - 2, t - 2, 9);
    ctx.fill();
    ctx.fillStyle = "#37207c";
    roundRect(ctx, px + 3, py + 3, t - 6, t - 14, 8);
    ctx.fill();
    const h = tileHash(x, y, 11);
    if (h < 0.42) return;
    const cx = px + 10 + tileHash(x, y, 12) * (t - 20);
    const baseY = py + t - 8 - tileHash(x, y, 13) * 8;
    const capR = 7 + tileHash(x, y, 14) * 7;
    const color = CAP_COLORS[Math.floor(tileHash(x, y, 15) * CAP_COLORS.length)];
    ctx.fillStyle = "#f3e3c2";
    ctx.fillRect(cx - 2.5, baseY - capR * 0.75, 5, capR * 0.8);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.arc(cx, baseY - capR * 0.72, capR, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(cx - capR * 0.35, baseY - capR * 1.12, 1.8, 0, 7);
    ctx.arc(cx + capR * 0.3, baseY - capR * 0.98, 1.4, 0, 7);
    ctx.fill();
    if (h > 0.86) {
      ctx.fillStyle = "#2de2c5";
      ctx.beginPath();
      ctx.arc(px + t - 9, py + 9, 3, 0, 7);
      ctx.fill();
    }
  }

  drawChalk(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    ctx.strokeStyle = "rgba(255,246,214,0.9)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (const mark of s.chalk) {
      const [x, y] = mark.split(",").map(Number);
      const px = x * t - cam.x + t / 2, py = y * t - cam.y + t / 2;
      if (px < -t || py < -t || px > VIEW.playW + t || py > VIEW.h + t) continue;
      ctx.beginPath();
      ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8);
      ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8);
      ctx.stroke();
    }
  }

  drawSpores(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    for (const sp of s.maze.spores) {
      if (sp.taken) continue;
      const px = sp.x * t - cam.x + t / 2;
      const py = sp.y * t - cam.y + t / 2 + Math.sin(s.now * 2.4 + sp.x * 1.7 + sp.y) * 3;
      if (px < -t || py < -t || px > VIEW.playW + t || py > VIEW.h + t) continue;
      const color = `hsl(${sp.hue} 95% 68%)`;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 13;
      ctx.beginPath();
      ctx.arc(px, py, 5.2, 0, 7);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.beginPath();
      ctx.arc(px - 1.6, py - 1.6, 1.7, 0, 7);
      ctx.fill();
    }
  }

  drawExit(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    const px = s.maze.exit.x * t - cam.x + t / 2;
    const py = s.maze.exit.y * t - cam.y + t / 2;
    // Beacon beam so the way out is always worth finding.
    const beam = ctx.createLinearGradient(0, py - 340, 0, py);
    beam.addColorStop(0, "rgba(255,196,64,0)");
    beam.addColorStop(1, "rgba(255,196,64,0.4)");
    ctx.fillStyle = beam;
    ctx.fillRect(px - 11, py - 340, 22, 340);
    const pulse = 1 + Math.sin(s.now * 3.2) * 0.09;
    ctx.strokeStyle = "rgba(255,196,64,0.75)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(px, py + 17, 24 * pulse, 8 * pulse, 0, 0, 7);
    ctx.stroke();
    // Golden arch with a teal swirl inside.
    ctx.fillStyle = "#0d3b3a";
    ctx.beginPath();
    ctx.arc(px, py + 4, 19, Math.PI, 0);
    ctx.lineTo(px + 19, py + 20);
    ctx.lineTo(px - 19, py + 20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffc440";
    ctx.lineWidth = 5;
    ctx.shadowColor = "#ffc440";
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(45,226,197,0.9)";
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 3; i++) {
      const a = s.now * 2.2 + i * 2.1;
      ctx.beginPath();
      ctx.arc(px, py + 4, 5 + i * 4.4, a, a + 3.6);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("EXIT", px, py - 30);
  }

  drawKey(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    const px = s.maze.key.x * t - cam.x + t / 2;
    const py = s.maze.key.y * t - cam.y + t / 2 + Math.sin(s.now * 3) * 3.5;
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 34);
    glow.addColorStop(0, "rgba(255,196,64,0.55)");
    glow.addColorStop(1, "rgba(255,196,64,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(px - 34, py - 34, 68, 68);
    ctx.strokeStyle = "#ffc440";
    ctx.fillStyle = "#ffc440";
    ctx.lineWidth = 4.4;
    ctx.shadowColor = "#ffc440";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(px - 8, py - 6, 7.5, 0, 7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - 3, py - 1);
    ctx.lineTo(px + 13, py + 13);
    ctx.stroke();
    ctx.fillRect(px + 6, py + 8, 4, 8);
    ctx.fillRect(px + 12, py + 12, 4, 7);
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 12px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("KEY", px, py - 24);
  }

  drawDoor(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    const px = s.maze.door.x * t - cam.x;
    const py = s.maze.door.y * t - cam.y;
    ctx.fillStyle = "#3a1450";
    roundRect(ctx, px + 2, py + 2, t - 4, t - 4, 8);
    ctx.fill();
    ctx.strokeStyle = "#ff4fa3";
    ctx.lineWidth = 3.4;
    ctx.shadowColor = "#ff4fa3";
    ctx.shadowBlur = 10;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 6 + i * 4, py + t - 5);
      ctx.bezierCurveTo(px + 16, py + 28, px + t - 16, py + 18, px + t - 7 - i * 4, py + 5);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // Padlock.
    ctx.fillStyle = "#ffc440";
    roundRect(ctx, px + t / 2 - 8, py + t / 2 - 2, 16, 14, 3);
    ctx.fill();
    ctx.strokeStyle = "#ffc440";
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(px + t / 2, py + t / 2 - 2, 6, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = "#3a1450";
    ctx.beginPath();
    ctx.arc(px + t / 2, py + t / 2 + 5, 2.6, 0, 7);
    ctx.fill();
  }

  drawPlayer(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    const px = s.player.x * t - cam.x;
    const py = s.player.y * t - cam.y + Math.sin(s.now * 5) * 1.6;
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 92);
    glow.addColorStop(0, "rgba(255,233,168,0.4)");
    glow.addColorStop(1, "rgba(255,233,168,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(px - 92, py - 92, 184, 184);
    if (s.invuln > 0 && Math.floor(s.now * 12) % 2 === 0) ctx.globalAlpha = 0.45;
    const flap = Math.sin(s.now * 17) * 0.55;
    const face = s.player.facing || 1;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(px, py - 2);
      ctx.rotate(side * (0.5 + flap * 0.5));
      const wing = ctx.createLinearGradient(0, 0, side * 26, -16);
      wing.addColorStop(0, "rgba(255,79,163,0.95)");
      wing.addColorStop(1, "rgba(45,226,197,0.75)");
      ctx.fillStyle = wing;
      ctx.beginPath();
      ctx.ellipse(side * 16, -9, 17, 9.5, side * -0.45, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(side * 13, 5, 12, 7, side * 0.5, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#fff3d6";
    ctx.beginPath();
    ctx.ellipse(px, py, 8.5, 12.5, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#2a1b5e";
    ctx.beginPath();
    ctx.arc(px + face * 3, py - 7, 2.1, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#fff3d6";
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(px + side * 3, py - 11);
      ctx.quadraticCurveTo(px + side * 9, py - 19, px + side * 12, py - 17);
      ctx.stroke();
      ctx.fillStyle = "#ffc440";
      ctx.beginPath();
      ctx.arc(px + side * 12, py - 17, 2.6, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawWarden(s, w, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    const px = w.x * t - cam.x;
    const py = w.y * t - cam.y;
    if (px < -60 || py < -60 || px > VIEW.playW + 60 || py > VIEW.h + 60) return;
    ctx.strokeStyle = "#1b0f33";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const swing = Math.sin(s.now * 11 + w.leg + i * 2.1) * 5;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(px + side * 9, py - 6 + i * 7);
        ctx.lineTo(px + side * 19, py - 10 + i * 8 + swing * side);
        ctx.stroke();
      }
    }
    const body = ctx.createRadialGradient(px - 5, py - 7, 3, px, py, 21);
    body.addColorStop(0, "#6d1f4d");
    body.addColorStop(1, "#2b0f2e");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(px, py, 16, 19, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,79,163,0.65)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py - 18);
    ctx.lineTo(px, py + 18);
    ctx.stroke();
    ctx.fillStyle = "#ff3355";
    ctx.shadowColor = "#ff3355";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(px - 5.5, py - 11, 3, 0, 7);
    ctx.arc(px + 5.5, py - 11, 3, 0, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#f3e3c2";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(px, py - 17);
    ctx.quadraticCurveTo(px + 3, py - 27, px + 9, py - 29);
    ctx.stroke();
  }

  drawParticles(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    for (const p of s.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x * t - cam.x, p.y * t - cam.y, p.size * a + 0.6, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(s, cam) {
    const { ctx } = this;
    const t = VIEW.tile;
    ctx.font = "bold 17px Georgia, serif";
    ctx.textAlign = "center";
    for (const f of s.floaters) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x * t - cam.x, f.y * t - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  // Fog of war: bright inside the moth's glow, dim where explored,
  // near-black where the hollow is still unknown.
  drawFog(s, cam, x0, y0, x1, y1) {
    const { ctx } = this;
    const t = VIEW.tile;
    const sight = s.level.sight;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - s.player.x, y + 0.5 - s.player.y);
        const seen = s.explored.has(keyOf(x, y));
        let alpha;
        if (d <= sight - 1.6) alpha = 0;
        else if (seen) alpha = Math.min(0.36, (d - sight + 1.6) / 6);
        else alpha = Math.min(0.88, 0.2 + (d - sight + 1.6) / 3.6);
        if (alpha <= 0.01) continue;
        ctx.fillStyle = `rgba(4,6,24,${alpha})`;
        ctx.fillRect(x * t - cam.x - 0.5, y * t - cam.y - 0.5, t + 1, t + 1);
      }
    }
    const px = s.player.x * t - cam.x, py = s.player.y * t - cam.y;
    const vig = ctx.createRadialGradient(px, py, sight * t * 0.55, px, py, sight * t * 1.35);
    vig.addColorStop(0, "rgba(4,6,24,0)");
    vig.addColorStop(1, "rgba(4,6,24,0.28)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIEW.playW, VIEW.h);
  }

  drawObjective(s) {
    if (s.mode !== "playing" && s.mode !== "paused") return;
    const { ctx } = this;
    const text = s.maze.door && s.maze.door.open
      ? "Door open — reach the glowing EXIT gate"
      : s.hasKey
        ? "Key in wing — open the vine door"
        : "Find the golden KEY, then open the vine door";
    ctx.font = "bold 19px Georgia, serif";
    const w = ctx.measureText(text).width + 44;
    ctx.fillStyle = "rgba(8,11,40,0.82)";
    roundRect(ctx, 18, 16, w, 40, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,196,64,0.65)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.textAlign = "left";
    ctx.fillText(text, 40, 43);
  }

  drawBeaconArrow(s, cam) {
    if (s.mode !== "playing") return;
    const { ctx } = this;
    const t = VIEW.tile;
    const target = s.hasKey || (s.maze.door && s.maze.door.open) ? s.maze.exit : (s.maze.key && !s.maze.key.taken ? s.maze.key : s.maze.exit);
    const px = (target.x + 0.5) * t - cam.x;
    const py = (target.y + 0.5) * t - cam.y;
    if (px > 30 && px < VIEW.playW - 30 && py > 70 && py < VIEW.h - 30) return;
    const cx = VIEW.playW / 2, cy = VIEW.h / 2;
    const ang = Math.atan2(py - cy, px - cx);
    const ax = Math.max(44, Math.min(VIEW.playW - 44, cx + Math.cos(ang) * 430));
    const ay = Math.max(84, Math.min(VIEW.h - 44, cy + Math.sin(ang) * 300));
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = "#ffc440";
    ctx.shadowColor = "#ffc440";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-10, -10); ctx.lineTo(-4, 0); ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawSidebar(s) {
    const { ctx } = this;
    const x = VIEW.sideX;
    const grad = ctx.createLinearGradient(x, 0, VIEW.w, VIEW.h);
    grad.addColorStop(0, "#10173f");
    grad.addColorStop(1, "#0a0e2e");
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, VIEW.sideW, VIEW.h);
    ctx.strokeStyle = "rgba(45,226,197,0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 1, 0);
    ctx.lineTo(x + 1, VIEW.h);
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#ff4fa3";
    ctx.font = "bold 31px Georgia, serif";
    ctx.fillText("SPOREBOUND", x + 24, 46);
    ctx.fillStyle = "#2de2c5";
    ctx.fillText("HOLLOW", x + 24, 80);
    ctx.fillStyle = "#cfe8ff";
    ctx.font = "italic 16px Georgia, serif";
    ctx.fillText(s.level.name, x + 24, 106);

    // Timed and counted: the run's numbers, big enough to read shrunk.
    const stats = [
      ["TIME", formatClock(s.time), s.time <= s.level.par ? "#7dffcb" : "#ffb3c2"],
      ["PAR", formatClock(s.level.par), "#cfe8ff"],
      ["STEPS", String(s.steps), "#ffe9a8"],
      ["SPORES", `${s.sporesGot}/${s.maze.spores.length}`, "#ff9fd0"],
      ["SCORE", String(s.score), "#ffc440"],
      ["KEY", s.hasKey ? "HELD" : s.maze.door && s.maze.door.open ? "USED" : "—", s.hasKey ? "#ffc440" : "#8fa3c8"],
    ];
    stats.forEach(([label, value, color], i) => {
      const col = i % 3, row = Math.floor(i / 3);
      const bx = x + 24 + col * 104, by = 124 + row * 62;
      ctx.fillStyle = "rgba(255,255,255,0.055)";
      roundRect(ctx, bx, by, 96, 54, 10);
      ctx.fill();
      ctx.fillStyle = "#8fa3c8";
      ctx.font = "bold 12px Georgia, serif";
      ctx.fillText(label, bx + 10, by + 19);
      ctx.fillStyle = color;
      ctx.font = "bold 23px Georgia, serif";
      ctx.fillText(value, bx + 10, by + 45);
    });

    // Hearts.
    ctx.font = "21px Georgia, serif";
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < s.hearts ? "#ff4f7a" : "rgba(255,255,255,0.18)";
      ctx.fillText("♥", x + 252 + i * 26, 108);
    }

    this.drawMinimap(s, x + 24, 262, VIEW.sideW - 48, 212);

    ctx.fillStyle = "#8fa3c8";
    ctx.font = "bold 12px Georgia, serif";
    ctx.fillText("FEATS", x + 24, 502);
    ctx.font = "14.5px Georgia, serif";
    FEATS.forEach((feat, i) => {
      const got = s.feats.has(feat.id);
      ctx.fillStyle = got ? "#7dffcb" : "rgba(160,175,210,0.55)";
      ctx.fillText(`${got ? "★" : "☆"} ${feat.label}`, x + 24 + (i % 2) * 158, 524 + Math.floor(i / 2) * 21);
    });

    ctx.fillStyle = "rgba(207,232,255,0.85)";
    ctx.font = "14.5px Georgia, serif";
    const lines = [
      "WASD / arrows — flutter",
      "Click — pathfind there · C — chalk",
      "P pause · M mute · R restart",
      s.muted ? "Sound: off" : "Sound: on",
    ];
    lines.forEach((line, i) => ctx.fillText(line, x + 24, 622 + i * 22));
  }

  // The map that fills as you go.
  drawMinimap(s, mx, my, mw, mh) {
    const { ctx } = this;
    ctx.fillStyle = "rgba(4,6,24,0.75)";
    roundRect(ctx, mx - 6, my - 24, mw + 12, mh + 32, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(120,240,220,0.35)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = "#8fa3c8";
    ctx.font = "bold 12px Georgia, serif";
    ctx.textAlign = "left";
    const exploredPct = Math.round((s.explored.size / (s.maze.width * s.maze.height)) * 100);
    ctx.fillText(`MAP — ${exploredPct}% EXPLORED`, mx, my - 8);

    const cell = Math.min(mw / s.maze.width, mh / s.maze.height);
    const ox = mx + (mw - cell * s.maze.width) / 2;
    const oy = my + (mh - cell * s.maze.height) / 2;
    for (let y = 0; y < s.maze.height; y++) {
      for (let x = 0; x < s.maze.width; x++) {
        const seen = s.explored.has(keyOf(x, y));
        const v = s.maze.grid[y * s.maze.width + x];
        if (!seen) ctx.fillStyle = "#0d1338";
        else if (v === TILE.WALL) ctx.fillStyle = "#4b338f";
        else if (v === TILE.DOOR) ctx.fillStyle = "#ff4fa3";
        else ctx.fillStyle = "#1f9d8a";
        ctx.fillRect(ox + x * cell, oy + y * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
    const dot = (tx, ty, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(ox + (tx + 0.5) * cell, oy + (ty + 0.5) * cell, r, 0, 7);
      ctx.fill();
    };
    for (const mark of s.chalk) {
      const [x, y] = mark.split(",").map(Number);
      dot(x, y, "#fff6d6", 2);
    }
    if (s.maze.key && !s.maze.key.taken && s.explored.has(keyOf(s.maze.key.x, s.maze.key.y))) {
      dot(s.maze.key.x, s.maze.key.y, "#ffc440", 4);
    }
    for (const w of s.wardens) {
      if (s.explored.has(keyOf(Math.floor(w.x), Math.floor(w.y)))) dot(w.x - 0.5, w.y - 0.5, "#ff3355", 3.4);
    }
    // Exit star: always marked, the beacon on the map.
    const ex = ox + (s.maze.exit.x + 0.5) * cell;
    const ey = oy + (s.maze.exit.y + 0.5) * cell;
    ctx.fillStyle = "#ffc440";
    ctx.shadowColor = "#ffc440";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 3.4 : 7.5;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const px = ex + Math.cos(a) * r, py = ey + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    dot(s.player.x - 0.5, s.player.y - 0.5, "#ffffff", 4.4);
    ctx.strokeStyle = "#ff4fa3";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox + s.player.x * cell, oy + s.player.y * cell, 6.5 + Math.sin(s.now * 4) * 1.4, 0, 7);
    ctx.stroke();
  }

  panel(w, h) {
    const { ctx } = this;
    const x = (VIEW.playW - w) / 2, y = (VIEW.h - h) / 2;
    ctx.fillStyle = "rgba(6,8,32,0.88)";
    roundRect(ctx, x, y, w, h, 22);
    ctx.fill();
    ctx.strokeStyle = "rgba(45,226,197,0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();
    return { x, y };
  }

  drawTitle(s) {
    const { ctx } = this;
    ctx.fillStyle = "rgba(4,6,24,0.42)";
    ctx.fillRect(0, 0, VIEW.playW, VIEW.h);
    const { x, y } = this.panel(700, 470);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ff4fa3";
    ctx.font = "bold 58px Georgia, serif";
    ctx.fillText("SPOREBOUND", VIEW.playW / 2, y + 82);
    ctx.fillStyle = "#2de2c5";
    ctx.fillText("HOLLOW", VIEW.playW / 2, y + 140);
    ctx.fillStyle = "#e8f4ff";
    ctx.font = "italic 20px Georgia, serif";
    ctx.fillText("Five glowing mushroom mazes. One small moth. Every second counted.", VIEW.playW / 2, y + 178);
    ctx.font = "19px Georgia, serif";
    ctx.fillStyle = "#cfe8ff";
    const lines = [
      "Find the golden KEY · open the vine door · reach the EXIT beacon",
      "Gather spores for score · chalk dead ends · dodge beetle wardens",
      "WASD / arrows or click to pathfind · C chalk · P pause",
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW.playW / 2, y + 222 + i * 30));
    // Level select pills.
    for (let i = 0; i < 5; i++) {
      const bx = VIEW.playW / 2 - 240 + i * 98;
      const open = i <= s.unlocked;
      ctx.fillStyle = i === s.levelIndex ? "#ff4fa3" : open ? "rgba(45,226,197,0.25)" : "rgba(255,255,255,0.07)";
      roundRect(ctx, bx, y + 330, 84, 44, 12);
      ctx.fill();
      ctx.fillStyle = open ? "#ffffff" : "rgba(255,255,255,0.35)";
      ctx.font = "bold 19px Georgia, serif";
      ctx.fillText(open ? `Hollow ${i + 1}` : "Locked", bx + 42, y + 359);
      const best = s.best[i];
      if (best) {
        ctx.fillStyle = "#ffc440";
        ctx.font = "15px Georgia, serif";
        ctx.fillText("★".repeat(best.stars), bx + 42, y + 394);
      }
    }
    const pulse = 0.75 + Math.sin(s.now * 3.4) * 0.25;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 25px Georgia, serif";
    ctx.fillText("Press ENTER or click to begin", VIEW.playW / 2, y + 438);
    ctx.globalAlpha = 1;
    void x;
  }

  drawPause(s) {
    const { ctx } = this;
    ctx.fillStyle = "rgba(4,6,24,0.55)";
    ctx.fillRect(0, 0, VIEW.playW, VIEW.h);
    const { y } = this.panel(480, 260);
    ctx.textAlign = "center";
    ctx.fillStyle = "#2de2c5";
    ctx.font = "bold 44px Georgia, serif";
    ctx.fillText("Paused", VIEW.playW / 2, y + 76);
    ctx.fillStyle = "#cfe8ff";
    ctx.font = "19px Georgia, serif";
    ctx.fillText(`${s.level.name} · ${formatClock(s.time)} · ${s.steps} steps`, VIEW.playW / 2, y + 122);
    ctx.fillText("P / Esc resume · R restart hollow · Q title", VIEW.playW / 2, y + 162);
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "italic 17px Georgia, serif";
    ctx.fillText(s.level.hint, VIEW.playW / 2, y + 206);
  }

  drawComplete(s) {
    const { ctx } = this;
    const r = s.result;
    ctx.fillStyle = "rgba(4,6,24,0.45)";
    ctx.fillRect(0, 0, VIEW.playW, VIEW.h);
    const { y } = this.panel(620, 440);
    ctx.textAlign = "center";
    ctx.fillStyle = "#7dffcb";
    ctx.font = "bold 46px Georgia, serif";
    ctx.fillText("Hollow Escaped!", VIEW.playW / 2, y + 70);
    ctx.font = "54px Georgia, serif";
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < r.stars ? "#ffc440" : "rgba(255,255,255,0.2)";
      ctx.fillText("★", VIEW.playW / 2 - 62 + i * 62, y + 136);
    }
    ctx.fillStyle = "#e8f4ff";
    ctx.font = "22px Georgia, serif";
    const rows = [
      `Time ${formatClock(r.time)}  ·  par ${formatClock(s.level.par)}${r.time <= s.level.par ? "  — under par!" : ""}`,
      `Steps ${r.steps}  ·  spores ${r.spores}/${s.maze.spores.length}  ·  warden touches ${r.touches}`,
      `Score ${r.score}  (time bonus ${r.timeBonus})`,
    ];
    rows.forEach((line, i) => ctx.fillText(line, VIEW.playW / 2, y + 190 + i * 38));
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 24px Georgia, serif";
    ctx.fillText(s.levelIndex < 4 ? "ENTER — next hollow · R — replay" : "ENTER — claim the Crown", VIEW.playW / 2, y + 348);
    ctx.fillStyle = "#8fa3c8";
    ctx.font = "17px Georgia, serif";
    ctx.fillText("Q — back to title", VIEW.playW / 2, y + 386);
  }

  drawWon(s) {
    const { ctx } = this;
    ctx.fillStyle = "rgba(4,6,24,0.5)";
    ctx.fillRect(0, 0, VIEW.playW, VIEW.h);
    const { y } = this.panel(660, 450);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffc440";
    ctx.font = "bold 50px Georgia, serif";
    ctx.fillText("👑 Crown of Caps", VIEW.playW / 2, y + 80);
    ctx.fillStyle = "#e8f4ff";
    ctx.font = "21px Georgia, serif";
    ctx.fillText("The little moth crossed all five hollows and found the dawn.", VIEW.playW / 2, y + 128);
    const totalStars = Object.values(s.best).reduce((n, b) => n + (b ? b.stars : 0), 0);
    ctx.font = "24px Georgia, serif";
    ctx.fillText(`Total stars ${totalStars}/15 · feats ${s.feats.size}/${FEATS.length}`, VIEW.playW / 2, y + 182);
    ctx.fillText(`Final score ${s.totalScore}`, VIEW.playW / 2, y + 226);
    ctx.fillStyle = "#ffe9a8";
    ctx.font = "bold 24px Georgia, serif";
    ctx.fillText("ENTER — play again from Hollow I", VIEW.playW / 2, y + 320);
    ctx.fillStyle = "#8fa3c8";
    ctx.font = "17px Georgia, serif";
    ctx.fillText("Every hollow regrows from its seed — beat your own par.", VIEW.playW / 2, y + 364);
  }

  drawToast(s) {
    const { ctx } = this;
    ctx.font = "bold 20px Georgia, serif";
    const w = ctx.measureText(s.toast.text).width + 52;
    const x = (VIEW.playW - w) / 2;
    ctx.fillStyle = "rgba(10,14,48,0.92)";
    roundRect(ctx, x, VIEW.h - 78, w, 48, 24);
    ctx.fill();
    ctx.strokeStyle = "#ffc440";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = "#ffe9a8";
    ctx.textAlign = "center";
    ctx.fillText(s.toast.text, VIEW.playW / 2, VIEW.h - 47);
  }
}
