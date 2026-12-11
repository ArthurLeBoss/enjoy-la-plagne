import { test, expect } from '@playwright/test';

// Lot 2 · Étape 3B : un compte neuf choisit une zone, ouvre les idées, active « Tarif saisonnier »,
// choisit une idée ; le formulaire se remplit avec un lieu de la zone ; l'activité est créée ; un second compte la rejoint.
test('idées : du compte neuf à l’activité rejointe par un second compte', async ({ page }) => {
  await page.goto('/compte/nouveau');
  await page.getByLabel('Pseudo').fill('e2e.idees');
  await page.getByLabel('Ta zone').or(page.getByLabel('Zone')).first().selectOption('centre');
  await page.getByRole('checkbox', { name: "J'ai 18 ans ou plus" }).check();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByTestId('recovery-code')).toBeVisible();
  await page.getByRole('checkbox', { name: "Je l'ai noté" }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();

  // Idées depuis le formulaire de création (navigation dans l'app : la démo garde ses données en mémoire).
  await page.locator('.bottom-nav').getByRole('link', { name: 'Activités' }).click();
  await page.getByRole('button', { name: 'Créer' }).first().click();
  await page.getByRole('link', { name: /Une sortie|Une activité/ }).first().click();
  await page.getByRole('link', { name: /Je ne sais pas quoi organiser/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Idées' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Plagne Centre/ })).toBeVisible();
  await page.getByRole('button', { name: 'Tarif saisonnier' }).click();
  const card = page.locator('article', { has: page.getByRole('heading', { name: 'Raclette entre collègues' }) });
  await expect(card.getByText('Tarif saisonnier')).toBeVisible();
  await card.getByRole('link', { name: 'Organiser ça' }).click();

  // Formulaire prérempli : titre, zone, lieu de la zone ; date et heure à choisir.
  await expect(page.getByLabel('Titre')).toHaveValue('Raclette entre collègues');
  await expect(page.getByLabel('Zone')).toHaveValue('centre');
  await expect(page.getByLabel('Lieu public')).toHaveValue('Le Crozet (exemple)');
  await page.getByRole('radio', { name: 'Demain' }).click();
  await page.getByLabel('Heure').fill('20:00');
  await page.getByRole('button', { name: "Publier l'activité" }).click();
  await page.getByRole('link', { name: /Voir/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Raclette entre collègues' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Le Crozet \(exemple\)/ })).toHaveAttribute('href', '/bons-plans/l-crozet');
  const activityUrl = new URL(page.url()).pathname;

  // Second compte (« Retrouver mon compte », sans recharger la démo), qui rejoint.
  // Navigation dans l'app (pas de rechargement : la démo perdrait ses données).
  const go = (path: string) => page.evaluate((p) => { history.pushState({}, '', p); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await go('/compte/retrouver');
  await page.getByLabel('Pseudo').fill('lea_snow');
  await page.getByLabel('Code de récupération').fill('DEMQ2026');
  await page.getByRole('button', { name: 'Retrouver mon compte' }).click();
  await go(activityUrl);
  await expect(page.getByRole('heading', { level: 1, name: 'Raclette entre collègues' })).toBeVisible();
  await page.getByRole('button', { name: 'Je viens' }).click();
  await expect(page.getByText(/Qui vient/)).toBeVisible();
  await expect(page.getByText('lea_snow')).toBeVisible();
});
