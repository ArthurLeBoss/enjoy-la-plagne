import { test, expect } from '@playwright/test';

test('parcours complet : compte, Je viens, chat, question', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Seul·e ce soir/ })).toBeVisible();
  await page.getByRole('link', { name: /^Activités/ }).first().click();
  await page.getByRole('link', { name: /Première trace avant le service/ }).first().click();
  await page.getByRole('button', { name: 'Je viens' }).click();
  // Le compte se crée au moment d'agir.
  await page.getByLabel('Pseudo').fill('e2e.saisonnier');
  await page.getByRole('checkbox', { name: "J'ai 18 ans ou plus" }).check();
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByTestId('recovery-code')).toBeVisible();
  await page.getByRole('checkbox', { name: "Je l'ai noté" }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  // Retour à l'activité d'origine.
  await page.getByRole('button', { name: 'Je viens' }).click();
  await expect(page.getByText(/Qui vient/)).toBeVisible();
  await page.getByRole('link', { name: /Ouvrir le chat/ }).click();
  await page.getByLabel('Écris au groupe').fill('Salut, je viens avec un pote');
  await page.getByRole('button', { name: 'Envoyer' }).click();
  await expect(page.getByText('Salut, je viens avec un pote')).toBeVisible();
  // Une question (navigation dans l'app : la démo garde ses données en mémoire).
  await page.getByRole('link', { name: 'Retour' }).click();
  await page.getByRole('link', { name: 'Activités' }).first().click();
  await page.locator('.bottom-nav').getByRole('link', { name: 'Questions' }).click();
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByRole('link', { name: /Une question/ }).click();
  await page.getByLabel('Ta question').fill('Navette de nuit pour Belle Plagne');
  await expect(page.getByText('Ça ressemble à ces questions. La réponse est peut-être déjà là.')).toBeVisible();
});

test('réseau lent simulé : l’accueil s’affiche vite, puis marche hors ligne', async ({ page, context }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  // Profil « 3G lente » : 400 ms de latence, 400 kbit/s.
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 50_000, uploadThroughput: 50_000 });
  const t0 = Date.now();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Seul·e ce soir/ })).toBeVisible({ timeout: 20_000 });
  const ms = Date.now() - t0;
  test.info().annotations.push({ type: 'temps 3G lente', description: `${ms} ms` });
  console.log(`Accueil affiché en 3G lente : ${ms} ms`);
  expect(ms).toBeLessThan(15_000);
  // Une fois le service worker installé, l'app se rouvre hors ligne.
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await page.waitForFunction(() => navigator.serviceWorker?.controller !== null, null, { timeout: 15_000 }).catch(() => undefined);
  await page.reload();
  await cdp.detach(); // la session CDP (3G simulée) écraserait l'état hors ligne
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Seul·e ce soir/ })).toBeVisible();
  await expect(page.getByText('Pas de réseau. Ce que tu vois peut dater un peu.')).toBeVisible();
  await context.setOffline(false);
});

test('desktop : liste et détail en deux colonnes', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto('/activites');
  await expect(page.locator('.topbar')).toBeVisible();
  await expect(page.locator('.bottom-nav')).toBeHidden();
  await page.getByRole('link', { name: /Première trace avant le service/ }).first().click();
  await expect(page.locator('.desk-aside').getByRole('button', { name: 'Je viens' })).toBeVisible();
  await page.close();
});
