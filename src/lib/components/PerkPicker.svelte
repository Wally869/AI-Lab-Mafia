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
  <h4>Perks for your next run <span>{used} of {slots} slots used</span></h4>
  {#if slots === 0}
    <p class="note">Reach {first?.min} points to unlock your first perk slot. Each tier adds one.</p>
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
