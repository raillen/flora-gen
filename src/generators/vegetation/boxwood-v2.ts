import { createAssetRandom,deriveAssetSeed } from '../../model/assets/seed';
import { boxwoodDefaults } from '../../model/assets/shrub';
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
export function buildBoxwoodSkeleton(recipe:ShrubRecipe){
  const p=recipe.parameters,o=recipe.boxwood??boxwoodDefaults,random=createAssetRandom(deriveAssetSeed(recipe.seed,'boxwood-layout-v2')),branches:ShrubBranch[]=[],leaves:ShrubLeafAnchor[]=[];
  const phase=random()*Math.PI*2,rx=p.width*.5,rz=p.depth*.5;
  const clip=(v:Vec):Vec=>{const y=Math.max(p.height*.06,Math.min(p.height*.98,v[1])),maxRadius=Math.sqrt(Math.max(.08,1-((y/p.height-.49)/.56)**2));const r=Math.hypot(v[0]/rx,v[2]/rz),factor=Math.min(1,maxRadius/Math.max(r,.0001));return [v[0]*factor,y,v[2]*factor];};
  for(let i=0;i<p.stemCount;i++){
    const angle=phase+i*GOLDEN,root=radial(angle,rx*o.baseSpread*Math.sqrt((i+.5)/p.stemCount),0,rz*o.baseSpread*Math.sqrt((i+.5)/p.stemCount));
    const height=p.height*(.58+.34*((i+.5)/p.stemCount)+.05*(random()-.5)*p.irregularity),spread=.20+.48*(1-(i+.5)/p.stemCount);
    const end=clip(radial(angle,rx*spread,height,rz*spread)),radius=Math.min(p.height,p.width,p.depth)*.012*(.82+random()*.36);
    branches.push({id:'stem-'+i,parentId:null,attachment:0,curve:curveBetween(root,end,.14),radius,tipRadius:radius*.20,level:0});
  }
  for(let level=1;level<=o.branchLevels;level++){
    const parents=branches.filter(b=>b.level===level-1);
    for(const parent of parents){
      const rng=createAssetRandom(deriveAssetSeed(recipe.seed,parent.id+'-children')),count=level===1?5:level===2?3:2;
      for(let j=0;j<count;j++){
        const t=(level===1?.06:.20)+(level===1?.86:.72)*(j+.5)/count,start=sample(parent.curve,t),axis=tangent(parent.curve,t),basis=frame(axis),a=j*GOLDEN+rng()*.4;
        const side=add(scale(basis.right,Math.cos(a)),scale(basis.up,Math.sin(a))),angle=(o.branchAngle+(level===1?17:0))*Math.PI/180;
        const outward=unit([start[0]/rx,.24,start[2]/rz]);
        const direction=unit(add(add(scale(axis,Math.cos(angle)),scale(side,Math.sin(angle))),scale(outward,level===1?.66:.40)));
        const length=Math.min(p.height,p.width,p.depth)*(level===1?.36:level===2?.14:.075)*(.8+.4*rng())*(1+.25*p.irregularity*(rng()-.5));
        const end=clip(add(start,scale(direction,length)));
        if(Math.hypot(...sub(end,start))<length*.18)continue;
        const radius=woodRadius(parent.radius,parent.tipRadius,t)*.56;
        branches.push({id:parent.id+'-'+j,parentId:parent.id,attachment:t,curve:curveBetween(start,end,.13),radius,tipRadius:radius*.22,level});
      }
    }
  }
  for(const branch of branches){
    if(branch.level===0)continue;
    const rng=createAssetRandom(deriveAssetSeed(recipe.seed,branch.id+'-leaves')),length=Math.hypot(...sub(branch.curve[3],branch.curve[0]));
    const pairs=Math.max(2,Math.min(branch.level===1?5:8,Math.round(length/o.internode))),startPhase=rng()*Math.PI*2;
    for(let j=0;j<pairs;j++){
      const t=.30+.67*(j+.5)/pairs,position=sample(branch.curve,t),axis=tangent(branch.curve,t),basis=frame(axis),a=startPhase+j*Math.PI*.5;
      const present=rng(),sizeFactor=.78+.44*rng(),tint=.76+.42*rng();
      if(present>=p.density)continue;
      for(let sign=0;sign<2;sign++){
        const angle=a+sign*Math.PI,side=add(scale(basis.right,Math.cos(angle)),scale(basis.up,Math.sin(angle)));
        const direction=unit(add(scale(side,.91),scale(axis,.41))),normal=unit(cross(unit(cross(direction,[0,1,0])),direction));
        const safeNormal=Math.hypot(...normal)<.5?basis.up:normal;
        leaves.push({id:branch.id+'-leaf-'+j+'-'+sign,branchId:branch.id,attachment:t,position,direction,normal:safeNormal,length:p.leafSize*sizeFactor,width:p.leafSize*sizeFactor*o.leafWidthRatio,tint});
      }
    }
  }
  return {branches,leaves};
}
function vertex(mesh:PlantMesh,p:Vec,n:Vec,u:number,v:number,color:Vec,w:number){mesh.positions.push(...p);mesh.normals.push(...n);mesh.uvs.push(u,v);mesh.colors.push(...color);mesh.weights.push(w);}
function appendBoxLeaf(mesh:PlantMesh,anchor:ShrubLeafAnchor,color:Vec,curl:number,detail:number){
  const {position,direction,normal,length,width}=anchor,right=unit(cross(direction,normal)),up=unit(cross(right,direction)),base=mesh.positions.length/3;
  const surface=(t:number,u:number)=>add(position,add(scale(direction,t*length),add(scale(right,u*width*.5*Math.pow(Math.sin(Math.PI*t),.65)),scale(up,length*(curl*.16*Math.sin(Math.PI*t)-curl*.08*u*u*Math.sin(Math.PI*t))))));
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
export function generateBoxwoodV2(recipe:ShrubRecipe){
  const graph=buildBoxwoodSkeleton(recipe),p=recipe.parameters,o=recipe.boxwood??boxwoodDefaults,bark=plantMesh('bark'),foliage=plantMesh('foliage');
  const woodColor=linearColor('#8b7350'),leafColor=linearColor(p.leafColor);
  for(const branch of graph.branches){
    appendOrganicWood(bark,branch.curve,branch.radius,branch.tipRadius,branch.level===0?(recipe.lod===2?3:5):(recipe.lod===0?2:1),branch.level===0?(recipe.lod===2?4:6):4,{phase:branch.level,twist:.08,barkScale:5,flare:0,rootExposure:0,rootCount:0});
  }
  for(let i=0;i<bark.colors.length;i++)bark.colors[i]=bark.colors[i]!*woodColor[i%3]!;
  if(p.stage!=='bare')for(const [i,leaf] of graph.leaves.entries()){
    // Keep complete opposite pairs in lower LODs. This is sampling, not baked sprays yet.
    if(Math.floor(i/2)%(recipe.lod===0?1:recipe.lod===1?2:4)!==0)continue;
    appendBoxLeaf(foliage,leaf,scale(leafColor,leaf.tint),o.leafCurl,recipe.lod===0?2:1);
  }
  const meshes=[bark,foliage].filter(m=>m.indices.length);
  let low=Infinity;for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)low=Math.min(low,m.positions[i]!);
  for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)m.positions[i]=m.positions[i]!-low;
  return {meshes,graph};
}
