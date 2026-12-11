import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { SectionTitle } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import type { Lieu } from '../../data/types';
import { GoButton, OpenBadge, TarifBadge } from './parts';
import { LIEU_ICON } from './icons';

/** Activité liée à un lieu : nom cliquable vers la fiche, tarif, ouvert ou fermé à l'heure de la sortie, « Y aller ». */
export function LinkedLieu({ lieuId, startsAt }: { lieuId: string; startsAt: string }) {
  const { t } = useTranslation();
  const { api } = useSession();
  const [lieu, setLieu] = useState<Lieu | null>(null);
  useEffect(() => {
    let alive = true;
    api.lieu(lieuId).then((l) => alive && setLieu(l && l.statut === 'publie' ? l : null)).catch(() => undefined);
    return () => { alive = false; };
  }, [api, lieuId]);
  if (!lieu) return null;
  return (
    <section className="card stack stack--s" aria-labelledby="linked-lieu">
      <SectionTitle as="h3"><span id="linked-lieu">{t('idees.linked.title')}</span></SectionTitle>
      <Link to={`/bons-plans/${lieu.id}`} className="lieu-row">
        <span className={`lieu-pin lieu-pin--${lieu.type}`} aria-hidden="true"><Icon name={LIEU_ICON[lieu.type]} size={20} /></span>
        <span className="lieu-row__main">
          <span className="lieu-row__name">{lieu.nom}</span>
          <span className="lieu-row__meta">{t(`lieux.type.${lieu.type}`)} · {t(`zone.${lieu.zone_id}`)}</span>
        </span>
        <Icon name="chevR" size={20} />
      </Link>
      {lieu.horaires ? (
        <span className="row row--wrap"><span className="small">{t('idees.linked.atStart')}</span><OpenBadge horaires={lieu.horaires} now={new Date(startsAt)} compact /></span>
      ) : null}
      {lieu.tarif_saisonnier ? <span><TarifBadge detail={lieu.detail_tarif} /></span> : null}
      <GoButton lieu={lieu} size="m" />
    </section>
  );
}
