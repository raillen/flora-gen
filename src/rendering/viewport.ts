import * as Three from 'three';
import { disposeBuildingGeometry, generateBuilding } from '../building/generate';
import type { SmokePuff } from '../building/parts';
import type { BuildingParameters } from '../model/parameters';
import type { ShaderSettings, ViewportSettings } from '../model/settings';
import { createCameraControls } from './camera';
import { createEnvironmentTexture } from './environment';
import { createStudioLighting } from './lighting';
import { createMaterialSet } from './materials';
import { applySkyTheme, createSkyDome } from './sky';
import { createProceduralTextures } from './textures';

interface RenderedBuilding {
  geometry: ReturnType<typeof generateBuilding>;
  materials: ReturnType<typeof createMaterialSet>;
}

export function createViewport(
  canvas: HTMLCanvasElement,
  wrapper: HTMLElement,
  initialViewport: ViewportSettings,
) {
  const scene = new Three.Scene();
  const camera = new Three.PerspectiveCamera(40, 1, 0.1, 220);
  const renderer = createRenderer(canvas);
  const textures = createProceduralTextures();
  const sky = createSkyDome();
  const lighting = createStudioLighting(scene);
  const grid = createGrid();
  scene.add(sky.mesh, grid);

  let viewport = initialViewport;
  let environment = createEnvironmentTexture(viewport.isNight);
  scene.environment = environment;
  applySkyTheme(scene, sky, viewport.isNight);
  let currentBuilding: RenderedBuilding | undefined;

  const cameraControls = createCameraControls(camera, canvas);
  const clock = new Three.Clock();

  function rebuild(parameters: BuildingParameters, shader: ShaderSettings, nextViewport: ViewportSettings) {
    const themeChanged = viewport.isNight !== nextViewport.isNight;
    const nextEnvironment = themeChanged ? createEnvironmentTexture(nextViewport.isNight) : environment;
    const materials = createMaterialSet({ parameters, shader, viewport: nextViewport, textures, environment: nextEnvironment });

    let geometry: ReturnType<typeof generateBuilding>;
    try {
      geometry = generateBuilding(parameters, nextViewport.isNight, materials.createMaterial, materials.outlineMaterial);
      materials.updateUniforms(shader, nextViewport.isNight);
    } catch (error) {
      materials.dispose();
      if (themeChanged) nextEnvironment.dispose();
      throw error;
    }

    // Prepare geometry before removing the current scene so a failed rebuild leaves an exportable model.
    if (currentBuilding) {
      const { buildingGroup, smokeGroup } = currentBuilding.geometry;
      scene.remove(buildingGroup, smokeGroup);
      disposeBuildingGeometry(buildingGroup, smokeGroup);
      currentBuilding.materials.dispose();
    }
    if (themeChanged) {
      applySkyTheme(scene, sky, nextViewport.isNight);
      scene.environment = nextEnvironment;
      environment.dispose();
      environment = nextEnvironment;
    }

    currentBuilding = { geometry, materials };
    scene.add(geometry.buildingGroup, geometry.smokeGroup);
    applyViewportSettings(nextViewport);
    lighting.update(shader.sunAngle, viewport.isNight);
    return geometry.buildingGroup;
  }

  function updateShader(shader: ShaderSettings) {
    currentBuilding?.materials.updateUniforms(shader, viewport.isNight);
    lighting.update(shader.sunAngle, viewport.isNight);
  }

  function applyViewportSettings(settings: ViewportSettings) {
    viewport = settings;
    grid.visible = settings.showGrid;
  }

  function resize() {
    const width = Math.max(1, wrapper.clientWidth);
    const height = Math.max(1, wrapper.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function renderFrame() {
    requestAnimationFrame(renderFrame);
    const deltaSeconds = Math.min(clock.getDelta(), 0.1);
    cameraControls.update(deltaSeconds, viewport.autoRotate);

    if (currentBuilding) {
      currentBuilding.materials.updateAnimationTime(clock.elapsedTime);
      animateSmoke(currentBuilding.geometry.smokePuffs, clock.elapsedTime, deltaSeconds);
    }
    renderer.render(scene, camera);
  }

  resize();
  window.addEventListener('resize', resize);
  return { cameraControls, rebuild, updateShader, applyViewportSettings, renderFrame };
}

function createRenderer(canvas: HTMLCanvasElement) {
  const renderer = new Three.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = Three.PCFSoftShadowMap;
  renderer.outputEncoding = Three.sRGBEncoding;
  renderer.toneMapping = Three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  return renderer;
}

function createGrid() {
  const grid = new Three.GridHelper(34, 34, 0xcbd5e1, 0xe2e8f0);
  grid.position.y = -0.41;
  for (const material of [grid.material].flat()) {
    material.transparent = true;
    material.opacity = 0.55;
  }
  return grid;
}

function animateSmoke(smokePuffs: SmokePuff[], elapsedSeconds: number, deltaSeconds: number) {
  for (const puff of smokePuffs) {
    const progress = (elapsedSeconds * 0.32 + puff.phase) % 1;
    puff.mesh.position.y = puff.originY + progress * 1.85;
    puff.mesh.position.x = puff.originX + Math.sin(progress * Math.PI * 2) * 0.18 + progress * 0.25;
    puff.mesh.position.z = puff.originZ + Math.cos(progress * Math.PI * 2) * 0.12;
    puff.mesh.scale.setScalar(Math.max(0.01, Math.sin(progress * Math.PI) * 1.15));
    puff.mesh.rotation.y += deltaSeconds * 0.8;
  }
}
