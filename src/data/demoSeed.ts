/**
 * Données d'exemple des maquettes (pseudos, lieux, horaires), recalées sur la date du jour.
 * Mode démo et tests uniquement. Les entrées de FAQ sont des exemples à faire valider.
 */
import { emptyState, type FakeState } from './fakeApi';
import { addDays, localDay, zonedToUtc } from '../lib/dates';
import type { Activity, Idee, Lieu, Profile, Question } from './types';

export function seedDemo(now: () => Date = () => new Date()): FakeState {
  const s = emptyState(now);
  const today = localDay(now());
  const at = (dayOffset: number, time: string) => zonedToUtc(addDays(today, dayOffset), time).toISOString();
  const old = new Date(now().getTime() - 20 * 86400_000).toISOString();

  const prof = (id: string, pseudo: string, extra: Partial<Profile> = {}): Profile => ({
    id, pseudo, zone_id: 'belleplagne', status: 'seasonal', stay_from: null, stay_to: null, level: null, lang: 'fr', role: 'member', banned_at: null, created_at: old, ...extra
  });
  s.profiles.push(
    prof('u-marco', 'marco.bp'),
    prof('u-lea', 'lea_snow'),
    prof('u-tom', 'tom.b', { zone_id: 'centre' }),
    prof('u-marie', 'marie.v'),
    prof('u-sam', 'sam.cuisine', { zone_id: 'centre' }),
    prof('u-julien', 'julien_74'),
    prof('u-nico', 'nico_pisteur', { zone_id: 'aime2000' }),
    prof('u-jake', 'jake_uk', { status: 'visitor', stay_from: addDays(today, -1), stay_to: addDays(today, 7), lang: 'en' }),
    prof('u-modo', 'modo.enjoy', { role: 'admin', zone_id: 'centre' })
  );

  const act = (id: string, creator: string, a: Partial<Activity>): Activity => ({
    id, creator_id: creator, creator: null, title: '', category: 'autre', zone_id: 'centre', place: '', starts_at: at(0, '19:00'), ends_at: at(0, '23:00'),
    capacity: 8, level: 'all', description: null, visitors_allowed: true, lang: 'fr', status: 'active', cancel_reason: null, going_count: 0,
    waitlist_count: 0, hidden: false, created_at: old, ...a
  });
  s.activities.push(
    act('a-apero', 'u-lea', { title: 'Apéro de fin de service', category: 'bar', zone_id: 'centre', place: 'Terrasse de la galerie', starts_at: at(0, '19:00'), ends_at: at(0, '21:00'), capacity: 10 }),
    act('a-blind', 'u-tom', { title: 'Blind test au bar La Cordée', category: 'soiree', zone_id: '1800', place: 'Bar La Cordée', starts_at: at(0, '21:30'), ends_at: at(0, '23:59'), capacity: 3 }),
    act('a-luge', 'u-julien', { title: 'Luge de nuit', category: 'sport', zone_id: 'belleplagne', place: 'Front de neige', starts_at: at(0, '17:00'), ends_at: at(0, '19:00'), capacity: 10 }),
    act('a-trace', 'u-marco', { title: 'Première trace avant le service', category: 'ski', zone_id: 'belleplagne', place: 'Front de neige', starts_at: at(1, '08:30'), ends_at: at(1, '10:30'), capacity: 6, level: 'confirmed', description: 'Trois ou quatre descentes tant que les pistes sont vides. Retour 10h30 pile, pour ceux qui bossent à 11h.' }),
    act('a-rando', 'u-marco', { title: 'Rando à la frontale', category: 'ski', zone_id: 'bellecote', place: 'Bas de la piste de luge', starts_at: at(1, '18:30'), ends_at: at(1, '21:00'), capacity: 8, level: 'intermediate', visitors_allowed: false }),
    act('a-jeux', 'u-nico', { title: 'Soirée jeux de société', category: 'autre', zone_id: 'village', place: 'Salle hors-sac', starts_at: at(1, '20:00'), ends_at: at(1, '23:00'), capacity: 10 }),
    act('a-foot', 'u-sam', { title: 'Foot en salle', category: 'sport', zone_id: 'aime2000', place: 'Salle omnisports', starts_at: at(2, '18:00'), ends_at: at(2, '20:00'), capacity: 10, status: 'cancelled', cancel_reason: 'Salle prise ce soir-là.' })
  );
  s.links.set('a-trace', 'https://chat.whatsapp.com/exemple');
  const join = (aid: string, uid: string, state: 'going' | 'waitlist' = 'going', mins = 60) =>
    s.members.push({ activity_id: aid, user_id: uid, state, joined_at: new Date(now().getTime() - mins * 60_000).toISOString() });
  for (const a of s.activities) join(a.id, a.creator_id, 'going', 600);
  join('a-trace', 'u-lea', 'going', 300); join('a-trace', 'u-tom', 'going', 200);
  join('a-apero', 'u-tom'); join('a-apero', 'u-marie'); join('a-apero', 'u-sam');
  join('a-blind', 'u-lea'); join('a-blind', 'u-sam'); join('a-blind', 'u-julien', 'waitlist', 30); join('a-blind', 'u-nico', 'waitlist', 20);
  join('a-rando', 'u-lea'); join('a-rando', 'u-julien');
  for (const a of s.activities) {
    a.going_count = s.members.filter((m) => m.activity_id === a.id && m.state === 'going').length;
    a.waitlist_count = s.members.filter((m) => m.activity_id === a.id && m.state === 'waitlist').length;
  }
  const msg = (aid: string, uid: string | null, body: string | null, mins: number, extra: Partial<FakeState['messages'][number]> = {}) =>
    s.messages.push({ id: `m-${s.messages.length}`, activity_id: aid, author_id: uid, author: null, kind: uid ? 'user' : 'system', body, system_key: null, system_pseudo: null, lang: 'fr', hidden: false, created_at: new Date(now().getTime() - mins * 60_000).toISOString(), ...extra });
  msg('a-trace', null, null, 400, { system_key: 'opened' });
  msg('a-trace', 'u-lea', 'Je serai là à 8h20, devant les caisses.', 90);
  msg('a-trace', 'u-tom', "Quelqu'un a un forfait en rab ? Le mien expire ce soir.", 80);
  msg('a-trace', 'u-marco', 'Je monte avec la navette de 8h05.', 70);
  msg('a-trace', 'u-jake', 'Hey! Can I join with a splitboard?', 50, { lang: 'en' });
  msg('a-apero', null, null, 500, { system_key: 'opened' });
  msg('a-apero', 'u-lea', 'On se met au fond, près du poêle.', 15);
  msg('a-apero', 'u-tom', 'Je ramène les cartes.', 10);

  const q = (id: string, author: string, mins: number, x: Partial<Question>): Question => ({
    id, author_id: author, author: null, title: '', detail: null, category: 'daily', zone_id: 'centre', lang: 'fr', status: 'open', chosen_answer_id: null,
    answer_count: 0, hidden: false, created_at: new Date(now().getTime() - mins * 60_000).toISOString(), ...x
  });
  s.questions.push(
    q('q-laverie', 'u-sam', 12, { title: 'Une laverie ouverte le dimanche à Plagne Centre ?', detail: 'Ma machine est en panne et je bosse tous les jours sauf dimanche. Quelqu\'un connaît une laverie ouverte ?', category: 'daily' }),
    q('q-navette', 'u-julien', 60, { title: 'Dernière navette Belle Plagne → Centre, elle passe à quelle heure ?', category: 'transport', zone_id: 'belleplagne', status: 'resolved', chosen_answer_id: 'r-1', answer_count: 2 }),
    q('q-medecin', 'u-marie', 180, { title: 'Un médecin sans rendez-vous près d\'Aime 2000 ?', category: 'health', zone_id: 'aime2000', answer_count: 1 }),
    q('q-gym', 'u-jake', 300, { title: 'Any cheap gym around Aime?', category: 'daily', zone_id: 'aime2000', lang: 'en' }),
    q('q-soleil', 'u-tom', 2 * 1440, { title: 'La navette du soir passe aussi par Plagne Soleil ?', category: 'transport', zone_id: 'soleil', answer_count: 0 })
  );
  s.answers.push(
    { id: 'r-1', question_id: 'q-navette', author_id: 'u-lea', author: null, body: 'La dernière part de Belle Plagne à 23h30 en semaine et à 1h00 le samedi. Les horaires sont affichés à l\'arrêt de la galerie.', lang: 'fr', useful_count: 12, hidden: false, hidden_reason: null, created_at: new Date(now().getTime() - 45 * 60_000).toISOString(), comments: [{ id: 'c-1', answer_id: 'r-1', author: { id: 'u-marco', pseudo: 'marco.bp', status: 'seasonal' }, body: 'Confirmé, je l\'ai prise samedi.', hidden: false, created_at: new Date(now().getTime() - 20 * 60_000).toISOString() }] },
    { id: 'r-2', question_id: 'q-navette', author_id: 'u-tom', author: null, body: 'Attention, pendant les vacances scolaires il y en a une de plus vers 0h15.', lang: 'fr', useful_count: 3, hidden: false, hidden_reason: null, created_at: new Date(now().getTime() - 30 * 60_000).toISOString(), comments: [] },
    { id: 'r-3', question_id: 'q-medecin', author_id: 'u-nico', author: null, body: 'Le cabinet de Plagne Centre prend sans rendez-vous le matin. Arrive avant 9h.', lang: 'fr', useful_count: 5, hidden: false, hidden_reason: null, created_at: new Date(now().getTime() - 120 * 60_000).toISOString(), comments: [] }
  );
  const faq = (category: FakeState['faq'][number]['category'], question: string, answer: string, sort: number, pinned = true) =>
    s.faq.push({ id: `f-${s.faq.length}`, category, question, answer, lang: 'fr', pinned, sort, updated_at: zonedToUtc(addDays(today, -5), '10:00').toISOString() });
  faq('transport', 'Les navettes entre stations sont payantes ?', 'Non, elles sont gratuites. Les horaires sont affichés à chaque arrêt et changent pendant les vacances scolaires.', 1);
  faq('transport', 'Comment rejoindre Aime-La Plagne en bas ?', 'Par la télécabine Montalbert ou les bus réguliers depuis Plagne Centre. Exemple à faire valider.', 2);
  faq('transport', 'Je peux monter le soir sans voiture ?', 'Oui, avec les derniers bus depuis Aime. Exemple à faire valider.', 3);
  faq('housing', 'Mon logement a un souci de chauffage, je fais quoi ?', 'Préviens ton employeur ou ta résidence par écrit, avec une photo. Exemple à faire valider.', 1);
  faq('work', 'Où trouver les offres de dernière minute ?', 'Aux panneaux des galeries et à l\'office du tourisme. Exemple à faire valider.', 1);
  faq('health', 'Où trouver un médecin ?', 'Cabinets à Plagne Centre et Belle Plagne, sur rendez-vous ou le matin. Exemple à faire valider.', 1);
  // Lieux fictifs (démo et tests). Les vrais lieux viennent de lieux.csv (scripts/import-lieux.ts).
  const sem = (lv: [string, string][], sam: [string, string][] = lv, dim: [string, string][] = lv) => [lv, lv, lv, lv, lv, sam, dim];
  const lieu = (id: string, x: Partial<Lieu>): Lieu => ({
    id, nom: '', type: 'autre', zone_id: 'centre', latitude: 45.5056, longitude: 6.6774, description: null, lien: null, acces: null,
    horaires: null, horaires_note: null, tarif_saisonnier: false, detail_tarif: null, statut: 'publie', propose_par: null, created_at: old, ...x
  });
  s.lieux.push(
    lieu('l-cordee', { nom: 'Bar La Cordée (exemple)', type: 'bar', zone_id: '1800', latitude: 45.5118, longitude: 6.6985, description: 'Blind test le mardi, concerts le jeudi.', horaires: sem([['17:00', '02:00']]), tarif_saisonnier: true, detail_tarif: '-10 % avec le pass saisonnier', acces: 'Au bout de la galerie, côté pistes.' }),
    lieu('l-galerie', { nom: 'Terrasse de la galerie (exemple)', type: 'bar', zone_id: 'centre', latitude: 45.5058, longitude: 6.6779, description: 'Grande terrasse au soleil, apéro après le service.', horaires: sem([['10:00', '23:00']]), acces: 'Entrée côté galerie, au niveau -1.' }),
    lieu('l-crozet', { nom: 'Le Crozet (exemple)', type: 'restaurant', zone_id: 'centre', latitude: 45.5049, longitude: 6.6768, description: 'Plat du jour, tartiflette le vendredi.', horaires: sem([['12:00', '14:30'], ['19:00', '22:30']], [['12:00', '14:30'], ['19:00', '22:30']], []), horaires_note: 'Fermé le 25 décembre', tarif_saisonnier: true, detail_tarif: 'Menu saisonnier à 14 €' }),
    lieu('l-skiloc', { nom: 'Glisse Location (exemple)', type: 'location', zone_id: 'belleplagne', latitude: 45.5006, longitude: 6.7009, description: 'Skis, snowboards, raquettes.', horaires: sem([['08:30', '19:00']]), tarif_saisonnier: true, detail_tarif: '-20 % sur la location à la saison' }),
    lieu('l-epicerie', { nom: 'Épicerie du Soleil (exemple)', type: 'magasin', zone_id: 'soleil', latitude: 45.5092, longitude: 6.7051, horaires: sem([['08:00', '12:30'], ['16:00', '19:30']], [['08:00', '19:30']], [['08:00', '12:30']]) }),
    lieu('l-laverie', { nom: 'Laverie du Centre (exemple)', type: 'service', zone_id: 'centre', latitude: 45.5061, longitude: 6.6762, description: 'Machines 8 kg, séchoirs.', horaires: sem([['07:00', '22:00']]) }),
    lieu('l-vue', { nom: 'Belvédère de la Roche (exemple)', type: 'point_de_vue', zone_id: 'bellecote', latitude: 45.4931, longitude: 6.6902, description: 'Vue sur le Mont Blanc au coucher du soleil.', acces: 'Dix minutes à pied depuis le haut du télésiège.' }),
    lieu('l-luge', { nom: 'Piste de luge (exemple)', type: 'autre', zone_id: 'belleplagne', latitude: 45.4999, longitude: 6.6995, horaires: sem([['17:00', '20:00']], [['17:00', '20:00']], []) })
  );
  // Démo seulement : code de récupération connu pour lea_snow, pour essayer « Retrouver mon compte »
  // et passer d'un compte à l'autre sans recharger (les données de démo vivent en mémoire).
  s.codes.set('u-lea', { code: 'DEMQ2026', fails: 0, lockedUntil: 0 });
  // Idées d'activités (sous-ensemble d'idees.csv), dont une inactive qui ne doit jamais apparaître.
  const idee = (id: string, titre: string, categorie: Idee['categorie'], type: Idee['type_lieu_suggere'], zone: string | null, moment: Idee['moment'], description: string, places: number | null, actif = true) =>
    s.idees.push({ id, titre, categorie, type_lieu_suggere: type, zone_id: zone, moment, description, places_suggerees: places, actif });
  idee('i-apero', 'Apéro après le service', 'bar', 'bar', null, 'soir', 'On se retrouve pour décompresser après le boulot. Simple, sans réservation.', 8);
  idee('i-blind', 'Blind test entre saisonniers', 'soiree', 'bar', '1800', 'soir', 'Des équipes de quatre et des chansons de toutes les saisons.', 12);
  idee('i-resto', 'Resto du jour de repos', 'resto', 'restaurant', null, 'soir', "Un vrai repas assis pour ton jour off. On partage l'addition, pas la vaisselle.", 6);
  idee('i-raclette', 'Raclette entre collègues', 'resto', 'restaurant', 'centre', 'soir', 'Le fromage fondu se partage mieux à plusieurs.', 6);
  idee('i-ski', 'Session ski entre saisonniers', 'ski', 'location', 'belleplagne', 'jour', "Quelques descentes ensemble sur ton jour off. On s'adapte au niveau du groupe.", 6);
  idee('i-balade', 'Balade au coucher du soleil', 'balade', 'point_de_vue', null, 'jour', "On marche jusqu'à un beau point de vue pour la fin de journée.", 8);
  idee('i-luge', 'Luge en nocturne', 'sport', 'autre', 'belleplagne', 'soir', 'Quelques descentes de luge pour se défouler après le service.', 8);
  idee('i-courses', "Courses groupées à l'épicerie", 'autre', 'magasin', 'soleil', 'jour', 'On fait les courses ensemble et on partage les gros paquets.', 4);
  idee('i-lessive', 'Lessive et café', 'autre', 'service', 'centre', 'jour', 'On lance une machine à plusieurs et on boit un café en attendant.', 4);
  idee('i-footing', 'Footing du matin', 'sport', null, null, 'jour', 'Un petit tour à allure tranquille avant le service. Tous niveaux.', 6);
  idee('i-off', 'Idée retirée (exemple)', 'bar', 'bar', null, 'soir', 'Cette idée est inactive : elle ne doit jamais apparaître.', null, false);
  return s;
}
