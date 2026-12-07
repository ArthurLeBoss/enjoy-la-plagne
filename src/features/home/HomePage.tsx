import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Footer, Header, Screen } from '../../ui/layout';
import { useSession } from '../../session/SessionProvider';

/** E01 · Accueil (version J2 : promesse et entrées ; l'aperçu des sorties arrive en J3). */
export function HomePage() {
  const { t } = useTranslation();
  const { profile } = useSession();
  return (
    <Screen nav>
      <Header
        over={`${t('app.name')} · ${t('app.station')}`}
        title={t('home.hero.title')}
        sub={profile ? t('home.greeting', { pseudo: profile.pseudo }) : t('home.hero.subtitle')}
      />
      <div className="screen__body">
        <nav className="entries" aria-label={t('home.entriesLabel')}>
          <Link to="/activites" className="entry entry--action"><span className="entry__label">{t('home.entry.activities')}</span><span className="entry__help">{t('home.entry.activitiesHelp')}</span></Link>
          <Link to="/questions" className="entry entry--brand"><span className="entry__label">{t('home.entry.questions')}</span><span className="entry__help">{t('home.entry.questionsHelp')}</span></Link>
        </nav>
        <Footer />
      </div>
    </Screen>
  );
}
