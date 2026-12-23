<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { TAKEOVER } from '../game/constants';
  import { currentTarget } from '../game/helpers';
  import { RIVAL_OPS } from '../opmeta';
  import { fmt } from '../ui.svelte';
  import OpButton from './OpButton.svelte';
  import RivalIcon from './RivalIcon.svelte';
  import Tile from './Tile.svelte';

  /** What you can do to the selected rival. Sits right under the rival cards. */
  let { g }: { g: GameController } = $props();

  const target = $derived(currentTarget(g.state));
  const bid = $derived(g.state.takeover);
</script>

{#if target}
  <section class="moves" style:--c={target.color} aria-label="Moves against {target.name}">
    <div class="aim"><h3>Dirty work</h3><span><RivalIcon name={target.name} size={16} /><b>{target.name}</b></span></div>
    {#each RIVAL_OPS as op (op.key)}
      {#if op.key === 'acq' && bid && bid.bidder === null}
        <Tile name="Drop your bid" cost="" sub="${fmt(bid.paid * TAKEOVER.refund)} back" onclick={g.walkAway} />
      {:else}
        <OpButton {g} {op} {target} />
      {/if}
    {/each}
  </section>
{/if}
