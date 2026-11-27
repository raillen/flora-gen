import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';

// Pure geometry: no DOM, Three.js or GPU dependency. All dimensions are in metres.
export type Vec = [number, number, number];
export interface MeshData { name: string; color: string; positions: number[]; indices: number[]; uvs: number[]; }
export interface TreeMeshInput { seed: string; lod: 0|1|2; parameters: { species: 'oak'|'willow'|'maple'|'birch'; season: 'spring'|'summer'|'autumn'|'winter'; age: 'young'|'adult'|'old'; health: 'healthy'|'dry'|'dead'; height: number; trunkRadius: number; curvature: number; crownWidth: number; density: number; rootExposure: number; }; }
const add = (a:Vec,b:Vec):Vec => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const scale = (a:Vec,s:number):Vec => [a[0]*s,a[1]*s,a[2]*s];
const sub = (a:Vec,b:Vec):Vec => add(a,scale(b,-1));
const dot = (a:Vec,b:Vec) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a:Vec,b:Vec):Vec => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = (a:Vec):Vec => scale(a,1/Math.max(1e-12,Math.hypot(...a)));
const mix = (a:Vec,b:Vec,t:number):Vec => add(scale(a,1-t),scale(b,t));
const TAU=2*Math.PI, GOLDEN=Math.PI*(3-Math.sqrt(5));
function stream(seed:string,id:string){return createAssetRandom(deriveAssetSeed(seed,id));}
function mesh(name:string,color:string):MeshData{return {name,color,positions:[],indices:[],uvs:[]};}
function vertex(m:MeshData,p:Vec,u:number,v:number){const index=m.positions.length/3;m.positions.push(...p);m.uvs.push(u,v);return index;}
function bezier(a:Vec,b:Vec,c:Vec,d:Vec,t:number):Vec{const k=1-t;return add(add(scale(a,k*k*k),scale(b,3*k*k*t)),add(scale(c,3*k*t*t),scale(d,t*t*t)));}
type Curve=[Vec,Vec,Vec,Vec];
function point(c:Curve,t:number){return bezier(...c,t);}
function tube(m:MeshData,c:Curve,r0:number,r1:number,segments:number,sides:number,flare:number,ridges:number,phase:number){
 const start=m.positions.length/3;let n:Vec=[1,0,0];
 for(let i=0;i<=segments;i++){
  const t=i/segments, p=point(c,t), tangent=unit(sub(point(c,Math.min(1,t+0.001)),point(c,Math.max(0,t-0.001))));
  n=sub(n,scale(tangent,dot(n,tangent)));if(Math.hypot(...n)<0.01)n=cross(tangent,Math.abs(tangent[1])<0.9?[0,1,0]:[0,0,1]);n=unit(n);
  const b=unit(cross(tangent,n));
  const radius=r1+(r0-r1)*Math.pow(1-t,1.12)+r0*flare*Math.pow(1-t,7);
  for(let j=0;j<=sides;j++){const a=TAU*j/sides,rad=radius*(1+ridges*Math.cos(a*5+phase)*(0.35+0.65*(1-t)));vertex(m,add(p,scale(add(scale(n,Math.cos(a)),scale(b,Math.sin(a))),rad)),j/sides,t);}
 }
 for(let i=0;i<segments;i++)for(let j=0;j<sides;j++){const a=start+i*(sides+1)+j,b=a+sides+1;m.indices.push(a,a+1,b,a+1,b+1,b);}
 for(const end of [0,segments]){const center=vertex(m,point(c,end/segments),0.5,0.5);for(let j=0;j<sides;j++){const old=(start+end*(sides+1)+j)*3;vertex(m,[m.positions[old]!,m.positions[old+1]!,m.positions[old+2]!],0.5+0.5*Math.cos(TAU*j/sides),0.5+0.5*Math.sin(TAU*j/sides));}for(let j=0;j<sides;j++){const a=center+1+j,b=center+1+(j+1)%sides;if(end===0)m.indices.push(center,b,a);else m.indices.push(center,a,b);}}
}
// Lobed canopy surface with nondegenerate poles; low frequency displacement controls silhouette.
function crown(m:MeshData,center:Vec,size:Vec,rings:number,sides:number,phase:number,lobes:number,droop=false){
 const top=vertex(m,add(center,[0,size[1],0]),0.5,1), first=m.positions.length/3;
 for(let i=1;i<rings;i++){const phi=Math.PI*i/rings;for(let j=0;j<=sides;j++){const a=TAU*j/sides,s=Math.sin(phi),f=(1+lobes*s*(0.65*Math.cos(3*a+phase+phi)+0.35*Math.sin(5*a-phase-2*phi)))*(droop?0.76+0.24*Math.cos(phi):1);vertex(m,add(center,[size[0]*s*Math.cos(a)*f,size[1]*Math.cos(phi)*(1+0.06*s*Math.sin(3*a+phase)),size[2]*s*Math.sin(a)*f]),j/sides,1-i/rings);}}
 const bottom=vertex(m,add(center,[0,-size[1],0]),0.5,0);
 for(let j=0;j<sides;j++){m.indices.push(top,first+j+1,first+j);const last=first+(rings-2)*(sides+1)+j;m.indices.push(bottom,last,last+1);}
 for(let i=0;i<rings-2;i++)for(let j=0;j<sides;j++){const a=first+i*(sides+1)+j,b=a+sides+1;m.indices.push(a,a+1,b,a+1,b+1,b);}
}
// A folded four-point leaf, double sided in the renderer, with a raised midrib.
function leaf(m:MeshData,base:Vec,dir:Vec,length:number,width:number,phase:number){
 const forward=unit(dir), right=unit(cross(forward,Math.abs(forward[1])>0.93?[1,0,0]:[0,1,0]));const up=unit(cross(right,forward));
 const axis=add(scale(right,Math.cos(phase)),scale(up,Math.sin(phase))),middle=add(base,scale(forward,length*0.46));
 const ridge=add(middle,scale(unit(cross(forward,axis)),width*0.24));const i=vertex(m,base,0.5,0);
 vertex(m,add(middle,scale(axis,width)),0,0.5);vertex(m,add(base,scale(forward,length)),0.5,1);vertex(m,add(middle,scale(axis,-width)),1,0.5);vertex(m,ridge,0.5,0.5);
 m.indices.push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4);
}
const profiles={oak:{spread:0.29,rise:0.18,start:0.41,end:0.78,crownY:0.77,lobes:0.29,leaf:0.56,droop:0.02,bark:'#79523b'},willow:{spread:0.32,rise:0.15,start:0.41,end:0.74,crownY:1.55,lobes:0.23,leaf:0.19,droop:0.23,bark:'#786148'},maple:{spread:0.25,rise:0.23,start:0.39,end:0.83,crownY:0.82,lobes:0.27,leaf:0.70,droop:0.01,bark:'#80604b'},birch:{spread:0.17,rise:0.24,start:0.43,end:0.88,crownY:1.23,lobes:0.18,leaf:0.42,droop:0.045,bark:'#c6bca6'}} as const;
const palettes={spring:['#5b8846','#7ca750','#a5bf68'],summer:['#4b7850','#5b8956','#6d975d'],autumn:['#a85a35','#cb863b','#dcae50'],winter:['#82756a','#978676','#aa9a82']} as const;
export function generateTreeMeshV2(input:TreeMeshInput):MeshData[]{
 const p=input.parameters,q=profiles[p.species],lod=input.lod,age=p.age==='young'?0.64:p.age==='old'?1.13:1,h=p.height*age,r=p.trunkRadius*(p.age==='young'?0.55:p.age==='old'?1.28:1),rng=stream(input.seed,'trunk-v2'),phase=rng()*TAU;
 const lean=h*p.curvature*0.16, horizontal=(angle:number,length:number,y:number):Vec=>[Math.cos(angle)*length,y,Math.sin(angle)*length];
 const trunk:Curve=[[0,0,0],horizontal(phase+0.8,lean*0.38,h*0.32),horizontal(phase-0.7,lean*0.7,h*0.67),horizontal(phase,lean,h)];
 const bark=mesh('bark',q.bark),colors=p.health==='dry'?['#817044','#a08d59','#b9a473']:palettes[p.season],foliage=colors.map((color,i)=>mesh('foliage-'+i,color));
 const leaves=p.season!=='winter'&&p.health!=='dead',count=5+Math.round(p.density*3);
 tube(bark,trunk,r,r*0.055,lod===0?13:lod===1?7:4,lod===0?12:lod===1?8:5,0.35+p.rootExposure*0.32,lod===0?0.12:0,phase);
 if(lod!==2&&p.rootExposure>0){for(let i=0;i<5;i++){const a=phase+i*TAU/5,length=r*(1.5+p.rootExposure*2.5),s:Vec=[0,r*0.55,0],e=horizontal(a,length,r*0.035);tube(bark,[s,mix(s,e,0.32),horizontal(a,length*0.73,r*0.12),e],r*0.30,r*0.025,lod===0?4:2,lod===0?7:5,0,0,phase);}}
 function addCrown(center:Vec,radius:number,angle:number,id:string,tone:number,small:boolean){
  if(!leaves)return;const rand=stream(input.seed,id);if(p.health==='dry'&&rand()<0.22)return;
  const m=foliage[tone%3]!,factor=small?0.83:1,ry=radius*q.crownY*factor,rx=radius*factor;
  const size:Vec=[rx*(0.9+rand()*0.19),ry,rx*(0.83+rand()*0.23)];
  const shifted=add(center,[0,p.species==='willow'?-ry*0.40:ry*0.1,0]);
  crown(m,shifted,size,lod===0?5:lod===1?3:2,lod===0?9:lod===1?6:5,angle,q.lobes,p.species==='willow');
  if(lod!==0)return;
  // Leaf sprays emerge near the canopy surface rather than float around the tree.
  for(let j=0;j<(small?4:8);j++){const a=angle+j*GOLDEN,vertical=0.1+rand()*0.65,radial=Math.sqrt(1-vertical*vertical),d:Vec=[Math.cos(a)*radial,vertical,Math.sin(a)*radial];const base=add(shifted,[d[0]*size[0]*0.89,d[1]*size[1]*0.89,d[2]*size[2]*0.89]);const direction:Vec=add(scale(d,0.5),[Math.sin(a)*0.58,p.species==='willow'?-1.35:0.32,-Math.cos(a)*0.58]);const length=radius*(p.species==='willow'?0.62:0.29)*(0.75+rand()*0.55);leaf(foliage[(tone+1)%3]!,base,direction,length,length*q.leaf*0.57,rand()*1.8-0.9);}
 }
 for(let i=0;i<count;i++){
  const rand=stream(input.seed,'limb-v2-'+i),t=q.start+(q.end-q.start)*(i/(count-1)),s=point(trunk,t),a=phase+i*GOLDEN+(rand()-0.5)*0.52;
  const length=h*q.spread*p.crownWidth*(1.17-0.46*t)*(0.84+rand()*0.28),rise=h*q.rise*(0.78+rand()*0.42),drop=h*q.droop;
  const e=add(s,horizontal(a,length,rise-drop*0.34)),c:Curve=[s,add(s,horizontal(a-0.16,length*0.24,rise*0.52)),add(s,horizontal(a+0.12,length*0.68,rise+drop*0.20)),e];
  const br=r*(0.43-0.24*t),radius=h*(p.species==='birch'?0.135:0.185)*p.crownWidth*(0.87+rand()*0.22);
  tube(bark,c,br,br*0.13,lod===0?6:lod===1?3:1,lod===0?7:lod===1?5:3,0.12,0,phase);
  addCrown(e,radius*(lod===2?1.20:1),a,'primary-crown-'+i,i,false);
  if(lod===2)continue;
  for(let j=0;j<2;j++){const childRandom=stream(input.seed,'limb-v2-'+i+'-'+j),start=point(c,0.58+j*0.23),angle=a+(j===0?-1:1)*(0.62+childRandom()*0.5),len=length*(0.38+childRandom()*0.20),up=rise*(0.44+childRandom()*0.18);const end=add(start,horizontal(angle,len,up-drop*0.84));const twig:Curve=[start,add(start,horizontal(angle,len*0.25,up*0.65)),add(start,horizontal(angle,len*0.77,up*0.9-drop*0.25)),end];tube(bark,twig,br*0.48,br*0.045,lod===0?4:2,lod===0?5:4,0,0,phase);addCrown(end,radius,angle,'secondary-crown-'+i+'-'+j,i+j+1,true);}
 }
 addCrown(point(trunk,0.96),h*0.17*p.crownWidth,phase,'apex-v2',1,false);
 const meshes=[bark,...foliage].filter(m=>m.indices.length>0);let minY=Infinity;for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)minY=Math.min(minY,m.positions[i]!);for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)m.positions[i]=m.positions[i]!-minY;
 return meshes;
}
