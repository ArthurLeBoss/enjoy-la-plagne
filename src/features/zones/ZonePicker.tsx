import { useTranslation } from 'react-i18next';
import { Sheet } from '../../ui/layout';
import { Icon } from '../../ui/Icon';
import { ZONES, type ZoneId } from '../../domain/catalog';

/**
 * Sélecteur de zone : une liste dans une feuille. Remplace l'ancienne carte des zones.
 * `allowAll` ajoute « Toute la station » (valeur null). `counts` affiche les activités à venir.
 */
export function ZonePicker({ value, onPick, onClose, allowAll, counts, title }: {
  value: ZoneId | null;
  onPick: (z: ZoneId | null) => void;
  onClose: () => void;
  allowAll?: boolean;
  counts?: Partial<Record<ZoneId, number>>;
  title?: string;
}) {
  const { t } = useTranslation();
  const row = (z: ZoneId | null, label: string, help?: string | null) => (
    <button key={z ?? 'all'} type="button" className="list-row" aria-pressed={value === z} onClick={() => { onPick(z); onClose(); }}>
      <span className="list-row__text">
        <span className="list-row__label">{label}</span>
        {help ? <span className="list-row__help">{help}</span> : null}
      </span>
      {value === z ? <Icon name="check" size={22} /> : null}
    </button>
  );
  return (
    <Sheet title={title ?? t('zones.title')} onClose={onClose}>
      <div>
        {allowAll ? row(null, t('zone.all')) : null}
        {ZONES.map((z) => {
          const n = counts?.[z.id];
          const help = [n ? t('zones.upcoming', { count: n }) : null, z.toConfirm ? t('zone.toConfirm') : null].filter(Boolean).join(' · ');
          return row(z.id, t(`zone.${z.id}`), help || null);
        })}
      </div>
    </Sheet>
  );
}
