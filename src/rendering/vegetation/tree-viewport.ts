import * as Three from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
import { createEnvironmentTexture } from '../environment';
import { createStudioLighting } from '../lighting';
import { applySkyTheme, createSkyDome } from '../sky';
import { createStageGrid } from '../stage';

type VegetationAsset = ReturnType<typeof generateDeciduousTree> | ReturnType<typeof generateShrubAsset>;
export type TreeView = 'front' | 'side' | 'back' | 'top' | 'quarter';

const isWindSupported = (asset: VegetationAsset): boolean =>
  asset.recipe.generatorId === 'shrub' || asset.recipe.generatorVersion >= 3;

const VIEW_DIRECTION_VECTORS: Record<TreeView, Three.Vector3> = {
  front: new Three.Vector3(0, 0.12, 1),
  side: new Three.Vector3(1, 0.12, 0),
  back: new Three.Vector3(0, 0.12, -1),
  top: new Three.Vector3(0, 1, 0.001),
  quarter: new Three.Vector3(1, 0.62, 1),
};

export function createTreeViewport(canvas: HTMLCanvasElement, onDraw: (calls: number) => void) {
  const renderer = new Three.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = Three.sRGBEncoding;
  renderer.toneMapping = Three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = Three.PCFSoftShadowMap;

  const scene = new Three.Scene();
  const sky = createSkyDome();
  let environment = createEnvironmentTexture(false);
  scene.environment = environment;
  applySkyTheme(scene, sky, false);
  scene.add(sky.mesh);

  const camera = new Three.PerspectiveCamera(40, 1, 0.05, 150);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = false;
  controls.maxPolarAngle = Math.PI * 0.48;
  const lighting = createStudioLighting(scene, -0.015);
  lighting.update(45, false);

  const grid = createStageGrid(-0.01);
  scene.add(grid);

  let asset: VegetationAsset | undefined;
  let radius = 5;
  let frameHandle = 0;
  let strength = 0;
  let speed = 1;
  let direction = 0.5;
  let elapsed = 0;
  let previousTimestamp = 0;
  let autoRotate = false;
  let wireframe = false;
  let night = false;

  function draw(): void {
    renderer.render(scene, camera);
    onDraw(renderer.info.render.calls);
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
    const windActive = Boolean(strength && speed && asset && isWindSupported(asset));
    if (!windActive && !autoRotate) {
      frameHandle = 0;
      return;
    }
    elapsed += Math.min(0.05, (now - previousTimestamp) / 1000) * speed;
    previousTimestamp = now;
    if (windActive) asset!.setWind(elapsed, strength, direction);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.15;
    controls.update();
    draw();
    frameHandle = requestAnimationFrame(animate);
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
    draw();
  }

  function setAutoRotate(enabled: boolean): void {
    autoRotate = enabled;
    controls.autoRotate = enabled;
    controls.autoRotateSpeed = 2.15;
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
    draw();
    return wireframe;
  }

  function setGrid(enabled: boolean): boolean {
    grid.visible = enabled;
    draw();
    return enabled;
  }

  function setNight(enabled: boolean): boolean {
    if (night === enabled) return night;
    night = enabled;
    const nextEnvironment = createEnvironmentTexture(enabled);
    scene.environment = nextEnvironment;
    environment.dispose();
    environment = nextEnvironment;
    applySkyTheme(scene, sky, enabled);
    lighting.update(45, enabled);
    draw();
    return night;
  }

  function zoom(factor: number): void {
    const offset = camera.position.clone().sub(controls.target);
    const distance = Three.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
    draw();
  }

  function view(directionName: TreeView): void {
    if (asset) {
      const box = new Three.Box3().setFromObject(asset.group);
      controls.target.copy(box.getCenter(new Three.Vector3()));
      controls.minDistance = radius * 0.4;
    }
    const fov = Three.MathUtils.degToRad(camera.fov);
    const distance = (radius / Math.sin(fov / 2)) * Math.max(1, 1 / camera.aspect) * 1.13;
    camera.position.copy(controls.target).addScaledVector(VIEW_DIRECTION_VECTORS[directionName].clone().normalize(), distance);
    controls.update();
    draw();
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
    draw();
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
    draw();
  }

  function resize(): void {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw();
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
    radius = Math.max(0.5, sphere.radius);
    controls.target.copy(sphere.center);
    controls.minDistance = radius * 0.4;
    controls.maxDistance = radius * 12;

    lighting.frame(sphere.center, Math.max(1.2, radius * 1.6));

    if (preserveCamera && previousCenter) {
      const ratio = radius / previousRadius;
      controls.target.copy(sphere.center).addScaledVector(oldTarget.sub(previousCenter), ratio);
      camera.position.copy(controls.target).addScaledVector(oldOffset, ratio);
      controls.update();
      draw();
    } else {
      view('quarter');
    }
    setWind(strength, speed, direction);
  }

  function handleContextLost(event: Event): void {
    event.preventDefault();
    if (frameHandle) cancelAnimationFrame(frameHandle);
    frameHandle = 0;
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
    if (event.key === '0' || event.key === 'Home') {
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
      draw();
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
    draw();
  }

  canvas.addEventListener('keydown', handleCanvasKeyDown);
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  controls.addEventListener('change', draw);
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
    zoom,
    resetView: () => view('quarter'),
    redraw: draw,
    dispose() {
      if (frameHandle) cancelAnimationFrame(frameHandle);
      observer.disconnect();
      canvas.removeEventListener('keydown', handleCanvasKeyDown);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      asset?.dispose();
      environment.dispose();
      sky.mesh.geometry.dispose();
      (sky.mesh.material as Three.Material).dispose();
      grid.geometry.dispose();
      (grid.material as Three.Material).dispose();
      renderer.dispose();
    },
  };
}
