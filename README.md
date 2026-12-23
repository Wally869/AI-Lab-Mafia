# AI Lab Mafia

Two games about running an AI lab. They share a theme and nothing else: separate saves,
rules and balance.

- **Scaling Laws** (`#/standard`): a relaxed incremental. No enemies, no way to lose, earns
  while closed, ends after a few hours.
- **Mafia** (`#/mafia`): 10 to 15 minutes per run against four rival labs. Finish your AGI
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
src/lib/game/          Mafia. Pure simulation — no DOM, no timers, no Svelte
  types.ts             GameState, Rival, FounderMeta, ...
  constants.ts         All balance numbers in one place
  helpers.ts           Pure derived values (revenue, opex, demand, sell value, ...)
  effects.ts           Mutation primitives (log, heat, endGame, stealShare)
  events.ts            Choice-event table, prices and odds
  decisions.ts         One typed shape for everything the player must answer, default included
  rivalry.ts           Announced attacks, grudges, contested takeovers
  world.ts             Singularity stages, incidents, feuds between rivals
  meta.ts              Founder profile: points, perks, nemesis, record
  sim.ts               createGame, player actions, tick

tools/                 Headless bots, rule tests and the balance report

src/lib/controller.svelte.ts   Svelte 5 runes wrapper: owns reactive state,
                               drives the clock, settles run outcomes,
                               persists founder points and autosaves the active
                               run to localStorage (restored on reload)

src/lib/standard/      Scaling Laws. data.ts has every number and joke, sim.ts the rules
src/lib/standard.svelte.ts     Its controller: real-time clock, saves, time away

src/lib/ui.svelte.ts   Open sheet, active tab and settings, number formats
src/lib/advice.ts      Mafia hints for quiet moments
src/lib/opmeta.ts      Display metadata for dirty ops
src/lib/components/    View components: render state, forward intents
src/lib/{Home,Mafia,Standard}.svelte   The three pages
src/App.svelte         Hash router
```

## UI

Design system in `src/app.css`, one breakpoint at 900px.

Mafia puts the opponents first, from top to bottom: AGI and market, news, rivals
with your moves under them, situation, your lab.

- **News tape:** the Rotberg channel scrolls game news, with jokes (`headlines.ts`) in between. New items go
  first. Hover stops it. Low effects or reduced motion shows a still line.
- **AGI bar:** marks where each singularity stage starts and names the current one.
- **Situation row:** the only place that asks for a decision. Attacks, events, rival feuds and
  counter-bids appear there, two at most (`hasRoom()`). A card keeps its side
  until it is done, and ignores clicks for its first half second. Each button shows price, odds and result.
- **Rivals:** attackers and suspects light up. Select one to aim your moves (keys 1 to 4).
  Each card always shows mood, current action, share, AGI, heat, proof and favorite attack.
- **Heat bars:** solid is public, stripes are hidden: your secrets, or your proof against a rival.
- Any open popup pauses the clock.
- **Lab:** three columns, Business, Research and Influence. Each holds everything that makes or
  spends that resource: amount, main control, tiles. Tiles stay in place; locked ones say when
  they open. Nothing scrolls on a laptop screen.
- **Phone:** four tabs, Rivals and one per column. The situation row is visible in both.

Scaling Laws shows a panel only when it starts to matter.

Every Mafia sim function has the shape `(state: GameState, ...args) => void` and mutates
the state it is given. The controller owns the only `$state` instance, so Svelte's
deep reactivity picks up every mutation. For multiplayer, the same functions become
the server tick: clients send intents (`runOp`, `buyBuilding`, ...), the server
applies them and broadcasts state. The only nondeterminism is `Math.random()`;
swap it for a seeded RNG carried on `GameState` if you need replay/verification.

## Mafia systems

- Three currencies: cash (operations), research (progress), influence (dirty ops and defense)
- Compute slider: inference (revenue) vs training (research)
- Pricing slider: cheap (more demand, grows share) vs costly (more margin, less demand)
- Model generations as training runs that lock compute; Gen 4 unlocks the AGI run
- **Heat** (`heat.ts`), the same rules for the player and for rivals:
  - Every dirty act has a weight: awkward 3, shady 6, crime 12, public danger 20
  - The part people see is heat now. The rest is a **secret**, and becomes heat when somebody tells
    (a leak, a whistleblower, the senate). The more secrets, the more leaks. Coming clean costs a third
  - A cover-up that works is one more secret. One that fails costs half as much again as the truth
  - From 40 heat a lab is 20% slower, from 70 40% slower, at 100 it is raided
  - Acts are declared as `act('crime', 'suspected')`; `npm test` rejects loose heat numbers in events
- **Proof:** what you know about a rival. You get it from attackers you can name, from spying and from
  labs you warn. Smear publishes it (a true story, no heat for you); blackmail stops an attack with it.
  Without proof, Smear is only a rumor
- **The final run**, yours or a rival's (from 75% AGI): nothing cools, everybody attacks, and
  sabotage gets stronger the closer it is
- **Plots** (`rivalry.ts`): rivals announce every attack with a countdown and its exact cost.
  Block it, or find out who it is and blackmail them. Fairness rule: what, how much and when are never
  hidden; only *who* can be. Mood and favorite attack are the clues.
- **Emboldened rivals:** each attack that lands makes the next one 80% stronger, until you
  block or blackmail
- **Grudges:** hostile ops make a rival attack more often
- **Contested takeovers:** a bid takes 20s, and other rivals can outbid you. The bid clock waits
  when two decisions are open, so stalling does not help
- **Feuds:** rivals attack each other. Pile on, report the attacker, warn the victim (truce and proof)
  or stay out
- **Singularity stages:** Hype, Disruption, Panic, Singularity, set by the leading lab. Events get
  faster and stranger. Cyberattacks hit you or a rival without warning
- **Research upgrades:** agents, red team, intelligence and interpretability compete with training
- Starting shares and rival growth are shuffled each run
- **Founder profile** (`meta.ts`): points, record, perks and a nemesis (the rival that beat you
  last comes back angry; a real win, or buying them out, pays revenge points)
- **Prestige buys options, not an easier fight:** tiers give perk slots and a small head start,
  against faster rivals. Settings can reset the profile
- Endings: AGI run (+100), 60% share or absorbing everyone (+50), sale (full value),
  loss (a quarter). Only growth beyond the starting kit has value
- One clock: `tick()` drives everything. The game pauses when the tab is hidden

## Scaling Laws systems

- Prompts and hardware make cash. The slider splits compute between customers and research
- Twelve models: each multiplies output and opens hardware and projects. The last is the ending
- **Data** (from model 3): training uses it up. Crawlers empty the internet, once per lab
- **Power** (from model 4): hardware beyond the supply makes nothing
- **Public trust** (from model 6): falls with every model, turbine and chat you read. It moves
  cash from x0.5 to x1.5. Public programs raise it
- **Decisions:** nine models bring a choice with a price on both sides
- Hardware output doubles at 10, 25, 50, 100, 200, 300 and 400 owned
- Crunch time: everything x3 for a short time
- Publishing (from model 5) resets the lab for citations: a permanent bonus, plus
  breakthroughs. Spending citations does not lower the bonus

## Tuning

Balance numbers live in `src/lib/game/constants.ts` and `src/lib/standard/data.ts`. After
changing them:

```bash
npm test                    # rule checks
npm run balance             # win rates per tier, play style and missing mechanic
npm run balance -- 0 4      # only these tiers
npm run pacing              # how long Scaling Laws takes, per play style
```

The report evolves strong bots per tier (an upper bound) and adds an "average player" bot.
Targets: a first run is usually lost, runs last about 10 to 18 minutes, no single play style
wins alone, and removing defense or sabotage hurts at most tiers. Bots react perfectly and
never get bored, so playtests decide.
