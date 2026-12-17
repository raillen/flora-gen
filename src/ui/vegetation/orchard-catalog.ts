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
  {
    id: 'durian-tree',
    name: 'Durianzeiro',
    subtitle: 'Gigante tropical do Sudeste Asiático com frutos espinhosos pesados',
    canopy: ['#2c5c26', '#48823c'],
    trunkColor: '#66513d',
    fruitColor: '#a2ad34',
  },
  {
    id: 'lychee-tree',
    name: 'Lichieira',
    subtitle: 'Copa densa verde-lustrosa com cachos de lichias vermelho-coral',
    canopy: ['#2b5e29', '#45843c'],
    trunkColor: '#5c4636',
    fruitColor: '#cf344a',
  },
  {
    id: 'breadfruit-tree',
    name: 'Fruta-Pão',
    subtitle: 'Folhas largas recortadas e frutos ovais verde-limão de subsistência',
    canopy: ['#316628', '#4f8c3d'],
    trunkColor: '#6c5844',
    fruitColor: '#7ea834',
  },
  {
    id: 'fig-tree',
    name: 'Figueira-Comum',
    subtitle: 'Tronco tortuoso mediterrâneo e figos roxo-vinho pendentes',
    canopy: ['#3e6e2c', '#5e9042'],
    trunkColor: '#8d8578',
    fruitColor: '#662856',
  },
  {
    id: 'pear-tree',
    name: 'Pereira',
    subtitle: 'Silhueta piramidal elegante carregada de peras douradas',
    canopy: ['#3c722e', '#5c9644'],
    trunkColor: '#5b4636',
    fruitColor: '#c4ba34',
  },
  {
    id: 'plum-tree',
    name: 'Ameixeira',
    subtitle: 'Pomar temperado com frutos roxo-ameixa e folhagem lustrosa',
    canopy: ['#36682c', '#528c40'],
    trunkColor: '#543f32',
    fruitColor: '#6d2458',
  },
  {
    id: 'walnut-tree',
    name: 'Nogueira',
    subtitle: 'Árvore frondosa ampla com frutos drupa verdes de noz europeia',
    canopy: ['#3a662a', '#598a40'],
    trunkColor: '#5d5246',
    fruitColor: '#658834',
  },
  {
    id: 'cocoa-tree',
    name: 'Cacaueiro',
    subtitle: 'Sub-bosque amazônico caulifloro com cabaças de cacau direto no tronco',
    canopy: ['#2c5e24', '#488238'],
    trunkColor: '#6e5642',
    fruitColor: '#d47c1c',
    cauliflorous: true,
  },
  {
    id: 'cupuacu-tree',
    name: 'Cupuaçuzeiro',
    subtitle: 'Fruteira amazônica de copa aberta e grandes cápsulas marrom-ferrugem',
    canopy: ['#2b5c26', '#467e3a'],
    trunkColor: '#644e3b',
    fruitColor: '#8c5a2c',
  },
  {
    id: 'acai-tree',
    name: 'Açaizeiro',
    subtitle: 'Palmeira amazônica esguia com palmito verde e cachos escuros de açaí',
    canopy: ['#2e6628', '#468a38'],
    trunkColor: '#9c927d',
    fruitColor: '#2a1238',
  },
  {
    id: 'pequi-tree',
    name: 'Pequizeiro',
    subtitle: 'Árvore retorcida do Cerrado com frutos verde-oliva ricos em polpa',
    canopy: ['#426b2a', '#64903e'],
    trunkColor: '#6e5b48',
    fruitColor: '#889430',
  },
  {
    id: 'jackfruit-tree',
    name: 'Jaqueira',
    subtitle: 'Copa densa cauliflora com enormes jacas amareladas presas ao tronco',
    canopy: ['#265722', '#3f7c34'],
    trunkColor: '#6b5540',
    fruitColor: '#a4b232',
    cauliflorous: true,
  },
  {
    id: 'soursop-tree',
    name: 'Gravioleira',
    subtitle: 'Árvore tropical compacta com graviolas verdes cordiformes',
    canopy: ['#2d6429', '#49883d'],
    trunkColor: '#5e4c3c',
    fruitColor: '#5b8f34',
  },
  {
    id: 'starfruit-tree',
    name: 'Caramboleira',
    subtitle: 'Fruteira delicada repleta de carambolas amarelo-ouro translúcidas',
    canopy: ['#3a702e', '#599242'],
    trunkColor: '#665240',
    fruitColor: '#e8c420',
  },
  {
    id: 'coffee-tree',
    name: 'Cafeeiro',
    subtitle: 'Arbusto/arvoreta cônica de lavoura com cerejas de café escarlate',
    canopy: ['#225420', '#387630'],
    trunkColor: '#604b38',
    fruitColor: '#b8242c',
  },
];

export function isOrchardQuerySpecies(value: string | null): value is OrchardSpecies {
  return value !== null && (orchardSpecies as readonly string[]).includes(value);
}

export function createOrchardCardArtSvg(entry: OrchardCardEntry): string {
  const [deep, light] = entry.canopy;
  if (entry.id === 'acai-tree') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef3f8"/>
      <path d="M56 64 Q58 43 59 22 L62 22 Q62 43 61 64 Z" fill="${entry.trunkColor}"/>
      <rect x="58.5" y="20" width="4" height="7" rx="1.8" fill="#4f8334"/>
      <path d="M60 21 Q43 13 33 27 M60 21 Q77 13 87 27 M60 21 Q47 7 41 16 M60 21 Q73 7 79 16 M60 21 Q60 6 54 9" stroke="${light}" stroke-width="3.4" stroke-linecap="round" fill="none"/>
      <circle cx="56" cy="28" r="2.2" fill="${entry.fruitColor}"/><circle cx="58" cy="31" r="2.2" fill="${entry.fruitColor}"/><circle cx="64" cy="29" r="2.2" fill="${entry.fruitColor}"/>
    </svg>`;
  }

  const fruitR = entry.id === 'jackfruit-tree' || entry.id === 'cocoa-tree' || entry.id === 'durian-tree' || entry.id === 'cupuacu-tree' ? 3.2 : 2.6;
  const fruitsMarkup = entry.cauliflorous
    ? `<circle cx="57" cy="48" r="${fruitR}" fill="${entry.fruitColor}"/><circle cx="63" cy="52" r="${fruitR}" fill="${entry.fruitColor}"/><circle cx="58" cy="57" r="${fruitR - 0.3}" fill="${entry.fruitColor}"/><circle cx="62" cy="44" r="${fruitR - 0.3}" fill="${entry.fruitColor}"/>`
    : `<circle cx="46" cy="34" r="${fruitR}" fill="${entry.fruitColor}"/><circle cx="61" cy="24" r="${fruitR}" fill="${entry.fruitColor}"/><circle cx="72" cy="33" r="${fruitR}" fill="${entry.fruitColor}"/><circle cx="54" cy="36" r="${fruitR - 0.3}" fill="${entry.fruitColor}"/><circle cx="67" cy="22" r="${fruitR - 0.4}" fill="${entry.fruitColor}"/>`;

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
