import { test, expect } from '@playwright/test';

// J9 : aucun libellé ne déborde avec les textes anglais, plus longs (390 px de large).
const PAGES = ['/', '/activites', '/activites/a-trace', '/zones', '/questions', '/questions/q-navette', '/faq', '/profil', '/compte/nouveau', '/compte/retrouver', '/confidentialite'];

test.use({ locale: 'en-GB', viewport: { width: 390, height: 844 } });

for (const path of PAGES) {
  test(`anglais sans débordement · ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.locator('main').first().waitFor();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
    const overflow = await page.evaluate(() => {
      const bad: string[] = [];
      if (document.documentElement.scrollWidth > window.innerWidth + 1) bad.push(`page ${document.documentElement.scrollWidth}px`);
      for (const el of document.querySelectorAll<HTMLElement>('main button, main a, main label, main h1, main h2, main .tag, main .chip, main .selector, nav a')) {
        if (el.offsetParent === null || el.closest('.scroller') || el.classList.contains('sr-only')) continue;
        if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') bad.push(`${el.tagName} « ${el.textContent?.trim().slice(0, 40)} »`);
        const r = el.getBoundingClientRect();
        if (r.right > window.innerWidth + 1) bad.push(`dépasse à droite : « ${el.textContent?.trim().slice(0, 40)} »`);
      }
      return bad;
    });
    expect(overflow).toEqual([]);
  });
}
