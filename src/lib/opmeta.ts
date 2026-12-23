/** Display metadata for dirty ops, shared by the Ops tab and the target picker. */
import { ECON } from './game/constants';
import { storySize } from './game/effects';
import { ACTS, HEAT, type Act } from './game/heat';
import { acquisitionCost, aliveRivals, opInfluenceCost, prCost, spyGain } from './game/helpers';
import type { GameState, OpKey, Rival, TechKey } from './game/types';
import { fmt } from './ui.svelte';

export interface OpMeta {
  key: OpKey;
  name: string;
  sub: (s: GameState, r?: Rival) => string;
  /** Longer explanation, shown on hover. */
  full?: string;
  /** What it costs in heat and secrets. */
  act?: (s: GameState, r?: Rival) => Act;
}

/** Ops aimed at the selected rival. */
export const RIVAL_OPS: OpMeta[] = [
  { key: 'poach', name: 'Poach team', sub: () => `${ECON.poachResearchers} staff, their AGI −${ECON.poachAgi}%`, full: `You get ${ECON.poachResearchers} researchers, for $${ECON.poachResearchers * ECON.researcherSalary}/s in salaries. Their AGI progress drops ${ECON.poachAgi}%`, act: () => ACTS.poach },
  { key: 'smear', name: 'Smear', sub: (_, r) => (r?.receipts ? `Proof: heat +${storySize(r)}` : `Heat +${HEAT.rumor}`), full: `With proof it is a true story: it publishes all your proof, up to ${HEAT.storyMax}, and costs you no heat. Without proof it is a rumor, and each rumor costs more. Heat slows a rival from ${HEAT.slowAt}, and gets them raided at ${HEAT.raidAt}`, act: (_, r) => (r?.receipts ? ACTS.story : ACTS.rumor) },
  { key: 'spy', name: 'Espionage', sub: (s) => `${spyGain(s)} research, proof`, full: `You also get ${HEAT.dirt} proof. Nobody sees it, but it is a crime, and it stays a secret until somebody tells`, act: () => ACTS.spy },
  { key: 'sab', name: 'Sabotage', sub: () => `AGI −${ECON.sabotageAgi}%`, full: `Their AGI progress drops ${ECON.sabotageAgi}%. Each one costs more influence than the last`, act: () => ACTS.sabotage },
  { key: 'acq', name: 'Hostile bid', sub: () => 'Take half their share', full: 'Takes 20 seconds. You get half their share and 10% more income. Other rivals can outbid you', act: () => ({ heat: ACTS.bidOpens.heat + ACTS.bidCloses.heat, secrets: 0 }) },
];

/** Ops without a target. */
export const SELF_OPS: OpMeta[] = [
  { key: 'pr', name: 'Marketing blitz', sub: () => 'Gain share now' },
  { key: 'bribe', name: 'Bribe regulator', sub: (s) => `${Math.round((0.8 - s.heat / 300) * 100)}% heat −${HEAT.bribe}, else +${Math.round(ACTS.bribeCaught.heat * s.heatGainMult)}` },
  { key: 'confess', name: 'Come clean', sub: (s) => (s.secrets > 0 ? `${num(s.secrets)} secret → +${num(s.secrets * HEAT.confess * s.heatGainMult)} heat` : 'You have no secrets'), full: 'Publish your own secrets. They count a third, and nobody can leak them any more' },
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
  if (key === 'sab' && r.agi < 8) return 'No AGI progress yet';
  if (key === 'acq') {
    if (s.takeover) return 'A bid is running';
    if (s.share < ECON.acqShareGate) return `Needs ${ECON.acqShareGate}% share`;
    if (r.share >= s.share) return 'They are bigger than you';
  }
  return null;
}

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

/** Heat now, and heat that stays hidden for later. */
export function opHeatLabel(s: GameState, a: Act): string {
  const now = a.heat * s.heatGainMult;
  return [now ? `+${num(now)} heat` : '', a.secrets ? `+${num(a.secrets)} secret` : ''].filter(Boolean).join(' ') || 'no heat';
}
const num = (v: number): string => String(Number(v.toFixed(1)));
