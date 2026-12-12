// Screenshot + smoke test for Sporebound Hollow.
// Serves game/ locally, drives headless Chromium through the deterministic
// ?shot= scenes, and verifies: no console errors, no external requests,
// and the moth actually moves under keyboard and mouse pathfinding.
import { spawn } from "node:child_process";
import { readdirSync, existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const PORT = 8123;
const CHROME = "/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";

async function loadPlaywright() {
  try {
    return await import("playwright-core");
  } catch { /* fall through to the npx cache */ }
  const cache = join(homedir(), ".npm", "_npx");
  for (const entry of readdirSync(cache)) {
    const candidate = join(cache, entry, "node_modules", "playwright-core", "index.mjs");
    if (existsSync(candidate)) return import(pathToFileURL(candidate).href);
  }
  throw new Error("playwright-core not found (npm i -D playwright-core)");
}

const server = spawn("node", ["serve.ts", "--port", String(PORT)], { cwd: here, stdio: "pipe" });
await new Promise((resolve) => server.stdout.once("data", resolve));

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const problems = [];
page.on("console", (msg) => {
  if (msg.type() === "error") problems.push(`console: ${msg.text()}`);
});
page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
page.on("request", (req) => {
  if (!req.url().startsWith(`http://localhost:${PORT}`) && !req.url().startsWith("data:")) {
    problems.push(`external request: ${req.url()}`);
  }
});

const scenes = [
  ["cover", "01-cover.jpg", 6],
  ["start", "02-start.jpg", 1],
  ["door", "03-vine-door.jpg", 1],
  ["win", "04-hollow-escaped.jpg", 1],
];
for (const [scene, file, seed] of scenes) {
  await page.goto(`http://localhost:${PORT}/?shot=${scene}&seed=${seed}`, { waitUntil: "load" });
  await page.waitForTimeout(900);
  const out = join(here, "screenshots", file);
  await page.screenshot({ path: out, type: "jpeg", quality: 87 });
  console.log(`${file}: ${statSync(out).size} bytes`);
}

// Playable check: start a run, flutter with keys, then click-pathfind.
await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load" });
await page.waitForTimeout(400);
await page.keyboard.press("Enter");
await page.waitForTimeout(200);
const before = await page.evaluate(() => ({ x: window.__sporebound.player.x, y: window.__sporebound.player.y, mode: window.__sporebound.mode }));
for (const key of ["ArrowUp", "ArrowRight", "ArrowUp", "ArrowLeft"]) {
  await page.keyboard.down(key);
  await page.waitForTimeout(650);
  await page.keyboard.up(key);
}
await page.mouse.click(430, 300);
await page.waitForTimeout(1600);
const after = await page.evaluate(() => ({
  x: window.__sporebound.player.x, y: window.__sporebound.player.y,
  steps: window.__sporebound.steps, time: window.__sporebound.time,
  explored: window.__sporebound.explored.size, mode: window.__sporebound.mode,
}));
console.log("playtest before:", JSON.stringify(before));
console.log("playtest after: ", JSON.stringify(after));
if (after.mode !== "playing" || after.steps < 3 || after.explored < 40) {
  problems.push("playtest: moth did not move/explore as expected");
}

await browser.close();
server.kill();
if (problems.length) {
  console.error("PROBLEMS:\n" + problems.join("\n"));
  process.exit(1);
}
console.log("OK: 0 console errors, 0 external requests, game playable");
