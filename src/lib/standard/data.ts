/** Scaling Laws: every number and every joke. Tune with `npm run pacing`. */

export const CLICK_CASH = 1;
/** Cash per second for one unit of compute serving customers. */
export const CASH_PER_COMPUTE = 0.2;
export const RESEARCH_PER_COMPUTE = 0.05;
export const COST_GROWTH = 1.15;
/** Owning this many of one thing doubles its output, every time. */
export const MILESTONES = [10, 25, 50, 100, 200, 300, 400];

export const MODEL_CASH_MULT = 2;
export const MODEL_RESEARCH_MULT = 1.5;

export const CRUNCH = { mult: 3, seconds: 30, cooldown: 150, minModel: 2 };
export const OFFLINE = { rate: 0.5, hours: 8, nightRate: 1, nightHours: 24 };
/** Shorter gaps run at full speed. Browsers can slow a hidden tab to one tick a minute. */
export const OFFLINE_AFTER_SECONDS = 120;

export const PUBLISH = { minModel: 5, researchBase: 400e3, exponent: 0.2, scale: 8, bonusPerCitation: 0.05 };

export interface Hardware {
  name: string;
  blurb: string;
  cost: number;
  compute: number;
  /** Model that makes it available. */
  model: number;
}

export const HARDWARE: Hardware[] = [
  { name: 'Gaming GPU',      blurb: 'Your roommate wants it back',            cost: 12, compute: 1, model: 1 },
  { name: 'Server rack',     blurb: 'Loud, warm, in the living room',         cost: 160, compute: 7, model: 1 },
  { name: 'Datacenter',      blurb: 'Drinks more water than the town',        cost: 3e3, compute: 50, model: 2 },
  { name: 'Megacluster',     blurb: 'Visible from the highway',               cost: 75e3, compute: 360, model: 3 },
  { name: 'Nuclear campus',  blurb: 'The reactor is only for the chatbot',    cost: 2.4e6, compute: 2.6e3, model: 4 },
  { name: 'Orbital farm',    blurb: 'Free cooling, terrible latency',         cost: 95e6, compute: 19e3, model: 6 },
  { name: 'Lunar foundry',   blurb: 'The moon was not doing anything',        cost: 4.5e9, compute: 140e3, model: 8 },
  { name: 'Dyson swarm',     blurb: 'Some people miss the sun',               cost: 250e9, compute: 1e6, model: 10 },
];

export interface Model {
  name: string;
  /** Research to train it. */
  research: number;
  story: string;
}

/** Index 0 is the model you start with. The last one ends the game. */
export const MODELS: Model[] = [
  { name: 'Autocomplete',    research: 0,       story: 'You start a lab in a bedroom. The model finishes sentences, mostly with other sentences.' },
  { name: 'Chatbot',         research: 80,      story: 'It chats now. It is very sorry about everything.' },
  { name: 'Assistant',          research: 1.5e3,     story: 'It writes emails for people who then ask it to summarize the replies.' },
  { name: 'Coder',           research: 25e3,     story: 'It writes your code. OpenMind says theirs wrote it first.' },
  { name: 'Reasoner',        research: 400e3,   story: 'It thinks before it answers. Nobody in the office has tried that before.' },
  { name: 'Agent',           research: 12e6,   story: 'It books its own meetings. Attendance is up.' },
  { name: 'Agent swarm',      research: 450e6,    story: 'A thousand of them share one calendar. Misanthropic publishes a paper on why that is dangerous, then hires them.' },
  { name: 'Researcher',         research: 20e9,   story: 'It writes papers faster than anyone can review them, so it reviews them too.' },
  { name: 'Self-improver',       research: 1e12,    story: 'It rewrites itself over lunch. The new version says the old one was a bit slow.' },
  { name: 'AGI',   research: 60e12,   story: 'It can do anything a person can. It asks for a GPU of its own.' },
  { name: 'Machine God', research: 3e15, story: 'It answers prayers, with a small delay on weekends.' },
  { name: 'Singularity',     research: 100e15,  story: 'Tomorrow arrives early. Then all the other days do.' },
];

export interface Upgrade {
  id: string;
  name: string;
  blurb: string;
  cost: number;
  model: number;
}

/** One-time purchases, paid in cash and lost when you publish. */
export const PROJECTS: Upgrade[] = [
  { id: 'p1',  name: 'Second monitor',          blurb: 'Answering prompts pays ×3',                cost: 60,     model: 1 },
  { id: 'p2',  name: 'Overclocking',            blurb: 'Gaming GPUs ×3',                           cost: 500,    model: 1 },
  { id: 'p3',  name: 'Terms of service',        blurb: 'Nobody reads them. Cash ×1.5',             cost: 2_500,  model: 2 },
  { id: 'p4',  name: 'Scrape the internet',     blurb: 'All of it. Research ×2',                   cost: 12e3,   model: 2 },
  { id: 'p5',  name: 'Better cables',           blurb: 'Server racks ×3',                          cost: 40e3,   model: 3 },
  { id: 'p6',  name: 'Premium tier',            blurb: 'Same model, nicer font. Cash ×2',          cost: 150e3,  model: 3 },
  { id: 'p7',  name: 'Move next to a river',    blurb: 'Datacenters ×3',                           cost: 700e3,  model: 4 },
  { id: 'p8',  name: 'Train on the test set',   blurb: 'Benchmarks love it. Research ×2',          cost: 2.5e6,  model: 4 },
  { id: 'p9',  name: 'Ads in the answers',      blurb: 'Brought to you by gravel. Cash ×2',        cost: 14e6,   model: 5 },
  { id: 'p10', name: 'Custom chips',            blurb: 'Megaclusters ×4',                          cost: 70e6,   model: 5 },
  { id: 'p11', name: 'Mixture of interns',      blurb: 'Research ×2.5',                            cost: 500e6,  model: 6 },
  { id: 'p12', name: 'Second reactor',          blurb: 'Nuclear campuses ×4',                      cost: 2.5e9,  model: 7 },
  { id: 'p13', name: 'Government contract',     blurb: 'You cannot say for what. Cash ×3',         cost: 20e9,   model: 7 },
  { id: 'p14', name: 'Space elevator',          blurb: 'Orbital farms ×5',                         cost: 200e9,  model: 8 },
  { id: 'p15', name: 'The model reviews itself', blurb: 'Five stars. Research ×3',                 cost: 1.5e12, model: 9 },
  { id: 'p16', name: 'Tides are optional',      blurb: 'Lunar foundries ×5',                       cost: 12e12,  model: 10 },
  { id: 'p17', name: 'Rename the currency',     blurb: 'It has your logo now. Cash ×4',            cost: 90e12,  model: 11 },
];

/** Bought with citations, kept forever. Buying never lowers the citation bonus. */
export const BREAKTHROUGHS: Upgrade[] = [
  { id: 'b1', name: 'Muscle memory',         blurb: 'Every prompt also pays 5% of a second of income', cost: 3,    model: 0 },
  { id: 'b2', name: 'Warm start',            blurb: 'Start with 10 GPUs, 5 racks and the Chatbot',      cost: 5,    model: 0 },
  { id: 'b3', name: 'Procurement agent',     blurb: 'Buys hardware for you. You can switch it off',     cost: 10,   model: 0 },
  { id: 'b4', name: 'Night shift',           blurb: 'Full income while away, up to 24 hours',           cost: 15,   model: 0 },
  { id: 'b5', name: 'Synthetic data',        blurb: 'Research ×2',                                      cost: 25,   model: 0 },
  { id: 'b6', name: 'Prompt answering prompts', blurb: 'Answers 5 prompts per second',                  cost: 40,   model: 0 },
  { id: 'b7', name: 'No weekends',           blurb: 'Crunch lasts twice as long',                       cost: 60,   model: 0 },
  { id: 'b8', name: 'Self-improvement',      blurb: 'Trains the next model by itself',                  cost: 90,   model: 0 },
  { id: 'b9', name: 'Emergent behavior',     blurb: 'Everything ×3. Nobody knows why',                  cost: 150,  model: 0 },
];
