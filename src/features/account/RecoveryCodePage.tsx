import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Header, Screen } from '../../ui/layout';
import { Banner, Button } from '../../ui/primitives';
import { Checkbox } from '../../ui/forms';

/** E08 · Code de récupération : affiché une seule fois, à noter. */
export function RecoveryCodePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const state = useLocation().state as { code?: string; next?: string } | null;
  const [copied, setCopied] = useState(false);
  const [noted, setNoted] = useState(false);
  if (!state?.code) return <Navigate to="/profil" replace />;
  const code = state.code;

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${code.slice(0, 4)} ${code.slice(4)}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Screen cta>
      <Header title={t('recovery.title')} sub={t('recovery.intro')} size="m" />
      <div className="screen__body">
        <p className="sr-only">{t('recovery.codeLabel')}</p>
        <div className="code" aria-label={`${t('recovery.codeLabel')} : ${code.split('').join(' ')}`} role="img" data-testid="recovery-code">
          {code.split('').map((c, i) => <span key={i} aria-hidden="true">{c}</span>)}
        </div>
        <Button kind="secondary" size="m" icon={copied ? 'check' : 'copy'} onClick={copy}>{copied ? t('recovery.copied') : t('recovery.copy')}</Button>
        <Banner kind="warning">{t('recovery.warning')}</Banner>
        <p className="muted">{t('recovery.showOnce')}</p>
        <Checkbox label={t('recovery.confirm')} checked={noted} onChange={setNoted} />
        <Button kind="primary" disabled={!noted} onClick={() => navigate(state.next ?? '/', { replace: true })}>{t('recovery.continue')}</Button>
      </div>
    </Screen>
  );
}
