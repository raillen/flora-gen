import * as Three from 'three';
import { createEnvironmentTexture } from '../../rendering/environment';
import { createStudioLighting } from '../../rendering/lighting';
import { createStageGrid } from '../../rendering/stage';

const CACHE_PREFIX = 'flora-gen:preset-thumbnail:v10:';
const THUMBNAIL_WIDTH = 320;
const THUMBNAIL_HEIGHT = 180;
const memoryCache = new Map<string, string>();

export interface PresetThumbnailAsset {
  group: Three.Group;
  dispose(): void;
}

export interface PresetThumbnailTask {
  key: string;
  button: HTMLButtonElement;
  generate: () => PresetThumbnailAsset;
}

export function bindPresetThumbnails(tasks: readonly PresetThumbnailTask[]): () => void {
  const queue: PresetThumbnailTask[] = [];
  const queued = new Set<string>();
  let processing = false;
  let renderer: PresetThumbnailRenderer | undefined;

  let disposed = false;

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (disposed || !entry.isIntersecting) continue;
      const task = tasks.find(candidate => candidate.button === entry.target);
      if (!task || queued.has(task.key)) continue;
      queued.add(task.key);
      queue.push(task);
      window.setTimeout(() => void processQueue(), 90);
    }
  }, { rootMargin: '120px' });

  for (const task of tasks) {
    const preview = createPreviewElement(task.button);
    const cached = readCachedThumbnail(task.key);
    if (cached) {
      queued.add(task.key);
      showThumbnail(preview, cached);
    }
    observer.observe(task.button);
  }

  async function processQueue(): Promise<void> {
    if (processing || disposed) return;
    processing = true;
    try {
      while (queue.length > 0 && !disposed) {
        const task = queue.shift();
        if (!task) continue;
        try {
          renderer ??= new PresetThumbnailRenderer();
          const asset = task.generate();
          try {
            const thumbnail = renderer.render(asset.group);
            writeCachedThumbnail(task.key, thumbnail);
            showThumbnail(task.button.querySelector<HTMLElement>('.nature-preset-preview')!, thumbnail);
          } finally {
            asset.dispose();
          }
        } catch (error) {
          console.warn(`Falha ao gerar prévia de ${task.key}.`, error);
          const placeholder = task.button.querySelector<HTMLElement>('.nature-preset-placeholder');
          if (placeholder && !task.button.querySelector('.nature-preset-art')) placeholder.textContent = 'Prévia indisponível';
        }
        await new Promise<void>(resolve => window.setTimeout(resolve, 24));
      }
    } finally {
      renderer?.dispose();
      renderer = undefined;
      processing = false;
    }
  }

  return () => {
    disposed = true;
    queue.length = 0;
    observer.disconnect();
  };
}

function createPreviewElement(button: HTMLButtonElement): HTMLElement {
  const preview = document.createElement('span');
  preview.className = 'nature-preset-preview';
  const placeholder = document.createElement('span');
  placeholder.className = 'nature-preset-placeholder';
  placeholder.textContent = 'Gerando prévia…';
  const existingArt = button.querySelector('.nature-preset-art');
  if (existingArt) placeholder.hidden = true;
  const image = document.createElement('img');
  image.alt = '';
  image.decoding = 'async';
  image.addEventListener('load', () => revealThumbnail(preview, image), { once: true });
  if (existingArt) preview.append(existingArt, placeholder, image);
  else preview.append(placeholder, image);
  if (!button.querySelector('.nature-preset-preview')) button.prepend(preview);
  return preview;
}

function revealThumbnail(preview: HTMLElement, image: HTMLImageElement): void {
  image.setAttribute('data-ready', 'true');
  const placeholder = preview.querySelector<HTMLElement>('.nature-preset-placeholder');
  if (placeholder) placeholder.hidden = true;
  const existingArt = preview.querySelector<HTMLElement>('.nature-preset-art');
  if (existingArt) existingArt.hidden = true;
}

function showThumbnail(preview: HTMLElement, thumbnail: string): void {
  const image = preview.querySelector<HTMLImageElement>('img');
  if (!image) return;
  image.src = thumbnail;
  if (image.complete && image.naturalWidth > 0) revealThumbnail(preview, image);
}

function readCachedThumbnail(key: string): string | undefined {
  const cached = memoryCache.get(key);
  if (cached) return cached;
  try {
    const stored = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (stored) memoryCache.set(key, stored);
    return stored ?? undefined;
  } catch {
    return undefined;
  }
}

function writeCachedThumbnail(key: string, thumbnail: string): void {
  memoryCache.set(key, thumbnail);
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, thumbnail);
  } catch {
    // The in-memory cache remains available when storage is blocked or full.
  }
}

class PresetThumbnailRenderer {
  private readonly renderer: Three.WebGLRenderer;
  private readonly scene = new Three.Scene();
  private readonly camera = new Three.PerspectiveCamera(40, THUMBNAIL_WIDTH / THUMBNAIL_HEIGHT, 0.05, 220);
  private readonly environment: Three.CubeTexture;
  private readonly lighting: ReturnType<typeof createStudioLighting>;
  private readonly grid: Three.GridHelper;

  constructor() {
    const canvas = document.createElement('canvas');
    this.renderer = new Three.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(THUMBNAIL_WIDTH, THUMBNAIL_HEIGHT, false);
    this.renderer.outputEncoding = Three.sRGBEncoding;
    this.renderer.toneMapping = Three.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = Three.PCFSoftShadowMap;
    this.scene.background = new Three.Color('#edf2f8');
    this.environment = createEnvironmentTexture(false);
    this.scene.environment = this.environment;
    this.lighting = createStudioLighting(this.scene, -0.015);
    this.lighting.update(45, false);
    this.grid = createStageGrid(-0.01);
    this.scene.add(this.grid);
  }

  render(group: Three.Group): string {
    this.scene.add(group);
    try {
      const sphere = new Three.Box3().setFromObject(group).getBoundingSphere(new Three.Sphere());
      const radius = Math.max(0.5, sphere.radius);
      const fov = Three.MathUtils.degToRad(this.camera.fov);
      const distance = (radius / Math.sin(fov / 2)) * 1.12;
      this.camera.position.copy(sphere.center).addScaledVector(new Three.Vector3(1, 0.62, 1).normalize(), distance);
      this.camera.lookAt(sphere.center);
      this.lighting.frame(sphere.center, Math.max(1.2, radius * 1.6));
      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL('image/webp', 0.82);
    } finally {
      this.scene.remove(group);
    }
  }

  dispose(): void {
    this.scene.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      object.geometry.dispose();
      for (const material of [object.material].flat()) material.dispose();
    });
    this.scene.clear();
    this.environment.dispose();
    this.renderer.dispose();
  }
}
