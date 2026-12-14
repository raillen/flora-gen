export const gameSpriteStyleIds = [
  'topdown-rpg-45',
  'topdown-90',
  'topdown-oblique-60',
  'sidescroll-0',
  'sidescroll-25d',
  'isometric-2to1',
  'isometric-true',
  'trimetric-rts',
  'cavalier-oblique',
  'hd2d-diorama',
] as const;

export type GameSpriteStyleId = typeof gameSpriteStyleIds[number];

export type GameSpriteTileBackdrop =
  | 'topdown-grid'
  | 'sidescroll-platform'
  | 'iso-2to1'
  | 'iso-true'
  | 'trimetric-grid'
  | 'hd2d-diorama';

export interface GameSpriteStyleSpec {
  readonly id: GameSpriteStyleId;
  readonly label: string;
  readonly shortLabel: string;
  readonly badge: string;
  readonly pitchDeg: number;
  readonly baseYawDeg: number;
  readonly projection: 'orthographic' | 'telephoto';
  readonly fovDeg: number;
  readonly tileRatio: string;
  readonly backdrop: GameSpriteTileBackdrop;
  readonly defaultPivotY: number;
  readonly description: string;
  readonly gamesExample: string;
}

export const GAME_SPRITE_STYLE_CATALOG: readonly GameSpriteStyleSpec[] = [
  {
    id: 'topdown-rpg-45',
    label: 'Top-Down RPG 3/4 (45°)',
    shortLabel: 'Top-Down 3/4',
    badge: 'RPG 2D',
    pitchDeg: 45,
    baseYawDeg: 0,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: '1:1',
    backdrop: 'topdown-grid',
    defaultPivotY: 0.9,
    description: 'Ângulo clássico de RPGs 16/32-bit mostrando tronco e copa com profundidade limpa.',
    gamesExample: 'Stardew Valley, Zelda ALttP, Pokémon, Chrono Trigger',
  },
  {
    id: 'topdown-90',
    label: 'Top-Down Zenital (90°)',
    shortLabel: 'Top-Down 90°',
    badge: 'Zenital',
    pitchDeg: 89.5,
    baseYawDeg: 0,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: '1:1',
    backdrop: 'topdown-grid',
    defaultPivotY: 0.5,
    description: 'Vista ortogonal pura de cima para baixo ideal para visão tática, stealth e simuladores.',
    gamesExample: 'Hotline Miami, RimWorld, Factorio, Darkwood',
  },
  {
    id: 'topdown-oblique-60',
    label: 'Top-Down Oblíquo (60°)',
    shortLabel: 'Top-Down 60°',
    badge: 'Cozy / Farm',
    pitchDeg: 60,
    baseYawDeg: 0,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: '1:1',
    backdrop: 'topdown-grid',
    defaultPivotY: 0.86,
    description: 'Câmera elevada 60° com ótima leitura de terreno para jogos de fazenda e gerenciamento.',
    gamesExample: 'RPG Maker MZ, Harvest Moon, Don’t Starve, Core Keeper',
  },
  {
    id: 'sidescroll-0',
    label: 'Sidescroll / Plataforma (0°)',
    shortLabel: 'Sidescroll',
    badge: 'Plataforma',
    pitchDeg: 0,
    baseYawDeg: 0,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: 'Lateral',
    backdrop: 'sidescroll-platform',
    defaultPivotY: 0.96,
    description: 'Projeção ortogonal frontal pura (0°) para cenários em camadas e parallax horizontal.',
    gamesExample: 'Hollow Knight, Terraria, Ori, Celeste, MapleStory',
  },
  {
    id: 'sidescroll-25d',
    label: 'Sidescroll 2.5D / Beat’em Up (12°)',
    shortLabel: 'Sidescroll 2.5D',
    badge: 'Belt-Scroller',
    pitchDeg: 12,
    baseYawDeg: 0,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: '2.5D',
    backdrop: 'sidescroll-platform',
    defaultPivotY: 0.94,
    description: 'Inclinação sutil de 12° revelando o chão para jogos com profundidade no eixo Z.',
    gamesExample: 'Streets of Rage, Paper Mario, Castle Crashers',
  },
  {
    id: 'isometric-2to1',
    label: 'Isométrico 2:1 (Dimétrico 26.57°)',
    shortLabel: 'Iso 2:1',
    badge: 'Pixel 2:1',
    pitchDeg: 26.565,
    baseYawDeg: 45,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: '2:1 (64×32)',
    backdrop: 'iso-2to1',
    defaultPivotY: 0.9,
    description: 'Padrão ouro de pixel art isométrica (atan 0.5 = 26.565°) encaixando em tiles 2:1 perfeitos.',
    gamesExample: 'Diablo II, Age of Empires, Project Zomboid, Into the Breach',
  },
  {
    id: 'isometric-true',
    label: 'Isométrico Verdadeiro (35.26°)',
    shortLabel: 'Iso Real',
    badge: '35.26° CAD',
    pitchDeg: 35.264,
    baseYawDeg: 45,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: '√3:1',
    backdrop: 'iso-true',
    defaultPivotY: 0.88,
    description: 'Projeção isométrica matemática exata (35.264° / 45°) com eixos X/Y/Z igualmente escalados.',
    gamesExample: 'Hades, Bastion, Monument Valley, Tunic',
  },
  {
    id: 'trimetric-rts',
    label: 'Trimétrico RTS / Tático (38° / 30°)',
    shortLabel: 'Trimétrico',
    badge: 'RTS / Tático',
    pitchDeg: 38,
    baseYawDeg: 30,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: 'Assimétrico',
    backdrop: 'trimetric-grid',
    defaultPivotY: 0.89,
    description: 'Ângulo assimétrico expressivo que evita linhas verticais sobrepostas em mapas táticos.',
    gamesExample: 'Fallout 1/2, StarCraft, XCOM, Final Fantasy Tactics',
  },
  {
    id: 'cavalier-oblique',
    label: 'Oblíqua Cavaleira / Militar (45° / 15°)',
    shortLabel: 'Cavaleira',
    badge: 'Sim Clássico',
    pitchDeg: 45,
    baseYawDeg: 15,
    projection: 'orthographic',
    fovDeg: 0,
    tileRatio: 'Oblíquo',
    backdrop: 'topdown-grid',
    defaultPivotY: 0.9,
    description: 'Frente levemente girada a 15° com elevação de 45° clássica de RPGs e city builders retrô.',
    gamesExample: 'Ultima VII, Tibia, SimCity 2000, Caesar III',
  },
  {
    id: 'hd2d-diorama',
    label: 'HD-2D Diorama (Telefoto 24°)',
    shortLabel: 'HD-2D',
    badge: 'Perspectiva',
    pitchDeg: 24,
    baseYawDeg: 0,
    projection: 'telephoto',
    fovDeg: 22,
    tileRatio: 'Diorama 3D',
    backdrop: 'hd2d-diorama',
    defaultPivotY: 0.92,
    description: 'Lente telefoto 22° FOV capturando profundidade cinematográfica suave para cenas HD-2D.',
    gamesExample: 'Octopath Traveler, Triangle Strategy, Live A Live',
  },
];

export function getGameSpriteStyleSpec(id: GameSpriteStyleId): GameSpriteStyleSpec {
  return GAME_SPRITE_STYLE_CATALOG.find(s => s.id === id) ?? GAME_SPRITE_STYLE_CATALOG[0]!;
}

export interface GameSpriteConfig {
  styleId: GameSpriteStyleId;
  directions: 1 | 2 | 4 | 8 | 16;
  animFrames: 1 | 4 | 6 | 8 | 12;
  windStrength: number;
  frameResolution: number;
  pixelArtMode: boolean;
  colorLevels: number;
  outlinePixels: number;
  ditherStrength: number;
  castGroundShadow: boolean;
  shadowOpacity: number;
  includeNormalMap: boolean;
  paddingPx: number;
  pivotY: number;
}

export const DEFAULT_GAME_SPRITE_CONFIG: GameSpriteConfig = {
  styleId: 'isometric-2to1',
  directions: 4,
  animFrames: 6,
  windStrength: 0.45,
  frameResolution: 128,
  pixelArtMode: true,
  colorLevels: 18,
  outlinePixels: 1,
  ditherStrength: 0.18,
  castGroundShadow: true,
  shadowOpacity: 0.28,
  includeNormalMap: true,
  paddingPx: 2,
  pivotY: 0.9,
};

const VALID_DIRECTIONS: readonly (1 | 2 | 4 | 8 | 16)[] = [1, 2, 4, 8, 16];
const VALID_ANIM_FRAMES: readonly (1 | 4 | 6 | 8 | 12)[] = [1, 4, 6, 8, 12];

export function clampGameSpriteConfig(input: Partial<GameSpriteConfig>): GameSpriteConfig {
  const base = DEFAULT_GAME_SPRITE_CONFIG;
  const styleId: GameSpriteStyleId =
    input.styleId && (gameSpriteStyleIds as readonly string[]).includes(input.styleId)
      ? input.styleId
      : base.styleId;

  const snapChoice = <T extends number>(v: number | undefined, fb: T, choices: readonly T[]): T => {
    if (!Number.isFinite(v)) return fb;
    let best = choices[0]!;
    let bestDist = Infinity;
    for (const c of choices) {
      const d = Math.abs(c - (v as number));
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  };
  const clampInt = (v: number | undefined, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(Number.isFinite(v) ? (v as number) : fb)));
  const clampNum = (v: number | undefined, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Number.isFinite(v) ? (v as number) : fb));

  return {
    styleId,
    directions: snapChoice(input.directions, base.directions, VALID_DIRECTIONS),
    animFrames: snapChoice(input.animFrames, base.animFrames, VALID_ANIM_FRAMES),
    windStrength: clampNum(input.windStrength, base.windStrength, 0, 1),
    frameResolution: clampInt(input.frameResolution, base.frameResolution, 32, 256),
    pixelArtMode: input.pixelArtMode ?? base.pixelArtMode,
    colorLevels: clampInt(input.colorLevels, base.colorLevels, 6, 32),
    outlinePixels: clampInt(input.outlinePixels, base.outlinePixels, 0, 2),
    ditherStrength: clampNum(input.ditherStrength, base.ditherStrength, 0, 1),
    castGroundShadow: input.castGroundShadow ?? base.castGroundShadow,
    shadowOpacity: clampNum(input.shadowOpacity, base.shadowOpacity, 0, 0.65),
    includeNormalMap: input.includeNormalMap ?? base.includeNormalMap,
    paddingPx: clampInt(input.paddingPx, base.paddingPx, 0, 8),
    pivotY: clampNum(input.pivotY, getGameSpriteStyleSpec(styleId).defaultPivotY, 0.45, 0.98),
  };
}
