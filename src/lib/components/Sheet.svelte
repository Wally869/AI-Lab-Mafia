<script lang="ts">
  import type { Snippet } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  let { title, onclose, children, wide = false }: { wide?: boolean; title: string; onclose: () => void; children: Snippet } = $props();
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="scrim" transition:fade={{ duration: 140 }} onclick={onclose} role="presentation"></div>
<div class="sheet" class:wide transition:fly={{ y: 60, duration: 180 }} role="dialog" aria-modal="true" aria-label={title}>
  <header><h3>{title}</h3><button class="icon-btn" onclick={onclose} aria-label="Close">✕</button></header>
  {@render children()}
</div>
