import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BackButton, Footer, Header, Screen } from '../ui/layout';
import { SectionTitle } from '../ui/primitives';
import { isEnabled } from '../flags';

const WHO = ['pseudo', 'posts', 'participants', 'chat', 'dates', 'code'] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="stack stack--s legal-section">
      <SectionTitle>{title}</SectionTitle>
      {children}
    </section>
  );
}

/**
 * E17 · Confidentialité, en langage simple. Chaque phrase correspond au fonctionnement réel
 * (relu dans le code : tables, purge de saison, stockage du navigateur, services tiers).
 */
export function PrivacyPage() {
  const { t } = useTranslation();
  const v1 = isEnabled('v1');
  const lieux = isEnabled('bonsPlans');
  return (
    <Screen>
      <Header back={<BackButton />} title={t('legal.privacy.title')} sub={t('legal.privacy.intro')} size="m" />
      <div className="screen__body stack--l">
        {v1 ? (
          <>
            <Section title={t('legal.privacy.keep')}><p>{t('legal.privacy.keepText')}</p></Section>
            <Section title={t('legal.privacy.never')}><p>{t('legal.privacy.neverText')}</p></Section>
            <Section title={t('legal.privacy.who')}>
              <dl>
                {WHO.map((k) => (
                  <div key={k} className="info-row" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }}>
                    <dt style={{ color: 'var(--color-ink)', fontSize: 17 }}>{t(`legal.privacy.rows.${k}`)}</dt>
                    <dd style={{ fontSize: 16 }}>{t(`legal.privacy.rows.${k}Who`)}</dd>
                  </div>
                ))}
              </dl>
            </Section>
            <Section title={t('legal.privacy.device')}><p>{t('legal.privacy.deviceText')}</p></Section>
            {lieux ? (
              <Section title={t('legal.privacy.geo')}>
                <p>{t('legal.privacy.geoText')}</p>
                <p>{t('legal.privacy.mapText')}</p>
              </Section>
            ) : null}
            <Section title={t('legal.privacy.services')}><p>{t('legal.privacy.servicesText')}</p></Section>
            <Section title={t('legal.privacy.hosting')}><p>{t('legal.privacy.hostingText')}</p></Section>
            <Section title={t('legal.privacy.delete')}>
              <p>{t('legal.privacy.deleteText')}{lieux ? ` ${t('legal.privacy.deleteLieux')}` : ''}</p>
            </Section>
            <Section title={t('legal.privacy.rights')}>
              <p>{t('legal.privacy.rightsText')}</p>
              <p><Link to="/mentions-legales">{t('footer.legal')}</Link></p>
            </Section>
          </>
        ) : (
          <p>{t('v0.privacy')}</p>
        )}
        <Footer />
      </div>
    </Screen>
  );
}

const MENTIONS = ['editor', 'director', 'contact', 'host', 'db', 'ip', 'resp', 'data', 'rights'] as const;

/**
 * E17 · Mentions légales. Les informations que seul l'éditeur connaît restent entre crochets
 * (liste dans A_COMPLETER.md) : rien n'est inventé.
 */
export function LegalNoticePage() {
  const { t } = useTranslation();
  const lieux = isEnabled('bonsPlans');
  return (
    <Screen>
      <Header back={<BackButton />} title={t('legal.mentions.title')} sub={t('legal.mentions.intro')} size="m" />
      <div className="screen__body stack--l">
        {MENTIONS.map((k) => (
          <Section key={k} title={t(`legal.mentions.${k}.title`)}>
            <p>{t(`legal.mentions.${k}.text`)}{k === 'ip' && lieux ? ` ${t('legal.mentions.ip.osm')}` : ''}{k === 'resp' && lieux ? ` ${t('legal.mentions.resp.lieux')}` : ''}</p>
            {k === 'data' ? <p><Link to="/confidentialite">{t('footer.privacy')}</Link></p> : null}
          </Section>
        ))}
        <Footer />
      </div>
    </Screen>
  );
}
