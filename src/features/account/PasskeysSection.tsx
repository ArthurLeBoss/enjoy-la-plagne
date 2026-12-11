import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Banner, Button, IconButton, SectionTitle } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { useShell } from '../../app/Shell';
import { formatShortDate, localDay } from '../../lib/dates';
import type { Passkey } from '../../data/types';

export const passkeySupported = () => typeof window !== 'undefined' && 'PublicKeyCredential' in window;

/** V2 · J13 : Face ID ou empreinte, en plus du code de récupération (qui reste disponible en secours). */
export function PasskeysSection() {
  const { t, i18n } = useTranslation();
  const s = useSession();
  const { toast } = useShell();
  const [keys, setKeys] = useState<Passkey[]>([]);
  const [error, setError] = useState(false);
  const load = () => void s.api.passkeys().then(setKeys).catch(() => undefined);
  useEffect(load, [s.api]);
  const supported = passkeySupported() || s.api.kind === 'fake';

  async function add() {
    setError(false);
    try {
      await s.api.registerPasskey(navigator.platform || null);
      toast('passkey.added');
      load();
    } catch {
      setError(true);
    }
  }

  return (
    <section className="stack stack--s">
      <SectionTitle>{t('passkey.title')}</SectionTitle>
      <p className="small muted">{t('passkey.intro')}</p>
      {!supported ? <Banner kind="info">{t('passkey.unsupported')}</Banner> : null}
      {error ? <Banner kind="danger">{t('passkey.error')}</Banner> : null}
      {keys.map((k) => (
        <div key={k.id} className="list-row">
          <Icon name="key" size={22} />
          <span className="list-row__text">
            <span className="list-row__label">{k.label || t('passkey.device')}</span>
            <span className="list-row__help">{t('passkey.added_on', { date: formatShortDate(localDay(k.created_at), i18n.language) })}</span>
          </span>
          <IconButton icon="trash" label={t('passkey.remove')} onClick={() => void s.api.deletePasskey(k.id).then(load)} />
        </div>
      ))}
      {supported && s.canWrite ? <Button kind="secondary" icon="key" onClick={add}>{t('passkey.add')}</Button> : null}
    </section>
  );
}
