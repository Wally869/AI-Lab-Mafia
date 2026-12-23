<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { STAGES } from '../game/constants';
  import { ui } from '../ui.svelte';

  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
</script>

<button class="newsbar stage-{s.stage}" onclick={() => (ui.sheet = 'log')} aria-label="Open the news">
  <b class="stage">{STAGES[s.stage].name}</b>
  {#key s.log[0]?.id}<span class="headline-now {s.log[0]?.tone ?? ''}">{s.log[0]?.text}</span>{/key}
  <span class="headline-old">{s.log[1]?.text ?? ''}</span>
</button>
