import * as Three from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { clampMapCoordinate } from '../../model/assets/biome-composer';
import type { MapCompositionRecipe } from '../../model/assets/biome-composer';
import { createStudioPmremEnvironment } from '../environment';
import { createSkyDome } from '../sky';
import { getStudioBackdropPreset } from '../studio-presets';
import type { StudioBackdropId } from '../studio-presets';
import { createColliderDebugGroup, disposeDebugGroup } from './debug-overlays';
import { createMapScene } from './map-scene';
import type { MapSceneStats } from './map-scene';
import { buildGroupBvh, disposeGroupBvh, installBvhAcceleration } from '../bvh-raycast';

export type MapToolMode = 'orbit' | 'move' | 'plant';

export interface MapInteractionCallbacks {
  getPosition(id: number): { x: number; z: number } | undefined;
  onSelect(id: number): void;
  onPreviewMove(id: number, x: number, z: number): void;
  onCommitMove(id: number, x: number, z: number): void;
  onPlantAt(x: number, z: number): void;
}

function detectSoftwareWebGL(renderer: Three.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    return /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

export function createMapViewport(
  canvas: HTMLCanvasElement,
  onStats: (stats: MapSceneStats, drawCalls: number) => void,
) {
  const renderer = new Three.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const isSoftwareGl = detectSoftwareWebGL(renderer);

  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = Three.SRGBColorSpace;
  renderer.toneMapping = Three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = Three.PCFShadowMap;

  const scene = new Three.Scene();
  const sky = createSkyDome();
  const studioEnv = createStudioPmremEnvironment(renderer);
  scene.environment = studioEnv.texture;
  scene.add(sky.mesh);

  const camera = new Three.PerspectiveCamera(40, 1, 0.1, 240);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.maxPolarAngle = Math.PI * 0.482;
  controls.minDistance = 2.5;
  controls.maxDistance = 60;

  const hemiLight = new Three.HemisphereLight(0xd9ecff, 0x8d9b8e, 1.05);
  const keyLight = new Three.DirectionalLight(0xfff5e4, 2.15);
  keyLight.position.set(18, 26, 16);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 70;
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.028;
  }
  const rimLight = new Three.DirectionalLight(0xc4e0ff, 0.58);
  rimLight.position.set(-16, 12, -16);
  const ambientLight = new Three.AmbientLight(0xffffff, 0.24);
  scene.add(hemiLight, keyLight, keyLight.target, rimLight, ambientLight);

  let grid = new Three.GridHelper(36, 36, 0xc2cfde, 0xdde6f0);
  grid.position.y = -0.255;
  scene.add(grid);

  const mapScene = createMapScene();
  scene.add(mapScene.root, mapScene.selectionRing, mapScene.hoverRing);

  installBvhAcceleration();
  const raycaster = new Three.Raycaster();
  const pointerNdc = new Three.Vector2();
  const groundPlane = new Three.Plane(new Three.Vector3(0, 1, 0), 0);
  const hitPoint = new Three.Vector3();

  let toolMode: MapToolMode = 'orbit';
  let callbacks: MapInteractionCallbacks | undefined;
  let drag:
    | {
        pointerId: number;
        id: number;
        original: { x: number; z: number };
        offset: { x: number; z: number };
        last: { x: number; z: number };
      }
    | undefined;

  let plotRadius = 7;
  let gridVisible = true;
  let autoRotate = false;
  let collidersVisible = false;
  let colliderOverlay: Three.Group | undefined;
  let windStrength = 0;
  let windSpeed = 1;
  let windDirection = 0.5;
  let elapsed = 0;
  let previousTimestamp = 0;
  let frameHandle = 0;
  let pendingRenderHandle = 0;
  let softwareTimer = 0;
  let updatingControls = false;
  let disposed = false;

  let gridY = -0.255;

  function refreshColliderOverlay(): void {
    if (colliderOverlay) {
      scene.remove(colliderOverlay);
      disposeDebugGroup(colliderOverlay);
      colliderOverlay = undefined;
    }
    if (!collidersVisible) return;
    const capsules = mapScene.getSceneColliders();
    if (capsules.length === 0) return;
    colliderOverlay = createColliderDebugGroup(capsules);
    scene.add(colliderOverlay);
  }

  function rebuildGrid(majorHex: string, minorHex: string): void {
    scene.remove(grid);
    grid.geometry.dispose();
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const m of mats) m.dispose();
    grid = new Three.GridHelper(36, 36, new Three.Color(majorHex).getHex(), new Three.Color(minorHex).getHex());
    grid.position.y = gridY;
    grid.visible = gridVisible;
    scene.add(grid);
  }

  function applyStudioPreset(presetId: StudioBackdropId): void {
    const preset = getStudioBackdropPreset(presetId);
    sky.uniforms.skyTopColor.value.set(preset.skyTop);
    sky.uniforms.skyHorizonColor.value.set(preset.skyHorizon);
    sky.uniforms.skyBottomColor.value.set(preset.skyGround);
    scene.background = new Three.Color(preset.skyHorizon);
    scene.fog = new Three.FogExp2(preset.fogColor, preset.fogDensity * 0.65);

    keyLight.color.set(preset.keyColor);
    keyLight.intensity = preset.keyIntensity;
    hemiLight.color.set(preset.hemiSkyColor);
    hemiLight.groundColor.set(preset.hemiGroundColor);
    hemiLight.intensity = preset.hemiIntensity;
    rimLight.color.set(preset.rimColor);
    rimLight.intensity = preset.rimIntensity;
    ambientLight.color.set(preset.ambientColor);
    ambientLight.intensity = preset.ambientIntensity;
    renderer.toneMappingExposure = preset.exposure;

    rebuildGrid(preset.gridMajor, preset.gridMinor);
    requestRender();
  }

  function drawFrame(): void {
    if (disposed) return;
    if (windStrength > 0.001) {
      mapScene.setWind(elapsed, windStrength, windDirection);
    }
    renderer.render(scene, camera);
    onStats(mapScene.getStats(), renderer.info.render.calls);
  }

  function isAnimating(): boolean {
    return autoRotate || windStrength > 0.001;
  }

  function scheduleLoop(): void {
    if (disposed || frameHandle || softwareTimer || !isAnimating()) return;
    previousTimestamp = performance.now();
    const tick = (now: number) => {
      frameHandle = 0;
      if (disposed) return;
      const dt = Math.min(0.1, Math.max(0, (now - previousTimestamp) / 1000));
      previousTimestamp = now;
      elapsed += dt * windSpeed;
      if (autoRotate) {
        updatingControls = true;
        controls.autoRotate = true;
        controls.autoRotateSpeed = 0.85;
        controls.update();
        updatingControls = false;
      }
      drawFrame();
      if (!isAnimating()) return;
      if (isSoftwareGl) {
        softwareTimer = window.setTimeout(() => {
          softwareTimer = 0;
          frameHandle = requestAnimationFrame(tick);
        }, 90);
      } else {
        frameHandle = requestAnimationFrame(tick);
      }
    };
    frameHandle = requestAnimationFrame(tick);
  }

  function requestRender(): void {
    if (disposed || pendingRenderHandle || frameHandle) return;
    pendingRenderHandle = requestAnimationFrame(() => {
      pendingRenderHandle = 0;
      drawFrame();
    });
  }

  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestRender();
  }

  function frameMap(topView = false): void {
    const box = new Three.Box3().setFromObject(mapScene.root);
    const center = box.isEmpty() ? new Three.Vector3(0, 0.8, 0) : box.getCenter(new Three.Vector3());
    const size = box.isEmpty() ? new Three.Vector3(plotRadius * 2, 3, plotRadius * 2) : box.getSize(new Three.Vector3());
    const span = Math.max(plotRadius * 1.85, Math.hypot(size.x, size.z) * 0.94, size.y * 1.32);
    const distance = (span / (2 * Math.tan(Three.MathUtils.degToRad(camera.fov * 0.5)))) * 0.84;

    const targetY = Math.max(0.35, size.y * 0.22);
    controls.target.set(center.x, targetY, center.z);
    const dir = topView ? new Three.Vector3(0.02, 1, 0.14).normalize() : new Three.Vector3(0.76, 0.50, 0.92).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, Math.max(5.2, distance));
    updatingControls = true;
    controls.update();
    updatingControls = false;
    requestRender();
  }

  function zoom(factor: number): void {
    const offset = camera.position.clone().sub(controls.target);
    const nextLength = Three.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    offset.setLength(nextLength);
    camera.position.copy(controls.target).add(offset);
    updatingControls = true;
    controls.update();
    updatingControls = false;
    requestRender();
  }

  function setRayFromPointer(event: PointerEvent): void {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.set(
      ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1,
    );
    camera.updateMatrixWorld(true);
    raycaster.setFromCamera(pointerNdc, camera);
  }

  function pickPlantId(): number | undefined {
    mapScene.plantsRoot.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(mapScene.plantsRoot.children, true);
    for (const hit of hits) {
      let obj: Three.Object3D | null = hit.object;
      while (obj && obj !== mapScene.plantsRoot) {
        const id = obj.userData.mapPlantId as unknown;
        if (typeof id === 'number') return id;
        obj = obj.parent;
      }
    }
    return undefined;
  }

  function intersectGround(): { x: number; z: number } | undefined {
    if (Math.abs(raycaster.ray.direction.y) < 0.05) return undefined;
    const result = raycaster.ray.intersectPlane(groundPlane, hitPoint);
    if (!result) return undefined;
    return {
      x: clampMapCoordinate(result.x),
      z: clampMapCoordinate(result.z),
    };
  }

  function finishDrag(cancel: boolean): void {
    if (!drag) return;
    const active = drag;
    drag = undefined;
    if (canvas.hasPointerCapture(active.pointerId)) {
      canvas.releasePointerCapture(active.pointerId);
    }
    controls.enabled = toolMode === 'orbit';
    canvas.style.cursor = toolMode === 'move' ? 'grab' : toolMode === 'plant' ? 'crosshair' : '';
    if (cancel) {
      callbacks?.onPreviewMove(active.id, active.original.x, active.original.z);
    } else {
      callbacks?.onCommitMove(active.id, active.last.x, active.last.z);
    }
  }

  function onPointerDown(event: PointerEvent): void {
    if (!callbacks || !event.isPrimary || event.button !== 0) return;

    if (toolMode === 'plant') {
      event.preventDefault();
      setRayFromPointer(event);
      const hit = intersectGround();
      if (hit) callbacks.onPlantAt(hit.x, hit.z);
      return;
    }

    if (toolMode === 'move') {
      event.preventDefault();
      setRayFromPointer(event);
      const id = pickPlantId();
      if (id === undefined) return;
      callbacks.onSelect(id);
      const original = callbacks.getPosition(id);
      const hit = intersectGround();
      if (!original || !hit) return;
      drag = {
        pointerId: event.pointerId,
        id,
        original: { ...original },
        offset: { x: original.x - hit.x, z: original.z - hit.z },
        last: { ...original },
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
      return;
    }

    // In orbit mode, quick click without drag selects a plant
    setRayFromPointer(event);
    const id = pickPlantId();
    if (id !== undefined) {
      callbacks.onSelect(id);
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (drag && event.pointerId === drag.pointerId) {
      event.preventDefault();
      setRayFromPointer(event);
      const hit = intersectGround();
      if (!hit) return;
      const nextX = clampMapCoordinate(hit.x + drag.offset.x);
      const nextZ = clampMapCoordinate(hit.z + drag.offset.z);
      drag.last = { x: nextX, z: nextZ };
      callbacks?.onPreviewMove(drag.id, nextX, nextZ);
      return;
    }

    if (toolMode === 'plant') {
      setRayFromPointer(event);
      const hit = intersectGround();
      mapScene.setHoverMarker(hit?.x ?? 0, hit?.z ?? 0, Boolean(hit));
      requestRender();
    }
  }

  function onPointerUp(event: PointerEvent): void {
    if (drag?.pointerId === event.pointerId) finishDrag(false);
  }

  function onPointerCancel(event: PointerEvent): void {
    if (drag?.pointerId === event.pointerId) finishDrag(true);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') finishDrag(true);
  }

  controls.addEventListener('change', () => {
    if (!updatingControls) requestRender();
  });

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('lostpointercapture', onPointerCancel);
  window.addEventListener('keydown', onKeyDown);

  applyStudioPreset('studio-light');
  resize();

  return {
    sync(recipe: MapCompositionRecipe, preserveCamera = false): MapSceneStats {
      plotRadius = recipe.plotRadius;
      gridY = recipe.showGround ? (recipe.groundTheme === 'cultivated-beds' ? -0.295 : -0.255) : -0.004;
      grid.position.y = gridY;
      const stats = mapScene.sync(recipe);
      buildGroupBvh(mapScene.root, 2_000);
      refreshColliderOverlay();
      if (!preserveCamera) {
        frameMap(false);
      } else {
        requestRender();
      }
      return stats;
    },
    configureInteraction(next: MapInteractionCallbacks): void {
      callbacks = next;
    },
    setToolMode(mode: MapToolMode): void {
      finishDrag(true);
      toolMode = mode;
      controls.enabled = mode === 'orbit';
      canvas.style.cursor = mode === 'move' ? 'grab' : mode === 'plant' ? 'crosshair' : '';
      if (mode !== 'plant') {
        mapScene.setHoverMarker(0, 0, false);
        requestRender();
      }
    },
    select(id: number): void {
      mapScene.select(id);
      requestRender();
    },
    movePreview(id: number, x: number, z: number): void {
      mapScene.move(id, x, z);
      refreshColliderOverlay();
      requestRender();
    },
    setStudioPreset(presetId: StudioBackdropId): void {
      applyStudioPreset(presetId);
    },
    setGrid(visible: boolean): void {
      gridVisible = visible;
      grid.visible = visible;
      requestRender();
    },
    setWireframe(enabled: boolean): void {
      mapScene.setWireframe(enabled);
      requestRender();
    },
    setCollidersVisible(enabled: boolean): void {
      collidersVisible = enabled;
      refreshColliderOverlay();
      requestRender();
    },
    setAutoRotate(enabled: boolean): void {
      autoRotate = enabled;
      controls.autoRotate = enabled;
      if (enabled) scheduleLoop();
      else requestRender();
    },
    setWind(strength: number, speed: number, directionDegrees: number): void {
      windStrength = Math.max(0, Math.min(1, strength));
      windSpeed = Math.max(0.2, Math.min(2.5, speed));
      windDirection = Three.MathUtils.degToRad(directionDegrees);
      if (windStrength <= 0.001) {
        mapScene.setWind(0, 0, 0);
        requestRender();
      } else {
        scheduleLoop();
      }
    },
    frameMap,
    resetView: () => frameMap(false),
    viewTop: () => frameMap(true),
    zoom,
    getExportGroup(): Three.Group {
      mapScene.setWind(0, 0, 0);
      return mapScene.root;
    },
    getSceneColliders: () => mapScene.getSceneColliders(),
    getStats: () => mapScene.getStats(),
    dispose(): void {
      disposed = true;
      finishDrag(true);
      if (frameHandle) cancelAnimationFrame(frameHandle);
      if (pendingRenderHandle) cancelAnimationFrame(pendingRenderHandle);
      if (softwareTimer) window.clearTimeout(softwareTimer);
      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('lostpointercapture', onPointerCancel);
      window.removeEventListener('keydown', onKeyDown);
      if (colliderOverlay) {
        scene.remove(colliderOverlay);
        disposeDebugGroup(colliderOverlay);
        colliderOverlay = undefined;
      }
      controls.dispose();
      disposeGroupBvh(mapScene.root);
      mapScene.dispose();
      sky.mesh.geometry.dispose();
      (sky.mesh.material as Three.Material).dispose();
      studioEnv.dispose();
      grid.geometry.dispose();
      const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
      for (const m of mats) m.dispose();
      renderer.dispose();
    },
  };
}
