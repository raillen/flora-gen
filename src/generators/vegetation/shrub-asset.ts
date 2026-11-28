import * as Three from 'three';
import { parseShrubRecipe } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import type { AssetMetadata,VectorTuple } from '../../model/assets/tree';
import { createTreeRecipe } from '../../model/assets/tree';
import { generateShrubGeometry } from './shrub';
import { populateTreeV3 } from './deciduous-tree';
import { disposePlantMaterial } from '../../rendering/vegetation-style-material';
import { deformVegetation } from './vegetation-v3';
const tuple=(v:Three.Vector3):VectorTuple=>[v.x,v.y,v.z];
export function generateShrubAsset(input:ShrubRecipe){
  const recipe=parseShrubRecipe(input),group=new Three.Group();group.name='Shrub_'+recipe.parameters.type;
  // The existing rendering adapter consumes shared mesh buffers only; it does not generate a tree.
  const renderSettings={...createTreeRecipe(),style:recipe.style==='stylized'?'cartoon' as const:recipe.style,styleOptions:recipe.styleOptions};
  const wind=populateTreeV3(group,renderSettings,undefined,{meshes:generateShrubGeometry(recipe),flowerStats:undefined,flowerFocus:undefined});
  if(recipe.generatorVersion===2)group.traverse(object=>{if(object instanceof Three.Mesh&&object.material instanceof Three.MeshStandardMaterial){object.material.roughness=object.name==='foliage'?1-(recipe.boxwood?.leafGloss??.35)*.65:.92;object.material.emissive.set(object.name==='foliage'?'#2c451c':'#000000');object.material.emissiveIntensity=object.name==='foliage'?.10:0;}});
  const box=new Three.Box3().setFromObject(group),size=box.getSize(new Three.Vector3());
  const metadata:AssetMetadata={dimensions:tuple(size),pivot:[0,0,0],bounds:{min:tuple(box.min),max:tuple(box.max)},connectors:[{id:'ground',type:'surface',position:[0,0,0],rotation:[0,0,0],compatibleTags:['soil','terrain','planter']}],supportSurfaces:[],collisionBounds:[{min:tuple(box.min),max:tuple(box.max)}],materialSlots:group.children.map(c=>c.name),lodLevels:[0,1,2],styleTags:['nature','shrub',recipe.style,recipe.parameters.type],exportSettings:{unitScale:1}};
  let triangles=0;group.traverse(object=>{if(object instanceof Three.Mesh)triangles+=(object.geometry.index?.count??object.geometry.getAttribute('position').count)/3;});
  return {group,metadata,triangles,recipe,flowerFocus:undefined,setWind(time:number,strength:number,direction:number){for(const m of wind){deformVegetation(m.rest,m.weights,m.live,size.y,time,strength,direction);m.geometry.getAttribute('position').needsUpdate=true;}},dispose(){group.traverse(object=>{if(object instanceof Three.Mesh){object.geometry.dispose();for(const material of [object.material].flat())disposePlantMaterial(material);}});}};
}
