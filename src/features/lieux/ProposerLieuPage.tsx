import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, Button } from '../../ui/primitives';
import { useSession } from '../../session/SessionProvider';
import { toApiError } from '../../data/api';
import type { ZoneId } from '../../domain/catalog';
import { LieuFields, draftToNew, emptyDraft, validateDraft, type DraftErrors, type LieuDraft } from './LieuForm';

/** Proposer un lieu : comptes saisonniers, 3 par jour, reste « proposé » jusqu'à validation par un admin. */
export function ProposerLieuPage() {
  const { t } = useTranslation();
  const s = useSession();
  const navigate = useNavigate();
  const [d, setD] = useState<LieuDraft>(() => emptyDraft((s.profile?.zone_id ?? '') as ZoneId | ''));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const back = <BackButton to="/bons-plans" label={t('common.cancel')} />;

  if (!s.profile) {
    return (
      <Screen>
        <Header back={back} title={t('lieux.propose.title')} size="m" />
        <div className="screen__body">
          <Banner kind="info">{t('lieux.propose.needAccount')}</Banner>
          <Button kind="primary" onClick={() => navigate('/compte/nouveau', { state: { next: '/bons-plans/proposer' } })}>{t('lieux.propose.createAccount')}</Button>
        </div>
      </Screen>
    );
  }
  if (!s.canPublish) {
    return (
      <Screen>
        <Header back={back} title={t('lieux.propose.title')} size="m" />
        <div className="screen__body"><Banner kind="readonly">{s.expired ? t('expired.banner') : t('lieux.propose.seasonalOnly')}</Banner></div>
      </Screen>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateDraft(d, t);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setFailure(null);
    try {
      await s.api.proposerLieu(draftToNew(d));
      navigate('/bons-plans', { replace: true, state: { toast: 'lieux.propose.done' } });
    } catch (err) {
      const code = toApiError(err).code;
      setFailure(code === 'lieu_limit' ? t('lieux.propose.limit') : code === 'duplicate' ? t('lieux.propose.duplicate') : t(`errors.${code}`, { defaultValue: t('errors.unknown') }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Header back={back} title={t('lieux.propose.title')} sub={t('lieux.propose.sub')} size="m" />
      <form className="screen__body" onSubmit={submit} noValidate>
        <LieuFields d={d} set={(p) => setD((x) => ({ ...x, ...p }))} errors={errors} />
        {failure ? <Banner kind="danger">{failure}</Banner> : null}
        <Button type="submit" kind="primary" icon="send" loading={busy}>{t('lieux.propose.submit')}</Button>
        <p className="small muted">{t('lieux.propose.help')}</p>
      </form>
    </Screen>
  );
}
