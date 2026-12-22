/** Scaling Laws: pure rules. No DOM, no clock: time arrives as seconds. */
import {
  BREAKTHROUGHS, CASH_PER_COMPUTE, CLICK_CASH, COST_GROWTH, CRUNCH, HARDWARE, MILESTONES, MODEL_CASH_MULT,
  MODEL_RESEARCH_MULT, MODELS, OFFLINE, PROJECTS, PUBLISH, RESEARCH_PER_COMPUTE,
} from './data';

export interface LabState {
  cash: number;
  research: number;
  owned: number[];
  /** 1-based index into MODELS. */
  model: number;
  /** Share of compute that serves customers, 0 to 100. */
  serve: number;
  projects: string[];
  crunchLeft: number;
  crunchCooldown: number;
  runResearch: number;
  runSeconds: number;
  /** Kept through publishing. */
  citations: number;
  spent: number;
  breakthroughs: string[];
  autoBuy: boolean;
  papers: number;
  bestModel: number;
  seconds: number;
  /** Seconds played when AGI arrived, or null. */
  finishedAt: number | null;
}

const has = (s: LabState, id: string): boolean => s.projects.includes(id) || s.breakthroughs.includes(id);
const pick = (s: LabState, table: Record<string, number>): number =>
  Object.entries(table).reduce((m, [id, x]) => (has(s, id) ? m * x : m), 1);

export function newLab(): LabState {
  return {
    cash: 0, research: 0, owned: HARDWARE.map(() => 0), model: 1, serve: 100, projects: [], crunchLeft: 0, crunchCooldown: 0,
    runResearch: 0, runSeconds: 0, citations: 0, spent: 0, breakthroughs: [], autoBuy: true, papers: 0, bestModel: 1,
    seconds: 0, finishedAt: null,
  };
}

/** Read a save, or null when it is not one. Missing fields get defaults. */
export function parseLab(raw: unknown): LabState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = { ...newLab(), ...(raw as Partial<LabState>) };
  if (![s.cash, s.research, s.citations, s.model].every(Number.isFinite) || !Array.isArray(s.owned)) return null;
  s.owned = HARDWARE.map((_, i) => s.owned[i] ?? 0);
  s.model = Math.min(MODELS.length, Math.max(1, Math.floor(s.model)));
  return s;
}

// ---------- output ----------

const HARDWARE_PROJECT: Record<number, [string, number]> = {
  0: ['p2', 3], 1: ['p5', 3], 2: ['p7', 3], 3: ['p10', 4], 4: ['p12', 4], 5: ['p14', 5], 6: ['p16', 5],
};

export function milestoneMult(count: number): number {
  return 2 ** MILESTONES.filter((m) => count >= m).length;
}
export const nextMilestone = (count: number): number | null => MILESTONES.find((m) => m > count) ?? null;

export function hardwareCompute(s: LabState, i: number): number {
  const [id, x] = HARDWARE_PROJECT[i] ?? ['', 1];
  return s.owned[i] * HARDWARE[i].compute * milestoneMult(s.owned[i]) * (has(s, id) ? x : 1);
}
export const compute = (s: LabState): number => HARDWARE.reduce((sum, _, i) => sum + hardwareCompute(s, i), 0);

export const citationMult = (s: LabState): number => 1 + s.citations * PUBLISH.bonusPerCitation;
const globalMult = (s: LabState): number =>
  citationMult(s) * (s.crunchLeft > 0 ? CRUNCH.mult : 1) * (has(s, 'b9') ? 3 : 1);

export function cashRate(s: LabState): number {
  const mult = pick(s, { p3: 1.5, p6: 2, p9: 2, p13: 3, p17: 4 }) * MODEL_CASH_MULT ** (s.model - 1);
  return (compute(s) * s.serve * CASH_PER_COMPUTE * mult * globalMult(s)) / 100;
}
export function researchRate(s: LabState): number {
  const mult = pick(s, { p4: 2, p8: 2, p11: 2.5, p15: 3, b5: 2 }) * MODEL_RESEARCH_MULT ** (s.model - 1);
  return (compute(s) * (100 - s.serve) * RESEARCH_PER_COMPUTE * mult * globalMult(s)) / 100;
}
export function clickValue(s: LabState): number {
  const base = CLICK_CASH * (has(s, 'p1') ? 3 : 1) * MODEL_CASH_MULT ** (s.model - 1) * globalMult(s);
  return base + (has(s, 'b1') ? cashRate(s) * 0.05 : 0);
}

// ---------- actions ----------

export function answer(s: LabState): void {
  s.cash += clickValue(s);
}

export const hardwareCost = (s: LabState, i: number, n = 1): number =>
  (HARDWARE[i].cost * COST_GROWTH ** s.owned[i] * (COST_GROWTH ** n - 1)) / (COST_GROWTH - 1);

/** How many the player can pay for right now. */
export function affordable(s: LabState, i: number): number {
  const n = Math.floor(Math.log(1 + (s.cash * (COST_GROWTH - 1)) / (HARDWARE[i].cost * COST_GROWTH ** s.owned[i])) / Math.log(COST_GROWTH));
  // The logarithm can round up by one at exact prices.
  return n > 0 && hardwareCost(s, i, n) > s.cash ? n - 1 : Math.max(0, n);
}

export const hardwareOpen = (s: LabState, i: number): boolean => s.model >= HARDWARE[i].model || s.owned[i] > 0;

export function buyHardware(s: LabState, i: number, n = 1): boolean {
  const cost = hardwareCost(s, i, n);
  if (n < 1 || !hardwareOpen(s, i) || s.cash < cost) return false;
  s.cash -= cost;
  s.owned[i] += n;
  return true;
}

export const openProjects = (s: LabState) => PROJECTS.filter((p) => s.model >= p.model && !s.projects.includes(p.id));

export function buyProject(s: LabState, id: string): boolean {
  const p = openProjects(s).find((x) => x.id === id);
  if (!p || s.cash < p.cost) return false;
  s.cash -= p.cost;
  s.projects.push(id);
  return true;
}

export const nextModel = (s: LabState) => MODELS[s.model] ?? null;

export function trainModel(s: LabState): boolean {
  const next = nextModel(s);
  if (!next || s.research < next.research) return false;
  s.research -= next.research;
  s.model += 1;
  s.bestModel = Math.max(s.bestModel, s.model);
  if (s.model === MODELS.length && s.finishedAt === null) s.finishedAt = Math.floor(s.seconds);
  return true;
}

export const canCrunch = (s: LabState): boolean => s.model >= CRUNCH.minModel && s.crunchCooldown <= 0;
export const crunchSeconds = (s: LabState): number => CRUNCH.seconds * (has(s, 'b7') ? 2 : 1);

export function crunch(s: LabState): boolean {
  if (!canCrunch(s)) return false;
  s.crunchLeft = crunchSeconds(s);
  s.crunchCooldown = CRUNCH.cooldown;
  return true;
}

// ---------- publishing (prestige) ----------

export function citationsFor(s: LabState): number {
  if (s.model < PUBLISH.minModel) return 0;
  return Math.floor(PUBLISH.scale * Math.max(1, s.runResearch / PUBLISH.researchBase) ** PUBLISH.exponent);
}

export function publish(s: LabState): boolean {
  const gained = citationsFor(s);
  if (gained < 1) return false;
  const fresh = newLab();
  Object.assign(s, {
    cash: 0, research: 0, owned: fresh.owned, model: 1, projects: [], crunchLeft: 0, crunchCooldown: 0, runResearch: 0, runSeconds: 0,
    citations: s.citations + gained, papers: s.papers + 1,
  });
  applyWarmStart(s);
  return true;
}

function applyWarmStart(s: LabState): void {
  if (!has(s, 'b2')) return;
  s.owned[0] = Math.max(s.owned[0], 10);
  s.owned[1] = Math.max(s.owned[1], 5);
  s.model = Math.max(s.model, 2);
}

export const citationsLeft = (s: LabState): number => s.citations - s.spent;

export function buyBreakthrough(s: LabState, id: string): boolean {
  const b = BREAKTHROUGHS.find((x) => x.id === id);
  if (!b || s.breakthroughs.includes(id) || citationsLeft(s) < b.cost) return false;
  s.spent += b.cost;
  s.breakthroughs.push(id);
  if (id === 'b2') applyWarmStart(s);
  return true;
}

// ---------- time ----------

function earn(s: LabState, seconds: number, rate = 1): void {
  s.cash += cashRate(s) * seconds * rate;
  const r = researchRate(s) * seconds * rate;
  s.research += r;
  s.runResearch += r;
}

export function step(s: LabState, dt: number): void {
  earn(s, dt);
  if (has(s, 'b6')) s.cash += clickValue(s) * 5 * dt;
  s.seconds += dt;
  s.runSeconds += dt;
  s.crunchLeft = Math.max(0, s.crunchLeft - dt);
  s.crunchCooldown = Math.max(0, s.crunchCooldown - dt);
  if (has(s, 'b3') && s.autoBuy) autoBuy(s);
  // AGI is the ending: the player always presses that button.
  if (has(s, 'b8') && s.model < MODELS.length - 1) trainModel(s);
}

/** Buys the best compute per dollar among what costs under a tenth of the cash. */
function autoBuy(s: LabState): void {
  let best = -1;
  let value = 0;
  for (let i = 0; i < HARDWARE.length; i++) {
    const cost = hardwareCost(s, i);
    if (!hardwareOpen(s, i) || cost > s.cash / 10) continue;
    const v = HARDWARE[i].compute / cost;
    if (v > value) [best, value] = [i, v];
  }
  if (best >= 0) buyHardware(s, best);
}

/** Earnings for a closed tab. Returns what was gained. */
export function away(s: LabState, seconds: number): { cash: number; research: number; seconds: number } {
  const night = has(s, 'b4');
  const t = Math.min(Math.max(0, seconds), (night ? OFFLINE.nightHours : OFFLINE.hours) * 3600);
  s.crunchLeft = 0;
  s.crunchCooldown = Math.max(0, s.crunchCooldown - seconds);
  const before = { cash: s.cash, research: s.research };
  earn(s, t, night ? OFFLINE.nightRate : OFFLINE.rate);
  return { cash: s.cash - before.cash, research: s.research - before.research, seconds: t };
}
