<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { OP_COOLDOWNS } from '../game/constants';
  import type { Rival } from '../game/types';
  import { opBlocker, opCostLabel, opHeatLabel, type OpMeta } from '../opmeta';
  import { canRunOp } from '../game/sim';

  let { g, op, target }: { g: GameController; op: OpMeta; target?: Rival } = $props();

  const s = $derived(g.state);
  const cd = $derived(s.cooldowns[op.key]);
  const blocker = $derived(target ? opBlocker(s, op.key, target) : null);
  const ready = $derived(canRunOp(s, op.key) && blocker === null);

  function run(): void {
    if (target) g.setTarget(s.rivals.indexOf(target));
    g.runOp(op.key);
  }
</script>

<button class="op" disabled={!ready} onclick={run}>
  <b>{op.name}</b>
  <span>{blocker ?? op.sub(s, target)}</span>
  <small>
    {#if cd > 0}ready in {cd}s{:else}<i class="cost">{opCostLabel(s, op.key, target).text}</i>{#if op.heat}<i class="heat">{opHeatLabel(s, op.heat)}</i>{/if}{/if}
  </small>
  {#if cd > 0}<i class="op-cd" style:width="{(cd / OP_COOLDOWNS[op.key]) * 100}%"></i>{/if}
</button>
