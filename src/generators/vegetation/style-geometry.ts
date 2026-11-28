import type { PlantMesh,Vec } from './cartoon-geometry';
import { plantMesh } from './cartoon-geometry';
import type { StyleOptions,VegetationStyle } from '../../model/assets/vegetation-style';
import { styleValue } from '../../model/assets/vegetation-style';
type Cell={position:Vec;color:Vec};
const key=(x:number,y:number,z:number)=>x+','+y+','+z;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const faces:readonly {normal:Vec;corners:readonly Vec[]}[]=[
 {normal:[1,0,0],corners:[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]},
 {normal:[-1,0,0],corners:[[0,0,1],[0,1,1],[0,1,0],[0,0,0]]},
 {normal:[0,1,0],corners:[[0,1,1],[1,1,1],[1,1,0],[0,1,0]]},
 {normal:[0,-1,0],corners:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]},
 {normal:[0,0,1],corners:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]},
 {normal:[0,0,-1],corners:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]]}
];
function extent(meshes:PlantMesh[]){
  const min:Vec=[Infinity,Infinity,Infinity],max:Vec=[-Infinity,-Infinity,-Infinity];
  for(const m of meshes)for(let i=0;i<m.positions.length;i++) {const k=i%3;min[k]=Math.min(min[k]!,m.positions[i]!);max[k]=Math.max(max[k]!,m.positions[i]!);}
  return Math.max(.01,max[0]-min[0],max[1]-min[1],max[2]-min[2]);
}
const quantize=(value:number,steps:number)=>Math.round(clamp(value)*(steps-1))/(steps-1);
function voxelize(meshes:PlantMesh[],blocks:number,steps:number){
  const cellSize=extent(meshes)/blocks,occupied=new Map<string,Cell&{name:PlantMesh['name']}>();
  for(const mesh of meshes)for(let triangle=0;triangle<mesh.indices.length;triangle+=3){
    const a=mesh.indices[triangle]!*3,b=mesh.indices[triangle+1]!*3,c=mesh.indices[triangle+2]!*3;
    const pa=mesh.positions.slice(a,a+3),pb=mesh.positions.slice(b,b+3),pc=mesh.positions.slice(c,c+3);
    const distance=(u:number[],v:number[])=>Math.hypot(u[0]!-v[0]!,u[1]!-v[1]!,u[2]!-v[2]!);
    const samples=Math.max(1,Math.ceil(Math.max(distance(pa,pb),distance(pb,pc),distance(pc,pa))/cellSize*2));
    for(let i=0;i<=samples;i++)for(let j=0;j<=samples-i;j++){
      const u=i/samples,v=j/samples,w=1-u-v;
      const pos=[0,1,2].map(k=>Math.floor((pa[k]!*w+pb[k]!*u+pc[k]!*v)/cellSize)) as Vec;
      const color=[0,1,2].map(k=>quantize(mesh.colors[a+k]!*w+mesh.colors[b+k]!*u+mesh.colors[c+k]!*v,steps)) as Vec;
      occupied.set(key(...pos),{position:pos,color,name:mesh.name});
    }
  }
  const output={bark:plantMesh('bark'),foliage:plantMesh('foliage'),flowers:plantMesh('flowers')};
  for(const cell of occupied.values()){
    const mesh=output[cell.name];
    for(const face of faces){
      const [x,y,z]=cell.position,[nx,ny,nz]=face.normal;
      if(occupied.has(key(x+nx,y+ny,z+nz)))continue;
      const start=mesh.positions.length/3;
      for(let i=0;i<4;i++){
        const p=face.corners[i]!;
        mesh.positions.push((x+p[0])*cellSize,(y+p[1])*cellSize,(z+p[2])*cellSize);
        mesh.normals.push(...face.normal);mesh.colors.push(...cell.color);mesh.uvs.push(i===1||i===2?1:0,i>=2?1:0);mesh.weights.push(cell.name==='bark'?0:.28);
      }
      mesh.indices.push(start,start+1,start+2,start,start+2,start+3);
    }
  }
  return Object.values(output).filter(mesh=>mesh.indices.length);
}
function facets(mesh:PlantMesh,variation:number){
  const result=plantMesh(mesh.name);
  for(let i=0;i<mesh.indices.length;i+=3){
    const ids=mesh.indices.slice(i,i+3),a=ids[0]!*3,b=ids[1]!*3,c=ids[2]!*3;
    const p=mesh.positions,u=[p[b]!-p[a]!,p[b+1]!-p[a+1]!,p[b+2]!-p[a+2]!],v=[p[c]!-p[a]!,p[c+1]!-p[a+1]!,p[c+2]!-p[a+2]!];
    const n=[u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!],length=Math.hypot(...n);
    if(length<1e-10)continue;
    const tint=1+variation*.24*Math.sin(i*2.39996),start=result.positions.length/3;
    const color=[0,1,2].map(k=>clamp((mesh.colors[a+k]!+mesh.colors[b+k]!+mesh.colors[c+k]!)/3*tint));
    for(const id of ids){result.positions.push(...p.slice(id*3,id*3+3));result.normals.push(...n.map(value=>value/length));result.colors.push(...color);result.uvs.push(...mesh.uvs.slice(id*2,id*2+2));result.weights.push(mesh.weights[id]!);}
    result.indices.push(start,start+1,start+2);
  }
  return result;
}
export function applyStyleGeometry(meshes:PlantMesh[],style:VegetationStyle,options?:StyleOptions,lod=0):PlantMesh[]{
  if(style==='voxel')return voxelize(meshes,Math.max(8,Math.round(styleValue(style,options,'blockCount',28)*(lod===0?1:lod===1?.75:.50))),styleValue(style,options,'paletteSteps',6));
  if(style==='low-poly')return meshes.map(m=>facets(m,styleValue(style,options,'variation',.35)));
  if(style==='retro-ps1'){
    const unit=extent(meshes)/styleValue(style,options,'vertexGrid',48),steps=styleValue(style,options,'paletteSteps',12);
    return meshes.map(m=>facets({...m,positions:m.positions.map(x=>Math.round(x/unit)*unit),colors:m.colors.map(c=>quantize(c,steps))},.15)).filter(m=>m.indices.length);
  }
  if(style==='toon'){
    const saturation=styleValue(style,options,'saturation',1.2);
    return meshes.map(m=>({...m,colors:m.colors.map((c,i)=>{const k=i-i%3,l=m.colors[k]!*.2126+m.colors[k+1]!*.7152+m.colors[k+2]!*.0722;return clamp(l+(c-l)*saturation);})}));
  }
  return meshes;
}
