import { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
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
  shrubTypes,
} from '../../model/assets/shrub';
import type { ShrubRecipe, ShrubType } from '../../model/assets/shrub';
import { supportsShrubFoliageMode, supportsShrubStyle } from '../../model/assets/compatibility';
import { shrubArtStyles, styleNames } from '../../model/assets/vegetation-style';
import type { ShrubArtStyle } from '../../model/assets/vegetation-style';
import { createShrubMaterialProvider } from '../../rendering/vegetation/shrub-v3-material';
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
  generateNatureSeed,
  requireControl,
  setNatureStatus,
} from './lab-shared';
import './nature-lab.css';
import { bindNatureExports } from './nature-exports';
import { labelFor, natureNode, organizeNatureInspector } from './nature-inspector';
import { bindPresetThumbnails } from './preset-thumbnails';
import { bindLiveVegetation, bindNumericSliders, bindStyleControls, styleOptionsMarkup } from './vegetation-style-controls';

function createShrubLabMarkup(): string {
  const catalogCards = shrubTypes
    .map(
      type =>
        `<button type="button" data-shrub="${type}" class="nature-preset"><span class="nature-preset-art ${type}" aria-hidden="true"></span>${shrubNames[type]}</button>`,
    )
    .join('');

  const dimensionFields = shrubFields
    .map(
      ([key, label, minimum, maximum]) =>
        `<label>${label}<input id="shrub-${key}" type="number" min="${minimum}" max="${maximum}" step="${key === 'stemCount' ? 1 : 'any'}" required></label>`,
    )
    .join('');

  const botanyInputs = boxwoodFields
    .map(
      ([key, label, minimum, maximum, defaultValue]) =>
        `<label>${label}<input id="shrub-${key}" type="number" min="${minimum}" max="${maximum}" step="${key === 'branchLevels' ? 1 : 'any'}" value="${defaultValue}" required></label>`,
    )
    .join('');

  return `<div class="tree-lab">
    <main class="tree-stage">
      ${createNatureHeaderMarkup()}
      <canvas id="tree-canvas" tabindex="0" aria-label="Visualização 3D do arbusto" aria-describedby="nature-controls-help"></canvas>
      <p id="nature-controls-help" class="sr-only">Use as setas para orbitar, Shift e setas para deslocar, mais e menos para ajustar o zoom.</p>
      <div class="viewport-view-actions">
        ${createNatureCategoryMarkup('shrubs')}
        <button id="nature-style-open" type="button" class="studio-button view-style-button" aria-label="Abrir aparência e estilo" aria-controls="nature-inspector" aria-expanded="false"><i class="ph-bold ph-sparkle" aria-hidden="true"></i><span id="nature-style-label">Stylized HQ</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i></button>
        <button id="nature-night" type="button" class="studio-icon-button" aria-label="Alternar dia e noite" title="Alternar dia e noite" aria-pressed="false"><i class="ph-bold ph-sun" aria-hidden="true"></i></button>
      </div>
      <div class="viewport-navigation">
        <div class="viewport-navigation-group" role="toolbar" aria-label="Câmera e esqueleto">
          <button id="nature-zoom-in" type="button" class="studio-icon-button" title="Aproximar" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="studio-icon-button" title="Afastar" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button id="nature-camera-reset" type="button" class="studio-icon-button" title="Reenquadrar" aria-label="Reenquadrar"><i class="ph-bold ph-arrows-in-cardinal" aria-hidden="true"></i></button>
          <button id="nature-auto-rotate" type="button" class="studio-icon-button" title="Rotação automática" aria-label="Rotação automática" aria-pressed="false"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button id="nature-grid" type="button" class="studio-icon-button" title="Mostrar ou ocultar grade" aria-label="Mostrar ou ocultar grade" aria-pressed="true"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="studio-icon-button" title="Wireframe" aria-label="Wireframe" aria-pressed="false"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button id="shrub-skeleton" type="button" class="studio-icon-button" title="Esqueleto" aria-label="Esqueleto" aria-pressed="false"><i class="ph-bold ph-bone" aria-hidden="true"></i></button>
        </div>
        <span class="viewport-gesture-hint"><i class="ph ph-mouse" aria-hidden="true"></i> Esq: Orbitar · Dir/Shift: Pan · Scroll: Zoom</span>
      </div>
      <div class="viewport-model-actions">
        <button id="shrub-random" type="button" class="studio-button" aria-label="Aleatório"><i class="ph-bold ph-shuffle" aria-hidden="true"></i><span>Aleatório</span></button>
        <div class="nature-export-control">
          <button id="nature-export-open" type="button" class="studio-button studio-button-primary" aria-label="Exportar" aria-controls="nature-export-options" aria-expanded="false"><i class="ph-bold ph-download-simple" aria-hidden="true"></i><span>Exportar</span><i class="ph-bold ph-caret-down" aria-hidden="true"></i></button>
          <div id="nature-export-options" class="studio-popover nature-export-options" role="group" aria-label="Formatos de exportação" hidden>
            <button id="shrub-glb" type="button"><strong>GLB</strong><span>Modelo com materiais e texturas</span></button>
            <button id="shrub-obj" type="button"><strong>OBJ</strong><span>Geometria, UVs e normais</span></button>
            <button id="shrub-json" type="button"><strong>JSON</strong><span>Receita editável do modelo</span></button>
            <button id="shrub-html" type="button"><strong>HTML</strong><span>Apresentação 3D interativa</span></button>
          </div>
        </div>
        ${createNatureInspectorOpenMarkup()}
      </div>
      <p id="tree-status" class="viewport-feedback" role="status" aria-live="polite"></p>
    </main>
    ${createNatureInspectorBackdropMarkup()}
    <aside id="nature-inspector" aria-labelledby="nature-inspector-title">
      <div class="nature-heading">
        <div><span>VEGETAÇÃO / ARBUSTOS</span><h1 id="nature-inspector-title">Inspetor de arbustos</h1><p>Modelos independentes, com hastes, folhagem e florada.</p></div>
        ${createNatureInspectorCloseMarkup()}
      </div>
      <form id="shrub-form">
        <div id="shrub-catalog" class="nature-catalog">
          <button type="button" id="shrub-boxwood" class="nature-preset">
            <span class="nature-preset-art round" aria-hidden="true"></span>Buxinho V2
          </button>
          ${catalogCards}
        </div>
        <label>Gerador
          <select id="shrub-version">
            <option value="1">V1 · legado</option>
            <option value="2">V2 · Buxinho</option>
            <option value="3">V3 · Botânico</option>
          </select>
        </label>
        <label>Estilo<select id="shrub-style">${styleOptionsMarkup(shrubArtStyles)}</select></label>
        <label>Seed<input id="shrub-seed" required maxlength="128"></label>
        <label>Folhagem
          <select id="shrub-foliage-mode">
            <option value="individual">Folhas individuais</option>
            <option value="hybrid">Híbrida · sprays nos LODs</option>
          </select>
        </label>
        <label>LOD<select id="shrub-lod"><option value="0">LOD0</option><option value="1">LOD1</option><option value="2">LOD2</option></select></label>
        ${dimensionFields}
        <label>Estágio<select id="shrub-stage"><option value="foliage">Folhagem</option><option value="bloom">Florada</option><option value="bare">Sem folhas</option></select></label>
        <label>Cor da folha<input id="shrub-leafColor" type="color"></label>
        <label>Cor floral<input id="shrub-flowerColor" type="color"></label>
        <fieldset id="shrub-boxwood-fields" class="tree-wind"><legend>Arquitetura · botânica</legend>${botanyInputs}</fieldset>
        <fieldset id="shrub-refinement-fields" class="tree-wind"><legend>Acabamento · orgânico</legend>
          <label>Perfil
            <select id="shrub-refinement">
              <option value="legacy">Original V3</option>
              <option value="adaptive">Orgânico adaptativo</option>
              <option value="high">Orgânico alto detalhe</option>
            </select>
          </label>
          <label>Preenchimento inferior<input id="shrub-baseFill" type="number" min="0" max="1" step="0.05" value="0.75" required></label>
          <label>Preenchimento de lacunas<input id="shrub-crownFill" type="number" min="0" max="1" step="0.05" value="0.65" required></label>
        </fieldset>
        <fieldset id="shrub-style-options" class="tree-wind"></fieldset>
        <fieldset id="shrub-wind" class="tree-wind"><legend>Vento</legend>
          <label>Intensidade<input id="shrub-strength" type="range" min="0" max="1" step="0.05" value="0.35"></label>
          <label>Velocidade<input id="shrub-speed" type="range" min="0.2" max="2.5" step="0.1" value="1"></label>
          <label>Direção (°)<input id="shrub-direction" type="range" min="0" max="360" step="5" value="30"></label>
        </fieldset>
        <div class="nature-submit">
          <span class="nature-live">Atualização automática</span>
          <button type="button" id="shrub-restore">Restaurar</button>
        </div>
      </form>
      <div id="shrub-exports" class="tree-export">
        <label class="tree-import">Importar receita<input id="shrub-import" type="file" accept=".json,application/json"></label>
      </div>
    </aside>
  </div>`;
}

function readShrubRecipeFromControls(
  currentRecipe: ShrubRecipe,
  readStyleOptions: () => ReturnType<ReturnType<typeof bindStyleControls>['read']>,
): ShrubRecipe {
  const numeric = Object.fromEntries(
    shrubFields.map(([key]) => [key, requireControl<HTMLInputElement>(`shrub-${key}`).valueAsNumber]),
  );
  const refinementMode = requireControl<HTMLSelectElement>('shrub-refinement').value;
  const refinement =
    currentRecipe.generatorVersion === 3 && refinementMode !== 'legacy'
      ? {
          detail: refinementMode,
          baseFill: requireControl<HTMLInputElement>('shrub-baseFill').valueAsNumber,
          crownFill: requireControl<HTMLInputElement>('shrub-crownFill').valueAsNumber,
        }
      : undefined;

  const branchingBlock =
    currentRecipe.generatorVersion >= 2
      ? {
          [currentRecipe.generatorVersion === 3 ? 'botany' : 'boxwood']: Object.fromEntries(
            boxwoodFields.map(([key]) => [key, requireControl<HTMLInputElement>(`shrub-${key}`).valueAsNumber]),
          ),
        }
      : {};

  return parseShrubRecipe({
    ...currentRecipe,
    refinement,
    ...(currentRecipe.generatorVersion === 3
      ? { foliageMode: requireControl<HTMLSelectElement>('shrub-foliage-mode').value }
      : {}),
    ...branchingBlock,
    style: requireControl<HTMLSelectElement>('shrub-style').value,
    styleOptions: readStyleOptions(),
    seed: requireControl<HTMLInputElement>('shrub-seed').value,
    lod: Number(requireControl<HTMLSelectElement>('shrub-lod').value),
    parameters: {
      ...currentRecipe.parameters,
      ...numeric,
      stage: requireControl<HTMLSelectElement>('shrub-stage').value,
      leafColor: requireControl<HTMLInputElement>('shrub-leafColor').value,
      flowerColor: requireControl<HTMLInputElement>('shrub-flowerColor').value,
    },
  });
}

export function startShrubLab(): void {
  document.title = 'Flora Gen · Arbustos';
  document.body.innerHTML = createShrubLabMarkup();

  const form = requireControl<HTMLFormElement>('shrub-form');
  const status = requireControl('tree-status');
  const labelNodes = (keys: readonly string[]) => keys.map(key => labelFor(`shrub-${key}`));

  organizeNatureInspector(form.parentElement!, [
    { name: 'Modelos', nodes: [natureNode('shrub-catalog'), ...labelNodes(['version', 'style', 'seed', 'lod', 'foliage-mode'])] },
    {
      name: 'Geometria',
      nodes: [...labelNodes(shrubFields.slice(0, 7).map(field => field[0])), natureNode('shrub-boxwood-fields'), natureNode('shrub-refinement-fields')],
    },
    {
      name: 'Aparência',
      nodes: [...labelNodes(['stage', 'leafColor', 'flowerColor', 'flowerDensity', 'flowerSize']), natureNode('shrub-style-options')],
    },
    { name: 'Cena / Exportar', nodes: [natureNode('shrub-wind'), natureNode('shrub-exports')] },
  ]);

  const styleControls = bindStyleControls(natureNode('shrub-style-options'));
  const syncSliders = bindNumericSliders(form);
  const submitBar = form.querySelector('.nature-submit');
  if (submitBar) form.append(submitBar);

  let recipe = createBotanicalShrubRecipe();
  let asset: ReturnType<typeof generateShrubAsset> | undefined;
  let isSkeletonOnly = false;
  const materialProvider = createShrubMaterialProvider();

  const viewport = createTreeViewport(requireControl<HTMLCanvasElement>('tree-canvas'), calls => {
    if (asset) {
      const metrics = requireControl('tree-metrics');
      metrics.textContent = `${asset.triangles.toLocaleString('pt-BR')} tris · ${asset.group.children.length} meshes`;
      metrics.title = `${calls} chamadas · ${asset.metadata.dimensions[1].toFixed(2)} m`;
    }
  });

  function applySkeletonVisibility(): void {
    if (asset) {
      asset.group.children.forEach(child => {
        child.visible = !isSkeletonOnly || child.name === 'bark';
      });
      viewport.redraw();
    }
    requireControl('shrub-skeleton').setAttribute('aria-pressed', String(isSkeletonOnly));
  }

  function syncControls(): void {
    requireControl('nature-style-label').textContent = styleNames[recipe.style];
    const isV2 = recipe.generatorVersion === 2;
    const isV3 = recipe.generatorVersion === 3;
    const isBotanical = isV2 || isV3;
    const isFlowering = recipe.parameters.type === 'azalea' || recipe.parameters.type === 'hydrangea';

    requireControl<HTMLSelectElement>('shrub-version').value = String(recipe.generatorVersion);
    requireControl('shrub-boxwood').setAttribute('aria-pressed', String(isV2));
    const styleSelect = requireControl<HTMLSelectElement>('shrub-style');
    for (const option of styleSelect.options) {
      option.textContent = `${styleNames[option.value as ShrubArtStyle]}${isV2 && option.value !== 'stylized' ? ' (V3)' : ''}`;
      option.disabled = !supportsShrubStyle(recipe.generatorVersion, option.value as ShrubArtStyle, recipe.parameters.type, recipe.parameters.stage);
    }
    styleSelect.disabled = !supportsShrubStyle(recipe.generatorVersion, recipe.style, recipe.parameters.type, recipe.parameters.stage);

    const boxwoodFieldset = requireControl<HTMLFieldSetElement>('shrub-boxwood-fields');
    boxwoodFieldset.hidden = !isBotanical;
    boxwoodFieldset.disabled = !isBotanical;
    for (const [key] of boxwoodFields) {
      requireControl<HTMLInputElement>(`shrub-${key}`).value = String((recipe.botany ?? recipe.boxwood)?.[key] ?? boxwoodDefaults[key]);
    }

    const refinementFieldset = requireControl<HTMLFieldSetElement>('shrub-refinement-fields');
    refinementFieldset.hidden = !isV3;
    refinementFieldset.disabled = !isV3;
    requireControl<HTMLSelectElement>('shrub-refinement').value = recipe.refinement?.detail ?? 'legacy';
    requireControl<HTMLInputElement>('shrub-baseFill').value = String(recipe.refinement?.baseFill ?? shrubBaseFill[recipe.parameters.type]);
    requireControl<HTMLInputElement>('shrub-baseFill').disabled = !recipe.refinement;
    labelFor('shrub-baseFill').hidden = !recipe.refinement;
    requireControl<HTMLInputElement>('shrub-crownFill').value = String(recipe.refinement?.crownFill ?? 0.65);
    requireControl<HTMLInputElement>('shrub-crownFill').disabled = !recipe.refinement;
    labelFor('shrub-crownFill').hidden = !recipe.refinement;

    const canUseHybrid = supportsShrubFoliageMode(recipe.generatorVersion, recipe.style, 'hybrid');
    labelFor('shrub-foliage-mode').hidden = !canUseHybrid;
    const foliageModeSelect = requireControl<HTMLSelectElement>('shrub-foliage-mode');
    foliageModeSelect.disabled = !canUseHybrid;
    foliageModeSelect.value = recipe.foliageMode ?? 'individual';
    requireControl<HTMLInputElement>('shrub-density').min = isBotanical ? '0' : '0.2';
    requireControl<HTMLInputElement>('shrub-leafSize').min = isBotanical ? '0.012' : '0.04';

    for (const key of ['flowerColor', 'flowerSize', 'flowerDensity']) {
      labelFor(`shrub-${key}`).hidden = isV2 || (isV3 && !isFlowering);
    }
    requireControl<HTMLSelectElement>('shrub-stage').querySelector<HTMLOptionElement>('option[value=bloom]')!.disabled =
      isV2 || (isV3 && !isFlowering);

    styleControls.show(recipe.style, recipe.styleOptions ?? (recipe.style === 'cartoon' ? { detail: 12 } : undefined));
    labelFor('shrub-leafSize').hidden = !isBotanical && (recipe.style === 'voxel' || recipe.style === 'low-poly');
    labelFor('shrub-leafCurl').hidden = isV3 && ['low-poly', 'voxel', 'hand-painted', 'retro-ps1'].includes(recipe.style);
    labelFor('shrub-leafGloss').hidden = isV3 && !['cartoon', 'stylized'].includes(recipe.style);

    const windFieldset = requireControl<HTMLFieldSetElement>('shrub-wind');
    windFieldset.disabled = isV3 && recipe.style === 'voxel';
    windFieldset.title = isV3 && recipe.style === 'voxel' ? 'Vento desativado para preservar os blocos.' : '';

    for (const [key] of shrubFields) {
      requireControl<HTMLInputElement>(`shrub-${key}`).value = String(recipe.parameters[key]);
    }
    for (const key of ['stage', 'leafColor', 'flowerColor'] as const) {
      requireControl<HTMLInputElement>(`shrub-${key}`).value = recipe.parameters[key];
    }
    requireControl<HTMLInputElement>('shrub-seed').value = recipe.seed;
    requireControl<HTMLSelectElement>('shrub-style').value = recipe.style;
    requireControl<HTMLSelectElement>('shrub-lod').value = String(recipe.lod);
    for (const button of form.querySelectorAll<HTMLButtonElement>('[data-shrub]')) {
      button.setAttribute('aria-pressed', String(!isV2 && button.dataset.shrub === recipe.parameters.type));
    }
    syncSliders();
  }

  function updateWind(): void {
    if (recipe.generatorVersion === 3 && recipe.style === 'voxel') {
      viewport.setWind(0, 1, 0);
      return;
    }
    viewport.setWind(
      Number(requireControl<HTMLInputElement>('shrub-strength').value),
      Number(requireControl<HTMLInputElement>('shrub-speed').value),
      (Number(requireControl<HTMLInputElement>('shrub-direction').value) * Math.PI) / 180,
    );
  }

  function render(value: ShrubRecipe): void {
    live.cancel();
    if (asset && JSON.stringify(recipe) === JSON.stringify(value)) return;
    if (asset && value.generatorVersion === 1 && materialOnlyEdit(recipe, value)) {
      refreshArtMaterials(asset.group, value.style, value.styleOptions);
      asset.recipe = value;
      recipe = value;
      viewport.redraw();
      delete status.dataset.error;
      return;
    }

    const startedAt = performance.now();
    const next = generateShrubAsset(value, materialProvider);
    const generationMs = performance.now() - startedAt;
    const preserveCamera = Boolean(asset) && recipe.parameters.type === value.parameters.type;
    asset = next;
    recipe = value;
    viewport.setAsset(next, preserveCamera);
    syncControls();
    updateWind();
    applySkeletonVisibility();

    const modelLabel = value.generatorVersion === 2 ? 'Buxinho V2' : `${shrubNames[value.parameters.type]} V${value.generatorVersion}`;
    const atlasNote = next.sprayAtlas ? ` · ${next.sprayAtlas.cards} sprays · atlas ${next.sprayAtlas.width} px` : '';
    setNatureStatus(status, `${modelLabel} · ${styleNames[value.style]} · ${value.seed}${atlasNote} · geração ${generationMs.toFixed(0)} ms`);
  }

  function submit(): void {
    try {
      render(readShrubRecipeFromControls(recipe, styleControls.read));
    } catch (error) {
      setNatureStatus(status, error instanceof Error ? error.message : 'Erro ao gerar arbusto.', true);
    }
  }

  const live = bindLiveVegetation(form, submit, target =>
    ['shrub-version', 'shrub-style', 'shrub-strength', 'shrub-speed', 'shrub-direction', 'shrub-import'].includes(target.id),
  );

  requireControl('shrub-boxwood').addEventListener('click', () => render(createBoxwoodRecipe(recipe.seed)));
  requireControl('shrub-version').addEventListener('change', () => {
    const version = requireControl<HTMLSelectElement>('shrub-version').value;
    if (version === '2') render(createBoxwoodRecipe(recipe.seed));
    else if (version === '3') render(createBotanicalShrubRecipe(recipe.parameters.type, recipe.seed, recipe.style));
    else render(createShrubRecipe(recipe.parameters.type, recipe.seed, recipe.style));
  });
  requireControl('shrub-skeleton').addEventListener('click', () => {
    isSkeletonOnly = !isSkeletonOnly;
    applySkeletonVisibility();
  });
  requireControl<HTMLSelectElement>('shrub-style').addEventListener('change', () => {
    const style = requireControl<HTMLSelectElement>('shrub-style').value as ShrubArtStyle;
    if (recipe.generatorVersion === 2 && style !== 'stylized') {
      render(createBotanicalShrubRecipe('round', recipe.seed, style));
      return;
    }
    styleControls.show(style, undefined, true);
    submit();
  });
  for (const button of form.querySelectorAll<HTMLButtonElement>('[data-shrub]')) {
    button.addEventListener('click', () => {
      const type = shrubTypes.find(entry => entry === button.dataset.shrub);
      if (!type) return;
      const base =
        recipe.generatorVersion === 1
          ? createShrubRecipe(type, recipe.seed, recipe.style)
          : createBotanicalShrubRecipe(type, recipe.seed, recipe.style);
      render({
        ...base,
        ...(recipe.styleOptions ? { styleOptions: recipe.styleOptions } : {}),
        ...(recipe.generatorVersion === 3 && recipe.foliageMode ? { foliageMode: recipe.foliageMode } : {}),
      });
    });
  }

  for (const id of ['strength', 'speed', 'direction']) {
    requireControl(`shrub-${id}`).addEventListener('input', updateWind);
  }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    requireControl<HTMLInputElement>('shrub-strength').value = '0';
  }
  requireControl('shrub-random').addEventListener('click', () => {
    requireControl<HTMLInputElement>('shrub-seed').value = generateNatureSeed('FL-S');
    submit();
  });

  bindNatureCameraTools(viewport);
  bindNatureWorkspace();
  requireControl('shrub-restore').addEventListener('click', () => {
    const restored = recipe.generatorVersion === 2
      ? createBoxwoodRecipe(recipe.seed)
      : recipe.generatorVersion === 1
        ? createShrubRecipe(recipe.parameters.type, recipe.seed, recipe.style)
        : createBotanicalShrubRecipe(recipe.parameters.type, recipe.seed, recipe.style);
    render(restored);
  });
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
    parseShrubRecipe,
    render,
    message => setNatureStatus(status, message, true),
  );

  const disposeThumbnails = bindPresetThumbnails([
    {
      key: 'shrub:boxwood-v2',
      button: requireControl<HTMLButtonElement>('shrub-boxwood'),
      generate: () => generateShrubAsset({ ...createBoxwoodRecipe('THUMB-BOXWOOD'), lod: 1 }, materialProvider),
    },
    ...[...form.querySelectorAll<HTMLButtonElement>('[data-shrub]')].map(button => {
      const type = button.dataset.shrub as ShrubType;
      return {
        key: `shrub:${type}`,
        button,
        generate: () => generateShrubAsset({ ...createBotanicalShrubRecipe(type, `THUMB-${type}`), lod: 1 }, materialProvider),
      };
    }),
  ]);

  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      disposeThumbnails();
      viewport.dispose();
    }
  }, { once: true });

  render(recipe);
}
