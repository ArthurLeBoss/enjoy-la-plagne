import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { BottomNav, Fab, TopBar } from '../ui/layout';
import { Banner, Toast } from '../ui/primitives';
import { useRequireAccount, useSession } from '../session/SessionProvider';
import { CreateMenu } from './CreateMenu';
import { useOnline } from '../lib/useOnline';

type ShellApi = { toast: (key: string, vars?: Record<string, unknown>) => void; openCreate: () => void };
const ShellCtx = createContext<ShellApi>({ toast: () => undefined, openCreate: () => undefined });
export const useShell = () => useContext(ShellCtx);

/** Cadre commun : barre du bas (mobile), barre du haut (desktop), bouton Créer, toasts, hors ligne. */
export function Shell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { profile, canPublish, expired, api } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const requireAccount = useRequireAccount();
  const online = useOnline();
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  // Repli sans push : pastille sur Profil, rafraîchie à chaque page et toutes les minutes.
  useEffect(() => {
    if (!profile) { setUnread(0); return; }
    const load = () => void api.notifications().then((x) => setUnread(x.filter((n) => !n.read_at).length)).catch(() => undefined);
    load();
    const id = window.setInterval(load, 60_000);
    return () => window.clearInterval(id);
  }, [api, profile, location.pathname]);

  // Bandeau « Démo » dans le flux : l'en-tête ne double pas la marge de l'encoche.
  useEffect(() => {
    document.body.classList.toggle('has-demo', api.kind === 'fake');
    return () => document.body.classList.remove('has-demo');
  }, [api.kind]);
  const showToast = useCallback((key: string, vars?: Record<string, unknown>) => setToast(t(key, vars ?? {})), [t]);
  useEffect(() => {
    const st = location.state as { toast?: string } | null;
    if (st?.toast) {
      showToast(st.toast);
      navigate(location.pathname + location.search, { replace: true, state: {} });
    }
  }, [location, navigate, showToast]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Onglets avec barre du bas. Le détail d'une activité, le chat et les formulaires la remplacent.
  const p = location.pathname;
  const tab = p === '/' || p === '/activites' || p === '/questions' || p === '/profil' || p === '/faq' || p === '/dispos' || p === '/bons-plans';
  // Créer : caché pour les vacanciers (ils ne créent rien) et les séjours terminés.
  // Sur la carte des bons plans, l'écran a son propre bouton « Proposer » : pas de bouton flottant par-dessus.
  const showCreate = tab && p !== '/bons-plans' && !expired && (!profile || canPublish);
  const openCreate = () => requireAccount(() => setMenu(true));

  return (
    <ShellCtx.Provider value={{ toast: showToast, openCreate }}>
      <TopBar onCreate={showCreate ? openCreate : undefined} />
      {api.kind === 'fake' ? <div className="demo-flag" role="note">{t('common.demo')}</div> : null}
      {!online ? (
        <div style={{ maxWidth: 600, margin: '0 auto', width: '100%', padding: 'var(--space-2) var(--gutter) 0' }}>
          <Banner kind="offline">{t('banner.offline')}</Banner>
        </div>
      ) : null}
      {children}
      {tab ? <BottomNav badges={{ '/profil': unread }} /> : null}
      {showCreate ? <Fab onClick={openCreate} /> : null}
      {menu ? <CreateMenu onClose={() => setMenu(false)} /> : null}
      {toast ? <Toast>{toast}</Toast> : null}
    </ShellCtx.Provider>
  );
}
