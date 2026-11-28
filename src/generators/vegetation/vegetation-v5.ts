import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { flowerDefaultsV5 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import { generateVegetationV4 } from './vegetation-v4';

export type Vector = [number,number,number];
export type ReadVector = readonly [number,number,number];
export interface FlowerMesh {
  name:'flowers'|'corollas'|'pedicels';
  positions:number[]; normals:number[]; uvs:number[]; colors:number[]; weights:number[]; indices:number[];
}
export interface SprayAnchor { base:Vector; angle:number; id:string; inner:boolean; }
export interface FlowerAnchor { id:string; base:Vector; direction:Vector; diameter:number; opening:number; tubeRatio:number; rotation:number; tint:number; bud:boolean; corolla:boolean; }
const TAU=Math.PI*2,GOLDEN=Math.PI*(3-Math.sqrt(5));
const add=(a:ReadVector,b:ReadVector):Vector=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:ReadVector,b:ReadVector):Vector=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(a:ReadVector,s:number):Vector=>[a[0]*s,a[1]*s,a[2]*s];
const cross=(a:ReadVector,b:ReadVector):Vector=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:ReadVector):Vector=>scale(a,1/Math.max(1e-12,Math.hypot(...a)));
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const mix=(a:ReadVector,b:ReadVector,t:number):Vector=>add(scale(a,1-t),scale(b,t));
export function batch(name:FlowerMesh['name']):FlowerMesh{return {name,positions:[],normals:[],uvs:[],colors:[],weights:[],indices:[]};}
function vertex(mesh:FlowerMesh,position:Vector,normal:Vector,u:number,v:number,color:Vector,weight:number){
  const index=mesh.positions.length/3;mesh.positions.push(...position);mesh.normals.push(...normal);mesh.uvs.push(u,v);mesh.colors.push(...color);mesh.weights.push(weight);return index;
}
function basis(direction:Vector,rotation=0){
  const z=unit(direction),x0=unit(cross(Math.abs(z[1])>0.96?[1,0,0]:[0,1,0],z)),y0=cross(z,x0);
  return {z,x:add(scale(x0,Math.cos(rotation)),scale(y0,Math.sin(rotation))),y:add(scale(x0,-Math.sin(rotation)),scale(y0,Math.cos(rotation)))};
}
function world(base:Vector,frame:ReturnType<typeof basis>,x:number,y:number,z:number):Vector{
  return add(base,add(scale(frame.x,x),add(scale(frame.y,y),scale(frame.z,z))));
}
function grid(mesh:FlowerMesh,start:number,rows:number,columns:number){
  for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
    const a=start+row*(columns+1)+column,b=a+columns+1;mesh.indices.push(a,a+1,b,a+1,b+1,b);
  }
}
const palettes={
  'ipe-yellow':[[0.72,0.26,0.018],[0.97,0.64,0.07],[1,0.86,0.24]],
  'ipe-pink':[[0.36,0.035,0.105],[0.79,0.26,0.44],[1,0.64,0.80]],
  'ipe-purple':[[0.20,0.028,0.24],[0.49,0.12,0.59],[0.87,0.45,0.90]],
  'ipe-white':[[0.49,0.38,0.23],[0.86,0.80,0.64],[1,0.97,0.87]]
} as const;
export function corolla(mesh:FlowerMesh,flower:FlowerAnchor,recipe:TreeRecipe,bakeDetail=false){
  const {diameter,opening,tubeRatio,rotation,tint,bud}=flower,frame=basis(flower.direction,rotation);
  const v6=recipe.generatorVersion===6;
  const segments=v6&&bakeDetail?40:recipe.lod===0?20:10,rings=v6&&bakeDetail?8:recipe.lod===0?(v6?5:4):3,baseRadius=diameter*0.5;
  const length=diameter*0.90*tubeRatio*(bud?0.72:1);
  const palette=palettes[recipe.parameters.ornamental??'ipe-pink'];
  const ruffle=recipe.parameters.petalRuffle??flowerDefaultsV5.petalRuffle;
  function point(t:number,a:number){
    const rim=Math.pow(t,3.5);
    const profile=bud?0.20+0.20*Math.sin(Math.PI*t)-0.18*Math.pow(t,7):0.14+0.15*t+opening*0.75*Math.pow(t,2.9);
    const lobe=bud?1:1+rim*(0.14*Math.cos(5*a)+ruffle*0.25*Math.sin(11*a));
    const radius=baseRadius*profile*lobe;
    const z=length*t+baseRadius*rim*(bud?0:0.13*Math.cos(5*a)+ruffle*0.4*Math.sin(9*a));
    return world(flower.base,frame,radius*Math.cos(a),radius*Math.sin(a),z);
  }
  const start=mesh.positions.length/3;
  for(let i=0;i<=rings;i++)for(let j=0;j<=segments;j++){
    const t=i/rings,a=TAU*j/segments;
    const normal=unit(cross(sub(point(t,a+0.001),point(t,a-0.001)),sub(point(Math.min(1,t+0.001),a),point(Math.max(0,t-0.001),a))));
    const pigment=v6?1-0.055*Math.pow(Math.abs(Math.sin(10*a+0.35*t)),5)*(1-t*0.45)+0.025*Math.sin(a*7+t*11):1;
    const color=scale(t<0.5?mix(palette[0],palette[1],t*2):mix(palette[1],palette[2],(t-0.5)*2),tint*(0.94+0.06*Math.cos(5*a))*pigment);
    vertex(mesh,point(t,a),normal,j/segments,t,color,t*t*0.42);
  }
  grid(mesh,start,rings,segments);
  if(v6){
    // The throat ends at the receptacle; it must not be a see-through hole.
    const color=scale(palette[0],tint*0.62),center=vertex(mesh,flower.base,frame.z,0.5,0.5,color,0);
    for(let j=0;j<segments;j++)vertex(mesh,point(0,TAU*j/segments),frame.z,0.5+0.48*Math.cos(TAU*j/segments),0.5+0.48*Math.sin(TAU*j/segments),color,0);
    for(let j=0;j<segments;j++)mesh.indices.push(center,center+1+j,center+1+(j+1)%segments);
  }
  // The trumpet mouth is intentionally open and double sided. A bud has a tiny closed tip.
  if(bud){
    const tip=vertex(mesh,world(flower.base,frame,0,0,length*1.015),frame.z,0.5,1,scale(palette[1],tint),0.42);
    for(let j=0;j<segments;j++){const i=start+rings*(segments+1)+j;mesh.indices.push(i,i+1,tip);}
  }
}
function cardUV(tile:number,u:number,v:number):[number,number]{
  return [(tile%2+0.025+u*0.95)/2,1-(Math.floor(tile/2)+0.975-v*0.95)/2];
}
export function individualCards(mesh:FlowerMesh,flower:FlowerAnchor,recipe:TreeRecipe,uvFor=cardUV){
  const frame=basis(flower.direction,flower.rotation),diameter=flower.diameter,width=diameter*(flower.bud?0.42:flower.opening),length=diameter*0.90*flower.tubeRatio*(flower.bud?0.72:1);
  const bend=recipe.parameters.cardBend??flowerDefaultsV5.cardBend;
  const color:Vector=[flower.tint,flower.tint,flower.tint];
  const planeCount=2,subdivisions=recipe.lod===0?2:1;
  for(let plane=0;plane<planeCount;plane++){
    const start=mesh.positions.length/3,axis=plane===0?frame.x:frame.y,normal=unit(cross(axis,frame.z));
    for(let i=0;i<=subdivisions;i++)for(let j=0;j<=subdivisions;j++){
      const u=j/subdivisions,v=i/subdivisions,w=(u-0.5)*width;
      const p=add(add(flower.base,scale(frame.z,length*v)),add(scale(axis,w),scale(normal,diameter*bend*Math.sin(Math.PI*v)*(1-Math.abs(2*u-1)))));
      const uv=uvFor(flower.bud?3:2,u,v);
      const du=diameter*bend*Math.sin(Math.PI*v)*(u<0.5?2:u>0.5?-2:0);
      const dv=diameter*bend*Math.PI*Math.cos(Math.PI*v)*(1-Math.abs(2*u-1));
      const curvedNormal=unit(cross(add(scale(axis,width),scale(normal,du)),add(scale(frame.z,length),scale(normal,dv))));
      vertex(mesh,p,curvedNormal,...uv,color,v*v*0.42);
    }
    grid(mesh,start,subdivisions,subdivisions);
  }
  // A separate shallow mouth card supplies the front view, not another full spray.
  if(!flower.bud&&recipe.lod!==2){
    const start=mesh.positions.length/3;
    for(let i=0;i<=subdivisions;i++)for(let j=0;j<=subdivisions;j++){
      const u=j/subdivisions,v=i/subdivisions,x=(u-0.5)*width,y=(v-0.5)*width;
      const cup=diameter*bend*(x*x+y*y)/Math.max(width*width*0.5,1e-8);
      const slope=diameter*bend*2/Math.max(width*width*0.5,1e-8);
      const curvedNormal=unit(add(frame.z,add(scale(frame.x,-x*slope),scale(frame.y,-y*slope))));
      const uv=uvFor(flower.rotation>Math.PI?1:0,u,v);vertex(mesh,world(flower.base,frame,x,y,length+cup),curvedNormal,...uv,color,0.42);
    }
    grid(mesh,start,subdivisions,subdivisions);
  }
}
export function pedicel(mesh:FlowerMesh,from:Vector,to:Vector,diameter:number){
  const frame=basis(sub(to,from)),start=mesh.positions.length/3,radius=diameter*0.032;
  const color:Vector=[0.22,0.24,0.065];
  for(let row=0;row<=1;row++)for(let side=0;side<=4;side++){
    const angle=side*TAU/4,normal=add(scale(frame.x,Math.cos(angle)),scale(frame.y,Math.sin(angle)));
    vertex(mesh,add(row?to:from,scale(normal,radius*(row?0.66:1))),normal,side/4,row,color,0);
  }
  grid(mesh,start,1,4);
}
export function planCluster(recipe:TreeRecipe,anchor:SprayAnchor,force=false):FlowerAnchor[]{
  const p=recipe.parameters,options={...flowerDefaultsV5,...p},stage=p.bloomStage??(p.ornamental?'bloom':'foliage');
  if(p.health==='dead'||stage==='bare'||stage==='foliage')return [];
  const random=createAssetRandom(deriveAssetSeed(recipe.seed,'v5-cluster/'+anchor.id));
  const stageDensity=stage==='buds'?0.72:stage==='fading'?0.42:1;
  const occupancy=(p.flowerDensity??0.85)*stageDensity*(p.health==='dry'?0.6:1)*(anchor.inner?0.55:0.92);
  if(random()>=occupancy&&!force)return [];
  const result:FlowerAnchor[]=[];
  const count=options.flowersPerCluster,spread=options.clusterSpread*(p.form==='shrub'?0.7:1);
  const outward=unit([Math.cos(anchor.angle),0.52,Math.sin(anchor.angle)]),frame=basis(outward,random()*TAU);
  const limit=recipe.lod===0?count:recipe.lod===1?Math.ceil(count*0.65):Math.ceil(count*0.30);
  for(let i=0;i<limit;i++){
    const rng=createAssetRandom(deriveAssetSeed(recipe.seed,'v5-flower/'+anchor.id+'/'+i));
    // Use the full-count denominator so changing representation does not move a flower.
    const fraction=(i+0.5)/count,azimuth=i*GOLDEN+rng()*0.4,radius=spread*Math.sqrt(fraction)*(0.8+0.2*rng());
    const depth=spread*options.clusterDepth*(0.28+0.70*rng());
    const offset=add(add(scale(frame.x,Math.cos(azimuth)*radius),scale(frame.y,Math.sin(azimuth)*radius)),scale(outward,depth));
    const base=add(anchor.base,offset),direction=unit(add(unit(offset),[0,0.35+0.4*rng(),0]));
    const bud=stage==='buds'?rng()<0.85:stage==='fading'?rng()<0.05:rng()<0.12;
    const diameter=options.flowerDiameter*(p.flowerScale??1)*(0.77+rng()*0.45)*(p.form==='shrub'?0.78:1)*(bud?0.70:1);
    const opening=clamp(options.bloomOpening*(0.82+0.33*rng())*(stage==='fading'?0.79:1),0.15,1.2);
    const rotation=rng()*TAU,tint=0.82+rng()*0.18,choice=rng();
    const real=options.flowerModel==='corolla'||(options.flowerModel==='hybrid'&&recipe.lod===0&&choice<0.32);
    result.push({id:anchor.id+'/'+i,base,direction,diameter,opening,tubeRatio:options.tubeRatio,rotation,tint,bud,corolla:real});
  }
  return result;
}

export function generateVegetationV5(recipe:TreeRecipe){
  const anchors:SprayAnchor[]=[];let ground=0;
  const woodAndLeaves=generateVegetationV4(recipe,{spray(base,angle,_radius,id,inner){anchors.push({base:[...base],angle,id,inner});},ground(offset){ground=offset;}});
  const cards=batch('flowers'),corollas=batch('corollas'),stems=batch('pedicels');
  let flowerCount=0,clusterCount=0,corollaCount=0;
  const flowerAnchors:FlowerAnchor[]=[];
  for(const spray of anchors){
    const flowers=planCluster(recipe,spray);if(!flowers.length)continue;clusterCount++;
    for(const flower of flowers){
      flowerCount++;flowerAnchors.push({...flower,base:sub(flower.base,[0,ground,0])});
      pedicel(stems,spray.base,flower.base,flower.diameter);
      if(flower.corolla){corolla(corollas,flower,recipe);corollaCount++;}
      else individualCards(cards,flower,recipe);
    }
  }
  const floralMeshes=[stems,cards,corollas].filter(m=>m.indices.length>0);
  for(const mesh of floralMeshes)for(let i=1;i<mesh.positions.length;i+=3)mesh.positions[i]=mesh.positions[i]!-ground;
  const focus=flowerAnchors.reduce<FlowerAnchor|undefined>((best,flower)=>!best||Math.hypot(flower.base[0],flower.base[2])>Math.hypot(best.base[0],best.base[2])?flower:best,undefined);
  return {meshes:[...woodAndLeaves,...floralMeshes],flowerStats:{flowerCount,clusterCount,corollaCount},flowerAnchors,flowerFocus:focus?.base};
}
