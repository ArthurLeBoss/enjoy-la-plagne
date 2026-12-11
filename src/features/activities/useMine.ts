import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../../session/SessionProvider';
import type { Activity, MemberState } from '../../data/types';

export type Mine = { acts: Array<Activity & { my_state: MemberState }>; state: Record<string, MemberState>; unread: Record<string, number>; reload: () => void };

/** Mes inscriptions et mes non lus (vide sans compte). */
export function useMine(): Mine {
  const { api, profile } = useSession();
  const [acts, setActs] = useState<Mine['acts']>([]);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!profile) {
      setActs([]);
      setUnread({});
      return;
    }
    let alive = true;
    void Promise.all([api.myActivities(), api.myUnread()]).then(([a, u]) => {
      if (!alive) return;
      setActs(a);
      setUnread(u);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, [api, profile, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { acts, state: Object.fromEntries(acts.map((a) => [a.id, a.my_state])), unread, reload };
}
