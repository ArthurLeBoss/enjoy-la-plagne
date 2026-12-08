import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackButton, Header, Screen, Sheet } from '../../ui/layout';
import { Avatar, Banner, Button, ButtonLink, EmptyState, SectionTitle } from '../../ui/primitives';
import { SelectField, Toggle } from '../../ui/forms';
import { useSession } from '../../session/SessionProvider';
import { LEVELS, ZONE_IDS, type Level } from '../../domain/catalog';
import { addDays, formatDay, localDay } from '../../lib/dates';
import type { FreePerson } from '../../data/types';

/** V2 · J11 : saisie rapide des jours libres, visibilité en opt-in, vue « qui est libre ». */
export function AvailabilityPage() {
  const { t, i18n } = useTranslation();
  const s = useSession();
  const today = localDay(new Date());
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const [mine, setMine] = useState<string[]>([]);
  const [visible, setVisible] = useState(false);
  const [consent, setConsent] = useState(false);
  const [day, setDay] = useState(addDays(today, 1));
  const [zone, setZone] = useState('');
  const [level, setLevel] = useState<Level | ''>('');
  const [people, setPeople] = useState<FreePerson[] | null>(null);

  useEffect(() => {
    if (!s.profile) return;
    void s.api.myAvailability().then((a) => { setMine(a.days); setVisible(a.visible); });
  }, [s.api, s.profile]);
  useEffect(() => {
    if (!s.profile) return;
    void s.api.freeOn(day, zone || null, level || null).then(setPeople).catch(() => setPeople([]));
  }, [s.api, s.profile, day, zone, level, visible, mine]);

  if (!s.profile) {
    return (
      <Screen nav>
        <Header title={t('dispos.title')} plain />
        <div className="screen__body"><Banner kind="info">{t('profile.guest.text')}</Banner><ButtonLink to="/compte/nouveau" state={{ next: '/dispos' }} kind="primary">{t('profile.guest.create')}</ButtonLink></div>
      </Screen>
    );
  }
  const toggleDay = (d: string) => {
    const on = !mine.includes(d);
    setMine((m) => (on ? [...m, d] : m.filter((x) => x !== d)));
    void s.api.setAvailabilityDay(d, on).catch(() => setMine((m) => (on ? m.filter((x) => x !== d) : [...m, d])));
  };
  const setVis = async (on: boolean) => {
    await s.api.setAvailabilityVisible(on);
    setVisible(on);
  };

  return (
    <Screen nav>
      <Header back={<BackButton to="/profil" />} title={t('dispos.title')} sub={t('dispos.intro')} size="m" />
      <div className="screen__body">
        {!s.canWrite ? <Banner kind="readonly">{t('expired.banner')}</Banner> : null}
        <section className="card">
          <Toggle label={t('dispos.visible.label')} help={visible ? t('dispos.visible.on') : t('dispos.visible.off')} checked={visible}
            onChange={(on) => (on ? setConsent(true) : void setVis(false))} />
        </section>

        <section className="stack stack--s">
          <SectionTitle>{t('dispos.mine')}</SectionTitle>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(100px, 1fr))', gap: 'var(--space-2)' }} role="group" aria-label={t('dispos.mine')}>
            {days.map((d) => (
              <button key={d} type="button" className="chip" aria-pressed={mine.includes(d)} disabled={!s.canWrite} onClick={() => toggleDay(d)} style={{ justifyContent: 'center' }}>
                {formatDay(`${d}T12:00:00Z`, i18n.language)}
              </button>
            ))}
          </div>
          <SelectField label={t('dispos.level')} value={s.profile.level ?? ''} onChange={(v) => void s.api.updateProfile({ level: (v || null) as Level | null }).then(s.refresh)}
            options={[{ value: '', label: t('dispos.levelNone') }, ...LEVELS.map((l) => ({ value: l, label: t(`level.${l}`) }))]} />
        </section>

        <section className="stack stack--s">
          <SectionTitle>{t('dispos.who')}</SectionTitle>
          <SelectField label={t('form.date.label')} value={day} onChange={setDay} options={days.map((d) => ({ value: d, label: formatDay(`${d}T12:00:00Z`, i18n.language) }))} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <SelectField label={t('form.zone.label')} value={zone} onChange={setZone} options={[{ value: '', label: t('zone.all') }, ...ZONE_IDS.map((z) => ({ value: z, label: t(`zone.${z}`) }))]} />
            <SelectField label={t('form.level.label')} value={level} onChange={(v) => setLevel(v as Level | '')} options={[{ value: '', label: t('activities.filter.all') }, ...LEVELS.filter((l) => l !== 'all').map((l) => ({ value: l, label: t(`level.${l}`) }))]} />
          </div>
          <p className="small muted">{t('dispos.whoPrivacy')}</p>
          {people === null ? null : people.length === 0 ? <EmptyState title={t('dispos.nobody')} artWidth={120} /> : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {people.map((p) => (
                <li key={p.user_id} className="list-row">
                  <Avatar pseudo={p.pseudo} size={36} highlight={p.user_id === s.profile?.id} />
                  <span className="list-row__text"><span className="list-row__label">{p.pseudo}</span><span className="list-row__help">{t(`zone.${p.zone_id}`)}{p.level ? ` · ${t(`level.${p.level}`)}` : ''}</span></span>
                </li>
              ))}
            </ul>
          )}
          {s.canPublish ? <ButtonLink to={`/activites/nouvelle?jour=${day}`} kind="secondary" icon="plus">{t('dispos.propose')}</ButtonLink> : null}
        </section>
      </div>

      {consent ? (
        <Sheet title={t('dispos.consent.title')} onClose={() => setConsent(false)}>
          <p>{t('dispos.consent.text')}</p>
          <ul style={{ margin: 0, paddingLeft: 'var(--space-5)' }}>
            <li>{t('dispos.consent.what')}</li>
            <li>{t('dispos.consent.who')}</li>
            <li>{t('dispos.consent.undo')}</li>
          </ul>
          <Button kind="primary" onClick={() => { setConsent(false); void setVis(true); }}>{t('dispos.consent.accept')}</Button>
          <Button kind="ghost" size="m" onClick={() => setConsent(false)}>{t('dispos.consent.refuse')}</Button>
        </Sheet>
      ) : null}
    </Screen>
  );
}
