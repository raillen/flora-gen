/**
 * Flora Gen — Botanical Morphology & Production Profiles Studio Lab (`?props=morphology`).
 *
 * Showcases the full browser-native evolution:
 * - 12 declarative `SpeciesDefinition` species (Space Colonization, L-Systems, Phyllotaxis, Parametric Organs)
 * - Dual Production Profiles (`Game Asset` vs `Archviz`)
 * - 4-tier Procedural PBR Material Quality (`Low Cost`, `Balanced`, `High Quality`, `Archviz`)
 * - Non-blocking Web Worker Pool with cooperative cancellation & zero-copy ArrayBuffer transfer
 * - glTF-Transform + Meshopt GLB export with real byte-savings report
 */

import type { AssetLod } from '../../model/assets/contract';
import {
  MATERIAL_QUALITY_PRESETS,
  PRODUCTION_PROFILES,
  getSpeciesDefinition,
  listSpeciesDefinitions,
} from '../../model/assets/species-definition';
import type {
  MaterialQualityPresetId,
  ProductionProfileId,
  SpeciesDefinition,
} from '../../model/assets/species-definition';
import { downloadFile } from '../../export/download';
import { optimizeGlbBuffer } from '../../export/gltf-pipeline';
import { getProductionProfileSpec, listProductionProfiles } from '../../export/production-profiles';
import { assembleMorphologyGroupFromBuffers } from '../../generators/vegetation/morphology-bridge';
import type { BuiltMorphologyAsset } from '../../generators/vegetation/morphology-bridge';
import { buildGroupBvh, disposeGroupBvh } from '../../rendering/bvh-raycast';
import {
  MATERIAL_QUALITY_SPECS,
  createSpeciesPbrMaterialSet,
} from '../../rendering/vegetation/material-profiles';
import { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { getSharedFloraWorkerPool } from '../../workers/worker-pool';
import {
  bindNatureCameraTools,
  createNatureCategoryMarkup,
  createNatureHeaderMarkup,
  createNatureInspectorBackdropMarkup,
  createNatureInspectorCloseMarkup,
  createNatureInspectorOpenMarkup,
  formatMeshEstimateKb,
  generateNatureSeed,
  requireControl,
  setNatureStatus,
} from './lab-shared';

function renderMorphologyMarkup(): string {
  const speciesList = listSpeciesDefinitions();
  const speciesOptions = speciesList
    .map(
      sp =>
        `<option value="${sp.id}">${sp.commonName} (${sp.branching.architecture})</option>`,
    )
    .join('');

  const profileOptions = listProductionProfiles()
    .map(p => `<option value="${p.id}">${p.shortLabel}</option>`)
    .join('');

  const materialOptions = MATERIAL_QUALITY_PRESETS.map(
    id => `<option value="${id}">${MATERIAL_QUALITY_SPECS[id].label}</option>`,
  ).join('');

  return `<main class="tree-lab" id="morphology-lab">
    <section class="tree-stage" aria-label="Visualização 3D Morfologia Botânica">
      <div class="viewport-hud">
        ${createNatureHeaderMarkup()}
        <div class="viewport-controls">
          ${createNatureCategoryMarkup('morphology')}
          <button id="nature-night" type="button" class="viewport-tool" aria-pressed="false" title="Alternar tema" aria-label="Alternar tema"><i class="ph-bold ph-moon" aria-hidden="true"></i></button>
          ${createNatureInspectorOpenMarkup()}
        </div>
      </div>

      <p id="morphology-status" class="tree-status-toast" role="status" aria-live="polite" hidden></p>

      <canvas id="morphology-canvas" tabindex="0" aria-label="Visualização 3D interativa de morfologia botânica"></canvas>

      <div class="viewport-dock">
        <div class="viewport-toolbar" role="toolbar" aria-label="Controles de câmera">
          <button id="nature-zoom-in" type="button" class="viewport-tool" title="Aproximar" aria-label="Aproximar"><i class="ph-bold ph-magnifying-glass-plus" aria-hidden="true"></i></button>
          <button id="nature-zoom-out" type="button" class="viewport-tool" title="Afastar" aria-label="Afastar"><i class="ph-bold ph-magnifying-glass-minus" aria-hidden="true"></i></button>
          <button id="nature-camera-reset" type="button" class="viewport-tool" title="Enquadrar" aria-label="Enquadrar"><i class="ph-bold ph-corners-out" aria-hidden="true"></i></button>
          <span class="toolbar-sep" aria-hidden="true"></span>
          <button id="nature-auto-rotate" type="button" class="viewport-tool" aria-pressed="false" title="Girar automaticamente" aria-label="Girar automaticamente"><i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i></button>
          <button id="nature-grid" type="button" class="viewport-tool" aria-pressed="true" title="Mostrar grade" aria-label="Mostrar grade"><i class="ph-bold ph-grid-four" aria-hidden="true"></i></button>
          <button id="nature-wireframe" type="button" class="viewport-tool" aria-pressed="false" title="Wireframe" aria-label="Wireframe"><i class="ph-bold ph-polygon" aria-hidden="true"></i></button>
        </div>
      </div>
    </section>

    ${createNatureInspectorBackdropMarkup()}

    <aside class="tree-panel" id="nature-inspector" aria-label="Controles de Morfologia e Perfis">
      <div class="inspector-header flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700">
        <strong class="text-sm font-semibold">Morfologia &amp; Perfis PBR</strong>
        ${createNatureInspectorCloseMarkup()}
      </div>

      <div class="inspector-body p-4 flex flex-col gap-3.5 overflow-y-auto">
        <div class="flex flex-col gap-1.5">
          <label for="morph-species" class="text-xs font-semibold">Espécie Declarativa (12)</label>
          <select id="morph-species" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent text-xs">${speciesOptions}</select>
          <small id="morph-species-meta" class="text-[11px] opacity-80 leading-snug"></small>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="morph-profile" class="text-xs font-semibold">Perfil de Produção</label>
          <select id="morph-profile" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent text-xs">${profileOptions}</select>
          <small id="morph-profile-desc" class="text-[11px] opacity-80 leading-snug"></small>
        </div>

        <div class="flex flex-col gap-1.5">
          <label for="morph-material-quality" class="text-xs font-semibold">Qualidade PBR Procedural</label>
          <select id="morph-material-quality" class="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent text-xs">${materialOptions}</select>
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div class="flex flex-col gap-1">
            <label for="morph-lod" class="text-xs font-semibold">Nível LOD</label>
            <select id="morph-lod" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent text-xs">
              <option value="0" selected>LOD 0 (Detalhado)</option>
              <option value="1">LOD 1 (Médio)</option>
              <option value="2">LOD 2 (Leve)</option>
            </select>
          </div>

          <div class="flex flex-col gap-1">
            <label for="morph-seed" class="text-xs font-semibold">Seed</label>
            <div class="flex gap-1">
              <input id="morph-seed" type="text" value="flora-morph-01" class="min-w-0 flex-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent text-xs" />
              <button id="morph-seed-rand" type="button" title="Nova seed" aria-label="Nova seed" class="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent cursor-pointer">
                <i class="ph-bold ph-shuffle" aria-hidden="true"></i>
              </button>
            </div>
          </div>
        </div>

        <div class="p-3 rounded-xl border border-slate-300/80 dark:border-slate-700 flex flex-col gap-2">
          <strong class="text-xs">Pipeline glTF-Transform</strong>
          <label class="flex items-center gap-2 text-xs cursor-pointer">
            <input id="morph-opt-quantize" type="checkbox" />
            <span>KHR_mesh_quantization (compacto)</span>
          </label>
          <label class="flex items-center gap-2 text-xs cursor-pointer">
            <input id="morph-opt-meshopt" type="checkbox" />
            <span>EXT_meshopt_compression (Meshopt)</span>
          </label>
        </div>

        <div class="flex flex-col gap-2">
          <button id="morph-export-glb" type="button" class="w-full py-2.5 px-3 rounded-xl bg-teal-800 hover:bg-teal-700 text-white font-semibold text-xs cursor-pointer transition-colors">
            Exportar GLB Otimizado
          </button>
          <button id="morph-export-spec" type="button" class="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-transparent font-medium text-xs cursor-pointer">
            Exportar SpeciesDefinition JSON
          </button>
        </div>

        <div id="morph-telemetry" class="text-[11px] leading-relaxed px-3 py-2.5 rounded-xl bg-teal-900/10"></div>
      </div>
    </aside>
  </main>`;
}

export function startMorphologyLab(): void {
  document.body.innerHTML = renderMorphologyMarkup();

  const canvas = requireControl<HTMLCanvasElement>('morphology-canvas');
  const statusEl = requireControl<HTMLElement>('morphology-status');
  const metricsEl = requireControl<HTMLElement>('tree-metrics');
  const telemetryEl = requireControl<HTMLElement>('morph-telemetry');
  const speciesSelect = requireControl<HTMLSelectElement>('morph-species');
  const speciesMetaEl = requireControl<HTMLElement>('morph-species-meta');
  const profileSelect = requireControl<HTMLSelectElement>('morph-profile');
  const profileDescEl = requireControl<HTMLElement>('morph-profile-desc');
  const materialSelect = requireControl<HTMLSelectElement>('morph-material-quality');
  const lodSelect = requireControl<HTMLSelectElement>('morph-lod');
  const seedInput = requireControl<HTMLInputElement>('morph-seed');
  const seedRandBtn = requireControl<HTMLButtonElement>('morph-seed-rand');
  const quantizeCheck = requireControl<HTMLInputElement>('morph-opt-quantize');
  const meshoptCheck = requireControl<HTMLInputElement>('morph-opt-meshopt');
  const exportGlbBtn = requireControl<HTMLButtonElement>('morph-export-glb');
  const exportSpecBtn = requireControl<HTMLButtonElement>('morph-export-spec');
  const categorySelect = requireControl<HTMLSelectElement>('nature-category-select');
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const backdrop = requireControl<HTMLElement>('nature-inspector-backdrop');
  const inspectorOpen = requireControl<HTMLButtonElement>('nature-inspector-open');
  const inspectorClose = requireControl<HTMLButtonElement>('nature-inspector-close');

  const viewport = createTreeViewport(canvas, () => {});
  bindNatureCameraTools(viewport);

  categorySelect.addEventListener('change', () => {
    const next = categorySelect.value;
    window.location.assign(next === 'trees' ? './' : `?props=${encodeURIComponent(next)}`);
  });

  const compactLayout = window.matchMedia('(max-width: 780px)');
  const setDrawer = (open: boolean): void => {
    inspector.toggleAttribute('data-drawer-open', open);
    backdrop.hidden = !open || !compactLayout.matches;
    inspectorOpen.setAttribute('aria-expanded', String(open));
  };
  inspectorOpen.addEventListener('click', () => setDrawer(true));
  inspectorClose.addEventListener('click', () => setDrawer(false));
  backdrop.addEventListener('click', () => setDrawer(false));

  const workerPool = getSharedFloraWorkerPool();

  let currentAsset: BuiltMorphologyAsset | null = null;
  let activeAbort: AbortController | null = null;
  let activeSpecies: SpeciesDefinition = listSpeciesDefinitions()[0]!;

  const resolveState = (): {
    species: SpeciesDefinition;
    profile: ProductionProfileId;
    materialQuality: MaterialQualityPresetId;
    lod: AssetLod;
    seed: string;
  } => {
    const species = getSpeciesDefinition(speciesSelect.value) ?? listSpeciesDefinitions()[0]!;
    const profile = (PRODUCTION_PROFILES.includes(profileSelect.value as ProductionProfileId)
      ? profileSelect.value
      : 'game') as ProductionProfileId;
    const materialQuality = (MATERIAL_QUALITY_PRESETS.includes(
      materialSelect.value as MaterialQualityPresetId,
    )
      ? materialSelect.value
      : 'balanced') as MaterialQualityPresetId;
    const lod = Math.max(0, Math.min(2, Number.parseInt(lodSelect.value, 10) || 0)) as AssetLod;
    const seed = seedInput.value.trim() || 'flora-morph-01';
    return { species, profile, materialQuality, lod, seed };
  };

  let preserveCameraOnNext = false;

  async function regenerate(): Promise<void> {
    activeAbort?.abort();
    const abort = new AbortController();
    activeAbort = abort;

    const state = resolveState();
    activeSpecies = state.species;
    const profileSpec = getProductionProfileSpec(state.profile);
    speciesMetaEl.textContent = `${state.species.scientificName} · ${state.species.branching.architecture} · Filotaxia: ${state.species.leaf.phyllotaxis}`;
    profileDescEl.textContent = profileSpec.description;

    setNatureStatus(statusEl, `Gerando ${state.species.commonName} (${profileSpec.shortLabel})…`, false, true);

    try {
      const buffers = await workerPool.generateSpecies({
        species: state.species,
        seed: state.seed,
        profile: state.profile,
        lod: state.lod,
        signal: abort.signal,
        onProgress: (progress, stage) => {
          if (abort.signal.aborted) return;
          setNatureStatus(
            statusEl,
            `Gerando ${state.species.commonName}: ${Math.round(progress * 100)}% (${stage})`,
            false,
            true,
          );
        },
      });

      if (abort.signal.aborted) return;

      // Build calibrated procedural PBR materials (capped cleanly for interactive studio responsiveness)
      const maxRes = state.materialQuality === 'archviz' ? 512 : undefined;
      const pbrPack = createSpeciesPbrMaterialSet(
        state.species,
        state.materialQuality,
        state.seed,
        maxRes,
      );

      const built = assembleMorphologyGroupFromBuffers(state.species, buffers, pbrPack.materials);
      buildGroupBvh(built.group, 1_500);

      // Track current asset (viewport.setAsset disposes previous asset cleanly)
      currentAsset = built;
      const disposeMat = pbrPack.dispose;

      viewport.setAsset(
        {
          group: built.group,
          recipe: { generatorId: 'morphology' },
          metadata: { dimensions: [2, 3, 2] },
          setWind: () => {},
          dispose: () => {
            disposeGroupBvh(built.group);
            built.dispose();
            disposeMat();
          },
        },
        preserveCameraOnNext,
      );
      preserveCameraOnNext = true;

      const poolStats = workerPool.getStats();
      const m = buffers.metrics;
      metricsEl.textContent = `${m.triangleCount.toLocaleString('pt-BR')} tri · ~${formatMeshEstimateKb(m.triangleCount)} · ${built.drawCalls} draw calls`;
      telemetryEl.innerHTML = [
        `<strong>${state.species.commonName}</strong> (${profileSpec.shortLabel} · LOD ${state.lod})`,
        `Eixos: ${m.axisCount} · Órgãos: ${m.organCount} · Instâncias GPU: ${m.instanceCount}`,
        `Geração: ${m.generationMs.toFixed(1)} ms · Engine: ${poolStats.mode === 'web-worker' ? 'Web Worker' : 'Main Thread'}`,
      ].join('<br>');

      setNatureStatus(statusEl, `${state.species.commonName} pronto em ${m.generationMs.toFixed(0)} ms.`);
    } catch (error) {
      if (abort.signal.aborted) return;
      setNatureStatus(
        statusEl,
        error instanceof Error ? error.message : 'Falha ao gerar morfologia.',
        true,
      );
    }
  }

  profileSelect.addEventListener('change', () => {
    const spec = getProductionProfileSpec(profileSelect.value as ProductionProfileId);
    materialSelect.value = spec.defaultMaterialQuality;
    void regenerate();
  });

  speciesSelect.addEventListener('change', () => {
    preserveCameraOnNext = false;
    void regenerate();
  });
  materialSelect.addEventListener('change', () => void regenerate());
  lodSelect.addEventListener('change', () => void regenerate());
  seedInput.addEventListener('change', () => void regenerate());
  seedRandBtn.addEventListener('click', () => {
    seedInput.value = generateNatureSeed('morph');
    void regenerate();
  });

  exportGlbBtn.addEventListener('click', async () => {
    if (!currentAsset) return;
    exportGlbBtn.disabled = true;
    const state = resolveState();
    setNatureStatus(statusEl, 'Exportando e otimizando GLB via glTF-Transform…', false, true);
    try {
      const { serializeGlb } = await import('../../export/asset-glb');
      const rawGlb = await serializeGlb(currentAsset.group);
      const optimized = await optimizeGlbBuffer(rawGlb, {
        profile: state.profile,
        quantize: quantizeCheck.checked,
        meshopt: meshoptCheck.checked,
      });
      const filename = `flora-gen-${state.species.id}-${state.profile}-lod${state.lod}.glb`;
      downloadFile(optimized.buffer, 'model/gltf-binary', filename);
      setNatureStatus(
        statusEl,
        `GLB exportado (${(optimized.outputBytes / 1024).toFixed(1)} KB, economia ${optimized.savingsPercent.toFixed(1)}%, ops: ${optimized.operationsApplied.join(', ') || 'none'}).`,
      );
    } catch (error) {
      setNatureStatus(
        statusEl,
        error instanceof Error ? error.message : 'Falha ao exportar GLB.',
        true,
      );
    } finally {
      exportGlbBtn.disabled = false;
    }
  });

  exportSpecBtn.addEventListener('click', () => {
    const json = `${JSON.stringify(activeSpecies, null, 2)}\n`;
    downloadFile(json, 'application/json', `flora-species-${activeSpecies.id}.json`);
    setNatureStatus(statusEl, `SpeciesDefinition (${activeSpecies.id}) exportado.`);
  });

  // Initial load with balanced material quality
  materialSelect.value = 'balanced';
  void regenerate();

  window.addEventListener('beforeunload', () => {
    activeAbort?.abort();
    viewport.dispose();
  });
}
