import * as THREE from 'three';
import { downloadBlob } from '../../export/download';
import {
  buildTurntableZipBundle,
  capture3dTurntableSpritesheet,
  recordCanvasTurntableWebm,
  renderCapturedTurntablePreview,
  type CapturedTurntableSheet,
} from '../../rendering/turntable/animated-turntable';

export interface TurntableDockHost {
  readonly stageElement: HTMLElement;
  readonly getRenderer: () => THREE.WebGLRenderer;
  readonly getCanvas: () => HTMLCanvasElement;
  readonly getSubject: () => THREE.Object3D | null;
  readonly getAssetName: () => string;
  readonly getDarkBackdrop: () => boolean;
  readonly rotateCameraByDeltaRad: (deltaRad: number) => void;
  readonly renderNow: () => void;
  readonly setStatus?: (text: string) => void;
}

export interface TurntableDockController {
  isOpen(): boolean;
  isPreview25dActive(): boolean;
  invalidatePreviewCache(): void;
  toggle(): void;
  dispose(): void;
}

/**
 * Reusable Animated Turntable + Interactive 2.5D Preview controller for Flora Gen studios
 * (Árvores, Arbustos, Props Orgânicos):
 * - Smooth 360° orbital Turntable Animado (Play/Pause, speed 0.2x–2.5x, CW/CCW)
 * - Full-viewport Interactive 2.5D Preview mode (drag-to-spin 360° captured spritesheet right on stage!)
 * - Direct export to Animated Turntable Spritesheet (.zip) and 360° WebM Video (.webm)
 */
export function installStudioTurntableDock(host: TurntableDockHost): TurntableDockController {
  const { stageElement } = host;

  // Interactive 2.5D preview overlay canvas inside the main viewport
  const previewCanvas = document.createElement('canvas');
  previewCanvas.className = 'vc-interactive-preview-canvas';
  previewCanvas.hidden = true;
  previewCanvas.setAttribute('aria-label', 'Preview interativo 2.5D giratório');
  stageElement.append(previewCanvas);

  // Floating Turntable Animado bar anchored cleanly above the bottom dock
  const bar = document.createElement('div');
  bar.className = 'vc-turntable-bar';
  bar.hidden = true;
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'Controles do Modo Turntable Animado');
  bar.innerHTML = `
    <button type="button" class="vc-tt-btn is-primary" data-tt-action="play" title="Iniciar ou pausar giro 360°">
      <i class="ph-bold ph-play" aria-hidden="true"></i>
      <span>Girar 360°</span>
    </button>
    <button type="button" class="vc-tt-btn" data-tt-action="dir" title="Inverter sentido de rotação">
      <i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i>
      <span>↻</span>
    </button>
    <label class="vc-tt-speed" title="Velocidade do turntable">
      <span>Vel</span>
      <input type="range" data-tt-speed min="2" max="25" step="1" value="9" />
      <strong data-tt-speed-val>0.9×</strong>
    </label>
    <button type="button" class="vc-tt-btn" data-tt-action="preview25d" aria-pressed="false" title="Alternar Preview Interativo 2.5D na viewport">
      <i class="ph-bold ph-cube-focus" aria-hidden="true"></i>
      <span>Preview 2.5D</span>
    </button>
    <button type="button" class="vc-tt-btn" data-tt-action="export-zip" title="Exportar Spritesheet Turntable 360° (.zip)">
      <i class="ph-bold ph-file-zip" aria-hidden="true"></i>
      <span>Sheet .zip</span>
    </button>
    <button type="button" class="vc-tt-btn" data-tt-action="export-webm" title="Gravar vídeo 360° WebM da viewport">
      <i class="ph-bold ph-video-camera" aria-hidden="true"></i>
      <span>WebM</span>
    </button>
    <button type="button" class="vc-tt-close" data-tt-action="close" aria-label="Fechar modo Turntable" title="Fechar Turntable">
      <i class="ph-bold ph-x" aria-hidden="true"></i>
    </button>
  `;
  stageElement.append(bar);

  const playBtn = bar.querySelector<HTMLButtonElement>('[data-tt-action="play"]')!;
  const dirBtn = bar.querySelector<HTMLButtonElement>('[data-tt-action="dir"]')!;
  const previewBtn = bar.querySelector<HTMLButtonElement>('[data-tt-action="preview25d"]')!;
  const speedInput = bar.querySelector<HTMLInputElement>('[data-tt-speed]')!;
  const speedVal = bar.querySelector<HTMLElement>('[data-tt-speed-val]')!;
  const zipBtn = bar.querySelector<HTMLButtonElement>('[data-tt-action="export-zip"]')!;
  const webmBtn = bar.querySelector<HTMLButtonElement>('[data-tt-action="export-webm"]')!;

  // Add quick Turntable button to top stage quick bar (`.vc-stage-bar`)
  const stageBar = stageElement.querySelector<HTMLElement>('.vc-stage-bar');
  const stageToggleBtn = document.createElement('button');
  stageToggleBtn.id = 'nature-turntable-toggle';
  stageToggleBtn.type = 'button';
  stageToggleBtn.className = 'vc-stage-bar-btn';
  stageToggleBtn.setAttribute('aria-pressed', 'false');
  stageToggleBtn.title = 'Abrir Modo Turntable Animado 360° e Preview Interativo 2.5D';
  stageToggleBtn.innerHTML =
    '<i class="ph-bold ph-arrows-clockwise" aria-hidden="true"></i><span>Turntable</span>';
  if (stageBar) {
    stageBar.append(stageToggleBtn);
  }

  let open = false;
  let spinning = false;
  let direction: 1 | -1 = 1;
  let speedMul = 0.9;
  let preview25d = false;
  let previewYaw = 0.45;
  let previewZoom = 1.0;
  let capturedCache: CapturedTurntableSheet | null = null;
  let lastSubjectRef: THREE.Object3D | null = null;
  let rafId = 0;
  let lastTs = 0;
  let dragging = false;
  let dragLastX = 0;
  let recording = false;

  function syncPreviewCanvasSize(): void {
    const rect = stageElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (previewCanvas.width !== w || previewCanvas.height !== h) {
      previewCanvas.width = w;
      previewCanvas.height = h;
    }
  }

  function ensureCaptured(): CapturedTurntableSheet | null {
    const subject = host.getSubject();
    if (!subject) return null;
    if (capturedCache && lastSubjectRef === subject) return capturedCache;
    lastSubjectRef = subject;
    capturedCache = capture3dTurntableSpritesheet(host.getRenderer(), subject, {
      frameCount: 24,
      frameResolution: 256,
      elevationDeg: 22,
      windSwayStrength: 0.24,
      assetName: host.getAssetName(),
    });
    return capturedCache;
  }

  function drawPreview25d(): void {
    if (!preview25d) return;
    const captured = ensureCaptured();
    if (!captured) return;
    syncPreviewCanvasSize();
    renderCapturedTurntablePreview(previewCanvas, captured.frameCanvases, previewYaw, {
      zoom: previewZoom,
      darkBackdrop: host.getDarkBackdrop(),
    });
  }

  function syncPlayUi(): void {
    const icon = playBtn.querySelector('i');
    const span = playBtn.querySelector('span');
    if (icon) icon.className = spinning ? 'ph-bold ph-pause' : 'ph-bold ph-play';
    if (span) span.textContent = spinning ? 'Pausar' : 'Girar 360°';
    playBtn.classList.toggle('is-active', spinning);
  }

  function ensureLoop(): void {
    if (rafId) return;
    lastTs = performance.now();
    const step = (now: number) => {
      if (!spinning || !open) {
        rafId = 0;
        return;
      }
      const elapsedMs = now - lastTs;
      if (elapsedMs < 32) {
        rafId = requestAnimationFrame(step);
        return;
      }
      const dt = Math.min(0.08, Math.max(0.001, elapsedMs / 1000));
      lastTs = now;
      const deltaRad = dt * speedMul * 0.95 * direction;
      if (preview25d) {
        previewYaw += deltaRad;
        drawPreview25d();
      } else {
        host.rotateCameraByDeltaRad(deltaRad);
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  function setPreview25d(active: boolean): void {
    preview25d = active;
    previewCanvas.hidden = !active;
    previewBtn.setAttribute('aria-pressed', String(active));
    previewBtn.classList.toggle('is-active', active);
    if (active) {
      drawPreview25d();
      host.setStatus?.('Preview Interativo 2.5D ativo · arraste na viewport para girar 360°.');
    } else {
      host.renderNow();
    }
  }

  function setOpen(next: boolean): void {
    open = next;
    bar.hidden = !next;
    stageToggleBtn.setAttribute('aria-pressed', String(next));
    stageToggleBtn.classList.toggle('is-active', next);
    if (!next) {
      spinning = false;
      syncPlayUi();
      if (preview25d) setPreview25d(false);
    } else {
      spinning = true;
      syncPlayUi();
      ensureLoop();
    }
  }

  stageToggleBtn.addEventListener('click', () => setOpen(!open));

  playBtn.addEventListener('click', () => {
    spinning = !spinning;
    syncPlayUi();
    if (spinning) ensureLoop();
  });

  dirBtn.addEventListener('click', () => {
    direction = direction === 1 ? -1 : 1;
    const span = dirBtn.querySelector('span');
    if (span) span.textContent = direction === 1 ? '↻' : '↺';
  });

  speedInput.addEventListener('input', () => {
    speedMul = Number(speedInput.value) / 10;
    speedVal.textContent = `${speedMul.toFixed(1)}×`;
  });

  previewBtn.addEventListener('click', () => setPreview25d(!preview25d));

  bar.querySelector<HTMLButtonElement>('[data-tt-action="close"]')?.addEventListener('click', () => {
    setOpen(false);
  });

  zipBtn.addEventListener('click', async () => {
    const captured = ensureCaptured();
    if (!captured) return;
    host.setStatus?.('Empacotando Turntable Animado 360° (.zip)...');
    const bytes = await buildTurntableZipBundle(captured);
    const slug = host.getAssetName().replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
    downloadBlob(`${slug}-turntable-360.zip`, new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' }));
    host.setStatus?.(`Turntable 360° exportado (${captured.manifest.frameCount} quadros em .zip).`);
  });

  webmBtn.addEventListener('click', async () => {
    if (recording) return;
    recording = true;
    const prevSpin = spinning;
    spinning = false;
    syncPlayUi();
    const targetCanvas = preview25d ? previewCanvas : host.getCanvas();
    let prevProgress = 0;
    host.setStatus?.('Gravando Turntable 360° (WebM)...');
    try {
      const blob = await recordCanvasTurntableWebm(targetCanvas, {
        durationMs: 3600,
        fps: 30,
        onFrameStep: p => {
          const delta = (p - prevProgress) * Math.PI * 2 * direction;
          prevProgress = p;
          if (preview25d) {
            previewYaw += delta;
            drawPreview25d();
          } else {
            host.rotateCameraByDeltaRad(delta);
          }
        },
      });
      if (blob) {
        const slug = host.getAssetName().replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
        downloadBlob(`${slug}-turntable-360.webm`, blob);
        host.setStatus?.('Vídeo Turntable 360° (.webm) salvo com sucesso.');
      } else {
        // Fallback: export ZIP sheet if MediaRecorder isn't available
        const captured = ensureCaptured();
        if (captured) {
          const bytes = await buildTurntableZipBundle(captured);
          const slug = host.getAssetName().replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();
          downloadBlob(`${slug}-turntable-360.zip`, new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' }));
          host.setStatus?.('WebM indisponível neste navegador — Turntable 360° exportado em .zip.');
        }
      }
    } finally {
      recording = false;
      spinning = prevSpin;
      syncPlayUi();
      if (spinning && open) ensureLoop();
    }
  });

  // Drag & wheel interaction on the interactive 2.5D viewport canvas
  previewCanvas.addEventListener('pointerdown', e => {
    dragging = true;
    dragLastX = e.clientX;
    previewCanvas.setPointerCapture(e.pointerId);
  });
  previewCanvas.addEventListener('pointermove', e => {
    if (!dragging) return;
    previewYaw += (e.clientX - dragLastX) * 0.012;
    dragLastX = e.clientX;
    drawPreview25d();
  });
  const endDrag = () => {
    dragging = false;
  };
  previewCanvas.addEventListener('pointerup', endDrag);
  previewCanvas.addEventListener('pointercancel', endDrag);
  previewCanvas.addEventListener(
    'wheel',
    e => {
      if (!preview25d) return;
      e.preventDefault();
      previewZoom = Math.max(0.55, Math.min(2.2, previewZoom * (e.deltaY > 0 ? 0.92 : 1.08)));
      drawPreview25d();
    },
    { passive: false },
  );

  const onResize = () => {
    if (preview25d) drawPreview25d();
  };
  window.addEventListener('resize', onResize);

  return {
    isOpen: () => open,
    isPreview25dActive: () => preview25d,
    invalidatePreviewCache() {
      capturedCache = null;
      if (preview25d) drawPreview25d();
    },
    toggle: () => setOpen(!open),
    dispose() {
      open = false;
      spinning = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      previewCanvas.remove();
      bar.remove();
      stageToggleBtn.remove();
    },
  };
}
