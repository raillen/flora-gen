import * as Three from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { generateDeciduousTree } from '../generators/vegetation/deciduous-tree';

import type { generateShrubAsset } from '../generators/vegetation/shrub-asset';
type TreeAsset=ReturnType<typeof generateDeciduousTree>|ReturnType<typeof generateShrubAsset>;
const windSupported=(asset:TreeAsset)=>asset.recipe.generatorId==='shrub'||asset.recipe.generatorVersion>=3;
export type TreeView='front'|'side'|'back'|'top'|'quarter';

export function createTreeViewport(canvas:HTMLCanvasElement,onDraw:(calls:number)=>void){
  const renderer=new Three.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.outputEncoding=Three.sRGBEncoding;
  renderer.toneMapping=Three.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=Three.PCFSoftShadowMap;
  const scene=new Three.Scene(); scene.background=new Three.Color('#e5eae3');
  const camera=new Three.PerspectiveCamera(40,1,0.05,150);
  const controls=new OrbitControls(camera,canvas);
  controls.enableDamping=false; controls.maxPolarAngle=Math.PI*0.98;
  scene.add(new Three.HemisphereLight(0xf0f8ff,0x8b8065,0.82));
  const light=new Three.DirectionalLight(0xffefd8,1.38);
  light.castShadow=true;light.shadow.mapSize.set(2048,2048);
  light.shadow.bias=-0.0003;light.shadow.normalBias=0.025;
  scene.add(light,light.target);
  const ground=new Three.Mesh(new Three.PlaneGeometry(100,100),new Three.ShadowMaterial({opacity:0.18}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-0.015;ground.receiveShadow=true;scene.add(ground);
  let asset:TreeAsset|undefined;
  let radius=5;
  let frame=0, strength=0, speed=1, direction=0.5, elapsed=0, previous=0;
  function animate(now:number){
    if(!strength||!speed||!asset||!windSupported(asset)){frame=0;return;}
    elapsed+=Math.min(0.05,(now-previous)/1000)*speed;previous=now;
    asset.setWind(elapsed,strength,direction);draw();frame=requestAnimationFrame(animate);
  }
  function setWind(nextStrength:number,nextSpeed:number,nextDirection:number){
    strength=Math.max(0,Math.min(1,nextStrength));speed=Math.max(0,Math.min(3,nextSpeed));direction=nextDirection;
    if(frame)cancelAnimationFrame(frame);frame=0;
    if(strength&&speed&&asset&&windSupported(asset)){previous=performance.now();frame=requestAnimationFrame(animate);}
    else{asset?.setWind(0,0,direction);draw();}
  }
  function draw(){renderer.render(scene,camera);onDraw(renderer.info.render.calls);}
  function view(direction:TreeView){
    if(asset){const box=new Three.Box3().setFromObject(asset.group);controls.target.copy(box.getCenter(new Three.Vector3()));controls.minDistance=radius*0.4;}
    const vectors:Record<TreeView,Three.Vector3>={
      front:new Three.Vector3(0,0.12,1),side:new Three.Vector3(1,0.12,0),back:new Three.Vector3(0,0.12,-1),
      top:new Three.Vector3(0,1,0.001),quarter:new Three.Vector3(1,0.62,1)
    };
    const fov=Three.MathUtils.degToRad(camera.fov);
    const distance=radius/Math.sin(fov/2)*Math.max(1,1/camera.aspect)*1.13;
    camera.position.copy(controls.target).addScaledVector(vectors[direction].normalize(),distance);
    controls.update();draw();
  }
  function focusFlowers(){
    if(!asset?.flowerFocus)return false;
    const target=new Three.Vector3(...asset.flowerFocus);
    target.add(asset.group.position);
    controls.target.copy(target);
    const outward=new Three.Vector3(target.x,0.25,target.z).normalize();
    camera.position.copy(target).addScaledVector(outward,Math.max(0.85,('clusterSpread' in asset.recipe.parameters?asset.recipe.parameters.clusterSpread??0.28:0.28)*5));
    controls.minDistance=0.15;controls.update();draw();return true;
  }
  function focusWood(){
    if(!asset)return;
    const h=asset.metadata.dimensions[1],r='trunkRadius' in asset.recipe.parameters?asset.recipe.parameters.trunkRadius:Math.max(0.08,h*0.12);
    const target=new Three.Vector3(0,Math.min(h*0.19,r*2.7),0);
    controls.target.copy(target);controls.minDistance=0.12;
    camera.position.copy(target).add(new Three.Vector3(r*5.0,r*2.6,r*5.0));controls.update();draw();
  }
  function resize(){
    const width=Math.max(1,canvas.clientWidth),height=Math.max(1,canvas.clientHeight);
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();draw();
  }
  function setAsset(next:TreeAsset,preserveCamera=false){
    const previousRadius=radius,previousCenter=asset?new Three.Box3().setFromObject(asset.group).getCenter(new Three.Vector3()):undefined;
    const oldTarget=controls.target.clone(),oldOffset=camera.position.clone().sub(oldTarget);
    if(asset){scene.remove(asset.group);asset.dispose();}
    asset=next;scene.add(next.group);
    const box=new Three.Box3().setFromObject(next.group),sphere=box.getBoundingSphere(new Three.Sphere());
    radius=Math.max(0.5,sphere.radius);controls.target.copy(sphere.center);
    controls.minDistance=radius*0.4;controls.maxDistance=radius*12;
    light.target.position.copy(sphere.center);
    light.position.copy(sphere.center).add(new Three.Vector3(radius*2,radius*3,radius*2));
    Object.assign(light.shadow.camera,{left:-radius*2,right:radius*2,top:radius*2,bottom:-radius*2,near:0.1,far:radius*10});
    light.shadow.camera.updateProjectionMatrix();
    if(preserveCamera&&previousCenter){
      const ratio=radius/previousRadius;
      controls.target.copy(sphere.center).addScaledVector(oldTarget.sub(previousCenter),ratio);
      camera.position.copy(controls.target).addScaledVector(oldOffset,ratio);controls.update();draw();
    }else view('quarter');
    setWind(strength,speed,direction);
  }
  controls.addEventListener('change',draw);
  const observer=new ResizeObserver(resize);observer.observe(canvas);
  resize();
  return {setAsset,view,focusFlowers,focusWood,setWind,redraw:draw,dispose(){if(frame)cancelAnimationFrame(frame);observer.disconnect();controls.dispose();asset?.dispose();ground.geometry.dispose();ground.material.dispose();renderer.dispose();}};
}
