import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BackButton, Header, Screen, Sheet } from '../../ui/layout';
import { Banner, Button, EmptyState, IconButton, SectionTitle, Tag } from '../../ui/primitives';
import { SelectField, TextArea, TextField, Toggle } from '../../ui/forms';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { useShell } from '../../app/Shell';
import { QCATEGORIES, type QCategory } from '../../domain/catalog';
import { useCategories } from '../../domain/categories';
import { CategoriesAdmin } from './CategoriesAdmin';
import { LieuxAdmin } from './LieuxAdmin';
import { isEnabled } from '../../flags';
import { toApiError } from '../../data/api';
import type { BannedUser, FaqItem, QueueItem } from '../../data/types';

type Tab = 'reports' | 'faq' | 'banned' | 'categories' | 'lieux';
type Confirm = { kind: 'delete' | 'ban'; item: QueueItem } | null;

/** E16 · Admin : modérer en trois boutons (masquer, supprimer, bannir), FAQ, bannis. Le rôle est vérifié côté serveur. */
export function AdminPage() {
  const { t } = useTranslation();
  const s = useSession();
  const { toast } = useShell();
  const cats = useCategories();
  const [tab, setTab] = useState<Tab>('reports');
  const [queue, setQueue] = useState<QueueItem[] | null>(null);
  const [faq, setFaq] = useState<FaqItem[]>([]);
  const [banned, setBanned] = useState<BannedUser[]>([]);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [edit, setEdit] = useState<Partial<FaqItem> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [q, f, b] = await Promise.all([s.api.moderationQueue(), s.api.faq(), s.api.bannedUsers()]);
    setQueue(q);
    setFaq(f);
    setBanned(b);
  }, [s.api]);
  useEffect(() => { if (s.isModerator) void load().catch(() => setError(t('errors.not_allowed'))); }, [s.isModerator, load, t]);

  if (!s.isModerator) {
    return (
      <Screen>
        <Header back={<BackButton to="/profil" />} title={t('admin.title')} size="m" />
        <div className="screen__body"><Banner kind="readonly">{t('admin.forbidden')}</Banner></div>
      </Screen>
    );
  }

  async function run(fn: () => Promise<unknown>, okKey: string) {
    setError(null);
    try {
      await fn();
      toast(okKey);
      await load();
    } catch (e) {
      setError(t(`errors.${toApiError(e).code}`, { defaultValue: t('errors.unknown') }));
    }
  }

  async function saveFaq(e: FormEvent) {
    e.preventDefault();
    if (!edit?.question?.trim() || !edit.answer?.trim() || !edit.category) return;
    const item = { id: edit.id, category: edit.category, question: edit.question.trim(), answer: edit.answer.trim(), lang: edit.lang ?? 'fr', pinned: edit.pinned ?? true, sort: edit.sort ?? faq.length + 1 };
    setEdit(null);
    await run(() => s.api.saveFaq(item), 'admin.faq.saved');
  }

  const nReports = queue?.length ?? 0;
  return (
    <Screen wide>
      <Header back={<BackButton to="/profil" />} title={t('admin.title')} size="m" />
      <div className="screen__body" style={{ maxWidth: 760, width: '100%', margin: '0 auto' }}>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'reports'} onClick={() => setTab('reports')}>{t('admin.tab.reports')}{nReports ? ` · ${nReports}` : ''}</button>
          <button type="button" role="tab" aria-selected={tab === 'faq'} onClick={() => setTab('faq')}>{t('admin.tab.faq')}</button>
          <button type="button" role="tab" aria-selected={tab === 'banned'} onClick={() => setTab('banned')}>{t('admin.tab.banned')}</button>
          {cats.managed ? <button type="button" role="tab" aria-selected={tab === 'categories'} onClick={() => setTab('categories')}>{t('admin.tab.categories')}</button> : null}
          {isEnabled('bonsPlans') && s.isAdmin ? <button type="button" role="tab" aria-selected={tab === 'lieux'} onClick={() => setTab('lieux')}>{t('admin.tab.lieux')}</button> : null}
        </div>
        {error ? <Banner kind="danger">{error}</Banner> : null}

        {tab === 'reports' ? (
          queue === null ? <p role="status">{t('common.loading')}</p> : queue.length === 0 ? (
            <EmptyState title={t('admin.empty.title')} text={t('admin.empty.text')} />
          ) : queue.map((it) => (
            <article key={`${it.target_type}:${it.target_id}`} className="card">
              <div className="row row--between">
                <span className="tag tag--ended">{t(`admin.type.${it.target_type}`)}</span>
                <b className="small" style={{ color: 'var(--color-action-text)' }}>{t('admin.report.count', { count: it.reports })}</b>
              </div>
              <span className="small">{t('admin.report.reason', { reason: it.reasons.map((r) => t(`report.reason.${r}`)).join(', ') })}</span>
              <blockquote style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>« {it.excerpt ?? t('admin.report.gone')} »</blockquote>
              <span className="small muted">{[it.author, it.context ? (it.target_type === 'activity' ? cats.get(it.context).label : it.context) : null].filter(Boolean).join(' · ')}</span>
              {it.hidden ? <span><Tag kind="ended" label={t('admin.report.hidden')} /></span> : null}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
                {it.hidden
                  ? <Button kind="secondary" size="m" icon="eye" onClick={() => run(() => s.api.moderate(it.target_type, it.target_id, 'unhide'), 'admin.done.unhide')}>{t('admin.action.unhide')}</Button>
                  : <Button kind="secondary" size="m" icon="eyeOff" onClick={() => run(() => s.api.moderate(it.target_type, it.target_id, 'hide'), 'admin.done.hide')}>{t('admin.action.hide')}</Button>}
                <Button kind="danger" size="m" icon="trash" onClick={() => setConfirm({ kind: 'delete', item: it })}>{t('admin.action.delete')}</Button>
              </div>
              {s.isAdmin && it.author_id ? <Button kind="dangerFill" size="m" icon="ban" onClick={() => setConfirm({ kind: 'ban', item: it })}>{t('admin.action.ban')}</Button> : null}
              <Button kind="ghost" size="s" onClick={() => run(() => s.api.dismissReports(it.target_type, it.target_id), 'admin.done.dismiss')}>{t('admin.action.dismiss')}</Button>
            </article>
          ))
        ) : null}

        {tab === 'faq' ? (
          <>
            {s.isAdmin ? <Button kind="primary" icon="plus" onClick={() => setEdit({ category: 'transport', pinned: true, lang: 'fr' })}>{t('admin.faq.add')}</Button> : <Banner kind="info">{t('admin.faq.adminOnly')}</Banner>}
            {QCATEGORIES.map((c: QCategory) => {
              const list = faq.filter((f) => f.category === c);
              if (!list.length) return null;
              return (
                <section key={c} className="stack stack--s">
                  <SectionTitle>{t(`qcategory.${c}`)}</SectionTitle>
                  {list.map((f) => (
                    <div key={f.id} className="list-row">
                      <span className="list-row__text"><span className="list-row__label">{f.question}</span></span>
                      {f.pinned ? <Tag kind="pinned" /> : null}
                      {s.isAdmin ? (
                        <>
                          <IconButton icon="pushpin" label={f.pinned ? t('admin.faq.unpin') : t('admin.faq.pin')} aria-pressed={f.pinned}
                            onClick={() => run(() => s.api.saveFaq({ ...f, pinned: !f.pinned }), f.pinned ? 'admin.faq.unpinned' : 'admin.faq.pinned')} />
                          <IconButton icon="edit" label={t('common.edit')} onClick={() => setEdit(f)} />
                        </>
                      ) : null}
                    </div>
                  ))}
                </section>
              );
            })}
          </>
        ) : null}

        {tab === 'categories' && cats.managed ? <CategoriesAdmin /> : null}
        {tab === 'lieux' && s.isAdmin ? <LieuxAdmin /> : null}

        {tab === 'banned' ? (
          banned.length === 0 ? <EmptyState title={t('admin.banned.empty')} /> : banned.map((b) => (
            <div key={b.id} className="list-row">
              <Icon name="ban" size={22} />
              <span className="list-row__text"><span className="list-row__label">{b.pseudo}</span>{b.ban_reason ? <span className="list-row__help">{b.ban_reason}</span> : null}</span>
              {s.isAdmin ? <Button kind="secondary" size="s" inline onClick={() => run(() => s.api.unban(b.id), 'admin.done.unban')}>{t('admin.action.unban')}</Button> : null}
            </div>
          ))
        ) : null}
      </div>

      {confirm ? (
        <Sheet title={confirm.kind === 'ban' ? t('admin.confirm.banTitle', { pseudo: confirm.item.author ?? '' }) : t('admin.confirm.deleteTitle')} onClose={() => setConfirm(null)}>
          <p>{confirm.kind === 'ban' ? t('admin.confirm.banText') : t('admin.confirm.deleteText')}</p>
          <Button kind="dangerFill" icon={confirm.kind === 'ban' ? 'ban' : 'trash'} onClick={() => {
            const c = confirm;
            setConfirm(null);
            if (c.kind === 'ban' && c.item.author_id) void run(() => s.api.ban(c.item.author_id as string, c.item.reasons.join(',')), 'admin.done.ban');
            else void run(() => s.api.moderate(c.item.target_type, c.item.target_id, 'delete'), 'admin.done.delete');
          }}>{confirm.kind === 'ban' ? t('admin.action.ban') : t('admin.action.delete')}</Button>
          <Button kind="ghost" size="m" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
        </Sheet>
      ) : null}
      {edit ? (
        <Sheet title={edit.id ? t('common.edit') : t('admin.faq.add')} onClose={() => setEdit(null)}>
          <form className="stack" onSubmit={saveFaq}>
            <SelectField label={t('form.category.label')} value={edit.category ?? 'transport'} onChange={(v) => setEdit({ ...edit, category: v as QCategory })} options={QCATEGORIES.map((c) => ({ value: c, label: t(`qcategory.${c}`) }))} />
            <TextField label={t('admin.faq.question')} value={edit.question ?? ''} onChange={(e) => setEdit({ ...edit, question: e.target.value })} maxLength={200} required />
            <TextArea label={t('admin.faq.answer')} value={edit.answer ?? ''} onChange={(e) => setEdit({ ...edit, answer: e.target.value })} maxLength={2000} required />
            <Toggle label={t('admin.faq.pin')} checked={edit.pinned ?? true} onChange={(v) => setEdit({ ...edit, pinned: v })} />
            <Button type="submit" kind="primary">{t('common.save')}</Button>
            {edit.id ? <Button kind="danger" size="m" icon="trash" onClick={() => { const id = edit.id as string; setEdit(null); void run(() => s.api.deleteFaq(id), 'admin.faq.deleted'); }}>{t('admin.action.delete')}</Button> : null}
          </form>
        </Sheet>
      ) : null}
    </Screen>
  );
}
