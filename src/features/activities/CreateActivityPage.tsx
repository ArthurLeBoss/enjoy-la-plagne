import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { BackButton, Header, Screen } from '../../ui/layout';
import { Banner, Button, ButtonLink, CategoryTile, SectionTitle } from '../../ui/primitives';
import { Segmented, SelectField, Stepper, TextArea, TextField, Toggle } from '../../ui/forms';
import { Icon } from '../../ui/Icon';
import { useSession } from '../../session/SessionProvider';
import { LEVELS, ZONE_IDS, type Level, type ZoneId } from '../../domain/catalog';
import { useCategories } from '../../domain/categories';
import { addDays, localDay, zonedToUtc } from '../../lib/dates';
import { toApiError } from '../../data/api';
import { safeUrl } from '../../v0/links';
import type { Activity } from '../../data/types';
import { ActivityCard } from './ActivityCard';
import { useMine } from './useMine';

type Errors = Partial<Record<'title' | 'place' | 'time' | 'category' | 'link' | 'end', string>>;

/** E06 · Créer une activité en 30 secondes. États : remplissage, erreurs, limite atteinte, succès. */
export function CreateActivityPage() {
  const { t, i18n } = useTranslation();
  const s = useSession();
  const [sp] = useSearchParams();
  const mine = useMine();
  const today = localDay(new Date());

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const cats = useCategories();
  const [zone, setZone] = useState<ZoneId>(s.profile?.zone_id ?? 'centre');
  const [place, setPlace] = useState('');
  const [dayMode, setDayMode] = useState<'today' | 'tomorrow' | 'other'>('today');
  const [day, setDay] = useState(today);
  const [time, setTime] = useState('');
  const [end, setEnd] = useState('');
  const [level, setLevel] = useState<Level>('all');
  const [unlimited, setUnlimited] = useState(false);
  const [capacity, setCapacity] = useState(8);
  const [link, setLink] = useState('');
  const [description, setDescription] = useState('');
  const [visitors, setVisitors] = useState(true);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [created, setCreated] = useState<Activity | null>(null);
  const [copied, setCopied] = useState(false);

  // Suggestion (V2) : jour prérempli.
  const jour = sp.get('jour');
  useEffect(() => {
    if (jour && /^\d{4}-\d{2}-\d{2}$/.test(jour) && jour >= today) {
      setDayMode(jour === today ? 'today' : jour === addDays(today, 1) ? 'tomorrow' : 'other');
      setDay(jour);
    }
  }, [jour, today]);

  // « Refaire » : on reprend une sortie passée, sans sa date.
  const from = sp.get('depuis');
  useEffect(() => {
    if (!from) return;
    void s.api.getActivity(from).then((a) => {
      if (!a) return;
      setTitle(a.title); setCategory(a.category); setZone(a.zone_id); setPlace(a.place); setLevel(a.level);
      setUnlimited(a.capacity === null); setCapacity(a.capacity ?? 8); setDescription(a.description ?? ''); setVisitors(a.visitors_allowed);
    });
  }, [from, s.api]);

  const maxActive = s.settings.max_active_activities ?? 3;
  const myActive = mine.acts.filter((a) => a.creator_id === s.profile?.id && a.status === 'active' && new Date(a.ends_at) > new Date());
  const atLimit = myActive.length >= maxActive;

  if (!s.profile || !s.canPublish) {
    return (
      <Screen>
        <Header back={<BackButton label={t('common.cancel')} />} title={t('form.create.title')} size="m" />
        <div className="screen__body">
          <Banner kind="readonly">{s.expired ? t('expired.banner') : t('profile.visitor.help')}</Banner>
        </div>
      </Screen>
    );
  }

  if (created) {
    const url = `${window.location.origin}/activites/${created.id}`;
    return (
      <Screen>
        <Header title={t('create.success.title')} sub={t('create.success.text')} size="m" />
        <div className="screen__body">
          <ActivityCard a={created} />
          <ButtonLink to={`/activites/${created.id}`} kind="primary">{t('create.success.view')}</ButtonLink>
          <Button kind="secondary" icon={copied ? 'check' : 'copy'} onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => undefined)}>
            {copied ? t('common.copied') : t('create.success.share')}
          </Button>
        </div>
      </Screen>
    );
  }

  const chosenDay = dayMode === 'today' ? today : dayMode === 'tomorrow' ? addDays(today, 1) : day;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Errors = {};
    if (title.trim().length < 3) errs.title = t('form.error.title');
    if (!category) errs.category = t('form.error.category');
    if (place.trim().length < 2) errs.place = t('form.error.place');
    if (!time) errs.time = t('form.error.timeMissing');
    let starts: Date | null = null;
    if (time) {
      starts = zonedToUtc(chosenDay, time);
      if (starts.getTime() < Date.now() - 5 * 60_000) errs.time = t('form.error.time');
    }
    let ends: Date | null = null;
    if (end && starts) {
      ends = zonedToUtc(chosenDay, end);
      if (ends <= starts) ends = new Date(ends.getTime() + 86400_000); // fin après minuit
      if (ends.getTime() - starts.getTime() > 24 * 3600_000) errs.end = t('form.error.end');
    }
    if (link.trim() && !safeUrl(link.trim())) errs.link = t('form.error.link');
    setErrors(errs);
    if (Object.keys(errs).length || !starts || !category) return;
    setBusy(true);
    setFailure(null);
    try {
      const id = await s.api.createActivity({
        title: title.trim(), category, zone_id: zone, place: place.trim(), starts_at: starts.toISOString(), ends_at: ends ? ends.toISOString() : null,
        capacity: unlimited ? null : capacity, level, description: description.trim() || null, external_url: link.trim() || null,
        visitors_allowed: visitors, lang: i18n.language === 'en' ? 'en' : 'fr'
      });
      setCreated(await s.api.getActivity(id));
    } catch (err) {
      const code = toApiError(err).code;
      if (code === 'activity_limit') mine.reload();
      setFailure(t(`errors.${code}`, { defaultValue: t('errors.unknown'), count: maxActive }));
    } finally {
      setBusy(false);
    }
  }

  const nErr = Object.keys(errors).length;
  return (
    <Screen cta>
      <Header back={<BackButton label={t('common.cancel')} />} title={t('form.create.title')} sub={t('form.create.subtitle')} size="m" />
      {atLimit ? (
        <div className="screen__body">
          <Banner kind="limit" title={t('create.limit.title')}>{t('create.limit.text', { count: maxActive })}</Banner>
          <SectionTitle right={<span className="small muted">{t('profile.myActivities.limit', { count: myActive.length, max: maxActive })}</span>}>{t('profile.myActivities._')}</SectionTitle>
          {myActive.map((a) => <ActivityCard key={a.id} a={a} my={a.my_state} />)}
          <ButtonLink to="/profil" kind="secondary">{t('create.limit.manage')}</ButtonLink>
        </div>
      ) : (
        <form className="screen__body" onSubmit={submit} noValidate>
          {nErr ? <Banner kind="danger" role="alert">{t('form.error.summary', { count: nErr })}</Banner> : null}
          {failure ? <Banner kind="danger" role="alert">{failure}</Banner> : null}
          <TextField label={t('form.title.label')} placeholder={t('form.title.placeholder')} value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} maxLength={80} />
          <div className="field">
            <span className="field__label" id="cat-label">{t('form.category.label')}</span>
            <div role="radiogroup" aria-labelledby="cat-label" className="row row--wrap">
              {cats.list.filter((c) => c.active).map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={category === c.id} className="chip chip--lead" onClick={() => setCategory(c.id)}>
                  <CategoryTile cat={c.id} size={26} />{c.label}
                </button>
              ))}
            </div>
            {errors.category ? <span role="alert" className="field__error"><Icon name="warn" size={18} />{errors.category}</span> : null}
          </div>
          <SelectField label={t('form.zone.label')} value={zone} onChange={(v) => setZone(v as ZoneId)} options={ZONE_IDS.map((z) => ({ value: z, label: t(`zone.${z}`) }))} />
          <TextField label={t('form.place.label')} placeholder={t('form.place.placeholder')} help={t('form.place.help')} value={place} onChange={(e) => setPlace(e.target.value)} error={errors.place} maxLength={80} />
          <div className="field">
            <span className="field__label">{t('form.date.label')}</span>
            <Segmented label={t('form.date.label')} value={dayMode} onChange={setDayMode}
              options={[{ value: 'today', label: t('common.today') }, { value: 'tomorrow', label: t('common.tomorrow') }, { value: 'other', label: t('form.date.other') }]} />
            {dayMode === 'other' ? <input aria-label={t('common.pickDate')} className="field__control" type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} /> : null}
          </div>
          <TextField type="time" label={t('form.time.label')} value={time} onChange={(e) => setTime(e.target.value)} error={errors.time} />

          <SectionTitle>{t('form.options')}</SectionTitle>
          <TextField type="time" label={t('form.end.label')} optional help={t('form.end.help')} value={end} onChange={(e) => setEnd(e.target.value)} error={errors.end} />
          <div className="field">
            <span className="field__label">{t('form.level.label')}</span>
            <div role="radiogroup" aria-label={t('form.level.label')} className="row row--wrap">
              {LEVELS.map((l) => (
                <button key={l} type="button" role="radio" aria-checked={level === l} className="chip" onClick={() => setLevel(l)}>{t(`level.${l}`)}</button>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="field__label">{t('form.places.label')}</span>
            {unlimited ? null : <Stepper label={t('form.places.label')} value={capacity} min={2} max={30} onChange={setCapacity} />}
            <Toggle label={t('form.places.unlimited')} checked={unlimited} onChange={setUnlimited} />
          </div>
          <TextArea label={t('form.description.label')} optional placeholder={t('form.description.placeholder')} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />
          <TextField type="url" inputMode="url" label={t('form.link.label')} optional placeholder={t('form.link.placeholder')} help={t('form.link.warning')} value={link} onChange={(e) => setLink(e.target.value)} error={errors.link} />
          <Toggle label={t('form.visitors.label')} help={t('form.visitors.help')} checked={visitors} onChange={setVisitors} />
          <Button type="submit" kind="primary" loading={busy}>{t('form.create.submit')}</Button>
          <p className="small muted">{t('form.privacyNote')}</p>
        </form>
      )}
    </Screen>
  );
}
