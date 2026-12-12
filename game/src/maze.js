// Procedural maze growing: a recursive-backtracker labyrinth over cells,
// braided with a few loops so a wrong turn is a detour, not a death sentence.
// Tiles are the playable grid: 0 floor, 1 mushroom-hedge wall, 2 vine door.

import { makeRng } from "./rng.js";

export const TILE = { FLOOR: 0, WALL: 1, DOOR: 2 };
export const DIRS = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
];

export const keyOf = (x, y) => `${x},${y}`;
export const cellTile = (cx, cy) => ({ x: cx * 2 + 1, y: cy * 2 + 1 });

export function generateMaze(level, seedText) {
  const rng = makeRng(seedText);
  const { cols, rows } = level;
  const width = cols * 2 + 1;
  const height = rows * 2 + 1;
  const grid = new Uint8Array(width * height).fill(TILE.WALL);
  const at = (x, y) => grid[y * width + x];
  const set = (x, y, v) => { grid[y * width + x] = v; };

  // Carve cells with an iterative backtracker.
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: rows - 1 }];
  visited[(rows - 1) * cols] = 1;
  set(1, rows * 2 - 1, TILE.FLOOR);
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ x: cur.x + d.x, y: cur.y + d.y, d }))
      .filter((n) => n.x >= 0 && n.y >= 0 && n.x < cols && n.y < rows && !visited[n.y * cols + n.x]);
    if (!options.length) { stack.pop(); continue; }
    const next = rng.pick(options);
    set(cur.x * 2 + 1 + next.d.x, cur.y * 2 + 1 + next.d.y, TILE.FLOOR);
    set(next.x * 2 + 1, next.y * 2 + 1, TILE.FLOOR);
    visited[next.y * cols + next.x] = 1;
    stack.push({ x: next.x, y: next.y });
  }

  // Braid: knock through some hedges to make loops worth choosing between.
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      for (const d of [{ x: 1, y: 0 }, { x: 0, y: 1 }]) {
        const nx = cx + d.x, ny = cy + d.y;
        if (nx >= cols || ny >= rows) continue;
        const wx = cx * 2 + 1 + d.x, wy = cy * 2 + 1 + d.y;
        if (at(wx, wy) === TILE.WALL && rng.chance(level.braid)) set(wx, wy, TILE.FLOOR);
      }
    }
  }

  const startCell = { x: 0, y: rows - 1 };
  const exitCell = { x: cols - 1, y: 0 };
  const start = cellTile(startCell.x, startCell.y);
  const exit = cellTile(exitCell.x, exitCell.y);

  // The solution path decides where the locked door grows: late enough that
  // the key hunt matters, early enough that the gate still feels earned.
  const solution = bfsPath(grid, width, height, start, exit, true) || [];
  const doorIndex = Math.max(2, Math.floor(solution.length * 0.68));
  const doorTile = solution[doorIndex] && solution[doorIndex].x % 2 + solution[doorIndex].y % 2 === 1
    ? solution[doorIndex]
    : solution.find((p, i) => i > doorIndex && (p.x % 2 + p.y % 2) === 1) || solution[doorIndex];
  if (doorTile) set(doorTile.x, doorTile.y, TILE.DOOR);

  // Key: a far dead end reachable without crossing the door.
  const reach = distanceField(grid, width, height, start, false);
  let keyCell = null, keyScore = -1;
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      if ((cx === startCell.x && cy === startCell.y) || (cx === exitCell.x && cy === exitCell.y)) continue;
      const t = cellTile(cx, cy);
      const dist = reach[t.y * width + t.x];
      if (dist < 0) continue;
      const open = DIRS.filter((d) => at(t.x + d.x, t.y + d.y) !== TILE.WALL).length;
      const score = dist + (open === 1 ? 26 : 0) + rng.range(0, 9);
      if (score > keyScore) { keyScore = score; keyCell = t; }
    }
  }

  // Spores: score scattered on cell floors, a little denser far from start.
  const sporeSpots = [];
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const t = cellTile(cx, cy);
      if ((t.x === start.x && t.y === start.y) || (t.x === exit.x && t.y === exit.y)) continue;
      if (keyCell && t.x === keyCell.x && t.y === keyCell.y) continue;
      sporeSpots.push(t);
    }
  }
  const spores = rng.shuffle(sporeSpots).slice(0, level.spores)
    .map((t) => ({ x: t.x, y: t.y, taken: false, hue: rng.pick([322, 168, 46, 196]) }));

  // Wardens wake far from the moth, spread across the hollow.
  const farCells = sporeSpots
    .map((t) => ({ t, d: reach[t.y * width + t.x] }))
    .filter((c) => c.d > (cols + rows) * 0.9)
    .sort((a, b) => b.d - a.d);
  const wardens = [];
  for (const cand of farCells) {
    if (wardens.length >= level.wardens) break;
    if (wardens.every((w) => Math.abs(w.x - cand.t.x) + Math.abs(w.y - cand.t.y) > 9)) {
      wardens.push({ x: cand.t.x, y: cand.t.y });
    }
  }
  while (wardens.length < level.wardens && farCells.length) {
    wardens.push(farCells[wardens.length % farCells.length].t);
  }

  return {
    grid, width, height, cols, rows, start, exit,
    door: doorTile ? { x: doorTile.x, y: doorTile.y, open: false } : null,
    key: keyCell ? { x: keyCell.x, y: keyCell.y, taken: false } : null,
    spores, wardenSpawns: wardens, solutionLength: solution.length,
  };
}

export function passable(grid, width, height, x, y, throughDoor) {
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  const v = grid[y * width + x];
  return v === TILE.FLOOR || (throughDoor && v === TILE.DOOR);
}

// Breadth-first shortest path over tiles; returns tile list or null.
export function bfsPath(grid, width, height, from, to, throughDoor) {
  if (from.x === to.x && from.y === to.y) return [{ ...from }];
  const prev = new Int32Array(width * height).fill(-2);
  const queue = [from.y * width + from.x];
  prev[queue[0]] = -1;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % width, cy = Math.floor(cur / width);
    for (const d of DIRS) {
      const nx = cx + d.x, ny = cy + d.y;
      if (!passable(grid, width, height, nx, ny, throughDoor)) continue;
      const ni = ny * width + nx;
      if (prev[ni] !== -2) continue;
      prev[ni] = cur;
      if (nx === to.x && ny === to.y) {
        const path = [];
        for (let at = ni; at !== -1; at = prev[at]) {
          path.push({ x: at % width, y: Math.floor(at / width) });
        }
        return path.reverse();
      }
      queue.push(ni);
    }
  }
  return null;
}

// Distance from one tile to everywhere: warden brains and key placement.
export function distanceField(grid, width, height, from, throughDoor) {
  const dist = new Int32Array(width * height).fill(-1);
  const queue = [from.y * width + from.x];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const cx = cur % width, cy = Math.floor(cur / width);
    for (const d of DIRS) {
      const nx = cx + d.x, ny = cy + d.y;
      if (!passable(grid, width, height, nx, ny, throughDoor)) continue;
      const ni = ny * width + nx;
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      queue.push(ni);
    }
  }
  return dist;
}

// The next tile a hunter should step to, downhill on the distance field.
export function stepToward(dist, width, height, pos) {
  let best = null, bestDist = Infinity;
  for (const d of DIRS) {
    const nx = pos.x + d.x, ny = pos.y + d.y;
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
    const v = dist[ny * width + nx];
    if (v >= 0 && v < bestDist) { bestDist = v; best = { x: nx, y: ny }; }
  }
  return best;
}
