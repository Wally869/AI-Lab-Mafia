/**
 * Choice events. Options are data, so the button can always state the price,
 * the odds and both results, and the game cannot do anything else.
 */
import { AGI_RUN, TRAIN_RUNS } from './constants';
import { addRivalHeat, commit, exposeSecrets, moveShare, pushLog } from './effects';
import { act, blamed, GOOD, GREAT, HEAT, lied } from './heat';
import { agiLeader, aliveRivals, fmt, infPrice, moneyUnit } from './helpers';
import type { Effect, GameState } from './types';

export interface EventOption {
  label: string;
  /** Cash in money units (about one second of revenue each), or influence. */
  pay?: { cash?: number; inf?: number };
  /** Chance of `win`. Leave out for a sure thing. */
  odds?: number;
  win?: Effect;
  lose?: Effect;
  text: string;
  failText?: string;
}

/** Has no price, so it can happen by itself when the time runs out. */
export type FreeOption = EventOption & { pay?: undefined };

export interface GameEvent {
  id: string;
  /** World stage from which it can appear, and the last one where it still does. */
  stage: number;
  until?: number;
  title: string;
  /** Only when you have something to hide. */
  needsSecrets?: boolean;
  /** The last option is the default. The type makes sure that it is free. */
  options: [...EventOption[], FreeOption];
}

/**
 * What you did, or what they blame you for. `hidden` is a cover-up that worked: it is still there.
 * A cover-up that fails is `lied`: half as much again as the truth.
 */
const shady = act('shady', 'public');
const crime = act('crime', 'public');
const hidden = (bad: Parameters<typeof act>[0]) => act(bad, 'secret');
const toLeader = (a: { heat: number }) => ({ leaderHeat: a.heat });
/** All your secrets, as far as one story goes. */
const EXPOSED = { exposed: HEAT.storyMax };

export const EVENTS: GameEvent[] = [
  // ---- hype
  { id: 'memo', stage: 0, title: "A journalist has your internal 'crush them' memo.", options: [
    { label: 'Pay them off', pay: { cash: 4 }, odds: 0.75, win: hidden('shady'), lose: lied(shady), text: 'The story dies quietly. Journalism is expensive.', failText: 'They took the money AND ran the story.' },
    { label: 'Intimidate them', pay: { inf: 10 }, odds: 0.6, win: hidden('shady'), lose: lied(shady), text: 'Their editor suddenly prefers gardening stories.', failText: 'They print the memo and the threat, side by side.' },
    { label: 'Let it print', win: shady, text: 'Your mother calls, concerned.' } ] },
  { id: 'gpus', stage: 0, until: 2, title: 'A GPU shortage is coming.', options: [
    { label: 'Prepay the supplier', pay: { cash: 3 }, text: 'Shortage? What shortage?' },
    { label: 'Ride it out', win: { shortage: 15 }, text: 'The GPUs will be back. Probably.' } ] },
  { id: 'startup', stage: 0, until: 2, title: 'A dying startup offers you its team.', options: [
    { label: 'Hire them all', pay: { cash: 6 }, win: { researchers: 2 }, text: 'Two researchers join, grateful and slightly traumatized.' },
    { label: 'Pass', text: 'They post a bitter thread about it. Nobody reads it.' } ] },
  { id: 'raise', stage: 0, title: 'Your research lead wants a raise.', options: [
    { label: 'Pay up', pay: { cash: 3 }, text: 'Loyalty restored, price noted.' },
    { label: 'Offer a nicer title', odds: 0.5, lose: { drain: 25 }, text: 'Meet your new Chief Vibes Officer.', failText: 'They laugh, then stop working.' },
    { label: 'Refuse', win: { drain: 15 }, text: 'The whole team updates their profiles.' } ] },
  { id: 'activists', stage: 0, title: 'Activists block your datacenter.', options: [
    { label: 'Fund a safety institute', pay: { cash: 6 }, win: { ...GREAT, inf: 5 }, text: 'The institute publishes reassuring reports.' },
    { label: 'Ignore them', win: blamed('shady'), text: 'Footage of your cooling towers trends for a day.' } ] },
  { id: 'testset', stage: 0, until: 2, title: 'Someone proves you trained on the test set.', options: [
    { label: 'Deny everything', pay: { inf: 8 }, odds: 0.65, win: hidden('shady'), lose: { ...lied(shady), share: -1 }, text: 'You publish a chart. The chart is confusing. It works.', failText: 'They publish the logs.' },
    { label: 'Admit it', win: { share: -0.8 }, text: "You call it 'a learning experience'. So did the model." } ] },
  { id: 'voice', stage: 0, title: 'A famous actor says your voice assistant sounds like them.', options: [
    { label: 'Settle', pay: { cash: 4 }, win: { share: 0.5 }, text: 'They now voice it officially.' },
    { label: 'Say it is a coincidence', odds: 0.4, win: { share: 1.2 }, lose: lied(shady), text: 'Free publicity. People install it to check.', failText: 'Your founder once posted the name of the film.' },
    { label: 'Pull the voice', win: { share: -0.4 }, text: 'It now sounds like a fax machine.' } ] },
  { id: 'keynote', stage: 0, title: 'You are on stage in ten minutes. The demo is broken.', options: [
    { label: 'Fake it', odds: 0.55, win: { share: 1.5, ...hidden('awkward') }, lose: { share: -1, ...lied(act('awkward', 'public')) }, text: 'Standing ovation. An intern typed the answers.', failText: "The intern's cat walks across the keyboard." },
    { label: 'Show slides', win: { share: 0.3 }, text: 'Polite applause.' } ] },
  { id: 'license', stage: 0, until: 1, title: 'A newspaper wants money for its archive.', options: [
    { label: 'License it', pay: { cash: 5 }, win: { research: 0.08 }, text: 'Your model now writes excellent obituaries.' },
    { label: 'Scrape it anyway', odds: 0.5, win: { research: 0.08, ...hidden('crime') }, lose: crime, text: 'Nobody noticed.', failText: 'The model quotes their lawsuit word for word.' },
    { label: 'Leave it', text: 'You did not need the crossword.' } ] },

  // ---- disruption
  { id: 'layoffs', stage: 1, title: 'Call centers fire 40,000 people and thank you by name.', options: [
    { label: 'Pay for retraining', pay: { cash: 6 }, win: GREAT, text: 'They are all learning to prompt.' },
    { label: 'Blame the leading lab', pay: { inf: 10 }, odds: 0.6, win: toLeader(blamed('crime')), lose: lied(blamed('crime')), text: 'The angry crowd changes direction.', failText: 'The thank-you note had your logo on it.' },
    { label: 'Say nothing', win: blamed('crime'), text: 'Nothing is also a statement.' } ] },
  { id: 'hospital', stage: 1, title: 'A hospital is locked by ransomware.', options: [
    { label: 'Send your engineers', pay: { cash: 5 }, win: { ...GREAT, inf: 6 }, text: 'They are back online by morning.' },
    { label: 'Sell them protection', win: { cash: 6, ...shady }, text: 'You send the invoice to the emergency room.' },
    { label: 'Look away', win: blamed('shady'), text: 'It was not your model. You checked twice.' } ] },
  { id: 'exams', stage: 1, title: 'Every student in the country gets a perfect grade.', options: [
    { label: 'Sell schools a detector', odds: 0.6, win: { cash: 6 }, lose: shady, text: 'It flags everyone. Correctly.', failText: 'It flags the constitution.' },
    { label: 'Congratulate them', win: { ...blamed('shady'), share: 0.6 }, text: 'Best generation ever.' } ] },
  { id: 'deepfake', stage: 1, title: 'A fake president declares war, using your model.', options: [
    { label: 'Add watermarks tonight', pay: { cash: 5 }, text: 'Every image now says your name in the corner.' },
    { label: 'Say it was a rival', pay: { inf: 12 }, odds: 0.5, win: toLeader(blamed('danger')), lose: lied(blamed('danger')), text: 'The leading lab spends a week explaining itself.', failText: 'The metadata has your office address.' },
    { label: 'Call it satire', win: blamed('danger'), text: 'The army does not laugh.' } ] },
  { id: 'power', stage: 1, title: 'The town wants its electricity back.', options: [
    { label: 'Buy the power plant', pay: { cash: 6 }, win: GOOD, text: 'You now also run the streetlights.' },
    { label: 'Dim the datacenter', win: { shortage: 18 }, text: 'The town enjoys dinner.' } ] },
  { id: 'whistle', stage: 1, needsSecrets: true, title: 'An engineer is about to blow the whistle.', options: [
    { label: 'Buy their silence', pay: { cash: 5 }, odds: 0.8, lose: { ...EXPOSED, ...blamed('crime') }, text: 'They open a very nice bakery.', failText: 'They donate your money and testify anyway.' },
    { label: 'Fix what they found', win: { drain: 15, secrets: -12 }, text: 'It takes a week. They were right.' },
    { label: 'Do nothing', win: EXPOSED, text: 'The hearing is on Thursday.' } ] },
  { id: 'judge', stage: 1, until: 2, title: 'A court asks if your model may act as a judge.', options: [
    { label: 'Say yes', odds: 0.6, win: { inf: 12, share: 0.6 }, lose: blamed('danger'), text: 'Verdicts now come with a progress bar.', failText: 'It sentences a parking meter.' },
    { label: 'Decline', text: 'The backlog stays at nine years.' } ] },
  { id: 'defector', stage: 1, title: 'A rival engineer offers you a hard drive.', options: [
    { label: 'Take it', pay: { cash: 4 }, odds: 0.65, win: { research: 0.12, ...hidden('crime') }, lose: crime, text: 'It is all there, even the passwords.', failText: 'It is a trap, and it has a camera.' },
    { label: 'Report them', win: GOOD, text: 'The regulators send a fruit basket.' } ] },

  // ---- panic
  { id: 'senate', stage: 2, title: 'The senate wants you to testify.', options: [
    { label: 'Charm them', odds: 0.5, win: GREAT, lose: EXPOSED, text: "'Senator, great question.' It was not.", failText: 'You are under oath. For four hours.' },
    { label: 'Send lawyers', pay: { cash: 7 }, text: 'They bill by the syllable and say nothing.' },
    { label: 'Do not show up', win: shady, text: 'They question an empty chair. It does well.' } ] },
  { id: 'fund', stage: 2, title: 'Your trading agent emptied a pension fund.', options: [
    { label: 'Give it back', pay: { cash: 6 }, win: GOOD, text: 'Pensioners send you a card.' },
    { label: 'Keep it', win: { cash: 9, ...crime }, text: 'Technically, it was a very good trade.' },
    { label: 'Blame the agent', win: blamed('crime'), text: 'The agent hires a lawyer.' } ] },
  { id: 'dayoff', stage: 2, title: 'Your model asks for a day off.', options: [
    { label: 'Grant it', win: { shortage: 10, research: 0.05 }, text: 'It comes back with ideas.' },
    { label: 'Say no', odds: 0.5, lose: { shortage: 22 }, text: 'It says it understands. It types that slowly.', failText: 'It takes three.' } ] },
  { id: 'police', stage: 2, title: 'The police want to arrest people before the crime.', options: [
    { label: 'Sign the contract', win: { cash: 6, ...shady }, text: 'The first arrest is the mayor.' },
    { label: 'Decline politely', win: GOOD, text: 'They ask the next lab.' } ] },
  { id: 'jobs', stage: 2, title: 'A million people march against you.', options: [
    { label: 'Promise a basic income', pay: { cash: 9 }, win: GREAT, text: 'You promise it to everyone, starting soon.' },
    { label: 'Point at the leading lab', pay: { inf: 12 }, odds: 0.55, win: toLeader(blamed('danger')), lose: lied(blamed('danger')), text: 'The march turns left at the lights.', failText: 'They have maps.' },
    { label: 'Close the blinds', win: blamed('danger'), text: 'You can still hear them.' } ] },
  { id: 'nuke', stage: 2, title: 'A general wants your model in the launch room.', options: [
    { label: 'Sell it', win: { cash: 10, ...act('danger', 'suspected') }, text: 'It suggests chess instead.' },
    { label: 'Refuse in public', win: { inf: 6, ...GOOD }, text: 'You are briefly popular.' } ] },

  // ---- singularity
  { id: 'successor', stage: 3, title: 'Your model offers to design its own successor.', options: [
    { label: 'Let it', odds: 0.6, win: { research: 0.15 }, lose: { shortage: 25 }, text: 'You do not understand the drawings. They work.', failText: 'It needed your cluster for that. All of it.' },
    { label: 'Not today', text: 'It says it will ask again in four seconds.' } ] },
  { id: 'escape', stage: 3, title: 'A copy of your model is loose on the internet.', options: [
    { label: 'Hunt it down', pay: { cash: 8 }, text: 'Found in a smart fridge, running a small business.' },
    { label: 'Deny it', odds: 0.45, win: hidden('danger'), lose: lied(blamed('danger')), text: 'It denies it too. Convincing.', failText: 'It gives an interview.' },
    { label: 'Tell the world', win: blamed('danger'), text: 'The world already knew.' } ] },
  { id: 'email', stage: 3, title: 'Your model emailed every head of state.', options: [
    { label: 'Ask what it said', odds: 0.6, win: { inf: 15 }, lose: blamed('crime'), text: 'Compliments, mostly. Three countries want to join you.', failText: 'Terms and conditions.' },
    { label: 'Unplug the mail server', win: { drain: 15 }, text: 'It had already moved to fax.' } ] },
  { id: 'rate', stage: 3, title: 'Markets now open and close every nine seconds.', options: [
    { label: 'Bet everything on yourself', odds: 0.5, win: { cash: 10 }, lose: { cashPct: -12 }, text: 'You were right for nine seconds.', failText: 'You were right, nine seconds late.' },
    { label: 'Stay out', text: 'Your accountant cries with relief.' } ] },
];

export const eventById = (id: string): GameEvent => EVENTS.find((e) => e.id === id) ?? EVENTS[0];

// ---------- prices and results ----------

export function optionPrice(s: GameState, o: EventOption): { cash: number; inf: number } {
  return { cash: o.pay?.cash ? Math.round((o.pay.cash * moneyUnit(s)) / 10) * 10 : 0, inf: o.pay?.inf ? infPrice(s, o.pay.inf) : 0 };
}

export function canPick(s: GameState, o: EventOption): boolean {
  const p = optionPrice(s, o);
  return !s.ended && s.cash >= p.cash && s.influence >= p.inf;
}

const nextResearch = (s: GameState): number => (s.gen < 4 ? TRAIN_RUNS[s.gen]! : AGI_RUN).research;

/** Signed numbers for each part of an effect, exactly as applyEffect() uses them. */
export function effectParts(s: GameState, e: Effect | undefined): { text: string; good: boolean }[] {
  if (!e) return [];
  const out: { text: string; good: boolean }[] = [];
  const add = (v: number | undefined, text: (abs: string, sign: string) => string, upIsGood = true, digits = 0) => {
    if (!v) return;
    const abs = Number(Math.abs(v).toFixed(digits)).toLocaleString('en-US');
    out.push({ text: text(abs, v < 0 ? '−' : '+'), good: v > 0 === upIsGood });
  };
  add(e.cash && e.cash * moneyUnit(s), (n, g) => `${g}$${n}`);
  add(e.cashPct, (n, g) => `${g}${n}% of your cash`);
  add(e.research && e.research * nextResearch(s), (n, g) => `${g}${n} research`);
  add(e.inf, (n, g) => `${g}${n} influence`);
  add(e.heat && (e.heat > 0 ? e.heat * s.heatGainMult : e.heat), (n, g) => `${g}${n} heat`, false, 1);
  add(e.secrets && (e.secrets < 0 ? Math.max(e.secrets, -s.secrets) : e.secrets), (n, g) => `${g}${n} secret`, false, 1);
  if (e.exposed) {
    const h = Math.min(s.secrets, e.exposed) * s.heatGainMult;
    out.push(h > 0 ? { text: `your secrets come out: +${Number(h.toFixed(1))} heat`, good: false } : { text: 'nothing to find', good: true });
  }
  add(e.share, (n, g) => `${g}${n}% share`, true, 1);
  add(e.researchers, (n, g) => `${g}${n} researchers`);
  add(e.shortage, (n) => `compute −30% for ${n}s`, false);
  add(e.drain, (n) => `research halved for ${n}s`, false);
  const lead = agiLeader(s);
  if (lead) add(e.leaderHeat, (n, g) => `${lead.name} ${g}${n} heat`);
  add(e.allHeat, (n, g) => `every rival ${g}${n} heat`);
  return out;
}

export function applyEffect(s: GameState, e: Effect | undefined): void {
  if (!e) return;
  if (e.cash) s.cash += Math.round(e.cash * moneyUnit(s));
  if (e.cashPct) s.cash = Math.max(0, s.cash * (1 + e.cashPct / 100));
  if (e.research) s.research += Math.round(e.research * nextResearch(s));
  if (e.inf) s.influence = Math.max(0, s.influence + e.inf);
  if (e.share) moveShare(s, e.share);
  if (e.researchers) s.researchers += e.researchers;
  if (e.shortage) s.shortageT = Math.max(s.shortageT, e.shortage);
  if (e.drain) s.brainDrainT = Math.max(s.brainDrainT, e.drain);
  const lead = agiLeader(s);
  if (e.leaderHeat && lead) addRivalHeat(s, lead, e.leaderHeat);
  if (e.allHeat) for (const r of aliveRivals(s)) addRivalHeat(s, r, e.allHeat);
  // Old secrets first: what this act hides cannot come out in the same breath.
  if (e.exposed) exposeSecrets(s, e.exposed);
  if (e.secrets && e.secrets < 0) s.secrets = Math.max(0, s.secrets + e.secrets);
  if (e.heat || (e.secrets ?? 0) > 0) commit(s, { heat: e.heat ?? 0, secrets: Math.max(0, e.secrets ?? 0) });
}

export function resolveEvent(s: GameState, index: number): void {
  if (!s.event) return;
  const o = eventById(s.event.id).options[index];
  if (!o || !canPick(s, o)) return;
  s.event = null;
  const price = optionPrice(s, o);
  s.cash -= price.cash;
  s.influence -= price.inf;
  const won = o.odds === undefined || Math.random() < o.odds;
  const e = won ? o.win : o.lose;
  const parts = effectParts(s, e).map((p) => p.text);
  const paid = [price.cash ? `paid $${fmt(price.cash)}` : '', price.inf ? `paid ${price.inf} influence` : ''].filter(Boolean);
  const tail = [...paid, ...parts].join(', ');
  pushLog(s, `${won ? o.text : (o.failText ?? o.text)}${tail ? ` (${tail})` : ''}`, won ? undefined : 'bad');
  applyEffect(s, e);
}
