import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isEnabled } from '../flags';
import type { Api } from '../data/api';
import type { CategoryRow } from '../data/types';
import { CATEGORIES, CATEGORY_ICON, CATEGORY_KEY, type Category } from './catalog';
import { ICON_PATHS, type IconName } from '../ui/icon-paths';

/** Catégories d'activités : liste fixe en V1, table gérée par un admin derrière le drapeau V1.5. */
export type CategoryInfo = { id: string; label: string; icon: IconName; tone: Category | 'custom'; active: boolean };
type Ctx = { list: CategoryInfo[]; get: (id: string) => CategoryInfo; reload: () => void; managed: boolean };

const isBuiltin = (id: string): id is Category => (CATEGORIES as readonly string[]).includes(id);
const toIcon = (name: string | null | undefined, id: string): IconName =>
  name && name in ICON_PATHS ? (name as IconName) : isBuiltin(id) ? CATEGORY_ICON[id] : 'tag';

const CategoriesCtx = createContext<Ctx | null>(null);

export function CategoriesProvider({ api, children }: { api: Api | null; children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const managed = isEnabled('v15Categories');
  const [rows, setRows] = useState<CategoryRow[] | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!managed || !api) return;
    void api.categories().then(setRows).catch(() => setRows(null));
  }, [api, managed, n]);

  const value = useMemo<Ctx>(() => {
    const fixed = (id: Category): CategoryInfo => ({ id, label: t(CATEGORY_KEY[id]), icon: CATEGORY_ICON[id], tone: id, active: true });
    const fromRow = (r: CategoryRow): CategoryInfo => ({
      id: r.id, label: i18n.language === 'en' ? r.name_en : r.name_fr, icon: toIcon(r.icon, r.id), tone: isBuiltin(r.id) ? r.id : 'custom', active: r.active
    });
    const list = managed && rows ? rows.map(fromRow) : CATEGORIES.map(fixed);
    const get = (id: string): CategoryInfo =>
      list.find((c) => c.id === id) ?? (isBuiltin(id) ? fixed(id) : { id, label: id, icon: 'tag', tone: 'custom', active: false });
    return { list, get, reload: () => setN((x) => x + 1), managed };
  }, [managed, rows, t, i18n.language]);

  return <CategoriesCtx.Provider value={value}>{children}</CategoriesCtx.Provider>;
}

/** Sans fournisseur (tests isolés, V0) : la liste fixe. */
export function useCategories(): Ctx {
  const { t } = useTranslation();
  const ctx = useContext(CategoriesCtx);
  if (ctx) return ctx;
  const list = CATEGORIES.map((id) => ({ id, label: t(CATEGORY_KEY[id]), icon: CATEGORY_ICON[id], tone: id as Category | 'custom', active: true }));
  return { list, get: (id) => list.find((c) => c.id === id) ?? { id, label: id, icon: 'tag', tone: 'custom', active: false }, reload: () => undefined, managed: false };
}
