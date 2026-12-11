import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Screen, Sheet } from '../../ui/layout';
import { Avatar, Banner, Button, ButtonLink, EmptyState, IconButton, LangTag } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { formatDay, formatTime, relativeDay } from '../../lib/dates';
import { useVisualHeight } from '../../lib/useVisualHeight';
import { toApiError } from '../../data/api';
import type { Activity, ChatMessage, Membership, Participant } from '../../data/types';
import { ReportSheet } from '../moderation/ReportSheet';

const POLL_MS = 20_000;

/** E05 · Chat de l'activité. États : salon vide, actif, fermé, accès retiré. */
export function ChatPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const s = useSession();
  const [a, setA] = useState<Activity | null>(null);
  const [me, setMe] = useState<Membership | null | undefined>(undefined);
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [people, setPeople] = useState<Participant[] | null>(null);
  const [text, setText] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  // Clavier ouvert : l'écran suit la hauteur visible et le dernier message reste en vue.
  const keepEnd = useCallback(() => endRef.current?.scrollIntoView?.({ block: 'end' }), []);
  useVisualHeight(keepEnd);
  const myLang = i18n.language === 'en' ? 'en' : 'fr';

  const loadMessages = useCallback(async () => {
    const list = await s.api.chatMessages(id);
    setMsgs(list);
    void s.api.markRead(id).catch(() => undefined);
  }, [s.api, id]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [act, mem] = await Promise.all([s.api.getActivity(id), s.profile ? s.api.myMembership(id) : Promise.resolve(null)]);
      if (!alive) return;
      setA(act);
      setMe(mem);
      if (mem?.state === 'going') await loadMessages();
    })();
    return () => { alive = false; };
  }, [s.api, s.profile, id, loadMessages]);

  const going = me?.state === 'going';
  // Temps réel, avec un sondage de secours si la connexion temps réel tombe (réseau de station).
  useEffect(() => {
    if (!going) return;
    const off = s.api.subscribeChat(id, () => void loadMessages());
    const poll = window.setInterval(() => void loadMessages(), POLL_MS);
    return () => { off(); window.clearInterval(poll); };
  }, [going, s.api, id, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [msgs.length]);

  if (!a || me === undefined) return <Screen><div className="screen__body" role="status">{t('common.loading')}</div></Screen>;

  const now = Date.now();
  const writeUntil = new Date(a.ends_at).getTime() + (s.settings.chat_write_hours ?? 12) * 3600_000;
  const closed = a.status !== 'active' || now > writeUntil || !s.canWrite;
  const ended = new Date(a.ends_at).getTime() <= now;
  const rel = relativeDay(a.starts_at);
  const sub = `${t('chat.members', { count: a.going_count })} · ${ended ? t('card.ended') : `${rel ? t(`common.${rel}`) : formatDay(a.starts_at, i18n.language)} ${formatTime(a.starts_at)}`}`;

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setError(null);
    try {
      await s.api.sendMessage(id, body, myLang);
      setText('');
      await loadMessages();
    } catch (err) {
      const code = toApiError(err).code;
      setError(t(`errors.${code}`, { defaultValue: t('errors.unknown') }));
    } finally {
      setSending(false);
    }
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  const header = (
    <header className="header" style={{ paddingBottom: 0 }}>
      <div className="header__bar" style={{ gap: 'var(--space-2)', paddingBottom: 'var(--space-3)' }}>
        <Link to={`/activites/${a.id}`} className="icon-btn" aria-label={t('common.back')}><Icon name="back" size={24} stroke={2.4} /></Link>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontSize: 19, fontWeight: 800, lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.title}</h1>
          <p className="small" style={{ color: 'var(--color-on-brand-muted)' }}>{sub}</p>
        </div>
        {going ? <IconButton icon="users" label={t('chat.participants')} onClick={() => void s.api.participants(id).then(setPeople)} /> : null}
      </div>
    </header>
  );

  if (!going) {
    return (
      <Screen>
        {header}
        <div className="screen__body">
          <EmptyState title={t('chat.removed.title')} text={me?.state === 'removed' || me?.state === 'left' ? t('chat.removed.text') : t('activity.access.lockedText')}>
            <ButtonLink to={`/activites/${a.id}`} kind="secondary">{t('chat.removed.cta')}</ButtonLink>
          </EmptyState>
        </div>
      </Screen>
    );
  }

  const userMsgs = msgs.filter((m) => m.kind === 'user');
  // Séparateur de jour devant le premier message de chaque jour.
  const firstOfDay = new Set<string>();
  {
    let prev = '';
    for (const m of msgs) {
      const k = new Date(m.created_at).toDateString();
      if (k !== prev) firstOfDay.add(m.id);
      prev = k;
    }
  }
  return (
    <Screen className="chat-screen">
      {header}
      <div className="chat-log" aria-live="polite" aria-relevant="additions">
        <p className="small muted row" style={{ alignSelf: 'center' }}><Icon name="eye" size={18} />{t('chat.privacy', { count: a.going_count })}</p>
        {msgs.map((m) => {
          const d = new Date(m.created_at);
          const rd = relativeDay(d);
          const sep = firstOfDay.has(m.id) ? <p key={`d-${m.id}`} className="small muted" style={{ alignSelf: 'center', fontWeight: 700 }}>{rd ? t(`common.${rd}`) : formatDay(d, i18n.language)}</p> : null;
          if (m.kind === 'system') {
            const txt = m.system_key === 'joined' ? t('chat.system.joined', { pseudo: m.system_pseudo ?? '' }) : m.system_key === 'cancelled' ? t('chat.system.cancelled') : t('chat.system.opened');
            return [sep, <div key={m.id} role="note" className="bubble--system"><Icon name={m.system_key === 'joined' ? 'user' : 'info'} size={18} /><span>{txt}</span></div>];
          }
          if (m.hidden) {
            return [sep, (
              <div key={m.id} className="bubble bubble--masked">
                <span className="bubble__author">{m.author}</span>
                <div className="bubble__text"><Icon name="eyeOff" size={18} />{t('chat.masked')}</div>
              </div>
            )];
          }
          const mine = m.author_id === s.profile?.id;
          const sel = selected === m.id;
          return [sep, (
            <div key={m.id} className={mine ? 'bubble bubble--me' : 'bubble'}>
              {mine ? null : <span className="bubble__author">{m.author}{m.lang !== myLang ? <LangTag lang={m.lang} /> : null}</span>}
              <button type="button" className="bubble__text" aria-pressed={sel} onClick={() => setSelected(sel ? null : m.id)} onContextMenu={(e) => { e.preventDefault(); setSelected(m.id); }}>
                {m.body}
              </button>
              <span className="bubble__time">{formatTime(m.created_at)}</span>
              {sel && !mine ? <Button kind="secondary" size="s" inline icon="flag" onClick={() => setReporting(m.id)}>{t('chat.report')}</Button> : null}
            </div>
          )];
        })}
        {userMsgs.length === 0 ? <p className="muted" style={{ alignSelf: 'center', textAlign: 'center' }}>{t('chat.empty')}</p> : <p className="small muted" style={{ alignSelf: 'center' }}>{t('chat.longPressHint')}</p>}
        <div ref={endRef} />
      </div>
      {closed ? (
        <div className="composer" style={{ alignItems: 'stretch' }}>
          <Banner kind="readonly" icon="lock">{s.expired ? t('expired.banner') : t('chat.closed')}</Banner>
        </div>
      ) : (
        <form className="composer" onSubmit={send}>
          <label htmlFor="chat-input" className="sr-only">{t('chat.input.placeholder')}</label>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
            {error ? <span role="alert" className="field__error"><Icon name="warn" size={18} />{error}</span> : null}
            <textarea id="chat-input" rows={1} maxLength={500} placeholder={t('chat.input.placeholder')} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
          </div>
          <button type="submit" className="composer__send" aria-label={t('chat.input.send')} disabled={!text.trim() || sending}><Icon name="send" size={22} /></button>
        </form>
      )}

      {people ? (
        <Sheet title={t('activity.participants')} onClose={() => setPeople(null)}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {people.map((p) => (
              <li key={p.user_id} className="list-row">
                <Avatar pseudo={p.pseudo} size={36} highlight={p.user_id === s.profile?.id} />
                <span className="list-row__label">{p.pseudo}{p.user_id === a.creator_id ? ` · ${t('activity.organizer')}` : ''}</span>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
      {reporting ? <ReportSheet type="message" id={reporting} onClose={() => { setReporting(null); setSelected(null); }} /> : null}
    </Screen>
  );
}
