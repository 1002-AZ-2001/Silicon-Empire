import { activeLaunch, advanceDay, createTycoon, launch } from '@silicon-empire/tycoon';
import { useEffect, useRef, useState } from 'react';
import { LOCALES, LOCALE_NAMES, setLocale } from '../i18n';
import { CurrencySelect } from '../ui/MainMenu';
import { Dialog } from '../ui/shared';
import { UpdatePanel } from '../ui/UpdatePanel';
import { Designer } from './Designer';
import { Report } from './Report';
import { loadTycoon, saveTycoon } from './save';
import { Studio } from './Studio';
import { useTycoonText } from './text';
import type { LaunchPlan, TycoonState } from '@silicon-empire/tycoon';
import './tycoon.css';

/** Real milliseconds a day of sale lasts at ×1; the sale of 30 days takes about 24 seconds. */
const DAY_MS = 800;
const SPEEDS = [0, 1, 2, 4] as const;
type Speed = (typeof SPEEDS)[number];

type Screen = { kind: 'studio' } | { kind: 'design'; modelId: number | null } | { kind: 'report'; launchId: number };

function Menu({ saved, onNew, onResume }: { saved: TycoonState | null; onNew: () => void; onResume: () => void }) {
  const { x, money, locale } = useTycoonText();
  const [confirm, setConfirm] = useState(false);
  return (
    <main className="tycoon-menu">
      <div className="tycoon-menu-card">
        <p className="tycoon-tagline">{x.tagline}</p>
        <h1 className="tycoon-title">Silicon <span>Empire</span></h1>
        <p className="tycoon-intro">{x.menu.intro}</p>
        <div className="tycoon-menu-actions">
          {saved && (
            <button type="button" className="button button-primary" onClick={onResume}>
              {x.menu.resume}
              <small>{x.menu.resumeDetail(money(saved.cashCents), saved.models.length, saved.day)}</small>
            </button>
          )}
          <button type="button" className={saved ? 'button' : 'button button-primary'} onClick={() => (saved ? setConfirm(true) : onNew())}>
            {x.menu.newGame}
          </button>
        </div>
        <div className="tycoon-settings">
          <label className="language-select">
            <span>{x.menu.language}</span>
            <select value={locale} onChange={event => setLocale(event.target.value as typeof locale)}>
              {LOCALES.map(code => <option key={code} value={code}>{LOCALE_NAMES[code]}</option>)}
            </select>
          </label>
          <CurrencySelect />
        </div>
        <footer className="tycoon-menu-footer"><UpdatePanel /></footer>
      </div>
      {confirm && (
        <Dialog
          title={x.menu.replaceTitle}
          onDismiss={() => setConfirm(false)}
          actions={<>
            <button type="button" className="button" onClick={() => setConfirm(false)}>{x.menu.cancel}</button>
            <button type="button" className="button button-danger" onClick={() => { setConfirm(false); onNew(); }}>{x.menu.replace}</button>
          </>}
        >
          <p>{x.menu.replaceBody}</p>
        </Dialog>
      )}
    </main>
  );
}

/**
 * The PC brand tycoon prototype (refonte/tycoon-pc): menu, workshop, design, launch, sale and report.
 * Every change is saved at once in the browser, so a reload never loses a sale already cashed in.
 */
export function TycoonApp() {
  const { x, money } = useTycoonText();
  const [game, setGame] = useState<TycoonState | null>(null);
  const [saved, setSaved] = useState<TycoonState | null>(() => loadTycoon());
  const [screen, setScreen] = useState<Screen>({ kind: 'studio' });
  const [speed, setSpeed] = useState<Speed>(1);
  const [stored, setStored] = useState(true);
  const gameRef = useRef(game);
  gameRef.current = game;

  function update(next: TycoonState) {
    setGame(next);
    setStored(saveTycoon(next));
  }

  // The sale advances a day at a time; each day is saved before the next one.
  const selling = game !== null && activeLaunch(game) !== undefined;
  useEffect(() => {
    if (!selling || speed === 0) return;
    const timer = window.setInterval(() => {
      const current = gameRef.current;
      const running = current && activeLaunch(current);
      if (!current || !running) return;
      const next = advanceDay(current);
      update(next);
      // The report opens by itself when the sale ends.
      if (!activeLaunch(next)) setScreen({ kind: 'report', launchId: running.id });
    }, DAY_MS / speed);
    return () => window.clearInterval(timer);
  }, [selling, speed]);

  if (!game) {
    return (
      <Menu
        saved={saved}
        onResume={() => { if (saved) { setGame(saved); setScreen({ kind: 'studio' }); } }}
        onNew={() => { update(createTycoon()); setScreen({ kind: 'design', modelId: null }); }}
      />
    );
  }

  function start(plan: LaunchPlan) {
    if (!game) return;
    const result = launch(game, plan);
    if (!result.ok) return;
    update(result.state);
    setScreen({ kind: 'studio' });
  }

  const model = screen.kind === 'design' && screen.modelId !== null ? game.models.find(candidate => candidate.id === screen.modelId) ?? null : null;
  return (
    <div className="tycoon-shell">
      <header className="tycoon-header">
        <div className="tycoon-brand">Silicon <span>Empire</span></div>
        <div className="tycoon-metric">
          <span>{x.header.cash}</span>
          <strong className={game.cashCents < 0 ? 'tone-bad' : undefined} aria-label={x.header.cash}>{money(game.cashCents)}</strong>
        </div>
        <div className="tycoon-metric"><span>{x.header.day(game.day)}</span></div>
        <div className="speed-control" role="group" aria-label={x.header.speed}>
          {SPEEDS.map(option => (
            <button key={option} type="button" className="speed-button" aria-pressed={speed === option} onClick={() => setSpeed(option)}>
              {option === 0 ? x.header.pause : `×${option}`}
            </button>
          ))}
        </div>
        <span className={stored ? 'save-status' : 'save-status tone-bad'} role="status">{stored ? x.header.saved : x.menu.storage}</span>
        <button type="button" className="button" onClick={() => { setSaved(game); setGame(null); }}>{x.header.menu}</button>
      </header>
      <main className="tycoon-main">
        {screen.kind === 'design' && (
          <Designer key={screen.modelId ?? 'new'} state={game} model={model} onLaunch={start} onBack={() => setScreen({ kind: 'studio' })} />
        )}
        {screen.kind === 'report' && (
          <Report state={game} launchId={screen.launchId}
            onRevise={modelId => setScreen({ kind: 'design', modelId })}
            onNew={() => setScreen({ kind: 'design', modelId: null })}
            onBack={() => setScreen({ kind: 'studio' })} />
        )}
        {screen.kind === 'studio' && (
          <Studio state={game}
            onNew={() => setScreen({ kind: 'design', modelId: null })}
            onRevise={modelId => setScreen({ kind: 'design', modelId })}
            onReport={launchId => setScreen({ kind: 'report', launchId })} />
        )}
      </main>
    </div>
  );
}
