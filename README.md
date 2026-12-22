# AI Lab Mafia — race to AGI

An idle/strategy game: grow an AI lab from a garage to an empire, balance inference
revenue against training progress, run dirty ops on rival labs, and finish your AGI
run before anyone else finishes theirs. Selling out is winning, just smaller.

Built with Svelte 5 (runes), TypeScript, Tailwind CSS v4, and Vite.

## Run it

```bash
npm install
npm run dev      # dev server
npm run check    # svelte-check + TypeScript
npm run build    # production build to dist/
```

## Architecture

The simulation is deliberately split from the UI so the core can later be ported to
an authoritative server (e.g. the planned Rust multiplayer backend):

```
src/lib/game/          Pure simulation — no DOM, no timers, no Svelte
  types.ts             GameState, Rival, FounderMeta, ...
  constants.ts         All balance numbers in one place
  helpers.ts           Pure derived values (revenue, opex, demand, sell value, ...)
  effects.ts           Mutation primitives (log, heat, endGame, stealShare)
  events.ts            Choice-event table with effects
  rivalry.ts           Announced attacks, grudges, contested takeovers
  meta.ts              Founder profile: points, perks, nemesis, record
  sim.ts               createGame, player actions, tick

tools/                 Headless bots, rule tests and the balance report

src/lib/controller.svelte.ts   Svelte 5 runes wrapper: owns reactive state,
                               drives the clock, settles run outcomes,
                               persists founder points and autosaves the active
                               run to localStorage (restored on reload)

src/lib/ui.svelte.ts   UI-only state: active tab, open sheet, toast, and
                       presentation settings (accent hue, juice, density,
                       grid/list cards, number format), persisted separately
src/lib/opmeta.ts      Shared display metadata for dirty ops
src/lib/components/    Dumb view components; render state, forward intents
src/App.svelte         Responsive shell
```

## UI

One component set, two layouts on a 768px breakpoint (design system in
`src/app.css`, ported from the mobile redesign in `refs/`):

- **Mobile**: full-bleed app — app bar, resource + race strips, a stock-style
  wire-taps ticker (tap for the full feed), tabbed body (Lab / Build / Ops /
  Race), dock with the tap-to-earn prompt button and event alerts, bottom
  sheets for events, target picking, company (sell), and settings.
- **Desktop (≥768px)**: same header and ticker, then every panel at once —
  4 columns at ≥1200px (Lab + dock | Build | Ops | Race), height-locked so the
  page never scrolls. Sheets render as centered modals; the tab bar disappears.

`refs/port-plan.md` documents the feature-parity contract the redesign was
built against.

Every sim function has the shape `(state: GameState, ...args) => void` and mutates
the state it is given. The controller owns the only `$state` instance, so Svelte's
deep reactivity picks up every mutation. For multiplayer, the same functions become
the server tick: clients send intents (`runOp`, `buyBuilding`, ...), the server
applies them and broadcasts state. The only nondeterminism is `Math.random()`;
swap it for a seeded RNG carried on `GameState` if you need replay/verification.

## Game systems (v0.7)

- Three currencies: cash (operations), research (progress), influence (dirty ops and defense)
- Compute slider: inference (revenue) vs training (research)
- Pricing slider: cheap (more demand, grows share) vs costly (more margin, less demand)
- Model generations as training runs that lock compute; Gen 4 unlocks the AGI run
- Heat: 40+ taxes opex, 70+ taxes revenue, 100 = raid
- **Plots** (`rivalry.ts`): rivals announce every attack with a countdown and its exact cost.
  Block it, trace it, or hit first. Fairness rule: what, how much and when are never
  hidden; only *who* can be. Mood and favorite attack are the clues.
- **Grudges:** hostile ops and false accusations make a rival attack more often
- **Contested takeovers:** a bid takes 20s, and other rivals can outbid you
- **Founder profile** (`meta.ts`): points, record, perks and a nemesis (the rival that beat you
  last comes back angry; a real win pays revenge points)
- **Prestige buys options, not an easier fight:** tiers give perk slots and a small head start,
  against faster rivals
- Endings: AGI run (+100), 60% share or absorbing everyone (+50), sale (full value),
  loss (a quarter). Only growth beyond the starting kit has value
- One clock: `tick()` drives everything. The game pauses when the tab is hidden

## Tuning

Balance numbers live in `src/lib/game/constants.ts`. After changing them:

```bash
npm test                    # rule checks
npm run balance             # win rates per tier, play style and missing mechanic
npm run balance -- 0 4      # only these tiers
```

The report evolves strong bots per tier (an upper bound) and adds an "average player" bot.
Targets: a first run is usually lost, runs last about 8 to 14 minutes, no single play style
wins alone, and removing defense or sabotage hurts at most tiers. Bots react perfectly and
never get bored, so playtests decide.
