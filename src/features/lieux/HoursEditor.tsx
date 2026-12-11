import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet } from '../../ui/layout';
import { Button, IconButton } from '../../ui/primitives';
import { Icon } from '../../ui/Icon';
import type { Horaires, Plage } from '../../lib/horaires';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export const EMPTY_WEEK = (): Horaires => [[], [], [], [], [], [], []];
const DEFAULT_PLAGE: Plage = ['09:00', '18:00'];

/** Une plage vide ou de durée nulle est refusée ; une fin avant le début passe minuit. */
export const plageInvalide = ([a, b]: Plage) => !/^\d\d:\d\d$/.test(a) || !/^\d\d:\d\d$/.test(b) || a === b;
export const horairesValides = (h: Horaires) => h.every((d) => d.length <= 3 && d.every((p) => !plageInvalide(p)));

/** Copier un jour : sur les 7 jours, ou du lundi au vendredi. */
export function copyDay(h: Horaires, from: number, to: 'all' | 'week'): Horaires {
  return h.map((d, i) => (i === from || (to === 'week' && i > 4) ? d : (h[from] ?? []).map((p) => [...p] as Plage)));
}

/** Éditeur d'horaires en grille : chaque jour est fermé ou a 1 à 3 plages. */
export function HoursEditor({ value, onChange }: { value: Horaires; onChange: (h: Horaires) => void }) {
  const { t } = useTranslation();
  const [copy, setCopy] = useState<number | null>(null);
  const setDay = (i: number, d: Plage[]) => onChange(value.map((x, j) => (j === i ? d : x)));

  return (
    <div className="hours-editor">
      {value.map((plages, i) => {
        const day = t(`lieux.days.${DAYS[i]}`);
        const closed = plages.length === 0;
        return (
          <div key={i} role="group" aria-labelledby={`hours-day-${i}`} className="hours-editor__day">
            <span id={`hours-day-${i}`} className="hours-editor__name">{day}</span>
            <div className="hours-editor__body">
              <label className="checkbox">
                <input type="checkbox" checked={closed} onChange={(e) => setDay(i, e.target.checked ? [] : [[...DEFAULT_PLAGE]])} />
                {t('lieux.hours.closed')}
              </label>
              {plages.map((p, k) => (
                <div key={k} className="hours-editor__range">
                  <label>
                    <span className="sr-only">{t('lieux.hours.from', { day, n: k + 1 })}</span>
                    <input className="field__control" type="time" value={p[0]} aria-invalid={plageInvalide(p) || undefined}
                      onChange={(e) => setDay(i, plages.map((x, m) => (m === k ? [e.target.value, x[1]] : x)))} />
                  </label>
                  <span aria-hidden="true">{t('lieux.hours.to')}</span>
                  <label>
                    <span className="sr-only">{t('lieux.hours.until', { day, n: k + 1 })}</span>
                    <input className="field__control" type="time" value={p[1]} aria-invalid={plageInvalide(p) || undefined}
                      onChange={(e) => setDay(i, plages.map((x, m) => (m === k ? [x[0], e.target.value] : x)))} />
                  </label>
                  <IconButton icon="trash" label={t('lieux.hours.removeRange', { day, n: k + 1 })} onClick={() => setDay(i, plages.filter((_, m) => m !== k))} />
                  {p[1] < p[0] && !plageInvalide(p) ? <span className="small muted hours-editor__night">{t('lieux.hours.overnight')}</span> : null}
                  {plageInvalide(p) ? <span className="small field__error hours-editor__night">{t('lieux.hours.invalid')}</span> : null}
                </div>
              ))}
              <div className="row row--wrap">
                {!closed && plages.length < 3 ? (
                  <button type="button" className="link-btn" onClick={() => setDay(i, [...plages, [...DEFAULT_PLAGE]])}>
                    <Icon name="plus" size={18} stroke={2.6} />{t('lieux.hours.addRange')}
                  </button>
                ) : null}
                <button type="button" className="link-btn" onClick={() => setCopy(i)} aria-label={t('lieux.hours.copyLabel', { day })}>
                  <Icon name="copy" size={18} />{t('lieux.hours.copy')}
                </button>
              </div>
            </div>
          </div>
        );
      })}
      {copy !== null ? (
        <Sheet title={t('lieux.hours.copyTitle', { day: t(`lieux.days.${DAYS[copy]}`) })} onClose={() => setCopy(null)}>
          <Button kind="primary" onClick={() => { onChange(copyDay(value, copy, 'all')); setCopy(null); }}>{t('lieux.hours.copyAll')}</Button>
          <Button kind="secondary" onClick={() => { onChange(copyDay(value, copy, 'week')); setCopy(null); }}>{t('lieux.hours.copyWeek')}</Button>
        </Sheet>
      ) : null}
    </div>
  );
}
