import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, Button, ButtonLink, EmptyState, SectionTitle, Tag } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useRequireAccount, useSession } from '../../session/SessionProvider';
import { ReportSheet } from '../moderation/ReportSheet';
import type { Activity, Lieu } from '../../data/types';
import { isEnabled } from '../../flags';
import { ActivityCard } from '../activities/ActivityCard';
import { GoButton, HoursTable, OpenBadge, TarifBadge, useGeoloc, useMinute } from './parts';
import { distanceKm, formatDistance } from './geo';

/** Fiche d'un lieu : statut en direct, tarif saisonnier, horaires de la semaine, accès, « Y aller ». */
export function LieuPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const { api } = useSession();
  const requireAccount = useRequireAccount();
  const now = useMinute();
  const [geo] = useGeoloc();
  const [lieu, setLieu] = useState<Lieu | null | undefined>(undefined);
  const [report, setReport] = useState(false);
  const [next, setNext] = useState<Activity[]>([]);
  const withIdees = isEnabled('idees');
  useEffect(() => {
    if (!withIdees) return;
    let alive = true;
    api.activitiesAtLieu(id).then((x) => alive && setNext(x)).catch(() => undefined);
    return () => { alive = false; };
  }, [api, id, withIdees]);

  useEffect(() => {
    let alive = true;
    api.lieu(id).then((l) => alive && setLieu(l)).catch(() => alive && setLieu(null));
    return () => { alive = false; };
  }, [api, id]);

  const back = <BackButton to="/bons-plans" label={t('lieux.title')} />;
  if (lieu === undefined) return <Screen><Header back={back} title={t('common.loading')} size="m" /></Screen>;
  if (lieu === null) {
    return (
      <Screen>
        <Header back={back} title={t('lieux.missing.title')} size="m" />
        <div className="screen__body"><EmptyState title={t('lieux.missing.title')} text={t('lieux.missing.text')} /></div>
      </Screen>
    );
  }
  const km = geo.pos ? distanceKm(geo.pos, { lat: lieu.latitude, lng: lieu.longitude }) : null;
  return (
    <Screen>
      <Header
        back={back}
        over={<><Icon name="pin" size={18} stroke={2.6} />{t(`zone.${lieu.zone_id}`)}</>}
        title={lieu.nom}
        sub={[t(`lieux.type.${lieu.type}`), km !== null ? t('lieux.distance', { distance: formatDistance(km, i18n.language) }) : null].filter(Boolean).join(' · ')}
      />
      <div className="screen__body">
        {lieu.statut !== 'publie' ? <Banner kind="info">{t(`lieux.statut.${lieu.statut}`)}</Banner> : null}
        <div className="row row--wrap">
          <OpenBadge horaires={lieu.horaires} now={now} />
          {lieu.tarif_saisonnier ? <TarifBadge detail={lieu.detail_tarif} /> : null}
        </div>
        {lieu.description ? <p>{lieu.description}</p> : null}

        <div className="stack stack--s">
          <GoButton lieu={lieu} />
          {lieu.acces ? <p className="lieu-acces"><Icon name="info" size={20} /><span><b>{t('lieux.acces')}</b> : {lieu.acces}</span></p> : null}
        </div>

        <section className="stack stack--s" aria-labelledby="lieu-hours">
          <SectionTitle><span id="lieu-hours">{t('lieux.hours.title')}</span></SectionTitle>
          {lieu.horaires ? <HoursTable horaires={lieu.horaires} now={now} /> : <p className="muted">{t('lieux.hours.unknown')}</p>}
          {lieu.horaires_note ? <p className="small"><Tag kind="waiting" label={t('lieux.hours.note')} /> {lieu.horaires_note}</p> : null}
        </section>

        {withIdees && lieu.statut === 'publie' ? (
          <section className="stack stack--s" aria-labelledby="lieu-next">
            <SectionTitle><span id="lieu-next">{t('idees.atLieu.title')}</span></SectionTitle>
            {next.length ? next.map((a) => <ActivityCard key={a.id} a={a} />) : <p className="muted">{t('idees.atLieu.none')}</p>}
            <ButtonLink to={`/activites/nouvelle?lieu=${lieu.id}`} kind="secondary" icon="plus">{t('idees.atLieu.cta')}</ButtonLink>
          </section>
        ) : null}

        {lieu.lien ? (
          <a className="list-row" href={lieu.lien} target="_blank" rel="noopener noreferrer">
            <Icon name="link" size={22} />
            <span className="list-row__text"><span className="list-row__label">{t('lieux.link')}</span><span className="list-row__help">{new URL(lieu.lien).hostname}</span></span>
            <Icon name="ext" size={20} />
          </a>
        ) : null}

        <Button kind="ghost" size="m" icon="flag" onClick={() => requireAccount(() => setReport(true))}>{t('lieux.report')}</Button>
      </div>
      {report ? <ReportSheet type="lieu" id={lieu.id} title={t('lieux.report')} onClose={() => setReport(false)} /> : null}
    </Screen>
  );
}
