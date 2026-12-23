<script lang="ts">
  import { ECON } from '../game/constants';

  /** Your heat, with what happens at each limit. */
  let { heat, labels = false }: { heat: number; labels?: boolean } = $props();

  const LIMITS = [
    { at: ECON.heatOpexThreshold, text: 'costs +25%' },
    { at: ECON.heatRevenueThreshold, text: 'revenue −25%' },
    { at: 100, text: 'raid' },
  ];
</script>

<div class="heatbar {heat >= ECON.heatRevenueThreshold ? 'high' : heat >= ECON.heatOpexThreshold ? 'mid' : ''}" role="meter" aria-label="Your heat" aria-valuenow={Math.round(heat)} aria-valuemin="0" aria-valuemax="100">
  <div class="heat-track"><i style:width="{heat}%"></i>{#each LIMITS.slice(0, 2) as l (l.at)}<u style:left="{l.at}%"></u>{/each}</div>
  {#if labels}
    <div class="heat-limits">{#each LIMITS as l (l.at)}<small class:hit={heat >= l.at} style:right="{100 - l.at}%"><b>{l.at}</b> {l.text}</small>{/each}</div>
  {/if}
</div>
