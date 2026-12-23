<script lang="ts">
  import { REVENGE_POINTS } from '../game/constants';
  import type { GameController } from '../controller.svelte';
  import { currentTarget } from '../game/helpers';
  import { mood } from '../game/rivalry';
  import type { Rival } from '../game/types';
  import { PLOT_NAMES } from '../opmeta';
  import { ui } from '../ui.svelte';
  import RivalIcon from './RivalIcon.svelte';

  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const selected = $derived(currentTarget(s));

  /** What this rival is doing, most urgent first. */
  function status(r: Rival, i: number): { text: string; tone: '' | 'red' | 'amber' } {
    if (s.plot?.suspects.includes(i)) return s.plot.known ? { text: `${PLOT_NAMES[s.plot.kind]} against you`, tone: 'red' } : { text: 'Suspect', tone: 'amber' };
    if (s.takeover?.bidder === i) return { text: 'Outbid you', tone: 'red' };
    if (s.takeover?.target === i) return { text: `Your bid closes in ${s.takeover.secondsLeft}s`, tone: 'amber' };
    if (r.share >= 48) return { text: 'Close to a monopoly', tone: 'red' };
    if (r.agi >= 85) return { text: 'Close to AGI', tone: 'red' };
    if (r.truce > 0) return { text: `Owes you, ${r.truce}s`, tone: '' };
    return { text: r.doing || 'Quiet', tone: '' };
  }
  const caught = (r: Rival) => [...new Set(r.caught)].map((k) => `${PLOT_NAMES[k]} ×${r.caught.filter((c) => c === k).length}`).join(', ');

  function select(i: number): void {
    g.setTarget(i);
    ui.tab = 'rivals';
  }
</script>

<section class="rivals" aria-label="Rivals">
  {#each s.rivals as r, i (r.name)}
    {@const st = status(r, i)}
    {@const m = mood(r)}
    {@const dead = r.share <= 0.05}
    <button class="rival {st.tone && !dead ? `alert-${st.tone}` : ''}" class:selected={r === selected} class:dead aria-pressed={r === selected} disabled={dead} style:--c={r.color} onclick={() => select(i)}>
      <span class="rival-top"><RivalIcon name={r.name} /><b>{r.name}</b><em class={m}>{m}</em></span>
      {#if dead}
        <span class="rival-doing">Out of the game</span>
      {:else}
        <span class="rival-doing">{st.text}</span>
        <span class="bars">
          <span class="bar"><small>Share</small><i><u style:width="{(r.share / 60) * 100}%"></u></i><b class="num">{r.share.toFixed(1)}%</b></span>
          <span class="bar"><small>AGI</small><i><u style:width="{r.agi}%"></u></i><b class="num">{Math.floor(r.agi)}%</b></span>
          <span class="bar heat"><small>Heat</small><i><u style:width="{r.heat}%"></u></i><b class="num">{Math.round(r.heat)}</b></span>
        </span>
        <span class="rival-clue">
          {#if r.nemesis}<strong title="Win, or buy them out, for +{REVENGE_POINTS} founder points">Your nemesis.</strong>{/if}
          Favorite: {PLOT_NAMES[r.signature].toLowerCase()}.{#if r.caught.length}{' '}Caught: {caught(r)}.{/if}
        </span>
      {/if}
    </button>
  {/each}
</section>
