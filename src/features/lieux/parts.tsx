import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Icon } from '../../ui/Icon';
import { Banner } from '../../ui/primitives';
import { LIEU_ICON } from './icons';
import { Sheet } from '../../ui/layout';
import { fmtHeure, localNow, statut, type Horaires } from '../../lib/horaires';
import { isIos } from '../notifications/push';
import type { Lieu } from '../../data/types';
import { distanceKm, formatDistance, type Pos } from './geo';

export { LIEU_ICON };

/** Recalcule l'heure toutes les minutes : les badges « Ouvert » / « Fermé » restent justes. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const JOURS_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

/** Badge « Ouvert · ferme à 19:00 » / « Fermé · ouvre demain à 8:00 ». Rien si les horaires sont inconnus. */
export function OpenBadge({ horaires, now, compact }: { horaires: Horaires | null; now: Date; compact?: boolean }) {
  const { t } = useTranslation();
  const st = statut(horaires, now);
  if (st.etat === 'inconnu') return null;
  let detail = '';
  if (st.etat === 'ouvert') detail = t('lieux.open.closesAt', { heure: fmtHeure(st.fermeA) });
  else if (st.prochain) {
    const h = fmtHeure(st.prochain.heure);
    detail = st.prochain.quand === 'aujourdhui' ? t('lieux.open.opensAt', { heure: h })
      : st.prochain.quand === 'demain' ? t('lieux.open.opensTomorrow', { heure: h })
      : t('lieux.open.opensDay', { jour: t(`lieux.days.${JOURS_KEYS[st.prochain.jour]}`), heure: h });
  }
  return (
    <span className={`tag ${st.etat === 'ouvert' ? 'tag--going' : 'tag--ended'}${!compact && detail ? ' tag--long' : ''}`}>
      <Icon name="clock" size={16} stroke={2.6} />
      {st.etat === 'ouvert' ? t('lieux.open.open') : t('lieux.open.closed')}
      {!compact && detail ? <span className="tag__detail">· {detail}</span> : null}
    </span>
  );
}

export function TarifBadge({ detail }: { detail?: string | null }) {
  const { t } = useTranslation();
  return (
    <span className={detail ? 'tag tag--tarif tag--long' : 'tag tag--tarif'}>
      <Icon name="percent" size={16} stroke={2.6} />
      {t('lieux.tarif.badge')}
      {detail ? <span className="tag__detail">· {detail}</span> : null}
    </span>
  );
}

/** Tableau de la semaine, aujourd'hui mis en avant. */
export function HoursTable({ horaires, now }: { horaires: Horaires; now: Date }) {
  const { t } = useTranslation();
  const today = localNow(now).jour;
  return (
    <table className="hours">
      <caption className="sr-only">{t('lieux.hours.title')}</caption>
      <tbody>
        {horaires.map((plages, i) => (
          <tr key={i} aria-current={i === today ? 'date' : undefined} className={i === today ? 'hours__today' : undefined}>
            <th scope="row">{t(`lieux.days.${JOURS_KEYS[i]}`)}{i === today ? <span className="sr-only"> ({t('common.today')})</span> : null}</th>
            <td>{plages.length ? plages.map(([a, b], k) => <span key={k} className="hours__range">{t('lieux.hours.range', { from: fmtHeure(a), to: fmtHeure(b) })}</span>) : t('lieux.hours.closed')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Liens d'itinéraire, à pied par défaut, destination = coordonnées du lieu. */
export function directionsLinks(l: Pick<Lieu, 'latitude' | 'longitude'>) {
  const d = `${l.latitude},${l.longitude}`;
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${d}&travelmode=walking`,
    apple: `https://maps.apple.com/?daddr=${d}&dirflg=w`
  };
}
export const isDesktop = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches && !('ontouchstart' in window);

/** « Y aller » : Google Maps, et Plans sur iPhone. L'accès s'affiche sous les boutons. */
export function DirectionsSheet({ lieu, onClose }: { lieu: Lieu; onClose: () => void }) {
  const { t } = useTranslation();
  const links = directionsLinks(lieu);
  return (
    <Sheet title={t('lieux.go.title', { nom: lieu.nom })} onClose={onClose}>
      <a className="btn btn--primary" href={links.google} target="_blank" rel="noopener noreferrer" onClick={onClose}>
        <Icon name="navigation" size={22} />{t('lieux.go.google')}
      </a>
      {isIos() ? (
        <a className="btn btn--secondary" href={links.apple} target="_blank" rel="noopener noreferrer" onClick={onClose}>
          <Icon name="navigation" size={22} />{t('lieux.go.apple')}
        </a>
      ) : null}
      {lieu.acces ? <Banner kind="info" title={t('lieux.acces')}>{lieu.acces}</Banner> : null}
      <p className="small muted">{t('lieux.go.walking')}</p>
    </Sheet>
  );
}

/** Bouton « Y aller » : feuille sur mobile, lien direct sur desktop. */
export function GoButton({ lieu, size = 'l' }: { lieu: Lieu; size?: 'l' | 'm' }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const cls = size === 'm' ? 'btn btn--brand btn--m' : 'btn btn--brand';
  if (isDesktop()) {
    return (
      <a className={cls} href={directionsLinks(lieu).google} target="_blank" rel="noopener noreferrer">
        <Icon name="navigation" size={22} />{t('lieux.go.cta')}
      </a>
    );
  }
  return (
    <>
      <button type="button" className={cls} onClick={() => setOpen(true)}><Icon name="navigation" size={22} />{t('lieux.go.cta')}</button>
      {open ? <DirectionsSheet lieu={lieu} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Ligne d'un lieu dans la liste (et dans les idées). */
export function LieuRow({ l, now, me, compact }: { l: Lieu; now: Date; me: Pos | null; compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const km = me ? distanceKm(me, { lat: l.latitude, lng: l.longitude }) : null;
  return (
    <Link to={`/bons-plans/${l.id}`} className="lieu-row">
      <span className={`lieu-pin lieu-pin--${l.type}`} aria-hidden="true"><Icon name={LIEU_ICON[l.type]} size={20} /></span>
      <span className="lieu-row__main">
        <span className="lieu-row__name">{l.nom}</span>
        <span className="lieu-row__meta">
          {t(`lieux.type.${l.type}`)} · {t(`zone.${l.zone_id}`)}{km !== null ? ` · ${formatDistance(km, i18n.language)}` : ''}
        </span>
        <span className="row row--wrap">
          <OpenBadge horaires={l.horaires} now={now} compact={compact} />
          {l.tarif_saisonnier ? <TarifBadge /> : null}
        </span>
      </span>
      <Icon name="chevR" size={20} />
    </Link>
  );
}

export type Geo = { status: 'idle' | 'locating' | 'ok' | 'denied' | 'unavailable'; pos: Pos | null };

/*
 * Position : gardée seulement en mémoire, le temps de la visite (perdue au rechargement).
 * Jamais envoyée au serveur, jamais stockée (ni localStorage ni cookie), jamais écrite dans un journal.
 */
let geoState: Geo = { status: 'idle', pos: null };
const listeners = new Set<() => void>();
const setGeo = (g: Geo) => { geoState = g; listeners.forEach((f) => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Pour les tests : oublier la position. */
export const resetGeo = () => setGeo({ status: 'idle', pos: null });

/** « Me localiser » : la demande part seulement sur appui, jamais au chargement. */
export function useGeoloc(): [Geo, () => void] {
  const geo = useSyncExternalStore(subscribe, () => geoState);
  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGeo({ status: 'unavailable', pos: null });
      return;
    }
    setGeo({ ...geoState, status: 'locating' });
    navigator.geolocation.getCurrentPosition(
      (p) => setGeo({ status: 'ok', pos: { lat: p.coords.latitude, lng: p.coords.longitude } }),
      (e) => setGeo({ status: e.code === 1 ? 'denied' : 'unavailable', pos: null }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 }
    );
  }, []);
  return [geo, locate];
}
