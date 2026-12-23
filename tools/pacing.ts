/** How long Scaling Laws takes. Run with `npm run pacing`. */
import { BREAKTHROUGHS, MODELS } from '../src/lib/standard/data';
import * as L from '../src/lib/standard/sim';

interface Style { name: string; clicks: number; every: number; crunch: boolean; serve: number; publishAt: number }
const STYLES: Style[] = [
  { name: 'attentive', clicks: 3, every: 2, crunch: true, serve: 50, publishAt: 1 },
  { name: 'casual', clicks: 1, every: 15, crunch: false, serve: 50, publishAt: 1.5 },
  { name: 'never publishes', clicks: 3, every: 2, crunch: true, serve: 50, publishAt: Infinity },
];
const t = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;

for (const st of STYLES) {
  const s = L.newLab();
  const first: number[] = [0];
  const papers: string[] = [];
  let dataLate = 0, dark = 0;
  let gap = 0, longest = 0, longestAt = 0;
  for (let i = 0; i < 24 * 3600 && s.finishedAt === null; i++) {
    // People stop clicking once income is much larger than a click.
    if (L.cashRate(s) < 40 * L.clickValue(s)) for (let c = 0; c < st.clicks; c++) L.answer(s);
    s.serve = s.model === 1 && L.compute(s) < 20 ? 100 : st.serve;
    L.step(s, 1);
    gap++;
    const nx = L.nextModel(s);
    if (nx && s.research >= nx.research && s.data < nx.data) dataLate++;
    if (L.powered(s) < 0.95) dark++;
    if (i % st.every) continue;
    if (st.crunch) L.crunch(s);
    L.trainModel(s);
    if (s.model > first.length) {
      while (first.length < s.model) first.push(i);
      if (gap > longest) [longest, longestAt] = [gap, s.model];
      gap = 0;
    }
    for (const p of L.openProjects(s)) L.buyProject(s, p.id);
    while (L.openDecision(s)) L.decide(s, st.crunch ? 1 : 0);
    if (L.trustTarget(s) < 60) L.buyProgram(s);
    const goal = L.nextModel(s);
    // Buy data when data would be later than research, power when hardware is dark.
    for (let k = 0; k < 30; k++) {
      const wait = (need: number, have: number, rate: number) => (need <= have ? 0 : (need - have) / Math.max(rate, 1e-9));
      if (L.powered(s) < 1 && L.buyBest(s, 'plants', 1)) continue;
      if (goal && wait(goal.data, s.data, L.dataRate(s)) > wait(goal.research, s.research, L.researchRate(s)) && L.buyBest(s, 'sources', 0.5)) continue;
      if (!L.buyBest(s, 'owned', 1)) break;
    }
    for (const b of BREAKTHROUGHS) L.buyBreakthrough(s, b.id);
    // Publish when it is a real jump and the next model is far away.
    const gain = L.citationsFor(s);
    const next = L.nextModel(s);
    const wait = next ? (next.research - s.research) / L.researchRate(s) : 0;
    if (gain >= Math.max(8, s.citations * st.publishAt) && wait > 240) {
      papers.push(`${t(i)} (model ${s.model}, +${gain})`);
      L.publish(s);
      gap = 0;
    }
  }
  console.log(`\n${st.name}: ${s.finishedAt === null ? `not finished, model ${s.bestModel}` : `finished at ${t(s.finishedAt)}`}, ${s.papers} papers, ${s.citations} citations`);
  console.log('  first reached  ' + first.map((x, i) => `${i + 1}:${t(x)}`).join('  '));
  console.log('  published      ' + papers.join('  '));
  console.log(`  slowed by      data ${Math.round(dataLate / 60)} min, power ${Math.round(dark / 60)} min`);
  console.log(`  longest wait   ${Math.round(longest / 60)} min, for model ${longestAt} of ${MODELS.length}`);
}
