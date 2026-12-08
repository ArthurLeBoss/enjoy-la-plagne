import { useTranslation } from 'react-i18next';
import { Sheet } from '../ui/layout';
import { Button } from '../ui/primitives';
import { Icon } from '../ui/Icon';

/** E18 · Avertissement avant un lien externe : les numéros sont visibles dans WhatsApp. */
export function ExternalLinkSheet({ url, onClose }: { url: string; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet title={t('external.sheet.title')} onClose={onClose}>
      <p className="row" style={{ alignItems: 'flex-start', gap: 'var(--space-3)' }}>
        <Icon name="warn" size={22} />
        <span>{t('external.sheet.text')}</span>
      </p>
      <a className="btn btn--primary" href={url} target="_blank" rel="noopener noreferrer" onClick={onClose}>
        <Icon name="ext" size={22} />
        {t('external.sheet.open')}
      </a>
      <Button kind="ghost" size="m" onClick={onClose}>{t('common.cancel')}</Button>
    </Sheet>
  );
}
