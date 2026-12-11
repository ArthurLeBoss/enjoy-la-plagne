// Audit visuel : captures de tous les écrans à 360, 390 et 430 px, en clair et en sombre,
// plus des contrôles automatiques. Usage : node scripts/audit.mjs <dossier> [url-v1] [url-v0]
// (servir d'abord la démo : npm run build:demo && npx vite preview --outDir dist-demo --port 4173).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'audit/after';
const base = process.argv[3] ?? 'http://localhost:4173';
const baseV0 = process.argv[4] ?? null;
mkdir(out);
function mkdir(d) { mkdirSync(d, { recursive: true }); }

export const SCREENS = [
  ['E01-accueil-visiteur', '/'],
  ['E01-accueil-connecte', '/?demo_as=marco.bp'],
  ['E03-liste-activites', '/activites'],
  ['E03-liste-vide', '/activites?zone=montalbert'],
  ['E04-detail-non-inscrit', '/activites/a-trace'],
  ['E04-detail-inscrit', '/activites/a-trace?demo_as=lea_snow'],
  ['E04-detail-complet', '/activites/a-blind?demo_as=marie.v'],
  ['E04-detail-annulee', '/activites/a-foot'],
  ['E05-chat', '/activites/a-trace/chat?demo_as=lea_snow'],
  ['E06-creer-activite', '/activites/nouvelle?demo_as=marie.v'],
  ['E07-creation-compte', '/compte/nouveau'],
  ['E09-retrouver-compte', '/compte/retrouver'],
  ['E10-questions', '/questions'],
  ['E11-poser-question', '/questions/nouvelle?demo_as=marie.v'],
  ['E12-detail-question', '/questions/q-navette?demo_as=sam.cuisine'],
  ['E13-faq', '/faq'],
  ['E14-profil-visiteur', '/profil'],
  ['E14-profil-saisonnier', '/profil?demo_as=marie.v'],
  ['E14-profil-vacancier', '/profil?demo_as=jake_uk'],
  ['E16-admin', '/admin?demo_as=modo.enjoy'],
  ['notifications', '/profil/notifications?demo_as=marco.bp'],
  ['E17-confidentialite', '/confidentialite'],
  ['E17-mentions-legales', '/mentions-legales'],
  ['qr', '/qr'],
  // Lot 2 (drapeaux bonsPlans et idees allumés dans la démo de test)
  ['L2-bons-plans-carte', '/bons-plans'],
  ['L2-fiche-lieu', '/bons-plans/l-crozet?demo_as=tom.b'],
  ['L2-proposer-lieu', '/bons-plans/proposer?demo_as=marie.v'],
  ['L2-admin-lieux', '/admin?demo_as=modo.enjoy'],
  ['L2-idees', '/idees?demo_as=tom.b'],
  ['L2-creation-preremplie', '/activites/nouvelle?demo_as=tom.b&idee=i-raclette&zone=centre&lieu=l-crozet']
];
const WIDTHS = [360, 390, 430];
const THEMES = ['light', 'dark'];

/** Contrôles dans la page : renvoie une liste de défauts lisibles. */
async function inspect(page) {
  return page.evaluate(() => {
    const issues = [];
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && (el.offsetParent !== null || cs.position === 'fixed'); };
    const name = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
    // 1. Débordement horizontal
    if (document.documentElement.scrollWidth > window.innerWidth + 1) issues.push(`débordement horizontal : ${document.documentElement.scrollWidth}px pour ${window.innerWidth}px`);
    // 2. Cibles tactiles
    const targets = [...document.querySelectorAll('a, button, input, select, textarea, [role="button"], [role="switch"], [role="radio"], [role="tab"]')]
      .filter((el) => vis(el) && !el.classList.contains('sr-only') && !el.closest('.footer') && !(el.tagName === 'A' && el.closest('p, .field__help, .banner__body')) && el.type !== 'hidden');
    for (const el of targets) {
      const r0 = el.getBoundingClientRect();
      const lab = el.closest('label');
      const r = lab && (el.type === 'checkbox' || el.type === 'radio') ? lab.getBoundingClientRect() : r0;
      if (r.height < 43.5 || (r.width < 43.5 && el.type !== 'checkbox' && el.type !== 'radio')) issues.push(`cible trop petite : « ${name(el)} » (${Math.round(r.width)}×${Math.round(r.height)})`);
    }
    // 3. Chevauchements entre éléments interactifs (hors éléments imbriqués et éléments fixes flottants)
    const flat = targets.filter((el) => !targets.some((o) => o !== el && o.contains(el)) && !['fixed', 'sticky'].includes(getComputedStyle(el).position) && !el.closest('.bottom-nav, .topbar, .sheet-backdrop, .composer, .cta-bar'));
    for (let i = 0; i < flat.length; i++) for (let j = i + 1; j < flat.length; j++) {
      const a = flat[i].getBoundingClientRect(), b = flat[j].getBoundingClientRect();
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) issues.push(`chevauchement : « ${name(flat[i])} » et « ${name(flat[j])} »`);
    }
    // 4. Textes coupés (hors ellipse voulue et défilement horizontal voulu)
    for (const el of document.querySelectorAll('main *')) {
      if (!vis(el) || el.closest('.scroller') || el.classList.contains('sr-only')) continue;
      const cs = getComputedStyle(el);
      if (cs.textOverflow === 'ellipsis' || cs.overflowX === 'auto' || cs.overflowX === 'scroll') continue;
      if ((cs.overflow === 'hidden' || cs.overflowX === 'hidden') && el.scrollWidth > el.clientWidth + 1 && el.children.length === 0 && el.textContent.trim()) issues.push(`texte coupé : « ${name(el)} »`);
    }
    // 4b. Libellé court (bouton, lien, onglet) coupé sur plusieurs lignes
    for (const el of targets) {
      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 18 || el.closest('.act-card, .q-card, .menu-item, .list-row, .entry, .bubble')) continue;
      const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.3;
      // Seulement les nœuds de texte (une icône au-dessus du texte n'est pas une seconde ligne).
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const tops = new Set();
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const r of range.getClientRects()) if (r.width > 1) tops.add(Math.round(r.top / (lh * 0.5)));
      }
      if (tops.size > 1) issues.push(`libellé sur deux lignes : « ${txt} »`);
    }
    // 4c. Élément fixe qui recouvre un titre ou un élément interactif (hors barres prévues pour)
    for (const fx of [...document.querySelectorAll('body *')].filter((e) => getComputedStyle(e).position === 'fixed' && vis(e) && !e.matches('.bottom-nav, .bottom-nav *, .fab, .fab *, .toast, .topbar, .topbar *, .sheet-backdrop, .sheet-backdrop *'))) {
      const f = fx.getBoundingClientRect();
      for (const el of [...document.querySelectorAll('h1, h2, a, button')].filter((e) => vis(e) && !fx.contains(e) && !e.contains(fx))) {
        const r = el.getBoundingClientRect();
        if (Math.min(f.right, r.right) - Math.max(f.left, r.left) > 2 && Math.min(f.bottom, r.bottom) - Math.max(f.top, r.top) > 2) issues.push(`élément fixe « ${name(fx)} » recouvre « ${name(el)} »`);
      }
    }
    // 5. Contenu caché sous la barre du bas : le dernier élément du contenu doit rester au-dessus.
    const nav = document.querySelector('.bottom-nav');
    if (nav && vis(nav)) {
      window.scrollTo(0, document.documentElement.scrollHeight);
      const navTop = nav.getBoundingClientRect().top;
      const body = document.querySelector('main .screen__body');
      const last = body?.lastElementChild;
      if (last && last.getBoundingClientRect().bottom > navTop + 1) issues.push(`contenu sous la barre du bas : « ${name(last)} »`);
      const fab = document.querySelector('.fab');
      if (fab && vis(fab) && last && last.getBoundingClientRect().bottom > fab.getBoundingClientRect().top + 1 && last.getBoundingClientRect().right > fab.getBoundingClientRect().left) issues.push('le bouton Créer masque la fin du contenu');
      window.scrollTo(0, 0);
    }
    return [...new Set(issues)];
  });
}

const browser = await chromium.launch();
const report = {};
const shots = [...SCREENS.map(([n, p]) => [n, base + p]), ...(baseV0 ? [['V0-aiguilleur', baseV0 + '/']] : [])];
for (const theme of THEMES) for (const w of WIDTHS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 1, colorScheme: theme, locale: 'fr-FR', hasTouch: true, isMobile: true });
  for (const [n, url] of shots) {
    const page = await ctx.newPage();
    await page.goto(url);
    await page.locator('main').first().waitFor({ timeout: 15000 }).catch(() => undefined);
    await page.waitForTimeout(600);
    const issues = await inspect(page);
    // Capture pleine page lisible : les barres fixes ou collantes sont remises dans le flux pendant la photo
    // (sinon elles apparaissent au milieu de l'image). Les contrôles ci-dessus ont été faits en conditions réelles.
    await page.addStyleTag({ content: '.bottom-nav,.fab,.cta-bar,.composer,.toast,.topbar{position:static!important}.screen--with-nav .screen__body{padding-bottom:16px!important}.chat-screen{height:auto!important;max-height:none!important;overflow:visible!important}' });
    await page.screenshot({ path: join(out, `${n}__${w}__${theme}.jpg`), type: 'jpeg', quality: 55, fullPage: true });
    report[`${n} · ${w}px · ${theme === 'light' ? 'clair' : 'sombre'}`] = issues;
    await page.close();
  }
  await ctx.close();
}
await browser.close();
writeFileSync(join(out, 'rapport.json'), JSON.stringify(report, null, 2));
const n = Object.values(report).reduce((a, x) => a + x.length, 0);
console.log(`${Object.keys(report).length} captures, ${n} défauts détectés → ${out}/rapport.json`);
