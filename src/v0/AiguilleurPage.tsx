import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Header, Footer, Screen } from '../ui/layout';
import { Banner, Button } from '../ui/primitives';
import { ZoneLegend, ZoneMap } from '../ui/ZoneMap';
import { ExternalLinkSheet } from '../features/ExternalLinkSheet';
import { loadLinks, type ZoneLinks } from './links';
import type { ZoneId } from '../domain/catalog';

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; links: ZoneLinks };

/** V0 · Aiguilleur : schéma des zones, un lien de groupe par zone. Aucune donnée collectée, aucun cookie. */
export function AiguilleurPage() {
  const { t } = useTranslation();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [zone, setZone] = useState<ZoneId | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    loadLinks()
      .then((links) => alive && setState({ status: 'ready', links }))
      .catch(() => alive && setState({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, [attempt]);

  const links = state.status === 'ready' ? state.links : null;
  const zoneUrl = zone && links ? links.zones[zone] ?? null : null;

  return (
    <Screen>
      <Header over={`${t('app.name')} · ${t('app.station')}`} title={t('v0.title')} sub={t('v0.intro')} />
      <div className="screen__body">
        {state.status === 'error' ? (
          <Banner kind="danger" action={<button type="button" className="banner__action" onClick={() => { setState({ status: 'loading' }); setAttempt((a) => a + 1); }}>{t('common.retry')}</button>}>
            {t('v0.loadError')}
          </Banner>
        ) : null}
        <ZoneMap selected={zone} onSelect={setZone} />
        <ZoneLegend withActivities={false} />
        {zone ? (
          <div className="card" aria-live="polite">
            <b style={{ fontSize: 22 }}>{t(`zone.${zone}`)}</b>
            {zoneUrl ? (
              <Button kind="primary" icon="users" onClick={() => setLeaving(zoneUrl)}>{t('v0.open', { zone: t(`zone.${zone}`) })}</Button>
            ) : (
              <p className="muted">{t('v0.noLink')}</p>
            )}
          </div>
        ) : null}
        {links?.general ? (
          <Button kind="secondary" icon="map" onClick={() => setLeaving(links.general)}>{t('v0.general')}</Button>
        ) : null}
        <Banner kind="privacy">{t('v0.privacy')}</Banner>
        <p className="muted small">{t('v0.soon')}</p>
        <p className="small"><Link to="/qr">{t('v0.qr.title')}</Link></p>
        <Footer />
      </div>
      {leaving ? <ExternalLinkSheet url={leaving} onClose={() => setLeaving(null)} /> : null}
    </Screen>
  );
}
