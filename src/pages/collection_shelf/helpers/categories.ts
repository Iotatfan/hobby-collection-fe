import { BoxIcon, Star, Package } from 'lucide-react';
import type { ShelfCategory } from '@/libs/collection/collection';

export const categories = {
  gunpla: { key: 'gunpla_shelf', name: 'Gunpla', icon: BoxIcon, accent: 'shelves.sky' },
  figure: { key: 'figure_shelf', name: 'Figures', icon: Star, accent: 'shelves.lavender' },
  'other-model-kit': {
    key: 'other_model_kit_shelf',
    name: 'Other Model Kits',
    icon: Package,
    accent: 'shelves.emerald',
  },
} as const;
export const isCategory = (value: string | undefined): value is ShelfCategory =>
  Boolean(value && Object.hasOwn(categories, value));

export const shelfColumns = { base: 2, md: 3, lg: 4, xl: 6 };
export const shelfCaptionHeight = '104px';

export function typeCategory(type?: string): ShelfCategory | undefined {
  switch (type?.trim().toLowerCase()) {
    case 'gunpla':
      return 'gunpla';
    case 'figure':
    case 'figures':
      return 'figure';
    case 'other model kit':
    case 'other model kits':
      return 'other-model-kit';
    default:
      return undefined;
  }
}
