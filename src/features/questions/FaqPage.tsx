import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Tag } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { QCATEGORIES, QCATEGORY_ICON, type QCategory } from '../../domain/catalog';
import { formatShortDate, localDay } from '../../lib/dates';
import type { FaqItem } from '../../data/types';

/** E13 · FAQ : réponses épinglées par catégorie, dépliables. */
export function FaqPage() {
  const { t, i18n } = useTranslation();
  const { api } = useSession();
  const [items, setItems] = useState<FaqItem[]>([]);
  const [open, setOpen] = useState<QCategory | null>(null);
  useEffect(() => { void api.faq().then((x) => setItems(x.filter((f) => f.pinned))).catch(() => undefined); }, [api]);

  return (
    <Screen nav>
      <Header back={<BackButton to="/questions" label={t('nav.questions')} />} title={t('faq.title')} sub={t('faq.intro')} size="m" />
      <div className="screen__body">
        {QCATEGORIES.map((c) => {
          // Entrées dans la langue de l'interface ; à défaut, en français.
          const inCat = items.filter((f) => f.category === c);
          const mine = inCat.filter((f) => f.lang === (i18n.language === 'en' ? 'en' : 'fr'));
          const list = mine.length ? mine : inCat.filter((f) => f.lang === 'fr');
          if (!list.length) return null;
          const isOpen = open === c;
          return (
            <section key={c} className="disclosure">
              <button type="button" aria-expanded={isOpen} aria-controls={`faq-${c}`} onClick={() => setOpen(isOpen ? null : c)}>
                <Icon name={QCATEGORY_ICON[c]} size={24} />
                <span style={{ flex: 1 }}>{t(`qcategory.${c}`)}</span>
                <span className="disclosure__count">{list.length}</span>
                <Icon name={isOpen ? 'chevU' : 'chev'} size={22} />
              </button>
              {isOpen ? (
                <div id={`faq-${c}`}>
                  {list.map((f) => (
                    <article key={f.id} className="faq-item" lang={f.lang}>
                      <h3 className="faq-item__q">{f.question}</h3>
                      <p style={{ whiteSpace: 'pre-wrap' }}>{f.answer}</p>
                      <span className="row small muted"><Tag kind="pinned" />{t('faq.updated', { date: formatShortDate(localDay(f.updated_at), i18n.language) })}</span>
                    </article>
                  ))}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </Screen>
  );
}
