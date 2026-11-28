import type { BakeSource } from '../generators/vegetation/vegetation-v6';
import type { Vector } from '../generators/vegetation/vegetation-v5';
export interface BakedFlowerMaps { size:number; albedo:Uint8ClampedArray; normal:Uint8ClampedArray; depth:Uint8ClampedArray; }
const dot=(a:Vector,b:Vector)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const srgb=(x:number)=>255*(x<=0.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-0.055);
interface Projected { x:number;y:number;z:number;n:Vector;c:Vector; }
function edge(a:Projected,b:Projected,x:number,y:number){return (b.x-a.x)*(y-a.y)-(b.y-a.y)*(x-a.x);}
/** Deterministic orthographic software rasterizer. No lighting is baked into albedo. */
export function bakeFlowerMaps(sources:readonly BakeSource[],tileSize=256):BakedFlowerMaps{
  if(!Number.isInteger(tileSize)||tileSize<64||tileSize>512)throw new Error('Resolução de bake inválida.');
  const size=tileSize*4,albedo=new Uint8ClampedArray(size*size*4),normal=new Uint8ClampedArray(albedo.length),depth=new Uint8ClampedArray(albedo.length);
  const pad=Math.ceil(tileSize*0.025),extent=tileSize-2*pad;
  for(const source of sources){
    const zbuffer=new Float32Array(tileSize*tileSize);zbuffer.fill(-Infinity);
    const ox=(source.tile%4)*tileSize,oy=Math.floor(source.tile/4)*tileSize;
    const {right,up,forward}=source.view;
    for(const mesh of source.meshes){
      const projected:Projected[]=[];
      for(let i=0;i<mesh.positions.length;i+=3){
        const p:Vector=[mesh.positions[i]!-source.center[0],mesh.positions[i+1]!-source.center[1],mesh.positions[i+2]!-source.center[2]];
        const n:Vector=[mesh.normals[i]!,mesh.normals[i+1]!,mesh.normals[i+2]!];
        projected.push({x:pad+(0.5+dot(p,right)/source.width)*extent,y:pad+(0.5-dot(p,up)/source.height)*extent,
          z:dot(p,forward),n:[dot(n,right),dot(n,up),dot(n,forward)],c:[mesh.colors[i]!,mesh.colors[i+1]!,mesh.colors[i+2]!]});
      }
      for(let i=0;i<mesh.indices.length;i+=3){
        const a=projected[mesh.indices[i]!]!,b=projected[mesh.indices[i+1]!]!,c=projected[mesh.indices[i+2]!]!,area=edge(a,b,c.x,c.y);
        if(Math.abs(area)<1e-9)continue;
        const minX=Math.max(pad,Math.floor(Math.min(a.x,b.x,c.x))),maxX=Math.min(tileSize-pad-1,Math.ceil(Math.max(a.x,b.x,c.x)));
        const minY=Math.max(pad,Math.floor(Math.min(a.y,b.y,c.y))),maxY=Math.min(tileSize-pad-1,Math.ceil(Math.max(a.y,b.y,c.y)));
        for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
          const u=edge(b,c,x+0.5,y+0.5)/area,v=edge(c,a,x+0.5,y+0.5)/area,w=1-u-v;
          if(Math.min(u,v,w)<-1e-6)continue;
          const z=u*a.z+v*b.z+w*c.z,local=y*tileSize+x;if(z<=zbuffer[local]!)continue;zbuffer[local]=z;
          const at=((oy+y)*size+ox+x)*4;
          const n:Vector=[u*a.n[0]+v*b.n[0]+w*c.n[0],u*a.n[1]+v*b.n[1]+w*c.n[1],u*a.n[2]+v*b.n[2]+w*c.n[2]];
          const length=Math.max(1e-9,Math.hypot(...n)),sign=n[2]<0?-1:1;
          for(let k=0;k<3;k++){
            albedo[at+k]=srgb(clamp(u*a.c[k]!+v*b.c[k]!+w*c.c[k]!));
            normal[at+k]=127.5*(1+n[k]!*sign/length);
            depth[at+k]=255*clamp(0.5+z/source.depth);
          }
          albedo[at+3]=normal[at+3]=depth[at+3]=255;
        }
      }
    }
    // Dilate RGB into transparent padding, without modifying coverage or crossing cells.
    let filled=new Uint8Array(tileSize*tileSize);
    for(let y=0;y<tileSize;y++)for(let x=0;x<tileSize;x++)filled[y*tileSize+x]=albedo[((oy+y)*size+ox+x)*4+3]?1:0;
    for(let pass=0;pass<4;pass++){
      const next=filled.slice();
      for(let y=1;y<tileSize-1;y++)for(let x=1;x<tileSize-1;x++){
        const i=y*tileSize+x;if(filled[i])continue;
        const neighbor=[i-1,i+1,i-tileSize,i+tileSize].find(j=>filled[j]);
        if(neighbor===undefined)continue;
        const at=((oy+y)*size+ox+x)*4,from=((oy+Math.floor(neighbor/tileSize))*size+ox+neighbor%tileSize)*4;
        for(const map of [albedo,normal,depth])for(let k=0;k<3;k++)map[at+k]=map[from+k]!;
        next[i]=1;
      }
      filled=next;
    }
  }
  return {size,albedo,normal,depth};
}
