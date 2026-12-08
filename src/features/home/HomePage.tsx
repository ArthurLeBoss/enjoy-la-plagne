import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Footer, Header, Screen } from '../../ui/layout';
import { Banner, SectionTitle } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { ActivityCard, ActivityCardSkeleton } from '../activities/ActivityCard';
import { useMine } from '../activities/useMine';
import { storeZone, storedZone } from '../activities/filters';
import { ZonePicker } from '../zones/ZonePicker';
import type { ZoneId } from '../../domain/catalog';
import type { Activity } from '../../data/types';
import { SuggestionCard } from '../availability/SuggestionCard';

const FIRST = 'enjoy.firstVisitDone';

/** E01 · Accueil : promesse, entrées, mes prochaines sorties, sorties du jour (dans ma zone). */
export function HomePage() {
  const { t } = useTranslation();
  const s = useSession();
  const mine = useMine();
  const [zone, setZone] = useState<ZoneId | null>(() => storedZone() ?? s.profile?.zone_id ?? null);
  const [picking, setPicking] = useState(false);
  const [today, setToday] = useState<Activity[] | null>(null);
  const [first, setFirst] = useState(() => { try { return !localStorage.getItem(FIRST); } catch { return false; } });

  useEffect(() => {
    let alive = true;
    void s.api.listActivities({ date: 'today', zone }).then((x) => alive && setToday(x.filter((a) => a.status === 'active'))).catch(() => alive && setToday([]));
    return () => { alive = false; };
  }, [s.api, zone]);

  const next = mine.acts.filter((a) => a.status === 'active' && new Date(a.ends_at) > new Date()).slice(0, 2);
  const dismiss = () => { setFirst(false); try { localStorage.setItem(FIRST, '1'); } catch { /* ignore */ } };

  return (
    <Screen nav>
      <Header
        over={`${t('app.name')} · ${t('app.station')}`}
        title={t('home.hero.title')}
        sub={s.profile ? undefined : t('home.hero.subtitle')}
        extra={s.profile ? <p className="header__sub" style={{ order: -1 }}>{t('home.greeting', { pseudo: s.profile.pseudo })}</p> : undefined}
      />
      <div className="screen__body">
        {first && !s.profile ? (
          <Banner kind="info" title={t('home.firstVisit.title')} onClose={dismiss}>{t('home.firstVisit.text')}</Banner>
        ) : null}
        {s.expired ? <Banner kind="readonly">{t('expired.banner')}</Banner> : null}

        <SuggestionCard />
        {next.length ? (
          <section className="stack stack--s">
            <SectionTitle right={<Link to="/profil">{t('common.seeAll')}</Link>}>{t('home.mine.title')}</SectionTitle>
            {next.map((a) => <ActivityCard key={a.id} a={a} my={a.my_state} unread={mine.unread[a.id]} />)}
          </section>
        ) : null}

        <nav className="entries" aria-label={t('home.entriesLabel')}>
          <Link to="/activites" className="entry entry--action">
            <Icon name="cal" size={26} />
            <span><span className="entry__label">{t('home.entry.activities')}</span><br /><span className="entry__help">{t('home.entry.activitiesHelp')}</span></span>
          </Link>
          <Link to="/questions" className="entry entry--brand">
            <Icon name="q" size={26} />
            <span><span className="entry__label">{t('home.entry.questions')}</span><br /><span className="entry__help">{t('home.entry.questionsHelp')}</span></span>
          </Link>
          {next.length ? null : (
            <button type="button" className="entry entry--wide" onClick={() => setPicking(true)}>
              <Icon name="pin" size={26} />
              <span className="entry__grow"><span className="entry__label">{t('home.entry.zone')}</span><br /><span className="entry__help">{zone ? t(`zone.${zone}`) : t('home.entry.zoneEmpty')}</span></span>
              <Icon name="chev" size={22} />
            </button>
          )}
        </nav>

        <section className="stack stack--s">
          <SectionTitle right={<Link to={zone ? `/activites?date=today&zone=${zone}` : '/activites?date=today'}>{t('common.seeAll')}</Link>}>
            {zone ? t('home.today.inZone', { zone: t(`zone.${zone}`) }) : t('home.today.title')}
          </SectionTitle>
          {today === null ? <ActivityCardSkeleton /> : today.length === 0 ? <p className="muted">{t('home.today.empty')}</p> : today.slice(0, 3).map((a) => <ActivityCard key={a.id} a={a} my={mine.state[a.id]} />)}
        </section>
        <Footer />
      </div>
      {picking ? <ZonePicker value={zone} allowAll onPick={(z) => { setZone(z); storeZone(z); }} onClose={() => setPicking(false)} /> : null}
    </Screen>
  );
}
