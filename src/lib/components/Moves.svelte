<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { TAKEOVER } from '../game/constants';
  import { currentTarget } from '../game/helpers';
  import { RIVAL_OPS } from '../opmeta';
  import { fmt } from '../ui.svelte';
  import OpButton from './OpButton.svelte';
  import RivalIcon from './RivalIcon.svelte';

  let { g }: { g: GameController } = $props();

  const target = $derived(currentTarget(g.state));
  const bid = $derived(g.state.takeover);
</script>

<section class="panel moves" aria-label="Moves against a rival">
  <h3 style:color={target?.color}>{#if target}<span class="against"><RivalIcon name={target.name} size={18} />Against {target.name}</span>{:else}Nobody left{/if}</h3>
  {#if bid && bid.bidder === null}
    <button class="link" onclick={g.walkAway}>Drop your ${fmt(bid.paid)} bid ({TAKEOVER.refund * 100}% back)</button>
  {/if}
  {#if target}
    <div class="ops">{#each RIVAL_OPS as op (op.key)}<OpButton {g} {op} {target} />{/each}</div>
  {/if}
</section>
