import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, Button, EmptyState, SectionTitle } from '../../ui/primitives';
import { Icon, type IconName } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import type { AppNotification } from '../../data/types';
import { disablePush, enablePush, pushStatus, type PushStatus } from './push';
import { useAgo } from '../questions/QuestionCard';

const ICON: Record<AppNotification['kind'], IconName> = { chat: 'msg', answer: 'q', cancelled: 'x', changed: 'clock', promoted: 'checkCircle' };
const href = (n: AppNotification) => (n.kind === 'chat' ? `/activites/${n.ref_id}/chat` : n.kind === 'answer' ? `/questions/${n.ref_id}` : `/activites/${n.ref_id}`);

/** Notifications : réglage du push et boîte dans l'app (le repli fonctionne seul si le push est refusé). */
export function NotificationsPage() {
  const { t } = useTranslation();
  const s = useSession();
  const since = useAgo();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!s.profile) return;
    void s.api.notifications().then(setItems).catch(() => setItems([]));
    void pushStatus(s.api).then(setStatus).catch(() => setStatus('unsupported'));
  }, [s.api, s.profile]);

  if (!s.profile) {
    return (
      <Screen>
        <Header back={<BackButton to="/profil" />} title={t('notif.title')} size="m" />
        <div className="screen__body"><Banner kind="info">{t('profile.guest.text')}</Banner></div>
      </Screen>
    );
  }

  async function toggle() {
    setBusy(true);
    try {
      setStatus(status === 'on' ? await disablePush(s.api) : await enablePush(s.api));
    } catch {
      setStatus('unsupported');
    } finally {
      setBusy(false);
    }
  }
  const unread = (items ?? []).filter((n) => !n.read_at);

  return (
    <Screen>
      <Header back={<BackButton to="/profil" />} title={t('notif.title')} sub={t('notif.intro')} size="m" />
      <div className="screen__body">
        <section className="stack stack--s">
          <SectionTitle>{t('notif.push.title')}</SectionTitle>
          {status === 'needs-install' ? <Banner kind="info" icon="info">{t('notif.push.install')}</Banner> : null}
          {status === 'unsupported' ? <Banner kind="info">{t('notif.push.unsupported')}</Banner> : null}
          {status === 'denied' ? <Banner kind="warning">{t('notif.push.denied')}</Banner> : null}
          {status === 'on' || status === 'off' ? (
            <Button kind={status === 'on' ? 'secondary' : 'primary'} icon="bell" loading={busy} onClick={toggle}>
              {status === 'on' ? t('notif.push.disable') : t('notif.push.enable')}
            </Button>
          ) : null}
          <p className="small muted">{t('notif.push.privacy')}</p>
        </section>
        <section className="stack stack--s">
          <SectionTitle right={unread.length ? <button type="button" onClick={() => void s.api.markNotificationsRead().then(() => s.api.notifications()).then(setItems)}>{t('notif.markAll')}</button> : undefined}>
            {t('notif.inbox')}
          </SectionTitle>
          {items === null ? <p role="status">{t('common.loading')}</p> : items.length === 0 ? <EmptyState title={t('notif.empty')} artWidth={120} /> : items.map((n) => (
            <Link key={n.id} to={href(n)} className="list-row" onClick={() => void s.api.markNotificationsRead(n.kind, n.ref_id)}>
              <Icon name={ICON[n.kind]} size={22} />
              <span className="list-row__text">
                <span className="list-row__label" style={{ fontWeight: n.read_at ? 600 : 800 }}>{t(`notif.kind.${n.kind}`, { count: n.count })}</span>
                <span className="list-row__help">{n.title} · {since(n.updated_at)}</span>
              </span>
              {n.read_at ? null : <span className="btn__badge" aria-label={t('notif.unread')}>{n.count}</span>}
            </Link>
          ))}
        </section>
      </div>
    </Screen>
  );
}
