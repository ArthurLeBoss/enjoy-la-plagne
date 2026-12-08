import { useTranslation } from 'react-i18next';
import { Sheet } from '../../ui/layout';
import { Toggle } from '../../ui/forms';
import { ZONE_IDS } from '../../domain/catalog';

/** Zones suivies (abonnements) : une case par zone. Ses activités et questions remontent en premier. */
export function FollowZonesSheet({ followed, onToggle, onClose }: { followed: string[]; onToggle: (zone: string, on: boolean) => void; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet title={t('profile.subscriptions.zones')} onClose={onClose}>
      <p className="small muted">{t('zones.followHelp')}</p>
      <div>
        {ZONE_IDS.map((z) => (
          <Toggle key={z} label={t(`zone.${z}`)} checked={followed.includes(z)} onChange={(on) => onToggle(z, on)} />
        ))}
      </div>
    </Sheet>
  );
}
