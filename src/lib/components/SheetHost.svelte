<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { ui } from '../ui.svelte';
  import Profile from './Profile.svelte';
  import SettingsPanel from './SettingsPanel.svelte';
  import Sheet from './Sheet.svelte';

  let { g }: { g: GameController } = $props();

  let confirmReset = $state(false);
  const close = () => {
    ui.sheet = null;
    confirmReset = false;
  };
</script>

{#if ui.sheet === 'profile'}
  <Profile {g} onclose={close} />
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
