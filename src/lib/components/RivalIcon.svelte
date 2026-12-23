<script lang="ts">
  /** One mark per lab, drawn in its color. */
  let { name, size = 22 }: { name: string; size?: number } = $props();
</script>

<svg class="rival-icon" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if name === 'OpenMind'}
    <path d="M19 7.5A8.5 8.5 0 1 0 20.5 12" /><circle cx="12" cy="12" r="2.6" fill="currentColor" />
  {:else if name === 'DeepFathom'}
    <path d="M3 6c3-2 6 2 9 0s6-2 9 0M5 12c2.300-1.600 4.700 1.600 7 0s4.700-1.600 7 0M8 18c1.300-1 2.700 1 4 0s2.700-1 4 0" />
  {:else if name === 'Misanthropic'}
    <ellipse cx="12" cy="4.500" rx="6" ry="2" /><path d="M5 21l7-12 7 12M8.500 16h7" />
  {:else}
    <path d="M2 19l6.500-11 4 6.500L15 11l7 8zM14 5h6M17 2.500l3 2.500-3 2.500" />
  {/if}
</svg>
