<script lang="ts">
  import { onMount } from 'svelte';
  import PromptButton from './components/PromptButton.svelte';
  import SettingsPanel from './components/SettingsPanel.svelte';
  import Sheet from './components/Sheet.svelte';
  import { CRUNCH, HARDWARE, MODELS, PUBLISH } from './standard/data';
  import * as L from './standard/sim';
  import { LabController } from './standard.svelte';
  import { fmt, fmtFlow, fmtTime } from './ui.svelte';

  const g = new LabController();
  const s = $derived(g.state);

  let amount = $state<1 | 10 | 'max'>(1);
  let sheet = $state<'settings' | 'publish' | 'story' | null>(null);
  /** Narrow screens show one column at a time. */
  let tab = $state<'lab' | 'hardware' | 'projects'>('hardware');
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
  const open = $derived(HARDWARE.map((h, i) => ({ h, i })).filter(({ i }) => L.hardwareOpen(s, i)));
  const locked = $derived(HARDWARE.find((_, i) => !L.hardwareOpen(s, i)));

  const count = (i: number) => (amount === 'max' ? Math.max(1, L.affordable(s, i)) : amount);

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
    {#if showModel}<div class="science"><b class="num">{fmt(s.research)}</b><small class="num">+{fmtFlow(research)}/s research</small></div>{/if}
  </section>

  <div class="scroll">
    <div class="col side t-lab">
      <section class="panel story">
        <p>{MODELS[s.model - 1].story}</p>
        <button class="link" onclick={() => (sheet = 'story')}>The story so far</button>
      </section>

      {#if g.awayGain}
        <section class="panel">
          <h3>While you were away <span>{fmtTime(g.awayGain.seconds)}</span></h3>
          <p class="note">The lab made <b class="good">${fmt(g.awayGain.cash)}</b>{#if g.awayGain.research >= 1}{' '}and <b class="sci">{fmt(g.awayGain.research)}</b> research{/if}.</p>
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
            <button class="btn {s.research >= next.research ? 'full' : ''}" disabled={s.research < next.research} onclick={g.train}>
              {s.research >= next.research ? `Train ${next.name}` : research > 0 ? `Ready in ${fmtTime((next.research - s.research) / research)}` : 'Give research some compute'}
            </button>
          {:else}
            <h3 class="spaced">There is no next model</h3>
            <p class="note">It is writing that one itself.</p>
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
          Hardware
          <span class="seg">{#each [1, 10, 'max'] as const as a (a)}<button class:on={amount === a} aria-pressed={amount === a} onclick={() => (amount = a)}>{a === 'max' ? 'Max' : `×${a}`}</button>{/each}</span>
        </h3>
        <div class="shop">
          {#each open as { h, i } (h.name)}
            {@const n = count(i)}
            {@const cost = L.hardwareCost(s, i, n)}
            {@const goal = L.nextMilestone(s.owned[i])}
            <button class="buy hw" disabled={s.cash < cost} onclick={() => g.buyHardware(i, n)}>
              <span class="hw-count num">{s.owned[i]}</span>
              <span class="buy-main">
                <b>{h.name}</b><small>{h.blurb}</small>
                {#if goal && s.owned[i] > 0}<span class="goal"><i style:width="{(s.owned[i] / goal) * 100}%"></i></span><small>doubles at {goal}</small>{/if}
              </span>
              <span class="buy-side"><b class="num">${fmt(cost)}</b><small>{n > 1 ? `for ${n}` : `+${fmt(h.compute)} compute`}</small></span>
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
      <button class="tab" class:news-dot={(next !== null && s.research >= next.research) || g.awayGain !== null} aria-pressed={tab === 'lab'} onclick={() => (tab = 'lab')}>Lab</button>
    </nav>
  {/if}
  <nav class="bottom"><PromptButton gain={L.clickValue(s)} onanswer={g.answer} /></nav>

  {#if sheet === 'publish'}
    <Sheet title="Publish everything" onclose={() => (sheet = null)}>
      <p class="lead">You lose cash, research, hardware, projects and models. You keep citations and breakthroughs.</p>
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
        <div class="headline">AGI</div>
        <p>{MODELS[MODELS.length - 1].story}</p>
        <p>You order one. It is the same model your roommate wanted back.</p>
        <div class="end-points num">{fmtTime(s.finishedAt)}, {s.papers} paper{s.papers === 1 ? '' : 's'}, {s.citations} citations</div>
        <div class="actions">
          <button class="btn full" onclick={() => (endingSeen = true)}>Keep the lab running</button>
          <a class="btn" href="#/mafia">Now try it with enemies</a>
        </div>
      </div>
    </div>
  {/if}
</div>
