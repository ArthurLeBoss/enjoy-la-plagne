import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import { BackButton, Header, Screen } from '../ui/layout';
import { Button } from '../ui/primitives';

export function siteUrl(): string {
  const env = import.meta.env.VITE_SITE_URL as string | undefined;
  return env && env.startsWith('https://') ? env : window.location.origin;
}

/** QR code de l'adresse du site, à imprimer et coller (logements, salles de pause). */
export function QrPage() {
  const { t } = useTranslation();
  const [svg, setSvg] = useState<string | null>(null);
  const url = siteUrl();
  useEffect(() => {
    void QRCode.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 2, color: { dark: '#1C1B19', light: '#FFFFFF' } }).then(setSvg);
  }, [url]);
  return (
    <Screen>
      <Header back={<BackButton to="/" />} title={t('v0.qr.title')} size="m" />
      <div className="screen__body" style={{ alignItems: 'center', textAlign: 'center' }}>
        <div data-testid="qr" aria-label={url} role="img" style={{ width: 'min(100%, 320px)' }} dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />
        <b style={{ fontSize: 22 }}>{t('v0.qr.text')}</b>
        <p className="muted">{url}</p>
        <Button kind="secondary" icon="copy" inline onClick={() => window.print()}>{t('v0.qr.print')}</Button>
      </div>
    </Screen>
  );
}
