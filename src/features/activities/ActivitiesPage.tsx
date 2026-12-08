import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Header, Screen, Sheet } from '../../ui/layout';
import { Banner, Button, ButtonLink, CategoryTile, DaySeparator, EmptyState } from '../../ui/primitives';
import { isEnabled } from '../../flags';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { useShell } from '../../app/Shell';
import { LEVELS, ZONE_IDS } from '../../domain/catalog';
import { useCategories } from '../../domain/categories';
import { formatDay, formatTime, localDay, relativeDay } from '../../lib/dates';
import { useOnline } from '../../lib/useOnline';
import type { Activity, ActivityFilter } from '../../data/types';
import { ActivityCard, ActivityCardSkeleton } from './ActivityCard';
import { activeCount, readFilter, writeFilter } from './filters';
import { useMine } from './useMine';
import { SuggestionCard } from '../availability/SuggestionCard';

type Load = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: Activity[] };
const LAST = 'enjoy.activities.loadedAt';

/** E03 · Liste des activités, filtres (zone, date, niveau, catégorie), regroupement par jour. */
export function ActivitiesPage() {
  const { t, i18n } = useTranslation();
  const { api, canPublish, profile, expired } = useSession();
  const { openCreate } = useShell();
  const [sp, setSp] = useSearchParams();
  const f = readFilter(sp);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [sheet, setSheet] = useState<'zone' | 'date' | 'level' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mine = useMine();
  const online = useOnline();
  const cats = useCategories();
  const key = sp.toString();

  useEffect(() => {
    let alive = true;
    setLoad({ status: 'loading' });
    api.listActivities(readFilter(new URLSearchParams(key)))
      .then((items) => {
        if (!alive) return;
        setLoad({ status: 'ready', items });
        try { localStorage.setItem(LAST, new Date().toISOString()); } catch { /* ignore */ }
      })
      .catch(() => alive && setLoad({ status: 'error' }));
    return () => { alive = false; };
  }, [api, key, attempt]);

  const set = (patch: Partial<Required<ActivityFilter>>) => setSp(writeFilter({ ...f, ...patch }), { replace: true });
  const groups = useMemo(() => {
    if (load.status !== 'ready') return [];
    const by = new Map<string, Activity[]>();
    for (const a of load.items) by.set(localDay(a.starts_at), [...(by.get(localDay(a.starts_at)) ?? []), a]);
    return [...by.entries()];
  }, [load]);
  const nActive = activeCount(f);
  const loadedAt = (() => { try { return localStorage.getItem(LAST); } catch { return null; } })();
  const dateLabel = f.date === 'today' ? t('common.today') : f.date === 'tomorrow' ? t('common.tomorrow') : f.date === 'week' ? t('common.thisWeek') : formatDay(`${f.date}T12:00:00Z`, i18n.language);
  const dayTitle = (day: string) => {
    const rel = relativeDay(`${day}T12:00:00Z`);
    const d = formatDay(`${day}T12:00:00Z`, i18n.language);
    return rel === 'today' || rel === 'tomorrow' ? `${t(`common.${rel}`)} · ${d}` : d;
  };

  const filters = (
    <>
      <div className="scroller" style={{ paddingTop: 'var(--space-1)' }}>
        <button type="button" className="selector" aria-pressed={!!f.zone} onClick={() => setSheet('zone')}>
          <Icon name="pin" size={20} />{f.zone ? t(`zone.${f.zone}`) : t('activities.filter.zone')}<Icon name="chev" size={18} stroke={2.4} />
        </button>
        <button type="button" className="selector" aria-pressed={true} onClick={() => setSheet('date')}>
          <Icon name="cal" size={20} />{dateLabel}<Icon name="chev" size={18} stroke={2.4} />
        </button>
        {f.level ? (
          <button type="button" className="selector" aria-pressed={true} onClick={() => setSheet('level')}><Icon name="lvl" size={20} />{t(`level.${f.level}`)}<Icon name="chev" size={18} stroke={2.4} /></button>
        ) : (
          <button type="button" className="selector selector--square" aria-label={t('activities.filter.level')} onClick={() => setSheet('level')}><Icon name="lvl" size={22} stroke={2.4} /></button>
        )}
      </div>
      <div className="scroller" role="group" aria-label={t('form.category.label')}>
        <button type="button" className="chip" aria-pressed={!f.category} onClick={() => set({ category: null })}>{t('activities.filter.all')}</button>
        {cats.list.filter((c) => c.active).map((c) => (
          <button key={c.id} type="button" className="chip chip--lead" aria-pressed={f.category === c.id} onClick={() => set({ category: f.category === c.id ? null : c.id })}>
            <CategoryTile cat={c.id} size={26} />{c.label}{f.category === c.id ? <Icon name="x" size={16} stroke={2.8} /> : null}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <Screen nav wide>
      <Header title={t('activities.title')} plain />
      <div className="desk-split" style={{ padding: 0 }}>
        <aside className="desk-only desk-aside" style={{ padding: 'var(--space-6) 0 0 var(--space-7)' }}>{filters}</aside>
        <div className="screen__body">
          <div className="mobile-only stack stack--s">{filters}</div>
          {!online && loadedAt ? <Banner kind="offline">{t('activities.offline', { time: formatTime(loadedAt) })}</Banner> : null}
          {expired ? <Banner kind="readonly">{t('expired.banner')}</Banner> : null}
          <SuggestionCard />
          {load.status === 'loading' ? (
            <div className="stack" role="status" aria-live="polite">
              <span className="sr-only">{t('activities.loading')}</span>
              <ActivityCardSkeleton /><ActivityCardSkeleton /><ActivityCardSkeleton />
            </div>
          ) : load.status === 'error' ? (
            <Banner kind="danger" action={<button type="button" className="banner__action" onClick={() => setAttempt((x) => x + 1)}>{t('common.retry')}</button>}>{t('activities.error')}</Banner>
          ) : (
            <>
              <div className="row row--between">
                <span className="bold">{t('activities.count', { count: load.items.length })}</span>
                {nActive ? <button type="button" className="link-btn" onClick={() => setSp(new URLSearchParams(), { replace: true })}>{t('common.clearFilters')}</button> : null}
              </div>
              {load.items.length === 0 ? (
                <EmptyState title={isEnabled('idees') ? t('idees.emptyList.title') : t('activities.empty.title')} text={t('activities.empty.text')}>
                  {!profile || canPublish ? <Button kind="primary" icon="plus" onClick={openCreate}>{t('activities.empty.cta')}</Button> : null}
                  {isEnabled('idees') ? <ButtonLink to={f.zone ? `/idees?zone=${f.zone}` : '/idees'} kind="secondary" icon="lightbulb">{t('idees.entry')}</ButtonLink> : null}
                </EmptyState>
              ) : (
                groups.map(([day, items]) => (
                  <section key={day} className="stack" aria-label={dayTitle(day)}>
                    <DaySeparator>{dayTitle(day)}</DaySeparator>
                    {items.map((a) => <ActivityCard key={a.id} a={a} my={mine.state[a.id]} />)}
                  </section>
                ))
              )}
            </>
          )}
        </div>
      </div>

      {sheet === 'zone' ? (
        <Sheet title={t('activities.filter.zone')} onClose={() => setSheet(null)}>
          <div>
            <button type="button" className="list-row" onClick={() => { set({ zone: null }); setSheet(null); }}>
              <span className="list-row__text"><span className="list-row__label">{t('zone.all')}</span></span>{!f.zone ? <Icon name="check" size={22} /> : null}
            </button>
            {ZONE_IDS.map((z) => (
              <button key={z} type="button" className="list-row" onClick={() => { set({ zone: z }); setSheet(null); }}>
                <span className="list-row__text"><span className="list-row__label">{t(`zone.${z}`)}</span></span>{f.zone === z ? <Icon name="check" size={22} /> : null}
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}
      {sheet === 'date' ? (
        <Sheet title={t('activities.filter.date')} onClose={() => setSheet(null)}>
          <div>
            {(['today', 'tomorrow', 'week'] as const).map((d) => (
              <button key={d} type="button" className="list-row" onClick={() => { set({ date: d }); setSheet(null); }}>
                <span className="list-row__text"><span className="list-row__label">{d === 'week' ? t('common.thisWeek') : t(`common.${d}`)}</span></span>{f.date === d ? <Icon name="check" size={22} /> : null}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field__label">{t('common.pickDate')}</span>
            <input className="field__control" type="date" min={localDay(new Date())} onChange={(e) => { if (e.target.value) { set({ date: e.target.value }); setSheet(null); } }} />
          </label>
        </Sheet>
      ) : null}
      {sheet === 'level' ? (
        <Sheet title={t('activities.filter.level')} onClose={() => setSheet(null)}>
          <div>
            {LEVELS.map((l) => (
              <button key={l} type="button" className="list-row" onClick={() => { set({ level: l === 'all' ? null : l }); setSheet(null); }}>
                <span className="list-row__text"><span className="list-row__label">{t(`level.${l}`)}</span></span>{(f.level ?? 'all') === l ? <Icon name="check" size={22} /> : null}
              </button>
            ))}
          </div>
        </Sheet>
      ) : null}
    </Screen>
  );
}
