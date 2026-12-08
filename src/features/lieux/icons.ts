import type { IconName } from '../../ui/Icon';
import type { LieuType } from '../../data/types';

/** Pictogramme par type de lieu (même icône sur la carte, la liste et la fiche). */
export const LIEU_ICON: Record<LieuType, IconName> = {
  bar: 'bar', restaurant: 'utensils', magasin: 'bag', location: 'ski', service: 'wrench', point_de_vue: 'mountain', autre: 'pin'
};
