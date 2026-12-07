import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Header, Screen } from '../../ui/layout';
import { Banner, Button, EmptyState, IconButton } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useRequireAccount, useSession } from '../../session/SessionProvider';
import { QCATEGORIES, QCATEGORY_ICON, type QCategory } from '../../domain/catalog';
import type { Lang, Question, QuestionTab } from '../../data/types';
import { QuestionCard } from './QuestionCard';
import { ActivityCardSkeleton } from '../activities/ActivityCard';

/** E10 · Questions : recherche, langue, catégories, onglets, entrée FAQ. */
export function QuestionsPage() {
  const { t } = useTranslation();
  const s = useSession();
  const navigate = useNavigate();
  const requireAccount = useRequireAccount();
  const [sp, setSp] = useSearchParams();
  const tab = (['recent', 'unanswered', 'resolved'].includes(sp.get('onglet') ?? '') ? sp.get('onglet') : 'recent') as QuestionTab;
  const cat = (QCATEGORIES as readonly string[]).includes(sp.get('cat') ?? '') ? (sp.get('cat') as QCategory) : null;
  const lang = sp.get('langue') === 'fr' || sp.get('langue') === 'en' ? (sp.get('langue') as Lang) : null;
  const followedOnly = sp.get('suivies') === '1';
  const [query, setQuery] = useState(sp.get('q') ?? '');
  const q = (sp.get('q') ?? '').trim();
  const [items, setItems] = useState<Question[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    setItems(null);
    setError(false);
    void (async () => {
      try {
        let list = q.length >= 2 ? await s.api.searchQuestions(q) : await s.api.listQuestions({ tab, category: cat, lang });
        if (q.length >= 2) list = list.filter((x) => (!cat || x.category === cat) && (!lang || x.lang === lang));
        if (followedOnly && s.profile) {
          const subs = await s.api.subscriptions();
          const ids = new Set(subs.filter((x) => x.kind === 'question').map((x) => x.target));
          list = list.filter((x) => ids.has(x.id));
        }
        if (alive) setItems(list);
      } catch {
        if (alive) setError(true);
      }
    })();
    return () => { alive = false; };
  }, [s.api, s.profile, q, tab, cat, lang, followedOnly]);

  const patch = (p: Record<string, string | null>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(p)) if (v) next.set(k, v); else next.delete(k);
    setSp(next, { replace: true });
  };
  const ask = () => requireAccount(() => navigate('/questions/nouvelle', { state: { title: q } }));

  return (
    <Screen nav>
      <Header title={t('questions.title')} plain />
      <div className="screen__body">
        {s.expired ? <Banner kind="readonly">{t('expired.banner')}</Banner> : null}
        <form role="search" className="search" onSubmit={(e) => { e.preventDefault(); patch({ q: query.trim() || null }); }}>
          <Icon name="search" size={22} />
          <label htmlFor="q-search" className="sr-only">{t('questions.search')}</label>
          <input id="q-search" type="search" enterKeyHint="search" placeholder={t('questions.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          {q ? <IconButton icon="x" label={t('common.close')} onClick={() => { setQuery(''); patch({ q: null }); }} /> : null}
        </form>
        <div className="scroller" role="group" aria-label={t('questions.filters')}>
          <button type="button" className="chip" aria-pressed={!!lang} onClick={() => patch({ langue: lang === 'fr' ? 'en' : lang === 'en' ? null : 'fr' })}>
            {lang ? t(`common.lang.${lang}`) : `${t('common.lang.fr')} · ${t('common.lang.en')}`}
          </button>
          {QCATEGORIES.map((c) => (
            <button key={c} type="button" className="chip chip--lead" aria-pressed={cat === c} onClick={() => patch({ cat: cat === c ? null : c })}>
              <Icon name={QCATEGORY_ICON[c]} size={20} />{t(`qcategory.${c}`)}
            </button>
          ))}
        </div>
        {q ? null : (
          <div className="tabs" role="tablist" aria-label={t('questions.title')}>
            {(['recent', 'unanswered', 'resolved'] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => patch({ onglet: k === 'recent' ? null : k })}>{t(`questions.tab.${k}`)}</button>
            ))}
          </div>
        )}
        {followedOnly ? <Banner kind="info" action={<button type="button" className="banner__action" onClick={() => patch({ suivies: null })}>{t('common.seeAll')}</button>}>{t('questions.followedOnly')}</Banner> : null}
        {q ? null : (
          <Link to="/faq" className="menu-item" style={{ minHeight: 64 }}>
            <Icon name="pushpin" size={24} />
            <span className="menu-item__text"><span className="menu-item__label">{t('questions.faq.entry')}</span><span className="menu-item__help">{t('questions.faq.entryHelp')}</span></span>
            <Icon name="chevR" size={22} />
          </Link>
        )}
        {error ? <Banner kind="danger">{t('activities.error')}</Banner> : null}
        {items === null ? <ActivityCardSkeleton /> : (
          <>
            {q && items.length ? <p className="bold">{t('questions.results', { count: items.length, query: q })}</p> : null}
            {items.length === 0 ? (
              <EmptyState title={q ? t('questions.empty.title', { query: q }) : t('questions.emptyList')} text={t('questions.empty.text')}>
                {!s.profile || s.canPublish ? <Button kind="primary" icon="plus" onClick={ask}>{t('questions.empty.cta')}</Button> : null}
              </EmptyState>
            ) : items.map((x) => <QuestionCard key={x.id} q={x} />)}
          </>
        )}
      </div>
    </Screen>
  );
}
