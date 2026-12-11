import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../../ui/layout';
import { Button } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import type { Lieu } from '../../data/types';
import { OpenBadge, TarifBadge, useMinute } from '../lieux/parts';
import { LIEU_ICON } from '../lieux/icons';
import { lieuxForForm } from './logic';

/**
 * Champ « Lieu de la station » du formulaire de création : lieux publiés de la zone d'abord,
 * triés selon la catégorie, recherche par nom, filtre « Tarif saisonnier », et « Autre lieu » (texte libre).
 */
export function LieuChooser({ lieux, zone, category, value, onPick }: {
  lieux: Lieu[]; zone: string; category: string | null; value: Lieu | null; onPick: (l: Lieu | null) => void;
}) {
  const { t } = useTranslation();
  const now = useMinute();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [tarif, setTarif] = useState(false);
  const found = lieuxForForm(lieux, zone, category, q, tarif);

  const row = (l: Lieu) => (
    <button key={l.id} type="button" className="lieu-row lieu-row--btn" aria-pressed={value?.id === l.id} onClick={() => { onPick(l); setOpen(false); }}>
      <span className={`lieu-pin lieu-pin--${l.type}`} aria-hidden="true"><Icon name={LIEU_ICON[l.type]} size={20} /></span>
      <span className="lieu-row__main">
        <span className="lieu-row__name">{l.nom}</span>
        <span className="lieu-row__meta">{t(`lieux.type.${l.type}`)} · {t(`zone.${l.zone_id}`)}</span>
        <span className="row row--wrap"><OpenBadge horaires={l.horaires} now={now} compact />{l.tarif_saisonnier ? <TarifBadge /> : null}</span>
      </span>
      {value?.id === l.id ? <Icon name="check" size={22} /> : null}
    </button>
  );

  return (
    <div className="field">
      <span className="field__label" id="lieu-chooser-label">{t('idees.form.lieu')}</span>
      {value ? (
        <div className="card lieu-chosen" aria-labelledby="lieu-chooser-label">
          <span className="bold">{value.nom}</span>
          <span className="row row--wrap">{value.tarif_saisonnier ? <TarifBadge detail={value.detail_tarif} /> : null}</span>
          <div className="row row--wrap">
            <button type="button" className="link-btn" onClick={() => setOpen(true)}>{t('idees.form.change')}</button>
            <button type="button" className="link-btn" onClick={() => onPick(null)}>{t('idees.form.other')}</button>
          </div>
        </div>
      ) : (
        <Button kind="secondary" icon="pin" aria-describedby="lieu-chooser-help" onClick={() => setOpen(true)}>{t('idees.form.choose')}</Button>
      )}
      <span id="lieu-chooser-help" className="field__help">{t('idees.form.lieuHelp')}</span>

      {open ? (
        <Sheet title={t('idees.form.choose')} onClose={() => setOpen(false)}>
          <label className="field">
            <span className="field__label">{t('idees.form.search')}</span>
            <input className="field__control" type="search" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" className="chip" aria-pressed={tarif} onClick={() => setTarif(!tarif)}><Icon name="percent" size={18} stroke={2.4} />{t('lieux.filter.tarif')}</button>
          </div>
          <section aria-label={t(`zone.${zone}`)}>
            <p className="small bold">{t('idees.form.inZone', { zone: t(`zone.${zone}`) })}</p>
            {found.zone.length ? found.zone.map(row) : <p className="small muted">{t('idees.form.noneInZone')}</p>}
          </section>
          {found.other.length ? (
            <section aria-label={t('idees.form.otherZones')}>
              <p className="small bold">{t('idees.form.otherZones')}</p>
              {found.other.map(row)}
            </section>
          ) : null}
          <Button kind="ghost" icon="edit" onClick={() => { onPick(null); setOpen(false); }}>{t('idees.form.other')}</Button>
        </Sheet>
      ) : null}
    </div>
  );
}
