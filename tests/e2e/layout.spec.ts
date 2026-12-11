import { test, expect } from '@playwright/test';

// Étape 2 : le clavier mobile ne masque pas la saisie du chat ; rien ne déborde ; le bandeau Démo ne cache rien.
test('chat : avec le clavier ouvert, le champ de saisie reste visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/activites/a-trace/chat?demo_as=lea_snow');
  const input = page.getByLabel('Écris au groupe');
  await input.click();
  // Le clavier réduit la zone visible d'environ la moitié.
  await page.setViewportSize({ width: 390, height: 420 });
  await page.waitForTimeout(300);
  const box = await input.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(420);
  expect(box?.y ?? -1).toBeGreaterThanOrEqual(0);
  await input.fill('Message clavier ouvert');
  await page.getByRole('button', { name: 'Envoyer' }).click();
  await expect(page.getByText('Message clavier ouvert')).toBeInViewport();
});

for (const width of [360, 390, 430]) {
  test(`aucun débordement horizontal à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ['/', '/activites', '/activites/a-trace?demo_as=lea_snow', '/activites/nouvelle?demo_as=marie.v', '/questions', '/profil?demo_as=marie.v', '/admin?demo_as=modo.enjoy', '/bons-plans', '/bons-plans/l-crozet', '/bons-plans/proposer?demo_as=marie.v', '/idees?demo_as=tom.b', '/activites/nouvelle?demo_as=tom.b&idee=i-raclette&zone=centre&lieu=l-crozet']) {
      await page.goto(path);
      await page.locator('main').first().waitFor();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over, path).toBeLessThanOrEqual(0);
    }
    // Admin : cinq onglets avec « Lieux » (lot 2).
    await page.goto('/admin?demo_as=modo.enjoy');
    await page.getByRole('tab', { name: 'Lieux' }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'admin lieux').toBeLessThanOrEqual(0);
  });
}

test('le bandeau Démo ne recouvre pas l’en-tête', async ({ page }) => {
  await page.goto('/activites/a-trace');
  const flag = await page.locator('.demo-flag').boundingBox();
  const back = await page.getByRole('link', { name: 'Activités' }).first().boundingBox();
  expect(flag && back && flag.y + flag.height <= back.y + 1).toBe(true);
});
