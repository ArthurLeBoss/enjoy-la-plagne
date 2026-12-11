import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { BackButton, CtaBar, Header, Screen, Sheet } from '../../ui/layout';
import { Avatar, Banner, Bars, Button, ButtonLink, EmptyState, InfoRow, LangTag, SectionTitle, Tag } from '../../ui/primitives';
import { TextArea } from '../../ui/forms';
import { Icon } from '../../ui/Icon';
import { useRequireAccount, useSession } from '../../session/SessionProvider';
import { useShell } from '../../app/Shell';
import { useCategories } from '../../domain/categories';
import { formatDay, formatTime, relativeDay } from '../../lib/dates';
import { toApiError } from '../../data/api';
import type { Activity, Membership, Participant } from '../../data/types';
import { ExternalLinkSheet } from '../ExternalLinkSheet';
import { ReportSheet } from '../moderation/ReportSheet';
import { placesLeft } from './ActivityCard';
import { LinkedLieu } from '../lieux/LinkedLieu';
import { isEnabled } from '../../flags';

type Data = { a: Activity; me: Membership | null; people: Participant[]; link: string | null; hasLink: boolean; unread: number };

/** E04 · Détail d'une activité. États : non inscrit, inscrit, liste d'attente, complet, annulée, terminée, réservée aux saisonniers. */
export function ActivityDetailPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const s = useSession();
  const { toast } = useShell();
  const navigate = useNavigate();
  const requireAccount = useRequireAccount();
  const cats = useCategories();
  const [data, setData] = useState<Data | null | 'missing'>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<'report' | 'cancel' | 'link' | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const a = await s.api.getActivity(id);
    if (!a) return setData('missing');
    const me = s.profile ? await s.api.myMembership(id) : null;
    const going = me?.state === 'going';
    const [people, link, hasLink, unread] = await Promise.all([
      going ? s.api.participants(id) : Promise.resolve([]),
      going ? s.api.activityLink(id) : Promise.resolve(null),
      s.api.activityHasLink(id),
      going ? s.api.myUnread().then((u) => u[id] ?? 0) : Promise.resolve(0)
    ]);
    setData({ a, me, people, link, hasLink, unread });
  }, [s.api, s.profile, id]);

  useEffect(() => {
    void load().catch(() => setData('missing'));
  }, [load]);

  if (data === null) return <Screen><Header back={<BackButton to="/activites" label={t('nav.activities')} />} title={t('common.loading')} size="m" /></Screen>;
  if (data === 'missing') {
    return (
      <Screen>
        <Header back={<BackButton to="/activites" label={t('nav.activities')} />} title={t('activity.missing.title')} size="m" />
        <div className="screen__body"><EmptyState title={t('activity.missing.text')}><ButtonLink to="/activites" kind="secondary">{t('activity.cta.others')}</ButtonLink></EmptyState></div>
      </Screen>
    );
  }

  const { a, me, people, link, unread } = data;
  const now = new Date();
  const mine = !!s.profile && a.creator_id === s.profile.id;
  const going = me?.state === 'going';
  const waiting = me?.state === 'waitlist';
  const cancelled = a.status === 'cancelled';
  const ended = new Date(a.ends_at) <= now;
  const left = placesLeft(a);
  const full = left !== null && left <= 0;
  const visitorBlocked = s.profile?.status === 'visitor' && !a.visitors_allowed;
  const removed = me?.state === 'removed';

  async function act(fn: () => Promise<unknown>, okToast?: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (okToast) toast(okToast);
      await load();
    } catch (e) {
      const code = toApiError(e).code;
      setError(t(`errors.${code}`, { defaultValue: t('errors.unknown') }));
    } finally {
      setBusy(false);
    }
  }

  const rel = relativeDay(a.starts_at);
  const dayText = `${rel ? `${t(`common.${rel}`)}, ` : ''}${formatDay(a.starts_at, i18n.language)}`;
  const timeText = t('activity.timeRange', { from: formatTime(a.starts_at), to: formatTime(a.ends_at) });

  const statusTag = cancelled ? <Tag kind="cancelled" /> : ended ? <Tag kind="ended" /> : going ? <Tag kind="going" /> :
    waiting ? <Tag kind="waiting" label={t('activity.status.waitlist', { count: me?.rank ?? 1 })} /> : full ? <Tag kind="full" /> : !a.visitors_allowed ? <Tag kind="seasonal" /> : null;

  // Barre d'action (remplace la barre du bas).
  let cta;
  if (cancelled) cta = <ButtonLink to="/activites" kind="secondary">{t('activity.cta.others')}</ButtonLink>;
  else if (ended) cta = going ? <ButtonLink to={`/activites/${a.id}/chat`} kind="brand" icon="msg">{t('activity.chat.open')}</ButtonLink> : <ButtonLink to="/activites" kind="secondary">{t('activity.cta.others')}</ButtonLink>;
  else if (s.expired) cta = <><Button kind="primary" disabled>{t('activity.cta.join')}</Button><p className="cta-bar__help">{t('expired.disabled')}</p></>;
  else if (removed) cta = <><Button kind="primary" disabled>{t('activity.cta.join')}</Button><p className="cta-bar__help">{t('chat.removed.title')}</p></>;
  else if (going) cta = (
    <>
      <ButtonLink to={`/activites/${a.id}/chat`} kind="brand" icon="msg" badge={unread || undefined}>{t('activity.chat.open')}</ButtonLink>
      {mine ? <Button kind="ghost" size="m" onClick={() => setSheet('cancel')}>{t('activity.cancel.cta')}</Button>
        : <Button kind="ghost" size="m" loading={busy} onClick={() => act(() => s.api.leaveActivity(a.id), 'activity.left')}>{t('activity.cta.leave')}</Button>}
    </>
  );
  else if (waiting) cta = <Button kind="secondary" loading={busy} onClick={() => act(() => s.api.leaveActivity(a.id))}>{t('activity.cta.leaveWaitlist')}</Button>;
  else if (visitorBlocked) cta = <><Button kind="primary" disabled>{t('activity.cta.join')}</Button><p className="cta-bar__help">{t('activity.seasonalOnly.title')}</p></>;
  else if (full) cta = (
    <>
      <Button kind="primary" icon="clock" loading={busy} onClick={() => requireAccount(() => void act(() => s.api.joinActivity(a.id), 'activity.joinedWaitlist'))}>{t('activity.cta.joinWaitlist')}</Button>
      {a.waitlist_count ? <p className="cta-bar__help">{t('activity.full.help', { count: a.waitlist_count })}</p> : null}
    </>
  );
  else cta = (
    <>
      <Button kind="primary" loading={busy} onClick={() => requireAccount(() => void act(() => s.api.joinActivity(a.id), 'activity.joined'))}>{t('activity.cta.join')}</Button>
      {!s.profile ? <p className="cta-bar__help">{t('activity.cta.joinHelp')}</p> : null}
    </>
  );

  const placesText = left === null ? t('form.places.unlimited') : full ? t('activity.fullValue', { total: a.capacity }) : t('activity.placesValue', { count: left, left, total: a.capacity });

  const info = (
    <dl>
      <InfoRow label={t('activity.when')}>{dayText}<span className="info-row__sub">{timeText}</span></InfoRow>
      <InfoRow label={t('activity.where')}>{t(`zone.${a.zone_id}`)}<span className="info-row__sub">{a.place}</span></InfoRow>
      <InfoRow label={t('activity.level')}>{t(`level.${a.level}`)}</InfoRow>
      <InfoRow label={t('activity.places')}>
        {placesText}
        {a.capacity !== null ? <span style={{ display: 'block', marginTop: 'var(--space-2)' }}><Bars filled={a.going_count} total={a.capacity} /></span> : null}
      </InfoRow>
      {a.visitors_allowed ? <InfoRow label={t('activity.opening')}>{t('activity.openToVisitors')}</InfoRow> : null}
    </dl>
  );

  return (
    <Screen cta wide>
      <Header
        back={<BackButton to="/activites" label={t('nav.activities')} />}
        right={<LangTag lang={a.lang} />}
        over={cats.get(a.category).label}
        title={a.title}
        size="m"
        sub={a.creator ? t('activity.proposedBy', { pseudo: a.creator.pseudo }) + ` · ${t(`status.${a.creator.status}`)}` : undefined}
      />
      <div className="desk-detail" style={{ padding: 0 }}>
        <div className="screen__body">
          {statusTag ? <div>{statusTag}</div> : null}
          {error ? <Banner kind="danger">{error}</Banner> : null}
          {s.expired ? <Banner kind="readonly">{t('expired.banner')}</Banner> : null}
          {waiting ? <Banner kind="info" icon="clock">{t('activity.waitlist.help')}</Banner> : null}
          {cancelled ? <Banner kind="warning" icon="x" title={t('activity.cancelled.title')}>{a.cancel_reason ? t('activity.cancelled.text', { pseudo: a.creator?.pseudo ?? '', reason: a.cancel_reason }) : t('activity.cancelled.noReason')}</Banner> : null}
          {ended && !cancelled ? <Banner kind="info" icon="checkCircle" title={t('activity.ended.title')}>{t('activity.ended.text', { count: s.settings.chat_read_days ?? 7 })}</Banner> : null}
          {visitorBlocked && !cancelled && !ended ? <Banner kind="info" icon="shield" title={t('activity.seasonalOnly.title')}>{t('activity.seasonalOnly.text')}</Banner> : null}
          {info}
          {isEnabled('bonsPlans') && a.lieu_id ? <LinkedLieu lieuId={a.lieu_id} startsAt={a.starts_at} /> : null}

          {going ? (
            <section className="stack stack--s">
              <SectionTitle right={<LangTag lang={a.lang} />}>{t('activity.participants')} · {a.capacity === null ? a.going_count : t('activity.participantsCount', { going: a.going_count, total: a.capacity })}</SectionTitle>
              <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {people.map((p) => (
                  <li key={p.user_id} className="list-row" style={{ minHeight: 52 }}>
                    <Avatar pseudo={p.pseudo} size={36} highlight={p.user_id === s.profile?.id} />
                    <span className="list-row__text"><span className="list-row__label">
                      {p.pseudo}{p.user_id === a.creator_id ? ` · ${t('activity.organizer')}` : ''}{p.user_id === s.profile?.id ? ` · ${t('activity.you')}` : ''}
                    </span></span>
                    {mine && p.user_id !== a.creator_id && !ended && !cancelled ? (
                      <button type="button" className="link-btn" onClick={() => act(() => s.api.removeMember(a.id, p.user_id), 'activity.removed')}>{t('activity.remove')}</button>
                    ) : null}
                  </li>
                ))}
              </ul>
              {link ? (
                <div className="card">
                  <b className="row"><Icon name="link" size={20} />{t('activity.external.title')}</b>
                  <p className="small">{t('activity.external.warning')}</p>
                  <Button kind="secondary" size="m" icon="ext" onClick={() => setSheet('link')}>{t('activity.external.open')}</Button>
                </div>
              ) : null}
            </section>
          ) : !cancelled ? (
            <div className="card" style={{ flexDirection: 'row', alignItems: 'flex-start', background: 'var(--color-surface-sunken)' }}>
              <Icon name="lock" size={22} />
              <div className="stack stack--s" style={{ gap: 'var(--space-1)' }}>
                <b>{t('activity.access.lockedTitle', { count: a.going_count })}</b>
                <span className="small">{t('activity.access.lockedText')}</span>
              </div>
            </div>
          ) : null}

          {a.description ? <p style={{ whiteSpace: 'pre-wrap' }}>{a.description}</p> : null}

          {mine && (ended || cancelled) ? (
            <Button kind="secondary" icon="plus" onClick={() => navigate(`/activites/nouvelle?depuis=${a.id}`)}>{t('activity.again')}</Button>
          ) : null}
          <button type="button" className="link-btn muted" style={{ alignSelf: 'flex-start' }} onClick={() => requireAccount(() => setSheet('report'))}>
            <Icon name="flag" size={18} />{' '}{t('activity.report')}
          </button>
        </div>
        <aside className="desk-only desk-aside" style={{ padding: 'var(--space-6) var(--space-7) 0 0' }}>
          <div className="card">
            <b style={{ fontSize: 22 }}>{rel ? t(`common.${rel}`) : formatDay(a.starts_at, i18n.language)}, {formatTime(a.starts_at)}</b>
            <span className="muted">{placesText}</span>
            {cta}
          </div>
        </aside>
      </div>
      <div className="mobile-only"><CtaBar>{cta}</CtaBar></div>

      {sheet === 'report' ? <ReportSheet type="activity" id={a.id} onClose={() => setSheet(null)} /> : null}
      {sheet === 'link' && link ? <ExternalLinkSheet url={link} onClose={() => setSheet(null)} /> : null}
      {sheet === 'cancel' ? (
        <Sheet title={t('activity.cancel.title')} onClose={() => setSheet(null)}>
          <p>{t('activity.cancel.text')}</p>
          <TextArea label={t('activity.cancel.reason')} optional value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          <Button kind="dangerFill" loading={busy} onClick={() => { setSheet(null); void act(() => s.api.cancelActivity(a.id, reason.trim() || null), 'activity.cancelledToast'); }}>{t('activity.cancel.confirm')}</Button>
          <Button kind="ghost" size="m" onClick={() => setSheet(null)}>{t('common.back')}</Button>
        </Sheet>
      ) : null}
    </Screen>
  );
}
