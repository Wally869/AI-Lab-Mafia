/** Keys for timed dirty operations. */
export type OpKey = 'pr' | 'poach' | 'spy' | 'smear' | 'sab' | 'bribe' | 'acq' | 'confess';

/** Moves rivals make against the player. Always announced before they land. */
export type PlotKind = 'undercut' | 'headhunt' | 'leak' | 'sabotage';

export type PerkKey = 'fixer' | 'insider' | 'raider' | 'regulator' | 'angel' | 'autopilot' | 'dreamteam' | 'dumping';

/** Upgrades paid in research. They compete with training the next model. */
export type TechKey = 'security' | 'intel' | 'agents' | 'safety';

/** What an event does. Shown on the button exactly as applied. */
export interface Effect {
  /** Money units, about one second of revenue each. */
  cash?: number;
  cashPct?: number;
  /** Fraction of the next training run's research. */
  research?: number;
  inf?: number;
  heat?: number;
  /** Heat that stays hidden until somebody tells. */
  secrets?: number;
  /** Your secrets come out, up to this much heat. */
  exposed?: number;
  share?: number;
  researchers?: number;
  shortage?: number;
  drain?: number;
  /** Heat for the rival closest to AGI, or for all of them. */
  leaderHeat?: number;
  allHeat?: number;
}

export type FeudChoice = 'pile' | 'report' | 'warn' | 'ignore';

/** One rival attacking another. The player may meddle. */
export interface Feud {
  attacker: number;
  victim: number;
  kind: 'share' | 'agi';
  power: number;
  secondsLeft: number;
}

export type LogTone = 'bad' | 'world';

/** One-time structural purchases. */
export type StructuralKey = 'opsec' | 'capture' | 'cartel';

export interface Rival {
  name: string;
  color: string;
  trait: string;
  /** Growth multiplier for market grabs and AGI progress. */
  grow: number;
  /** How fast grudges build when attacked [0,1]. */
  retaliation: number;
  /** Signature move: a clue when an attacker is unidentified. */
  signature: PlotKind;
  bio: string;
  /** Anger at the player [0,100]. Angry rivals attack more, and attack small labs too. */
  grudge: number;
  /** Won the player's last lost run and has come back to gloat. */
  nemesis: boolean;
  /** Damage divisor when attacked: >1 is tanky, <1 is soft. */
  defense: number;
  share: number;
  agi: number;
  /** Regulator attention [0,100]. Same rules as for the player. */
  heat: number;
  /** What you can prove against them, in heat. A smear publishes it. */
  receipts: number;
  /** Seconds this rival will leave the player alone. */
  truce: number;
  /** Latest visible action. */
  doing: string;
  warnedAgi50: boolean;
  warnedAgi80: boolean;
  warnedShare45: boolean;
}

export interface TrainingRun {
  /** Total duration in seconds. */
  total: number;
  /** Seconds completed. */
  done: number;
  /** Fraction of compute locked while running. */
  lock: number;
}

/** An announced rival attack. The player always sees what and how much; `known` covers who. */
export interface Plot {
  kind: PlotKind;
  /** Rival index of the real attacker. */
  actor: number;
  known: boolean;
  /** Rival indexes shown to the player; always contains the attacker. */
  suspects: number[];
  /** Damage, fixed at creation so the warning can quote it. Unit depends on kind. */
  power: number;
  secondsLeft: number;
  total: number;
}

/** A takeover bid in progress. */
export interface Takeover {
  target: number;
  secondsLeft: number;
  total: number;
  /** Cash in escrow. */
  paid: number;
  /** Opening price; counter-bids are a fraction of it. */
  base: number;
  /** Rival currently holding the high bid, or null when it is the player. */
  bidder: number | null;
  rounds: number;
  /** Clock time of the next counter-bid, decided in advance, or null. */
  counterAt: number | null;
}

export interface ActiveEvent {
  /** Id in the EVENTS table. */
  id: string;
  /** Seconds until the default (last) option auto-resolves. */
  secondsLeft: number;
}

export interface LogEntry {
  id: number;
  text: string;
  tone?: LogTone;
}

/** How a run ended. Everything except 'loss' counts as a win. */
export type OutcomeKind = 'agi' | 'consolidation' | 'sale' | 'loss';

export interface Outcome {
  won: boolean;
  kind: OutcomeKind;
  text: string;
  /** Founder points earned by this run's ending. */
  gained: number;
  /** Rival that caused the loss, when one did. */
  byRival: string | null;
  /** Whether the controller has already applied the points. */
  settled: boolean;
}

export interface Building {
  cost: number;
  count: number;
}

export interface GameState {
  // Currencies
  cash: number;
  research: number;
  influence: number;
  heat: number;
  /** What you did and nobody knows yet, in heat. A leak publishes it. */
  secrets: number;

  // Market
  share: number;
  openMarket: number;

  // Capacity & staff
  groundCompute: number;
  orbitalCompute: number;
  researchers: number;
  lobbyists: number;

  // Model
  gen: number;
  training: TrainingRun | null;
  /** AGI run progress [0,100], or null when not running. */
  agiProgress: number | null;

  // Player choices
  /** Percent of effective compute allocated to inference [0,100]. */
  alloc: number;
  /** Pricing position [0,100]: 0 = cheap (grow share), 100 = costly (max margin). */
  pricing: number;
  targetIdx: number;

  // Multipliers & flags
  incomeMult: number;
  researchMult: number;
  heatGainMult: number;
  opexMult: number;
  hardwareMult: number;
  computeMult: number;
  opsec: boolean;
  /** Regulatory capture bought. */
  captured: boolean;

  // Escalating costs
  scienceCosts: [number, number];
  prUses: number;
  sabUses: number;
  poachUses: number;
  smearUses: number;
  /** Rivals absorbed this run; drives the antitrust premium and passive heat. */
  acquisitions: number;
  /** Set once the player has bought their nemesis. */
  avenged?: boolean;

  // Timers & counters (in whole seconds / ticks)
  shortageT: number;
  brainDrainT: number;
  brokeTicks: number;
  ticks: number;
  lastOutageTick: number;
  heatWarned: boolean;
  milestones: Record<number, boolean>;
  /** Highest heat reached this run (for the shareable result card). */
  peakHeat: number;
  /** Run number and starting tier, frozen at creation for the result card. */
  runNumber: number;
  tierName: string;

  buildings: Building[];
  cooldowns: Record<OpKey, number>;
  rivals: Rival[];

  perks: PerkKey[];
  /** Rival speed multiplier for this tier. */
  league: number;
  /** What the founder started with; a sale only pays for growth beyond it. */
  startCash: number;
  startGen: number;
  plot: Plot | null;
  /** Seconds until rivals may announce another attack. */
  plotCooldown: number;
  /** Attacks that landed since the last block or strike. */
  unanswered: number;
  takeover: Takeover | null;

  event: ActiveEvent | null;
  recentEvents: string[];
  lastEventTick: number;
  feud: Feud | null;
  lastFeudTick: number;
  lastIncident: string;
  lastIncidentTick: number;
  /** Index into STAGES. Only goes up. */
  stage: number;
  tech: Record<TechKey, number>;
  log: LogEntry[];
  /** Last log id used. Lives in the save so ids stay unique after a reload. */
  logId: number;

  ended: boolean;
  outcome: Outcome | null;
}

export interface FounderMeta {
  points: number;
  runs: number;
  /** Player-chosen lab name; empty until onboarding completes. */
  labName: string;
  /** Perks equipped for the next run. */
  perks: PerkKey[];
  /** Rival that won the last lost run, until the player beats the industry. */
  nemesis: string | null;
  record: FounderRecord;
}

export interface FounderRecord {
  agi: number;
  consolidation: number;
  sale: number;
  loss: number;
  /** Fastest AGI or consolidation win, in seconds. */
  bestWin: number | null;
  revenges: number;
  /** Per tier: [AGI or monopoly wins, finished runs]. */
  byTier: [number, number][];
}

export interface Tier {
  min: number;
  name: string;
  cash: number;
  influence: number;
  researchers: number;
  lobbyists: number;
  datacenters: number;
  incomeMult: number;
  researchMult: number;
  /** Rival speed at this tier. */
  league: number;
  perkSlots: number;
}

export interface GenSpec {
  /** Base inference demand in PFLOPs. */
  demand: number;
  /** Revenue per served PFLOP per second. */
  price: number;
}

export interface TrainSpec {
  research: number;
  cash: number;
  seconds: number;
  lock: number;
}

export interface BuildingDef {
  id: string;
  name: string;
  blurb: string;
  baseCost: number;
  growth: number;
  /** Which counter the purchase increments. */
  effect: 'ground' | 'orbital' | 'researcher' | 'lobbyist';
  amount: number;
  /** Minimum model gen required to buy. */
  minGen?: number;
  /** Chance the purchase is lost to a launch failure. */
  failChance?: number;
}
