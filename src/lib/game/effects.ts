import { RIVAL_RAID } from './constants';
import { HEAT } from './heat';
import { aliveRivals, settlementPreview } from './helpers';
import type { GameState, LogTone, OutcomeKind, Rival } from './types';

export function pushLog(s: GameState, text: string, tone?: LogTone): void {
  s.log.unshift({ id: ++s.logId, text, ...(tone && { tone }) });
  if (s.log.length > 40) s.log.pop();
}

export function endGame(s: GameState, kind: OutcomeKind, text: string, byRival: string | null = null): void {
  if (s.ended) return;
  s.ended = true;
  s.outcome = { won: kind !== 'loss', kind, text, gained: settlementPreview(s, kind), byRival, settled: false };
  pushLog(s, kind === 'loss' ? 'The wire goes quiet.' : 'The last log entry is a victory lap.');
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * Apply a heat change and return the delta that actually landed, after the
 * heat-gain multiplier and the [0,100] clamp. Log lines that quote a heat
 * number must use this return value, never the requested amount.
 */
export function addHeat(s: GameState, amount: number): number {
  const before = s.heat;
  const applied = amount > 0 ? amount * s.heatGainMult : amount;
  s.heat = clamp(s.heat + applied, 0, 100);
  if (s.heat > s.peakHeat) s.peakHeat = s.heat;
  if (s.heat >= 100 && !s.ended) {
    endGame(
      s,
      'loss',
      'Heat hit 100. Federal agents carry your servers out in evidence bags. The perp walk is televised.',
    );
  }
  return s.heat - before;
}

/** Format an applied heat delta for log lines, e.g. "+4.8 heat" / "−8 heat". */
export function heatStr(applied: number): string {
  const v = Math.abs(applied);
  const num = Number.isInteger(v) ? String(v) : v.toFixed(1);
  return `${applied < 0 ? '−' : '+'}${num} heat`;
}

/** Move up to `amount` share from a rival to the player. Returns the amount moved. */
export function stealShare(s: GameState, amount: number, from: { share: number }): number {
  const got = Math.min(amount, from.share);
  from.share -= got;
  s.share += got;
  return got;
}

/** The player did something dirty. Returns the heat that showed at once. */
export function commit(s: GameState, a: { heat: number; secrets?: number }): number {
  s.secrets += a.secrets ?? 0;
  return addHeat(s, a.heat);
}

/** What one leak would bring out right now, before the heat-gain multiplier. */
export const leakSize = (s: GameState): number => Math.min(s.secrets, HEAT.storyMax);

/** Somebody tells. Secrets become heat. Returns the heat gained. */
export function exposeSecrets(s: GameState, max: number = HEAT.storyMax): number {
  const out = Math.min(s.secrets, max);
  s.secrets -= out;
  return addHeat(s, out);
}

/** What a smear does to this rival: a rumor, plus everything you can prove. */
export const storySize = (r: Rival): number => HEAT.rumor + Math.min(r.receipts, HEAT.storyMax);

/** The final run counts for rivals too: nothing cools and everyone turns on them. */
export const inFinalRun = (r: Rival): boolean => r.agi >= HEAT.finalRunAt;

/** Regulators watch rivals too. At 100 they are raided. */
export function addRivalHeat(s: GameState, r: Rival, amount: number): void {
  if (r.share <= 0.05) return;
  r.heat = Math.max(0, r.heat + amount);
  if (r.heat < HEAT.raidAt) return;
  const lost = r.share * RIVAL_RAID.shareLost;
  r.share -= lost;
  s.openMarket += lost;
  r.agi = Math.max(0, r.agi - RIVAL_RAID.agiLost);
  r.heat = RIVAL_RAID.heatAfter;
  r.doing = 'Being raided';
  pushLog(s, `RAID at ${r.name}. Agents carry out servers and one confused intern. They lose ${lost.toFixed(1)}% share and ${RIVAL_RAID.agiLost}% AGI progress.`, 'world');
}

/** Win share from the open market first, then from rivals. Lose it to rivals. */
export function moveShare(s: GameState, amount: number): void {
  const pool = aliveRivals(s);
  const total = pool.reduce((sum, r) => sum + r.share, 0);
  if (amount < 0) {
    const loss = Math.min(-amount, Math.max(0, s.share - 0.5));
    s.share -= loss;
    if (total > 0) for (const r of pool) r.share += loss * (r.share / total);
    else s.openMarket += loss;
    return;
  }
  const open = Math.min(amount, s.openMarket);
  const rest = Math.min(amount - open, total);
  s.openMarket -= open;
  if (rest > 0) for (const r of pool) r.share -= rest * (r.share / total);
  s.share += open + rest;
}
