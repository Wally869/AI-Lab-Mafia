<script lang="ts">
  import { ui } from '../ui.svelte';

  const HUES: [string, number][] = [
    ['Green', 152],
    ['Cyan', 200],
    ['Amber', 80],
    ['Magenta', 330],
  ];
  const JUICE = [['low', 'Low'], ['med', 'Normal']] as const;
  const NUMFMT = [['short', '9.1M'], ['full', '9,110,610']] as const;
</script>

<div class="setting">
  <span>Accent color</span>
  <div class="swatches">
    {#each HUES as [label, h] (h)}
      <button class:on={ui.settings.accH === h} style="background:oklch(0.82 0.15 {h})" aria-label={label} onclick={() => ui.set('accH', h)}></button>
    {/each}
  </div>
</div>
<div class="setting">
  <span>Motion</span>
  <div class="seg">{#each JUICE as [v, l] (v)}<button class:on={ui.settings.juice === v} onclick={() => ui.set('juice', v)}>{l}</button>{/each}</div>
</div>
<div class="setting">
  <span>Numbers</span>
  <div class="seg">{#each NUMFMT as [v, l] (v)}<button class:on={ui.settings.numfmt === v} onclick={() => ui.set('numfmt', v)}>{l}</button>{/each}</div>
</div>
