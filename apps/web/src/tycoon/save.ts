import { AUDIENCES, BALANCE, PARTS, activeLaunch, advanceDay, buildStats, createTycoon, investmentOf } from '@silicon-empire/tycoon';
import { z } from 'zod';
import type { PartId, TycoonState } from '@silicon-empire/tycoon';

/**
 * Local save of the tycoon prototype: one game per browser profile, rewritten after each launch and
 * each day of sale, so that a reload in the middle of a sale keeps every unit already cashed in.
 */
export const TYCOON_SAVE_KEY = 'silicon-empire:tycoon';
export const TYCOON_SAVE_VERSION = 1;

const cents = z.int().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
const count = z.int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const partOf = (slot: 'cpu' | 'gpu' | 'cooling') => z.enum(Object.keys(PARTS) as [PartId, ...PartId[]]).refine(id => PARTS[id].slot === slot);
const build = z.strictObject({ cpu: partOf('cpu'), gpu: partOf('gpu'), cooling: partOf('cooling') });
const name = z.string().trim().min(1).max(BALANCE.maxNameLength);

const saveSchema = z.strictObject({
  version: z.literal(TYCOON_SAVE_VERSION),
  savedAt: count,
  state: z.strictObject({
    cashCents: cents,
    day: count,
    nextId: z.int().positive(),
    models: z.array(z.strictObject({ id: z.int().positive(), name, audience: z.enum(AUDIENCES), build, revision: z.int().positive() })).max(1_000),
    launches: z.array(z.strictObject({
      id: z.int().positive(), modelId: z.int().positive(), revision: z.int().positive(), name, audience: z.enum(AUDIENCES), build,
      priceCents: z.int().min(BALANCE.minPriceCents).max(BALANCE.maxPriceCents), batch: z.int().min(BALANCE.minBatch).max(BALANCE.maxBatch),
      unitCostCents: count, investmentCents: count, startDay: count, sold: z.array(count).max(BALANCE.saleDays), clearanceCents: count.nullable(),
    })).max(10_000),
  }),
});

/**
 * Whether a saved state is one the rules could have produced: replaying every launch from a new game
 * gives the same cash, days and sales. A hand-edited save is refused rather than trusted.
 */
export function consistent(state: TycoonState): boolean {
  let replay = createTycoon();
  for (const launch of state.launches) {
    if (activeLaunch(replay) || launch.startDay !== replay.day) return false;
    if (launch.unitCostCents !== buildStats(launch.build).unitCostCents || launch.investmentCents !== investmentOf(launch)) return false;
    replay = {
      ...replay,
      cashCents: replay.cashCents - launch.investmentCents,
      launches: [...replay.launches, { ...launch, sold: [], clearanceCents: null }],
    };
    for (let day = 0; day < launch.sold.length; day++) replay = advanceDay(replay);
    const replayed = replay.launches.at(-1);
    if (JSON.stringify(replayed?.sold) !== JSON.stringify(launch.sold) || replayed?.clearanceCents !== launch.clearanceCents) return false;
  }
  return replay.cashCents === state.cashCents && replay.day === state.day &&
    state.models.every(model => state.launches.filter(launch => launch.modelId === model.id).length === model.revision);
}

export function decodeTycoonSave(value: unknown): TycoonState | null {
  const parsed = saveSchema.safeParse(value);
  if (!parsed.success) return null;
  const { state } = parsed.data;
  return consistent(state) ? state : null;
}

export function loadTycoon(): TycoonState | null {
  try {
    const raw = localStorage.getItem(TYCOON_SAVE_KEY);
    return raw ? decodeTycoonSave(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Writes the game; returns false when the browser refuses (private mode, full storage). */
export function saveTycoon(state: TycoonState): boolean {
  try {
    localStorage.setItem(TYCOON_SAVE_KEY, JSON.stringify({ version: TYCOON_SAVE_VERSION, savedAt: Date.now(), state }));
    return true;
  } catch {
    return false;
  }
}
