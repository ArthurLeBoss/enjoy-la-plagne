import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, Button, Tag } from '../../ui/primitives';
import { SelectField, TextArea, TextField } from '../../ui/forms';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { QCATEGORIES, QCATEGORY_ICON, ZONE_IDS, type QCategory, type ZoneId } from '../../domain/catalog';
import { toApiError } from '../../data/api';
import type { SimilarQuestion } from '../../data/types';

/** E11 · Poser une question : suggestions de questions proches en direct, limite du jour. */
export function AskPage() {
  const { t, i18n } = useTranslation();
  const s = useSession();
  const navigate = useNavigate();
  const initial = (useLocation().state as { title?: string } | null)?.title ?? '';
  const [title, setTitle] = useState(initial);
  const [detail, setDetail] = useState('');
  const [category, setCategory] = useState<QCategory | null>(null);
  const [zone, setZone] = useState<ZoneId | ''>(s.profile?.zone_id ?? '');
  const [similar, setSimilar] = useState<SimilarQuestion[] | null>(null);
  const [errors, setErrors] = useState<{ title?: string; category?: string }>({});
  const [limit, setLimit] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Suggestions de doublons pendant la frappe (300 ms d'attente).
  useEffect(() => {
    if (title.trim().length < 6) {
      setSimilar(null);
      return;
    }
    const id = window.setTimeout(() => void s.api.similarQuestions(title).then(setSimilar).catch(() => setSimilar(null)), 300);
    return () => window.clearTimeout(id);
  }, [title, s.api]);

  if (!s.profile || !s.canPublish) {
    return (
      <Screen>
        <Header back={<BackButton label={t('common.cancel')} />} title={t('ask.title._')} size="m" />
        <div className="screen__body"><Banner kind="readonly">{s.expired ? t('expired.banner') : t('ask.seasonalOnly')}</Banner></div>
      </Screen>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    if (title.trim().length < 8) errs.title = t('ask.error.title');
    if (!category) errs.category = t('form.error.category');
    setErrors(errs);
    if (Object.keys(errs).length || !category) return;
    setBusy(true);
    setFailure(null);
    try {
      const id = await s.api.askQuestion({ title: title.trim(), detail: detail.trim() || null, category, zone_id: zone || null, lang: i18n.language === 'en' ? 'en' : 'fr' });
      navigate(`/questions/${id}`, { replace: true, state: { toast: 'ask.done' } });
    } catch (err) {
      const code = toApiError(err).code;
      if (code === 'question_limit') setLimit(true);
      else setFailure(t(`errors.${code}`, { defaultValue: t('errors.unknown') }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen cta>
      <Header back={<BackButton label={t('common.cancel')} />} title={t('ask.title._')} size="m" />
      <form className="screen__body" onSubmit={submit} noValidate>
        {limit ? (
          <Banner kind="limit" action={<Link to="/faq" className="banner__action">{t('ask.limit.faq')}</Link>}>
            {t('ask.limit._', { count: s.settings.questions_per_day ?? 5 })}
          </Banner>
        ) : null}
        {failure ? <Banner kind="danger">{failure}</Banner> : null}
        <TextField label={t('ask.title.label')} placeholder={t('ask.title.placeholder')} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={140} disabled={limit} />
        {similar && similar.length ? (
          <div className="card" aria-live="polite" style={{ background: 'var(--color-info-bg)', borderColor: 'transparent' }}>
            <b className="row"><Icon name="info" size={20} />{t('ask.similar')}</b>
            {similar.map((x) => (
              <Link key={x.id} to={`/questions/${x.id}`} className="list-row" style={{ borderColor: 'var(--color-line)' }}>
                <span className="list-row__text"><span className="list-row__label">{x.title}</span></span>
                {x.status === 'resolved' ? <Tag kind="resolved" /> : <span className="small bold">{t('qcard.answers', { count: x.answer_count })}</span>}
              </Link>
            ))}
          </div>
        ) : similar ? (
          <p className="small muted row" aria-live="polite"><Icon name="checkCircle" size={18} />{t('ask.noSimilar')}</p>
        ) : null}
        <TextArea label={t('ask.detail.label')} optional placeholder={t('ask.detail.placeholder')} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={1000} disabled={limit} />
        <div className="field">
          <span className="field__label" id="qcat-label">{t('form.category.label')}</span>
          <div role="radiogroup" aria-labelledby="qcat-label" className="row row--wrap">
            {QCATEGORIES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={category === c} className="chip chip--lead" onClick={() => setCategory(c)} disabled={limit}>
                <Icon name={QCATEGORY_ICON[c]} size={20} />{t(`qcategory.${c}`)}
              </button>
            ))}
          </div>
          {errors.category ? <span role="alert" className="field__error"><Icon name="warn" size={18} />{errors.category}</span> : null}
        </div>
        <SelectField label={t('form.zone.label')} value={zone} onChange={(v) => setZone(v as ZoneId | '')} options={[{ value: '', label: t('zone.all') }, ...ZONE_IDS.map((z) => ({ value: z, label: t(`zone.${z}`) }))]} />
        <Button type="submit" kind="primary" loading={busy} disabled={limit}>{t('ask.submit')}</Button>
      </form>
    </Screen>
  );
}
