<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { ECON, MONOPOLY_SHARE, STAGES } from '../game/constants';
  import { aliveRivals, influenceRate, netCashFlow, playerAgi, researchRate } from '../game/helpers';
  import { fmt, fmtCashRate } from '../ui.svelte';
  import PromptButton from './PromptButton.svelte';

  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const gain = $derived(ECON.clickCash * s.gen * s.incomeMult);
  const net = $derived(netCashFlow(s));
  const heatClass = $derived(s.heat >= ECON.heatRevenueThreshold ? 'bad' : s.heat >= ECON.heatOpexThreshold ? 'warn' : '');
  const heatNote = $derived(
    s.heat >= ECON.heatRevenueThreshold ? 'revenue −25%, costs +25%' : s.heat >= ECON.heatOpexThreshold ? 'costs +25%' : 'raid at 100',
  );
  const labs = $derived([
    ...aliveRivals(s).map((r) => ({ name: r.name, color: r.color, share: r.share, agi: r.agi, you: false })),
    { name: 'You', color: 'var(--green)', share: s.share, agi: playerAgi(s), you: true },
  ]);
  const leader = $derived(labs.reduce((a, b) => (b.agi > a.agi ? b : a)));
</script>

<section class="hud" aria-label="Status">
  <div class="stats">
    <div class="stat cash"><div><span>Cash</span><b class="num">${fmt(s.cash)}</b><small class:bad={net < 0}>{fmtCashRate(net)}</small></div><PromptButton {gain} onanswer={g.answerPrompt} disabled={s.ended} /></div>
    <div class="stat"><span>Research</span><b class="num">{fmt(s.research)}</b><small>+{researchRate(s).toFixed(1)}/s</small></div>
    <div class="stat"><span>Influence</span><b class="num">{fmt(s.influence)}</b><small>+{influenceRate(s).toFixed(1)}/s</small></div>
    <div class="stat"><span>Heat</span><b class="num {heatClass}">{Math.round(s.heat)}</b><small class={heatClass || 'quiet'}>{heatNote}</small></div>
  </div>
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
    <div class="race-label"><span>Market</span><small>You have {s.share.toFixed(1)}% · {MONOPOLY_SHARE}% wins</small></div>
    <div class="market">
      {#each [...labs].reverse() as l (l.name)}<i style:width="{l.share}%" style:background={l.color} title="{l.name}: {l.share.toFixed(1)}%"></i>{/each}
    </div>
  </div>
</section>
