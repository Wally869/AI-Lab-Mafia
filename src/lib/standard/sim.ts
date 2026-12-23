/** Scaling Laws: pure rules. No DOM, no clock: time arrives as seconds. */
import {
  BREAKTHROUGHS, CASH_PER_COMPUTE, CLICK_CASH, COST_GROWTH, CRUNCH, DATA, DECISIONS, HARDWARE, MILESTONES, MODEL_CASH_MULT,
  MODEL_RESEARCH_MULT, MODELS, OFFLINE, PLANTS, POWER, PROGRAMS, PROJECTS, PUBLISH, RESEARCH_PER_COMPUTE, SOURCES, TRUST,
  type Answer, type Machine,
} from './data';

/** The three shops. The names are also the fields that count what is owned. */
export type Shop = 'owned' | 'sources' | 'plants';
export const SHOPS: Record<Shop, Machine[]> = { owned: HARDWARE, sources: SOURCES, plants: PLANTS };

export interface LabState {
  cash: number;
  research: number;
  data: number;
  /** Data the crawlers have taken from the internet. */
  scraped: number;
  /** 0 to 100. */
  trust: number;
  /** Public programs paid for. */
  programs: number;
  /** Answers to decisions, by model. */
  answers: Record<number, number>;
  owned: number[];
  sources: number[];
  plants: number[];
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
    cash: 0, research: 0, data: 0, scraped: 0, trust: TRUST.start, programs: 0, answers: {},
    owned: HARDWARE.map(() => 0), sources: SOURCES.map(() => 0), plants: PLANTS.map(() => 0), model: 1, serve: 100, projects: [], crunchLeft: 0, crunchCooldown: 0,
    runResearch: 0, runSeconds: 0, citations: 0, spent: 0, breakthroughs: [], autoBuy: true, papers: 0, bestModel: 1,
    seconds: 0, finishedAt: null,
  };
}

/** Read a save, or null when it is not one. Missing fields get defaults. */
export function parseLab(raw: unknown): LabState | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = { ...newLab(), ...(raw as Partial<LabState>) };
  if (![s.cash, s.research, s.citations, s.model, s.data, s.trust].every(Number.isFinite)) return null;
  for (const shop of Object.keys(SHOPS) as Shop[]) {
    if (!Array.isArray(s[shop])) return null;
    s[shop] = SHOPS[shop].map((_, i) => s[shop][i] ?? 0);
  }
  if (!s.answers || typeof s.answers !== 'object') return null;
  s.model = Math.min(MODELS.length, Math.max(1, Math.floor(s.model)));
  // Saves from before power existed must not go dark: they get the reactors they would need.
  if (!('plants' in raw)) s.plants[2] = Math.ceil(Math.max(0, powerUse(s) - POWER.grid) / PLANTS[2].power);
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

export const powerUse = (s: LabState): number => HARDWARE.reduce((sum, h, i) => sum + h.power * s.owned[i], 0);
export const powerCap = (s: LabState): number => PLANTS.reduce((sum, p, i) => sum + p.power * s.plants[i], POWER.grid);
/** Share of the hardware that has power, 0 to 1. The limit starts with the power shop. */
export const powered = (s: LabState): number => (s.model < POWER.model ? 1 : Math.min(1, powerCap(s) / Math.max(1, powerUse(s))));
export const compute = (s: LabState): number => HARDWARE.reduce((sum, _, i) => sum + hardwareCompute(s, i), 0) * powered(s);

const answered = (s: LabState): Answer[] => DECISIONS.filter((d) => d.model in s.answers).map((d) => d.answers[s.answers[d.model]]);
const answerMult = (s: LabState, key: 'cash' | 'research' | 'data'): number => answered(s).reduce((m, a) => m * (a[key] ?? 1), 1);
export const openDecision = (s: LabState) => DECISIONS.find((d) => s.model >= d.model && !(d.model in s.answers)) ?? null;

export const internetLeft = (s: LabState): number => Math.max(0, DATA.internet - s.scraped);
export const sourceData = (s: LabState, i: number): number => s.sources[i] * SOURCES[i].data * milestoneMult(s.sources[i]) * answerMult(s, 'data');
export const dataRate = (s: LabState): number => SOURCES.reduce((sum, _, i) => sum + (i === 0 && internetLeft(s) <= 0 ? 0 : sourceData(s, i)), 0);

/** Where public trust is heading. */
export function trustTarget(s: LabState): number {
  const machines = (['sources', 'plants'] as const).flatMap((shop) =>
    (shop === 'sources' ? SOURCES : PLANTS).map((m, i) => Math.max(-TRUST.maxPerMachine, m.trust * s[shop][i])));
  const total = TRUST.start - TRUST.perModel * Math.max(0, s.model - TRUST.model + 1) + s.programs * PROGRAMS.gain
    + machines.reduce((a, b) => a + b, 0) + answered(s).reduce((a, x) => a + (x.trust ?? 0), 0);
  return Math.min(100, Math.max(0, total));
}
/** Cash multiplier: ×0.5 at zero trust, ×1.5 at full trust. */
export const trustMult = (s: LabState): number => (s.model < TRUST.model ? 1 : 0.5 + s.trust / 100);

export const citationMult = (s: LabState): number => 1 + s.citations * PUBLISH.bonusPerCitation;
const globalMult = (s: LabState): number =>
  citationMult(s) * (s.crunchLeft > 0 ? CRUNCH.mult : 1) * (has(s, 'b9') ? 3 : 1);

export function cashRate(s: LabState): number {
  const mult = pick(s, { p3: 1.5, p6: 2, p9: 2, p13: 3, p17: 4 }) * MODEL_CASH_MULT ** (s.model - 1) * trustMult(s) * answerMult(s, 'cash');
  return (compute(s) * s.serve * CASH_PER_COMPUTE * mult * globalMult(s)) / 100;
}
export function researchRate(s: LabState): number {
  const mult = pick(s, { p4: 2, p8: 2, p11: 2.5, p15: 3, b5: 2 }) * MODEL_RESEARCH_MULT ** (s.model - 1) * answerMult(s, 'research');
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

export const unitCost = (s: LabState, shop: Shop, i: number, n = 1): number =>
  (SHOPS[shop][i].cost * COST_GROWTH ** s[shop][i] * (COST_GROWTH ** n - 1)) / (COST_GROWTH - 1);

/** How many the player can pay for right now. */
export function affordable(s: LabState, shop: Shop, i: number): number {
  const n = Math.floor(Math.log(1 + (s.cash * (COST_GROWTH - 1)) / unitCost(s, shop, i)) / Math.log(COST_GROWTH));
  // The logarithm can round up by one at exact prices.
  return n > 0 && unitCost(s, shop, i, n) > s.cash ? n - 1 : Math.max(0, n);
}

export const isOpen = (s: LabState, shop: Shop, i: number): boolean => s.model >= SHOPS[shop][i].model || s[shop][i] > 0;

export function buy(s: LabState, shop: Shop, i: number, n = 1): boolean {
  const cost = unitCost(s, shop, i, n);
  if (n < 1 || !isOpen(s, shop, i) || s.cash < cost) return false;
  s.cash -= cost;
  s[shop][i] += n;
  return true;
}

export const programCost = (s: LabState): number | null => (s.programs < PROGRAMS.names.length ? PROGRAMS.cost * PROGRAMS.growth ** s.programs : null);

export function buyProgram(s: LabState): boolean {
  const cost = programCost(s);
  if (cost === null || s.model < TRUST.model || s.cash < cost) return false;
  s.cash -= cost;
  s.programs += 1;
  return true;
}

export function decide(s: LabState, choice: number): boolean {
  const d = openDecision(s);
  if (!d || !(choice in d.answers)) return false;
  s.answers[d.model] = choice;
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

export function canTrain(s: LabState): boolean {
  const next = nextModel(s);
  return next !== null && s.research >= next.research && s.data >= next.data;
}

export function trainModel(s: LabState): boolean {
  const next = nextModel(s);
  if (!next || !canTrain(s)) return false;
  s.research -= next.research;
  s.data -= next.data;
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
  // Everything starts over, except what publishing is for.
  const { citations, spent, breakthroughs, autoBuy, papers, bestModel, seconds, finishedAt, serve } = s;
  Object.assign(s, newLab(), { citations: citations + gained, papers: papers + 1, spent, breakthroughs, autoBuy, bestModel, seconds, finishedAt, serve });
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
  const crawl = Math.min(internetLeft(s), sourceData(s, 0) * seconds * rate);
  s.scraped += crawl;
  s.data += crawl;
  for (let i = 1; i < SOURCES.length; i++) s.data += sourceData(s, i) * seconds * rate;
  s.trust += (trustTarget(s) - s.trust) * (1 - Math.exp(-seconds / TRUST.drift));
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

/** Buys the best value among what costs under a tenth of the cash. Fixes power first, then data. */
function autoBuy(s: LabState): void {
  const next = nextModel(s);
  if (powered(s) < 1 && buyBest(s, 'plants')) return;
  if (next && s.data < next.data && buyBest(s, 'sources')) return;
  buyBest(s, 'owned');
}
export function buyBest(s: LabState, shop: Shop, limit = 0.1): boolean {
  let best = -1;
  let value = 0;
  for (let i = 0; i < SHOPS[shop].length; i++) {
    const cost = unitCost(s, shop, i);
    if (!isOpen(s, shop, i) || cost > s.cash * limit) continue;
    const v = (shop === 'owned' ? HARDWARE[i].compute : shop === 'plants' ? PLANTS[i].power : i === 0 && internetLeft(s) <= 0 ? 0 : SOURCES[i].data) / cost;
    if (v > value) [best, value] = [i, v];
  }
  return best >= 0 && buy(s, shop, best);
}

/** Earnings for a closed tab. Returns what was gained. */
export function away(s: LabState, seconds: number): { cash: number; research: number; data: number; seconds: number } {
  const night = has(s, 'b4');
  const t = Math.min(Math.max(0, seconds), (night ? OFFLINE.nightHours : OFFLINE.hours) * 3600);
  s.crunchLeft = 0;
  s.crunchCooldown = Math.max(0, s.crunchCooldown - seconds);
  const before = { cash: s.cash, research: s.research, data: s.data };
  earn(s, t, night ? OFFLINE.nightRate : OFFLINE.rate);
  return { cash: s.cash - before.cash, research: s.research - before.research, data: s.data - before.data, seconds: t };
}
