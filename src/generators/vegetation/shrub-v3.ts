import { createAssetRandom,deriveAssetSeed } from '../../model/assets/seed';
import { styleValue } from '../../model/assets/vegetation-style';
import { applyStyleGeometry } from './style-geometry';
import { refinedBranchCount,refinedAttachment,refinedLeafDetail,refinedLeafPigment,appendHydrangeaFloret,appendShrubPetiole,shrubFillTargets } from './shrub-refinement';
import { bakeShrubSprays } from './shrub-spray';
import type { SprayAtlas } from './shrub-spray';
import { boxwoodDefaults,supportsShrubSprays } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import { plantMesh,linearColor,add,scale,GOLDEN } from './cartoon-geometry';
import type { PlantMesh,Vec } from './cartoon-geometry';
import { appendOrganicWood,woodRadius } from './wood-v7';
import type { WoodCurve } from './wood-v7';
export interface ShrubBranch {id:string;parentId:string|null;attachment:number;curve:WoodCurve;radius:number;tipRadius:number;level:number}
export interface ShrubLeafAnchor {id:string;branchId:string;attachment:number;position:Vec;direction:Vec;normal:Vec;length:number;width:number;tint:number}
const sub=(a:Vec,b:Vec):Vec=>add(a,scale(b,-1));
const unit=(a:Vec):Vec=>scale(a,1/Math.max(1e-9,Math.hypot(...a)));
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix=(a:Vec,b:Vec,t:number)=>add(scale(a,1-t),scale(b,t));
const sample=(curve:WoodCurve,t:number):Vec=>{const k=1-t;return add(add(scale(curve[0],k*k*k),scale(curve[1],3*k*k*t)),add(scale(curve[2],3*k*t*t),scale(curve[3],t*t*t)));};
function tangent(curve:WoodCurve,t:number){return unit(sub(sample(curve,Math.min(1,t+.001)),sample(curve,Math.max(0,t-.001))));}
function frame(direction:Vec){const right=unit(cross(direction,Math.abs(direction[1])>.93?[1,0,0]:[0,1,0]));return {right,up:unit(cross(right,direction))};}
function radial(angle:number,rx:number,y:number,rz:number):Vec{return [Math.cos(angle)*rx,y,Math.sin(angle)*rz];}
function curveBetween(start:Vec,end:Vec,bend:number):WoodCurve{const delta=sub(end,start);return [start,add(mix(start,end,.33),[0,Math.hypot(...delta)*bend,0]),mix(start,end,.72),end];}
/** Explicit, deterministic graph. Envelope is a growth target, never rendered. */
export function buildShrubSkeletonV3(recipe:ShrubRecipe){
  const p=recipe.parameters,o=recipe.botany??boxwoodDefaults,random=createAssetRandom(deriveAssetSeed(recipe.seed,'shrub-layout-v3')),branches:ShrubBranch[]=[],leaves:ShrubLeafAnchor[]=[];
  const refinement=recipe.refinement,baseFill=refinement?.baseFill??0;
  const phase=random()*Math.PI*2,rx=p.width*.5,rz=p.depth*.5,hedge=p.type==='hedge',upright=p.type==='upright',creeping=p.type==='spreading',hydrangea=p.type==='hydrangea',azalea=p.type==='azalea';
  const clip=(v:Vec):Vec=>{
    const y=Math.max(p.height*.035,Math.min(p.height*.94,v[1])),normalized=y/p.height;
    if(hedge)return [Math.max(-rx*.91,Math.min(rx*.91,v[0])),y,Math.max(-rz*.91,Math.min(rz*.91,v[2]))];
    const limit=upright?.82+.16*Math.sin(normalized*Math.PI):creeping?Math.sqrt(Math.max(.08,1-((normalized-.24)/.75)**2)):Math.sqrt(Math.max(.08,1-((normalized-.49)/.56)**2));
    const r=Math.hypot(v[0]/rx,v[2]/rz),factor=Math.min(1,limit/Math.max(r,.0001));return [v[0]*factor,y,v[2]*factor];
  };
  for(let i=0;i<p.stemCount;i++){
    const angle=phase+i*GOLDEN,root:Vec=hedge?[(i/(p.stemCount-1)-.5)*p.width*.82,0,Math.sin(angle)*rz*o.baseSpread]:radial(angle,rx*o.baseSpread*Math.sqrt((i+.5)/p.stemCount),0,rz*o.baseSpread*Math.sqrt((i+.5)/p.stemCount));
    const height=p.height*((refinement?(creeping?.28:hydrangea?.68:upright?.80:.59):(creeping?.25:hydrangea?.68:upright?.74:.48))+(creeping?.38:.22)*((i+.5)/p.stemCount)+.09*(random()-.5)*p.irregularity),spread=creeping?.65+.24*random():upright?.15+.2*random():.25+.44*(1-(i+.5)/p.stemCount);
    const end=clip(hedge?[root[0]+Math.cos(angle)*rx*.09,height,Math.sin(angle)*rz*.45]:radial(angle,rx*spread,height,rz*spread)),radius=Math.min(p.height,p.width,p.depth)*(hydrangea?.016:.010)*(.82+random()*.36);
    branches.push({id:'stem-'+i,parentId:null,attachment:0,curve:curveBetween(root,end,creeping?.28:azalea?.2:.14),radius,tipRadius:radius*.20,level:0});
  }
  for(let level=1;level<=o.branchLevels;level++){
    const parents=branches.filter(b=>b.level===level-1);
    for(const parent of parents){
      const rng=createAssetRandom(deriveAssetSeed(recipe.seed,parent.id+'-children')),count=refinement?refinedBranchCount(p.type,level):level===1?(hydrangea?3:5):level===2?(hydrangea?2:3):2;
      for(let j=0;j<count;j++){
        const t=refinement?refinedAttachment(level,j,count,baseFill):(level===1?.06:.20)+(level===1?.86:.72)*(j+.5)/count,start=sample(parent.curve,t),axis=tangent(parent.curve,t),basis=frame(axis),a=j*GOLDEN+rng()*.4;
        const side=add(scale(basis.right,Math.cos(a)),scale(basis.up,Math.sin(a))),angle=(o.branchAngle+(level===1?17:0))*Math.PI/180;
        const outward=unit([hedge?Math.cos(a):start[0]/rx,creeping?.04:upright?.7:.24,start[2]/rz]);
        const rawDirection=add(add(scale(axis,Math.cos(angle)),scale(side,Math.sin(angle))),scale(outward,level===1?.66:.40));
        const direction=unit(refinement&&level===1?add(rawDirection,scale([outward[0],-.48,outward[2]],baseFill*(1-t))):rawDirection);
        const length=(creeping?Math.min(p.width,p.depth)*.66:Math.min(p.height,p.width,p.depth))*(refinement?(level===1?(hydrangea?.35:.43)+baseFill*.09*(1-t):level===2?.18:.10):(level===1?(hydrangea?.30:.36):level===2?.14:.075))*(.8+.4*rng())*(1+.25*p.irregularity*(rng()-.5));
        const end=clip(add(start,scale(direction,length)));
        if(Math.hypot(...sub(end,start))<length*.18)continue;
        const radius=woodRadius(parent.radius,parent.tipRadius,t)*.56;
        branches.push({id:parent.id+'-'+j,parentId:parent.id,attachment:t,curve:curveBetween(start,end,.13),radius,tipRadius:radius*.22,level});
      }
    }
  }
  // Fill uncovered envelope sectors with real attached shoots, never solid canopy volumes.
  if(refinement&&refinement.crownFill>0){
    const eligible=branches.filter(branch=>branch.level<o.branchLevels);
    const occupied=branches.map(branch=>branch.curve[3]);
    const dimension=Math.min(p.height,p.width,p.depth);
    const maxDistance=Math.max(dimension*.43,p.type==='spreading'?p.height*.76:0);
    const separation=Math.max(p.leafSize*1.12,dimension*.13);
    const targets=shrubFillTargets(recipe,phase);
    for(const [index,target] of targets.entries()){
      if(occupied.some(point=>Math.hypot(...sub(point,target))<separation))continue;
      let nearest:ShrubBranch|undefined,attachment=0,distance=Infinity;
      for(const parent of eligible)for(const t of [.22,.43,.64,.83]){
        const delta=Math.hypot(...sub(sample(parent.curve,t),target));
        if(delta<distance){nearest=parent;distance=delta;attachment=t;}
      }
      if(!nearest||distance>maxDistance||distance<separation*.55)continue;
      const start=sample(nearest.curve,attachment),end=clip(target);
      if(Math.hypot(...sub(end,start))<separation*.45)continue;
      const radius=woodRadius(nearest.radius,nearest.tipRadius,attachment)*.38;
      branches.push({id:'fill-'+index,parentId:nearest.id,attachment,curve:curveBetween(start,end,.08),radius,tipRadius:radius*.20,level:nearest.level+1});
      occupied.push(end);
    }
  }
  for(const branch of branches){
    if(branch.level===0)continue;
    const rng=createAssetRandom(deriveAssetSeed(recipe.seed,branch.id+'-leaves')),length=Math.hypot(...sub(branch.curve[3],branch.curve[0]));
    const pairs=Math.max(1,Math.min(hydrangea?3:branch.level===1?(refinement?7:5):8,Math.round(length/o.internode))),startPhase=rng()*Math.PI*2;
    for(let j=0;j<pairs;j++){
      const t=refinement?(azalea?.37:.12)+(azalea?.60:.84)*(j+.5)/pairs:(azalea?.51:.20)+(azalea?.46:.77)*(j+.5)/pairs,position=sample(branch.curve,t),axis=tangent(branch.curve,t),basis=frame(axis),a=startPhase+j*(azalea?GOLDEN:Math.PI*.5);
      const present=rng(),sizeFactor=.78+.44*rng(),tint=.76+.42*rng();
      if(present>=p.density)continue;
      for(let sign=0;sign<(azalea?1:2);sign++){
        const angle=a+sign*Math.PI,side=add(scale(basis.right,Math.cos(angle)),scale(basis.up,Math.sin(angle)));
        const direction=unit(add(add(scale(side,.91),scale(axis,.41)),refinement?[0,-.12*(1-position[1]/p.height),0]:[0,0,0])),normal=unit(cross(unit(cross(direction,[0,1,0])),direction));
        const safeNormal=Math.hypot(...normal)<.5?basis.up:normal;
        leaves.push({id:branch.id+'-leaf-'+j+'-'+sign,branchId:branch.id,attachment:t,position,direction,normal:safeNormal,length:p.leafSize*sizeFactor*(refinement&&branch.level===1?1.12:1),width:p.leafSize*sizeFactor*o.leafWidthRatio*(refinement&&branch.level===1?1.12:1),tint:refinement?refinedLeafPigment(tint,position,p.height):tint});
      }
    }
  }
  return {branches,leaves};
}
function vertex(mesh:PlantMesh,p:Vec,n:Vec,u:number,v:number,color:Vec,w:number){mesh.positions.push(...p);mesh.normals.push(...n);mesh.uvs.push(u,v);mesh.colors.push(...color);mesh.weights.push(w);}
function appendBotanicalLeaf(mesh:PlantMesh,anchor:ShrubLeafAnchor,color:Vec,curl:number,detail:number,serrated=false){
  const {position,direction,normal,length,width}=anchor,right=unit(cross(direction,normal)),up=unit(cross(right,direction)),base=mesh.positions.length/3;
  const surface=(t:number,u:number)=>add(position,add(scale(direction,t*length),add(scale(right,u*width*.5*Math.pow(Math.sin(Math.PI*t),.65)*(serrated?1-.18*(1-Math.cos(t*Math.PI*20))*.5:1)),scale(up,length*(curl*.16*Math.sin(Math.PI*t)-curl*.08*u*u*Math.sin(Math.PI*t))))));
  vertex(mesh,position,up,.5,0,scale(color,.78),0);
  for(let i=1;i<=detail;i++){
    const t=.08+.84*i/(detail+1);
    for(const u of [-1,0,1]){
      const d=.001,n=unit(cross(sub(surface(t+d,u),surface(t-d,u)),sub(surface(t,u+d),surface(t,u-d))));
      const facing=n[0]*up[0]+n[1]*up[1]+n[2]*up[2]>=0?n:scale(n,-1);
      vertex(mesh,surface(t,u),facing,(u+1)/2,t,scale(color,(u===0?.94:1.05)*( .88+.12*t)),t*.8);
    }
  }
  const tip=mesh.positions.length/3;vertex(mesh,surface(1,0),up,.5,1,color,.8);
  mesh.indices.push(base,base+2,base+1,base,base+3,base+2);
  for(let i=0;i<detail-1;i++)for(let j=0;j<2;j++){const a=base+1+i*3+j,b=a+3;mesh.indices.push(a,a+1,b,a+1,b+1,b);}
  const last=tip-3;mesh.indices.push(last,last+1,tip,last+1,last+2,tip);
}

function appendDetailedShrubLeaf(mesh:PlantMesh,anchor:ShrubLeafAnchor,color:Vec,recipe:ShrubRecipe,detail:number){
  const options=recipe.botany??boxwoodDefaults,hydrangea=recipe.parameters.type==='hydrangea';
  if(!recipe.refinement){appendBotanicalLeaf(mesh,anchor,color,options.leafCurl,detail,hydrangea);return;}
  const stemLength=anchor.length*(hydrangea?.19:.09),position=appendShrubPetiole(mesh,anchor.position,anchor.direction,anchor.normal,stemLength,anchor.width,color);
  appendBotanicalLeaf(mesh,{...anchor,position,length:anchor.length-stemLength},color,options.leafCurl,detail,hydrangea);
}

/** A two-triangle card follows the leaf's actual orientation. Alpha silhouette is supplied by the renderer. */
function appendLeafCard(mesh:PlantMesh,anchor:ShrubLeafAnchor,color:Vec){
  const {position,direction,normal,length,width}=anchor,right=unit(cross(direction,normal)),base=mesh.positions.length/3;
  for(const [t,u] of [[0,-1],[0,1],[1,1],[1,-1]] as const)vertex(mesh,add(position,add(scale(direction,length*t),scale(right,u*width*.52))),normal,(u+1)/2,t,color,t*.7);
  mesh.indices.push(base,base+1,base+2,base,base+2,base+3);
}
function appendDiamondLeaf(mesh:PlantMesh,anchor:ShrubLeafAnchor,color:Vec){
  const {position,direction,normal,length,width}=anchor,right=unit(cross(direction,normal)),base=mesh.positions.length/3;
  for(const [t,u] of [[0,0],[.45,-1],[1,0],[.45,1],[.45,0]] as const){
    const ridge=u===0&&t===.45?length*.09:0;
    vertex(mesh,add(position,add(scale(direction,length*t),add(scale(right,width*.5*u),scale(normal,ridge)))),normal,(u+1)/2,t,color,t*.65);
  }
  mesh.indices.push(base,base+4,base+1,base+1,base+4,base+2,base+2,base+4,base+3,base+3,base+4,base);
}
/** Corollas are open surfaces: a narrow tube opens into lobed petals, not a solid floral sphere. */
function appendCorolla(mesh:PlantMesh,center:Vec,axis:Vec,diameter:number,color:Vec,lobes:number,tube:boolean,detail:number){
  const n=unit(axis),basis=frame(n),segments=lobes*detail,base=mesh.positions.length/3;
  const rings=tube?[[.075,0],[.16,.24],[.32,.48],[.5,.58]]:[[.06,0],[.27,.045],[.50,.12]];
  for(let ring=0;ring<rings.length;ring++)for(let i=0;i<=segments;i++){
    const a=(i%segments)*Math.PI*2/segments,radialDirection=add(scale(basis.right,Math.cos(a)),scale(basis.up,Math.sin(a)));
    const outer=ring===rings.length-1,petal=outer?.79+.21*Math.cos(a*lobes):1;
    const [radius,height]=rings[ring]!;
    const pos=add(center,add(scale(n,diameter*(height+(outer?.035*Math.cos(a*lobes):0))),scale(radialDirection,diameter*radius*petal)));
    const normal=unit(add(scale(n,outer?.92:.5),scale(radialDirection,outer?.32:-.65)));
    vertex(mesh,pos,normal,i/segments,ring/(rings.length-1),scale(color,.68+.32*ring/(rings.length-1)),ring/(rings.length-1)*.45);
  }
  for(let ring=0;ring<rings.length-1;ring++)for(let i=0;i<segments;i++){const a=base+ring*(segments+1)+i,b=a+segments+1;mesh.indices.push(a,a+1,b,a+1,b+1,b);}
}
function appendFlowerStem(mesh:PlantMesh,start:Vec,end:Vec,radius:number){
  appendOrganicWood(mesh,curveBetween(start,end,.04),radius,radius*.55,1,3,{phase:0,twist:0,barkScale:5,flare:0,rootExposure:0,rootCount:0});
}
function addFlowerClusters(recipe:ShrubRecipe,branches:ShrubBranch[],bark:PlantMesh,flowers:PlantMesh){
  const p=recipe.parameters;if(p.stage!=='bloom'||p.flowerDensity===0)return;
  const hydrangea=p.type==='hydrangea',color=linearColor(p.flowerColor),simple=recipe.style==='low-poly'||recipe.style==='retro-ps1'||recipe.style==='voxel';
  const candidates=branches.filter(b=>b.level===(hydrangea?0:1));
  const selected=candidates.filter(b=>createAssetRandom(deriveAssetSeed(recipe.seed,b.id+'-flower'))()<p.flowerDensity);
  const step=recipe.lod===0?1:recipe.lod===1?2:3;
  for(const [i,branch] of selected.entries()){
    if(i%step!==0)continue;
    const rng=createAssetRandom(deriveAssetSeed(recipe.seed,branch.id+'-corolla')),start=branch.curve[3],axis=unit(add(tangent(branch.curve,1),[0,1.2,0]));
    const center=add(start,scale(axis,p.flowerSize*(hydrangea?.28:.20)));
    appendFlowerStem(bark,start,center,Math.max(.0006,branch.tipRadius*.65));
    if(!hydrangea){appendCorolla(flowers,center,axis,p.flowerSize*(.85+.3*rng()),color,5,true,simple?2:recipe.refinement?.detail==='adaptive'?3:4);continue;}
    const basis=frame(axis),count=recipe.lod===0?(simple?10:recipe.refinement?.detail==='adaptive'?22:26):recipe.lod===1?9:5;
    for(let j=0;j<count;j++){
      const y=(j+.5)/count,a=j*GOLDEN,rad=Math.sqrt(1-y*y),dir=unit(add(scale(axis,y),add(scale(basis.right,rad*Math.cos(a)),scale(basis.up,rad*Math.sin(a)))));
      const end=add(center,scale(dir,p.flowerSize*.40)),tint=.82+.24*rng();
      appendFlowerStem(bark,center,end,Math.max(.0005,p.flowerSize*.004));
      if(recipe.refinement)appendHydrangeaFloret(flowers,end,dir,p.flowerSize*(simple?.30:.27),scale(color,tint),rng()*Math.PI/2,recipe.refinement.detail==='high'&&!simple&&recipe.lod===0);
      else appendCorolla(flowers,end,dir,p.flowerSize*(simple?.29:.24),scale(color,tint),4,false,simple?2:3);
    }
  }
}

/** At distance keep the support skeleton and project its fine branches and leaves together. */
function generateHybridShrub(recipe:ShrubRecipe,graph:ReturnType<typeof buildShrubSkeletonV3>){
  const p=recipe.parameters,bark=plantMesh('bark'),flowers=plantMesh('flowers');
  const woodColor=linearColor(p.type==='hydrangea'?'#7e8350':'#8b7350'),leafColor=linearColor(p.leafColor);
  const groups=new Map<string,{axis:Vec;parts:PlantMesh[];wood:PlantMesh;leaves:PlantMesh;flowers:PlantMesh;branches:ShrubBranch[]}>(),owners=new Map<string,string>(),retained:ShrubBranch[]=[];
  const groupLevel=recipe.lod===1?1:0;
  const supportLevel=recipe.lod===1?1:0;
  for(const branch of graph.branches){
    const owner=branch.level<=groupLevel?branch.id:owners.get(branch.parentId!)??branch.id;owners.set(branch.id,owner);
    if(!groups.has(owner)){
      const wood=plantMesh('bark'),leaves=plantMesh('foliage'),flowers=plantMesh('flowers');
      groups.set(owner,{axis:sub(branch.curve[3],branch.curve[0]),parts:[wood,leaves,flowers],wood,leaves,flowers,branches:[]});
    }
    groups.get(owner)!.branches.push(branch);
    const keep=branch.level<=supportLevel;
    if(keep)retained.push(branch);
    const target=keep?bark:groups.get(owner)!.wood;
    const start=target.colors.length;
    appendOrganicWood(target,branch.curve,branch.radius,branch.tipRadius,keep?2:1,4,{phase:branch.level,twist:.06,barkScale:5,flare:0,rootExposure:0,rootCount:0});
    if(!keep)for(let i=start;i<target.colors.length;i++)target.colors[i]=target.colors[i]!*woodColor[i%3]!;
  }
  for(const leaf of graph.leaves){
    const owner=owners.get(leaf.branchId);if(!owner)continue;
    appendDetailedShrubLeaf(groups.get(owner)!.leaves,leaf,scale(leafColor,leaf.tint),recipe,p.type==='hydrangea'?4:2);
  }
  if(recipe.lod===2){
    // Project the complete inflorescences into the same stem atlas. This also preserves the thin pedicels.
    for(const group of groups.values()){
      const start=group.wood.colors.length;
      addFlowerClusters({...recipe,lod:0},group.branches,group.wood,group.flowers);
      for(let i=start;i<group.wood.colors.length;i++)group.wood.colors[i]=group.wood.colors[i]!*woodColor[i%3]!;
    }
  }else addFlowerClusters(recipe,retained,bark,flowers);
  for(let i=0;i<bark.colors.length;i++)bark.colors[i]=bark.colors[i]!*woodColor[i%3]!;
  const retro=recipe.style==='retro-ps1',painted=recipe.style==='hand-painted';
  const baked=bakeShrubSprays([...groups.values()],{tileSize:retro?styleValue(recipe.style,recipe.styleOptions,'textureSize',64):recipe.lod===1||p.stage==='bloom'?128:64,
    paletteSteps:retro?styleValue(recipe.style,recipe.styleOptions,'paletteSteps',12):undefined,
    brushStrength:painted?styleValue(recipe.style,recipe.styleOptions,'brushStrength',.55):undefined,
    brushScale:painted?styleValue(recipe.style,recipe.styleOptions,'brushScale',3):undefined});
  const meshes=[bark,...(baked?[baked.mesh]:[]),flowers].filter(mesh=>mesh.indices.length);
  // Ground alignment is based on retained wood, not the padded corners of an alpha card.
  let ground=Infinity;for(let i=1;i<bark.positions.length;i+=3)ground=Math.min(ground,bark.positions[i]!);
  for(const mesh of meshes)for(let i=1;i<mesh.positions.length;i+=3)mesh.positions[i]=mesh.positions[i]!-ground;
  return {meshes,graph,retainedBranches:retained.length,sprayAtlas:baked?.atlas};
}

export function generateBotanicalShrubV3(recipe:ShrubRecipe):{meshes:PlantMesh[];graph:ReturnType<typeof buildShrubSkeletonV3>;retainedBranches:number;sprayAtlas?:SprayAtlas}{
  if(recipe.foliageMode==='hybrid'&&recipe.lod>0&&recipe.parameters.stage!=='bare'&&recipe.parameters.density>0&&supportsShrubSprays(recipe.style))return generateHybridShrub(recipe,buildShrubSkeletonV3(recipe));
  const graph=buildShrubSkeletonV3(recipe),p=recipe.parameters,o=recipe.botany??boxwoodDefaults,bark=plantMesh('bark'),foliage=plantMesh('foliage'),flowers=plantMesh('flowers');
  const style=recipe.style,cartoon=style==='cartoon',low=style==='low-poly',cards=style==='hand-painted'||style==='retro-ps1';
  const detail=cartoon?styleValue(style,recipe.styleOptions,'detail',14):low?styleValue(style,recipe.styleOptions,'facets',5):6;
  const woodColor=linearColor(p.type==='hydrangea'?'#7e8350':'#8b7350'),leafColor=linearColor(p.leafColor);
  // LOD prunes a complete subtree; leaves of removed twigs are not left hanging in space.
  const retained=new Set<string>(),branches:ShrubBranch[]=[];
  for(const branch of graph.branches){
    if(branch.parentId&&!retained.has(branch.parentId))continue;
    const rng=createAssetRandom(deriveAssetSeed(recipe.seed,branch.id+'-lod')),threshold=recipe.lod===0?1:recipe.lod===1?(branch.level>=3?.38:.88):(branch.level>=2?.22:.65);
    if(branch.level>0&&rng()>threshold)continue;
    retained.add(branch.id);branches.push(branch);
    const vertexStart=bark.positions.length;
    const sides=branch.level===0?Math.max(4,Math.min(10,Math.round(detail*.65))):low?3:cartoon?5:recipe.refinement?.detail==='adaptive'&&branch.level>=2?3:4;
    appendOrganicWood(bark,branch.curve,branch.radius*(cartoon?1.22:1),branch.tipRadius,branch.level===0?(recipe.lod===0?4:2):recipe.lod===0&&branch.level===1?2:1,sides,{phase:branch.level,twist:.06,barkScale:5,flare:0,rootExposure:0,rootCount:0});
    if(style==='retro-ps1'){
      // Bound the quantization by twig thickness to avoid deleting the supports of leaf cards.
      const step=Math.min(Math.max(p.height,p.width,p.depth)/styleValue(style,recipe.styleOptions,'vertexGrid',48),branch.tipRadius*.40);
      for(let index=vertexStart;index<bark.positions.length;index++)bark.positions[index]=Math.round(bark.positions[index]!/step)*step;
    }
  }
  if(p.stage!=='bare')for(const leaf of graph.leaves){
    if(!retained.has(leaf.branchId))continue;
    const pairId=leaf.id.slice(0,leaf.id.lastIndexOf('-')),rng=createAssetRandom(deriveAssetSeed(recipe.seed,pairId+'-representation'));
    const coverage=cartoon?styleValue(style,recipe.styleOptions,'leafCoverage',1):low?.62:style==='toon'?.72:cards?.82:1;
    if(rng()>Math.min(1,coverage)*(recipe.lod===0?1:recipe.lod===1?.66:.42))continue;
    const enlargement=cartoon?1.30+.2*coverage:low?1.45:style==='toon'?1.30:cards?1.15:1;
    const anchor={...leaf,length:leaf.length*enlargement,width:leaf.width*enlargement*(cartoon?1.18:1)};
    const color=scale(leafColor,leaf.tint);
    if(cards)appendLeafCard(foliage,anchor,color);
    else if(low||style==='voxel')appendDiamondLeaf(foliage,anchor,color);
    else if(recipe.refinement)appendDetailedShrubLeaf(foliage,anchor,color,recipe,refinedLeafDetail(recipe,anchor.length,detail));
    else appendBotanicalLeaf(foliage,anchor,color,o.leafCurl,recipe.lod!==0?1:p.type==='hydrangea'?8:cartoon?Math.max(2,Math.round(detail/5)):style==='toon'?2:3,p.type==='hydrangea');
  }
  addFlowerClusters(recipe,branches,bark,flowers);
  for(let i=0;i<bark.colors.length;i++)bark.colors[i]=bark.colors[i]!*woodColor[i%3]!;
  let meshes=[bark,foliage,flowers].filter(m=>m.indices.length);
  // Retro keeps cutout leaf cards intact; quantization applies to wood only.
  if(style==='retro-ps1'){
    const steps=styleValue(style,recipe.styleOptions,'paletteSteps',12);
    for(const mesh of meshes)mesh.colors=mesh.colors.map(value=>Math.pow(Math.round(Math.pow(Math.max(0,Math.min(1,value)),1/2.2)*(steps-1))/(steps-1),2.2));
    meshes=meshes.map(m=>m.name==='bark'?applyStyleGeometry([m],'low-poly',{variation:.10},recipe.lod)[0]!:m);
  }
  else meshes=applyStyleGeometry(meshes,style,recipe.styleOptions,recipe.lod);
  let lowY=Infinity;for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)lowY=Math.min(lowY,m.positions[i]!);
  for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)m.positions[i]=m.positions[i]!-lowY;
  return {meshes,graph,retainedBranches:branches.length};
}
