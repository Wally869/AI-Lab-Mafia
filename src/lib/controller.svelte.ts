import { TICK_MS } from './game/constants';
import { newMeta, parseMeta, settleRun, togglePerk } from './game/meta';
import { blockPlot, raiseBid, strikeFirst, tracePlot, walkAway } from './game/rivalry';
import {
  answerPrompt,
  buyBuilding,
  buyScience,
  buyStructural,
  createGame,
  buyTech,
  resolveEvent,
  runOp,
  sellCompany,
  startTraining,
  tick,
} from './game/sim';
import { ui } from './ui.svelte';
import { resolveFeud } from './game/world';
import type { FounderMeta, GameState, OpKey, PerkKey, StructuralKey, TechKey, FeudChoice } from './game/types';

const STORAGE_KEY = 'ai-lab-mafia.founder';
const RUN_KEY = 'ai-lab-mafia.run';
/** Bump when GameState's shape changes so stale saves are discarded. */
const RUN_VERSION = 5;
const RUN_SAVE_SECONDS = 5;

export function loadMeta(): FounderMeta {
  try {
    return parseMeta(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    // Private mode or corrupted storage: fall through to defaults.
    return newMeta();
  }
}

function saveMeta(meta: FounderMeta): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Best effort only.
  }
}

/** Restore a mid-run autosave, or null if absent, stale, or already over. */
function loadRun(): GameState | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { v?: number; state?: GameState };
    if (parsed.v !== RUN_VERSION) return null;
    const s = parsed.state;
    if (!s || typeof s.cash !== 'number' || s.ended) return null;
    return s;
  } catch {
    return null;
  }
}

/** Set once a wipe starts, so the pagehide autosave cannot bring the run back. */
let wiped = false;

function saveRun(state: GameState): void {
  if (wiped) return;
  try {
    localStorage.setItem(RUN_KEY, JSON.stringify({ v: RUN_VERSION, state }));
  } catch {
    // Best effort only.
  }
}

function clearRun(): void {
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    // Best effort only.
  }
}

/**
 * Wipe persisted founder progress and restart fresh. Exposed on `window` as
 * a dev helper; also reachable via the `?reset` URL param. Navigates to the
 * bare path (rather than reloading) so `?reset` can't loop.
 */
export function resetFounder(): void {
  wiped = true;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(RUN_KEY);
  location.replace(location.pathname);
}

export class GameController {
  meta = $state<FounderMeta>(loadMeta());
  state = $state<GameState>(loadRun() ?? createGame(loadMeta()));
  /** True until the lab is named; also reopenable later as a help panel. */
  showOnboarding = $state(loadMeta().labName === '');

  paused = $state(false);

  #timer: ReturnType<typeof setInterval> | undefined;
  #pauseWhenHidden = (): void => {
    if (document.hidden && !this.state.ended && !this.showOnboarding) this.paused = true;
  };
  #persistRun = (): void => {
    if (!this.state.ended) saveRun($state.snapshot(this.state));
  };

  start(): void {
    this.stop();
    // One clock for everything, so rivals can never run at a different speed.
    this.#timer = setInterval(() => {
      // Reading a file or changing settings must not cost the player an attack.
      if (this.paused || this.showOnboarding || ui.sheet !== null) return;
      this.#withSettle(tick);
      if (this.state.ticks % RUN_SAVE_SECONDS === 0) this.#persistRun();
    }, TICK_MS);
    window.addEventListener('pagehide', this.#persistRun);
    document.addEventListener('visibilitychange', this.#pauseWhenHidden);
  }

  stop(): void {
    clearInterval(this.#timer);
    window.removeEventListener('pagehide', this.#persistRun);
    document.removeEventListener('visibilitychange', this.#pauseWhenHidden);
  }

  /** Save and stop: the player goes back to the start page. */
  leave(): void {
    this.#persistRun();
    this.stop();
  }

  togglePause = (): void => {
    if (!this.state.ended && !this.showOnboarding) this.paused = !this.paused;
  };

  /** Apply the run's outcome to the founder profile exactly once. */
  #settle(): void {
    if (!this.state.outcome || this.state.outcome.settled) return;
    settleRun(this.meta, this.state);
    saveMeta(this.meta);
    // The run is over: a reload should start fresh, not replay the ending.
    clearRun();
  }

  #withSettle(fn: (s: GameState) => void): void {
    fn(this.state);
    this.#settle();
  }

  // Intents forwarded to the pure sim.
  answerPrompt = () => this.#withSettle(answerPrompt);
  buyBuilding = (i: number) => this.#withSettle((s) => buyBuilding(s, i));
  buyScience = (i: 0 | 1) => this.#withSettle((s) => buyScience(s, i));
  startTraining = () => this.#withSettle(startTraining);
  runOp = (key: OpKey) => this.#withSettle((s) => runOp(s, key));
  buyStructural = (key: StructuralKey) => this.#withSettle((s) => buyStructural(s, key));
  sellCompany = () => this.#withSettle(sellCompany);
  blockPlot = () => this.#withSettle(blockPlot);
  tracePlot = () => this.#withSettle(tracePlot);
  strikeFirst = () => this.#withSettle(strikeFirst);
  buyTech = (key: TechKey) => this.#withSettle((s) => buyTech(s, key));
  resolveFeud = (c: FeudChoice) => this.#withSettle((s) => resolveFeud(s, c));
  raiseBid = () => this.#withSettle(raiseBid);
  walkAway = () => this.#withSettle(walkAway);
  resolveEvent = (i: number) => this.#withSettle((s) => resolveEvent(s, i));
  setTarget = (i: number) => {
    this.state.targetIdx = i;
  };

  /** Equip a perk for the next run. */
  togglePerk = (key: PerkKey): void => {
    togglePerk(this.meta, key);
    saveMeta(this.meta);
  };

  restart = (): void => {
    clearRun();
    this.paused = false;
    this.state = createGame(this.meta);
  };

  /** Forget points, perks, record and nemesis, and start over as a nobody. */
  resetProfile = (): void => {
    const labName = this.meta.labName;
    this.meta = { ...newMeta(), labName };
    saveMeta(this.meta);
    this.restart();
  };

  /** Name (or rename) the lab and make sure the sim is running. */
  completeOnboarding = (name: string): void => {
    const trimmed = name.trim().slice(0, 24);
    if (trimmed.length === 0) return;
    const renamed = trimmed !== this.meta.labName;
    this.meta.labName = trimmed;
    saveMeta(this.meta);
    // Before the first tick, regenerate so the founding log carries the name.
    if (renamed && this.state.ticks === 0 && !this.state.ended) {
      this.state = createGame(this.meta);
    }
    this.showOnboarding = false;
    this.start();
  };
}
