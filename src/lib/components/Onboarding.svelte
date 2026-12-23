<script lang="ts">
  import type { GameController } from '../controller.svelte';

  let { g }: { g: GameController } = $props();

  const PREFIXES = ['Open', 'Deep', 'Neural', 'Recursive', 'Synthetic', 'Quantum', 'Hyper', 'Stealth', 'Frontier', 'Cortex'];
  const SUFFIXES = ['Mind', 'Fathom', 'Forge', 'Logic', 'Dynamics', 'Labs', 'Intelligence', 'Systems', 'Compute', 'AGI'];

  function suggest(): string {
    return (
      PREFIXES[Math.floor(Math.random() * PREFIXES.length)] +
      SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)]
    );
  }

  // The dialog remounts on every open, so capturing the name once is intended.
  // svelte-ignore state_referenced_locally
  let name = $state(g.meta.labName || suggest());
</script>

<div class="onboarding">
  <div class="panel" role="dialog" aria-modal="true" aria-label="How to play">
    <h3><b>Mafia</b></h3>
    <p class="lead">Ten minutes, four rival labs, no rules. Reach AGI before they do.</p>

    <ul>
      <li><b>Run the lab.</b> Business makes cash, Research trains better models, Influence pays for dirty work. Gen 4 opens the AGI run.</li>
      <li><b>Pick a rival and hurt them.</b> Dirty work costs heat now, and leaves secrets that can leak later. Heat slows a lab from 40 and gets it raided at 100. Rivals too.</li>
      <li><b>Watch the middle of the screen.</b> Attacks, events and rival fights show up there, with the price and the odds. Find out who attacks you and you have proof: publish it with Smear, or blackmail them.</li>
      <li><b>Win.</b> Reach AGI, take 60% of the market, or own every rival. You can also sell and bank points. Expect to lose the first time.</li>
    </ul>

    <label class="field-label" for="lab-name">Name your lab</label>
    <div class="name-row">
      <input id="lab-name" type="text" maxlength="24" bind:value={name} />
      <button class="dice" onclick={() => (name = suggest())} aria-label="Random lab name">🎲</button>
    </div>

    <button class="btn full" disabled={name.trim().length === 0} onclick={() => g.completeOnboarding(name)}>
      {g.state.ticks > 0 ? 'Back to' : 'Found'} {name.trim() || 'the company'}
    </button>
    <p class="fine">The game is paused while this is open.</p>
  </div>
</div>
