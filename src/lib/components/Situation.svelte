<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { advice } from '../advice';
  import { EVENT_SECONDS, PLOTS, TAKEOVER } from '../game/constants';
  import { EVENTS, optionLabel } from '../game/events';
  import { blockCost, canBlock, canRaise, canStrike, canTrace, plotStakes, raiseCost } from '../game/rivalry';
  import { PLOT_NAMES } from '../opmeta';
  import { fmt, ui } from '../ui.svelte';

  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const plot = $derived(s.plot);
  const event = $derived(s.event ? EVENTS[s.event.index] : null);
  const bid = $derived(s.takeover && s.takeover.bidder !== null ? s.takeover : null);
  const cost = $derived(plot ? blockCost(s, plot) : null);
  const tip = $derived(advice(s));
  const short = (i: number) => s.rivals[i].name.split(' ')[0];
  const clock = $derived(
    plot ? { left: plot.secondsLeft, of: plot.total }
    : bid ? { left: bid.secondsLeft, of: bid.total }
    : s.event ? { left: s.event.secondsLeft, of: EVENT_SECONDS }
    : null,
  );
</script>

<section class="situation {plot || bid ? 'red' : event ? 'amber' : ''}" aria-label="Situation">
  <div class="sit-body" role={clock ? 'alert' : undefined}>
    {#if plot && cost}
      <h2>{PLOT_NAMES[plot.kind]}<span class="num">{plot.secondsLeft}s</span></h2>
      <p>
        <b>{plotStakes(s, plot)}</b> if it lands.
        {#if plot.known}{s.rivals[plot.actor].name} is behind it.{:else}It is {plot.suspects.map((i) => s.rivals[i].name).join(' or ')}. <button class="link" onclick={() => (ui.sheet = 'suspects')}>Compare suspects</button>{/if}
        {#if s.unanswered > 0}<span class="bad">Stronger because you let {s.unanswered} through.</span>{/if}
      </p>
      <div class="sit-actions">
        <button class="act good" disabled={!canBlock(s)} onclick={g.blockPlot}>Block<small>{cost.cash > 0 ? `$${fmt(cost.cash)}` : `${cost.influence} inf`}</small></button>
        {#if !plot.known}
          <button class="act" disabled={!canTrace(s)} onclick={g.tracePlot}>Trace<small>{PLOTS.traceCost} inf</small></button>
        {/if}
        {#each plot.suspects as i (i)}
          <button class="act hit" disabled={!canStrike(s)} onclick={() => g.strikeFirst(i)}>Hit {short(i)}<small>{PLOTS.strikeCost} inf</small></button>
        {/each}
      </div>
    {:else if bid}
      <h2>{s.rivals[bid.bidder!].name} outbid you<span class="num">{bid.secondsLeft}s</span></h2>
      <p>Do nothing and they get {s.rivals[bid.target].name}.</p>
      <div class="sit-actions">
        <button class="act good" disabled={!canRaise(s)} onclick={g.raiseBid}>Raise<small>${fmt(raiseCost(s))}</small></button>
        <button class="act" onclick={g.walkAway}>Let them have it<small>{TAKEOVER.refund * 100}% back</small></button>
      </div>
    {:else if event && s.event}
      <h2>{event.title}<span class="num">{s.event.secondsLeft}s</span></h2>
      <p>No answer means the last option.</p>
      <div class="sit-actions">
        {#each event.options as opt, i (i)}
          <button class="act {i === 0 ? 'good' : ''}" onclick={() => g.resolveEvent(i)}>{optionLabel(opt, s)}</button>
        {/each}
      </div>
    {:else}
      <h2>{tip.title}</h2>
      <p>{tip.text}</p>
    {/if}
  </div>
  <button class="news" onclick={() => (ui.sheet = 'log')} aria-label="Open the wire taps">
    {#key s.log[0]?.id}<span>{s.log[0]?.text}</span>{/key}
  </button>
  {#if clock}<i class="sit-clock" style:width="{Math.min(100, (clock.left / clock.of) * 100)}%"></i>{/if}
</section>
