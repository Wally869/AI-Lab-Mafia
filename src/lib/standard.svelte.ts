/** Scaling Laws: reactive state, clock and saves around the pure sim. */
import { BREAKTHROUGHS, OFFLINE_AFTER_SECONDS } from './standard/data';
import * as L from './standard/sim';

const KEY = 'ai-lab-mafia.standard';
const TICK_MS = 100;
const SAVE_SECONDS = 5;

export function loadLab(): { state: L.LabState; savedAt: number } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { state?: unknown; savedAt?: number } | null;
    const state = L.parseLab(raw?.state);
    return state && { state, savedAt: raw?.savedAt ?? Date.now() };
  } catch {
    return null;
  }
}

export class LabController {
  state = $state<L.LabState>(L.newLab());
  /** What the lab made while the player was gone. */
  awayGain = $state<{ cash: number; research: number; data: number; seconds: number } | null>(null);

  #timer: ReturnType<typeof setInterval> | undefined;
  #last = Date.now();
  #lastSave = Date.now();

  constructor() {
    const saved = loadLab();
    if (!saved) return;
    this.state = saved.state;
    this.#last = saved.savedAt;
  }

  start(): void {
    this.#advance();
    this.#timer = setInterval(this.#advance, TICK_MS);
    window.addEventListener('pagehide', this.save);
  }

  stop(): void {
    clearInterval(this.#timer);
    window.removeEventListener('pagehide', this.save);
    this.save();
  }

  save = (): void => {
    this.#lastSave = Date.now();
    try {
      localStorage.setItem(KEY, JSON.stringify({ state: $state.snapshot(this.state), savedAt: this.#last }));
    } catch {
      // Best effort only.
    }
  };

  /** Real time drives the sim, so throttled tabs and sleep lose nothing. */
  #advance = (): void => {
    const now = Date.now();
    // A clock that moved backwards must not cost the player anything.
    const dt = Math.max(0, (now - this.#last) / 1000);
    this.#last = now;
    if (dt > OFFLINE_AFTER_SECONDS) {
      const gain = L.away(this.state, dt);
      if (gain.cash > 0 || gain.research > 0) this.awayGain = gain;
    } else {
      for (let left = dt; left > 0; left -= 1) L.step(this.state, Math.min(1, left));
    }
    if (now - this.#lastSave > SAVE_SECONDS * 1000) this.save();
  };

  answer = () => L.answer(this.state);
  buy = (shop: L.Shop, i: number, n: number) => L.buy(this.state, shop, i, n);
  buyProgram = () => L.buyProgram(this.state);
  decide = (choice: number) => L.decide(this.state, choice);
  buyProject = (id: string) => L.buyProject(this.state, id);
  train = () => L.trainModel(this.state);
  crunch = () => L.crunch(this.state);
  publish = () => {
    if (L.publish(this.state)) this.save();
  };
  buyBreakthrough = (id: string) => {
    if (L.buyBreakthrough(this.state, id)) this.save();
  };
  /** Breakthroughs in price order: owned ones first, then the next few. */
  breakthroughs = $derived(BREAKTHROUGHS.map((b) => ({ ...b, owned: this.state.breakthroughs.includes(b.id) })));

  reset = (): void => {
    this.state = L.newLab();
    this.awayGain = null;
    this.save();
  };
}
