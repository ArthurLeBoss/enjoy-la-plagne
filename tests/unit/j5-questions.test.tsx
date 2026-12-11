import { describe, expect, it, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mountV1, NOW } from './harness';
import { setFlagOverrides } from '../../src/flags';
import { seedDemo } from '../../src/data/demoSeed';

beforeEach(() => setFlagOverrides({}));

describe('J5 · questions', () => {
  it('liste, onglets Sans réponse et Résolues, entrée FAQ', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/questions' });
    expect(await screen.findByRole('link', { name: /Une laverie ouverte le dimanche/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /FAQ/ })).toBeInTheDocument();
    await u.click(screen.getByRole('tab', { name: 'Résolues' }));
    expect(await screen.findByRole('link', { name: /Dernière navette Belle Plagne/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Une laverie/ })).toBeNull();
    await u.click(screen.getByRole('tab', { name: 'Sans réponse' }));
    expect(await screen.findByRole('link', { name: /Any cheap gym/ })).toBeInTheDocument();
  });

  it('recherche avec résultats, puis recherche vide qui invite à poser la question', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/questions' });
    await u.type(await screen.findByRole('searchbox'), 'navette{Enter}');
    expect(await screen.findByText('2 résultats pour « navette »')).toBeInTheDocument();
    await u.clear(screen.getByRole('searchbox'));
    await u.type(screen.getByRole('searchbox'), 'laverie 1800{Enter}');
    expect(await screen.findByText('Aucune question sur « laverie 1800 ».')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Poser la question' })).toBeInTheDocument();
  });

  it('filtre de langue FR · EN', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/questions' });
    await screen.findByRole('link', { name: /Any cheap gym/ });
    await u.click(screen.getByRole('button', { name: 'FR · EN' }));
    expect(await screen.findByRole('button', { name: 'FR', pressed: true })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Any cheap gym/ })).toBeNull();
  });
});

describe('J5 · poser une question', () => {
  it('une question proche d’une existante affiche des suggestions', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/questions/nouvelle', as: 'marie.v' });
    await u.type(await screen.findByLabelText('Ta question'), 'Navette de nuit pour Belle Plagne');
    expect(await screen.findByText('Ça ressemble à ces questions. La réponse est peut-être déjà là.', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Dernière navette Belle Plagne/ })).toBeInTheDocument();
    await u.clear(screen.getByLabelText('Ta question'));
    await u.type(screen.getByLabelText('Ta question'), 'Coloc dispo en janvier ?');
    expect(await screen.findByText('Aucune question proche. Tu es le premier à la poser.', {}, { timeout: 2000 })).toBeInTheDocument();
  });

  it('publie, suit sa question d’office, puis refuse au-delà de la limite du jour', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    state.settings.questions_per_day = 2; // marie.v a déjà posé une question aujourd'hui
    await mountV1({ path: '/questions/nouvelle', as: 'marie.v', state });
    await u.type(await screen.findByLabelText('Ta question'), 'Coloc dispo en janvier à Plagne 1800 ?');
    await u.click(screen.getByRole('radio', { name: /Logement/ }));
    await u.click(screen.getByRole('button', { name: 'Publier la question' }));
    expect(await screen.findByRole('heading', { name: 'Coloc dispo en janvier à Plagne 1800 ?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suivie' })).toBeInTheDocument();
    await mountV1({ path: '/questions/nouvelle', as: 'marie.v', state });
    const forms = await screen.findAllByLabelText('Ta question');
    await u.type(forms[forms.length - 1] as HTMLElement, 'Encore une question pour aujourd’hui');
    const radios = screen.getAllByRole('radio', { name: /Santé/ });
    await u.click(radios[radios.length - 1] as HTMLElement);
    const btns = screen.getAllByRole('button', { name: 'Publier la question' });
    await u.click(btns[btns.length - 1] as HTMLElement);
    expect(await screen.findByText("Tu as posé 2 questions aujourd'hui. Reviens demain, ou cherche dans la FAQ.")).toBeInTheDocument();
  });

  it('un vacancier ne pose pas de question', async () => {
    await mountV1({ path: '/questions/nouvelle', as: 'jake_uk' });
    expect(await screen.findByText(/Poser une question est réservé aux saisonniers/)).toBeInTheDocument();
  });
});

describe('J5 · réponses', () => {
  it('répondre, voter utile, puis l’auteur marque comme résolu', async () => {
    const u = userEvent.setup();
    const state = seedDemo(() => NOW);
    const { unmount } = await mountV1({ path: '/questions/q-laverie', as: 'lea_snow', state });
    expect(await screen.findByText('Pas encore de réponse.')).toBeInTheDocument();
    await u.type(screen.getByLabelText('Ta réponse'), 'Celle de la galerie ouvre le dimanche matin.');
    await u.click(screen.getByRole('button', { name: 'Répondre' }));
    expect(await screen.findByText('Celle de la galerie ouvre le dimanche matin.')).toBeInTheDocument();
    unmount();
    await mountV1({ path: '/questions/q-laverie', as: 'marco.bp', state });
    await u.click(await screen.findByRole('button', { name: /Utile · 0/ }));
    expect(await screen.findByRole('button', { name: /Utile · 1/, pressed: true })).toBeInTheDocument();
    await mountV1({ path: '/questions/q-laverie', as: 'sam.cuisine', state });
    const resolves = await screen.findAllByRole('button', { name: 'Marquer comme résolu' });
    await u.click(resolves[resolves.length - 1] as HTMLElement);
    expect(await screen.findByText('Réponse choisie par sam.cuisine')).toBeInTheDocument();
  });

  it('commentaire sur un seul niveau', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/questions/q-navette', as: 'sam.cuisine' });
    const answer = (await screen.findByText(/La dernière part de Belle Plagne/)).closest('article') as HTMLElement;
    expect(within(answer).getByText(/Confirmé, je l'ai prise samedi/)).toBeInTheDocument();
    await u.click(within(answer).getByRole('button', { name: 'Commenter' }));
    await u.type(within(answer).getByLabelText('Ton commentaire'), 'Merci !');
    await u.click(within(answer).getByRole('button', { name: 'Envoyer le commentaire' }));
    expect(await within(answer).findByText('Merci !')).toBeInTheDocument();
    expect(within(answer).queryAllByRole('button', { name: 'Commenter' })).toHaveLength(1);
  });

  it('réponses masquées : par la modération ou après signalements', async () => {
    const state = seedDemo(() => NOW);
    const a = state.answers.find((x) => x.id === 'r-3');
    if (a) { a.hidden = true; a.hidden_reason = 'reports'; }
    await mountV1({ path: '/questions/q-medecin', state });
    expect(await screen.findByText('Réponse masquée après plusieurs signalements.')).toBeInTheDocument();
    expect(screen.queryByText(/Le cabinet de Plagne Centre/)).toBeNull();
  });

  it('un vacancier ne répond pas mais peut voter utile', async () => {
    await mountV1({ path: '/questions/q-navette', as: 'jake_uk' });
    expect(await screen.findByText(/Répondre est réservé aux saisonniers/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Ta réponse')).toBeNull();
    expect(screen.getAllByRole('button', { name: /Utile/ })[0]).toBeEnabled();
  });
});

describe('J5 · FAQ', () => {
  it('catégories dépliables avec les réponses épinglées', async () => {
    const u = userEvent.setup();
    await mountV1({ path: '/faq' });
    const transport = await screen.findByRole('button', { name: /Transport/ });
    expect(transport).toHaveAttribute('aria-expanded', 'false');
    await u.click(transport);
    expect(transport).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Les navettes entre stations sont payantes ?')).toBeInTheDocument();
    expect(screen.getAllByText('Épinglée').length).toBeGreaterThan(0);
  });
});
