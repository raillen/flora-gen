import type { PresetName } from './presets';

export const presetCatalog = {
  modernHouse: { name: 'Casa Moderna', description: 'Linhas retas e terraço' },
  cartoonTownhouse: { name: 'Sobrado Atual', description: 'Telhado de duas águas' },
  urbanBuilding: { name: 'Prédio Urbano', description: 'Vários andares e varandas' },
  minimalLoft: { name: 'Loft Estúdio', description: 'Telhado de uma água' },
} satisfies Record<PresetName, { name: string; description: string }>;

interface AvailableAssetCategory {
  identifier: string;
  name: string;
  status: 'available';
  presets: readonly [PresetName, ...PresetName[]];
}

interface PlannedAssetCategory {
  identifier: string;
  name: string;
  status: 'planned';
}

type AssetCategory = AvailableAssetCategory | PlannedAssetCategory;

export const assetCategories: readonly AssetCategory[] = [
  { identifier: 'buildings', name: 'Casas e prédios', status: 'available',
    presets: ['modernHouse', 'cartoonTownhouse', 'urbanBuilding', 'minimalLoft'] },
  { identifier: 'props', name: 'Objetos de cena', status: 'planned' },
];

export function getCategoryForPreset(preset: PresetName): AvailableAssetCategory {
  const category = assetCategories.find((entry): entry is AvailableAssetCategory =>
    entry.status === 'available' && entry.presets.includes(preset));
  if (!category) throw new Error(`Modelo sem categoria: ${preset}`);
  return category;
}
