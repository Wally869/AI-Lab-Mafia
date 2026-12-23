/**
 * Pure simulation core. No DOM, no timers, no Svelte: every function takes a
 * GameState and mutates it deterministically (modulo Math.random). This is the
 * module you would port to a Rust server for authoritative multiplayer — the
 * UI layer only renders state and forwards intents.
 */
import {
  AGI_RUN,
  BUILDINGS,
  ECON,
  MILESTONE_INFLUENCE,
  MONOPOLY_SHARE,
  OPEN_MARKET_START,
  OP_COOLDOWNS,
  PERK,
  GRUDGE,
  RIVAL_TICK_SECONDS,
  PLAYER_START_SHARE,
  RIVAL_DEFS,
  RIVAL_GROWTH,
  TECH,
  TECHS,
  RIVAL_START_SHARES,
  SHARE_MILESTONES,
  STRUCTURAL,
  TIERS,
  TRAIN_RUNS,
} from './constants';
import { addHeat, addRivalHeat, commit, endGame, heatStr, inFinalRun, pushLog, storySize } from './effects';
import { ACTS, drag, GOOD, HEAT } from './heat';
import { eventById, resolveEvent } from './events';
import {
  acquisitionCost,
  canAcquire,
  aliveRivals,
  currentTarget,
  demand,
  inferenceCapacity,
  netCashFlow,
  hasPerk,
  opInfluenceCost,
  prCost,
  pricingShareDrift,
  researchRate,
  rivalPace,
  spyGain,
  techCost,
  tierIndex,
  totalCompute,
} from './helpers';
import { coolRivals, maybeSpawnEvent, maybeStartFeud, maybeIncident, tickFeud, tickStage } from './world';
import { launchTakeover, maybeAnnouncePlot, provoke, tickPlot, tickTakeover } from './rivalry';
import type { FounderMeta, GameState, OpKey, PerkKey, Rival, StructuralKey, TechKey } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createGame(meta: FounderMeta): GameState {
  const tier = TIERS[tierIndex(meta.points)];
  const perks = meta.perks.slice(0, tier.perkSlots);
  const has = (k: PerkKey) => perks.includes(k);
  const researchers = tier.researchers + (has('dreamteam') ? PERK.dreamteamResearchers : 0);
  const cash = tier.cash + (has('angel') ? PERK.angelCash : 0);

  const shares = shuffle(RIVAL_START_SHARES);
  const growth = shuffle(RIVAL_GROWTH);
  const rivals: Rival[] = RIVAL_DEFS.map((d, i) => ({
    ...d,
    share: shares[i],
    grow: growth[i],
    agi: 0,
    heat: 0,
    receipts: 0,
    truce: 0,
    doing: '',
    warnedAgi50: false,
    warnedAgi80: false,
    warnedShare45: false,
    grudge: d.name === meta.nemesis ? GRUDGE.nemesisStart : 0,
    nemesis: d.name === meta.nemesis,
  }));

  const state: GameState = {
    cash,
    research: 0,
    influence: tier.influence,
    heat: 0,
    secrets: 0,
    share: PLAYER_START_SHARE,
    openMarket: OPEN_MARKET_START,
    groundCompute: tier.datacenters * 8 + (tier.datacenters > 0 ? 1 : 0),
    orbitalCompute: 0,
    researchers,
    lobbyists: tier.lobbyists,
    gen: 1,
    training: null,
    agiProgress: null,
    alloc: 50,
    pricing: 50,
    targetIdx: 0,
    incomeMult: tier.incomeMult,
    researchMult: tier.researchMult * (has('dreamteam') ? PERK.dreamteamResearch : 1),
    heatGainMult: has('regulator') ? PERK.regulatorHeat : 1,
    opexMult: 1,
    hardwareMult: 1,
    computeMult: 1,
    opsec: false,
    captured: false,
    scienceCosts: [80, 60],
    prUses: 0,
    sabUses: 0,
    poachUses: 0,
    smearUses: 0,
    acquisitions: 0,
    shortageT: 0,
    brainDrainT: 0,
    brokeTicks: 0,
    ticks: 0,
    lastOutageTick: -100,
    heatWarned: false,
    milestones: {},
    peakHeat: 0,
    runNumber: meta.runs,
    tierName: tier.name,
    buildings: BUILDINGS.map((b, i) => ({
      cost: b.baseCost,
      count: b.effect === 'researcher' ? researchers
        : b.effect === 'lobbyist' ? tier.lobbyists
        : i === 1 ? tier.datacenters
        : i === 0 && tier.datacenters > 0 ? 1
        : 0,
    })),
    cooldowns: { pr: 0, poach: 0, spy: 0, smear: 0, sab: 0, bribe: 0, acq: 0, confess: 0 },
    rivals,
    perks,
    league: tier.league,
    startCash: cash,
    startGen: 1,
    plot: null,
    plotCooldown: 0,
    unanswered: 0,
    takeover: null,
    event: null,
    recentEvents: [],
    lastEventTick: 0,
    feud: null,
    lastFeudTick: 0,
    lastIncident: '',
    lastIncidentTick: 0,
    stage: 0,
    tech: { security: 0, intel: 0, agents: 0, safety: 0 },
    log: [],
    logId: 0,
    ended: false,
    outcome: null,
  };

  pushLog(
    state,
    `${meta.labName || 'Your lab'} is founded. Run #${meta.runs} as ${tier.name} (${meta.points} pts). Reminder: any lab reaching ${MONOPOLY_SHARE}% share — including rivals — ends the game.`,
  );
  const hot = rivals.reduce((a, b) => (b.grow > a.grow ? b : a));
  pushLog(state, `Analysts' pick this season: ${hot.name} is growing fastest.`);
  if (meta.nemesis) {
    pushLog(state, `${meta.nemesis}'s CEO sends flowers to your last company's funeral. The card says 'again?'`);
  }
  return state;
}

// ---------------------------------------------------------------------------
// Player actions
// ---------------------------------------------------------------------------

export function answerPrompt(s: GameState): void {
  if (s.ended) return;
  // Scales with gen so clicking stays a real early lever; automation still
  // outscales it eventually — being outscaled by the clanker is the theme.
  s.cash += ECON.clickCash * s.gen * s.incomeMult;
  if (Math.random() < 0.3) s.research += 0.5 * s.gen;
}

export function buyBuilding(s: GameState, index: number): void {
  if (s.ended) return;
  const def = BUILDINGS[index];
  const b = s.buildings[index];
  const isHardware = def.effect === 'ground' || def.effect === 'orbital';
  const price = isHardware ? b.cost * s.hardwareMult : b.cost;
  if (s.cash < price) return;
  if (def.minGen && s.gen < def.minGen) return;

  s.cash -= price;
  b.cost = Math.ceil(b.cost * def.growth);

  if (def.failChance && Math.random() < def.failChance) {
    s.cash += price * 0.6;
    pushLog(s, 'LAUNCH FAILURE. The rocket performs an unscheduled disassembly. Insurance covers 60%.');
    return;
  }

  b.count += 1;
  switch (def.effect) {
    case 'ground':
      s.groundCompute += def.amount;
      break;
    case 'orbital':
      s.orbitalCompute += def.amount;
      pushLog(s, `Orbital GPU farm deployed. ${def.amount} PFLOPs now compute in the cold silence of space.`);
      break;
    case 'researcher':
      s.researchers += def.amount;
      break;
    case 'lobbyist':
      s.lobbyists += def.amount;
      break;
  }
}

export function buyScience(s: GameState, index: 0 | 1): void {
  if (s.ended || s.research < s.scienceCosts[index]) return;
  s.research -= s.scienceCosts[index];
  if (index === 0) {
    s.scienceCosts[0] = Math.ceil(s.scienceCosts[0] * 1.55);
    s.computeMult = Math.round((s.computeMult + 0.1) * 10) / 10;
    pushLog(s, `Inference stack optimized. Same GPUs, ${Math.round((s.computeMult - 1) * 100)}% more effective compute.`);
  } else {
    s.scienceCosts[1] = Math.ceil(s.scienceCosts[1] * 1.4);
    s.influence += 10;
    const grabbed = Math.min(0.5, s.openMarket);
    s.openMarket -= grabbed;
    s.share += grabbed;
    commit(s, GOOD);
    pushLog(s, 'Paper published. Citations roll in, regulators soften. +10 influence.');
  }
}

export function startTraining(s: GameState): void {
  if (s.ended || s.training || s.agiProgress !== null) return;
  if (s.gen < 4) {
    const spec = TRAIN_RUNS[s.gen];
    if (!spec || s.research < spec.research || s.cash < spec.cash) return;
    s.research -= spec.research;
    s.cash -= spec.cash;
    s.training = { total: spec.seconds, done: 0, lock: spec.lock };
    pushLog(s, `Training run for Gen ${s.gen + 1} begins. The datacenter hums ominously.`);
  } else {
    if (s.research < AGI_RUN.research || s.cash < AGI_RUN.cash) return;
    s.research -= AGI_RUN.research;
    s.cash -= AGI_RUN.cash;
    s.agiProgress = 0;
    commit(s, ACTS.agiRun);
    pushLog(s, 'THE AGI RUN BEGINS. Someone leaks it within the hour. The world holds its breath.');
  }
}

export function canRunOp(s: GameState, key: OpKey): boolean {
  if (s.ended || s.cooldowns[key] > 0) return false;
  if (key === 'pr') return s.cash >= prCost(s);
  if (s.influence < opInfluenceCost(s, key)) return false;
  const t = currentTarget(s);
  switch (key) {
    case 'poach':
    case 'smear':
    case 'spy':
      return t !== null;
    case 'sab':
      return t !== null && t.agi >= 8;
    case 'confess':
      return s.secrets > 0;
    case 'acq':
      return s.takeover === null && t !== null && canAcquire(s, t) && s.cash >= acquisitionCost(s, t);
    default:
      return true;
  }
}

export function runOp(s: GameState, key: OpKey): void {
  if (!canRunOp(s, key)) return;
  const target = currentTarget(s);

  switch (key) {
    case 'pr': {
      s.cash -= prCost(s);
      s.prUses += 1;
      s.cooldowns.pr = OP_COOLDOWNS.pr;
      // Free customers first; the shortfall is raided from rivals at reduced
      // efficiency so the blitz stays useful when the open market runs dry.
      const want = (0.6 + 0.5 * s.gen) * (0.8 + Math.random() * 0.5);
      const fromOpen = Math.min(want, s.openMarket);
      s.openMarket -= fromOpen;
      s.share += fromOpen;
      let fromRivals = 0;
      const shortfall = want - fromOpen;
      if (shortfall > 0) {
        const pool = aliveRivals(s);
        const total = pool.reduce((sum, r) => sum + r.share, 0);
        if (total > 0) {
          const take = Math.min(shortfall * ECON.blitzRivalEfficiency, total);
          for (const r of pool) {
            const t = take * (r.share / total);
            r.share -= t;
            fromRivals += t;
          }
          s.share += fromRivals;
        }
      }
      const got = fromOpen + fromRivals;
      pushLog(
        s,
        `Marketing blitz lands. +${got.toFixed(1)}% market share${
          fromRivals > fromOpen ? ', mostly converted from rival customers' : ' from the open market'
        }.`,
      );
      break;
    }
    case 'poach': {
      if (!target) return;
      s.influence -= opInfluenceCost(s, 'poach');
      s.poachUses += 1;
      s.cooldowns.poach = OP_COOLDOWNS.poach;
      commit(s, ACTS.poach);
      s.researchers += ECON.poachResearchers;
      target.agi = Math.max(0, target.agi - ECON.poachAgi);
      pushLog(s, `${ECON.poachResearchers} researchers leave ${target.name} for you. Their AGI progress slips ${ECON.poachAgi}%.`);
      provoke(target);
      break;
    }
    case 'spy': {
      if (!target) return;
      s.influence -= opInfluenceCost(s, 'spy');
      s.cooldowns.spy = OP_COOLDOWNS.spy;
      commit(s, ACTS.spy);
      const gain = spyGain(s);
      s.research += gain;
      target.receipts += HEAT.dirt;
      pushLog(s, `A USB stick changes hands in a parking garage. +${gain} research from ${target.name}, and ${HEAT.dirt} heat worth of proof.`);
      provoke(target);
      break;
    }
    case 'smear': {
      if (!target) return;
      s.influence -= opInfluenceCost(s, 'smear');
      const proof = target.receipts > 0;
      if (!proof) s.smearUses += 1;
      s.cooldowns.smear = OP_COOLDOWNS.smear;
      commit(s, proof ? ACTS.story : ACTS.rumor);
      const lost = Math.min(ECON.smearShare / target.defense, target.share);
      target.share -= lost;
      s.openMarket += lost;
      const hot = storySize(target);
      target.receipts -= Math.min(target.receipts, HEAT.storyMax);
      pushLog(s, proof
        ? `A journalist gets the whole folder on ${target.name}: names, dates, invoices. ${target.name} +${hot} heat, −${lost.toFixed(1)}% share.`
        : `A rumor about ${target.name} does the rounds. Nobody can prove it. ${target.name} +${hot} heat, −${lost.toFixed(1)}% share.`);
      provoke(target);
      addRivalHeat(s, target, hot);
      break;
    }
    case 'sab': {
      if (!target) return;
      s.influence -= opInfluenceCost(s, 'sab');
      s.sabUses += 1;
      s.cooldowns.sab = OP_COOLDOWNS.sab;
      commit(s, ACTS.sabotage);
      target.agi = Math.max(0, target.agi - ECON.sabotageAgi);
      pushLog(s, `A 'power grid incident' corrupts ${target.name}'s checkpoint. Their AGI progress slips back ${ECON.sabotageAgi}%.`);
      provoke(target);
      break;
    }
    case 'bribe': {
      s.influence -= opInfluenceCost(s, 'bribe');
      s.cooldowns.bribe = OP_COOLDOWNS.bribe;
      const catchChance = 0.2 + s.heat / 300;
      if (Math.random() < catchChance) {
        s.influence = Math.max(0, s.influence - 15);
        const h = commit(s, ACTS.bribeCaught);
        pushLog(s, `The 'regulator' was wearing a wire. ${heatStr(h)}, and your contacts stop returning calls.`);
      } else {
        addHeat(s, -HEAT.bribe);
        pushLog(s, 'A generous donation to the Committee for Responsible Innovation. Files go missing.');
      }
      break;
    }
    case 'confess': {
      s.influence -= opInfluenceCost(s, 'confess');
      s.cooldowns.confess = OP_COOLDOWNS.confess;
      const out = s.secrets * HEAT.confess;
      s.secrets = 0;
      pushLog(s, `You publish a transparency report. Page 39 is interesting. ${heatStr(addHeat(s, out))}, and nothing left to hide.`);
      break;
    }
    case 'acq':
      if (target) launchTakeover(s, target);
      break;
  }
}

export function canBuyStructural(s: GameState, key: StructuralKey): boolean {
  if (s.ended) return false;
  switch (key) {
    case 'opsec':
      return !s.opsec && s.influence >= STRUCTURAL.opsec.influence && s.cash >= STRUCTURAL.opsec.cash;
    case 'capture':
      return !s.captured && s.influence >= STRUCTURAL.capture.influence && s.gen >= STRUCTURAL.capture.minGen;
    case 'cartel':
      return s.hardwareMult >= 1 && s.influence >= STRUCTURAL.cartel.influence && s.share >= STRUCTURAL.cartel.minShare;
  }
}

export function buyStructural(s: GameState, key: StructuralKey): void {
  if (!canBuyStructural(s, key)) return;
  switch (key) {
    case 'opsec':
      s.influence -= STRUCTURAL.opsec.influence;
      s.cash -= STRUCTURAL.opsec.cash;
      s.opsec = true;
      pushLog(s, 'Opsec team hired. They sweep for bugs, find three, and frame it as a win.');
      break;
    case 'capture':
      s.influence -= STRUCTURAL.capture.influence;
      s.captured = true;
      s.heatGainMult *= 0.6;
      pushLog(s, 'Three former staffers now write the AI regulations. Heat gain permanently reduced.');
      break;
    case 'cartel':
      s.influence -= STRUCTURAL.cartel.influence;
      s.hardwareMult = 0.7;
      s.opexMult = 0.7;
      pushLog(s, 'Exclusive fab allocation secured over a very long dinner. Hardware and opex −30%.');
      break;
  }
}

export function sellCompany(s: GameState): void {
  if (s.ended) return;
  endGame(s, 'sale', "You sell the company. The acquirer's CEO calls it 'visionary.' You call it an exit.");
}

export { resolveEvent };

export function canResearch(s: GameState, key: TechKey): boolean {
  const cost = techCost(s, key);
  return !s.ended && cost !== null && s.research >= cost;
}

export function buyTech(s: GameState, key: TechKey): void {
  if (!canResearch(s, key)) return;
  s.research -= techCost(s, key)!;
  s.tech[key] += 1;
  pushLog(s, `${TECHS.find((t) => t.key === key)!.name} level ${s.tech[key]} is running.`);
}

// ---------------------------------------------------------------------------
// Ticks
// ---------------------------------------------------------------------------

/** One game second. The only clock: everything runs on it. */
export function tick(s: GameState): void {
  tickSecond(s);
  if (s.ticks % RIVAL_TICK_SECONDS === 0) tickRivals(s);
  maybeStartFeud(s);
  maybeSpawnEvent(s);
}

/** Runs once per second. */
export function tickSecond(s: GameState): void {
  if (s.ended) return;
  s.ticks += 1;

  const net = netCashFlow(s);
  s.cash += net;
  s.research += researchRate(s);
  if (hasPerk(s, 'autopilot')) {
    for (let i = 0; i < PERK.autopilotClicks; i++) answerPrompt(s);
  }
  for (let i = 0; i < TECH.agentClicks * s.tech.agents; i++) answerPrompt(s);
  s.influence += s.lobbyists * ECON.lobbyistInfluence;

  // Success draws scrutiny; investigations are sticky.
  if (s.share > HEAT.scrutinyFloor) {
    addHeat(s, (s.share - HEAT.scrutinyFloor) * HEAT.scrutinyPerPoint);
  }
  // Every consolidated rival keeps antitrust eyes on you permanently.
  if (s.acquisitions > 0) addHeat(s, s.acquisitions * HEAT.perPurchase);
  s.heat = Math.max(0, s.heat - (s.agiProgress === null ? HEAT.coolPerSecond : 0) - TECH.coolPerLevel * s.tech.safety);

  // Pricing drift: cheap (and served) pulls customers in, costly bleeds them.
  const drift = pricingShareDrift(s);
  if (drift > 0) {
    const pool = aliveRivals(s);
    const totalAvail = pool.reduce((sum, r) => sum + r.share, 0) + s.openMarket;
    if (totalAvail > 0) {
      const take = Math.min(drift, totalAvail);
      for (const r of pool) {
        const t = take * (r.share / totalAvail);
        r.share -= t;
        s.share += t;
      }
      const tOpen = take * (s.openMarket / totalAvail);
      s.openMarket -= tOpen;
      s.share += tOpen;
    }
  } else if (drift < 0) {
    const pool = aliveRivals(s);
    const loss = Math.min(-drift, Math.max(0, s.share - 0.5));
    if (pool.length > 0 && loss > 0) {
      const total = pool.reduce((sum, r) => sum + r.share, 0) || 1;
      for (const r of pool) r.share += loss * (r.share / total);
      s.share -= loss;
    }
  }

  // Universal churn: every lab leaks a sliver back to the open market, so the
  // contested pool never dies and runaway leaders erode slightly.
  const playerLeak = s.share * ECON.openMarketChurn;
  s.share -= playerLeak;
  s.openMarket += playerLeak;
  for (const r of aliveRivals(s)) {
    const leak = r.share * ECON.openMarketChurn;
    r.share -= leak;
    s.openMarket += leak;
  }

  if (s.shortageT > 0) s.shortageT -= 1;
  if (s.brainDrainT > 0) s.brainDrainT -= 1;
  for (const k of Object.keys(s.cooldowns) as OpKey[]) {
    if (s.cooldowns[k] > 0) s.cooldowns[k] -= 1;
  }

  for (const r of s.rivals) r.grudge = Math.max(0, r.grudge - GRUDGE.decayPerSecond);
  tickPlot(s);
  tickTakeover(s);
  tickFeud(s);
  maybeIncident(s);
  tickStage(s);
  coolRivals(s);
  if (s.ended) return;

  if (s.event) {
    s.event.secondsLeft -= 1;
    if (s.event.secondsLeft <= 0) {
      const defaultIdx = eventById(s.event.id).options.length - 1;
      resolveEvent(s, defaultIdx);
    }
  }

  if (s.training) {
    s.training.done += 1;
    if (s.training.done >= s.training.total) {
      s.gen += 1;
      s.training = null;
      pushLog(s, `Gen ${s.gen} ships. Benchmarks tremble. Demand surges.`);
    }
  }

  if (s.agiProgress !== null) {
    s.agiProgress += (100 / AGI_RUN.seconds) * drag(s.heat);
    addHeat(s, HEAT.runPerSecond);
    if (s.ended) return;
    if (s.agiProgress >= 100) {
      endGame(
        s,
        'agi',
        "AGI ACHIEVED. The market becomes a historical footnote. So does everything else, but that's a sequel problem.",
      );
      return;
    }
  }

  // The monopoly clause cuts both ways: 60% share means you own the industry.
  if (s.share >= MONOPOLY_SHARE) {
    endGame(
      s,
      'consolidation',
      `You hit ${MONOPOLY_SHARE}% market share and de-facto own the industry. The regulators' filing is described as 'historic.'`,
    );
    return;
  }

  for (const m of SHARE_MILESTONES) {
    if (s.share >= m && !s.milestones[m]) {
      s.milestones[m] = true;
      s.influence += MILESTONE_INFLUENCE;
      pushLog(s, `Crossed ${m}% market share. Doors open. +${MILESTONE_INFLUENCE} influence.`);
    }
  }

  if (s.cash <= 0 && net < 0) {
    s.cash = 0;
    s.brokeTicks += 1;
    if (s.brokeTicks === 4) {
      pushLog(s, `PAYROLL WARNING: ${10 - s.brokeTicks}s of negative cash flow until insolvency. Cut costs or die.`);
    }
    if (s.brokeTicks >= 10) {
      endGame(s, 'loss', "Bankrupt. The megacluster is auctioned to a crypto company. Your researchers' badges stop working mid-swipe.");
      return;
    }
  } else {
    s.brokeTicks = 0;
  }

  // Unserved demand churns to rivals.
  const d = demand(s);
  const served = d > 0 ? inferenceCapacity(s) / d : 1;
  if (totalCompute(s) >= 4 && served < 0.65 && Math.random() < 0.3 && s.share > 1) {
    const a = aliveRivals(s);
    if (a.length > 0) {
      const r = a[Math.floor(Math.random() * a.length)];
      const loss = clamp(0.2 + Math.random() * 0.2, 0, s.share - 0.5);
      s.share -= loss;
      r.share += loss;
      if (s.ticks - s.lastOutageTick > 8) {
        s.lastOutageTick = s.ticks;
        pushLog(s, `Outages. Customers rage-quit to ${r.name}. Serve your demand or lose it.`);
      }
    }
  }

  if (s.heat >= HEAT.crawlAt && !s.heatWarned) {
    s.heatWarned = true;
    pushLog(s, "A subpoena arrives. Legal says 'don't panic,' which is worrying.");
  }
  if (s.heat < 60) s.heatWarned = false;
}

/** Runs once per rival tick (every 5 seconds). */
export function tickRivals(s: GameState): void {
  if (s.ended) return;
  const a = aliveRivals(s);
  if (a.length === 0) return;

  // AGI race progress and warnings.
  for (const r of a) {
    const gain = (ECON.rivalAgiBase + r.share * ECON.rivalAgiPerShare) * r.grow * rivalPace(s) * drag(r.heat);
    r.agi += gain;
    if (inFinalRun(r)) addRivalHeat(s, r, gain * HEAT.rivalPerPoint);
    if (r.agi >= 100) {
      endGame(
        s,
        'loss',
        `${r.name} achieves AGI first. Their model writes a polite email explaining why your company no longer needs to exist.`,
        r.name,
      );
      return;
    }
    if (r.agi >= 50 && !r.warnedAgi50) {
      r.warnedAgi50 = true;
      pushLog(s, `${r.name} hits 50% AGI progress. Their CEO starts wearing turtlenecks.`);
    }
    if (inFinalRun(r) && !r.warnedAgi80) {
      r.warnedAgi80 = true;
      pushLog(s, `${r.name.toUpperCase()} STARTS ITS FINAL RUN. Everyone turns on them. You have until 100%.`, 'bad');
    }
    if (r.share >= 45 && !r.warnedShare45) {
      r.warnedShare45 = true;
      pushLog(s, `WARNING: ${r.name} at ${r.share.toFixed(0)}% share — at ${MONOPOLY_SHARE}% they own the industry and you LOSE.`);
    }
  }

  maybeAnnouncePlot(s);

  // One weighted rival acts.
  const weights = a.map((r) => r.grow * (r.share > 35 ? 1.5 : 1));
  const totalWeight = weights.reduce((x, y) => x + y, 0);
  let pick = Math.random() * totalWeight;
  let actor = a[0];
  for (let i = 0; i < a.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      actor = a[i];
      break;
    }
  }

  const busy = (r: Rival) => s.feud !== null && [s.feud.attacker, s.feud.victim].includes(s.rivals.indexOf(r)) || r.doing === 'Attacking you';

  // Attacks on the player are announced plots; this is rivals growing and
  // feeding on each other.
  if (s.openMarket > 0.5 && Math.random() < 0.55) {
    const grabbed = Math.min((0.5 + Math.random() * 0.8) * actor.grow * drag(actor.heat), s.openMarket);
    s.openMarket -= grabbed;
    actor.share += grabbed;
    if (!busy(actor)) actor.doing = `Won ${grabbed.toFixed(1)}% new customers`;
  } else {
    const victims = a.filter((r) => r !== actor);
    if (victims.length > 0) {
      const victim = victims[Math.floor(Math.random() * victims.length)];
      const taken = Math.min(0.5 + Math.random() * 0.8, victim.share);
      victim.share -= taken;
      actor.share += taken;
      if (!busy(actor)) actor.doing = `Took ${taken.toFixed(1)}% from ${victim.name}`;
    }
  }

  // Small rivals can fold outright.
  for (const r of a) {
    if (r.share > 0.05 && r.share < 3.5 && s.takeover?.target !== s.rivals.indexOf(r) && Math.random() < 0.25) {
      s.openMarket += r.share;
      pushLog(s, `${r.name} runs out of runway and folds. ${r.share.toFixed(1)}% returns to the open market.`);
      r.share = 0;
    }
  }

  const monopolist = s.rivals.find((r) => r.share >= MONOPOLY_SHARE);
  if (monopolist && !s.ended) {
    endGame(
      s,
      'loss',
      `${monopolist.name} hits ${MONOPOLY_SHARE}% market share and de-facto owns the industry. You're acquired for an amount described as 'symbolic.'`,
      monopolist.name,
    );
  }
}
