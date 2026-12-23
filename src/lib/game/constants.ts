import type { BuildingDef, GenSpec, OpKey, PerkKey, PlotKind, TechKey, Tier, TrainSpec } from './types';

/**
 * Tiers buy options, not an easier fight: a small head start and perk slots,
 * against faster rivals (`league`).
 */
export const TIERS: Tier[] = [
  { min: 0,   name: 'Garage nobody',  cash: 150,  influence: 0,  researchers: 0, lobbyists: 0, datacenters: 0, incomeMult: 1,    researchMult: 1,    league: 0.93, perkSlots: 0 },
  { min: 25,  name: 'Angel-backed',   cash: 1300, influence: 8,  researchers: 2, lobbyists: 0, datacenters: 0, incomeMult: 1.05, researchMult: 1.05, league: 1.12, perkSlots: 1 },
  { min: 100, name: 'VC darling',     cash: 1500, influence: 10, researchers: 1, lobbyists: 0, datacenters: 1, incomeMult: 1.1,  researchMult: 1.1,  league: 1.27, perkSlots: 2 },
  { min: 250, name: 'Unicorn',        cash: 2500, influence: 15, researchers: 2, lobbyists: 1, datacenters: 1, incomeMult: 1.15, researchMult: 1.15, league: 1.38, perkSlots: 3 },
  { min: 500, name: 'Serial founder', cash: 4000, influence: 20, researchers: 2, lobbyists: 1, datacenters: 1, incomeMult: 1.2,  researchMult: 1.2,  league: 1.5, perkSlots: 4 },
];

export const PERKS: { key: PerkKey; name: string; blurb: string }[] = [
  { key: 'fixer',     name: 'Fixer',              blurb: 'Dirty ops cost 30% less influence' },
  { key: 'insider',   name: 'Insider',            blurb: 'Always see who is attacking, +4s warning' },
  { key: 'raider',    name: 'Corporate raider',   blurb: 'Takeovers −30%, one counter-bid at most' },
  { key: 'regulator', name: "Regulator's friend", blurb: 'Heat gain −25%' },
  { key: 'angel',     name: 'Family money',       blurb: 'Start with an extra $2,500' },
  { key: 'autopilot', name: 'Autopilot',          blurb: 'Answers 3 prompts per second for you' },
  { key: 'dreamteam', name: 'Dream team',         blurb: 'Start with +2 researchers, research +15%' },
  { key: 'dumping',   name: 'Price dumping',      blurb: 'Cheap pricing grows share 60% faster' },
];

export const PERK = {
  fixerCost: 0.7,
  insiderSeconds: 4,
  raiderPrice: 0.7,
  regulatorHeat: 0.75,
  angelCash: 2500,
  autopilotClicks: 3,
  dreamteamResearchers: 2,
  dreamteamResearch: 1.15,
  dumpingDrift: 1.6,
};

/** Rival attacks. The rule: what, how much and when are never hidden, only who. */
export const PLOTS = {
  warnSeconds: 11,
  /** Shorter fuse while the AGI run is on. */
  warnSecondsRun: 8,
  /** Quiet time after an attack in the final run. Before it, see STAGES. */
  gapRun: 3,
  chanceRun: 1,
  /** Chance per rival tick to announce, at full aggression. */
  chance: 0.5,
  /** Grace period at the start of a run. */
  graceSeconds: 75,
  /** Aggression against labs below the share floor. */
  smallLabAggression: 0.35,
  /** Chance an attacker is unidentified. */
  unknownChance: 0.5,
  signatureWeight: 3,
  /** Each attack that lands makes the next one this much stronger, until the player pushes back. */
  emboldenPerHit: 0.8,
  emboldenMaxHits: 4,
  traceCost: 8,
  /** Influence per point of damage stopped, before infPrice(). */
  blockPerPower: { leak: 0.7, training: 0.35, run: 1.5 },
  blockCashUnits: 7,
  /** Sabotage of the final run: this much progress at the start, twice that at the end. */
  runSabotage: 9,
  /** Opsec halves sabotage. */
  opsec: 0.5,
  /** Sabotage needs at least this much of a run left to be worth warning about. */
  minWarnSeconds: 6,
};

/** Grudge gained per hostile op, before the rival's own temper. */
export const GRUDGE = { perOp: 30, base: 0.5, decayPerSecond: 0.15, nemesisStart: 60, attackFloor: 40 };
export const REVENGE_POINTS = 25;

export const TAKEOVER = {
  seconds: 20,
  /** Chance of a first and of a second counter-bid. Decided when the clock starts. */
  counterOdds: [0.85, 0.55],
  counterFraction: 0.35,
  /** Minimum time to answer a counter-bid. */
  answerSeconds: 9,
  refund: 0.85,
  /** Part of the target's share that stays; the rest churns to the open market. */
  retention: 0.5,
  /** Rivals do not bid themselves above this share. */
  bidderShareCap: 52,
};

export const GENS: GenSpec[] = [
  { demand: 12,  price: 2.6 },
  { demand: 45,  price: 3 },
  { demand: 160, price: 3.6 },
  { demand: 520, price: 5 },
];

/** TRAIN_RUNS[g] is the cost to train gen g+1 (index 0 unused). */
export const TRAIN_RUNS: (TrainSpec | null)[] = [
  null,
  { research: 60,  cash: 900,   seconds: 15, lock: 0.3 },
  { research: 320, cash: 6500,  seconds: 25, lock: 0.4 },
  { research: 950, cash: 22000, seconds: 35, lock: 0.5 },
];

export const AGI_RUN = { research: 2200, cash: 45000, seconds: 60, lock: 0.7 };

export const BUILDINGS: BuildingDef[] = [
  { id: 'rack',    name: 'GPU rack',        blurb: '+1 PFLOP · $0.4/s opex',                      baseCost: 60,    growth: 1.16, effect: 'ground',     amount: 1 },
  { id: 'dc',      name: 'Datacenter',      blurb: '+8 PFLOPs · $3.2/s opex',                     baseCost: 900,   growth: 1.16, effect: 'ground',     amount: 8 },
  { id: 'mega',    name: 'Megacluster',     blurb: '+50 PFLOPs · $20/s opex',                     baseCost: 12000, growth: 1.16, effect: 'ground',     amount: 50 },
  { id: 'orbital', name: 'Orbital farm', blurb: '+300 PFLOPs · $24/s opex · 15% launch failure', baseCost: 90000, growth: 1.3,  effect: 'orbital',    amount: 300, minGen: 3, failChance: 0.15 },
  { id: 'rsr',     name: 'Researcher',      blurb: '+1 research/s · $1.5/s salary',               baseCost: 300,   growth: 1.22, effect: 'researcher', amount: 1 },
  { id: 'lob',     name: 'Lobbyist',        blurb: '+0.4 influence/s · $2/s salary',              baseCost: 500,   growth: 1.22, effect: 'lobbyist',   amount: 1 },
];

export const OP_INFLUENCE_COSTS: Record<Exclude<OpKey, 'pr'>, number> = {
  poach: 20,
  spy: 28,
  smear: 25,
  sab: 45,
  bribe: 25,
  acq: 25,
  confess: 10,
};

export const OP_COOLDOWNS: Record<OpKey, number> = {
  pr: 6,
  poach: 20,
  spy: 25,
  smear: 18,
  sab: 15,
  bribe: 12,
  acq: 40,
  confess: 40,
};

export const STRUCTURAL = {
  opsec:   { influence: 50,  cash: 5000, label: 'Opsec team' },
  capture: { influence: 150, minGen: 2,  label: 'Regulatory capture' },
  cartel:  { influence: 120, minShare: 20, label: 'Chip cartel' },
};

export const ECON = {
  groundOpexPerPflop: 0.4,
  orbitalOpexPerPflop: 0.08,
  researcherSalary: 1.5,
  lobbyistSalary: 2,
  lobbyistInfluence: 0.4,
  trainingResearchPerPflop: 0.15,
  shareDemandBonus: 0.08,
  clickCash: 3,
  /** Rival AGI per rival tick: base + share × perShare, times grow and pace. */
  rivalAgiBase: 0.15,
  rivalAgiPerShare: 0.018,
  sabotageAgi: 8,
  /** Rivals harden: each use costs this much more influence than the last. */
  sabotageCostGrowth: 1.13,
  poachCostGrowth: 1.15,
  poachResearchers: 2,
  poachAgi: 2,
  /** Espionage: fraction of the next training run's research, with a floor. */
  spyFraction: 0.15,
  spyFloor: 50,
  smearCostGrowth: 1.15,
  smearShare: 1.5,
  /** Rivals speed up by this fraction for every generation the player ships. */
  rivalPacePerGen: 0.1,
  /** Part of a run's value kept on a loss. */
  lossPayout: 0.25,
  /** Pricing slider: revenue multiplier at full-cheap (0) and full-costly (100). */
  pricingRevenueMin: 0.65,
  pricingRevenueMax: 1.35,
  /** Demand multiplier at full-cheap and full-costly. */
  pricingDemandCheap: 1.25,
  pricingDemandCostly: 0.8,
  /** Max share drift %/s at full-cheap (needs serve floor) and full-costly. */
  pricingCheapDriftMax: 0.09,
  pricingCostlyDriftMax: 0.05,
  /** Cheap pricing only grows share while serving at least this fraction of demand. */
  pricingServeFloor: 0.95,
  /** Fraction of each lab's share that churns back to the open market per second. */
  openMarketChurn: 0.0008,
  /** Marketing blitz efficiency when drawing the shortfall from rivals. */
  blitzRivalEfficiency: 0.5,
  /** Rivals start attacking the player at this share, at full pressure rampShare later. */
  attackShareFloor: 8,
  attackShareRamp: 7,
  /** Acquisitions: share gate and cost floor (in share points). */
  acqShareGate: 15,
  acqCostShareFloor: 8,
  acqCostPerPoint: 1600,
};

/** `defense` divides damage: above 1 is tough, below 1 is soft. */
export const RIVAL_DEFS: {
  name: string; color: string; trait: string; retaliation: number; defense: number; signature: PlotKind; bio: string;
}[] = [
  { name: 'OpenMind',       color: '#9D8DF7', trait: 'vindictive',    retaliation: 1,   defense: 1,   signature: 'headhunt',
    bio: 'Dropped the word open from everything except the name. Never forgets an insult.' },
  { name: 'DeepFathom',     color: '#3FBF92', trait: 'fortified',     retaliation: 0.3, defense: 1.5, signature: 'sabotage',
    bio: 'Old money, deep basements, excellent locks. Slow to anger, and very quiet about it.' },
  { name: 'Misanthropic',   color: '#E8744A', trait: 'sanctimonious', retaliation: 0.6, defense: 1,   signature: 'leak',
    bio: 'Safety first, says the brochure. The lobbying budget is larger than the safety team.' },
  { name: 'Mistral Valley', color: '#5CA5F2', trait: 'scrappy',       retaliation: 0.2, defense: 0.8, signature: 'undercut',
    bio: 'Small, cheap and everywhere. Gives the model away and dares you to match it.' },
];

/** Dealt out at random each run, separately, so the favorite is never known in advance. */
export const RIVAL_START_SHARES = [28, 22, 18, 14];
export const RIVAL_GROWTH = [1.6, 1.3, 1.1, 0.95];
export const PLAYER_START_SHARE = 2;
export const OPEN_MARKET_START = 16;

/** Any lab (including rivals) reaching this share ends the game. */
export const MONOPOLY_SHARE = 60;

export const SHARE_MILESTONES = [10, 20, 30, 40, 50];
export const MILESTONE_INFLUENCE = 15;

/** Seconds before an event auto-resolves to its last option. */
export const EVENT_SECONDS = 15;
/** Decisions on screen at the same time. */
export const MAX_OPEN = 2;

/** How close the leading lab is to AGI sets the mood of the whole world. */
export const STAGES: { name: string; agi: number; eventGap: number; attackGap: number; feudGap: number; pressure: number; news: string }[] = [
  { name: 'Hype',        agi: 0,  eventGap: 20, attackGap: 12, feudGap: 30, pressure: 0,    news: '' },
  { name: 'Disruption',  agi: 30, eventGap: 16, attackGap: 11, feudGap: 26, pressure: 0,    news: 'DISRUPTION. Whole professions wake up to an email. The email is well written.' },
  { name: 'Panic',       agi: 55, eventGap: 12, attackGap: 9, feudGap: 20, pressure: 0.55, news: 'PANIC. Hospitals, banks and ministries are hacked daily. People buy candles and canned soup.' },
  { name: 'Singularity', agi: 75, eventGap: 8,  attackGap: 7, feudGap: 15, pressure: 0.8,  news: 'SINGULARITY. Clocks disagree. Nobody can say what happens next week.' },
];

export const INCIDENT = { gap: 50, chance: 0.03, rivalOdds: 0.5, rivalAgi: 3 };

export const FEUD = {
  graceSeconds: 60, chance: 0.12, seconds: 14,
  share: 2, agi: 2, grudge: 35,
  /** Everyone hits harder when somebody is in the final run, and when you help. */
  onRunner: 1.5, pileOn: 2, runnerOdds: 0.6,
  price: { pile: 14, report: 10, warn: 7 },
  pileShare: 1.2, truceSeconds: 75,
};

/** Rivals are raided at 100 heat too. */
export const RIVAL_RAID = { shareLost: 0.35, agiLost: 15, heatAfter: 30 };

export const TECH_COSTS = [70, 320, 1100];
export const TECHS: { key: TechKey; name: string; blurb: string }[] = [
  { key: 'agents',   name: 'Support agents',   blurb: 'Answer 2 prompts per second for you' },
  { key: 'security', name: 'Red team',         blurb: 'Blocking costs 20% less, cyberattacks do 25% less' },
  { key: 'intel',    name: 'Listening post',   blurb: 'You identify attackers more often, and see them 1s earlier' },
  { key: 'safety',   name: 'Interpretability', blurb: 'Heat cools a third faster, also in the final run' },
];
export const TECH = { agentClicks: 2, blockDiscount: 0.2, incidentShield: 0.25, intelKnown: 0.15, coolPerLevel: 0.06 };
/** No events while a new founder is still finding the buttons. */
export const EVENT_GRACE_SECONDS = 45;

export const TICK_MS = 1000;
/** Rival cadence, in game seconds. */
export const RIVAL_TICK_SECONDS = 5;

/** Attack names, as shown in warnings and on the race board. */
export const PLOT_NAMES: Record<PlotKind, string> = {
  undercut: 'Price war',
  headhunt: 'Headhunting',
  leak: 'Leak to regulators',
  sabotage: 'Sabotage',
};
