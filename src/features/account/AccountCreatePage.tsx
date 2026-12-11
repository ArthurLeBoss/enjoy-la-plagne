import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, Button } from '../../ui/primitives';
import { Checkbox, SelectField, Segmented, TextField } from '../../ui/forms';
import { useSession } from '../../session/SessionProvider';
import { ZONE_IDS, type ZoneId } from '../../domain/catalog';
import { ApiError, toApiError } from '../../data/api';
import { defaultStay, stayError, validPseudo, type StayError } from './validation';
import { getCaptchaToken } from './turnstile';
import type { Status } from '../../data/types';

type Errors = { pseudo?: string; adult?: string; stay?: StayError; network?: boolean; taken?: string[] };

/** E07 · Création de compte : pseudo, zone, statut (et dates), 18 ans ou plus. Captcha invisible. */
export function AccountCreatePage() {
  const { t, i18n } = useTranslation();
  const { api, userId, refresh, settings } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const next = (location.state as { next?: string } | null)?.next ?? '/';
  const stay0 = defaultStay();

  const [pseudo, setPseudo] = useState('');
  const [zone, setZone] = useState<ZoneId>('belleplagne');
  const [status, setStatus] = useState<Status>('seasonal');
  const [from, setFrom] = useState(stay0.from);
  const [to, setTo] = useState(stay0.to);
  const [adult, setAdult] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    const errs: Errors = {};
    if (!validPseudo(pseudo)) errs.pseudo = t('account.pseudo.invalid');
    if (!adult) errs.adult = t('account.adult.error');
    if (status === 'visitor') {
      const se = stayError(from, to, settings.visitor_max_days ?? 21);
      if (se) errs.stay = se;
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const p = pseudo.trim();
      if (!(await api.pseudoAvailable(p))) {
        setErrors({ pseudo: t('account.pseudo.takenShort', { pseudo: p }), taken: await api.pseudoSuggestions(p) });
        return;
      }
      if (!userId) await api.signUpAnonymously(await getCaptchaToken().catch(() => { throw new ApiError('captcha'); }));
      await api.createProfile({
        pseudo: p, zone_id: zone, status, lang: i18n.language === 'en' ? 'en' : 'fr',
        stay_from: status === 'visitor' ? from : null, stay_to: status === 'visitor' ? to : null
      });
      const code = await api.regenerateRecoveryCode();
      await refresh();
      navigate('/compte/code', { replace: true, state: { code, next } });
    } catch (err) {
      const ae = toApiError(err);
      if (ae.code === 'pseudo_taken') setErrors({ pseudo: t('account.pseudo.takenShort', { pseudo: pseudo.trim() }), taken: await api.pseudoSuggestions(pseudo.trim()).catch(() => []) });
      else if (ae.code === 'stay_too_long') setErrors({ stay: 'tooLong' });
      else if (ae.code === 'stay_in_past') setErrors({ stay: 'past' });
      else setErrors({ network: true });
    } finally {
      setBusy(false);
    }
  }

  const takenText = errors.taken?.length
    ? t('account.pseudo.taken', { pseudo: pseudo.trim(), suggestion1: errors.taken[0] ?? '', suggestion2: errors.taken[1] ?? errors.taken[0] ?? '' })
    : errors.pseudo;

  return (
    <Screen cta>
      <Header back={<BackButton />} title={t('account.title')} sub={t('account.intro')} size="m" />
      <form className="screen__body" onSubmit={submit} noValidate>
        {errors.network ? (
          <Banner kind="danger" action={<button type="submit" className="banner__action">{t('common.retry')}</button>}>{t('account.error.network')}</Banner>
        ) : null}
        <TextField
          label={t('account.pseudo.label')}
          help={t('account.pseudo.help')}
          error={takenText}
          value={pseudo}
          onChange={(e) => { setPseudo(e.target.value); setErrors((x) => ({ ...x, pseudo: undefined, taken: undefined })); }}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          required
        />
        {errors.taken?.length ? (
          <div className="row row--wrap" aria-label={t('account.pseudo.suggestions')}>
            {errors.taken.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => { setPseudo(s); setErrors({}); }}>{s}</button>
            ))}
          </div>
        ) : null}
        <SelectField label={t('account.zone.label')} value={zone} onChange={(v) => setZone(v as ZoneId)} options={ZONE_IDS.map((z) => ({ value: z, label: t(`zone.${z}`) }))} />
        <div className="field">
          <span className="field__label" id="status-label">{t('account.status.label')}</span>
          <Segmented<Status>
            label={t('account.status.label')}
            value={status}
            onChange={setStatus}
            options={[{ value: 'seasonal', label: t('account.status.seasonal') }, { value: 'visitor', label: t('account.status.visitor') }]}
          />
        </div>
        {status === 'visitor' ? (
          <div className="stack stack--s">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
              <TextField type="date" label={t('account.dates.from')} value={from} onChange={(e) => setFrom(e.target.value)} />
              <TextField type="date" label={t('account.dates.to')} value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            {errors.stay ? (
              <span role="alert" className="field__error">{t(`account.dates.${errors.stay}`)}</span>
            ) : (
              <span className="field__help">{t('account.dates.help')}</span>
            )}
          </div>
        ) : null}
        <Checkbox label={t('account.adult._')} checked={adult} onChange={(v) => { setAdult(v); setErrors((x) => ({ ...x, adult: undefined })); }} error={errors.adult} />
        <Button type="submit" kind="primary" loading={busy}>{t('account.submit')}</Button>
        <Link to="/compte/retrouver" state={{ next }} className="btn btn--ghost btn--m">{t('account.recover.link')}</Link>
        <p className="small muted legal-links">
          {t('account.legalLinks')} <Link to="/mentions-legales">{t('footer.legal')}</Link> · <Link to="/confidentialite">{t('footer.privacy')}</Link>
        </p>
      </form>
    </Screen>
  );
}
