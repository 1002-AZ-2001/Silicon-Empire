import { CALENDAR, CONTRACTS } from '@silicon-empire/game-data';
import { abandonPenalty, currentMission, missionsOf } from '@silicon-empire/simulation';
import { ITEM_ART } from '../art/items';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import type { World } from '@silicon-empire/simulation';
import type { WorkshopControls } from '../game/controls';

/** Game days left before a tick, rounded up. */
const daysUntil = (world: World, tick: number) => Math.max(0, Math.ceil((tick - world.tick) * 30 / CALENDAR.monthTicks));

/** The offers board, the accepted contracts and the missions chain of the company. */
export function ContractsPanel({ world, controls, onClose }: { world: World; controls: WorkshopControls; onClose: () => void }) {
  const { t, money } = useI18n();
  const { contracts } = world;
  const missions = missionsOf(world.progress);
  const mission = currentMission(world.progress, contracts);
  const full = contracts.active.length >= CONTRACTS.maxActive;
  return (
    <Dialog wide title={t.contracts.title} onDismiss={onClose} actions={<button type="button" className="button" onClick={onClose}>{t.contracts.close}</button>}>
      <p className="order-hint">{t.contracts.intro}</p>
      <section aria-label={t.contracts.mission}>
        <h4 className="inspector-subtitle">{mission ? t.contracts.missionOf(contracts.mission + 1, missions.length) : t.contracts.mission}</h4>
        {mission ? (
          <ul className="stock-list">
            <li>
              <img src={ITEM_ART[mission.item]} alt="" />
              <span>{t.contracts.order(mission.units, t.items[mission.item])} · {t.contracts.reward(money(mission.rewardCents))}</span>
              <strong>{t.contracts.progress(contracts.missionDelivered, mission.units)}</strong>
            </li>
          </ul>
        ) : <p className="placement-status">{t.contracts.allDone}</p>}
      </section>
      <section aria-label={t.contracts.active}>
        <h4 className="inspector-subtitle">{t.contracts.active}</h4>
        {contracts.active.length === 0 && <p className="placement-status">{t.contracts.noActive}</p>}
        <ul className="stock-list contract-list">
          {contracts.active.map(contract => {
            const late = world.tick > contract.dueTick;
            return (
              <li key={contract.id}>
                <img src={ITEM_ART[contract.item]} alt="" />
                <span>
                  {t.contracts.order(contract.units, t.items[contract.item])} · {t.contracts.reward(money(contract.rewardCents))}
                  <small className={late ? 'text-error' : undefined}>
                    {late ? t.contracts.late : t.contracts.due(t.contracts.days(daysUntil(world, contract.dueTick)))}
                  </small>
                </span>
                <strong>{t.contracts.progress(contract.delivered, contract.units)}</strong>
                <button type="button" className="button button-danger" onClick={() => controls.abandonContract(contract.id)}>
                  {t.contracts.abandon(money(abandonPenalty(contract)))}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-label={t.contracts.offers}>
        <h4 className="inspector-subtitle">{t.contracts.offers}</h4>
        <p className="placement-status">{t.contracts.renew(t.contracts.days(daysUntil(world, contracts.refreshTick)))}</p>
        {contracts.offers.length === 0 && <p className="placement-status">{t.contracts.none}</p>}
        <ul className="stock-list contract-list">
          {contracts.offers.map(offer => (
            <li key={offer.id}>
              <img src={ITEM_ART[offer.item]} alt="" />
              <span>
                {t.contracts.order(offer.units, t.items[offer.item])} · {t.contracts.reward(money(offer.rewardCents))}
                <small>{t.contracts.months(offer.months)}</small>
              </span>
              <button type="button" className="button" disabled={full} onClick={() => controls.acceptContract(offer.id)}>{t.contracts.accept}</button>
            </li>
          ))}
        </ul>
      </section>
    </Dialog>
  );
}
