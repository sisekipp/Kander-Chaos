import { useGameStore } from '../../state/store.ts';
import { healthColor } from '../../damage/stages.ts';

const COLORS = { green: '#5f9e63', yellow: '#d0a13a', red: '#c0453a' } as const;

/** Zustand des Fahrzeugs als schmaler Balken unter der Minikarte (grün -> gelb -> rot), dazu das Tempo. */
export function HealthBar() {
  const { mode, vehicleHealth, speedKmh } = useGameStore((s) => s.play);
  if (mode !== 'driving') return null;
  const tone = healthColor(vehicleHealth);
  const color = COLORS[tone];
  return (
    <div
      className="healthbar"
      role="meter"
      aria-label="Fahrzeugzustand"
      aria-valuenow={Math.round(vehicleHealth * 100)}
      data-tone={tone}
    >
      <div className="bar">
        <div className="fill" style={{ width: `${Math.max(0, vehicleHealth) * 100}%`, background: color }} />
      </div>
      <span className="speed">{speedKmh} km/h</span>
    </div>
  );
}
