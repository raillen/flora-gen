import * as Three from 'three';
import { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { VegetationTextureKind } from '../../generators/vegetation/deciduous-tree';
import { createBakeSources } from '../../generators/vegetation/vegetation-v6';
import {
  createTreeRecipe,
  crownDefaultsV9,
  flowerDefaultsV5,
  fusionDefaultsV8,
  materialDefaultsV10,
  ornamentalPresets,
  parseTreeRecipe,
  treePresets,
  vegetationDefaults,
  woodDefaultsV7,
} from '../../model/assets/tree';
import type { OrnamentalPreset, TreeParameters, TreeRecipe, TreeSpecies } from '../../model/assets/tree';
import { supportsTreeStyle } from '../../model/assets/compatibility';
import { styleNames, treeStyles } from '../../model/assets/vegetation-style';
import type { TreeStyle } from '../../model/assets/vegetation-style';
import { generateBarkPixelsV7 } from '../../rendering/vegetation/bark-v7';
import type { BarkPixels } from '../../rendering/vegetation/bark-v7';
import { createBarkTexture, createFoliageAtlas } from '../../rendering/vegetation/botanical-textures';
import { createBarkMapsV4, createFlowerAtlasV4, createFoliageAtlasV4 } from '../../rendering/vegetation/botanical-textures-v4';
import { bakeFlowerMaps } from '../../rendering/vegetation/flower-bake-v6';
import type { BakedFlowerMaps } from '../../rendering/vegetation/flower-bake-v6';
import { createSingleFlowerAtlasV5 } from '../../rendering/vegetation/flower-textures-v5';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { materialOnlyEdit, refreshArtMaterials } from '../../rendering/vegetation/vegetation-style-material';
import {
  bindNatureCameraTools,
  bindNatureWorkspace,
  bindRecipeImport,
  createNatureCategoryMarkup,
  createNatureHeaderMarkup,
  createNatureInspectorBackdropMarkup,
  createNatureInspectorCloseMarkup,
  createNatureInspectorOpenMarkup,
  createPixelCanvas,
  downloadCanvasPng,
  generateNatureSeed,
  requireControl,
  setNatureStatus,
} from './lab-shared';
import './nature-lab.css';
import { bindNatureExports } from './nature-exports';
import { labelFor, natureNode, organizeNatureInspector } from './nature-inspector';
import { bindPresetThumbnails } from './preset-thumbnails';
import { bindLiveVegetation, bindNumericSliders, bindStyleControls, styleOptionsMarkup } from './vegetation-style-controls';

const coreFields: readonly [
  keyof Pick<TreeParameters, 'height' | 'trunkRadius' | 'curvature' | 'crownWidth' | 'density' | 'rootExposure'>,
  string,
  number,
  number,
][] = [
  ['height', 'Altura nominal (m)', 1.5, 12],
  ['trunkRadius', 'Raio do tronco (m)', 0.06, 0.9],
  ['curvature', 'Curvatura', 0, 1],
  ['crownWidth', 'Largura da copa', 0.45, 1.5],
  ['density', 'Densidade dos galhos', 0.2, 1],
  ['rootExposure', 'Raízes expostas', 0, 1],
];

const advancedFields = [
  ['branchStart', 'Início da copa', 0.15, 0.70],
  ['branchSpread', 'Abertura dos galhos', 0.55, 1.5],
  ['asymmetry', 'Assimetria', 0, 1],
  ['leafDensity', 'Densidade de folhas', 0, 1],
  ['leafScale', 'Escala das folhas', 0.45, 1.7],
  ['flowerDensity', 'Densidade de flores', 0, 1],
  ['flowerScale', 'Escala das flores', 0.5, 1.6],
  ['barkRelief', 'Relevo da casca', 0, 1],
  ['moss', 'Musgo na casca', 0, 1],
] as const;

const flowerFields = [
  ['flowerDiameter', 'Diâmetro da flor (m)', 0.04, 0.25],
  ['flowersPerCluster', 'Flores por cacho', 3, 18],
  ['clusterSpread', 'Raio do cacho (m)', 0.05, 0.6],
  ['clusterDepth', 'Profundidade do cacho', 0.3, 1.5],
  ['bloomOpening', 'Abertura da corola', 0.15, 1.2],
  ['tubeRatio', 'Comprimento relativo do tubo', 0.5, 1.8],
  ['petalRuffle', 'Ondulação das pétalas', 0, 0.25],
  ['cardBend', 'Dobra dos cards', 0, 0.4],
] as const;

const woodFields = [
  ['rootFlare', 'Alargamento da base', 0, 1.4],
  ['rootCount', 'Contrafortes radiais', 3, 9],
  ['woodTwist', 'Torção da madeira', 0, 1],
  ['branchVariation', 'Irregularidade dos galhos', 0, 1],
  ['barkScale', 'Escala da casca (repetições/m)', 0.5, 3],
  ['barkFissures', 'Fissuras da casca', 0, 1],
  ['lichen', 'Líquens', 0, 1],
] as const;

const fusionFields = [
  ['rootLength', 'Comprimento das raízes (× raio)', 1, 6],
  ['junctionBlend', 'Suavidade das junções', 0, 1],
  ['woodResolution', 'Resolução volumétrica', 48, 112],
] as const;

const crownFields = [
  ['crownFill', 'Preenchimento interno', 0, 1],
  ['crownLobes', 'Lobos da copa', 2, 9],
  ['crownDepth', 'Profundidade vertical', 0.55, 1.5],
  ['crownGap', 'Espaçamento dos cachos', 0, 1],
] as const;

const materialFields = [
  ['barkFibers', 'Fibras da casca', 0, 1],
  ['barkWeathering', 'Envelhecimento da casca', 0, 1],
  ['leafTransmission', 'Luz traseira das folhas', 0, 1],
  ['flowerTransmission', 'Luz traseira das flores', 0, 1],
] as const;

const ipeLabels: Record<OrnamentalPreset, string> = {
  'ipe-yellow': 'Ipê-amarelo',
  'ipe-pink': 'Ipê-rosa',
  'ipe-purple': 'Ipê-roxo',
  'ipe-white': 'Ipê-branco',
};

const modelLabels: Record<string, string> = {
  oak: 'Carvalho',
  willow: 'Salgueiro',
  maple: 'Bordo',
  birch: 'Bétula',
  ...ipeLabels,
};

function renderNumericFields(
  fields: readonly (readonly [string, string, number, number])[],
  integerKeys: readonly string[] = [],
): string {
  return fields
    .map(
      ([key, label, minimum, maximum]) =>
        `<label>${label}<input id="tree-${key}" type="number" min="${minimum}" max="${maximum}" step="${integerKeys.includes(key) ? 1 : 'any'}" required></label>`,
    )
    .join('');
}

function createTreeLabMarkup(): string {
  const ornamentalOptions = ornamentalPresets.map(id => `<option value="${id}">${ipeLabels[id]}</option>`).join('');
  return `<div class="tree-lab">
    <main class="tree-stage">
      ${createNatureHeaderMarkup()}
      <canvas id="tree-canvas" tabindex="0" aria-label="Visualização tridimensional da árvore" aria-describedby="nature-controls-help"></canvas>
      <p id="nature-controls-help" class="sr-only">Use as setas para orbitar, Shift e setas para deslocar, mais e menos para ajustar o zoom.</p>
      <div class="viewport-view-actions">
        ${createNatureCategoryMarkup('trees')}
        <button id="nature-style-open" type="button" class="studio-button view-style-button" aria-label="Abrir aparência e estilo" aria-controls="nature-inspector" aria-expanded="false"><i class="ph-bold ph-sparkle" aria-hidden="true"></i><span id="nature-style-label">Stylized HQ</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i></button>
        <button id="nature-night" type="button" class="studio-icon-button" aria-label="Alternar dia e noite" title="Alternar dia e noite" aria-pressed="false"><i class="ph-bold ph-sun" aria-hidden="true"></i></button>
      </div>
      <div class="viewport-navigation">
        <div class="viewport-navigation-group" role="toolbar" aria-label="Câmera e foco">
          <button id="nature-zoom-in" type="button" class="studio-icon-button" title="Aproximar" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="studio-icon-button" title="Afastar" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button id="nature-camera-reset" type="button" class="studio-icon-button" title="Reenquadrar" aria-label="Reenquadrar"><i class="ph-bold ph-arrows-in-cardinal" aria-hidden="true"></i></button>
          <button id="nature-auto-rotate" type="button" class="studio-icon-button" title="Rotação automática" aria-label="Rotação automática" aria-pressed="false"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button id="nature-grid" type="button" class="studio-icon-button" title="Mostrar ou ocultar grade" aria-label="Mostrar ou ocultar grade" aria-pressed="true"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="studio-icon-button" title="Wireframe" aria-label="Wireframe" aria-pressed="false"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button id="tree-focus-flowers" type="button" class="studio-icon-button" title="Cacho próximo" aria-label="Cacho próximo"><i class="ph-bold ph-flower-lotus" aria-hidden="true"></i></button>
          <button id="tree-focus-wood" type="button" class="studio-icon-button" title="Tronco e raízes" aria-label="Tronco e raízes"><i class="ph-bold ph-tree" aria-hidden="true"></i></button>
        </div>
        <span class="viewport-gesture-hint"><i class="ph ph-mouse" aria-hidden="true"></i> Esq: Orbitar · Dir/Shift: Pan · Scroll: Zoom</span>
      </div>
      <div class="viewport-model-actions">
        <button id="tree-random" type="button" class="studio-button" aria-label="Aleatório"><i class="ph-bold ph-shuffle" aria-hidden="true"></i><span>Aleatório</span></button>
        <div class="nature-export-control">
          <button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-label="Exportar" aria-controls="nature-export-options" aria-expanded="false"><i class="ph-bold ph-download-simple" aria-hidden="true"></i><span>Exportar</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i></button>
          <div id="nature-export-options" class="studio-popover nature-export-options" role="group" aria-label="Formatos de exportação" hidden>
            <button id="tree-glb" type="button"><strong>GLB</strong><span>Modelo com materiais e texturas</span></button>
            <button id="tree-obj" type="button"><strong>OBJ</strong><span>Geometria, UVs e normais</span></button>
            <button id="tree-json" type="button"><strong>JSON</strong><span>Receita editável do modelo</span></button>
            <button id="tree-html" type="button"><strong>HTML</strong><span>Apresentação 3D interativa</span></button>
          </div>
        </div>
        ${createNatureInspectorOpenMarkup()}
      </div>
      <p id="tree-status" class="viewport-feedback" role="status" aria-live="polite"></p>
    </main>
    ${createNatureInspectorBackdropMarkup()}
    <aside id="nature-inspector" aria-labelledby="nature-inspector-title">
      <div class="nature-heading">
        <div><span>VEGETAÇÃO / ÁRVORES</span><h1 id="nature-inspector-title">Inspetor de árvores</h1><p>Escolha um modelo e personalize sua geometria.</p></div>
        ${createNatureInspectorCloseMarkup()}
      </div>
      <form id="tree-form">
        <label>Gerador
          <select id="tree-version">
            <option value="10">V10 — materiais e luz vegetal</option>
            <option value="9">V9 — copa e cachos</option>
            <option value="8">V8 — madeira fundida</option>
            <option value="7">V7 — madeira e copa orgânica</option>
            <option value="6">V6 — atlas baked e LOD</option>
            <option value="5">V5 — flores individuais</option>
            <option value="4">V4 — ipês e casca PBR</option>
            <option value="3">V3 — folhas e vento</option>
            <option value="2">V2 — copas lobadas</option>
            <option value="1">V1 — original</option>
          </select>
        </label>
        <label hidden>Forma legada<select id="tree-form-kind"><option value="tree">Árvore</option><option value="shrub">Arbusto legado</option></select></label>
        <label>Estilo geométrico<select id="tree-art-style">${styleOptionsMarkup(treeStyles)}</select></label>
        <div id="tree-model-cards" class="nature-catalog"></div>
        <label>Espécie<select id="tree-species"><option value="oak">Carvalho</option><option value="willow">Salgueiro</option><option value="maple">Bordo</option><option value="birch">Bétula</option>${ornamentalOptions}</select></label>
        <label>Seed<input id="tree-seed" maxlength="128" required autocomplete="off"></label>
        <label>Estação<select id="tree-season"><option value="spring">Primavera</option><option value="summer">Verão</option><option value="autumn">Outono</option><option value="winter">Inverno</option></select></label>
        <label>Idade<select id="tree-age"><option value="young">Jovem</option><option value="adult">Adulta</option><option value="old">Antiga</option></select></label>
        <label>Saúde<select id="tree-health"><option value="healthy">Saudável</option><option value="dry">Seca</option><option value="dead">Morta</option></select></label>
        <label>Detalhe<select id="tree-lod"><option value="0">LOD0 — próximo</option><option value="1">LOD1 — médio</option><option value="2">LOD2 — distante</option></select></label>
        ${renderNumericFields(coreFields)}
        <fieldset id="tree-v4-fields" class="tree-wind" style="grid-column:1/-1"><legend>Variedade e floração · V4+</legend>
          <label>Formato da copa<select id="tree-crown-shape"><option value="natural">Natural</option><option value="rounded">Arredondada</option><option value="columnar">Colunar</option><option value="open">Aberta</option><option value="spreading">Espalhada</option></select></label>
          <label>Estágio vegetal<select id="tree-bloom-stage"><option value="foliage">Folhagem</option><option value="buds">Botões florais</option><option value="bloom">Florada</option><option value="fading">Pós-florada</option><option value="bare">Sem folhas</option></select></label>
          ${renderNumericFields(advancedFields)}
        </fieldset>
        <fieldset id="tree-v5-fields" class="tree-wind" style="grid-column:1/-1"><legend>Flor individual · V5+</legend>
          <label>Representação<select id="tree-flower-model"><option value="hybrid">Híbrida</option><option value="cards">Cards individuais</option><option value="corolla">Corolas 3D</option><option value="baked">Cachos baked (V6)</option></select></label>
          <label id="tree-corolla-label">Fração 3D no híbrido<input id="tree-corollaFraction" type="number" min="0" max="1" step="any" value="0.15" required></label>
          ${renderNumericFields(flowerFields, ['flowersPerCluster'])}
          <button id="tree-full-bloom" type="button">Ipê · Florada cheia (baked)</button>
        </fieldset>
        <fieldset id="tree-v7-fields" class="tree-wind" style="grid-column:1/-1"><legend>Madeira orgânica · V7</legend>${renderNumericFields(woodFields, ['rootCount'])}</fieldset>
        <fieldset id="tree-v8-fields" class="tree-wind" style="grid-column:1/-1"><legend>Fusão volumétrica · V8+</legend>${renderNumericFields(fusionFields, ['woodResolution'])}</fieldset>
        <fieldset id="tree-v9-fields" class="tree-wind" style="grid-column:1/-1"><legend>Arquitetura de copa · V9+</legend>${renderNumericFields(crownFields, ['crownLobes'])}</fieldset>
        <fieldset id="tree-v10-fields" class="tree-wind" style="grid-column:1/-1"><legend>Acabamento e luz · V10</legend>${renderNumericFields(materialFields)}</fieldset>
        <fieldset id="tree-style-options" class="tree-wind"></fieldset>
        <div class="nature-submit"><span class="nature-live">Atualização automática</span><button type="button" id="tree-restore">Restaurar</button></div>
      </form>
      <fieldset id="tree-motion" class="tree-wind"><legend>Vento · V3–V10</legend>
        <label><span>Intensidade <output id="wind-value">35%</output></span><input id="tree-wind" type="range" min="0" max="100" value="35"></label>
        <label>Velocidade<input id="tree-wind-speed" type="range" min="0.25" max="3" step="0.05" value="1"></label>
        <label>Direção (°)<input id="tree-wind-direction" type="range" min="0" max="360" value="30"></label>
        <button id="tree-wind-toggle" type="button">Pausar vento</button>
      </fieldset>
      <div id="tree-downloads" class="tree-export">
        <button id="tree-foliage-png">Atlas PNG</button><button id="tree-bark-png">Casca PNG</button>
        <button id="tree-flower-png">Flores PNG</button><button id="tree-flower-normal-png">Normal floral PNG</button>
        <button id="tree-flower-depth-png">Profundidade floral PNG</button><button id="tree-normal-png">Normal PNG</button>
        <button id="tree-roughness-png">Roughness PNG</button><button id="tree-bark-height-png">Height da casca PNG</button>
        <label class="tree-import">Importar receita<input id="tree-import" type="file" accept=".json,application/json"></label>
      </div>
      <p class="tree-note">OBJ estático inclui geometria, UVs e normais. Baixe os PNGs separadamente; MTL/GLB e vento exportável continuam pendentes.</p>
    </aside>
  </div>`;
}

function setupTreeInspectorLayout(form: HTMLFormElement): HTMLDetailsElement {
  const labelNodes = (keys: readonly string[]) => keys.map(labelFor);
  organizeNatureInspector(form.parentElement!, [
    { name: 'Modelos', nodes: [natureNode('tree-model-cards'), ...labelNodes(['tree-species', 'tree-art-style', 'tree-seed', 'tree-version', 'tree-form-kind', 'tree-lod'])] },
    { name: 'Geometria', nodes: [...labelNodes(coreFields.map(([key]) => `tree-${key}`)), natureNode('tree-v7-fields'), natureNode('tree-v8-fields'), natureNode('tree-v9-fields')] },
    { name: 'Aparência', nodes: [...labelNodes(['tree-season', 'tree-age', 'tree-health']), natureNode('tree-v4-fields'), natureNode('tree-v5-fields'), natureNode('tree-v10-fields'), natureNode('tree-style-options')] },
    { name: 'Cena / Exportar', nodes: [natureNode('tree-motion'), natureNode('tree-downloads')] },
  ]);

  const versionLabel = labelFor('tree-version');
  const versionDetails = document.createElement('details');
  const versionSummary = document.createElement('summary');
  versionDetails.className = 'nature-advanced';
  versionSummary.textContent = 'Versão técnica do gerador';
  versionLabel.before(versionDetails);
  versionDetails.append(versionSummary, versionLabel);
  labelFor('tree-species').hidden = true;

  for (const [id, title] of [
    ['tree-v7-fields', 'Madeira orgânica'],
    ['tree-v8-fields', 'Fusão volumétrica'],
    ['tree-v9-fields', 'Arquitetura de copa'],
    ['tree-v5-fields', 'Flor individual'],
    ['tree-v10-fields', 'Acabamento e luz'],
  ] as const) {
    const node = requireControl(id);
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    details.className = 'nature-advanced';
    summary.textContent = title;
    node.before(details);
    details.append(summary, node);
  }

  // Export buttons are not submit buttons now that they live in the form.
  form.querySelectorAll<HTMLButtonElement>('.tree-export button').forEach(button => {
    button.type = 'button';
  });
  const submitBar = form.querySelector<HTMLElement>('.nature-submit');
  if (submitBar) form.append(submitBar);

  const catalog = requireControl('tree-model-cards');
  for (const [key, name] of Object.entries(modelLabels)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.model = key;
    button.className = 'nature-preset';
    const art = document.createElement('span');
    art.className = `nature-preset-art ${key}`;
    art.setAttribute('aria-hidden', 'true');
    art.append(document.createElement('i'));
    button.append(art, document.createTextNode(name));
    catalog.append(button);
    button.addEventListener('click', () => {
      const selector = requireControl<HTMLSelectElement>('tree-species');
      selector.value = key;
      selector.dispatchEvent(new Event('change'));
    });
  }

  return versionDetails;
}

function readTreeRecipeFromControls(
  currentRecipe: TreeRecipe,
  readStyleOptions: () => ReturnType<ReturnType<typeof bindStyleControls>['read']>,
): TreeRecipe {
  const version = Number(requireControl<HTMLSelectElement>('tree-version').value);
  const selection = requireControl<HTMLSelectElement>('tree-species').value;
  const ornamental = selection.startsWith('ipe-') ? selection : undefined;
  const parameters = Object.fromEntries(
    coreFields.map(([key]) => [key, requireControl<HTMLInputElement>(`tree-${key}`).valueAsNumber]),
  );

  const radiusInput = requireControl<HTMLInputElement>('tree-trunkRadius');
  const radiusLimit = parameters.height! * 0.12;
  if (parameters.trunkRadius! > radiusLimit) {
    parameters.trunkRadius = Math.max(0.06, Math.floor(radiusLimit * 1000) / 1000);
    radiusInput.value = String(parameters.trunkRadius);
  }
  radiusInput.max = String(Math.min(0.9, radiusLimit));

  const advanced =
    version >= 4
      ? {
          ...Object.fromEntries(advancedFields.map(([key]) => [key, requireControl<HTMLInputElement>(`tree-${key}`).valueAsNumber])),
          crownShape: requireControl<HTMLSelectElement>('tree-crown-shape').value,
          bloomStage: requireControl<HTMLSelectElement>('tree-bloom-stage').value,
          ...(ornamental ? { ornamental } : {}),
        }
      : {};

  const selectedFlowerModel = requireControl<HTMLSelectElement>('tree-flower-model').value;
  const floral =
    version >= 5
      ? {
          ...Object.fromEntries(flowerFields.map(([key]) => [key, requireControl<HTMLInputElement>(`tree-${key}`).valueAsNumber])),
          flowerModel: version === 5 && selectedFlowerModel === 'baked' ? 'hybrid' : selectedFlowerModel,
          ...(version >= 6 ? { corollaFraction: requireControl<HTMLInputElement>('tree-corollaFraction').valueAsNumber } : {}),
        }
      : {};

  const wood = version >= 7 ? Object.fromEntries(woodFields.map(([key]) => [key, requireControl<HTMLInputElement>(`tree-${key}`).valueAsNumber])) : {};
  const newerKeys = [
    ...fusionFields.map(field => [8, field[0]] as const),
    ...crownFields.map(field => [9, field[0]] as const),
    ...materialFields.map(field => [10, field[0]] as const),
  ];
  const newer = Object.fromEntries(
    newerKeys
      .filter(([requiredVersion]) => version >= requiredVersion)
      .map(([, key]) => [key, requireControl<HTMLInputElement>(`tree-${key}`).valueAsNumber]),
  );

  const style = version === 10 ? (requireControl<HTMLSelectElement>('tree-art-style').value as TreeStyle) : 'faceted';
  const legacyShrub = version >= 3 && requireControl<HTMLSelectElement>('tree-form-kind').value === 'shrub' && !ornamental;

  return parseTreeRecipe({
    ...currentRecipe,
    style,
    styleOptions: style === 'faceted' ? undefined : readStyleOptions(),
    generatorVersion: version,
    seed: requireControl<HTMLInputElement>('tree-seed').value,
    lod: Number(requireControl<HTMLSelectElement>('tree-lod').value),
    parameters: {
      ...parameters,
      ...advanced,
      ...floral,
      ...wood,
      ...newer,
      ...(legacyShrub ? { form: 'shrub' } : {}),
      species: ornamental ? 'oak' : selection,
      season: requireControl<HTMLSelectElement>('tree-season').value,
      age: requireControl<HTMLSelectElement>('tree-age').value,
      health: requireControl<HTMLSelectElement>('tree-health').value,
    },
  });
}

export function startTreeLab(): void {
  document.body.innerHTML = createTreeLabMarkup();
  document.title = 'Flora Gen · Árvores';

  const form = requireControl<HTMLFormElement>('tree-form');
  const versionDetails = setupTreeInspectorLayout(form);
  const styleControls = bindStyleControls(requireControl('tree-style-options'));
  const syncSliders = bindNumericSliders(form);
  const status = requireControl<HTMLParagraphElement>('tree-status');
  const catalog = requireControl('tree-model-cards');

  let recipe = createTreeRecipe();
  let asset: ReturnType<typeof generateDeciduousTree> | undefined;
  let drawCalls = 0;
  let lastStylizedVersion: TreeRecipe['generatorVersion'] = 10;
  let cachedBake: { key: string; maps: BakedFlowerMaps } | undefined;
  let cachedBark: { key: string; maps: BarkPixels } | undefined;
  let windPaused = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function floralBake(value: TreeRecipe): BakedFlowerMaps {
    const p = value.parameters;
    const key = JSON.stringify([
      value.seed, p.ornamental, p.form, p.bloomStage, p.flowerDiameter, p.flowerScale,
      p.flowersPerCluster, p.clusterSpread, p.clusterDepth, p.bloomOpening, p.tubeRatio, p.petalRuffle,
    ]);
    if (cachedBake?.key !== key) cachedBake = { key, maps: bakeFlowerMaps(createBakeSources(value)) };
    return cachedBake.maps;
  }

  function barkBake(value: TreeRecipe): BarkPixels {
    const p = value.parameters;
    const key = JSON.stringify([
      p.species, Boolean(p.ornamental), p.age, p.health, p.barkRelief, p.barkFissures,
      p.moss, p.lichen, value.generatorVersion >= 10, p.barkFibers, p.barkWeathering,
    ]);
    if (cachedBark?.key !== key) cachedBark = { key, maps: generateBarkPixelsV7(p, 1024, value.generatorVersion >= 10) };
    return cachedBark.maps;
  }

  function updateMetrics(): void {
    if (!asset) return;
    const metrics = requireControl('tree-metrics');
    metrics.textContent = `${asset.triangles.toLocaleString('pt-BR')} tris · ${asset.group.children.length} meshes`;
    metrics.title = `${drawCalls} chamadas (viewport) · ${asset.metadata.dimensions[1].toFixed(2)} m`;
  }

  const viewport = createTreeViewport(requireControl<HTMLCanvasElement>('tree-canvas'), calls => {
    drawCalls = calls;
    updateMetrics();
  });

  function updateWind(): void {
    const intensity = Number(requireControl<HTMLInputElement>('tree-wind').value);
    requireControl('wind-value').textContent = `${intensity}%`;
    requireControl('tree-wind-toggle').textContent = windPaused ? 'Ativar vento' : 'Pausar vento';
    viewport.setWind(
      windPaused ? 0 : intensity / 100,
      Number(requireControl<HTMLInputElement>('tree-wind-speed').value),
      (Number(requireControl<HTMLInputElement>('tree-wind-direction').value) * Math.PI) / 180,
    );
  }

  function setControls(value: TreeRecipe): void {
    const p = value.parameters;
    requireControl<HTMLSelectElement>('tree-version').value = String(value.generatorVersion);
    const styleSelect = requireControl<HTMLSelectElement>('tree-art-style');
    for (const option of styleSelect.options) {
      option.disabled = !supportsTreeStyle(value.generatorVersion, option.value as TreeStyle, p.form);
    }
    styleSelect.value = value.style;
    styleControls.show(value.style, value.styleOptions);
    versionDetails.hidden = value.style !== 'faceted';
    if (value.style === 'faceted') lastStylizedVersion = value.generatorVersion;

    for (const card of catalog.querySelectorAll<HTMLButtonElement>('[data-model]')) {
      card.setAttribute('aria-pressed', String(card.dataset.model === (p.ornamental ?? p.species)));
      card.disabled = value.generatorVersion < 4 && Boolean(card.dataset.model?.startsWith('ipe-'));
    }

    labelFor('tree-form-kind').hidden = p.form !== 'shrub';
    requireControl<HTMLSelectElement>('tree-art-style').disabled = p.form === 'shrub';
    requireControl<HTMLSelectElement>('tree-form-kind').value = p.form ?? 'tree';
    requireControl<HTMLSelectElement>('tree-form-kind').disabled = value.generatorVersion < 3 || Boolean(p.ornamental);

    requireControl<HTMLFieldSetElement>('tree-v4-fields').disabled = value.generatorVersion < 4;
    requireControl('tree-v4-fields').hidden = value.generatorVersion < 4;
    for (const option of requireControl<HTMLSelectElement>('tree-species').options) {
      if (option.value.startsWith('ipe-')) option.disabled = value.generatorVersion < 4;
    }

    requireControl<HTMLSelectElement>('tree-crown-shape').value = p.crownShape ?? vegetationDefaults.crownShape;
    requireControl<HTMLSelectElement>('tree-bloom-stage').value = p.bloomStage ?? (p.ornamental ? 'bloom' : 'foliage');
    for (const [key] of advancedFields) {
      requireControl<HTMLInputElement>(`tree-${key}`).value = String(p[key] ?? vegetationDefaults[key]);
    }

    requireControl<HTMLFieldSetElement>('tree-v5-fields').disabled = value.generatorVersion < 5;
    requireControl('tree-v5-fields').hidden = value.generatorVersion < 5;
    requireControl<HTMLSelectElement>('tree-flower-model').value = p.flowerModel ?? flowerDefaultsV5.flowerModel;
    const fraction = requireControl<HTMLInputElement>('tree-corollaFraction');
    fraction.disabled = value.generatorVersion < 6;
    fraction.value = String(p.corollaFraction ?? 0.15);
    requireControl('tree-corolla-label').hidden = value.generatorVersion < 6;
    requireControl<HTMLButtonElement>('tree-full-bloom').disabled = value.generatorVersion < 6 || !p.ornamental;

    for (const option of requireControl<HTMLSelectElement>('tree-flower-model').options) {
      if (option.value === 'baked') option.disabled = value.generatorVersion < 6;
    }
    for (const id of ['tree-flower-normal-png', 'tree-flower-depth-png']) {
      requireControl<HTMLButtonElement>(id).disabled = value.generatorVersion < 6;
    }
    for (const [key] of flowerFields) {
      requireControl<HTMLInputElement>(`tree-${key}`).value = String(p[key] ?? flowerDefaultsV5[key]);
    }

    requireControl<HTMLFieldSetElement>('tree-v7-fields').disabled = value.generatorVersion < 7;
    requireControl('tree-v7-fields').hidden = value.generatorVersion < 7;
    requireControl<HTMLButtonElement>('tree-bark-height-png').disabled = value.generatorVersion < 7;
    for (const [key] of woodFields) {
      requireControl<HTMLInputElement>(`tree-${key}`).value = String(p[key] ?? woodDefaultsV7[key]);
    }

    for (const [version, controls, defaults] of [
      [8, fusionFields, fusionDefaultsV8],
      [9, crownFields, crownDefaultsV9],
      [10, materialFields, materialDefaultsV10],
    ] as const) {
      const fieldset = requireControl<HTMLFieldSetElement>(`tree-v${version}-fields`);
      fieldset.disabled = value.generatorVersion < version;
      fieldset.hidden = fieldset.disabled;
      for (const [key] of controls) {
        requireControl<HTMLInputElement>(`tree-${key}`).value = String(p[key] ?? (defaults as Record<string, number>)[key]);
      }
    }

    if (value.style !== 'faceted') {
      for (const id of ['tree-v7-fields', 'tree-v8-fields', 'tree-v9-fields', 'tree-v10-fields', 'tree-v5-fields']) {
        const node = requireControl<HTMLFieldSetElement>(id);
        node.hidden = true;
        node.disabled = true;
      }
    }

    for (const key of ['barkRelief', 'moss']) {
      labelFor(`tree-${key}`).hidden = value.style !== 'faceted';
    }
    labelFor('tree-leafScale').hidden = value.style === 'low-poly' || value.style === 'voxel';
    requireControl<HTMLButtonElement>('tree-focus-flowers').disabled = value.style !== 'faceted' || value.generatorVersion < 5;
    for (const button of requireControl('tree-downloads').querySelectorAll<HTMLButtonElement>('button')) {
      if (!['tree-obj', 'tree-json'].includes(button.id)) button.hidden = value.style !== 'faceted';
    }

    requireControl<HTMLInputElement>('tree-height').min = p.form === 'shrub' ? '0.5' : '1.5';
    requireControl<HTMLSelectElement>('tree-species').value = p.ornamental ?? p.species;
    requireControl<HTMLInputElement>('tree-seed').value = value.seed;
    requireControl<HTMLSelectElement>('tree-season').value = p.season;
    requireControl<HTMLSelectElement>('tree-age').value = p.age;
    requireControl<HTMLSelectElement>('tree-health').value = p.health;
    requireControl<HTMLSelectElement>('tree-lod').value = String(value.lod);
    for (const [key] of coreFields) {
      requireControl<HTMLInputElement>(`tree-${key}`).value = String(p[key]);
    }
    syncSliders();
  }

  function createTextureFor(next: TreeRecipe, barkMaps: ReturnType<typeof createBarkMapsV4> | undefined) {
    return (kind: VegetationTextureKind): Three.Texture | undefined => {
      if (next.generatorVersion >= 7 && (kind === 'bark' || kind === 'normal' || kind === 'roughness')) {
        const maps = barkBake(next);
        const key = kind === 'bark' ? 'albedo' : kind;
        const texture = new Three.DataTexture(new Uint8Array(maps[key]), maps.size, maps.size, Three.RGBAFormat);
        texture.flipY = true;
        texture.encoding = kind === 'bark' ? Three.sRGBEncoding : Three.LinearEncoding;
        texture.wrapS = texture.wrapT = Three.RepeatWrapping;
        texture.magFilter = Three.LinearFilter;
        texture.minFilter = Three.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        return texture;
      }
      if (next.generatorVersion >= 6 && (kind === 'flowers' || kind === 'flowerNormal')) {
        const maps = floralBake(next);
        const data = kind === 'flowers' ? maps.albedo : maps.normal;
        const texture = new Three.DataTexture(new Uint8Array(data), maps.size, maps.size, Three.RGBAFormat);
        texture.flipY = true;
        texture.encoding = kind === 'flowers' ? Three.sRGBEncoding : Three.LinearEncoding;
        texture.magFilter = Three.LinearFilter;
        texture.minFilter = Three.LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        return texture;
      }

      let image: HTMLCanvasElement | undefined;
      if (kind === 'foliage') image = next.generatorVersion >= 4 ? createFoliageAtlasV4(next.parameters) : createFoliageAtlas(next.parameters);
      else if (kind === 'flowers') image = next.generatorVersion === 5 ? createSingleFlowerAtlasV5(next.parameters) : createFlowerAtlasV4(next.parameters);
      else if (kind === 'bark') image = barkMaps?.albedo ?? createBarkTexture(next.parameters);
      else if (kind === 'normal') image = barkMaps?.normal;
      else if (kind === 'roughness') image = barkMaps?.roughness;
      if (!image) return undefined;

      const texture = new Three.CanvasTexture(image);
      texture.encoding = kind === 'normal' || kind === 'roughness' ? Three.LinearEncoding : Three.sRGBEncoding;
      texture.anisotropy = 4;
      texture.wrapS = texture.wrapT = kind === 'foliage' || kind === 'flowers' ? Three.ClampToEdgeWrapping : Three.RepeatWrapping;
      return texture;
    };
  }

  function render(next: TreeRecipe): void {
    live.cancel();
    if (asset && JSON.stringify(recipe) === JSON.stringify(next)) return;
    if (asset && materialOnlyEdit(recipe, next)) {
      refreshArtMaterials(asset.group, next.style, next.styleOptions);
      asset.recipe = next;
      recipe = next;
      viewport.redraw();
      delete status.dataset.error;
      return;
    }

    const barkMaps = next.style === 'faceted' && next.generatorVersion >= 4 && next.generatorVersion < 7 ? createBarkMapsV4(next.parameters) : undefined;
    const startedAt = performance.now();
    const generated = generateDeciduousTree(next, createTextureFor(next, barkMaps));
    const generationMs = performance.now() - startedAt;
    const preserveCamera =
      Boolean(asset)
      && recipe.parameters.species === next.parameters.species
      && recipe.parameters.ornamental === next.parameters.ornamental;

    viewport.setAsset(generated, preserveCamera);
    asset = generated;
    recipe = next;
    setControls(recipe);
    updateMetrics();
    updateWind();

    const flowerNote = generated.flowerStats
      ? ` ${generated.flowerStats.flowerCount} flores, ${generated.flowerStats.clusterCount} cachos, ${generated.flowerStats.corollaCount} corolas 3D.`
      : '';
    const bakedNote =
      generated.flowerStats && 'bakedClusters' in generated.flowerStats ? ` ${generated.flowerStats.bakedClusters} cachos baked.` : '';
    requireControl('nature-style-label').textContent = styleNames[recipe.style];
    setNatureStatus(status, `${styleNames[recipe.style]} · V${recipe.generatorVersion} gerada com seed ${recipe.seed}.${flowerNote}${bakedNote} Geração em ${generationMs.toFixed(0)} ms.`);
  }

  function submit(): void {
    try {
      render(readTreeRecipeFromControls(recipe, styleControls.read));
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Não foi possível gerar a árvore.', true);
    }
  }

  const live = bindLiveVegetation(form, submit, target =>
    ['tree-version', 'tree-art-style', 'tree-species', 'tree-form-kind', 'tree-flower-model', 'tree-wind', 'tree-wind-speed', 'tree-wind-direction', 'tree-import'].includes(target.id),
  );

  requireControl<HTMLSelectElement>('tree-version').addEventListener('change', () => {
    const version = Number(requireControl<HTMLSelectElement>('tree-version').value);
    if ((version < 3 && recipe.parameters.form === 'shrub') || (version < 4 && recipe.parameters.ornamental)) {
      const species = recipe.parameters.species;
      setControls({
        ...recipe,
        style: 'faceted',
        styleOptions: undefined,
        generatorVersion: version as TreeRecipe['generatorVersion'],
        parameters: { ...treePresets[species] },
      });
    }
    submit();
  });

  requireControl<HTMLSelectElement>('tree-art-style').addEventListener('change', () => {
    const style = requireControl<HTMLSelectElement>('tree-art-style').value as TreeStyle;
    const nextVersion = style !== 'faceted' ? 10 : recipe.parameters.ornamental ? Math.max(4, lastStylizedVersion) : lastStylizedVersion;
    requireControl<HTMLSelectElement>('tree-version').value = String(nextVersion);
    styleControls.show(style, undefined, true);
    submit();
  });

  requireControl<HTMLSelectElement>('tree-flower-model').addEventListener('change', submit);

  requireControl('tree-full-bloom').addEventListener('click', () => {
    try {
      const next = readTreeRecipeFromControls(recipe, styleControls.read);
      if (next.generatorVersion < 6 || !next.parameters.ornamental) return;
      render(
        parseTreeRecipe({
          ...next,
          lod: 0,
          parameters: {
            ...next.parameters,
            bloomStage: 'bloom',
            flowerModel: 'baked',
            crownShape: 'rounded',
            density: 1,
            branchStart: 0.40,
            branchSpread: 0.85,
            leafDensity: 0.10,
            flowerDensity: 1,
            flowerScale: 1.35,
            flowerDiameter: 0.19,
            flowersPerCluster: 16,
            clusterSpread: 0.24,
            clusterDepth: 0.72,
          },
        }),
      );
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Não foi possível aplicar a florada.', true);
    }
  });

  requireControl<HTMLSelectElement>('tree-form-kind').addEventListener('change', () => {
    const isShrub = requireControl<HTMLSelectElement>('tree-form-kind').value === 'shrub';
    const nextVersion = recipe.generatorVersion >= 4 ? recipe.generatorVersion : 3;
    const basePreset = treePresets[recipe.parameters.species];
    setControls({
      ...recipe,
      generatorVersion: nextVersion,
      parameters: isShrub
        ? { ...basePreset, form: 'shrub', height: 1.45, trunkRadius: 0.075, crownWidth: 1.1, density: 0.94, rootExposure: 0 }
        : { ...basePreset },
    });
    submit();
  });

  for (const id of ['tree-wind', 'tree-wind-speed', 'tree-wind-direction']) {
    requireControl(id).addEventListener('input', updateWind);
  }
  requireControl('tree-wind-toggle').addEventListener('click', () => {
    windPaused = !windPaused;
    updateWind();
  });

  function downloadTexture(kind: 'foliage' | 'bark' | 'flowers' | 'normal' | 'roughness'): void {
    const p = recipe.parameters;
    if ((kind === 'normal' || kind === 'roughness' || kind === 'flowers') && recipe.generatorVersion < 4) {
      setNatureStatus(status, 'Selecione V4 ou posterior para este mapa.', true);
      return;
    }
    const isBarkKind = kind === 'bark' || kind === 'normal' || kind === 'roughness';
    const v7 = recipe.generatorVersion >= 7 && isBarkKind ? barkBake(recipe) : undefined;
    const v4Maps = recipe.generatorVersion >= 4 && !v7 && isBarkKind ? createBarkMapsV4(p) : undefined;
    const canvas = v7
      ? createPixelCanvas(v7.size, v7[kind === 'bark' ? 'albedo' : (kind as 'normal' | 'roughness')])
      : kind === 'foliage'
        ? recipe.generatorVersion >= 4
          ? createFoliageAtlasV4(p)
          : createFoliageAtlas(p)
        : kind === 'flowers'
          ? recipe.generatorVersion >= 6
            ? createPixelCanvas(floralBake(recipe).size, floralBake(recipe).albedo)
            : recipe.generatorVersion === 5
              ? createSingleFlowerAtlasV5(p)
              : createFlowerAtlasV4(p)
          : kind === 'normal'
            ? v4Maps!.normal
            : kind === 'roughness'
              ? v4Maps!.roughness
              : v4Maps?.albedo ?? createBarkTexture(p);

    downloadCanvasPng(canvas, `flora-gen-${recipe.parameters.ornamental ?? recipe.parameters.species}-${kind}.png`, msg => {
      setNatureStatus(status, msg, true);
    });
  }

  for (const [id, kind] of [
    ['tree-flower-normal-png', 'normal'],
    ['tree-flower-depth-png', 'depth'],
  ] as const) {
    requireControl(id).addEventListener('click', () => {
      if (recipe.generatorVersion < 6) return;
      const maps = floralBake(recipe);
      downloadCanvasPng(createPixelCanvas(maps.size, maps[kind]), `flora-gen-flower-${kind}.png`);
    });
  }

  requireControl('tree-bark-height-png').addEventListener('click', () => {
    if (recipe.generatorVersion < 7) return;
    const maps = barkBake(recipe);
    downloadCanvasPng(createPixelCanvas(maps.size, maps.height), 'flora-gen-bark-height.png');
  });

  requireControl('tree-focus-wood').addEventListener('click', () => viewport.focusWood());
  requireControl('tree-foliage-png').addEventListener('click', () => downloadTexture('foliage'));
  requireControl('tree-bark-png').addEventListener('click', () => downloadTexture('bark'));
  for (const kind of ['flowers', 'normal', 'roughness'] as const) {
    requireControl(`tree-${kind === 'flowers' ? 'flower' : kind}-png`).addEventListener('click', () => downloadTexture(kind));
  }

  requireControl<HTMLSelectElement>('tree-species').addEventListener('change', () => {
    const selection = requireControl<HTMLSelectElement>('tree-species').value;
    const ornamental = ornamentalPresets.find(id => id === selection);
    const seed = requireControl<HTMLInputElement>('tree-seed').value;
    if (ornamental) {
      setControls({
        ...recipe,
        generatorVersion: recipe.generatorVersion >= 5 ? recipe.generatorVersion : 4,
        seed,
        parameters: {
          ...treePresets.oak,
          ornamental,
          bloomStage: 'bloom',
          height: 6.2,
          trunkRadius: 0.28,
          crownWidth: 1.10,
          rootExposure: 0.30,
          branchStart: 0.43,
          flowerDensity: 1,
          flowerScale: 1.2,
          leafDensity: 0.85,
          ...(recipe.generatorVersion >= 5 ? { flowerDiameter: 0.17, clusterSpread: 0.18, clusterDepth: 0.65 } : {}),
          ...(recipe.generatorVersion >= 6 ? { flowersPerCluster: 10, clusterSpread: 0.20, clusterDepth: 0.85, corollaFraction: 0.15 } : {}),
        },
      });
      submit();
      return;
    }

    const preset = treePresets[selection as TreeSpecies];
    if (!preset) return;
    setControls({
      ...recipe,
      seed,
      parameters:
        recipe.parameters.form === 'shrub'
          ? { ...preset, form: 'shrub', height: 1.45, trunkRadius: 0.075, crownWidth: 1.1, density: 0.94, rootExposure: 0 }
          : { ...preset },
    });
    submit();
  });

  requireControl('tree-random').addEventListener('click', () => {
    requireControl<HTMLInputElement>('tree-seed').value = generateNatureSeed('FL');
    submit();
  });

  requireControl('tree-focus-flowers').addEventListener('click', () => {
    if (!viewport.focusFlowers()) {
      setNatureStatus(status, 'Gere uma árvore V5 ou posterior em florada para aproximar um cacho.');
    }
  });

  bindNatureCameraTools(viewport);
  bindNatureWorkspace();
  requireControl('tree-restore').addEventListener('click', () => {
    const selection = requireControl<HTMLSelectElement>('tree-species').value;
    const ornamental = ornamentalPresets.find(id => id === selection);
    const species = ornamental ? 'oak' : selection as TreeSpecies;
    const preset = treePresets[species];
    if (!preset) return;
    render(parseTreeRecipe({
      ...createTreeRecipe(species, recipe.seed),
      style: recipe.style,
      styleOptions: recipe.style === 'faceted' ? undefined : recipe.styleOptions,
      generatorVersion: recipe.style === 'faceted' ? (ornamental ? Math.max(4, recipe.generatorVersion) : recipe.generatorVersion) : 10,
      parameters: ornamental
        ? { ...preset, ornamental, bloomStage: 'bloom', height: 6.2, trunkRadius: 0.28, crownWidth: 1.1, rootExposure: 0.3, flowerDensity: 1, flowerScale: 1.2, leafDensity: 0.85 }
        : { ...preset },
    }));
  });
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
    render,
    message => setNatureStatus(status, message, true),
  );

  const disposeThumbnails = bindPresetThumbnails(
    [...catalog.querySelectorAll<HTMLButtonElement>('[data-model]')].map(button => {
      const modelKey = button.dataset.model!;
      const ornamental = ornamentalPresets.find(id => id === modelKey);
      const species = ornamental ? 'oak' : modelKey as TreeSpecies;
      const previewRecipe: TreeRecipe = {
        ...createTreeRecipe(species, `THUMB-${modelKey}`),
        generatorVersion: 10,
        lod: 1,
        parameters: ornamental
          ? { ...treePresets.oak, ornamental, bloomStage: 'bloom', height: 6.2, trunkRadius: 0.28, crownWidth: 1.1, rootExposure: 0.3, flowerDensity: 1, flowerScale: 1.2, leafDensity: 0.85 }
          : { ...treePresets[species] },
      };
      return {
        key: `tree:${modelKey}`,
        button,
        generate: () => generateDeciduousTree(previewRecipe, createTextureFor(previewRecipe, undefined)),
      };
    }),
  );

  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      disposeThumbnails();
      viewport.dispose();
    }
  }, { once: true });

  render(recipe);
}
