// The five hollows of Sporebound Hollow, smallest first. Each one is a
// seeded procedural maze; size, wardens, fog and par all tighten as you go.

export const LEVELS = [
  {
    name: "I · Dewcap Hollow",
    cols: 13, rows: 9, wardens: 1, spores: 26, par: 75,
    sight: 6.2, braid: 0.16, wardenSpeed: 1.55,
    hint: "Find the golden key, then follow the beacon to the gate.",
  },
  {
    name: "II · Velvet Gills",
    cols: 17, rows: 11, wardens: 2, spores: 34, par: 110,
    sight: 5.8, braid: 0.13, wardenSpeed: 1.75,
    hint: "Beetle wardens hunt by glow. A touch costs 10 seconds.",
  },
  {
    name: "III · The Mycelium Choir",
    cols: 21, rows: 13, wardens: 2, spores: 44, par: 150,
    sight: 5.4, braid: 0.11, wardenSpeed: 1.95,
    hint: "Chalk dead ends with C so the hollow cannot fool you twice.",
  },
  {
    name: "IV · Amberroot Deep",
    cols: 25, rows: 15, wardens: 3, spores: 54, par: 195,
    sight: 5.0, braid: 0.09, wardenSpeed: 2.1,
    hint: "Click a corridor and the moth will pathfind there itself.",
  },
  {
    name: "V · The Crown Cap",
    cols: 29, rows: 17, wardens: 4, spores: 66, par: 250,
    sight: 4.7, braid: 0.08, wardenSpeed: 2.3,
    hint: "The last gate. Every spore is score; every second is pride.",
  },
];

// Feats are earned once, kept in localStorage, and shown in the sidebar.
export const FEATS = [
  { id: "first-key", label: "First Key", detail: "Pick up a golden key" },
  { id: "gatekeeper", label: "Gatekeeper", detail: "Open a vine-locked door" },
  { id: "spore-hoard", label: "Spore Hoard", detail: "Gather 25 spores in one hollow" },
  { id: "chalk-witch", label: "Chalk Witch", detail: "Leave 8 chalk marks in one run" },
  { id: "untouched", label: "Untouched", detail: "Clear a hollow with no warden touch" },
  { id: "under-par", label: "Under Par", detail: "Beat a hollow's par time" },
  { id: "crown", label: "Crown of Caps", detail: "Escape the Crown Cap" },
];

export function starsFor(seconds, par, touches) {
  if (seconds <= par && touches === 0) return 3;
  if (seconds <= par * 1.45) return 2;
  return 1;
}

export function formatClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(whole / 60)).padStart(2, "0");
  const ss = String(whole % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}
