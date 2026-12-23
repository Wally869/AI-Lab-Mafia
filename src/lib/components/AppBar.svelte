<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { TIERS } from '../game/constants';
  import { tierIndex } from '../game/helpers';
  import Race from './Race.svelte';
  import { ui } from '../ui.svelte';

  let { g }: { g: GameController } = $props();

  const tier = $derived(TIERS[tierIndex(g.meta.points)]);
</script>

<header class="appbar">
  <a class="icon-btn" href="#/" aria-label="Back to the start page">‹</a>
  <div class="identity">
    <h1><b>{g.meta.labName || 'Your lab'}</b></h1>
    <p>Mafia · {tier.name} · run {g.state.runNumber}</p>
  </div>
  <Race {g} />
  <button class="pill" onclick={() => (ui.sheet = 'profile')} aria-label="Founder profile"><b class="num">{g.meta.points}</b> pts</button>
  <button class="icon-btn" onclick={g.togglePause} disabled={g.state.ended} aria-label="Pause" title="Pause (P)">
    <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor"><rect x="3" y="2" width="3.5" height="12" /><rect x="9.5" y="2" width="3.5" height="12" /></svg>
  </button>
  <button class="icon-btn" onclick={() => (g.showOnboarding = true)} aria-label="How to play">?</button>
  <button class="icon-btn" onclick={() => (ui.sheet = 'settings')} aria-label="Settings">
    <svg viewBox="0 0 16 16" width="15" height="15" stroke="currentColor" stroke-width="1.6"><path d="M1 4h14M1 12h14" /><circle cx="5" cy="4" r="2" fill="var(--s1)" /><circle cx="11" cy="12" r="2" fill="var(--s1)" /></svg>
  </button>
</header>
