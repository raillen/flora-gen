import * as Three from 'three';
import { parseShrubRecipe } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import type { AssetMetadata,VectorTuple } from '../../model/assets/tree';
import { createTreeRecipe } from '../../model/assets/tree';
import { generateBotanicalShrubV3 } from './shrub-v3';
import { generateShrubGeometry } from './shrub';
import { populateTreeV3 } from './deciduous-tree';
import { createShrubV3Material } from '../../rendering/shrub-v3-material';
import { configureBoxwoodLeafMaterial } from '../../rendering/boxwood-material';
import { disposePlantMaterial } from '../../rendering/vegetation-style-material';
import { deformVegetation } from './vegetation-v3';
const tuple=(v:Three.Vector3):VectorTuple=>[v.x,v.y,v.z];
export function generateShrubAsset(input:ShrubRecipe){
  const recipe=parseShrubRecipe(input),group=new Three.Group();group.name='Shrub_'+recipe.parameters.type;
  // The existing rendering adapter consumes shared mesh buffers only; it does not generate a tree.
  const renderSettings={...createTreeRecipe(),style:recipe.style==='stylized'?'cartoon' as const:recipe.style,styleOptions:recipe.styleOptions};
  const botanical=recipe.generatorVersion===3?generateBotanicalShrubV3(recipe):undefined;
  const wind=populateTreeV3(group,renderSettings,undefined,{meshes:botanical?.meshes??generateShrubGeometry(recipe),flowerStats:undefined,flowerFocus:undefined});
  if(recipe.generatorVersion===2)group.traverse(object=>{if(object instanceof Three.Mesh&&object.material instanceof Three.MeshStandardMaterial){if(object.name==='foliage')configureBoxwoodLeafMaterial(object.material,recipe.boxwood?.leafGloss??.35);else object.material.roughness=.92;}});
  if(recipe.generatorVersion===3)group.traverse(object=>{if(object instanceof Three.Mesh){const old=object.material;object.material=createShrubV3Material(recipe,object.name,botanical?.sprayAtlas);object.material.name=object.name;
    if(object.material instanceof Three.MeshStandardMaterial&&object.material.map&&object.material.alphaTest>0){
      object.customDepthMaterial=new Three.MeshDepthMaterial({depthPacking:Three.RGBADepthPacking,map:object.material.map,alphaTest:object.material.alphaTest,side:Three.DoubleSide});
    }for(const material of [old].flat())disposePlantMaterial(material);}});
  const box=new Three.Box3().setFromObject(group),size=box.getSize(new Three.Vector3());
  const metadata:AssetMetadata={dimensions:tuple(size),pivot:[0,0,0],bounds:{min:tuple(box.min),max:tuple(box.max)},connectors:[{id:'ground',type:'surface',position:[0,0,0],rotation:[0,0,0],compatibleTags:['soil','terrain','planter']}],supportSurfaces:[],collisionBounds:[{min:tuple(box.min),max:tuple(box.max)}],materialSlots:group.children.map(c=>c.name),lodLevels:[0,1,2],styleTags:['nature','shrub',recipe.style,recipe.parameters.type],exportSettings:{unitScale:1}};
  let triangles=0;group.traverse(object=>{if(object instanceof Three.Mesh)triangles+=(object.geometry.index?.count??object.geometry.getAttribute('position').count)/3;});
  return {group,metadata,triangles,recipe,sprayAtlas:botanical?.sprayAtlas,flowerFocus:undefined,setWind(time:number,strength:number,direction:number){for(const m of wind){if(recipe.generatorVersion===3&&recipe.style==='voxel'){m.live.set(m.rest);m.geometry.getAttribute('position').needsUpdate=true;continue;}deformVegetation(m.rest,m.weights,m.live,size.y,time,strength,direction);m.geometry.getAttribute('position').needsUpdate=true;}},dispose(){group.traverse(object=>{if(object instanceof Three.Mesh){object.geometry.dispose();object.customDepthMaterial?.dispose();for(const material of [object.material].flat())disposePlantMaterial(material);}});}};
}
