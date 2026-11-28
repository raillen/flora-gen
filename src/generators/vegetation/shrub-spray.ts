import { add,scale,plantMesh } from './cartoon-geometry';
import type { PlantMesh,Vec } from './cartoon-geometry';
export interface SprayGroup {axis:Vec;parts:PlantMesh[]}
export interface SprayAtlas {width:number;height:number;albedo:Uint8Array;normal:Uint8Array;cards:number}
export interface SprayBakeOptions {tileSize:number;paletteSteps?:number;brushStrength?:number;brushScale?:number}
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(v:Vec):Vec=>scale(v,1/Math.max(1e-9,Math.hypot(...v)));
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const vectorAt=(values:number[],i:number):Vec=>[values[i*3]!,values[i*3+1]!,values[i*3+2]!];
const byte=(v:number)=>Math.round(clamp(v)*255);
interface Projection {right:Vec;up:Vec;normal:Vec;minX:number;minY:number;maxX:number;maxY:number;depth:number}
function projection(group:SprayGroup,view:number,size:number):Projection{
  const up=Math.hypot(...group.axis)>.000001?unit(group.axis):[0,1,0] as Vec;
  const first=unit(cross(up,Math.abs(up[1])>.94?[1,0,0]:[0,1,0]));
  const right=view===0?first:unit(cross(up,first)),normal=unit(cross(right,up));
  let minX=Infinity,minY=Infinity,minZ=Infinity,maxX=-Infinity,maxY=-Infinity,maxZ=-Infinity;
  for(const part of group.parts)for(let i=0;i<part.positions.length/3;i++){
    const p=vectorAt(part.positions,i),x=dot(p,right),y=dot(p,up),z=dot(p,normal);
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
  }
  const pad=Math.max(.0005,Math.max(maxX-minX,maxY-minY)*3/size);
  return {right,up,normal,minX:minX-pad,minY:minY-pad,maxX:maxX+pad,maxY:maxY+pad,depth:(minZ+maxZ)*.5};
}
const edge=(ax:number,ay:number,bx:number,by:number,x:number,y:number)=>(bx-ax)*(y-ay)-(by-ay)*(x-ax);
function rasterTile(group:SprayGroup,p:Projection,size:number,options:SprayBakeOptions){
  const albedo=new Uint8Array(size*size*4),normal=new Uint8Array(albedo.length),depth=new Float32Array(size*size).fill(-Infinity);
  for(let i=0;i<normal.length;i+=4){normal[i]=128;normal[i+1]=128;normal[i+2]=255;normal[i+3]=255;}
  for(const part of group.parts){
    const points=Array.from({length:part.positions.length/3},(_,i)=>{
      const v=vectorAt(part.positions,i);
      return [(dot(v,p.right)-p.minX)/(p.maxX-p.minX)*(size-1),(dot(v,p.up)-p.minY)/(p.maxY-p.minY)*(size-1),dot(v,p.normal)] as Vec;
    });
    for(let i=0;i<part.indices.length;i+=3){
      const ia=part.indices[i]!,ib=part.indices[i+1]!,ic=part.indices[i+2]!,a=points[ia]!,b=points[ib]!,c=points[ic]!;
      const area=edge(a[0],a[1],b[0],b[1],c[0],c[1]);if(Math.abs(area)<1e-8)continue;
      const left=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),right=Math.min(size-1,Math.ceil(Math.max(a[0],b[0],c[0]))),bottom=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),top=Math.min(size-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      const na=vectorAt(part.normals,ia),nb=vectorAt(part.normals,ib),nc=vectorAt(part.normals,ic),ca=vectorAt(part.colors,ia),cb=vectorAt(part.colors,ib),cc=vectorAt(part.colors,ic);
      for(let y=bottom;y<=top;y++)for(let x=left;x<=right;x++){
        const wa=edge(b[0],b[1],c[0],c[1],x,y)/area,wb=edge(c[0],c[1],a[0],a[1],x,y)/area,wc=1-wa-wb;
        if(Math.min(wa,wb,wc)<-1e-6)continue;
        const z=a[2]*wa+b[2]*wb+c[2]*wc,at=y*size+x;if(z<depth[at]!)continue;depth[at]=z;
        const u=part.uvs[ia*2]!*wa+part.uvs[ib*2]!*wb+part.uvs[ic*2]!*wc,v=part.uvs[ia*2+1]!*wa+part.uvs[ib*2+1]!*wb+part.uvs[ic*2+1]!*wc;
        const vein=part.name==='foliage'?Math.exp(-Math.pow((u-.5)/.055,2))*.12:0;
        const stroke=(options.brushStrength??0)*.12*Math.sin(v*(options.brushScale??3)*20+u*5);
        const color=add(add(scale(ca,wa),scale(cb,wb)),scale(cc,wc)),offset=at*4;
        for(let k=0;k<3;k++){let value=clamp(color[k]!*(.92+vein+stroke));if(options.paletteSteps){const steps=options.paletteSteps-1;value=Math.pow(Math.round(Math.pow(value,1/2.2)*steps)/steps,2.2);}albedo[offset+k]=byte(value);}
        albedo[offset+3]=255;
        let n=unit(add(add(scale(na,wa),scale(nb,wb)),scale(nc,wc)));if(dot(n,p.normal)<0)n=scale(n,-1);
        normal[offset]=byte(dot(n,p.right)*.5+.5);normal[offset+1]=byte(dot(n,p.up)*.5+.5);normal[offset+2]=byte(dot(n,p.normal)*.5+.5);
      }
    }
  }
  // Dilate RGB outside coverage without changing alpha. Linear filtering will not introduce black fringes.
  let filled=Uint8Array.from({length:size*size},(_,index)=>albedo[index*4+3]===255?1:0);
  for(let pass=0;pass<2;pass++){
    const source=albedo.slice(),previous=filled;filled=previous.slice();
    for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
      const at=(y*size+x)*4;if(previous[at/4])continue;
      const candidates=[at-4,at+4,at-size*4,at+size*4];const nearest=candidates.find(index=>previous[index/4]===1);
      if(nearest===undefined)continue;filled[at/4]=1;for(let channel=0;channel<3;channel++)albedo[at+channel]=source[nearest+channel]!;
    }
  }
  return {albedo,normal};
}
function appendCard(mesh:PlantMesh,p:Projection,tileX:number,tileY:number,size:number,atlasSize:number){
  const base=mesh.positions.length/3;
  for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]] as const){
    const point=add(add(scale(p.right,p.minX+(p.maxX-p.minX)*u),scale(p.up,p.minY+(p.maxY-p.minY)*v)),scale(p.normal,p.depth));
    mesh.positions.push(...point);mesh.normals.push(...p.normal);mesh.colors.push(1,1,1);
    mesh.uvs.push((tileX+.5+u*(size-1))/atlasSize,(tileY+.5+v*(size-1))/atlasSize);
    // Use coherent bend across each card instead of independent leaf flutter.
    mesh.weights.push(0);
  }
  mesh.indices.push(base,base+1,base+2,base,base+2,base+3);
}
/** Bake two orthogonal views of each actual branch group. The CPU rasterizer is deterministic and DOM-free. */
export function bakeShrubSprays(groups:SprayGroup[],options:SprayBakeOptions):{mesh:PlantMesh;atlas:SprayAtlas}|undefined{
  const valid=groups.filter(g=>g.parts.some(part=>part.name!=='bark'&&part.indices.length>0));if(!valid.length)return undefined;
  const columns=Math.ceil(Math.sqrt(valid.length*2)),size=Math.max(16,Math.min(options.tileSize,Math.floor(2048/columns))),atlasSize=columns*size;
  const albedo=new Uint8Array(atlasSize*atlasSize*4),normal=new Uint8Array(albedo.length),mesh=plantMesh('foliage');
  for(const [index,group] of valid.entries())for(let view=0;view<2;view++){
    const tile=index*2+view,tileX=tile%columns*size,tileY=Math.floor(tile/columns)*size,p=projection(group,view,size),pixels=rasterTile(group,p,size,options);
    for(let y=0;y<size;y++){const from=y*size*4,to=((tileY+y)*atlasSize+tileX)*4;albedo.set(pixels.albedo.subarray(from,from+size*4),to);normal.set(pixels.normal.subarray(from,from+size*4),to);}
    appendCard(mesh,p,tileX,tileY,size,atlasSize);
  }
  return {mesh,atlas:{width:atlasSize,height:atlasSize,albedo,normal,cards:valid.length*2}};
}
