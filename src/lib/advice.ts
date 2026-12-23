/** One line of guidance for the quiet moments between decisions. */
import { AGI_RUN, ECON, TRAIN_RUNS } from './game/constants';
import { storySize } from './game/effects';
import { aliveRivals, netCashFlow, servedFraction, totalCompute } from './game/helpers';
import type { GameState } from './game/types';

export interface Advice {
  title: string;
  text: string;
}

export function advice(s: GameState): Advice {
  if (totalCompute(s) === 0) {
    return { title: 'Start here', text: 'Answer prompts for cash, then buy your first GPU rack.' };
  }
  if (s.cash <= 0 && netCashFlow(s) < 0) return { title: 'You are running out of money', text: 'Slide compute toward customers and answer prompts.' };
  if (s.heat >= 60) return { title: 'The regulators are close', text: 'Bribe someone, publish a paper, or research Interpretability.' };
  if (s.agiProgress !== null) return { title: 'The final run', text: 'Hold on. Nothing cools now. Block sabotage and stay under 100 heat.' };
  const lead = aliveRivals(s).reduce((a, b) => (b.agi > a.agi ? b : a), s.rivals[0]);
  if (lead.agi >= 65) return { title: `${lead.name} is at ${Math.floor(lead.agi)}% AGI progress`, text: 'Sabotage them or publish proof. You lose at 100%.' };
  const spec = s.gen < 4 ? TRAIN_RUNS[s.gen]! : AGI_RUN;
  const ready = s.research >= spec.research && s.cash >= spec.cash;
  if (ready && !s.training && s.gen === 4 && (s.secrets >= 12 || s.heat >= 35 || s.influence < 80)) {
    const todo = [s.secrets >= 12 ? 'come clean' : '', s.heat >= 35 ? 'lower your heat' : '', s.influence < 80 ? 'save influence for blocks' : ''].filter(Boolean).join(', ');
    return { title: 'Prepare the AGI run', text: `Nothing cools during the run and everyone attacks. First: ${todo}.` };
  }
  if (ready && !s.training) {
    return { title: s.gen < 4 ? `Gen ${s.gen + 1} is ready to train` : 'You can start the AGI run', text: 'It locks part of your compute while it runs.' };
  }
  if (servedFraction(s) < 0.65) return { title: 'You are turning customers away', text: 'Buy compute or slide it toward customers. Unserved customers go to rivals.' };
  const proven = aliveRivals(s).find((r) => r.receipts >= 12);
  if (proven) return { title: `You have proof against ${proven.name}`, text: `Smear publishes it: +${storySize(proven)} heat for them, none for you. Or keep it for blackmail.` };
  const hot = aliveRivals(s).find((r) => r.heat >= 60);
  if (hot) return { title: `${hot.name} is close to a raid`, text: `They are at ${Math.round(hot.heat)} heat. A smear could finish it.` };
  if (s.lobbyists === 0) return { title: 'You have no influence', text: 'Hire a lobbyist. Influence pays for dirty ops and for blocking leaks and sabotage.' };
  if (s.share >= ECON.acqShareGate && s.acquisitions === 0 && !s.takeover) {
    return { title: 'You are big enough to buy a rival', text: 'Pick a smaller lab and launch a hostile bid. Bring cash for a counter-bid.' };
  }
  return { title: 'All quiet', text: 'Pick a rival and make a move, or save for the next model.' };
}
