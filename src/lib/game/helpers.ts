import { AGI_RUN, ECON, GENS, OP_INFLUENCE_COSTS, PERK, PLAYER_START_SHARE, TECH_COSTS, TIERS, TRAIN_RUNS, REVENGE_POINTS } from './constants';
import { drag } from './heat';
import type { GameState, OpKey, OutcomeKind, PerkKey, Rival, TechKey } from './types';

export function tierIndex(points: number): number {
  let idx = 0;
  for (let i = 0; i < TIERS.length; i++) {
    if (points >= TIERS[i].min) idx = i;
  }
  return idx;
}

export const hasPerk = (s: GameState, key: PerkKey): boolean => s.perks.includes(key);

/** Influence price of an op after perks. */
export function opInfluenceCost(s: GameState, key: Exclude<OpKey, 'pr'>, target: Rival | null = currentTarget(s)): number {
  const hardened =
    key === 'sab' ? Math.pow(ECON.sabotageCostGrowth, s.sabUses)
    // Each rumor is believed less than the last. The truth does not wear out.
    : key === 'smear' && !target?.receipts ? Math.pow(ECON.smearCostGrowth, s.smearUses)
    : key === 'poach' ? Math.pow(ECON.poachCostGrowth, s.poachUses)
    : 1;
  return Math.ceil(OP_INFLUENCE_COSTS[key] * hardened * (hasPerk(s, 'fixer') ? PERK.fixerCost : 1));
}

/** Rival AGI speed. Tracks the player's own generation, so a lead is contested. */
export function rivalPace(s: GameState): number {
  return s.league * (1 + (s.gen - 1) * ECON.rivalPacePerGen) * (s.agiProgress !== null ? 1.25 : 1);
}

/** The player's position on the same 0-100 AGI scale as rivals. The final run is the last 40. */
export function playerAgi(s: GameState): number {
  if (s.agiProgress !== null) return 60 + s.agiProgress * 0.4;
  return (s.gen - 1) * 20 + (s.training ? (s.training.done / s.training.total) * 20 : 0);
}

/** The rival closest to AGI. */
export function agiLeader(s: GameState): Rival | null {
  const a = aliveRivals(s);
  return a.length ? a.reduce((x, y) => (y.agi > x.agi ? y : x)) : null;
}

/** Event prices follow income: one unit is about a second of revenue. */
export const moneyUnit = (s: GameState): number => 30 * s.gen * s.gen + revenue(s);

/** Influence prices follow the stakes, which grow with every generation. */
export const infPrice = (s: GameState, base: number): number => Math.ceil(base * (1 + 0.4 * (s.gen - 1)));

export const spyGain = (s: GameState): number =>
  Math.max(ECON.spyFloor, Math.round((s.gen < 4 ? TRAIN_RUNS[s.gen]! : AGI_RUN).research * ECON.spyFraction));

export function techCost(s: GameState, key: TechKey): number | null {
  return TECH_COSTS[s.tech[key]] ?? null;
}

export function totalCompute(s: GameState): number {
  return s.groundCompute + s.orbitalCompute;
}

export function lockFraction(s: GameState): number {
  return (s.training?.lock ?? 0) + (s.agiProgress !== null ? 0.7 : 0);
}

export function effectiveCompute(s: GameState): number {
  const base = totalCompute(s) * s.computeMult * (1 - lockFraction(s));
  return s.shortageT > 0 ? base * 0.7 : base;
}

export function shareDemandBonus(s: GameState): number {
  return s.share * ECON.shareDemandBonus;
}

export function demand(s: GameState): number {
  return GENS[s.gen - 1].demand * (1 + shareDemandBonus(s)) * priceDemandMult(s);
}

/** Cheap prices bring more usage, costly prices less. */
export function priceDemandMult(s: GameState): number {
  const p = s.pricing / 50 - 1;
  return p < 0 ? 1 - p * (ECON.pricingDemandCheap - 1) : 1 - p * (1 - ECON.pricingDemandCostly);
}

export function inferenceCapacity(s: GameState): number {
  return (effectiveCompute(s) * s.alloc) / 100;
}

export function servedFraction(s: GameState): number {
  const d = demand(s);
  return d > 0 ? Math.min(1, inferenceCapacity(s) / d) : 1;
}

/** Revenue multiplier from the cheap↔costly pricing slider. */
export function priceMult(s: GameState): number {
  return ECON.pricingRevenueMin + (s.pricing / 100) * (ECON.pricingRevenueMax - ECON.pricingRevenueMin);
}

/**
 * Passive market-share drift per second from pricing. Cheap pricing only
 * attracts customers while you can actually serve them (≥ pricingServeFloor).
 */
export function pricingShareDrift(s: GameState): number {
  if (s.pricing < 50) {
    if (servedFraction(s) < ECON.pricingServeFloor) return 0;
    return ((50 - s.pricing) / 50) * ECON.pricingCheapDriftMax * (hasPerk(s, 'dumping') ? PERK.dumpingDrift : 1);
  }
  if (s.pricing > 50) {
    return -((s.pricing - 50) / 50) * ECON.pricingCostlyDriftMax;
  }
  return 0;
}

export function revenue(s: GameState): number {
  return Math.min(inferenceCapacity(s), demand(s)) * GENS[s.gen - 1].price * s.incomeMult * priceMult(s) * drag(s.heat);
}

export function opex(s: GameState): number {
  return (
    (s.groundCompute * ECON.groundOpexPerPflop + s.orbitalCompute * ECON.orbitalOpexPerPflop) * s.opexMult +
    s.researchers * ECON.researcherSalary +
    s.lobbyists * ECON.lobbyistSalary
  );
}

export function netCashFlow(s: GameState): number {
  return revenue(s) - opex(s);
}

export function researchRate(s: GameState): number {
  const fromCompute = (effectiveCompute(s) * (1 - s.alloc / 100)) * ECON.trainingResearchPerPflop;
  const base = (fromCompute + s.researchers) * s.researchMult * drag(s.heat);
  return s.brainDrainT > 0 ? base * 0.5 : base;
}

export function influenceRate(s: GameState): number {
  return s.lobbyists * ECON.lobbyistInfluence;
}

/** Where a run's points come from. Only growth beyond the starting kit counts. */
export function valueParts(s: GameState): { label: string; points: number }[] {
  return [
    { label: 'Market share', points: Math.max(0, s.share - PLAYER_START_SHARE) * 1.5 },
    { label: 'Model generations', points: (s.gen - s.startGen) * 15 },
    { label: 'Cash in the bank', points: Math.min(Math.max(0, s.cash - s.startCash) / 4000, 50) },
    { label: 'AGI run', points: (s.agiProgress ?? 0) * 0.3 },
  ].map((p) => ({ ...p, points: Math.floor(p.points) }));
}
export const sellValue = (s: GameState): number => valueParts(s).reduce((sum, p) => sum + p.points, 0);

/**
 * Founder points paid for ending a run a given way. The single source of
 * truth: every button preview and endGame() payout reads from here.
 */
export function settlementPreview(s: GameState, kind: OutcomeKind): number {
  const revenge = getsRevenge(s, kind) ? REVENGE_POINTS : 0;
  switch (kind) {
    case 'agi':
      return sellValue(s) + 100 + revenge;
    case 'consolidation':
      return sellValue(s) + 50 + revenge;
    case 'sale':
      return sellValue(s) + revenge;
    case 'loss':
      return Math.floor(sellValue(s) * ECON.lossPayout) + revenge;
  }
}

/** Revenge pays for buying the nemesis, however the run ends, or for winning. */
export function getsRevenge(s: GameState, kind: OutcomeKind): boolean {
  return s.avenged === true || ((kind === 'agi' || kind === 'consolidation') && s.rivals.some((r) => r.nemesis));
}

export function prCost(s: GameState): number {
  return 400 * s.gen * Math.pow(1.1, s.prUses);
}

export function aliveRivals(s: GameState) {
  return s.rivals.filter((r) => r.share > 0.05);
}

export function currentTarget(s: GameState) {
  const direct = s.rivals[s.targetIdx];
  if (direct && direct.share > 0.05) return direct;
  const a = aliveRivals(s);
  if (a.length === 0) return null;
  return a.reduce((x, y) => (x.share > y.share ? x : y));
}

/** A takeover needs credibility (share gate) and a target smaller than you. */
export function canAcquire(s: GameState, r: Rival): boolean {
  return r.share > 0.05 && s.share >= ECON.acqShareGate && r.share < s.share;
}

/** Opening price of a takeover bid. */
export function acquisitionCost(s: GameState, r: Rival): number {
  // Floor stops dying rivals from being free; 2^n is the antitrust premium.
  return Math.floor(
    Math.max(r.share, ECON.acqCostShareFloor) *
      r.defense *
      ECON.acqCostPerPoint *
      Math.pow(2, s.acquisitions) *
      (hasPerk(s, 'raider') ? PERK.raiderPrice : 1),
  );
}

export const fmt = (n: number): string => Math.floor(n).toLocaleString('en-US');
