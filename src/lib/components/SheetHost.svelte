<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { REVENGE_POINTS, TIERS } from '../game/constants';
  import { settlementPreview, tierIndex } from '../game/helpers';
  import { ui } from '../ui.svelte';
  import PerkPicker from './PerkPicker.svelte';
  import RivalFiles from './RivalFiles.svelte';
  import SettingsPanel from './SettingsPanel.svelte';
  import Sheet from './Sheet.svelte';

  let { g }: { g: GameController } = $props();

  const nextTier = $derived(TIERS[tierIndex(g.meta.points) + 1]);
  const rec = $derived(g.meta.record);
  const close = () => (ui.sheet = null);
</script>

{#if ui.sheet === 'profile'}
  <Sheet title={g.meta.labName || 'Your lab'} onclose={close}>
    <p class="lead">
      {TIERS[tierIndex(g.meta.points)].name}, {g.meta.points} points.
      {#if nextTier}{nextTier.name} at {nextTier.min}.{/if}
      Higher tiers give perk slots, but rivals move faster.
    </p>
    {#if g.meta.nemesis}<p class="lead bad">Your nemesis is {g.meta.nemesis}. Win by AGI or monopoly for +{REVENGE_POINTS} points.</p>{/if}
    <div class="record">
      <div><b class="num">{rec.agi}</b>AGI</div>
      <div><b class="num">{rec.consolidation}</b>monopoly</div>
      <div><b class="num">{rec.sale}</b>sold</div>
      <div><b class="num">{rec.loss}</b>lost</div>
      <div><b class="num">{rec.bestWin === null ? '–' : `${Math.floor(rec.bestWin / 60)}:${String(rec.bestWin % 60).padStart(2, '0')}`}</b>best win</div>
    </div>
    <PerkPicker {g} />
    <button class="btn full" disabled={g.state.ended} onclick={() => { g.sellCompany(); close(); }}>
      Sell now for {settlementPreview(g.state, 'sale')} points
    </button>
    <p class="note">A loss pays a quarter of that. A win adds 50 to 100 on top.</p>
  </Sheet>
{:else if ui.sheet === 'settings'}
  <Sheet title="Settings" onclose={close}>
    <SettingsPanel />
    <div class="setting">
      <span>Give up this run<small>No points, no nemesis</small></span>
      <button class="btn" onclick={() => { g.restart(); close(); }}>Restart</button>
    </div>
  </Sheet>
{:else if ui.sheet === 'rival' || ui.sheet === 'suspects'}
  <RivalFiles {g} />
{:else if ui.sheet === 'log'}
  <Sheet title="Wire taps" onclose={close}>
    <div class="log">{#each g.state.log as entry (entry.id)}<p>{entry.text}</p>{/each}</div>
  </Sheet>
{/if}
