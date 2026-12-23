<script lang="ts">
  import { HEAT } from '../game/heat';

  /** Heat, and in stripes what is still hidden. Says what happens at each limit. */
  let { heat, hidden = 0, labels = false, name = 'Your heat' }: { heat: number; hidden?: number; labels?: boolean; name?: string } = $props();

  const LIMITS = [
    { at: HEAT.slowAt, text: `speed −${Math.round((1 - HEAT.slow) * 100)}%` },
    { at: HEAT.crawlAt, text: `speed −${Math.round((1 - HEAT.crawl) * 100)}%` },
    { at: HEAT.raidAt, text: 'raid' },
  ];
</script>

<div class="heatbar {heat >= HEAT.crawlAt ? 'high' : heat >= HEAT.slowAt ? 'mid' : ''}" role="meter" aria-label={name} aria-valuenow={Math.round(heat)} aria-valuemin="0" aria-valuemax="100">
  <div class="heat-track"><i style:width="{heat}%"></i><s style:width="{Math.min(100 - heat, hidden)}%"></s>{#each LIMITS.slice(0, 2) as l (l.at)}<u style:left="{l.at}%"></u>{/each}</div>
  {#if labels}
    <div class="heat-limits" title="Speed: income, research and the AGI run">{#each LIMITS as l (l.at)}<small class:hit={heat >= l.at} style:right="{100 - l.at}%"><b>{l.at}</b> {l.text}</small>{/each}</div>
  {/if}
</div>
