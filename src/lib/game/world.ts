/**
 * The world outside the player's lab: stages toward the singularity,
 * cyberattacks and other incidents, and rivals fighting each other.
 */
import { EVENT_GRACE_SECONDS, EVENT_SECONDS, FEUD, INCIDENT, MAX_OPEN, STAGES, TECH } from './constants';
import { addRivalHeat, commit, inFinalRun, pushLog } from './effects';
import { act, ACTS, blamed, FEUD_BADNESS, HEAT, WEIGHT } from './heat';
import { applyEffect, effectParts, EVENTS } from './events';
import { aliveRivals, infPrice, playerAgi } from './helpers';
import type { Effect, Feud, FeudChoice, GameState } from './types';

// ---------- decisions waiting for the player ----------

export function openDecisions(s: GameState): number {
  return Number(s.plot !== null) + Number(s.event !== null) + Number(s.feud !== null) + Number(s.takeover !== null && s.takeover.bidder !== null);
}
/** Two problems at most. Anything that must happen waits; it is never dropped. */
export const hasRoom = (s: GameState): boolean => openDecisions(s) < MAX_OPEN;

// ---------- stages ----------

export function tickStage(s: GameState): void {
  const top = Math.max(playerAgi(s), ...aliveRivals(s).map((r) => r.agi));
  const next = STAGES.reduce((k, st, i) => (top >= st.agi ? i : k), 0);
  // The world does not calm down again.
  if (next <= s.stage) return;
  s.stage = next;
  pushLog(s, STAGES[next].news, 'world');
}

// ---------- events ----------

export function maybeSpawnEvent(s: GameState): void {
  if (s.ended || s.event || s.ticks < EVENT_GRACE_SECONDS || !hasRoom(s)) return;
  const st = STAGES[s.stage];
  if (s.ticks - s.lastEventTick < st.eventGap || Math.random() > 0.2) return;
  const fits = EVENTS.filter((e) => (!e.needsSecrets || s.secrets >= HEAT.worthLeaking) && e.stage <= s.stage && s.stage <= (e.until ?? 3) && !s.recentEvents.includes(e.id));
  // Events of the current stage are twice as likely, so each stage has its own mood.
  const pool = fits.flatMap((e) => (e.stage === s.stage ? [e, e] : [e]));
  if (pool.length === 0) return;
  const e = pool[Math.floor(Math.random() * pool.length)];
  s.recentEvents = [e.id, ...s.recentEvents].slice(0, 7);
  s.lastEventTick = s.ticks;
  s.event = { id: e.id, secondsLeft: EVENT_SECONDS };
}

// ---------- incidents: no warning, moderate damage, anyone can be the victim ----------

export interface Incident {
  id: string;
  stage: number;
  text: string;
  effect: Effect;
  /** Cyberattacks can hit a rival instead, and a red team limits the damage. */
  cyber: boolean;
}

export const INCIDENTS: Incident[] = [
  { id: 'worm',    stage: 1, cyber: true,  text: 'A worm spreads through your cluster.',                                 effect: { shortage: 18 } },
  { id: 'bank',    stage: 1, cyber: true,  text: 'Your bank is hacked. To survive, it does a bail-in and takes customer deposits, yours included.',             effect: { cashPct: -15 } },
  { id: 'wiper',   stage: 1, cyber: true,  text: 'Someone deletes a week of your experiments and leaves a smiley.',      effect: { drain: 24 } },
  { id: 'dump',    stage: 2, cyber: true,  text: 'Your internal chat is posted online. All of it. With reactions.',      effect: { exposed: HEAT.storyMax } },
  { id: 'payroll', stage: 2, cyber: true,  text: 'Payroll is hijacked. Everyone is paid twice, to the wrong account.',   effect: { cashPct: -12 } },
  { id: 'act',     stage: 2, cyber: false, text: 'The Emergency AI Act passes overnight. Every lab is searched.',        effect: { ...blamed('crime'), allHeat: blamed('crime').heat } },
  { id: 'strike',  stage: 1, cyber: false, text: 'A general strike against AI labs. Everywhere, research stops.',        effect: { drain: 15 } },
];

/** Damage left after the red team has done its work. */
export function softened(s: GameState, i: Incident): Effect {
  if (!i.cyber) return i.effect;
  const left = 1 - TECH.incidentShield * s.tech.security;
  return Object.fromEntries(Object.entries(i.effect).map(([k, v]) => [k, Math.round(v * left)]));
}

export function maybeIncident(s: GameState): void {
  if (s.ended || s.stage < 1 || s.ticks - s.lastIncidentTick < INCIDENT.gap || Math.random() > INCIDENT.chance) return;
  const pool = INCIDENTS.filter((x) => x.stage <= s.stage && x.id !== s.lastIncident && (!x.effect.exposed || s.secrets >= HEAT.worthLeaking));
  const inc = pool[Math.floor(Math.random() * pool.length)];
  s.lastIncident = inc.id;
  s.lastIncidentTick = s.ticks;
  const live = aliveRivals(s);
  if (inc.cyber && live.length > 0 && Math.random() < INCIDENT.rivalOdds) {
    const r = live[Math.floor(Math.random() * live.length)];
    r.agi = Math.max(0, r.agi - INCIDENT.rivalAgi);
    r.doing = 'Recovering from a hack';
    pushLog(s, `CYBERATTACK on ${r.name}. Nobody claims it, everybody denies it. Their AGI progress slips ${INCIDENT.rivalAgi}%.`, 'world');
    return;
  }
  const e = softened(s, inc);
  pushLog(s, `${inc.cyber ? 'CYBERATTACK. ' : ''}${inc.text} (${effectParts(s, e).map((p) => p.text).join(', ')})`, 'bad');
  applyEffect(s, e);
}

// ---------- feuds: rivals attack each other ----------

export function maybeStartFeud(s: GameState): void {
  if (s.ended || s.feud || s.ticks < FEUD.graceSeconds || !hasRoom(s) || s.ticks - s.lastFeudTick < STAGES[s.stage].feudGap || Math.random() > FEUD.chance) return;
  const live = s.rivals.map((r, i) => ({ r, i })).filter(({ r }) => r.share > 0.05);
  if (live.length < 2) return;
  // Whoever is in the final run is everybody's favorite target. If that is you, they have no time for each other.
  const running = live.find(({ r }) => inFinalRun(r));
  if (s.agiProgress !== null && !running) return;
  const runner = Math.random() < FEUD.runnerOdds ? running : undefined;
  const v = runner ?? live[Math.floor(Math.random() * live.length)];
  const others = live.filter((x) => x.i !== v.i);
  const a = others[Math.floor(Math.random() * others.length)];
  const kind = runner || Math.random() < 0.5 ? 'agi' : 'share';
  const roll = 0.8 + Math.random() * 0.4;
  const power = kind === 'share' ? Math.round(Math.min(FEUD.share * roll, v.r.share * 0.4) * 10) / 10 : Math.round(Math.min(FEUD.agi * roll * (runner ? FEUD.onRunner : 1), v.r.agi));
  if (power < 1) return;
  s.lastFeudTick = s.ticks;
  s.feud = { attacker: a.i, victim: v.i, kind, power, secondsLeft: FEUD.seconds };
  a.r.doing = `Attacking ${v.r.name}`;
  v.r.doing = `Under attack by ${a.r.name}`;
}

export function feudPrice(s: GameState, c: FeudChoice): number {
  return c === 'ignore' ? 0 : infPrice(s, FEUD.price[c]);
}
export const canFeud = (s: GameState, c: FeudChoice): boolean => !s.ended && s.feud !== null && s.influence >= feudPrice(s, c);

/** The attack happens. `seen` decides how much of it the attacker pays for now. */
function hitVictim(s: GameState, f: Feud, scale: number, seen: 'public' | 'suspected'): void {
  const a = s.rivals[f.attacker];
  const v = s.rivals[f.victim];
  if (f.kind === 'agi') v.agi = Math.max(0, v.agi - f.power * scale);
  else {
    const taken = Math.min(f.power * scale, v.share);
    v.share -= taken;
    a.share += taken;
  }
  const done = act(FEUD_BADNESS[f.kind], seen);
  addRivalHeat(s, a, done.heat);
}

export function resolveFeud(s: GameState, c: FeudChoice): void {
  const f = s.feud;
  if (!f || !canFeud(s, c)) return;
  const a = s.rivals[f.attacker];
  const v = s.rivals[f.victim];
  s.influence -= feudPrice(s, c);
  s.feud = null;
  a.doing = v.doing = '';
  const loss = f.kind === 'agi' ? `${f.power}% AGI progress` : `${f.power}% share`;
  switch (c) {
    case 'pile': {
      hitVictim(s, f, FEUD.pileOn, 'suspected');
      const got = Math.min(FEUD.pileShare, v.share);
      v.share -= got;
      s.share += got;
      v.grudge = Math.min(100, v.grudge + FEUD.grudge);
      v.truce = 0;
      pushLog(s, `You and ${a.name} go through ${v.name} together. You take ${got.toFixed(1)}% share.`);
      commit(s, ACTS.pileOn);
      break;
    }
    case 'report':
      a.grudge = Math.min(100, a.grudge + FEUD.grudge);
      a.truce = 0;
      pushLog(s, `${v.name} loses ${loss}, and an anonymous caller tells the police exactly where to look. ${a.name} +${act(FEUD_BADNESS[f.kind], 'public').heat} heat.`);
      hitVictim(s, f, 1, 'public');
      break;
    case 'warn':
      v.truce = FEUD.truceSeconds;
      v.grudge = 0;
      a.receipts += WEIGHT[FEUD_BADNESS[f.kind]];
      pushLog(s, `You warn ${v.name} in time. They hand you the evidence against ${a.name}, and leave you alone for ${FEUD.truceSeconds}s.`);
      break;
    case 'ignore':
      hitVictim(s, f, 1, 'suspected');
      pushLog(s, `${a.name} hits ${v.name}, who loses ${loss}.`);
  }
}

export function tickFeud(s: GameState): void {
  const f = s.feud;
  if (!f) return;
  if (s.rivals[f.attacker].share <= 0.05 || s.rivals[f.victim].share <= 0.05) {
    s.feud = null;
    return;
  }
  f.secondsLeft -= 1;
  if (f.secondsLeft <= 0) resolveFeud(s, 'ignore');
}

/** Heat cools, truces run out. */
export function coolRivals(s: GameState): void {
  for (const r of s.rivals) {
    if (!inFinalRun(r)) r.heat = Math.max(0, r.heat - HEAT.rivalCool);
    if (r.truce > 0) r.truce -= 1;
  }
}

