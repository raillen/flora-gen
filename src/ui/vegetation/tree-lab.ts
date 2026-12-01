import * as Three from 'three';
import { downloadBlob } from '../../export/download';
import { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { VegetationTextureFactory, VegetationTextureKind } from '../../generators/vegetation/deciduous-tree';
import { createParameterLockStore, createRecipeHistory } from '../../model/assets/history';
import {
  bloomStages,
  crownDefaultsV9,
  crownShapes,
  createTreeRecipe,
  flowerDefaultsV5,
  flowerModels,
  fusionDefaultsV8,
  materialDefaultsV10,
  ornamentalPresets,
  parseTreeRecipe,
  treeAges,
  treeHealthStates,
  treePresets,
  treeSeasons,
  vegetationDefaults,
  woodDefaultsV7,
} from '../../model/assets/tree';
import type {
  BloomStage,
  CrownShape,
  FlowerModel,
  OrnamentalPreset,
  TreeAge,
  TreeGeneratorVersion,
  TreeHealth,
  TreeParameters,
  TreeRecipe,
  TreeSeason,
  TreeSpecies,
} from '../../model/assets/tree';
import { supportsTreeStyle } from '../../model/assets/compatibility';
import { styleNames, treeStyles } from '../../model/assets/vegetation-style';
import type { TreeStyle } from '../../model/assets/vegetation-style';
import { createTreePbrBundle } from '../../rendering/vegetation/botanical-textures-v4';
import type { TreePbrBundle } from '../../rendering/vegetation/botanical-textures-v4';
import {
  buildMaterialsZipBundle,
  createPbrTexturePack,
  MATERIAL_SLOT_META,
  MaterialOverrideManager,
  pixelChannelToCanvas,
} from '../../rendering/vegetation/material-overrides';
import type { MaterialSlotId, ProceduralSlotPack, StudioMaterialSnapshot } from '../../rendering/vegetation/material-overrides';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import {
  createArtMaterial,
  disposePlantMaterial,
  materialOnlyEdit,
  refreshArtMaterials,
} from '../../rendering/vegetation/vegetation-style-material';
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

type TreeAsset = ReturnType<typeof generateDeciduousTree>;

const TREE_SHADER_ITEMS: readonly ShaderOptionItem[] = [
  { value: 'faceted', label: 'PBR Estúdio', description: 'Casca PBR, folhas botânicas com normais e translucidez' },
  { value: 'cartoon', label: 'Cartoon Cozy', description: 'Volumes lobados suaves e estética estilizada' },
  { value: 'low-poly', label: 'Low-Poly Facetado', description: 'Planos geométricos marcados com sombreamento flat' },
  { value: 'hand-painted', label: 'Pintado à Mão', description: 'Pinceladas direcionais com relevo de tela' },
  { value: 'toon', label: 'Toon Fantasia', description: 'Sombreamento cel-shaded em faixas nítidas' },
  { value: 'voxel', label: 'Voxel', description: 'Blocos cúbicos quantizados com paleta reduzida' },
  { value: 'retro-ps1', label: 'Retrô PS1', description: 'Vértices em grade e textura com dithering clássico' },
];

const MODEL_CARDS = [
  ['oak', 'Carvalho'],
  ['willow', 'Salgueiro'],
  ['maple', 'Bordo'],
  ['birch', 'Bétula'],
  ['ipe-yellow', 'Ipê-amarelo'],
  ['ipe-pink', 'Ipê-rosa'],
  ['ipe-purple', 'Ipê-roxo'],
  ['ipe-white', 'Ipê-branco'],
] as const;

const LEAF_SWATCHES = ['#3b6b28', '#528534', '#6fa03b', '#96a83a', '#c96f24', '#b8351e'] as const;
const BARK_SWATCHES = ['#544030', '#44362c', '#6b5c4d', '#7c654d', '#d8d0c1', '#38302b'] as const;
const FLOWER_SWATCHES = ['#f2c21a', '#e86ea5', '#9c58cc', '#f7f3e8', '#f08249', '#e34b62'] as const;

function modelArtSvg(id: string): string {
  const canopies: Record<string, [string, string]> = {
    oak: ['#3d702c', '#5b923e'],
    willow: ['#4f7c3c', '#74a052'],
    maple: ['#b84c24', '#e0892c'],
    birch: ['#588c3a', '#87b852'],
    'ipe-yellow': ['#d99b18', '#f5ce38'],
    'ipe-pink': ['#c95389', '#ef91bc'],
    'ipe-purple': ['#7c46a8', '#b57ae0'],
    'ipe-white': ['#d8d0bc', '#f8f5ec'],
  };
  const [deep, light] = canopies[id] ?? ['#3d702c', '#5b923e'];
  const trunk = id === 'birch' ? '#dcd5c6' : '#5e4736';
  return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
    <rect width="120" height="72" rx="8" fill="#eef3f8"/>
    <path d="M56 64 L58 40 L62 40 L64 64 Z" fill="${trunk}"/>
    <circle cx="46" cy="34" r="14" fill="${deep}"/>
    <circle cx="74" cy="34" r="13" fill="${deep}"/>
    <circle cx="60" cy="24" r="16" fill="${light}"/>
  </svg>`;
}

function getTreeStyleDisplayLabel(style: TreeStyle): string {
  return style === 'faceted' ? 'PBR Estúdio' : styleNames[style];
}

function getTreeModelTitle(recipe: TreeRecipe): string {
  const key = recipe.parameters.ornamental ?? recipe.parameters.species;
  const entry = MODEL_CARDS.find(([id]) => id === key);
  return entry ? entry[1] : 'Carvalho';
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

function createTreeLabMarkup(): string {
  const catalogButtons = MODEL_CARDS.map(
    ([id, name]) =>
      `<button type="button" class="nature-preset-card" data-model="${id}">${modelArtSvg(id)}<span>${name}</span></button>`,
  ).join('');

  const renderSwatches = (group: string, colors: readonly string[]) =>
    colors
      .map(
        hex =>
          `<button type="button" class="color-swatch-chip" data-swatch-group="${group}" data-swatch-color="${hex}" style="background:${hex};" title="${hex}" aria-label="Selecionar cor ${hex}"></button>`,
      )
      .join('');

  return `<main class="tree-lab">
    <section class="tree-stage">
      <div class="viewport-hud">
        ${createNatureHeaderMarkup()}
        <div class="viewport-controls">
          ${createNatureCategoryMarkup('trees')}
          ${createShaderPopoverMarkup('PBR Estúdio', TREE_SHADER_ITEMS)}
          ${createNatureInspectorOpenMarkup()}
        </div>
      </div>

      <p id="tree-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

      <canvas id="tree-canvas" tabindex="0" aria-label="Visualização 3D interativa da árvore"></canvas>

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
          <button id="tree-focus-flowers" type="button" class="viewport-tool" title="Focar flores" aria-label="Focar flores"><i class="ph-bold ph-flower-lotus" aria-hidden="true"></i></button>
          <button id="tree-focus-wood" type="button" class="viewport-tool" title="Focar tronco e raízes" aria-label="Focar tronco e raízes"><i class="ph-bold ph-tree" aria-hidden="true"></i></button>
        </div>

        <div class="viewport-actions">
          <button id="tree-randomize" type="button" class="studio-button" title="Gerar variação aleatória nos parâmetros destravados">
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
              <button id="tree-glb" type="button"><i class="ph-bold ph-cube" aria-hidden="true"></i>Exportar GLB 2.0 (.glb)</button>
              <button id="tree-obj" type="button"><i class="ph-bold ph-export" aria-hidden="true"></i>Exportar OBJ (.obj)</button>
              <button id="tree-json" type="button"><i class="ph-bold ph-code" aria-hidden="true"></i>Salvar Receita (.json)</button>
              <button id="tree-html" type="button"><i class="ph-bold ph-globe" aria-hidden="true"></i>Viewer 3D (.html)</button>
              <div class="dropdown-divider"></div>
              <button type="button" data-menu-action="material-studio"><i class="ph-bold ph-swatches" aria-hidden="true"></i>Estúdio de Materiais PBR…</button>
              <button id="tree-download-all-materials" type="button"><i class="ph-bold ph-file-zip" aria-hidden="true"></i>Baixar todos os materiais (.zip)</button>
              <button type="button" data-menu-action="archive-modal"><i class="ph-bold ph-folder-open" aria-hidden="true"></i>Central de arquivos e importar…</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    ${createNatureInspectorBackdropMarkup()}
    <aside id="nature-inspector" class="tree-panel" aria-label="Personalização de árvores">
      <div class="nature-inspector-head">
        <div class="nature-head-copy">
          <p class="nature-eyebrow">FLORA GEN · ÁRVORES</p>
          <h1>Personalização</h1>
          <p id="tree-active-subtitle" class="nature-subtitle">Carvalho · PBR Estúdio</p>
        </div>
        <div class="nature-head-actions">
          <button id="tree-reset" type="button" class="inspector-reset-btn" title="Restaurar preset padrão">
            <i class="ph-bold ph-arrow-counter-clockwise" aria-hidden="true"></i><span>Restaurar</span>
          </button>
          ${createNatureInspectorCloseMarkup()}
        </div>
      </div>

      <form id="tree-form" class="tree-form">
        <!-- TAB 0: MODELOS -->
        <div id="tree-tab-models-group" class="tab-content-stack">
          <div id="tree-catalog" class="nature-catalog" role="group" aria-label="Modelos de árvores">${catalogButtons}</div>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Semente e Qualidade (LOD)</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="seed-row">
                <label class="param-compact">
                  <span>Semente (Seed)</span>
                  <input id="tree-seed" type="text" value="PC-OAK-001" maxlength="64">
                </label>
                <button id="tree-seed-dice" type="button" class="seed-dice-btn" title="Nova seed aleatória" aria-label="Gerar nova seed">
                  <i class="ph-bold ph-dice-five" aria-hidden="true"></i>
                </button>
              </div>
              <label class="param-compact">
                <span>Nível de detalhe (LOD)</span>
                <select id="tree-lod">
                  <option value="0">LOD 0 · Alto detalhe</option>
                  <option value="1">LOD 1 · Balanceado</option>
                  <option value="2">LOD 2 · Leve (distância)</option>
                </select>
              </label>
              <label class="param-compact">
                <span>Forma vegetal</span>
                <select id="tree-form-kind">
                  <option value="tree">Árvore completa</option>
                  <option value="shrub">Forma arbustiva</option>
                </select>
              </label>
              <details class="nature-sub-details">
                <summary>Avançado · Versão do motor</summary>
                <div class="nature-sub-body">
                  <label class="param-compact">
                    <span>Gerador</span>
                    <select id="tree-version">
                      <option value="10" selected>V10 · PBR completo + translucidez</option>
                      <option value="9">V9 · Copa estruturada</option>
                      <option value="8">V8 · Fusão implícita de madeira</option>
                      <option value="7">V7 · Casca celular orgânica</option>
                      <option value="6">V6 · Atlas floral baked</option>
                      <option value="5">V5 · Corolas 3D</option>
                      <option value="4">V4 · Ornamental / Ipês</option>
                      <option value="3">V3 · Sprays RGBA</option>
                      <option value="2">V2 · Low-poly clássico</option>
                      <option value="1">V1 · Legado</option>
                    </select>
                  </label>
                  <select id="tree-style" hidden>
                    ${treeStyles.map(style => `<option value="${style}">${getTreeStyleDisplayLabel(style)}</option>`).join('')}
                  </select>
                  <select id="tree-species" hidden>
                    <option value="oak">Carvalho</option>
                    <option value="willow">Salgueiro</option>
                    <option value="maple">Bordo</option>
                    <option value="birch">Bétula</option>
                  </select>
                  <select id="tree-ornamental" hidden>
                    <option value="">Nenhum</option>
                    <option value="ipe-yellow">Ipê-amarelo</option>
                    <option value="ipe-pink">Ipê-rosa</option>
                    <option value="ipe-purple">Ipê-roxo</option>
                    <option value="ipe-white">Ipê-branco</option>
                  </select>
                </div>
              </details>
            </div>
          </details>
        </div>

        <!-- TAB 1: GEOMETRIA -->
        <div id="tree-tab-geometry-group" class="tab-content-stack">
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Dimensões e Tronco</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-compact">
                <span>Idade da árvore</span>
                <select id="tree-age">
                  <option value="young">Jovem</option>
                  <option value="adult" selected>Adulta</option>
                  <option value="old">Madura / Antiga</option>
                </select>
              </label>
              ${createNumberField('tree-height', 'Altura (m)', 1.5, 12, 0.1, 5.2, 'height')}
              ${createNumberField('tree-trunkRadius', 'Raio do tronco (m)', 0.06, 0.9, 0.01, 0.32, 'trunkRadius')}
              ${createNumberField('tree-curvature', 'Curvatura do tronco', 0, 1, 0.05, 0.26, 'curvature')}
              ${createNumberField('tree-rootExposure', 'Exposição das raízes', 0, 1, 0.05, 0.65, 'rootExposure')}
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Arquitetura dos Ramos</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('tree-density', 'Densidade de ramificação', 0.2, 1, 0.05, 0.82, 'density')}
              ${createNumberField('tree-branchStart', 'Altura inicial dos ramos', 0.15, 0.7, 0.02, 0.32, 'branchStart')}
              ${createNumberField('tree-branchSpread', 'Abertura dos ramos', 0.55, 1.5, 0.05, 1, 'branchSpread')}
              ${createNumberField('tree-branchVariation', 'Variação orgânica', 0, 1, 0.05, 0.65, 'branchVariation')}
              ${createNumberField('tree-asymmetry', 'Assimetria natural', 0, 1, 0.05, 0.3, 'asymmetry')}
            </div>
          </details>

          <details id="tree-roots-card" class="nature-card">
            <summary class="nature-card-head">
              <span>Raízes e Fusão Lenhosa</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('tree-rootFlare', 'Contraforte basal', 0, 1.4, 0.05, 0.65, 'rootFlare')}
              ${createNumberField('tree-rootCount', 'Número de raízes', 3, 9, 1, 6, 'rootCount')}
              ${createNumberField('tree-rootLength', 'Alcance das raízes', 1, 6, 0.1, 3.2, 'rootLength')}
              ${createNumberField('tree-woodTwist', 'Torção do tronco', 0, 1, 0.05, 0.35, 'woodTwist')}
              ${createNumberField('tree-junctionBlend', 'Suavidade das junções', 0, 1, 0.05, 0.55, 'junctionBlend')}
              ${createNumberField('tree-woodResolution', 'Resolução da malha', 48, 112, 4, 88, 'woodResolution')}
            </div>
          </details>
        </div>

        <!-- TAB 2: COPA & FLORA -->
        <div id="tree-tab-canopy-group" class="tab-content-stack">
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Copa e Folhagem</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="two-col-selects">
                <label class="param-compact">
                  <span>Estação</span>
                  <select id="tree-season">
                    <option value="spring">Primavera</option>
                    <option value="summer" selected>Verão</option>
                    <option value="autumn">Outono</option>
                    <option value="winter">Inverno</option>
                  </select>
                </label>
                <label class="param-compact">
                  <span>Saúde</span>
                  <select id="tree-health">
                    <option value="healthy" selected>Saudável</option>
                    <option value="dry">Seca</option>
                    <option value="dead">Morta</option>
                  </select>
                </label>
              </div>
              <label class="param-compact">
                <span>Silhueta da copa</span>
                <select id="tree-crownShape">
                  <option value="natural">Natural</option>
                  <option value="rounded">Arredondada</option>
                  <option value="columnar">Colunar</option>
                  <option value="open">Aberta</option>
                  <option value="spreading">Espraiada</option>
                </select>
              </label>
              ${createNumberField('tree-crownWidth', 'Largura da copa', 0.45, 1.5, 0.05, 1, 'crownWidth')}
              ${createNumberField('tree-leafDensity', 'Densidade de folhas', 0, 1, 0.05, 1, 'leafDensity')}
              ${createNumberField('tree-leafScale', 'Escala das folhas', 0.45, 1.7, 0.05, 1, 'leafScale')}
              ${createNumberField('tree-crownFill', 'Preenchimento interno', 0, 1, 0.05, 0.65, 'crownFill')}
              ${createNumberField('tree-crownLobes', 'Lobos da copa', 2, 9, 1, 5, 'crownLobes')}
              ${createNumberField('tree-crownDepth', 'Altura dos lobos', 0.55, 1.5, 0.05, 1, 'crownDepth')}
              ${createNumberField('tree-crownGap', 'Aberturas na copa', 0, 1, 0.05, 0.3, 'crownGap')}
            </div>
          </details>

          <details id="tree-flowers-card" class="nature-card" open>
            <summary class="nature-card-head">
              <span>Floração e Cachos</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="two-col-selects">
                <label class="param-compact">
                  <span>Estágio</span>
                  <select id="tree-bloomStage">
                    <option value="foliage">Folhagem</option>
                    <option value="buds">Botões</option>
                    <option value="bloom">Floração cheia</option>
                    <option value="fading">Final</option>
                    <option value="bare">Sem folhas</option>
                  </select>
                </label>
                <label class="param-compact">
                  <span>Geometria floral</span>
                  <select id="tree-flowerModel">
                    <option value="hybrid">Híbrido (3D + Atlas)</option>
                    <option value="baked">Cachos Baked</option>
                    <option value="corolla">Corolas 3D</option>
                    <option value="cards">Cards leves</option>
                  </select>
                </label>
              </div>
              ${createNumberField('tree-flowerDensity', 'Densidade floral', 0, 1, 0.05, 0.85, 'flowerDensity')}
              ${createNumberField('tree-flowerScale', 'Escala das flores', 0.5, 1.6, 0.05, 1, 'flowerScale')}
              ${createNumberField('tree-corollaFraction', 'Fração de corolas 3D', 0, 1, 0.05, 0.3, 'corollaFraction')}
              <details class="nature-sub-details">
                <summary>Detalhes botânicos dos cachos</summary>
                <div class="nature-sub-body">
                  ${createNumberField('tree-flowerDiameter', 'Diâmetro da flor (m)', 0.04, 0.25, 0.01, 0.12, 'flowerDiameter')}
                  ${createNumberField('tree-flowersPerCluster', 'Flores por cacho', 3, 18, 1, 8, 'flowersPerCluster')}
                  ${createNumberField('tree-clusterSpread', 'Raio do cacho (m)', 0.05, 0.6, 0.02, 0.28, 'clusterSpread')}
                  ${createNumberField('tree-clusterDepth', 'Profundidade do cacho', 0.3, 1.5, 0.05, 0.8, 'clusterDepth')}
                  ${createNumberField('tree-bloomOpening', 'Abertura das pétalas', 0.15, 1.2, 0.05, 0.86, 'bloomOpening')}
                  ${createNumberField('tree-tubeRatio', 'Alongamento tubular', 0.5, 1.8, 0.05, 1, 'tubeRatio')}
                  ${createNumberField('tree-petalRuffle', 'Ondulação da borda', 0, 0.25, 0.01, 0.1, 'petalRuffle')}
                  ${createNumberField('tree-cardBend', 'Curvatura do card', 0, 0.4, 0.02, 0.16, 'cardBend')}
                </div>
              </details>
            </div>
          </details>

          <details class="nature-card">
            <summary class="nature-card-head">
              <span>Simulação de Vento</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('tree-wind-strength', 'Força do vento', 0, 1, 0.05, 0, 'windStrength')}
              ${createNumberField('tree-wind-speed', 'Velocidade', 0, 3, 0.1, 1, 'windSpeed')}
              ${createNumberField('tree-wind-direction', 'Direção (rad)', 0, 6.28, 0.1, 0.5, 'windDirection')}
            </div>
          </details>
        </div>

        <!-- TAB 3: APARÊNCIA -->
        <div id="tree-tab-appearance-group" class="tab-content-stack">
          <div class="material-studio-launcher">
            <div class="ms-launcher-head">
              <div>
                <strong>Estúdio de Materiais PBR</strong>
                <p>Visualize Albedo, Normal, Roughness, AO e Height, envie suas próprias texturas ou baixe tudo em ZIP.</p>
              </div>
            </div>
            <div id="tree-material-thumbs" class="ms-launcher-thumbs"></div>
            <div class="ms-launcher-actions">
              <button id="tree-open-material-studio" type="button" class="flora-btn-primary">
                <i class="ph-bold ph-swatches" aria-hidden="true"></i>Abrir Estúdio de Materiais
              </button>
              <button id="tree-quick-zip" type="button" class="flora-btn-secondary" title="Baixar todos os mapas PBR em ZIP">
                <i class="ph-bold ph-file-zip" aria-hidden="true"></i>ZIP
              </button>
            </div>
          </div>

          <fieldset id="tree-style-options" class="tree-group" hidden></fieldset>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Cores Botânicas</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-leaf-color">Folhagem</label>
                  <div class="color-input-group">
                    <input id="tree-leaf-color" type="color" value="#487c2f">
                    <button id="tree-leaf-color-clear" type="button" class="color-reset-btn" title="Voltar à cor natural da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderSwatches('leaf', LEAF_SWATCHES)}</div>
              </div>

              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-bark-color">Casca / Tronco</label>
                  <div class="color-input-group">
                    <input id="tree-bark-color" type="color" value="#544030">
                    <button id="tree-bark-color-clear" type="button" class="color-reset-btn" title="Voltar à casca natural da espécie">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderSwatches('bark', BARK_SWATCHES)}</div>
              </div>

              <div class="color-param-block">
                <div class="color-param-row">
                  <label for="tree-flower-color">Flores</label>
                  <div class="color-input-group">
                    <input id="tree-flower-color" type="color" value="#f2c21a">
                    <button id="tree-flower-color-clear" type="button" class="color-reset-btn" title="Voltar à cor padrão">Natural</button>
                  </div>
                </div>
                <div class="color-swatch-row">${renderSwatches('flower', FLOWER_SWATCHES)}</div>
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Superfície, Casca e Luz</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              ${createNumberField('tree-surfaceRoughness', 'Rugosidade global', 0.15, 1, 0.02, 0.68, 'surfaceRoughness')}
              ${createNumberField('tree-leafTransmission', 'Translucidez foliar', 0, 1, 0.05, 0.34, 'leafTransmission')}
              ${createNumberField('tree-flowerTransmission', 'Translucidez floral', 0, 1, 0.05, 0.48, 'flowerTransmission')}
              ${createNumberField('tree-barkRelief', 'Relevo da casca', 0, 1, 0.05, 0.8, 'barkRelief')}
              ${createNumberField('tree-barkScale', 'Escala da casca', 0.5, 3, 0.1, 1.4, 'barkScale')}
              ${createNumberField('tree-barkFissures', 'Fissuras da casca', 0, 1, 0.05, 0.75, 'barkFissures')}
              ${createNumberField('tree-barkFibers', 'Fibras lenhosas', 0, 1, 0.05, 0.65, 'barkFibers')}
              ${createNumberField('tree-barkWeathering', 'Intemperismo', 0, 1, 0.05, 0.45, 'barkWeathering')}
              ${createNumberField('tree-moss', 'Musgo', 0, 1, 0.05, 0.15, 'moss')}
              ${createNumberField('tree-lichen', 'Líquen', 0, 1, 0.05, 0.15, 'lichen')}
            </div>
          </details>
        </div>

        <input id="tree-import" type="file" accept="application/json" hidden>
      </form>
    </aside>
  </main>`;
}

export function mountTreeLab(root: HTMLElement): void {
  root.innerHTML = createTreeLabMarkup();

  const canvas = requireControl<HTMLCanvasElement>('tree-canvas');
  const form = requireControl<HTMLFormElement>('tree-form');
  const status = requireControl<HTMLElement>('tree-status');
  const metrics = requireControl<HTMLElement>('tree-metrics');
  const activeSubtitle = requireControl<HTMLElement>('tree-active-subtitle');
  const catalog = requireControl<HTMLElement>('tree-catalog');
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const styleOptionsRoot = requireControl<HTMLFieldSetElement>('tree-style-options');
  const styleLabel = inspector.ownerDocument.querySelector<HTMLElement>('[data-style-label]')!;
  const materialThumbsEl = requireControl<HTMLElement>('tree-material-thumbs');

  organizeNatureInspector(inspector, [
    { name: 'Modelos', icon: 'ph-tree', nodes: [requireControl('tree-tab-models-group')] },
    { name: 'Geometria', icon: 'ph-cube', nodes: [requireControl('tree-tab-geometry-group')] },
    { name: 'Copa & Flora', icon: 'ph-flower-lotus', nodes: [requireControl('tree-tab-canopy-group')] },
    { name: 'Aparência', icon: 'ph-palette', nodes: [requireControl('tree-tab-appearance-group')] },
  ]);

  const versionSelect = requireControl<HTMLSelectElement>('tree-version');
  const styleSelect = requireControl<HTMLSelectElement>('tree-style');
  const speciesSelect = requireControl<HTMLSelectElement>('tree-species');
  const ornamentalSelect = requireControl<HTMLSelectElement>('tree-ornamental');
  const formKindSelect = requireControl<HTMLSelectElement>('tree-form-kind');
  const seasonSelect = requireControl<HTMLSelectElement>('tree-season');
  const ageSelect = requireControl<HTMLSelectElement>('tree-age');
  const healthSelect = requireControl<HTMLSelectElement>('tree-health');
  const lodSelect = requireControl<HTMLSelectElement>('tree-lod');
  const seedInput = requireControl<HTMLInputElement>('tree-seed');
  const bloomStageSelect = requireControl<HTMLSelectElement>('tree-bloomStage');
  const crownShapeSelect = requireControl<HTMLSelectElement>('tree-crownShape');
  const flowerModelSelect = requireControl<HTMLSelectElement>('tree-flowerModel');

  const leafColorInput = requireControl<HTMLInputElement>('tree-leaf-color');
  const barkColorInput = requireControl<HTMLInputElement>('tree-bark-color');
  const flowerColorInput = requireControl<HTMLInputElement>('tree-flower-color');

  const numberControl = (id: string) => requireControl<HTMLInputElement>(id);
  const styleControls = bindStyleControls(styleOptionsRoot);
  const syncSliders = bindNumericSliders(form);
  const locks = createParameterLockStore();
  attachParameterLocks(form, locks);

  let recipe = createTreeRecipe('oak', 'PC-OAK-001');
  let asset: TreeAsset | undefined;
  let currentBundle: TreePbrBundle | undefined;
  let currentPacks: Partial<Record<MaterialSlotId, ProceduralSlotPack>> = {};
  let hasCustomLeafColor = false;
  let hasCustomBarkColor = false;
  let hasCustomFlowerColor = false;

  const history = createRecipeHistory<TreeRecipe>(recipe);
  const overrides = new MaterialOverrideManager();

  const viewport = createTreeViewport(canvas, () => {
    if (!asset) return;
    const meshCount = asset.metadata.materialSlots.length;
    const triText = Math.round(asset.triangles).toLocaleString('pt-BR');
    const sizeText = formatMeshEstimateKb(asset.triangles);
    metrics.textContent = `${triText} tris · ${meshCount} ${meshCount === 1 ? 'malha' : 'malhas'} · ${sizeText}`;
  });

  function disposeCurrentPacks(): void {
    for (const pack of Object.values(currentPacks)) {
      pack?.dispose();
    }
    currentPacks = {};
  }

  function buildProceduralTextureFactory(
    targetRecipe: TreeRecipe,
    resolution: number,
  ): { factory: VegetationTextureFactory; bundle: TreePbrBundle; packs: Partial<Record<MaterialSlotId, ProceduralSlotPack>> } {
    const bundle = createTreePbrBundle(targetRecipe.parameters, resolution);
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

    return { factory, bundle, packs };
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
      else if (name.includes('corolla')) slotId = 'corollas';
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
            : slotId === 'flowers' || slotId === 'corollas'
              ? currentBundle?.flowers
              : undefined;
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
      if (custom) {
        thumbSrc = custom.previewDataUrl;
      } else if (slot.pixels) {
        thumbSrc = pixelChannelToCanvas(slot.pixels, 'albedo').toDataURL('image/png');
      }
      btn.innerHTML = `
        <span class="ms-mini-swatch">${thumbSrc ? `<img src="${thumbSrc}" alt="">` : ''}</span>
        <span class="ms-mini-name">${slot.meta.label.split(' ')[0]}</span>
      `;
      btn.addEventListener('click', () => materialStudio.open(slot.slotId));
      materialThumbsEl.appendChild(btn);
    }
  }

  const materialStudio = createMaterialStudioModal({
    getAssetSlug: () => `flora-gen-${recipe.parameters.ornamental ?? recipe.parameters.species}`,
    getAssetTitle: () => `${getTreeModelTitle(recipe)} · ${getTreeStyleDisplayLabel(recipe.style)}`,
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
        `flora-gen-${recipe.parameters.ornamental ?? recipe.parameters.species}`,
        getActiveMaterialSnapshots(),
        overrides,
      );
      const name = `flora-gen-${recipe.parameters.ornamental ?? recipe.parameters.species}-materiais-pbr.zip`;
      downloadBlob(name, new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' }));
      setNatureStatus(status, `Pacote PBR salvo (${name}).`);
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Falha ao gerar ZIP.', true);
    }
  }

  const archiveModal = createArchiveModal({
    onExportGlb: () => requireControl<HTMLButtonElement>('tree-glb').click(),
    onExportObj: () => requireControl<HTMLButtonElement>('tree-obj').click(),
    onExportJson: () => requireControl<HTMLButtonElement>('tree-json').click(),
    onExportHtml: () => requireControl<HTMLButtonElement>('tree-html').click(),
    onOpenMaterialStudio: () => materialStudio.open(),
    onDownloadAllMaterialsZip: () => void downloadAllMaterialsZip(),
    onTriggerImportFile: () => requireControl<HTMLInputElement>('tree-import').click(),
    onImportJsonText: text => {
      try {
        const parsed = parseTreeRecipe(JSON.parse(text) as unknown);
        render(parsed, false, true);
        setNatureStatus(status, 'Receita JSON importada com sucesso.');
      } catch (error) {
        setNatureStatus(status, error instanceof Error ? error.message : 'JSON de receita inválido.', true);
      }
    },
  });

  const workspace = bindNatureWorkspace({
    viewport,
    onSelectShader: styleValue => {
      const nextStyle = styleValue as TreeStyle;
      const nextVersion = nextStyle === 'faceted' ? recipe.generatorVersion : 10;
      const nextRecipe = parseTreeRecipe({
        ...recipe,
        style: nextStyle,
        generatorVersion: nextVersion,
        styleOptions: nextStyle === 'faceted' ? undefined : recipe.styleOptions,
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
      Number(numberControl('tree-wind-strength').value),
      Number(numberControl('tree-wind-speed').value),
      Number(numberControl('tree-wind-direction').value),
    );
  }

  function syncForm(current: TreeRecipe): void {
    const p = current.parameters;
    const version = current.generatorVersion;
    versionSelect.value = String(version);
    styleSelect.value = current.style;
    speciesSelect.value = p.species;
    ornamentalSelect.value = p.ornamental ?? '';
    formKindSelect.value = p.form ?? 'tree';
    seasonSelect.value = p.season;
    ageSelect.value = p.age;
    healthSelect.value = p.health;
    lodSelect.value = String(current.lod);
    seedInput.value = current.seed;
    bloomStageSelect.value = p.bloomStage ?? (p.ornamental ? 'bloom' : vegetationDefaults.bloomStage);
    crownShapeSelect.value = p.crownShape ?? vegetationDefaults.crownShape;
    flowerModelSelect.value = p.flowerModel ?? (version >= 6 ? 'baked' : flowerDefaultsV5.flowerModel);

    numberControl('tree-height').value = String(p.height);
    numberControl('tree-trunkRadius').value = String(p.trunkRadius);
    numberControl('tree-curvature').value = String(p.curvature);
    numberControl('tree-crownWidth').value = String(p.crownWidth);
    numberControl('tree-density').value = String(p.density);
    numberControl('tree-rootExposure').value = String(p.rootExposure);

    numberControl('tree-branchStart').value = String(p.branchStart ?? vegetationDefaults.branchStart);
    numberControl('tree-branchSpread').value = String(p.branchSpread ?? vegetationDefaults.branchSpread);
    numberControl('tree-asymmetry').value = String(p.asymmetry ?? vegetationDefaults.asymmetry);
    numberControl('tree-leafDensity').value = String(p.leafDensity ?? vegetationDefaults.leafDensity);
    numberControl('tree-leafScale').value = String(p.leafScale ?? vegetationDefaults.leafScale);
    numberControl('tree-flowerDensity').value = String(p.flowerDensity ?? vegetationDefaults.flowerDensity);
    numberControl('tree-flowerScale').value = String(p.flowerScale ?? vegetationDefaults.flowerScale);
    numberControl('tree-barkRelief').value = String(p.barkRelief ?? vegetationDefaults.barkRelief);
    numberControl('tree-moss').value = String(p.moss ?? vegetationDefaults.moss);

    numberControl('tree-corollaFraction').value = String(p.corollaFraction ?? 0.3);
    numberControl('tree-flowerDiameter').value = String(p.flowerDiameter ?? flowerDefaultsV5.flowerDiameter);
    numberControl('tree-flowersPerCluster').value = String(p.flowersPerCluster ?? flowerDefaultsV5.flowersPerCluster);
    numberControl('tree-clusterSpread').value = String(p.clusterSpread ?? flowerDefaultsV5.clusterSpread);
    numberControl('tree-clusterDepth').value = String(p.clusterDepth ?? flowerDefaultsV5.clusterDepth);
    numberControl('tree-bloomOpening').value = String(p.bloomOpening ?? flowerDefaultsV5.bloomOpening);
    numberControl('tree-tubeRatio').value = String(p.tubeRatio ?? flowerDefaultsV5.tubeRatio);
    numberControl('tree-petalRuffle').value = String(p.petalRuffle ?? flowerDefaultsV5.petalRuffle);
    numberControl('tree-cardBend').value = String(p.cardBend ?? flowerDefaultsV5.cardBend);

    numberControl('tree-rootFlare').value = String(p.rootFlare ?? woodDefaultsV7.rootFlare);
    numberControl('tree-rootCount').value = String(p.rootCount ?? woodDefaultsV7.rootCount);
    numberControl('tree-woodTwist').value = String(p.woodTwist ?? woodDefaultsV7.woodTwist);
    numberControl('tree-branchVariation').value = String(p.branchVariation ?? woodDefaultsV7.branchVariation);
    numberControl('tree-barkScale').value = String(p.barkScale ?? woodDefaultsV7.barkScale);
    numberControl('tree-barkFissures').value = String(p.barkFissures ?? woodDefaultsV7.barkFissures);
    numberControl('tree-lichen').value = String(p.lichen ?? woodDefaultsV7.lichen);

    numberControl('tree-rootLength').value = String(p.rootLength ?? fusionDefaultsV8.rootLength);
    numberControl('tree-junctionBlend').value = String(p.junctionBlend ?? fusionDefaultsV8.junctionBlend);
    numberControl('tree-woodResolution').value = String(p.woodResolution ?? fusionDefaultsV8.woodResolution);

    numberControl('tree-crownFill').value = String(p.crownFill ?? crownDefaultsV9.crownFill);
    numberControl('tree-crownLobes').value = String(p.crownLobes ?? crownDefaultsV9.crownLobes);
    numberControl('tree-crownDepth').value = String(p.crownDepth ?? crownDefaultsV9.crownDepth);
    numberControl('tree-crownGap').value = String(p.crownGap ?? crownDefaultsV9.crownGap);

    numberControl('tree-barkFibers').value = String(p.barkFibers ?? materialDefaultsV10.barkFibers);
    numberControl('tree-barkWeathering').value = String(p.barkWeathering ?? materialDefaultsV10.barkWeathering);
    numberControl('tree-leafTransmission').value = String(p.leafTransmission ?? materialDefaultsV10.leafTransmission);
    numberControl('tree-flowerTransmission').value = String(p.flowerTransmission ?? materialDefaultsV10.flowerTransmission);
    numberControl('tree-surfaceRoughness').value = String(p.surfaceRoughness ?? 0.68);

    hasCustomLeafColor = Boolean(p.leafColor);
    hasCustomBarkColor = Boolean(p.barkColor);
    hasCustomFlowerColor = Boolean(p.flowerColor);
    if (p.leafColor) leafColorInput.value = p.leafColor;
    if (p.barkColor) barkColorInput.value = p.barkColor;
    if (p.flowerColor) flowerColorInput.value = p.flowerColor;

    styleControls.show(current.style, current.styleOptions);
    styleLabel.textContent = getTreeStyleDisplayLabel(current.style);
    activeSubtitle.textContent = `${getTreeModelTitle(current)} · ${getTreeStyleDisplayLabel(current.style)}`;

    const disabledStyles = new Set<string>();
    for (const style of treeStyles) {
      if (!supportsTreeStyle(version, style, p.form)) {
        disabledStyles.add(style);
      }
    }
    syncShaderPopoverSelection(current.style, disabledStyles);

    const activeModel = p.ornamental ?? p.species;
    for (const button of catalog.querySelectorAll<HTMLButtonElement>('[data-model]')) {
      const isSelected = button.dataset.model === activeModel;
      button.classList.toggle('is-active', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }

    syncSliders();
  }

  function readRecipe(): TreeRecipe {
    const version = Number(versionSelect.value) as TreeGeneratorVersion;
    const style = styleSelect.value as TreeStyle;
    const isShrubForm = formKindSelect.value === 'shrub';
    const ornamental = ornamentalSelect.value ? (ornamentalSelect.value as OrnamentalPreset) : undefined;
    const species = ornamental ? 'oak' : (speciesSelect.value as TreeSpecies);
    const height = Number(numberControl('tree-height').value);
    const maxTrunk = Number((height * 0.12).toFixed(2));
    const trunkRadius = Math.min(maxTrunk, Number(numberControl('tree-trunkRadius').value));

    const parameters: TreeParameters = {
      ...(version >= 3 && isShrubForm && style === 'faceted' ? { form: 'shrub' } : {}),
      species,
      season: seasonSelect.value as TreeSeason,
      age: ageSelect.value as TreeAge,
      health: healthSelect.value as TreeHealth,
      height,
      trunkRadius,
      curvature: Number(numberControl('tree-curvature').value),
      crownWidth: Number(numberControl('tree-crownWidth').value),
      density: Number(numberControl('tree-density').value),
      rootExposure: Number(numberControl('tree-rootExposure').value),
      ...(hasCustomLeafColor ? { leafColor: leafColorInput.value } : {}),
      ...(hasCustomBarkColor ? { barkColor: barkColorInput.value } : {}),
      ...(hasCustomFlowerColor ? { flowerColor: flowerColorInput.value } : {}),
      surfaceRoughness: Number(numberControl('tree-surfaceRoughness').value),
    };

    if (version >= 4) {
      if (ornamental && !isShrubForm) parameters.ornamental = ornamental;
      parameters.bloomStage = bloomStageSelect.value as BloomStage;
      parameters.crownShape = crownShapeSelect.value as CrownShape;
      parameters.branchStart = Number(numberControl('tree-branchStart').value);
      parameters.branchSpread = Number(numberControl('tree-branchSpread').value);
      parameters.asymmetry = Number(numberControl('tree-asymmetry').value);
      parameters.leafDensity = Number(numberControl('tree-leafDensity').value);
      parameters.leafScale = Number(numberControl('tree-leafScale').value);
      parameters.flowerDensity = Number(numberControl('tree-flowerDensity').value);
      parameters.flowerScale = Number(numberControl('tree-flowerScale').value);
      parameters.barkRelief = Number(numberControl('tree-barkRelief').value);
      parameters.moss = Number(numberControl('tree-moss').value);
    }

    if (version >= 5) {
      const fm = flowerModelSelect.value as FlowerModel;
      parameters.flowerModel = fm === 'baked' && version < 6 ? 'hybrid' : fm;
      parameters.flowerDiameter = Number(numberControl('tree-flowerDiameter').value);
      parameters.flowersPerCluster = Math.round(Number(numberControl('tree-flowersPerCluster').value));
      parameters.clusterSpread = Number(numberControl('tree-clusterSpread').value);
      parameters.clusterDepth = Number(numberControl('tree-clusterDepth').value);
      parameters.bloomOpening = Number(numberControl('tree-bloomOpening').value);
      parameters.tubeRatio = Number(numberControl('tree-tubeRatio').value);
      parameters.petalRuffle = Number(numberControl('tree-petalRuffle').value);
      parameters.cardBend = Number(numberControl('tree-cardBend').value);
    }

    if (version >= 6) {
      parameters.corollaFraction = Number(numberControl('tree-corollaFraction').value);
    }

    if (version >= 7) {
      parameters.rootFlare = Number(numberControl('tree-rootFlare').value);
      parameters.rootCount = Math.round(Number(numberControl('tree-rootCount').value));
      parameters.woodTwist = Number(numberControl('tree-woodTwist').value);
      parameters.branchVariation = Number(numberControl('tree-branchVariation').value);
      parameters.barkScale = Number(numberControl('tree-barkScale').value);
      parameters.barkFissures = Number(numberControl('tree-barkFissures').value);
      parameters.lichen = Number(numberControl('tree-lichen').value);
    }

    if (version >= 8) {
      parameters.rootLength = Number(numberControl('tree-rootLength').value);
      parameters.junctionBlend = Number(numberControl('tree-junctionBlend').value);
      parameters.woodResolution = Math.round(Number(numberControl('tree-woodResolution').value));
    }

    if (version >= 9) {
      parameters.crownFill = Number(numberControl('tree-crownFill').value);
      parameters.crownLobes = Math.round(Number(numberControl('tree-crownLobes').value));
      parameters.crownDepth = Number(numberControl('tree-crownDepth').value);
      parameters.crownGap = Number(numberControl('tree-crownGap').value);
    }

    if (version >= 10) {
      parameters.barkFibers = Number(numberControl('tree-barkFibers').value);
      parameters.barkWeathering = Number(numberControl('tree-barkWeathering').value);
      parameters.leafTransmission = Number(numberControl('tree-leafTransmission').value);
      parameters.flowerTransmission = Number(numberControl('tree-flowerTransmission').value);
    }

    return parseTreeRecipe({
      generatorId: 'deciduous-tree',
      generatorVersion: style === 'faceted' ? version : 10,
      category: 'vegetation',
      style,
      styleOptions: styleControls.read(),
      seed: seedInput.value.trim() || 'PC-OAK-001',
      lod: Number(lodSelect.value) as 0 | 1 | 2,
      parameters,
    });
  }

  function applyArtStyleIfNeeded(nextAsset: TreeAsset, target: TreeRecipe): void {
    if (target.style === 'faceted' || target.style === 'cartoon') return;
    nextAsset.group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const oldMaterial = object.material;
      if (!(oldMaterial instanceof Three.MeshStandardMaterial)) return;
      const replacement = createArtMaterial(target.style, target.styleOptions, oldMaterial, object.name === 'bark');
      if (replacement !== oldMaterial) {
        replacement.name = object.name;
        object.material = replacement;
        disposePlantMaterial(oldMaterial);
      }
    });
  }

  function render(target: TreeRecipe, preserveCamera = false, pushHistory = true): void {
    try {
      const validated = parseTreeRecipe(target);
      if (asset && materialOnlyEdit(recipe, validated)) {
        recipe = validated;
        refreshArtMaterials(asset.group, recipe.style, recipe.styleOptions);
        overrides.applyToGroup(asset.group, currentPacks);
        syncForm(recipe);
        if (pushHistory) history.push(recipe);
        workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
        viewport.redraw();
        return;
      }

      const built = buildProceduralTextureFactory(validated, overrides.getResolution());
      const next = generateDeciduousTree(validated, built.factory);
      applyArtStyleIfNeeded(next, validated);

      disposeCurrentPacks();
      currentBundle = built.bundle;
      currentPacks = built.packs;

      overrides.applyToGroup(next.group, currentPacks);

      recipe = validated;
      asset = next;
      viewport.setAsset(next, preserveCamera);
      syncForm(recipe);
      renderMaterialLauncherThumbs();
      if (materialStudio.isOpen()) materialStudio.refresh();

      if (pushHistory) history.push(recipe);
      workspace.updateHistoryButtons(history.canUndo(), history.canRedo());
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Parâmetros inválidos.', true);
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
    target => target.id.startsWith('tree-wind-'),
  );

  // Wind controls update live without rebuilding geometry
  for (const id of ['tree-wind-strength', 'tree-wind-speed', 'tree-wind-direction']) {
    const input = numberControl(id);
    input.addEventListener('input', applyWindFromControls);
    input.addEventListener('change', applyWindFromControls);
  }

  // Color pickers & botanical swatches
  leafColorInput.addEventListener('input', () => {
    hasCustomLeafColor = true;
  });
  barkColorInput.addEventListener('input', () => {
    hasCustomBarkColor = true;
  });
  flowerColorInput.addEventListener('input', () => {
    hasCustomFlowerColor = true;
  });

  requireControl<HTMLButtonElement>('tree-leaf-color-clear').addEventListener('click', () => {
    hasCustomLeafColor = false;
    render(readRecipe(), true, true);
  });
  requireControl<HTMLButtonElement>('tree-bark-color-clear').addEventListener('click', () => {
    hasCustomBarkColor = false;
    render(readRecipe(), true, true);
  });
  requireControl<HTMLButtonElement>('tree-flower-color-clear').addEventListener('click', () => {
    hasCustomFlowerColor = false;
    render(readRecipe(), true, true);
  });

  form.addEventListener('click', event => {
    const swatch = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-swatch-group]');
    if (!swatch) return;
    const hex = swatch.dataset.swatchColor!;
    const group = swatch.dataset.swatchGroup;
    if (group === 'leaf') {
      hasCustomLeafColor = true;
      leafColorInput.value = hex;
    } else if (group === 'bark') {
      hasCustomBarkColor = true;
      barkColorInput.value = hex;
    } else if (group === 'flower') {
      hasCustomFlowerColor = true;
      flowerColorInput.value = hex;
    }
    render(readRecipe(), true, true);
  });

  // Model catalog switcher
  catalog.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-model]');
    const selection = button?.dataset.model;
    if (!selection) return;
    const ornamental = ornamentalPresets.find(id => id === selection);
    const species = ornamental ? 'oak' : (selection as TreeSpecies);
    const preset = treePresets[species];
    if (!preset) return;
    hasCustomLeafColor = false;
    hasCustomBarkColor = false;
    hasCustomFlowerColor = false;
    render(
      parseTreeRecipe({
        ...createTreeRecipe(species, recipe.seed),
        style: recipe.style,
        styleOptions: recipe.style === 'faceted' ? undefined : recipe.styleOptions,
        generatorVersion: recipe.style === 'faceted' ? (ornamental ? Math.max(4, recipe.generatorVersion) : recipe.generatorVersion) : 10,
        parameters: ornamental
          ? { ...preset, ornamental, bloomStage: 'bloom', height: 6.2, trunkRadius: 0.28, crownWidth: 1.1, rootExposure: 0.35, flowerDensity: 1, flowerScale: 1.2, leafDensity: 0.85 }
          : { ...preset },
      }),
      false,
      true,
    );
  });

  // Seed dice button
  requireControl<HTMLButtonElement>('tree-seed-dice').addEventListener('click', () => {
    seedInput.value = generateNatureSeed(recipe.parameters.ornamental ? 'IPE' : recipe.parameters.species.toUpperCase());
    render(readRecipe(), true, true);
  });

  // Randomize respecting locked parameters
  requireControl<HTMLButtonElement>('tree-randomize').addEventListener('click', () => {
    const pick = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;
    const rand = (min: number, max: number, decimals = 2) =>
      Number((min + Math.random() * (max - min)).toFixed(decimals));

    const p = { ...recipe.parameters };
    const nextHeight = locks.isLocked('height') ? p.height : rand(3.8, 7.6, 1);
    const nextTrunk = locks.isLocked('trunkRadius') ? Math.min(p.trunkRadius, Number((nextHeight * 0.11).toFixed(2))) : rand(0.18, Math.min(0.45, nextHeight * 0.08), 2);
    const nextRecipe: TreeRecipe = {
      ...recipe,
      seed: generateNatureSeed(p.ornamental ? 'IPE' : p.species.toUpperCase()),
      parameters: {
        ...p,
        height: nextHeight,
        trunkRadius: nextTrunk,
        curvature: locks.isLocked('curvature') ? p.curvature : rand(0.1, 0.55, 2),
        crownWidth: locks.isLocked('crownWidth') ? p.crownWidth : rand(0.75, 1.32, 2),
        density: locks.isLocked('density') ? p.density : rand(0.65, 1, 2),
        rootExposure: locks.isLocked('rootExposure') ? p.rootExposure : rand(0.25, 0.85, 2),
        ...(recipe.generatorVersion >= 4
          ? {
              crownShape: pick(crownShapes),
              asymmetry: locks.isLocked('asymmetry') ? p.asymmetry : rand(0.15, 0.65, 2),
              branchSpread: locks.isLocked('branchSpread') ? p.branchSpread : rand(0.8, 1.28, 2),
              leafScale: locks.isLocked('leafScale') ? p.leafScale : rand(0.82, 1.25, 2),
              moss: locks.isLocked('moss') ? p.moss : rand(0, 0.45, 2),
            }
          : {}),
        ...(recipe.generatorVersion >= 7
          ? {
              barkFissures: locks.isLocked('barkFissures') ? p.barkFissures : rand(0.45, 0.95, 2),
              lichen: locks.isLocked('lichen') ? p.lichen : rand(0, 0.4, 2),
            }
          : {}),
        ...(recipe.generatorVersion >= 9
          ? {
              crownLobes: locks.isLocked('crownLobes') ? p.crownLobes : Math.round(rand(3, 8, 0)),
              crownFill: locks.isLocked('crownFill') ? p.crownFill : rand(0.45, 0.92, 2),
            }
          : {}),
      },
    };
    render(nextRecipe, true, true);
  });

  // Reset button in inspector header
  requireControl<HTMLButtonElement>('tree-reset').addEventListener('click', () => {
    hasCustomLeafColor = false;
    hasCustomBarkColor = false;
    hasCustomFlowerColor = false;
    overrides.resetAll();
    locks.clear();
    for (const btn of form.querySelectorAll<HTMLButtonElement>('.param-lock-btn.is-locked')) {
      btn.classList.remove('is-locked');
      btn.setAttribute('aria-pressed', 'false');
      const icon = btn.querySelector('i');
      if (icon) icon.className = 'ph-bold ph-lock-simple-open';
    }
    const base = createTreeRecipe('oak', 'PC-OAK-001');
    render(base, false, true);
    setNatureStatus(status, 'Parâmetros e materiais restaurados.');
  });

  // Focus & camera tools
  bindNatureCameraTools(viewport);
  requireControl<HTMLButtonElement>('tree-focus-flowers').addEventListener('click', () => {
    if (!viewport.focusFlowers()) {
      setNatureStatus(status, 'Selecione um Ipê ou ative floração para focar os cachos.');
    }
  });
  requireControl<HTMLButtonElement>('tree-focus-wood').addEventListener('click', () => viewport.focusWood());

  // Material studio triggers
  requireControl<HTMLButtonElement>('tree-open-material-studio').addEventListener('click', () => materialStudio.open());
  requireControl<HTMLButtonElement>('tree-quick-zip').addEventListener('click', () => void downloadAllMaterialsZip());
  requireControl<HTMLButtonElement>('tree-download-all-materials').addEventListener('click', () => void downloadAllMaterialsZip());

  // Exports & file import
  bindNatureExports({
    prefix: 'tree',
    title: 'Árvore',
    getAsset: () => asset,
    getRecipe: () => recipe,
    beforeExport: () => live.flush(),
    onStatus: (message, isError) => setNatureStatus(status, message, isError),
  });
  bindRecipeImport(
    requireControl<HTMLInputElement>('tree-import'),
    parseTreeRecipe,
    imported => {
      render(imported, false, true);
      setNatureStatus(status, 'Receita JSON importada.');
    },
    message => setNatureStatus(status, message, true),
  );

  // Fast staggered 3D preset thumbnails (at LOD 2 + 256px textures so they never block startup)
  const disposeThumbnails = bindPresetThumbnails(
    [...catalog.querySelectorAll<HTMLButtonElement>('[data-model]')].map(button => {
      const modelKey = button.dataset.model!;
      const ornamental = ornamentalPresets.find(id => id === modelKey);
      const species = ornamental ? 'oak' : (modelKey as TreeSpecies);
      const previewRecipe: TreeRecipe = {
        ...createTreeRecipe(species, `THUMB-${modelKey}`),
        generatorVersion: 10,
        lod: 2,
        parameters: ornamental
          ? { ...treePresets.oak, ornamental, bloomStage: 'bloom', height: 6.2, trunkRadius: 0.28, crownWidth: 1.1, rootExposure: 0.35, flowerDensity: 1, flowerScale: 1.2, leafDensity: 0.85 }
          : { ...treePresets[species] },
      };
      return {
        key: `tree:${modelKey}`,
        button,
        generate: () => {
          const built = buildProceduralTextureFactory(previewRecipe, 256);
          const generated = generateDeciduousTree(previewRecipe, built.factory);
          return {
            group: generated.group,
            dispose() {
              generated.dispose();
              for (const pack of Object.values(built.packs)) pack?.dispose();
            },
          };
        },
      };
    }),
  );

  // Keep unused constants referenced cleanly for TypeScript strict mode
  void bloomStages;
  void treeAges;
  void treeHealthStates;
  void treeSeasons;
  void flowerModels;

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

export function startTreeLab(): void {
  mountTreeLab(document.body);
}
