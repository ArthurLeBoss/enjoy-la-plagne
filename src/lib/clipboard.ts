/**
 * Copie un texte dans le presse-papiers. Renvoie true si ça a marché.
 * 1. API moderne (https seulement : refusée sur une adresse http locale, et parfois sur iPhone).
 * 2. Secours : sélection d'un champ caché + commande « copier » (marche aussi en http).
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* on tente le secours */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.setAttribute('aria-hidden', 'true');
  // Hors de l'écran mais sélectionnable ; police de 16 px pour éviter le zoom d'iOS.
  Object.assign(ta.style, { position: 'fixed', top: '0', left: '-9999px', opacity: '0', fontSize: '16px' });
  document.body.appendChild(ta);
  const active = document.activeElement as HTMLElement | null;
  try {
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length); // iPhone
    return typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    return false;
  } finally {
    ta.remove();
    active?.focus?.();
  }
}
