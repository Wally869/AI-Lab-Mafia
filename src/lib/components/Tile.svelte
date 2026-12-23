<script lang="ts">
  import type { Snippet } from 'svelte';

  /** One thing to buy or do. Two lines, same shape everywhere: name and price, effect and side note. */
  let {
    name, count = '', cost, sub, side = '', tone = '', full = '', left = 0, done = false, disabled = false, onclick, icon,
  }: {
    name: string;
    count?: string;
    cost: string;
    sub: string;
    side?: string;
    tone?: 'heat' | '';
    /** Longer explanation, shown on hover. */
    full?: string;
    /** Cooldown left, 0 to 1. */
    left?: number;
    done?: boolean;
    disabled?: boolean;
    onclick: () => void;
    icon?: Snippet;
  } = $props();
</script>

<button class="tile" class:done disabled={disabled || done} title={full || sub} {onclick}>
  <span class="tile-line">{@render icon?.()}<b>{name}{#if count}{' '}<i>{count}</i>{/if}</b><em class="num">{cost}</em></span>
  <span class="tile-line"><small>{sub}</small>{#if side}<small class={tone}>{side}</small>{/if}</span>
  {#if left > 0}<i class="tile-cd" style:width="{left * 100}%"></i>{/if}
</button>
