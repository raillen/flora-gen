import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildObjMtlBundleZip } from '../../export/asset-obj';
import { downloadFile } from '../../export/download';
import { buildGameSpriteZipBundle } from '../../export/game-sprite-export';
import { buildImpostorZipBundle } from '../../export/impostor-export';
import { buildSpriteStackZipBundle } from '../../export/sprite-stack-export';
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
import {
  DEFAULT_GAME_SPRITE_CONFIG,
  GAME_SPRITE_STYLE_CATALOG,
  getGameSpriteStyleSpec,
  type GameSpriteConfig,
  type GameSpriteStyleId,
} from '../../model/assets/game-sprites';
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
  type VoxelPalettePreset,
  type VoxelSculptProfile,
} from '../../model/assets/impostor';
import { createNaturePropRecipe, type NaturePropVariant } from '../../model/assets/nature-prop';
import {
  DEFAULT_SPRITE_STACK_CONFIG,
  SPRITE_STACK_PRESET_CATALOG,
  type SpriteStackConfig,
  type SpriteStackPresetId,
  type SpriteStackSheetLayout,
} from '../../model/assets/spritestack';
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
import { createNaturePropTextureBundle } from '../../rendering/props/prop-pbr';
import { createSkyDome } from '../../rendering/sky';
import {
  bakeGameSpriteSheet,
  renderGameSpriteViewportStage,
  type BakedGameSpriteResult,
} from '../../rendering/sprites/game-sprite-baker';
import {
  bakeSpriteStack,
  type BakedSpriteStackResult,
} from '../../rendering/spritestack/sprite-stack-baker';
import {
  createSpriteStack3dPreview,
  renderSpriteStack2dTurntable,
  type SpriteStack3dPreview,
} from '../../rendering/spritestack/sprite-stack-renderer';
import { getStudioBackdropPreset } from '../../rendering/studio-presets';
import {
  buildTurntableZipBundle,
  capture3dTurntableSpritesheet,
  recordCanvasTurntableWebm,
  renderCapturedTurntablePreview,
  renderImpostorViewportPreview,
  type CapturedTurntableSheet,
} from '../../rendering/turntable/animated-turntable';
import { createTreePbrBundle } from '../../rendering/vegetation/botanical-textures-v4';
import { createPbrTexturePack } from '../../rendering/vegetation/material-overrides';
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

type StudioTabId = 'impostor' | 'spritestack' | 'sprites' | 'photo3d' | 'export';
type StudioWorkspaceMode = 'impostor' | 'spritestack' | 'sprites' | 'photo3d';
type ImpostorViewLayout = 'compare' | 'single' | 'field-25' | 'field-100' | 'viewport-25d';
type SpriteStackViewLayout = 'compare' | 'single' | 'exploded' | 'field-16' | 'viewport-25d';
type GameSpriteViewLayout = 'game-stage' | 'game-grove' | 'sheet' | 'source-3d';
type Photo3dViewLayout = 'model-3d' | 'turntable-3d' | 'viewport-25d';
type AtlasPreviewChannel = 'albedo' | 'normal' | 'depth';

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

function flipRgbaVertical(src: Uint8Array, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcOffset = (height - 1 - y) * rowBytes;
    const dstOffset = y * rowBytes;
    out.set(src.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
  }
  return out;
}

/**
 * Captures an orthographic studio plant snapshot with clean alpha so the user can
 * sculpt any Flora Gen 3D plant as a Pro Voxel Sculpture or Photo→3D mesh in 1 click.
 */
function captureSubjectToPhotoSource(
  renderer: THREE.WebGLRenderer,
  subjectGroup: THREE.Object3D,
  name: string,
  size = 256,
): PhotoRgbaSource {
  subjectGroup.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(subjectGroup);
  const dims = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(0.3, dims.x, dims.y, dims.z);

  const scene = new THREE.Scene();
  const clone = subjectGroup.clone(true);
  clone.position.set(-center.x, -box.min.y, -center.z);
  scene.add(clone);

  const hemi = new THREE.HemisphereLight(0xf6fbff, 0x8ea08d, 1.05);
  const ambient = new THREE.AmbientLight(0xffffff, 0.42);
  const key = new THREE.DirectionalLight(0xfff7e8, 1.45);
  key.position.set(-10, 18, 14);
  const rim = new THREE.DirectionalLight(0xcbe4ff, 0.45);
  rim.position.set(12, 10, -10);
  scene.add(hemi, ambient, key, rim);

  const half = maxDim * 0.58;
  const targetY = dims.y * 0.5;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, maxDim * 12);
  cam.position.set(0, targetY + maxDim * 0.22, maxDim * 3.8);
  cam.lookAt(0, targetY, 0);
  cam.updateProjectionMatrix();

  const rt = new THREE.WebGLRenderTarget(size, size, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });
  rt.texture.colorSpace = THREE.SRGBColorSpace;

  const raw = new Uint8Array(size * size * 4);
  const prevTarget = renderer.getRenderTarget();
  const prevClearColor = renderer.getClearColor(new THREE.Color());
  const prevClearAlpha = renderer.getClearAlpha();
  const prevAutoClear = renderer.autoClear;
  renderer.autoClear = true;

  try {
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, raw);
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    rt.dispose();
  }

  return {
    name,
    width: size,
    height: size,
    rgba: flipRgbaVertical(raw, size, size),
  };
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
  if (raw === 'spritestack' || raw === 'sprites' || raw === 'photo3d' || raw === 'export') return raw;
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

  const spriteStackPresetCards = SPRITE_STACK_PRESET_CATALOG.map(
    preset => `
      <button type="button" class="imp-preset-card" data-stack-preset="${preset.id}">
        <div class="imp-preset-head">
          <strong>${preset.label}</strong>
          <span class="imp-badge">${preset.badge}</span>
        </div>
        <small>${preset.description}</small>
      </button>
    `,
  ).join('');

  const gameSpriteStyleCards = GAME_SPRITE_STYLE_CATALOG.map(
    style => `
      <button type="button" class="game-sprite-style-btn" data-sprite-style="${style.id}">
        <div class="imp-preset-head">
          <strong>${style.shortLabel}</strong>
          <span class="imp-badge">${style.badge}</span>
        </div>
        <small>${style.pitchDeg >= 89 ? '90°' : `${Math.round(style.pitchDeg * 10) / 10}°`} · ${style.tileRatio}</small>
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
      <section class="tree-stage" aria-label="Visualização 3D e Preview 2.5D de Impostor, Sprite Stacking, Sprites de Game e Foto para 3D">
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
        <canvas id="imp-interactive-canvas" class="vc-interactive-preview-canvas" hidden aria-label="Preview interativo 2.5D na viewport"></canvas>

        <div id="imp-turntable-bar" class="vc-turntable-bar" hidden role="toolbar" aria-label="Controles do Turntable Animado e Preview Interativo">
          <button id="imp-tt-play" type="button" class="vc-tt-btn is-primary" aria-pressed="false" title="Tocar ou pausar animação 360°">
            <i class="ph-bold ph-play" aria-hidden="true"></i>
            <span id="imp-tt-play-label">Girar</span>
          </button>
          <button id="imp-tt-dir" type="button" class="vc-tt-btn" title="Inverter sentido ou avançar direção">
            <i class="ph-bold ph-arrows-left-right" aria-hidden="true"></i>
            <span id="imp-tt-dir-label">Horário</span>
          </button>
          <label class="vc-tt-speed" title="Velocidade da animação">
            <span>Vel.</span>
            <input id="imp-tt-speed" type="range" min="0.2" max="2.5" step="0.1" value="1.0">
            <strong id="imp-tt-speed-val">1.0×</strong>
          </label>
          <span id="imp-tt-meta" class="vc-tt-meta">Arraste para girar · Scroll para zoom</span>
          <button id="imp-tt-zip" type="button" class="vc-tt-btn" title="Exportar Spritesheet Turntable 360° (.zip)">
            <i class="ph-bold ph-file-zip" aria-hidden="true"></i>
            <span>360° .zip</span>
          </button>
          <button id="imp-tt-webm" type="button" class="vc-tt-btn" title="Gravar vídeo turntable 360° (.webm)">
            <i class="ph-bold ph-video-camera" aria-hidden="true"></i>
            <span>WebM</span>
          </button>
          <button id="imp-tt-close" type="button" class="vc-tt-close" title="Fechar barra turntable" aria-label="Fechar turntable">
            <i class="ph-bold ph-x" aria-hidden="true"></i>
          </button>
        </div>

        <div class="viewport-dock">
          <div class="viewport-toolbar" role="toolbar" aria-label="Ferramentas de câmera e cena">
            <button id="imp-zoom-in" type="button" class="viewport-tool" title="Aproximar" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
            <button id="imp-zoom-out" type="button" class="viewport-tool" title="Afastar" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
            <button id="imp-camera-reset" type="button" class="viewport-tool" title="Centralizar câmera" aria-label="Centralizar câmera"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
            <span class="toolbar-sep" aria-hidden="true"></span>
            <button id="imp-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Turntable Animado 360°" aria-label="Turntable Animado 360°"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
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

      <aside id="nature-inspector" class="tree-panel" aria-label="Estúdio de Impostor, Sprite Stacking, Sprites de Game e Foto para 3D">
        <div class="nature-inspector-head">
          <div>
            <p class="nature-eyebrow">FLORA GEN · ESTÚDIO 2.5D &amp; SPRITES</p>
            <h1>Impostor, Sprites &amp; Voxel</h1>
            <p id="imp-inspector-summary" class="nature-subtitle">LOD3 Octaédrico 8×8 · Depth Warp 3D</p>
          </div>
          <div class="nature-head-actions">
            ${createNatureInspectorCloseMarkup()}
          </div>
        </div>

        <div class="nature-tabs imp-tabs-5" role="tablist" aria-label="Modos do estúdio">
          <button type="button" role="tab" aria-selected="true" data-imp-tab="impostor">
            <i class="ph-bold ph-stack" aria-hidden="true"></i>
            <span>Impostor</span>
          </button>
          <button type="button" role="tab" aria-selected="false" data-imp-tab="spritestack">
            <i class="ph-bold ph-squares-four" aria-hidden="true"></i>
            <span>Stack 2.5D</span>
          </button>
          <button type="button" role="tab" aria-selected="false" data-imp-tab="sprites">
            <i class="ph-bold ph-game-controller" aria-hidden="true"></i>
            <span>Sprites</span>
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
                <span>Modelo 3D &amp; Visualização</span>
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

                <div class="imp-view-segmented imp-view-segmented-5" role="group" aria-label="Modo de visualização do Impostor">
                  <button type="button" class="is-active" data-imp-layout="compare">Lado a Lado</button>
                  <button type="button" data-imp-layout="single">1× Impostor</button>
                  <button type="button" data-imp-layout="field-25">Bosque 25×</button>
                  <button type="button" data-imp-layout="field-100">Floresta 100×</button>
                  <button type="button" data-imp-layout="viewport-25d">Preview 2.5D</button>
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

          <!-- TAB 2: SPRITE STACKING 2.5D -->
          <section class="nature-panel tab-content-stack" data-imp-panel="spritestack" hidden>
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Modelo 3D &amp; Visualização na Viewport</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <label class="imp-field">
                  <span>Planta do estúdio para fatiar</span>
                  <select id="stack-source-select">
                    ${subjectOptions}
                    <option value="photo3d-current">Modelo atual da aba Foto → 3D</option>
                  </select>
                </label>

                <div class="imp-view-segmented imp-view-segmented-5" role="group" aria-label="Layout Sprite Stacking">
                  <button type="button" class="is-active" data-stack-layout="compare">3D vs Stack</button>
                  <button type="button" data-stack-layout="single">1× Stack</button>
                  <button type="button" data-stack-layout="exploded">Explodido</button>
                  <button type="button" data-stack-layout="field-16">Bosque 16×</button>
                  <button type="button" data-stack-layout="viewport-25d">Preview 2.5D</button>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Controles do Preview 2.5D (Canvas)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="stack-turntable-wrap">
                  <div class="stack-turntable-stage">
                    <canvas id="stack-turntable-canvas" width="320" height="220" aria-label="Mini preview 2.5D giratório de Sprite Stacking"></canvas>
                  </div>
                  <div class="stack-turntable-toolbar">
                    <button id="stack-spin-toggle" type="button" class="studio-button" aria-pressed="false">
                      <i class="ph-bold ph-play" aria-hidden="true"></i>
                      <span>Girar 2.5D</span>
                    </button>
                    <span id="stack-turntable-meta" class="imp-meta-caption">Arraste o canvas para girar 360°</span>
                  </div>
                  <div class="imp-grid-2">
                    <label class="imp-field">
                      <span>Inclinação (Pitch): <strong id="stack-pitch-val">42°</strong></span>
                      <input id="stack-pitch" type="range" min="15" max="75" step="1" value="42">
                    </label>
                    <label class="imp-field">
                      <span>Espaçamento: <strong id="stack-spacing-val">1.4 px</strong></span>
                      <input id="stack-spacing" type="range" min="0.5" max="3.0" step="0.1" value="1.4">
                    </label>
                  </div>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Presets Sprite Stacking</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-preset-list">${spriteStackPresetCards}</div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Parâmetros das Fatias Horizontais</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Fatias (Camadas): <strong id="stack-slices-val">32</strong></span>
                    <input id="stack-slices" type="range" min="16" max="64" step="4" value="32">
                  </label>
                  <label class="imp-field">
                    <span>Resolução / fatia</span>
                    <select id="stack-res">
                      <option value="32">32 × 32 px</option>
                      <option value="48">48 × 48 px</option>
                      <option value="64" selected>64 × 64 px</option>
                      <option value="96">96 × 96 px</option>
                      <option value="128">128 × 128 px</option>
                    </select>
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Layout do Spritesheet</span>
                    <select id="stack-sheet-layout">
                      <option value="horizontal-strip" selected>Tira Horizontal (N×1)</option>
                      <option value="vertical-strip">Tira Vertical (1×N)</option>
                      <option value="compact-grid">Grade Compacta</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Sobreposição: <strong id="stack-overlap-val">1.45×</strong></span>
                    <input id="stack-overlap" type="range" min="1.0" max="2.2" step="0.05" value="1.45">
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Sombra de Altura: <strong id="stack-shade-val">34%</strong></span>
                    <input id="stack-shade" type="range" min="0" max="55" step="2" value="34">
                  </label>
                  <label class="imp-field">
                    <span>Contorno Pixel: <strong id="stack-outline-val">1 px</strong></span>
                    <input id="stack-outline" type="range" min="0" max="2" step="1" value="1">
                  </label>
                </div>

                <div class="imp-toggle-row">
                  <label class="imp-checkbox"><input id="stack-pixel-art" type="checkbox" checked><span>Pixel Art nítido</span></label>
                  <label class="imp-checkbox"><input id="stack-drop-shadow" type="checkbox" checked><span>Sombra no solo</span></label>
                </div>

                <button id="stack-rebake-btn" type="button" class="studio-button studio-button-primary imp-full-btn">
                  <i class="ph-bold ph-squares-four" aria-hidden="true"></i>
                  <span>Fatiar Modelo em Camadas</span>
                </button>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Spritesheet de Fatias (Base → Topo)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="stack-sheet-scroll">
                  <canvas id="stack-sheet-preview"></canvas>
                </div>
                <p id="stack-sheet-meta" class="imp-meta-caption"></p>
              </div>
            </details>
          </section>

          <!-- TAB 3: ESTÚDIO DE EXPORTAÇÃO DE SPRITES PARA GAMES (10 ESTILOS) -->
          <section class="nature-panel tab-content-stack" data-imp-panel="sprites" hidden>
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Modelo 3D &amp; Modo de Preview</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <label class="imp-field">
                  <span>Planta do estúdio para renderizar sprites</span>
                  <select id="sprites-source-select">
                    ${subjectOptions}
                    <option value="photo3d-current">Modelo atual da aba Foto → 3D</option>
                  </select>
                </label>

                <div class="imp-view-segmented" role="group" aria-label="Modo de visualização do Estúdio de Sprites">
                  <button type="button" class="is-active" data-sprites-layout="game-stage">Preview Game</button>
                  <button type="button" data-sprites-layout="game-grove">Bosque 2D</button>
                  <button type="button" data-sprites-layout="sheet">Folha (Sheet)</button>
                  <button type="button" data-sprites-layout="source-3d">3D Original</button>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Estilo de Câmera &amp; Projeção (10 Estilos)</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="game-sprite-style-grid">${gameSpriteStyleCards}</div>
                <p id="sprites-style-desc" class="imp-meta-caption"></p>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Animação, Resolução &amp; Pixel Art</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Direções (Ângulos)</span>
                    <select id="sprites-directions">
                      <option value="1">1 Direção (Frontal)</option>
                      <option value="2">2 Direções (Frente + Lado)</option>
                      <option value="4" selected>4 Direções (S/O/N/L)</option>
                      <option value="8">8 Direções (Rosa dos Ventos)</option>
                      <option value="16">16 Direções (Suave)</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Quadros de Vento (Loop)</span>
                    <select id="sprites-frames">
                      <option value="1">1 Quadro (Estático)</option>
                      <option value="4">4 Quadros (Retrô)</option>
                      <option value="6" selected>6 Quadros (Fluido)</option>
                      <option value="8">8 Quadros (Suave)</option>
                      <option value="12">12 Quadros (Cinema)</option>
                    </select>
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Resolução / quadro</span>
                    <select id="sprites-res">
                      <option value="32">32 × 32 px (16-bit)</option>
                      <option value="48">48 × 48 px (RPG)</option>
                      <option value="64">64 × 64 px (Pixel HD)</option>
                      <option value="96">96 × 96 px</option>
                      <option value="128" selected>128 × 128 px (Padrão)</option>
                      <option value="192">192 × 192 px (HD-2D)</option>
                      <option value="256">256 × 256 px (Ultra)</option>
                    </select>
                  </label>
                  <label class="imp-field">
                    <span>Padding: <strong id="sprites-padding-val">2 px</strong></span>
                    <input id="sprites-padding" type="range" min="0" max="8" step="1" value="2">
                  </label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Força do Vento: <strong id="sprites-wind-val">45%</strong></span>
                    <input id="sprites-wind" type="range" min="0" max="100" step="5" value="45">
                  </label>
                  <label class="imp-field">
                    <span>Sombra no Chão: <strong id="sprites-shadow-val">28%</strong></span>
                    <input id="sprites-shadow" type="range" min="0" max="65" step="5" value="28">
                  </label>
                </div>

                <div class="imp-toggle-row">
                  <label class="imp-checkbox"><input id="sprites-pixel-art" type="checkbox" checked><span>Pixel Art nítido</span></label>
                  <label class="imp-checkbox"><input id="sprites-cast-shadow" type="checkbox" checked><span>Sombra no solo</span></label>
                  <label class="imp-checkbox"><input id="sprites-normal-map" type="checkbox" checked><span>Normal Map 2D</span></label>
                </div>

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Níveis de Cor: <strong id="sprites-colors-val">18</strong></span>
                    <input id="sprites-colors" type="range" min="6" max="32" step="2" value="18">
                  </label>
                  <label class="imp-field">
                    <span>Dither Bayer: <strong id="sprites-dither-val">18%</strong></span>
                    <input id="sprites-dither" type="range" min="0" max="100" step="6" value="18">
                  </label>
                </div>

                <label class="imp-field">
                  <span>Contorno Silhueta: <strong id="sprites-outline-val">1 px</strong></span>
                  <input id="sprites-outline" type="range" min="0" max="2" step="1" value="1">
                </label>

                <button id="sprites-rebake-btn" type="button" class="studio-button studio-button-primary imp-full-btn">
                  <i class="ph-bold ph-game-controller" aria-hidden="true"></i>
                  <span>Gerar Spritesheet de Game</span>
                </button>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Prévia do Spritesheet</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-atlas-preview-box">
                  <canvas id="sprites-sheet-preview"></canvas>
                </div>
                <p id="sprites-sheet-meta" class="imp-meta-caption"></p>
              </div>
            </details>
          </section>

          <!-- TAB 4: PHOTO TO 3D & ESCULTURA VOXEL PRO -->
          <section class="nature-panel tab-content-stack" data-imp-panel="photo3d" hidden>
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Modo de Visualização &amp; Entrada</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <div class="imp-view-segmented imp-view-segmented-3" role="group" aria-label="Visualização Foto para 3D">
                  <button type="button" class="is-active" data-photo-layout="model-3d">Modelo 3D</button>
                  <button type="button" data-photo-layout="turntable-3d">Turntable 360°</button>
                  <button type="button" data-photo-layout="viewport-25d">Preview 2.5D</button>
                </div>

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

                <div class="imp-grid-2">
                  <label class="imp-field">
                    <span>Capturar planta 3D do estúdio</span>
                    <select id="photo3d-capture-studio-select">
                      ${subjectOptions}
                    </select>
                  </label>
                  <button id="photo3d-capture-studio-btn" type="button" class="studio-button" style="align-self:end">
                    <i class="ph-bold ph-camera" aria-hidden="true"></i>
                    <span>Capturar → Foto</span>
                  </button>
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
                <span>Ajustes de Profundidade, Malha &amp; Voxel Pro</span>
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
                    <span>Grade Voxel: <strong id="photo3d-voxel-val">34</strong></span>
                    <input id="photo3d-voxel" type="range" min="14" max="64" step="2" value="34">
                  </label>
                  <label class="imp-field">
                    <span>Suavização: <strong id="photo3d-smooth-val">3</strong></span>
                    <input id="photo3d-smooth" type="range" min="0" max="6" step="1" value="3">
                  </label>
                </div>

                <!-- PRO VOXEL SCULPTURE SETTINGS -->
                <div id="photo3d-voxel-pro-group" class="imp-voxel-pro-group" hidden>
                  <div class="imp-grid-2">
                    <label class="imp-field">
                      <span>Perfil de Volume 3D</span>
                      <select id="photo3d-voxel-profile">
                        <option value="organic-canopy" selected>Copa Orgânica</option>
                        <option value="ellipsoid">Elipsoide Volumétrico</option>
                        <option value="cylindrical">Cilíndrico / Tronco</option>
                        <option value="pyramidal">Piramidal / Conífera</option>
                        <option value="flat-slab">Bloco / Relevo Plano</option>
                      </select>
                    </label>
                    <label class="imp-field">
                      <span>Paleta de Cores Voxel</span>
                      <select id="photo3d-voxel-palette">
                        <option value="original" selected>Original da Foto</option>
                        <option value="botanical-vivid">Botânico Vívido</option>
                        <option value="cozy-pastel">Cozy Pastel</option>
                        <option value="retro-pico">Retrô PICO-8</option>
                      </select>
                    </label>
                  </div>

                  <div class="imp-grid-2">
                    <label class="imp-field">
                      <span>Profundidade Z: <strong id="photo3d-voxel-depth-val">100%</strong></span>
                      <input id="photo3d-voxel-depth" type="range" min="25" max="180" step="5" value="100">
                    </label>
                    <label class="imp-field">
                      <span>Oclusão 3D (AO): <strong id="photo3d-voxel-ao-val">56%</strong></span>
                      <input id="photo3d-voxel-ao" type="range" min="0" max="100" step="4" value="56">
                    </label>
                  </div>

                  <div class="imp-grid-2">
                    <label class="imp-field">
                      <span>Ruído Orgânico 3D: <strong id="photo3d-voxel-noise-val">22%</strong></span>
                      <input id="photo3d-voxel-noise" type="range" min="0" max="100" step="4" value="22">
                    </label>
                    <label class="imp-field">
                      <span>Gap entre Blocos: <strong id="photo3d-voxel-bevel-val">0%</strong></span>
                      <input id="photo3d-voxel-bevel" type="range" min="0" max="18" step="1" value="0">
                    </label>
                  </div>

                  <label class="imp-field">
                    <span>Quantização de Cores: <strong id="photo3d-voxel-colors-val">16 níveis</strong></span>
                    <input id="photo3d-voxel-colors" type="range" min="0" max="24" step="2" value="16">
                  </label>

                  <div class="imp-toggle-row">
                    <label class="imp-checkbox"><input id="photo3d-voxel-sym360" type="checkbox"><span>Simetria Radial 360°</span></label>
                    <label class="imp-checkbox"><input id="photo3d-voxel-hollow" type="checkbox"><span>Casca Oca (Leve)</span></label>
                  </div>
                </div>

                <div class="imp-grid-2">
                  <button id="photo3d-bake-impostor-btn" type="button" class="studio-button">
                    <i class="ph-bold ph-stack" aria-hidden="true"></i>
                    <span>Assar Impostor</span>
                  </button>
                  <button id="photo3d-send-sprites-btn" type="button" class="studio-button">
                    <i class="ph-bold ph-game-controller" aria-hidden="true"></i>
                    <span>Exportar Sprites</span>
                  </button>
                </div>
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

          <!-- TAB 5: EXPORT -->
          <section class="nature-panel tab-content-stack" data-imp-panel="export" hidden>
            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Exportar Sprites para Games</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <p class="imp-meta-caption">Spritesheet multi-direção com animação de vento em loop, Normal Map 2D opcional, manifesto JSON, preview HTML5 e guia Godot/Unity/RPG Maker.</p>
                <div class="imp-export-stack">
                  <button id="sprites-export-zip" type="button" class="studio-button studio-button-primary imp-full-btn">
                    <i class="ph-bold ph-file-zip" aria-hidden="true"></i>
                    <span>Pacote Completo Game Sprites (.zip)</span>
                  </button>
                  <div class="imp-grid-2">
                    <button id="sprites-export-png" type="button" class="studio-button">Spritesheet (.png)</button>
                    <button id="sprites-export-normal" type="button" class="studio-button">Normal Map (.png)</button>
                  </div>
                  <button id="sprites-export-manifest" type="button" class="studio-button imp-full-btn">Manifesto JSON (.json)</button>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Exportar Turntable Animado 360°</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <p class="imp-meta-caption">Capture uma volta completa 360° do modelo atual como spritesheet PNG + viewer HTML interativo (.zip) ou grave vídeo WebM direto da viewport.</p>
                <div class="imp-export-stack">
                  <button id="turntable-export-zip" type="button" class="studio-button studio-button-primary imp-full-btn">
                    <i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i>
                    <span>Spritesheet Turntable 360° (.zip)</span>
                  </button>
                  <button id="turntable-export-webm" type="button" class="studio-button imp-full-btn">
                    <i class="ph-bold ph-video-camera" aria-hidden="true"></i>
                    <span>Gravar Vídeo Turntable 360° (.webm)</span>
                  </button>
                </div>
              </div>
            </details>

            <details class="nature-card" open>
              <summary class="nature-card-head">
                <span>Exportar Sprite Stacking 2.5D</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <p class="imp-meta-caption">Spritesheet horizontal/grade de fatias em PNG, manifesto JSON, preview HTML5 Canvas autônomo e guia para GameMaker, Godot, Unity e Canvas.</p>
                <div class="imp-export-stack">
                  <button id="stack-export-zip" type="button" class="studio-button studio-button-primary imp-full-btn">
                    <i class="ph-bold ph-file-zip" aria-hidden="true"></i>
                    <span>Pacote Completo Sprite Stacking (.zip)</span>
                  </button>
                  <div class="imp-grid-2">
                    <button id="stack-export-png" type="button" class="studio-button">Spritesheet (.png)</button>
                    <button id="stack-export-manifest" type="button" class="studio-button">Manifesto (.json)</button>
                  </div>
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
                <span>Exportar Modelo 3D Gerado da Foto / Voxel</span>
                <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
              </summary>
              <div class="nature-card-body">
                <p class="imp-meta-caption">Baixe a malha 3D ou Escultura Voxel reconstruída pela aba Foto → 3D com texturas e cores de vértice embutidas.</p>
                <div class="imp-export-stack">
                  <button id="photo3d-export-glb" type="button" class="studio-button imp-full-btn">
                    <i class="ph-bold ph-cube" aria-hidden="true"></i>
                    <span>Exportar 3D / Voxel (.glb)</span>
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
  document.title = 'Flora Gen · Impostor 2.5D, Sprites & Voxel';
  document.body.innerHTML = createStudioMarkup();

  const canvas = requireControl<HTMLCanvasElement>('impostor-canvas');
  const interactiveCanvas = requireControl<HTMLCanvasElement>('imp-interactive-canvas');
  const turntableBar = requireControl<HTMLElement>('imp-turntable-bar');
  const ttPlayBtn = requireControl<HTMLButtonElement>('imp-tt-play');
  const ttPlayLabel = requireControl<HTMLElement>('imp-tt-play-label');
  const ttDirBtn = requireControl<HTMLButtonElement>('imp-tt-dir');
  const ttDirLabel = requireControl<HTMLElement>('imp-tt-dir-label');
  const ttSpeedInput = requireControl<HTMLInputElement>('imp-tt-speed');
  const ttSpeedVal = requireControl<HTMLElement>('imp-tt-speed-val');
  const ttMetaEl = requireControl<HTMLElement>('imp-tt-meta');
  const ttZipBtn = requireControl<HTMLButtonElement>('imp-tt-zip');
  const ttWebmBtn = requireControl<HTMLButtonElement>('imp-tt-webm');
  const ttCloseBtn = requireControl<HTMLButtonElement>('imp-tt-close');

  const statusEl = requireControl<HTMLElement>('impostor-status');
  const metricsEl = requireControl<HTMLElement>('tree-metrics');
  const summaryEl = requireControl<HTMLElement>('imp-inspector-summary');
  const atlasPreviewCanvas = requireControl<HTMLCanvasElement>('imp-atlas-preview');
  const atlasMetaEl = requireControl<HTMLElement>('imp-atlas-meta');
  const stackTurntableCanvas = requireControl<HTMLCanvasElement>('stack-turntable-canvas');
  const stackSheetPreviewCanvas = requireControl<HTMLCanvasElement>('stack-sheet-preview');
  const stackSheetMetaEl = requireControl<HTMLElement>('stack-sheet-meta');
  const stackTurntableMetaEl = requireControl<HTMLElement>('stack-turntable-meta');
  const spritesSheetPreviewCanvas = requireControl<HTMLCanvasElement>('sprites-sheet-preview');
  const spritesSheetMetaEl = requireControl<HTMLElement>('sprites-sheet-meta');
  const spritesStyleDescEl = requireControl<HTMLElement>('sprites-style-desc');
  const quickExportLabel = requireControl<HTMLElement>('imp-quick-export-label');

  // Initialize Three.js Studio Viewport
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  const isSoftwareGl = detectSoftwareWebGL(renderer);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const sky = createSkyDome();
  const studioEnv = createStudioPmremEnvironment(renderer);
  scene.environment = studioEnv.texture;
  scene.add(sky.mesh);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 220);
  const controls = new OrbitControls(camera, canvas);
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
  let activeMode: StudioWorkspaceMode =
    initialTab === 'spritestack'
      ? 'spritestack'
      : initialTab === 'sprites'
        ? 'sprites'
        : initialTab === 'photo3d'
          ? 'photo3d'
          : 'impostor';

  // Impostor State
  let activePresetId: ImpostorPresetId = 'lod3-octahedral';
  let impostorConfig: ImpostorBakeConfig = {
    ...IMPOSTOR_PRESET_CATALOG[0]!.config,
    frameResolution: isSoftwareGl ? 192 : IMPOSTOR_PRESET_CATALOG[0]!.config.frameResolution,
  };
  let impostorLayout: ImpostorViewLayout = 'compare';
  let activeAtlasChannel: AtlasPreviewChannel = 'albedo';
  let selectedSourceId = 'tree-oak';
  let sunAngleDeg = 42;
  let wireframe = false;
  let darkBackdrop = false;

  // Sprite Stacking State
  let stackSourceId = 'tree-oak';
  let stackPresetId: SpriteStackPresetId = 'classic-25d-32';
  let stackConfig: SpriteStackConfig = { ...DEFAULT_SPRITE_STACK_CONFIG };
  let stackLayout: SpriteStackViewLayout = 'compare';
  let stackTurntableYaw = 0.65;
  let stackTurntableSpin = false;

  // Game Sprites State
  let spritesSourceId = 'tree-oak';
  let spritesConfig: GameSpriteConfig = {
    ...DEFAULT_GAME_SPRITE_CONFIG,
    frameResolution: isSoftwareGl ? 96 : DEFAULT_GAME_SPRITE_CONFIG.frameResolution,
  };
  let spritesLayout: GameSpriteViewLayout = 'game-stage';
  let spritesDirectionIndex = 0;
  let spritesFrameIndex = 0;
  let spritesLastFrameTime = 0;

  // Photo -> 3D / Voxel Pro State
  let photoSource: PhotoRgbaSource = createSampleBotanicalPhoto('amanita-mushroom', 256);
  let secondaryPhotoSource: PhotoRgbaSource | undefined;
  let photoConfig: Photo3dReconstructionConfig = { ...DEFAULT_PHOTO3D_CONFIG };
  let photoLayout: Photo3dViewLayout = 'model-3d';
  let photoCapturedTurntable: CapturedTurntableSheet | undefined;

  // Shared Animated Turntable + Interactive 2.5D Viewport State
  let turntableDockOpen = false;
  let turntablePlaying = false;
  let turntableDirection: 1 | -1 = 1;
  let turntableSpeed = 1.0;
  let interactiveYawRad = 0.65;
  let interactivePitchDeg = 28;
  let interactiveZoom = 1.0;
  let recordingWebm = false;

  // Live Baked Assets
  let currentSourceAsset: { group: THREE.Group; triangles: number; dispose(): void } | undefined;
  let currentBaked: BakedImpostorResult | undefined;
  let currentImpostorPreview: ImpostorLiveUniformControls | undefined;

  let currentStackSource: { group: THREE.Group; triangles: number; dispose(): void } | undefined;
  let currentStackBaked: BakedSpriteStackResult | undefined;
  let currentStackPreview: SpriteStack3dPreview | undefined;

  let currentSpritesSource: { group: THREE.Group; triangles: number; dispose(): void } | undefined;
  let currentSpritesBaked: BakedGameSpriteResult | undefined;

  let currentPhotoAsset: ReconstructedPhotoAsset | undefined;

  let renderPending = false;
  let dampingTicks = 0;
  let unifiedLoopHandle = 0;
  let lastLoopTs = 0;

  function isInteractiveViewportActive(): boolean {
    if (activeMode === 'impostor' && impostorLayout === 'viewport-25d') return true;
    if (activeMode === 'spritestack' && stackLayout === 'viewport-25d') return true;
    if (activeMode === 'sprites' && spritesLayout !== 'source-3d') return true;
    if (activeMode === 'photo3d' && photoLayout === 'viewport-25d') return true;
    return false;
  }

  function getSunDirection(): THREE.Vector3 {
    const rad = (sunAngleDeg * Math.PI) / 180;
    return new THREE.Vector3(Math.sin(rad) * 0.78, 0.76, Math.cos(rad) * 0.78).normalize();
  }

  function applyStudioBackdrop(dark: boolean): void {
    darkBackdrop = dark;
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
    if (isInteractiveViewportActive()) {
      if (dir === 'front') interactiveYawRad = 0;
      else if (dir === 'right') interactiveYawRad = Math.PI * 0.5;
      else if (dir === 'back') interactiveYawRad = Math.PI;
      else if (dir === 'left') interactiveYawRad = Math.PI * 1.5;
      else interactiveYawRad = 0.65;
      stackTurntableYaw = interactiveYawRad;
      if (activeMode === 'sprites' && currentSpritesBaked) {
        const totalDirs = currentSpritesBaked.config.directions;
        spritesDirectionIndex = Math.round(((((interactiveYawRad / (Math.PI * 2)) % 1) + 1) % 1) * totalDirs) % totalDirs;
      }
      renderInteractiveViewportCanvas();
      return;
    }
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
      if (dampingTicks > 0 && controls.enableDamping && !turntablePlaying) {
        dampingTicks -= 1;
        requestRender(0);
      }
    });
  }

  function sizeInteractiveCanvas(): void {
    const rect = interactiveCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (interactiveCanvas.width !== w || interactiveCanvas.height !== h) {
      interactiveCanvas.width = w;
      interactiveCanvas.height = h;
    }
  }

  function syncTurntableBarUI(): void {
    const interactive = isInteractiveViewportActive();
    interactiveCanvas.hidden = !interactive;
    const showBar = interactive || turntableDockOpen;
    turntableBar.hidden = !showBar;
    ttCloseBtn.hidden = interactive;

    const autoBtn = document.getElementById('imp-auto-rotate');
    autoBtn?.setAttribute('aria-pressed', String(turntablePlaying));
    const stageToggle = document.getElementById('imp-turntable-toggle');
    stageToggle?.setAttribute('aria-pressed', String(turntableDockOpen || turntablePlaying));

    const playIcon = ttPlayBtn.querySelector('i');
    if (playIcon) playIcon.className = turntablePlaying ? 'ph-bold ph-pause' : 'ph-bold ph-play';
    ttPlayBtn.setAttribute('aria-pressed', String(turntablePlaying));

    if (activeMode === 'sprites' && spritesLayout !== 'source-3d') {
      ttPlayLabel.textContent = turntablePlaying ? 'Pausar' : 'Animar';
      ttDirLabel.textContent = 'Próx. Dir.';
    } else {
      ttPlayLabel.textContent = turntablePlaying ? 'Pausar' : 'Girar';
      ttDirLabel.textContent = turntableDirection > 0 ? 'Horário' : 'Anti-hor.';
    }

    ttSpeedInput.value = turntableSpeed.toFixed(1);
    ttSpeedVal.textContent = `${turntableSpeed.toFixed(1)}×`;
  }

  function renderInteractiveViewportCanvas(): void {
    if (!isInteractiveViewportActive()) return;
    sizeInteractiveCanvas();

    if (activeMode === 'impostor' && currentBaked) {
      renderImpostorViewportPreview(interactiveCanvas, currentBaked, {
        yawRad: interactiveYawRad,
        pitchDeg: interactivePitchDeg,
        zoom: interactiveZoom,
        darkBackdrop,
      });
      const deg = Math.round((((interactiveYawRad * 180) / Math.PI) % 360 + 360) % 360);
      ttMetaEl.textContent = `Impostor 2.5D · ${deg}° · Pitch ${Math.round(interactivePitchDeg)}° · Arraste`;
    } else if (activeMode === 'spritestack' && currentStackBaked) {
      renderSpriteStack2dTurntable(interactiveCanvas, currentStackBaked, stackTurntableYaw, {
        pitchDeg: stackConfig.pitchDeg,
        layerSpacingPx: stackConfig.layerSpacingPx,
        zoom: interactiveZoom,
        darkBackdrop,
      });
      const deg = Math.round((((stackTurntableYaw * 180) / Math.PI) % 360 + 360) % 360);
      ttMetaEl.textContent = `Stack 2.5D · ${deg}° · Pitch ${Math.round(stackConfig.pitchDeg)}° · ${currentStackBaked.manifest.sliceCount} fatias`;
    } else if (activeMode === 'sprites' && currentSpritesBaked) {
      renderGameSpriteViewportStage(interactiveCanvas, currentSpritesBaked, {
        directionIndex: spritesDirectionIndex,
        frameIndex: spritesFrameIndex,
        zoom: interactiveZoom,
        groveMode: spritesLayout === 'game-grove',
        showSheetMode: spritesLayout === 'sheet',
        darkBackdrop,
      });
      const dirs = currentSpritesBaked.config.directions;
      const frames = currentSpritesBaked.config.animFrames;
      const dirIdx = ((spritesDirectionIndex % dirs) + dirs) % dirs;
      const frmIdx = ((spritesFrameIndex % frames) + frames) % frames;
      const rect = currentSpritesBaked.manifest.frames.find(
        f => f.directionIndex === dirIdx && f.frameIndex === frmIdx,
      );
      const dirLabel = rect?.directionLabel ?? `${dirIdx + 1}`;
      ttMetaEl.textContent = `${currentSpritesBaked.manifest.styleLabel} · Dir ${dirLabel} · Quadro ${frmIdx + 1}/${frames}`;
    } else if (activeMode === 'photo3d') {
      if (!photoCapturedTurntable && currentPhotoAsset) {
        photoCapturedTurntable = capture3dTurntableSpritesheet(renderer, currentPhotoAsset.group, {
          frameCount: 24,
          frameResolution: isSoftwareGl ? 192 : 256,
          elevationDeg: 20,
          windSwayStrength: 0,
          assetName: `${photoSource.name}-${photoConfig.technique}`,
        });
      }
      if (photoCapturedTurntable) {
        renderCapturedTurntablePreview(interactiveCanvas, photoCapturedTurntable.frameCanvases, interactiveYawRad, {
          zoom: interactiveZoom,
          darkBackdrop,
          pixelCrisp: photoConfig.technique === 'voxel-sculpt',
        });
        const deg = Math.round((((interactiveYawRad * 180) / Math.PI) % 360 + 360) % 360);
        ttMetaEl.textContent = `Preview 2.5D · ${deg}° · 24 vistas · Arraste para girar`;
      }
    }
  }

  function needsAnimationLoop(): boolean {
    if (turntablePlaying) return true;
    if (stackTurntableSpin && activeMode === 'spritestack') return true;
    return false;
  }

  function ensureAnimationLoop(): void {
    if (!needsAnimationLoop()) {
      if (unifiedLoopHandle) cancelAnimationFrame(unifiedLoopHandle);
      unifiedLoopHandle = 0;
      lastLoopTs = 0;
      return;
    }
    if (unifiedLoopHandle) return;
    lastLoopTs = performance.now();

    const tick = (now: number) => {
      if (!needsAnimationLoop()) {
        unifiedLoopHandle = 0;
        return;
      }
      const elapsedMs = now - lastLoopTs;
      if (elapsedMs < 32) {
        unifiedLoopHandle = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(0.1, Math.max(0.001, elapsedMs / 1000));
      lastLoopTs = now;

      if (activeMode === 'sprites' && spritesLayout !== 'source-3d' && turntablePlaying) {
        const frameIntervalMs = Math.max(60, 165 / turntableSpeed);
        if (now - spritesLastFrameTime >= frameIntervalMs) {
          spritesLastFrameTime = now;
          const maxFrames = currentSpritesBaked?.config.animFrames ?? 1;
          if (maxFrames > 1) {
            spritesFrameIndex = (spritesFrameIndex + 1) % maxFrames;
          } else {
            const maxDirs = currentSpritesBaked?.config.directions ?? 1;
            spritesDirectionIndex = (spritesDirectionIndex + 1) % maxDirs;
          }
          renderInteractiveViewportCanvas();
        }
      } else if (isInteractiveViewportActive() && (turntablePlaying || stackTurntableSpin)) {
        const delta = dt * 0.95 * turntableSpeed * turntableDirection;
        interactiveYawRad += delta;
        stackTurntableYaw += delta;
        renderInteractiveViewportCanvas();
      } else {
        if (turntablePlaying) {
          const delta = dt * 0.85 * turntableSpeed * turntableDirection;
          const offset = camera.position.clone().sub(controls.target);
          offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), delta);
          camera.position.copy(controls.target).add(offset);
          controls.update();
          renderOnce();
        }
        if (stackTurntableSpin && activeMode === 'spritestack') {
          stackTurntableYaw += dt * 1.1;
          drawSpriteStackTurntable();
        }
      }

      unifiedLoopHandle = requestAnimationFrame(tick);
    };
    unifiedLoopHandle = requestAnimationFrame(tick);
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

  function getActiveTurntableSubject(): { object: THREE.Object3D; name: string } | null {
    if (activeMode === 'impostor' && currentSourceAsset) {
      return { object: currentSourceAsset.group, name: selectedSourceId };
    }
    if (activeMode === 'spritestack' && currentStackSource) {
      return { object: currentStackSource.group, name: stackSourceId };
    }
    if (activeMode === 'sprites' && currentSpritesSource) {
      return { object: currentSpritesSource.group, name: spritesSourceId };
    }
    if (activeMode === 'photo3d' && currentPhotoAsset) {
      return { object: currentPhotoAsset.group, name: `${photoSource.name}-${photoConfig.technique}` };
    }
    return contentRoot.children[0] ? { object: contentRoot.children[0]!, name: 'flora-asset' } : null;
  }

  // === IMPOSTOR SCENE ===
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
      impostorLayout === 'viewport-25d'
        ? `Preview 2.5D Interativo · ${currentBaked.manifest.frameCount} vistas · ${currentBaked.manifest.atlasWidth}px`
        : impostorLayout === 'compare'
          ? `3D: ${srcTris.toLocaleString('pt-BR')} tris vs Impostor: 2 tris (-${savingsPct}%)`
          : `${count}× Impostor · ${impTris} tris · ${currentBaked.manifest.frameCount} vistas`;
    summaryEl.textContent = `${currentBaked.manifest.mode === 'turntable-25d' ? 'Spritesheet 2.5D' : 'Octaédrico Depth-Warp'} · ${currentBaked.manifest.gridCols}×${currentBaked.manifest.gridRows}`;
    quickExportLabel.textContent = 'Baixar Atlas 2.5D (.zip)';

    syncTurntableBarUI();
    if (impostorLayout === 'viewport-25d') {
      renderInteractiveViewportCanvas();
    } else {
      if (reframe) frameObject(contentRoot);
      requestRender();
    }
    ensureAnimationLoop();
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

  // === SPRITE STACKING 2.5D ===
  function drawSpriteStackTurntable(): void {
    if (!currentStackBaked) return;
    renderSpriteStack2dTurntable(stackTurntableCanvas, currentStackBaked, stackTurntableYaw, {
      pitchDeg: stackConfig.pitchDeg,
      layerSpacingPx: stackConfig.layerSpacingPx,
      darkBackdrop,
    });
    const deg = Math.round((((stackTurntableYaw * 180) / Math.PI) % 360 + 360) % 360);
    stackTurntableMetaEl.textContent = `${deg}° · Pitch ${Math.round(stackConfig.pitchDeg)}° · ${currentStackBaked.manifest.sliceCount} camadas`;
    if (activeMode === 'spritestack' && stackLayout === 'viewport-25d') {
      renderInteractiveViewportCanvas();
    }
  }

  function drawSpriteStackSheetPreview(): void {
    if (!currentStackBaked) return;
    const src = currentStackBaked.sheetCanvas;
    const m = currentStackBaked.manifest;
    const previewH = m.sheetLayout === 'horizontal-strip' ? 68 : Math.min(148, src.height);
    const scale = previewH / Math.max(1, src.height);
    const previewW = Math.max(120, Math.round(src.width * scale));
    stackSheetPreviewCanvas.width = previewW;
    stackSheetPreviewCanvas.height = previewH;
    const ctx = stackSheetPreviewCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, previewW, previewH);
      ctx.imageSmoothingEnabled = !m.pixelArtMode;
      ctx.drawImage(src, 0, 0, previewW, previewH);
    }
    stackSheetMetaEl.textContent = `${m.sheetWidth}×${m.sheetHeight} px · ${m.sliceCount} fatias (${m.sliceResolution}px) · ${currentStackBaked.bakeTimeMs} ms`;
  }

  function mountSpriteStackScene(reframe = true): void {
    clearContentRoot();
    if (currentStackPreview) {
      currentStackPreview.dispose();
      currentStackPreview = undefined;
    }
    if (!currentStackBaked) return;

    const count: 1 | 16 = stackLayout === 'field-16' ? 16 : 1;
    const exploded = stackLayout === 'exploded';
    currentStackPreview = createSpriteStack3dPreview(currentStackBaked, count, exploded);

    if (stackLayout === 'compare' && currentStackSource) {
      const span = Math.max(1.8, currentStackBaked.manifest.footprintDiameterMeters * 1.15);
      currentStackSource.group.position.set(-span * 0.54, 0, 0);
      currentStackPreview.group.position.set(span * 0.54, 0, 0);
      contentRoot.add(currentStackSource.group, currentStackPreview.group);
    } else {
      currentStackPreview.group.position.set(0, 0, 0);
      contentRoot.add(currentStackPreview.group);
    }

    applyWireframeToScene();
    const m = currentStackBaked.manifest;
    const srcTris = currentStackSource?.triangles ?? 0;
    const stackTris = currentStackPreview.triangles;
    metricsEl.textContent =
      stackLayout === 'viewport-25d'
        ? `Preview 2.5D Interativo · ${m.sliceCount} fatias × ${m.sliceResolution}px`
        : stackLayout === 'compare'
          ? `3D: ${srcTris.toLocaleString('pt-BR')} tris vs Sprite Stack: ${stackTris} tris (${m.sliceCount} fatias)`
          : `${count}× Sprite Stack · ${stackTris} tris · ${m.sliceCount}×${m.sliceResolution}px`;
    summaryEl.textContent = `Sprite Stacking 2.5D · ${m.sliceCount} fatias · ${m.sliceResolution}px`;
    quickExportLabel.textContent = 'Baixar Sprite Stack (.zip)';

    syncTurntableBarUI();
    drawSpriteStackTurntable();
    if (stackLayout !== 'viewport-25d') {
      if (reframe) frameObject(contentRoot);
      requestRender();
    }
    ensureAnimationLoop();
  }

  function rebuildSpriteStack(reframe = true): void {
    if (currentStackSource) {
      currentStackSource.dispose();
      currentStackSource = undefined;
    }
    const built = buildSubjectById(stackSourceId);
    currentStackSource = built;

    if (currentStackBaked) {
      currentStackBaked.dispose();
      currentStackBaked = undefined;
    }
    currentStackBaked = bakeSpriteStack(renderer, built.group, stackConfig, built.name);
    drawSpriteStackSheetPreview();
    drawSpriteStackTurntable();

    if (activeMode === 'spritestack') {
      mountSpriteStackScene(reframe);
    }
    setNatureStatus(
      statusEl,
      `Sprite Stack (${currentStackBaked.manifest.sliceCount} fatias × ${currentStackBaked.manifest.sliceResolution}px) gerado em ${currentStackBaked.bakeTimeMs} ms.`,
    );
  }

  // === ESTÚDIO DE EXPORTAÇÃO DE SPRITES PARA GAMES ===
  function drawGameSpritesSheetPreview(): void {
    if (!currentSpritesBaked) return;
    const src = currentSpritesBaked.albedoCanvas;
    const m = currentSpritesBaked.manifest;
    const previewW = 320;
    const previewH = Math.max(90, Math.min(240, Math.round((src.height / Math.max(1, src.width)) * previewW)));
    spritesSheetPreviewCanvas.width = previewW;
    spritesSheetPreviewCanvas.height = previewH;
    const ctx = spritesSheetPreviewCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, previewW, previewH);
      ctx.imageSmoothingEnabled = !m.pixelArtMode;
      ctx.drawImage(src, 0, 0, previewW, previewH);
    }
    spritesSheetMetaEl.textContent = `${m.sheetWidth}×${m.sheetHeight} px · ${m.directions} dir × ${m.animFrames} quadros (${m.frameResolution}px) · ${currentSpritesBaked.bakeTimeMs} ms`;
  }

  function mountGameSpritesScene(reframe = true): void {
    clearContentRoot();
    if (!currentSpritesBaked) return;
    if (currentSpritesSource) {
      currentSpritesSource.group.position.set(0, 0, 0);
      contentRoot.add(currentSpritesSource.group);
    }
    applyWireframeToScene();

    const m = currentSpritesBaked.manifest;
    metricsEl.textContent = `Sprites ${m.styleLabel} · ${m.directions} dir × ${m.animFrames} quadros · ${m.frameResolution}px`;
    summaryEl.textContent = `Game Sprites · ${m.styleLabel} (${m.tileRatio})`;
    quickExportLabel.textContent = 'Baixar Sprites Game (.zip)';

    // Auto-play subtle looping wind animation when entering game-stage / game-grove
    if (spritesLayout !== 'source-3d' && m.animFrames > 1 && !turntablePlaying) {
      turntablePlaying = true;
    }

    syncTurntableBarUI();
    if (spritesLayout === 'source-3d') {
      if (reframe) frameObject(contentRoot);
      requestRender();
    } else {
      renderInteractiveViewportCanvas();
    }
    ensureAnimationLoop();
  }

  function rebuildGameSprites(reframe = true): void {
    if (currentSpritesSource) {
      currentSpritesSource.dispose();
      currentSpritesSource = undefined;
    }
    const built = buildSubjectById(spritesSourceId);
    currentSpritesSource = built;

    if (currentSpritesBaked) {
      currentSpritesBaked.dispose();
      currentSpritesBaked = undefined;
    }
    currentSpritesBaked = bakeGameSpriteSheet(renderer, built.group, spritesConfig, built.name);
    spritesDirectionIndex = spritesDirectionIndex % currentSpritesBaked.config.directions;
    spritesFrameIndex = 0;
    drawGameSpritesSheetPreview();

    if (activeMode === 'sprites') {
      mountGameSpritesScene(reframe);
    }
    setNatureStatus(
      statusEl,
      `Sprites ${currentSpritesBaked.manifest.styleLabel} (${currentSpritesBaked.manifest.directions}×${currentSpritesBaked.manifest.animFrames}) gerados em ${currentSpritesBaked.bakeTimeMs} ms.`,
    );
  }

  // === PHOTO TO 3D & ESCULTURA VOXEL PRO ===
  function mountPhoto3dScene(reframe = true): void {
    if (!currentPhotoAsset) return;
    clearContentRoot();
    currentPhotoAsset.group.position.set(0, 0, 0);
    contentRoot.add(currentPhotoAsset.group);
    applyWireframeToScene();

    const techMeta = PHOTO3D_TECHNIQUE_CATALOG.find(t => t.id === photoConfig.technique)!;
    metricsEl.textContent = `${currentPhotoAsset.triangles.toLocaleString('pt-BR')} tris · ${currentPhotoAsset.drawCalls} malha(s) · ${techMeta.label}`;
    summaryEl.textContent = `Foto → 3D · ${techMeta.label} · ${photoSource.name}`;
    quickExportLabel.textContent = 'Exportar 3D / Voxel (.glb)';

    if (photoLayout === 'turntable-3d') {
      turntableDockOpen = true;
      turntablePlaying = true;
    }
    syncTurntableBarUI();
    if (photoLayout === 'viewport-25d') {
      renderInteractiveViewportCanvas();
    } else {
      if (reframe) frameObject(contentRoot);
      requestRender();
    }
    ensureAnimationLoop();
  }

  function rebuildPhoto3d(reframe = true): void {
    if (currentPhotoAsset) {
      currentPhotoAsset.dispose();
      currentPhotoAsset = undefined;
    }
    photoCapturedTurntable = undefined;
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
      mountPhoto3dScene(reframe);
    }
  }

  // === UI SYNCHRONIZATION ===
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

  function syncSpriteStackControlsUI(): void {
    requireControl<HTMLInputElement>('stack-slices').value = String(stackConfig.sliceCount);
    requireControl<HTMLElement>('stack-slices-val').textContent = String(stackConfig.sliceCount);
    requireControl<HTMLSelectElement>('stack-res').value = String(stackConfig.sliceResolution);
    requireControl<HTMLSelectElement>('stack-sheet-layout').value = stackConfig.sheetLayout;
    requireControl<HTMLInputElement>('stack-overlap').value = String(stackConfig.sliceOverlap);
    requireControl<HTMLElement>('stack-overlap-val').textContent = `${stackConfig.sliceOverlap.toFixed(2)}×`;
    requireControl<HTMLInputElement>('stack-shade').value = String(Math.round(stackConfig.heightShading * 100));
    requireControl<HTMLElement>('stack-shade-val').textContent = `${Math.round(stackConfig.heightShading * 100)}%`;
    requireControl<HTMLInputElement>('stack-outline').value = String(stackConfig.outlinePixels);
    requireControl<HTMLElement>('stack-outline-val').textContent = `${stackConfig.outlinePixels} px`;
    requireControl<HTMLInputElement>('stack-pixel-art').checked = stackConfig.pixelArtMode;
    requireControl<HTMLInputElement>('stack-drop-shadow').checked = stackConfig.dropShadow;
    requireControl<HTMLInputElement>('stack-pitch').value = String(Math.round(stackConfig.pitchDeg));
    requireControl<HTMLElement>('stack-pitch-val').textContent = `${Math.round(stackConfig.pitchDeg)}°`;
    requireControl<HTMLInputElement>('stack-spacing').value = String(stackConfig.layerSpacingPx);
    requireControl<HTMLElement>('stack-spacing-val').textContent = `${stackConfig.layerSpacingPx.toFixed(1)} px`;

    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-stack-preset]')) {
      btn.classList.toggle('is-active', btn.dataset.stackPreset === stackPresetId);
    }
  }

  function syncGameSpritesControlsUI(): void {
    const spec = getGameSpriteStyleSpec(spritesConfig.styleId);
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-sprite-style]')) {
      btn.classList.toggle('is-active', btn.dataset.spriteStyle === spritesConfig.styleId);
    }
    spritesStyleDescEl.textContent = `${spec.description} Ex.: ${spec.gamesExample}.`;

    requireControl<HTMLSelectElement>('sprites-directions').value = String(spritesConfig.directions);
    requireControl<HTMLSelectElement>('sprites-frames').value = String(spritesConfig.animFrames);
    requireControl<HTMLSelectElement>('sprites-res').value = String(spritesConfig.frameResolution);
    requireControl<HTMLInputElement>('sprites-padding').value = String(spritesConfig.paddingPx);
    requireControl<HTMLElement>('sprites-padding-val').textContent = `${spritesConfig.paddingPx} px`;
    requireControl<HTMLInputElement>('sprites-wind').value = String(Math.round(spritesConfig.windStrength * 100));
    requireControl<HTMLElement>('sprites-wind-val').textContent = `${Math.round(spritesConfig.windStrength * 100)}%`;
    requireControl<HTMLInputElement>('sprites-shadow').value = String(Math.round(spritesConfig.shadowOpacity * 100));
    requireControl<HTMLElement>('sprites-shadow-val').textContent = `${Math.round(spritesConfig.shadowOpacity * 100)}%`;
    requireControl<HTMLInputElement>('sprites-pixel-art').checked = spritesConfig.pixelArtMode;
    requireControl<HTMLInputElement>('sprites-cast-shadow').checked = spritesConfig.castGroundShadow;
    requireControl<HTMLInputElement>('sprites-normal-map').checked = spritesConfig.includeNormalMap;
    requireControl<HTMLInputElement>('sprites-colors').value = String(spritesConfig.colorLevels);
    requireControl<HTMLElement>('sprites-colors-val').textContent = String(spritesConfig.colorLevels);
    requireControl<HTMLInputElement>('sprites-dither').value = String(Math.round(spritesConfig.ditherStrength * 100));
    requireControl<HTMLElement>('sprites-dither-val').textContent = `${Math.round(spritesConfig.ditherStrength * 100)}%`;
    requireControl<HTMLInputElement>('sprites-outline').value = String(spritesConfig.outlinePixels);
    requireControl<HTMLElement>('sprites-outline-val').textContent = `${spritesConfig.outlinePixels} px`;
  }

  function syncPhotoControlsUI(): void {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-photo-tech]')) {
      btn.classList.toggle('is-active', btn.dataset.photoTech === photoConfig.technique);
    }
    const isVoxel = photoConfig.technique === 'voxel-sculpt';
    requireControl<HTMLElement>('photo3d-res-wrap').hidden = photoConfig.technique !== 'depth-relief';
    requireControl<HTMLElement>('photo3d-cards-wrap').hidden = photoConfig.technique !== 'crossed-cards';
    requireControl<HTMLElement>('photo3d-slices-wrap').hidden = photoConfig.technique !== 'layered-slices';
    requireControl<HTMLElement>('photo3d-lathe-wrap').hidden = photoConfig.technique !== 'axial-lathe';
    requireControl<HTMLElement>('photo3d-voxel-wrap').hidden = !isVoxel;
    requireControl<HTMLElement>('photo3d-voxel-pro-group').hidden = !isVoxel;

    requireControl<HTMLInputElement>('photo3d-voxel').value = String(photoConfig.voxelResolution);
    requireControl<HTMLElement>('photo3d-voxel-val').textContent = String(photoConfig.voxelResolution);
    requireControl<HTMLSelectElement>('photo3d-voxel-profile').value = photoConfig.voxelProfile ?? 'organic-canopy';
    requireControl<HTMLSelectElement>('photo3d-voxel-palette').value = photoConfig.voxelPalettePreset ?? 'original';
    const vDepthPct = Math.round((photoConfig.voxelDepthScale ?? 1.0) * 100);
    requireControl<HTMLInputElement>('photo3d-voxel-depth').value = String(vDepthPct);
    requireControl<HTMLElement>('photo3d-voxel-depth-val').textContent = `${vDepthPct}%`;
    const vAoPct = Math.round((photoConfig.voxelAoStrength ?? 0.56) * 100);
    requireControl<HTMLInputElement>('photo3d-voxel-ao').value = String(vAoPct);
    requireControl<HTMLElement>('photo3d-voxel-ao-val').textContent = `${vAoPct}%`;
    const vNoisePct = Math.round((photoConfig.voxelSurfaceNoise ?? 0.22) * 100);
    requireControl<HTMLInputElement>('photo3d-voxel-noise').value = String(vNoisePct);
    requireControl<HTMLElement>('photo3d-voxel-noise-val').textContent = `${vNoisePct}%`;
    const vBevelPct = Math.round((photoConfig.voxelBevelGap ?? 0) * 100);
    requireControl<HTMLInputElement>('photo3d-voxel-bevel').value = String(vBevelPct);
    requireControl<HTMLElement>('photo3d-voxel-bevel-val').textContent = `${vBevelPct}%`;
    const vColors = photoConfig.voxelColorLevels ?? 16;
    requireControl<HTMLInputElement>('photo3d-voxel-colors').value = String(vColors);
    requireControl<HTMLElement>('photo3d-voxel-colors-val').textContent = vColors === 0 ? 'Original' : `${vColors} níveis`;
    requireControl<HTMLInputElement>('photo3d-voxel-sym360').checked = Boolean(photoConfig.voxelSymmetry360);
    requireControl<HTMLInputElement>('photo3d-voxel-hollow').checked = Boolean(photoConfig.voxelHollowInterior);
  }

  // === EXPORT ACTIONS ===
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

  async function exportGameSpritesZip(): Promise<void> {
    if (!currentSpritesBaked) rebuildGameSprites(false);
    if (!currentSpritesBaked) return;
    setNatureStatus(statusEl, 'Empacotando Game Sprites + Normal Map + Manifesto (.zip)...', false, true);
    const bytes = await buildGameSpriteZipBundle(currentSpritesBaked);
    const name = `${currentSpritesBaked.manifest.assetName}-${currentSpritesBaked.manifest.styleId}-sprites.zip`;
    downloadFile(bytes, 'application/zip', name);
    setNatureStatus(statusEl, `Pacote ${name} baixado!`);
  }

  async function exportTurntableZip(): Promise<void> {
    const subj = getActiveTurntableSubject();
    if (!subj) return;
    setNatureStatus(statusEl, 'Capturando 24 vistas do Turntable 360° (.zip)...', false, true);
    const captured = capture3dTurntableSpritesheet(renderer, subj.object, {
      frameCount: 24,
      frameResolution: 256,
      elevationDeg: 22,
      windSwayStrength: 0.14,
      assetName: subj.name,
    });
    const bytes = await buildTurntableZipBundle(captured);
    downloadFile(bytes, 'application/zip', `${subj.name}-turntable-360.zip`);
    setNatureStatus(statusEl, `Pacote ${subj.name}-turntable-360.zip baixado!`);
  }

  async function exportTurntableWebm(): Promise<void> {
    if (recordingWebm) return;
    recordingWebm = true;
    const prevPlaying = turntablePlaying;
    turntablePlaying = false;
    ensureAnimationLoop();
    const targetCanvas = isInteractiveViewportActive() ? interactiveCanvas : canvas;
    const startYaw = interactiveYawRad;
    const startStackYaw = stackTurntableYaw;
    const startCamPos = camera.position.clone();
    setNatureStatus(statusEl, 'Gravando Turntable 360° em WebM (0%)...', false, true);

    try {
      const blob = await recordCanvasTurntableWebm(targetCanvas, {
        durationMs: 3600,
        fps: 30,
        onProgress: p => {
          setNatureStatus(statusEl, `Gravando Turntable 360° em WebM (${Math.round(p * 100)}%)...`, false, true);
        },
        onFrameStep: p => {
          const angle = p * Math.PI * 2 * turntableDirection;
          if (isInteractiveViewportActive()) {
            interactiveYawRad = startYaw + angle;
            stackTurntableYaw = startStackYaw + angle;
            if (activeMode === 'sprites' && currentSpritesBaked) {
              const dirs = currentSpritesBaked.config.directions;
              const frames = currentSpritesBaked.config.animFrames;
              spritesDirectionIndex = Math.floor(p * dirs) % dirs;
              spritesFrameIndex = Math.floor(p * frames * 2) % frames;
            }
            renderInteractiveViewportCanvas();
          } else {
            const offset = startCamPos.clone().sub(controls.target);
            offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
            camera.position.copy(controls.target).add(offset);
            controls.update();
            renderOnce();
          }
        },
      });
      if (!blob) {
        setNatureStatus(statusEl, 'Gravação WebM indisponível neste navegador — use 360° .zip.', true);
      } else {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const subj = getActiveTurntableSubject();
        downloadFile(bytes, 'video/webm', `${subj?.name ?? 'flora'}-turntable-360.webm`);
        setNatureStatus(statusEl, 'Vídeo Turntable 360° (.webm) salvo!');
      }
    } finally {
      recordingWebm = false;
      turntablePlaying = prevPlaying;
      ensureAnimationLoop();
    }
  }

  async function exportPhotoGlb(): Promise<void> {
    const built = ensurePhotoAssetBuilt();
    setNatureStatus(statusEl, 'Exportando malha 3D / Voxel (.glb)...', false, true);
    const { serializeGlb } = await import('../../export/asset-glb');
    const bytes = await serializeGlb(built.group);
    const name = `${photoSource.name}-${photoConfig.technique}.glb`;
    downloadFile(bytes, 'model/gltf-binary', name);
    setNatureStatus(statusEl, `Modelo ${name} exportado com sucesso!`);
  }

  async function exportSpriteStackZip(): Promise<void> {
    if (!currentStackBaked) rebuildSpriteStack(false);
    if (!currentStackBaked) return;
    setNatureStatus(statusEl, 'Empacotando spritesheet + preview HTML + manifesto (.zip)...', false, true);
    const bytes = await buildSpriteStackZipBundle(currentStackBaked);
    const name = `${currentStackBaked.manifest.assetName}-spritestack.zip`;
    downloadFile(bytes, 'application/zip', name);
    setNatureStatus(statusEl, `Pacote ${name} baixado!`);
  }

  async function exportActivePrimary(): Promise<void> {
    if (activeMode === 'spritestack') return exportSpriteStackZip();
    if (activeMode === 'sprites') return exportGameSpritesZip();
    if (activeMode === 'photo3d') return exportPhotoGlb();
    return exportImpostorZip();
  }

  let chromeController:
    | { setActiveStudioBadge: (active: 'flora' | 'composer' | 'impostor' | 'spritestack' | 'sprites') => void }
    | undefined;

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
      if (!turntableDockOpen) turntablePlaying = false;
      chromeController?.setActiveStudioBadge('impostor');
      if (!currentBaked) rebuildImpostorBake(true);
      else mountImpostorScene(true);
    } else if (tabId === 'spritestack') {
      activeMode = 'spritestack';
      if (!turntableDockOpen && stackLayout !== 'viewport-25d') turntablePlaying = false;
      chromeController?.setActiveStudioBadge('spritestack');
      if (!currentStackBaked) rebuildSpriteStack(true);
      else mountSpriteStackScene(true);
    } else if (tabId === 'sprites') {
      activeMode = 'sprites';
      chromeController?.setActiveStudioBadge('sprites');
      if (!currentSpritesBaked) rebuildGameSprites(true);
      else mountGameSpritesScene(true);
    } else if (tabId === 'photo3d') {
      activeMode = 'photo3d';
      if (!turntableDockOpen && photoLayout !== 'turntable-3d') turntablePlaying = false;
      chromeController?.setActiveStudioBadge('impostor');
      if (!currentPhotoAsset) rebuildPhoto3d(true);
      else mountPhoto3dScene(true);
    }
    syncTurntableBarUI();
    ensureAnimationLoop();
  }

  // Upgrade to VehicleCraft Studio Chrome
  chromeController = enhanceFloraStudioChrome({
    activeStudio:
      initialTab === 'spritestack'
        ? 'spritestack'
        : initialTab === 'sprites'
          ? 'sprites'
          : 'impostor',
    onCompassSnap: snapCompassCamera,
    onPrimaryExportClick: () => {
      void exportActivePrimary();
    },
    onQuickStudioSwitch: target => {
      switchTab(target);
      return true;
    },
  });

  // Add Animated Turntable 360° quick button to the top Stage Quick Bar
  const stageBar = document.querySelector<HTMLElement>('.vc-stage-bar');
  if (stageBar && !document.getElementById('imp-turntable-toggle')) {
    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'imp-turntable-toggle';
    toggleBtn.type = 'button';
    toggleBtn.className = 'vc-stage-bar-btn';
    toggleBtn.setAttribute('aria-pressed', 'false');
    toggleBtn.title = 'Modo Turntable Animado 360°';
    toggleBtn.innerHTML = '<i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i><span>Turntable</span>';
    toggleBtn.addEventListener('click', () => {
      if (isInteractiveViewportActive()) {
        turntablePlaying = !turntablePlaying;
      } else {
        turntableDockOpen = !turntableDockOpen;
        turntablePlaying = turntableDockOpen;
      }
      syncTurntableBarUI();
      ensureAnimationLoop();
    });
    stageBar.append(toggleBtn);
  }

  // === INTERACTIVE VIEWPORT CANVAS POINTER & WHEEL CONTROLS ===
  let ivDragging = false;
  let ivLastX = 0;
  let ivLastY = 0;
  let ivAccumX = 0;

  interactiveCanvas.addEventListener('pointerdown', event => {
    ivDragging = true;
    ivLastX = event.clientX;
    ivLastY = event.clientY;
    ivAccumX = 0;
    interactiveCanvas.setPointerCapture(event.pointerId);
  });
  interactiveCanvas.addEventListener('pointermove', event => {
    if (!ivDragging) return;
    const dx = event.clientX - ivLastX;
    const dy = event.clientY - ivLastY;
    ivLastX = event.clientX;
    ivLastY = event.clientY;

    if (activeMode === 'sprites' && currentSpritesBaked) {
      ivAccumX += dx;
      if (Math.abs(ivAccumX) >= 34) {
        const step = ivAccumX > 0 ? 1 : -1;
        const dirs = currentSpritesBaked.config.directions;
        spritesDirectionIndex = (spritesDirectionIndex + step + dirs) % dirs;
        ivAccumX = 0;
        renderInteractiveViewportCanvas();
      }
    } else if (activeMode === 'spritestack') {
      stackTurntableYaw += dx * 0.015;
      interactiveYawRad = stackTurntableYaw;
      stackConfig = {
        ...stackConfig,
        pitchDeg: Math.max(15, Math.min(75, stackConfig.pitchDeg + dy * 0.2)),
      };
      requireControl<HTMLInputElement>('stack-pitch').value = String(Math.round(stackConfig.pitchDeg));
      requireControl<HTMLElement>('stack-pitch-val').textContent = `${Math.round(stackConfig.pitchDeg)}°`;
      drawSpriteStackTurntable();
    } else {
      interactiveYawRad += dx * 0.015;
      interactivePitchDeg = Math.max(4, Math.min(78, interactivePitchDeg + dy * 0.25));
      renderInteractiveViewportCanvas();
    }
  });
  interactiveCanvas.addEventListener('pointerup', () => {
    ivDragging = false;
  });
  interactiveCanvas.addEventListener('pointercancel', () => {
    ivDragging = false;
  });
  interactiveCanvas.addEventListener(
    'wheel',
    event => {
      event.preventDefault();
      interactiveZoom = Math.max(0.55, Math.min(2.4, interactiveZoom * (event.deltaY < 0 ? 1.1 : 0.91)));
      renderInteractiveViewportCanvas();
    },
    { passive: false },
  );

  // === TURNTABLE BAR CONTROLS ===
  ttPlayBtn.addEventListener('click', () => {
    turntablePlaying = !turntablePlaying;
    syncTurntableBarUI();
    ensureAnimationLoop();
  });
  ttDirBtn.addEventListener('click', () => {
    if (activeMode === 'sprites' && spritesLayout !== 'source-3d' && currentSpritesBaked) {
      const dirs = currentSpritesBaked.config.directions;
      spritesDirectionIndex = (spritesDirectionIndex + 1) % dirs;
      renderInteractiveViewportCanvas();
    } else {
      turntableDirection = turntableDirection > 0 ? -1 : 1;
      syncTurntableBarUI();
    }
  });
  ttSpeedInput.addEventListener('input', () => {
    turntableSpeed = Number(ttSpeedInput.value);
    ttSpeedVal.textContent = `${turntableSpeed.toFixed(1)}×`;
  });
  ttZipBtn.addEventListener('click', () => {
    void exportTurntableZip();
  });
  ttWebmBtn.addEventListener('click', () => {
    void exportTurntableWebm();
  });
  ttCloseBtn.addEventListener('click', () => {
    turntableDockOpen = false;
    turntablePlaying = false;
    if (activeMode === 'photo3d' && photoLayout === 'turntable-3d') {
      photoLayout = 'model-3d';
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-photo-layout]')) {
        sibling.classList.toggle('is-active', sibling.dataset.photoLayout === 'model-3d');
      }
    }
    syncTurntableBarUI();
    ensureAnimationLoop();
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
    drawSpriteStackTurntable();
    renderInteractiveViewportCanvas();
    requestRender();
  });

  // Camera Toolbar
  requireControl<HTMLButtonElement>('imp-zoom-in').addEventListener('click', () => {
    if (isInteractiveViewportActive()) {
      interactiveZoom = Math.min(2.4, interactiveZoom * 1.16);
      renderInteractiveViewportCanvas();
      return;
    }
    const dir = camera.position.clone().sub(controls.target).multiplyScalar(0.84);
    camera.position.copy(controls.target).add(dir);
    requestRender();
  });
  requireControl<HTMLButtonElement>('imp-zoom-out').addEventListener('click', () => {
    if (isInteractiveViewportActive()) {
      interactiveZoom = Math.max(0.55, interactiveZoom * 0.86);
      renderInteractiveViewportCanvas();
      return;
    }
    const dir = camera.position.clone().sub(controls.target).multiplyScalar(1.18);
    camera.position.copy(controls.target).add(dir);
    requestRender();
  });
  requireControl<HTMLButtonElement>('imp-camera-reset').addEventListener('click', () => {
    if (isInteractiveViewportActive()) {
      interactiveZoom = 1.0;
      interactiveYawRad = 0.65;
      interactivePitchDeg = 28;
      stackTurntableYaw = 0.65;
      spritesDirectionIndex = 0;
      renderInteractiveViewportCanvas();
      return;
    }
    frameObject(contentRoot);
    requestRender();
  });
  requireControl<HTMLButtonElement>('imp-auto-rotate').addEventListener('click', () => {
    turntablePlaying = !turntablePlaying;
    if (turntablePlaying && !isInteractiveViewportActive()) {
      turntableDockOpen = true;
    }
    syncTurntableBarUI();
    ensureAnimationLoop();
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

  // === SPRITE STACKING 2.5D CONTROLS ===
  requireControl<HTMLSelectElement>('stack-source-select').addEventListener('change', event => {
    stackSourceId = (event.currentTarget as HTMLSelectElement).value;
    rebuildSpriteStack(true);
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-stack-layout]')) {
    btn.addEventListener('click', () => {
      stackLayout = btn.dataset.stackLayout as SpriteStackViewLayout;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-stack-layout]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      mountSpriteStackScene(true);
    });
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-stack-preset]')) {
    btn.addEventListener('click', () => {
      const preset = SPRITE_STACK_PRESET_CATALOG.find(item => item.id === btn.dataset.stackPreset);
      if (!preset) return;
      stackPresetId = preset.id;
      stackConfig = { ...preset.config };
      syncSpriteStackControlsUI();
      rebuildSpriteStack(false);
    });
  }

  let stackDragging = false;
  let stackLastX = 0;
  stackTurntableCanvas.addEventListener('pointerdown', event => {
    stackDragging = true;
    stackLastX = event.clientX;
    stackTurntableCanvas.setPointerCapture(event.pointerId);
  });
  stackTurntableCanvas.addEventListener('pointermove', event => {
    if (!stackDragging) return;
    stackTurntableYaw += (event.clientX - stackLastX) * 0.018;
    interactiveYawRad = stackTurntableYaw;
    stackLastX = event.clientX;
    drawSpriteStackTurntable();
  });
  stackTurntableCanvas.addEventListener('pointerup', () => {
    stackDragging = false;
  });
  stackTurntableCanvas.addEventListener('pointercancel', () => {
    stackDragging = false;
  });

  requireControl<HTMLButtonElement>('stack-spin-toggle').addEventListener('click', event => {
    const btn = event.currentTarget as HTMLButtonElement;
    stackTurntableSpin = !stackTurntableSpin;
    btn.setAttribute('aria-pressed', String(stackTurntableSpin));
    const icon = btn.querySelector('i');
    const label = btn.querySelector('span');
    if (icon) icon.className = stackTurntableSpin ? 'ph-bold ph-pause' : 'ph-bold ph-play';
    if (label) label.textContent = stackTurntableSpin ? 'Pausar giro' : 'Girar 2.5D';
    ensureAnimationLoop();
  });

  requireControl<HTMLInputElement>('stack-pitch').addEventListener('input', event => {
    const deg = Number((event.currentTarget as HTMLInputElement).value);
    stackConfig = { ...stackConfig, pitchDeg: deg };
    requireControl<HTMLElement>('stack-pitch-val').textContent = `${Math.round(deg)}°`;
    drawSpriteStackTurntable();
  });

  requireControl<HTMLInputElement>('stack-spacing').addEventListener('input', event => {
    const px = Number((event.currentTarget as HTMLInputElement).value);
    stackConfig = { ...stackConfig, layerSpacingPx: px };
    requireControl<HTMLElement>('stack-spacing-val').textContent = `${px.toFixed(1)} px`;
    drawSpriteStackTurntable();
  });

  requireControl<HTMLInputElement>('stack-slices').addEventListener('input', event => {
    const val = Number((event.currentTarget as HTMLInputElement).value);
    stackConfig = { ...stackConfig, sliceCount: val };
    requireControl<HTMLElement>('stack-slices-val').textContent = String(val);
  });
  requireControl<HTMLInputElement>('stack-slices').addEventListener('change', () => rebuildSpriteStack(false));

  requireControl<HTMLSelectElement>('stack-res').addEventListener('change', event => {
    stackConfig = { ...stackConfig, sliceResolution: Number((event.currentTarget as HTMLSelectElement).value) };
    rebuildSpriteStack(false);
  });

  requireControl<HTMLSelectElement>('stack-sheet-layout').addEventListener('change', event => {
    stackConfig = { ...stackConfig, sheetLayout: (event.currentTarget as HTMLSelectElement).value as SpriteStackSheetLayout };
    rebuildSpriteStack(false);
  });

  requireControl<HTMLInputElement>('stack-overlap').addEventListener('input', event => {
    const val = Number((event.currentTarget as HTMLInputElement).value);
    stackConfig = { ...stackConfig, sliceOverlap: val };
    requireControl<HTMLElement>('stack-overlap-val').textContent = `${val.toFixed(2)}×`;
  });
  requireControl<HTMLInputElement>('stack-overlap').addEventListener('change', () => rebuildSpriteStack(false));

  requireControl<HTMLInputElement>('stack-shade').addEventListener('input', event => {
    const pct = Number((event.currentTarget as HTMLInputElement).value);
    stackConfig = { ...stackConfig, heightShading: pct / 100 };
    requireControl<HTMLElement>('stack-shade-val').textContent = `${pct}%`;
  });
  requireControl<HTMLInputElement>('stack-shade').addEventListener('change', () => rebuildSpriteStack(false));

  requireControl<HTMLInputElement>('stack-outline').addEventListener('input', event => {
    const val = Number((event.currentTarget as HTMLInputElement).value);
    stackConfig = { ...stackConfig, outlinePixels: val };
    requireControl<HTMLElement>('stack-outline-val').textContent = `${val} px`;
  });
  requireControl<HTMLInputElement>('stack-outline').addEventListener('change', () => rebuildSpriteStack(false));

  requireControl<HTMLInputElement>('stack-pixel-art').addEventListener('change', event => {
    stackConfig = { ...stackConfig, pixelArtMode: (event.currentTarget as HTMLInputElement).checked };
    rebuildSpriteStack(false);
  });

  requireControl<HTMLInputElement>('stack-drop-shadow').addEventListener('change', event => {
    stackConfig = { ...stackConfig, dropShadow: (event.currentTarget as HTMLInputElement).checked };
    if (currentStackBaked) {
      currentStackBaked.config.dropShadow = stackConfig.dropShadow;
    }
    drawSpriteStackTurntable();
  });

  requireControl<HTMLButtonElement>('stack-rebake-btn').addEventListener('click', () => rebuildSpriteStack(false));

  // === GAME SPRITES STUDIO CONTROLS ===
  requireControl<HTMLSelectElement>('sprites-source-select').addEventListener('change', event => {
    spritesSourceId = (event.currentTarget as HTMLSelectElement).value;
    rebuildGameSprites(true);
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-sprites-layout]')) {
    btn.addEventListener('click', () => {
      spritesLayout = btn.dataset.spritesLayout as GameSpriteViewLayout;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-sprites-layout]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      mountGameSpritesScene(true);
    });
  }

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-sprite-style]')) {
    btn.addEventListener('click', () => {
      const styleId = btn.dataset.spriteStyle as GameSpriteStyleId;
      const spec = getGameSpriteStyleSpec(styleId);
      spritesConfig = {
        ...spritesConfig,
        styleId,
        pivotY: spec.defaultPivotY,
      };
      syncGameSpritesControlsUI();
      rebuildGameSprites(false);
    });
  }

  requireControl<HTMLSelectElement>('sprites-directions').addEventListener('change', event => {
    spritesConfig = { ...spritesConfig, directions: Number((event.currentTarget as HTMLSelectElement).value) as GameSpriteConfig['directions'] };
    rebuildGameSprites(false);
  });
  requireControl<HTMLSelectElement>('sprites-frames').addEventListener('change', event => {
    spritesConfig = { ...spritesConfig, animFrames: Number((event.currentTarget as HTMLSelectElement).value) as GameSpriteConfig['animFrames'] };
    rebuildGameSprites(false);
  });
  requireControl<HTMLSelectElement>('sprites-res').addEventListener('change', event => {
    spritesConfig = { ...spritesConfig, frameResolution: Number((event.currentTarget as HTMLSelectElement).value) };
    rebuildGameSprites(false);
  });
  requireControl<HTMLInputElement>('sprites-padding').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    spritesConfig = { ...spritesConfig, paddingPx: v };
    requireControl<HTMLElement>('sprites-padding-val').textContent = `${v} px`;
  });
  requireControl<HTMLInputElement>('sprites-padding').addEventListener('change', () => rebuildGameSprites(false));

  requireControl<HTMLInputElement>('sprites-wind').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    spritesConfig = { ...spritesConfig, windStrength: v / 100 };
    requireControl<HTMLElement>('sprites-wind-val').textContent = `${v}%`;
  });
  requireControl<HTMLInputElement>('sprites-wind').addEventListener('change', () => rebuildGameSprites(false));

  requireControl<HTMLInputElement>('sprites-shadow').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    spritesConfig = { ...spritesConfig, shadowOpacity: v / 100 };
    requireControl<HTMLElement>('sprites-shadow-val').textContent = `${v}%`;
  });
  requireControl<HTMLInputElement>('sprites-shadow').addEventListener('change', () => rebuildGameSprites(false));

  requireControl<HTMLInputElement>('sprites-pixel-art').addEventListener('change', event => {
    spritesConfig = { ...spritesConfig, pixelArtMode: (event.currentTarget as HTMLInputElement).checked };
    rebuildGameSprites(false);
  });
  requireControl<HTMLInputElement>('sprites-cast-shadow').addEventListener('change', event => {
    spritesConfig = { ...spritesConfig, castGroundShadow: (event.currentTarget as HTMLInputElement).checked };
    rebuildGameSprites(false);
  });
  requireControl<HTMLInputElement>('sprites-normal-map').addEventListener('change', event => {
    spritesConfig = { ...spritesConfig, includeNormalMap: (event.currentTarget as HTMLInputElement).checked };
    rebuildGameSprites(false);
  });

  requireControl<HTMLInputElement>('sprites-colors').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    spritesConfig = { ...spritesConfig, colorLevels: v };
    requireControl<HTMLElement>('sprites-colors-val').textContent = String(v);
  });
  requireControl<HTMLInputElement>('sprites-colors').addEventListener('change', () => rebuildGameSprites(false));

  requireControl<HTMLInputElement>('sprites-dither').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    spritesConfig = { ...spritesConfig, ditherStrength: v / 100 };
    requireControl<HTMLElement>('sprites-dither-val').textContent = `${v}%`;
  });
  requireControl<HTMLInputElement>('sprites-dither').addEventListener('change', () => rebuildGameSprites(false));

  requireControl<HTMLInputElement>('sprites-outline').addEventListener('input', event => {
    const v = Number((event.currentTarget as HTMLInputElement).value);
    spritesConfig = { ...spritesConfig, outlinePixels: v };
    requireControl<HTMLElement>('sprites-outline-val').textContent = `${v} px`;
  });
  requireControl<HTMLInputElement>('sprites-outline').addEventListener('change', () => rebuildGameSprites(false));

  requireControl<HTMLButtonElement>('sprites-rebake-btn').addEventListener('click', () => rebuildGameSprites(false));

  // === PHOTO TO 3D & VOXEL PRO CONTROLS ===
  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-photo-layout]')) {
    btn.addEventListener('click', () => {
      photoLayout = btn.dataset.photoLayout as Photo3dViewLayout;
      for (const sibling of document.querySelectorAll<HTMLButtonElement>('[data-photo-layout]')) {
        sibling.classList.toggle('is-active', sibling === btn);
      }
      if (photoLayout === 'model-3d') {
        turntableDockOpen = false;
        turntablePlaying = false;
      }
      mountPhoto3dScene(true);
    });
  }

  requireControl<HTMLButtonElement>('photo3d-capture-studio-btn').addEventListener('click', () => {
    const sourceId = requireControl<HTMLSelectElement>('photo3d-capture-studio-select').value;
    const entry = SOURCE_SUBJECTS.find(item => item.id === sourceId) ?? SOURCE_SUBJECTS[0]!;
    const built = entry.build();
    try {
      photoSource = captureSubjectToPhotoSource(renderer, built.group, entry.id, 256);
      secondaryPhotoSource = undefined;
      requireControl<HTMLElement>('photo3d-side-label').textContent = '+ Vista Lateral';
      rebuildPhoto3d(true);
      setNatureStatus(statusEl, `Planta "${entry.label}" capturada para Foto → 3D / Voxel!`);
    } finally {
      built.dispose();
    }
  });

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

  // Pro Voxel Sculpture bindings
  requireControl<HTMLSelectElement>('photo3d-voxel-profile').addEventListener('change', event => {
    photoConfig = { ...photoConfig, voxelProfile: (event.currentTarget as HTMLSelectElement).value as VoxelSculptProfile };
    rebuildPhoto3d(false);
  });
  requireControl<HTMLSelectElement>('photo3d-voxel-palette').addEventListener('change', event => {
    photoConfig = { ...photoConfig, voxelPalettePreset: (event.currentTarget as HTMLSelectElement).value as VoxelPalettePreset };
    rebuildPhoto3d(false);
  });
  bindPhotoRange('photo3d-voxel-depth', 'photo3d-voxel-depth-val', v => `${v}%`, v => {
    photoConfig = { ...photoConfig, voxelDepthScale: v / 100 };
  });
  bindPhotoRange('photo3d-voxel-ao', 'photo3d-voxel-ao-val', v => `${v}%`, v => {
    photoConfig = { ...photoConfig, voxelAoStrength: v / 100 };
  });
  bindPhotoRange('photo3d-voxel-noise', 'photo3d-voxel-noise-val', v => `${v}%`, v => {
    photoConfig = { ...photoConfig, voxelSurfaceNoise: v / 100 };
  });
  bindPhotoRange('photo3d-voxel-bevel', 'photo3d-voxel-bevel-val', v => `${v}%`, v => {
    photoConfig = { ...photoConfig, voxelBevelGap: v / 100 };
  });
  bindPhotoRange('photo3d-voxel-colors', 'photo3d-voxel-colors-val', v => (v === 0 ? 'Original' : `${v} níveis`), v => {
    photoConfig = { ...photoConfig, voxelColorLevels: v };
  });
  requireControl<HTMLInputElement>('photo3d-voxel-sym360').addEventListener('change', event => {
    photoConfig = { ...photoConfig, voxelSymmetry360: (event.currentTarget as HTMLInputElement).checked };
    rebuildPhoto3d(false);
  });
  requireControl<HTMLInputElement>('photo3d-voxel-hollow').addEventListener('change', event => {
    photoConfig = { ...photoConfig, voxelHollowInterior: (event.currentTarget as HTMLInputElement).checked };
    rebuildPhoto3d(false);
  });

  requireControl<HTMLButtonElement>('photo3d-bake-impostor-btn').addEventListener('click', () => {
    selectedSourceId = 'photo3d-current';
    requireControl<HTMLSelectElement>('imp-source-select').value = 'photo3d-current';
    switchTab('impostor');
    rebuildImpostorBake(true);
  });

  requireControl<HTMLButtonElement>('photo3d-send-sprites-btn').addEventListener('click', () => {
    spritesSourceId = 'photo3d-current';
    requireControl<HTMLSelectElement>('sprites-source-select').value = 'photo3d-current';
    switchTab('sprites');
    rebuildGameSprites(true);
  });

  // === EXPORT BUTTON BINDINGS ===
  requireControl<HTMLButtonElement>('imp-quick-export-zip').addEventListener('click', () => {
    void exportActivePrimary();
  });

  requireControl<HTMLButtonElement>('sprites-export-zip').addEventListener('click', () => {
    void exportGameSpritesZip();
  });
  requireControl<HTMLButtonElement>('sprites-export-png').addEventListener('click', () => {
    if (!currentSpritesBaked) rebuildGameSprites(false);
    if (!currentSpritesBaked) return;
    downloadCanvasPng(
      currentSpritesBaked.albedoCanvas,
      `${currentSpritesBaked.manifest.assetName}-${currentSpritesBaked.manifest.styleId}-spritesheet.png`,
    );
  });
  requireControl<HTMLButtonElement>('sprites-export-normal').addEventListener('click', () => {
    if (!currentSpritesBaked) rebuildGameSprites(false);
    if (!currentSpritesBaked?.normalCanvas) {
      setNatureStatus(statusEl, 'Ative "Normal Map 2D" na aba Sprites antes de exportar.', true);
      return;
    }
    downloadCanvasPng(
      currentSpritesBaked.normalCanvas,
      `${currentSpritesBaked.manifest.assetName}-${currentSpritesBaked.manifest.styleId}-normal.png`,
    );
  });
  requireControl<HTMLButtonElement>('sprites-export-manifest').addEventListener('click', () => {
    if (!currentSpritesBaked) rebuildGameSprites(false);
    if (!currentSpritesBaked) return;
    downloadFile(
      `${JSON.stringify(currentSpritesBaked.manifest, null, 2)}\n`,
      'application/json',
      `${currentSpritesBaked.manifest.assetName}-${currentSpritesBaked.manifest.styleId}-manifest.json`,
    );
  });

  requireControl<HTMLButtonElement>('turntable-export-zip').addEventListener('click', () => {
    void exportTurntableZip();
  });
  requireControl<HTMLButtonElement>('turntable-export-webm').addEventListener('click', () => {
    void exportTurntableWebm();
  });

  requireControl<HTMLButtonElement>('stack-export-zip').addEventListener('click', () => {
    void exportSpriteStackZip();
  });
  requireControl<HTMLButtonElement>('stack-export-png').addEventListener('click', () => {
    if (!currentStackBaked) rebuildSpriteStack(false);
    if (!currentStackBaked) return;
    downloadCanvasPng(
      currentStackBaked.sheetCanvas,
      `${currentStackBaked.manifest.assetName}-spritestack-${currentStackBaked.manifest.sliceCount}x${currentStackBaked.manifest.sliceResolution}.png`,
    );
  });
  requireControl<HTMLButtonElement>('stack-export-manifest').addEventListener('click', () => {
    if (!currentStackBaked) rebuildSpriteStack(false);
    if (!currentStackBaked) return;
    downloadFile(
      `${JSON.stringify(currentStackBaked.manifest, null, 2)}\n`,
      'application/json',
      `${currentStackBaked.manifest.assetName}-spritestack.manifest.json`,
    );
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
    if (isInteractiveViewportActive()) {
      renderInteractiveViewportCanvas();
    } else {
      requestRender();
    }
  }
  controls.addEventListener('change', () => requestRender(controls.enableDamping ? 18 : 0));
  controls.addEventListener('end', () => requestRender(controls.enableDamping ? 28 : 0));
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  resize();

  // Initial sync & render for requested tab
  syncImpostorControlsUI();
  syncSpriteStackControlsUI();
  syncGameSpritesControlsUI();
  syncPhotoControlsUI();
  switchTab(initialTab);
}
