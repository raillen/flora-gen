import * as Three from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
import { createStudioPmremEnvironment } from '../environment';
import { createSkyDome } from '../sky';
import { getStudioBackdropPreset } from '../studio-presets';
import type { StudioBackdropId } from '../studio-presets';

type VegetationAsset = ReturnType<typeof generateDeciduousTree> | ReturnType<typeof generateShrubAsset>;
export type TreeView = 'front' | 'side' | 'back' | 'top' | 'quarter';

const isWindSupported = (asset: VegetationAsset): boolean =>
  asset.recipe.generatorId === 'shrub' || asset.recipe.generatorVersion >= 3;

const VIEW_DIRECTION_VECTORS: Record<TreeView, Three.Vector3> = {
  front: new Three.Vector3(0, 0.14, 1),
  side: new Three.Vector3(1, 0.14, 0),
  back: new Three.Vector3(0, 0.14, -1),
  top: new Three.Vector3(0, 1, 0.001),
  quarter: new Three.Vector3(1, 0.56, 1),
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
  texture.encoding = Three.sRGBEncoding;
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
  renderer.outputEncoding = Three.sRGBEncoding;
  renderer.toneMapping = Three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = Three.PCFSoftShadowMap;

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

  let asset: VegetationAsset | undefined;
  let radius = 5;
  let frameHandle = 0;
  let pendingRenderHandle = 0;
  let strength = 0;
  let speed = 1;
  let direction = 0.5;
  let elapsed = 0;
  let previousTimestamp = 0;
  let autoRotate = false;
  let wireframe = false;
  let gridVisible = true;
  let studioPresetId: StudioBackdropId = 'studio-light';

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

    keyLight.color.set(preset.keyColor);
    keyLight.intensity = preset.keyIntensity;
    hemiLight.color.set(preset.hemiSkyColor);
    hemiLight.groundColor.set(preset.hemiGroundColor);
    hemiLight.intensity = preset.hemiIntensity;
    rimLight.color.set(preset.rimColor);
    rimLight.intensity = preset.rimIntensity;
    ambientLight.color.set(preset.ambientColor);
    ambientLight.intensity = preset.ambientIntensity;

    shadowPlaneMaterial.opacity = preset.shadowOpacity;
    contactShadow.material.opacity = preset.contactShadowOpacity;
    renderer.toneMappingExposure = preset.exposure;

    rebuildGrid(preset.gridMajor, preset.gridMinor);
    requestRender();
    return studioPresetId;
  }

  function drawImmediate(): void {
    pendingRenderHandle = 0;
    renderer.render(scene, camera);
    onDraw(renderer.info.render.calls);
  }

  function requestRender(): void {
    if (frameHandle || pendingRenderHandle) return;
    pendingRenderHandle = requestAnimationFrame(drawImmediate);
  }

  function afterDraw(next: () => void): void {
    if (isSoftwareGl) {
      window.setTimeout(next, 16);
    } else {
      frameHandle = requestAnimationFrame(next);
    }
  }

  function hasActiveAnimation(): boolean {
    return autoRotate || Boolean(strength && speed && asset && isWindSupported(asset));
  }

  function startAnimation(): void {
    if (frameHandle || !hasActiveAnimation()) return;
    previousTimestamp = performance.now();
    frameHandle = requestAnimationFrame(animate);
  }

  function animate(now: number): void {
    frameHandle = 0;
    const windActive = Boolean(strength && speed && asset && isWindSupported(asset));
    if (!windActive && !autoRotate) {
      return;
    }
    elapsed += Math.min(0.05, Math.max(0.001, (now - previousTimestamp) / 1000)) * speed;
    previousTimestamp = now;
    if (windActive) asset!.setWind(elapsed, strength, direction);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.0;
    controls.update();
    drawImmediate();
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
    frameHandle = 0;
    controls.autoRotate = false;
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

  function applyWireframe(): void {
    asset?.group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!('wireframe' in material)) continue;
        (material as Three.Material & { wireframe: boolean }).wireframe = wireframe;
        material.needsUpdate = true;
      }
    });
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
    if (asset) {
      const box = new Three.Box3().setFromObject(asset.group);
      controls.target.copy(box.getCenter(new Three.Vector3()));
      controls.minDistance = radius * 0.35;
    }
    const fov = Three.MathUtils.degToRad(camera.fov);
    const distance = (radius / Math.sin(fov / 2)) * Math.max(1, 1 / camera.aspect) * 1.12;
    camera.position.copy(controls.target).addScaledVector(VIEW_DIRECTION_VECTORS[directionName].clone().normalize(), distance);
    controls.update();
    requestRender();
  }

  function focusFlowers(): boolean {
    if (!asset?.flowerFocus) return false;
    const target = new Three.Vector3(...asset.flowerFocus).add(asset.group.position);
    controls.target.copy(target);
    const outward = new Three.Vector3(target.x, 0.25, target.z).normalize();
    const clusterSpread = 'clusterSpread' in asset.recipe.parameters ? asset.recipe.parameters.clusterSpread ?? 0.28 : 0.28;
    camera.position.copy(target).addScaledVector(outward, Math.max(0.85, clusterSpread * 5));
    controls.minDistance = 0.15;
    controls.update();
    requestRender();
    return true;
  }

  function focusWood(): void {
    if (!asset) return;
    const height = asset.metadata.dimensions[1];
    const trunkRadius = 'trunkRadius' in asset.recipe.parameters ? asset.recipe.parameters.trunkRadius : Math.max(0.08, height * 0.12);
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

    if (asset) {
      scene.remove(asset.group);
      asset.dispose();
    }
    asset = next;
    scene.add(next.group);
    applyWireframe();

    const box = new Three.Box3().setFromObject(next.group);
    const sphere = box.getBoundingSphere(new Three.Sphere());
    const size = box.getSize(new Three.Vector3());
    radius = Math.max(0.5, sphere.radius);
    controls.target.copy(sphere.center);
    controls.minDistance = radius * 0.35;
    controls.maxDistance = radius * 12;

    frameLights(sphere.center, Math.max(1.2, radius * 1.65), Math.max(size.x, size.z));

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

  function handleContextLost(event: Event): void {
    event.preventDefault();
    if (frameHandle) cancelAnimationFrame(frameHandle);
    if (pendingRenderHandle) cancelAnimationFrame(pendingRenderHandle);
    frameHandle = 0;
    pendingRenderHandle = 0;
  }

  function handleContextRestored(): void {
    requestAnimationFrame(resize);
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
    view,
    focusFlowers,
    focusWood,
    setWind,
    setAutoRotate,
    setGrid,
    setWireframe,
    setNight,
    setStudioPreset: applyStudioPreset,
    getStudioPreset: () => studioPresetId,
    zoom,
    resetView: () => view('quarter'),
    redraw: requestRender,
    dispose() {
      if (frameHandle) cancelAnimationFrame(frameHandle);
      if (pendingRenderHandle) cancelAnimationFrame(pendingRenderHandle);
      observer.disconnect();
      canvas.removeEventListener('keydown', handleCanvasKeyDown);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      asset?.dispose();
      studioEnv.dispose();
      sky.mesh.geometry.dispose();
      (sky.mesh.material as Three.Material).dispose();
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
