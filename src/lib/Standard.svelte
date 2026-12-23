<script lang="ts">
  import { onMount } from 'svelte';
  import PromptButton from './components/PromptButton.svelte';
  import SettingsPanel from './components/SettingsPanel.svelte';
  import Sheet from './components/Sheet.svelte';
  import { CRUNCH, DATA, HARDWARE, MODELS, PLANTS, POWER, PROGRAMS, PUBLISH, SOURCES, TRUST, type Answer } from './standard/data';
  import * as L from './standard/sim';
  import { LabController } from './standard.svelte';
  import { fmt, fmtFlow, fmtTime } from './ui.svelte';

  const g = new LabController();
  const s = $derived(g.state);

  let amount = $state<1 | 10 | 'max'>(1);
  let sheet = $state<'settings' | 'publish' | 'story' | null>(null);
  /** Narrow screens show one column at a time. */
  let tab = $state<'lab' | 'hardware' | 'projects'>('hardware');
  let shop = $state<L.Shop>('owned');
  let confirmReset = $state(false);
  let endingSeen = $state(g.state.finishedAt !== null);

  const cash = $derived(L.cashRate(s));
  const research = $derived(L.researchRate(s));
  const next = $derived(L.nextModel(s));
  const gain = $derived(L.citationsFor(s));
  const projects = $derived(L.openProjects(s));
  // Panels appear when they start to matter, and stay after the first paper.
  const showHardware = $derived(s.papers > 0 || s.owned[0] > 0 || s.cash >= HARDWARE[0].cost * 0.6);
  const showModel = $derived(s.papers > 0 || s.model > 1 || s.owned[0] >= 5);
  const showProjects = $derived(s.papers > 0 || s.model > 1 || s.projects.length > 0 || s.cash >= 40);
  const showPublish = $derived(s.papers > 0 || s.model >= PUBLISH.minModel);
  const showData = $derived(s.model >= DATA.model);
  const showPower = $derived(s.model >= POWER.model);
  const showTrust = $derived(s.model >= TRUST.model);
  const lit = $derived(L.powered(s));
  const target = $derived(L.trustTarget(s));
  const program = $derived(L.programCost(s));
  const decision = $derived(L.openDecision(s));
  // Publishing closes the data and power shops until their models are back.
  const view = $derived<L.Shop>((shop === 'sources' && !showData) || (shop === 'plants' && !showPower) ? 'owned' : shop);
  const open = $derived(L.SHOPS[view].map((h, i) => ({ h, i })).filter(({ i }) => L.isOpen(s, view, i)));
  const locked = $derived(L.SHOPS[view].find((_, i) => !L.isOpen(s, view, i)));

  const count = (i: number) => (amount === 'max' ? Math.max(1, L.affordable(s, view, i)) : amount);
  /** What one unit adds, in the words of its shop. */
  function adds(i: number): string {
    if (view === 'owned') return `+${fmt(HARDWARE[i].compute)} compute${showPower && HARDWARE[i].power ? `, ${fmt(HARDWARE[i].power)} power` : ''}`;
    const m = view === 'sources' ? SOURCES[i] : PLANTS[i];
    const amountText = view === 'sources' ? `+${fmtFlow(SOURCES[i].data)} data/s` : `+${fmt(PLANTS[i].power)} power`;
    return m.trust < 0 ? `${amountText}, trust ${m.trust}` : amountText;
  }
  function effects(a: Answer): { text: string; good: boolean }[] {
    const out = (['cash', 'research', 'data'] as const).filter((k) => a[k]).map((k) => ({ text: `${k} ×${a[k]}`, good: true }));
    return a.trust ? [...out, { text: `trust ${a.trust > 0 ? '+' : ''}${a.trust}`, good: a.trust > 0 }] : out;
  }
  const wait = $derived(next ? Math.max((next.research - s.research) / research, next.data > s.data ? (next.data - s.data) / L.dataRate(s) : 0) : 0);

  onMount(() => {
    g.start();
    return () => g.stop();
  });
</script>

<div class="app standard" data-tab={showHardware ? tab : 'lab'}>
  <header class="appbar">
    <a class="icon-btn" href="#/" aria-label="Back to the start page">‹</a>
    <div class="identity">
      <h1><b>Scaling Laws</b></h1>
      <p>{MODELS[s.model - 1].name}{s.papers > 0 ? ` · ${s.papers} paper${s.papers > 1 ? 's' : ''} published` : ''}</p>
    </div>
    <button class="icon-btn" onclick={() => (sheet = 'settings')} aria-label="Settings">
      <svg viewBox="0 0 16 16" width="15" height="15" stroke="currentColor" stroke-width="1.6"><path d="M1 4h14M1 12h14" /><circle cx="5" cy="4" r="2" fill="var(--s1)" /><circle cx="11" cy="12" r="2" fill="var(--s1)" /></svg>
    </button>
  </header>

  <section class="big" aria-label="Status">
    <div><b class="num">${fmt(s.cash)}</b><small class="num">+${fmtFlow(cash)}/s</small></div>
    <PromptButton gain={L.clickValue(s)} onanswer={g.answer} />
    {#if showModel}<div class="science"><b class="num">{fmt(s.research)}</b><small class="num">+{fmtFlow(research)}/s research</small></div>{/if}
    {#if showData}<div class="lesser"><b class="num">{fmt(s.data)}</b><small class="num">+{fmtFlow(L.dataRate(s))}/s data</small></div>{/if}
    {#if showPower}<div class="lesser" class:low={lit < 1}><b class="num">{Math.round(lit * 100)}%</b><small class="num">{lit < 1 ? 'not enough power' : 'powered'}</small></div>{/if}
    {#if showTrust}<div class="lesser" class:low={s.trust < 50}><b class="num">{Math.round(s.trust)}</b><small class="num">trust, cash ×{L.trustMult(s).toFixed(2)}</small></div>{/if}
  </section>

  <div class="scroll">
    <div class="col side t-lab">
      <section class="panel story">
        <p>{MODELS[s.model - 1].story}</p>
        <button class="link" onclick={() => (sheet = 'story')}>The story so far</button>
      </section>

      {#if decision}
        <section class="panel decision" aria-label="Decision">
          <h3>You decide</h3>
          <p>{decision.text}</p>
          <div class="choices">
            {#each decision.answers as a, i (i)}
              <button class="btn" onclick={() => g.decide(i)}><b>{a.label}</b><small>{#each effects(a) as e (e.text)}<i class={e.good ? 'good' : 'bad'}>{e.text}</i>{/each}</small></button>
            {/each}
          </div>
        </section>
      {/if}

      {#if g.awayGain}
        <section class="panel">
          <h3>While you were away <span>{fmtTime(g.awayGain.seconds)}</span></h3>
          <p class="note">The lab made <b class="good">${fmt(g.awayGain.cash)}</b>{#if g.awayGain.research >= 1}{' '}and <b class="sci">{fmt(g.awayGain.research)}</b> research{/if}{#if g.awayGain.data >= 1}, plus <b>{fmt(g.awayGain.data)}</b> data{/if}.</p>
          <button class="btn" onclick={() => (g.awayGain = null)}>Good lab</button>
        </section>
      {/if}

      {#if showModel}
        <section class="panel" aria-label="Model">
          <h3>Compute <span class="num">{fmt(L.compute(s))}</span></h3>
          <label class="slide">
            <span><b>Research</b> {100 - s.serve}%</span><span>{s.serve}% <b>Customers</b></span>
            <input type="range" min="0" max="100" step="5" bind:value={g.state.serve} style:--v="{s.serve}%" aria-label="Compute for customers" />
          </label>
          {#if next}
            <h3 class="spaced">Next: {next.name} <span class="num">{fmt(next.research)}</span></h3>
            <div class="meter sci"><i style:width="{Math.min(100, (s.research / next.research) * 100)}%"></i></div>
            {#if next.data > 0}
              <h3 class="spaced">Data it eats <span class="num">{fmt(next.data)}</span></h3>
              <div class="meter"><i style:width="{Math.min(100, (s.data / next.data) * 100)}%"></i></div>
            {/if}
            <button class="btn {L.canTrain(s) ? 'full' : ''}" disabled={!L.canTrain(s)} onclick={g.train}>
              {L.canTrain(s) ? `Train ${next.name}` : s.research < next.research && research <= 0 ? 'Give research some compute' : s.data < next.data && L.dataRate(s) <= 0 ? 'Needs a source of data' : `Ready in ${fmtTime(wait)}`}
            </button>
          {:else}
            <h3 class="spaced">There is no next model</h3>
            <p class="note">It is writing that one itself.</p>
          {/if}
        </section>
      {/if}

      {#if showTrust}
        <section class="panel" aria-label="Public trust">
          <h3>Public trust <span class="num">{Math.round(s.trust)}, going to {Math.round(target)}</span></h3>
          <div class="meter"><i style:width="{s.trust}%"></i></div>
          <p class="note">Better models take more jobs, and trust sets how much people pay. Give something back.</p>
          {#if program !== null}
            <button class="buy" disabled={s.cash < program} onclick={g.buyProgram}>
              <span class="buy-main"><b>{PROGRAMS.names[s.programs]}</b><small>Trust +{PROGRAMS.gain}</small></span>
              <span class="buy-side"><b class="num">${fmt(program)}</b></span>
            </button>
          {/if}
        </section>
      {/if}

      {#if s.model >= CRUNCH.minModel || s.papers > 0}
        <section class="panel" aria-label="Crunch time">
          <h3>Crunch time <span>everything ×{CRUNCH.mult}</span></h3>
          <button class="btn {L.canCrunch(s) || s.crunchLeft > 0 ? 'amber' : ''}" disabled={!L.canCrunch(s)} onclick={g.crunch}>
            {s.crunchLeft > 0 ? `${Math.ceil(s.crunchLeft)}s left` : L.canCrunch(s) ? `Order pizza, ${L.crunchSeconds(s)}s` : s.model < CRUNCH.minModel ? 'Needs a Chatbot' : `Team is asleep, ${fmtTime(s.crunchCooldown)}`}
          </button>
        </section>
      {/if}

      {#if showPublish}
        <section class="panel" aria-label="Publish">
          <h3>Publish everything <span class="num">{s.citations} citations, ×{L.citationMult(s).toFixed(2)}</span></h3>
          <p class="note">Give it all away and start again. Each citation adds {PUBLISH.bonusPerCitation * 100}% to everything, forever.</p>
          <button class="btn {gain > 0 && gain >= s.citations ? 'full' : ''}" onclick={() => (sheet = 'publish')}>
            {gain > 0 ? `+${gain} citations` : `Needs the ${MODELS[PUBLISH.minModel - 1].name}`}{L.citationsLeft(s) > 0 ? ` · ${L.citationsLeft(s)} to spend` : ''}
          </button>
        </section>
      {/if}
    </div>

    {#if showHardware}
      <section class="panel col t-hardware" aria-label="Hardware">
        <h3>
          {#if showData}
            <span class="seg">
              <button class:on={view === 'owned'} aria-pressed={view === 'owned'} onclick={() => (shop = 'owned')}>Hardware</button>
              <button class:on={view === 'sources'} aria-pressed={view === 'sources'} onclick={() => (shop = 'sources')}>Data</button>
              {#if showPower}<button class:on={view === 'plants'} class:low={lit < 1} aria-pressed={view === 'plants'} onclick={() => (shop = 'plants')}>Power</button>{/if}
            </span>
          {:else}Hardware{/if}
          <span class="seg">{#each [1, 10, 'max'] as const as a (a)}<button class:on={amount === a} aria-pressed={amount === a} onclick={() => (amount = a)}>{a === 'max' ? 'Max' : `×${a}`}</button>{/each}</span>
        </h3>
        {#if view === 'sources'}
          <p class="note">{L.internetLeft(s) > 0 ? `${Math.ceil((L.internetLeft(s) / DATA.internet) * 100)}% of the internet is left to crawl.` : 'You have read the whole internet. Crawlers find only your own output.'}</p>
        {:else if view === 'plants'}
          <p class="note" class:low={lit < 1}>{fmt(L.powerUse(s))} used of {fmt(L.powerCap(s))}. {lit < 1 ? `Compute runs at ${Math.round(lit * 100)}%.` : 'Everything is on.'}</p>
        {/if}
        <div class="shop">
          {#each open as { h, i } (h.name)}
            {@const n = count(i)}
            {@const cost = L.unitCost(s, view, i, n)}
            {@const goal = view === 'plants' ? null : L.nextMilestone(s[view][i])}
            <button class="buy hw" disabled={s.cash < cost} onclick={() => g.buy(view, i, n)}>
              <span class="hw-count num">{s[view][i]}</span>
              <span class="buy-main">
                <b>{h.name}</b><small>{h.blurb}</small>
                {#if goal && s[view][i] > 0}<span class="goal"><i style:width="{(s[view][i] / goal) * 100}%"></i></span><small>doubles at {goal}</small>{/if}
              </span>
              <span class="buy-side"><b class="num">${fmt(cost)}</b><small>{n > 1 ? `for ${n}` : adds(i)}</small></span>
            </button>
          {/each}
          {#if locked && showModel}<p class="note locked">Something bigger opens with the {MODELS[locked.model - 1].name}.</p>{/if}
        </div>
        {#if s.breakthroughs.includes('b3')}
          <label class="check"><input type="checkbox" bind:checked={g.state.autoBuy} /> Procurement agent is buying</label>
        {/if}
      </section>
    {/if}

    {#if showProjects}
      <section class="panel col t-projects" aria-label="Projects">
        <h3>Projects <span>{s.projects.length} done</span></h3>
        <div class="shop">
          {#each projects as p (p.id)}
            <button class="buy" disabled={s.cash < p.cost} onclick={() => g.buyProject(p.id)}>
              <span class="buy-main"><b>{p.name}</b><small>{p.blurb}</small></span>
              <span class="buy-side"><b class="num">${fmt(p.cost)}</b></span>
            </button>
          {:else}
            <p class="note">No ideas left. A better model will have some.</p>
          {/each}
        </div>
      </section>
    {/if}
  </div>

  {#if showHardware}
    <nav class="tabs on-narrow">
      <button class="tab" aria-pressed={tab === 'hardware'} onclick={() => (tab = 'hardware')}>Hardware</button>
      {#if showProjects}<button class="tab" class:news-dot={projects.some((p) => p.cost <= s.cash)} aria-pressed={tab === 'projects'} onclick={() => (tab = 'projects')}>Projects</button>{/if}
      <button class="tab" class:news-dot={L.canTrain(s) || decision !== null || g.awayGain !== null} aria-pressed={tab === 'lab'} onclick={() => (tab = 'lab')}>Lab</button>
    </nav>
  {/if}

  {#if sheet === 'publish'}
    <Sheet title="Publish everything" onclose={() => (sheet = null)}>
      <p class="lead">You lose cash, research, data, everything you bought, and the models. You keep citations and breakthroughs.</p>
      <button class="btn full" disabled={gain < 1} onclick={() => { g.publish(); }}>
        {gain > 0 ? `Publish for +${gain} citations` : `Reach the ${MODELS[PUBLISH.minModel - 1].name} first`}
      </button>
      <h4>Breakthroughs <span>{L.citationsLeft(s)} citations to spend</span></h4>
      <p class="note">Permanent. Spending does not lower your bonus.</p>
      <div class="shop">
        {#each g.breakthroughs as b (b.id)}
          <button class="buy" class:owned={b.owned} disabled={b.owned || L.citationsLeft(s) < b.cost} onclick={() => g.buyBreakthrough(b.id)}>
            <span class="buy-main"><b>{b.name}</b><small>{b.blurb}</small></span>
            <span class="buy-side"><b class="num">{b.owned ? 'yours' : b.cost}</b></span>
          </button>
        {/each}
      </div>
    </Sheet>
  {:else if sheet === 'story'}
    <Sheet title="The story so far" onclose={() => (sheet = null)}>
      <div class="log">
        {#each [...MODELS.slice(0, s.bestModel)].reverse() as m (m.name)}<p><b>{m.name}.</b> {m.story}</p>{/each}
      </div>
    </Sheet>
  {:else if sheet === 'settings'}
    <Sheet title="Settings" onclose={() => { sheet = null; confirmReset = false; }}>
      <SettingsPanel />
      <div class="setting">
        <span>Erase this game<small>{confirmReset ? 'Everything, citations included' : 'Mafia is not touched'}</small></span>
        <button class="btn {confirmReset ? 'danger' : ''}" onclick={() => { if (confirmReset) { g.reset(); endingSeen = false; sheet = null; } confirmReset = !confirmReset; }}>
          {confirmReset ? 'Yes, erase it' : 'Erase'}
        </button>
      </div>
    </Sheet>
  {/if}

  {#if s.finishedAt !== null && !endingSeen}
    <div class="overlay win" role="dialog" aria-modal="true" aria-label="The end">
      <div class="end-card">
        <div class="headline">{MODELS[MODELS.length - 1].name}</div>
        <p>{MODELS[MODELS.length - 1].story}</p>
        <p>Your roommate knocks. They would like their GPU back.</p>
        <div class="end-points num">{fmtTime(s.finishedAt)}, {s.papers} paper{s.papers === 1 ? '' : 's'}, {s.citations} citations</div>
        <div class="actions">
          <button class="btn full" onclick={() => (endingSeen = true)}>Keep the lab running</button>
          <a class="btn" href="#/mafia">Now try it with enemies</a>
        </div>
      </div>
    </div>
  {/if}
</div>
