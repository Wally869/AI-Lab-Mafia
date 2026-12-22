<script lang="ts">
  import Home from './lib/Home.svelte';
  import Mafia from './lib/Mafia.svelte';
  import Standard from './lib/Standard.svelte';
  import { ui } from './lib/ui.svelte';

  // Hash routes: GitHub Pages serves one file, and links stay shareable.
  let route = $state(location.hash);

  $effect(() => {
    document.documentElement.style.setProperty('--acc-h', String(ui.settings.accH));
    document.body.dataset.juice = ui.settings.juice;
  });
</script>

<svelte:window onhashchange={() => (route = location.hash)} />

{#if route === '#/mafia'}
  <Mafia />
{:else if route === '#/standard'}
  <Standard />
{:else}
  <Home />
{/if}
