<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { REVENGE_POINTS, TIERS } from '../game/constants';
  import { settlementPreview, tierIndex, valueParts } from '../game/helpers';
  import { ui } from '../ui.svelte';
  import PerkPicker from './PerkPicker.svelte';
  import SettingsPanel from './SettingsPanel.svelte';
  import Sheet from './Sheet.svelte';

  let { g }: { g: GameController } = $props();

  const nextTier = $derived(TIERS[tierIndex(g.meta.points) + 1]);
  const rec = $derived(g.meta.record);
  let confirmReset = $state(false);
  const close = () => {
    ui.sheet = null;
    confirmReset = false;
  };
  const tier = $derived(tierIndex(g.meta.points));
  const sale = $derived(settlementPreview(g.state, 'sale'));
</script>

{#if ui.sheet === 'profile'}
  <Sheet title={g.meta.labName || 'Your lab'} onclose={close}>
    <h4>Your career <span>{g.meta.points} points</span></h4>
    <ol class="ladder">
      {#each TIERS as t, i (t.name)}
        <li class:now={i === tier} class:past={i < tier}>
          <b>{t.name}</b><span class="num">{t.min}</span>
          <small>{t.perkSlots === 0 ? 'No perks' : `${t.perkSlots} perk${t.perkSlots > 1 ? 's' : ''}`}, ${t.cash.toLocaleString('en-US')} to start, rivals at {Math.round(t.league * 100)}% speed</small>
        </li>
      {/each}
    </ol>
    {#if nextTier}
      <div class="meter"><i style:width="{((g.meta.points - TIERS[tier].min) / (nextTier.min - TIERS[tier].min)) * 100}%"></i></div>
      <p class="note">{nextTier.min - g.meta.points} points to {nextTier.name}.</p>
    {/if}
    {#if g.meta.nemesis}<p class="lead bad">Your nemesis is {g.meta.nemesis}. Win by AGI or monopoly for +{REVENGE_POINTS} points.</p>{/if}
    <div class="record">
      <div><b class="num">{rec.agi}</b>AGI</div>
      <div><b class="num">{rec.consolidation}</b>monopoly</div>
      <div><b class="num">{rec.sale}</b>sold</div>
      <div><b class="num">{rec.loss}</b>lost</div>
      <div><b class="num">{rec.bestWin === null ? '–' : `${Math.floor(rec.bestWin / 60)}:${String(rec.bestWin % 60).padStart(2, '0')}`}</b>best win</div>
    </div>
    <PerkPicker {g} />
    <h4>This run is worth <span>{sale} points if you sell now</span></h4>
    <dl class="sums">
      {#each valueParts(g.state) as p (p.label)}<div><dt>{p.label}</dt><dd class="num">{p.points.toFixed(0)}</dd></div>{/each}
    </dl>
    <p class="note">Win by monopoly: {settlementPreview(g.state, 'consolidation')}. Win by AGI: {settlementPreview(g.state, 'agi')}. Lose: {settlementPreview(g.state, 'loss')}.</p>
    <button class="btn full" disabled={g.state.ended} onclick={() => { g.sellCompany(); close(); }}>Sell now for {sale} points</button>
  </Sheet>
{:else if ui.sheet === 'settings'}
  <Sheet title="Settings" onclose={close}>
    <SettingsPanel />
    <div class="setting">
      <span>Give up this run<small>No points, no nemesis</small></span>
      <button class="btn" onclick={() => { g.restart(); close(); }}>Restart</button>
    </div>
    <div class="setting">
      <span>Reset founder<small>{confirmReset ? `This erases ${g.meta.points} points, perks, record and nemesis` : 'Back to zero points. Scaling Laws is not touched'}</small></span>
      <button class="btn {confirmReset ? 'danger' : ''}" onclick={() => { if (confirmReset) { g.resetProfile(); close(); } confirmReset = !confirmReset; }}>{confirmReset ? 'Yes, erase' : 'Reset'}</button>
    </div>
  </Sheet>
{:else if ui.sheet === 'log'}
  <Sheet title="News" onclose={close}>
    <div class="log">{#each g.state.log as entry (entry.id)}<p class={entry.tone ?? ''}>{entry.text}</p>{/each}</div>
  </Sheet>
{/if}
