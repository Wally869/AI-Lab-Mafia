<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { currentTarget } from '../game/helpers';
  import { mood } from '../game/rivalry';
  import { PLOT_NAMES } from '../opmeta';
  import { ui } from '../ui.svelte';

  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const selected = $derived(currentTarget(s));

  /** What this rival is doing to the player right now. */
  function status(i: number): { text: string; tone: 'red' | 'amber' } | null {
    if (s.plot?.suspects.includes(i)) return s.plot.known ? { text: 'Attacking', tone: 'red' } : { text: 'Suspect', tone: 'amber' };
    if (s.takeover?.bidder === i) return { text: 'Outbid you', tone: 'red' };
    if (s.takeover?.target === i) return { text: `Bid · ${s.takeover.secondsLeft}s`, tone: 'amber' };
    if (s.rivals[i].share >= 50) return { text: 'Near 60%', tone: 'red' };
    if (s.rivals[i].agi >= 80) return { text: 'Near AGI', tone: 'red' };
    return null;
  }

  function select(i: number): void {
    g.setTarget(i);
    ui.tab = 'rivals';
  }
</script>

<section class="rivals" aria-label="Rivals">
  {#each s.rivals as r, i (r.name)}
    {@const st = status(i)}
    {@const m = mood(r)}
    {@const dead = r.share <= 0.05}
    <button
      class="rival {st && !dead ? `alert-${st.tone}` : ''}"
      class:selected={r === selected}
      class:dead
      aria-pressed={r === selected}
      disabled={dead}
      style:--c={r.color}
      onclick={() => select(i)}
    >
      <span class="rival-top"><b>{r.name}</b>{#if r.nemesis && !dead}<em>nemesis</em>{/if}</span>
      {#if dead}
        <span class="rival-mood">out of the game</span>
      {:else}
        <span class="rival-mood {m}">{st ? st.text : m}</span>
        <span class="rival-nums"><span><b class="num">{r.share.toFixed(1)}%</b> share</span><span><b class="num">{Math.floor(r.agi)}%</b> AGI</span></span>
        <span class="rival-agi"><i style:width="{Math.min(100, r.agi)}%"></i></span>
        <span class="rival-clue">{r.trait}, likes {PLOT_NAMES[r.signature].toLowerCase()}</span>
      {/if}
    </button>
  {/each}
</section>
