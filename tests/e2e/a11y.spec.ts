import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const PAGES = ['/', '/activites', '/activites/a-trace', '/activites/a-trace/chat', '/questions', '/questions/q-navette', '/faq', '/profil', '/compte/nouveau', '/compte/retrouver', '/confidentialite', '/mentions-legales', '/bons-plans', '/bons-plans/l-crozet', '/bons-plans/proposer?demo_as=marie.v', '/admin?demo_as=modo.enjoy', '/idees?demo_as=tom.b', '/activites/nouvelle?demo_as=tom.b&idee=i-raclette&zone=centre&lieu=l-crozet'];

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`accessibilité WCAG 2.1 AA · ${scheme === 'light' ? 'clair' : 'sombre'}`, () => {
    for (const path of PAGES) {
      test(`${path}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto(path);
        await page.locator('main').first().waitFor();
        await page.waitForTimeout(300);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        const blocking = r.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
        expect(blocking.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
      });
    }
  });
}

test('cibles tactiles de 44 px au moins sur les écrans principaux', async ({ page }) => {
  const small: string[] = [];
  for (const path of ['/', '/activites', '/activites/a-trace', '/questions']) {
    await page.goto(path);
    await page.locator('main').first().waitFor();
    await page.waitForTimeout(300);
    const found = await page.$$eval('main a, main button, nav a, nav button, main input, main select, main textarea', (els) =>
      els
        .filter((e) => (e as HTMLElement).offsetParent !== null && !e.closest('.footer') && !e.closest('p'))
        .map((e) => ({ r: e.getBoundingClientRect(), label: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30) }))
        .filter(({ r }) => r.width > 0 && (r.height < 43.5 || r.width < 43.5))
        .map(({ r, label }) => `${label} (${Math.round(r.width)}x${Math.round(r.height)})`)
    );
    small.push(...found.map((f) => `${path}: ${f}`));
  }
  expect(small).toEqual([]);
});

test('texte de 16 px au moins', async ({ page }) => {
  await page.goto('/activites/a-trace');
  await page.locator('main').first().waitFor();
  const tiny = await page.$$eval('main *', (els) =>
    els.filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()) && (e as HTMLElement).offsetParent !== null)
      .map((e) => ({ s: parseFloat(getComputedStyle(e).fontSize), t: e.textContent?.trim().slice(0, 30) }))
      .filter((x) => x.s < 16)
      .map((x) => `${x.t} (${x.s}px)`)
  );
  expect(tiny).toEqual([]);
});
