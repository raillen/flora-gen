import './nature-lab.css';
import { sharedStageProfiler } from '../../core/telemetry/stage-profiler';
import type { StageProfiler } from '../../core/telemetry/stage-profiler';
import type { ParameterLockStore } from '../../model/assets/history';
import { STUDIO_BACKDROP_PRESETS } from '../../rendering/studio-presets';
import type { StudioBackdropId } from '../../rendering/studio-presets';
import type { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { elementById } from '../elements';
import { enhanceFloraStudioChrome, type CompassCardinal } from './studio-chrome';
import { installStudioTurntableDock } from './turntable-dock';

declare global {
  interface Window {
    __floraGenProfiler?: StageProfiler;
  }
}

export function registerGlobalStageProfiler(): StageProfiler {
  if (typeof window !== 'undefined') {
    window.__floraGenProfiler = sharedStageProfiler;
  }
  return sharedStageProfiler;
}

let toastHideTimer: number | undefined;

export function setNatureStatus(status: HTMLElement, message: string, isError = false, persistent = false): void {
  if (!message.trim()) {
    status.hidden = true;
    status.textContent = '';
    delete status.dataset.error;
    return;
  }
  status.hidden = false;
  status.textContent = message;
  if (isError) status.dataset.error = 'true';
  else delete status.dataset.error;
  if (toastHideTimer !== undefined) {
    window.clearTimeout(toastHideTimer);
    toastHideTimer = undefined;
  }
  if (!isError && !persistent) {
    toastHideTimer = window.setTimeout(() => {
      status.hidden = true;
    }, 3400);
  }
}

export function requireControl<ElementType extends HTMLElement>(id: string): ElementType {
  return elementById(id) as ElementType;
}

export function createNatureHeaderMarkup(): string {
  return `<div class="viewport-identity">
    <a class="nature-brand" href="./" aria-label="Flora Gen">
      <span class="nature-brand-mark"><img src="/favicon.svg" width="22" height="22" alt=""></span>
      <strong>Flora <span>Gen</span></strong>
    </a>
    <div id="tree-metrics" class="tree-metrics" aria-live="polite"></div>
  </div>`;
}

export type StudioCategoryOption =
  | 'trees'
  | 'shrubs'
  | 'aquatic'
  | 'flowers'
  | 'grasses'
  | 'wild-flora'
  | 'vegetables'
  | 'fruits'
  | 'herbs'
  | 'vines'
  | 'produce'
  | 'composer'
  | 'impostor'
  | 'morphology';

const STUDIO_CATEGORY_OPTIONS: readonly [StudioCategoryOption, string][] = [
  ['trees', 'Árvores (55)'],
  ['shrubs', 'Arbustos (7)'],
  ['aquatic', 'Aquáticas (7)'],
  ['flowers', 'Flores e Ornamentais (28)'],
  ['grasses', 'Gramíneas (6)'],
  ['wild-flora', 'Flora Silvestre (13)'],
  ['vegetables', 'Verduras e Legumes (67)'],
  ['fruits', 'Frutas e Frutíferas (48)'],
  ['herbs', 'Ervas e Medicinais (31)'],
  ['vines', 'Trepadeiras & Cipós (11)'],
  ['produce', 'Frutos & Colheitas Soltas (48)'],
  ['composer', 'Montar Mapa (4)'],
  ['impostor', 'Impostor, Sprites & Foto→3D'],
  ['morphology', 'Morfologia PBR & Perfis (12)'],
];

export function createNatureCategoryMarkup(activeCategory: StudioCategoryOption): string {
  const optionsHtml = STUDIO_CATEGORY_OPTIONS.map(([value, label]) => {
    const selected = activeCategory === value ? ' selected' : '';
    return `<option value="${value}"${selected}>${label}</option>`;
  }).join('');
  return `<label class="nature-category-control">
    <span class="sr-only">Categoria de assets</span>
    <select id="nature-category-select" aria-label="Categoria de assets">
      ${optionsHtml}
    </select>
    <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
  </label>`;
}

export interface ShaderOptionItem {
  value: string;
  label: string;
  description: string;
}

export function createShaderPopoverMarkup(
  activeLabel: string,
  shaderItems: readonly ShaderOptionItem[],
): string {
  const shaderButtons = shaderItems
    .map(
      item => `<button type="button" class="shader-option-btn" data-shader-value="${item.value}">
        <span class="shader-option-copy">
          <strong>${item.label}</strong>
          <small>${item.description}</small>
        </span>
        <i class="ph-bold ph-check shader-check" aria-hidden="true"></i>
      </button>`,
    )
    .join('');

  const backdropButtons = STUDIO_BACKDROP_PRESETS.map(
    preset => `<button type="button" class="backdrop-option-btn" data-backdrop-id="${preset.id}" aria-pressed="${preset.id === 'studio-light'}">
      <span class="backdrop-swatch" style="background: linear-gradient(180deg, ${preset.swatchTop}, ${preset.swatchBottom});"></span>
      <span>${preset.shortLabel}</span>
    </button>`,
  ).join('');

  return `
    <div class="history-pill" role="group" aria-label="Histórico de alterações">
      <button id="nature-undo" type="button" class="studio-icon-button" disabled title="Desfazer (Ctrl+Z)" aria-label="Desfazer">
        <i class="ph-bold ph-arrow-u-up-left" aria-hidden="true"></i>
      </button>
      <button id="nature-redo" type="button" class="studio-icon-button" disabled title="Refazer (Ctrl+Y)" aria-label="Refazer">
        <i class="ph-bold ph-arrow-u-up-right" aria-hidden="true"></i>
      </button>
    </div>
    <div class="shader-popover-wrap">
      <button id="nature-style-open" type="button" class="studio-button studio-style-button" aria-expanded="false" aria-controls="nature-shader-popover" aria-label="Shader e cenário do estúdio">
        <i class="ph-bold ph-sparkle" aria-hidden="true"></i>
        <span data-style-label>${activeLabel}</span>
        <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
      </button>
      <div id="nature-shader-popover" class="shader-popover" hidden role="dialog" aria-label="Shader visual e cenário do estúdio">
        <div class="shader-popover-section">
          <div class="shader-popover-title">Estilo visual e shader</div>
          <div class="shader-options-list">${shaderButtons}</div>
        </div>
        <div class="shader-popover-divider"></div>
        <div class="shader-popover-section">
          <div class="shader-popover-title">Cenário do estúdio</div>
          <div class="backdrop-options-grid">${backdropButtons}</div>
        </div>
      </div>
    </div>
    <button id="nature-night" type="button" class="studio-icon-button" aria-pressed="false" title="Alternar tema claro/escuro" aria-label="Alternar tema claro e escuro">
      <i class="ph-bold ph-moon" aria-hidden="true"></i>
    </button>
  `;
}

export function createNatureInspectorOpenMarkup(): string {
  return `<button id="nature-inspector-open" type="button" class="studio-button nature-inspector-open" aria-label="Personalizar" aria-controls="nature-inspector" aria-expanded="false">
    <i class="ph-bold ph-sliders-horizontal" aria-hidden="true"></i><span>Personalizar</span>
  </button>`;
}

export function createNatureInspectorCloseMarkup(): string {
  return `<button id="nature-inspector-close" type="button" class="inspector-action nature-inspector-close" aria-label="Fechar personalização">
    <i class="ph-bold ph-x" aria-hidden="true"></i>
  </button>`;
}

export function createNatureInspectorBackdropMarkup(): string {
  return `<div id="nature-inspector-backdrop" class="nature-inspector-backdrop" hidden></div>`;
}

export function createPixelCanvas(size: number, data: Uint8ClampedArray): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas indisponível.');
  const image = context.createImageData(size, size);
  image.data.set(data);
  context.putImageData(image, 0, 0);
  return canvas;
}

export function downloadCanvasPng(
  canvas: HTMLCanvasElement,
  filename: string,
  onFailure?: (message: string) => void,
): void {
  canvas.toBlob(blob => {
    if (!blob) {
      onFailure?.('Falha ao gerar PNG.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}

export function formatMeshEstimateKb(triangles: number): string {
  // Approximate compressed GLB geometry payload for quick studio readout
  const kb = Math.max(8, Math.round(triangles * 0.048));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

export function bindNatureCameraTools(viewport: ReturnType<typeof createTreeViewport>): void {
  requireControl<HTMLButtonElement>('nature-zoom-in').addEventListener('click', () => viewport.zoom(0.85));
  requireControl<HTMLButtonElement>('nature-zoom-out').addEventListener('click', () => viewport.zoom(1.18));
  requireControl<HTMLButtonElement>('nature-camera-reset').addEventListener('click', () => viewport.resetView());

  function bindToggle(id: string, onToggle: (enabled: boolean) => void): void {
    const button = requireControl<HTMLButtonElement>(id);
    button.addEventListener('click', () => {
      const enabled = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(enabled));
      onToggle(enabled);
    });
  }

  bindToggle('nature-auto-rotate', enabled => viewport.setAutoRotate(enabled));
  bindToggle('nature-grid', enabled => viewport.setGrid(enabled));
  bindToggle('nature-wireframe', enabled => viewport.setWireframe(enabled));

  // Theme toggle switches BOTH UI dark/light mode AND studio lighting cleanly
  const themeButton = requireControl<HTMLButtonElement>('nature-night');
  themeButton.addEventListener('click', () => {
    const dark = themeButton.getAttribute('aria-pressed') !== 'true';
    themeButton.setAttribute('aria-pressed', String(dark));
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const icon = themeButton.querySelector('i');
    if (icon) {
      icon.className = dark ? 'ph-bold ph-sun' : 'ph-bold ph-moon';
    }
    viewport.setStudioPreset(dark ? 'studio-dark' : 'studio-light');
    syncBackdropButtons(dark ? 'studio-dark' : 'studio-light');
  });
}

export function syncBackdropButtons(activeId: StudioBackdropId): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-backdrop-id]')) {
    const isActive = button.dataset.backdropId === activeId;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  }
}

export function syncShaderPopoverSelection(activeStyle: string, disabledStyles: ReadonlySet<string> = new Set()): void {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-shader-value]')) {
    const value = button.dataset.shaderValue ?? '';
    const isActive = value === activeStyle;
    const isDisabled = disabledStyles.has(value);
    button.classList.toggle('is-active', isActive);
    button.disabled = isDisabled;
    button.setAttribute('aria-pressed', String(isActive));
  }
}

export interface WorkspaceBindingOptions {
  viewport: ReturnType<typeof createTreeViewport>;
  onSelectShader: (styleValue: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenMaterialStudio: () => void;
  onOpenArchiveModal: () => void;
}

export function bindNatureWorkspace(options: WorkspaceBindingOptions): {
  updateHistoryButtons: (canUndo: boolean, canRedo: boolean) => void;
} {
  const exportButton = requireControl<HTMLButtonElement>('nature-export-open');
  const exportOptions = requireControl<HTMLElement>('nature-export-options');
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const backdrop = requireControl<HTMLElement>('nature-inspector-backdrop');
  const inspectorOpen = requireControl<HTMLButtonElement>('nature-inspector-open');
  const inspectorClose = requireControl<HTMLButtonElement>('nature-inspector-close');
  const styleButton = requireControl<HTMLButtonElement>('nature-style-open');
  const shaderPopover = requireControl<HTMLElement>('nature-shader-popover');
  const categorySelect = requireControl<HTMLSelectElement>('nature-category-select');
  const undoButton = requireControl<HTMLButtonElement>('nature-undo');
  const redoButton = requireControl<HTMLButtonElement>('nature-redo');
  const materialsButton = requireControl<HTMLButtonElement>('nature-materials-open');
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
    if (open && compactLayout.matches) inspectorClose.focus();
  }

  exportButton.addEventListener('click', () => {
    setShaderOpen(false);
    setExportOpen(exportOptions.hasAttribute('hidden'));
  });

  styleButton.addEventListener('click', () => {
    setExportOpen(false);
    setShaderOpen(shaderPopover.hasAttribute('hidden'));
  });

  shaderPopover.addEventListener('click', event => {
    const shaderBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-shader-value]');
    if (shaderBtn && !shaderBtn.disabled) {
      options.onSelectShader(shaderBtn.dataset.shaderValue!);
      setShaderOpen(false);
      return;
    }
    const backdropBtn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-backdrop-id]');
    if (backdropBtn) {
      const presetId = backdropBtn.dataset.backdropId as StudioBackdropId;
      options.viewport.setStudioPreset(presetId);
      syncBackdropButtons(presetId);
    }
  });

  materialsButton.addEventListener('click', () => {
    setExportOpen(false);
    setShaderOpen(false);
    options.onOpenMaterialStudio();
  });

  exportOptions.addEventListener('click', event => {
    const trigger = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-menu-action]');
    if (!trigger) return;
    setExportOpen(false);
    if (trigger.dataset.menuAction === 'material-studio') options.onOpenMaterialStudio();
    else if (trigger.dataset.menuAction === 'archive-modal') options.onOpenArchiveModal();
  });

  undoButton.addEventListener('click', options.onUndo);
  redoButton.addEventListener('click', options.onRedo);

  inspectorOpen.addEventListener('click', () => setInspectorOpen(true));
  inspectorClose.addEventListener('click', () => setInspectorOpen(false));
  backdrop.addEventListener('click', () => setInspectorOpen(false));

  categorySelect.addEventListener('change', () => {
    const next = categorySelect.value;
    window.location.assign(next === 'trees' ? './' : `?props=${encodeURIComponent(next)}`);
  });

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
    const isMetaOrCtrl = event.ctrlKey || event.metaKey;
    const target = event.target as HTMLElement | null;
    const isEditingText =
      target instanceof HTMLInputElement
      || target instanceof HTMLTextAreaElement
      || target instanceof HTMLSelectElement;

    if (isMetaOrCtrl && !isEditingText) {
      if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault();
        options.onUndo();
        return;
      }
      if (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) {
        event.preventDefault();
        options.onRedo();
        return;
      }
    }

    if (event.key !== 'Escape') return;
    setExportOpen(false);
    setShaderOpen(false);
    if (compactLayout.matches) setInspectorOpen(false);
  });

  compactLayout.addEventListener('change', () => {
    if (!compactLayout.matches) setInspectorOpen(false);
  });

  syncBackdropButtons('studio-light');

  enhanceFloraStudioChrome({
    activeStudio: 'flora',
    onCompassSnap: (direction: CompassCardinal) => {
      if (direction === 'front') options.viewport.view('front');
      else if (direction === 'back') options.viewport.view('back');
      else if (direction === 'right' || direction === 'left') options.viewport.view('side');
      else options.viewport.view('quarter');
    },
  });

  const stageElement = document.querySelector<HTMLElement>('.tree-stage');
  if (stageElement) {
    installStudioTurntableDock({
      stageElement,
      getRenderer: () => options.viewport.getRenderer(),
      getCanvas: () => options.viewport.getCanvas(),
      getSubject: () => options.viewport.getActiveSubject(),
      getAssetName: () => {
        const title = document.querySelector<HTMLElement>('.nature-inspector-head h1')?.textContent?.trim();
        return title ? title.replace(/[^a-z0-9]+/gi, '-').toLowerCase() : 'flora-gen-asset';
      },
      getDarkBackdrop: () => options.viewport.getStudioPreset() === 'studio-dark',
      rotateCameraByDeltaRad: delta => options.viewport.orbitByDeltaRad(delta),
      renderNow: () => options.viewport.redraw(),
      setStatus: text => {
        const statusEl = document.getElementById('tree-status') ?? document.getElementById('prop-status');
        if (statusEl) setNatureStatus(statusEl, text);
      },
    });
  }

  return {
    updateHistoryButtons(canUndo: boolean, canRedo: boolean) {
      undoButton.disabled = !canUndo;
      redoButton.disabled = !canRedo;
    },
  };
}

/**
 * Enhances numeric parameter labels inside a form with PropCraft-style per-parameter
 * lock toggles (preventing randomizer from overwriting locked fields).
 */
export function attachParameterLocks(form: HTMLFormElement, locks: ParameterLockStore): void {
  for (const input of form.querySelectorAll<HTMLInputElement>('input[type="number"][data-lock-key]')) {
    const key = input.dataset.lockKey;
    const label = input.closest('label');
    if (!key || !label || label.querySelector('.param-lock-btn')) continue;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'param-lock-btn';
    btn.title = 'Travar parâmetro no aleatório';
    btn.setAttribute('aria-label', 'Travar parâmetro');
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '<i class="ph-bold ph-lock-simple-open" aria-hidden="true"></i>';

    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      const locked = locks.toggle(key);
      btn.setAttribute('aria-pressed', String(locked));
      btn.classList.toggle('is-locked', locked);
      const icon = btn.querySelector('i');
      if (icon) icon.className = locked ? 'ph-bold ph-lock-simple' : 'ph-bold ph-lock-simple-open';
    });

    label.insertBefore(btn, input);
  }
}

export function bindRecipeImport<Recipe>(
  input: HTMLInputElement,
  parseRecipe: (raw: unknown) => Recipe,
  onSuccess: (recipe: Recipe) => void,
  onError: (message: string) => void,
): void {
  input.addEventListener('change', async event => {
    const target = event.currentTarget as HTMLInputElement;
    const file = target.files?.[0];
    if (!file) return;
    try {
      if (file.size > 65536) throw new Error('Receita muito grande.');
      onSuccess(parseRecipe(JSON.parse(await file.text()) as unknown));
    } catch (error) {
      onError(error instanceof Error ? error.message : 'Receita inválida.');
    } finally {
      target.value = '';
    }
  });
}

export function generateNatureSeed(prefix: string): string {
  const values = crypto.getRandomValues(new Uint32Array(2));
  return `${prefix}-${values[0]!.toString(36).toUpperCase()}-${values[1]!.toString(36).toUpperCase()}`;
}
