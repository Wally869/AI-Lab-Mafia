<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { REVENGE_POINTS, TIERS } from '../game/constants';
  import { settlementPreview, tierIndex, valueParts } from '../game/helpers';
  import PerkPicker from './PerkPicker.svelte';
  import Sheet from './Sheet.svelte';

  let { g, onclose }: { g: GameController; onclose: () => void } = $props();

  const TABS = ['Career', 'Perks', 'This run'] as const;
  let tab = $state<(typeof TABS)[number]>('Career');

  const points = $derived(g.meta.points);
  const rec = $derived(g.meta.record);
  const tier = $derived(tierIndex(points));
  const next = $derived(TIERS[tier + 1]);
  const parts = $derived(valueParts(g.state));
  const sale = $derived(settlementPreview(g.state, 'sale'));

  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  const record = $derived([
    [rec.agi, 'AGI wins'],
    [rec.consolidation, 'Monopolies'],
    [rec.sale, 'Sold'],
    [rec.loss, 'Lost'],
    [rec.bestWin === null ? '–' : mmss(rec.bestWin), 'Best time'],
  ]);
  const ENDINGS = [
    ['agi', 'Reach AGI'],
    ['consolidation', 'Monopoly'],
    ['sale', 'Sell now'],
    ['loss', 'Lose'],
  ] as const;
</script>

<Sheet title={g.meta.labName || 'Your lab'} {onclose} wide>
  <div class="profile">
    <div class="sheet-tabs" role="tablist">
      {#each TABS as t (t)}<button role="tab" aria-selected={tab === t} class:on={tab === t} onclick={() => (tab = t)}>{t}</button>{/each}
    </div>

    {#if tab === 'Career'}
      <div class="rank">
        <b>{TIERS[tier].name}</b><b class="num">{points} points</b>
        {#if next}
          <div class="meter"><i style:width="{((points - TIERS[tier].min) / (next.min - TIERS[tier].min)) * 100}%"></i></div>
          <small>{next.min - points} more to become {next.name}</small>
        {/if}
      </div>
      <dl class="stats">
        {#each record as [n, label] (label)}<div><dd class="num">{n}</dd><dt>{label}</dt></div>{/each}
      </dl>
      <table class="levels">
        <thead><tr><th>Level</th><th>Points</th><th>Start cash</th><th>Perks</th><th>Rival speed</th><th>Your wins</th></tr></thead>
        <tbody>
          {#each TIERS as t, i (t.name)}
            {@const [wins, runs] = rec.byTier[i]}
            <tr class:now={i === tier} class:locked={i > tier}>
              <th scope="row">{t.name}</th><td>{t.min}</td><td>${t.cash.toLocaleString('en-US')}</td><td>{t.perkSlots}</td><td>×{t.league.toFixed(2)}</td><td>{runs ? `${wins} of ${runs}` : '–'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if g.meta.nemesis}
        <p class="nemesis"><b>Your nemesis: {g.meta.nemesis}</b>{g.state.avenged ? `You own them. +${REVENGE_POINTS} points when this run ends.` : `Win, or buy them out, for +${REVENGE_POINTS} points.`}</p>
      {/if}
    {:else if tab === 'Perks'}
      <PerkPicker {g} />
    {:else}
      <h4>Points for each ending</h4>
      <dl class="stats">
        {#each ENDINGS as [kind, label] (kind)}<div><dd class="num">{settlementPreview(g.state, kind)}</dd><dt>{label}</dt></div>{/each}
      </dl>
      <h4>What your lab is worth</h4>
      <dl class="sums">
        {#each parts as p (p.label)}<div><dt>{p.label}</dt><dd class="num">{p.points}</dd></div>{/each}
        {#if g.state.avenged}<div><dt>Revenge</dt><dd class="num">{REVENGE_POINTS}</dd></div>{/if}
      </dl>
      <button class="btn full" disabled={g.state.ended} onclick={() => { g.sellCompany(); onclose(); }}>Sell the company for {sale} points</button>
    {/if}
  </div>
</Sheet>
