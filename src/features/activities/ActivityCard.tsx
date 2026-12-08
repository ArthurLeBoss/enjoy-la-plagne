import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CategoryTag, Skeleton, Tag } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { formatTime } from '../../lib/dates';
import type { Activity, MemberState } from '../../data/types';

export type CardState = 'normal' | 'going' | 'full' | 'waiting' | 'cancelled' | 'ended';

export function placesLeft(a: Pick<Activity, 'capacity' | 'going_count'>): number | null {
  return a.capacity === null ? null : Math.max(0, a.capacity - a.going_count);
}

export function cardState(a: Activity, my: MemberState | null | undefined, now = new Date()): CardState {
  if (a.status === 'cancelled') return 'cancelled';
  if (new Date(a.ends_at) <= now) return 'ended';
  if (my === 'going') return 'going';
  if (my === 'waitlist') return 'waiting';
  if (a.capacity !== null && a.going_count >= a.capacity) return 'full';
  return 'normal';
}

/** Carte d'activité (liste, accueil). États : normal, places presque épuisées, inscrit, attente, complet, annulée, terminée. */
export function ActivityCard({ a, my, unread }: { a: Activity; my?: MemberState | null; unread?: number }) {
  const { t } = useTranslation();
  const st = cardState(a, my);
  const left = placesLeft(a);
  const low = left !== null && left <= 3;
  const showLevel = a.level !== 'all' || a.category === 'ski' || a.category === 'sport';
  const right =
    st === 'full' ? <Tag kind="full" /> :
    st === 'cancelled' ? <Tag kind="cancelled" /> :
    st === 'ended' ? <Tag kind="ended" /> :
    showLevel ? <span className="small muted" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{t(`level.${a.level}`)}</span> : null;

  let foot = null;
  if (st === 'normal') {
    foot = (
      <div className={low ? 'act-card__foot act-card__foot--low' : 'act-card__foot'}>
        <span>{left === null ? t('form.places.unlimited') : t(low ? 'card.placesLeft' : 'card.places', { count: left })}</span>
        {!a.visitors_allowed ? <Tag kind="seasonal" /> : null}
      </div>
    );
  } else if (st === 'going') {
    foot = (
      <div className="act-card__foot">
        <span>{left === null ? t('form.places.unlimited') : t('card.places', { count: left })}</span>
        <Tag kind="going" />
      </div>
    );
  } else if (st === 'full') {
    foot = <div className="act-card__foot">{t('card.waitlistOpen')}</div>;
  } else if (st === 'waiting') {
    foot = <div><Tag kind="waiting" /></div>;
  }

  const cls = ['act-card', st === 'cancelled' ? 'act-card--cancelled' : '', st === 'cancelled' || st === 'ended' ? 'act-card--muted' : ''].filter(Boolean).join(' ');
  return (
    <Link to={`/activites/${a.id}`} className={cls}>
      <span className="act-card__time">{formatTime(a.starts_at)}</span>
      <span className="act-card__main">
        <span className="row row--between">
          <CategoryTag cat={a.category} />
          {right}
        </span>
        <span className="act-card__title">{a.title}</span>
        <span className="act-card__place">{t(`zone.${a.zone_id}`)} · {a.place}</span>
        {foot}
        {unread ? (
          <span className="act-card__unread"><Icon name="msg" size={18} />{t('home.unread', { count: unread })}</span>
        ) : null}
      </span>
    </Link>
  );
}

export function ActivityCardSkeleton() {
  return (
    <div aria-hidden="true" className="act-card" style={{ padding: 'var(--space-4)', gap: 'var(--space-1)' }}>
      <Skeleton width="56px" height={24} />
      <div className="stack" style={{ gap: 'var(--space-3)' }}>
        <Skeleton width="40%" height={24} />
        <Skeleton width="85%" height={20} />
        <Skeleton width="60%" />
      </div>
    </div>
  );
}
