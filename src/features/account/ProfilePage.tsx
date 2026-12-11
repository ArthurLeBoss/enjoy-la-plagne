import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Footer, Header, Screen, Sheet } from '../../ui/layout';
import { Banner, Button, ButtonLink, ListRow, SectionTitle } from '../../ui/primitives';
import { Segmented } from '../../ui/forms';
import { useSession } from '../../session/SessionProvider';
import { isEnabled } from '../../flags';
import { setLanguage } from '../../i18n';
import { PasskeysSection } from './PasskeysSection';
import { ZonePicker } from '../zones/ZonePicker';
import { FollowZonesSheet } from '../zones/FollowZonesSheet';
import { storeZone } from '../activities/filters';
import { formatShortDate, formatTime, relativeDay, formatDay } from '../../lib/dates';
import type { Activity, Membership, Subscription } from '../../data/types';

type MyAct = Activity & { my_state: Membership['state'] };

/** E14 · Mon profil (sans compte, saisonnier, vacancier avec dates). */
export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const s = useSession();
  const navigate = useNavigate();
  const [acts, setActs] = useState<MyAct[]>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [confirm, setConfirm] = useState<'delete' | 'code' | null>(null);
  const [zoneSheet, setZoneSheet] = useState<'zone' | 'follow' | null>(null);
  const [busy, setBusy] = useState(false);
  const english = isEnabled('v15English');

  useEffect(() => {
    if (!s.profile) return;
    let alive = true;
    void Promise.all([s.api.myActivities(), s.api.myUnread(), s.api.subscriptions()]).then(([a, u, sb]) => {
      if (!alive) return;
      setActs(a);
      setUnread(u);
      setSubs(sb);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [s.api, s.profile]);

  if (!s.profile) {
    return (
      <Screen nav>
        <Header title={t('profile.title')} plain />
        <div className="screen__body">
          <div className="card">
            <h2 style={{ fontSize: 22, fontWeight: 800 }}>{t('profile.guest.title')}</h2>
            <p>{t('profile.guest.text')}</p>
            <ButtonLink to="/compte/nouveau" state={{ next: '/profil' }} kind="primary">{t('profile.guest.create')}</ButtonLink>
            <ButtonLink to="/compte/retrouver" state={{ next: '/profil' }} kind="secondary">{t('profile.guest.restore')}</ButtonLink>
          </div>
          <div>
            {english ? (
              <div className="stack stack--s" style={{ padding: 'var(--space-2) 0' }}>
                <span className="list-row__label">{t('profile.language._')}</span>
                <Segmented label={t('profile.language._')} value={i18n.language === 'en' ? 'en' : 'fr'} onChange={(v) => void setLanguage(v as 'fr' | 'en')}
                  options={[{ value: 'fr', label: t('profile.language.fr') }, { value: 'en', label: t('profile.language.en') }]} />
              </div>
            ) : <ListRow icon="globe" label={t('profile.language._')} value={t('profile.language.fr')} noChevron />}
            <ListRow icon="shield" label={t('footer.privacy')} to="/confidentialite" />
            <ListRow icon="info" label={t('footer.legal')} to="/mentions-legales" />
          </div>
          <Footer />
        </div>
      </Screen>
    );
  }

  const p = s.profile;
  const now = new Date();
  const activeMine = acts.filter((a) => a.creator_id === p.id && a.status === 'active' && new Date(a.ends_at) > now).length;
  const zones = subs.filter((x) => x.kind === 'zone').map((x) => t(`zone.${x.target}`));
  const followedQ = subs.filter((x) => x.kind === 'question').length;
  const statusLine = p.status === 'seasonal' ? t('profile.status.seasonal') : t('profile.status.visitor', { date: formatShortDate(p.stay_to ?? '', i18n.language) });

  async function doDelete() {
    setBusy(true);
    try {
      await s.api.deleteAccount();
      await s.refresh();
      navigate('/', { replace: true });
    } finally {
      setBusy(false);
    }
  }
  async function doNewCode() {
    setBusy(true);
    try {
      const code = await s.api.regenerateRecoveryCode();
      navigate('/compte/code', { state: { code, next: '/profil' } });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen nav>
      <Header over={t('profile.title')} title={p.pseudo} plain sub={`${statusLine} · ${t(`zone.${p.zone_id}`)}`} />
      <div className="screen__body">
        {s.expired ? <Banner kind="readonly">{t('expired.banner')}</Banner> : null}
        {p.banned_at ? <Banner kind="danger" icon="ban">{t('profile.banned')}</Banner> : null}
        {p.status === 'visitor' && !s.expired ? <Banner kind="info">{t('profile.visitor.help')}</Banner> : null}

        <section className="stack stack--s">
          <SectionTitle right={p.status === 'seasonal' ? <span className="muted small">{t('profile.myActivities.limit', { count: activeMine, max: s.settings.max_active_activities ?? 3 })}</span> : undefined}>
            {t('profile.myActivities._')}
          </SectionTitle>
          {acts.length === 0 ? <p className="muted">{t('profile.myActivities.empty')}</p> : null}
          {acts.map((a) => {
            const rel = relativeDay(a.starts_at);
            const day = rel ? t(`common.${rel}`) : formatDay(a.starts_at, i18n.language);
            const ended = new Date(a.ends_at) <= now;
            const bits = [day, formatTime(a.starts_at), a.creator_id === p.id ? t('profile.myActivities.organizer') : null,
              a.my_state === 'waitlist' ? t('card.waiting') : null, a.status === 'cancelled' ? t('card.cancelled') : ended ? t('card.ended') : null].filter(Boolean).join(' · ');
            const n = unread[a.id] ?? 0;
            return (
              <Link key={a.id} to={`/activites/${a.id}`} className="list-row">
                <span className="list-row__text">
                  <span className="list-row__label">{a.title}</span>
                  <span className="list-row__help">{bits}</span>
                </span>
                {n ? <span className="btn__badge" aria-label={t('home.unread', { count: n })}>{n}</span> : null}
              </Link>
            );
          })}
        </section>

        <section className="stack stack--s">
          <SectionTitle>{t('profile.subscriptions._')}</SectionTitle>
          <div>
            <ListRow icon="pin" label={t('profile.subscriptions.zones')} value={zones.length ? zones.join(', ') : t('profile.subscriptions.none')} onClick={() => setZoneSheet('follow')} />
            <ListRow icon="q" label={t('profile.subscriptions.questions')} value={String(followedQ)} to="/questions?suivies=1" />
            <ListRow icon="map" label={t('profile.zone')} value={t(`zone.${p.zone_id}`)} onClick={() => setZoneSheet('zone')} />
            {isEnabled('v2Availability') ? <ListRow icon="cal" label={t('dispos.title')} help={t('dispos.profileHelp')} to="/dispos" /> : null}
          </div>
        </section>

        <section className="stack stack--s">
          <SectionTitle>{t('profile.language._')}</SectionTitle>
          <Segmented
            label={t('profile.language._')}
            value={english ? (i18n.language === 'en' ? 'en' : 'fr') : 'fr'}
            onChange={(v) => {
              if (!english) return;
              void setLanguage(v as 'fr' | 'en');
              if (s.canWrite) void s.api.updateProfile({ lang: v as 'fr' | 'en' }).catch(() => undefined);
            }}
            options={[{ value: 'fr', label: t('profile.language.fr') }, { value: 'en', label: t('profile.language.en') }]}
          />
          {english ? null : <p className="muted small">{t('profile.language.soon')}</p>}
        </section>

        {isEnabled('v2Passkeys') ? <PasskeysSection /> : null}

        <section className="stack stack--s">
          <SectionTitle>{t('profile.account')}</SectionTitle>
          <div>
            <ListRow icon="key" label={t('profile.recovery._')} help={t('profile.recovery.help')} onClick={() => setConfirm('code')} />
            <ListRow icon="bell" label={t('profile.notifications._')} help={t('profile.notifications.help')} to="/profil/notifications" />
            {s.isModerator ? <ListRow icon="shield" label={t('admin.title')} to="/admin" /> : null}
            <ListRow icon="shield" label={t('footer.privacy')} to="/confidentialite" />
            <ListRow icon="info" label={t('footer.legal')} to="/mentions-legales" />
            <ListRow icon="trash" label={t('profile.delete._')} help={t('profile.delete.help')} onClick={() => setConfirm('delete')} danger />
          </div>
        </section>
        <Footer />
      </div>

      {zoneSheet === 'zone' ? (
        <ZonePicker value={p.zone_id} onClose={() => setZoneSheet(null)} onPick={(z) => {
          if (!z || !s.canWrite) return;
          storeZone(z);
          void s.api.updateProfile({ zone_id: z }).then(s.refresh);
        }} />
      ) : null}
      {zoneSheet === 'follow' ? (
        <FollowZonesSheet followed={subs.filter((x) => x.kind === 'zone').map((x) => x.target)} onClose={() => setZoneSheet(null)}
          onToggle={(z, on) => void s.api.follow('zone', z, on).then(() => s.api.subscriptions()).then(setSubs)} />
      ) : null}
      {confirm === 'delete' ? (
        <Sheet title={t('profile.delete.confirmTitle')} onClose={() => setConfirm(null)}>
          <p>{t('profile.delete.confirmText')}</p>
          <Button kind="dangerFill" icon="trash" loading={busy} onClick={doDelete}>{t('profile.delete.confirm')}</Button>
          <Button kind="ghost" size="m" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
        </Sheet>
      ) : null}
      {confirm === 'code' ? (
        <Sheet title={t('profile.recovery.newTitle')} onClose={() => setConfirm(null)}>
          <p>{t('profile.recovery.newText')}</p>
          <Button kind="primary" icon="key" loading={busy} onClick={doNewCode}>{t('profile.recovery.new')}</Button>
          <Button kind="ghost" size="m" onClick={() => setConfirm(null)}>{t('common.cancel')}</Button>
        </Sheet>
      ) : null}
    </Screen>
  );
}
