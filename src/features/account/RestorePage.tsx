import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, Button } from '../../ui/primitives';
import { TextField } from '../../ui/forms';
import { useSession } from '../../session/SessionProvider';
import { formatCode, normalizeCode } from './validation';
import { isEnabled } from '../../flags';
import { passkeySupported } from './PasskeysSection';

/** E09 · Retrouver mon compte : pseudo + code de 8 caractères. 5 essais, puis attente. */
export function RestorePage() {
  const { t } = useTranslation();
  const { api, refresh } = useSession();
  const navigate = useNavigate();
  const next = (useLocation().state as { next?: string } | null)?.next ?? '/';
  const [pseudo, setPseudo] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lockedMin, setLockedMin] = useState<number | null>(null);
  const [network, setNetwork] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNetwork(false);
    if (pseudo.trim().length < 3 || normalizeCode(code).length !== 8) {
      setError(t('restore.error'));
      return;
    }
    setBusy(true);
    try {
      const r = await api.recover(pseudo.trim(), normalizeCode(code));
      if (r.result === 'ok') {
        await refresh();
        navigate(next, { replace: true, state: { toast: 'restore.success' } });
      } else if (r.result === 'locked') {
        setLockedMin(Math.max(1, Math.ceil(r.retryAfterSeconds / 60)));
      } else {
        setError(t('restore.error'));
      }
    } catch {
      setNetwork(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen cta>
      <Header back={<BackButton />} title={t('restore.title')} sub={t('restore.intro')} size="m" />
      <form className="screen__body" onSubmit={submit} noValidate>
        {isEnabled('v2Passkeys') && (passkeySupported() || api.kind === 'fake') ? (
          <>
            <Button kind="brand" icon="key" onClick={async () => {
              const r = await api.loginWithPasskey().catch(() => ({ result: 'invalid' as const }));
              if (r.result === 'ok') { await refresh(); navigate(next, { replace: true, state: { toast: 'restore.success' } }); }
              else setError(t('passkey.loginFailed'));
            }}>{t('passkey.login')}</Button>
            <p className="small muted" style={{ textAlign: 'center' }}>{t('passkey.orCode')}</p>
          </>
        ) : null}
        {lockedMin ? <Banner kind="danger" icon="lock">{t('restore.tooMany', { count: lockedMin })}</Banner> : null}
        {network ? <Banner kind="danger">{t('account.error.network')}</Banner> : null}
        <TextField label={t('restore.pseudo')} value={pseudo} onChange={(e) => setPseudo(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={20} />
        <TextField
          label={t('restore.field')}
          className="code-input"
          value={code}
          onChange={(e) => { setCode(formatCode(e.target.value)); setError(null); }}
          placeholder={t('restore.placeholder')}
          help={t('restore.help')}
          error={error}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          spellCheck={false}
          inputMode="text"
          maxLength={9}
        />
        <Banner kind="info">
          {t('restore.honest')} <Link to="/compte/nouveau" state={{ next }} style={{ color: 'inherit', fontWeight: 700 }}>{t('restore.new')}</Link>
        </Banner>
        <Button type="submit" kind="primary" loading={busy} disabled={!!lockedMin}>{t('restore.submit')}</Button>
      </form>
    </Screen>
  );
}
