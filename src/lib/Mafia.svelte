<script lang="ts">
  import { onMount } from 'svelte';
  import { GameController } from './controller.svelte';
  import AppBar from './components/AppBar.svelte';
  import EndOverlay from './components/EndOverlay.svelte';
  import Hud from './components/Hud.svelte';
  import Lab from './components/Lab.svelte';
  import Moves from './components/Moves.svelte';
  import Onboarding from './components/Onboarding.svelte';
  import PromptButton from './components/PromptButton.svelte';
  import Rivals from './components/Rivals.svelte';
  import SheetHost from './components/SheetHost.svelte';
  import Situation from './components/Situation.svelte';
  import { ECON } from './game/constants';
  import { ui } from './ui.svelte';

  const g = new GameController();
  const gain = $derived(ECON.clickCash * g.state.gen * g.state.incomeMult);

  $effect(() => {
    if (g.state.ended && ui.sheet !== 'settings') ui.sheet = null;
  });

  onMount(() => {
    if (!g.showOnboarding) g.start();
    return () => {
      g.leave();
      ui.sheet = null;
    };
  });

  function onkeydown(e: KeyboardEvent): void {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLInputElement && e.target.type === 'text')) return;
    if (e.key.toLowerCase() === 'p') g.togglePause();
    const n = Number(e.key);
    if (n >= 1 && n <= 4 && g.state.rivals[n - 1].share > 0.05) g.setTarget(n - 1);
  }
</script>

<svelte:window {onkeydown} />

<div class="app mafia" data-tab={ui.tab}>
  <AppBar {g} />
  <Hud {g} />
  <Rivals {g} />
  <div class="table">
    <Situation {g} />
    <div class="on-rivals"><Moves {g} /></div>
  </div>
  <div class="lab on-lab"><Lab {g} /></div>
  <nav class="bottom">
    <button class="tab on-narrow" aria-pressed={ui.tab === 'rivals'} onclick={() => (ui.tab = 'rivals')}>Rivals</button>
    <PromptButton {gain} onanswer={g.answerPrompt} disabled={g.state.ended} />
    <button class="tab on-narrow" aria-pressed={ui.tab === 'lab'} onclick={() => (ui.tab = 'lab')}>Lab</button>
  </nav>

  <SheetHost {g} />

  {#if g.paused && !g.state.ended && !g.showOnboarding}
    <button class="pause-screen" onclick={g.togglePause}><b>Paused</b><span>Nobody is plotting anything. Tap or press P to resume.</span></button>
  {/if}
  <EndOverlay {g} />
  {#if g.showOnboarding}<Onboarding {g} />{/if}
</div>
