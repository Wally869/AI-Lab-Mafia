/** Display metadata for dirty ops, shared by the Ops tab and the target picker. */
import { ECON } from './game/constants';
import { acquisitionCost, aliveRivals, canAcquire, opInfluenceCost, prCost } from './game/helpers';
import type { PlotKind } from './game/types';
import type { GameState, OpKey, Rival } from './game/types';
import { fmt } from './ui.svelte';

export interface OpMeta {
  key: OpKey;
  name: string;
  sub: string;
  /** Base heat, shown after the heat-gain multiplier. Negative = cools you. */
  heat?: number;
  /** Whether the op needs a rival picked first. */
  target: boolean;
  tag?: string;
}

export const OP_META: OpMeta[] = [
  { key: 'pr',    name: 'Marketing blitz', sub: 'grab share — open market first, then rivals',  heat: 2,  target: false, tag: 'instant' },
  { key: 'poach', name: 'Poach team',      sub: 'steal share + research',                       heat: 6,  target: true },
  { key: 'spy',   name: 'Espionage',       sub: 'steal research, target AGI −3',                heat: 10, target: true },
  { key: 'smear', name: 'Smear',           sub: 'target bleeds share',                          heat: 12, target: true },
  { key: 'sab',   name: 'Sabotage run',    sub: `target AGI −${ECON.sabotageAgi} · costs more each time`,      heat: 15, target: true },
  { key: 'bribe', name: 'Bribe regulator', sub: '−30 heat... if it works',                                target: false, tag: 'self' },
  { key: 'acq',   name: 'Hostile bid', sub: `buy a smaller rival · needs ${ECON.acqShareGate}% share · others may outbid you`, heat: 20, target: true },
];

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

/** Whether a specific rival is a valid pick for a targeted op. */
export function pickable(s: GameState, key: OpKey, r: Rival): boolean {
  if (r.share <= 0.05) return false;
  if (key === 'sab') return r.agi >= 8;
  if (key === 'acq') return s.takeover === null && canAcquire(s, r) && s.cash >= acquisitionCost(s, r);
  return true;
}
