import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { BackButton, CtaBar, Header, Screen } from '../../ui/layout';
import { Button } from '../../ui/primitives';
import { Toggle } from '../../ui/forms';
import { ZoneLegend, ZoneMap } from '../../ui/ZoneMap';
import { useRequireAccount, useSession } from '../../session/SessionProvider';
import { storeZone, storedZone } from '../activities/filters';
import type { ZoneId } from '../../domain/catalog';

/** E02 · Choix de zone : schéma stylisé, une zone filtre l'app, abonnement facultatif. */
export function ZonesPage() {
  const { t } = useTranslation();
  const s = useSession();
  const navigate = useNavigate();
  const requireAccount = useRequireAccount();
  const [zone, setZone] = useState<ZoneId | null>(storedZone() ?? s.profile?.zone_id ?? null);
  const [counts, setCounts] = useState<Partial<Record<ZoneId, number>>>({});
  const [followed, setFollowed] = useState<string[]>([]);

  useEffect(() => {
    void s.api.upcomingByZone().then(setCounts).catch(() => undefined);
    if (s.profile) void s.api.subscriptions().then((x) => setFollowed(x.filter((y) => y.kind === 'zone').map((y) => y.target))).catch(() => undefined);
  }, [s.api, s.profile]);

  function pick(z: ZoneId) {
    setZone(z);
    storeZone(z);
  }
  async function follow(on: boolean) {
    if (!zone) return;
    requireAccount(() => {
      void s.api.follow('zone', zone, on).then(() => setFollowed((f) => (on ? [...f, zone] : f.filter((x) => x !== zone))));
    });
  }

  return (
    <Screen cta>
      <Header back={<BackButton />} title={t('zones.title')} sub={t('zones.intro')} size="m" />
      <div className="screen__body">
        <ZoneMap selected={zone} counts={counts} onSelect={pick} />
        <ZoneLegend />
        {zone ? (
          <div className="card" aria-live="polite">
            <b style={{ fontSize: 22 }}>{t(`zone.${zone}`)}</b>
            <span className="muted">{t('zones.upcoming', { count: counts[zone] ?? 0 })}</span>
            {s.canWrite || !s.profile ? <Toggle label={t('zones.follow')} help={t('zones.followHelp')} checked={followed.includes(zone)} onChange={follow} /> : null}
          </div>
        ) : null}
      </div>
      <CtaBar>
        {zone ? (
          <Button kind="primary" icon="pin" onClick={() => navigate(`/activites?zone=${zone}`)}>{t('zones.cta.selected', { zone: t(`zone.${zone}`) })}</Button>
        ) : (
          <Button kind="primary" disabled>{t('zones.cta.empty')}</Button>
        )}
        <Button kind="ghost" size="m" onClick={() => { storeZone(null); setZone(null); navigate('/activites'); }}>{t('zones.seeAll')}</Button>
      </CtaBar>
    </Screen>
  );
}
