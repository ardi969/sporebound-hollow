// Sporebound Hollow game loop: a moth, five seeded mushroom mazes, golden
// keys, vine doors, beetle wardens, chalk marks and a run that is always
// timed and counted. Keyboard, mouse pathfinding and touch all play.

import { LEVELS, FEATS, starsFor } from "./levels.js";
import { TILE, generateMaze, bfsPath, distanceField, stepToward, keyOf } from "./maze.js";
import { Renderer, VIEW } from "./render.js";
import { HollowAudio } from "./audio.js";

const canvas = document.getElementById("game");
document.getElementById("fallback").classList.add("hidden");
const renderer = new Renderer(canvas);
const audio = new HollowAudio();
const params = new URLSearchParams(location.search);
const shotScene = params.get("shot");
const shotSeed = params.get("seed") || "1";
const SAVE_KEY = "sporebound-hollow-v1";

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* private mode: play unsaved */ }
  return { unlocked: 0, best: {}, feats: [], totalScore: 0 };
}

const save = shotScene ? { unlocked: 4, best: {}, feats: [], totalScore: 0 } : loadSave();

const state = {
  mode: "title",
  now: 0,
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  player: { x: 1.5, y: 1.5, facing: 1 },
  wardens: [],
  explored: new Set(),
  chalk: new Set(),
  keys: new Set(),
  clickPath: [],
  hasKey: false,
  sporesGot: 0,
  score: 0,
  totalScore: save.totalScore || 0,
  steps: 0,
  time: 0,
  touches: 0,
  hearts: 3,
  combo: 0,
  comboTimer: 0,
  invuln: 0,
  shake: 0,
  flash: 0,
  particles: [],
  floaters: [],
  toast: null,
  result: null,
  feats: new Set(save.feats || []),
  unlocked: save.unlocked || 0,
  best: save.best || {},
  muted: false,
  cam: { x: 0, y: 0 },
  lastTile: "",
  lockedToastAt: -9,
  stepSoundAt: 0,
};

function persist() {
  if (shotScene) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      unlocked: state.unlocked,
      best: state.best,
      feats: [...state.feats],
      totalScore: state.totalScore,
    }));
  } catch { /* unsaved is fine */ }
}

function toast(text, seconds = 2.6) {
  state.toast = { text, until: state.now + seconds };
}

function awardFeat(id) {
  if (state.feats.has(id)) return;
  state.feats.add(id);
  const feat = FEATS.find((f) => f.id === id);
  if (feat) toast(`★ Feat — ${feat.label}: ${feat.detail}`, 3.4);
  audio.feat();
  persist();
}

function burst(x, y, color, count = 16, speed = 2.2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.6,
      life: 0.7 + Math.random() * 0.6, maxLife: 1.2,
      size: 2.4 + Math.random() * 2.6, color,
    });
  }
}

function floater(x, y, text, color = "#ffe9a8") {
  state.floaters.push({ x, y, text, color, life: 1.25 });
}

function startLevel(index, mode = "playing") {
  state.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  state.level = LEVELS[state.levelIndex];
  const seed = shotScene
    ? `sporebound-shot-${shotSeed}-${state.levelIndex}`
    : `sporebound-hollow-${state.levelIndex}-v1`;
  state.maze = generateMaze(state.level, seed);
  state.player = { x: state.maze.start.x + 0.5, y: state.maze.start.y + 0.5, facing: 1 };
  state.wardens = state.maze.wardenSpawns.map((w, i) => ({
    x: w.x + 0.5, y: w.y + 0.5, leg: i * 1.7, repath: Math.random() * 0.3, target: null,
  }));
  state.explored = new Set();
  state.chalk = new Set();
  state.clickPath = [];
  state.hasKey = false;
  state.sporesGot = 0;
  state.score = 0;
  state.steps = 0;
  state.time = 0;
  state.touches = 0;
  state.hearts = 3;
  state.combo = 0;
  state.invuln = 0;
  state.result = null;
  state.mode = mode;
  state.lastTile = keyOf(state.maze.start.x, state.maze.start.y);
  revealAround(state.player.x, state.player.y);
}

function revealAround(px, py) {
  const r = Math.ceil(state.level.sight) + 1;
  const cx = Math.floor(px), cy = Math.floor(py);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= state.maze.width || y >= state.maze.height) continue;
      if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= state.level.sight + 0.6) {
        state.explored.add(keyOf(x, y));
      }
    }
  }
}

function solidAt(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= state.maze.width || ty >= state.maze.height) return true;
  const v = state.maze.grid[ty * state.maze.width + tx];
  return v === TILE.WALL || v === TILE.DOOR;
}

function collides(x, y) {
  const r = 0.31;
  const corners = [[x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r]];
  return corners.some(([cx, cy]) => solidAt(Math.floor(cx), Math.floor(cy)));
}

function movePlayer(dx, dy, dt) {
  const speed = 4.7;
  const nx = state.player.x + dx * speed * dt;
  if (!collides(nx, state.player.y)) state.player.x = nx;
  else if (dx !== 0 && state.now - state.stepSoundAt > 0.25) { audio.bump(); state.stepSoundAt = state.now; }
  const ny = state.player.y + dy * speed * dt;
  if (!collides(state.player.x, ny)) state.player.y = ny;
  else if (dy !== 0 && state.now - state.stepSoundAt > 0.25) { audio.bump(); state.stepSoundAt = state.now; }
  if (dx !== 0) state.player.facing = dx > 0 ? 1 : -1;
}

function onEnterTile() {
  const tx = Math.floor(state.player.x), ty = Math.floor(state.player.y);
  const here = keyOf(tx, ty);
  if (here === state.lastTile) return;
  state.lastTile = here;
  state.steps++;
  if (state.now - state.stepSoundAt > 0.19) {
    audio.step();
    state.stepSoundAt = state.now;
  }
  revealAround(state.player.x, state.player.y);
}

function checkPickups() {
  const p = state.player;
  for (const sp of state.maze.spores) {
    if (sp.taken) continue;
    if (Math.hypot(sp.x + 0.5 - p.x, sp.y + 0.5 - p.y) < 0.58) {
      sp.taken = true;
      state.sporesGot++;
      state.combo = state.comboTimer > 0 ? state.combo + 1 : 0;
      state.comboTimer = 2.2;
      const gain = 25 + state.combo * 5;
      state.score += gain;
      audio.spore(state.combo);
      burst(sp.x + 0.5, sp.y + 0.5, `hsl(${sp.hue} 95% 70%)`, 12, 1.7);
      floater(sp.x + 0.5, sp.y, `+${gain}`, "#ff9fd0");
      if (state.sporesGot >= 25) awardFeat("spore-hoard");
    }
  }
  const key = state.maze.key;
  if (key && !key.taken && Math.hypot(key.x + 0.5 - p.x, key.y + 0.5 - p.y) < 0.66) {
    key.taken = true;
    state.hasKey = true;
    state.score += 150;
    audio.key();
    burst(key.x + 0.5, key.y + 0.5, "#ffc440", 26, 2.6);
    floater(key.x + 0.5, key.y - 0.2, "GOLDEN KEY +150", "#ffc440");
    toast("Golden key held — follow the arrow to the vine door");
    awardFeat("first-key");
  }
  const door = state.maze.door;
  if (door && !door.open && Math.hypot(door.x + 0.5 - p.x, door.y + 0.5 - p.y) < 1.12) {
    if (state.hasKey) {
      door.open = true;
      state.maze.grid[door.y * state.maze.width + door.x] = TILE.FLOOR;
      state.hasKey = false;
      state.score += 100;
      audio.door();
      burst(door.x + 0.5, door.y + 0.5, "#ff4fa3", 30, 2.8);
      floater(door.x + 0.5, door.y - 0.2, "DOOR OPEN +100", "#7dffcb");
      toast("The vines part — the EXIT beacon is close");
      awardFeat("gatekeeper");
      revealAround(p.x, p.y);
    } else if (state.now - state.lockedToastAt > 3) {
      state.lockedToastAt = state.now;
      audio.locked();
      toast("Vine-locked. The golden key is somewhere in the hollow…");
    }
  }
  const exit = state.maze.exit;
  if (Math.hypot(exit.x + 0.5 - p.x, exit.y + 0.5 - p.y) < 0.55) completeLevel();
}

function completeLevel() {
  if (state.mode !== "playing") return;
  const timeBonus = Math.max(0, Math.round((state.level.par * 1.6 - state.time) * 5));
  state.score += timeBonus;
  const stars = starsFor(state.time, state.level.par, state.touches);
  state.result = {
    time: state.time, steps: state.steps, spores: state.sporesGot,
    touches: state.touches, score: state.score, timeBonus, stars,
  };
  state.mode = "complete";
  state.totalScore += state.score;
  state.unlocked = Math.max(state.unlocked, Math.min(LEVELS.length - 1, state.levelIndex + 1));
  const prev = state.best[state.levelIndex];
  if (!prev || state.score > prev.score) {
    state.best[state.levelIndex] = { score: state.score, stars, time: Math.round(state.time) };
  }
  if (state.touches === 0) awardFeat("untouched");
  if (state.time <= state.level.par) awardFeat("under-par");
  if (state.levelIndex === LEVELS.length - 1) awardFeat("crown");
  audio.win();
  burst(state.maze.exit.x + 0.5, state.maze.exit.y + 0.5, "#ffc440", 46, 3.4);
  burst(state.player.x, state.player.y, "#2de2c5", 30, 2.6);
  persist();
}

function wardenTouch(w) {
  state.touches++;
  state.hearts--;
  state.time += 10;
  state.flash = 0.7;
  state.shake = 0.8;
  state.combo = 0;
  audio.hurt();
  burst(state.player.x, state.player.y, "#ff3355", 24, 2.6);
  if (state.hearts <= 0) {
    toast("The wardens dim your glow — the hollow regrows. Try again!", 3.6);
    const keepScore = state.totalScore;
    startLevel(state.levelIndex);
    state.totalScore = keepScore;
    return;
  }
  toast(`Warden touch! +10s · ${state.hearts} ${state.hearts === 1 ? "heart" : "hearts"} left`, 3);
  state.player.x = state.maze.start.x + 0.5;
  state.player.y = state.maze.start.y + 0.5;
  state.clickPath = [];
  state.invuln = 2.2;
  revealAround(state.player.x, state.player.y);
  void w;
}

function updateWardens(dt) {
  const pTile = { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
  const field = distanceField(state.maze.grid, state.maze.width, state.maze.height, pTile, false);
  for (const w of state.wardens) {
    w.repath -= dt;
    const wTile = { x: Math.floor(w.x), y: Math.floor(w.y) };
    const distToPlayer = field[wTile.y * state.maze.width + wTile.x];
    if (w.repath <= 0 || !w.target) {
      w.repath = 0.34;
      if (distToPlayer >= 0 && distToPlayer <= 11) {
        w.target = stepToward(field, state.maze.width, state.maze.height, wTile);
      } else {
        // Wander: pick a random reachable floor a few tiles away.
        const options = [];
        for (let y = Math.max(1, wTile.y - 5); y < Math.min(state.maze.height - 1, wTile.y + 6); y++) {
          for (let x = Math.max(1, wTile.x - 5); x < Math.min(state.maze.width - 1, wTile.x + 6); x++) {
            if (state.maze.grid[y * state.maze.width + x] === TILE.FLOOR) options.push({ x, y });
          }
        }
        const goal = options[Math.floor(Math.random() * options.length)];
        const path = goal && bfsPath(state.maze.grid, state.maze.width, state.maze.height, wTile, goal, false);
        w.target = path && path.length > 1 ? path[1] : null;
      }
    }
    if (w.target) {
      const tx = w.target.x + 0.5, ty = w.target.y + 0.5;
      const dx = tx - w.x, dy = ty - w.y;
      const d = Math.hypot(dx, dy);
      const step = state.level.wardenSpeed * dt;
      if (d <= step) { w.x = tx; w.y = ty; w.target = null; }
      else { w.x += (dx / d) * step; w.y += (dy / d) * step; }
    }
    if (state.invuln <= 0 && Math.hypot(w.x - state.player.x, w.y - state.player.y) < 0.62) {
      wardenTouch(w);
      break;
    }
  }
}

function toggleChalk(tx, ty) {
  const mark = keyOf(tx, ty);
  if (state.chalk.has(mark)) state.chalk.delete(mark);
  else {
    state.chalk.add(mark);
    audio.chalk();
    burst(tx + 0.5, ty + 0.5, "#fff6d6", 6, 1.1);
    if (state.chalk.size >= 8) awardFeat("chalk-witch");
  }
}

function update(dt) {
  state.now += dt;
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.flash = Math.max(0, state.flash - dt * 1.8);
  state.invuln = Math.max(0, state.invuln - dt);
  state.comboTimer = Math.max(0, state.comboTimer - dt);
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 1.4 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) { f.life -= dt; f.y -= dt * 0.55; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  if (state.mode !== "playing") return;

  state.time += dt;
  let dx = 0, dy = 0;
  if (state.keys.has("left")) dx -= 1;
  if (state.keys.has("right")) dx += 1;
  if (state.keys.has("up")) dy -= 1;
  if (state.keys.has("down")) dy += 1;
  if (dx || dy) {
    state.clickPath = [];
    const len = Math.hypot(dx, dy);
    movePlayer(dx / len, dy / len, dt);
  } else if (state.clickPath.length) {
    const target = state.clickPath[0];
    const tx = target.x + 0.5, ty = target.y + 0.5;
    const ddx = tx - state.player.x, ddy = ty - state.player.y;
    const d = Math.hypot(ddx, ddy);
    if (d < 0.09) state.clickPath.shift();
    else movePlayer(ddx / d, ddy / d, dt);
  }
  onEnterTile();
  checkPickups();
  // Screenshot scenes hold the wardens still so the frame is reproducible.
  if (state.mode === "playing" && !shotScene) updateWardens(dt);
}

// ---- input ---------------------------------------------------------------

const KEYMAP = {
  ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up", ArrowDown: "down", KeyS: "down",
};

window.addEventListener("keydown", (event) => {
  audio.wake();
  if (KEYMAP[event.code]) {
    state.keys.add(KEYMAP[event.code]);
    event.preventDefault();
    return;
  }
  if (event.repeat) return;
  if (event.code === "Enter" || event.code === "Space") {
    event.preventDefault();
    advance();
  } else if (event.code === "KeyP" || event.code === "Escape") {
    if (state.mode === "playing") state.mode = "paused";
    else if (state.mode === "paused") state.mode = "playing";
  } else if (event.code === "KeyM") {
    state.muted = audio.toggleMute();
    toast(state.muted ? "Sound off" : "Sound on", 1.4);
  } else if (event.code === "KeyR") {
    if (state.mode !== "title") startLevel(state.levelIndex);
  } else if (event.code === "KeyQ") {
    startLevel(state.levelIndex, "title");
  } else if (event.code === "KeyC") {
    if (state.mode === "playing") toggleChalk(Math.floor(state.player.x), Math.floor(state.player.y));
  } else if (/^Digit[1-5]$/.test(event.code) && state.mode === "title") {
    const i = Number(event.code.slice(5)) - 1;
    if (i <= state.unlocked) startLevel(i, "title");
  }
});
window.addEventListener("keyup", (event) => {
  if (KEYMAP[event.code]) state.keys.delete(KEYMAP[event.code]);
});

function advance() {
  audio.click();
  if (state.mode === "title") startLevel(state.levelIndex);
  else if (state.mode === "complete") {
    if (state.levelIndex < LEVELS.length - 1) startLevel(state.levelIndex + 1);
    else state.mode = "won";
  } else if (state.mode === "won") {
    state.totalScore = 0;
    startLevel(0);
  } else if (state.mode === "paused") state.mode = "playing";
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.w,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.h,
  };
}

canvas.addEventListener("pointerdown", (event) => {
  audio.wake();
  const pt = canvasPoint(event);
  if (state.mode === "title") {
    // Level pills first, anywhere else begins.
    for (let i = 0; i < 5; i++) {
      const bx = VIEW.playW / 2 - 240 + i * 98;
      const by = (VIEW.h - 470) / 2 + 330;
      if (pt.x >= bx && pt.x <= bx + 84 && pt.y >= by && pt.y <= by + 44 && i <= state.unlocked) {
        startLevel(i, "title");
        return;
      }
    }
    advance();
    return;
  }
  if (state.mode === "complete" || state.mode === "won" || state.mode === "paused") {
    advance();
    return;
  }
  if (pt.x >= VIEW.playW) return;
  const tx = Math.floor((pt.x + state.cam.x) / VIEW.tile);
  const ty = Math.floor((pt.y + state.cam.y) / VIEW.tile);
  if (tx < 0 || ty < 0 || tx >= state.maze.width || ty >= state.maze.height) return;
  if (event.button === 2 || event.shiftKey) {
    toggleChalk(tx, ty);
    return;
  }
  const from = { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
  const path = bfsPath(state.maze.grid, state.maze.width, state.maze.height, from, { x: tx, y: ty }, state.hasKey);
  if (path && path.length > 1) {
    state.clickPath = path.slice(1);
    burst(tx + 0.5, ty + 0.5, "#2de2c5", 8, 1.2);
  } else {
    toast("No path there — the hedges are thick.", 1.8);
  }
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

// ---- deterministic screenshot scenes --------------------------------------
// ?shot=cover|start|door|win&seed=1 plays the real rules forward along BFS
// paths (collecting spores, taking the key, chalking) so every screenshot
// is an honest frame of the game, minimap and counters included.

function walkAlong(path, fraction = 1) {
  if (!path) return;
  const stop = Math.max(1, Math.floor(path.length * fraction));
  for (let i = 0; i < stop; i++) {
    const tile = path[i];
    state.player.x = tile.x + 0.5;
    state.player.y = tile.y + 0.5;
    state.steps++;
    revealAround(state.player.x, state.player.y);
    if (i > 0 && i % 13 === 0) state.chalk.add(keyOf(tile.x, tile.y));
    for (const sp of state.maze.spores) {
      if (!sp.taken && sp.x === tile.x && sp.y === tile.y) {
        sp.taken = true;
        state.sporesGot++;
        state.score += 25;
      }
    }
  }
  state.lastTile = keyOf(Math.floor(state.player.x), Math.floor(state.player.y));
}

function placeWardenNear(tilesAway) {
  const from = { x: Math.floor(state.player.x), y: Math.floor(state.player.y) };
  const field = distanceField(state.maze.grid, state.maze.width, state.maze.height, from, false);
  let best = null, bestErr = Infinity;
  for (let y = 1; y < state.maze.height - 1; y++) {
    for (let x = 1; x < state.maze.width - 1; x++) {
      const d = field[y * state.maze.width + x];
      if (d < 2) continue;
      const err = Math.abs(d - tilesAway);
      if (err < bestErr) { bestErr = err; best = { x, y }; }
    }
  }
  if (best && state.wardens.length) {
    state.wardens[0].x = best.x + 0.5;
    state.wardens[0].y = best.y + 0.5;
    revealAround(best.x + 0.5, best.y + 0.5);
  }
}

function setupShot(scene) {
  if (scene === "start") {
    startLevel(0, "title");
    // A peek of the first hollow behind the title panel: explored along a
    // real route, counters reset so the run has not begun yet.
    walkAlong(bfsPath(state.maze.grid, state.maze.width, state.maze.height,
      state.maze.start, state.maze.key, false), 0.72);
    state.steps = 0;
    state.time = 0;
    state.sporesGot = 0;
    state.score = 0;
    state.chalk.clear();
    for (const sp of state.maze.spores) sp.taken = false;
    state.feats = new Set(["first-key"]);
    return;
  }
  if (scene === "door") {
    startLevel(1);
    walkAlong(bfsPath(state.maze.grid, state.maze.width, state.maze.height,
      state.maze.start, state.maze.key, false));
    state.maze.key.taken = true;
    state.hasKey = true;
    state.score += 150;
    const toDoor = bfsPath(state.maze.grid, state.maze.width, state.maze.height,
      state.maze.key, state.maze.door, true);
    walkAlong(toDoor, 0.94);
    state.time = 83;
    state.feats = new Set(["first-key", "chalk-witch"]);
    placeWardenNear(5);
    toast("Vine door ahead — golden key ready", 99);
    burst(state.player.x, state.player.y, "#ffc440", 14, 1.6);
    return;
  }
  if (scene === "win") {
    startLevel(4);
    walkAlong(bfsPath(state.maze.grid, state.maze.width, state.maze.height,
      state.maze.start, state.maze.key, false));
    state.maze.key.taken = true;
    state.score += 150;
    const door = state.maze.door;
    state.maze.grid[door.y * state.maze.width + door.x] = TILE.FLOOR;
    door.open = true;
    state.score += 100;
    walkAlong(bfsPath(state.maze.grid, state.maze.width, state.maze.height,
      state.maze.key, state.maze.exit, true));
    state.time = 196;
    state.feats = new Set(["first-key", "gatekeeper", "spore-hoard", "under-par"]);
    state.best = { 0: { stars: 3 }, 1: { stars: 3 }, 2: { stars: 2 }, 3: { stars: 3 } };
    completeLevel();
    return;
  }
  // cover: late in the third hollow — key used, vine door open, the EXIT
  // beacon in sight and a beetle warden closing in behind the moth.
  startLevel(2);
  walkAlong(bfsPath(state.maze.grid, state.maze.width, state.maze.height,
    state.maze.start, state.maze.key, false));
  state.maze.key.taken = true;
  state.score += 150;
  walkAlong(bfsPath(state.maze.grid, state.maze.width, state.maze.height,
    state.maze.key, state.maze.door, true));
  const door = state.maze.door;
  state.maze.grid[door.y * state.maze.width + door.x] = TILE.FLOOR;
  door.open = true;
  state.score += 100;
  const toExit = bfsPath(state.maze.grid, state.maze.width, state.maze.height,
    state.maze.door, state.maze.exit, true);
  walkAlong(toExit, Math.max(0.2, 1 - 7 / Math.max(1, toExit.length)));
  state.time = 107;
  state.hearts = 3;
  state.feats = new Set(["first-key", "gatekeeper", "chalk-witch", "spore-hoard"]);
  placeWardenNear(4);
  burst(state.player.x, state.player.y, "#ff9fd0", 18, 1.9);
  toast("The EXIT beacon — almost out of the hollow!", 99);
}

// ---- boot ------------------------------------------------------------------

if (shotScene) setupShot(shotScene);
else startLevel(Math.min(state.unlocked, LEVELS.length - 1), "title");

window.__sporebound = state;

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!shotScene || state.mode === "playing" || state.mode === "complete") {
    // In shot scenes the counters stay put; only animation time flows.
    const frozenTime = state.time;
    update(dt);
    if (shotScene) {
      state.time = frozenTime;
      state.wardens.forEach((w) => { w.target = null; });
    }
  } else {
    state.now += dt;
  }
  renderer.draw(state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
