<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { TAKEOVER } from '../game/constants';
  import { currentTarget } from '../game/helpers';
  import { RIVAL_OPS } from '../opmeta';
  import { fmt, ui } from '../ui.svelte';
  import OpButton from './OpButton.svelte';

  let { g }: { g: GameController } = $props();

  const target = $derived(currentTarget(g.state));
  const bid = $derived(g.state.takeover);
</script>

<section class="panel moves" aria-label="Moves against a rival">
  <h3>
    <b>Your moves against <i style:color={target?.color}>{target?.name ?? 'nobody'}</i></b>
    {#if bid && bid.bidder === null}
      <button class="link" onclick={g.walkAway}>Drop your ${fmt(bid.paid)} bid ({TAKEOVER.refund * 100}% back)</button>
    {/if}
    {#if target}<button class="link" onclick={() => (ui.sheet = 'rival')}>Open their file</button>{/if}
  </h3>
  {#if target}
    <div class="ops">
      {#each RIVAL_OPS as op (op.key)}<OpButton {g} {op} {target} />{/each}
    </div>
  {/if}
</section>
