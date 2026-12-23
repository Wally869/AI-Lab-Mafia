/**
 * Balance report: evolves a strong bot per tier and play style, then shows
 * win rates and what happens without key mechanics.
 *   npm run balance            all tiers
 *   npm run balance -- 0 4     only these tiers
 */
import { TIERS } from '../src/lib/game/constants';
import { BASE, measure, STYLES, tune, type Policy, type Stats } from './bot';

const N = 200;
const SEED = 9000;
const line = (name: string, r: Stats) =>
  console.log(`  ${name.padEnd(24)} win ${String(Math.round(r.win * 100)).padStart(3)}%  ${r.points.toFixed(0).padStart(4)} pts  ${r.minutes.toFixed(1).padStart(5)} min  ${JSON.stringify(r.ends)}`);

const args = process.argv.slice(2).map(Number);
for (const t of args.length ? args : TIERS.map((_, i) => i)) {
  const { min, name } = TIERS[t];
  console.log(`\n${name} (league ×${TIERS[t].league})`);
  let best: { p: Policy; r: Stats } | null = null;
  for (const [style, ops] of Object.entries(STYLES)) {
    const p = tune(t, ops);
    const r = measure(min, p, N, {}, SEED);
    line(style, r);
    if (!best || r.win > best.r.win) best = { p, r };
  }
  const p = best!.p;
  console.log(`  best: ${JSON.stringify(p)}`);
  for (const price of [0, 25, 50, 75, 100]) line(`price ${price}`, measure(min, { ...p, price }, N, {}, SEED));
  line('no sabotage', measure(min, { ...p, ops: p.ops.filter((o) => o !== 'sab') }, N, {}, SEED));
  for (const defend of ['ignore', 'block', 'blackmail'] as const) line(`defend: ${defend}`, measure(min, { ...p, defend }, N, {}, SEED));
  line('ignore events', measure(min, { ...p, events: 'ignore' }, N, {}, SEED));
  line('no research upgrades', measure(min, { ...p, tech: { agents: 0, security: 0, intel: 0, safety: 0 } }, N, {}, SEED));
  for (const feud of ['ignore', 'pile', 'report', 'warn', 'think'] as const) line(`feuds: ${feud}`, measure(min, { ...p, feud }, N, {}, SEED));
  line('no clicking', measure(min, { ...p, cps: 0 }, N, {}, SEED));
  const perks = (['angel', 'insider', 'fixer', 'raider'] as const).slice(0, TIERS[t].perkSlots);
  line('average player', measure(min, { ...BASE, ops: ['sab', 'smear', 'pr'], perks }, N, {}, SEED));
  line('untuned beginner', measure(min, { ...BASE, ops: ['sab', 'poach'], opsec: false, capture: false, cartel: false, defend: 'ignore', events: 'ignore', feud: 'ignore', lobbyists: 2 }, N, {}, SEED));
  for (const sellAt of [30, 180, 360, 480]) line(`sell at ${sellAt}s`, measure(min, p, 60, { sellAt }, SEED));
}
