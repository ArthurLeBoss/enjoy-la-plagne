import { useEffect } from 'react';

/**
 * Clavier mobile : la hauteur visible (visualViewport) est recopiée dans --visual-height.
 * L'écran de chat s'y ajuste, donc la zone de saisie reste au-dessus du clavier (iPhone compris,
 * qui ne redimensionne pas la page). Android Chrome le fait aussi via interactive-widget dans index.html.
 */
export function useVisualHeight(onResize?: () => void) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    const apply = () => {
      root.style.setProperty('--visual-height', `${Math.round(vv.height)}px`);
      // iPhone fait défiler la page sous le clavier : on la ramène en haut, le chat gère son propre défilement.
      if (vv.offsetTop > 0) window.scrollTo(0, 0);
      onResize?.();
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => {
      vv.removeEventListener('resize', apply);
      vv.removeEventListener('scroll', apply);
      root.style.removeProperty('--visual-height');
    };
  }, [onResize]);
}
