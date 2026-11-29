import { activeLaunch, advanceDay, createTycoon, launch, launchReport } from '@silicon-empire/tycoon';
import { describe, expect, it } from 'vitest';
import { TYCOON_SAVE_VERSION, decodeTycoonSave } from './save';
import type { LaunchPlan, TycoonState } from '@silicon-empire/tycoon';

const plan: LaunchPlan = {
  name: 'Nova G1', audience: 'gaming', build: { cpu: 'cpu-r8', gpu: 'gpu-g16', cooling: 'cooler-stock' }, priceCents: 149_900, batch: 100,
};

/** The record the game writes, through JSON as in the browser's storage. */
const record = (state: TycoonState) => JSON.parse(JSON.stringify({ version: TYCOON_SAVE_VERSION, savedAt: 1, state }));

function days(state: TycoonState, count: number): TycoonState {
  let current = state;
  for (let day = 0; day < count; day++) current = advanceDay(current);
  return current;
}

describe('sauvegarde du prototype tycoon', () => {
  it('reprend une vente au jour où elle a été enregistrée, sans perdre ni recompter une transaction', () => {
    const result = launch(createTycoon(), plan);
    if (!result.ok) throw new Error(result.reason);
    const midSale = days(result.state, 12);
    const restored = decodeTycoonSave(record(midSale));
    expect(restored).toEqual(midSale);
    expect(activeLaunch(restored!)?.sold).toHaveLength(12);
    // Finishing after the reload ends exactly as a sale never interrupted.
    const finished = days(restored!, 18);
    expect(finished).toEqual(days(result.state, 30));
    expect(launchReport(finished, finished.launches[0]!.id)?.over).toBe(true);
  });

  it('refuse une sauvegarde modifiée à la main ou d’un autre format', () => {
    const result = launch(createTycoon(), plan);
    if (!result.ok) throw new Error(result.reason);
    const state = days(result.state, 5);
    expect(decodeTycoonSave(record({ ...state, cashCents: state.cashCents + 1_000_000 }))).toBeNull();
    const forged = record(state);
    forged.state.launches[0].sold[0] += 10;
    expect(decodeTycoonSave(forged)).toBeNull();
    expect(decodeTycoonSave({ ...record(state), version: 99 })).toBeNull();
    expect(decodeTycoonSave(record(createTycoon()))).toEqual(createTycoon());
  });
});
