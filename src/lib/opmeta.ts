/** Display metadata for dirty ops, shared by the Ops tab and the target picker. */
import { ECON } from './game/constants';
import { acquisitionCost, aliveRivals, opInfluenceCost, prCost, spyGain } from './game/helpers';
import type { PlotKind } from './game/types';
import type { GameState, OpKey, Rival, TechKey } from './game/types';
import { fmt } from './ui.svelte';

export interface OpMeta {
  key: OpKey;
  name: string;
  sub: (s: GameState, r?: Rival) => string;
  /** Longer explanation, shown on hover. */
  full?: string;
  /** Base heat, shown after the heat-gain multiplier. */
  heat?: number;
}

/** Ops aimed at the selected rival. */
export const RIVAL_OPS: OpMeta[] = [
  { key: 'poach', name: 'Poach team', sub: () => `+${ECON.poachResearchers} staff, their AGI −${ECON.poachAgi}%`, full: `You get ${ECON.poachResearchers} researchers, for $${ECON.poachResearchers * ECON.researcherSalary}/s in salaries. Their AGI progress drops ${ECON.poachAgi}%`, heat: 6 },
  { key: 'smear', name: 'Smear', sub: (_, r) => `Their heat +${Math.round(ECON.smearHeat / (r?.defense ?? 1))}`, full: 'At 100 heat they are raided and lose share and AGI progress', heat: 8 },
  { key: 'spy', name: 'Espionage', sub: (s) => `Steal ${spyGain(s)} research`, heat: 10 },
  { key: 'sab', name: 'Sabotage', sub: () => `Their AGI progress −${ECON.sabotageAgi}%`, heat: 15 },
  { key: 'acq', name: 'Hostile bid', sub: () => 'Take half their share', full: 'Takes 20 seconds. You get half their share and 10% more income. Other rivals can outbid you', heat: 20 },
];

/** Ops without a target. */
export const SELF_OPS: OpMeta[] = [
  { key: 'pr', name: 'Marketing blitz', sub: () => 'Gain share now', heat: 2 },
  { key: 'bribe', name: 'Bribe regulator', sub: (s) => `${Math.round((0.8 - s.heat / 300) * 100)}% heat −30, else +${Math.round(18 * s.heatGainMult)}` },
];

/** Tiles are small: the short version of what a thing does. */
export const BUILDING_SUBS: Record<string, string> = {
  rack: '+1 PFLOP, costs $0.4/s',
  dc: '+8 PFLOPs, costs $3.2/s',
  mega: '+50 PFLOPs, costs $20/s',
  orbital: '+300 PFLOPs, 15% explode',
  rsr: '+1/s, salary $1.5/s',
  lob: '+0.4/s, salary $2/s',
};
export const TECH_SUBS: Record<TechKey, string> = {
  agents: 'Answers 2 prompts/s',
  security: 'Blocks −20%, hacks −25%',
  intel: 'See attackers, earlier',
  safety: 'Heat cools faster',
};

/** Why an op cannot run on this rival, or null when only the price is missing. */
export function opBlocker(s: GameState, key: OpKey, r: Rival): string | null {
  if (key === 'sab' && r.agi < 8) return 'They have no AGI progress yet';
  if (key === 'acq') {
    if (s.takeover) return 'A bid is running';
    if (s.share < ECON.acqShareGate) return `Needs ${ECON.acqShareGate}% share`;
    if (r.share >= s.share) return 'They are bigger than you';
  }
  return null;
}

/** Attack names, as shown in warnings and on the race board. */
export const PLOT_NAMES: Record<PlotKind, string> = {
  undercut: 'Price war',
  headhunt: 'Headhunting',
  leak: 'Leak to regulators',
  sabotage: 'Sabotage',
};

export function opCostLabel(s: GameState, key: OpKey, target?: Rival): string {
  if (key === 'pr') return `$${fmt(prCost(s))}`;
  const inf = opInfluenceCost(s, key);
  if (key === 'acq') {
    // Without a target, quote the cheapest rival: the entry price of this op.
    const prices = (target ? [target] : aliveRivals(s)).map((r) => acquisitionCost(s, r));
    return prices.length ? `${inf} inf + $${fmt(Math.min(...prices))}` : `${inf} inf`;
  }
  return `${inf} inf`;
}

/** Heat number after the heat-gain multiplier, formatted like the old UI. */
export function opHeatLabel(s: GameState, base: number): string {
  const v = base > 0 ? base * s.heatGainMult : base;
  const a = Math.abs(v);
  return `${v < 0 ? '−' : '+'}${Number.isInteger(a) ? a : a.toFixed(1)} heat`;
}
