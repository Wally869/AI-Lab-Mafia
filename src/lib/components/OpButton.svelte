<script lang="ts">
  import type { GameController } from '../controller.svelte';
  import { OP_COOLDOWNS } from '../game/constants';
  import { canRunOp } from '../game/sim';
  import type { Rival } from '../game/types';
  import { opBlocker, opCostLabel, opHeatLabel, type OpMeta } from '../opmeta';
  import Tile from './Tile.svelte';

  let { g, op, target }: { g: GameController; op: OpMeta; target?: Rival } = $props();

  const s = $derived(g.state);
  const cd = $derived(s.cooldowns[op.key]);
  const blocker = $derived(target ? opBlocker(s, op.key, target) : null);

  function run(): void {
    if (target) g.setTarget(s.rivals.indexOf(target));
    g.runOp(op.key);
  }
</script>

<Tile
  name={op.name} cost={opCostLabel(s, op.key, target)} sub={blocker ?? op.sub(s, target)} full={op.full}
  side={cd > 0 ? `${cd}s` : op.act ? opHeatLabel(s, op.act(s, target)) : ''} tone={cd > 0 ? '' : 'heat'}
  left={cd / OP_COOLDOWNS[op.key]} disabled={!canRunOp(s, op.key) || blocker !== null} onclick={run}
/>
