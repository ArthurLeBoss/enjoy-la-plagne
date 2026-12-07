import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Avatar, Banner, Button, ButtonLink, EmptyState, IconButton, LangTag, SectionTitle, Tag } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useRequireAccount, useSession } from '../../session/SessionProvider';
import { toApiError } from '../../data/api';
import type { Answer, Question, ReportTarget } from '../../data/types';
import { ReportSheet } from '../moderation/ReportSheet';
import { useAgo } from './QuestionCard';

/** E12 · Détail d'une question : réponses, utile, commentaires sur un niveau, résolu, suivre, signaler. */
export function QuestionDetailPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const s = useSession();
  const since = useAgo();
  const requireAccount = useRequireAccount();
  const [q, setQ] = useState<Question | null | 'missing'>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [votes, setVotes] = useState<string[]>([]);
  const [following, setFollowing] = useState(false);
  const [text, setText] = useState('');
  const [commentFor, setCommentFor] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [report, setReport] = useState<{ type: ReportTarget; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const myLang = i18n.language === 'en' ? 'en' : 'fr';

  const load = useCallback(async () => {
    const question = await s.api.getQuestion(id);
    if (!question) return setQ('missing');
    const [ans, mine, subs] = await Promise.all([
      s.api.answers(id),
      s.profile ? s.api.myVotes(id) : Promise.resolve([]),
      s.profile ? s.api.subscriptions() : Promise.resolve([])
    ]);
    setQ(question);
    setAnswers(ans);
    setVotes(mine);
    setFollowing(subs.some((x) => x.kind === 'question' && x.target === id));
    if (s.profile) void s.api.markNotificationsRead('answer', id).catch(() => undefined);
  }, [s.api, s.profile, id]);
  useEffect(() => { void load().catch(() => setQ('missing')); }, [load]);

  if (q === null) return <Screen><div className="screen__body" role="status">{t('common.loading')}</div></Screen>;
  if (q === 'missing') {
    return (
      <Screen>
        <Header back={<BackButton to="/questions" label={t('nav.questions')} />} title={t('question.missing')} size="m" />
        <div className="screen__body"><EmptyState title={t('activity.missing.text')}><ButtonLink to="/questions" kind="secondary">{t('nav.questions')}</ButtonLink></EmptyState></div>
      </Screen>
    );
  }

  const isAuthor = s.profile?.id === q.author_id;
  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      after?.();
      await load();
    } catch (e) {
      setError(t(`errors.${toApiError(e).code}`, { defaultValue: t('errors.unknown') }));
    } finally {
      setBusy(false);
    }
  }
  const sorted = [...answers].sort((a, b) => (a.id === q.chosen_answer_id ? -1 : b.id === q.chosen_answer_id ? 1 : 0));
  const chosenBy = q.author?.pseudo ?? '';

  return (
    <Screen cta>
      <Header
        back={<BackButton to="/questions" label={t('nav.questions')} />}
        over={t(`qcategory.${q.category}`)}
        title={q.title}
        size="m"
        sub={t('question.meta', { pseudo: q.author?.pseudo ?? '', zone: q.zone_id ? t(`zone.${q.zone_id}`) : t('zone.all'), ago: since(q.created_at) })}
      />
      <div className="screen__body">
        <div className="row row--wrap">
          {q.status === 'resolved' ? <Tag kind="resolved" /> : answers.length === 0 ? <Tag kind="noanswer" /> : null}
          <LangTag lang={q.lang} />
        </div>
        {s.expired ? <Banner kind="readonly">{t('expired.banner')}</Banner> : null}
        {error ? <Banner kind="danger">{error}</Banner> : null}
        {q.detail ? <p style={{ whiteSpace: 'pre-wrap' }} lang={q.lang}>{q.detail}</p> : null}
        {q.status === 'resolved' ? <p className="small muted row"><Icon name="checkCircle" size={18} />{t('question.resolvedBy', { pseudo: chosenBy })}</p> : null}
        <div className="row">
          <Button kind={following ? 'brand' : 'secondary'} size="s" inline icon={following ? 'check' : 'bell'} aria-pressed={following}
            onClick={() => requireAccount(() => void run(() => s.api.follow('question', q.id, !following)))}>
            {following ? t('question.following') : t('question.follow')}
          </Button>
          <IconButton icon="flag" label={t('common.report')} className="muted" onClick={() => requireAccount(() => setReport({ type: 'question', id: q.id }))} />
        </div>

        {answers.length === 0 ? (
          <EmptyState title={t('question.noAnswer.title')} text={t('question.noAnswer.text')} artWidth={120} />
        ) : (
          <section className="stack">
            <SectionTitle>{t('question.answers', { count: answers.length })}</SectionTitle>
            {sorted.map((a) => {
              if (a.hidden) {
                return (
                  <div key={a.id} className="masked-box"><Icon name="eyeOff" size={20} />{a.hidden_reason === 'reports' ? t('question.answer.maskedReports') : t('question.answer.masked')}</div>
                );
              }
              const voted = votes.includes(a.id);
              const chosen = a.id === q.chosen_answer_id;
              return (
                <article key={a.id} className={chosen ? 'answer answer--chosen' : 'answer'} lang={a.lang}>
                  {chosen ? <span><Tag kind="resolved" label={t('question.chosen')} /></span> : null}
                  <div className="row row--between">
                    <span className="row small">
                      <Avatar pseudo={a.author?.pseudo ?? '?'} size={32} />
                      <span><b>{a.author?.pseudo}</b> <span className="muted">· {a.author ? t(`status.${a.author.status}`) : ''} · {since(a.created_at)}</span></span>
                    </span>
                    {a.lang !== myLang ? <LangTag lang={a.lang} /> : null}
                  </div>
                  <p className="answer__text">{a.body}</p>
                  <div className="row">
                    <button type="button" className="useful" aria-pressed={voted} disabled={a.author_id === s.profile?.id}
                      onClick={() => requireAccount(() => void run(() => s.api.vote(a.id, !voted)))}>
                      <Icon name="thumb" size={18} />{t('question.useful')} · {a.useful_count}
                    </button>
                    {s.canPublish || !s.profile ? (
                      <button type="button" className="link-btn" style={{ textDecoration: 'none', fontWeight: 600 }} onClick={() => requireAccount(() => setCommentFor(commentFor === a.id ? null : a.id))}>{t('question.comment')}</button>
                    ) : null}
                    <IconButton icon="flag" label={t('common.report')} className="muted" style={{ marginLeft: 'auto' }} onClick={() => requireAccount(() => setReport({ type: 'answer', id: a.id }))} />
                  </div>
                  {a.comments.map((c) => (
                    <div key={c.id} className="answer__comment">{c.hidden ? <i className="muted">{t('question.commentForm.masked')}</i> : <><b>{c.author?.pseudo}</b> {c.body}</>}</div>
                  ))}
                  {commentFor === a.id ? (
                    <form className="row" onSubmit={(e) => { e.preventDefault(); if (comment.trim()) void run(() => s.api.commentAnswer(a.id, comment.trim()), () => { setComment(''); setCommentFor(null); }); }}>
                      <label className="sr-only" htmlFor={`c-${a.id}`}>{t('question.commentForm.placeholder')}</label>
                      <input id={`c-${a.id}`} className="field__control" placeholder={t('question.commentForm.placeholder')} value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} />
                      <IconButton icon="send" label={t('question.commentForm.send')} type="submit" />
                    </form>
                  ) : null}
                  {isAuthor && !chosen && s.canWrite ? (
                    <Button kind="secondary" size="m" icon="checkCircle" loading={busy} onClick={() => void run(() => s.api.resolveQuestion(q.id, a.id))}>{t('question.resolve')}</Button>
                  ) : null}
                </article>
              );
            })}
          </section>
        )}
      </div>

      {s.profile && !s.canPublish ? (
        <div className="composer"><Banner kind="readonly">{s.expired ? t('expired.banner') : t('question.visitorNoAnswer')}</Banner></div>
      ) : (
        <form className="composer" onSubmit={(e: FormEvent) => { e.preventDefault(); if (text.trim()) requireAccount(() => void run(() => s.api.answerQuestion(q.id, text.trim(), myLang), () => setText(''))); }}>
          <label htmlFor="answer-input" className="sr-only">{t('question.answer.placeholder')}</label>
          <textarea id="answer-input" rows={1} maxLength={1000} placeholder={t('question.answer.placeholder')} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="composer__send" aria-label={t('question.answer.submit')} disabled={!text.trim() || busy}><Icon name="send" size={22} /></button>
        </form>
      )}
      {report ? <ReportSheet type={report.type} id={report.id} onClose={() => setReport(null)} /> : null}
    </Screen>
  );
}
