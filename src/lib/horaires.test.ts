import { describe, expect, it } from 'vitest';
import { formatHoraires, parseHoraires, statut, ouvertA, type Horaires } from './horaires';

const semaine = (lunVen: [string, string][], sam: [string, string][] = [], dim: [string, string][] = []): Horaires =>
  [lunVen, lunVen, lunVen, lunVen, lunVen, sam, dim];
// 2026-12-07 est un lundi. Les heures ci-dessous sont en UTC (hiver : Paris = UTC + 1).
const at = (iso: string) => new Date(iso);

describe('horaires · statut', () => {
  const h = semaine([['08:00', '18:00']], [['09:00', '19:00']]);
  it('ouvert, avec l’heure de fermeture', () => {
    expect(statut(h, at('2026-12-07T09:00:00Z'))).toEqual({ etat: 'ouvert', fermeA: '18:00', fermeDemain: false });
  });
  it('fermé le soir : ouvre demain', () => {
    expect(statut(h, at('2026-12-07T19:00:00Z'))).toEqual({ etat: 'ferme', prochain: { quand: 'demain', jour: 1, heure: '08:00' } });
  });
  it('fermé tôt le matin : ouvre aujourd’hui', () => {
    expect(statut(h, at('2026-12-07T05:00:00Z'))).toEqual({ etat: 'ferme', prochain: { quand: 'aujourdhui', jour: 0, heure: '08:00' } });
  });
  it('jour fermé (dimanche) : prochaine ouverture lundi', () => {
    expect(statut(h, at('2026-12-13T11:00:00Z'))).toEqual({ etat: 'ferme', prochain: { quand: 'demain', jour: 0, heure: '08:00' } });
    expect(statut(h, at('2026-12-12T20:00:00Z'))).toEqual({ etat: 'ferme', prochain: { quand: 'jour', jour: 0, heure: '08:00' } });
  });
  it('plusieurs plages : fermé entre les deux', () => {
    const resto = semaine([['12:00', '14:30'], ['19:00', '23:00']]);
    expect(statut(resto, at('2026-12-07T12:00:00Z')).etat).toBe('ouvert'); // 13:00
    expect(statut(resto, at('2026-12-07T14:00:00Z'))).toEqual({ etat: 'ferme', prochain: { quand: 'aujourdhui', jour: 0, heure: '19:00' } }); // 15:00
    expect(statut(resto, at('2026-12-07T19:00:00Z'))).toEqual({ etat: 'ouvert', fermeA: '23:00', fermeDemain: false }); // 20:00
  });
  it('plage après minuit : ouvert le soir et encore la nuit suivante', () => {
    const bar = semaine([['18:00', '02:00']]);
    expect(statut(bar, at('2026-12-07T21:00:00Z'))).toEqual({ etat: 'ouvert', fermeA: '02:00', fermeDemain: true }); // lun 22:00
    expect(statut(bar, at('2026-12-08T00:30:00Z'))).toEqual({ etat: 'ouvert', fermeA: '02:00', fermeDemain: false }); // mar 01:30
    expect(statut(bar, at('2026-12-08T01:30:00Z')).etat).toBe('ferme'); // mar 02:30
    // vendredi soir jusqu'à samedi 2 h, alors que samedi est fermé
    expect(statut(bar, at('2026-12-12T00:30:00Z')).etat).toBe('ouvert'); // sam 01:30
  });
  it('changement d’heure (printemps, 29 mars 2026) : l’heure locale fait foi', () => {
    const bar = semaine([['22:00', '04:00']], [['22:00', '04:00']], [['22:00', '04:00']]);
    // dimanche 29 mars, 03:30 heure d'été = 01:30 UTC : encore dans la plage de samedi soir
    expect(statut(bar, at('2026-03-29T01:30:00Z'))).toEqual({ etat: 'ouvert', fermeA: '04:00', fermeDemain: false });
    // 04:30 heure d'été = 02:30 UTC : fermé
    expect(statut(bar, at('2026-03-29T02:30:00Z')).etat).toBe('ferme');
  });
  it('changement d’heure (automne, 25 octobre 2026)', () => {
    const h2 = semaine([['08:00', '18:00']], [], [['08:00', '18:00']]);
    // dimanche 25 octobre, 08:30 heure d'hiver = 07:30 UTC
    expect(statut(h2, at('2026-10-25T07:30:00Z')).etat).toBe('ouvert');
    // 07:30 heure d'hiver = 06:30 UTC (en heure d'été, on aurait cru 08:30)
    expect(statut(h2, at('2026-10-25T06:30:00Z')).etat).toBe('ferme');
  });
  it('horaires inconnus ou invalides', () => {
    expect(statut(null, at('2026-12-07T09:00:00Z'))).toEqual({ etat: 'inconnu' });
    expect(ouvertA(null, at('2026-12-07T09:00:00Z'))).toBeNull();
    expect(statut([[['8h', '18h']]] as never, at('2026-12-07T09:00:00Z'))).toEqual({ etat: 'inconnu' });
  });
});

describe('horaires · format CSV', () => {
  it('lit le format du fichier', () => {
    const r = parseHoraires('lun-ven 08:00-18:00; sam 09:00-19:00; dim ferme');
    expect(r).toEqual({ ok: true, horaires: semaine([['08:00', '18:00']], [['09:00', '19:00']], []) });
  });
  it('plusieurs plages, plage après minuit, intervalle qui fait le tour (ven-lun)', () => {
    const r = parseHoraires('mar-jeu 12:00-14:30,19:00-23:00; ven-lun 18:00-02:00');
    expect(r.ok && r.horaires[4]).toEqual([['18:00', '02:00']]);
    expect(r.ok && r.horaires[1]).toEqual([['12:00', '14:30'], ['19:00', '23:00']]);
    expect(r.ok && formatHoraires(r.horaires)).toBe('lun 18:00-02:00; mar 12:00-14:30,19:00-23:00; mer 12:00-14:30,19:00-23:00; jeu 12:00-14:30,19:00-23:00; ven 18:00-02:00; sam 18:00-02:00; dim 18:00-02:00');
  });
  it('erreurs lisibles', () => {
    expect(parseHoraires('lun-ven 8h-18h; sam-dim ferme')).toEqual({ ok: false, erreur: 'plage « 8h-18h » illisible (format 08:00-18:00)' });
    expect(parseHoraires('lun-ven 08:00-18:00')).toEqual({ ok: false, erreur: 'jours sans horaires : sam, dim (écrire « ferme » s\'il est fermé)' });
    expect(parseHoraires('lundi 08:00-18:00')).toMatchObject({ ok: false, erreur: expect.stringContaining('jour inconnu') });
    expect(parseHoraires('lun-dim 08:00-18:00; lun ferme')).toEqual({ ok: false, erreur: 'lun est donné deux fois' });
    expect(parseHoraires('lun-dim 01:00-02:00,03:00-04:00,05:00-06:00,07:00-08:00')).toMatchObject({ ok: false, erreur: expect.stringContaining('3 au plus') });
    expect(parseHoraires('lun-dim 25:00-02:00')).toMatchObject({ ok: false });
  });
});
