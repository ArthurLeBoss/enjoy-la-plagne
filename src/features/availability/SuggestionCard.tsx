import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { isEnabled } from '../../flags';
import { formatDay, relativeDay } from '../../lib/dates';
import type { Suggestion } from '../../data/types';

/** V2 · J12 : « 3 personnes de ton niveau sont libres mardi », avec un bouton qui préremplit une sortie. */
export function SuggestionCard() {
  const { t, i18n } = useTranslation();
  const s = useSession();
  const [sugg, setSugg] = useState<Suggestion | null>(null);
  const on = isEnabled('v2Suggestions');
  useEffect(() => {
    if (!on || !s.profile) return;
    void s.api.suggestions().then((x) => setSugg(x.sort((a, b) => b.n - a.n)[0] ?? null)).catch(() => undefined);
  }, [on, s.api, s.profile]);
  if (!on || !sugg) return null;
  const rel = relativeDay(`${sugg.day}T12:00:00Z`);
  const when = rel === 'today' || rel === 'tomorrow' ? t(`common.${rel}`).toLowerCase() : formatDay(`${sugg.day}T12:00:00Z`, i18n.language);
  return (
    <div className="card" style={{ background: 'var(--color-info-bg)', borderColor: 'transparent' }} role="note">
      <b className="row"><Icon name="users" size={20} />{t('suggest.text', { count: sugg.n, day: when })}</b>
      {s.canPublish ? <Link to={`/activites/nouvelle?jour=${sugg.day}`} className="btn btn--secondary btn--m">{t('suggest.cta')}</Link> : null}
    </div>
  );
}
