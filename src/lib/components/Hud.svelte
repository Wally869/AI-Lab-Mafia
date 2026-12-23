<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { ECON } from '../game/constants';
  import { influenceRate, netCashFlow, researchRate } from '../game/helpers';
  import { fmt, fmtCashRate } from '../ui.svelte';
  import { leakSize } from '../game/effects';
  import HeatBar from './HeatBar.svelte';
  import PromptButton from './PromptButton.svelte';

  /** Phones only: they show one column at a time, so the resources need a row of their own. */
  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const net = $derived(netCashFlow(s));
</script>

<section class="hud on-narrow" aria-label="Resources">
  <div class="stat"><span>Cash</span><b class="num">${fmt(s.cash)}</b><small class:bad={net < 0}>{fmtCashRate(net)}</small></div>
  <div class="stat"><span>Research</span><b class="num">{fmt(s.research)}</b><small>+{researchRate(s).toFixed(1)}/s</small></div>
  <div class="stat"><span>Influence</span><b class="num">{fmt(s.influence)}</b><small>+{influenceRate(s).toFixed(1)}/s</small></div>
  <PromptButton gain={ECON.clickCash * s.gen * s.incomeMult} onanswer={g.answerPrompt} disabled={s.ended} />
</section>
<div class="heat-row on-narrow"><span>Heat</span><HeatBar heat={s.heat} hidden={leakSize(s) * s.heatGainMult} /><b class="num">{Math.round(s.heat)}</b></div>
