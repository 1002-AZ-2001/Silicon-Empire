import { CAMPAIGNS, CAMPAIGN_SIZES, MARKETING, MARKET_IDS, RIVALS, campaignCost, dateAt, reputationPercent } from '@silicon-empire/game-data';
import { checkCampaign, companyShare, marketDemand, rivalSupply } from '@silicon-empire/simulation';
import { useState } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from './shared';
import type { CampaignSize, MarketId } from '@silicon-empire/game-data';
import type { CareerState, MarketEvent, MarketNews, World } from '@silicon-empire/simulation';
import type { WorkshopControls } from '../game/controls';
import type { Messages } from '../i18n';

/** Name of a market: the component, or the PC model of its contracts. */
export function marketName(t: Messages, market: MarketId): string {
  return market === 'office' || market === 'gaming' || market === 'professional' ? t.production.models[market] : t.items[market];
}

export function newsText(t: Messages, news: MarketNews): string {
  const rival = RIVALS[news.rival].name;
  return news.kind === 'entry' || news.market === null ? t.competition.entry(rival) : t.competition.priceWar(rival, marketName(t, news.market));
}

export function eventText(t: Messages, event: MarketEvent): string {
  if (event.kind === 'shortage') return t.marketing.shortage(event.item ? t.items[event.item] : '');
  if (event.kind === 'boom') return t.marketing.boom(event.market ? marketName(t, event.market) : '');
  return t.marketing.strike;
}

function indexClass(price: number): string {
  return price >= 105 ? 'market-high' : price < 90 ? 'market-low' : 'market-even';
}

/** Reputation, campaigns and events of a career. */
function Marketing({ career, world, controls, month }: { career: CareerState; world: World; controls: WorkshopControls; month: (tick: number) => string }) {
  const { t, money } = useI18n();
  const [market, setMarket] = useState<MarketId>(MARKET_IDS[0]);
  const [size, setSize] = useState<CampaignSize>('local');
  const { competition } = career;
  const error = checkCampaign(world, market, size);
  const running = competition.campaigns.filter(campaign => campaign.endsTick > world.tick);
  return (
    <section className="marketing-section" aria-labelledby="marketing-heading">
      <h3 id="marketing-heading">{t.marketing.title}</h3>
      <div className="staff-morale">
        <span>{t.marketing.reputation}</span>
        <meter min={0} max={MARKETING.reputation.max} low={35} high={65} optimum={100} value={competition.reputation} aria-label={t.marketing.reputation} />
        <span>{competition.reputation} / {MARKETING.reputation.max}</span>
      </div>
      <p className="placement-status">{t.marketing.priceEffect(reputationPercent(competition.reputation))}</p>
      <p className="order-hint">{t.marketing.reputationHint}</p>

      <h4 className="inspector-subtitle">{t.marketing.campaigns}</h4>
      <div className="order-form">
        <label>
          <span>{t.competition.market}</span>
          <select value={market} onChange={event => setMarket(event.target.value as MarketId)}>
            {MARKET_IDS.map(id => <option key={id} value={id}>{marketName(t, id)}</option>)}
          </select>
        </label>
        <label>
          <span>{t.marketing.size}</span>
          <select value={size} onChange={event => setSize(event.target.value as CampaignSize)}>
            {CAMPAIGN_SIZES.map(option => (
              <option key={option} value={option}>{t.marketing.sizes[option]} · +{CAMPAIGNS[option].demandPercent}&#8201;%</option>
            ))}
          </select>
        </label>
        <button type="button" className="button button-primary" disabled={error !== null} onClick={() => controls.launchCampaign(market, size)}>
          {t.marketing.launch(money(campaignCost(market, size)))}
        </button>
      </div>
      {error && error !== 'insufficient-funds' && <p className="order-hint text-error">{t.errors[error]}</p>}
      <p className="order-hint">{t.marketing.campaignHint(MARKETING.campaignMonths)}</p>
      {running.length > 0 && (
        <ul className="stock-list" aria-label={t.marketing.campaigns}>
          {running.map(campaign => (
            <li key={campaign.market}>
              <span>{`${marketName(t, campaign.market)} · ${t.marketing.sizes[campaign.size]}`}</span>
              <span>{t.marketing.until(month(campaign.endsTick))}</span>
            </li>
          ))}
        </ul>
      )}

      <h4 className="inspector-subtitle">{t.marketing.events}</h4>
      {competition.events.length === 0 ? <p className="placement-status">{t.marketing.noEvents}</p> : (
        <ul className="stock-list" aria-label={t.marketing.events}>
          {competition.events.map(event => (
            <li key={`${event.tick}-${event.kind}`} className={event.endsTick > world.tick ? 'text-error' : undefined}>
              <span>{month(event.tick)}</span>
              <span>{eventText(t, event) + (event.endsTick > world.tick ? ` · ${t.marketing.until(month(event.endsTick))}` : '')}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CompetitionPanel({ career, world, controls, onClose }: {
  career: CareerState;
  world: World;
  controls: WorkshopControls;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const { competition } = career;
  const month = (tick: number) => {
    const { year, month: index } = dateAt(career.startYear, tick);
    return new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, index, 1)));
  };
  return (
    <Dialog wide title={t.competition.title} onDismiss={onClose}
      actions={<button type="button" className="button" onClick={onClose}>{t.tutorial.close}</button>}
    >
      <p>{t.competition.intro}</p>
      <table className="market-table" aria-label={t.competition.markets}>
        <thead>
          <tr>
            <th scope="col">{t.competition.market}</th>
            <th scope="col">{t.competition.demand}</th>
            <th scope="col">{t.competition.rivalsSupply}</th>
            <th scope="col">{t.competition.share}</th>
            <th scope="col">{t.competition.index}</th>
          </tr>
        </thead>
        <tbody>
          {MARKET_IDS.map(market => (
            <tr key={market} aria-label={marketName(t, market)}>
              <th scope="row">{marketName(t, market)}</th>
              <td>{marketDemand(competition, market, world.tick)}</td>
              <td>{rivalSupply(competition, market)}</td>
              <td>{companyShare(competition, market)}&#8201;%</td>
              <td className={indexClass(competition.prices[market])}>{competition.prices[market]}&#8201;%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="placement-status">{t.competition.hint}</p>

      <Marketing career={career} world={world} controls={controls} month={month} />

      <h3>{t.competition.rivals}</h3>
      <ul className="milestone-list">
        {competition.rivals.map(rival => (
          <li key={rival.id} className="milestone" aria-label={RIVALS[rival.id].name}>
            <header><h4>{RIVALS[rival.id].name}</h4><span className="milestone-state">{t.competition.since(RIVALS[rival.id].entryYear)}</span></header>
            <dl className="milestone-rewards">
              {(Object.entries(rival.supply) as [MarketId, number][]).map(([market, units]) => (
                <div key={market}><dt>{marketName(t, market)}</dt><dd>{t.competition.perMonth(units)}</dd></div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <h3>{t.competition.news}</h3>
      {competition.news.length === 0 ? <p className="placement-status">{t.competition.noNews}</p> : (
        <ul className="stock-list" aria-label={t.competition.news}>
          {competition.news.map(news => (
            <li key={`${news.tick}-${news.rival}-${news.kind}`}><span>{month(news.tick)}</span><span>{newsText(t, news)}</span></li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
