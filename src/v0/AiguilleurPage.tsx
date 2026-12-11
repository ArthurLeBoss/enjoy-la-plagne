import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Header, Footer, Screen } from '../ui/layout';
import { Banner, Button } from '../ui/primitives';
import { Icon } from '../ui/Icon';
import { ExternalLinkSheet } from '../features/ExternalLinkSheet';
import { ZONES } from '../domain/catalog';
import { loadLinks, type ZoneLinks } from './links';

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; links: ZoneLinks };

/** V0 · Aiguilleur : la liste des zones, un lien de groupe par zone. Aucune donnée collectée, aucun cookie. */
export function AiguilleurPage() {
  const { t } = useTranslation();
  const [state, setState] = useState<State>({ status: 'loading' });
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

  return (
    <Screen>
      <Header over={`${t('app.name')} · ${t('app.station')}`} title={t('v0.title')} sub={t('v0.intro')} />
      <div className="screen__body">
        {state.status === 'error' ? (
          <Banner kind="danger" action={<button type="button" className="banner__action" onClick={() => { setState({ status: 'loading' }); setAttempt((a) => a + 1); }}>{t('common.retry')}</button>}>
            {t('v0.loadError')}
          </Banner>
        ) : null}
        <ul className="plain-list" aria-label={t('v0.zonesLabel')}>
          {ZONES.map((z) => {
            const url = links?.zones[z.id] ?? null;
            const name = t(`zone.${z.id}`);
            return (
              <li key={z.id}>
                {url ? (
                  <button type="button" className="list-row" onClick={() => setLeaving(url)} aria-label={t('v0.open', { zone: name })}>
                    <Icon name="users" size={22} />
                    <span className="list-row__text"><span className="list-row__label">{name}</span></span>
                    <Icon name="ext" size={20} />
                  </button>
                ) : (
                  <div className="list-row">
                    <Icon name="pin" size={22} />
                    <span className="list-row__text">
                      <span className="list-row__label">{name}</span>
                      {links ? <span className="list-row__help">{t('v0.noLink')}</span> : null}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {links?.general ? (
          <Button kind="secondary" icon="users" onClick={() => setLeaving(links.general)}>{t('v0.general')}</Button>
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
