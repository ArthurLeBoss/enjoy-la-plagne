import { useTranslation } from 'react-i18next';
import { ZONES, ZONE_LINKS, type ZoneId } from '../domain/catalog';

type Props = {
  selected?: ZoneId | null;
  counts?: Partial<Record<ZoneId, number>>;
  onSelect: (zone: ZoneId) => void;
  /** Zones sans action possible (V0 : zone sans lien). */
  label?: string;
};

const POS = Object.fromEntries(ZONES.map((z) => [z.id, z])) as Record<ZoneId, (typeof ZONES)[number]>;

/** Schéma stylisé des zones (pas une carte des pistes). Chaque zone est un bouton de 44 px minimum. */
export function ZoneMap({ selected, counts = {}, onSelect, label }: Props) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={label ?? t('zones.mapLabel')} className="zone-map">
      <svg viewBox="0 0 350 440" preserveAspectRatio="none" aria-hidden="true">
        <polygon className="zone-map__ground" points="0,440 0,400 40,380 90,410 150,370 210,404 270,374 350,396 350,440" />
        {ZONE_LINKS.map(([a, b]) => {
          const pa = POS[a];
          const pb = POS[b];
          const tc = pa.toConfirm || pb.toConfirm;
          return <line key={`${a}-${b}`} className={tc ? 'zone-map__link zone-map__link--tc' : 'zone-map__link'} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} />;
        })}
      </svg>
      {ZONES.map((z) => {
        const count = counts[z.id] ?? 0;
        const name = t(`zone.${z.id}`);
        const a11y = [name, z.toConfirm ? t('zone.toConfirm') : null, count ? t('zones.upcoming', { count }) : null].filter(Boolean).join(', ');
        return (
          <button
            key={z.id}
            type="button"
            aria-pressed={selected === z.id}
            aria-label={a11y}
            className={z.toConfirm ? 'zone-pin zone-pin--tc' : 'zone-pin'}
            style={{ left: `${z.x / 3.5}%`, top: z.y }}
            onClick={() => onSelect(z.id)}
          >
            {z.l1 ? <span className="zone-pin__l1">{z.l1}</span> : null}
            <span className="zone-pin__l2">{z.l2}</span>
            {count ? <span className="zone-pin__count" aria-hidden="true">{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function ZoneLegend({ withActivities = true }: { withActivities?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="zone-legend">
      <span><i className="sel" />{t('zones.legend.selected')}</span>
      {withActivities ? <span><i className="act" />{t('zones.legend.activities')}</span> : null}
      <span><i className="tc" />{t('zones.legend.toConfirm')}</span>
    </div>
  );
}
