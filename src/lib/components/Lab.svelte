<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { AGI_RUN, BUILDINGS, ECON, STRUCTURAL, TECH_COSTS, TECHS, TRAIN_RUNS } from '../game/constants';
  import { demand, inferenceCapacity, lockFraction, opex, priceMult, pricingShareDrift, revenue, servedFraction, techCost, totalCompute } from '../game/helpers';
  import { canBuyStructural, canResearch } from '../game/sim';
  import type { StructuralKey } from '../game/types';
  import { SELF_OPS } from '../opmeta';
  import { fmt, fmtFlow } from '../ui.svelte';
  import OpButton from './OpButton.svelte';

  let { g }: { g: GameController } = $props();

  const s = $derived(g.state);
  const served = $derived(servedFraction(s));
  const spare = $derived(demand(s) > 0 ? inferenceCapacity(s) / demand(s) : 0);
  const lock = $derived(lockFraction(s));
  const drift = $derived(pricingShareDrift(s) * 60);
  const next = $derived(s.gen < 4 ? TRAIN_RUNS[s.gen]! : AGI_RUN);
  const canTrain = $derived(!s.ended && s.research >= next.research && s.cash >= next.cash);

  // Only show what the current model can use, so the list grows with the lab.
  const shop = $derived(
    BUILDINGS.map((def, i) => {
      const hardware = def.effect === 'ground' || def.effect === 'orbital';
      return { def, i, price: s.buildings[i].cost * (hardware ? s.hardwareMult : 1), owned: s.buildings[i].count };
    }).filter(({ def, owned }) => owned > 0 || (s.gen >= (def.minGen ?? 1) && (def.id !== 'mega' || s.gen >= 2))),
  );

  const structures = $derived(
    (
      [
        { key: 'opsec', name: 'Opsec team', sub: '75% of sabotage fails', cost: `${STRUCTURAL.opsec.influence} inf + $${fmt(STRUCTURAL.opsec.cash)}`, owned: s.opsec },
        { key: 'capture', name: 'Regulatory capture', sub: 'Heat gain −40%', cost: `${STRUCTURAL.capture.influence} inf`, owned: s.captured },
        {
          key: 'cartel',
          name: 'Chip cartel',
          sub: s.share < STRUCTURAL.cartel.minShare ? `Needs ${STRUCTURAL.cartel.minShare}% share` : 'Hardware and running costs −30%',
          cost: `${STRUCTURAL.cartel.influence} inf`,
          owned: s.hardwareMult < 1,
        },
      ] satisfies { key: StructuralKey; name: string; sub: string; cost: string; owned: boolean }[]
    ).filter((x) => !x.owned),
  );
</script>

<section class="panel" aria-label="Compute">
  <h3>Compute <span class="num">{fmt(totalCompute(s))} PFLOPs</span></h3>
  <label class="slide">
    <span><b>Research</b> {100 - s.alloc}%</span><span>{s.alloc}% <b>Customers</b></span>
    <input type="range" min="0" max="100" bind:value={g.state.alloc} style:--v="{s.alloc}%" aria-label="Compute for customers" />
  </label>
  <p class="note" class:bad={served < 0.65} class:warn={served >= 0.65 && served < 0.95}>
    {#if lock > 0}{Math.round(lock * 100)}% locked by training. {/if}
    {#if spare > 1.05}Serving everyone, with {Math.round((spare - 1) * 100)}% to spare.{:else}Serving {Math.round(served * 100)}% of demand.{/if}
  </p>
  <label class="slide amber">
    <span><b>Cheap</b></span><span><b>Costly</b></span>
    <input type="range" min="0" max="100" bind:value={g.state.pricing} style:--v="{s.pricing}%" aria-label="Pricing" />
  </label>
  <p class="note">
    Price ×{priceMult(s).toFixed(2)}.
    {#if drift > 0}<span class="good">+{drift.toFixed(1)}% share per minute.</span>
    {:else if drift < 0}<span class="bad">−{(-drift).toFixed(1)}% share per minute.</span>
    {:else if s.pricing < 50}<span class="warn">Serve {ECON.pricingServeFloor * 100}% of demand to grow.</span>
    {:else}Share is steady.{/if}
  </p>
  <p class="flows"><span>Revenue <b class="good num">${fmtFlow(revenue(s))}</b>/s</span><span>Costs <b class="num">${fmtFlow(opex(s))}</b>/s</span></p>
  <h3 class="spaced">Politics</h3>
  <div class="ops two">{#each SELF_OPS as op (op.key)}<OpButton {g} {op} />{/each}</div>
  {#if s.gen >= 2}
    <div class="shop">
      {#each structures as st (st.key)}
        <button class="buy" disabled={!canBuyStructural(s, st.key)} onclick={() => g.buyStructural(st.key)}>
          <span class="buy-main"><b>{st.name}</b><small>{st.sub}</small></span>
          <span class="buy-side"><b class="num">{st.cost}</b><small>permanent</small></span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="note">Permanent deals open at Gen 2.</p>
  {/if}
</section>

<section class="panel" aria-label="Build">
  <h3>Build</h3>
  <div class="shop">
    {#each shop as t (t.def.id)}
      <button class="buy" disabled={s.ended || s.cash < t.price} onclick={() => g.buyBuilding(t.i)}>
        <span class="buy-main"><b>{t.def.name}</b><small>{t.def.blurb}</small></span>
        <span class="buy-side"><b class="num">${fmt(t.price)}</b><small>{t.owned} owned</small></span>
      </button>
    {/each}
  </div>
</section>

<section class="panel" aria-label="Model">
  {#if s.agiProgress !== null}
    <h3>The final run <span class="num">{Math.floor(s.agiProgress)}%</span></h3>
    <div class="meter"><i style:width="{s.agiProgress}%"></i></div>
    <p class="note warn">Heat climbs and everyone attacks. Hold on.</p>
  {:else if s.training}
    <h3>Training Gen {s.gen + 1} <span class="num">{Math.ceil(s.training.total - s.training.done)}s</span></h3>
    <div class="meter"><i style:width="{(s.training.done / s.training.total) * 100}%"></i></div>
    <p class="note">{s.opsec ? 'Opsec is watching the racks.' : 'Rivals may sabotage it.'}</p>
  {:else}
    <h3>{s.gen < 4 ? `Model: Gen ${s.gen}` : 'Gen 4: AGI is next'}</h3>
    <div class="need"><span>Research</span><div class="meter"><i style:width="{Math.min(100, (s.research / next.research) * 100)}%"></i></div><small class="num">{fmt(next.research)}</small></div>
    <div class="need"><span>Cash</span><div class="meter"><i style:width="{Math.min(100, (s.cash / next.cash) * 100)}%"></i></div><small class="num">${fmt(next.cash)}</small></div>
    <button class="btn {canTrain ? 'full' : ''}" disabled={!canTrain} onclick={g.startTraining}>{s.gen < 4 ? `Train Gen ${s.gen + 1}` : 'Begin the AGI run'}</button>
    <p class="note">{next.seconds}s, locks {Math.round(next.lock * 100)}% of your compute.</p>
  {/if}
  <h3 class="spaced">Research <span class="num">{fmt(s.research)}</span></h3>
  <div class="shop">
    {#each TECHS as t (t.key)}
      {@const price = techCost(s, t.key)}
      <button class="buy" disabled={!canResearch(s, t.key)} onclick={() => g.buyTech(t.key)}>
        <span class="buy-main"><b>{t.name}</b><small>{t.blurb}</small></span>
        <span class="buy-side"><b class="num">{price === null ? 'done' : fmt(price)}</b><small>level {s.tech[t.key]} of {TECH_COSTS.length}</small></span>
      </button>
    {/each}
    <button class="buy" disabled={s.ended || s.research < s.scienceCosts[0]} onclick={() => g.buyScience(0)}>
      <span class="buy-main"><b>Optimize inference</b><small>+10% compute</small></span>
      <span class="buy-side"><b class="num">{fmt(s.scienceCosts[0])}</b><small>now ×{s.computeMult.toFixed(1)}</small></span>
    </button>
    <button class="buy" disabled={s.ended || s.research < s.scienceCosts[1]} onclick={() => g.buyScience(1)}>
      <span class="buy-main"><b>Publish a paper</b><small>+10 influence, heat −5</small></span>
      <span class="buy-side"><b class="num">{fmt(s.scienceCosts[1])}</b></span>
    </button>
  </div>
</section>
