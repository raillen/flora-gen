import { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { VegetationTextureFactory, VegetationTextureKind } from '../../generators/vegetation/deciduous-tree';
import { createTreeRecipe, orchardSpecies, treePresets } from '../../model/assets/tree';
import type { OrchardSpecies, TreeRecipe } from '../../model/assets/tree';
import { createTreePbrBundle } from '../../rendering/vegetation/botanical-textures-v4';
import { createPbrTexturePack } from '../../rendering/vegetation/material-overrides';
import type { MaterialSlotId, ProceduralSlotPack } from '../../rendering/vegetation/material-overrides';

export interface OrchardCardEntry {
  readonly id: OrchardSpecies;
  readonly name: string;
  readonly subtitle: string;
  readonly canopy: readonly [string, string];
  readonly trunkColor: string;
  readonly fruitColor: string;
  readonly cauliflorous?: boolean;
}

export const ORCHARD_TREE_CARDS: readonly OrchardCardEntry[] = [
  {
    id: 'apple',
    name: 'Macieira',
    subtitle: 'Copa arredondada de pomar carregada de maçãs rubras 3D',
    canopy: ['#3a6e2b', '#56903d'],
    trunkColor: '#5e4736',
    fruitColor: '#d4242c',
  },
  {
    id: 'orange',
    name: 'Laranjeira',
    subtitle: 'Folhagem cítrica densa verde-escura com laranjas maduras',
    canopy: ['#2b6124', '#428034'],
    trunkColor: '#5e4736',
    fruitColor: '#f58216',
  },
  {
    id: 'lemon',
    name: 'Limoeiro',
    subtitle: 'Árvore cítrica ramificada com limões amarelos e copa iluminada',
    canopy: ['#326b26', '#4d8c38'],
    trunkColor: '#5e4736',
    fruitColor: '#f2d922',
  },
  {
    id: 'mango',
    name: 'Mangueira',
    subtitle: 'Copa tropical frondosa e volumosa com mangas dourado-rubras',
    canopy: ['#2b5e27', '#447d38'],
    trunkColor: '#5e4736',
    fruitColor: '#eb9a24',
  },
  {
    id: 'jabuticaba',
    name: 'Jabuticabeira',
    subtitle: 'Árvore nativa cauliflora com jabuticabas roxo-escuras brotando no tronco',
    canopy: ['#356b2a', '#528a3e'],
    trunkColor: '#b08468',
    fruitColor: '#38154d',
    cauliflorous: true,
  },
  {
    id: 'peach',
    name: 'Pessegueiro',
    subtitle: 'Árvore de pomar de galhos abertos com pêssegos aveludados',
    canopy: ['#3e722e', '#5d9442'],
    trunkColor: '#5e4736',
    fruitColor: '#f27858',
  },
];

export function isOrchardQuerySpecies(value: string | null): value is OrchardSpecies {
  return value !== null && (orchardSpecies as readonly string[]).includes(value);
}

export function createOrchardCardArtSvg(entry: OrchardCardEntry): string {
  const [deep, light] = entry.canopy;
  const fruitsMarkup = entry.cauliflorous
    ? `<circle cx="57" cy="48" r="2.2" fill="${entry.fruitColor}"/><circle cx="63" cy="52" r="2.2" fill="${entry.fruitColor}"/><circle cx="58" cy="57" r="2.1" fill="${entry.fruitColor}"/><circle cx="62" cy="44" r="2.0" fill="${entry.fruitColor}"/>`
    : `<circle cx="46" cy="34" r="2.8" fill="${entry.fruitColor}"/><circle cx="61" cy="24" r="2.8" fill="${entry.fruitColor}"/><circle cx="72" cy="33" r="2.8" fill="${entry.fruitColor}"/><circle cx="54" cy="36" r="2.5" fill="${entry.fruitColor}"/><circle cx="67" cy="22" r="2.4" fill="${entry.fruitColor}"/>`;

  return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
    <rect width="120" height="72" rx="8" fill="#eef3f8"/>
    <path d="M56 64 L58 40 L62 40 L64 64 Z" fill="${entry.trunkColor}"/>
    <circle cx="46" cy="34" r="14" fill="${deep}"/>
    <circle cx="74" cy="34" r="13" fill="${deep}"/>
    <circle cx="60" cy="24" r="16" fill="${light}"/>
    ${fruitsMarkup}
  </svg>`;
}

export function generateOrchardThumbnailAsset(species: OrchardSpecies): {
  group: ReturnType<typeof generateDeciduousTree>['group'];
  dispose: () => void;
} {
  const base = createTreeRecipe(species, `THUMB-${species}`);
  const preset = treePresets[species];
  const previewRecipe: TreeRecipe = {
    ...base,
    generatorVersion: 10,
    lod: 2,
    parameters: {
      ...base.parameters,
      ...preset,
      species,
    },
  };

  const bundle = createTreePbrBundle(previewRecipe, 256);
  const barkPack = createPbrTexturePack('bark', bundle.bark, true);
  const foliagePack = createPbrTexturePack('foliage', bundle.foliage, false);
  const flowerPack = createPbrTexturePack('flowers', bundle.flowers, false);
  const packs: Partial<Record<MaterialSlotId, ProceduralSlotPack>> = {
    bark: barkPack,
    foliage: foliagePack,
    flowers: flowerPack,
  };

  const factory: VegetationTextureFactory = (kind: VegetationTextureKind) => {
    switch (kind) {
      case 'bark':
        return barkPack.textures.albedo;
      case 'normal':
        return barkPack.textures.normal;
      case 'roughness':
        return barkPack.textures.roughness;
      case 'barkAo':
        return barkPack.textures.ao;
      case 'foliage':
        return foliagePack.textures.albedo;
      case 'foliageNormal':
        return foliagePack.textures.normal;
      case 'foliageRoughness':
        return foliagePack.textures.roughness;
      case 'foliageAo':
        return foliagePack.textures.ao;
      case 'flowers':
        return flowerPack.textures.albedo;
      case 'flowerNormal':
        return flowerPack.textures.normal;
      case 'flowerRoughness':
        return flowerPack.textures.roughness;
      case 'flowerAo':
        return flowerPack.textures.ao;
    }
  };

  const generated = generateDeciduousTree(previewRecipe, factory);
  return {
    group: generated.group,
    dispose() {
      generated.dispose();
      for (const pack of Object.values(packs)) pack?.dispose();
    },
  };
}
