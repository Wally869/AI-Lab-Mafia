<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { PLOTS } from '../game/constants';
  import { blockCost, canBlock, canRaise, canStrike, canTrace, mood, plotStakes, raiseCost } from '../game/rivalry';
  import { PLOT_NAMES } from '../opmeta';
  import { act, fmt } from '../ui.svelte';

  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const plot = $derived(s.ended ? null : s.plot);
  const bid = $derived(s.ended ? null : s.takeover);
  /** Name plus the two clues that matter: mood and favorite attack. */
  const suspect = (i: number) =>
    `${s.rivals[i].name} (${mood(s.rivals[i])}, likes ${PLOT_NAMES[s.rivals[i].signature].toLowerCase()})`;
  const cost = $derived(plot ? blockCost(s, plot) : null);
</script>

{#if plot || bid}
  <div class="alerts">
    {#if bid}
      <section class="alert {bid.bidder === null ? 'bid' : 'danger'}" aria-label="Takeover">
        <div class="alert-main">
          <div class="alert-title">
            <b>Takeover: {s.rivals[bid.target].name}</b><span class="num">{bid.secondsLeft}s</span>
          </div>
          <div class="alert-sub">
            {#if bid.bidder !== null}
              {s.rivals[bid.bidder].name} outbid you. Do nothing and they get {s.rivals[bid.target].name}.
            {:else}
              You hold the high bid with ${fmt(bid.paid)}. Rivals can still outbid you.
            {/if}
          </div>
        </div>
        <div class="alert-actions">
          {#if bid.bidder !== null}
            <button class="alert-btn main" disabled={!canRaise(s)} onclick={() => act(g, g.raiseBid)}>Raise<small>${fmt(raiseCost(s))}</small></button>
          {/if}
          <button class="alert-btn" onclick={() => act(g, g.walkAway)}>Walk away<small>85% back</small></button>
        </div>
        <span class="alert-time" style:width="{Math.min(100, (bid.secondsLeft / bid.total) * 100)}%"></span>
      </section>
    {/if}
    {#if plot && cost}
      <section class="alert danger" aria-label="Incoming attack">
        <div class="alert-main" role="alert">
          <div class="alert-title"><b>{PLOT_NAMES[plot.kind]}</b><span class="num">{plot.secondsLeft}s</span></div>
          <div class="alert-sub">
            {#if plot.known}From <b>{s.rivals[plot.actor].name}</b>.{:else}Source unknown: {plot.suspects.map(suspect).join(' or ')}.{/if}
            If it lands: {plotStakes(s, plot)}.
          </div>
        </div>
        <div class="alert-actions">
          <button class="alert-btn main" disabled={!canBlock(s)} onclick={() => act(g, g.blockPlot)}>
            Block<small>{cost.cash > 0 ? `$${fmt(cost.cash)}` : `${cost.influence} inf`}</small>
          </button>
          {#if !plot.known}
            <button class="alert-btn" disabled={!canTrace(s)} onclick={() => act(g, g.tracePlot)}>Trace<small>{PLOTS.traceCost} inf</small></button>
          {/if}
          {#each plot.suspects as i (i)}
            <button class="alert-btn strike" disabled={!canStrike(s)} onclick={() => act(g, () => g.strikeFirst(i))}>
              Hit {plot.known ? 'first' : s.rivals[i].name}<small>{PLOTS.strikeCost} inf</small>
            </button>
          {/each}
        </div>
        <span class="alert-time" style:width="{(plot.secondsLeft / plot.total) * 100}%"></span>
      </section>
    {/if}
  </div>
{/if}
