import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { Api } from '../data/api';
import type { Profile, Settings } from '../data/types';
import { addDays, localDay } from '../lib/dates';
import { DEFAULT_SETTINGS } from '../data/defaults';

export type Session = {
  api: Api;
  userId: string | null;
  profile: Profile | null;
  loading: boolean;
  settings: Settings;
  /** Vacancier dont le séjour est fini (+ jour de grâce) : lecture seule. */
  expired: boolean;
  /** Peut publier (activités, questions, réponses) : saisonnier non banni. */
  canPublish: boolean;
  /** Peut écrire (rejoindre, chat, utile) : compte non banni, séjour en cours. */
  canWrite: boolean;
  isModerator: boolean;
  isAdmin: boolean;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Session | null>(null);

export function isExpired(p: Profile | null, settings: Settings, now = new Date()): boolean {
  if (!p || p.status !== 'visitor' || !p.stay_to) return false;
  return localDay(now) > addDays(p.stay_to, settings.visitor_grace_days ?? 1);
}

export function SessionProvider({ api, children }: { api: Api; children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const uid = await api.currentUserId();
    setUserId(uid);
    setProfile(uid ? await api.myProfile().catch(() => null) : null);
  }, [api]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        await refresh();
        const st = await api.settings().catch(() => null);
        if (alive && st) setSettings({ ...DEFAULT_SETTINGS, ...st });
        void api.touch();
      } finally {
        if (alive) setLoading(false);
      }
    })();
    const off = api.onAuthChange(() => void refresh());
    return () => {
      alive = false;
      off();
    };
  }, [api, refresh]);

  const value = useMemo<Session>(() => {
    const expired = isExpired(profile, settings);
    const banned = !!profile?.banned_at;
    const canWrite = !!profile && !banned && !expired;
    return {
      api, userId, profile, loading, settings, expired,
      canWrite,
      canPublish: canWrite && profile?.status === 'seasonal',
      isModerator: !!profile && !banned && (profile.role === 'moderator' || profile.role === 'admin'),
      isAdmin: !!profile && !banned && profile.role === 'admin',
      refresh
    };
  }, [api, userId, profile, loading, settings, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error('SessionProvider manquant');
  return s;
}

/**
 * Le compte se crée au moment d'agir : renvoie une fonction qui exécute l'action si un profil existe,
 * sinon ouvre la création de compte et revient ensuite à la page d'origine.
 */
export function useRequireAccount() {
  const { profile } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(
    (action: () => void) => {
      if (profile) action();
      else navigate('/compte/nouveau', { state: { next: location.pathname + location.search } });
    },
    [profile, navigate, location]
  );
}
