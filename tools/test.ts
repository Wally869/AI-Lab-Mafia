/** Rule checks for the pure sim. Run with `npm test`. */
import assert from 'node:assert/strict';
import { PLOTS, REVENGE_POINTS, RIVAL_DEFS, TIERS } from '../src/lib/game/constants';
import { addRivalHeat, endGame, pushLog } from '../src/lib/game/effects';
import { act, drag, GOOD, GREAT, HEAT, WEIGHT, type Badness } from '../src/lib/game/heat';
import { opInfluenceCost, playerAgi, researchRate, settlementPreview } from '../src/lib/game/helpers';
import { newMeta, parseMeta, settleRun, togglePerk } from '../src/lib/game/meta';
import { effectParts, EVENTS, optionPrice, resolveEvent } from '../src/lib/game/events';
import { decide, decisions } from '../src/lib/game/decisions';
import { coolRivals, openDecisions, resolveFeud } from '../src/lib/game/world';
import { blackmail, blockCost, blockPlot, canBlock, launchTakeover, maybeAnnouncePlot, plotStakes, raiseBid, takeHit, tickPlot, tickTakeover, tracePlot, walkAway } from '../src/lib/game/rivalry';
import { createGame, runOp, tick, tickRivals, tickSecond } from '../src/lib/game/sim';
import type { GameState, PlotKind } from '../src/lib/game/types';
import { DATA } from '../src/lib/standard/data';
import * as L from '../src/lib/standard/sim';
import { BASE, play, setSeed } from './bot';

let count = 0;
const test = (name: string, fn: () => void) => { setSeed(++count); fn(); console.log(`ok  ${name}`); };
const rich = (): GameState => Object.assign(createGame(newMeta()), { cash: 1e6, influence: 1000, research: 1000, share: 30, gen: 2, ticks: 200 });
const plot = (s: GameState, kind: PlotKind, power: number, suspects = [0, 1]) => {
  s.plot = { kind, actor: 0, known: false, suspects, power, secondsLeft: 1, total: 11 };
};
const total = (s: GameState) => s.share + s.openMarket + s.rivals.reduce((a, r) => a + r.share, 0);

test('log ids stay unique after save and reload', () => {
  const s = rich();
  for (let i = 0; i < 5; i++) pushLog(s, 'a');
  const loaded = JSON.parse(JSON.stringify(s)) as GameState;
  for (let i = 0; i < 5; i++) pushLog(loaded, 'b');
  const ids = loaded.log.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('a fresh company sells for nothing at every tier, with any perk', () => {
  for (const t of TIERS) {
    const s = createGame({ ...newMeta(), points: t.min, perks: ['angel', 'dreamteam', 'raider', 'fixer'] });
    assert.equal(settlementPreview(s, 'sale'), 0, t.name);
  }
});

test('rivals and events run on the game clock', () => {
  const s = createGame(newMeta());
  for (let i = 0; i < 4; i++) tick(s);
  assert.equal(s.rivals[0].agi, 0);
  tick(s);
  assert.ok(s.rivals[0].agi > 0);
});

test('trait labels match the numbers', () => {
  const by = (t: string) => RIVAL_DEFS.find((r) => r.trait === t)!;
  assert.ok(by('fortified').defense > 1);
  assert.ok(RIVAL_DEFS.every((r) => r.retaliation <= by('vindictive').retaliation));
});

test('no attack during the opening grace period', () => {
  const s = createGame(newMeta());
  for (let i = 0; i < 200; i++) { s.ticks = PLOTS.graceSeconds - 1; maybeAnnouncePlot(s); }
  assert.equal(s.plot, null);
});

test('an attack costs exactly what the warning said, and the log says so', () => {
  const s = rich();
  plot(s, 'undercut', 2);
  const quoted = plotStakes(s, s.plot!);
  tickPlot(s);
  assert.equal(quoted, '−2.0% market share');
  assert.ok(Math.abs(s.share - 28) < 1e-9);
  assert.ok(s.log[0].text.includes(quoted));
  assert.ok(s.log[0].text.includes('unidentified'));

  const h = rich();
  h.secrets = 10;
  plot(h, 'leak', 10);
  h.heatGainMult = 0.6;
  assert.equal(plotStakes(h, h.plot!), '+6 heat');
  tickPlot(h);
  assert.equal(h.heat, 6);
});

test('suspects always include the attacker', () => {
  let seen = 0;
  for (let i = 0; i < 400; i++) {
    const s = rich();
    maybeAnnouncePlot(s);
    if (!s.plot) continue;
    seen++;
    assert.ok(s.plot.suspects.includes(s.plot.actor));
    assert.equal(s.plot.known, s.plot.suspects.length === 1);
  }
  assert.ok(seen > 50);
});

test('block always works and is refused when broke', () => {
  const s = rich();
  plot(s, 'undercut', 2);
  blockPlot(s);
  assert.equal(s.plot, null);
  assert.equal(s.share, 30);
  const poor = rich();
  poor.cash = 0;
  plot(poor, 'undercut', 2);
  assert.equal(canBlock(poor), false);
});

test('blackmail needs a name and enough proof, spends the proof and leaves a secret', () => {
  const s = rich();
  plot(s, 'undercut', 2);
  s.rivals[0].receipts = 6;
  blackmail(s);
  assert.ok(s.plot !== null, 'a guess is not a defense');
  tracePlot(s);
  assert.deepEqual(s.plot!.suspects, [0]);
  s.rivals[0].receipts = 5;
  blackmail(s);
  assert.ok(s.plot !== null, 'not enough proof');
  s.rivals[0].receipts = 10;
  blackmail(s);
  assert.equal(s.plot, null);
  assert.equal(s.share, 30);
  assert.equal(s.secrets, 6);
  assert.equal(s.rivals[0].receipts, 4 + 3, 'spent, plus proof of the attempt');
});

test('protection costs more when more is at stake', () => {
  const price = (gen: number, run: boolean) => {
    const s = Object.assign(rich(), { gen, agiProgress: run ? 10 : null, training: run ? null : { total: 40, done: 5, lock: 0 } });
    plot(s, 'sabotage', run ? 11 : 30);
    return blockCost(s, s.plot!).influence;
  };
  assert.ok(price(1, false) < price(3, false) && price(3, false) < price(4, true));
});

test('counter-bids wait for room and cannot be stalled away', () => {
  const s = rich();
  launchTakeover(s, s.rivals[3]);
  s.takeover!.counterAt = 10;
  s.event = { id: 'memo', secondsLeft: 99 };
  s.feud = { attacker: 0, victim: 1, kind: 'agi', power: 2, secondsLeft: 99 };
  for (let i = 0; i < 40; i++) tickTakeover(s);
  assert.equal(s.takeover!.secondsLeft, 10, 'the clock holds');
  s.feud = null;
  tickTakeover(s);
  assert.notEqual(s.takeover!.bidder, null);
});

test('sabotage always lands while the run is still on', () => {
  let seen = 0;
  for (let i = 0; i < 1500; i++) {
    const s = rich();
    s.training = { total: 30, done: Math.floor(Math.random() * 30), lock: 0.4 };
    maybeAnnouncePlot(s);
    if (s.plot?.kind !== 'sabotage') continue;
    seen++;
    assert.ok(s.plot.secondsLeft < s.training.total - s.training.done && s.plot.secondsLeft >= 6);
  }
  assert.ok(seen > 30);
});

test('events do exactly what the button says', () => {
  for (const ev of EVENTS) {
    const free = ev.options[ev.options.length - 1];
    assert.ok(!free.pay, `${ev.id}: the default must be free`);
    for (let i = 0; i < ev.options.length; i++) for (let k = 0; k < 6; k++) {
      const s = Object.assign(rich(), { gen: 3, heat: 40, stage: 3 });
      s.event = { id: ev.id, secondsLeft: 5 };
      const o = ev.options[i];
      const p = optionPrice(s, o);
      const before = { cash: s.cash, inf: s.influence, sum: total(s) };
      const texts = [o.win, o.lose].map((e) => effectParts(s, e).map((x) => x.text));
      resolveEvent(s, i);
      assert.equal(s.event, null);
      assert.ok(texts.some((t) => t.every((x) => s.log.some((l) => l.text.includes(x)))), ev.id);
      if (!o.win?.cash && !o.lose?.cash && !o.lose?.cashPct) assert.equal(s.cash, before.cash - p.cash, ev.id);
      assert.ok(Math.abs(total(s) - before.sum) < 1e-9, ev.id);
    }
  }
});

test('feuds: a reported crime is public, a warning brings proof and a truce, share is conserved', () => {
  const at = (c: 'pile' | 'report' | 'warn' | 'ignore') => {
    const s = rich();
    const before = total(s);
    s.feud = { attacker: 0, victim: 1, kind: 'share', power: 3, secondsLeft: 5 };
    resolveFeud(s, c);
    assert.ok(Math.abs(total(s) - before) < 1e-9);
    return s;
  };
  assert.equal(at('report').rivals[0].heat, WEIGHT.shady);
  assert.equal(at('ignore').rivals[0].heat, WEIGHT.shady / 2);
  assert.ok(at('warn').rivals[1].truce > 0 && at('warn').rivals[0].receipts === WEIGHT.shady);
  assert.ok(at('pile').share > 30);
  assert.ok(at('ignore').rivals[0].share > at('warn').rivals[0].share);
});

test('rivals are raided at 100 heat', () => {
  const s = rich();
  const r = s.rivals[0];
  const [share, sum] = [r.share, total(s)];
  addRivalHeat(s, r, 120);
  assert.ok(r.share < share && r.heat < 100);
  assert.ok(Math.abs(total(s) - sum) < 1e-9);
});

test('the favorite changes from run to run', () => {
  const picks = new Set(Array.from({ length: 60 }, () => createGame(newMeta()).rivals.reduce((a, b) => (b.grow > a.grow ? b : a)).name));
  assert.equal(picks.size, 4);
});

test('takeover: win, counter-bid, raise, lose', () => {
  const target = 3;
  const won = rich();
  const before = total(won);
  launchTakeover(won, won.rivals[target]);
  for (let i = 0; i < 80 && won.takeover; i++) { raiseBid(won); tickTakeover(won); raiseBid(won); }
  assert.equal(won.rivals[target].share, 0);
  assert.equal(won.acquisitions, 1);
  assert.ok(Math.abs(total(won) - before) < 1e-9, 'share is conserved');

  const lost = rich();
  launchTakeover(lost, lost.rivals[target]);
  lost.takeover!.bidder = 1;
  walkAway(lost);
  assert.equal(lost.rivals[target].share, 0);
  assert.ok(lost.rivals[1].share > 22);
  assert.equal(lost.acquisitions, 0);
});

test('every decision has a free default that does what the clock does', () => {
  const setups: [string, (s: GameState) => void][] = [
    ...(['undercut', 'headhunt', 'leak', 'sabotage'] as const).map((k): [string, (s: GameState) => void] => [k, (s) => { s.agiProgress = 50; s.secrets = 10; plot(s, k, 10); }]),
    ['bid', (s) => { launchTakeover(s, s.rivals[1]); s.takeover!.bidder = 2; s.takeover!.secondsLeft = 1; }],
    ['feud', (s) => { s.feud = { attacker: 1, victim: 2, kind: 'share', power: 2, secondsLeft: 1 }; }],
    ...EVENTS.map((e): [string, (s: GameState) => void] => [e.id, (s) => { s.event = { id: e.id, secondsLeft: 1 }; }]),
  ];
  for (const [name, open] of setups) {
    const s = rich();
    open(s);
    const [d, ...rest] = decisions(s);
    assert.equal(rest.length, 0, name);
    assert.ok(d.fallback.results.every((r) => r.parts.length > 0), name);
    const [cash, inf] = [s.cash, s.influence];
    decide(s, d.id, d.fallback.key);
    assert.equal(decisions(s).length, 0, name);
    assert.ok(s.cash >= cash && s.influence >= inf, `${name}: the default costs something`);
  }
});

test('taking the hit does the same as running out of time', () => {
  const [now, later] = [rich(), rich()];
  for (const s of [now, later]) { s.secrets = 10; plot(s, 'leak', 10); }
  takeHit(now);
  tickPlot(later);
  assert.equal(now.plot, null);
  assert.deepEqual([now.heat, now.unanswered, now.plotCooldown], [later.heat, later.unanswered, later.plotCooldown]);
  assert.equal(now.unanswered, 1);
});

test('nemesis: set by a loss, angry next run, cleared by a real win', () => {
  const m = newMeta();
  const s = createGame(m);
  endGame(s, 'loss', 'x', 'OpenMind');
  settleRun(m, s);
  assert.equal(m.nemesis, 'OpenMind');
  const r = createGame(m);
  assert.ok(r.rivals[0].nemesis && r.rivals[0].grudge > 0);
  const sale = createGame(m);
  endGame(sale, 'sale', 'x');
  settleRun(m, sale);
  assert.equal(m.nemesis, 'OpenMind');
  const before = m.points;
  endGame(r, 'agi', 'x');
  settleRun(m, r);
  settleRun(m, r);
  assert.equal(m.nemesis, null);
  assert.equal(m.points, before + settlementPreview(r, 'agi'));
  assert.deepEqual(m.record.byTier[0], [1, 3]);
});

test('buying the nemesis pays revenge once, even when the run is lost', () => {
  const m = Object.assign(newMeta(), { nemesis: 'OpenMind' });
  const s = Object.assign(createGame(m), { cash: 1e6, influence: 1000, share: 30, gen: 2 });
  const plain = settlementPreview(s, 'sale');
  assert.equal(settlementPreview(s, 'agi'), plain + 100 + REVENGE_POINTS);
  s.takeover = { target: 0, paid: 1, secondsLeft: 1, rounds: 2, bidder: null, counterAt: null };
  s.rivals[0].share = 1;
  tickTakeover(s);
  assert.ok(s.avenged);
  endGame(s, 'loss', 'x', 'DeepFathom');
  const due = settlementPreview(s, 'loss');
  assert.ok(due >= REVENGE_POINTS);
  settleRun(m, s);
  assert.equal(m.points, due);
  assert.equal(m.record.revenges, 1);
  assert.equal(m.nemesis, 'DeepFathom');
});

test('profiles from v0.6 load; perks respect slots', () => {
  const m = parseMeta({ points: 30, runs: 4, labName: 'Old' });
  assert.equal(m.points, 30);
  assert.deepEqual(m.perks, []);
  togglePerk(m, 'fixer');
  togglePerk(m, 'raider');
  assert.deepEqual(m.perks, ['fixer']);
  assert.equal(parseMeta('junk').points, 0);
});

test('200 bot runs: numbers stay finite and share is conserved', () => {
  for (let i = 0; i < 200; i++) {
    const s = play(TIERS[i % 5].min, { ...BASE, ops: ['sab', 'acq', 'pr', 'poach', 'smear', 'spy'], defend: i % 2 ? 'block' : 'blackmail', perks: ['raider', 'insider', 'dumping', 'autopilot'] }, i);
    assert.ok(s.ended, `run ${i} ended`);
    for (const v of [s.cash, s.research, s.influence, s.share, s.heat, playerAgi(s)]) assert.ok(Number.isFinite(v) && v >= 0, `run ${i}`);
    assert.ok(Math.abs(total(s) - 100) < 1e-6, `run ${i} share ${total(s)}`);
  }
});

test('proof: nothing from strangers, half from an attempt, all from a crime that landed', () => {
  const s = Object.assign(rich(), { agiProgress: 50 });
  const r = s.rivals[0];
  plot(s, 'sabotage', 5);
  takeHit(s);
  assert.equal(r.receipts, 0);
  plot(s, 'sabotage', 5);
  tracePlot(s);
  blockPlot(s);
  assert.equal(r.receipts, WEIGHT.crime / 2);
  plot(s, 'sabotage', 5);
  tracePlot(s);
  takeHit(s);
  assert.equal(r.receipts, WEIGHT.crime * 1.5);
});

test('a true story costs no heat and publishes the proof; a rumor is weak, dirty and wears out', () => {
  const s = rich();
  s.targetIdx = 1;
  s.rivals[1].receipts = 18;
  const price = opInfluenceCost(s, 'smear');
  runOp(s, 'smear');
  assert.deepEqual([s.heat, s.secrets, s.rivals[1].heat, s.rivals[1].receipts], [0, 0, 24, 0]);
  assert.equal(opInfluenceCost(s, 'smear'), price, 'the truth does not wear out');
  s.cooldowns.smear = 0;
  runOp(s, 'smear');
  assert.deepEqual([s.heat, s.secrets, s.rivals[1].heat], [3, 3, 30]);
  assert.ok(opInfluenceCost(s, 'smear') > price);
});

test('the weight of an act never disappears: heat now plus secrets later', () => {
  for (const bad of Object.keys(WEIGHT) as Badness[]) for (const seen of ['public', 'suspected', 'secret'] as const) {
    const a = act(bad, seen);
    assert.equal(a.heat + a.secrets, WEIGHT[bad]);
  }
  const s = rich();
  s.targetIdx = 0;
  s.rivals[0].agi = 50;
  runOp(s, 'sab');
  assert.deepEqual([s.heat, s.secrets], [6, 6]);
  plot(s, 'leak', 6);
  tickPlot(s);
  assert.deepEqual([s.heat, s.secrets], [12, 0]);
});

test('coming clean disarms a leak and costs a third', () => {
  const s = rich();
  s.secrets = 24;
  plot(s, 'leak', 24);
  runOp(s, 'confess');
  assert.ok(Math.abs(s.heat - 8) < 1e-9 && s.secrets === 0);
  tickPlot(s);
  assert.equal(s.plot, null);
  assert.ok(Math.abs(s.heat - 8) < 1e-9);
  assert.equal(s.unanswered, 0);
});

test('nobody leaks when there is nothing to hide', () => {
  for (let i = 0; i < 300; i++) {
    const s = rich();
    maybeAnnouncePlot(s);
    assert.notEqual(s.plot?.kind, 'leak');
  }
});

test('events: every heat comes from the scale, and a failed lie costs half as much again', () => {
  const w = Object.values(WEIGHT);
  const allowed = new Set([...w, ...w.map((x) => x / 2), ...w.map((x) => Math.round(x * 1.5)), ...w.map((x) => Math.round(x * 0.75)), GOOD.heat, GREAT.heat]);
  for (const e of EVENTS) for (const o of e.options) for (const f of [o.win, o.lose]) {
    for (const v of [f?.heat, f?.leaderHeat]) if (v) assert.ok(allowed.has(v), `${e.id} ${o.label}: ${v}`);
  }
  // Blaming the leader gives them what you would have had; a failed lie half as much again.
  for (const e of EVENTS) for (const o of e.options) if (o.win?.leaderHeat) {
    const free = e.options[e.options.length - 1].win!.heat!;
    assert.equal(o.win.leaderHeat, free, e.id);
    assert.equal(o.lose!.heat, Math.round(free * 1.5), e.id);
  }
});

test('heat slows both sides the same way', () => {
  assert.deepEqual([39, 40, 69, 70].map(drag), [1, HEAT.slow, HEAT.slow, HEAT.crawl]);
  const speed = (heat: number) => {
    const s = rich();
    Object.assign(s.rivals[0], { heat, share: 20, grow: 1 });
    s.ticks = 0;
    tickRivals(s);
    return s.rivals[0].agi;
  };
  assert.ok(Math.abs(speed(50) / speed(0) - HEAT.slow) < 1e-9);
  const lab = (heat: number) => researchRate(Object.assign(rich(), { heat, researchers: 9, groundCompute: 50 }));
  assert.ok(Math.abs(lab(50) / lab(0) - HEAT.slow) < 1e-9);
});

test('the final run: nothing cools, sabotage grows, and rivals in theirs heat up', () => {
  const s = Object.assign(rich(), { agiProgress: 10, heat: 20, groundCompute: 50 });
  tickSecond(s);
  assert.ok(s.heat > 20);
  const mean = (agiProgress: number) => {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < 400; i++) {
      const g = Object.assign(rich(), { agiProgress });
      maybeAnnouncePlot(g);
      if (g.plot?.kind === 'sabotage') { sum += g.plot.power; n++; }
    }
    assert.ok(n > 300, 'the final run is attacked at every chance');
    return sum / n;
  };
  assert.ok(mean(80) > mean(5) * 1.4);
  const r = Object.assign(rich().rivals[0], { agi: 80, heat: 30 });
  const g = rich();
  g.rivals[0] = r;
  tickRivals(g);
  coolRivals(g);
  assert.ok(g.rivals[0].heat > 30);
});

test('ignored attacks embolden rivals until the player pushes back', () => {
  const s = rich();
  plot(s, 'undercut', 2);
  tickPlot(s);
  assert.equal(s.unanswered, 1);
  plot(s, 'undercut', 2);
  blockPlot(s);
  assert.equal(s.unanswered, 0);
});

test('never more than two decisions at once', () => {
  let two = 0;
  for (let seed = 1; seed <= 12; seed++) {
    setSeed(seed);
    const s = rich();
    s.share = 25;
    for (let i = 0; i < 400 && !s.ended; i++) {
      if (!s.takeover && i % 40 === 0) launchTakeover(s, s.rivals[3]);
      tick(s);
      assert.ok(openDecisions(s) <= 2, `seed ${seed}, second ${i}`);
      if (openDecisions(s) === 2) two++;
    }
  }
  assert.ok(two > 0);
});

test('scaling laws: buying the maximum never overspends', () => {
  const s = L.newLab();
  for (const cash of [12, 100, 5e3, 1e6, 3.3e9]) {
    s.cash = cash;
    const n = L.affordable(s, 'owned', 0);
    assert.ok(n >= 1 && L.unitCost(s, 'owned', 0, n) <= cash && L.unitCost(s, 'owned', 0, n + 1) > cash, String(cash));
    L.buy(s, 'owned', 0, n);
    assert.ok(s.cash >= 0);
    s.owned[0] = 0;
  }
});

test('scaling laws: publishing keeps citations and breakthroughs, and pays once', () => {
  const s = L.newLab();
  Object.assign(s, { model: 6, runResearch: 1e9, cash: 1e6, projects: ['p1'], citations: 10 });
  L.buyBreakthrough(s, 'b2');
  const gain = L.citationsFor(s);
  assert.ok(gain > 0 && L.publish(s));
  assert.equal(s.citations, 10 + gain);
  assert.deepEqual([s.model, s.owned[0], s.cash, s.projects.length, s.breakthroughs.length], [2, 10, 0, 0, 1]);
  assert.equal(L.publish(s), false);
});

test('scaling laws: time away is capped and pays half without the night shift', () => {
  const s = L.newLab();
  s.owned[0] = 5;
  const rate = L.cashRate(s);
  assert.ok(Math.abs(L.away(s, 3600).cash - rate * 1800) < 1e-6);
  assert.equal(L.away(s, 1e9).seconds, 8 * 3600);
  assert.equal(L.away(s, -50).cash, 0);
});

test('scaling laws: the internet runs out, once', () => {
  const s = L.newLab();
  s.model = 3;
  s.sources[0] = 40;
  for (let i = 0; i < 4000; i++) L.step(s, 1);
  assert.ok(Math.abs(s.data - DATA.internet) < 1e-6);
  assert.equal(L.dataRate(s), 0);
});

test('scaling laws: training needs data, dark hardware makes less, trust moves cash', () => {
  const s = L.newLab();
  Object.assign(s, { model: 6, research: 1e30, data: 0 });
  assert.equal(L.trainModel(s), false);
  s.owned[3] = 100;
  const dim = L.compute(s);
  assert.ok(L.powered(s) < 1);
  s.plants[2] = 10;
  assert.ok(L.powered(s) === 1 && L.compute(s) > dim);
  s.trust = 100;
  const loved = L.cashRate(s);
  s.trust = 0;
  assert.ok(Math.abs(loved / L.cashRate(s) - 3) < 1e-9);
  assert.ok(L.decide(s, 0) && s.answers[3] === 0);
});

test('scaling laws: old saves keep their lights on', () => {
  const { data, scraped, trust, programs, answers, sources, plants, ...old } = Object.assign(L.newLab(), { model: 8, owned: [60, 52, 70, 40, 22, 9, 3, 0] });
  assert.equal(L.powered(L.parseLab(old)!), 1);
});

test('scaling laws: the ending needs the player, and saves survive', () => {
  const s = L.newLab();
  Object.assign(s, { model: 11, research: 1e30, data: 1e30, breakthroughs: ['b8'] });
  L.step(s, 1);
  assert.equal(s.finishedAt, null);
  assert.ok(L.trainModel(s) && s.finishedAt !== null);
  assert.deepEqual(L.parseLab(JSON.parse(JSON.stringify(s))), s);
  for (const bad of [null, 'x', { cash: 'a' }, { owned: 3 }]) assert.equal(L.parseLab(bad), null);
});

console.log(`\n${count} passed`);
