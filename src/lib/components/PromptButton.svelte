<script lang="ts">
  import { fmt, ui } from '../ui.svelte';

  /** Shared by both games: a small button that sits next to the cash it earns. */
  let { gain, onanswer, disabled = false }: { gain: number; onanswer: () => void; disabled?: boolean } = $props();

  let fx = $state<{ id: number; x: number }[]>([]);
  let id = 0;

  function tap(): void {
    onanswer();
    if (ui.settings.juice === 'low') return;
    const n = ++id;
    fx.push({ id: n, x: 10 + Math.random() * 60 });
    setTimeout(() => (fx = fx.filter((f) => f.id !== n)), 800);
  }
  const label = $derived(`+$${gain < 10 ? Number(gain.toFixed(1)) : fmt(gain)}`);
</script>

<button class="prompt" {disabled} onclick={tap}>
  <b>Answer a prompt</b><small class="num">{label}</small>
  {#each fx as f (f.id)}<i style:left="{f.x}%">{label}</i>{/each}
</button>
