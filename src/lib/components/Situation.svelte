<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { advice } from '../advice';
  import { decisions, type Fallback } from '../game/decisions';
  import { fmt } from '../ui.svelte';
  import RivalIcon from './RivalIcon.svelte';

  /** Up to two problems side by side. Every button shows its price and what it does. */
  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const all = $derived(decisions(s));
  const ids = $derived(all.map((d) => d.id));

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
</script>

{#snippet who(i: number)}<span class="who" style:--c={s.rivals[i].color}><RivalIcon name={s.rivals[i].name} size={15} />{s.rivals[i].name}</span>{/snippet}
{#snippet clock(left: number, of: number)}<i class="sit-clock" style:--from="{Math.min(100, (left / of) * 100)}%" style:--to="{Math.min(100, ((left - 1) / of) * 100)}%"></i>{/snippet}

{#snippet results(c: Fallback)}
  {#each c.results as r, i (i)}
    <small class="odds">{#if r.chance !== undefined}<em>{r.chance}%</em>{/if}{#each r.parts as p, k (k)}<i class={p.good === undefined ? '' : p.good ? 'good' : 'bad'}>{p.text}</i>{/each}</small>
  {/each}
{/snippet}

<section class="situations" class:two={open > 0} aria-label="Situation" bind:this={root}>
  {#each open > 0 ? slots : [null] as id, side (id ?? `tip-${side}`)}
    {@const d = all.find((x) => x.id === id)}
    {#if d}
      <article class="situation fresh {d.tone}" role={d.urgent ? 'alert' : undefined} data-id={d.id}>
        <h2>{d.title}<span class="num">{d.secondsLeft}s</span></h2>
        {#if d.about.length}<p>{#each d.about as part, i (i)}{#if typeof part === 'number'}{' '}{@render who(part)}{:else}{part.startsWith(',') ? '' : ' '}{part}{/if}{/each}</p>{/if}
        <div class="sit-actions">
          {#each d.choices as c (c.key)}
            <button class="act {c.look ?? ''}" disabled={!c.enabled} onclick={() => g.decide(d.id, c.key)}>
              <b>{c.label}{#if c.price?.cash}<em>${fmt(c.price.cash)}</em>{:else if c.price?.inf}<em>{c.price.inf} inf</em>{:else if c.price?.proof}<em>{c.price.proof} proof</em>{/if}</b>
              {@render results(c)}
            </button>
          {/each}
          <button class="act" onclick={() => g.decide(d.id, d.fallback.key)}>
            <b>{d.fallback.label}<span class="default" title="Happens when the time runs out">Default</span></b>
            {@render results(d.fallback)}
          </button>
        </div>
        {@render clock(d.secondsLeft, d.total)}
      </article>
    {:else}
      <article class="situation" class:extra={open === 1} class:idle={open === 0}>
        <h2>{tip.title}</h2>
        <p>{tip.text}</p>
      </article>
    {/if}
  {/each}
</section>
