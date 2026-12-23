/** Display metadata for dirty ops, shared by the Ops tab and the target picker. */
import { ECON } from './game/constants';
import { acquisitionCost, aliveRivals, opInfluenceCost, prCost, spyGain } from './game/helpers';
import type { PlotKind } from './game/types';
import type { GameState, OpKey, Rival } from './game/types';
import { fmt } from './ui.svelte';

export interface OpMeta {
  key: OpKey;
  name: string;
  sub: (s: GameState, r?: Rival) => string;
  /** Base heat, shown after the heat-gain multiplier. */
  heat?: number;
}

/** Ops aimed at the selected rival. */
export const RIVAL_OPS: OpMeta[] = [
  { key: 'poach', name: 'Poach team', sub: () => `+${ECON.poachResearchers} researchers ($${ECON.poachResearchers * ECON.researcherSalary}/s salary), their AGI −${ECON.poachAgi}%`, heat: 6 },
  { key: 'smear', name: 'Smear', sub: (_, r) => `Their heat +${Math.round(ECON.smearHeat / (r?.defense ?? 1))}. At 100 they are raided`, heat: 8 },
  { key: 'spy', name: 'Espionage', sub: (s) => `Steal ${spyGain(s)} research`, heat: 10 },
  { key: 'sab', name: 'Sabotage', sub: () => `Their AGI −${ECON.sabotageAgi}%`, heat: 15 },
  { key: 'acq', name: 'Hostile bid', sub: () => 'Half their share, income +10%. Others may outbid you', heat: 20 },
];

/** Ops without a target. */
export const SELF_OPS: OpMeta[] = [
  { key: 'pr', name: 'Marketing blitz', sub: () => 'Gain share right away', heat: 2 },
  { key: 'bribe', name: 'Bribe regulator', sub: (s) => `${Math.round((0.8 - s.heat / 300) * 100)}%: heat −30. Else +${Math.round(18 * s.heatGainMult)} heat` },
];

/** Why an op cannot run on this rival, or null when only the price is missing. */
export function opBlocker(s: GameState, key: OpKey, r: Rival): string | null {
  if (key === 'sab' && r.agi < 8) return 'Needs their AGI at 8%';
  if (key === 'acq') {
    if (s.takeover) return 'A bid is already running';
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

export function opCostLabel(s: GameState, key: OpKey, target?: Rival): { text: string; inf: boolean } {
  if (key === 'pr') return { text: `$${fmt(prCost(s))}`, inf: false };
  const inf = opInfluenceCost(s, key);
  if (key === 'acq') {
    // Without a target, quote the cheapest rival: the entry price of this op.
    const prices = (target ? [target] : aliveRivals(s)).map((r) => acquisitionCost(s, r));
    return { text: prices.length ? `${inf} inf + $${fmt(Math.min(...prices))}` : `${inf} inf`, inf: true };
  }
  return { text: `${inf} inf`, inf: true };
}

/** Heat number after the heat-gain multiplier, formatted like the old UI. */
export function opHeatLabel(s: GameState, base: number): string {
  const v = base > 0 ? base * s.heatGainMult : base;
  const a = Math.abs(v);
  return `${v < 0 ? '−' : '+'}${Number.isInteger(a) ? a : a.toFixed(1)} heat`;
}
