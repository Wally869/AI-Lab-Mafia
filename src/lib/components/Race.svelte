<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { MONOPOLY_SHARE, STAGES } from '../game/constants';
  import { aliveRivals, playerAgi } from '../game/helpers';

  /** The two ways this ends: somebody reaches AGI, or somebody owns the market. */
  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const labs = $derived([
    ...aliveRivals(s).map((r) => ({ name: r.name, color: r.color, share: r.share, agi: r.agi, you: false })),
    { name: 'You', color: 'var(--green)', share: s.share, agi: playerAgi(s), you: true },
  ]);
  const leader = $derived(labs.reduce((a, b) => (b.agi > a.agi ? b : a)));
</script>

<div class="races">
  <div class="race" aria-label="AGI race">
    <div class="race-label"><span>AGI <b class="world-{s.stage}" title="The world gets worse as the leading lab nears AGI. Events come faster.">World: {STAGES[s.stage].name}</b></span><small>{leader.you ? 'You lead' : `${leader.name} leads`}, {Math.floor(leader.agi)}%</small></div>
    <div class="race-track">
      {#each STAGES.slice(1) as st (st.name)}<u style:left="{st.agi}%" title="{st.name} starts at {st.agi}%"></u>{/each}
      {#each labs as l (l.name)}
        <i class:you={l.you} style:left="{Math.min(100, l.agi)}%" style:background={l.color} title="{l.name}: {Math.floor(l.agi)}%"></i>
      {/each}
    </div>
  </div>
  <div class="race" aria-label="Market">
    <div class="race-label"><span>Market</span><small>You have {s.share.toFixed(1)}%, {MONOPOLY_SHARE}% wins</small></div>
    <div class="market">
      {#each [...labs].reverse() as l (l.name)}<i style:width="{l.share}%" style:background={l.color} title="{l.name}: {l.share.toFixed(1)}%"></i>{/each}
    </div>
  </div>
</div>
