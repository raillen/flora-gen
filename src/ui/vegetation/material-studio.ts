import { downloadBlob } from '../../export/download';
import {
  buildMaterialsZipBundle,
  canvasToPngBytes,
  defaultSlotAdjustments,
  loadCustomTextureFromFile,
  PBR_CHANNEL_LIST,
  pixelChannelToCanvas,
  textureToCanvas,
} from '../../rendering/vegetation/material-overrides';
import type {
  MaterialOverrideManager,
  MaterialSlotId,
  StudioMaterialSnapshot,
} from '../../rendering/vegetation/material-overrides';
import type { PbrChannelKey } from '../../rendering/vegetation/pbr-engine';

export interface MaterialStudioControllerOptions {
  getAssetSlug: () => string;
  getAssetTitle: () => string;
  getSlots: () => readonly StudioMaterialSnapshot[];
  overrides: MaterialOverrideManager;
  onApplyLive: () => void;
  onResolutionChange: (resolution: 512 | 1024) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export interface MaterialStudioController {
  open(initialSlot?: MaterialSlotId): void;
  close(): void;
  isOpen(): boolean;
  refresh(): void;
  dispose(): void;
}

const CHANNEL_BADGE_COLORS: Record<PbrChannelKey, string> = {
  albedo: 'badge-albedo',
  normal: 'badge-normal',
  roughness: 'badge-roughness',
  ao: 'badge-ao',
  height: 'badge-height',
};

export function createMaterialStudioModal(options: MaterialStudioControllerOptions): MaterialStudioController {
  const backdrop = document.createElement('div');
  backdrop.className = 'flora-modal-backdrop';
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'material-studio-title');

  backdrop.innerHTML = `
    <div class="flora-modal flora-material-studio">
      <header class="flora-modal-header">
        <div>
          <p class="flora-modal-eyebrow">ESTÚDIO PBR · TEXTURAS E MATERIAIS</p>
          <h2 id="material-studio-title">Estúdio de Materiais</h2>
          <p class="flora-modal-subtitle" data-ms-subtitle></p>
        </div>
        <div class="flora-ms-header-actions">
          <div class="flora-segmented" role="group" aria-label="Resolução procedural">
            <button type="button" class="flora-seg-btn" data-ms-res="512">512 px</button>
            <button type="button" class="flora-seg-btn" data-ms-res="1024">1024 px</button>
          </div>
          <button type="button" class="flora-icon-close" data-ms-close aria-label="Fechar estúdio de materiais">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg>
          </button>
        </div>
      </header>

      <div class="flora-ms-body">
        <aside class="flora-ms-sidebar" aria-label="Materiais da cena">
          <div class="flora-ms-sidebar-head">
            <span>Materiais ativos</span>
            <button type="button" class="flora-link-btn" data-ms-reset-all>Restaurar todos</button>
          </div>
          <div class="flora-ms-slot-list" data-ms-slot-list></div>
          <div class="flora-ms-tip">
            <strong>Dica de fluxo PBR</strong>
            <p>Clique em <b>Enviar</b> em qualquer mapa para usar sua própria textura (PNG, JPG ou WebP) ao vivo no modelo 3D e no GLB exportado.</p>
          </div>
        </aside>

        <section class="flora-ms-main" data-ms-main>
          <div class="flora-ms-slot-banner">
            <div>
              <h3 data-ms-slot-title>Casca e Madeira</h3>
              <p data-ms-slot-desc></p>
            </div>
            <div class="flora-ms-slot-actions">
              <button type="button" class="flora-btn-ghost" data-ms-reset-slot>Restaurar procedural</button>
              <button type="button" class="flora-btn-secondary" data-ms-download-slot>Baixar este (.zip)</button>
            </div>
          </div>

          <div class="flora-ms-controls-card">
            <div class="flora-ms-controls-title">Ajustes em tempo real</div>
            <div class="flora-ms-controls-grid">
              <label class="flora-ms-field flora-ms-field-color">
                <span>Tonalidade</span>
                <div class="flora-ms-color-wrap">
                  <input type="color" data-ms-adj="tintColor" value="#ffffff">
                  <code data-ms-tint-hex>#FFFFFF</code>
                </div>
              </label>
              <label class="flora-ms-field">
                <span>Rugosidade <output data-ms-out="roughness">0.85</output></span>
                <input type="range" data-ms-adj="roughness" min="0.05" max="1" step="0.01" value="0.85">
              </label>
              <label class="flora-ms-field">
                <span>Metalicidade <output data-ms-out="metalness">0.00</output></span>
                <input type="range" data-ms-adj="metalness" min="0" max="1" step="0.01" value="0">
              </label>
              <label class="flora-ms-field">
                <span>Relevo Normal <output data-ms-out="normalScale">1.00</output></span>
                <input type="range" data-ms-adj="normalScale" min="0" max="2.5" step="0.05" value="1">
              </label>
              <label class="flora-ms-field">
                <span>Repetição UV <output data-ms-out="repeat">1.00</output></span>
                <input type="range" data-ms-adj="repeat" min="0.25" max="4" step="0.05" value="1">
              </label>
              <label class="flora-ms-field">
                <span>Oclusão (AO) <output data-ms-out="aoIntensity">0.70</output></span>
                <input type="range" data-ms-adj="aoIntensity" min="0" max="1.2" step="0.05" value="0.7">
              </label>
            </div>
          </div>

          <div class="flora-ms-maps-head">
            <h4>Mapas PBR do material</h4>
            <span>Clique em uma prévia para ampliar</span>
          </div>
          <div class="flora-ms-maps-grid" data-ms-maps-grid></div>
        </section>
      </div>

      <footer class="flora-modal-footer">
        <span class="flora-ms-summary" data-ms-summary></span>
        <div class="flora-modal-footer-actions">
          <button type="button" class="flora-btn-ghost" data-ms-close>Fechar</button>
          <button type="button" class="flora-btn-primary" data-ms-download-all>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M8 11l4 4 4-4M5 19h14"/></svg>
            Baixar todos os materiais (.zip)
          </button>
        </div>
      </footer>
    </div>

    <div class="flora-ms-lightbox" data-ms-lightbox hidden>
      <div class="flora-ms-lightbox-card">
        <div class="flora-ms-lightbox-head">
          <strong data-ms-lb-title></strong>
          <button type="button" class="flora-icon-close" data-ms-lb-close aria-label="Fechar prévia ampliada">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg>
          </button>
        </div>
        <div class="flora-ms-lightbox-stage">
          <img data-ms-lb-img alt="Prévia ampliada da textura PBR">
        </div>
        <p class="flora-ms-lightbox-desc" data-ms-lb-desc></p>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/png,image/jpeg,image/webp';
  fileInput.hidden = true;
  document.body.appendChild(fileInput);

  let selectedSlotId: MaterialSlotId = 'bark';
  let pendingUpload: { slotId: MaterialSlotId; channel: PbrChannelKey } | undefined;

  const subtitleEl = backdrop.querySelector<HTMLElement>('[data-ms-subtitle]')!;
  const slotListEl = backdrop.querySelector<HTMLElement>('[data-ms-slot-list]')!;
  const slotTitleEl = backdrop.querySelector<HTMLElement>('[data-ms-slot-title]')!;
  const slotDescEl = backdrop.querySelector<HTMLElement>('[data-ms-slot-desc]')!;
  const mapsGridEl = backdrop.querySelector<HTMLElement>('[data-ms-maps-grid]')!;
  const summaryEl = backdrop.querySelector<HTMLElement>('[data-ms-summary]')!;
  const tintHexEl = backdrop.querySelector<HTMLElement>('[data-ms-tint-hex]')!;
  const lightboxEl = backdrop.querySelector<HTMLElement>('[data-ms-lightbox]')!;
  const lbTitleEl = backdrop.querySelector<HTMLElement>('[data-ms-lb-title]')!;
  const lbImgEl = backdrop.querySelector<HTMLImageElement>('[data-ms-lb-img]')!;
  const lbDescEl = backdrop.querySelector<HTMLElement>('[data-ms-lb-desc]')!;

  function getChannelPreviewDataUrl(slot: StudioMaterialSnapshot, channel: PbrChannelKey): { url?: string; width: number; height: number; sourceLabel: string } {
    const custom = options.overrides.getState(slot.slotId).customChannels[channel];
    if (custom) {
      return {
        url: custom.previewDataUrl,
        width: custom.width,
        height: custom.height,
        sourceLabel: custom.fileName,
      };
    }
    if (slot.pixels) {
      const canvas = pixelChannelToCanvas(slot.pixels, channel);
      return {
        url: canvas.toDataURL('image/png'),
        width: slot.pixels.size,
        height: slot.pixels.size,
        sourceLabel: 'Procedural',
      };
    }
    if (slot.liveMaterial) {
      const tex =
        channel === 'albedo'
          ? slot.liveMaterial.map
          : channel === 'normal'
            ? slot.liveMaterial.normalMap
            : channel === 'roughness'
              ? slot.liveMaterial.roughnessMap
              : channel === 'ao'
                ? slot.liveMaterial.aoMap
                : null;
      if (tex) {
        const canvas = textureToCanvas(tex);
        if (canvas) {
          return {
            url: canvas.toDataURL('image/png'),
            width: canvas.width,
            height: canvas.height,
            sourceLabel: 'Cena 3D',
          };
        }
      }
    }
    return { url: undefined, width: 0, height: 0, sourceLabel: 'Indisponível' };
  }

  function renderResolutionButtons(): void {
    const activeRes = options.overrides.getResolution();
    for (const button of backdrop.querySelectorAll<HTMLButtonElement>('[data-ms-res]')) {
      const isCurrent = Number(button.dataset.msRes) === activeRes;
      button.classList.toggle('is-active', isCurrent);
      button.setAttribute('aria-pressed', String(isCurrent));
    }
  }

  function syncAdjustmentInputs(): void {
    const state = options.overrides.getState(selectedSlotId);
    const adj = state.adjustments;
    const setVal = (key: string, value: string | number) => {
      const input = backdrop.querySelector<HTMLInputElement>(`[data-ms-adj="${key}"]`);
      if (input) input.value = String(value);
      const output = backdrop.querySelector<HTMLOutputElement>(`[data-ms-out="${key}"]`);
      if (output && typeof value === 'number') output.value = value.toFixed(2);
    };
    setVal('tintColor', adj.tintColor);
    tintHexEl.textContent = adj.tintColor.toUpperCase();
    setVal('roughness', adj.roughness);
    setVal('metalness', adj.metalness);
    setVal('normalScale', adj.normalScale);
    setVal('repeat', adj.repeat);
    setVal('aoIntensity', adj.aoIntensity);
  }

  function render(): void {
    if (backdrop.hidden) return;
    const slots = options.getSlots();
    if (slots.length === 0) return;
    if (!slots.some(slot => slot.slotId === selectedSlotId)) {
      selectedSlotId = slots[0]!.slotId;
    }

    subtitleEl.textContent = `${options.getAssetTitle()} · Visualize, personalize, envie texturas próprias ou baixe todos os mapas PBR`;
    renderResolutionButtons();

    // Render left slot selector list
    slotListEl.innerHTML = '';
    for (const slot of slots) {
      const isSelected = slot.slotId === selectedSlotId;
      const isCustom = options.overrides.hasAnyCustomization(slot.slotId);
      const preview = getChannelPreviewDataUrl(slot, 'albedo');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `flora-ms-slot-item${isSelected ? ' is-active' : ''}`;
      button.dataset.slot = slot.slotId;
      button.innerHTML = `
        <span class="flora-ms-slot-thumb">
          ${preview.url ? `<img src="${preview.url}" alt="">` : '<span class="flora-ms-thumb-empty"></span>'}
        </span>
        <span class="flora-ms-slot-copy">
          <strong>${slot.meta.label}</strong>
          <small>${isCustom ? 'Personalizado' : `Procedural · ${preview.width || options.overrides.getResolution()}px`}</small>
        </span>
      `;
      button.addEventListener('click', () => {
        selectedSlotId = slot.slotId;
        render();
      });
      slotListEl.appendChild(button);
    }

    // Active slot detail
    const activeSlot = slots.find(slot => slot.slotId === selectedSlotId) ?? slots[0]!;
    slotTitleEl.textContent = activeSlot.meta.label;
    slotDescEl.textContent = activeSlot.meta.description;
    syncAdjustmentInputs();

    const totalMaps = slots.length * PBR_CHANNEL_LIST.length;
    summaryEl.textContent = `${slots.length} ${slots.length === 1 ? 'material' : 'materiais'} · até ${totalMaps} mapas PBR (Blender, Unity, Unreal, Godot)`;

    // Render PBR channel cards
    mapsGridEl.innerHTML = '';
    for (const channelMeta of PBR_CHANNEL_LIST) {
      const preview = getChannelPreviewDataUrl(activeSlot, channelMeta.key);
      const isCustomChannel = options.overrides.hasCustomChannel(activeSlot.slotId, channelMeta.key);

      const card = document.createElement('article');
      card.className = `flora-ms-map-card${isCustomChannel ? ' is-custom' : ''}`;
      card.innerHTML = `
        <button type="button" class="flora-ms-map-preview" data-zoom-channel="${channelMeta.key}" aria-label="Ampliar ${channelMeta.label}">
          ${
            preview.url
              ? `<img src="${preview.url}" alt="${channelMeta.label}">`
              : '<span class="flora-ms-map-empty">Sem mapa</span>'
          }
          <span class="flora-ms-map-badge ${CHANNEL_BADGE_COLORS[channelMeta.key]}">${channelMeta.shortLabel}</span>
          ${preview.width ? `<span class="flora-ms-map-res">${preview.width}×${preview.height}</span>` : ''}
        </button>
        <div class="flora-ms-map-info">
          <div class="flora-ms-map-title-row">
            <strong>${channelMeta.label}</strong>
            <span class="flora-ms-map-source">${isCustomChannel ? 'Personalizado' : preview.sourceLabel}</span>
          </div>
          <p>${channelMeta.description}</p>
          <div class="flora-ms-map-actions">
            <button type="button" class="flora-btn-mini" data-upload-channel="${channelMeta.key}">Enviar</button>
            <button type="button" class="flora-btn-mini flora-btn-mini-accent" data-dl-channel="${channelMeta.key}" ${preview.url ? '' : 'disabled'}>PNG</button>
            ${isCustomChannel ? `<button type="button" class="flora-btn-mini flora-btn-mini-danger" data-clear-channel="${channelMeta.key}">Limpar</button>` : ''}
          </div>
        </div>
      `;

      // Zoom preview
      card.querySelector<HTMLButtonElement>('[data-zoom-channel]')?.addEventListener('click', () => {
        if (!preview.url) return;
        lbTitleEl.textContent = `${activeSlot.meta.label} · ${channelMeta.label} (${preview.width}×${preview.height})`;
        lbImgEl.src = preview.url;
        lbDescEl.textContent = channelMeta.description;
        lightboxEl.hidden = false;
      });

      // Upload custom map
      card.querySelector<HTMLButtonElement>('[data-upload-channel]')?.addEventListener('click', () => {
        pendingUpload = { slotId: activeSlot.slotId, channel: channelMeta.key };
        fileInput.value = '';
        fileInput.click();
      });

      // Download single map PNG
      card.querySelector<HTMLButtonElement>('[data-dl-channel]')?.addEventListener('click', async () => {
        try {
          const custom = options.overrides.getState(activeSlot.slotId).customChannels[channelMeta.key];
          let canvas: HTMLCanvasElement | undefined;
          if (custom) canvas = textureToCanvas(custom.texture);
          else if (activeSlot.pixels) canvas = pixelChannelToCanvas(activeSlot.pixels, channelMeta.key);
          if (!canvas) {
            options.onNotify('Mapa indisponível para download.', true);
            return;
          }
          const bytes = await canvasToPngBytes(canvas);
          const fileName = `${options.getAssetSlug()}-${activeSlot.slotId}-${channelMeta.filenameSuffix}.png`;
          downloadBlob(fileName, new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' }));
          options.onNotify(`Mapa ${channelMeta.shortLabel} salvo (${fileName}).`);
        } catch (error) {
          options.onNotify(error instanceof Error ? error.message : 'Falha ao exportar PNG.', true);
        }
      });

      // Clear custom upload
      card.querySelector<HTMLButtonElement>('[data-clear-channel]')?.addEventListener('click', () => {
        options.overrides.clearCustomChannel(activeSlot.slotId, channelMeta.key);
        options.onApplyLive();
        render();
        options.onNotify(`Canal ${channelMeta.shortLabel} restaurado para procedural.`);
      });

      mapsGridEl.appendChild(card);
    }
  }

  // Bind custom file upload
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file || !pendingUpload) return;
    const { slotId, channel } = pendingUpload;
    pendingUpload = undefined;
    try {
      const slot = options.getSlots().find(entry => entry.slotId === slotId);
      const override = await loadCustomTextureFromFile(file, channel, slot?.meta.isTileable ?? true);
      options.overrides.setCustomChannel(slotId, channel, override);
      options.onApplyLive();
      render();
      options.onNotify(`Textura "${file.name}" aplicada em ${slot?.meta.label ?? slotId} (${channel}).`);
    } catch (error) {
      options.onNotify(error instanceof Error ? error.message : 'Falha ao carregar imagem.', true);
    }
  });

  // Bind resolution switcher
  for (const button of backdrop.querySelectorAll<HTMLButtonElement>('[data-ms-res]')) {
    button.addEventListener('click', () => {
      const next = Number(button.dataset.msRes) === 1024 ? 1024 : 512;
      if (options.overrides.getResolution() === next) return;
      options.overrides.setResolution(next);
      options.onResolutionChange(next);
      render();
      options.onNotify(`Resolução procedural alterada para ${next}×${next}px.`);
    });
  }

  // Bind real-time adjustments
  backdrop.addEventListener('input', event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || !target.dataset.msAdj) return;
    const key = target.dataset.msAdj;
    if (key === 'tintColor') {
      options.overrides.setAdjustment(selectedSlotId, 'tintColor', target.value);
      tintHexEl.textContent = target.value.toUpperCase();
    } else if (key === 'roughness' || key === 'metalness' || key === 'normalScale' || key === 'repeat' || key === 'aoIntensity') {
      const num = Number(target.value);
      options.overrides.setAdjustment(selectedSlotId, key, num);
      const output = backdrop.querySelector<HTMLOutputElement>(`[data-ms-out="${key}"]`);
      if (output) output.value = num.toFixed(2);
    }
    options.onApplyLive();
  });

  // Reset single slot
  backdrop.querySelector<HTMLButtonElement>('[data-ms-reset-slot]')?.addEventListener('click', () => {
    options.overrides.resetSlot(selectedSlotId);
    const defaults = defaultSlotAdjustments(selectedSlotId);
    options.overrides.setAdjustment(selectedSlotId, 'tintColor', defaults.tintColor);
    options.onApplyLive();
    render();
    options.onNotify('Material restaurado para os valores procedurais.');
  });

  // Reset all slots
  backdrop.querySelector<HTMLButtonElement>('[data-ms-reset-all]')?.addEventListener('click', () => {
    options.overrides.resetAll();
    options.onApplyLive();
    render();
    options.onNotify('Todos os materiais foram restaurados para procedural.');
  });

  // Download selected material ZIP
  backdrop.querySelector<HTMLButtonElement>('[data-ms-download-slot]')?.addEventListener('click', async () => {
    const slot = options.getSlots().find(entry => entry.slotId === selectedSlotId);
    if (!slot) return;
    try {
      options.onNotify('Gerando pacote ZIP do material…');
      const zipBytes = await buildMaterialsZipBundle(options.getAssetSlug(), [slot], options.overrides);
      const fileName = `${options.getAssetSlug()}-${slot.slotId}-pbr.zip`;
      downloadBlob(fileName, new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' }));
      options.onNotify(`Pacote PBR salvo (${fileName}).`);
    } catch (error) {
      options.onNotify(error instanceof Error ? error.message : 'Falha ao gerar pacote ZIP.', true);
    }
  });

  // Download ALL materials ZIP
  backdrop.querySelector<HTMLButtonElement>('[data-ms-download-all]')?.addEventListener('click', async () => {
    const slots = options.getSlots();
    if (slots.length === 0) return;
    try {
      options.onNotify('Empacotando todos os materiais PBR em ZIP…');
      const zipBytes = await buildMaterialsZipBundle(options.getAssetSlug(), slots, options.overrides);
      const fileName = `${options.getAssetSlug()}-materiais-pbr.zip`;
      downloadBlob(fileName, new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' }));
      options.onNotify(`Todos os materiais PBR salvos em ${fileName}.`);
    } catch (error) {
      options.onNotify(error instanceof Error ? error.message : 'Falha ao gerar pacote ZIP.', true);
    }
  });

  // Close controls
  function close(): void {
    lightboxEl.hidden = true;
    backdrop.hidden = true;
  }

  for (const button of backdrop.querySelectorAll<HTMLButtonElement>('[data-ms-close]')) {
    button.addEventListener('click', close);
  }
  backdrop.querySelector<HTMLButtonElement>('[data-ms-lb-close]')?.addEventListener('click', () => {
    lightboxEl.hidden = true;
  });
  lightboxEl.addEventListener('click', event => {
    if (event.target === lightboxEl) lightboxEl.hidden = true;
  });
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop) close();
  });

  const handleKeyDown = (event: KeyboardEvent) => {
    if (backdrop.hidden || event.key !== 'Escape') return;
    if (!lightboxEl.hidden) {
      lightboxEl.hidden = true;
      return;
    }
    close();
  };
  window.addEventListener('keydown', handleKeyDown);

  return {
    open(initialSlot?: MaterialSlotId) {
      if (initialSlot) selectedSlotId = initialSlot;
      backdrop.hidden = false;
      render();
    },
    close,
    isOpen: () => !backdrop.hidden,
    refresh: render,
    dispose() {
      window.removeEventListener('keydown', handleKeyDown);
      backdrop.remove();
      fileInput.remove();
    },
  };
}
