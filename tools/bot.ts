/** Headless players for balance checks. Seeded, so results are repeatable. */
import { AGI_RUN, BUILDINGS, STRUCTURAL, TIERS, TRAIN_RUNS } from '../src/lib/game/constants';
import { acquisitionCost, agiLeader, canAcquire, demand, moneyUnit, techCost, effectiveCompute, netCashFlow, prCost, revenue, totalCompute, opInfluenceCost } from '../src/lib/game/helpers';
import { leakSize } from '../src/lib/game/effects';
import { newMeta } from '../src/lib/game/meta';
import { canPick, eventById, optionPrice, type EventOption } from '../src/lib/game/events';
import { canFeud, resolveFeud } from '../src/lib/game/world';
import { blockCost, blockPlot, canRaise, blackmail, canBlackmail, raiseBid, traceCost, tracePlot, walkAway } from '../src/lib/game/rivalry';
import { answerPrompt, buyBuilding, buyScience, buyStructural, buyTech, createGame, resolveEvent, runOp, sellCompany, startTraining, tick } from '../src/lib/game/sim';
import type { Effect, FeudChoice, GameState, OpKey, PerkKey, TechKey } from '../src/lib/game/types';

let seed = 1;
Math.random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const setSeed = (n: number) => { seed = n * 7919 + 13; };

export interface Policy {
  /** Prompts answered per second, and for how long. */
  cps: number; clickUntil: number;
  researchers: number; lobbyists: number;
  /** Compute bought relative to demand. */
  over: number;
  price: number;
  ops: OpKey[];
  sabAt: number; bribeAt: number; heatCap: number;
  opsec: boolean; capture: boolean; cartel: boolean; papers: boolean; train: boolean;
  optimize: number; blitzFrac: number;
  defend: 'ignore' | 'block' | 'blackmail';
  /** Come clean with this many secrets. The final run waits for heat below runHeat. */
  confessAt: number; runHeat: number;
  /** Smear only with this much proof. */
  proofAt: number;
  perks: PerkKey[];
  /** Research upgrades to buy, as levels. */
  tech: Record<TechKey, number>;
  /** 'think': hurt the leader, collect proof on the leader, else stay out. */
  feud: FeudChoice | 'think';
  /** Answer events by expected value, or let them time out. */
  events: 'think' | 'ignore';
}

export const BASE: Policy = {
  cps: 3, clickUntil: 120, researchers: 4, lobbyists: 5, over: 1.5, price: 50, ops: ['sab'], sabAt: 60, bribeAt: 50, heatCap: 60,
  opsec: true, capture: true, cartel: true, papers: true, train: true, optimize: 6, blitzFrac: 0.15, defend: 'block', confessAt: 24, runHeat: 35, proofAt: 6, perks: [],
  tech: { agents: 1, security: 1, intel: 0, safety: 1 }, feud: 'think', events: 'think',
};

export function play(points: number, p: Policy, sd: number, opts: { maxT?: number; sellAt?: number; tweak?: (s: GameState) => void } = {}): GameState {
  setSeed(sd);
  const s = createGame({ ...newMeta(), points, labName: 'bot', perks: p.perks });
  opts.tweak?.(s);
  while (!s.ended && s.ticks < (opts.maxT ?? 2400)) {
    tick(s);
    if (s.ended) break;
    act(s, p);
    if (opts.sellAt !== undefined && s.ticks >= opts.sellAt && !s.ended) sellCompany(s);
  }
  return s;
}

function act(s: GameState, p: Policy): void {
  if (s.event && p.events === 'think') answerEvent(s);
  if (s.feud) {
    const lead = s.rivals.indexOf(agiLeader(s)!);
    const c = p.feud !== 'think' ? p.feud : s.feud.victim === lead ? 'pile' : s.feud.attacker === lead ? 'warn' : 'ignore';
    if (c !== 'ignore' && canFeud(s, c) && (c !== 'pile' || s.heat < 80)) resolveFeud(s, c);
  }
  if (s.ended) return;
  if (s.ticks < p.clickUntil) for (let i = 0; i < p.cps; i++) answerPrompt(s);

  // React like a person: not in the first two seconds of a warning.
  if (s.plot && s.plot.total - s.plot.secondsLeft >= 2 && p.defend !== 'ignore') {
    if (p.defend === 'blackmail') {
      if (!s.plot.known && s.influence >= traceCost(s) + blockCost(s, s.plot).influence) tracePlot(s);
      if (canBlackmail(s)) blackmail(s);
    }
    if (s.plot) {
      const c = blockCost(s, s.plot);
      if (s.cash > c.cash * 1.5 && s.influence >= c.influence && !(s.plot.kind === 'headhunt' && s.research < 100)) blockPlot(s);
    }
  }
  if (s.takeover?.bidder != null) {
    if (canRaise(s)) raiseBid(s);
    else if (s.takeover.secondsLeft <= 1) walkAway(s);
  }
  if (s.ended) return;

  const spec = s.gen < 4 ? TRAIN_RUNS[s.gen]! : AGI_RUN;
  const busy = s.training !== null || s.agiProgress !== null;
  if (p.train && !busy && (s.gen < 4 || ((!p.opsec || s.opsec) && s.heat < p.runHeat && (s.secrets < 12 || p.confessAt === 999)))) startTraining(s);
  if (Math.round((s.computeMult - 1) * 10) < p.optimize && s.scienceCosts[0] < spec.research * 0.5) buyScience(s, 0);
  for (const [k, lvl] of Object.entries(p.tech) as [TechKey, number][]) {
    const c = techCost(s, k);
    if (c !== null && s.tech[k] < lvl && c < spec.research * 0.6) buyTech(s, k);
  }
  if (p.papers && s.research > s.scienceCosts[1] * 3) buyScience(s, 1);
  const saving = p.train && !busy && s.research > spec.research * 0.7 ? spec.cash : 0;

  for (let k = 0; k < 4; k++) {
    const free = s.cash - saving - 20;
    if (free <= 0) break;
    const staff = (i: number, n: number, lim: number) => n < lim && s.buildings[i].cost < free * 0.5 && netCashFlow(s) > 3;
    if (staff(4, s.researchers, p.researchers)) { buyBuilding(s, 4); continue; }
    if (staff(5, s.lobbyists, p.lobbyists)) { buyBuilding(s, 5); continue; }
    if (totalCompute(s) * s.computeMult >= demand(s) * p.over) break;
    let best = -1;
    let unit = Infinity;
    for (let i = 0; i < 4; i++) {
      const cost = s.buildings[i].cost * s.hardwareMult;
      if ((BUILDINGS[i].minGen ?? 0) > s.gen || cost > Math.max(free, revenue(s) * 30)) continue;
      if (cost / BUILDINGS[i].amount < unit) { unit = cost / BUILDINGS[i].amount; best = i; }
    }
    if (best < 0 || s.buildings[best].cost * s.hardwareMult > free) break;
    buyBuilding(s, best);
  }

  s.pricing = p.price;
  s.alloc = Math.min(100, Math.ceil((demand(s) / Math.max(effectiveCompute(s), 0.01)) * 100));

  if (p.opsec && s.gen >= 3) buyStructural(s, 'opsec');
  if (p.capture) buyStructural(s, 'capture');
  if (p.cartel) buyStructural(s, 'cartel');
  const reserve = p.opsec && !s.opsec && s.gen >= 3 ? STRUCTURAL.opsec.influence : 0;
  const prep = s.gen === 4 && s.agiProgress === null && s.research > spec.research * 0.8;
  if (p.confessAt < 999 && s.secrets >= (prep ? Math.min(12, p.confessAt) : p.confessAt) && s.heat < 75) runOp(s, 'confess');
  if (s.heat >= (prep ? Math.min(p.bribeAt, p.runHeat) : p.bribeAt)) runOp(s, 'bribe');
  if (s.ended) return;

  const live = s.rivals.map((r, i) => ({ r, i })).filter((x) => x.r.share > 0.05);
  if (live.length === 0) return;
  const lead = live.reduce((a, b) => (b.r.agi > a.r.agi ? b : a));
  const big = live.reduce((a, b) => (b.r.share > a.r.share ? b : a));
  if (p.ops.includes('smear') && lead.r.agi >= 55 && lead.r.receipts >= 6) { s.targetIdx = lead.i; runOp(s, 'smear'); }
  if (p.ops.includes('sab') && lead.r.agi >= p.sabAt && s.heat + leakSize(s) * s.heatGainMult < 88) { s.targetIdx = lead.i; runOp(s, 'sab'); }
  if (big.r.share > 48) { s.targetIdx = big.i; runOp(s, 'smear'); }
  // What a leak would bring out counts too.
  const risk = s.heat + leakSize(s) * s.heatGainMult;
  for (const o of p.ops) {
    if (s.ended || (risk > p.heatCap && o !== 'smear')) return;
    if (o === 'sab') continue;
    if (o === 'pr') { if (prCost(s) < s.cash * p.blitzFrac) runOp(s, 'pr'); continue; }
    if (s.influence < reserve + opInfluenceCost(s, o)) continue;
    // Poached staff want salaries.
    if (o === 'poach' && netCashFlow(s) < 12) continue;
    if (o === 'acq') {
      const t = live.filter((x) => canAcquire(s, x.r)).sort((a, b) => acquisitionCost(s, a.r) - acquisitionCost(s, b.r))[0];
      if (!t) continue;
      s.targetIdx = t.i;
    } else s.targetIdx = o === 'smear' ? live.reduce((a, b) => (b.r.receipts + b.r.agi / 5 > a.r.receipts + a.r.agi / 5 ? b : a)).i : lead.i;
    if (o === 'smear' && (s.rivals[s.targetIdx].receipts < p.proofAt || (risk > p.heatCap && !s.rivals[s.targetIdx].receipts))) continue;
    runOp(s, o);
  }
}

export interface Stats { win: number; points: number; minutes: number; winMinutes: number | null; ends: Record<string, number> }

export function measure(points: number, p: Policy, n: number, opts: Parameters<typeof play>[3] = {}, from = 0): Stats {
  const ends: Record<string, number> = {};
  const wins: number[] = [];
  let pts = 0;
  let ticks = 0;
  for (let i = 0; i < n; i++) {
    const s = play(points, p, from + i, opts);
    const o = s.outcome;
    const key = !o ? 'timeout' : o.kind !== 'loss' ? o.kind : /Heat/.test(o.text) ? 'raid' : /Bankrupt/.test(o.text) ? 'broke' : /AGI/.test(o.text) ? 'rivalAGI' : 'rivalMonopoly';
    ends[key] = (ends[key] ?? 0) + 1;
    pts += o?.gained ?? 0;
    ticks += s.ticks;
    if (o?.kind === 'agi' || o?.kind === 'consolidation') wins.push(s.ticks);
  }
  wins.sort((a, b) => a - b);
  return { win: wins.length / n, points: pts / n, minutes: ticks / n / 60, winMinutes: wins.length ? wins[wins.length >> 1] / 60 : null, ends };
}

// -- strategy search ---------------------------------------------------------

let q = 1;
const rnd = () => (q = (q * 48271) % 2147483647) / 2147483647;
const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length)];
const PERK_KEYS: PerkKey[] = ['fixer', 'insider', 'raider', 'regulator', 'angel', 'autopilot', 'dreamteam', 'dumping'];
export const STYLES: Record<string, OpKey[][]> = {
  science: [[], ['sab'], ['sab', 'spy'], ['spy']],
  market: [['sab', 'pr'], ['pr'], ['pr', 'smear'], ['sab', 'pr', 'smear']],
  buyout: [['acq'], ['sab', 'acq'], ['sab', 'acq', 'poach'], ['acq', 'pr', 'poach']],
  smear: [['smear'], ['sab', 'smear'], ['smear', 'spy'], ['smear', 'poach']],
};

function randomPolicy(slots: number, ops: OpKey[][], fixed: Partial<Policy>): Policy {
  const perks = [...PERK_KEYS].sort(() => rnd() - 0.5).slice(0, slots);
  return {
    cps: 3, clickUntil: pick([60, 120, 180]), researchers: pick([0, 2, 5, 8, 12, 16]), lobbyists: pick([2, 4, 6, 10]), over: pick([1, 1.2, 1.5, 2, 3]),
    price: pick([0, 25, 50, 75, 100]), ops: pick(ops), sabAt: pick([15, 40, 60, 75]), bribeAt: pick([35, 50, 65, 80]), heatCap: pick([40, 60, 75]),
    opsec: pick([true, false]), capture: pick([true, false]), cartel: pick([true, false]), papers: pick([true, false]), train: true,
    optimize: pick([0, 3, 6, 9]), blitzFrac: pick([0.1, 0.3, 0.6]), defend: pick(['ignore', 'block', 'blackmail', 'blackmail']), perks,
    tech: { agents: pick([0, 1, 2, 3]), security: pick([0, 1, 2, 3]), intel: pick([0, 0, 1, 2]), safety: pick([0, 1, 2, 3]) },
    feud: pick(['ignore', 'pile', 'report', 'warn', 'think', 'think']), events: 'think',
    confessAt: pick([12, 24, 40, 999]), runHeat: pick([20, 35, 50]), proofAt: pick([0, 6, 12]), ...fixed,
  };
}

/** Evolve a strong policy for a tier. An upper bound on decent play, not a proof. */
export function tune(tier: number, ops: OpKey[][], fixed: Partial<Policy> = {}, size = 1): Policy {
  q = 4242 + tier;
  const { min, perkSlots } = TIERS[tier];
  const score = (p: Policy, n: number) => { const r = measure(min, p, n); return r.win * 1000 + r.points; };
  let pool = Array.from({ length: Math.round(160 * size) }, () => randomPolicy(perkSlots, ops, fixed)).map((p) => ({ p, v: score(p, 5) }));
  pool = pool.sort((a, b) => b.v - a.v).slice(0, 12);
  for (let g = 0; g < 5; g++) {
    const kids = pool.flatMap(({ p }) => Array.from({ length: Math.round(5 * size) }, () => {
      const n = randomPolicy(perkSlots, ops, fixed);
      const c = { ...p } as Record<string, unknown>;
      for (const [k, v] of Object.entries(n)) if (rnd() < 0.2) c[k] = v;
      return c as unknown as Policy;
    }));
    pool = [...pool.map((x) => x.p), ...kids].map((p) => ({ p, v: score(p, 14) })).sort((a, b) => b.v - a.v).slice(0, 12);
  }
  return pool.map(({ p }) => ({ p, v: score(p, 50) })).sort((a, b) => b.v - a.v)[0].p;
}

/** Rough worth of an effect, in seconds of revenue. */
function worth(s: GameState, e: Effect | undefined): number {
  if (!e) return 0;
  const heat = (e.heat ?? 0) + (e.secrets ?? 0) * 0.5 + Math.min(e.exposed ?? 0, s.secrets);
  return (e.cash ?? 0) + ((e.cashPct ?? 0) / 100) * (s.cash / moneyUnit(s)) + (e.research ?? 0) * 60 + (e.inf ?? 0) * 0.5 - heat * (s.heat > 55 && heat > 0 ? 2 : 0.6)
    + (e.share ?? 0) * 8 + (e.researchers ?? 0) * 4 - (e.shortage ?? 0) * 0.4 - (e.drain ?? 0) * 0.35 + (e.leaderHeat ?? 0) * 0.25;
}
function answerEvent(s: GameState): void {
  const opts = eventById(s.event!.id).options;
  const value = (o: EventOption) => {
    const price = optionPrice(s, o);
    if (!canPick(s, o) || price.cash > s.cash * 0.5) return -Infinity;
    const odds = o.odds ?? 1;
    return odds * worth(s, o.win) + (1 - odds) * worth(s, o.lose) - (o.pay?.cash ?? 0) - (o.pay?.inf ?? 0) * 0.5;
  };
  const best = opts.map((o, i) => ({ i, v: value(o) })).reduce((a, b) => (b.v > a.v ? b : a));
  resolveEvent(s, best.i);
}
