import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../../ui/layout';
import { Banner, Button } from '../../ui/primitives';
import { LIEU_REPORT_REASONS, REPORT_REASONS, type ReportReason } from '../../domain/catalog';
import { useSession } from '../../session/SessionProvider';
import { useShell } from '../../app/Shell';
import type { ReportTarget } from '../../data/types';

/** E18 · Signaler : motif, envoi, retour clair. La personne signalée ne sait pas qui l'a fait. */
export function ReportSheet({ type, id, onClose, title }: { type: ReportTarget; id: string; onClose: () => void; title?: string }) {
  const { t } = useTranslation();
  const { api } = useSession();
  const { toast } = useShell();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function send() {
    if (!reason) return;
    setBusy(true);
    setError(false);
    try {
      await api.report(type, id, reason);
      toast('report.done');
      onClose();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={title ?? t('report.title')} onClose={onClose}>
      <p>{t('report.intro')}</p>
      {error ? <Banner kind="danger">{t('account.error.network')}</Banner> : null}
      <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
        <legend className="sr-only">{t('report.title')}</legend>
        {(type === 'lieu' ? LIEU_REPORT_REASONS : REPORT_REASONS).map((r) => (
          <label key={r} className="radio-row">
            <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
            {t(`report.reason.${r}`)}
          </label>
        ))}
      </fieldset>
      <Button kind="primary" icon="flag" disabled={!reason} loading={busy} onClick={send}>{t('report.submit')}</Button>
    </Sheet>
  );
}
