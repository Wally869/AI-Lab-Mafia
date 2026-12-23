/**
 * Everything that waits for the player's answer, in one shape: random events,
 * attacks, rival fights and counter-bids. The UI draws a Decision and knows
 * nothing about the four kinds behind it.
 */
import { EVENT_SECONDS, FEUD, PLOT_NAMES, TAKEOVER } from './constants';
import { act, ACTS, FEUD_BADNESS, WEIGHT } from './heat';
import { canPick, effectParts, eventById, optionPrice, resolveEvent, type EventOption } from './events';
import { blockCost, blockPlot, boldness, blackmail, blackmailPrice, canBlackmail, canBlock, canRaise, canTrace, plotStakes, proofFrom, raiseBid, raiseCost, takeHit, traceCost, tracePlot, walkAway } from './rivalry';
import type { FeudChoice, GameState } from './types';
import { canFeud, feudPrice, resolveFeud } from './world';

/** Part of a result. `good` colors it; without it the text is neutral. */
export interface Part {
  text: string;
  good?: boolean;
}

export interface Choice {
  key: string;
  label: string;
  price?: { cash?: number; inf?: number; proof?: number };
  enabled: boolean;
  /** One line per possible result, with its chance in percent if it is not certain. */
  results: { chance?: number; parts: Part[] }[];
  look?: 'good' | 'hit';
  run: (s: GameState) => void;
}

/** The answer that costs nothing and happens by itself when the time runs out. */
export type Fallback = Omit<Choice, 'price' | 'enabled'>;

export interface Decision {
  /** Kind before the colon, then what tells two of a kind apart. */
  id: string;
  title: string;
  tone: 'red' | 'amber' | 'blue';
  urgent: boolean;
  /** Second line. A number is a rival's index. */
  about: (string | number)[];
  secondsLeft: number;
  total: number;
  choices: Choice[];
  /** Required: no decision may exist without saying what ignoring it does. */
  fallback: Fallback;
}

const plain = (text: string) => [{ parts: [{ text }] }];

function plotDecision(s: GameState): Decision | null {
  const p = s.plot;
  if (!p) return null;
  const strength = boldness(s.unanswered);
  return {
    id: `plot:${p.kind}-${p.actor}`,
    title: PLOT_NAMES[p.kind],
    tone: 'red',
    urgent: true,
    about: [...(p.known ? [p.actor] : [p.suspects[0], 'or', p.suspects[1]]), `is attacking you.${strength > 1 ? ` Strength ×${strength.toFixed(1)}.` : ''}`],
    secondsLeft: p.secondsLeft,
    total: p.total,
    choices: [
      { key: 'block', label: 'Block', price: priceOf(blockCost(s, p)), enabled: canBlock(s), results: [...plain('Stops it'), ...(p.known ? plain(`Proof +${proofFrom(p, false)}`) : [])], look: 'good', run: blockPlot },
      p.known
        ? { key: 'blackmail', label: 'Blackmail', price: { proof: blackmailPrice(p) }, enabled: canBlackmail(s), results: [...plain('Stops it'), ...plain(canBlackmail(s) ? `+${ACTS.blackmail.secrets} secret` : `You have ${s.rivals[p.actor].receipts} proof`)], look: 'hit', run: blackmail }
        : { key: 'trace', label: 'Investigate', price: { inf: traceCost(s) }, enabled: canTrace(s), results: plain('Shows who it is'), run: tracePlot },
    ],
    fallback: {
      key: 'take',
      label: 'Take the hit',
      results: [{ parts: [{ text: plotStakes(s, p), good: false }] }, ...plain(`${p.known ? `Proof +${proofFrom(p, true)}. ` : ''}Next attack ×${boldness(s.unanswered + 1).toFixed(1)}`)],
      run: takeHit,
    },
  };
}
const priceOf = (c: { cash: number; influence: number }) => ({ cash: c.cash, inf: c.influence });

function bidDecision(s: GameState): Decision | null {
  const t = s.takeover;
  if (!t || t.bidder === null) return null;
  return {
    id: `bid:${t.target}-${t.rounds}`,
    title: 'You are outbid',
    tone: 'red',
    urgent: true,
    about: [t.bidder, 'wants', t.target, 'too.'],
    secondsLeft: t.secondsLeft,
    total: t.total,
    choices: [{ key: 'raise', label: 'Raise', price: { cash: raiseCost(s) }, enabled: canRaise(s), results: plain('Your bid continues'), look: 'good', run: raiseBid }],
    fallback: { key: 'leave', label: 'Let them have it', results: plain(`${TAKEOVER.refund * 100}% of your money back`), run: walkAway },
  };
}

function feudDecision(s: GameState): Decision | null {
  const f = s.feud;
  if (!f) return null;
  const [a, v] = [f.attacker, f.victim].map((i) => s.rivals[i].name.split(' ')[0]);
  const [low, full] = (['suspected', 'public'] as const).map((seen) => act(FEUD_BADNESS[f.kind], seen));
  const paid = (key: FeudChoice, label: string, text: string): Choice => ({
    key, label, price: { inf: feudPrice(s, key) }, enabled: canFeud(s, key), results: plain(text), run: (g) => resolveFeud(g, key),
  });
  return {
    id: `feud:${f.attacker}-${f.victim}`,
    title: 'Two rivals are fighting',
    tone: 'blue',
    urgent: false,
    about: [f.attacker, 'attacks', f.victim, `, who may lose ${f.power}% ${f.kind === 'agi' ? 'AGI progress' : 'share'}.`],
    secondsLeft: f.secondsLeft,
    total: FEUD.seconds,
    choices: [
      paid('pile', 'Pile on', `Damage ×${FEUD.pileOn}. You: +${FEUD.pileShare}% share, +${ACTS.pileOn.heat} heat`),
      paid('report', 'Report', `It lands. ${a}: +${full.heat} heat, angry`),
      paid('warn', 'Warn', `Stops it. Proof +${WEIGHT[FEUD_BADNESS[f.kind]]} on ${a}, truce with ${v}`),
    ],
    fallback: { key: 'ignore', label: 'Stay out', results: plain(`It lands. ${a}: +${low.heat} heat`), run: (g) => resolveFeud(g, 'ignore') },
  };
}

function eventDecision(s: GameState): Decision | null {
  if (!s.event) return null;
  const e = eventById(s.event.id);
  const last = e.options.length - 1;
  const choice = (o: EventOption, i: number): Choice => {
    const price = optionPrice(s, o);
    const win = effectParts(s, o.win);
    const none = [{ text: o.odds !== undefined || price.cash || price.inf ? 'Problem solved' : 'Nothing happens' }];
    const results: Choice['results'] = [{ parts: win.length ? win : none }];
    if (o.odds !== undefined) {
      results[0].chance = Math.round(o.odds * 100);
      results.push({ chance: Math.round((1 - o.odds) * 100), parts: effectParts(s, o.lose) });
    }
    return { key: String(i), label: o.label, price, enabled: canPick(s, o), results, run: (g) => resolveEvent(g, i) };
  };
  return {
    id: `event:${e.id}`,
    title: e.title,
    tone: 'amber',
    urgent: false,
    about: [],
    secondsLeft: s.event.secondsLeft,
    total: EVENT_SECONDS,
    choices: e.options.slice(0, last).map(choice),
    fallback: choice(e.options[last], last),
  };
}

/** Everything open right now, most urgent first. */
export const decisions = (s: GameState): Decision[] =>
  [plotDecision(s), bidDecision(s), feudDecision(s), eventDecision(s)].filter((d): d is Decision => d !== null);

/** Answer an open decision. Does nothing if it closed or cannot be paid. */
export function decide(s: GameState, id: string, key: string): void {
  const d = decisions(s).find((x) => x.id === id);
  if (!d || s.ended) return;
  if (d.fallback.key === key) d.fallback.run(s);
  else d.choices.find((c) => c.key === key && c.enabled)?.run(s);
}
