import {
  ENVIRONMENTAL_CONDITION_CATALOG,
  simulateTreeGrowth,
} from '../../core/botany/growth-simulation';
import { downloadFile } from '../../export/download';
import { buildAssetManifest } from '../../export/asset-manifest';
import { buildObjMtlBundleZip } from '../../export/asset-obj';
import {
  BIOME_PRESET_META,
  MAP_PALETTE_CATEGORIES,
  MAP_PALETTE_ITEMS,
  MAX_MAP_PLACEMENTS,
  appendMapPlacement,
  biomePresets,
  clampMapCoordinate,
  clampMapScale,
  createMapCompositionRecipe,
  duplicateMapPlacement,
  generateBiomePlacements,
  normalizeMapRotation,
  removeMapPlacement,
  updateMapPlacement,
} from '../../model/assets/biome-composer';
import type {
  BiomePresetId,
  GroundTheme,
  MapCompositionRecipe,
  MapPaletteCategory,
  MapPaletteItem,
  MapPlacement,
  MapStyle,
} from '../../model/assets/biome-composer';
import {
  buildBiomeShareUrl,
  decodeBiomeShareToken,
  extractBiomeShareTokenFromUrl,
} from '../../model/assets/biome-share';
import { createRecipeHistory } from '../../model/assets/history';
import { formatMigrationStatus, migrateAndParseMapCompositionRecipe } from '../../model/assets/recipe-schema';
import type { EnvironmentalCondition } from '../../model/assets/tree';
import { styleNames } from '../../model/assets/vegetation-style';
import type { StudioBackdropId } from '../../rendering/studio-presets';
import { createMapViewport } from '../../rendering/vegetation/map-viewport';
import type { MapToolMode } from '../../rendering/vegetation/map-viewport';
import {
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
  syncBackdropButtons,
  syncShaderPopoverSelection,
} from './lab-shared';
import type { ShaderOptionItem } from './lab-shared';
import { enhanceFloraStudioChrome } from './studio-chrome';
import { bindNumericSliders } from './vegetation-style-controls';

const MAP_SHADER_ITEMS: readonly ShaderOptionItem[] = [
  {
    value: 'stylized',
    label: 'PBR Estúdio',
    description: 'Texturas procedurais 5-canais com iluminação realista',
  },
  {
    value: 'cartoon',
    label: 'Cartoon Cozy',
    description: 'Cores limpas e superfícies suaves estilizadas',
  },
];

const GROUND_THEME_LABELS: Readonly<Record<GroundTheme, string>> = {
  'garden-meadow': 'Gramado de Jardim',
  'cultivated-beds': 'Canteiros Cultivados (Horta)',
  'orchard-grass': 'Relva de Pomar',
  'forest-moss': 'Solo de Floresta com Musgo',
};

const PALETTE_CATEGORY_LABELS: Readonly<Record<MapPaletteCategory, string>> = {
  trees: 'Árvore',
  shrubs: 'Arbusto',
  flowers: 'Flor / Ornamental',
  grasses: 'Gramínea',
  'wild-flora': 'Flora Silvestre',
  vegetables: 'Verdura / Legume',
  fruits: 'Frutífera',
  herbs: 'Erva / Medicinal',
  vines: 'Trepadeira & Cipó',
  produce: 'Fruto / Colheita Solta',
};

type PaletteFilterValue = 'all' | MapPaletteCategory;

function getStyleDisplayLabel(style: MapStyle): string {
  return style === 'stylized' ? 'PBR Estúdio' : styleNames[style];
}

function biomeCardSvg(preset: BiomePresetId): string {
  const meta = BIOME_PRESET_META[preset];
  const [sky, mid, accent] = meta.accentColors;
  if (preset === 'vegetable-farm') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#eef4ee"/>
      <ellipse cx="60" cy="54" rx="46" ry="12" fill="${mid}" opacity="0.28"/>
      <rect x="24" y="42" width="72" height="6" rx="3" fill="${sky}"/>
      <rect x="20" y="51" width="80" height="6" rx="3" fill="${sky}"/>
      <circle cx="34" cy="39" r="6" fill="${mid}"/>
      <circle cx="48" cy="38" r="5" fill="${accent}"/>
      <circle cx="62" cy="39" r="6" fill="${mid}"/>
      <circle cx="76" cy="38" r="5" fill="#e69e28"/>
      <circle cx="88" cy="39" r="5" fill="${mid}"/>
      <circle cx="38" cy="48" r="6" fill="#5da63f"/>
      <circle cx="56" cy="48" r="6" fill="${accent}"/>
      <circle cx="74" cy="48" r="6" fill="#5da63f"/>
    </svg>`;
  }
  if (preset === 'fruit-orchard') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#f2f6ee"/>
      <ellipse cx="60" cy="58" rx="44" ry="9" fill="${sky}" opacity="0.32"/>
      <rect x="34" y="34" width="5" height="22" rx="2" fill="#755336"/>
      <circle cx="36" cy="27" r="15" fill="${sky}"/>
      <circle cx="31" cy="24" r="3" fill="${mid}"/>
      <circle cx="42" cy="28" r="3" fill="${mid}"/>
      <rect x="78" y="36" width="5" height="20" rx="2" fill="#755336"/>
      <circle cx="80" cy="29" r="14" fill="#3f7330"/>
      <circle cx="76" cy="26" r="3" fill="${accent}"/>
      <circle cx="85" cy="31" r="3" fill="${accent}"/>
      <circle cx="58" cy="47" r="7" fill="#5c983c"/>
    </svg>`;
  }
  if (preset === 'mixed-forest') {
    return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
      <rect width="120" height="72" rx="8" fill="#edf2ee"/>
      <ellipse cx="60" cy="59" rx="46" ry="9" fill="${sky}" opacity="0.36"/>
      <polygon points="32,14 18,46 46,46" fill="${sky}"/>
      <rect x="30" y="45" width="4" height="12" fill="${accent}"/>
      <rect x="58" y="36" width="5" height="21" fill="${accent}"/>
      <circle cx="60" cy="28" r="16" fill="${mid}"/>
      <polygon points="88,18 76,47 100,47" fill="${sky}" opacity="0.88"/>
      <rect x="86" y="46" width="4" height="11" fill="${accent}"/>
      <circle cx="46" cy="52" r="4" fill="#d95436"/>
      <circle cx="74" cy="53" r="5" fill="#4f883e"/>
    </svg>`;
  }
  return `<svg class="nature-preset-art" viewBox="0 0 120 72" aria-hidden="true">
    <rect width="120" height="72" rx="8" fill="#f3f5f8"/>
    <ellipse cx="60" cy="57" rx="45" ry="9" fill="${sky}" opacity="0.32"/>
    <rect x="57" y="32" width="5" height="24" rx="2" fill="#70523c"/>
    <circle cx="60" cy="25" r="16" fill="${mid}"/>
    <circle cx="34" cy="48" r="8" fill="${sky}"/>
    <circle cx="86" cy="48" r="8" fill="${sky}"/>
    <circle cx="31" cy="45" r="3.5" fill="${accent}"/>
    <circle cx="44" cy="51" r="3.5" fill="${mid}"/>
    <circle cx="76" cy="50" r="3.5" fill="${accent}"/>
    <circle cx="89" cy="45" r="3.5" fill="#d94545"/>
  </svg>`;
}

function createMapLabMarkup(initialRecipe: MapCompositionRecipe): string {
  const activeBiomeMeta = BIOME_PRESET_META[initialRecipe.preset];
  const biomeCardsMarkup = biomePresets
    .map(preset => {
      const meta = BIOME_PRESET_META[preset];
      const activeClass = preset === initialRecipe.preset ? ' is-active' : '';
      return `<button type="button" class="nature-preset-card${activeClass}" data-biome-preset="${preset}" title="${meta.subtitle}">
        ${biomeCardSvg(preset)}
        <span>${meta.name}</span>
      </button>`;
    })
    .join('');

  const paletteFilterButtons = [
    `<button type="button" class="catalog-filter-btn is-active" data-palette-filter="all" aria-pressed="true">Todas (${MAP_PALETTE_ITEMS.length})</button>`,
    ...MAP_PALETTE_CATEGORIES.map(
      ([category, label]) =>
        `<button type="button" class="catalog-filter-btn" data-palette-filter="${category}" aria-pressed="false">${label}</button>`,
    ),
  ].join('');

  const groundOptions = (Object.keys(GROUND_THEME_LABELS) as GroundTheme[])
    .map(
      theme =>
        `<option value="${theme}"${theme === initialRecipe.groundTheme ? ' selected' : ''}>${GROUND_THEME_LABELS[theme]}</option>`,
    )
    .join('');

  return `<main class="tree-lab">
    <section class="tree-stage">
      <div class="viewport-hud">
        ${createNatureHeaderMarkup()}
        <div class="viewport-controls">
          ${createNatureCategoryMarkup('composer')}
          ${createShaderPopoverMarkup(getStyleDisplayLabel(initialRecipe.style), MAP_SHADER_ITEMS)}
          ${createNatureInspectorOpenMarkup()}
        </div>
      </div>

      <p id="map-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

      <canvas id="map-canvas" tabindex="0" aria-label="Compositor 3D interativo de mapas botânicos"></canvas>

      <div class="viewport-dock">
        <div class="viewport-toolbar" role="toolbar" aria-label="Ferramentas de câmera e montagem">
          <button id="map-tool-orbit" type="button" class="viewport-tool" data-map-tool="orbit" aria-pressed="true" title="Orbitar e selecionar (1)" aria-label="Orbitar e selecionar">
            <i class="ph-bold ph-cursor" aria-hidden="true"></i>
          </button>
          <button id="map-tool-move" type="button" class="viewport-tool" data-map-tool="move" aria-pressed="false" title="Arrastar planta no solo (2)" aria-label="Mover planta no solo">
            <i class="ph-bold ph-arrows-out-cardinal" aria-hidden="true"></i>
          </button>
          <button id="map-tool-plant" type="button" class="viewport-tool" data-map-tool="plant" aria-pressed="false" title="Plantar clicando no terreno (3)" aria-label="Plantar no terreno">
            <i class="ph-bold ph-plant" aria-hidden="true"></i>
          </button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="nature-zoom-in" type="button" class="viewport-tool" title="Aproximar (+)" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="viewport-tool" title="Afastar (-)" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <button id="nature-camera-reset" type="button" class="viewport-tool" title="Enquadrar mapa (F)" aria-label="Enquadrar mapa"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
          <button id="map-view-top" type="button" class="viewport-tool" title="Vista superior (T)" aria-label="Vista superior"><i class="ph-bold ph-compass" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="nature-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Girar automaticamente" aria-label="Girar automaticamente"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <button id="nature-grid" type="button" class="viewport-tool" aria-pressed="true" title="Mostrar/ocultar grade" aria-label="Grade do estúdio"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="viewport-tool" aria-pressed="false" title="Modo wireframe" aria-label="Wireframe"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
          <button id="map-debug-colliders" type="button" class="viewport-tool" aria-pressed="false" title="Cápsulas de colisão (Física)" aria-label="Cápsulas de colisão"><i class="ph-bold ph-shield-check" aria-hidden="true"></i></button>
        </div>

        <div class="viewport-actions">
          <button id="map-randomize" type="button" class="studio-button" title="Gerar nova composição do bioma atual">
            <i class="ph-bold ph-shuffle" aria-hidden="true"></i><span>Novo Bioma</span>
          </button>
          <button id="map-quick-plant-mode" type="button" class="studio-button" title="Abrir paleta e plantar clicando no terreno">
            <i class="ph-bold ph-plus-circle" aria-hidden="true"></i><span>Plantar</span>
          </button>
          <div class="export-menu">
            <button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-expanded="false" aria-controls="nature-export-options">
              <span>Arquivo</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </button>
            <div id="nature-export-options" class="export-dropdown" hidden>
              <button id="map-glb" type="button"><i class="ph-bold ph-cube" aria-hidden="true"></i> Exportar Mapa GLB 2.0</button>
              <button id="map-obj" type="button"><i class="ph-bold ph-polygon" aria-hidden="true"></i> Exportar Mapa OBJ + MTL (.zip)</button>
              <button id="map-html" type="button"><i class="ph-bold ph-browser" aria-hidden="true"></i> Exportar Viewer HTML</button>
              <div class="dropdown-divider"></div>
              <button id="map-json" type="button"><i class="ph-bold ph-download-simple" aria-hidden="true"></i> Salvar mapa JSON</button>
              <button id="map-import-trigger" type="button"><i class="ph-bold ph-upload-simple" aria-hidden="true"></i> Importar mapa JSON…</button>
              <button id="map-share-menu-btn" type="button"><i class="ph-bold ph-link-simple" aria-hidden="true"></i> Copiar link curto do bioma</button>
            </div>
          </div>
          <input id="map-import-file" type="file" accept="application/json,.json" hidden>
        </div>
      </div>
    </section>

    ${createNatureInspectorBackdropMarkup()}

    <aside id="nature-inspector" class="tree-panel" aria-label="Compositor de Mapas Botânicos">
      <div class="nature-inspector-head">
        <div>
          <p class="nature-eyebrow">FLORA GEN · COMPOSITOR DE MAPAS</p>
          <h1>Montar Mapa</h1>
          <p id="map-active-subtitle" class="nature-subtitle">${activeBiomeMeta.name} · ${getStyleDisplayLabel(initialRecipe.style)}</p>
        </div>
        <div class="nature-head-actions">
          <button id="map-reset" type="button" class="inspector-reset-btn" title="Restaurar bioma padrão">
            <i class="ph-bold ph-arrow-counter-clockwise" aria-hidden="true"></i><span>Restaurar</span>
          </button>
          ${createNatureInspectorCloseMarkup()}
        </div>
      </div>

      <div class="nature-tabs" role="tablist" aria-label="Seções do compositor">
        <button type="button" role="tab" aria-selected="true" data-map-tab="biomes">
          <i class="ph-bold ph-map-trifold" aria-hidden="true"></i><span>Biomas</span>
        </button>
        <button type="button" role="tab" aria-selected="false" data-map-tab="plant">
          <i class="ph-bold ph-plant" aria-hidden="true"></i><span>Plantar</span>
        </button>
        <button type="button" role="tab" aria-selected="false" data-map-tab="scene">
          <i class="ph-bold ph-stack" aria-hidden="true"></i><span>Cena</span>
        </button>
        <button type="button" role="tab" aria-selected="false" data-map-tab="environment">
          <i class="ph-bold ph-sun-horizon" aria-hidden="true"></i><span>Ambiente</span>
        </button>
      </div>

      <form id="map-form" class="tree-form" novalidate>
        <div class="nature-panel tab-content-stack" data-map-panel="biomes">
          <div class="nature-catalog" id="map-biome-catalog">
            ${biomeCardsMarkup}
          </div>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Parâmetros do bioma</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div class="seed-row">
                <label class="param-compact">
                  <span>Semente (Seed)</span>
                  <input id="map-seed" type="text" value="">
                </label>
                <button id="map-seed-random" type="button" class="seed-dice-btn" title="Nova semente aleatória" aria-label="Nova semente">
                  <i class="ph-bold ph-dice-five" aria-hidden="true"></i>
                </button>
              </div>
              <label class="param-row">
                <span class="param-label">Raio do mapa (m)</span>
                <input id="map-plot-radius" type="number" min="4" max="16" step="0.5" value="${initialRecipe.plotRadius}">
              </label>
              <label class="param-row">
                <span class="param-label">Densidade</span>
                <input id="map-density" type="number" min="0.4" max="1.4" step="0.05" value="${initialRecipe.density}">
              </label>
              <label class="param-compact">
                <span>Nível de detalhe (LOD)</span>
                <select id="map-lod">
                  <option value="0"${initialRecipe.lod === 0 ? ' selected' : ''}>Alto (LOD 0)</option>
                  <option value="1"${initialRecipe.lod === 1 ? ' selected' : ''}>Balanceado (LOD 1)</option>
                  <option value="2"${initialRecipe.lod === 2 ? ' selected' : ''}>Leve (LOD 2)</option>
                </select>
              </label>
              <div class="map-actions-row">
                <button id="map-regenerate-biome" type="button" class="flora-btn-primary">
                  <i class="ph-bold ph-sparkle" aria-hidden="true"></i><span>Gerar bioma</span>
                </button>
                <button id="map-share-link" type="button" class="flora-btn-secondary" title="Copiar link curto compartilhável desta cena">
                  <i class="ph-bold ph-link-simple" aria-hidden="true"></i><span>Copiar link</span>
                </button>
              </div>
            </div>
          </details>
        </div>

        <div class="nature-panel tab-content-stack" data-map-panel="plant" hidden>
          <div class="map-tool-hint" id="map-brush-summary">
            <strong>Pincel ativo:</strong> <span id="map-brush-label"></span>. Clique em <strong>+</strong> ou ative <strong>Plantar</strong> na barra inferior e clique no solo 3D.
          </div>

          <div class="map-actions-row">
            <button id="map-plant-center" type="button" class="flora-btn-primary">
              <i class="ph-bold ph-plus" aria-hidden="true"></i><span>Plantar no mapa</span>
            </button>
            <button id="map-toggle-click-plant" type="button" class="flora-btn-secondary">
              <i class="ph-bold ph-crosshair" aria-hidden="true"></i><span>Clique no solo</span>
            </button>
          </div>

          <div id="map-palette-filters" class="catalog-filter-bar" role="group" aria-label="Filtrar espécies da paleta">
            ${paletteFilterButtons}
          </div>

          <div id="map-palette-list" class="map-palette-list" role="list" aria-label="Espécies disponíveis para plantar"></div>
        </div>

        <div class="nature-panel tab-content-stack" data-map-panel="scene" hidden>
          <details id="map-selected-card" class="nature-card" open hidden>
            <summary class="nature-card-head">
              <span id="map-selected-title">Exemplar selecionado</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-row">
                <span class="param-label">Posição X (m)</span>
                <input id="map-sel-x" type="number" min="-20" max="20" step="0.1" value="0">
              </label>
              <label class="param-row">
                <span class="param-label">Posição Z (m)</span>
                <input id="map-sel-z" type="number" min="-20" max="20" step="0.1" value="0">
              </label>
              <label class="param-row">
                <span class="param-label">Rotação (°)</span>
                <input id="map-sel-rot" type="number" min="0" max="360" step="5" value="0">
              </label>
              <label class="param-row">
                <span class="param-label">Escala</span>
                <input id="map-sel-scale" type="number" min="0.35" max="2.5" step="0.05" value="1">
              </label>
              <div class="map-actions-row">
                <button id="map-sel-duplicate" type="button" class="flora-btn-secondary">
                  <i class="ph-bold ph-copy" aria-hidden="true"></i><span>Duplicar</span>
                </button>
                <button id="map-sel-delete" type="button" class="flora-btn-ghost">
                  <i class="ph-bold ph-trash" aria-hidden="true"></i><span>Remover</span>
                </button>
              </div>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Exemplares no mapa (<span id="map-scene-count">0</span>/${MAX_MAP_PLACEMENTS})</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <div id="map-scene-list" class="map-scene-list" role="list" aria-label="Lista de plantas na cena"></div>
              <button id="map-clear-all" type="button" class="flora-btn-ghost">
                <i class="ph-bold ph-broom" aria-hidden="true"></i><span>Limpar todas as plantas</span>
              </button>
            </div>
          </details>
        </div>

        <div class="nature-panel tab-content-stack" data-map-panel="environment" hidden>
          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Terreno e solo</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="map-checkbox-row">
                <span>Mostrar base de terreno orgânico</span>
                <input id="map-include-ground" type="checkbox"${initialRecipe.showGround ? ' checked' : ''}>
              </label>
              <label class="param-compact">
                <span>Tipo de solo</span>
                <select id="map-ground-theme">
                  ${groundOptions}
                </select>
              </label>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Clima e Crescimento</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-compact">
                <span>Condição ambiental</span>
                <select id="map-condition">
                  ${ENVIRONMENTAL_CONDITION_CATALOG.map(
                    entry =>
                      `<option value="${entry.id}"${(initialRecipe.environmentCondition ?? 'none') === entry.id ? ' selected' : ''}>${entry.label}</option>`,
                  ).join('')}
                </select>
              </label>
              <label class="param-compact">
                <span>Crescimento das árvores <strong id="map-forest-age-stage" class="growth-stage-badge">${initialRecipe.forestAgeYears ? `${initialRecipe.forestAgeYears} anos · ${simulateTreeGrowth({ ageYears: initialRecipe.forestAgeYears }).stage}` : 'Preset'}</strong></span>
                <input id="map-forest-age" type="range" min="0" max="120" step="1" value="${initialRecipe.forestAgeYears ?? 0}" aria-label="Idade simulada das árvores em anos">
              </label>
            </div>
          </details>

          <details class="nature-card" open>
            <summary class="nature-card-head">
              <span>Vento ao vivo</span>
              <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </summary>
            <div class="nature-card-body">
              <label class="param-row">
                <span class="param-label">Força do vento</span>
                <input id="map-wind-strength" type="number" min="0" max="1" step="0.05" value="0">
              </label>
              <label class="param-row">
                <span class="param-label">Velocidade</span>
                <input id="map-wind-speed" type="number" min="0.2" max="2.5" step="0.1" value="1">
              </label>
              <label class="param-row">
                <span class="param-label">Direção (°)</span>
                <input id="map-wind-direction" type="number" min="0" max="360" step="10" value="35">
              </label>
            </div>
          </details>
        </div>
      </form>
    </aside>
  </main>`;
}

export function startMapLab(): void {
  let initialRecipe = createMapCompositionRecipe('flower-garden');
  let loadedFromSharedUrl = false;
  let sharedUrlError: string | null = null;
  const sharedToken = extractBiomeShareTokenFromUrl(`${window.location.search}${window.location.hash}`);
  if (sharedToken) {
    try {
      initialRecipe = decodeBiomeShareToken(sharedToken);
      loadedFromSharedUrl = true;
    } catch (error) {
      sharedUrlError =
        error instanceof Error
          ? `Link de bioma inválido: ${error.message}`
          : 'Link de bioma inválido; carregado bioma padrão.';
    }
  }
  document.title = 'Flora Gen — Montar Mapa';
  document.body.innerHTML = createMapLabMarkup(initialRecipe);

  const canvas = requireControl<HTMLCanvasElement>('map-canvas');
  const form = requireControl<HTMLFormElement>('map-form');
  const statusEl = requireControl<HTMLElement>('map-status');
  const metricsEl = requireControl<HTMLElement>('tree-metrics');
  const subtitleEl = requireControl<HTMLElement>('map-active-subtitle');
  const styleLabelEl = document.querySelector<HTMLElement>('[data-style-label]');

  const seedInput = requireControl<HTMLInputElement>('map-seed');
  const plotRadiusInput = requireControl<HTMLInputElement>('map-plot-radius');
  const densityInput = requireControl<HTMLInputElement>('map-density');
  const lodSelect = requireControl<HTMLSelectElement>('map-lod');
  const includeGroundInput = requireControl<HTMLInputElement>('map-include-ground');
  const groundThemeSelect = requireControl<HTMLSelectElement>('map-ground-theme');
  const conditionSelect = requireControl<HTMLSelectElement>('map-condition');
  const forestAgeInput = requireControl<HTMLInputElement>('map-forest-age');
  const forestAgeStageEl = requireControl<HTMLElement>('map-forest-age-stage');
  const windStrengthInput = requireControl<HTMLInputElement>('map-wind-strength');
  const windSpeedInput = requireControl<HTMLInputElement>('map-wind-speed');
  const windDirectionInput = requireControl<HTMLInputElement>('map-wind-direction');

  const brushLabelEl = requireControl<HTMLElement>('map-brush-label');
  const paletteListEl = requireControl<HTMLElement>('map-palette-list');
  const sceneCountEl = requireControl<HTMLElement>('map-scene-count');
  const sceneListEl = requireControl<HTMLElement>('map-scene-list');
  const selectedCardEl = requireControl<HTMLElement>('map-selected-card');
  const selectedTitleEl = requireControl<HTMLElement>('map-selected-title');
  const selXInput = requireControl<HTMLInputElement>('map-sel-x');
  const selZInput = requireControl<HTMLInputElement>('map-sel-z');
  const selRotInput = requireControl<HTMLInputElement>('map-sel-rot');
  const selScaleInput = requireControl<HTMLInputElement>('map-sel-scale');

  const viewport = createMapViewport(canvas, (stats, drawCalls) => {
    metricsEl.textContent = `${stats.plants} plantas · ${stats.triangles.toLocaleString('pt-BR')} tri · ${drawCalls} draws · ~${formatMeshEstimateKb(stats.triangles)}`;
  });
  const history = createRecipeHistory<MapCompositionRecipe>(initialRecipe, 40);
  const syncSliders = bindNumericSliders(form);

  let currentRecipe: MapCompositionRecipe = initialRecipe;
  let activeToolMode: MapToolMode = 'orbit';
  let activePaletteFilter: PaletteFilterValue = 'all';
  let activeBrush: MapPaletteItem = MAP_PALETTE_ITEMS[0]!;
  let activeTab: 'biomes' | 'plant' | 'scene' | 'environment' = 'biomes';
  let plantStep = 1;

  function showStatus(message: string, isError = false): void {
    setNatureStatus(statusEl, message, isError);
  }

  function updateHistoryButtons(): void {
    requireControl<HTMLButtonElement>('nature-undo').disabled = !history.canUndo();
    requireControl<HTMLButtonElement>('nature-redo').disabled = !history.canRedo();
  }

  function setActiveTab(nextTab: 'biomes' | 'plant' | 'scene' | 'environment'): void {
    activeTab = nextTab;
    for (const tabBtn of document.querySelectorAll<HTMLButtonElement>('[data-map-tab]')) {
      const selected = tabBtn.dataset.mapTab === nextTab;
      tabBtn.setAttribute('aria-selected', String(selected));
    }
    for (const panel of document.querySelectorAll<HTMLElement>('[data-map-panel]')) {
      panel.hidden = panel.dataset.mapPanel !== nextTab;
    }
  }

  function setToolMode(mode: MapToolMode): void {
    activeToolMode = mode;
    viewport.setToolMode(mode);
    canvas.classList.toggle('map-canvas-planting', mode === 'plant');
    canvas.classList.toggle('map-canvas-moving', mode === 'move');
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-map-tool]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.mapTool === mode));
    }
    const toggleBtn = requireControl<HTMLButtonElement>('map-toggle-click-plant');
    toggleBtn.classList.toggle('flora-btn-primary', mode === 'plant');
    toggleBtn.classList.toggle('flora-btn-secondary', mode !== 'plant');
  }

  function getSelectedPlacement(): MapPlacement | undefined {
    if (currentRecipe.selectedId <= 0) return undefined;
    return currentRecipe.placements.find(item => item.id === currentRecipe.selectedId);
  }

  function renderSelectedControls(): void {
    const selected = getSelectedPlacement();
    if (!selected) {
      selectedCardEl.hidden = true;
      return;
    }
    selectedCardEl.hidden = false;
    selectedTitleEl.textContent = `#${selected.id} · ${selected.label}`;
    selXInput.value = String(selected.x);
    selZInput.value = String(selected.z);
    selRotInput.value = String(Math.round(selected.rotation));
    selScaleInput.value = String(selected.scale);
    syncSliders();
  }

  function renderSceneList(): void {
    sceneCountEl.textContent = String(currentRecipe.placements.length);
    sceneListEl.replaceChildren();
    if (currentRecipe.placements.length === 0) {
      const emptyP = document.createElement('p');
      emptyP.className = 'map-empty-state';
      emptyP.textContent =
        'Nenhuma planta no mapa. Escolha um bioma na aba Biomas ou adicione espécies na aba Plantar.';
      sceneListEl.append(emptyP);
      renderSelectedControls();
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const item of currentRecipe.placements) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-scene-item${item.id === currentRecipe.selectedId ? ' is-active' : ''}`;
      btn.dataset.sceneSelect = String(item.id);
      btn.setAttribute('role', 'listitem');

      const lead = document.createElement('span');
      lead.className = 'map-item-lead';

      const swatch = document.createElement('span');
      swatch.className = 'map-item-swatch';
      swatch.style.background =
        item.asset.kind === 'tree'
          ? '#3a7a42'
          : item.asset.kind === 'shrub'
            ? '#4c8e40'
            : '#e55c82';

      const copy = document.createElement('span');
      copy.className = 'map-item-copy';
      const title = document.createElement('strong');
      title.textContent = `#${item.id} · ${item.label}`;
      const meta = document.createElement('small');
      meta.textContent = `X ${item.x.toFixed(1)}m · Z ${item.z.toFixed(1)}m · ${item.scale.toFixed(2)}×`;
      copy.append(title, meta);

      lead.append(swatch, copy);

      const icon = document.createElement('i');
      icon.className = 'ph-bold ph-crosshair-simple';
      icon.setAttribute('aria-hidden', 'true');

      btn.append(lead, icon);
      fragment.append(btn);
    }
    sceneListEl.append(fragment);
    renderSelectedControls();
  }

  function renderPaletteList(): void {
    brushLabelEl.textContent = activeBrush.label;
    const filtered =
      activePaletteFilter === 'all'
        ? MAP_PALETTE_ITEMS
        : MAP_PALETTE_ITEMS.filter(item => item.category === activePaletteFilter);

    paletteListEl.innerHTML = filtered
      .map(item => {
        const isActive = item.id === activeBrush.id ? ' is-active' : '';
        return `<div class="map-palette-item${isActive}" data-palette-select="${item.id}" role="listitem" tabindex="0">
          <span class="map-item-lead">
            <span class="map-item-swatch" style="background:${item.swatch};"></span>
            <span class="map-item-copy">
              <strong>${item.label}</strong>
              <small>${PALETTE_CATEGORY_LABELS[item.category]}</small>
            </span>
          </span>
          <button type="button" class="map-quick-add" data-palette-add="${item.id}" title="Plantar ${item.label}" aria-label="Plantar ${item.label}">
            <i class="ph-bold ph-plus" aria-hidden="true"></i>
          </button>
        </div>`;
      })
      .join('');
  }

  function syncFormFromRecipe(recipe: MapCompositionRecipe): void {
    seedInput.value = recipe.seed;
    plotRadiusInput.value = String(recipe.plotRadius);
    densityInput.value = String(recipe.density);
    lodSelect.value = String(recipe.lod);
    includeGroundInput.checked = recipe.showGround;
    groundThemeSelect.value = recipe.groundTheme;
    conditionSelect.value = recipe.environmentCondition ?? 'none';
    const ageYears = recipe.forestAgeYears ?? 0;
    forestAgeInput.value = String(ageYears);
    forestAgeStageEl.textContent =
      ageYears > 0
        ? `${ageYears} anos · ${simulateTreeGrowth({ ageYears }).stage}`
        : 'Preset';

    const biomeName = BIOME_PRESET_META[recipe.preset].name;
    const styleLabel = getStyleDisplayLabel(recipe.style);
    subtitleEl.textContent = `${biomeName} · ${styleLabel}`;
    if (styleLabelEl) styleLabelEl.textContent = styleLabel;
    syncShaderPopoverSelection(recipe.style);

    for (const card of document.querySelectorAll<HTMLButtonElement>('[data-biome-preset]')) {
      card.classList.toggle('is-active', card.dataset.biomePreset === recipe.preset);
    }
    syncSliders();
  }

  function applyRecipe(
    nextRecipe: MapCompositionRecipe,
    options: { recordHistory?: boolean; frameCamera?: boolean } = {},
  ): void {
    currentRecipe = nextRecipe;
    if (options.recordHistory !== false) {
      history.push(nextRecipe);
    }
    const stats = viewport.sync(nextRecipe, !options.frameCamera);
    metricsEl.textContent = `${stats.plants} plantas · ${stats.triangles.toLocaleString('pt-BR')} tri · ~${formatMeshEstimateKb(stats.triangles)}`;
    syncFormFromRecipe(nextRecipe);
    renderSceneList();
    updateHistoryButtons();
  }

  function plantBrushAt(x: number, z: number): void {
    if (currentRecipe.placements.length >= MAX_MAP_PLACEMENTS) {
      showStatus(`Limite de ${MAX_MAP_PLACEMENTS} plantas no mapa atingido.`, true);
      return;
    }
    const nextRecipe = appendMapPlacement(currentRecipe, activeBrush.asset, x, z);
    const added = nextRecipe.placements[nextRecipe.placements.length - 1];
    applyRecipe(nextRecipe);
    if (added) {
      showStatus(`${added.label} plantada em (${added.x.toFixed(1)}m, ${added.z.toFixed(1)}m).`);
    }
  }

  function plantBrushNearCenter(): void {
    const angle = plantStep++ * 2.39996;
    const radial = Math.min(currentRecipe.plotRadius * 0.72, 0.9 + ((plantStep % 7) * 0.65));
    plantBrushAt(Math.cos(angle) * radial, Math.sin(angle) * radial);
  }

  // Interactive 3D viewport callbacks
  viewport.configureInteraction({
    getPosition(id) {
      const found = currentRecipe.placements.find(item => item.id === id);
      return found ? { x: found.x, z: found.z } : undefined;
    },
    onSelect(id) {
      currentRecipe = { ...currentRecipe, selectedId: id };
      viewport.select(id);
      renderSceneList();
      if (id > 0 && activeTab === 'biomes') {
        setActiveTab('scene');
      }
    },
    onPreviewMove(id, x, z) {
      if (currentRecipe.selectedId === id) {
        selXInput.value = x.toFixed(2);
        selZInput.value = z.toFixed(2);
      }
    },
    onCommitMove(id, x, z) {
      const updated = updateMapPlacement({ ...currentRecipe, selectedId: id }, id, { x, z });
      applyRecipe(updated);
      showStatus(`Posição atualizada para (${x.toFixed(1)}m, ${z.toFixed(1)}m).`);
    },
    onPlantAt(x, z) {
      plantBrushAt(x, z);
    },
  });

  // Top HUD controls
  const categorySelect = requireControl<HTMLSelectElement>('nature-category-select');
  categorySelect.addEventListener('change', () => {
    const next = categorySelect.value;
    window.location.assign(next === 'trees' ? './' : `?props=${encodeURIComponent(next)}`);
  });

  const exportButton = requireControl<HTMLButtonElement>('nature-export-open');
  const exportOptions = requireControl<HTMLElement>('nature-export-options');
  const styleButton = requireControl<HTMLButtonElement>('nature-style-open');
  const shaderPopover = requireControl<HTMLElement>('nature-shader-popover');
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const backdrop = requireControl<HTMLElement>('nature-inspector-backdrop');
  const inspectorOpen = requireControl<HTMLButtonElement>('nature-inspector-open');
  const inspectorClose = requireControl<HTMLButtonElement>('nature-inspector-close');
  const compactLayout = window.matchMedia('(max-width: 780px)');

  function setExportOpen(open: boolean): void {
    exportOptions.hidden = !open;
    exportButton.setAttribute('aria-expanded', String(open));
  }

  function setShaderOpen(open: boolean): void {
    shaderPopover.hidden = !open;
    styleButton.setAttribute('aria-expanded', String(open));
  }

  function setInspectorOpen(open: boolean): void {
    inspector.toggleAttribute('data-drawer-open', open);
    backdrop.hidden = !open || !compactLayout.matches;
    inspectorOpen.setAttribute('aria-expanded', String(open));
  }

  exportButton.addEventListener('click', () => {
    setShaderOpen(false);
    setExportOpen(exportOptions.hasAttribute('hidden'));
  });
  styleButton.addEventListener('click', () => {
    setExportOpen(false);
    setShaderOpen(shaderPopover.hasAttribute('hidden'));
  });
  inspectorOpen.addEventListener('click', () => setInspectorOpen(true));
  inspectorClose.addEventListener('click', () => setInspectorOpen(false));
  backdrop.addEventListener('click', () => setInspectorOpen(false));

  shaderPopover.addEventListener('click', event => {
    const shaderBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-shader-value]');
    if (shaderBtn) {
      const style = shaderBtn.dataset.shaderValue as MapStyle;
      if (style === 'stylized' || style === 'cartoon') {
        applyRecipe({ ...currentRecipe, style });
        showStatus(`Estilo visual: ${getStyleDisplayLabel(style)}.`);
      }
      setShaderOpen(false);
      return;
    }
    const backdropBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-backdrop-id]');
    if (backdropBtn) {
      const presetId = backdropBtn.dataset.backdropId as StudioBackdropId;
      viewport.setStudioPreset(presetId);
      syncBackdropButtons(presetId);
    }
  });

  const themeButton = requireControl<HTMLButtonElement>('nature-night');
  themeButton.addEventListener('click', () => {
    const dark = themeButton.getAttribute('aria-pressed') !== 'true';
    themeButton.setAttribute('aria-pressed', String(dark));
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const icon = themeButton.querySelector('i');
    if (icon) icon.className = dark ? 'ph-bold ph-sun' : 'ph-bold ph-moon';
    viewport.setStudioPreset(dark ? 'studio-dark' : 'studio-light');
    syncBackdropButtons(dark ? 'studio-dark' : 'studio-light');
  });

  requireControl<HTMLButtonElement>('nature-undo').addEventListener('click', () => {
    const prev = history.undo();
    if (prev) {
      applyRecipe(prev, { recordHistory: false });
      showStatus('Alteração desfeita.');
    }
  });

  requireControl<HTMLButtonElement>('nature-redo').addEventListener('click', () => {
    const next = history.redo();
    if (next) {
      applyRecipe(next, { recordHistory: false });
      showStatus('Alteração refeita.');
    }
  });

  // Camera & tool buttons
  requireControl<HTMLButtonElement>('nature-zoom-in').addEventListener('click', () => viewport.zoom(0.84));
  requireControl<HTMLButtonElement>('nature-zoom-out').addEventListener('click', () => viewport.zoom(1.18));
  requireControl<HTMLButtonElement>('nature-camera-reset').addEventListener('click', () => viewport.resetView());
  requireControl<HTMLButtonElement>('map-view-top').addEventListener('click', () => viewport.viewTop());

  enhanceFloraStudioChrome({
    activeStudio: 'composer',
    onCompassSnap: direction => {
      if (direction === 'quarter') viewport.resetView();
      else viewport.viewTop();
    },
  });

  function bindToggle(id: string, onToggle: (enabled: boolean) => void): void {
    const btn = requireControl<HTMLButtonElement>(id);
    btn.addEventListener('click', () => {
      const enabled = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(enabled));
      onToggle(enabled);
    });
  }

  bindToggle('nature-auto-rotate', enabled => viewport.setAutoRotate(enabled));
  bindToggle('nature-grid', enabled => viewport.setGrid(enabled));
  bindToggle('nature-wireframe', enabled => viewport.setWireframe(enabled));
  bindToggle('map-debug-colliders', enabled => {
    viewport.setCollidersVisible(enabled);
    if (enabled) {
      const count = viewport.getSceneColliders().length;
      showStatus(`Overlay de física ativo (${count} cápsulas de colisão no mapa).`);
    } else {
      showStatus('Overlay de cápsulas de colisão ocultado.');
    }
  });

  for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-map-tool]')) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mapTool as MapToolMode;
      setToolMode(mode);
      if (mode === 'plant') {
        showStatus(`Modo plantar ativo (${activeBrush.label}): clique no terreno 3D.`);
      } else if (mode === 'move') {
        showStatus('Modo mover ativo: clique e arraste qualquer planta no solo.');
      }
    });
  }

  // Inspector tabs
  for (const tabBtn of document.querySelectorAll<HTMLButtonElement>('[data-map-tab]')) {
    tabBtn.addEventListener('click', () => {
      setActiveTab(tabBtn.dataset.mapTab as 'biomes' | 'plant' | 'scene' | 'environment');
    });
  }

  // Tab 1: Biomes
  function regenerateBiome(preset: BiomePresetId, nextSeed?: string, useDefaultRadius = false): void {
    const meta = BIOME_PRESET_META[preset];
    const seed = nextSeed ?? currentRecipe.seed;
    const plotRadius = useDefaultRadius
      ? meta.defaultRadius
      : Math.max(4, Math.min(16, Number(plotRadiusInput.value) || meta.defaultRadius));
    const density = Math.max(0.4, Math.min(1.4, Number(densityInput.value) || currentRecipe.density));
    const lod = Number(lodSelect.value) as 0 | 1 | 2;
    const placements = generateBiomePlacements(preset, seed, plotRadius, density);
    applyRecipe(
      {
        ...currentRecipe,
        preset,
        seed,
        groundTheme: meta.defaultGround,
        plotRadius,
        density,
        lod,
        selectedId: placements[0]?.id ?? 0,
        placements,
      },
      { frameCamera: true },
    );
    showStatus(`Bioma ${meta.name} gerado (${placements.length} plantas).`);
  }

  requireControl<HTMLElement>('map-biome-catalog').addEventListener('click', event => {
    const card = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-biome-preset]');
    if (!card) return;
    const preset = card.dataset.biomePreset as BiomePresetId;
    regenerateBiome(preset, `${BIOME_PRESET_META[preset].seedPrefix}-001`, true);
  });

  requireControl<HTMLButtonElement>('map-seed-random').addEventListener('click', () => {
    regenerateBiome(currentRecipe.preset, generateNatureSeed(BIOME_PRESET_META[currentRecipe.preset].seedPrefix));
  });
  requireControl<HTMLButtonElement>('map-regenerate-biome').addEventListener('click', () => {
    regenerateBiome(currentRecipe.preset, seedInput.value.trim() || currentRecipe.seed);
  });
  requireControl<HTMLButtonElement>('map-randomize').addEventListener('click', () => {
    regenerateBiome(currentRecipe.preset, generateNatureSeed(BIOME_PRESET_META[currentRecipe.preset].seedPrefix));
  });
  requireControl<HTMLButtonElement>('map-reset').addEventListener('click', () => {
    regenerateBiome(currentRecipe.preset, `${BIOME_PRESET_META[currentRecipe.preset].seedPrefix}-001`, true);
  });

  lodSelect.addEventListener('change', () => {
    const lod = Number(lodSelect.value) as 0 | 1 | 2;
    applyRecipe({ ...currentRecipe, lod });
  });

  plotRadiusInput.addEventListener('change', () => {
    regenerateBiome(currentRecipe.preset);
  });

  densityInput.addEventListener('change', () => {
    regenerateBiome(currentRecipe.preset);
  });

  // Tab 2: Plant palette
  requireControl<HTMLButtonElement>('map-quick-plant-mode').addEventListener('click', () => {
    setActiveTab('plant');
    setToolMode('plant');
    if (compactLayout.matches) setInspectorOpen(true);
    showStatus(`Clique no terreno para plantar ${activeBrush.label}.`);
  });

  requireControl<HTMLButtonElement>('map-plant-center').addEventListener('click', () => {
    plantBrushNearCenter();
  });

  requireControl<HTMLButtonElement>('map-toggle-click-plant').addEventListener('click', () => {
    const nextMode: MapToolMode = activeToolMode === 'plant' ? 'orbit' : 'plant';
    setToolMode(nextMode);
    if (nextMode === 'plant') {
      showStatus(`Clique no terreno 3D para plantar ${activeBrush.label}.`);
    }
  });

  requireControl<HTMLElement>('map-palette-filters').addEventListener('click', event => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-palette-filter]');
    if (!btn) return;
    activePaletteFilter = btn.dataset.paletteFilter as PaletteFilterValue;
    for (const chip of document.querySelectorAll<HTMLButtonElement>('[data-palette-filter]')) {
      const active = chip.dataset.paletteFilter === activePaletteFilter;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    }
    renderPaletteList();
  });

  paletteListEl.addEventListener('click', event => {
    const addBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-palette-add]');
    if (addBtn) {
      event.stopPropagation();
      const found = MAP_PALETTE_ITEMS.find(item => item.id === addBtn.dataset.paletteAdd);
      if (found) {
        activeBrush = found;
        renderPaletteList();
        plantBrushNearCenter();
      }
      return;
    }
    const row = (event.target as HTMLElement).closest<HTMLElement>('[data-palette-select]');
    if (!row) return;
    const found = MAP_PALETTE_ITEMS.find(item => item.id === row.dataset.paletteSelect);
    if (found) {
      activeBrush = found;
      renderPaletteList();
      showStatus(`Pincel selecionado: ${found.label}.`);
    }
  });

  // Tab 3: Scene outliner & transform controls
  sceneListEl.addEventListener('click', event => {
    const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-scene-select]');
    if (!btn) return;
    const nextId = Number(btn.dataset.sceneSelect) || 0;
    currentRecipe = { ...currentRecipe, selectedId: nextId };
    viewport.select(nextId);
    renderSceneList();
  });

  function updateSelectedTransform(): void {
    const selected = getSelectedPlacement();
    if (!selected) return;
    const x = clampMapCoordinate(Number(selXInput.value));
    const z = clampMapCoordinate(Number(selZInput.value));
    const rotation = normalizeMapRotation(Number(selRotInput.value) || 0);
    const scale = clampMapScale(Number(selScaleInput.value) || 1);
    applyRecipe(updateMapPlacement(currentRecipe, selected.id, { x, z, rotation, scale }));
  }

  selXInput.addEventListener('change', updateSelectedTransform);
  selZInput.addEventListener('change', updateSelectedTransform);
  selRotInput.addEventListener('change', updateSelectedTransform);
  selScaleInput.addEventListener('change', updateSelectedTransform);

  requireControl<HTMLButtonElement>('map-sel-duplicate').addEventListener('click', () => {
    if (currentRecipe.selectedId <= 0) return;
    try {
      const nextRecipe = duplicateMapPlacement(currentRecipe, currentRecipe.selectedId);
      applyRecipe(nextRecipe);
      showStatus('Exemplar duplicado no mapa.');
    } catch (error) {
      showStatus(error instanceof Error ? error.message : 'Limite de exemplares atingido.', true);
    }
  });

  requireControl<HTMLButtonElement>('map-sel-delete').addEventListener('click', () => {
    if (currentRecipe.selectedId <= 0) return;
    applyRecipe(removeMapPlacement(currentRecipe, currentRecipe.selectedId));
    showStatus('Exemplar removido do mapa.');
  });

  requireControl<HTMLButtonElement>('map-clear-all').addEventListener('click', () => {
    if (currentRecipe.placements.length === 0) return;
    applyRecipe({ ...currentRecipe, selectedId: 0, placements: [] });
    showStatus('Mapa limpo. Use a aba Plantar ou Biomas para repovoar.');
  });

  // Tab 4: Environment (ground, climate, growth & wind)
  includeGroundInput.addEventListener('change', () => {
    applyRecipe({ ...currentRecipe, showGround: includeGroundInput.checked });
  });
  groundThemeSelect.addEventListener('change', () => {
    applyRecipe({ ...currentRecipe, groundTheme: groundThemeSelect.value as GroundTheme });
  });
  conditionSelect.addEventListener('change', () => {
    const selected = conditionSelect.value as EnvironmentalCondition;
    const nextRecipe: MapCompositionRecipe = {
      ...currentRecipe,
      ...(selected !== 'none' ? { environmentCondition: selected } : { environmentCondition: undefined }),
    };
    applyRecipe(nextRecipe);
    const label = ENVIRONMENTAL_CONDITION_CATALOG.find(item => item.id === selected)?.label ?? selected;
    showStatus(`Condição ambiental das árvores: ${label}.`);
  });
  forestAgeInput.addEventListener('input', () => {
    const years = Math.round(Number(forestAgeInput.value) || 0);
    forestAgeStageEl.textContent =
      years > 0 ? `${years} anos · ${simulateTreeGrowth({ ageYears: years }).stage}` : 'Preset';
  });
  forestAgeInput.addEventListener('change', () => {
    const years = Math.max(0, Math.min(120, Math.round(Number(forestAgeInput.value) || 0)));
    const nextRecipe: MapCompositionRecipe = {
      ...currentRecipe,
      ...(years > 0 ? { forestAgeYears: years } : { forestAgeYears: undefined }),
    };
    applyRecipe(nextRecipe);
    showStatus(
      years > 0
        ? `Crescimento das árvores simulado em ${years} anos (${simulateTreeGrowth({ ageYears: years }).stage}).`
        : 'Idade das árvores restaurada para o preset original.',
    );
  });

  function updateWind(): void {
    const strength = Math.max(0, Math.min(1, Number(windStrengthInput.value) || 0));
    const speed = Math.max(0.2, Math.min(2.5, Number(windSpeedInput.value) || 1));
    const direction = Math.max(0, Math.min(360, Number(windDirectionInput.value) || 0));
    viewport.setWind(strength, speed, direction);
  }

  windStrengthInput.addEventListener('input', updateWind);
  windSpeedInput.addEventListener('input', updateWind);
  windDirectionInput.addEventListener('input', updateWind);

  // Exports & JSON Import
  async function runExport(buttonId: string, format: string, runner: () => Promise<void>): Promise<void> {
    const btn = requireControl<HTMLButtonElement>(buttonId);
    btn.disabled = true;
    setExportOpen(false);
    showStatus(`Preparando exportação ${format}…`);
    try {
      await runner();
      showStatus(`Mapa exportado em ${format}.`);
    } catch (error) {
      showStatus(error instanceof Error ? error.message : `Falha ao exportar ${format}.`, true);
    } finally {
      btn.disabled = false;
    }
  }

  requireControl<HTMLButtonElement>('map-glb').addEventListener('click', () => {
    void runExport('map-glb', 'GLB', async () => {
      const { serializeGlb } = await import('../../export/asset-glb');
      const colliders = viewport.getSceneColliders();
      const data = await serializeGlb(viewport.getExportGroup(), { colliders });
      downloadFile(data, 'model/gltf-binary', `flora-gen-mapa-${currentRecipe.preset}.glb`);
    });
  });

  requireControl<HTMLButtonElement>('map-obj').addEventListener('click', () => {
    void runExport('map-obj', 'OBJ + MTL', async () => {
      const group = viewport.getExportGroup();
      const baseName = `flora-gen-mapa-${currentRecipe.preset}`;
      const manifest = buildAssetManifest(group, {
        assetId: `biome-${currentRecipe.preset}`,
        category: 'composer',
        speciesId: currentRecipe.preset,
        seed: currentRecipe.seed,
        style: currentRecipe.style,
        lod: currentRecipe.lod,
        baseFilename: baseName,
        formatExtension: 'obj',
        capsules: viewport.getSceneColliders(),
      });
      const zipBytes = buildObjMtlBundleZip(group, baseName, { manifest });
      downloadFile(zipBytes, 'application/zip', `${baseName}-obj-mtl.zip`);
    });
  });

  requireControl<HTMLButtonElement>('map-html').addEventListener('click', () => {
    void runExport('map-html', 'HTML', async () => {
      const { serializeAssetPresentation } = await import('../../export/asset-presentation');
      const group = viewport.getExportGroup();
      const stats = viewport.getStats();
      const html = await serializeAssetPresentation(group, {
        title: `Flora Gen — ${BIOME_PRESET_META[currentRecipe.preset].name}`,
        triangles: stats.triangles,
        meshes: stats.meshes,
      });
      downloadFile(html, 'text/html;charset=utf-8', `flora-gen-mapa-${currentRecipe.preset}.html`);
    });
  });

  requireControl<HTMLButtonElement>('map-json').addEventListener('click', () => {
    setExportOpen(false);
    downloadFile(
      `${JSON.stringify(currentRecipe, null, 2)}\n`,
      'application/json',
      `flora-gen-mapa-${currentRecipe.preset}.json`,
    );
    showStatus('Receita do mapa salva em JSON.');
  });

  const importFileInput = requireControl<HTMLInputElement>('map-import-file');
  requireControl<HTMLButtonElement>('map-import-trigger').addEventListener('click', () => {
    setExportOpen(false);
    importFileInput.click();
  });

  function copySharedBiomeLink(): void {
    setExportOpen(false);
    try {
      const shared = buildBiomeShareUrl(currentRecipe, window.location.origin);
      try {
        window.history.replaceState(null, '', shared.relativeUrl);
      } catch {
        // Ignore history restriction in embedded frames
      }
      const modeLabel = shared.compactPresetMode ? 'compacto' : 'customizado';
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        void navigator.clipboard.writeText(shared.url).then(
          () => showStatus(`Link do bioma copiado (${shared.token.length} chars · ${modeLabel}).`),
          () => showStatus(`Link atualizado na URL (${shared.token.length} chars · ${modeLabel}).`),
        );
      } else {
        showStatus(`Link atualizado na URL (${shared.token.length} chars · ${modeLabel}).`);
      }
    } catch (error) {
      showStatus(
        error instanceof Error ? error.message : 'Não foi possível gerar link compartilhável.',
        true,
      );
    }
  }

  requireControl<HTMLButtonElement>('map-share-link').addEventListener('click', copySharedBiomeLink);
  requireControl<HTMLButtonElement>('map-share-menu-btn').addEventListener('click', copySharedBiomeLink);

  bindRecipeImport(
    importFileInput,
    migrateAndParseMapCompositionRecipe,
    imported => {
      applyRecipe(imported.recipe, { frameCamera: true });
      showStatus(
        imported.migrated
          ? `${formatMigrationStatus(imported)} (${imported.recipe.placements.length} plantas).`
          : `Mapa importado (${imported.recipe.placements.length} plantas).`,
      );
    },
    message => showStatus(message, true),
  );

  // Dismiss popovers & keyboard shortcuts
  document.addEventListener('click', event => {
    if (!(event.target instanceof Node)) return;
    if (!exportOptions.hidden && !exportOptions.contains(event.target) && !exportButton.contains(event.target)) {
      setExportOpen(false);
    }
    if (!shaderPopover.hidden && !shaderPopover.contains(event.target) && !styleButton.contains(event.target)) {
      setShaderOpen(false);
    }
  });

  document.addEventListener('keydown', event => {
    const target = event.target as HTMLElement | null;
    const isEditing =
      target instanceof HTMLInputElement
      || target instanceof HTMLTextAreaElement
      || target instanceof HTMLSelectElement;

    if ((event.ctrlKey || event.metaKey) && !isEditing) {
      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        const prev = history.undo();
        if (prev) applyRecipe(prev, { recordHistory: false });
        return;
      }
      if (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) {
        event.preventDefault();
        const next = history.redo();
        if (next) applyRecipe(next, { recordHistory: false });
        return;
      }
    }

    if (event.key === 'Escape') {
      setExportOpen(false);
      setShaderOpen(false);
      if (activeToolMode !== 'orbit') setToolMode('orbit');
      if (compactLayout.matches) setInspectorOpen(false);
      return;
    }

    if (isEditing) return;

    if (event.key === '1') setToolMode('orbit');
    else if (event.key === '2') setToolMode('move');
    else if (event.key === '3') setToolMode('plant');
    else if (event.key.toLowerCase() === 'f') viewport.resetView();
    else if (event.key.toLowerCase() === 't') viewport.viewTop();
    else if ((event.key === 'Delete' || event.key === 'Backspace') && currentRecipe.selectedId > 0) {
      event.preventDefault();
      applyRecipe(removeMapPlacement(currentRecipe, currentRecipe.selectedId));
      showStatus('Exemplar removido do mapa.');
    }
  });

  window.addEventListener('pagehide', () => viewport.dispose(), { once: true });

  // Initial render
  syncBackdropButtons('studio-light');
  renderPaletteList();
  applyRecipe(initialRecipe, { recordHistory: false, frameCamera: true });
  if (loadedFromSharedUrl) {
    showStatus(
      `Bioma compartilhado carregado: ${BIOME_PRESET_META[initialRecipe.preset].name} (${initialRecipe.placements.length} plantas).`,
    );
  } else if (sharedUrlError) {
    showStatus(sharedUrlError, true);
  }
}
