import * as Three from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
import { createEnvironmentTexture } from '../environment';
import { createStudioLighting } from '../lighting';
import { applySkyTheme, createSkyDome } from '../sky';
import { createStageGrid } from '../stage';
import { createAquaticWater } from './aquatic-water';
import type { PondSettings } from './aquatic-water';
import { createAquaticScene } from './aquatic-scene';
import type { PondPlant } from './aquatic-scene';
import { createPondInteraction } from './pond-interaction';
import type { PondInteractionCallbacks } from './pond-interaction';
import { createAquaticComposition } from './aquatic-composition';
import type { ShaderMode } from '../../model/settings';
import { pondEffectsDefaults } from '../../model/assets/pond-settings';
import type { PondEffects } from '../../model/assets/pond-settings';
import { createPondReflection } from './pond-reflection';
import { createPondUniforms,createPondBed,updatePondUniforms } from './pond-effects';

import type { generateAquaticAsset } from '../../generators/vegetation/aquatic-asset';

type VegetationAsset = ReturnType<typeof generateAquaticAsset> | ReturnType<typeof generateDeciduousTree> | ReturnType<typeof generateShrubAsset>;
export type TreeView = 'front' | 'side' | 'back' | 'top' | 'quarter' | 'under';

const isWindSupported = (asset: VegetationAsset): boolean =>
  asset.recipe.generatorId === 'shrub' || asset.recipe.generatorVersion >= 3;

const VIEW_DIRECTION_VECTORS: Record<TreeView, Three.Vector3> = {
  front: new Three.Vector3(0, 0.12, 1),
  side: new Three.Vector3(1, 0.12, 0),
  back: new Three.Vector3(0, 0.12, -1),
  top: new Three.Vector3(0, 1, 0.001),
  quarter: new Three.Vector3(1, 0.62, 1),
  under: new Three.Vector3(1,-0.85,1),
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

  const water=createAquaticWater();scene.add(water.mesh);
  const pondUniforms=createPondUniforms(),reflection=createPondReflection(),bed=createPondBed(pondUniforms);
  scene.add(bed.mesh);
  let pondEffects={...pondEffectsDefaults};
  let pondDepth=.5;
  const composition=createAquaticComposition(pondUniforms);
  const aquaticScene=createAquaticScene();scene.add(aquaticScene.root,aquaticScene.marker);
  const pondInteraction=createPondInteraction(canvas,camera,aquaticScene.root);
  let compositionMode:ShaderMode='standard';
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

  let updatingControls=false;
  function renderFrame(forceReflection:boolean):void{
    const frame=water.frame();
    updatePondUniforms(pondUniforms,frame,pondEffects,night,compositionMode);
    bed.mesh.visible=frame.visible&&aquaticScene.size>0;
    bed.frame(frame.radius,pondDepth);
    aquaticScene.animate(water.sampleHeight,pondEffects.motion);
    composition.draw(()=>{
      const reflected=frame.visible&&pondEffects.reflection>0&&reflection.render(renderer,scene,camera,[water.mesh,bed.mesh,aquaticScene.marker,grid,lighting.shadowPlane],pondEffects.quality,forceReflection);
      water.setReflection(reflection.texture,reflection.matrix,reflected?pondEffects.reflection:0);
      renderer.render(scene,camera);
    });
    onDraw(renderer.info.render.calls);
  }
  function draw():void{if(!updatingControls)renderFrame(true);}
  function effectsAnimated():boolean{
    const frame=water.frame();
    return frame.visible&&frame.speed>0&&pondEffects.quality!=='off'&&pondEffects.caustics>0;
  }

  function hasActiveAnimation(): boolean {
    return autoRotate || water.isAnimated() || effectsAnimated() || composition.isAnimated() || Boolean(strength && speed && asset && isWindSupported(asset));
  }

  function startAnimation(): void {
    if (frameHandle || !hasActiveAnimation()) return;
    previousTimestamp = performance.now();
    frameHandle = requestAnimationFrame(animate);
  }

  function animate(now: number): void {
    const windActive = Boolean(strength && speed && asset && isWindSupported(asset));
    if (!windActive && !autoRotate && !water.isAnimated() && !effectsAnimated() && !composition.isAnimated()) {
      frameHandle = 0;
      return;
    }
    const delta=Math.min(.05,Math.max(0,(now-previousTimestamp)/1000));
    elapsed += delta * speed;
    water.update(delta);composition.update(delta);
    previousTimestamp = now;
    if (windActive) asset!.setWind(elapsed, strength, direction);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.15;
    updatingControls=true;try{controls.update();}finally{updatingControls=false;}
    renderFrame(false);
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
    (aquaticScene.size?aquaticScene.root:asset?.group)?.traverse(object => {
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
    water.setNight(enabled);composition.setNight(enabled);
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
      const box = new Three.Box3().setFromObject(aquaticScene.size?aquaticScene.root:asset.group);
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

    composition.clear();
    if (asset) {
      scene.remove(asset.group);
      asset.dispose();
    }
    asset = next;
    scene.add(next.group);
    applyWireframe();

    const box = new Three.Box3().setFromObject(next.group);
    const sphere = box.getBoundingSphere(new Three.Sphere());
    radius = Math.max(next.recipe.generatorId==='aquatic'?0.015:0.5, sphere.radius);
    camera.near=next.recipe.generatorId==='aquatic'?Math.max(.0005,radius*.005):.05;camera.updateProjectionMatrix();
    controls.target.copy(sphere.center);
    controls.minDistance = radius * 0.4;
    controls.maxDistance = radius * 12;

    lighting.frame(sphere.center, Math.max(1.2, radius * 1.6));
    if(next.recipe.generatorId==='aquatic'){
      controls.maxPolarAngle=Math.PI*.92;water.setRadius(Math.max(radius,Math.hypot(Math.max(Math.abs(box.min.x),Math.abs(box.max.x)),Math.max(Math.abs(box.min.z),Math.abs(box.max.z))))*1.35);
      composition.configure(next.group,compositionMode);
    }else{controls.maxPolarAngle=Math.PI*.48;water.mesh.visible=false;}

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

  function setAquaticScene(plants:readonly PondPlant[],selectedId:number,reframe=false):void{
    composition.clear();
    aquaticScene.sync(plants,selectedId);
    asset=plants.find(plant=>plant.id===selectedId)?.asset;
    if(!asset)return;
    const bounds=new Three.Box3().setFromObject(aquaticScene.root);
    pondDepth=Math.max(.003,-bounds.min.y+Math.max(.005,(bounds.max.y-bounds.min.y)*.06));
    lighting.shadowPlane.visible=false;
    const sphere=bounds.getBoundingSphere(new Three.Sphere());
    radius=Math.max(.015,sphere.radius);
    camera.near=Math.max(.0005,radius*.005);camera.far=Math.max(150,radius*20);camera.updateProjectionMatrix();
    controls.minDistance=radius*.12;controls.maxDistance=radius*15;controls.maxPolarAngle=Math.PI*.92;
    lighting.frame(sphere.center,Math.max(.5,radius*1.6));
    const horizontal=Math.hypot(Math.max(Math.abs(bounds.min.x),Math.abs(bounds.max.x)),Math.max(Math.abs(bounds.min.z),Math.abs(bounds.max.z)));
    water.setRadius(Math.max(.015,horizontal,radius*.7)*1.25);
    applyWireframe();composition.configure(aquaticScene.root,compositionMode);
    if(reframe)view('quarter');else draw();
    startAnimation();
  }

  function handleContextLost(event: Event): void {
    event.preventDefault();
    if (frameHandle) cancelAnimationFrame(frameHandle);
    frameHandle = 0;
  }

  function handleContextRestored(): void {
    requestAnimationFrame(()=>{resize();startAnimation();});
  }

  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  controls.addEventListener('change', draw);
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  return {
    setAsset,
    setAquaticScene,
    selectAquaticPlant(id:number){aquaticScene.select(id);draw();},
    configurePondInteraction(callbacks:PondInteractionCallbacks){pondInteraction.configure(callbacks);},
    setPondEditing(enabled:boolean){pondInteraction.setEnabled(enabled);controls.enabled=!enabled;if(enabled)setAutoRotate(false);},
    previewPondPosition(id:number,x:number,z:number){aquaticScene.move(id,x,z);draw();},
    setWaterPreview(enabled:boolean){water.mesh.visible=enabled&&asset?.recipe.generatorId==='aquatic';draw();startAnimation();},
    setPondSettings(settings:PondSettings){water.configure(settings);draw();startAnimation();},
    setPondEffects(effects:PondEffects){pondEffects={...effects};water.setCurrent(effects.current,effects.currentDirection);draw();startAnimation();},
    setCompositionMode(mode:ShaderMode){compositionMode=mode;water.setStyle(mode);composition.configure(aquaticScene.size?aquaticScene.root:asset?.recipe.generatorId==='aquatic'?asset.group:undefined,mode);draw();startAnimation();},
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
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      pondInteraction.dispose();controls.dispose();
      composition.dispose();
      if(aquaticScene.size)aquaticScene.dispose();else{asset?.dispose();aquaticScene.dispose();}
      environment.dispose();
      sky.mesh.geometry.dispose();
      (sky.mesh.material as Three.Material).dispose();
      reflection.dispose();bed.dispose();water.dispose();
      grid.geometry.dispose();
      (grid.material as Three.Material).dispose();
      renderer.dispose();
    },
  };
}
