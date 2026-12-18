/**
 * Unified Production Profiles — `Game Asset` vs `Archviz`.
 *
 * Centralizes triangle budgets, LOD policies, instancing strategies, PBR texture
 * presets, and glTF Transform optimization parameters so UI, CLI, REST API, and
 * export pipelines share a single source of truth.
 */

import type {
  MaterialQualityPresetId,
  ProductionProfileId,
} from '../model/assets/species-definition';

export interface ProductionProfileSpec {
  readonly id: ProductionProfileId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly defaultMaterialQuality: MaterialQualityPresetId;
  readonly useGpuInstancing: boolean;
  readonly individualizeOrgans: boolean;
  readonly leafThicknessEnabled: boolean;
  readonly targetTriangleBudget: {
    readonly lod0: number;
    readonly lod1: number;
    readonly lod2: number;
  };
  readonly includeImpostorInBundle: boolean;
  readonly gltfOptimization: {
    readonly dedup: boolean;
    readonly prune: boolean;
    readonly weld: boolean;
    readonly quantize: boolean;
    readonly meshopt: boolean;
  };
}

export const PRODUCTION_PROFILE_CATALOG: Readonly<Record<ProductionProfileId, ProductionProfileSpec>> = {
  game: {
    id: 'game',
    label: 'Game Asset (Real-Time Engines)',
    shortLabel: 'Game Asset',
    description:
      'Otimizado para Godot 4, Unity, Unreal Engine 5 e Three.js: GPU instancing de folhas, orçamento controlado de triângulos, LODs 0–2, impostor opcional e pipeline glTF-Transform com dedup/prune/weld.',
    defaultMaterialQuality: 'balanced',
    useGpuInstancing: true,
    individualizeOrgans: false,
    leafThicknessEnabled: false,
    targetTriangleBudget: {
      lod0: 24_000,
      lod1: 10_000,
      lod2: 3_500,
    },
    includeImpostorInBundle: true,
    gltfOptimization: {
      dedup: true,
      prune: true,
      weld: true,
      quantize: false,
      meshopt: false,
    },
  },
  archviz: {
    id: 'archviz',
    label: 'Archviz (Close-Up & High Fidelity)',
    shortLabel: 'Archviz',
    description:
      'Fidelidade máxima para visualização arquitetônica, renderizadores offline e close-ups botânicos: órgãos individualizados com espessura real, PBR físico (sheen/clearcoat/normal/AO) em alta resolução e precisão float32 sem perdas.',
    defaultMaterialQuality: 'archviz',
    useGpuInstancing: false,
    individualizeOrgans: true,
    leafThicknessEnabled: true,
    targetTriangleBudget: {
      lod0: 140_000,
      lod1: 55_000,
      lod2: 18_000,
    },
    includeImpostorInBundle: false,
    gltfOptimization: {
      dedup: true,
      prune: true,
      weld: false,
      quantize: false,
      meshopt: false,
    },
  },
};

export function getProductionProfileSpec(id: ProductionProfileId): ProductionProfileSpec {
  return PRODUCTION_PROFILE_CATALOG[id];
}

export function listProductionProfiles(): readonly ProductionProfileSpec[] {
  return [PRODUCTION_PROFILE_CATALOG.game, PRODUCTION_PROFILE_CATALOG.archviz];
}
