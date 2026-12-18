/**
 * Pure engine-ready export preset definitions and sidecar file generators for
 * Godot 4 (.tscn + StandardMaterial3D guide), Unity (.meta + C# LODGroup/Collider importer),
 * and Unreal Engine 5 (Editor Python Interchange script + cm Z-up collider manifest).
 *
 * Keeps zero DOM or Node fs dependencies so it works uniformly in browser and headless Node.js.
 */

import type { CapsuleCollider } from '../core/botany/colliders';
import type { ProductionProfileId } from '../model/assets/species-definition';
import type { FloraAssetManifest } from './asset-manifest';

export const ENGINE_PRESET_IDS = ['godot4', 'unity', 'unreal5'] as const;
export type EnginePresetId = (typeof ENGINE_PRESET_IDS)[number];

export interface EnginePresetDescriptor {
  readonly id: EnginePresetId;
  readonly label: string;
  readonly engineVersion: string;
  readonly coordinateSystem: string;
  readonly upAxis: 'Y' | 'Z';
  readonly handedness: 'right' | 'left';
  readonly unitScale: number;
  readonly unitLabel: 'meters' | 'centimeters';
  readonly primaryFormat: 'glb';
  readonly supportsMultiLod: boolean;
  readonly includedFiles: readonly string[];
  readonly description: string;
}

export const ENGINE_PRESET_CATALOG: readonly EnginePresetDescriptor[] = [
  {
    id: 'godot4',
    label: 'Godot 4',
    engineVersion: '4.2+',
    coordinateSystem: 'Right-Handed Y-Up (glTF 2.0 native)',
    upAxis: 'Y',
    handedness: 'right',
    unitScale: 1.0,
    unitLabel: 'meters',
    primaryFormat: 'glb',
    supportsMultiLod: true,
    includedFiles: [
      'assets/<name>-lod*.glb',
      'scenes/<name>.tscn',
      'flora-engine-manifest.json',
      'README-GODOT4.txt',
    ],
    description: 'Cena Godot 4 (.tscn) com visibility_range para LOD 0/1/2 e StaticBody3D com CapsuleShape3D.',
  },
  {
    id: 'unity',
    label: 'Unity',
    engineVersion: '2022 LTS / Unity 6',
    coordinateSystem: 'Left-Handed Y-Up (1 unit = 1 meter)',
    upAxis: 'Y',
    handedness: 'left',
    unitScale: 1.0,
    unitLabel: 'meters',
    primaryFormat: 'glb',
    supportsMultiLod: true,
    includedFiles: [
      'Assets/FloraGen/<name>/<name>-lod*.glb',
      'Assets/FloraGen/<name>/<name>-lod*.glb.meta',
      'Assets/FloraGen/Editor/FloraGenUnityImporter.cs',
      'Assets/FloraGen/<name>/flora-engine-manifest.json',
      'README-UNITY.txt',
    ],
    description: 'Pacote Unity com GUIDs determinísticos (.meta), script C# Editor para montar LODGroup + CapsuleColliders.',
  },
  {
    id: 'unreal5',
    label: 'Unreal Engine 5',
    engineVersion: '5.3+',
    coordinateSystem: 'Left-Handed Z-Up (1 unit = 1 cm, 100x scale)',
    upAxis: 'Z',
    handedness: 'left',
    unitScale: 100.0,
    unitLabel: 'centimeters',
    primaryFormat: 'glb',
    supportsMultiLod: true,
    includedFiles: [
      'Content/FloraGen/<name>/<name>-lod*.glb',
      'Scripts/import_flora_ue5.py',
      'Content/FloraGen/<name>/flora-engine-manifest.json',
      'README-UNREAL5.txt',
    ],
    description: 'Pacote Unreal Engine 5 com script Python de importação (Interchange/StaticMesh), escala em cm Z-up e cápsulas FKSphylElem.',
  },
] as const;

export function isEnginePresetId(value: unknown): value is EnginePresetId {
  return typeof value === 'string' && (ENGINE_PRESET_IDS as readonly string[]).includes(value);
}

export function getEnginePresetDescriptor(id: EnginePresetId): EnginePresetDescriptor {
  const found = ENGINE_PRESET_CATALOG.find(item => item.id === id);
  if (!found) {
    throw new Error(`Engine preset desconhecido: "${String(id)}".`);
  }
  return found;
}

export interface EngineSidecarInput {
  readonly engine: EnginePresetId;
  readonly baseFilename: string;
  readonly species: string;
  readonly category: string;
  readonly seed: string;
  readonly style: string;
  readonly lodFiles: readonly { readonly lod: 0 | 1 | 2; readonly filename: string; readonly triangles: number }[];
  readonly manifest: FloraAssetManifest;
  readonly capsules: readonly CapsuleCollider[];
  readonly productionProfile?: ProductionProfileId;
}

export interface EngineSidecarFile {
  readonly path: string;
  readonly content: string;
}

function sanitizeIdentifier(value: string, fallback: string): string {
  const cleaned = value.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `Flora_${cleaned}` : cleaned;
}

function sanitizeSafeSlug(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

/**
 * Deterministic 32-hex GUID generator (FNV-1a x4) for Unity `.meta` sidecars.
 * Pure JS so it works identically in browser and Node without platform crypto.
 */
export function deterministicUnityGuid(seedKey: string): string {
  const parts: string[] = [];
  for (let lane = 0; lane < 4; lane += 1) {
    let hash = (0x811c9dc5 ^ (lane * 0x9e3779b9)) >>> 0;
    const text = `${lane}:${seedKey}`;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    parts.push(hash.toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

interface ConvertedCollider {
  readonly id: string;
  readonly center: readonly [number, number, number];
  readonly radius: number;
  readonly height: number;
}

function convertCapsulesForEngine(
  capsules: readonly CapsuleCollider[],
  engine: EnginePresetId,
): readonly ConvertedCollider[] {
  return capsules.map((cap, index) => {
    const start = cap.start;
    const end = cap.end;
    const cx = (start[0] + end[0]) * 0.5;
    const cy = (start[1] + end[1]) * 0.5;
    const cz = (start[2] + end[2]) * 0.5;
    const dx = end[0] - start[0];
    const dy = end[1] - start[1];
    const dz = end[2] - start[2];
    const segLen = Math.hypot(dx, dy, dz);
    const totalHeight = segLen + cap.radius * 2;

    if (engine === 'unreal5') {
      // glTF (X right, Y up, Z forward) -> UE5 (X forward/right, Y right, Z up, 100 cm/m)
      return {
        id: `capsule_${index}`,
        center: [round4(cx * 100), round4(-cz * 100), round4(cy * 100)],
        radius: round4(cap.radius * 100),
        height: round4(totalHeight * 100),
      };
    }

    if (engine === 'unity') {
      // glTF right-handed Y-up -> Unity left-handed Y-up (invert X)
      return {
        id: `capsule_${index}`,
        center: [round4(-cx), round4(cy), round4(cz)],
        radius: round4(cap.radius),
        height: round4(totalHeight),
      };
    }

    // Godot 4 matches glTF 2.0 native right-handed Y-up meters
    return {
      id: `capsule_${index}`,
      center: [round4(cx), round4(cy), round4(cz)],
      radius: round4(cap.radius),
      height: round4(totalHeight),
    };
  });
}

function buildEngineManifestJson(input: EngineSidecarInput): string {
  const preset = getEnginePresetDescriptor(input.engine);
  const convertedCapsules = convertCapsulesForEngine(input.capsules, input.engine);
  const payload = {
    schema: 'flora-gen-engine-pack',
    version: '1.6.0',
    engine: preset.id,
    engineLabel: preset.label,
    engineVersion: preset.engineVersion,
    conventions: {
      coordinateSystem: preset.coordinateSystem,
      upAxis: preset.upAxis,
      handedness: preset.handedness,
      unitScale: preset.unitScale,
      unitLabel: preset.unitLabel,
    },
    asset: {
      baseFilename: sanitizeSafeSlug(input.baseFilename, 'flora-asset'),
      species: input.species,
      category: input.category,
      seed: input.seed,
      style: input.style,
      productionProfile: input.productionProfile ?? 'game',
    },
    lods: input.lodFiles.map((lod, idx) => ({
      lod: lod.lod,
      filename: lod.filename,
      triangles: lod.triangles,
      unityScreenRelativeHeight: lod.lod === 0 ? 0.45 : lod.lod === 1 ? 0.18 : 0.05,
      godotVisibilityBeginM: idx === 0 ? 0 : lod.lod === 1 ? 18 : 42,
      godotVisibilityEndM: idx === input.lodFiles.length - 1 ? 160 : lod.lod === 0 ? 18 : 42,
      ue5ScreenSize: lod.lod === 0 ? 1.0 : lod.lod === 1 ? 0.35 : 0.12,
    })),
    colliders: convertedCapsules,
    sourceManifest: input.manifest,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

function buildGodot4SceneTscn(input: EngineSidecarInput): string {
  const safeBase = sanitizeSafeSlug(input.baseFilename, 'flora-asset');
  const nodeName = sanitizeIdentifier(safeBase, 'FloraAsset');
  const capsules = convertCapsulesForEngine(input.capsules, 'godot4');
  const extCount = input.lodFiles.length;
  const subCount = capsules.length;
  const loadSteps = 1 + extCount + subCount;

  const lines: string[] = [
    `[gd_scene load_steps=${loadSteps} format=3]`,
    '',
  ];

  input.lodFiles.forEach((lod, idx) => {
    lines.push(
      `[ext_resource type="PackedScene" path="res://assets/${safeBase}/${lod.filename}" id="${idx + 1}_lod${lod.lod}"]`,
    );
  });

  if (capsules.length > 0) {
    lines.push('');
    capsules.forEach((cap, idx) => {
      lines.push(`[sub_resource type="CapsuleShape3D" id="CapsuleShape3D_${idx + 1}"]`);
      lines.push(`radius = ${cap.radius}`);
      lines.push(`height = ${Math.max(cap.height, cap.radius * 2 + 0.01)}`);
      lines.push('');
    });
  } else {
    lines.push('');
  }

  lines.push(`[node name="${nodeName}" type="Node3D"]`);
  lines.push('');

  input.lodFiles.forEach((lod, idx) => {
    lines.push(`[node name="LOD${lod.lod}" parent="." instance=ExtResource("${idx + 1}_lod${lod.lod}")]`);
    if (input.lodFiles.length > 1) {
      const beginM = idx === 0 ? 0.0 : lod.lod === 1 ? 18.0 : 42.0;
      const endM = idx === input.lodFiles.length - 1 ? 160.0 : lod.lod === 0 ? 18.0 : 42.0;
      lines.push(`metadata/flora_visibility_begin_m = ${beginM}`);
      lines.push(`metadata/flora_visibility_end_m = ${endM}`);
    }
    lines.push('');
  });

  if (capsules.length > 0) {
    lines.push('[node name="FloraCollision" type="StaticBody3D" parent="."]');
    lines.push('');
    capsules.forEach((cap, idx) => {
      lines.push(`[node name="Capsule_${idx + 1}" type="CollisionShape3D" parent="FloraCollision"]`);
      lines.push(
        `transform = Transform3D(1, 0, 0, 0, 1, 0, 0, 0, 1, ${cap.center[0]}, ${cap.center[1]}, ${cap.center[2]})`,
      );
      lines.push(`shape = SubResource("CapsuleShape3D_${idx + 1}")`);
      lines.push('');
    });
  }

  return `${lines.join('\n')}\n`;
}

function buildUnityGlbMeta(guid: string, species: string, seed: string, lod: number): string {
  return [
    'fileFormatVersion: 2',
    `guid: ${guid}`,
    'ScriptedImporter:',
    '  internalIDToNameTable: []',
    '  externalObjects: {}',
    '  serializedVersion: 2',
    `  userData: "flora-gen;species=${sanitizeSafeSlug(species, 'flora')};seed=${sanitizeSafeSlug(seed, 'seed')};lod=${lod}"`,
    '  assetBundleName:',
    '  assetBundleVariant:',
    '',
  ].join('\n');
}

function buildUnityEditorImporterCs(input: EngineSidecarInput): string {
  const safeBase = sanitizeSafeSlug(input.baseFilename, 'flora-asset');
  const className = `FloraGenImport_${sanitizeIdentifier(safeBase, 'Asset')}`;
  return `// Flora Gen v1.6.0 — Unity Editor Prefab & LODGroup Helper
// Place inside Assets/FloraGen/Editor/ and install glTFast (com.unity.cloud.gltfast) for .glb import.
#if UNITY_EDITOR
using System;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace FloraGen.EditorTools
{
    public static class ${className}
    {
        private const string AssetFolder = "Assets/FloraGen/${safeBase}";

        [MenuItem("Tools/Flora Gen/Build Prefab (${safeBase})")]
        public static void BuildPrefab()
        {
            var root = new GameObject("${safeBase}");
            var lodGroup = root.AddComponent<LODGroup>();
            var lodList = new System.Collections.Generic.List<LOD>();
            string[] lodFiles = new[] { ${input.lodFiles.map(f => `"${f.filename}"`).join(', ')} };
            float[] thresholds = new[] { ${input.lodFiles.map(f => (f.lod === 0 ? '0.45f' : f.lod === 1 ? '0.18f' : '0.05f')).join(', ')} };

            for (int i = 0; i < lodFiles.Length; i++)
            {
                var path = Path.Combine(AssetFolder, lodFiles[i]).Replace("\\\\", "/");
                var model = AssetDatabase.LoadAssetAtPath<GameObject>(path);
                if (model == null) continue;
                var inst = (GameObject)PrefabUtility.InstantiatePrefab(model, root.transform);
                inst.name = "LOD" + i;
                var renderers = inst.GetComponentsInChildren<Renderer>();
                lodList.Add(new LOD(thresholds[i], renderers));
            }

            if (lodList.Count > 0)
            {
                lodGroup.SetLODs(lodList.ToArray());
                lodGroup.RecalculateBounds();
            }

            // Capsule colliders from Flora Gen manifest (meters, Y-up)
            ${convertCapsulesForEngine(input.capsules, 'unity')
              .map(
                (cap, idx) => `
            var col${idx} = root.AddComponent<CapsuleCollider>();
            col${idx}.center = new Vector3(${cap.center[0]}f, ${cap.center[1]}f, ${cap.center[2]}f);
            col${idx}.radius = ${cap.radius}f;
            col${idx}.height = ${cap.height}f;`,
              )
              .join('')}

            var prefabPath = Path.Combine(AssetFolder, "${safeBase}.prefab").Replace("\\\\", "/");
            PrefabUtility.SaveAsPrefabAsset(root, prefabPath);
            UnityEngine.Object.DestroyImmediate(root);
            Debug.Log("[Flora Gen] Prefab saved to " + prefabPath);
        }
    }
}
#endif
`;
}

function buildUnreal5ImportPython(input: EngineSidecarInput): string {
  const safeBase = sanitizeSafeSlug(input.baseFilename, 'flora-asset');
  const capsules = convertCapsulesForEngine(input.capsules, 'unreal5');
  const lodListPy = input.lodFiles.map(f => `    "${f.filename}",`).join('\n');
  const capsulesPy = capsules
    .map(
      cap =>
        `    {"center": (${cap.center[0]}, ${cap.center[1]}, ${cap.center[2]}), "radius": ${cap.radius}, "height": ${cap.height}},`,
    )
    .join('\n');

  return `"""
Flora Gen v1.6.0 — Unreal Engine 5 Editor Python Import Script
Run inside Unreal Engine 5 (Tools -> Execute Python Script) after copying this package.
Coordinate conversion: glTF meters Y-up -> Unreal centimeters Z-up (100x).
"""

import os
import unreal

ASSET_NAME = "${safeBase}"
DEST_PATH = "/Game/FloraGen/${safeBase}"
LOD_FILES = [
${lodListPy}
]
CAPSULE_COLLIDERS_CM = [
${capsulesPy}
]


def import_flora_asset(package_root: str) -> None:
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    tasks = []
    for filename in LOD_FILES:
        src = os.path.join(package_root, "Content", "FloraGen", ASSET_NAME, filename)
        if not os.path.isfile(src):
            unreal.log_warning(f"[Flora Gen] Missing file: {src}")
            continue
        task = unreal.AssetImportTask()
        task.filename = src
        task.destination_path = DEST_PATH
        task.destination_name = os.path.splitext(filename)[0]
        task.automated = True
        task.replace_existing = True
        task.save = True
        tasks.append(task)

    if tasks:
        asset_tools.import_asset_tasks(tasks)
        unreal.log(f"[Flora Gen] Imported {len(tasks)} GLB LOD file(s) to {DEST_PATH}")
        unreal.log(f"[Flora Gen] Ready to apply {len(CAPSULE_COLLIDERS_CM)} capsule collider(s) (cm, Z-up).")


if __name__ == "__main__":
    script_dir = os.path.dirname(os.path.abspath(__file__))
    import_flora_asset(os.path.dirname(script_dir))
`;
}

function buildEngineReadme(input: EngineSidecarInput): string {
  const preset = getEnginePresetDescriptor(input.engine);
  const safeBase = sanitizeSafeSlug(input.baseFilename, 'flora-asset');
  const lines: string[] = [
    `FLORA GEN v1.6.0 — ENGINE PACK (${preset.label.toUpperCase()})`,
    '====================================================',
    '',
    `Engine alvo: ${preset.label} (${preset.engineVersion})`,
    `Sistema de coordenadas: ${preset.coordinateSystem}`,
    `Escala / Unidade: ${preset.unitScale}x (${preset.unitLabel})`,
    `Espécie: ${input.species} (${input.category})`,
    `Estilo: ${input.style} · Seed: ${input.seed} · Perfil: ${input.productionProfile ?? 'game'}`,
    `LODs incluídos: ${input.lodFiles.map(f => `LOD${f.lod} (${f.triangles} tri)`).join(', ')}`,
    `Cápsulas de colisão: ${input.capsules.length}`,
    '',
  ];

  if (input.engine === 'godot4') {
    lines.push(
      'COMO USAR NO GODOT 4',
      '--------------------',
      `1. Copie a pasta assets/${safeBase}/ e scenes/${safeBase}.tscn para res:// no seu projeto Godot 4.`,
      `2. Abra scenes/${safeBase}.tscn — os arquivos .glb e os CapsuleShape3D já estão referenciados.`,
      '3. Para LOD automático por distância, ative visibility_range nas MeshInstance3D usando os valores em flora-engine-manifest.json.',
    );
  } else if (input.engine === 'unity') {
    lines.push(
      'COMO USAR NO UNITY',
      '------------------',
      '1. Instale o pacote oficial glTFast (com.unity.cloud.gltfast) via Package Manager.',
      '2. Extraia a pasta Assets/ direto na raiz do seu projeto Unity (os .meta preservam GUIDs determinísticos).',
      `3. No menu superior do Unity Editor, execute: Tools -> Flora Gen -> Build Prefab (${safeBase}).`,
    );
  } else {
    lines.push(
      'COMO USAR NO UNREAL ENGINE 5',
      '----------------------------',
      '1. Ative o plugin Python Editor Script Plugin e o glTF/Interchange Importer (padrão no UE 5.3+).',
      '2. Execute Scripts/import_flora_ue5.py via Tools -> Execute Python Script no Unreal Editor.',
      '3. Os bounds e cápsulas em flora-engine-manifest.json já estão convertidos para centímetros (Z-up).',
    );
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Computes the ZIP path prefix for GLB binaries inside each engine pack.
 */
export function resolveEngineAssetDir(engine: EnginePresetId, baseFilename: string): string {
  const safeBase = sanitizeSafeSlug(baseFilename, 'flora-asset');
  if (engine === 'godot4') return `assets/${safeBase}`;
  if (engine === 'unity') return `Assets/FloraGen/${safeBase}`;
  return `Content/FloraGen/${safeBase}`;
}

/**
 * Generates all engine-specific sidecar text files for the chosen target engine.
 */
export function buildEngineSidecarFiles(input: EngineSidecarInput): readonly EngineSidecarFile[] {
  const safeBase = sanitizeSafeSlug(input.baseFilename, 'flora-asset');
  const assetDir = resolveEngineAssetDir(input.engine, safeBase);
  const manifestJson = buildEngineManifestJson(input);
  const readmeText = buildEngineReadme(input);

  if (input.engine === 'godot4') {
    return [
      { path: `scenes/${safeBase}.tscn`, content: buildGodot4SceneTscn(input) },
      { path: `${assetDir}/flora-engine-manifest.json`, content: manifestJson },
      { path: 'README-GODOT4.txt', content: readmeText },
    ];
  }

  if (input.engine === 'unity') {
    const metaFiles: EngineSidecarFile[] = input.lodFiles.map(lod => ({
      path: `${assetDir}/${lod.filename}.meta`,
      content: buildUnityGlbMeta(
        deterministicUnityGuid(`${safeBase}:${input.species}:${input.seed}:lod${lod.lod}`),
        input.species,
        input.seed,
        lod.lod,
      ),
    }));
    return [
      ...metaFiles,
      {
        path: 'Assets/FloraGen/Editor/FloraGenUnityImporter.cs',
        content: buildUnityEditorImporterCs(input),
      },
      { path: `${assetDir}/flora-engine-manifest.json`, content: manifestJson },
      { path: 'README-UNITY.txt', content: readmeText },
    ];
  }

  return [
    { path: 'Scripts/import_flora_ue5.py', content: buildUnreal5ImportPython(input) },
    { path: `${assetDir}/flora-engine-manifest.json`, content: manifestJson },
    { path: 'README-UNREAL5.txt', content: readmeText },
  ];
}
