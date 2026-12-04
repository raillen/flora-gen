import * as Three from 'three';
import type { PondQuality } from '../../model/assets/pond-settings';

export const reflectionBudget:Record<PondQuality,{size:number;interval:number}>={off:{size:0,interval:0},low:{size:256,interval:1000/15},balanced:{size:512,interval:1000/30},high:{size:1024,interval:1000/60}};

/** Mirror the eye, direction and camera up across Y=0; clip everything below the waterline. */
export function configureReflectionCamera(source:Three.PerspectiveCamera,mirror:Three.PerspectiveCamera,textureMatrix:Three.Matrix4):boolean{
  source.updateMatrixWorld(true);
  const eye=new Three.Vector3().setFromMatrixPosition(source.matrixWorld);
  if(eye.y<=.0001)return false;
  const direction=source.getWorldDirection(new Three.Vector3());
  const up=new Three.Vector3(0,1,0).applyQuaternion(source.getWorldQuaternion(new Three.Quaternion()));
  eye.y*=-1;direction.y*=-1;up.y*=-1;
  mirror.position.copy(eye);mirror.up.copy(up);mirror.lookAt(eye.clone().add(direction));
  mirror.near=source.near;mirror.far=source.far;mirror.layers.mask=source.layers.mask;
  mirror.projectionMatrix.copy(source.projectionMatrix);mirror.updateMatrixWorld(true);
  textureMatrix.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
  const clipPlane=new Three.Plane(new Three.Vector3(0,1,0),0).applyMatrix4(mirror.matrixWorldInverse);
  const clip=new Three.Vector4(clipPlane.normal.x,clipPlane.normal.y,clipPlane.normal.z,clipPlane.constant);
  const p=mirror.projectionMatrix.elements;
  const q=new Three.Vector4((Math.sign(clip.x)+p[8]!)/p[0]!, (Math.sign(clip.y)+p[9]!)/p[5]!, -1,(1+p[10]!)/p[14]!);
  const denominator=clip.dot(q);
  if(Math.abs(denominator)<1e-6)return false;
  clip.multiplyScalar(2/denominator);
  p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1-.001;p[14]=clip.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  return true;
}

export function createPondReflection(){
  const camera=new Three.PerspectiveCamera(),matrix=new Three.Matrix4();
  const target=new Three.WebGLRenderTarget(1,1,{minFilter:Three.LinearFilter,magFilter:Three.LinearFilter,depthBuffer:true,stencilBuffer:false});
  target.texture.generateMipmaps=false;
  let last=-Infinity,valid=false,previousQuality:PondQuality='off';
  function render(renderer:Three.WebGLRenderer,scene:Three.Scene,source:Three.PerspectiveCamera,excluded:readonly Three.Object3D[],quality:PondQuality,force:boolean):boolean{
    const budget=reflectionBudget[quality];
    if(!budget.size||source.position.y<=.0001){valid=false;return false;}
    const now=performance.now();
    if(!force&&valid&&quality===previousQuality&&now-last<budget.interval)return true;
    if(!configureReflectionCamera(source,camera,matrix)){valid=false;return false;}
    const width=Math.max(1,Math.round(budget.size*Math.min(1,source.aspect)));
    const height=Math.max(1,Math.round(budget.size/Math.max(1,source.aspect)));
    if(target.width!==width||target.height!==height)target.setSize(width,height);
    const visibility=excluded.map(object=>object.visible),previousTarget=renderer.getRenderTarget(),previousShadow=renderer.shadowMap.autoUpdate,previousXR=renderer.xr.enabled,previousAutoClear=renderer.autoClear;
    try{
      excluded.forEach(object=>{object.visible=false;});
      renderer.xr.enabled=false;renderer.shadowMap.autoUpdate=false;renderer.autoClear=true;
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      last=now;valid=true;previousQuality=quality;return true;
    }finally{
      renderer.setRenderTarget(previousTarget);renderer.shadowMap.autoUpdate=previousShadow;renderer.xr.enabled=previousXR;renderer.autoClear=previousAutoClear;
      excluded.forEach((object,index)=>{object.visible=visibility[index]!;});
    }
  }
  return {render,texture:target.texture,matrix,dispose(){target.dispose();}};
}
