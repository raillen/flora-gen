import * as Three from 'three';
import { downloadBlob } from '../../export/download';
import { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
import { createParameterLockStore, createRecipeHistory } from '../../model/assets/history';
import {
  BOTANICAL_PALETTES,
  applyPaletteToShrubRecipe,
  findBotanicalPalette,
  isAppearanceOnlyShrubChange,
} from '../../model/assets/palette-library';
import { formatMigrationStatus, migrateAndParseShrubRecipe } from '../../model/assets/recipe-schema';
import {
  boxwoodDefaults,
  boxwoodFields,
  createBotanicalShrubRecipe,
  createBoxwoodRecipe,
  createShrubRecipe,
  parseShrubRecipe,
  shrubBaseFill,
  shrubFields,
  shrubNames,
  shrubStages,
  shrubStyles,
  shrubTypes,
  supportsShrubSprays,
} from '../../model/assets/shrub';
import type {
  BoxwoodOptions,
  ShrubFoliageMode,
  ShrubGeneratorVersion,
  ShrubRecipe,
  ShrubStage,
  ShrubStyle,
  ShrubType,
} from '../../model/assets/shrub';
import { supportsShrubFoliageMode, supportsShrubStyle } from '../../model/assets/compatibility';
import { styleNames } from '../../model/assets/vegetation-style';
import {
  buildMaterialsZipBundle,
  createPbrTexturePack,
  MATERIAL_SLOT_META,
  MaterialOverrideManager,
  pixelChannelToCanvas,
} from '../../rendering/vegetation/material-overrides';
import type { MaterialSlotId, ProceduralSlotPack, StudioMaterialSnapshot } from '../../rendering/vegetation/material-overrides';
import { createShrubMaterialProvider, createShrubPbrBundle } from '../../rendering/vegetation/shrub-v3-material';
import type { ShrubPbrBundle } from '../../rendering/vegetation/shrub-v3-material';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { createArchiveModal } from './archive-modal';
import {
  attachParameterLocks,
  bindNatureCameraTools,
  bindNatureWorkspace,
  bindRecipeImport,
  createNatureCategoryMarkup,
  createNatureHeaderMarkup,
  createNatureInspectorBackdropMarkup,
  createNatureInspectorCloseMarkup,
  createNatureInspectorOpenMarkup,
  createShaderPopoverMarkup,
  formatMeshEstimateKb,
  generateNatureSeed,
  registerGlobalStageProfiler,
  requireControl,
  setNatureStatus,
  syncShaderPopoverSelection,
} from './lab-shared';
import type { ShaderOptionItem } from './lab-shared';
import { createMaterialStudioModal } from './material-studio';
import { bindNatureExports } from './nature-exports';
import { organizeNatureInspector } from './nature-inspector';
import { bindPresetThumbnails } from './preset-thumbnails';
import { bindLiveVegetation, bindNumericSliders, bindStyleControls } from './vegetation-style-controls';

type ShrubAsset = ReturnType<typeof generateShrubAsset>;

const SHRUB_SHADER_ITEMS: readonly ShaderOptionItem[] = [
  { value: 'stylized', label: 'PBR Estúdio', description: 'Casca lenhosa PBR, folhas nervuradas e translucidez' },
  { value: 'cartoon', label: 'Cartoon Cozy', description: 'Massas foliares suaves e silhueta estilizada' },
];

const SHRUB_LEAF_SWATCHES = ['#4a7b2f', '#3d6b28', '#5c8c38', '#6e9a45', '#4c7554', '#859c36'] as const;
const SHRUB_BARK_SWATCHES = ['#5a4332', '#473628', '#6d5742', '#7a624b', '#3f342b'] as const;
const SHRUB_FLOWER_SWATCH_OPTIONS: readonly (readonly [hex: string, label: string])[] = [
  ['#e2297b', 'Magenta Azaleia'],
  ['#4c82e6', 'Azul Hortênsia'],
  ['#9b6be8', 'Lilás'],
  ['#f48fb1', 'Rosa suave'],
  ['#f6f2eb', 'Branco creme'],
  ['#d93848', 'Vermelho carmim'],
  ['#f2c249', 'Amarelo dourado'],
  ['#f07454', 'Coral'],
];

const SHRUB_PRESET_CARDS = [
  ['round', 'Arredondado'],
  ['boxwood-v2', 'Buxinho V2'],
  ['spreading', 'Rasteiro'],
  ['upright', 'Vertical'],
  ['hedge', 'Cerca viva'],
  ['azalea', 'Azaleia'],
  ['hydrangea', 'Hortênsia'],
] as const;

function getShrubStyleDisplayLabel(style: ShrubStyle): string {
  return style === 'stylized' ? 'PBR Estúdio' : styleNames[style];
}

function getShrubTitle(recipe: ShrubRecipe): string {
  if (recipe.generatorVersion === 2) return 'Buxinho V2';
  return shrubNames[recipe.parameters.type];
}

function shrubArtSvg(id: string): string {
  const leaf = id === 'azalea' ? '#2e5b22' : id === 'hydrangea' ? '#2f6224' : '#4a7b2f';
  const accent = id === 'azalea' ? '#e2297b' : id === 'hydrangea' ? '#4c82e6' : '#6aa142';
  const bloom =
    id === 'azalea' || id === 'hydrangea'
      ? `<circle cx="48" cy="34" r="5" fill="${accent}"/><circle cx="64" cy="28" r="6" fill="${accent}"/><circle cx="74" cy="40" r="5" fill="${accent}"/>`
      : '';
  return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
    <rect width="120" height="72" rx="8" fill="#eef3f8"/>
    <ellipse cx="60" cy="46" rx="28" ry="18" fill="${leaf}"/>
    <ellipse cx="52" cy="38" rx="18" ry="14" fill="#639640"/>
    <ellipse cx="70" cy="40" rx="16" ry="13" fill="#548636"/>
    ${bloom}
  </svg>`;
}

function createNumberField(
  id: string,
  label: string,
  min: number,
  max: number,
  step: number,
  value: number,
  lockKey: string,
): string {
  return `<label class="param-row">
    <span class="param-label">${label}</span>
    <input id="${id}" data-lock-key="${lockKey}" type="number" min="${min}" max="${max}" step="${step}" value="${value}">
  </label>`;
}

function createShrubLabMarkup(): string {
  const catalogButtons = SHRUB_PRESET_CARDS.map(
    ([id, name]) =>
      `<button type="button" class="nature-preset-card" data-model="${id}">${shrubArtSvg(id)}<span>${name}</span></button>`,
  ).join('');

  const renderSwatches = (group: string, colors: readonly string[]) =>
    colors
      .map(
        hex =>
          `<button type="button" class="color-swatch-chip" data-swatch-group="${group}" data-swatch-color="${hex}" style="background:${hex};" title="${hex}" aria-label="Selecionar cor ${hex}"></button>`,
      )
      .join('');

  const renderFlowerSwatches = () =>
    SHRUB_FLOWER_SWATCH_OPTIONS.map(
      ([hex, label]) =>
        `<button type="button" class="color-swatch-chip" data-swatch-group="flower" data-swatch-color="${hex}" style="background:${hex};" title="${label}" aria-label="Cor das flores: ${label}"></button>`,
    ).join('');

  return `<main class="tree-lab">
    <section class="tree-stage">
      <div class="viewport-hud">
        ${createNatureHeaderMarkup()}
        <div class="viewport-controls">
          ${createNatureCategoryMarkup('shrubs')}
          ${createShaderPopoverMarkup('PBR Estúdio', SHRUB_SHADER_ITEMS)}
          ${createNatureInspectorOpenMarkup()}
        </div>
      </div>

      <p id="shrub-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

      <canvas id="shrub-canvas" tabindex="0" aria-label="Visualização 3D interativa do arbusto"></canvas>

      <div class="viewport-dock">
        <div class="viewport-toolbar" role="toolbar" aria-label="Ferramentas de câmera e inspeção">
          <button id="nature-zoom-in" type="button" class="viewport-tool" title="Aproximar (+)" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="viewport-tool" title="Afastar (-)" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <button id="nature-camera-reset" type="button" class="viewport-tool" title="Enquadrar (F)" aria-label="Enquadrar câmera"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="nature-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Girar automaticamente" aria-label="Girar automaticamente"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <button id="nature-grid" type="button" class="viewport-tool" aria-pressed="true" title="Mostrar/ocultar grade" aria-label="Grade do estúdio"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="viewport-tool" aria-pressed="false" title="Modo wireframe" aria-label="Wireframe"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="shrub-skeleton" type="button" class="viewport-tool" aria-pressed="false" title="Inspecionar esqueleto de hastes" aria-label="Inspecionar esqueleto"><i class="ph-bold ph-bone" aria-hidden="true"></i></button>
        </div>

        <div class="viewport-actions">
          <button id="shrub-randomize" type="button" class="studio-button" title="Gerar variação aleatória nos parâmetros destravados">
            <i class="ph-bold ph-shuffle" aria-hidden="true"></i><span>Aleatório</span>
          </button>
          <button id="nature-materials-open" type="button" class="studio-button studio-materials-button" title="Abrir Estúdio de Materiais PBR">
            <i class="ph-bold ph-swatches" aria-hidden="true"></i><span>Materiais</span>
          </button>
          <div class="export-menu">
            <button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-expanded="false" aria-controls="nature-export-options">
              <i class="ph-bold ph-folder-simple-arrow-down" aria-hidden="true"></i><span>Arquivo</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </button>
            <div id="nature-export-options" class="export-dropdown" hidden>
              <button id="shrub-glb" type="button"><i class="ph-bold ph-cube" aria-hidden="true"></i>Exportar GLB 2.0 (.glb)</button>
              <button id="shrub-obj" type="button"><i class="ph-bold ph-export" aria-hidden="true"></i>Exportar OBJ + MTL (.zip)</button>
              <button id="shrub-json" type="button"><i class="ph-bold ph-code" aria-hidden="true"></i>Salvar Receita (.json)</button>
              <button id="shrub-html" type="button"><i class="ph-bold ph-globe" aria-hidden="true"></i>Viewer 3D (.html)</button>
              <div class="dropdown-divider"></div>
              <button type="button" data-menu-action="material-studio"><i class="ph-bold ph-swatches" aria-hidden="true"></i>Estúdio de Materiais PBR…</button>
              <button id="shrub-download-all-materials" type="button"><i class="ph-bold ph-file-zip" aria-hidden="true"></i>Baixar todos os materiais (.zip)</button>
              <button type="button" data-menu-action="archive-modal"><i class="ph-bold ph-folder-open" aria-hidden="true"></i>Central de arquivos e importar…</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    ${createNatureInspectorBackdropMarkup()}
    <aside id="nature-inspector" class="tree-panel" aria-label="Personalização de arbustos">
      <div class="nature-inspector-head">
        <div class="nature-head-copy">
          <p class="nature-eyebrow">FLORA GEN · ARBUSTOS</p>
          <h1>Personalização</h1>
          <p id="shrub-active-subtitle" class="nature-subtitle">Arredondado · PBR Estúdio</p>
        </div>
        <div class="nature-head-actions">
          <button id="shrub-reset" type="button" class="inspector-reset-btn" title="Restaurar preset padrão">
            <i class="ph-bold ph-arrow-counter-clockwise" aria-hidden="true"></i><span>Restaurar</span>
          </button>
          ${createNatureInspectorCloseMarkup()}
        </div>
      </div>

      <form id="shrub-form" class="tree-form">
        <!-- TAB 0: MODELOS -->
        <div id="shrub-tab-models-group" class="tab-content-stack">
          <div id="shrub-catalog" class="nature-catalog" role="group" aria-label="Modelos de arbustos">${catalogButtons}</div>

          <details id="shrub-quick-flower-card" class="nature-card flower-color-card" open hidden>
            <summary class="nature-card-head">
              <span>Cor das flores</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="shrub-quick-flower-color">Tonalidade floral</label>
                  <div class="color-input-group">
                    <input id="shrub-quick-flower-color" type="color" value="#e2297b" aria-label="Cor das flores">
                    <button id="shrub-quick-flower-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderFlowerSwatches()}</div>
              </div>
              <p class="flower-color-hint">Personalize a cor da floração (ex.: Azaleia rosa/branca ou Hortênsia azul/lilás/rosa).</p>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Semente e Qualidade (LOD)</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="seed-row">
                <label class="param-compact">
                  <span>Semente (Seed)</span>
                  <input id="shrub-seed" type="text" value="PC-SHRUB-003" maxlength="64">
                </label>
                <button id="shrub-seed-dice" type="button" class="seed-dice-btn" title="Nova seed aleatória" aria-label="Gerar nova seed">
                  <i class="ph-bold ph-dice-five" aria-hidden="true"></i>
                </button>
              </div>
              <label class="param-compact">
                <span>Nível de detalhe (LOD)</span>
                <select id="shrub-lod">
                  <option value="0">LOD 0 · Alto detalhe</option>
                  <option value="1">LOD 1 · Balanceado</option>
                  <option value="2">LOD 2 · Leve (distância)</option>
                </select>
              </label>
              <details class="nature-sub-details">
                <summary>Avançado · Versão do motor</summary>
                <div class="nature-sub-body">
                  <label class="param-compact">
                    <span>Gerador</span>
                    <select id="shrub-version">
                      <option value="3" selected>V3 · Botânico PBR</option>
                      <option value="2">V2 · Buxinho multicaules</option>
                      <option value="1">V1 · Clássico leve</option>
                    </select>
                  </label>
                  <select id="shrub-type" hidden>
                    ${shrubTypes.map(type => `<option value="${type}">${shrubNames[type]}</option>`).join('')}
                  </select>
                  <select id="shrub-style" hidden>
                    ${shrubStyles.map(style => `<option value="${style}">${getShrubStyleDisplayLabel(style)}</option>`).join('')}
                  </select>
                </div>
              </details>
            </div>
          </details>
        </div>

        <!-- TAB 1: GEOMETRIA -->
        <div id="shrub-tab-geometry-group" class="tab-content-stack">
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Dimensões e Hastes</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('shrub-height', 'Altura (m)', 0.25, 3, 0.05, 0.92, 'height')}
              ${createNumberField('shrub-width', 'Largura (m)', 0.3, 4, 0.05, 1.18, 'width')}
              ${createNumberField('shrub-depth', 'Profundidade (m)', 0.3, 4, 0.05, 1.08, 'depth')}
              ${createNumberField('shrub-stemCount', 'Quantidade de hastes', 3, 16, 1, 9, 'stemCount')}
              ${createNumberField('shrub-irregularity', 'Irregularidade', 0, 1, 0.05, 0.4, 'irregularity')}
            </div>
          </details>

          <details id="shrub-botany-card" class="nature-card" open>
            <summary class="nature-card-head">
              <span>Ramificação Botânica</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('shrub-box-branchLevels', 'Níveis de ramificação', 1, 3, 1, 3, 'branchLevels')}
              ${createNumberField('shrub-box-branchAngle', 'Abertura dos ramos (°)', 20, 75, 1, 48, 'branchAngle')}
              ${createNumberField('shrub-box-baseSpread', 'Dispersão basal', 0.05, 0.45, 0.02, 0.19, 'baseSpread')}
              ${createNumberField('shrub-box-internode', 'Entrenó (m)', 0.015, 0.09, 0.005, 0.035, 'internode')}
              ${createNumberField('shrub-baseFill', 'Preenchimento basal', 0, 1, 0.05, 0.75, 'baseFill')}
            </div>
          </details>
        </div>

        <!-- TAB 2: COPA & FLORA -->
        <div id="shrub-tab-canopy-group" class="tab-content-stack">
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Folhagem e Volume</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('shrub-density', 'Densidade de folhas', 0, 1, 0.04, 0.96, 'density')}
              ${createNumberField('shrub-leafSize', 'Tamanho da folha (m)', 0.015, 0.35, 0.005, 0.072, 'leafSize')}
              ${createNumberField('shrub-box-leafWidthRatio', 'Largura relativa da folha', 0.35, 0.85, 0.02, 0.57, 'leafWidthRatio')}
              ${createNumberField('shrub-box-leafCurl', 'Curvatura foliar', 0, 1, 0.05, 0.4, 'leafCurl')}
              ${createNumberField('shrub-crownFill', 'Preenchimento da copa', 0, 1, 0.05, 0.65, 'crownFill')}
              <div class="two-col-selects">
                <label class="param-compact">
                  <span>Folhagem LOD</span>
                  <select id="shrub-foliage-mode">
                    <option value="hybrid">Híbrida (Sprays)</option>
                    <option value="individual">Folhas 3D</option>
                  </select>
                </label>
                <label class="param-compact">
                  <span>Tesselação</span>
                  <select id="shrub-detail">
                    <option value="adaptive">Adaptativa</option>
                    <option value="high">Alta</option>
                  </select>
                </label>
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Floração</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-compact">
                <span>Estágio</span>
                <select id="shrub-stage">
                  <option value="foliage">Folhagem</option>
                  <option value="bloom">Floração</option>
                  <option value="bare">Sem folhas</option>
                </select>
              </label>
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="shrub-bloom-flower-color">Cor das flores</label>
                  <div class="color-input-group">
                    <input id="shrub-bloom-flower-color" type="color" value="#e2297b" aria-label="Cor das flores">
                    <button id="shrub-bloom-flower-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderFlowerSwatches()}</div>
              </div>
              ${createNumberField('shrub-flowerDensity', 'Densidade floral', 0, 1, 0.05, 0.6, 'flowerDensity')}
              ${createNumberField('shrub-flowerSize', 'Tamanho floral (m)', 0.04, 0.3, 0.01, 0.12, 'flowerSize')}
            </div>
          </details>

          <details class="nature-card">
            <summary class="nature-card-head">
              <span>Simulação de Vento</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('shrub-wind-strength', 'Força do vento', 0, 1, 0.05, 0, 'windStrength')}
              ${createNumberField('shrub-wind-speed', 'Velocidade', 0, 3, 0.1, 1, 'windSpeed')}
              ${createNumberField('shrub-wind-direction', 'Direção (rad)', 0, 6.28, 0.1, 0.5, 'windDirection')}
            </div>
          </details>
        </div>

        <!-- TAB 3: APARÊNCIA -->
        <div id="shrub-tab-appearance-group" class="tab-content-stack">
          <div class="material-studio-launcher">
            <div class="ms-launcher-head">
              <div>
                <strong>Estúdio de Materiais PBR</strong>
                <p>Visualize Albedo, Normal, Roughness, AO e Height, envie suas próprias texturas ou baixe tudo em ZIP.</p>
              </div>
            </div>
            <div id="shrub-material-thumbs" class="ms-launcher-thumbs"></div>
            <div class="ms-launcher-actions">
              <button id="shrub-open-material-studio" type="button" class="flora-btn-primary">
                <i class="ph-bold ph-swatches" aria-hidden="true"></i>Abrir Estúdio de Materiais
              </button>
              <button id="shrub-quick-zip" type="button" class="flora-btn-secondary" title="Baixar todos os mapas PBR em ZIP">
                <i class="ph-bold ph-file-zip" aria-hidden="true"></i>ZIP
              </button>
            </div>
          </div>

          <fieldset id="shrub-style-options" class="tree-group" hidden></fieldset>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Paletas Botânicas</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="botanical-palette-grid">
                ${BOTANICAL_PALETTES.map(
                  palette => `<button type="button" class="botanical-palette-btn" data-botanical-palette="${palette.id}" title="${palette.description}">
                    <span class="botanical-palette-swatches" aria-hidden="true">
                      <span class="botanical-palette-dot" style="background:${palette.barkColor};"></span>
                      <span class="botanical-palette-dot" style="background:${palette.leafColor};"></span>
                      <span class="botanical-palette-dot" style="background:${palette.flowerColor};"></span>
                    </span>
                    <span class="botanical-palette-name">${palette.name}</span>
                  </button>`,
                ).join('')}
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Cores Botânicas</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="shrub-leaf-color">Folhagem</label>
                  <div class="color-input-group">
                    <input id="shrub-leaf-color" type="color" value="#4a7b2f">
                  </div>
                </div>
                <div class="color-swatch-row">${renderSwatches('leaf', SHRUB_LEAF_SWATCHES)}</div>
              </div>

              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="shrub-bark-color">Casca / Hastes</label>
                  <div class="color-input-group">
                    <input id="shrub-bark-color" type="color" value="#5a4332">
                    <button id="shrub-bark-color-clear" type="button" class="color-reset-btn">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderSwatches('bark', SHRUB_BARK_SWATCHES)}</div>
              </div>

              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="shrub-flower-color">Cor das flores</label>
                  <div class="color-input-group">
                    <input id="shrub-flower-color" type="color" value="#e2297b">
                    <button id="shrub-flower-color-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderFlowerSwatches()}</div>
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Superfície e Brilho</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('shrub-box-leafGloss', 'Brilho acetinado da folha', 0, 1, 0.05, 0.35, 'leafGloss')}
              ${createNumberField('shrub-surfaceRoughness', 'Rugosidade global', 0.15, 1, 0.02, 0.58, 'surfaceRoughness')}
              ${createNumberField('shrub-foliageTranslucency', 'Translucidez foliar', 0, 1, 0.05, 0.34, 'foliageTranslucency')}
            </div>
          </details>
        </div>

        <input id="shrub-import" type="file" accept="application/json" hidden>
      </form>
    </aside>
  </main>`;
}

export function mountShrubLab(root: HTMLElement): void {
  root.innerHTML = createShrubLabMarkup();

  const canvas = requireControl<HTMLCanvasElement>('shrub-canvas');
  const form = requireControl<HTMLFormElement>('shrub-form');
  const status = requireControl<HTMLElement>('shrub-status');
  const metrics = requireControl<HTMLElement>('tree-metrics');
  const activeSubtitle = requireControl<HTMLElement>('shrub-active-subtitle');
  const catalog = requireControl<HTMLElement>('shrub-catalog');
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const styleOptionsRoot = requireControl<HTMLFieldSetElement>('shrub-style-options');
  const styleLabel = inspector.ownerDocument.querySelector<HTMLElement>('[data-style-label]')!;
  const materialThumbsEl = requireControl<HTMLElement>('shrub-material-thumbs');
  const skeletonButton = requireControl<HTMLButtonElement>('shrub-skeleton');

  organizeNatureInspector(inspector, [
    { name: 'Modelos', icon: 'ph-plant', nodes: [requireControl('shrub-tab-models-group')] },
    { name: 'Geometria', icon: 'ph-cube', nodes: [requireControl('shrub-tab-geometry-group')] },
    { name: 'Copa & Flora', icon: 'ph-flower-lotus', nodes: [requireControl('shrub-tab-canopy-group')] },
    { name: 'Aparência', icon: 'ph-palette', nodes: [requireControl('shrub-tab-appearance-group')] },
  ]);

  const versionSelect = requireControl<HTMLSelectElement>('shrub-version');
  const typeSelect = requireControl<HTMLSelectElement>('shrub-type');
  const styleSelect = requireControl<HTMLSelectElement>('shrub-style');
  const stageSelect = requireControl<HTMLSelectElement>('shrub-stage');
  const foliageModeSelect = requireControl<HTMLSelectElement>('shrub-foliage-mode');
  const detailSelect = requireControl<HTMLSelectElement>('shrub-detail');
  const lodSelect = requireControl<HTMLSelectElement>('shrub-lod');
  const seedInput = requireControl<HTMLInputElement>('shrub-seed');
  const leafColorInput = requireControl<HTMLInputElement>('shrub-leaf-color');
  const barkColorInput = requireControl<HTMLInputElement>('shrub-bark-color');
  const flowerColorInput = requireControl<HTMLInputElement>('shrub-flower-color');
  const quickFlowerCard = requireControl<HTMLElement>('shrub-quick-flower-card');
  const quickFlowerColorInput = requireControl<HTMLInputElement>('shrub-quick-flower-color');
  const bloomFlowerColorInput = requireControl<HTMLInputElement>('shrub-bloom-flower-color');
  const quickFlowerClearBtn = requireControl<HTMLButtonElement>('shrub-quick-flower-clear');
  const bloomFlowerClearBtn = requireControl<HTMLButtonElement>('shrub-bloom-flower-clear');
  const appearanceFlowerClearBtn = requireControl<HTMLButtonElement>('shrub-flower-color-clear');

  const numberControl = (id: string) => requireControl<HTMLInputElement>(id);
  const styleControls = bindStyleControls(styleOptionsRoot);
  const syncSliders = bindNumericSliders(form);
  const locks = createParameterLockStore();
  attachParameterLocks(form, locks);

  const materialProvider = createShrubMaterialProvider();
  const overrides = new MaterialOverrideManager();

  let recipe = createBotanicalShrubRecipe('round', 'PC-SHRUB-003', 'stylized');
  let asset: ShrubAsset | undefined;
  let currentBundle: ShrubPbrBundle | undefined;
  let currentPacks: Partial<Record<MaterialSlotId, ProceduralSlotPack>> = {};
  let skeletonOnly = false;
  let hasCustomBarkColor = false;

  const history = createRecipeHistory<ShrubRecipe>(recipe);

  const viewport = createTreeViewport(canvas, () => {
    if (!asset) return;
    const meshCount = asset.metadata.materialSlots.length;
    const triText = Math.round(asset.triangles).toLocaleString('pt-BR');
    const sizeText = formatMeshEstimateKb(asset.triangles);
    metrics.textContent = `${triText} tris · ${meshCount} ${meshCount === 1 ? 'malha' : 'malhas'} · ${sizeText}`;
  });

  function disposeCurrentPacks(): void {
    for (const pack of Object.values(currentPacks)) pack?.dispose();
    currentPacks = {};
  }

  function applySkeletonVisibility(): void {
    asset?.group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      object.visible = !skeletonOnly || object.name === 'bark';
    });
  }

  function getActiveMaterialSnapshots(): StudioMaterialSnapshot[] {
    const slots: StudioMaterialSnapshot[] = [];
    const seen = new Set<MaterialSlotId>();
    const liveBySlot = new Map<MaterialSlotId, Three.MeshStandardMaterial>();

    asset?.group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const mat = Array.isArray(object.material) ? object.material[0] : object.material;
      const name = object.name.toLowerCase();
      let slotId: MaterialSlotId | undefined;
      if (name.includes('bark')) slotId = 'bark';
      else if (name.includes('foliage')) slotId = 'foliage';
      else if (name.includes('flower')) slotId = 'flowers';
      if (slotId && !seen.has(slotId)) {
        seen.add(slotId);
        if (mat instanceof Three.MeshStandardMaterial) liveBySlot.set(slotId, mat);
      }
    });

    if (seen.size === 0) {
      seen.add('bark');
      seen.add('foliage');
    }

    for (const slotId of seen) {
      const pixels =
        slotId === 'bark'
          ? currentBundle?.bark
          : slotId === 'foliage'
            ? currentBundle?.foliage
            : currentBundle?.flowers;
      slots.push({
        slotId,
        meta: MATERIAL_SLOT_META[slotId],
        pixels,
        liveMaterial: liveBySlot.get(slotId),
      });
    }
    return slots;
  }

  function renderMaterialLauncherThumbs(): void {
    const slots = getActiveMaterialSnapshots();
    materialThumbsEl.innerHTML = '';
    for (const slot of slots) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ms-mini-slot';
      const custom = overrides.getState(slot.slotId).customChannels.albedo;
      let thumbSrc = '';
      if (custom) thumbSrc = custom.previewDataUrl;
      else if (slot.pixels) thumbSrc = pixelChannelToCanvas(slot.pixels, 'albedo').toDataURL('image/png');
      btn.innerHTML = `
        <span class="ms-mini-swatch">${thumbSrc ? `<img src="${thumbSrc}" alt="">` : ''}</span>
        <span class="ms-mini-name">${slot.meta.label.split(' ')[0]}</span>
      `;
      btn.addEventListener('click', () => materialStudio.open(slot.slotId));
      materialThumbsEl.appendChild(btn);
    }
  }

  const materialStudio = createMaterialStudioModal({
    getAssetSlug: () => `flora-gen-shrub-${recipe.parameters.type}`,
    getAssetTitle: () => `${getShrubTitle(recipe)} · ${getShrubStyleDisplayLabel(recipe.style)}`,
    getSlots: getActiveMaterialSnapshots,
    overrides,
    onApplyLive: () => {
      if (!asset) return;
      overrides.applyToGroup(asset.group, currentPacks);
      renderMaterialLauncherThumbs();
      viewport.redraw();
    },
    onResolutionChange: () => {
      render(recipe, true, false);
    },
    onNotify: (msg, isErr) => setNatureStatus(status, msg, isErr),
  });

  async function downloadAllMaterialsZip(): Promise<void> {
    try {
      setNatureStatus(status, 'Gerando pacote ZIP de materiais PBR…');
      const zip = await buildMaterialsZipBundle(
        `flora-gen-shrub-${recipe.parameters.type}`,
        getActiveMaterialSnapshots(),
        overrides,
      );
      const name = `flora-gen-shrub-${recipe.parameters.type}-materiais-pbr.zip`;
      downloadBlob(name, new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' }));
      setNatureStatus(status, `Pacote PBR salvo (${name}).`);
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Falha ao gerar ZIP.', true);
    }
  }

  const archiveModal = createArchiveModal({
    onExportGlb: () => requireControl<HTMLButtonElement>('shrub-glb').click(),
    onExportObj: () => requireControl<HTMLButtonElement>('shrub-obj').click(),
    onExportJson: () => requireControl<HTMLButtonElement>('shrub-json').click(),
    onExportHtml: () => requireControl<HTMLButtonElement>('shrub-html').click(),
    onOpenMaterialStudio: () => materialStudio.open(),
    onDownloadAllMaterialsZip: () => void downloadAllMaterialsZip(),
    onTriggerImportFile: () => requireControl<HTMLInputElement>('shrub-import').click(),
    onImportJsonText: text => {
      try {
        const migrated = migrateAndParseShrubRecipe(JSON.parse(text) as unknown);
        render(migrated.recipe, false, true);
        setNatureStatus(status, formatMigrationStatus(migrated));
      } catch (error) {
        setNatureStatus(status, error instanceof Error ? error.message : 'JSON de receita inválido.', true);
      }
    },
  });

  const workspace = bindNatureWorkspace({
    viewport,
    onSelectShader: styleValue => {
      const nextStyle = styleValue as ShrubStyle;
      const version = recipe.generatorVersion === 2 && nextStyle !== 'stylized' ? 3 : recipe.generatorVersion;
      const nextRecipe = parseShrubRecipe({
        ...recipe,
        generatorVersion: version,
        style: nextStyle,
        foliageMode: version === 3 ? (supportsShrubSprays(nextStyle) ? recipe.foliageMode ?? 'hybrid' : 'individual') : undefined,
        botany: version === 3 ? (recipe.botany ?? recipe.boxwood ?? { ...boxwoodDefaults }) : undefined,
        boxwood: version === 2 ? (recipe.boxwood ?? { ...boxwoodDefaults }) : undefined,
      });
      render(nextRecipe, true, true);
    },
    onUndo: () => {
      const prev = history.undo();
      if (!prev) return;
      render(prev, true, false);
      setNatureStatus(status, 'Alteração desfeita.');
    },
    onRedo: () => {
      const next = history.redo();
      if (!next) return;
      render(next, true, false);
      setNatureStatus(status, 'Alteração refeita.');
    },
    onOpenMaterialStudio: () => materialStudio.open(),
    onOpenArchiveModal: () => archiveModal.open(),
  });

  function applyWindFromControls(): void {
    viewport.setWind(
      Number(numberControl('shrub-wind-strength').value),
      Number(numberControl('shrub-wind-speed').value),
      Number(numberControl('shrub-wind-direction').value),
    );
  }

  function syncForm(current: ShrubRecipe): void {
    const p = current.parameters;
    const version = current.generatorVersion;
    versionSelect.value = String(version);
    typeSelect.value = p.type;
    styleSelect.value = current.style;
    stageSelect.value = p.stage;
    lodSelect.value = String(current.lod);
    seedInput.value = current.seed;
    leafColorInput.value = p.leafColor;
    flowerColorInput.value = p.flowerColor;
    quickFlowerColorInput.value = p.flowerColor;
    bloomFlowerColorInput.value = p.flowerColor;
    quickFlowerCard.hidden = p.stage !== 'bloom';
    const activeFlowerLower = p.flowerColor.toLowerCase();
    for (const chip of form.querySelectorAll<HTMLButtonElement>('[data-swatch-group="flower"]')) {
      const isMatch = chip.dataset.swatchColor?.toLowerCase() === activeFlowerLower;
      chip.classList.toggle('is-active', isMatch);
      chip.setAttribute('aria-pressed', String(isMatch));
    }
    hasCustomBarkColor = Boolean(p.barkColor);
    if (p.barkColor) barkColorInput.value = p.barkColor;

    for (const [key] of shrubFields) {
      const input = document.getElementById(`shrub-${key}`) as HTMLInputElement | null;
      if (input) input.value = String(p[key]);
    }

    const bot = current.botany ?? current.boxwood ?? boxwoodDefaults;
    for (const [key] of boxwoodFields) {
      const input = document.getElementById(`shrub-box-${key}`) as HTMLInputElement | null;
      if (input) input.value = String(bot[key]);
    }

    numberControl('shrub-baseFill').value = String(current.refinement?.baseFill ?? shrubBaseFill[p.type]);
    numberControl('shrub-crownFill').value = String(current.refinement?.crownFill ?? 0.65);
    detailSelect.value = current.refinement?.detail ?? 'adaptive';
    foliageModeSelect.value = current.foliageMode ?? (supportsShrubSprays(current.style) ? 'hybrid' : 'individual');
    foliageModeSelect.disabled = !supportsShrubFoliageMode(version, current.style, 'hybrid');

    numberControl('shrub-surfaceRoughness').value = String(p.surfaceRoughness ?? 0.58);
    numberControl('shrub-foliageTranslucency').value = String(p.foliageTranslucency ?? 0.34);

    // Disable bloom option on V3 non-flowering species gracefully
    const bloomOpt = stageSelect.querySelector<HTMLOptionElement>('option[value="bloom"]');
    if (bloomOpt) {
      bloomOpt.disabled = version === 3 && p.type !== 'azalea' && p.type !== 'hydrangea';
    }

    styleControls.show(current.style, current.styleOptions);
    styleLabel.textContent = getShrubStyleDisplayLabel(current.style);
    activeSubtitle.textContent = `${getShrubTitle(current)} · ${getShrubStyleDisplayLabel(current.style)}`;

    const disabledStyles = new Set<string>();
    for (const style of shrubStyles) {
      if (!supportsShrubStyle(version, style, p.type, p.stage)) {
        disabledStyles.add(style);
      }
    }
    syncShaderPopoverSelection(current.style, disabledStyles);

    const activeModel = version === 2 ? 'boxwood-v2' : p.type;
    for (const button of catalog.querySelectorAll<HTMLButtonElement>('[data-model]')) {
      const isSelected = button.dataset.model === activeModel;
      button.classList.toggle('is-active', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }

    syncSliders();
  }

  function readRecipe(): ShrubRecipe {
    const version = Number(versionSelect.value) as ShrubGeneratorVersion;
    const type = typeSelect.value as ShrubType;
    const style = (version === 2 ? 'stylized' : styleSelect.value) as ShrubStyle;
    let stage = stageSelect.value as ShrubStage;
    if (version === 3 && stage === 'bloom' && type !== 'azalea' && type !== 'hydrangea') {
      stage = 'foliage';
    }
    if (version === 2 && stage === 'bloom') {
      stage = 'foliage';
    }

    const bot = { ...boxwoodDefaults };
    for (const [key] of boxwoodFields) {
      const input = document.getElementById(`shrub-box-${key}`) as HTMLInputElement | null;
      if (input) {
        bot[key] = key === 'branchLevels' ? Math.round(Number(input.value)) : Number(input.value);
      }
    }

    const density = Number(numberControl('shrub-density').value);
    const leafSize = Number(numberControl('shrub-leafSize').value);

    const parameters = {
      type: version === 2 ? 'round' : type,
      height: Number(numberControl('shrub-height').value),
      width: Number(numberControl('shrub-width').value),
      depth: Number(numberControl('shrub-depth').value),
      stemCount: Math.round(Number(numberControl('shrub-stemCount').value)),
      density: version === 1 ? Math.max(0.2, density) : density,
      leafSize: version === 1 ? Math.max(0.04, leafSize) : leafSize,
      irregularity: Number(numberControl('shrub-irregularity').value),
      flowerDensity: Number(numberControl('shrub-flowerDensity').value),
      flowerSize: Number(numberControl('shrub-flowerSize').value),
      flowerColor: flowerColorInput.value,
      leafColor: leafColorInput.value,
      ...(hasCustomBarkColor ? { barkColor: barkColorInput.value } : {}),
      surfaceRoughness: Number(numberControl('shrub-surfaceRoughness').value),
      foliageTranslucency: Number(numberControl('shrub-foliageTranslucency').value),
      stage,
    };

    const foliageMode: ShrubFoliageMode | undefined =
      version === 3
        ? supportsShrubFoliageMode(version, style, 'hybrid')
          ? (foliageModeSelect.value as ShrubFoliageMode)
          : 'individual'
        : undefined;

    return parseShrubRecipe({
      generatorId: 'shrub',
      generatorVersion: version,
      ...(version === 2 ? { boxwood: bot as BoxwoodOptions } : {}),
      ...(version === 3
        ? {
            botany: bot as BoxwoodOptions,
            foliageMode,
            refinement: {
              baseFill: Number(numberControl('shrub-baseFill').value),
              crownFill: Number(numberControl('shrub-crownFill').value),
              detail: detailSelect.value as 'adaptive' | 'high',
            },
          }
        : {}),
      category: 'vegetation',
      style,
      styleOptions: styleControls.read(),
      seed: seedInput.value.trim() || 'PC-SHRUB-003',
      lod: Number(lodSelect.value) as 0 | 1 | 2,
      parameters,
    });
  }

  const profiler = registerGlobalStageProfiler();

  function render(target: ShrubRecipe, preserveCamera = false, pushHistory = true): void {
    try {
      const scenario = `shrub:${target.parameters.type}:v${target.generatorVersion}:lod${target.lod}:${target.style}`;
      const validated = profiler.measure(scenario, 'validate', () => parseShrubRecipe(target));

      // FG-039: Update surface roughness live without rebuilding shrub geometry when colors are unchanged.
      const onlyRoughnessChanged =
        asset !== undefined
        && isAppearanceOnlyShrubChange(recipe, validated)
        && recipe.parameters.leafColor === validated.parameters.leafColor
        && recipe.parameters.barkColor === validated.parameters.barkColor
        && recipe.parameters.flowerColor === validated.parameters.flowerColor
        && recipe.parameters.foliageTranslucency === validated.parameters.foliageTranslucency
        && validated.parameters.surfaceRoughness !== undefined;

      if (asset && onlyRoughnessChanged) {
        const liveAsset = asset;
        const nextRoughness = validated.parameters.surfaceRoughness!;
        profiler.measure(scenario, 'appearance-only', () => {
          overrides.refreshProceduralMaterialsLive(liveAsset.group, currentPacks, {
            bark: nextRoughness,
            foliage: nextRoughness,
            flowers: nextRoughness,
          });
          recipe = validated;
          syncForm(recipe);
          viewport.redraw();
          if (pushHistory) history.push(recipe);
          workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
        });
        return;
      }

      const next = profiler.measure(scenario, 'geometry', () =>
        generateShrubAsset(validated, materialProvider),
      );
      const bundle = profiler.measure(scenario, 'materials', () =>
        createShrubPbrBundle(validated, overrides.getResolution()),
      );

      disposeCurrentPacks();
      currentBundle = bundle;
      currentPacks = {
        bark: createPbrTexturePack('bark', bundle.bark, true),
        foliage: createPbrTexturePack('foliage', bundle.foliage, false),
        flowers: createPbrTexturePack('flowers', bundle.flowers, false),
      };

      overrides.applyToGroup(next.group, currentPacks);

      recipe = validated;
      asset = next;
      applySkeletonVisibility();
      viewport.setAsset(next, preserveCamera);
      syncForm(recipe);
      renderMaterialLauncherThumbs();
      if (materialStudio.isOpen()) materialStudio.refresh();

      if (pushHistory) history.push(recipe);
      workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Parâmetros de arbusto inválidos.', true);
    }
  }

  const live = bindLiveVegetation(
    form,
    () => {
      try {
        render(readRecipe(), true, true);
      } catch (error) {
        setNatureStatus(status, error instanceof Error ? error.message : 'Parâmetros inválidos.', true);
      }
    },
    target => target.id.startsWith('shrub-wind-'),
  );

  for (const id of ['shrub-wind-strength', 'shrub-wind-speed', 'shrub-wind-direction']) {
    const input = numberControl(id);
    input.addEventListener('input', applyWindFromControls);
    input.addEventListener('change', applyWindFromControls);
  }

  function syncShrubFlowerInputs(hex: string): void {
    flowerColorInput.value = hex;
    quickFlowerColorInput.value = hex;
    bloomFlowerColorInput.value = hex;
  }

  function resetShrubFlowerColor(): void {
    const defaultHex = createBotanicalShrubRecipe(recipe.parameters.type, recipe.seed, recipe.style).parameters.flowerColor;
    syncShrubFlowerInputs(defaultHex);
    render(readRecipe(), true, true);
  }

  barkColorInput.addEventListener('input', () => {
    hasCustomBarkColor = true;
  });

  for (const input of [flowerColorInput, quickFlowerColorInput, bloomFlowerColorInput]) {
    input.addEventListener('input', () => {
      syncShrubFlowerInputs(input.value);
    });
  }

  requireControl<HTMLButtonElement>('shrub-bark-color-clear').addEventListener('click', () => {
    hasCustomBarkColor = false;
    render(readRecipe(), true, true);
  });
  quickFlowerClearBtn.addEventListener('click', resetShrubFlowerColor);
  bloomFlowerClearBtn.addEventListener('click', resetShrubFlowerColor);
  appearanceFlowerClearBtn.addEventListener('click', resetShrubFlowerColor);

  form.addEventListener('click', event => {
    const paletteBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-botanical-palette]');
    if (paletteBtn?.dataset.botanicalPalette) {
      const palette = findBotanicalPalette(paletteBtn.dataset.botanicalPalette);
      if (!palette) return;
      hasCustomBarkColor = true;
      leafColorInput.value = palette.leafColor;
      barkColorInput.value = palette.barkColor;
      syncShrubFlowerInputs(palette.flowerColor);
      numberControl('shrub-surfaceRoughness').value = String(palette.surfaceRoughness);
      render(applyPaletteToShrubRecipe(recipe, palette), true, true);
      setNatureStatus(status, `Paleta "${palette.name}" aplicada ao arbusto.`);
      return;
    }

    const swatch = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-swatch-group]');
    if (!swatch) return;
    const hex = swatch.dataset.swatchColor!;
    const group = swatch.dataset.swatchGroup;
    if (group === 'leaf') leafColorInput.value = hex;
    else if (group === 'bark') {
      hasCustomBarkColor = true;
      barkColorInput.value = hex;
    } else if (group === 'flower') syncShrubFlowerInputs(hex);
    render(readRecipe(), true, true);
  });

  catalog.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-model]');
    const selection = button?.dataset.model;
    if (!selection) return;
    hasCustomBarkColor = false;
    if (selection === 'boxwood-v2') {
      render(createBoxwoodRecipe(recipe.seed), false, true);
      return;
    }
    const type = selection as ShrubType;
    const nextStyle = recipe.generatorVersion === 2 ? 'stylized' : recipe.style;
    const next = createBotanicalShrubRecipe(type, recipe.seed, nextStyle);
    render(next, false, true);
  });

  requireControl<HTMLButtonElement>('shrub-seed-dice').addEventListener('click', () => {
    seedInput.value = generateNatureSeed('SHRUB');
    render(readRecipe(), true, true);
  });

  requireControl<HTMLButtonElement>('shrub-randomize').addEventListener('click', () => {
    const rand = (min: number, max: number, decimals = 2) =>
      Number((min + Math.random() * (max - min)).toFixed(decimals));
    const p = recipe.parameters;
    const nextRecipe: ShrubRecipe = {
      ...recipe,
      seed: generateNatureSeed('SHRUB'),
      parameters: {
        ...p,
        height: locks.isLocked('height') ? p.height : rand(0.45, 1.65, 2),
        width: locks.isLocked('width') ? p.width : rand(0.8, 2.0, 2),
        depth: locks.isLocked('depth') ? p.depth : rand(0.75, 1.65, 2),
        stemCount: locks.isLocked('stemCount') ? p.stemCount : Math.round(rand(5, 13, 0)),
        density: locks.isLocked('density') ? p.density : rand(0.7, 1, 2),
        irregularity: locks.isLocked('irregularity') ? p.irregularity : rand(0.15, 0.72, 2),
      },
    };
    render(nextRecipe, true, true);
  });

  requireControl<HTMLButtonElement>('shrub-reset').addEventListener('click', () => {
    hasCustomBarkColor = false;
    overrides.resetAll();
    locks.clear();
    for (const btn of form.querySelectorAll<HTMLButtonElement>('.param-lock-btn.is-locked')) {
      btn.classList.remove('is-locked');
      btn.setAttribute('aria-pressed', 'false');
      const icon = btn.querySelector('i');
      if (icon) icon.className = 'ph-bold ph-lock-simple-open';
    }
    render(createBotanicalShrubRecipe('round', 'PC-SHRUB-003', 'stylized'), false, true);
    setNatureStatus(status, 'Parâmetros e materiais restaurados.');
  });

  bindNatureCameraTools(viewport);
  skeletonButton.addEventListener('click', () => {
    skeletonOnly = !skeletonOnly;
    skeletonButton.setAttribute('aria-pressed', String(skeletonOnly));
    applySkeletonVisibility();
    viewport.redraw();
  });

  requireControl<HTMLButtonElement>('shrub-open-material-studio').addEventListener('click', () => materialStudio.open());
  requireControl<HTMLButtonElement>('shrub-quick-zip').addEventListener('click', () => void downloadAllMaterialsZip());
  requireControl<HTMLButtonElement>('shrub-download-all-materials').addEventListener('click', () => void downloadAllMaterialsZip());

  bindNatureExports({
    prefix: 'shrub',
    title: 'Arbusto',
    getAsset: () => asset,
    getRecipe: () => recipe,
    beforeExport: () => live.flush(),
    onStatus: (message, isError) => setNatureStatus(status, message, isError),
  });
  bindRecipeImport(
    requireControl<HTMLInputElement>('shrub-import'),
    migrateAndParseShrubRecipe,
    imported => {
      render(imported.recipe, false, true);
      setNatureStatus(status, formatMigrationStatus(imported));
    },
    message => setNatureStatus(status, message, true),
  );

  const disposeThumbnails = bindPresetThumbnails(
    [...catalog.querySelectorAll<HTMLButtonElement>('[data-model]')].map(button => {
      const modelKey = button.dataset.model!;
      const previewRecipe: ShrubRecipe =
        modelKey === 'boxwood-v2'
          ? { ...createBoxwoodRecipe(`THUMB-${modelKey}`), lod: 1 }
          : { ...createBotanicalShrubRecipe(modelKey as ShrubType, `THUMB-${modelKey}`, 'stylized'), lod: 1 };
      return {
        key: `shrub:v5:${modelKey}`,
        button,
        generate: () => generateShrubAsset(previewRecipe, materialProvider),
      };
    }),
  );

  void shrubStages;
  void createShrubRecipe;

  window.addEventListener(
    'pagehide',
    event => {
      if (!event.persisted) {
        disposeThumbnails();
        disposeCurrentPacks();
        overrides.dispose();
        materialStudio.dispose();
        archiveModal.dispose();
        viewport.dispose();
      }
    },
    { once: true },
  );

  render(recipe, false, false);
  history.reset(recipe);
  workspace.updateHistoryButtons(false, false);
}

export function startShrubLab(): void {
  mountShrubLab(document.body);
}
