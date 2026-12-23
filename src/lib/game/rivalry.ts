/**
 * Rivals as opponents: announced attacks (plots), grudges and contested
 * takeovers. Fairness rule for plots: what is coming, how much it costs and
 * how long is left are never hidden. Only the attacker's name can be.
 */
import { AGI_RUN, ECON, GRUDGE, OP_COOLDOWNS, PERK, PLOTS, TAKEOVER, TECH, REVENGE_POINTS } from './constants';
import { addHeat, addRivalHeat, endGame, heatStr, pushLog } from './effects';
import { acquisitionCost, aliveRivals, fmt, hasPerk, infPrice, moneyUnit, opInfluenceCost } from './helpers';
import { hasRoom } from './world';
import type { GameState, Plot, PlotKind, Rival, Takeover } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const alive = (r: Rival | undefined): r is Rival => r !== undefined && r.share > 0.05;

function weightedPick<T>(items: T[], weight: (t: T) => number): T {
  let pick = Math.random() * items.reduce((sum, t) => sum + weight(t), 0);
  for (const t of items) {
    pick -= weight(t);
    if (pick <= 0) return t;
  }
  return items[items.length - 1];
}

// ---------------------------------------------------------------------------
// Grudges
// ---------------------------------------------------------------------------

/** The player hit this rival. Vindictive rivals stay angry longer. */
export function provoke(r: Rival, amount: number = GRUDGE.perOp): void {
  r.grudge = Math.min(100, r.grudge + amount * (GRUDGE.base + r.retaliation));
  r.truce = 0;
}

export function mood(r: Rival): 'furious' | 'hostile' | 'wary' | 'calm' {
  return r.grudge >= 70 ? 'furious' : r.grudge >= GRUDGE.attackFloor ? 'hostile' : r.grudge >= 15 ? 'wary' : 'calm';
}

// ---------------------------------------------------------------------------
// Plots
// ---------------------------------------------------------------------------

/** How hard rivals go at the player [0,1]. */
function aggression(s: GameState): number {
  if (s.agiProgress !== null) return 1;
  const size = clamp((s.share - ECON.attackShareFloor) / ECON.attackShareRamp, 0, 1);
  const anger = aliveRivals(s).some((r) => r.grudge >= GRUDGE.attackFloor) ? 0.7 : 0;
  return Math.max(PLOTS.smallLabAggression, size, anger);
}

function rollPower(s: GameState, kind: PlotKind, aggr: number): number {
  const roll = 0.8 + Math.random() * 0.4;
  const hot = s.heat >= ECON.heatRevenueThreshold ? 1.3 : 1;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  switch (kind) {
    case 'undercut':
      return r1(clamp((0.6 + 1.6 * aggr) * roll * hot, 0.1, Math.max(0.1, s.share * 0.35)));
    case 'headhunt':
      return Math.round((12 + 13 * aggr) * roll);
    case 'leak':
      return Math.round((6 + 7 * aggr) * roll * hot);
    case 'sabotage':
      return Math.round((s.agiProgress !== null ? 11 : 30) * roll);
  }
}

export function maybeAnnouncePlot(s: GameState): void {
  if (s.ended || s.plot || !hasRoom(s) || s.plotCooldown > 0 || s.ticks < PLOTS.graceSeconds) return;
  const aggr = aggression(s);
  if (Math.random() > PLOTS.chance * aggr) return;
  const pool = s.rivals.map((r, i) => ({ r, i })).filter(({ r }) => alive(r) && r.truce <= 0);
  if (pool.length === 0) return;

  // Sabotage must land while the run still matters, or it is not worth announcing.
  const left = runSecondsLeft(s);
  const running = left > PLOTS.minWarnSeconds;
  const kinds: PlotKind[] = running
    ? ['sabotage', 'sabotage', 'undercut', 'leak', 'headhunt']
    : ['undercut', 'leak', 'headhunt'];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];

  const actor = weightedPick(pool, ({ r }) => r.grow * (1 + r.grudge / 25) * (r.signature === kind ? PLOTS.signatureWeight : 1));
  const others = pool.filter((p) => p.i !== actor.i);
  const insider = hasPerk(s, 'insider');
  const known = insider || others.length === 0 || Math.random() > PLOTS.unknownChance - TECH.intelKnown * s.tech.intel;
  const suspects = known
    ? [actor.i]
    : [actor.i, others[Math.floor(Math.random() * others.length)].i].sort((a, b) => a - b);
  const warn =
    (s.agiProgress !== null ? PLOTS.warnSecondsRun : PLOTS.warnSeconds) + (insider ? PERK.insiderSeconds : 0) + s.tech.intel;
  const total = kind === 'sabotage' ? Math.min(warn, left - 1) : warn;
  const bold = boldness(s.unanswered);
  const power = Math.round(rollPower(s, kind, aggr) * bold * 10) / 10;
  s.plot = { kind, actor: actor.i, known, suspects, power, secondsLeft: total, total };
  if (known) actor.r.doing = 'Attacking you';
}

/** How much stronger attacks are after this many got through in a row. */
export const boldness = (hits: number): number => 1 + PLOTS.emboldenPerHit * Math.min(hits, PLOTS.emboldenMaxHits);

/** What lands if the player does nothing. Same numbers landPlot() applies. */
export function plotStakes(s: GameState, p: Plot): string {
  switch (p.kind) {
    case 'undercut':
      return `−${Math.min(p.power, Math.max(0, s.share - 0.5)).toFixed(1)}% market share`;
    case 'headhunt':
      return `−${p.power}% of banked research, research halved for 10s`;
    case 'leak': {
      const h = p.power * s.heatGainMult;
      return `+${Number.isInteger(h) ? h : h.toFixed(1)} heat`;
    }
    case 'sabotage':
      return `−${p.power}% ${s.agiProgress !== null ? 'AGI run' : 'training'} progress`;
  }
}

/** Price of a guaranteed block. It grows with what is at stake. */
export function blockCost(s: GameState, p: Plot): { cash: number; influence: number } {
  const off = 1 - TECH.blockDiscount * s.tech.security;
  if (p.kind === 'undercut' || p.kind === 'headhunt') {
    return { cash: Math.round((PLOTS.blockCashUnits * moneyUnit(s) * off) / 10) * 10, influence: 0 };
  }
  const rate = PLOTS.blockPerPower[p.kind === 'leak' ? 'leak' : s.agiProgress !== null ? 'run' : 'training'];
  return { cash: 0, influence: infPrice(s, p.power * rate * off) };
}

export const traceCost = (s: GameState): number => infPrice(s, PLOTS.traceCost);
export const strikeCost = (s: GameState): number => infPrice(s, PLOTS.strikeCost);

function closePlot(s: GameState): void {
  if (s.plot?.known) {
    const r = s.rivals[s.plot.actor];
    r.caught.push(s.plot.kind);
    r.doing = '';
    addRivalHeat(s, r, PLOTS.knownHeat);
  }
  s.plot = null;
  s.plotCooldown = s.agiProgress !== null ? PLOTS.gapRun : PLOTS.gap;
}

export function canBlock(s: GameState): boolean {
  if (s.ended || !s.plot) return false;
  const c = blockCost(s, s.plot);
  return s.cash >= c.cash && s.influence >= c.influence;
}

export function blockPlot(s: GameState): void {
  if (!s.plot || !canBlock(s)) return;
  const c = blockCost(s, s.plot);
  s.cash -= c.cash;
  s.influence -= c.influence;
  const text: Record<PlotKind, string> = {
    undercut: 'You match the discount. Nobody switches.',
    headhunt: 'Retention bonuses go out. The recruiter gets a fruit basket.',
    leak: 'The story is quietly withdrawn for "further fact-checking".',
    sabotage: 'Your guards find the contractor in a server cage. He claims to be lost.',
  };
  s.unanswered = 0;
  pushLog(s, `BLOCKED: ${text[s.plot.kind]}`);
  closePlot(s);
}

export function canTrace(s: GameState): boolean {
  return !s.ended && s.plot !== null && !s.plot.known && s.influence >= traceCost(s);
}

/** Pay to learn who is behind the current plot. */
export function tracePlot(s: GameState): void {
  if (!s.plot || !canTrace(s)) return;
  s.influence -= traceCost(s);
  s.plot.known = true;
  s.plot.suspects = [s.plot.actor];
  pushLog(s, `Traced: ${s.rivals[s.plot.actor].name} is behind it.`);
}

/** Only an identified attacker can be hit. A guess never stops an attack. */
export function canStrike(s: GameState): boolean {
  return !s.ended && s.plot !== null && s.plot.known && s.influence >= strikeCost(s);
}

/** Hit the attacker before the attack lands. */
export function strikeFirst(s: GameState): void {
  const p = s.plot;
  if (!p || !canStrike(s)) return;
  s.influence -= strikeCost(s);
  addHeat(s, PLOTS.strikeHeat);
  if (s.ended) return;
  const r = s.rivals[p.actor];
  s.unanswered = 0;
  const taken = Math.min(PLOTS.strikeShare / r.defense, r.share);
  r.share -= taken;
  s.share += taken;
  r.agi = Math.max(0, r.agi - PLOTS.strikeAgi);
  provoke(r, GRUDGE.perOp / 2);
  pushLog(s, `STRUCK FIRST: ${r.name}'s plan leaks before it starts. +${taken.toFixed(1)}% share, their AGI progress slips ${PLOTS.strikeAgi}%.`);
  closePlot(s);
}

function landPlot(s: GameState, p: Plot): void {
  const actor = s.rivals[p.actor];
  // The cause and the cost are always stated, even when the culprit is not.
  const who = p.known ? actor.name : 'An unidentified lab';
  const stakes = plotStakes(s, p);
  s.unanswered += 1;
  switch (p.kind) {
    case 'undercut': {
      const lost = Math.min(p.power, Math.max(0, s.share - 0.5));
      s.share -= lost;
      actor.share += lost;
      pushLog(s, `${who} undercuts your prices. ${stakes}.`);
      break;
    }
    case 'headhunt':
      s.research *= 1 - p.power / 100;
      s.brainDrainT = Math.max(s.brainDrainT, 10);
      pushLog(s, `${who} hires your engineers away. ${stakes}.`);
      break;
    case 'leak': {
      const h = heatStr(addHeat(s, p.power));
      pushLog(
        s,
        p.known && actor.signature === 'leak'
          ? `${actor.name} publishes a 90-page safety report about you, then hosts a dinner for the regulators. ${h}.`
          : `${who} feeds your internal emails to the regulators. ${h}.`,
      );
      break;
    }
    case 'sabotage':
      if (s.opsec && Math.random() < 0.75) {
        pushLog(s, 'Opsec intercepts a contractor with a suspicious badge. The sabotage fails.');
      } else if (s.agiProgress !== null) {
        s.agiProgress = Math.max(0, s.agiProgress - p.power);
        pushLog(s, `SABOTAGE: ${who} corrupts your AGI checkpoint. ${stakes}.`);
      } else if (s.training) {
        s.training.done = Math.max(0, s.training.done - (s.training.total * p.power) / 100);
        pushLog(s, `SABOTAGE: ${who} hits your training run. ${stakes}.`);
      }
      break;
  }
}

/** Let the attack land now instead of waiting for the clock. */
export function takeHit(s: GameState): void {
  if (!s.plot || s.ended) return;
  landPlot(s, s.plot);
  closePlot(s);
}

export function tickPlot(s: GameState): void {
  if (s.plotCooldown > 0) s.plotCooldown -= 1;
  const p = s.plot;
  if (!p) return;
  const moot = p.kind === 'sabotage' && !s.training && s.agiProgress === null;
  if (moot || !alive(s.rivals[p.actor])) {
    pushLog(s, 'An attack against you falls apart on its own.');
    closePlot(s);
    return;
  }
  p.secondsLeft -= 1;
  if (p.secondsLeft <= 0) takeHit(s);
}

// ---------------------------------------------------------------------------
// Takeovers
// ---------------------------------------------------------------------------

export function launchTakeover(s: GameState, target: Rival): void {
  const cost = acquisitionCost(s, target);
  s.cash -= cost;
  s.influence -= opInfluenceCost(s, 'acq');
  s.cooldowns.acq = OP_COOLDOWNS.acq;
  s.takeover = {
    target: s.rivals.indexOf(target),
    secondsLeft: TAKEOVER.seconds,
    total: TAKEOVER.seconds,
    paid: cost,
    base: cost,
    bidder: null,
    rounds: 0,
    counterAt: null,
  };
  planCounter(s);
  provoke(target);
  pushLog(s, `You launch a hostile bid for ${target.name}. $${fmt(cost)} in escrow. The other labs are watching.`);
  addHeat(s, TAKEOVER.launchHeat);
}

export function raiseCost(s: GameState): number {
  return s.takeover ? Math.floor(s.takeover.base * TAKEOVER.counterFraction) : 0;
}

export function canRaise(s: GameState): boolean {
  return !s.ended && s.takeover !== null && s.takeover.bidder !== null && s.cash >= raiseCost(s);
}

export function raiseBid(s: GameState): void {
  const t = s.takeover;
  if (!t || !canRaise(s)) return;
  const cost = raiseCost(s);
  s.cash -= cost;
  t.paid += cost;
  t.bidder = null;
  t.rounds += 1;
  planCounter(s);
  pushLog(s, `You raise by $${fmt(cost)}. The bankers applaud. They get a percentage.`);
}

/** Give up a bid. A rival holding the high bid then takes the target. */
export function walkAway(s: GameState): void {
  const t = s.takeover;
  if (!t || s.ended) return;
  const refund = t.paid * TAKEOVER.refund;
  s.cash += refund;
  s.takeover = null;
  const target = s.rivals[t.target];
  const bidder = t.bidder === null ? undefined : s.rivals[t.bidder];
  if (alive(bidder)) {
    absorb(s, target, bidder);
    bidder.agi = Math.min(99, Math.max(bidder.agi, target.agi));
    pushLog(s, `${bidder.name} buys ${target.name} and its checkpoints instead. You get $${fmt(refund)} back and a bigger problem.`);
  } else {
    pushLog(s, `You drop the bid for ${target.name}. Lawyers keep the rest; $${fmt(refund)} comes back.`);
  }
}

function absorb(s: GameState, target: Rival, buyer: { share: number }): void {
  const kept = target.share * TAKEOVER.retention;
  buyer.share += kept;
  s.openMarket += target.share - kept;
  target.share = 0;
}

export function tickTakeover(s: GameState): void {
  const t = s.takeover;
  if (!t || s.ended) return;
  const target = s.rivals[t.target];
  if (!alive(target)) {
    s.cash += t.paid;
    s.takeover = null;
    pushLog(s, 'The takeover target no longer exists. Your money comes back.');
    return;
  }
  if (t.bidder !== null && !alive(s.rivals[t.bidder])) t.bidder = null;

  // A due counter-bid stops the clock until there is room to answer it.
  if (t.bidder === null && t.counterAt !== null && t.secondsLeft <= t.counterAt) {
    if (!hasRoom(s)) return;
    t.counterAt = null;
    if (counterBid(s, t)) return;
  }

  t.secondsLeft -= 1;
  if (t.secondsLeft <= 0) {
    if (t.bidder !== null) {
      walkAway(s);
      return;
    }
    s.takeover = null;
    absorb(s, target, s);
    s.acquisitions += 1;
    if (target.nemesis) {
      s.avenged = true;
      pushLog(s, `REVENGE: ${target.name} is yours. +${REVENGE_POINTS} founder points when this run ends, win or lose.`);
    }
    s.incomeMult *= 1.1;
    pushLog(s, `You own ${target.name}. 'A merger of equals,' says the press release. Income +10%, and the FTC buys a whiteboard.`);
    for (const r of aliveRivals(s)) provoke(r, GRUDGE.perOp / 2);
    addHeat(s, TAKEOVER.closeHeat);
    if (!s.ended && aliveRivals(s).length === 0) {
      endGame(s, 'consolidation', 'There is no industry left. There is only you. The DOJ files something described as historic.');
    }
    return;
  }

}

/** Decide now whether and when the next counter-bid comes, so stalling cannot prevent it. */
function planCounter(s: GameState): void {
  const t = s.takeover;
  if (!t) return;
  const odds = t.rounds >= (hasPerk(s, 'raider') ? 1 : 2) ? 0 : TAKEOVER.counterOdds[t.rounds];
  t.counterAt = Math.random() < odds ? 2 + Math.floor(Math.random() * Math.max(1, t.secondsLeft - 5)) : null;
}

function counterBid(s: GameState, t: Takeover): boolean {
  const target = s.rivals[t.target];
  const pool = s.rivals
    .map((r, i) => ({ r, i }))
    .filter(({ r, i }) => i !== t.target && alive(r) && r.share + target.share * TAKEOVER.retention < TAKEOVER.bidderShareCap);
  if (pool.length === 0) return false;
  const b = weightedPick(pool, ({ r }) => r.share * (1 + r.grudge / 50));
  t.bidder = b.i;
  t.secondsLeft = Math.max(t.secondsLeft, TAKEOVER.answerSeconds);
  pushLog(s, `COUNTER-BID: ${b.r.name} wants ${target.name} too. Raise or lose it to them.`);
  return true;
}

/** Seconds the current training or AGI run still needs. */
export function runSecondsLeft(s: GameState): number {
  if (s.agiProgress !== null) return Math.ceil(((100 - s.agiProgress) / 100) * AGI_RUN.seconds);
  return s.training ? Math.ceil(s.training.total - s.training.done) : 0;
}
