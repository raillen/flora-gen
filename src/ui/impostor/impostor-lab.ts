import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildObjMtlBundleZip } from '../../export/asset-obj';
import { downloadFile } from '../../export/download';
import { buildImpostorZipBundle } from '../../export/impostor-export';
import { buildOrthoScanZipBundle } from '../../export/orthoscan-export';
import {
  buildOrthoScanMeshAsset,
  type ReconstructedOrthoScanAsset,
} from '../../generators/orthoscan/ortho-mesh-asset';
import {
  buildPhoto3dAsset,
  type PhotoRgbaSource,
  type ReconstructedPhotoAsset,
} from '../../generators/photo3d/photo-3d-mesh';
import { createNaturePropAsset } from '../../generators/props/nature-prop-mesh';
import {
  generateDeciduousTree,
  type VegetationTextureFactory,
  type VegetationTextureKind,
} from '../../generators/vegetation/deciduous-tree';
import { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
import { createNaturePropTextureBundle } from '../../rendering/props/prop-pbr';
import { createTreePbrBundle } from '../../rendering/vegetation/botanical-textures-v4';
import { createPbrTexturePack } from '../../rendering/vegetation/material-overrides';
import {
  DEFAULT_PHOTO3D_CONFIG,
  IMPOSTOR_PRESET_CATALOG,
  PHOTO3D_TECHNIQUE_CATALOG,
  type ImpostorAlphaMode,
  type ImpostorBakeConfig,
  type ImpostorDepthWriteMode,
  type ImpostorDiagnosticChannel,
  type ImpostorPresetId,
  type ImpostorProjectionMode,
  type Photo3dReconstructionConfig,
  type Photo3dTechnique,
} from '../../model/assets/impostor';
import { createNaturePropRecipe, type NaturePropVariant } from '../../model/assets/nature-prop';
import {
  DEFAULT_ORTHO_SCAN_CONFIG,
  ORTHO_SCAN_METHOD_CATALOG,
  type OrthoDepthSource,
  type OrthoScanConfig,
  type OrthoScanMethod,
  type OrthoViewSetMode,
} from '../../model/assets/orthoscan';
import { createShrubRecipe } from '../../model/assets/shrub';
import { createTreeRecipe, type TreeRecipe } from '../../model/assets/tree';
import { createStudioPmremEnvironment } from '../../rendering/environment';
import {
  bakeMultiviewImpostor,
  bakeMultiviewImpostorAsync,
  type BakedImpostorResult,
} from '../../rendering/impostor/impostor-baker';
import {
  createInteractiveImpostorPreview,
  type ImpostorLiveUniformControls,
} from '../../rendering/impostor/impostor-material';
import {
  captureOrthogonalPhotoSet,
  replaceOrthoPhotoShot,
  reprepareOrthoPhotoSet,
  type CapturedOrthoPhotoSet,
} from '../../rendering/orthoscan/ortho-photo-rig';
import { createSkyDome } from '../../rendering/sky';
import { getStudioBackdropPreset } from '../../rendering/studio-presets';
import {
  createNatureCategoryMarkup,
  createNatureHeaderMarkup,
  createNatureInspectorBackdropMarkup,
  createNatureInspectorCloseMarkup,
  createNatureInspectorOpenMarkup,
  downloadCanvasPng,
  requireControl,
  setNatureStatus,
} from '../vegetation/lab-shared';
import { enhanceFloraStudioChrome, type CompassCardinal } from '../vegetation/studio-chrome';
import {
  createSampleBotanicalPhoto,
  loadImageFileToPhotoSource,
  SAMPLE_PHOTO_CATALOG,
  type SamplePhotoId,
} from './sample-photos';

type StudioTabId = 'impostor' | 'orthoscan' | 'photo3d' | 'export';
type StudioWorkspaceMode = 'impostor' | 'orthoscan' | 'photo3d';
type ImpostorViewLayout = 'compare' | 'single' | 'field-25' | 'field-100';
type OrthoViewLayout = 'compare' | 'single';
type AtlasPreviewChannel = 'albedo' | 'normal' | 'depth';
type OrthoTextureChannel = 'albedo' | 'normal' | 'roughness';
type OrthoContactMode = 'color' | 'depth';

interface SourceSubjectEntry {
  id: string;
  label: string;
  categoryLabel: string;
  build(): { group: THREE.Group; triangles: number; dispose(): void };
}

function buildIpeRecipe(): TreeRecipe {
  const base = createTreeRecipe('oak', 'IMP-IPE-01');
  return {
    ...base,
    parameters: {
      ...base.parameters,
      ornamental: 'ipe-yellow',
      bloomStage: 'bloom',
    },
  };
}

function buildTexturedTreeSubject(recipe: TreeRecipe): { group: THREE.Group; triangles: number; dispose(): void } {
  const bundle = createTreePbrBundle(recipe, 512);
  const barkPack = createPbrTexturePack('bark', bundle.bark, true);
  const foliagePack = createPbrTexturePack('foliage', bundle.foliage, false);
  const flowerPack = createPbrTexturePack('flowers', bundle.flowers, false);
  const factory: VegetationTextureFactory = (kind: VegetationTextureKind) => {
    switch (kind) {
      case 'bark': return barkPack.textures.albedo;
      case 'normal': return barkPack.textures.normal;
      case 'roughness': return barkPack.textures.roughness;
      case 'barkAo': return barkPack.textures.ao;
      case 'foliage': return foliagePack.textures.albedo;
      case 'foliageNormal': return foliagePack.textures.normal;
      case 'foliageRoughness': return foliagePack.textures.roughness;
      case 'foliageAo': return foliagePack.textures.ao;
      case 'flowers': return flowerPack.textures.albedo;
      case 'flowerNormal': return flowerPack.textures.normal;
      case 'flowerRoughness': return flowerPack.textures.roughness;
      case 'flowerAo': return flowerPack.textures.ao;
    }
  };
  const asset = generateDeciduousTree(recipe, factory);
  return {
    group: asset.group,
    triangles: asset.triangles,
    dispose() {
      asset.dispose();
      barkPack.dispose();
      foliagePack.dispose();
      flowerPack.dispose();
    },
  };
}

function buildPropEntry(id: NaturePropVariant, label: string, categoryLabel: string): SourceSubjectEntry {
  return {
    id: `prop-${id}`,
    label,
    categoryLabel,
    build() {
      const recipe = createNaturePropRecipe(id, `IMP-${id.toUpperCase()}-01`);
      const texBundle = createNaturePropTextureBundle(recipe, ['surface', 'foliage', 'petals', 'soil'], 512);
      const asset = createNaturePropAsset(recipe, slot => texBundle.getTextureSet(slot));
      return {
        group: asset.group,
        triangles: asset.triangles,
        dispose() {
          asset.dispose();
          texBundle.dispose();
        },
      };
    },
  };
}

const SOURCE_SUBJECTS: readonly SourceSubjectEntry[] = [
  {
    id: 'tree-oak',
    label: 'Carvalho V10',
    categoryLabel: 'Árvore Frondosa',
    build() {
      return buildTexturedTreeSubject(createTreeRecipe('oak', 'IMP-OAK-01'));
    },
  },
  {
    id: 'tree-ipe',
    label: 'Ipê Florido V10',
    categoryLabel: 'Árvore Ornamental',
    build() {
      return buildTexturedTreeSubject(buildIpeRecipe());
    },
  },
  {
    id: 'tree-pine',
    label: 'Pinheiro',
    categoryLabel: 'Conífera',
    build() {
      return buildTexturedTreeSubject(createTreeRecipe('pine', 'IMP-PINE-01'));
    },
  },
  {
    id: 'tree-palm',
    label: 'Coqueiro',
    categoryLabel: 'Palmeira',
    build() {
      return buildTexturedTreeSubject(createTreeRecipe('coconut', 'IMP-COCONUT-01'));
    },
  },
  {
    id: 'shrub-azalea',
    label: 'Azaleia V3',
    categoryLabel: 'Arbusto Florido',
    build() {
      const asset = generateShrubAsset(createShrubRecipe('azalea', 'IMP-AZALEA-01'));
      return { group: asset.group, triangles: asset.triangles, dispose: () => asset.dispose() };
    },
  },
  buildPropEntry('pomegranate', 'Romãzeira', 'Frutífera'),
  buildPropEntry('sunflower', 'Girassol', 'Flor Clássica'),
  buildPropEntry('monstera', 'Costela-de-Adão', 'Folhagem'),
  buildPropEntry('mushroom', 'Cogumelos', 'Flora Silvestre'),
  buildPropEntry('banana-plant', 'Bananeira', 'Frutífera'),
  buildPropEntry('tomato-plant', 'Tomateiro', 'Verdura'),
];

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

function renderDiagnosticCanvas(
  canvas: HTMLCanvasElement,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): void {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
}

function renderDepthFieldCanvas(
  canvas: HTMLCanvasElement,
  depth: Float32Array,
  alpha: Float32Array,
  width: number,
  height: number,
): void {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const a = alpha[i]!;
    const v = Math.round(Math.max(0, Math.min(1, depth[i]!)) * 255);
    const o = i * 4;
    if (a <= 0.1) {
      rgba[o] = 18;
      rgba[o + 1] = 24;
      rgba[o + 2] = 32;
      rgba[o + 3] = 255;
    } else {
      rgba[o] = Math.round(v * 0.95);
      rgba[o + 1] = Math.round(45 + v * 0.82);
      rgba[o + 2] = Math.round(90 + (255 - v) * 0.55);
      rgba[o + 3] = 255;
    }
  }
  renderDiagnosticCanvas(canvas, rgba, width, height);
}

function parseInitialTab(): StudioTabId {
  const raw = new URLSearchParams(window.location.search).get('tab');
  if (raw === 'orthoscan' || raw === 'photo3d' || raw === 'export') return raw;
  return 'impostor';
}

function createStudioMarkup(): string {
  const subjectOptions = SOURCE_SUBJECTS.map(
    s => `<option value="${s.id}">${s.label} · ${s.categoryLabel}</option>`,
  ).join('');

  const presetCards = IMPOSTOR_PRESET_CATALOG.map(
    preset => `
      <button type="button" class="imp-preset-card" data-imp-preset="${preset.id}">
        <div class="imp-preset-head">
          <strong>${preset.label}</strong>
          <span class="imp-badge">${preset.targetUse}</span>
        </div>
        <small>${preset.subtitle}</small>
      </button>
    `,
  ).join('');

  const orthoMethodCards = ORTHO_SCAN_METHOD_CATALOG.map(
    method => `
      <button type="button" class="imp-tech-card" data-ortho-method="${method.id}">
        <div class="imp-preset-head">
          <strong>${method.label}</strong>
          <span class="imp-badge">${method.tag}</span>
        </div>
        <small>${method.description}</small>
      </button>
    `,
  ).join('');

  const sampleButtons = SAMPLE_PHOTO_CATALOG.map(
    sample => `
      <button type="button" class="imp-sample-btn" data-sample-photo="${sample.id}">
        <strong>${sample.label}</strong>
        <small>${sample.subtitle}</small>
      </button>
    `,
  ).join('');

  const techniqueCards = PHOTO3D_TECHNIQUE_CATALOG.map(
    tech => `
      <button type="button" class="imp-tech-card" data-photo-tech="${tech.id}">
        <div class="imp-preset-head">
          <strong>${tech.label}</strong>
          <span class="imp-badge">${tech.badge}</span>
        </div>
        <small>${tech.description}</small>
      </button>
    `,
  ).join('');

  return `
    <main class="tree-lab" data-studio="impostor">
      <section class="tree-stage" aria-label="Visualização 3D de Impostor Multivista, Orto-Scan 3D e Foto para 3D">
        <div class="viewport-hud">
          ${createNatureHeaderMarkup()}
          <div class="viewport-controls">
            ${createNatureCategoryMarkup('impostor')}
            <button id="nature-night" type="button" class="studio-icon-button" aria-pressed="false" title="Alternar tema claro/escuro" aria-label="Alternar tema claro e escuro">
              <i class="ph-bold ph-moon" aria-hidden="true"></i>
            </button>
            ${createNatureInspectorOpenMarkup()}
          </div>
        </div>

        <p id="impostor-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

        <canvas id="impostor-canvas" tabindex="0" aria-label="Viewport 3D do estúdio multivista"></canvas>

        <div class="viewport-dock">
          <div class="viewport-toolbar" role="toolbar" aria-label="Ferramentas de câmera e cena">
            <button id="imp-zoom-in" type="button" class="viewport-tool" title="Aproximar" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
            <button id="imp-zoom-out" type="button" class="viewport-tool" title="Afastar" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
            <button id="imp-camera-reset" type="button" class="viewport-tool" title="Centralizar câmera" aria-label="Centralizar câmera"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
            <span class="toolbar-sep" aria-hidden="true"></span>
            <button id="imp-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Girar automaticamente" aria-label="Girar automaticamente"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
            <button id="imp-grid" type="button" class="viewport-tool" aria-pressed="true" title="Grade do solo" aria-label="Alternar grade"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
            <button id="imp-wireframe" type="button" class="viewport-tool" aria-pressed="false" title="Wireframe" aria-label="Alternar wireframe"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
          </div>
          <div class="viewport-actions">
            <button id="imp-quick-export-zip" type="button" class="studio-button studio-button-primary">
              <i class="ph-bold ph-package" aria-hidden="true"></i>
              <span id="imp-quick-export-label">Baixar Atlas 2.5D (.zip)</span>
            </button>
          </div>
        </div>
      </section>

      ${createNatureInspectorBackdropMarkup()}

      <aside id="nature-inspector" class="tree-panel" aria-label="Estúdio Multivista, Orto-Scan 3D e Foto para 3D">
        <div class="nature-inspector-head">
          <div>
            <p class="nature-eyebrow">FLORA GEN · ESTÚDIO MULTIVISTA</p>
            <h1>Impostor &amp; Orto-Scan 3D</h1>
            <p id="imp-inspector-summary" class="nature-subtitle">LOD3 Octaédrico 8×8 · Depth Warp 3D</p>
          </div>
          <div class="nature-head-actions">
            ${createNatureInspectorCloseMarkup()}
          </div>
        </div>

        <div class="nature-tabs imp-tabs-4" role="tablist" aria-label="Modos do estúdio">
          <button type="button" role="tab" aria-selected="true" data-imp-tab="impostor">
            <i class="ph-bold ph-stack" aria-hidden="true"></i>
            <span>Impostor</span>
          </button>
          <button type="button" role="tab" aria-selected="false" data-imp-tab="orthoscan">
            <i class="ph-bold ph-camera-rotate" aria-hidden="true"></i>
            <span>Orto-Scan</span>
          </button>
          <button type="button" role="tab" aria-selected="false" data-imp-tab="photo3d">
            <i class="ph-bold ph-image-square" aria-hidden="true"></i>
            <span>Foto → 3D</span>
          </button>
          <button type="button" role="tab" aria-selected="false" data-imp-tab="export">
            <i class="ph-bold ph-export" aria-hidden="true"></i>
            <span>Exportar</span>
          </button>
        </div>

        <div class="tree-form">
          <!-- TAB 1: IMPOSTOR 2.5D & LOD3 -->
          <section class="nature-panel tab-content-stack" data-imp-panel="impostor">
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Modelo 3D de origem</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <label class="imp-field">
                  <span>Planta do estúdio ou foto reconstruída</span>
                  <select id="imp-source-select">
                    ${subjectOptions}
                    <option value="photo3d-current">Modelo atual da aba Foto → 3D</option>
                  </select>
                </label>

                <div class="imp-view-segmented" role="group" aria-label="Modo de visualização">
                  <button type="button" class="is-active" data-imp-layout="compare">Lado a Lado</button>
                  <button type="button" data-imp-layout="single">1× Impostor</button>
                  <button type="button" data-imp-layout="field-25">Bosque 25×</button>
                  <button type="button" data-imp-layout="field-100">Floresta 100×</button>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Presets (LOD3 &amp; Games 2.5D)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-preset-list">${presetCards}</div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Qualidade &amp; Interpolação 3D</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Projeção</span>
                    <select id="imp-mode-select">
                      <option value="octahedral-hemi">Octaédrico (Hemisfério)</option>
                      <option value="octahedral-full">Octaédrico (Esfera 360°)</option>
                      <option value="turntable-25d">Turntable 2.5D (Direções)</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Resolução / célula</span>
                    <select id="imp-frame-res">
                      <option value="128">128 px (leve)</option>
                      <option value="192">192 px (rápido)</option>
                      <option value="256" selected>256 px (HD 2K)</option>
                    </select>
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Colunas: <strong id="imp-cols-val">8</strong></span>
                    <input id="imp-cols" type="range" min="2" max="8" step="1" value="8">
                  </label>
                  <label class="imp-field">
                    <span>Linhas: <strong id="imp-rows-val">8</strong></span>
                    <input id="imp-rows" type="range" min="1" max="8" step="1" value="8">
                  </label>
                </div>

                <label class="imp-field">
                  <span>Depth-Warp (reprojeção entre lados): <strong id="imp-parallax-val">42%</strong></span>
                  <input id="imp-parallax" type="range" min="0" max="80" step="2" value="42">
                </label>

                <label class="imp-field" id="imp-elev-wrap">
                  <span>Elevação 2.5D: <strong id="imp-elev-val">22°</strong></span>
                  <input id="imp-elev" type="range" min="0" max="65" step="1" value="22">
                </label>

                <div class="imp-toggle-row">
                  <label class="imp-checkbox"><input id="imp-blend-frames" type="checkbox" checked><span>Interpolação fluida</span></label>
                  <label class="imp-checkbox"><input id="imp-pixel-art" type="checkbox"><span>Pixel Art 2.5D</span></label>
                  <label class="imp-checkbox"><input id="imp-lit-albedo" type="checkbox"><span>Luz assada</span></label>
                </div>

                <div class="imp-grid-2" id="imp-pixel-controls" hidden>
                  <label class="imp-field">
                    <span>Grade Pixel: <strong id="imp-pixel-size-val">56 px</strong></span>
                    <input id="imp-pixel-size" type="range" min="28" max="128" step="4" value="56">
                  </label>
                  <label class="imp-field">
                    <span>Contorno: <strong id="imp-outline-val">1 px</strong></span>
                    <input id="imp-outline" type="range" min="0" max="3" step="1" value="1">
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Supersampling</span>
                    <select id="imp-supersample">
                      <option value="1" selected>1× (Rápido)</option>
                      <option value="2">2× (Ultra nítido)</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Bordas Alfa</span>
                    <select id="imp-alpha-mode">
                      <option value="cutout" selected>Cutout (AlphaTest)</option>
                      <option value="dither">Dither 4×4 (Suave)</option>
                    </select>
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Profundidade</span>
                    <select id="imp-depth-write">
                      <option value="flat" selected>Plana (Padrão)</option>
                      <option value="surface">Superfície (Depth)</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Diagnóstico Live</span>
                    <select id="imp-diag-channel">
                      <option value="lit" selected>Iluminado (PBR)</option>
                      <option value="albedo">Albedo Puro</option>
                      <option value="coverage">Cobertura Alfa</option>
                      <option value="normal">Normais Mundo</option>
                      <option value="depth">Profundidade</option>
                      <option value="weights">Pesos de Blend</option>
                    </select>
                  </label>
                </div>

                <label class="imp-field">
                  <span>Direção do Sol (Normal Map): <strong id="imp-sun-val">42°</strong></span>
                  <input id="imp-sun-angle" type="range" min="0" max="360" step="1" value="42">
                </label>

                <button id="imp-rebake-btn" type="button" class="studio-button studio-button-primary imp-full-btn">
                  <i class="ph-bold ph-lightning" aria-hidden="true"></i>
                  <span>Atualizar Bake Multivista</span>
                </button>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Prévia dos Canais do Atlas</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-channel-pills">
                  <button type="button" class="is-active" data-atlas-channel="albedo">Albedo</button>
                  <button type="button" data-atlas-channel="normal">Normal</button>
                  <button type="button" data-atlas-channel="depth">Depth</button>
                </div>
                <div class="imp-atlas-preview-box">
                  <canvas id="imp-atlas-preview"></canvas>
                </div>
                <p id="imp-atlas-meta" class="imp-meta-caption"></p>
              </div>
            </details>
          </section>

          <!-- TAB 2: ORTO-SCAN 3D (ORTHOGONAL PHOTOS + DEPTH -> MESH & TEXTURES) -->
          <section class="nature-panel tab-content-stack" data-imp-panel="orthoscan" hidden>
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Rig Fotográfico Ortogonal</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <label class="imp-field">
                  <span>Modelo 3D para fotografar</span>
                  <select id="ortho-source-select">
                    ${subjectOptions}
                    <option value="photo3d-current">Modelo atual da aba Foto → 3D</option>
                  </select>
                </label>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Conjunto de vistas</span>
                    <select id="ortho-viewset-select">
                      <option value="6-ortho" selected>6 Vistas Ortogonais</option>
                      <option value="10-multi">10 Vistas (+45°)</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Estimativa de profundidade</span>
                    <select id="ortho-depth-source">
                      <option value="hybrid-depth" selected>Híbrida (Fotos + Z)</option>
                      <option value="photo-estimated">Pura das Fotos</option>
                    </select>
                  </label>
                </div>

                <div class="imp-view-segmented" role="group" aria-label="Layout Orto-Scan">
                  <button type="button" class="is-active" data-ortho-layout="compare">Original vs Scan</button>
                  <button type="button" data-ortho-layout="single">1× Malha Scan</button>
                </div>

                <button id="ortho-capture-btn" type="button" class="studio-button studio-button-primary imp-full-btn">
                  <i class="ph-bold ph-camera-rotate" aria-hidden="true"></i>
                  <span>Fotografar &amp; Reconstruir 3D</span>
                </button>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Fotos Ortogonais Capturadas</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="ortho-contact-toolbar">
                  <span id="ortho-shots-meta" class="imp-meta-caption">6 fotos ortogonais</span>
                  <div class="imp-channel-pills">
                    <button type="button" class="is-active" data-ortho-contact="color">Fotos</button>
                    <button type="button" data-ortho-contact="depth">Profundidade</button>
                  </div>
                </div>
                <div id="ortho-contact-sheet" class="ortho-contact-grid"></div>
                <input id="ortho-shot-upload" type="file" accept="image/png,image/jpeg,image/webp" hidden>
                <p class="imp-meta-caption">Clique no ícone de upload em qualquer ângulo para substituir por uma foto real.</p>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Reconstrução 3D &amp; Textura</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-preset-list">${orthoMethodCards}</div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Resolução 3D: <strong id="ortho-grid-val">32</strong></span>
                    <input id="ortho-grid-res" type="range" min="18" max="44" step="2" value="32">
                  </label>
                  <label class="imp-field">
                    <span>Suavização: <strong id="ortho-smooth-val">2</strong></span>
                    <input id="ortho-smooth" type="range" min="0" max="5" step="1" value="2">
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Atlas UV Textura</span>
                    <select id="ortho-tex-size">
                      <option value="256">256 px (rápido)</option>
                      <option value="512" selected>512 px (equilibrado)</option>
                      <option value="1024">1024 px (alta nitidez)</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Foto por vista</span>
                    <select id="ortho-photo-res">
                      <option value="192">192 px</option>
                      <option value="256" selected>256 px</option>
                      <option value="384">384 px</option>
                    </select>
                  </label>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Atlas UV Projetado (PBR)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-channel-pills">
                  <button type="button" class="is-active" data-ortho-tex="albedo">Albedo</button>
                  <button type="button" data-ortho-tex="normal">Normal</button>
                  <button type="button" data-ortho-tex="roughness">Roughness</button>
                </div>
                <div class="imp-atlas-preview-box">
                  <canvas id="ortho-atlas-preview"></canvas>
                </div>
                <p id="ortho-atlas-meta" class="imp-meta-caption"></p>
              </div>
            </details>
          </section>

          <!-- TAB 3: PHOTO TO 3D -->
          <section class="nature-panel tab-content-stack" data-imp-panel="photo3d" hidden>
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Foto de Entrada (PNG / JPG / WebP)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-upload-row">
                  <label class="imp-upload-btn" for="photo3d-file-input">
                    <i class="ph-bold ph-upload-simple" aria-hidden="true"></i>
                    <span>Enviar Foto</span>
                  </label>
                  <input id="photo3d-file-input" type="file" accept="image/png,image/jpeg,image/webp" hidden>
                  <label class="imp-upload-btn imp-upload-secondary" for="photo3d-side-input" title="Opcional para Cartões Cruzados 2-vistas">
                    <i class="ph-bold ph-images" aria-hidden="true"></i>
                    <span id="photo3d-side-label">+ Vista Lateral</span>
                  </label>
                  <input id="photo3d-side-input" type="file" accept="image/png,image/jpeg,image/webp" hidden>
                </div>
                <p class="imp-meta-caption">Ou teste instantaneamente com uma foto botânica de exemplo:</p>
                <div class="imp-sample-grid">${sampleButtons}</div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Técnica de Reconstrução 3D (5 Métodos)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-preset-list">${techniqueCards}</div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Ajustes de Profundidade e Malha</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-toggle-row">
                  <label class="imp-checkbox"><input id="photo3d-bg-remove" type="checkbox" checked><span>Remover fundo automático</span></label>
                  <label class="imp-checkbox"><input id="photo3d-double-sided" type="checkbox" checked><span>Volume frente + verso</span></label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Corte de fundo: <strong id="photo3d-bg-val">16%</strong></span>
                    <input id="photo3d-bg-thresh" type="range" min="4" max="45" step="1" value="16">
                  </label>
                  <label class="imp-field">
                    <span>Profundidade 3D: <strong id="photo3d-depth-val">34%</strong></span>
                    <input id="photo3d-depth" type="range" min="8" max="60" step="1" value="34">
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Relevo por luz: <strong id="photo3d-shade-val">28%</strong></span>
                    <input id="photo3d-shade" type="range" min="0" max="70" step="2" value="28">
                  </label>
                  <label class="imp-field">
                    <span>Altura real: <strong id="photo3d-height-val">2.2 m</strong></span>
                    <input id="photo3d-height" type="range" min="0.6" max="5.0" step="0.1" value="2.2">
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field" id="photo3d-res-wrap">
                    <span>Resolução malha: <strong id="photo3d-res-val">68</strong></span>
                    <input id="photo3d-res" type="range" min="28" max="96" step="4" value="68">
                  </label>
                  <label class="imp-field" id="photo3d-cards-wrap" hidden>
                    <span>Lâminas cruzadas: <strong id="photo3d-cards-val">3</strong></span>
                    <input id="photo3d-cards" type="range" min="2" max="4" step="1" value="3">
                  </label>
                  <label class="imp-field" id="photo3d-slices-wrap" hidden>
                    <span>Camadas Parallax: <strong id="photo3d-slices-val">8</strong></span>
                    <input id="photo3d-slices" type="range" min="4" max="12" step="1" value="8">
                  </label>
                  <label class="imp-field" id="photo3d-lathe-wrap" hidden>
                    <span>Segmentos 360°: <strong id="photo3d-lathe-val">28</strong></span>
                    <input id="photo3d-lathe" type="range" min="14" max="44" step="2" value="28">
                  </label>
                  <label class="imp-field" id="photo3d-voxel-wrap" hidden>
                    <span>Grade Voxel: <strong id="photo3d-voxel-val">30</strong></span>
                    <input id="photo3d-voxel" type="range" min="14" max="44" step="2" value="30">
                  </label>
                  <label class="imp-field">
                    <span>Suavização: <strong id="photo3d-smooth-val">3</strong></span>
                    <input id="photo3d-smooth" type="range" min="0" max="6" step="1" value="3">
                  </label>
                </div>

                <button id="photo3d-bake-impostor-btn" type="button" class="studio-button imp-full-btn">
                  <i class="ph-bold ph-stack" aria-hidden="true"></i>
                  <span>Assar Impostor 2.5D a partir desta Foto</span>
                </button>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Mapas Extraídos da Foto</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-diag-grid">
                  <figure class="imp-diag-cell">
                    <canvas id="photo3d-diag-albedo"></canvas>
                    <figcaption>Recorte (Alpha)</figcaption>
                  </figure>
                  <figure class="imp-diag-cell">
                    <canvas id="photo3d-diag-depth"></canvas>
                    <figcaption>Profundidade</figcaption>
                  </figure>
                  <figure class="imp-diag-cell">
                    <canvas id="photo3d-diag-normal"></canvas>
                    <figcaption>Normal Sobel</figcaption>
                  </figure>
                </div>
              </div>
            </details>
          </section>

          <!-- TAB 4: EXPORT -->
          <section class="nature-panel tab-content-stack" data-imp-panel="export" hidden>
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Exportar Orto-Scan 3D (Malha + Texturas)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <p class="imp-meta-caption">Malha reconstruída a partir das projeções ortogonais com texturas PBR projetadas (Albedo, Normal, Roughness) e todas as fotos capturadas.</p>
                <div class="imp-export-stack">
                  <button id="ortho-export-glb" type="button" class="studio-button studio-button-primary imp-full-btn">
                    <i class="ph-bold ph-cube" aria-hidden="true"></i>
                    <span>Exportar Malha Orto-Scan (.glb)</span>
                  </button>
                  <button id="ortho-export-zip" type="button" class="studio-button imp-full-btn">
                    <i class="ph-bold ph-file-zip" aria-hidden="true"></i>
                    <span>OBJ + MTL + Texturas + Fotos (.zip)</span>
                  </button>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Exportar Impostor Multivista / 2.5D</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <p class="imp-meta-caption">Spritesheets Albedo + Normal Map + Depth Map em PNG, manifesto JSON de UVs/direções e guia para Godot, Unity e Three.js.</p>
                <div class="imp-export-stack">
                  <button id="imp-export-zip" type="button" class="studio-button studio-button-primary imp-full-btn">
                    <i class="ph-bold ph-file-zip" aria-hidden="true"></i>
                    <span>Pacote Completo Impostor (.zip)</span>
                  </button>
                  <div class="imp-grid-2">
                    <button id="imp-export-albedo" type="button" class="studio-button">Albedo (.png)</button>
                    <button id="imp-export-normal" type="button" class="studio-button">Normal (.png)</button>
                    <button id="imp-export-depth" type="button" class="studio-button">Depth (.png)</button>
                    <button id="imp-export-manifest" type="button" class="studio-button">Manifesto (.json)</button>
                  </div>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Exportar Modelo 3D Gerado da Foto</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <p class="imp-meta-caption">Baixe a malha 3D reconstruída pela aba Foto → 3D com texturas e normal map embutidos.</p>
                <div class="imp-export-stack">
                  <button id="photo3d-export-glb" type="button" class="studio-button imp-full-btn">
                    <i class="ph-bold ph-cube" aria-hidden="true"></i>
                    <span>Exportar 3D da Foto (.glb)</span>
                  </button>
                  <button id="photo3d-export-obj" type="button" class="studio-button imp-full-btn">
                    <i class="ph-bold ph-polygon" aria-hidden="true"></i>
                    <span>Exportar OBJ + MTL + Manifesto (.zip)</span>
                  </button>
                  <button id="photo3d-export-html" type="button" class="studio-button imp-full-btn">
                    <i class="ph-bold ph-browser" aria-hidden="true"></i>
                    <span>Exportar Viewer 3D Interativo (.html)</span>
                  </button>
                </div>
              </div>
            </details>
          </section>
        </div>
      </aside>
    </main>
  `;
}

export function startImpostorLab(): void {
  document.title = 'Flora Gen · Impostor 2.5D & Orto-Scan 3D';
  document.body.innerHTML = createStudioMarkup();

  const canvas = requireControl<HTMLCanvasElement>('impostor-canvas');
  const statusEl = requireControl<HTMLElement>('impostor-status');
  const metricsEl = requireControl<HTMLElement>('tree-metrics');
  const summaryEl = requireControl<HTMLElement>('imp-inspector-summary');
  const atlasPreviewCanvas = requireControl<HTMLCanvasElement>('imp-atlas-preview');
  const atlasMetaEl = requireControl<HTMLElement>('imp-atlas-meta');
  const orthoAtlasCanvas = requireControl<HTMLCanvasElement>('ortho-atlas-preview');
  const orthoAtlasMetaEl = requireControl<HTMLElement>('ortho-atlas-meta');
  const orthoContactSheet = requireControl<HTMLElement>('ortho-contact-sheet');
  const orthoShotsMeta = requireControl<HTMLElement>('ortho-shots-meta');
  const orthoShotUploadInput = requireControl<HTMLInputElement>('ortho-shot-upload');
  const quickExportLabel = requireControl<HTMLElement>('imp-quick-export-label');

  // Initialize Three.js Studio Viewport
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const isSoftwareGl = detectSoftwareWebGL(renderer);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const sky = createSkyDome();
  const studioEnv = createStudioPmremEnvironment(renderer);
  scene.environment = studioEnv.texture;
  scene.add(sky.mesh);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 220);
  const controls = new OrbitControls(camera, canvas);
  // Real-time smooth orbit damping on hardware GPU so impostor transitions feel instant & fluid
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = 0.88;
  controls.maxPolarAngle = Math.PI * 0.49;

  const hemiLight = new THREE.HemisphereLight(0xd9ecff, 0x8d9b8e, 1.05);
  const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.05);
  keyLight.position.set(14, 20, 14);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
  }
  const rimLight = new THREE.DirectionalLight(0xc4e0ff, 0.58);
  rimLight.position.set(-14, 10, -14);
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.24);
  const grid = new THREE.GridHelper(32, 32, 0xc2cfde, 0xdde6f0);
  grid.position.y = -0.008;
  scene.add(hemiLight, keyLight, rimLight, ambientLight, grid);

  const contentRoot = new THREE.Group();
  scene.add(contentRoot);

  // Studio State
  const initialTab = parseInitialTab();
  let activeMode: StudioWorkspaceMode = initialTab === 'orthoscan' ? 'orthoscan' : initialTab === 'photo3d' ? 'photo3d' : 'impostor';
  let activePresetId: ImpostorPresetId = 'lod3-octahedral';
  let impostorConfig: ImpostorBakeConfig = {
    ...IMPOSTOR_PRESET_CATALOG[0]!.config,
    // Keep software WebGL fast on initial boot while hardware GPU gets full 256px 2K HD immediately
    frameResolution: isSoftwareGl ? 192 : IMPOSTOR_PRESET_CATALOG[0]!.config.frameResolution,
  };
  let impostorLayout: ImpostorViewLayout = 'compare';
  let activeAtlasChannel: AtlasPreviewChannel = 'albedo';
  let selectedSourceId = 'tree-oak';
  let sunAngleDeg = 42;
  let autoRotate = false;
  let wireframe = false;

  // Orto-Scan 3D State
  let orthoSourceId = 'tree-oak';
  let orthoConfig: OrthoScanConfig = {
    ...DEFAULT_ORTHO_SCAN_CONFIG,
    photoResolution: isSoftwareGl ? 192 : DEFAULT_ORTHO_SCAN_CONFIG.photoResolution,
    atlasResolution: isSoftwareGl ? 256 : DEFAULT_ORTHO_SCAN_CONFIG.atlasResolution,
  };
  let orthoLayout: OrthoViewLayout = 'compare';
  let orthoContactMode: OrthoContactMode = 'color';
  let orthoTexChannel: OrthoTextureChannel = 'albedo';
  let pendingShotReplaceId: string | undefined;

  let photoSource: PhotoRgbaSource = createSampleBotanicalPhoto('amanita-mushroom', 256);
  let secondaryPhotoSource: PhotoRgbaSource | undefined;
  let photoConfig: Photo3dReconstructionConfig = { ...DEFAULT_PHOTO3D_CONFIG };

  let currentSourceAsset: { group: THREE.Group; triangles: number; dispose(): void } | undefined;
  let currentBaked: BakedImpostorResult | undefined;
  let currentImpostorPreview: ImpostorLiveUniformControls | undefined;

  let currentOrthoSource: { group: THREE.Group; triangles: number; dispose(): void } | undefined;
  let currentOrthoPhotoSet: CapturedOrthoPhotoSet | undefined;
  let currentOrthoAsset: ReconstructedOrthoScanAsset | undefined;

  let currentPhotoAsset: ReconstructedPhotoAsset | undefined;

  let renderPending = false;
  let dampingTicks = 0;
  let animHandle = 0;

  function getSunDirection(): THREE.Vector3 {
    const rad = (sunAngleDeg * Math.PI) / 180;
    return new THREE.Vector3(Math.sin(rad) * 0.78, 0.76, Math.cos(rad) * 0.78).normalize();
  }

  function applyStudioBackdrop(dark: boolean): void {
    const preset = getStudioBackdropPreset(dark ? 'studio-dark' : 'studio-light');
    sky.uniforms.skyTopColor.value.set(preset.skyTop);
    sky.uniforms.skyHorizonColor.value.set(preset.skyHorizon);
    sky.uniforms.skyBottomColor.value.set(preset.skyGround);
    scene.background = new THREE.Color(preset.skyHorizon);
    scene.fog = new THREE.FogExp2(preset.fogColor, preset.fogDensity * 0.22);

    keyLight.color.set(preset.keyColor);
    keyLight.intensity = preset.keyIntensity;
    hemiLight.color.set(preset.hemiSkyColor);
    hemiLight.groundColor.set(preset.hemiGroundColor);
    hemiLight.intensity = preset.hemiIntensity;
    rimLight.color.set(preset.rimColor);
    rimLight.intensity = preset.rimIntensity;
    ambientLight.color.set(preset.ambientColor);
    ambientLight.intensity = preset.ambientIntensity;
    renderer.toneMappingExposure = preset.exposure;

    grid.material = new THREE.LineBasicMaterial({ color: preset.gridMinor, transparent: true, opacity: 0.55 });
  }
  applyStudioBackdrop(false);

  function frameObject(object: THREE.Object3D): void {
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(0.6, size.length() * 0.5);
    const dist = radius * 2.55;
    camera.position.set(center.x + dist * 0.52, center.y + dist * 0.32, center.z + dist * 0.88);
    controls.target.copy(center);
    controls.update();
  }

  function snapCompassCamera(dir: CompassCardinal): void {
    const dist = Math.max(1.2, camera.position.distanceTo(controls.target));
    const t = controls.target;
    if (dir === 'front') camera.position.set(t.x, t.y + dist * 0.14, t.z + dist);
    else if (dir === 'back') camera.position.set(t.x, t.y + dist * 0.14, t.z - dist);
    else if (dir === 'right') camera.position.set(t.x + dist, t.y + dist * 0.14, t.z);
    else if (dir === 'left') camera.position.set(t.x - dist, t.y + dist * 0.14, t.z);
    else camera.position.set(t.x + dist * 0.52, t.y + dist * 0.32, t.z + dist * 0.88);
    controls.update();
    requestRender();
  }

  function renderOnce(): void {
    const sunDir = getSunDirection();
    keyLight.position.copy(sunDir).multiplyScalar(24);
    if (currentImpostorPreview && currentBaked) {
      const lightMix = currentBaked.config.litAlbedo ? 0.35 : 0.92;
      currentImpostorPreview.update(camera, sunDir, lightMix);
    }
    renderer.render(scene, camera);
  }

  function requestRender(extraDampingFrames = 0): void {
    if (extraDampingFrames > dampingTicks) dampingTicks = extraDampingFrames;
    if (renderPending) return;
    renderPending = true;
    requestAnimationFrame(() => {
      renderPending = false;
      controls.update();
      renderOnce();
      if (dampingTicks > 0 && controls.enableDamping && !autoRotate) {
        dampingTicks -= 1;
        requestRender(0);
      }
    });
  }

  function updateAutoRotateLoop(): void {
    if (!autoRotate) {
      if (animHandle) cancelAnimationFrame(animHandle);
      animHandle = 0;
      return;
    }
    const step = () => {
      if (!autoRotate) return;
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.015);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      renderOnce();
      animHandle = requestAnimationFrame(step);
    };
    animHandle = requestAnimationFrame(step);
  }

  function applyWireframeToScene(): void {
    contentRoot.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if ('wireframe' in m) {
          (m as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      }
    });
  }

  function drawAtlasPreview(): void {
    if (!currentBaked) return;
    const src =
      activeAtlasChannel === 'normal'
        ? currentBaked.normalCanvas
        : activeAtlasChannel === 'depth'
          ? currentBaked.depthCanvas
          : currentBaked.albedoCanvas;

    const previewW = 320;
    const previewH = Math.max(120, Math.round((src.height / Math.max(1, src.width)) * previewW));
    atlasPreviewCanvas.width = previewW;
    atlasPreviewCanvas.height = previewH;
    const ctx = atlasPreviewCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, previewW, previewH);
      ctx.imageSmoothingEnabled = !currentBaked.config.pixelArtMode;
      ctx.drawImage(src, 0, 0, previewW, previewH);
    }

    const m = currentBaked.manifest;
    atlasMetaEl.textContent = `${m.atlasWidth}×${m.atlasHeight} px · ${m.gridCols}×${m.gridRows} (${m.frameCount} vistas) · ${currentBaked.bakeTimeMs} ms`;
  }

  function drawOrthoContactSheet(): void {
    orthoContactSheet.innerHTML = '';
    if (!currentOrthoPhotoSet) return;

    orthoShotsMeta.textContent = `${currentOrthoPhotoSet.shots.length} vistas · ${currentOrthoPhotoSet.config.photoResolution}px · ${currentOrthoPhotoSet.captureTimeMs} ms`;

    for (const shot of currentOrthoPhotoSet.shots) {
      const card = document.createElement('div');
      card.className = 'ortho-shot-card';

      const thumb = document.createElement('div');
      thumb.className = 'ortho-shot-thumb';
      const displayCanvas = document.createElement('canvas');
      const srcCanvas = orthoContactMode === 'depth' ? shot.depthCanvas : shot.colorCanvas;
      displayCanvas.width = 112;
      displayCanvas.height = 112;
      const ctx = displayCanvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(srcCanvas, 0, 0, 112, 112);
      }
      thumb.append(displayCanvas);

      const foot = document.createElement('div');
      foot.className = 'ortho-shot-foot';

      const label = document.createElement('span');
      label.className = 'ortho-shot-label';
      label.textContent = shot.isCustomUpload ? `${shot.label} *` : shot.label;
      label.title = shot.label;

      const replaceBtn = document.createElement('button');
      replaceBtn.type = 'button';
      replaceBtn.className = 'ortho-shot-replace';
      replaceBtn.title = `Substituir foto de ${shot.label}`;
      replaceBtn.setAttribute('aria-label', `Substituir foto de ${shot.label}`);
      replaceBtn.innerHTML = '<i class="ph-bold ph-upload-simple" aria-hidden="true"></i>';
      replaceBtn.addEventListener('click', () => {
        pendingShotReplaceId = shot.id;
        orthoShotUploadInput.click();
      });

      foot.append(label, replaceBtn);
      card.append(thumb, foot);
      orthoContactSheet.append(card);
    }
  }

  function drawOrthoAtlasPreview(): void {
    if (!currentOrthoAsset) return;
    if (!currentOrthoAsset.albedoCanvas || !currentOrthoAsset.normalCanvas || !currentOrthoAsset.roughnessCanvas) {
      orthoAtlasCanvas.width = 300;
      orthoAtlasCanvas.height = 96;
      const ctx = orthoAtlasCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 300, 96);
        ctx.fillStyle = '#64748b';
        ctx.font = '600 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Voxel Carving usa cores diretas por vértice', 150, 52);
      }
      orthoAtlasMetaEl.textContent = `${currentOrthoAsset.triangles.toLocaleString('pt-BR')} tris · cores projetadas por voxel`;
      return;
    }

    const src =
      orthoTexChannel === 'normal'
        ? currentOrthoAsset.normalCanvas
        : orthoTexChannel === 'roughness'
          ? currentOrthoAsset.roughnessCanvas
          : currentOrthoAsset.albedoCanvas;

    const previewW = 320;
    const previewH = Math.max(120, Math.round((src.height / Math.max(1, src.width)) * previewW));
    orthoAtlasCanvas.width = previewW;
    orthoAtlasCanvas.height = previewH;
    const ctx = orthoAtlasCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, previewW, previewH);
      ctx.drawImage(src, 0, 0, previewW, previewH);
    }

    orthoAtlasMetaEl.textContent = `Atlas Tri-Planar ${src.width}×${src.height} px · ${currentOrthoAsset.triangles.toLocaleString('pt-BR')} tris · ${currentOrthoAsset.rebuildTimeMs} ms`;
  }

  function clearContentRoot(): void {
    while (contentRoot.children.length > 0) {
      contentRoot.remove(contentRoot.children[0]!);
    }
  }

  function ensurePhotoAssetBuilt(): ReconstructedPhotoAsset {
    if (!currentPhotoAsset) {
      currentPhotoAsset = buildPhoto3dAsset(photoSource, photoConfig, secondaryPhotoSource);
    }
    return currentPhotoAsset;
  }

  function buildSubjectById(id: string): { group: THREE.Group; triangles: number; name: string; dispose(): void } {
    if (id === 'photo3d-current') {
      const built = ensurePhotoAssetBuilt();
      return {
        group: built.group,
        triangles: built.triangles,
        name: `${photoSource.name}-${photoConfig.technique}`,
        dispose: () => {},
      };
    }
    const entry = SOURCE_SUBJECTS.find(item => item.id === id) ?? SOURCE_SUBJECTS[0]!;
    const built = entry.build();
    return { ...built, name: entry.id };
  }

  function mountImpostorScene(reframe = true): void {
    clearContentRoot();
    if (currentImpostorPreview) {
      currentImpostorPreview.dispose();
      currentImpostorPreview = undefined;
    }
    if (!currentBaked) return;

    const count: 1 | 25 | 100 =
      impostorLayout === 'field-100' ? 100 : impostorLayout === 'field-25' ? 25 : 1;
    currentImpostorPreview = createInteractiveImpostorPreview(currentBaked, count);

    if (impostorLayout === 'compare' && currentSourceAsset) {
      const span = Math.max(1.8, currentBaked.manifest.boundingSphereRadius * 2.1);
      currentSourceAsset.group.position.set(-span * 0.54, 0, 0);
      currentImpostorPreview.group.position.set(span * 0.54, 0, 0);
      contentRoot.add(currentSourceAsset.group, currentImpostorPreview.group);
    } else {
      currentImpostorPreview.group.position.set(0, 0, 0);
      contentRoot.add(currentImpostorPreview.group);
    }

    applyWireframeToScene();
    const srcTris = currentSourceAsset?.triangles ?? 0;
    const impTris = currentImpostorPreview.triangles;
    const savingsPct = srcTris > 0 ? Math.max(0, (1 - 2 / srcTris) * 100).toFixed(2) : '99.9';
    metricsEl.textContent =
      impostorLayout === 'compare'
        ? `3D: ${srcTris.toLocaleString('pt-BR')} tris vs Impostor: 2 tris (-${savingsPct}%)`
        : `${count}× Impostor · ${impTris} tris · ${currentBaked.manifest.frameCount} vistas`;
    summaryEl.textContent = `${currentBaked.manifest.mode === 'turntable-25d' ? 'Spritesheet 2.5D' : 'Octaédrico Depth-Warp'} · ${currentBaked.manifest.gridCols}×${currentBaked.manifest.gridRows}`;
    quickExportLabel.textContent = 'Baixar Atlas 2.5D (.zip)';

    if (reframe) frameObject(contentRoot);
    requestRender();
  }

  let activeBakeAbort: AbortController | undefined;
  let bakeGenerationId = 0;

  function rebuildImpostorBake(reframe = true): void {
    activeBakeAbort?.abort();
    const controller = new AbortController();
    activeBakeAbort = controller;
    const generation = ++bakeGenerationId;

    if (currentSourceAsset) {
      currentSourceAsset.dispose();
      currentSourceAsset = undefined;
    }
    const built = buildSubjectById(selectedSourceId);
    currentSourceAsset = built;

    const totalViews = impostorConfig.gridCols * impostorConfig.gridRows;
    setNatureStatus(statusEl, `Assando impostor (0/${totalViews} vistas)…`, false, true);

    void bakeMultiviewImpostorAsync(renderer, built.group, impostorConfig, built.name, {
      viewsPerFrame: impostorConfig.supersample === 2 ? 4 : 8,
      signal: controller.signal,
      onProgress: (done, total) => {
        if (generation !== bakeGenerationId) return;
        setNatureStatus(statusEl, `Assando impostor (${done}/${total} vistas)…`, false, true);
      },
    }).then(baked => {
      if (!baked || generation !== bakeGenerationId) {
        baked?.dispose();
        return;
      }
      if (currentBaked) currentBaked.dispose();
      currentBaked = baked;
      drawAtlasPreview();

      if (activeMode === 'impostor') {
        mountImpostorScene(reframe);
      }
      const ssTag = baked.config.supersample === 2 ? ' · 2× SS' : '';
      setNatureStatus(
        statusEl,
        `Impostor ${baked.manifest.gridCols}×${baked.manifest.gridRows} (${baked.manifest.atlasWidth}px${ssTag}) assado em ${baked.bakeTimeMs} ms.`,
      );
    });
  }

  function mountOrthoScanScene(reframe = true): void {
    clearContentRoot();
    if (!currentOrthoAsset || !currentOrthoPhotoSet) return;

    if (orthoLayout === 'compare' && currentOrthoSource) {
      const span = Math.max(1.8, currentOrthoPhotoSet.bounds.orthoRadius * 2.15);
      currentOrthoSource.group.position.set(-span * 0.54, 0, 0);
      currentOrthoAsset.group.position.set(span * 0.54, 0, 0);
      contentRoot.add(currentOrthoSource.group, currentOrthoAsset.group);
    } else {
      currentOrthoAsset.group.position.set(0, 0, 0);
      contentRoot.add(currentOrthoAsset.group);
    }

    applyWireframeToScene();
    const methodMeta = ORTHO_SCAN_METHOD_CATALOG.find(m => m.id === orthoConfig.method)!;
    const origTris = currentOrthoSource?.triangles ?? 0;
    metricsEl.textContent =
      orthoLayout === 'compare'
        ? `Original: ${origTris.toLocaleString('pt-BR')} tris vs Orto-Scan: ${currentOrthoAsset.triangles.toLocaleString('pt-BR')} tris`
        : `Orto-Scan 3D · ${currentOrthoAsset.triangles.toLocaleString('pt-BR')} tris · ${currentOrthoPhotoSet.shots.length} fotos`;
    summaryEl.textContent = `Orto-Scan 3D · ${methodMeta.label} · ${currentOrthoPhotoSet.shots.length} vistas`;
    quickExportLabel.textContent = 'Exportar Orto-Scan (.glb)';

    if (reframe) frameObject(contentRoot);
    requestRender();
  }

  function rebuildOrthoMeshOnly(reframe = false): void {
    if (!currentOrthoPhotoSet) return;
    if (currentOrthoAsset) {
      currentOrthoAsset.dispose();
      currentOrthoAsset = undefined;
    }
    currentOrthoAsset = buildOrthoScanMeshAsset(
      currentOrthoPhotoSet.shots.map(s => s.prepared),
      currentOrthoPhotoSet.bounds,
      orthoConfig,
    );
    drawOrthoAtlasPreview();
    if (activeMode === 'orthoscan') {
      mountOrthoScanScene(reframe);
    }
    setNatureStatus(
      statusEl,
      `Orto-Scan reconstruído (${currentOrthoAsset.triangles.toLocaleString('pt-BR')} tris) em ${currentOrthoAsset.rebuildTimeMs} ms.`,
    );
  }

  function captureAndRebuildOrthoScan(reframe = true): void {
    if (currentOrthoSource) {
      currentOrthoSource.dispose();
      currentOrthoSource = undefined;
    }
    const built = buildSubjectById(orthoSourceId);
    currentOrthoSource = built;
    currentOrthoPhotoSet = captureOrthogonalPhotoSet(renderer, built.group, orthoConfig, built.name);
    drawOrthoContactSheet();
    rebuildOrthoMeshOnly(reframe);
  }

  function rebuildPhoto3d(reframe = true): void {
    if (currentPhotoAsset) {
      currentPhotoAsset.dispose();
      currentPhotoAsset = undefined;
    }
    const built = buildPhoto3dAsset(photoSource, photoConfig, secondaryPhotoSource);
    currentPhotoAsset = built;

    renderDiagnosticCanvas(
      requireControl<HTMLCanvasElement>('photo3d-diag-albedo'),
      built.analysis.rgba,
      built.analysis.width,
      built.analysis.height,
    );
    renderDepthFieldCanvas(
      requireControl<HTMLCanvasElement>('photo3d-diag-depth'),
      built.analysis.depthMap,
      built.analysis.alphaMask,
      built.analysis.width,
      built.analysis.height,
    );
    renderDiagnosticCanvas(
      requireControl<HTMLCanvasElement>('photo3d-diag-normal'),
      built.analysis.normalRgba,
      built.analysis.width,
      built.analysis.height,
    );

    if (activeMode === 'photo3d') {
      clearContentRoot();
      built.group.position.set(0, 0, 0);
      contentRoot.add(built.group);
      applyWireframeToScene();

      const techMeta = PHOTO3D_TECHNIQUE_CATALOG.find(t => t.id === photoConfig.technique)!;
      metricsEl.textContent = `${built.triangles.toLocaleString('pt-BR')} tris · ${built.drawCalls} malha(s) · ${techMeta.label}`;
      summaryEl.textContent = `Foto → 3D · ${techMeta.label} · ${photoSource.name}`;
      quickExportLabel.textContent = 'Exportar 3D da Foto (.glb)';
      if (reframe) frameObject(contentRoot);
      requestRender();
    }
  }

  function syncImpostorControlsUI(): void {
    requireControl<HTMLSelectElement>('imp-mode-select').value = impostorConfig.mode;
    requireControl<HTMLSelectElement>('imp-frame-res').value = String(impostorConfig.frameResolution);
    requireControl<HTMLInputElement>('imp-cols').value = String(impostorConfig.gridCols);
    requireControl<HTMLInputElement>('imp-rows').value = String(impostorConfig.gridRows);
    requireControl<HTMLElement>('imp-cols-val').textContent = String(impostorConfig.gridCols);
    requireControl<HTMLElement>('imp-rows-val').textContent = String(impostorConfig.gridRows);
    requireControl<HTMLInputElement>('imp-rows').disabled = impostorConfig.mode !== 'turntable-25d';
    requireControl<HTMLElement>('imp-elev-wrap').hidden = impostorConfig.mode !== 'turntable-25d';
    requireControl<HTMLInputElement>('imp-elev').value = String(Math.round(impostorConfig.elevationDeg));
    requireControl<HTMLElement>('imp-elev-val').textContent = `${Math.round(impostorConfig.elevationDeg)}°`;
    requireControl<HTMLInputElement>('imp-parallax').value = String(Math.round(impostorConfig.depthParallaxStrength * 100));
    requireControl<HTMLElement>('imp-parallax-val').textContent = `${Math.round(impostorConfig.depthParallaxStrength * 100)}%`;
    requireControl<HTMLInputElement>('imp-blend-frames').checked = impostorConfig.blendFrames;
    requireControl<HTMLInputElement>('imp-pixel-art').checked = impostorConfig.pixelArtMode;
    requireControl<HTMLInputElement>('imp-lit-albedo').checked = impostorConfig.litAlbedo;
    requireControl<HTMLElement>('imp-pixel-controls').hidden = !impostorConfig.pixelArtMode;
    requireControl<HTMLInputElement>('imp-pixel-size').value = String(impostorConfig.pixelGridSize);
    requireControl<HTMLElement>('imp-pixel-size-val').textContent = `${impostorConfig.pixelGridSize} px`;
    requireControl<HTMLInputElement>('imp-outline').value = String(impostorConfig.outlinePixels);
    requireControl<HTMLElement>('imp-outline-val').textContent = `${impostorConfig.outlinePixels} px`;
    requireControl<HTMLSelectElement>('imp-supersample').value = String(impostorConfig.supersample);
    requireControl<HTMLSelectElement>('imp-alpha-mode').value = impostorConfig.alphaMode;
    requireControl<HTMLSelectElement>('imp-depth-write').value = impostorConfig.depthWriteMode;
    requireControl<HTMLSelectElement>('imp-diag-channel').value = impostorConfig.diagnosticChannel;

    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-imp-preset]')) {
      btn.classList.toggle('is-active', btn.dataset.impPreset === activePresetId);
    }
  }

  function syncOrthoControlsUI(): void {
    requireControl<HTMLSelectElement>('ortho-viewset-select').value = orthoConfig.viewSet;
    requireControl<HTMLSelectElement>('ortho-depth-source').value = orthoConfig.depthSource;
    requireControl<HTMLInputElement>('ortho-grid-res').value = String(orthoConfig.volumeResolution);
    requireControl<HTMLElement>('ortho-grid-val').textContent = String(orthoConfig.volumeResolution);
    requireControl<HTMLInputElement>('ortho-smooth').value = String(orthoConfig.smoothIterations);
    requireControl<HTMLElement>('ortho-smooth-val').textContent = String(orthoConfig.smoothIterations);
    requireControl<HTMLSelectElement>('ortho-tex-size').value = String(orthoConfig.atlasResolution);
    requireControl<HTMLSelectElement>('ortho-photo-res').value = String(orthoConfig.photoResolution);

    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-ortho-method]')) {
      btn.classList.toggle('is-active', btn.dataset.orthoMethod === orthoConfig.method);
    }
  }

  function syncPhotoControlsUI(): void {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-photo-tech]')) {
      btn.classList.toggle('is-active', btn.dataset.photoTech === photoConfig.technique);
    }
    requireControl<HTMLElement>('photo3d-res-wrap').hidden = photoConfig.technique !== 'depth-relief';
    requireControl<HTMLElement>('photo3d-cards-wrap').hidden = photoConfig.technique !== 'crossed-cards';
    requireControl<HTMLElement>('photo3d-slices-wrap').hidden = photoConfig.technique !== 'layered-slices';
    requireControl<HTMLElement>('photo3d-lathe-wrap').hidden = photoConfig.technique !== 'axial-lathe';
    requireControl<HTMLElement>('photo3d-voxel-wrap').hidden = photoConfig.technique !== 'voxel-sculpt';
  }

  // Export Actions
  async function exportImpostorZip(): Promise<void> {
    if (!currentBaked) {
      const built = currentSourceAsset ?? buildSubjectById(selectedSourceId);
      currentSourceAsset = built;
      currentBaked = bakeMultiviewImpostor(renderer, built.group, impostorConfig, selectedSourceId);
      drawAtlasPreview();
    }
    if (!currentBaked) return;
    setNatureStatus(statusEl, 'Empacotando spritesheets Albedo + Normal + Depth (.zip)...', false, true);
    const bytes = await buildImpostorZipBundle(currentBaked);
    downloadFile(bytes, 'application/zip', `${currentBaked.manifest.assetName}-impostor-25d.zip`);
    setNatureStatus(statusEl, `Pacote ${currentBaked.manifest.assetName}-impostor-25d.zip baixado!`);
  }

  async function exportOrthoScanGlb(): Promise<void> {
    if (!currentOrthoAsset || !currentOrthoPhotoSet) captureAndRebuildOrthoScan(false);
    if (!currentOrthoAsset || !currentOrthoPhotoSet) return;
    setNatureStatus(statusEl, 'Exportando malha Orto-Scan 3D + texturas PBR (.glb)...', false, true);
    const { serializeGlb } = await import('../../export/asset-glb');
    const bytes = await serializeGlb(currentOrthoAsset.group);
    const name = `${currentOrthoPhotoSet.assetName}-${orthoConfig.method}.glb`;
    downloadFile(bytes, 'model/gltf-binary', name);
    setNatureStatus(statusEl, `Modelo ${name} exportado com sucesso!`);
  }

  async function exportOrthoScanZip(): Promise<void> {
    if (!currentOrthoAsset || !currentOrthoPhotoSet) captureAndRebuildOrthoScan(false);
    if (!currentOrthoAsset || !currentOrthoPhotoSet) return;
    setNatureStatus(statusEl, 'Gerando pacote OBJ + MTL + Texturas + Fotos (.zip)...', false, true);
    const bytes = await buildOrthoScanZipBundle(currentOrthoPhotoSet, currentOrthoAsset);
    const name = `${currentOrthoPhotoSet.assetName}-orthoscan.zip`;
    downloadFile(bytes, 'application/zip', name);
    setNatureStatus(statusEl, `Pacote ${name} baixado!`);
  }

  async function exportPhotoGlb(): Promise<void> {
    const built = ensurePhotoAssetBuilt();
    setNatureStatus(statusEl, 'Exportando malha 3D reconstruída (.glb)...', false, true);
    const { serializeGlb } = await import('../../export/asset-glb');
    const bytes = await serializeGlb(built.group);
    const name = `${photoSource.name}-${photoConfig.technique}.glb`;
    downloadFile(bytes, 'model/gltf-binary', name);
    setNatureStatus(statusEl, `Modelo ${name} exportado com sucesso!`);
  }

  async function exportActivePrimary(): Promise<void> {
    if (activeMode === 'orthoscan') return exportOrthoScanGlb();
    if (activeMode === 'photo3d') return exportPhotoGlb();
    return exportImpostorZip();
  }

  let chromeController: { setActiveStudioBadge: (active: 'flora' | 'composer' | 'impostor' | 'orthoscan') => void } | undefined;

  function switchTab(tabId: StudioTabId): void {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-imp-tab]')) {
      const active = btn.dataset.impTab === tabId;
      btn.setAttribute('aria-selected', String(active));
    }
    for (const panel of document.querySelectorAll<HTMLElement>('[data-imp-panel]')) {
      panel.hidden = panel.dataset.impPanel !== tabId;
    }

    if (tabId === 'impostor') {
      activeMode = 'impostor';
      chromeController?.setActiveStudioBadge('impostor');
      if (!currentBaked) rebuildImpostorBake(true);
      else mountImpostorScene(true);
    } else if (tabId === 'orthoscan') {
      activeMode = 'orthoscan';
      chromeController?.setActiveStudioBadge('orthoscan');
      if (!currentOrthoPhotoSet || !currentOrthoAsset) captureAndRebuildOrthoScan(true);
      else mountOrthoScanScene(true);
    } else if (tabId === 'photo3d') {
      activeMode = 'photo3d';
      chromeController?.setActiveStudioBadge('impostor');
      rebuildPhoto3d(true);
    }
  }

  // Upgrade to VehicleCraft Studio Chrome
  chromeController = enhanceFloraStudioChrome({
    activeStudio: initialTab === 'orthoscan' ? 'orthoscan' : 'impostor',
    onCompassSnap: snapCompassCamera,
    onPrimaryExportClick: () => {
      void exportActivePrimary();
    },
    onQuickStudioSwitch: target => {
      switchTab(target === 'orthoscan' ? 'orthoscan' : 'impostor');
      return true;
    },
  });

  // Bind Tabs
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-imp-tab]')) {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.impTab as StudioTabId);
    });
  }

  // Category Select Navigation
  const categorySelect = requireControl<HTMLSelectElement>('nature-category-select');
  categorySelect.addEventListener('change', () => {
    const next = categorySelect.value;
    window.location.assign(next === 'trees' ? './' : `?props=${encodeURIComponent(next)}`);
  });

  // Mobile Inspector Drawer
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const backdrop = requireControl<HTMLElement>('nature-inspector-backdrop');
  const inspectorOpen = requireControl<HTMLButtonElement>('nature-inspector-open');
  const inspectorClose = requireControl<HTMLButtonElement>('nature-inspector-close');
  const compactLayout = window.matchMedia('(max-width: 900px)');
  const setDrawerOpen = (open: boolean) => {
    inspector.toggleAttribute('data-drawer-open', open);
    backdrop.hidden = !open || !compactLayout.matches;
    inspectorOpen.setAttribute('aria-expanded', String(open));
  };
  inspectorOpen.addEventListener('click', () => setDrawerOpen(true));
  inspectorClose.addEventListener('click', () => setDrawerOpen(false));
  backdrop.addEventListener('click', () => setDrawerOpen(false));

  // Theme Toggle
  const nightBtn = requireControl<HTMLButtonElement>('nature-night');
  nightBtn.addEventListener('click', () => {
    const dark = nightBtn.getAttribute('aria-pressed') !== 'true';
    nightBtn.setAttribute('aria-pressed', String(dark));
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const icon = nightBtn.querySelector('i');
    if (icon) icon.className = dark ? 'ph-bold ph-sun' : 'ph-bold ph-moon';
    applyStudioBackdrop(dark);
    requestRender();
  });

  // Camera Toolbar
  requireControl<HTMLButtonElement>('imp-zoom-in').addEventListener('click', () => {
    const dir = camera.position.clone().sub(controls.target).multiplyScalar(0.84);
    camera.position.copy(controls.target).add(dir);
    requestRender();
  });
  requireControl<HTMLButtonElement>('imp-zoom-out').addEventListener('click', () => {
    const dir = camera.position.clone().sub(controls.target).multiplyScalar(1.18);
    camera.position.copy(controls.target).add(dir);
    requestRender();
  });
  requireControl<HTMLButtonElement>('imp-camera-reset').addEventListener('click', () => {
    frameObject(contentRoot);
    requestRender();
  });
  requireControl<HTMLButtonElement>('imp-auto-rotate').addEventListener('click', event => {
    const btn = event.currentTarget as HTMLButtonElement;
    autoRotate = !autoRotate;
    btn.setAttribute('aria-pressed', String(autoRotate));
    updateAutoRotateLoop();
  });
  requireControl<HTMLButtonElement>('imp-grid').addEventListener('click', event => {
    const btn = event.currentTarget as HTMLButtonElement;
    grid.visible = !grid.visible;
    btn.setAttribute('aria-pressed', String(grid.visible));
    requestRender();
  });
  requireControl<HTMLButtonElement>('imp-wireframe').addEventListener('click', event => {
    const btn = event.currentTarget as HTMLButtonElement;
    wireframe = !wireframe;
    btn.setAttribute('aria-pressed', String(wireframe));
    applyWireframeToScene();
    requestRender();
  });

  // === IMPOSTOR CONTROLS ===
  requireControl<HTMLSelectElement>('imp-source-select').addEventListener('change', event => {
    selectedSourceId = (event.currentTarget as HTMLSelectElement).value;
    rebuildImpostorBake(true);
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-imp-layout]')) {
    btn.addEventListener('click', () => {
      impostorLayout = btn.dataset.impLayout as ImpostorViewLayout;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-imp-layout]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      mountImpostorScene(true);
    });
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-imp-preset]')) {
    btn.addEventListener('click', () => {
      const preset = IMPOSTOR_PRESET_CATALOG.find(item => item.id === btn.dataset.impPreset);
      if (!preset) return;
      activePresetId = preset.id;
      impostorConfig = { ...preset.config };
      syncImpostorControlsUI();
      rebuildImpostorBake(false);
    });
  }

  requireControl<HTMLSelectElement>('imp-mode-select').addEventListener('change', event => {
    const mode = (event.currentTarget as HTMLSelectElement).value as ImpostorProjectionMode;
    impostorConfig = {
      ...impostorConfig,
      mode,
      gridRows: mode === 'turntable-25d' ? Math.min(4, impostorConfig.gridRows) : impostorConfig.gridCols,
    };
    syncImpostorControlsUI();
    rebuildImpostorBake(false);
  });

  requireControl<HTMLSelectElement>('imp-frame-res').addEventListener('change', event => {
    impostorConfig = { ...impostorConfig, frameResolution: Number((event.currentTarget as HTMLSelectElement).value) };
    rebuildImpostorBake(false);
  });

  requireControl<HTMLInputElement>('imp-cols').addEventListener('input', event => {
    const val = Number((event.currentTarget as HTMLInputElement).value);
    impostorConfig = {
      ...impostorConfig,
      gridCols: val,
      gridRows: impostorConfig.mode === 'turntable-25d' ? impostorConfig.gridRows : val,
    };
    syncImpostorControlsUI();
  });

  requireControl<HTMLInputElement>('imp-rows').addEventListener('input', event => {
    impostorConfig = { ...impostorConfig, gridRows: Number((event.currentTarget as HTMLInputElement).value) };
    syncImpostorControlsUI();
  });

  requireControl<HTMLInputElement>('imp-parallax').addEventListener('input', event => {
    const pct = Number((event.currentTarget as HTMLInputElement).value);
    impostorConfig = { ...impostorConfig, depthParallaxStrength: pct / 100 };
    requireControl<HTMLElement>('imp-parallax-val').textContent = `${pct}%`;
    if (currentBaked) {
      currentBaked.config.depthParallaxStrength = pct / 100;
      mountImpostorScene(false);
    }
  });

  requireControl<HTMLInputElement>('imp-blend-frames').addEventListener('change', event => {
    const checked = (event.currentTarget as HTMLInputElement).checked;
    impostorConfig = { ...impostorConfig, blendFrames: checked };
    if (currentBaked) {
      currentBaked.config.blendFrames = checked;
      mountImpostorScene(false);
    }
  });

  requireControl<HTMLInputElement>('imp-elev').addEventListener('input', event => {
    impostorConfig = { ...impostorConfig, elevationDeg: Number((event.currentTarget as HTMLInputElement).value) };
    syncImpostorControlsUI();
  });

  requireControl<HTMLInputElement>('imp-pixel-art').addEventListener('change', event => {
    impostorConfig = { ...impostorConfig, pixelArtMode: (event.currentTarget as HTMLInputElement).checked };
    syncImpostorControlsUI();
    rebuildImpostorBake(false);
  });

  requireControl<HTMLInputElement>('imp-lit-albedo').addEventListener('change', event => {
    impostorConfig = { ...impostorConfig, litAlbedo: (event.currentTarget as HTMLInputElement).checked };
    rebuildImpostorBake(false);
  });

  requireControl<HTMLInputElement>('imp-pixel-size').addEventListener('input', event => {
    impostorConfig = { ...impostorConfig, pixelGridSize: Number((event.currentTarget as HTMLInputElement).value) };
    syncImpostorControlsUI();
  });

  requireControl<HTMLInputElement>('imp-outline').addEventListener('input', event => {
    impostorConfig = { ...impostorConfig, outlinePixels: Number((event.currentTarget as HTMLInputElement).value) };
    syncImpostorControlsUI();
  });

  requireControl<HTMLSelectElement>('imp-supersample').addEventListener('change', event => {
    const val = Number((event.currentTarget as HTMLSelectElement).value) === 2 ? 2 : 1;
    impostorConfig = { ...impostorConfig, supersample: val };
    rebuildImpostorBake(false);
  });

  requireControl<HTMLSelectElement>('imp-alpha-mode').addEventListener('change', event => {
    const alphaMode = (event.currentTarget as HTMLSelectElement).value as ImpostorAlphaMode;
    impostorConfig = { ...impostorConfig, alphaMode };
    if (currentBaked) currentBaked.config.alphaMode = alphaMode;
    currentImpostorPreview?.setRuntimeOptions({ alphaMode });
    requestRender();
  });

  requireControl<HTMLSelectElement>('imp-depth-write').addEventListener('change', event => {
    const depthWriteMode = (event.currentTarget as HTMLSelectElement).value as ImpostorDepthWriteMode;
    impostorConfig = { ...impostorConfig, depthWriteMode };
    if (currentBaked) currentBaked.config.depthWriteMode = depthWriteMode;
    currentImpostorPreview?.setRuntimeOptions({ depthWriteMode });
    requestRender();
  });

  requireControl<HTMLSelectElement>('imp-diag-channel').addEventListener('change', event => {
    const diagnosticChannel = (event.currentTarget as HTMLSelectElement).value as ImpostorDiagnosticChannel;
    impostorConfig = { ...impostorConfig, diagnosticChannel };
    if (currentBaked) currentBaked.config.diagnosticChannel = diagnosticChannel;
    currentImpostorPreview?.setRuntimeOptions({ diagnosticChannel });
    requestRender();
  });

  requireControl<HTMLInputElement>('imp-sun-angle').addEventListener('input', event => {
    sunAngleDeg = Number((event.currentTarget as HTMLInputElement).value);
    requireControl<HTMLElement>('imp-sun-val').textContent = `${sunAngleDeg}°`;
    requestRender();
  });

  requireControl<HTMLButtonElement>('imp-rebake-btn').addEventListener('click', () => rebuildImpostorBake(false));

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-atlas-channel]')) {
    btn.addEventListener('click', () => {
      activeAtlasChannel = btn.dataset.atlasChannel as AtlasPreviewChannel;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-atlas-channel]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      drawAtlasPreview();
    });
  }

  // === ORTO-SCAN 3D CONTROLS ===
  requireControl<HTMLSelectElement>('ortho-source-select').addEventListener('change', event => {
    orthoSourceId = (event.currentTarget as HTMLSelectElement).value;
    captureAndRebuildOrthoScan(true);
  });

  requireControl<HTMLSelectElement>('ortho-viewset-select').addEventListener('change', event => {
    orthoConfig = { ...orthoConfig, viewSet: (event.currentTarget as HTMLSelectElement).value as OrthoViewSetMode };
    captureAndRebuildOrthoScan(false);
  });

  requireControl<HTMLSelectElement>('ortho-depth-source').addEventListener('change', event => {
    orthoConfig = { ...orthoConfig, depthSource: (event.currentTarget as HTMLSelectElement).value as OrthoDepthSource };
    if (currentOrthoPhotoSet) {
      currentOrthoPhotoSet = reprepareOrthoPhotoSet(currentOrthoPhotoSet, orthoConfig);
      drawOrthoContactSheet();
      rebuildOrthoMeshOnly(false);
    } else {
      captureAndRebuildOrthoScan(false);
    }
  });

  requireControl<HTMLButtonElement>('ortho-capture-btn').addEventListener('click', () => {
    captureAndRebuildOrthoScan(true);
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-ortho-layout]')) {
    btn.addEventListener('click', () => {
      orthoLayout = btn.dataset.orthoLayout as OrthoViewLayout;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-ortho-layout]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      mountOrthoScanScene(true);
    });
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-ortho-contact]')) {
    btn.addEventListener('click', () => {
      orthoContactMode = btn.dataset.orthoContact as OrthoContactMode;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-ortho-contact]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      drawOrthoContactSheet();
    });
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-ortho-method]')) {
    btn.addEventListener('click', () => {
      orthoConfig = { ...orthoConfig, method: btn.dataset.orthoMethod as OrthoScanMethod };
      syncOrthoControlsUI();
      rebuildOrthoMeshOnly(false);
    });
  }

  requireControl<HTMLInputElement>('ortho-grid-res').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    orthoConfig = { ...orthoConfig, volumeResolution: v };
    requireControl<HTMLElement>('ortho-grid-val').textContent = String(v);
  });
  requireControl<HTMLInputElement>('ortho-grid-res').addEventListener('change', () => rebuildOrthoMeshOnly(false));

  requireControl<HTMLInputElement>('ortho-smooth').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    orthoConfig = { ...orthoConfig, smoothIterations: v };
    requireControl<HTMLElement>('ortho-smooth-val').textContent = String(v);
  });
  requireControl<HTMLInputElement>('ortho-smooth').addEventListener('change', () => rebuildOrthoMeshOnly(false));

  requireControl<HTMLSelectElement>('ortho-tex-size').addEventListener('change', event => {
    orthoConfig = { ...orthoConfig, atlasResolution: Number((event.currentTarget as HTMLSelectElement).value) };
    rebuildOrthoMeshOnly(false);
  });

  requireControl<HTMLSelectElement>('ortho-photo-res').addEventListener('change', event => {
    orthoConfig = { ...orthoConfig, photoResolution: Number((event.currentTarget as HTMLSelectElement).value) };
    captureAndRebuildOrthoScan(false);
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-ortho-tex]')) {
    btn.addEventListener('click', () => {
      orthoTexChannel = btn.dataset.orthoTex as OrthoTextureChannel;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-ortho-tex]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      drawOrthoAtlasPreview();
    });
  }

  orthoShotUploadInput.addEventListener('change', async () => {
    const file = orthoShotUploadInput.files?.[0];
    if (!file || !pendingShotReplaceId || !currentOrthoPhotoSet) return;
    try {
      const loaded = await loadImageFileToPhotoSource(file, orthoConfig.photoResolution);
      currentOrthoPhotoSet = replaceOrthoPhotoShot(
        currentOrthoPhotoSet,
        pendingShotReplaceId,
        loaded.rgba,
        loaded.width,
        loaded.height,
        orthoConfig,
      );
      drawOrthoContactSheet();
      rebuildOrthoMeshOnly(false);
      setNatureStatus(statusEl, `Foto personalizada aplicada na vista "${pendingShotReplaceId}"!`);
    } catch (err) {
      setNatureStatus(statusEl, err instanceof Error ? err.message : 'Falha ao carregar imagem.', true);
    } finally {
      orthoShotUploadInput.value = '';
      pendingShotReplaceId = undefined;
    }
  });

  // === PHOTO TO 3D CONTROLS ===
  requireControl<HTMLInputElement>('photo3d-file-input').addEventListener('change', async event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      photoSource = await loadImageFileToPhotoSource(file, 384);
      rebuildPhoto3d(true);
      setNatureStatus(statusEl, `Foto "${file.name}" reconstruída em 3D!`);
    } catch (err) {
      setNatureStatus(statusEl, err instanceof Error ? err.message : 'Erro ao ler foto.', true);
    } finally {
      input.value = '';
    }
  });

  requireControl<HTMLInputElement>('photo3d-side-input').addEventListener('change', async event => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      secondaryPhotoSource = await loadImageFileToPhotoSource(file, 384);
      requireControl<HTMLElement>('photo3d-side-label').textContent = 'Vista 2 ✓';
      photoConfig = { ...photoConfig, technique: 'crossed-cards' };
      syncPhotoControlsUI();
      rebuildPhoto3d(true);
      setNatureStatus(statusEl, `Vista lateral "${file.name}" combinada em 90°!`);
    } catch (err) {
      setNatureStatus(statusEl, err instanceof Error ? err.message : 'Erro ao ler vista lateral.', true);
    } finally {
      input.value = '';
    }
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-sample-photo]')) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.samplePhoto as SamplePhotoId;
      photoSource = createSampleBotanicalPhoto(id, 256);
      secondaryPhotoSource = undefined;
      requireControl<HTMLElement>('photo3d-side-label').textContent = '+ Vista Lateral';
      rebuildPhoto3d(true);
      setNatureStatus(statusEl, `Foto de exemplo "${btn.querySelector('strong')?.textContent ?? id}" reconstruída!`);
    });
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-photo-tech]')) {
    btn.addEventListener('click', () => {
      photoConfig = { ...photoConfig, technique: btn.dataset.photoTech as Photo3dTechnique };
      syncPhotoControlsUI();
      rebuildPhoto3d(true);
    });
  }

  function bindPhotoRange(id: string, valId: string, format: (v: number) => string, apply: (v: number) => void): void {
    const input = requireControl<HTMLInputElement>(id);
    const valEl = requireControl<HTMLElement>(valId);
    input.addEventListener('input', () => {
      const n = Number(input.value);
      valEl.textContent = format(n);
      apply(n);
    });
    input.addEventListener('change', () => rebuildPhoto3d(false));
  }

  requireControl<HTMLInputElement>('photo3d-bg-remove').addEventListener('change', event => {
    photoConfig = { ...photoConfig, bgRemovalEnabled: (event.currentTarget as HTMLInputElement).checked };
    rebuildPhoto3d(false);
  });
  requireControl<HTMLInputElement>('photo3d-double-sided').addEventListener('change', event => {
    photoConfig = { ...photoConfig, doubleSidedRelief: (event.currentTarget as HTMLInputElement).checked };
    rebuildPhoto3d(false);
  });
  bindPhotoRange('photo3d-bg-thresh', 'photo3d-bg-val', v => `${v}%`, v => {
    photoConfig = { ...photoConfig, bgThreshold: v / 100 };
  });
  bindPhotoRange('photo3d-depth', 'photo3d-depth-val', v => `${v}%`, v => {
    photoConfig = { ...photoConfig, depthStrength: v / 100 };
  });
  bindPhotoRange('photo3d-shade', 'photo3d-shade-val', v => `${v}%`, v => {
    photoConfig = { ...photoConfig, shadingWeight: v / 100 };
  });
  bindPhotoRange('photo3d-height', 'photo3d-height-val', v => `${v.toFixed(1)} m`, v => {
    photoConfig = { ...photoConfig, targetHeightMeters: v };
  });
  bindPhotoRange('photo3d-res', 'photo3d-res-val', v => String(v), v => {
    photoConfig = { ...photoConfig, meshResolution: v };
  });
  bindPhotoRange('photo3d-cards', 'photo3d-cards-val', v => String(v), v => {
    photoConfig = { ...photoConfig, cardCount: v };
  });
  bindPhotoRange('photo3d-slices', 'photo3d-slices-val', v => String(v), v => {
    photoConfig = { ...photoConfig, sliceCount: v };
  });
  bindPhotoRange('photo3d-lathe', 'photo3d-lathe-val', v => String(v), v => {
    photoConfig = { ...photoConfig, latheSegments: v };
  });
  bindPhotoRange('photo3d-voxel', 'photo3d-voxel-val', v => String(v), v => {
    photoConfig = { ...photoConfig, voxelResolution: v };
  });
  bindPhotoRange('photo3d-smooth', 'photo3d-smooth-val', v => String(v), v => {
    photoConfig = { ...photoConfig, smoothIterations: v };
  });

  requireControl<HTMLButtonElement>('photo3d-bake-impostor-btn').addEventListener('click', () => {
    selectedSourceId = 'photo3d-current';
    requireControl<HTMLSelectElement>('imp-source-select').value = 'photo3d-current';
    switchTab('impostor');
    rebuildImpostorBake(true);
  });

  // === EXPORT BUTTON BINDINGS ===
  requireControl<HTMLButtonElement>('imp-quick-export-zip').addEventListener('click', () => {
    void exportActivePrimary();
  });
  requireControl<HTMLButtonElement>('ortho-export-glb').addEventListener('click', () => {
    void exportOrthoScanGlb();
  });
  requireControl<HTMLButtonElement>('ortho-export-zip').addEventListener('click', () => {
    void exportOrthoScanZip();
  });
  requireControl<HTMLButtonElement>('imp-export-zip').addEventListener('click', () => {
    void exportImpostorZip();
  });
  requireControl<HTMLButtonElement>('imp-export-albedo').addEventListener('click', () => {
    if (!currentBaked) return;
    downloadCanvasPng(currentBaked.albedoCanvas, currentBaked.manifest.channels.albedo);
  });
  requireControl<HTMLButtonElement>('imp-export-normal').addEventListener('click', () => {
    if (!currentBaked) return;
    downloadCanvasPng(currentBaked.normalCanvas, currentBaked.manifest.channels.normal);
  });
  requireControl<HTMLButtonElement>('imp-export-depth').addEventListener('click', () => {
    if (!currentBaked) return;
    downloadCanvasPng(currentBaked.depthCanvas, currentBaked.manifest.channels.depth);
  });
  requireControl<HTMLButtonElement>('imp-export-manifest').addEventListener('click', () => {
    if (!currentBaked) return;
    downloadFile(
      `${JSON.stringify(currentBaked.manifest, null, 2)}\n`,
      'application/json',
      `${currentBaked.manifest.assetName}-impostor.manifest.json`,
    );
  });

  requireControl<HTMLButtonElement>('photo3d-export-glb').addEventListener('click', () => {
    void exportPhotoGlb();
  });
  requireControl<HTMLButtonElement>('photo3d-export-obj').addEventListener('click', () => {
    const built = ensurePhotoAssetBuilt();
    const base = `${photoSource.name}-${photoConfig.technique}`;
    const zip = buildObjMtlBundleZip(built.group, base);
    downloadFile(zip, 'application/zip', `${base}.zip`);
    setNatureStatus(statusEl, `Pacote ${base}.zip exportado!`);
  });
  requireControl<HTMLButtonElement>('photo3d-export-html').addEventListener('click', async () => {
    const built = ensurePhotoAssetBuilt();
    const { serializeAssetPresentation } = await import('../../export/asset-presentation');
    const html = await serializeAssetPresentation(built.group, {
      title: `Foto → 3D · ${photoSource.name}`,
      triangles: built.triangles,
      meshes: built.drawCalls,
    });
    downloadFile(html, 'text/html', `${photoSource.name}-${photoConfig.technique}.html`);
    setNatureStatus(statusEl, 'Viewer HTML interativo exportado!');
  });

  // Resize & Smooth Damping Orbit Events
  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    requestRender();
  }
  controls.addEventListener('change', () => requestRender(controls.enableDamping ? 18 : 0));
  controls.addEventListener('end', () => requestRender(controls.enableDamping ? 28 : 0));
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  // Initial sync & render for requested tab
  syncImpostorControlsUI();
  syncOrthoControlsUI();
  syncPhotoControlsUI();
  switchTab(initialTab);
}
