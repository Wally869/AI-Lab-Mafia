/** Founder profile: what carries over between runs. Pure, like the sim. */
import { PERKS, REVENGE_POINTS, RIVAL_DEFS, TIERS } from './constants';
import { getsRevenge, tierIndex } from './helpers';
import type { FounderMeta, GameState, PerkKey } from './types';

export function newMeta(): FounderMeta {
  return {
    points: 0,
    runs: 1,
    labName: '',
    perks: [],
    nemesis: null,
    record: { agi: 0, consolidation: 0, sale: 0, loss: 0, bestWin: null, revenges: 0, byTier: TIERS.map(() => [0, 0]) },
  };
}

/** Read a stored profile, filling in anything an older version did not have. */
export function parseMeta(raw: unknown): FounderMeta {
  const base = newMeta();
  if (typeof raw !== 'object' || raw === null) return base;
  const p = raw as Partial<FounderMeta>;
  if (typeof p.points !== 'number') return base;
  const known = new Set<string>(PERKS.map((k) => k.key));
  return {
    points: p.points,
    runs: typeof p.runs === 'number' ? p.runs : 1,
    labName: typeof p.labName === 'string' ? p.labName : '',
    perks: Array.isArray(p.perks) ? p.perks.filter((k) => known.has(k)) : [],
    nemesis: RIVAL_DEFS.some((r) => r.name === p.nemesis) ? (p.nemesis as string) : null,
    record: { ...base.record, ...p.record },
  };
}

export const perkSlots = (points: number): number => TIERS[tierIndex(points)].perkSlots;

/** Equip or remove a perk, within the slots the current tier gives. */
export function togglePerk(meta: FounderMeta, key: PerkKey): void {
  if (meta.perks.includes(key)) meta.perks = meta.perks.filter((k) => k !== key);
  else if (meta.perks.length < perkSlots(meta.points)) meta.perks = [...meta.perks, key];
}

/** Bank a finished run: points, record and nemesis. Runs once per outcome. */
export function settleRun(meta: FounderMeta, s: GameState): void {
  const o = s.outcome;
  if (!o || o.settled) return;
  o.settled = true;
  const realWin = o.kind === 'agi' || o.kind === 'consolidation';
  if (realWin) {
    meta.record.bestWin = Math.min(meta.record.bestWin ?? Infinity, s.ticks);
  }
  // The points are already in `gained`: settlementPreview counts them.
  if (getsRevenge(s, o.kind)) {
    o.text += ` Revenge on ${meta.nemesis}: +${REVENGE_POINTS} points.`;
    meta.record.revenges += 1;
    meta.nemesis = null;
  }
  if (o.byRival) meta.nemesis = o.byRival;
  const tier = meta.record.byTier[TIERS.findIndex((t) => t.name === s.tierName)];
  if (tier) {
    tier[0] += realWin ? 1 : 0;
    tier[1] += 1;
  }
  meta.record[o.kind] += 1;
  meta.points += o.gained;
  meta.runs += 1;
}
