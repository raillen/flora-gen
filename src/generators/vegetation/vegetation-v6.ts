import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { flowerDefaultsV5 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import { generateVegetationV4 } from './vegetation-v4';
import { batch, corolla, individualCards, pedicel, planCluster } from './vegetation-v5';
import type { FlowerAnchor, FlowerMesh, SprayAnchor, Vector } from './vegetation-v5';

export interface BakeView { right:Vector; up:Vector; forward:Vector; }
export interface BakeSource { meshes:FlowerMesh[]; center:Vector; width:number; height:number; depth:number; view:BakeView; tile:number; }
interface ClusterTemplate { flowers:FlowerAnchor[]; meshes:FlowerMesh[]; center:Vector; span:number; }
const add=(a:Vector,b:Vector):Vector=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vector,b:Vector):Vector=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(a:Vector,s:number):Vector=>[a[0]*s,a[1]*s,a[2]*s];
const rotate=(a:Vector,angle:number):Vector=>[a[0]*Math.cos(angle)-a[2]*Math.sin(angle),a[1],a[0]*Math.sin(angle)+a[2]*Math.cos(angle)];
const dot=(a:Vector,b:Vector)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const clusterViews:readonly BakeView[]=[
  {right:[1,0,0],up:[0,1,0],forward:[0,0,1]},
  {right:[0,0,-1],up:[0,1,0],forward:[1,0,0]},
  {right:[1,0,0],up:[0,0,-1],forward:[0,1,0]}
];
const sideView:BakeView={right:[1,0,0],up:[0,0,1],forward:[0,-1,0]};
const TILE_INSET=0.025;
export function bakedUV(tile:number,u:number,v:number):[number,number]{
  return [(tile%4+TILE_INSET+u*(1-2*TILE_INSET))/4,1-(Math.floor(tile/4)+1-TILE_INSET-v*(1-2*TILE_INSET))/4];
}
function bounds(meshes:FlowerMesh[]){
  const lo:Vector=[Infinity,Infinity,Infinity],hi:Vector=[-Infinity,-Infinity,-Infinity];
  for(const mesh of meshes)for(let i=0;i<mesh.positions.length;i+=3)for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k]!,mesh.positions[i+k]!);hi[k]=Math.max(hi[k]!,mesh.positions[i+k]!);
  }
  const center=scale(add(lo,hi),0.5),size=sub(hi,lo);
  return {center,size,span:Math.max(...size)*1.04};
}
function referenceRecipe(recipe:TreeRecipe):TreeRecipe{
  const stage=recipe.parameters.bloomStage;
  return {...recipe,lod:0,parameters:{...recipe.parameters,health:'healthy',flowerDensity:1,
    bloomStage:stage==='buds'||stage==='fading'?stage:'bloom',flowerModel:'corolla'}};
}
export function createClusterTemplates(recipe:TreeRecipe):ClusterTemplate[]{
  const source=referenceRecipe(recipe);
  return Array.from({length:3},(_,variant)=>{
    const flowers=planCluster(source,{base:[0,0,0],angle:0,id:'bake-v6-'+variant,inner:false},true);
    const petals=batch('corollas'),stems=batch('pedicels');
    for(const flower of flowers){corolla(petals,flower,source,true);pedicel(stems,[0,0,0],flower.base,flower.diameter);}
    const meshes=[petals,stems],b=bounds(meshes);
    return {flowers,meshes,center:b.center,span:b.span};
  });
}
/** All projections are generated from the same corolla mesh used in the editor. */
export function createBakeSources(recipe:TreeRecipe,templates=createClusterTemplates(recipe)):BakeSource[]{
  const result:BakeSource[]=[];
  templates.forEach((template,variant)=>clusterViews.forEach((view,index)=>{
    result.push({meshes:template.meshes,center:template.center,width:template.span,height:template.span,depth:template.span,view,tile:variant*4+index});
  }));
  const p=recipe.parameters,source=referenceRecipe(recipe);
  for(let i=0;i<4;i++){
    const bud=i===3,mesh=batch('corollas');
    const flower:FlowerAnchor={id:'single-'+i,base:[0,0,0],direction:[0,0,1],diameter:1,opening:p.bloomOpening??flowerDefaultsV5.bloomOpening,
      tubeRatio:p.tubeRatio??1,rotation:i===1?Math.PI/5:0,tint:1,bud,corolla:true};
    corolla(mesh,flower,source,true);
    const b=bounds([mesh]),view=i<2?clusterViews[0]!:sideView;
    const width=i<2?Math.max(b.size[0],b.size[1])*1.04:b.size[0]*1.04;
    const height=i<2?width:b.size[2]*1.04;
    const center=i<2?b.center:[b.center[0],b.center[1],b.center[2]] as Vector;
    result.push({meshes:[mesh],center,width,height,depth:b.span,view,tile:12+i});
  }
  return result;
}
function clusterCard(mesh:FlowerMesh,template:ClusterTemplate,spray:SprayAnchor,variant:number,viewIndex:number){
  const view=clusterViews[viewIndex]!,right=rotate(view.right,spray.angle),up=rotate(view.up,spray.angle),normal=rotate(view.forward,spray.angle);
  const center=add(spray.base,rotate(template.center,spray.angle)),start=mesh.positions.length/3;
  for(let i=0;i<=1;i++)for(let j=0;j<=1;j++){
    const p=add(center,add(scale(right,(j-0.5)*template.span),scale(up,(i-0.5)*template.span)));
    mesh.positions.push(...p);mesh.normals.push(...normal);mesh.uvs.push(...bakedUV(variant*4+viewIndex,j,i));mesh.colors.push(1,1,1);
    mesh.weights.push(0.10+0.22*Math.max(0,Math.min(1,(p[1]-spray.base[1])/template.span)));
  }
  mesh.indices.push(start,start+1,start+2,start+1,start+3,start+2);
}
export function generateVegetationV6(recipe:TreeRecipe){
  const anchors:SprayAnchor[]=[];let ground=0;
  const woodAndLeaves=generateVegetationV4(recipe,{spray(base,angle,_radius,id,inner){anchors.push({base:[...base],angle,id,inner});},ground(offset){ground=offset;}});
  const p=recipe.parameters,stage=p.bloomStage??(p.ornamental?'bloom':'foliage'),mode=p.flowerModel??'hybrid';
  const hasFlowers=p.health!=='dead'&&stage!=='bare'&&stage!=='foliage'&&(p.flowerDensity??0.85)>0;
  const templates=hasFlowers?createClusterTemplates(recipe):[];
  const cards=batch('flowers'),corollas=batch('corollas'),stems=batch('pedicels');
  const flowerAnchors:FlowerAnchor[]=[];
  let clusterCount=0,corollaCount=0,bakedClusters=0;
  const useBake=mode==='baked'||mode==='hybrid'&&recipe.lod>0;
  const accepted:Vector[]=[];
  if(hasFlowers)for(const spray of anchors){
    const rng=createAssetRandom(deriveAssetSeed(recipe.seed,'v6-placement/'+spray.id));
    const chance=(p.flowerDensity??0.85)*(stage==='buds'?0.72:stage==='fading'?0.42:1)*(p.health==='dry'?0.6:1)*(spray.inner?0.55:0.92);
    if(rng()>=chance)continue;
    if(recipe.generatorVersion>=9){
      const distance=(p.clusterSpread??0.28)*(p.crownGap??0.30)*1.8;
      if(accepted.some(base=>Math.hypot(...sub(base,spray.base))<distance))continue;
      accepted.push(spray.base);
    }
    const variant=Math.floor(rng()*templates.length),template=templates[variant]!;
    clusterCount++;
    for(const local of template.flowers){
      const flower:FlowerAnchor={...local,id:spray.id+'/'+local.id,base:add(spray.base,rotate(local.base,spray.angle)),direction:rotate(local.direction,spray.angle)};
      flower.corolla=!useBake&&(mode==='corolla'||mode==='hybrid'&&rng()<(p.corollaFraction??0.15));
      flowerAnchors.push({...flower,base:sub(flower.base,[0,ground,0])});
      if(useBake)continue;
      pedicel(stems,spray.base,flower.base,flower.diameter);
      if(flower.corolla){corolla(corollas,flower,recipe);corollaCount++;}
      else individualCards(cards,flower,recipe,(tile,u,v)=>bakedUV(12+tile,u,v));
    }
    if(useBake){
      bakedClusters++;
      for(let view=0;view<(recipe.lod===2?2:3);view++)clusterCard(cards,template,spray,variant,view);
    }
  }
  const floralMeshes=[stems,cards,corollas].filter(m=>m.indices.length>0);
  for(const m of floralMeshes)for(let i=1;i<m.positions.length;i+=3)m.positions[i]=m.positions[i]!-ground;
  const focus=flowerAnchors.reduce<FlowerAnchor|undefined>((best,f)=>!best||dot(f.base,f.base)>dot(best.base,best.base)?f:best,undefined);
  return {meshes:[...woodAndLeaves,...floralMeshes],flowerStats:{flowerCount:flowerAnchors.length,clusterCount,corollaCount,bakedClusters},flowerAnchors,flowerFocus:focus?.base};
}
