import './nature-lab.css';
import './aquatic-lab.css';
import { downloadFile } from '../../export/download';
import { generateAquaticAsset } from '../../generators/vegetation/aquatic-asset';
import {
  aquaticBotanyDefaults,
  aquaticBotanyFields,
  aquaticCatalog,
  aquaticFields,
  aquaticSpecies,
  createAquaticRecipe,
  parseAquaticRecipe,
} from '../../model/assets/aquatic';
import type { AquaticRecipe } from '../../model/assets/aquatic';
import { maximumPondPlants, maximumPondTriangles, parseAquaticLayout } from '../../model/assets/aquatic-layout';
import { createRecipeHistory } from '../../model/assets/history';
import { formatMigrationStatus, migrateAndParseAquaticRecipe } from '../../model/assets/recipe-schema';
import {
  createPondAppearance,
  pondDefaults,
  pondEffectsDefaults,
  pondModes,
  pondQualityLevels,
} from '../../model/assets/pond-settings';
import type { PondAppearance, PondEffects } from '../../model/assets/pond-settings';
import { shaderDefinitions } from '../../rendering/shaders';
import type { PondPlant } from '../../rendering/vegetation/aquatic-scene';
import { loadAquaticTextures } from '../../rendering/vegetation/aquatic-textures';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import {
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
import { bindNatureExports } from './nature-exports';
import { labelFor, natureNode, organizeNatureInspector } from './nature-inspector';
import { bindLiveVegetation, bindNumericSliders } from './vegetation-style-controls';

const AQUATIC_SHADER_ITEMS: readonly ShaderOptionItem[] = pondModes.map(mode => ({
  value: mode,
  label: shaderDefinitions[mode].name,
  description: shaderDefinitions[mode].subtitle,
}));

const AQUATIC_LEAF_SWATCHES: readonly (readonly [hex: string, label: string])[] = [
  ['#4e7f3a', 'Verde Vitória'],
  ['#3f7848', 'Esmeralda Lagoa'],
  ['#618c44', 'Oliva Solar'],
  ['#2f6142', 'Mata Profunda'],
  ['#789c46', 'Broto Claro'],
  ['#5b7c68', 'Glauco Lótus'],
];

const AQUATIC_FLOWER_SWATCHES: readonly (readonly [hex: string, label: string])[] = [
  ['#f7eef0', 'Branco Vitória'],
  ['#ec7da4', 'Rosa Lótus'],
  ['#c94b7d', 'Magenta Imperial'],
  ['#8c72d8', 'Lilás Aguapé'],
  ['#f2c53d', 'Amarelo Solar'],
  ['#5b84e6', 'Azul Nymphaea'],
];

function createMarkup(): string {
  const cards = aquaticSpecies
    .map(species => {
      const entry = aquaticCatalog[species];
      return `<button type="button" data-aquatic="${species}" class="nature-preset-card aquatic-card">
        <span class="aquatic-preview ${species}" aria-hidden="true"></span>
        <strong>${entry.name}</strong>
        <small>${entry.scientific}</small>
      </button>`;
    })
    .join('');

  const fields = aquaticFields
    .map(
      ([key, label, min, max, step]) =>
        `<label class="param-row"><span class="param-label">${label}</span><input id="aquatic-${key}" type="number" required min="${min}" max="${max}" step="${step}"></label>`,
    )
    .join('');

  const botanyFields = aquaticBotanyFields
    .map(
      ([key, label, min, max, step]) =>
        `<label class="param-row"><span class="param-label">${label}</span><input id="aquatic-botany-${key}" type="number" required min="${min}" max="${max}" step="${step}"></label>`,
    )
    .join('');

  const shaderOptions = pondModes
    .map(mode => `<option value="${mode}">${shaderDefinitions[mode].name}</option>`)
    .join('');

  return `<main class="tree-lab aquatic-lab">
    <section class="tree-stage">
      <div class="viewport-hud">
        ${createNatureHeaderMarkup()}
        <div class="viewport-controls">
          ${createNatureCategoryMarkup('aquatic')}
          ${createShaderPopoverMarkup(shaderDefinitions.standard.name, AQUATIC_SHADER_ITEMS)}
          ${createNatureInspectorOpenMarkup()}
        </div>
      </div>

      <p id="tree-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

      <canvas id="tree-canvas" tabindex="0" aria-label="Visualização 3D interativa da planta aquática"></canvas>

      <div class="viewport-dock">
        <div class="viewport-toolbar" role="toolbar" aria-label="Ferramentas de câmera e lagoa">
          <button id="nature-zoom-in" type="button" class="viewport-tool" title="Aproximar (+)" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="viewport-tool" title="Afastar (-)" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <button id="nature-camera-reset" type="button" class="viewport-tool" title="Enquadrar (F)" aria-label="Enquadrar câmera"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="nature-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Girar automaticamente" aria-label="Girar automaticamente"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <button id="nature-grid" type="button" class="viewport-tool" aria-pressed="false" title="Mostrar/ocultar grade" aria-label="Grade do estúdio"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="viewport-tool" aria-pressed="false" title="Modo wireframe" aria-label="Wireframe"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="pond-edit-mode" type="button" class="viewport-tool" aria-pressed="false" title="Mover plantas na lagoa" aria-label="Mover plantas na lagoa"><i class="ph-bold ph-hand-grabbing" aria-hidden="true"></i></button>
          <button id="aquatic-water" type="button" class="viewport-tool" aria-pressed="true" title="Mostrar/ocultar superfície da água" aria-label="Superfície da água"><i class="ph-bold ph-waves" aria-hidden="true"></i></button>
        </div>

        <div class="viewport-actions">
          <button id="aquatic-random" type="button" class="studio-button" title="Gerar nova semente aleatória">
            <i class="ph-bold ph-shuffle" aria-hidden="true"></i><span>Aleatório</span>
          </button>
          <button id="nature-materials-open" type="button" class="studio-button studio-materials-button" title="Abrir aba de Lagoa e Óptica">
            <i class="ph-bold ph-waves" aria-hidden="true"></i><span>Lagoa</span>
          </button>
          <div class="export-menu">
            <button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-expanded="false" aria-controls="nature-export-options">
              <i class="ph-bold ph-folder-simple-arrow-down" aria-hidden="true"></i><span>Arquivo</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i>
            </button>
            <div id="nature-export-options" class="export-dropdown" hidden>
              <button id="aquatic-glb" type="button"><i class="ph-bold ph-cube" aria-hidden="true"></i>Exportar GLB 2.0 (.glb)</button>
              <button id="aquatic-obj" type="button"><i class="ph-bold ph-export" aria-hidden="true"></i>Exportar OBJ + MTL (.zip)</button>
              <button id="aquatic-json" type="button"><i class="ph-bold ph-code" aria-hidden="true"></i>Salvar Receita (.json)</button>
              <button id="aquatic-html" type="button"><i class="ph-bold ph-globe" aria-hidden="true"></i>Viewer 3D (.html)</button>
              <div class="dropdown-divider"></div>
              <button type="button" data-menu-action="archive-modal"><i class="ph-bold ph-waves" aria-hidden="true"></i>Controles da lagoa e cena…</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    ${createNatureInspectorBackdropMarkup()}
    <aside id="nature-inspector" class="tree-panel" aria-label="Personalização de plantas aquáticas">
      <div class="nature-inspector-head">
        <div class="nature-head-copy">
          <p class="nature-eyebrow">FLORA GEN · AQUÁTICAS</p>
          <h1>Personalização</h1>
          <p id="aquatic-active-subtitle" class="nature-subtitle">Vitória-régia · PBR Estúdio</p>
        </div>
        <div class="nature-head-actions">
          <button id="aquatic-restore" type="button" class="inspector-reset-btn" title="Restaurar espécie padrão">
            <i class="ph-bold ph-arrow-counter-clockwise" aria-hidden="true"></i><span>Restaurar</span>
          </button>
          ${createNatureInspectorCloseMarkup()}
        </div>
      </div>

      <form id="aquatic-form" class="tree-form">
        <p id="aquatic-description" class="aquatic-species-summary">Escolha uma espécie.</p>
        <div id="aquatic-catalog" class="nature-catalog">${cards}</div>

        <fieldset id="aquatic-exemplars" class="aquatic-fieldset pond-exemplars">
          <legend>Composição · exemplares</legend>
          <label>Exemplar selecionado<select id="pond-plant-select"></select></label>
          <div class="pond-exemplar-actions">
            <button id="pond-add" type="button" class="pond-btn"><i class="ph-bold ph-plus" aria-hidden="true"></i> Adicionar cópia</button>
            <button id="pond-remove" type="button" class="pond-btn"><i class="ph-bold ph-trash" aria-hidden="true"></i> Remover</button>
          </div>
          <p id="pond-plant-summary" class="pond-hint" role="status"></p>
          <label>Posição X (m)<input id="pond-x" type="number" min="-12" max="12" step="any" value="0"></label>
          <label>Posição Z (m)<input id="pond-z" type="number" min="-12" max="12" step="any" value="0"></label>
          <label>Rotação (°)<input id="pond-rotation" type="number" min="0" max="360" step="any" value="0"></label>
          <label>Escala<input id="pond-scale" type="number" min=".25" max="3" step="any" value="1"></label>
          <div class="pond-btn-grid">
            <button id="pond-frame" type="button" class="pond-btn">Enquadrar lagoa</button>
            <button id="pond-save" type="button" class="pond-btn">Salvar lagoa JSON</button>
          </div>
          <label class="pond-btn pond-file-btn">Abrir composição JSON<input id="pond-load" type="file" accept=".json,application/json"></label>
          <p class="pond-hint">Escolha uma espécie no catálogo para alterar apenas o exemplar selecionado. Ative a mão na barra inferior para arrastar; Esc cancela.</p>
        </fieldset>

        <div id="aquatic-seed-card" class="aquatic-fields-stack">
          <label>Seed<input id="aquatic-seed" maxlength="128" required></label>
          <label>Nível de detalhe (LOD)<select id="aquatic-lod"><option value="0">LOD0 · próximo</option><option value="1">LOD1 · médio</option><option value="2">LOD2 · distante</option></select></label>
          <label>Versão técnica<select id="aquatic-version"><option value="2">V2 · Botânica refinada</option><option value="1">V1 · Legado</option></select></label>
        </div>

        ${fields}
        ${botanyFields}

        <label>Cor foliar<input id="aquatic-leafColor" type="color"></label>
        <div id="aquatic-leaf-swatches" class="color-swatch-row">${AQUATIC_LEAF_SWATCHES.map(
          ([hex, label]) =>
            `<button type="button" class="color-swatch-chip" data-aquatic-swatch="leafColor" data-hex="${hex}" style="background:${hex};" title="${label}" aria-label="Cor foliar: ${label}"></button>`,
        ).join('')}</div>
        <label>Cor floral<input id="aquatic-flowerColor" type="color"></label>
        <div id="aquatic-flower-swatches" class="color-swatch-row">${AQUATIC_FLOWER_SWATCHES.map(
          ([hex, label]) =>
            `<button type="button" class="color-swatch-chip" data-aquatic-swatch="flowerColor" data-hex="${hex}" style="background:${hex};" title="${label}" aria-label="Cor floral: ${label}"></button>`,
        ).join('')}</div>
        <label>Shader da composição<select id="aquatic-composition">${shaderOptions}</select></label>

        <fieldset id="aquatic-pond-controls" class="aquatic-fieldset">
          <legend>Lagoa · superfície animada</legend>
          <label>Agitação <input id="pond-agitation" type="range" min="0" max="1" step=".01" value=".28"></label>
          <label>Velocidade <input id="pond-speed" type="range" min="0" max="2" step=".05" value=".7"></label>
          <label>Direção do vento (°) <input id="pond-direction" type="range" min="0" max="360" step="5" value="35"></label>
          <label>Tamanho relativo <input id="pond-size" type="range" min="1" max="3" step=".05" value="1.25"></label>
          <label>Opacidade <input id="pond-opacity" type="range" min=".15" max=".9" step=".01" value=".68"></label>
          <label>Tonalidade da água <input id="pond-tint" type="color" value="#4e9c9c"></label>
          <label>Qualidade óptica<select id="pond-quality"><option value="off">Efeitos ópticos desligados</option><option value="low">Leve · 256 px</option><option value="balanced" selected>Equilibrada · 512 px</option><option value="high">Alta · 1024 px</option></select></label>
          <label>Reflexos reais<input id="pond-reflection" type="range" min="0" max="1" step=".05" value=".65"></label>
          <label>Cáusticas subaquáticas<input id="pond-caustics" type="range" min="0" max="1" step=".05" value=".55"></label>
          <label>Movimento orgânico<input id="pond-motion" type="range" min="0" max="1" step=".05" value=".6"></label>
          <label>Correnteza<input id="pond-current" type="range" min="0" max="1" step=".05" value=".25"></label>
          <label>Direção da corrente (°)<input id="pond-current-direction" type="range" min="0" max="360" step="5" value="35"></label>
          <button id="pond-reset" type="button" class="pond-btn">Restaurar lagoa</button>
        </fieldset>

        <fieldset id="aquatic-views" class="aquatic-fieldset">
          <legend>Ângulos de inspeção</legend>
          <div class="pond-btn-grid">
            <button type="button" id="aquatic-top" class="pond-btn">Vista superior</button>
            <button type="button" id="aquatic-side" class="pond-btn">Vista lateral</button>
            <button type="button" id="aquatic-under" class="pond-btn">Vista submersa</button>
            <button type="button" id="aquatic-quarter" class="pond-btn">Vista ¾</button>
          </div>
        </fieldset>

        <fieldset id="aquatic-scene" class="aquatic-fieldset">
          <legend>Receita da planta</legend>
          <label class="pond-btn pond-file-btn">Importar receita JSON<input id="aquatic-import" type="file" accept=".json,application/json"></label>
          <p class="pond-hint">A água é referência de cena; o modelo exportado conserva o pivô na linha d’água.</p>
        </fieldset>
      </form>
    </aside>
  </main>`;
}

export async function startAquaticLab(): Promise<void> {
  document.title = 'Flora Gen · Aquáticas';
  document.body.innerHTML = createMarkup();

  const form = requireControl<HTMLFormElement>('aquatic-form');
  const status = requireControl<HTMLElement>('tree-status');
  const subtitle = requireControl<HTMLElement>('aquatic-active-subtitle');
  const styleLabelEl = document.querySelector<HTMLElement>('[data-style-label]');
  const labelNodes = (keys: readonly string[]) => keys.map(key => labelFor(`aquatic-${key}`));

  organizeNatureInspector(requireControl('nature-inspector'), [
    {
      name: 'Modelos',
      icon: 'ph-shapes',
      nodes: [
        natureNode('aquatic-description'),
        natureNode('aquatic-catalog'),
        natureNode('aquatic-seed-card'),
        natureNode('aquatic-exemplars'),
      ],
    },
    {
      name: 'Geometria',
      icon: 'ph-cube',
      nodes: labelNodes([
        'spread',
        'height',
        'depth',
        'count',
        'leafSize',
        'curl',
        'botany-rimHeight',
        'botany-veinStrength',
        'botany-variation',
        'botany-rootDensity',
      ]),
    },
    {
      name: 'Aparência',
      icon: 'ph-palette',
      nodes: [
        ...labelNodes(['composition', 'bloom', 'flowerSize', 'leafColor']),
        natureNode('aquatic-leaf-swatches'),
        labelFor('aquatic-flowerColor'),
        natureNode('aquatic-flower-swatches'),
        ...labelNodes(['botany-petalLayers', 'botany-opening', 'botany-leafRoughness', 'botany-surfaceRelief']),
      ],
    },
    {
      name: 'Lagoa',
      icon: 'ph-waves',
      nodes: [natureNode('aquatic-pond-controls'), natureNode('aquatic-views'), natureNode('aquatic-scene')],
    },
  ]);

  const syncSliders = bindNumericSliders(form);

  let textureProvider: Awaited<ReturnType<typeof loadAquaticTextures>> | undefined;
  try {
    textureProvider = await loadAquaticTextures();
  } catch {
    setNatureStatus(status, 'Texturas indisponíveis; usando cores sólidas.', false, true);
  }

  let recipe: AquaticRecipe = createAquaticRecipe();
  let asset: ReturnType<typeof generateAquaticAsset> | undefined;
  let showWater = true;
  let pondEditing = false;
  let plants: PondPlant[] = [];
  let selectedId = 1;
  let nextId = 2;

  const history = createRecipeHistory<AquaticRecipe>(recipe);

  const viewport = createTreeViewport(requireControl<HTMLCanvasElement>('tree-canvas'), () => {
    if (!asset) return;
    const metrics = requireControl<HTMLElement>('tree-metrics');
    const totalTriangles = plants.reduce((total, plant) => total + plant.asset.triangles, 0);
    const plantLabel = plants.length === 1 ? '1 planta' : `${plants.length} plantas`;
    const value = `${totalTriangles.toLocaleString('pt-BR')} tris · ${plantLabel} · ${formatMeshEstimateKb(totalTriangles)}`;
    if (metrics.textContent !== value) metrics.textContent = value;
  });

  const selection = requireControl<HTMLSelectElement>('pond-plant-select');
  const placementControls = {
    x: requireControl<HTMLInputElement>('pond-x'),
    z: requireControl<HTMLInputElement>('pond-z'),
    rotation: requireControl<HTMLInputElement>('pond-rotation'),
    scale: requireControl<HTMLInputElement>('pond-scale'),
  };

  const shaderSelect = requireControl<HTMLSelectElement>('aquatic-composition');
  shaderSelect.value = 'standard';

  const selectedPlant = () => plants.find(plant => plant.id === selectedId);

  function updateSubtitle(): void {
    const mode = pondModes.find(value => value === shaderSelect.value) ?? 'standard';
    const shaderName = shaderDefinitions[mode].name;
    subtitle.textContent = `${aquaticCatalog[recipe.species].name} · ${shaderName}`;
    if (styleLabelEl) styleLabelEl.textContent = shaderName;
    syncShaderPopoverSelection(mode);
  }

  function syncPlacement(): void {
    selection.replaceChildren(
      ...plants.map(plant => {
        const option = document.createElement('option');
        option.value = String(plant.id);
        option.textContent = `#${plant.id} · ${aquaticCatalog[plant.recipe.species].name}`;
        return option;
      }),
    );
    selection.value = String(selectedId);
    const selected = selectedPlant();
    if (selected) {
      for (const key of ['x', 'z', 'rotation', 'scale'] as const) {
        placementControls[key].value = String(selected[key]);
      }
    }
    requireControl<HTMLButtonElement>('pond-add').disabled = plants.length >= maximumPondPlants;
    requireControl<HTMLButtonElement>('pond-remove').disabled = plants.length <= 1;
    const totalTriangles = plants.reduce((sum, plant) => sum + plant.asset.triangles, 0);
    requireControl<HTMLElement>('pond-plant-summary').textContent =
      `${plants.length}/${maximumPondPlants} exemplares · ${totalTriangles.toLocaleString('pt-BR')} triângulos`;
  }

  function sync(): void {
    for (const [key] of aquaticFields) {
      requireControl<HTMLInputElement>(`aquatic-${key}`).value = String(recipe.parameters[key]);
    }
    for (const key of ['leafColor', 'flowerColor'] as const) {
      requireControl<HTMLInputElement>(`aquatic-${key}`).value = recipe.parameters[key];
    }
    requireControl<HTMLInputElement>('aquatic-seed').value = recipe.seed;
    requireControl<HTMLSelectElement>('aquatic-lod').value = String(recipe.lod);
    const entry = aquaticCatalog[recipe.species];
    requireControl<HTMLElement>('aquatic-description').textContent =
      `${entry.name} · ${entry.scientific} · ${entry.description}`;

    for (const button of form.querySelectorAll<HTMLButtonElement>('[data-aquatic]')) {
      const active = button.dataset.aquatic === recipe.species;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }

    const flowering = recipe.species !== 'duckweed' && recipe.species !== 'milfoil';
    for (const key of ['bloom', 'flowerSize', 'flowerColor']) {
      labelFor(`aquatic-${key}`).hidden = !flowering;
      requireControl<HTMLInputElement>(`aquatic-${key}`).disabled = !flowering;
    }
    requireControl<HTMLElement>('aquatic-flower-swatches').hidden = !flowering;
    for (const chip of form.querySelectorAll<HTMLButtonElement>('[data-aquatic-swatch]')) {
      const target = chip.dataset.aquaticSwatch as 'leafColor' | 'flowerColor';
      const active = chip.dataset.hex?.toLowerCase() === recipe.parameters[target].toLowerCase();
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    }

    requireControl<HTMLSelectElement>('aquatic-version').value = String(recipe.generatorVersion);
    for (const [key] of aquaticBotanyFields) {
      const control = requireControl<HTMLInputElement>(`aquatic-botany-${key}`);
      control.value = String(recipe.botany?.[key] ?? aquaticBotanyDefaults[key]);
      const relevant =
        key === 'rimHeight' || key === 'veinStrength'
          ? recipe.species === 'victoria'
          : key === 'rootDensity'
            ? recipe.species === 'hyacinth'
            : key === 'petalLayers' || key === 'opening'
              ? ['victoria', 'nymphaea', 'lotus', 'hyacinth'].includes(recipe.species)
              : true;
      control.disabled = recipe.generatorVersion === 1 || !relevant;
      labelFor(`aquatic-botany-${key}`).hidden = control.disabled;
    }

    updateSubtitle();
    syncSliders();
  }

  function refreshScene(reframe = false): void {
    const selected = selectedPlant();
    if (!selected) return;
    asset = selected.asset;
    recipe = selected.recipe;
    viewport.setAquaticScene(plants, selectedId, reframe);
    viewport.setWaterPreview(showWater);
    sync();
    syncPlacement();
  }

  let updateHistoryButtons: (canUndo: boolean, canRedo: boolean) => void = () => {};

  function render(next: AquaticRecipe, recordHistory = true): void {
    const start = performance.now();
    const previous = selectedPlant();
    const generated = generateAquaticAsset(next, textureProvider);
    const total = plants.reduce(
      (sum, plant) => sum + (plant.id === selectedId ? 0 : plant.asset.triangles),
      generated.triangles,
    );
    if (total > maximumPondTriangles) {
      generated.dispose();
      sync();
      setNatureStatus(status, 'Limite da composição: 600 mil triângulos. Reduza o LOD ou a densidade.', true);
      return;
    }
    const replacement: PondPlant = {
      id: selectedId,
      x: previous?.x ?? 0,
      z: previous?.z ?? 0,
      rotation: previous?.rotation ?? 0,
      scale: previous?.scale ?? 1,
      recipe: next,
      asset: generated,
    };
    plants = previous ? plants.map(plant => (plant.id === selectedId ? replacement : plant)) : [replacement];
    if (recordHistory) history.push(next);
    updateHistoryButtons(history.canUndo(), history.canRedo());
    refreshScene(!previous || (plants.length === 1 && previous.recipe.species !== next.species));
    setNatureStatus(
      status,
      `${aquaticCatalog[recipe.species].name} · ${recipe.seed} · ${(performance.now() - start).toFixed(0)} ms${textureProvider ? '' : ' · cores sólidas'}`,
    );
  }

  function submit(): void {
    try {
      if (!form.checkValidity()) return;
      const parameters = { ...recipe.parameters };
      for (const [key] of aquaticFields) {
        parameters[key] = requireControl<HTMLInputElement>(`aquatic-${key}`).valueAsNumber;
      }
      for (const key of ['leafColor', 'flowerColor'] as const) {
        parameters[key] = requireControl<HTMLInputElement>(`aquatic-${key}`).value;
      }
      const version = Number(requireControl<HTMLSelectElement>('aquatic-version').value);
      const botany = { ...aquaticBotanyDefaults };
      for (const [key] of aquaticBotanyFields) {
        botany[key] = requireControl<HTMLInputElement>(`aquatic-botany-${key}`).valueAsNumber;
      }
      const next = parseAquaticRecipe({
        ...recipe,
        generatorVersion: version,
        ...(version === 2 ? { botany } : {}),
        parameters,
        seed: requireControl<HTMLInputElement>('aquatic-seed').value,
        lod: Number(requireControl<HTMLSelectElement>('aquatic-lod').value),
      });
      if (JSON.stringify(next) !== JSON.stringify(recipe)) render(next);
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Erro ao gerar planta.', true);
    }
  }

  const live = bindLiveVegetation(
    form,
    submit,
    target => target.id === 'aquatic-import' || target.id === 'aquatic-composition' || target.id.startsWith('pond-'),
  );

  function selectPlant(requestedId: number): void {
    live.flush();
    const candidate = plants.find(plant => plant.id === requestedId);
    if (!candidate) return;
    selectedId = candidate.id;
    asset = candidate.asset;
    recipe = candidate.recipe;
    viewport.selectAquaticPlant(selectedId);
    sync();
    syncPlacement();
  }

  selection.addEventListener('change', () => selectPlant(Number(selection.value)));

  viewport.configurePondInteraction({
    getPosition: id => {
      const plant = plants.find(candidate => candidate.id === id);
      return plant ? { x: plant.x, z: plant.z } : undefined;
    },
    select: selectPlant,
    preview: (id, position) => {
      viewport.previewPondPosition(id, position.x, position.z);
      if (id === selectedId) {
        placementControls.x.value = String(position.x);
        placementControls.z.value = String(position.z);
      }
    },
    commit: (id, position) => {
      plants = plants.map(plant => (plant.id === id ? { ...plant, ...position } : plant));
      refreshScene();
    },
  });

  requireControl('pond-edit-mode').addEventListener('click', () => {
    pondEditing = !pondEditing;
    requireControl('pond-edit-mode').setAttribute('aria-pressed', String(pondEditing));
    if (pondEditing) {
      requireControl('nature-auto-rotate').setAttribute('aria-pressed', 'false');
      viewport.view('top');
    }
    viewport.setPondEditing(pondEditing);
    setNatureStatus(
      status,
      pondEditing ? 'Modo mover: arraste um exemplar; Esc cancela.' : 'Modo câmera: orbite a composição.',
    );
  });

  for (const key of ['x', 'z', 'rotation', 'scale'] as const) {
    placementControls[key].addEventListener('change', () => {
      const selected = selectedPlant();
      const control = placementControls[key];
      if (!selected) return;
      if (!control.checkValidity() || !Number.isFinite(control.valueAsNumber)) {
        syncPlacement();
        return;
      }
      plants = plants.map(plant => (plant.id === selectedId ? { ...plant, [key]: control.valueAsNumber } : plant));
      refreshScene();
    });
  }

  requireControl('pond-add').addEventListener('click', () => {
    live.flush();
    const selected = selectedPlant();
    if (!selected || plants.length >= maximumPondPlants) return;
    const next = parseAquaticRecipe({ ...selected.recipe, seed: generateNatureSeed('FL-A') });
    const generated = generateAquaticAsset(next, textureProvider);
    if (plants.reduce((sum, plant) => sum + plant.asset.triangles, generated.triangles) > maximumPondTriangles) {
      generated.dispose();
      setNatureStatus(status, 'Limite de triângulos atingido. Reduza o LOD.', true);
      return;
    }
    const spacing = Math.max(0.025, selected.recipe.parameters.spread * selected.scale * 0.75);
    const angle = plants.length * 2.399963;
    const x = Math.max(-12, Math.min(12, selected.x + Math.cos(angle) * spacing));
    const z = Math.max(-12, Math.min(12, selected.z + Math.sin(angle) * spacing));
    selectedId = nextId++;
    plants = [...plants, { ...selected, id: selectedId, x, z, recipe: next, asset: generated }];
    refreshScene(true);
    setNatureStatus(status, 'Exemplar adicionado. Edite a posição ou escolha outra espécie.');
  });

  requireControl('pond-remove').addEventListener('click', () => {
    live.cancel();
    if (plants.length <= 1) return;
    plants = plants.filter(plant => plant.id !== selectedId);
    selectedId = plants[0]!.id;
    refreshScene(true);
  });

  requireControl('pond-frame').addEventListener('click', () => viewport.view('quarter'));

  requireControl('pond-save').addEventListener('click', () => {
    live.flush();
    const layout = parseAquaticLayout({
      schema: 'flora-gen-aquatic-layout',
      version: 2,
      appearance: readAppearance(),
      selectedId,
      plants: plants.map(({ asset: _unused, ...placement }) => placement),
    });
    downloadFile(JSON.stringify(layout, null, 2), 'application/json', 'flora-gen-lagoa.json');
    setNatureStatus(status, 'Composição da lagoa salva em JSON.');
  });

  bindRecipeImport(
    requireControl<HTMLInputElement>('pond-load'),
    parseAquaticLayout,
    layout => {
      live.cancel();
      const generated: PondPlant[] = [];
      try {
        for (const placement of layout.plants) {
          generated.push({ ...placement, asset: generateAquaticAsset(placement.recipe, textureProvider) });
          if (generated.reduce((sum, plant) => sum + plant.asset.triangles, 0) > maximumPondTriangles) {
            throw new Error('Composição acima do limite de triângulos.');
          }
        }
      } catch (error) {
        for (const plant of generated) plant.asset.dispose();
        throw error;
      }
      plants = generated;
      selectedId = layout.selectedId;
      nextId = Math.max(...plants.map(plant => plant.id)) + 1;
      applyAppearance(layout.appearance ?? createPondAppearance());
      refreshScene(true);
      setNatureStatus(status, 'Composição restaurada.');
    },
    message => setNatureStatus(status, message, true),
  );

  for (const button of form.querySelectorAll<HTMLButtonElement>('[data-aquatic]')) {
    button.addEventListener('click', () => {
      const species = aquaticSpecies.find(value => value === button.dataset.aquatic);
      if (species) {
        live.cancel();
        render(createAquaticRecipe(species, recipe.seed));
      }
    });
  }

  form.addEventListener('click', event => {
    const chip = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-aquatic-swatch]');
    if (!chip) return;
    const target = chip.dataset.aquaticSwatch as 'leafColor' | 'flowerColor' | undefined;
    const hex = chip.dataset.hex;
    if (!target || !hex) return;
    live.cancel();
    requireControl<HTMLInputElement>(`aquatic-${target}`).value = hex;
    submit();
  });

  requireControl('aquatic-random').addEventListener('click', () => {
    live.cancel();
    render({ ...recipe, seed: generateNatureSeed('FL-A') });
  });

  requireControl('aquatic-restore').addEventListener('click', () => {
    live.cancel();
    render(createAquaticRecipe(recipe.species, recipe.seed));
  });

  requireControl('aquatic-water').addEventListener('click', () => {
    showWater = !showWater;
    requireControl('aquatic-water').setAttribute('aria-pressed', String(showWater));
    viewport.setWaterPreview(showWater);
  });

  requireControl('aquatic-top').addEventListener('click', () => viewport.view('top'));
  requireControl('aquatic-side').addEventListener('click', () => viewport.view('side'));
  requireControl('aquatic-under').addEventListener('click', () => viewport.view('under'));
  requireControl('aquatic-quarter').addEventListener('click', () => viewport.view('quarter'));

  function applyCompositionMode(nextMode: string): void {
    const mode = pondModes.find(value => value === nextMode);
    if (!mode) return;
    shaderSelect.value = mode;
    viewport.setCompositionMode(mode);
    updateSubtitle();
  }

  shaderSelect.addEventListener('change', () => applyCompositionMode(shaderSelect.value));

  const agitation = requireControl<HTMLInputElement>('pond-agitation');
  const speed = requireControl<HTMLInputElement>('pond-speed');
  const direction = requireControl<HTMLInputElement>('pond-direction');
  const size = requireControl<HTMLInputElement>('pond-size');
  const opacity = requireControl<HTMLInputElement>('pond-opacity');
  const tint = requireControl<HTMLInputElement>('pond-tint');
  const quality = requireControl<HTMLSelectElement>('pond-quality');
  const reflect = requireControl<HTMLInputElement>('pond-reflection');
  const caustics = requireControl<HTMLInputElement>('pond-caustics');
  const motion = requireControl<HTMLInputElement>('pond-motion');
  const current = requireControl<HTMLInputElement>('pond-current');
  const currentDirection = requireControl<HTMLInputElement>('pond-current-direction');

  function readEffects(): PondEffects {
    return {
      quality: pondQualityLevels.find(level => level === quality.value) ?? 'balanced',
      reflection: reflect.valueAsNumber,
      caustics: caustics.valueAsNumber,
      motion: motion.valueAsNumber,
      current: current.valueAsNumber,
      currentDirection: currentDirection.valueAsNumber,
    };
  }

  function updateEffects(): void {
    viewport.setPondEffects(readEffects());
    reflect.disabled = quality.value === 'off';
    caustics.disabled = quality.value === 'off';
  }

  function setEffects(effects: PondEffects): void {
    quality.value = effects.quality;
    reflect.value = String(effects.reflection);
    caustics.value = String(effects.caustics);
    motion.value = String(effects.motion);
    current.value = String(effects.current);
    currentDirection.value = String(effects.currentDirection);
    updateEffects();
  }

  function readAppearance(): PondAppearance {
    return {
      water: {
        agitation: agitation.valueAsNumber,
        speed: speed.valueAsNumber,
        direction: direction.valueAsNumber,
        size: size.valueAsNumber,
        opacity: opacity.valueAsNumber,
        tint: tint.value,
      },
      shader: pondModes.find(mode => mode === shaderSelect.value) ?? 'standard',
      visible: showWater,
      night: requireControl('nature-night').getAttribute('aria-pressed') === 'true',
      effects: readEffects(),
    };
  }

  function updatePond(): void {
    viewport.setPondSettings(readAppearance().water);
  }

  function applyAppearance(appearance: PondAppearance): void {
    const water = appearance.water;
    agitation.value = String(water.agitation);
    speed.value = String(water.speed);
    direction.value = String(water.direction);
    size.value = String(water.size);
    opacity.value = String(water.opacity);
    tint.value = water.tint;
    applyCompositionMode(appearance.shader);
    showWater = appearance.visible;
    requireControl('aquatic-water').setAttribute('aria-pressed', String(showWater));
    viewport.setWaterPreview(showWater);
    const nightBtn = requireControl('nature-night');
    nightBtn.setAttribute('aria-pressed', String(appearance.night));
    document.documentElement.dataset.theme = appearance.night ? 'dark' : 'light';
    viewport.setNight(appearance.night);
    updatePond();
    setEffects(appearance.effects ?? { ...pondEffectsDefaults });
  }

  quality.addEventListener('change', updateEffects);
  for (const input of [reflect, caustics, motion, current, currentDirection]) {
    input.addEventListener('input', updateEffects);
  }
  for (const input of [agitation, speed, direction, size, opacity, tint]) {
    input.addEventListener('input', updatePond);
  }

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function resetPond(): void {
    agitation.value = String(reducedMotion.matches ? 0 : pondDefaults.agitation);
    speed.value = String(pondDefaults.speed);
    direction.value = String(pondDefaults.direction);
    size.value = String(pondDefaults.size);
    opacity.value = String(pondDefaults.opacity);
    tint.value = pondDefaults.tint;
    updatePond();
    setEffects({
      ...pondEffectsDefaults,
      ...(reducedMotion.matches ? { motion: 0, current: 0, caustics: 0 } : {}),
    });
  }

  requireControl('pond-reset').addEventListener('click', resetPond);
  resetPond();

  bindNatureCameraTools(viewport);
  const workspace = bindNatureWorkspace({
    viewport,
    onSelectShader: styleValue => applyCompositionMode(styleValue),
    onUndo: () => {
      const previous = history.undo();
      if (previous) render(previous, false);
    },
    onRedo: () => {
      const next = history.redo();
      if (next) render(next, false);
    },
    onOpenMaterialStudio: () => {
      document.querySelector<HTMLButtonElement>('#nature-tab-3')?.click();
    },
    onOpenArchiveModal: () => {
      document.querySelector<HTMLButtonElement>('#nature-tab-3')?.click();
    },
  });
  updateHistoryButtons = workspace.updateHistoryButtons;

  viewport.setGrid(false);

  bindRecipeImport(
    requireControl<HTMLInputElement>('aquatic-import'),
    migrateAndParseAquaticRecipe,
    next => {
      live.cancel();
      render(next.recipe);
      setNatureStatus(status, formatMigrationStatus(next));
    },
    message => setNatureStatus(status, message, true),
  );

  bindNatureExports({
    prefix: 'aquatic',
    title: 'Planta aquática',
    getAsset: () => asset,
    getRecipe: () => recipe,
    beforeExport: () => live.flush(),
    onStatus: (message, isError) => setNatureStatus(status, message, isError),
  });

  window.addEventListener('pagehide', () => viewport.dispose(), { once: true });
  render(recipe, false);
}
