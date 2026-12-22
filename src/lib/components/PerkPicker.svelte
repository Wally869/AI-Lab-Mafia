<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { PERKS, TIERS } from '../game/constants';
  import { perkSlots } from '../game/meta';

  let { g }: { g: GameController } = $props();

  const slots = $derived(perkSlots(g.meta.points));
  const used = $derived(Math.min(g.meta.perks.length, slots));
  const first = TIERS.find((t) => t.perkSlots > 0);
</script>

<div class="perks">
  <div class="section-title">Perks for the next run<span class="section-meta">{used} / {slots} slots</span></div>
  {#if slots === 0}
    <div class="sub">Reach {first?.min} points to unlock your first perk slot. Each tier adds one.</div>
  {:else}
    <div class="perk-grid">
      {#each PERKS as p (p.key)}
        {@const on = g.meta.perks.includes(p.key)}
        <button class="perk" class:on aria-pressed={on} disabled={!on && used >= slots} onclick={() => g.togglePerk(p.key)}>
          <b>{p.name}</b><small>{p.blurb}</small>
        </button>
      {/each}
    </div>
  {/if}
</div>
