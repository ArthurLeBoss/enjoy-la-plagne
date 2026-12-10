import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Header, Screen } from '../../ui/layout';
import { Banner, Button } from '../../ui/primitives';
import { Checkbox, TextField } from '../../ui/forms';
import { copyText } from '../../lib/clipboard';

/** Même normalisation que « Retrouver mon compte » : ni espaces, ni tirets, majuscules. */
const clean = (s: string) => s.replace(/[\s-]/g, '').toUpperCase();

/** E08 · Code de récupération : affiché une seule fois, à noter. */
export function RecoveryCodePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const state = useLocation().state as { code?: string; next?: string } | null;
  const [copy, setCopy] = useState<'idle' | 'ok' | 'failed'>('idle');
  const [check, setCheck] = useState('');
  const [noted, setNoted] = useState(false);
  if (!state?.code) return <Navigate to="/profil" replace />;
  const code = state.code;
  const formatted = `${code.slice(0, 4)} ${code.slice(4)}`;
  const verdict = clean(check).length === 0 ? null : clean(check) === code ? 'ok' : clean(check).length >= code.length ? 'wrong' : null;

  return (
    <Screen cta>
      <Header title={t('recovery.title')} sub={t('recovery.intro')} size="m" />
      <div className="screen__body">
        <p className="sr-only">{t('recovery.codeLabel')}</p>
        <div className="code" aria-label={`${t('recovery.codeLabel')} : ${code.split('').join(' ')}`} role="img" data-testid="recovery-code">
          {code.split('').map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}
        </div>
        <Button kind="secondary" size="m" icon={copy === 'ok' ? 'check' : 'copy'} onClick={() => void copyText(formatted).then((ok) => setCopy(ok ? 'ok' : 'failed'))}>
          {copy === 'ok' ? t('recovery.copied') : t('recovery.copy')}
        </Button>
        <div aria-live="polite">
          {copy === 'ok' ? <Banner kind="success" role="status">{t('recovery.copiedText')}</Banner> : null}
          {copy === 'failed' ? <Banner kind="warning" role="status">{t('recovery.copyFailed')}</Banner> : null}
        </div>

        <TextField
          label={t('recovery.check.label')}
          optional
          help={verdict ? undefined : t('recovery.check.help')}
          className="code-input"
          value={check}
          onChange={(e) => setCheck(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          error={verdict === 'wrong' ? t('recovery.check.wrong') : undefined}
        />
        {verdict === 'ok' ? <Banner kind="success" role="status">{t('recovery.check.ok')}</Banner> : null}

        <Banner kind="warning">{t('recovery.warning')}</Banner>
        <p className="muted">{t('recovery.showOnce')}</p>
        <Checkbox label={t('recovery.confirm')} checked={noted} onChange={setNoted} />
        <Button kind="primary" disabled={!noted} onClick={() => navigate(state.next ?? '/', { replace: true })}>{t('recovery.continue')}</Button>
      </div>
    </Screen>
  );
}
