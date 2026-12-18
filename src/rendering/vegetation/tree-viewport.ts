import * as Three from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CapsuleCollider } from '../../core/botany/colliders';
import type { NaturePropAsset } from '../../generators/props/nature-prop-mesh';
import type { generateAquaticAsset } from '../../generators/vegetation/aquatic-asset';
import type { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
import type { TreeRigPreviewData } from '../../generators/vegetation/tree-rig';
import { pondEffectsDefaults } from '../../model/assets/pond-settings';
import type { PondEffects } from '../../model/assets/pond-settings';
import type { ShaderMode } from '../../model/settings';
import { createStudioPmremEnvironment } from '../environment';
import { createSkyDome } from '../sky';
import { getStudioBackdropPreset } from '../studio-presets';
import type { StudioBackdropId } from '../studio-presets';
import { createAquaticComposition } from './aquatic-composition';
import { createAquaticScene } from './aquatic-scene';
import type { PondPlant } from './aquatic-scene';
import { createAquaticWater } from './aquatic-water';
import type { PondSettings } from './aquatic-water';
import { createColliderDebugGroup, createRigDebugGroup, disposeDebugGroup } from './debug-overlays';
import { createPondBed, createPondUniforms, updatePondUniforms } from './pond-effects';
import { createPondInteraction } from './pond-interaction';
import type { PondInteractionCallbacks } from './pond-interaction';
import { createPondReflection } from './pond-reflection';
import { setCanopyOpacityOnGroup, updateTranslucentCanopySort } from './leaf-opacity';
import { attachGpuWindToGroup } from './wind-shader';
import type { GpuWindHandle } from './wind-shader';

export interface LodComparisonEntry {
  readonly group: Three.Group;
  readonly offsetX: number;
  dispose(): void;
}

export interface MorphologyViewportAsset {
  readonly group: Three.Group;
  readonly recipe: { readonly generatorId: 'morphology' };
  readonly metadata: { readonly dimensions: readonly [number, number, number] };
  setWind(time: number, strength: number, direction: number): void;
  dispose(): void;
}

type VegetationAsset =
  | ReturnType<typeof generateAquaticAsset>
  | ReturnType<typeof generateDeciduousTree>
  | ReturnType<typeof generateShrubAsset>
  | NaturePropAsset
  | MorphologyViewportAsset;
export type TreeView = 'front' | 'side' | 'back' | 'top' | 'quarter' | 'under';

const isWindSupported = (asset: VegetationAsset): boolean =>
  asset.recipe.generatorId === 'shrub'
  || asset.recipe.generatorId === 'nature-prop'
  || (asset.recipe.generatorId === 'deciduous-tree' && asset.recipe.generatorVersion >= 3);

const VIEW_DIRECTION_VECTORS: Record<TreeView, Three.Vector3> = {
  front: new Three.Vector3(0, 0.14, 1),
  side: new Three.Vector3(1, 0.14, 0),
  back: new Three.Vector3(0, 0.14, -1),
  top: new Three.Vector3(0, 1, 0.001),
  quarter: new Three.Vector3(1, 0.56, 1),
  under: new Three.Vector3(1, -0.85, 1),
};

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

function createContactShadowMesh(): { mesh: Three.Mesh; material: Three.MeshBasicMaterial; texture: Three.CanvasTexture } {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, size * 0.04, size / 2, size / 2, size * 0.48);
    gradient.addColorStop(0, 'rgba(15, 23, 36, 0.68)');
    gradient.addColorStop(0.45, 'rgba(15, 23, 36, 0.30)');
    gradient.addColorStop(1, 'rgba(15, 23, 36, 0.0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new Three.CanvasTexture(canvas);
  texture.colorSpace = Three.SRGBColorSpace;
  const material = new Three.MeshBasicMaterial({
    map: texture,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const mesh = new Three.Mesh(new Three.PlaneGeometry(1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.002;
  mesh.renderOrder = -1;
  return { mesh, material, texture };
}

export function createTreeViewport(canvas: HTMLCanvasElement, onDraw: (calls: number) => void) {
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

  const camera = new Three.PerspectiveCamera(40, 1, 0.05, 180);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.maxPolarAngle = Math.PI * 0.485;

  // 3-point PropCraft-calibrated studio rig + ground shadow plane + contact shadow disc
  const hemiLight = new Three.HemisphereLight(0xd9ecff, 0x8d9b8e, 1.05);
  const keyLight = new Three.DirectionalLight(0xfff5e4, 2.15);
  keyLight.position.set(16, 22, 14);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.bias = -0.0004;
    keyLight.shadow.normalBias = 0.025;
  }
  const rimLight = new Three.DirectionalLight(0xc4e0ff, 0.62);
  rimLight.position.set(-14, 10, -14);
  const ambientLight = new Three.AmbientLight(0xffffff, 0.24);

  const shadowPlaneMaterial = new Three.ShadowMaterial({ opacity: 0.16 });
  const shadowPlane = new Three.Mesh(new Three.PlaneGeometry(70, 70), shadowPlaneMaterial);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.012;
  shadowPlane.receiveShadow = true;

  const contactShadow = createContactShadowMesh();
  scene.add(hemiLight, keyLight, keyLight.target, rimLight, ambientLight, shadowPlane, contactShadow.mesh);

  let grid: Three.GridHelper = new Three.GridHelper(32, 32, 0xc2cfde, 0xdde6f0);
  grid.position.y = -0.008;
  scene.add(grid);

  const water = createAquaticWater();
  scene.add(water.mesh);
  const pondUniforms = createPondUniforms();
  const reflection = createPondReflection();
  const bed = createPondBed(pondUniforms);
  scene.add(bed.mesh);
  let pondEffects: PondEffects = { ...pondEffectsDefaults };
  let pondDepth = 0.5;
  const composition = createAquaticComposition(pondUniforms);
  const aquaticScene = createAquaticScene();
  scene.add(aquaticScene.root, aquaticScene.marker);
  const pondInteraction = createPondInteraction(canvas, camera, aquaticScene.root);
  let compositionMode: ShaderMode = 'standard';

  let asset: VegetationAsset | undefined;
  let gpuWind: GpuWindHandle | undefined;
  let colliderOverlay: Three.Group | undefined;
  let rigOverlay: Three.Group | undefined;
  let lodCompareGroup: Three.Group | undefined;
  let lodCompareDisposers: (() => void)[] = [];
  let radius = 5;
  let frameHandle = 0;
  let pendingRenderHandle = 0;
  let softwareTimer = 0;
  let strength = 0;
  let speed = 1;
  let direction = 0.5;
  let elapsed = 0;
  let previousTimestamp = 0;
  let autoRotate = false;
  let wireframe = false;
  let gridVisible = true;
  let canopyOpacity = 1;
  let studioPresetId: StudioBackdropId = 'studio-light';
  let updatingControls = false;

  function clearColliderOverlay(): void {
    if (!colliderOverlay) return;
    scene.remove(colliderOverlay);
    disposeDebugGroup(colliderOverlay);
    colliderOverlay = undefined;
  }

  function clearRigOverlay(): void {
    if (!rigOverlay) return;
    scene.remove(rigOverlay);
    disposeDebugGroup(rigOverlay);
    rigOverlay = undefined;
  }

  function clearLodComparisonGroups(): void {
    if (lodCompareGroup) {
      scene.remove(lodCompareGroup);
      lodCompareGroup = undefined;
    }
    for (const dispose of lodCompareDisposers) dispose();
    lodCompareDisposers = [];
  }

  function rebuildGrid(majorHex: string, minorHex: string): void {
    scene.remove(grid);
    grid.geometry.dispose();
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const m of mats) m.dispose();
    grid = new Three.GridHelper(32, 32, new Three.Color(majorHex).getHex(), new Three.Color(minorHex).getHex());
    grid.position.y = -0.008;
    grid.visible = gridVisible;
    scene.add(grid);
  }

  function applyStudioPreset(presetId: StudioBackdropId): StudioBackdropId {
    studioPresetId = presetId;
    const preset = getStudioBackdropPreset(presetId);

    sky.uniforms.skyTopColor.value.set(preset.skyTop);
    sky.uniforms.skyHorizonColor.value.set(preset.skyHorizon);
    sky.uniforms.skyBottomColor.value.set(preset.skyGround);
    scene.background = new Three.Color(preset.skyHorizon);
    scene.fog = new Three.FogExp2(preset.fogColor, preset.fogDensity);

    const aquaticLightScale = aquaticScene.size > 0 || asset?.recipe.generatorId === 'aquatic' ? 0.94 : 1;
    keyLight.color.set(preset.keyColor);
    keyLight.intensity = preset.keyIntensity * aquaticLightScale;
    hemiLight.color.set(preset.hemiSkyColor);
    hemiLight.groundColor.set(preset.hemiGroundColor);
    hemiLight.intensity = preset.hemiIntensity * aquaticLightScale;
    rimLight.color.set(preset.rimColor);
    rimLight.intensity = preset.rimIntensity * aquaticLightScale;
    ambientLight.color.set(preset.ambientColor);
    ambientLight.intensity = preset.ambientIntensity * aquaticLightScale;

    shadowPlaneMaterial.opacity = preset.shadowOpacity;
    contactShadow.material.opacity = preset.contactShadowOpacity;
    renderer.toneMappingExposure = preset.exposure;

    rebuildGrid(preset.gridMajor, preset.gridMinor);
    const isDark = presetId === 'studio-dark';
    water.setNight(isDark);
    composition.setNight(isDark);
    requestRender();
    return studioPresetId;
  }

  function renderFrame(forceReflection: boolean): void {
    const isDark = studioPresetId === 'studio-dark';
    const frame = water.frame();
    updatePondUniforms(pondUniforms, frame, pondEffects, isDark, compositionMode);
    bed.mesh.visible = frame.visible && aquaticScene.size > 0;
    bed.frame(frame.radius, pondDepth);
    aquaticScene.animate(water.sampleHeight, pondEffects.motion);
    composition.draw(() => {
      const reflected =
        frame.visible
        && pondEffects.reflection > 0
        && reflection.render(
          renderer,
          scene,
          camera,
          [water.mesh, bed.mesh, aquaticScene.marker, grid, shadowPlane, contactShadow.mesh],
          pondEffects.quality,
          forceReflection,
        );
      water.setReflection(reflection.texture, reflection.matrix, reflected ? pondEffects.reflection : 0);
      if (asset && canopyOpacity < 0.99) {
        updateTranslucentCanopySort(asset.group, camera);
      }
      renderer.render(scene, camera);
    });
    onDraw(renderer.info.render.calls);
  }

  function drawImmediate(): void {
    pendingRenderHandle = 0;
    if (updatingControls) return;
    renderFrame(true);
  }

  function requestRender(): void {
    if (updatingControls || frameHandle || pendingRenderHandle || softwareTimer) return;
    pendingRenderHandle = requestAnimationFrame(drawImmediate);
  }

  function afterDraw(next: () => void): void {
    if (isSoftwareGl) {
      const gl = renderer.getContext();
      if (gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            softwareTimer = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            softwareTimer = window.setTimeout(() => {
              softwareTimer = 0;
              next();
            }, 80);
          }
        };
        softwareTimer = window.setTimeout(poll, 5);
      } else {
        softwareTimer = window.setTimeout(() => {
          softwareTimer = 0;
          next();
        }, 80);
      }
    } else {
      frameHandle = requestAnimationFrame(next);
    }
  }

  function effectsAnimated(): boolean {
    const frame = water.frame();
    return frame.visible && frame.speed > 0 && pondEffects.quality !== 'off' && pondEffects.caustics > 0;
  }

  function hasActiveAnimation(): boolean {
    return (
      autoRotate
      || water.isAnimated()
      || effectsAnimated()
      || composition.isAnimated()
      || Boolean(strength && speed && asset && isWindSupported(asset))
    );
  }

  function startAnimation(): void {
    if (frameHandle || softwareTimer || !hasActiveAnimation()) return;
    previousTimestamp = performance.now();
    frameHandle = requestAnimationFrame(animate);
  }

  function animate(now: number): void {
    frameHandle = 0;
    const windActive = Boolean(strength && speed && asset && isWindSupported(asset));
    if (!windActive && !autoRotate && !water.isAnimated() && !effectsAnimated() && !composition.isAnimated()) {
      return;
    }
    const delta = Math.min(0.05, Math.max(0.001, (now - previousTimestamp) / 1000));
    elapsed += delta * speed;
    water.update(delta);
    composition.update(delta);
    previousTimestamp = now;
    if (windActive) {
      if (gpuWind) gpuWind.setWind(elapsed, strength, direction);
      else asset!.setWind(elapsed, strength, direction);
    }
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.0;
    updatingControls = true;
    try {
      controls.update();
    } finally {
      updatingControls = false;
    }
    renderFrame(false);
    afterDraw(() => {
      if (hasActiveAnimation()) animate(performance.now());
    });
  }

  function setWind(nextStrength: number, nextSpeed: number, nextDirection: number): void {
    strength = Math.max(0, Math.min(1, nextStrength));
    speed = Math.max(0, Math.min(3, nextSpeed));
    direction = nextDirection;
    if (hasActiveAnimation()) {
      startAnimation();
      return;
    }
    if (frameHandle) cancelAnimationFrame(frameHandle);
    if (softwareTimer) window.clearTimeout(softwareTimer);
    frameHandle = 0;
    softwareTimer = 0;
    controls.autoRotate = false;
    if (gpuWind) gpuWind.setWind(0, 0, direction);
    asset?.setWind(0, 0, direction);
    requestRender();
  }

  function setAutoRotate(enabled: boolean): void {
    autoRotate = enabled;
    controls.autoRotate = enabled;
    controls.autoRotateSpeed = 2.0;
    if (enabled) startAnimation();
    else setWind(strength, speed, direction);
  }

  function applyWireframeToObject(root: Three.Object3D | undefined): void {
    root?.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!('wireframe' in material)) continue;
        (material as Three.Material & { wireframe: boolean }).wireframe = wireframe;
        material.needsUpdate = true;
      }
    });
  }

  function applyWireframe(): void {
    applyWireframeToObject(aquaticScene.size ? aquaticScene.root : asset?.group);
    applyWireframeToObject(lodCompareGroup);
  }

  function setWireframe(enabled: boolean): boolean {
    wireframe = enabled;
    applyWireframe();
    requestRender();
    return wireframe;
  }

  function setGrid(enabled: boolean): boolean {
    gridVisible = enabled;
    grid.visible = enabled;
    requestRender();
    return enabled;
  }

  function setNight(enabled: boolean): boolean {
    applyStudioPreset(enabled ? 'studio-dark' : 'studio-light');
    return enabled;
  }

  function zoom(factor: number): void {
    const offset = camera.position.clone().sub(controls.target);
    const distance = Three.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
    requestRender();
  }

  function view(directionName: TreeView): void {
    let framingRadius = radius;
    if (asset) {
      const box = new Three.Box3().setFromObject(aquaticScene.size ? aquaticScene.root : asset.group);
      if (lodCompareGroup) {
        box.union(new Three.Box3().setFromObject(lodCompareGroup));
        const sphere = box.getBoundingSphere(new Three.Sphere());
        framingRadius = Math.max(radius, sphere.radius);
      }
      controls.target.copy(box.getCenter(new Three.Vector3()));
      controls.minDistance = framingRadius * (aquaticScene.size ? 0.12 : 0.35);
      controls.maxDistance = Math.max(radius * 12, framingRadius * 12);
    }
    const fov = Three.MathUtils.degToRad(camera.fov);
    const distance = (framingRadius / Math.sin(fov / 2)) * Math.max(1, 1 / camera.aspect) * 1.12;
    camera.position.copy(controls.target).addScaledVector(VIEW_DIRECTION_VECTORS[directionName].clone().normalize(), distance);
    controls.update();
    requestRender();
  }

  function focusFlowers(): boolean {
    if (!asset || !('flowerFocus' in asset) || !asset.flowerFocus) return false;
    const target = new Three.Vector3(...asset.flowerFocus).add(asset.group.position);
    controls.target.copy(target);
    const outward = new Three.Vector3(target.x, 0.25, target.z).normalize();
    const clusterSpread = 'parameters' in asset.recipe && 'clusterSpread' in asset.recipe.parameters
      ? asset.recipe.parameters.clusterSpread ?? 0.28
      : 0.28;
    camera.position.copy(target).addScaledVector(outward, Math.max(0.85, clusterSpread * 5));
    controls.minDistance = 0.15;
    controls.update();
    requestRender();
    return true;
  }

  function focusWood(): void {
    if (!asset) return;
    const height = asset.metadata.dimensions[1];
    const trunkRadius = 'parameters' in asset.recipe && 'trunkRadius' in asset.recipe.parameters
      ? asset.recipe.parameters.trunkRadius
      : Math.max(0.08, height * 0.12);
    const target = new Three.Vector3(0, Math.min(height * 0.19, trunkRadius * 2.7), 0);
    controls.target.copy(target);
    controls.minDistance = 0.12;
    camera.position.copy(target).add(new Three.Vector3(trunkRadius * 5.0, trunkRadius * 2.6, trunkRadius * 5.0));
    controls.update();
    requestRender();
  }

  function frameLights(center: Three.Vector3, shadowRadius: number, footprintWidth: number): void {
    keyLight.target.position.copy(center);
    keyLight.position.copy(center).add(new Three.Vector3(16, 22, 14));
    rimLight.position.copy(center).add(new Three.Vector3(-14, 10, -14));
    if (!isSoftwareGl) {
      Object.assign(keyLight.shadow.camera, {
        left: -shadowRadius,
        right: shadowRadius,
        top: shadowRadius,
        bottom: -shadowRadius,
        near: Math.max(0.5, 28 - shadowRadius * 2),
        far: Math.max(80, 28 + shadowRadius * 2.5),
      });
      keyLight.shadow.camera.updateProjectionMatrix();
    }
    const discSize = Math.max(0.7, footprintWidth * 1.15);
    contactShadow.mesh.scale.set(discSize, discSize, 1);
    contactShadow.mesh.position.set(center.x, 0.002, center.z);
  }

  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    requestRender();
  }

  function setAsset(next: VegetationAsset, preserveCamera = false): void {
    const previousRadius = radius;
    const previousCenter = asset ? new Three.Box3().setFromObject(asset.group).getCenter(new Three.Vector3()) : undefined;
    const oldTarget = controls.target.clone();
    const oldOffset = camera.position.clone().sub(oldTarget);

    composition.clear();
    clearColliderOverlay();
    clearRigOverlay();
    clearLodComparisonGroups();
    if (gpuWind) {
      gpuWind.dispose();
      gpuWind = undefined;
    }
    if (asset) {
      scene.remove(asset.group);
      asset.dispose();
    }
    asset = next;
    scene.add(next.group);
    if (isWindSupported(next)) {
      gpuWind = attachGpuWindToGroup(next.group, next.metadata.dimensions[1]);
    }
    if (canopyOpacity < 0.99) {
      setCanopyOpacityOnGroup(next.group, canopyOpacity, camera);
    }
    applyWireframe();

    const box = new Three.Box3().setFromObject(next.group);
    const sphere = box.getBoundingSphere(new Three.Sphere());
    const size = box.getSize(new Three.Vector3());
    const isAquatic = next.recipe.generatorId === 'aquatic';
    radius = Math.max(isAquatic ? 0.015 : 0.5, sphere.radius);
    camera.near = isAquatic ? Math.max(0.0005, radius * 0.005) : 0.05;
    camera.updateProjectionMatrix();
    controls.target.copy(sphere.center);
    controls.minDistance = radius * 0.35;
    controls.maxDistance = radius * 12;

    shadowPlane.visible = !isAquatic;
    contactShadow.mesh.visible = !isAquatic;
    frameLights(sphere.center, Math.max(1.2, radius * 1.65), Math.max(size.x, size.z));

    if (isAquatic) {
      controls.maxPolarAngle = Math.PI * 0.92;
      water.setRadius(
        Math.max(
          radius,
          Math.hypot(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)), Math.max(Math.abs(box.min.z), Math.abs(box.max.z))),
        ) * 1.35,
      );
      composition.configure(next.group, compositionMode);
    } else {
      controls.maxPolarAngle = Math.PI * 0.485;
      water.mesh.visible = false;
    }

    if (preserveCamera && previousCenter) {
      const ratio = radius / previousRadius;
      controls.target.copy(sphere.center).addScaledVector(oldTarget.sub(previousCenter), ratio);
      camera.position.copy(controls.target).addScaledVector(oldOffset, ratio);
      controls.update();
      requestRender();
    } else {
      view('quarter');
    }
    setWind(strength, speed, direction);
  }

  function setAquaticScene(plants: readonly PondPlant[], selectedId: number, reframe = false): void {
    composition.clear();
    aquaticScene.sync(plants, selectedId);
    asset = plants.find(plant => plant.id === selectedId)?.asset;
    if (!asset) return;
    const bounds = new Three.Box3().setFromObject(aquaticScene.root);
    pondDepth = Math.max(0.003, -bounds.min.y + Math.max(0.005, (bounds.max.y - bounds.min.y) * 0.06));
    shadowPlane.visible = false;
    contactShadow.mesh.visible = false;
    const sphere = bounds.getBoundingSphere(new Three.Sphere());
    const size = bounds.getSize(new Three.Vector3());
    radius = Math.max(0.015, sphere.radius);
    camera.near = Math.max(0.0005, radius * 0.005);
    camera.far = Math.max(180, radius * 20);
    camera.updateProjectionMatrix();
    controls.minDistance = radius * 0.12;
    controls.maxDistance = radius * 15;
    controls.maxPolarAngle = Math.PI * 0.92;
    frameLights(sphere.center, Math.max(0.5, radius * 1.6), Math.max(size.x, size.z));
    const horizontal = Math.hypot(
      Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x)),
      Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z)),
    );
    water.setRadius(Math.max(0.015, horizontal, radius * 0.7) * 1.25);
    applyWireframe();
    composition.configure(aquaticScene.root, compositionMode);
    applyStudioPreset(studioPresetId);
    if (reframe) view('quarter');
    else requestRender();
    startAnimation();
  }

  function handleContextLost(event: Event): void {
    event.preventDefault();
    if (frameHandle) cancelAnimationFrame(frameHandle);
    if (pendingRenderHandle) cancelAnimationFrame(pendingRenderHandle);
    if (softwareTimer) window.clearTimeout(softwareTimer);
    frameHandle = 0;
    pendingRenderHandle = 0;
    softwareTimer = 0;
  }

  function handleContextRestored(): void {
    requestAnimationFrame(() => {
      resize();
      startAnimation();
    });
  }

  function handleCanvasKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      zoom(0.85);
      return;
    }
    if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      zoom(1.18);
      return;
    }
    if (event.key === '0' || event.key === 'Home' || event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      view('quarter');
      return;
    }

    const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const;
    if (!arrows.includes(event.key as typeof arrows[number])) return;
    event.preventDefault();

    if (event.shiftKey) {
      const offset = camera.position.clone().sub(controls.target);
      const panStep = Math.max(0.08, offset.length() * 0.05);
      const horizontal = event.key === 'ArrowLeft' ? -panStep : event.key === 'ArrowRight' ? panStep : 0;
      const vertical = event.key === 'ArrowUp' ? panStep : event.key === 'ArrowDown' ? -panStep : 0;
      const right = new Three.Vector3().setFromMatrixColumn(camera.matrix, 0).multiplyScalar(horizontal);
      const up = new Three.Vector3().setFromMatrixColumn(camera.matrix, 1).multiplyScalar(vertical);
      controls.target.add(right).add(up);
      camera.position.add(right).add(up);
      controls.update();
      requestRender();
      return;
    }

    const offset = camera.position.clone().sub(controls.target);
    const spherical = new Three.Spherical().setFromVector3(offset);
    if (event.key === 'ArrowLeft') spherical.theta -= 0.12;
    else if (event.key === 'ArrowRight') spherical.theta += 0.12;
    else if (event.key === 'ArrowUp') spherical.phi = Math.max(0.12, spherical.phi - 0.1);
    else if (event.key === 'ArrowDown') spherical.phi = Math.min(Math.PI * 0.48, spherical.phi + 0.1);
    offset.setFromSpherical(spherical);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    requestRender();
  }

  applyStudioPreset('studio-light');
  canvas.addEventListener('keydown', handleCanvasKeyDown);
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  controls.addEventListener('change', requestRender);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    setAsset,
    setAquaticScene,
    selectAquaticPlant(id: number) {
      aquaticScene.select(id);
      requestRender();
    },
    configurePondInteraction(callbacks: PondInteractionCallbacks) {
      pondInteraction.configure(callbacks);
    },
    setPondEditing(enabled: boolean) {
      pondInteraction.setEnabled(enabled);
      controls.enabled = !enabled;
      if (enabled) setAutoRotate(false);
    },
    previewPondPosition(id: number, x: number, z: number) {
      aquaticScene.move(id, x, z);
      requestRender();
    },
    setWaterPreview(enabled: boolean) {
      water.mesh.visible = enabled && asset?.recipe.generatorId === 'aquatic';
      requestRender();
      startAnimation();
    },
    setPondSettings(settings: PondSettings) {
      water.configure(settings);
      requestRender();
      startAnimation();
    },
    setPondEffects(effects: PondEffects) {
      pondEffects = { ...effects };
      water.setCurrent(effects.current, effects.currentDirection);
      requestRender();
      startAnimation();
    },
    setCompositionMode(mode: ShaderMode) {
      compositionMode = mode;
      water.setStyle(mode);
      composition.configure(
        aquaticScene.size ? aquaticScene.root : asset?.recipe.generatorId === 'aquatic' ? asset.group : undefined,
        mode,
      );
      requestRender();
      startAnimation();
    },
    view,
    focusFlowers,
    focusWood,
    setWind,
    setAutoRotate,
    setGrid,
    setWireframe,
    setNight,
    setCanopyOpacity(opacity: number) {
      canopyOpacity = Math.max(0.2, Math.min(1, opacity));
      if (asset) {
        setCanopyOpacityOnGroup(asset.group, canopyOpacity, camera);
        requestRender();
      }
    },
    setColliderOverlay(capsules: readonly CapsuleCollider[] | null, visible: boolean) {
      clearColliderOverlay();
      if (visible && capsules && capsules.length > 0) {
        colliderOverlay = createColliderDebugGroup(capsules);
        scene.add(colliderOverlay);
      }
      requestRender();
    },
    setRigOverlay(preview: TreeRigPreviewData | null, visible: boolean) {
      clearRigOverlay();
      if (visible && preview && preview.joints.length > 0) {
        const treeHeight = asset ? asset.metadata.dimensions[1] : 5;
        rigOverlay = createRigDebugGroup(preview, treeHeight);
        scene.add(rigOverlay);
      }
      requestRender();
    },
    setLodComparisonGroups(extraGroups: readonly LodComparisonEntry[] | null, reframe = true) {
      clearLodComparisonGroups();
      if (extraGroups && extraGroups.length > 0) {
        lodCompareGroup = new Three.Group();
        lodCompareGroup.name = 'FloraGenLodComparison';
        for (const entry of extraGroups) {
          entry.group.position.x = entry.offsetX;
          lodCompareGroup.add(entry.group);
          lodCompareDisposers.push(() => entry.dispose());
        }
        scene.add(lodCompareGroup);
        applyWireframe();
        if (reframe) {
          view('front');
          return;
        }
      } else if (reframe && asset) {
        view('quarter');
        return;
      }
      requestRender();
    },
    setStudioPreset: applyStudioPreset,
    getStudioPreset: () => studioPresetId,
    zoom,
    resetView: () => view('quarter'),
    redraw: requestRender,
    getRenderer: () => renderer,
    getCanvas: () => canvas,
    getActiveSubject: () => (aquaticScene.size ? aquaticScene.root : asset?.group ?? null),
    orbitByDeltaRad(deltaRad: number) {
      const offset = camera.position.clone().sub(controls.target);
      const cos = Math.cos(deltaRad);
      const sin = Math.sin(deltaRad);
      const nx = offset.x * cos - offset.z * sin;
      const nz = offset.x * sin + offset.z * cos;
      offset.x = nx;
      offset.z = nz;
      camera.position.copy(controls.target).add(offset);
      controls.update();
      requestRender();
    },
    dispose() {
      if (frameHandle) cancelAnimationFrame(frameHandle);
      if (pendingRenderHandle) cancelAnimationFrame(pendingRenderHandle);
      if (softwareTimer) window.clearTimeout(softwareTimer);
      observer.disconnect();
      canvas.removeEventListener('keydown', handleCanvasKeyDown);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      pondInteraction.dispose();
      controls.dispose();
      composition.dispose();
      clearColliderOverlay();
      clearRigOverlay();
      clearLodComparisonGroups();
      if (gpuWind) {
        gpuWind.dispose();
        gpuWind = undefined;
      }
      if (aquaticScene.size) aquaticScene.dispose();
      else {
        asset?.dispose();
        aquaticScene.dispose();
      }
      studioEnv.dispose();
      sky.mesh.geometry.dispose();
      (sky.mesh.material as Three.Material).dispose();
      reflection.dispose();
      bed.dispose();
      water.dispose();
      grid.geometry.dispose();
      for (const m of [grid.material].flat()) m.dispose();
      shadowPlane.geometry.dispose();
      shadowPlaneMaterial.dispose();
      contactShadow.mesh.geometry.dispose();
      contactShadow.material.dispose();
      contactShadow.texture.dispose();
      renderer.dispose();
    },
  };
}
