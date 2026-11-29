import type { createTreeViewport } from '../../rendering/vegetation/tree-viewport';
import { elementById } from '../elements';

export function setNatureStatus(status: HTMLElement, message: string, isError = false): void {
  status.textContent = message;
  if (isError) status.dataset.error = 'true';
  else delete status.dataset.error;
}

export function requireControl<ElementType extends HTMLElement>(id: string): ElementType {
  return elementById(id) as ElementType;
}

export function createNatureHeaderMarkup(): string {
  return `<div class="viewport-identity">
    <a class="nature-brand" href="./" aria-label="Flora Gen">
      <span class="nature-brand-mark"><img src="/favicon.svg" width="24" height="24" alt=""></span>
      <strong>Flora <span>Gen</span></strong>
    </a>
    <div id="tree-metrics" class="tree-metrics" aria-live="polite"></div>
  </div>`;
}

export function createNatureCategoryMarkup(activeCategory: 'trees' | 'shrubs'): string {
  const treesSelected = activeCategory === 'trees' ? ' selected' : '';
  const shrubsSelected = activeCategory === 'shrubs' ? ' selected' : '';
  return `<label class="nature-category-control">
    <span class="sr-only">Categoria de vegetação</span>
    <select id="nature-category-select" aria-label="Categoria de vegetação">
      <option value="trees"${treesSelected}>Árvores</option>
      <option value="shrubs"${shrubsSelected}>Arbustos</option>
    </select>
    <i class="ph-bold ph-caret-down" aria-hidden="true"></i>
  </label>`;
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
  bindToggle('nature-night', enabled => viewport.setNight(enabled));
}

export function bindNatureWorkspace(): void {
  const exportButton = requireControl<HTMLButtonElement>('nature-export-open');
  const exportOptions = requireControl<HTMLElement>('nature-export-options');
  const inspector = requireControl<HTMLElement>('nature-inspector');
  const backdrop = requireControl<HTMLElement>('nature-inspector-backdrop');
  const inspectorOpen = requireControl<HTMLButtonElement>('nature-inspector-open');
  const inspectorClose = requireControl<HTMLButtonElement>('nature-inspector-close');
  const styleButton = requireControl<HTMLButtonElement>('nature-style-open');
  const categorySelect = requireControl<HTMLSelectElement>('nature-category-select');
  const compactLayout = window.matchMedia('(max-width: 700px)');

  function setExportOpen(open: boolean): void {
    exportOptions.hidden = !open;
    exportButton.setAttribute('aria-expanded', String(open));
  }

  function setInspectorOpen(open: boolean): void {
    inspector.toggleAttribute('data-drawer-open', open);
    backdrop.hidden = !open || !compactLayout.matches;
    inspectorOpen.setAttribute('aria-expanded', String(open));
    if (open && compactLayout.matches) inspectorClose.focus();
  }

  exportButton.addEventListener('click', () => {
    setExportOpen(exportOptions.hasAttribute('hidden'));
  });

  inspectorOpen.addEventListener('click', () => setInspectorOpen(true));
  inspectorClose.addEventListener('click', () => setInspectorOpen(false));
  backdrop.addEventListener('click', () => setInspectorOpen(false));
  styleButton.addEventListener('click', () => {
    if (compactLayout.matches) setInspectorOpen(true);
    document.querySelector<HTMLButtonElement>('#nature-tab-2')?.click();
  });
  categorySelect.addEventListener('change', () => {
    window.location.assign(categorySelect.value === 'shrubs' ? '?props=shrubs' : './');
  });

  document.addEventListener('click', event => {
    if (!(event.target instanceof Node)) return;
    if (!exportOptions.hidden && !exportOptions.contains(event.target) && !exportButton.contains(event.target)) {
      setExportOpen(false);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    setExportOpen(false);
    if (compactLayout.matches) setInspectorOpen(false);
  });

  compactLayout.addEventListener('change', () => {
    if (!compactLayout.matches) setInspectorOpen(false);
  });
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
