import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../../ui/layout';
import { Banner, Button, CategoryTile, IconButton } from '../../ui/primitives';
import { SelectField, TextField, Toggle } from '../../ui/forms';
import { useSession } from '../../session/SessionProvider';
import { useCategories } from '../../domain/categories';
import { useShell } from '../../app/Shell';
import { toApiError } from '../../data/api';
import type { CategoryRow } from '../../data/types';
import type { IconName } from '../../ui/icon-paths';

/** Icônes proposées pour une nouvelle catégorie (Lucide, déjà dans l'app). Sans icône : icône générique. */
const ICONS: IconName[] = ['tag', 'ski', 'sport', 'bar', 'soiree', 'heart', 'bus', 'briefcase', 'bag', 'home', 'map', 'users', 'globe', 'bell'];

export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
}

/** V1.5 · J10 : catégories gérées par un admin (nom FR et EN, icône, ordre, active ou non). */
export function CategoriesAdmin() {
  const { t } = useTranslation();
  const s = useSession();
  const cats = useCategories();
  const { toast } = useShell();
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [edit, setEdit] = useState<(Partial<CategoryRow> & { isNew: boolean }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => void s.api.categories().then(setRows).catch(() => undefined);
  useEffect(load, [s.api]);

  async function save(row: Omit<CategoryRow, 'builtin'>, isNew: boolean) {
    setError(null);
    try {
      await s.api.saveCategory(row, isNew);
      toast('admin.categories.saved');
      load();
      cats.reload();
    } catch (e) {
      setError(t(`errors.${toApiError(e).code}`, { defaultValue: t('errors.unknown') }));
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!edit?.name_fr?.trim() || !edit.name_en?.trim()) return;
    const id = edit.isNew ? slugify(edit.name_fr) : (edit.id as string);
    if (id.length < 2) return;
    const row = { id, name_fr: edit.name_fr.trim(), name_en: edit.name_en.trim(), icon: edit.icon ?? 'tag', sort: edit.sort ?? 50, active: edit.active ?? true };
    const isNew = edit.isNew;
    setEdit(null);
    void save(row, isNew);
  }

  return (
    <div className="stack">
      {error ? <Banner kind="danger">{error}</Banner> : null}
      {s.isAdmin ? <Button kind="primary" icon="plus" onClick={() => setEdit({ isNew: true, icon: 'tag', active: true, sort: 50 })}>{t('admin.categories.add')}</Button> : <Banner kind="info">{t('admin.categories.adminOnly')}</Banner>}
      {rows.map((r) => (
        <div key={r.id} className="list-row">
          <CategoryTile cat={r.id} />
          <span className="list-row__text">
            <span className="list-row__label">{r.name_fr} · {r.name_en}</span>
            <span className="list-row__help">{r.active ? t('admin.categories.active') : t('admin.categories.inactive')}</span>
          </span>
          {s.isAdmin ? <IconButton icon="edit" label={`${t('common.edit')} ${r.name_fr}`} onClick={() => setEdit({ ...r, isNew: false })} /> : null}
        </div>
      ))}
      {edit ? (
        <Sheet title={edit.isNew ? t('admin.categories.add') : t('common.edit')} onClose={() => setEdit(null)}>
          <form className="stack" onSubmit={submit}>
            <TextField label={t('admin.categories.nameFr')} value={edit.name_fr ?? ''} onChange={(e) => setEdit({ ...edit, name_fr: e.target.value })} maxLength={30} required />
            <TextField label={t('admin.categories.nameEn')} value={edit.name_en ?? ''} onChange={(e) => setEdit({ ...edit, name_en: e.target.value })} maxLength={30} required />
            <SelectField label={t('admin.categories.icon')} value={edit.icon ?? 'tag'} onChange={(v) => setEdit({ ...edit, icon: v })} options={ICONS.map((i) => ({ value: i, label: i }))} />
            <TextField type="number" label={t('admin.categories.sort')} value={String(edit.sort ?? 50)} onChange={(e) => setEdit({ ...edit, sort: Number(e.target.value) || 0 })} min={0} max={999} />
            <Toggle label={t('admin.categories.active')} help={t('admin.categories.activeHelp')} checked={edit.active ?? true} onChange={(v) => setEdit({ ...edit, active: v })} />
            <Button type="submit" kind="primary">{t('common.save')}</Button>
          </form>
        </Sheet>
      ) : null}
    </div>
  );
}
