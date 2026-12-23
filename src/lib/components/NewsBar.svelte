<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { GameController } from '../controller.svelte';
  import { STAGES } from '../game/constants';
  import type { LogTone } from '../game/types';
  import { HEADLINES } from '../headlines';
  import { ui } from '../ui.svelte';

  /**
   * The news tape. Game news enters at the right edge, ahead of any filler that waits there.
   * With low effects or reduced motion it is a still line with the latest news.
   */
  let { g }: { g: GameController } = $props();

  interface Item { key: number; text: string; tone?: LogTone; news: boolean }
  const SPEED = 75;
  /** Pixels per second while fresh news is still off screen. */
  const RUSH = 220;

  const s = $derived(g.state);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const still = $derived(reduced || ui.settings.juice === 'low');

  let tape = $state<Item[]>([]);
  let x = $state(0);
  let hover = $state(false);
  let view = $state<HTMLElement>();
  let strip = $state<HTMLElement>();
  let key = 0;
  let seen = 0;
  let recent: string[] = [];

  function filler(): Item {
    const fresh = HEADLINES[s.stage].filter((h) => !recent.includes(h));
    const text = fresh[Math.floor(Math.random() * fresh.length)];
    recent = [text, ...recent].slice(0, 5);
    return { key: ++key, text, news: false };
  }

  /** Index of the first item that is still completely off screen. */
  function firstHidden(): number {
    const edge = view?.clientWidth ?? 0;
    const i = [...(strip?.children ?? [])].findIndex((el) => x + (el as HTMLElement).offsetLeft >= edge);
    return i < 0 ? tape.length : i;
  }

  // Put new log lines on the tape, oldest first.
  $effect(() => {
    const top = s.log[0]?.id ?? 0;
    untrack(() => {
      if (top < seen) {
        // A new run started.
        seen = 0;
        tape = [];
        x = 0;
      }
      if (top === seen) return;
      const fresh = s.log.filter((l) => l.id > seen).slice(0, 4).reverse();
      seen = top;
      const at = firstHidden();
      const waiting = tape.slice(at).filter((i) => i.news);
      const queue = [...waiting, ...fresh.map((l) => ({ key: ++key, text: l.text, tone: l.tone, news: true }))];
      // Old news is no news: a long queue drops its oldest lines. The log still has them.
      tape = [...tape.slice(0, at), ...queue.slice(-4)];
    });
  });

  onMount(() => {
    let last = performance.now();
    let frame = requestAnimationFrame(function move(now) {
      frame = requestAnimationFrame(move);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (still || !view || !strip) return;
      const edge = view.clientWidth;
      if (x + strip.scrollWidth < edge + 60) tape.push(filler());
      if (hover) return;
      x -= (tape.slice(firstHidden()).some((i) => i.news) ? RUSH : SPEED) * dt;
      const first = strip.firstElementChild as HTMLElement | null;
      if (first && x + first.offsetWidth < 0) {
        x += first.offsetWidth;
        tape.shift();
      }
    });
    return () => cancelAnimationFrame(frame);
  });
</script>

<button class="newsbar stage-{s.stage}" onclick={() => (ui.sheet = 'log')} onpointerenter={(e) => (hover = e.pointerType === 'mouse')} onpointerleave={() => (hover = false)} aria-label="Open the news">
  <b class="stage">{STAGES[s.stage].name}</b>
  {#if still}
    <span class="headline {s.log[0]?.tone ?? ''}">{s.log[0]?.text}</span>
  {:else}
    <span class="tape" bind:this={view}>
      <span class="strip" bind:this={strip} style:transform="translateX({x}px)">
        {#each tape as i (i.key)}<span class="item {i.news ? (i.tone ?? '') : 'filler'}">{i.text}</span>{/each}
      </span>
    </span>
  {/if}
</button>
