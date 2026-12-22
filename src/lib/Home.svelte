<script lang="ts">
  import { TIERS } from './game/constants';
  import { tierIndex } from './game/helpers';
  import { loadMeta } from './controller.svelte';
  import { MODELS } from './standard/data';
  import { loadLab } from './standard.svelte';

  const meta = loadMeta();
  const lab = loadLab()?.state;
</script>

<main class="home">
  <header>
    <h1>AI Lab Mafia</h1>
    <p>Two games about running an AI lab.</p>
  </header>
  <div class="games">
    <a class="game calm" href="#/standard">
      <h2>Scaling Laws</h2>
      <p>One prompt, one borrowed GPU, and then the numbers get silly. No enemies, no way to lose.</p>
      <dl><div><dt>Length</dt><dd>a few hours, with an ending</dd></div><div><dt>While closed</dt><dd>keeps earning</dd></div></dl>
      <span class="go">{lab && lab.seconds > 5 ? `Continue: ${MODELS[lab.model - 1].name}` : 'Start'}</span>
    </a>
    <a class="game fight" href="#/mafia">
      <h2>Mafia</h2>
      <p>Four rival labs race you to AGI. Sabotage, bribe and buy them before they do it to you.</p>
      <dl><div><dt>Length</dt><dd>about 10 minutes a run</dd></div><div><dt>While closed</dt><dd>pauses</dd></div></dl>
      <span class="go">{meta.labName ? `Continue: ${meta.labName}, ${TIERS[tierIndex(meta.points)].name}` : 'Start'}</span>
    </a>
  </div>
  <footer><a href="https://github.com/Wally869/AI-Lab-Mafia">Source</a></footer>
</main>
