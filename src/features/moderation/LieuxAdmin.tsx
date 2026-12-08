import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Sheet } from '../../ui/layout';
import { Banner, Button, EmptyState, Tag } from '../../ui/primitives';
import { useSession } from '../../session/SessionProvider';
import { useShell } from '../../app/Shell';
import { toApiError } from '../../data/api';
import type { Lieu, LieuStatut } from '../../data/types';
import { LieuFields, draftFromLieu, draftToNew, emptyDraft, validateDraft, type DraftErrors, type LieuDraft } from '../lieux/LieuForm';
import { TarifBadge } from '../lieux/parts';

type Edit = { id: string | null; d: LieuDraft };

/** Admin · Lieux : valider, modifier (tarif, détail, horaires), masquer, supprimer. */
export function LieuxAdmin() {
  const { t } = useTranslation();
  const { api } = useSession();
  const { toast } = useShell();
  const [items, setItems] = useState<Lieu[] | null>(null);
  const [view, setView] = useState<LieuStatut>('propose');
  const [edit, setEdit] = useState<Edit | null>(null);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [confirm, setConfirm] = useState<Lieu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.lieuxAdmin().then(setItems).catch(() => setError(t('errors.not_allowed'))), [api, t]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, okKey: string) {
    setError(null);
    try {
      await fn();
      toast(okKey);
      await load();
    } catch (e) {
      const code = toApiError(e).code;
      setError(code === 'duplicate' ? t('lieux.propose.duplicate') : t(`errors.${code}`, { defaultValue: t('errors.unknown') }));
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const errs = validateDraft(edit.d, t);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const base = draftToNew(edit.d);
    const tarif = { tarif_saisonnier: edit.d.tarif_saisonnier, detail_tarif: edit.d.detail_tarif.trim() || null };
    const id = edit.id;
    setBusy(true);
    await run(async () => {
      if (id) await api.saveLieu(id, { ...base, ...tarif });
      else {
        // Un lieu ajouté par un admin est publié tout de suite.
        const nid = await api.proposerLieu(base);
        await api.saveLieu(nid, { ...tarif, statut: 'publie' });
      }
      setEdit(null);
    }, 'admin.lieux.saved');
    setBusy(false);
  }

  const counts = { propose: 0, publie: 0, masque: 0 } as Record<LieuStatut, number>;
  for (const l of items ?? []) counts[l.statut] += 1;
  const list = (items ?? []).filter((l) => l.statut === view).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

  return (
    <div className="stack">
      <Button kind="primary" icon="plus" onClick={() => { setErrors({}); setEdit({ id: null, d: emptyDraft() }); }}>{t('admin.lieux.add')}</Button>
      <div className="scroller" role="group" aria-label={t('admin.lieux.filter')}>
        {(['propose', 'publie', 'masque'] as const).map((v) => (
          <button key={v} type="button" className="chip" aria-pressed={view === v} onClick={() => setView(v)}>{t(`admin.lieux.view.${v}`)} · {counts[v]}</button>
        ))}
      </div>
      {error ? <Banner kind="danger">{error}</Banner> : null}
      {items === null ? <p role="status">{t('common.loading')}</p> : list.length === 0 ? (
        <EmptyState title={t(`admin.lieux.empty.${view}`)} />
      ) : list.map((l) => (
        <article key={l.id} className="card">
          <div className="row row--between">
            <Link to={`/bons-plans/${l.id}`} className="bold">{l.nom}</Link>
            {l.statut === 'propose' ? <Tag kind="waiting" label={t('admin.lieux.view.propose')} /> : null}
          </div>
          <span className="small muted">{t(`lieux.type.${l.type}`)} · {t(`zone.${l.zone_id}`)}{l.horaires ? '' : ` · ${t('lieux.hours.unknown')}`}</span>
          {l.tarif_saisonnier ? <span><TarifBadge detail={l.detail_tarif} /></span> : null}
          {l.description ? <span className="small">{l.description}</span> : null}
          <div className="admin-actions">
            {l.statut !== 'publie' ? <Button kind="primary" size="m" icon="check" onClick={() => run(() => api.saveLieu(l.id, { statut: 'publie' }), 'admin.lieux.published')}>{l.statut === 'propose' ? t('admin.lieux.publish') : t('admin.action.unhide')}</Button> : null}
            <Button kind="secondary" size="m" icon="edit" onClick={() => { setErrors({}); setEdit({ id: l.id, d: draftFromLieu(l) }); }}>{t('common.edit')}</Button>
            {l.statut === 'publie' ? <Button kind="secondary" size="m" icon="eyeOff" onClick={() => run(() => api.saveLieu(l.id, { statut: 'masque' }), 'admin.done.hide')}>{t('admin.action.hide')}</Button> : null}
            <Button kind="danger" size="m" icon="trash" onClick={() => setConfirm(l)}>{t('admin.action.delete')}</Button>
          </div>
        </article>
      ))}

      {edit ? (
        <Sheet title={edit.id ? t('admin.lieux.edit', { nom: edit.d.nom }) : t('admin.lieux.add')} onClose={() => setEdit(null)}>
          <form className="stack" onSubmit={save} noValidate>
            <LieuFields admin d={edit.d} set={(p) => setEdit((x) => (x ? { ...x, d: { ...x.d, ...p } } : x))} errors={errors} />
            <Button type="submit" kind="primary" loading={busy}>{t('common.save')}</Button>
          </form>
        </Sheet>
      ) : null}
      {confirm ? (
        <Sheet title={t('admin.lieux.deleteTitle', { nom: confirm.nom })} onClose={() => setConfirm(null)}>
          <p>{t('admin.lieux.deleteText')}</p>
          <Button kind="dangerFill" icon="trash" onClick={() => { const c = confirm; setConfirm(null); void run(() => api.deleteLieu(c.id), 'admin.done.delete'); }}>{t('admin.action.delete')}</Button>
          <Button kind="ghost" size="m" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
        </Sheet>
      ) : null}
    </div>
  );
}
