import { useTranslation } from 'react-i18next';
import { BackButton, Footer, Header, Screen } from '../ui/layout';
import { SectionTitle } from '../ui/primitives';
import { isEnabled } from '../flags';

const WHO = ['pseudo', 'posts', 'participants', 'chat', 'dates', 'code'] as const;

/** E17 · Confidentialité, en langage simple. */
export function PrivacyPage() {
  const { t } = useTranslation();
  const v1 = isEnabled('v1');
  return (
    <Screen>
      <Header back={<BackButton />} title={t('legal.privacy.title')} sub={t('legal.privacy.intro')} size="m" />
      <div className="screen__body stack--l">
        {v1 ? (
          <>
            <section className="stack stack--s">
              <SectionTitle>{t('legal.privacy.keep')}</SectionTitle>
              <p>{t('legal.privacy.keepText')}</p>
            </section>
            <section className="stack stack--s">
              <SectionTitle>{t('legal.privacy.never')}</SectionTitle>
              <p>{t('legal.privacy.neverText')}</p>
            </section>
            <section className="stack stack--s">
              <SectionTitle>{t('legal.privacy.who')}</SectionTitle>
              <dl>
                {WHO.map((k) => (
                  <div key={k} className="info-row" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                    <dt style={{ color: 'var(--color-ink)', fontSize: 17 }}>{t(`legal.privacy.rows.${k}`)}</dt>
                    <dd style={{ fontSize: 16 }}>{t(`legal.privacy.rows.${k}Who`)}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {isEnabled('bonsPlans') ? (
              <section className="stack stack--s">
                <SectionTitle>{t('legal.privacy.geo')}</SectionTitle>
                <p>{t('legal.privacy.geoText')}</p>
                <p>{t('legal.privacy.mapText')}</p>
              </section>
            ) : null}
            <section className="stack stack--s">
              <SectionTitle>{t('legal.privacy.hosting')}</SectionTitle>
              <p>{t('legal.privacy.hostingText')}</p>
            </section>
            <section className="stack stack--s">
              <SectionTitle>{t('legal.privacy.delete')}</SectionTitle>
              <p>{t('legal.privacy.deleteText')}</p>
            </section>
          </>
        ) : (
          <p>{t('v0.privacy')}</p>
        )}
        <Footer />
      </div>
    </Screen>
  );
}

/** E17 · Mentions légales. Le texte définitif est fourni par Arthur (décision légale). */
export function LegalNoticePage() {
  const { t } = useTranslation();
  return (
    <Screen>
      <Header back={<BackButton />} title={t('legal.mentions.title')} size="m" />
      <div className="screen__body">
        <dl>
          <div className="info-row"><dt>{t('legal.mentions.editorLabel')}</dt><dd>{t('legal.mentions.editor')}</dd></div>
          <div className="info-row"><dt>{t('legal.mentions.hostLabel')}</dt><dd>{t('legal.mentions.host')}</dd></div>
          <div className="info-row"><dt>{t('legal.mentions.contactLabel')}</dt><dd>{t('legal.mentions.contact')}</dd></div>
        </dl>
        <Footer />
      </div>
    </Screen>
  );
}
