/**
 * Heat. One idea, the same for the player and for rivals:
 *
 *   An act has a weight, and the weight never disappears. The part people see
 *   is heat now. The rest is a secret, and becomes heat when somebody tells.
 *
 * Nothing else in the game may write a loose heat number: say what was done
 * and who saw it, and the number follows.
 */

/** How bad it is. Legal dirty work weighs 6, a crime 12. */
export const WEIGHT = { awkward: 3, shady: 6, crime: 12, danger: 20 } as const;
export type Badness = keyof typeof WEIGHT;

/** How much of it people see at once. */
const SEEN = { public: 1, suspected: 0.5, secret: 0 } as const;

export interface Act {
  heat: number;
  /** Heat that comes out later, if somebody tells. */
  secrets: number;
}

export const act = (bad: Badness, seen: keyof typeof SEEN): Act => ({ heat: WEIGHT[bad] * SEEN[seen], secrets: WEIGHT[bad] * (1 - SEEN[seen]) });
/** It happened around you, but you did not choose it: half, and nothing left to hide. */
export const blamed = (bad: Badness) => ({ heat: WEIGHT[bad] / 2 });
/** Caught lying: half as much again on top of what the truth would have cost. */
export const lied = (truth: { heat: number }) => ({ heat: Math.round(truth.heat * 1.5) });
/** Caught before it happened: half. */
export const attempt = (bad: Badness): number => WEIGHT[bad] / 2;
/** Doing something decent. It helps, but it does not buy forgiveness. */
export const GOOD = { heat: -3 };
export const GREAT = { heat: -6 };

/** Everything the player can do that is dirty. */
export const ACTS = {
  poach: act('shady', 'public'),
  /** A rumor is dirty. A true story is journalism, and costs you nothing. */
  rumor: act('shady', 'suspected'),
  story: { heat: 0, secrets: 0 },
  sabotage: act('crime', 'suspected'),
  spy: act('crime', 'secret'),
  pileOn: act('shady', 'suspected'),
  /** Only the two of you know. That makes two too many. */
  blackmail: act('shady', 'secret'),
  bidOpens: act('shady', 'public'),
  /** Buying a competitor to close it: antitrust, in public. */
  bidCloses: act('crime', 'public'),
  /** The only witness is the one you paid, so a good bribe leaves no secret. */
  bribeCaught: lied(act('crime', 'public')),
  agiRun: blamed('danger'),
};

/** What rivals do to you, and to each other. Same scale. */
export const PLOT_BADNESS = { undercut: 'shady', headhunt: 'shady', leak: 'shady', sabotage: 'crime' } as const;
export const FEUD_BADNESS = { share: 'shady', agi: 'crime' } as const;

export const HEAT = {
  /** From here every lab is slower: its income, research and AGI progress. */
  slowAt: 40, slow: 0.8,
  crawlAt: 70, crawl: 0.6,
  raidAt: 100,
  coolPerSecond: 0.18,
  /** Rivals sell their charm offensives less well. */
  rivalCool: 0.08,
  /** Size draws attention: per second, per share point above the floor, and per lab you bought. */
  scrutinyFloor: 30, scrutinyPerPoint: 0.01, perPurchase: 0.05,
  /** One leak or one story brings out this much at most. */
  storyMax: 30,
  /** A smear without proof is a rumor. Receipts come on top. */
  rumor: WEIGHT.shady,
  /** Spies come home with research and this much proof. */
  dirt: WEIGHT.shady,
  /** Telling the world yourself counts a third. */
  confess: 1 / 3,
  /** A bribe that works makes this much disappear. */
  bribe: 20,
  /** Rivals do not bother to leak less than this. */
  worthLeaking: 6,
  /** One more chance of a leak for each of these many secrets, and the most chances there are. */
  perLeak: 10, leakMost: 6,
  /** The final run: nothing cools, and every point of AGI progress alarms the world. */
  finalRunAt: 75,
  runPerSecond: 0.4,
  rivalPerPoint: 1,
};

/** Speed of a lab at this heat. The same for everyone. */
export const drag = (heat: number): number => (heat >= HEAT.crawlAt ? HEAT.crawl : heat >= HEAT.slowAt ? HEAT.slow : 1);
