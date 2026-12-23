<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { advice } from '../advice';
  import { EVENT_SECONDS, FEUD, TAKEOVER } from '../game/constants';
  import { canPick, effectParts, eventById, optionPrice } from '../game/events';
  import { blockCost, canBlock, canRaise, canStrike, canTrace, plotStakes, raiseCost, strikeCost, traceCost } from '../game/rivalry';
  import type { FeudChoice } from '../game/types';
  import { canFeud, feudPrice } from '../game/world';
  import { PLOT_NAMES } from '../opmeta';
  import { fmt } from '../ui.svelte';
  import RivalIcon from './RivalIcon.svelte';

  /** Up to two problems side by side. Every button shows its price and what it does. */
  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const plot = $derived(s.plot);
  const event = $derived(s.event ? eventById(s.event.id) : null);
  const bid = $derived(s.takeover && s.takeover.bidder !== null ? s.takeover : null);
  const feud = $derived(s.feud);
  const cost = $derived(plot ? blockCost(s, plot) : null);

  /** What is open now. The part before the colon picks the card, the whole text tells two of a kind apart. */
  const ids = $derived(
    [
      plot && `plot:${plot.kind}-${plot.actor}`,
      bid && `bid:${bid.target}-${bid.rounds}`,
      feud && `feud:${feud.attacker}-${feud.victim}`,
      s.event && `event:${s.event.id}`,
    ].filter((x): x is string => !!x),
  );

  // A card keeps its side of the screen until it is done. New ones only take a free side.
  let held: (string | null)[] = [null, null];
  /** A new card ignores clicks for a moment: the click was meant for what was there before. */
  const GUARD_MS = 500;
  const armedAt = new Map<string, number>();
  const slots = $derived.by(() => {
    const now = performance.now();
    const next = held.map((id) => (id && ids.includes(id) ? id : null));
    const fresh = ids.filter((id) => !next.includes(id));
    for (const id of fresh) next[next.indexOf(null)] = id;
    // On phones the cards are stacked, so any change moves the others too.
    const moved = next.some((id, i) => id !== held[i]) && matchMedia('(max-width: 899px)').matches;
    for (const id of moved ? ids : fresh) armedAt.set(id, now + GUARD_MS);
    return (held = next);
  });
  const open = $derived(ids.length);
  let root = $state<HTMLElement>();

  $effect(() => {
    const guard = (e: Event) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-id]')?.dataset.id;
      if (id && performance.now() < (armedAt.get(id) ?? 0)) e.stopPropagation();
    };
    root?.addEventListener('click', guard, true);
    return () => root?.removeEventListener('click', guard, true);
  });
  const tip = $derived(advice(s));

  const FEUD_OPTIONS: { key: FeudChoice; label: string; result: (attacker: string, victim: string) => string }[] = [
    { key: 'pile', label: 'Pile on', result: (_, v) => `+${FEUD.pileShare}% share, +${FEUD.pileHeat} heat, angers ${v}` },
    { key: 'report', label: 'Report', result: (a) => `Stops it. ${a}: +${FEUD.reportHeat} heat, angry` },
    { key: 'warn', label: 'Warn', result: (_, v) => `Stops it. ${v} owes you, ${FEUD.truceSeconds}s` },
    { key: 'ignore', label: 'Stay out', result: () => 'The attack lands' },
  ];
  const short = (i: number) => s.rivals[i].name.split(' ')[0];
</script>

{#snippet who(i: number)}<span class="who" style:--c={s.rivals[i].color}><RivalIcon name={s.rivals[i].name} size={15} />{s.rivals[i].name}</span>{/snippet}
{#snippet byDefault()}<span class="default" title="Happens when the time runs out">Default</span>{/snippet}
{#snippet clock(left: number, of: number)}<i class="sit-clock" style:--from="{Math.min(100, (left / of) * 100)}%" style:--to="{Math.min(100, ((left - 1) / of) * 100)}%"></i>{/snippet}

<section class="situations" class:two={open > 0} aria-label="Situation" bind:this={root}>
  {#each open > 0 ? slots : [null] as id, side (id ?? `tip-${side}`)}
    {@const kind = id?.split(':')[0]}
    {#if kind === 'plot' && plot && cost}
      <article class="situation fresh red" role="alert" data-id={id}>
        <h2>{PLOT_NAMES[plot.kind]}<span class="num">{plot.secondsLeft}s</span></h2>
        <p>
          {#if plot.known}{@render who(plot.actor)} is attacking you.{:else}{@render who(plot.suspects[0])} or {@render who(plot.suspects[1])} is attacking you.{/if}
          <b class="bad">{plotStakes(s, plot)}</b> if it lands.
          {#if s.unanswered > 0}Stronger, because {s.unanswered} got through before.{/if}
        </p>
        <div class="sit-actions">
          <button class="act good" disabled={!canBlock(s)} onclick={g.blockPlot}><b>Block<em>{cost.cash > 0 ? `$${fmt(cost.cash)}` : `${cost.influence} inf`}</em></b><small>Stops it</small></button>
          {#if plot.known}
            <button class="act hit" disabled={!canStrike(s)} onclick={g.strikeFirst}><b>Hit them first<em>{strikeCost(s)} inf</em></b><small>Stops it, takes share, +heat</small></button>
          {:else}
            <button class="act" disabled={!canTrace(s)} onclick={g.tracePlot}><b>Investigate<em>{traceCost(s)} inf</em></b><small>Shows who it is</small></button>
          {/if}
        </div>
        {@render clock(plot.secondsLeft, plot.total)}
      </article>
    {:else if kind === 'bid' && bid}
      <article class="situation fresh red" role="alert" data-id={id}>
        <h2>You are outbid<span class="num">{bid.secondsLeft}s</span></h2>
        <p>{@render who(bid.bidder!)} wants {@render who(bid.target)} too.</p>
        <div class="sit-actions">
          <button class="act good" disabled={!canRaise(s)} onclick={g.raiseBid}><b>Raise<em>${fmt(raiseCost(s))}</em></b></button>
          <button class="act" onclick={g.walkAway}><b>Let them have it{@render byDefault()}</b><small>{TAKEOVER.refund * 100}% of your money back</small></button>
        </div>
        {@render clock(bid.secondsLeft, bid.total)}
      </article>
    {:else if kind === 'feud' && feud}
      <article class="situation fresh blue" data-id={id}>
        <h2>Two rivals are fighting<span class="num">{feud.secondsLeft}s</span></h2>
        <p>{@render who(feud.attacker)} attacks {@render who(feud.victim)}, who may lose {feud.power}% {feud.kind === 'agi' ? 'AGI progress' : 'share'}.</p>
        <div class="sit-actions">
          {#each FEUD_OPTIONS as o (o.key)}
            <button class="act" disabled={!canFeud(s, o.key)} onclick={() => g.resolveFeud(o.key)}>
              <b>{o.label}{#if o.key !== 'ignore'}<em>{feudPrice(s, o.key)} inf</em>{:else}{@render byDefault()}{/if}</b><small>{o.result(short(feud.attacker), short(feud.victim))}</small>
            </button>
          {/each}
        </div>
        {@render clock(feud.secondsLeft, FEUD.seconds)}
      </article>
    {:else if kind === 'event' && event && s.event}
      <article class="situation fresh amber" data-id={id}>
        <h2>{event.title}<span class="num">{s.event.secondsLeft}s</span></h2>
        <div class="sit-actions">
          {#each event.options as o, i (i)}
            {@const price = optionPrice(s, o)}
            {@const win = effectParts(s, o.win)}
            {@const lose = effectParts(s, o.lose)}
            <button class="act" disabled={!canPick(s, o)} onclick={() => g.resolveEvent(i)}>
              <b>{o.label}{#if price.cash}<em>${fmt(price.cash)}</em>{:else if price.inf}<em>{price.inf} inf</em>{:else if i === event.options.length - 1}{@render byDefault()}{/if}</b>
              <small class="odds">{#if o.odds !== undefined}<em>{Math.round(o.odds * 100)}%</em>{/if}{#each win as p, k (k)}<i class={p.good ? 'good' : 'bad'}>{p.text}</i>{:else}<i>{o.odds !== undefined || price.cash || price.inf ? 'Problem solved' : 'Nothing happens'}</i>{/each}</small>
              {#if o.odds !== undefined}<small class="odds"><em>{Math.round((1 - o.odds) * 100)}%</em>{#each lose as p, k (k)}<i class={p.good ? 'good' : 'bad'}>{p.text}</i>{/each}</small>{/if}
            </button>
          {/each}
        </div>
        {@render clock(s.event.secondsLeft, EVENT_SECONDS)}
      </article>
    {:else}
      <article class="situation" class:extra={open === 1} class:idle={open === 0}>
        <h2>{tip.title}</h2>
        <p>{tip.text}</p>
      </article>
    {/if}
  {/each}
</section>
