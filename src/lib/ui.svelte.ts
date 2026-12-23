/**
 * UI-only state: active tab, open sheet, and presentation settings.
 * Nothing here touches the simulation; it persists separately from founder
 * meta so wiping a save keeps your accent color.
 */

/** Narrow screens show one of these at a time. */
export const TABS = ['rivals', 'business', 'research', 'influence'] as const;
export type Tab = (typeof TABS)[number];

export type SheetState = 'profile' | 'settings' | 'log' | null;

export interface UiSettings {
  /** Accent hue for the oklch terminal color. */
  accH: number;
  juice: 'low' | 'med' | 'high';
  numfmt: 'short' | 'full';
}

const SETTINGS_KEY = 'ai-lab-mafia.ui';

const DEFAULTS: UiSettings = { accH: 152, juice: 'med', numfmt: 'short' };

function loadSettings(): UiSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<UiSettings>) };
  } catch {
    // Private mode or corrupted storage: defaults.
  }
  return { ...DEFAULTS };
}

class UiState {
  settings = $state<UiSettings>(loadSettings());
  tab = $state<Tab>('rivals');
  sheet = $state<SheetState>(null);

  set<K extends keyof UiSettings>(key: K, value: UiSettings[K]): void {
    this.settings[key] = value;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // Best effort only.
    }
  }
}

export const ui = new UiState();

const SUFFIX = ['', 'k', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'];

/** Big numbers: 1.23k / 12.3k / 123k per the "short" setting, all digits otherwise. */
export function fmt(n: number): string {
  n = Math.floor(n);
  const a = Math.abs(n);
  if (a < 1e3 || (ui.settings.numfmt === 'full' && a < 1e15)) return n.toLocaleString('en-US');
  const i = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(a) / 3 + 1e-9));
  const v = n / 1000 ** i;
  return v.toFixed(Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2) + SUFFIX[i];
}

/** 45s, 12m 5s, 3h 20m. */
export function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'never';
  const s = Math.ceil(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  if (s < 360_000) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return 'ages';
}

/**
 * Per-second flows (revenue, opex): one decimal below 1k so the early game
 * isn't rounded to nothing, short/full formatting above.
 */
export function fmtFlow(n: number): string {
  return Math.abs(n) < 1000 ? n.toFixed(1) : fmt(n);
}

/** Signed cash rate: +$86.1k/s, −$12.4/s (Unicode minus, like the old UI). */
export function fmtCashRate(n: number): string {
  const sign = n >= 0 ? '+' : '−';
  return `${sign}$${fmtFlow(Math.abs(n))}/s`;
}
