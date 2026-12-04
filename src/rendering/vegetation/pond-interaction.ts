import * as Three from 'three';

export interface PondPosition {x:number;z:number;}
export interface PondInteractionCallbacks {
  getPosition(id:number):PondPosition|undefined;
  select(id:number):void;
  preview(id:number,position:PondPosition):void;
  commit(id:number,position:PondPosition):void;
}
export function clampPondPosition(x:number,z:number):PondPosition{
  return {x:Three.MathUtils.clamp(x,-12,12),z:Three.MathUtils.clamp(z,-12,12)};
}
export function pickPondPlant(raycaster:Three.Raycaster,root:Three.Group):number|undefined{
  root.updateMatrixWorld(true);
  for(const intersection of raycaster.intersectObjects(root.children,true)){
    let object:Three.Object3D|null=intersection.object;
    while(object&&object!==root){
      const id=object.userData.pondPlantId as unknown;
      if(typeof id==='number')return id;
      object=object.parent;
    }
  }
  return undefined;
}
export function createPondInteraction(canvas:HTMLCanvasElement,camera:Three.Camera,root:Three.Group){
  const raycaster=new Three.Raycaster(),pointer=new Three.Vector2();
  const plane=new Three.Plane(new Three.Vector3(0,1,0),0);
  let enabled=false,callbacks:PondInteractionCallbacks|undefined;
  let drag:{pointerId:number;id:number;original:PondPosition;offset:PondPosition;last:PondPosition}|undefined;
  function setRay(event:PointerEvent):void{
    const bounds=canvas.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)/Math.max(1,bounds.width)*2-1,-(event.clientY-bounds.top)/Math.max(1,bounds.height)*2+1);
    camera.updateMatrixWorld(true);raycaster.setFromCamera(pointer,camera);
  }
  function onDown(event:PointerEvent):void{
    if(!enabled||!callbacks||drag||!event.isPrimary||event.button!==0)return;
    event.preventDefault();setRay(event);
    const id=pickPondPlant(raycaster,root);if(id===undefined)return;
    callbacks.select(id);
    const original=callbacks.getPosition(id),hit=raycaster.ray.intersectPlane(plane,new Three.Vector3());
    if(!original||!hit||Math.abs(raycaster.ray.direction.y)<.08)return;
    drag={pointerId:event.pointerId,id,original:{...original},offset:{x:original.x-hit.x,z:original.z-hit.z},last:{...original}};
    canvas.setPointerCapture(event.pointerId);canvas.style.cursor='grabbing';
  }
  function onMove(event:PointerEvent):void{
    if(!drag||event.pointerId!==drag.pointerId)return;
    event.preventDefault();setRay(event);
    const hit=raycaster.ray.intersectPlane(plane,new Three.Vector3());if(!hit)return;
    drag.last=clampPondPosition(hit.x+drag.offset.x,hit.z+drag.offset.z);
    callbacks?.preview(drag.id,drag.last);
  }
  function finish(cancel:boolean):void{
    if(!drag)return;
    const current=drag;drag=undefined;
    if(canvas.hasPointerCapture(current.pointerId))canvas.releasePointerCapture(current.pointerId);
    canvas.style.cursor=enabled?'grab':'';
    if(cancel)callbacks?.preview(current.id,current.original);
    else callbacks?.commit(current.id,current.last);
  }
  function onUp(event:PointerEvent):void{if(drag?.pointerId===event.pointerId)finish(false);}
  function onCancel(event:PointerEvent):void{if(drag?.pointerId===event.pointerId)finish(true);}
  function onKey(event:KeyboardEvent):void{if(event.key==='Escape')finish(true);}
  canvas.addEventListener('pointerdown',onDown);
  canvas.addEventListener('pointermove',onMove);
  canvas.addEventListener('pointerup',onUp);
  canvas.addEventListener('pointercancel',onCancel);
  canvas.addEventListener('lostpointercapture',onCancel);
  window.addEventListener('keydown',onKey);
  return {
    configure(next:PondInteractionCallbacks){callbacks=next;},
    setEnabled(next:boolean){finish(true);enabled=next;canvas.style.cursor=enabled?'grab':'';},
    dispose(){finish(true);canvas.removeEventListener('pointerdown',onDown);canvas.removeEventListener('pointermove',onMove);canvas.removeEventListener('pointerup',onUp);canvas.removeEventListener('pointercancel',onCancel);canvas.removeEventListener('lostpointercapture',onCancel);window.removeEventListener('keydown',onKey);canvas.style.cursor='';},
  };
}
