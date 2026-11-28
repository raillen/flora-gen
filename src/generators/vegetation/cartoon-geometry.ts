import type { WoodBuffers, WoodVector } from './wood-v7';
export type PlantMesh=WoodBuffers&{name:'bark'|'foliage'|'flowers'};
export type Vec=WoodVector;
export const GOLDEN=Math.PI*(3-Math.sqrt(5));
export const add=(a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const scale=(a:Vec,s:number):Vec=>[a[0]*s,a[1]*s,a[2]*s];
const unit=(a:Vec):Vec=>scale(a,1/Math.max(1e-9,Math.hypot(...a)));
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function plantMesh(name:PlantMesh['name']):PlantMesh{return {name,positions:[],normals:[],uvs:[],colors:[],weights:[],indices:[]};}
export function linearColor(hex:string):Vec{
  const n=parseInt(hex.slice(1),16);const channel=(v:number)=>{const x=v/255;return x<=0.04045?x/12.92:Math.pow((x+0.055)/1.055,2.4);};
  return [channel(n>>16&255),channel(n>>8&255),channel(n&255)];
}
function vertex(mesh:PlantMesh,p:Vec,n:Vec,u:number,v:number,c:Vec,w:number){const id=mesh.positions.length/3;mesh.positions.push(...p);mesh.normals.push(...n);mesh.uvs.push(u,v);mesh.colors.push(...c);mesh.weights.push(w);return id;}
export function crownPoint(center:Vec,radii:Vec,theta:number,a:number,phase:number,irregularity:number):Vec{
  const ripple=1+irregularity*Math.sin(theta)**2*(0.10*Math.cos(5*a+phase+theta)+0.065*Math.sin(9*a-phase+theta*3));
  return add(center,[radii[0]*Math.sin(theta)*Math.cos(a)*ripple,radii[1]*Math.cos(theta),radii[2]*Math.sin(theta)*Math.sin(a)*ripple]);
}
/** Closed rounded lobed volume, no flat cards. Color follows height for readable cartoon masses. */
export function crownVolume(mesh:PlantMesh,center:Vec,radii:Vec,color:Vec,phase:number,irregularity:number,detail:number){
  const rings=detail,segments=detail*2,start=mesh.positions.length/3;
  function surface(theta:number,a:number):Vec{
    return crownPoint(center,radii,theta,a,phase,irregularity);
  }
  const top=vertex(mesh,surface(0,0),[0,1,0],0.5,1,scale(color,1.15),0.28);
  for(let i=1;i<rings;i++)for(let j=0;j<=segments;j++){
    const theta=Math.PI*i/rings,a=j%segments*2*Math.PI/segments,p=surface(theta,a);
    const d=0.001,pa=surface(theta,a+d),ma=surface(theta,a-d),pt=surface(theta+d,a),mt=surface(theta-d,a);
    const n=unit(cross(add(pa,scale(ma,-1)),add(pt,scale(mt,-1))));
    vertex(mesh,p,n,j/segments,1-i/rings,scale(color,0.72+0.42*(1+Math.cos(theta))/2),0.28);
  }
  for(let j=0;j<segments;j++)mesh.indices.push(top,start+1+j+1,start+1+j);
  for(let i=0;i<rings-2;i++)for(let j=0;j<segments;j++){const a=start+1+i*(segments+1)+j,b=a+segments+1;mesh.indices.push(a,a+1,b,a+1,b+1,b);}
  const bottom=vertex(mesh,surface(Math.PI,0),[0,-1,0],0.5,0,scale(color,0.72),0.28),last=start+1+(rings-2)*(segments+1);
  for(let j=0;j<segments;j++)mesh.indices.push(last+j,last+j+1,bottom);
}
/** Curved leaf/petal: center ridge and tapered pointed perimeter, separate from the crown surface. */
export function leaf(mesh:PlantMesh,base:Vec,direction:Vec,normal:Vec,length:number,width:number,color:Vec,bend=0.16){
  const d=unit(direction),side=unit(cross(d,normal)),up=unit(cross(side,d)),start=mesh.positions.length/3;
  vertex(mesh,base,up,.5,0,scale(color,.87),0);
  for(const [t,breadth] of [[.28,.78],[.62,1],[.84,.64]] as const){
    for(const u of [-1,0,1]){
      const ridge=length*bend*Math.sin(Math.PI*t)*(1-.72*Math.abs(u));
      const pos=add(base,add(scale(d,length*t),add(scale(side,width*.5*breadth*u),scale(up,ridge))));
      const normal=unit(add(up,scale(side,-u*bend*.8)));
      vertex(mesh,pos,normal,(u+1)/2,t,scale(color,u===0?1.11:.94),t*.65);
    }
  }
  const tip=vertex(mesh,add(base,add(scale(d,length),scale(up,-length*bend*.20))),up,.5,1,color,.70);
  mesh.indices.push(start,start+2,start+1,start,start+3,start+2);
  for(let row=0;row<2;row++)for(let col=0;col<2;col++){
    const a=start+1+row*3+col,b=a+3;mesh.indices.push(a,a+1,b,a+1,b+1,b);
  }
  mesh.indices.push(start+7,start+8,tip,start+8,start+9,tip);
}
export function blossom(mesh:PlantMesh,center:Vec,normal:Vec,size:number,color:Vec,lobes=5){
  const n=unit(normal),right=unit(cross(Math.abs(n[1])>.9?[1,0,0]:[0,1,0],n)),up=cross(n,right);
  for(let j=0;j<lobes;j++){const a=j*Math.PI*2/lobes;leaf(mesh,center,add(scale(right,Math.cos(a)),scale(up,Math.sin(a))),n,size*0.55,size*0.43,color,0.20);}
  crownVolume(mesh,add(center,scale(n,size*0.04)),[size*.12,size*.10,size*.12],linearColor('#e9b64d'),0,0,4);
}
export function surfaceLeaves(mesh:PlantMesh,center:Vec,radii:Vec,count:number,length:number,color:Vec,phase:number,irregularity:number){
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,a=i*GOLDEN+phase,rad=Math.sqrt(Math.max(0,1-y*y)),n:Vec=[rad*Math.cos(a),y,rad*Math.sin(a)];
    const normal=unit([n[0]/radii[0],n[1]/radii[1],n[2]/radii[2]]);
    const p=add(crownPoint(center,radii,Math.acos(y),a,phase,irregularity),scale(normal,length*.035));
    const tangent=unit(cross(Math.abs(y)>.9?[1,0,0]:[0,1,0],normal));
    const down=cross(tangent,normal),orientation=add(scale(down,.85),scale(tangent,.58*Math.sin(i*2.1)));
    leaf(mesh,p,orientation,normal,length*(0.82+0.18*Math.sin(i*3.3+phase)),length*.64,scale(color,0.77+0.35*(0.5+0.5*Math.cos(i*2.7))),.24);
  }
}
