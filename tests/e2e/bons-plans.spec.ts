import { test, expect } from '@playwright/test';

// Lot 2 · Bons plans sur la vraie carte (MapLibre, WebGL). Fond de carte local en test (VITE_MAP_STYLE).
test.use({ geolocation: { latitude: 45.5056, longitude: 6.6772 }, timezoneId: 'Europe/Paris' });

test('carte : marqueurs regroupés, panneau de liste, fiche', async ({ page }) => {
  await page.goto('/bons-plans');
  await expect(page.getByRole('region', { name: 'Carte des bons plans' })).toBeVisible();
  await expect(page.locator('.map-pin, .map-cluster').first()).toBeVisible();
  // Le panneau replié est au-dessus de la barre du bas, pas dessous.
  const toggle = await page.getByRole('button', { name: /Voir la liste/ }).boundingBox();
  const nav = await page.locator('.bottom-nav').boundingBox();
  expect(toggle && nav && toggle.y + toggle.height <= nav.y + 1).toBe(true);

  // Chaque lieu est un bouton nommé ; un regroupement se déplie en zoomant.
  await expect(page.getByRole('button', { name: 'Bar La Cordée (exemple)' })).toBeVisible();
  const clusters = await page.locator('.map-cluster').count();
  expect(clusters).toBeGreaterThan(0);
  await page.locator('.map-cluster').first().click();
  await expect.poll(() => page.locator('.map-cluster').count()).toBeLessThan(clusters);

  await page.getByRole('button', { name: /Voir la liste/ }).click();
  await page.getByRole('link', { name: /Le Crozet/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Le Crozet (exemple)' })).toBeVisible();
  await page.getByRole('button', { name: 'Y aller' }).click();
  await expect(page.getByRole('link', { name: 'Ouvrir dans Google Maps' })).toHaveAttribute('href', /travelmode=walking/);
});

test('« Me localiser » : la position n’est demandée qu’au clic et ne part jamais sur le réseau', async ({ page, context }) => {
  const sent: string[] = [];
  page.on('request', (r) => sent.push(r.url() + (r.postData() ?? '')));
  await page.addInitScript(() => {
    const real = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation);
    (window as unknown as { geoCalls: number }).geoCalls = 0;
    navigator.geolocation.getCurrentPosition = (...a: Parameters<Geolocation['getCurrentPosition']>) => {
      (window as unknown as { geoCalls: number }).geoCalls += 1;
      real(...a);
    };
  });
  await page.goto('/bons-plans');
  await page.locator('.map-pin, .map-cluster').first().waitFor();
  expect(await page.evaluate(() => (window as unknown as { geoCalls: number }).geoCalls)).toBe(0);

  await context.grantPermissions(['geolocation']);
  await page.getByRole('button', { name: 'Me localiser' }).click();
  await expect(page.locator('.map-me')).toBeVisible();
  await page.getByRole('button', { name: /Voir la liste/ }).click();
  await expect(page.getByRole('button', { name: 'Les plus proches' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lieu-row').first()).toContainText(/\d+ m/);
  expect(sent.filter((u) => u.includes('45.5056') || u.includes('6.6772'))).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }))).not.toContain('45.5056');
});

test('proposer un lieu : point posé en touchant la carte', async ({ page }) => {
  await page.goto('/bons-plans/proposer?demo_as=marie.v');
  await page.getByLabel('Nom du lieu').fill('Le Petit Refuge');
  await page.getByLabel('Zone').selectOption('centre');
  const map = page.getByRole('region', { name: /touche pour placer/ });
  await map.waitFor();
  await page.waitForTimeout(500);
  await map.click({ position: { x: 150, y: 120 } });
  await expect(page.getByText('Point placé.')).toBeVisible();
  await page.getByRole('button', { name: 'Envoyer ma proposition' }).click();
  await expect(page.getByText('Merci ! Ton lieu sera visible après validation.')).toBeVisible();
});

test('lieu choisi sur la carte : carte compacte, marqueur toujours visible, appui sur la carte pour fermer', async ({ page }) => {
  await page.goto('/bons-plans');
  const panel = page.locator('.lieux-panel');
  await page.locator('.map-pin').first().waitFor();
  const before = (await panel.boundingBox())!;
  // Un marqueur visible au-dessus du panneau.
  let target = page.locator('.map-pin').first();
  for (const pin of await page.locator('.map-pin').all()) {
    const bb = await pin.boundingBox();
    if (bb && bb.y + bb.height < before.y - 2) { target = pin; break; }
  }
  await target.click();
  await expect(page.locator('.lieux-panel__sel')).toBeVisible();
  await expect(page.getByRole('button', { name: /Voir la liste/ })).toBeHidden();
  const after = (await panel.boundingBox())!;
  expect(after.height).toBeLessThan(180);
  const pin = (await page.locator('.map-pin[aria-pressed="true"]').boundingBox())!;
  expect(pin.y + pin.height).toBeLessThanOrEqual(after.y);
  // Appui sur une zone vide : retour à la liste repliée.
  await page.getByRole('region', { name: 'Carte des bons plans' }).click({ position: { x: 10, y: 120 } });
  await expect(page.getByRole('button', { name: /Voir la liste/ })).toBeVisible();
  await expect(page.locator('.lieux-panel__sel')).toHaveCount(0);
});
