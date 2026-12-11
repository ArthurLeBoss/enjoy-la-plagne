import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Screen, Sheet } from '../../ui/layout';
import { Banner, ButtonLink, EmptyState, IconButton, Skeleton } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { ZonePicker } from '../zones/ZonePicker';
import { ZONE_IDS, type ZoneId } from '../../domain/catalog';
import { statut } from '../../lib/horaires';
import { LIEU_TYPES, type Lieu, type LieuType } from '../../data/types';
import { MapView, type MapPoint } from './MapView';
import { LieuRow, useGeoloc, useMinute } from './parts';
import { LIEU_ICON } from './icons';
import { LOIN_KM, STATION, distanceKm, formatDistance } from './geo';

/** Hauteur approximative de la carte du lieu choisi, en bas de la carte. */
const SEL_CARD_PX = 160;

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: Lieu[] };
export type LieuFilter = { type: LieuType | null; zone: ZoneId | null; tarif: boolean; ouvert: boolean };

export function readLieuFilter(sp: URLSearchParams): LieuFilter {
  const type = sp.get('type') as LieuType | null;
  const zone = sp.get('zone') as ZoneId | null;
  return {
    type: type && (LIEU_TYPES as readonly string[]).includes(type) ? type : null,
    zone: zone && (ZONE_IDS as readonly string[]).includes(zone) ? zone : null,
    tarif: sp.get('tarif') === '1',
    ouvert: sp.get('ouvert') === '1'
  };
}
function writeLieuFilter(f: LieuFilter): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.type) sp.set('type', f.type);
  if (f.zone) sp.set('zone', f.zone);
  if (f.tarif) sp.set('tarif', '1');
  if (f.ouvert) sp.set('ouvert', '1');
  return sp;
}

export function filterLieux(items: Lieu[], f: LieuFilter, now: Date): Lieu[] {
  return items.filter((l) =>
    (!f.type || l.type === f.type) &&
    (!f.zone || l.zone_id === f.zone) &&
    (!f.tarif || l.tarif_saisonnier) &&
    (!f.ouvert || statut(l.horaires, now).etat === 'ouvert'));
}

/** Onglet « Bons plans » : carte plein écran, liste dépliable en dessous, filtres, « Me localiser ». */
export function LieuxPage() {
  const { t, i18n } = useTranslation();
  const { api, profile, canPublish } = useSession();
  const [sp, setSp] = useSearchParams();
  const f = readLieuFilter(sp);
  const now = useMinute();
  const [geo, locate] = useGeoloc();
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState<'type' | 'zone' | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [sort, setSort] = useState<'nom' | 'proche'>('nom');

  useEffect(() => {
    let alive = true;
    setLoad({ status: 'loading' });
    api.lieux().then((items) => alive && setLoad({ status: 'ready', items })).catch(() => alive && setLoad({ status: 'error' }));
    return () => { alive = false; };
  }, [api, attempt]);

  // Une fois localisé, la liste passe d'elle-même au tri « Les plus proches ».
  useEffect(() => { if (geo.pos) setSort('proche'); }, [geo.pos]);

  const set = (patch: Partial<LieuFilter>) => setSp(writeLieuFilter({ ...f, ...patch }), { replace: true });
  const nFilters = [f.type, f.zone, f.tarif, f.ouvert].filter(Boolean).length;
  const me = geo.pos;
  const list = useMemo(() => {
    if (load.status !== 'ready') return [];
    const items = filterLieux(load.items, f, now);
    if (sort === 'proche' && me) {
      return items.map((l) => ({ l, d: distanceKm(me, { lat: l.latitude, lng: l.longitude }) })).sort((a, b) => a.d - b.d).map((x) => x.l);
    }
    return [...items].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, f.type, f.zone, f.tarif, f.ouvert, now, sort, me]);
  const points: MapPoint[] = useMemo(
    () => list.map((l) => ({ id: l.id, lat: l.latitude, lng: l.longitude, type: l.type, tarif: l.tarif_saisonnier, label: l.nom })),
    [list]
  );
  const sel = selected ? list.find((l) => l.id === selected) ?? null : null;
  const far = me ? distanceKm(me, STATION) > LOIN_KM : false;
  const canPropose = !profile || canPublish;
  const selecting = !!sel && !open;

  return (
    <Screen nav wide className="lieux-screen">
      <div className="lieux-top">
        <div className="row row--between">
          <h1 className="lieux-top__title">{t('lieux.title')}</h1>
          {canPropose ? <ButtonLink to="/bons-plans/proposer" kind="secondary" size="m" inline icon="plus">{t('lieux.propose.cta')}</ButtonLink> : null}
        </div>
        <div className="scroller" role="group" aria-label={t('lieux.filter.label')}>
          <button type="button" className="selector" aria-pressed={!!f.type} onClick={() => setSheet('type')}>
            <Icon name={f.type ? LIEU_ICON[f.type] : 'list'} size={20} />{f.type ? t(`lieux.type.${f.type}`) : t('lieux.filter.type')}<Icon name="chev" size={18} stroke={2.4} />
          </button>
          <button type="button" className="selector" aria-pressed={!!f.zone} onClick={() => setSheet('zone')}>
            <Icon name="pin" size={20} />{f.zone ? t(`zone.${f.zone}`) : t('lieux.filter.zone')}<Icon name="chev" size={18} stroke={2.4} />
          </button>
          <button type="button" className="chip" aria-pressed={f.tarif} onClick={() => set({ tarif: !f.tarif })}>
            <Icon name="percent" size={18} stroke={2.4} />{t('lieux.filter.tarif')}
          </button>
          <button type="button" className="chip" aria-pressed={f.ouvert} onClick={() => set({ ouvert: !f.ouvert })}>
            <Icon name="clock" size={18} stroke={2.4} />{t('lieux.filter.ouvert')}
          </button>
        </div>
      </div>

      <div className="lieux-stage">
        <MapView
          className="lieux-map" label={t('lieux.map.label')} points={points} me={far ? null : me}
          selected={selected} onSelect={(id) => { setSelected(id); setOpen(false); }}
          onBackgroundClick={() => setSelected(null)} selectedOffset={SEL_CARD_PX}
        />
        <button type="button" className="map-btn lieux-locate" onClick={locate} aria-busy={geo.status === 'locating' || undefined}>
          <Icon name={geo.status === 'locating' ? 'spinner' : 'locate'} size={22} className={geo.status === 'locating' ? 'spin' : undefined} />
          {geo.status === 'locating' ? t('lieux.locate.locating') : t('lieux.locate.cta')}
        </button>

        <section className="lieux-panel" data-open={open} data-sel={selecting} aria-label={t('lieux.list.label')}>
          {selecting && sel ? (
            // Lieu choisi sur la carte : une carte compacte remplace l'en-tête du panneau (la carte reste visible).
            <div className="lieux-panel__sel">
              <LieuRow l={sel} now={now} me={me} compact />
              <IconButton icon="x" label={t('lieux.map.closeSel')} onClick={() => setSelected(null)} />
            </div>
          ) : (
          <>
          <button type="button" className="lieux-panel__toggle" aria-expanded={open} aria-controls="lieux-list" onClick={() => setOpen(!open)}>
            <span className="lieux-panel__grip" aria-hidden="true" />
            <span className="lieux-panel__count">{load.status === 'ready' ? t('lieux.count', { count: list.length }) : t('common.loading')}</span>
            <span className="lieux-panel__action">{open ? t('lieux.list.showMap') : t('lieux.list.show')}<Icon name={open ? 'chev' : 'chevU'} size={20} stroke={2.4} /></span>
          </button>

          <div className="lieux-panel__msgs" aria-live="polite">
            {geo.status === 'denied' ? <Banner kind="warning">{t('lieux.locate.denied')}</Banner> : null}
            {geo.status === 'unavailable' ? <Banner kind="warning">{t('lieux.locate.unavailable')}</Banner> : null}
            {me && far ? <Banner kind="info">{t('lieux.locate.far', { distance: formatDistance(distanceKm(me, STATION), i18n.language) })}</Banner> : null}
          </div>
          </>
          )}

          <div id="lieux-list" className="lieux-panel__list" hidden={!open}>
            {me ? (
              <div className="row" role="group" aria-label={t('lieux.sort.label')}>
                <button type="button" className="chip" aria-pressed={sort === 'proche'} onClick={() => setSort('proche')}>{t('lieux.sort.near')}</button>
                <button type="button" className="chip" aria-pressed={sort === 'nom'} onClick={() => setSort('nom')}>{t('lieux.sort.name')}</button>
              </div>
            ) : null}
            {load.status === 'loading' ? (
              <div className="stack" role="status"><span className="sr-only">{t('common.loading')}</span><Skeleton width="80%" height={56} /><Skeleton width="70%" height={56} /></div>
            ) : load.status === 'error' ? (
              <Banner kind="danger" action={<button type="button" className="banner__action" onClick={() => setAttempt((x) => x + 1)}>{t('common.retry')}</button>}>{t('lieux.error')}</Banner>
            ) : list.length === 0 ? (
              <EmptyState title={t('lieux.empty.title')} text={nFilters ? t('lieux.empty.filtered') : t('lieux.empty.text')}>
                {nFilters ? <button type="button" className="btn btn--secondary btn--m" onClick={() => setSp(new URLSearchParams(), { replace: true })}>{t('common.clearFilters')}</button> : null}
              </EmptyState>
            ) : (
              <ul className="plain-list lieux-list">
                {list.map((l) => <li key={l.id}><LieuRow l={l} now={now} me={me} /></li>)}
              </ul>
            )}
          </div>
        </section>
      </div>

      {sheet === 'type' ? (
        <Sheet title={t('lieux.filter.type')} onClose={() => setSheet(null)}>
          <div>
            <button type="button" className="list-row" aria-pressed={!f.type} onClick={() => { set({ type: null }); setSheet(null); }}>
              <span className="list-row__text"><span className="list-row__label">{t('lieux.type.all')}</span></span>{!f.type ? <Icon name="check" size={22} /> : null}
            </button>
            {LIEU_TYPES.map((ty) => (
              <button key={ty} type="button" className="list-row" aria-pressed={f.type === ty} onClick={() => { set({ type: ty }); setSheet(null); }}>
                <span className={`lieu-pin lieu-pin--${ty}`} aria-hidden="true"><Icon name={LIEU_ICON[ty]} size={20} /></span>
                <span className="list-row__text"><span className="list-row__label">{t(`lieux.type.${ty}`)}</span></span>{f.type === ty ? <Icon name="check" size={22} /> : null}
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}
      {sheet === 'zone' ? <ZonePicker value={f.zone} allowAll title={t('lieux.filter.zone')} onPick={(z) => set({ zone: z })} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}
