import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LangTag, QCategoryTag, Tag } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { ago } from '../../lib/dates';
import type { Question } from '../../data/types';

export function useAgo() {
  const { t } = useTranslation();
  return (d: string) => {
    const x = ago(d);
    return t(`time.ago.${x.unit}`, { count: x.n });
  };
}

/** Carte de question : sans réponse, avec réponses, résolue, autre langue. */
export function QuestionCard({ q }: { q: Question }) {
  const { t } = useTranslation();
  const since = useAgo();
  return (
    <Link to={`/questions/${q.id}`} className="q-card">
      <span className="row row--between">
        <QCategoryTag cat={q.category} />
        <span className="row small muted">{since(q.created_at)}<LangTag lang={q.lang} /></span>
      </span>
      <span className="q-card__title" lang={q.lang}>{q.title}</span>
      <span className="row row--between small">
        <span className="muted">{q.zone_id ? t(`zone.${q.zone_id}`) : t('zone.all')}</span>
        {q.status === 'resolved' ? <Tag kind="resolved" /> : q.answer_count === 0 ? <Tag kind="noanswer" /> : (
          <span className="row bold"><Icon name="msg" size={18} />{t('qcard.answers', { count: q.answer_count })}</span>
        )}
      </span>
    </Link>
  );
}
