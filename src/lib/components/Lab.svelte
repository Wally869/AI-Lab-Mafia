<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { AGI_RUN, BUILDINGS, ECON, STRUCTURAL, TECH_COSTS, TECHS, TRAIN_RUNS } from '../game/constants';
  import {
    demand, inferenceCapacity, influenceRate, lockFraction, netCashFlow, opex, priceMult, pricingShareDrift, researchRate, revenue,
    servedFraction, techCost, totalCompute,
  } from '../game/helpers';
  import { leakSize } from '../game/effects';
  import { GOOD, HEAT } from '../game/heat';
  import { canBuyStructural, canResearch } from '../game/sim';
  import type { StructuralKey } from '../game/types';
  import { BUILDING_SUBS, SELF_OPS, TECH_SUBS } from '../opmeta';
  import { fmt, fmtCashRate, fmtFlow } from '../ui.svelte';
  import HeatBar from './HeatBar.svelte';
  import OpButton from './OpButton.svelte';
  import PromptButton from './PromptButton.svelte';
  import Tile from './Tile.svelte';

  /**
   * Your lab, one column per resource. A column holds everything that makes or spends it:
   * the amount, one main control, then tiles. Tiles never move: locked ones say what opens them.
   */
  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const net = $derived(netCashFlow(s));
  const served = $derived(servedFraction(s));
  const spare = $derived(demand(s) > 0 ? inferenceCapacity(s) / demand(s) : 0);
  const lock = $derived(lockFraction(s));
  const drift = $derived(pricingShareDrift(s) * 60);
  const next = $derived(s.gen < 4 ? TRAIN_RUNS[s.gen]! : AGI_RUN);
  const canTrain = $derived(!s.ended && s.research >= next.research && s.cash >= next.cash);
  const [marketing, bribe, confess] = SELF_OPS;

  const deals = $derived<{ key: StructuralKey; name: string; sub: string; cost: string; owned: boolean }[]>([
    { key: 'opsec', name: 'Opsec', sub: 'Sabotage hurts half', cost: `${STRUCTURAL.opsec.influence} inf + $${fmt(STRUCTURAL.opsec.cash)}`, owned: s.opsec },
    { key: 'capture', name: 'Tame agency', sub: 'All your heat gains −40%', cost: `${STRUCTURAL.capture.influence} inf`, owned: s.captured },
    { key: 'cartel', name: 'Chip cartel', sub: s.share < STRUCTURAL.cartel.minShare ? `Needs ${STRUCTURAL.cartel.minShare}% share` : 'Hardware, upkeep −30%', cost: `${STRUCTURAL.cartel.influence} inf`, owned: s.hardwareMult < 1 },
  ]);
</script>

{#snippet building(id: string)}
  {@const i = BUILDINGS.findIndex((b) => b.id === id)}
  {@const def = BUILDINGS[i]}
  {@const own = s.buildings[i]}
  {@const gen = def.id === 'mega' ? 2 : (def.minGen ?? 1)}
  {@const price = own.cost * (def.effect === 'ground' || def.effect === 'orbital' ? s.hardwareMult : 1)}
  {@const open = own.count > 0 || s.gen >= gen}
  <Tile name={def.name} count={own.count > 0 ? `×${own.count}` : ''} cost="${fmt(price)}" sub={open ? BUILDING_SUBS[id] : `Opens at Gen ${gen}`} full={def.blurb} disabled={s.ended || !open || s.cash < price} onclick={() => g.buyBuilding(i)} />
{/snippet}

<div class="lab">
  <section class="panel column t-business" aria-label="Business">
    <header>
      <div><span>Business</span><b class="num">${fmt(s.cash)}</b></div>
      <p><b class:bad={net < 0}>{fmtCashRate(net)}</b><small>${fmtFlow(revenue(s))} in, ${fmtFlow(opex(s))} out</small></p>
      <PromptButton gain={ECON.clickCash * s.gen * s.incomeMult} onanswer={g.answerPrompt} disabled={s.ended} />
    </header>
    <div class="control sliders">
      <label class="slide">
        <span><b>Research</b> {100 - s.alloc}%</span><span>{s.alloc}% <b>Customers</b></span>
        <input type="range" min="0" max="100" bind:value={g.state.alloc} style:--v="{s.alloc}%" aria-label="Compute for customers" />
        <small class:bad={served < 0.65} class:warn={served >= 0.65 && served < 0.95}>
          {spare > 1.05 ? `All served, ${Math.min(999, Math.round((spare - 1) * 100))}% spare` : `${Math.round(served * 100)}% of demand served`}
        </small>
      </label>
      <label class="slide amber">
        <span><b>Cheap</b></span><span><b>Costly</b></span>
        <input type="range" min="0" max="100" bind:value={g.state.pricing} style:--v="{s.pricing}%" aria-label="Pricing" />
        <small class:good={drift > 0} class:bad={drift < 0} class:warn={drift === 0 && s.pricing < 50}>
          Price ×{priceMult(s).toFixed(2)}, {drift !== 0 ? `share ${drift > 0 ? '+' : '−'}${Math.abs(drift).toFixed(1)}%/min` : s.pricing < 50 ? `serve ${ECON.pricingServeFloor * 100}% first` : 'share steady'}
        </small>
      </label>
    </div>
    <div class="tiles">
      {@render building('rack')}
      {@render building('dc')}
      {@render building('mega')}
      {@render building('orbital')}
      <OpButton {g} op={marketing} />
    </div>
  </section>

  <section class="panel column t-research" aria-label="Research">
    <header>
      <div><span>Research</span><b class="num">{fmt(s.research)}</b></div>
      <p><b>+{researchRate(s).toFixed(1)}/s</b><small>{fmt(totalCompute(s))} PFLOPs{lock > 0 ? `, ${Math.round(lock * 100)}% locked` : ''}</small></p>
      <span class="badge">Gen {s.gen}</span>
    </header>
    <div class="control">
      {#if s.agiProgress !== null}
        <div class="run"><b>The final run</b><b class="num">{Math.floor(s.agiProgress)}%</b></div>
        <div class="meter"><i style:width="{s.agiProgress}%"></i></div>
        <small class="warn">Nothing cools and everyone attacks. Hold on.</small>
      {:else if s.training}
        <div class="run"><b>Training Gen {s.gen + 1}</b><b class="num">{Math.ceil(s.training.total - s.training.done)}s</b></div>
        <div class="meter"><i style:width="{(s.training.done / s.training.total) * 100}%"></i></div>
        <small>{s.opsec ? 'Opsec is watching the racks.' : 'Rivals may sabotage it.'}</small>
      {:else}
        <button class="train" class:ready={canTrain} disabled={!canTrain} onclick={g.startTraining} title="Takes {next.seconds}s and locks {Math.round(next.lock * 100)}% of your compute">
          <b>{s.gen < 4 ? `Train Gen ${s.gen + 1}` : 'Begin the AGI run'}</b>
          <span class="need" class:met={s.research >= next.research}><i style:width="{Math.min(100, (s.research / next.research) * 100)}%"></i><small class="num">{fmt(next.research)} research</small></span>
          <span class="need" class:met={s.cash >= next.cash}><i style:width="{Math.min(100, (s.cash / next.cash) * 100)}%"></i><small class="num">${fmt(next.cash)}</small></span>
        </button>
      {/if}
    </div>
    <div class="tiles">
      {@render building('rsr')}
      <Tile name="Publish a paper" cost={fmt(s.scienceCosts[1])} sub="+10 influence, heat −{-GOOD.heat}" disabled={s.ended || s.research < s.scienceCosts[1]} onclick={() => g.buyScience(1)} />
      <Tile name="Tune inference" count="×{s.computeMult.toFixed(1)}" cost={fmt(s.scienceCosts[0])} sub="+10% compute" disabled={s.ended || s.research < s.scienceCosts[0]} onclick={() => g.buyScience(0)} />
      {#each TECHS as t (t.key)}
        {@const price = techCost(s, t.key)}
        <Tile name={t.name} count="{s.tech[t.key]}/{TECH_COSTS.length}" cost={price === null ? 'done' : fmt(price)} sub={TECH_SUBS[t.key]} full="{t.blurb}, per level" done={price === null} disabled={!canResearch(s, t.key)} onclick={() => g.buyTech(t.key)} />
      {/each}
    </div>
  </section>

  <section class="panel column t-influence" aria-label="Influence">
    <header>
      <div><span>Influence</span><b class="num">{fmt(s.influence)}</b></div>
      <p><b>+{influenceRate(s).toFixed(1)}/s</b><small class="on-wide">{s.lobbyists} lobbyist{s.lobbyists === 1 ? '' : 's'}</small></p>
      <div class="heat-chips"><div class="heat-now {s.heat >= HEAT.crawlAt ? 'high' : ''}" title="Dirty work raises heat. It cools slowly. At 100 you are raided"><span>Heat</span><b class="num">{Math.round(s.heat)}</b></div>
      <div class="heat-now secret" title="What you did and nobody knows. One leak turns up to {HEAT.storyMax} of it into heat"><span>Secret</span><b class="num">{Math.round(s.secrets)}</b></div></div>
    </header>
    <div class="control"><HeatBar heat={s.heat} hidden={leakSize(s) * s.heatGainMult} labels /></div>
    <div class="tiles">
      {@render building('lob')}
      <OpButton {g} op={bribe} />
      <OpButton {g} op={confess} />
      {#each deals as d (d.key)}
        <Tile name={d.name} cost={d.owned ? 'yours' : d.cost} sub={s.gen < 2 && !d.owned ? 'Opens at Gen 2' : d.sub} full="{d.sub}. Permanent" done={d.owned} disabled={s.gen < 2 || !canBuyStructural(s, d.key)} onclick={() => g.buyStructural(d.key)} />
      {/each}
    </div>
  </section>
</div>
