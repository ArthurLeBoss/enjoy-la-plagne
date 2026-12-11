import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Banner } from '../../ui/primitives';
import { Checkbox, SelectField, TextArea, TextField, Toggle } from '../../ui/forms';
import { ZONE_IDS, type ZoneId } from '../../domain/catalog';
import { LIEU_TYPES, type Lieu, type LieuType, type NewLieu } from '../../data/types';
import type { Horaires } from '../../lib/horaires';
import { MapView } from './MapView';
import { HoursEditor, EMPTY_WEEK, horairesValides } from './HoursEditor';
import { inBounds, type Pos } from './geo';
import { useGeoloc } from './parts';

export type LieuDraft = {
  nom: string; type: LieuType; zone_id: ZoneId | ''; pos: Pos | null; description: string; lien: string; acces: string;
  horaires: Horaires | null; horaires_note: string; tarif_saisonnier: boolean; detail_tarif: string;
};
export type DraftErrors = Partial<Record<'nom' | 'zone' | 'pos' | 'lien' | 'horaires' | 'detail', string>>;

export const emptyDraft = (zone: ZoneId | '' = ''): LieuDraft => ({
  nom: '', type: 'bar', zone_id: zone, pos: null, description: '', lien: '', acces: '', horaires: null, horaires_note: '', tarif_saisonnier: false, detail_tarif: ''
});
export const draftFromLieu = (l: Lieu): LieuDraft => ({
  nom: l.nom, type: l.type, zone_id: l.zone_id as ZoneId, pos: { lat: l.latitude, lng: l.longitude }, description: l.description ?? '', lien: l.lien ?? '',
  acces: l.acces ?? '', horaires: l.horaires, horaires_note: l.horaires_note ?? '', tarif_saisonnier: l.tarif_saisonnier, detail_tarif: l.detail_tarif ?? ''
});

/** Mêmes limites que la base (la base reste seule juge). */
export function validateDraft(d: LieuDraft, t: (k: string) => string): DraftErrors {
  const e: DraftErrors = {};
  if (d.nom.trim().length < 2) e.nom = t('lieux.form.error.nom');
  if (!d.zone_id) e.zone = t('lieux.form.error.zone');
  if (!d.pos) e.pos = t('lieux.form.error.pos');
  else if (!inBounds(d.pos)) e.pos = t('lieux.form.error.posOut');
  if (d.lien.trim() && !/^https:\/\/\S+$/.test(d.lien.trim())) e.lien = t('lieux.form.error.lien');
  if (d.horaires && !horairesValides(d.horaires)) e.horaires = t('lieux.hours.invalid');
  if (d.detail_tarif.length > 80) e.detail = t('lieux.form.error.detail');
  return e;
}

export function draftToNew(d: LieuDraft): NewLieu {
  const opt = (s: string) => s.trim() || null;
  return {
    nom: d.nom.trim(), type: d.type, zone_id: d.zone_id as ZoneId, latitude: Math.round((d.pos as Pos).lat * 1e6) / 1e6, longitude: Math.round((d.pos as Pos).lng * 1e6) / 1e6,
    description: opt(d.description), lien: opt(d.lien), acces: opt(d.acces), horaires: d.horaires, horaires_note: opt(d.horaires_note)
  };
}

/**
 * Champs d'un lieu. `admin` ajoute la case « Tarif saisonnier » et son détail :
 * ces deux champs ne sont jamais montrés aux autres comptes (et la base les refuse).
 */
export function LieuFields({ d, set, errors, admin }: { d: LieuDraft; set: (p: Partial<LieuDraft>) => void; errors: DraftErrors; admin?: boolean }) {
  const { t } = useTranslation();
  const center = useRef<(() => Pos) | null>(null);
  const [geo, locate] = useGeoloc();
  const [usedGeo, setUsedGeo] = useState(false);
  const [geoOut, setGeoOut] = useState(false);
  const setRef = useRef(set);
  setRef.current = set;
  // « Utiliser ma position » : la position sert seulement à placer le point, dans le navigateur.
  useEffect(() => {
    if (!usedGeo || geo.status !== 'ok' || !geo.pos) return;
    setUsedGeo(false);
    setGeoOut(!inBounds(geo.pos));
    if (inBounds(geo.pos)) setRef.current({ pos: geo.pos });
  }, [usedGeo, geo]);
  return (
    <>
      <TextField label={t('lieux.form.nom')} value={d.nom} onChange={(e) => set({ nom: e.target.value })} maxLength={60} required error={errors.nom} />
      <SelectField label={t('lieux.form.type')} value={d.type} onChange={(v) => set({ type: v as LieuType })} options={LIEU_TYPES.map((x) => ({ value: x, label: t(`lieux.type.${x}`) }))} />
      <SelectField label={t('lieux.form.zone')} value={d.zone_id} error={errors.zone} onChange={(v) => set({ zone_id: v as ZoneId })}
        options={[{ value: '', label: t('lieux.form.zonePick') }, ...ZONE_IDS.map((z) => ({ value: z, label: t(`zone.${z}`) }))]} />

      <div className="field">
        <span className="field__label" id="lieu-pos-label">{t('lieux.form.pos')}</span>
        <span className="field__help">{t('lieux.form.posHelp')}</span>
        <MapView className="map--pick" label={t('lieux.form.posMap')} pick={d.pos} onPick={(p) => set({ pos: p })} centerRef={center} />
        <div className="row row--wrap">
          <button type="button" className="link-btn" onClick={() => { const c = center.current?.(); if (c) set({ pos: c }); }}>{t('lieux.form.posCenter')}</button>
          <button type="button" className="link-btn" onClick={() => { setUsedGeo(true); locate(); }}>{t('lieux.form.posMe')}</button>
        </div>
        {d.pos ? <span className="small muted" aria-live="polite">{t('lieux.form.posSet')}</span> : null}
        {errors.pos ? <span role="alert" className="field__error">{errors.pos}</span> : null}
        {geoOut ? <span role="alert" className="field__error">{t('lieux.form.error.posOut')}</span> : null}
        {usedGeo && geo.status === 'denied' ? <span role="alert" className="field__error">{t('lieux.locate.denied')}</span> : null}
      </div>

      <TextArea label={t('lieux.form.description')} optional value={d.description} onChange={(e) => set({ description: e.target.value })} maxLength={200} counter={`${d.description.length}/200`} />
      <TextField label={t('lieux.form.lien')} optional type="url" inputMode="url" value={d.lien} onChange={(e) => set({ lien: e.target.value })} maxLength={300} error={errors.lien} />
      <TextField label={t('lieux.form.acces')} optional help={t('lieux.form.accesHelp')} value={d.acces} onChange={(e) => set({ acces: e.target.value })} maxLength={120} />

      <Toggle label={t('lieux.form.hours')} help={t('lieux.form.hoursHelp')} checked={!!d.horaires} onChange={(v) => set({ horaires: v ? EMPTY_WEEK().map(() => [['09:00', '18:00']]) : null })} />
      {d.horaires ? <HoursEditor value={d.horaires} onChange={(h) => set({ horaires: h })} /> : null}
      {errors.horaires ? <Banner kind="danger">{errors.horaires}</Banner> : null}
      <TextField label={t('lieux.form.hoursNote')} optional help={t('lieux.form.hoursNoteHelp')} value={d.horaires_note} onChange={(e) => set({ horaires_note: e.target.value })} maxLength={120} />

      {admin ? (
        <div className="card stack stack--s">
          <Checkbox label={t('lieux.form.tarif')} checked={d.tarif_saisonnier} onChange={(v) => set({ tarif_saisonnier: v })} />
          <TextField label={t('lieux.form.detail')} optional help={t('lieux.form.detailHelp')} value={d.detail_tarif} onChange={(e) => set({ detail_tarif: e.target.value })} maxLength={80} counter={`${d.detail_tarif.length}/80`} error={errors.detail} />
        </div>
      ) : null}
    </>
  );
}
