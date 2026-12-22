<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { PLOTS } from '../game/constants';
  import { currentTarget } from '../game/helpers';
  import { canStrike, mood } from '../game/rivalry';
  import type { Rival } from '../game/types';
  import { PLOT_NAMES } from '../opmeta';
  import { ui } from '../ui.svelte';
  import Sheet from './Sheet.svelte';

  /** Everything known about a rival. With two suspects, both files side by side. */
  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const plot = $derived(s.plot);
  const close = () => (ui.sheet = null);
  const files = $derived.by(() => {
    const target = currentTarget(s);
    if (plot && (ui.sheet === 'suspects' || !target)) return plot.suspects.map((i) => s.rivals[i]);
    return target ? [target] : [];
  });

  const MOOD = {
    calm: 'Has nothing against you. Yet.',
    wary: 'Remembers something you did.',
    hostile: 'Wants to hurt you.',
    furious: 'Talks about you in board meetings.',
  } as const;
  const tough = (r: Rival) =>
    r.defense > 1 ? 'Well protected. Your moves do less.' : r.defense < 1 ? 'An easy target. Your moves do more.' : 'Average.';

  function caught(r: Rival): string {
    if (r.caught.length === 0) return 'Never, so far';
    const kinds = [...new Set(r.caught)];
    return kinds.map((k) => `${PLOT_NAMES[k]} ×${r.caught.filter((c) => c === k).length}`).join(', ');
  }

  function hit(r: Rival): void {
    g.strikeFirst(s.rivals.indexOf(r));
    close();
  }
</script>

<Sheet title={files.length > 1 ? 'Who is it?' : (files[0]?.name ?? 'Nobody left')} wide={files.length > 1} onclose={close}>
  {#if files.length > 1 && plot}
    <p class="lead">{PLOT_NAMES[plot.kind]}. One of these two is behind it. The game is paused while you read.</p>
  {/if}
  <div class="files" class:pair={files.length > 1}>
    {#each files as r (r.name)}
      <article class="file" style:--c={r.color}>
        {#if files.length > 1}<h4>{r.name}</h4>{/if}
        <p class="bio">{r.bio}</p>
        <dl>
          <div><dt>Mood</dt><dd><b class={mood(r)}>{mood(r)}</b>{MOOD[mood(r)]}{#if r.nemesis}{' '}Beat you last time.{/if}</dd></div>
          <div><dt>Favorite attack</dt><dd class:match={files.length > 1 && plot?.kind === r.signature}><b>{PLOT_NAMES[r.signature]}</b></dd></div>
          <div><dt>Caught this run</dt><dd>{caught(r)}</dd></div>
          {#if files.length === 1}
            <div><dt>Defense</dt><dd>{tough(r)}</dd></div>
            <div><dt>Size</dt><dd>{r.share.toFixed(1)}% of the market, {Math.floor(r.agi)}% to AGI</dd></div>
          {/if}
        </dl>
        {#if plot && plot.suspects.includes(s.rivals.indexOf(r))}
          <button class="btn danger" disabled={!canStrike(s)} onclick={() => hit(r)}>Hit {r.name}, {PLOTS.strikeCost} inf</button>
        {/if}
      </article>
    {/each}
  </div>
</Sheet>
