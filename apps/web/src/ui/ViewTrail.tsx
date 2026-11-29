import { useI18n } from '../i18n';

export type MapView = 'world' | 'town' | 'factory';

/** Monde › Ville › Usine: the levels of the map, the current one marked, each other one a step away. */
export function ViewTrail({ current, career, onWorld, onTown, onFactory }: {
  current: MapView; career: boolean; onWorld?: () => void; onTown?: () => void; onFactory?: () => void;
}) {
  const { t } = useI18n();
  const steps: readonly { view: MapView; label: string; go?: () => void; disabled?: boolean }[] = [
    { view: 'world', label: t.views.world, go: onWorld, disabled: !career },
    { view: 'town', label: t.views.town, go: onTown },
    { view: 'factory', label: t.views.factory, go: onFactory },
  ];
  return (
    <nav className="view-trail" aria-label={t.maps.trail}>
      <ol>
        {steps.map(step => (
          <li key={step.view}>
            {step.view === current
              ? <span aria-current="page">{step.label}</span>
              : <button type="button" className="link-button" disabled={step.disabled || !step.go} title={step.disabled ? t.views.worldCareer : undefined} onClick={step.go}>{step.label}</button>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
