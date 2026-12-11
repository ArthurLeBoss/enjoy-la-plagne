import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, ButtonLink, EmptyState, Skeleton } from '../../ui/primitives';
import { Icon, type IconName } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { isEnabled } from '../../flags';
import { ZonePicker } from '../zones/ZonePicker';
import { isZoneId, type ZoneId } from '../../domain/catalog';
import { storedZone } from '../activities/filters';
import { IDEE_CATEGORIES, type Idee, type IdeeCategorie, type Lieu } from '../../data/types';
import { LieuRow, useGeoloc, useMinute } from '../lieux/parts';
import { filterIdees, lieuxForIdee, sortIdees, type Moment } from './logic';

const CAT_ICON: Record<IdeeCategorie, IconName> = { ski: 'ski', sport: 'sport', bar: 'bar', soiree: 'soiree', resto: 'utensils', balade: 'mountain', autre: 'dots' };
const MOMENTS: Moment[] = ['aujourdhui', 'soir', 'weekend'];

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; idees: Idee[]; lieux: Lieu[] };

/** Idées d'activités selon la zone : cartes, lieux suggérés (tarif d'abord), « Organiser ça ». */
export function IdeesPage() {
  const { t } = useTranslation();
  const { api, profile } = useSession();
  const [sp, setSp] = useSearchParams();
  const now = useMinute();
  const [geo] = useGeoloc();
  const withLieux = isEnabled('bonsPlans');
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [picker, setPicker] = useState(false);

  const zp = sp.get('zone');
  const zone: ZoneId | null = zp === 'toutes' ? null : isZoneId(zp) ? zp : ((profile?.zone_id as ZoneId | undefined) ?? storedZone());
  const categorie = (IDEE_CATEGORIES as readonly string[]).includes(sp.get('cat') ?? '') ? (sp.get('cat') as IdeeCategorie) : null;
  const moment = (MOMENTS as string[]).includes(sp.get('moment') ?? '') ? (sp.get('moment') as Moment) : null;
  const tarif = sp.get('tarif') === '1';
  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp);
    if (v === null) n.delete(k); else n.set(k, v);
    setSp(n, { replace: true });
  };

  useEffect(() => {
    let alive = true;
    setLoad({ status: 'loading' });
    Promise.all([api.idees(), withLieux ? api.lieux() : Promise.resolve([] as Lieu[])])
      .then(([idees, lieux]) => alive && setLoad({ status: 'ready', idees, lieux }))
      .catch(() => alive && setLoad({ status: 'error' }));
    return () => { alive = false; };
  }, [api, withLieux, attempt]);

  const list = useMemo(
    () => (load.status === 'ready' ? sortIdees(filterIdees(load.idees, { zone, categorie, moment, tarif }, load.lieux), zone) : []),
    [load, zone, categorie, moment, tarif]
  );

  const organise = (i: Idee, first: Lieu | undefined) => {
    const q = new URLSearchParams({ idee: i.id });
    if (zone) q.set('zone', zone);
    if (first) { q.set('lieu', first.id); q.set('zone', first.zone_id); }
    return `/activites/nouvelle?${q.toString()}`;
  };

  return (
    <Screen>
      <Header back={<BackButton />} title={t('idees.title')} sub={t('idees.sub')} size="m" />
      <div className="screen__body">
        <div className="scroller">
          <button type="button" className="selector" aria-pressed={true} onClick={() => setPicker(true)}>
            <Icon name="pin" size={20} />{zone ? t(`zone.${zone}`) : t('zone.all')}<Icon name="chev" size={18} stroke={2.4} />
          </button>
          {withLieux ? (
            <button type="button" className="chip" aria-pressed={tarif} onClick={() => set('tarif', tarif ? null : '1')}>
              <Icon name="percent" size={18} stroke={2.4} />{t('lieux.filter.tarif')}
            </button>
          ) : null}
        </div>
        <div className="scroller" role="group" aria-label={t('idees.filter.moment')}>
          {MOMENTS.map((m) => (
            <button key={m} type="button" className="chip" aria-pressed={moment === m} onClick={() => set('moment', moment === m ? null : m)}>{t(`idees.moment.${m}`)}</button>
          ))}
        </div>
        <div className="scroller" role="group" aria-label={t('idees.filter.categorie')}>
          {IDEE_CATEGORIES.map((c) => (
            <button key={c} type="button" className="chip chip--lead" aria-pressed={categorie === c} onClick={() => set('cat', categorie === c ? null : c)}>
              <Icon name={CAT_ICON[c]} size={20} />{t(`idees.cat.${c}`)}
            </button>
          ))}
        </div>

        {load.status === 'loading' ? (
          <div className="stack" role="status"><span className="sr-only">{t('common.loading')}</span><Skeleton width="100%" height={140} /><Skeleton width="100%" height={140} /></div>
        ) : load.status === 'error' ? (
          <Banner kind="danger" action={<button type="button" className="banner__action" onClick={() => setAttempt((x) => x + 1)}>{t('common.retry')}</button>}>{t('idees.error')}</Banner>
        ) : list.length === 0 ? (
          <EmptyState title={t('idees.empty.title')} text={t('idees.empty.text')}>
            <ButtonLink to="/activites/nouvelle" kind="primary" icon="plus">{t('idees.empty.cta')}</ButtonLink>
          </EmptyState>
        ) : (
          <ul className="plain-list stack">
            {list.map((i) => {
              const lieux = withLieux ? lieuxForIdee(i, load.lieux, zone, geo.pos) : [];
              const shown = (tarif ? lieux.filter((l) => l.tarif_saisonnier) : lieux).slice(0, 3);
              return (
                <li key={i.id}>
                  <article className="card idee-card" aria-labelledby={`idee-${i.id}`}>
                    <div className="row row--between">
                      <span className="tag tag--ended"><Icon name={CAT_ICON[i.categorie]} size={16} stroke={2.6} />{t(`idees.cat.${i.categorie}`)}</span>
                      {i.moment !== 'indifferent' ? <span className="small muted">{t(`idees.when.${i.moment}`)}</span> : null}
                    </div>
                    <h2 id={`idee-${i.id}`} className="idee-card__title">{i.titre}</h2>
                    <p>{i.description}</p>
                    {shown.length ? (
                      <div>
                        <p className="small bold">{t('idees.lieux', { count: shown.length })}</p>
                        <ul className="plain-list">{shown.map((l) => <li key={l.id}><LieuRow l={l} now={now} me={geo.pos} compact /></li>)}</ul>
                      </div>
                    ) : null}
                    <ButtonLink to={organise(i, shown[0])} kind="primary" icon="plus">{t('idees.cta')}</ButtonLink>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {picker ? <ZonePicker value={zone} allowAll onPick={(z) => set('zone', z ?? 'toutes')} onClose={() => setPicker(false)} /> : null}
    </Screen>
  );
}
