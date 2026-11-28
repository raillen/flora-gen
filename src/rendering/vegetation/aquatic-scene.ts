import * as Three from 'three';
import type { generateAquaticAsset } from '../../generators/vegetation/aquatic-asset';
import { aquaticCatalog } from '../../model/assets/aquatic';
import type { PondPlacement } from '../../model/assets/aquatic-layout';
import type { PondBend } from './pond-effects';

export type AquaticAsset=ReturnType<typeof generateAquaticAsset>;
export interface PondPlant extends PondPlacement {asset:AquaticAsset;}
interface DisplayPlant {asset:AquaticAsset;node:Three.Group;placement:PondPlant;}

/** Clone only object nodes. Original mesh buffers/materials remain owned by each asset and export at the origin. */
export function createAquaticScene(){
  const root=new Three.Group();root.name='aquatic-composition';
  const displays=new Map<number,DisplayPlant>();
  const marker=new Three.Mesh(new Three.RingGeometry(.91,1,64),new Three.MeshBasicMaterial({color:0xf2d477,side:Three.DoubleSide,transparent:true,opacity:.85,depthWrite:false}));
  marker.rotation.x=-Math.PI/2;marker.position.y=.012;marker.renderOrder=3;marker.visible=false;marker.name='pond-selection';
  let selectedId=0;
  function remove(id:number,display:DisplayPlant):void{
    root.remove(display.node);display.asset.dispose();displays.delete(id);
  }
  function updateSelection():void{
    const selected=displays.get(selectedId);
    marker.visible=Boolean(selected&&displays.size>1);
    if(!selected)return;
    const [width,,depth]=selected.asset.metadata.dimensions;
    const radius=Math.max(.015,Math.hypot(width,depth)*.54*selected.placement.scale);
    marker.position.set(selected.placement.x,Math.max(.002,radius*.004),selected.placement.z);
    marker.scale.set(radius,radius,1);
  }
  function sync(plants:readonly PondPlant[],nextSelectedId:number):void{
    const incoming=new Map(plants.map(plant=>[plant.id,plant]));
    for(const [id,display] of displays){
      if(incoming.get(id)?.asset!==display.asset)remove(id,display);
    }
    for(const plant of plants){
      let display=displays.get(plant.id);
      if(!display){
        const node=plant.asset.group.clone(true);node.name='pond-plant-'+plant.id;node.userData.pondPlantId=plant.id;
        const habit=aquaticCatalog[plant.recipe.species].habit;
        const [width,height,depth]=plant.asset.metadata.dimensions;
        const bend:PondBend={bottom:plant.asset.metadata.bounds.min[1],top:plant.asset.metadata.bounds.max[1],span:Math.min(.13,Math.max(.002,Math.max(width,height,depth)*.075)),habit:habit==='free-floating'?0:habit==='emergent'?1:habit==='submerged'?2:3,phase:plant.id*2.399963};
        node.userData.pondBend=bend;
        root.add(node);display={asset:plant.asset,node,placement:plant};displays.set(plant.id,display);
      }
      display.placement=plant;
      display.node.position.set(plant.x,0,plant.z);
      display.node.rotation.set(0,Three.MathUtils.degToRad(plant.rotation),0);
      display.node.scale.setScalar(plant.scale);
    }
    selectedId=nextSelectedId;updateSelection();
  }
  function animate(sample:(x:number,z:number)=>number,motion=0):void{
    for(const display of displays.values()){
      const habit=aquaticCatalog[display.placement.recipe.species].habit;
      // Only unanchored plants move as a whole. Rooted and submerged specimens keep their substrate fixed.
      display.node.position.y=habit==='free-floating'?sample(display.placement.x,display.placement.z):0;
      display.node.rotation.x=0;display.node.rotation.z=0;
      if(habit==='free-floating'&&motion>0){
        const {x,z,scale}=display.placement;
        const distance=Math.max(.002,display.asset.metadata.dimensions[0]*scale*.24);
        const slopeX=(sample(x+distance,z)-sample(x-distance,z))/(2*distance),slopeZ=(sample(x,z+distance)-sample(x,z-distance))/(2*distance);
        const angle=Three.MathUtils.degToRad(display.placement.rotation),cos=Math.cos(angle),sin=Math.sin(angle);
        display.node.rotation.order='YXZ';
        display.node.rotation.x=Three.MathUtils.clamp(-slopeZ*cos-slopeX*sin,-.08,.08)*motion;
        display.node.rotation.z=Three.MathUtils.clamp(slopeX*cos-slopeZ*sin,-.08,.08)*motion;
      }
    }
  }
  function select(id:number):void{selectedId=id;updateSelection();}
  function move(id:number,x:number,z:number):void{
    const display=displays.get(id);if(!display)return;
    display.placement={...display.placement,x,z};display.node.position.x=x;display.node.position.z=z;updateSelection();
  }
  function dispose():void{
    for(const [id,display] of displays)remove(id,display);
    marker.geometry.dispose();marker.material.dispose();
  }
  return {root,marker,sync,select,move,animate,dispose,get size(){return displays.size;}};
}
