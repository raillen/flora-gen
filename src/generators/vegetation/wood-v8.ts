import type { WoodBuffers, WoodCurve, WoodVector } from './wood-v7';
import { woodRadius } from './wood-v7';

export interface ImplicitBranch { curve:WoodCurve; baseRadius:number; tipRadius:number; flare:number; }
type V=WoodVector;
const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a:V,k:number):V=>[a[0]*k,a[1]*k,a[2]*k];
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=(a:V):V=>mul(a,1/Math.max(1e-12,Math.hypot(...a)));
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
function point(c:WoodCurve,t:number):V{const k=1-t;return add(add(mul(c[0],k*k*k),mul(c[1],3*k*k*t)),add(mul(c[2],3*k*t*t),mul(c[3],t*t*t)));}
interface Segment {a:V;b:V;r0:number;r1:number;}
function segments(branch:ImplicitBranch){
  const n=12, result:Segment[]=[];
  const radius=(t:number)=>woodRadius(branch.baseRadius,branch.tipRadius,t)+branch.baseRadius*branch.flare*Math.pow(1-t,8);
  for(let i=0;i<n;i++)result.push({a:point(branch.curve,i/n),b:point(branch.curve,(i+1)/n),r0:radius(i/n),r1:radius((i+1)/n)});
  return result;
}
function smoothMin(a:number,b:number,k:number){const h=Math.max(k-Math.abs(a-b),0)/Math.max(k,1e-8);return Math.min(a,b)-h*h*k*0.25;}
const corners:V[]=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
const edges:readonly [number,number][]=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];

/** Narrow-band smooth union of tapered sampled curves, extracted using surface nets.
 * Bounded resolution: intended for the trunk, roots and primary branches, not fine twigs.
 */
export function appendFusedWood(mesh:WoodBuffers,branches:readonly ImplicitBranch[],resolution:number,blend:number,barkScale:number){
  if(!branches.length)return;
  const groups=branches.map(segments),lo:V=[Infinity,Infinity,Infinity],hi:V=[-Infinity,-Infinity,-Infinity];
  for(const group of groups)for(const s of group)for(let k=0;k<3;k++){
    const radius=Math.max(s.r0,s.r1)+blend;
    lo[k]=Math.min(lo[k]!,s.a[k]!-radius,s.b[k]!-radius);hi[k]=Math.max(hi[k]!,s.a[k]!+radius,s.b[k]!+radius);
  }
  const step=Math.max(0.012,Math.max(...sub(hi,lo))/Math.max(24,Math.min(112,resolution)));
  const margin=step*3;for(let k=0;k<3;k++){lo[k]=lo[k]!-margin;hi[k]=hi[k]!+margin;}
  const size=sub(hi,lo).map(v=>Math.ceil(v/step)+1),nx=size[0]!,ny=size[1]!,nz=size[2]!,plane=nx*ny,total=plane*nz;
  const index=(x:number,y:number,z:number)=>x+y*nx+z*plane;
  const field=new Float32Array(total);field.fill(1e4);
  const local=new Float32Array(total);local.fill(1e4);
  for(const group of groups){
    const touched:number[]=[];
    for(const s of group){
      const direction=sub(s.b,s.a),length2=Math.max(1e-12,dot(direction,direction));
      const radius=Math.max(s.r0,s.r1,step*1.05)+blend+step*2;
      const lower=s.a.map((v,k)=>Math.max(0,Math.floor((Math.min(v,s.b[k]!)-radius-lo[k]!)/step)));
      const upper=s.a.map((v,k)=>Math.min(size[k]!-1,Math.ceil((Math.max(v,s.b[k]!)+radius-lo[k]!)/step)));
      for(let z=lower[2]!;z<=upper[2]!;z++)for(let y=lower[1]!;y<=upper[1]!;y++)for(let x=lower[0]!;x<=upper[0]!;x++){
        const p:V=[lo[0]+x*step,lo[1]+y*step,lo[2]+z*step],delta=sub(p,s.a);
        const t=clamp(dot(delta,direction)/length2),distance=Math.hypot(...sub(delta,mul(direction,t)))-Math.max(step*1.05,s.r0+(s.r1-s.r0)*t);
        const at=index(x,y,z);
        if(distance<local[at]!){if(local[at]===1e4)touched.push(at);local[at]=distance;}
      }
    }
    for(const at of touched){field[at]=smoothMin(field[at]!,local[at]!,blend);local[at]=1e4;}
  }
  // Roots meet the ground plane instead of leaving a spherical trunk cap below them.
  for(let y=0;y<ny;y++){const floor=-(lo[1]+y*step);if(floor<=-step)continue;for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){const at=index(x,y,z);field[at]=Math.max(field[at]!,floor);}}
  // Thin root tips must be resolved by the grid. Remove disconnected negative islands
  // only when the first curve is an upright trunk; multi-stem shrubs retain all components.
  const isTree=Math.abs(branches[0]!.curve[0][1])<1e-8&&branches[0]!.curve[3][1]>2*branches[0]!.baseRadius;
  if(isTree){
    const visited=new Uint8Array(total),queue=new Int32Array(total);
    let largest:number[]=[];
    for(let start=0;start<total;start++){
      if(visited[start]||field[start]!>=0)continue;
      let head=0,tail=1;queue[0]=start;visited[start]=1;
      while(head<tail){
        const at=queue[head++]!,x=at%nx,y=Math.floor(at/nx)%ny,z=Math.floor(at/plane);
        const neighbors=[x>0?at-1:-1,x<nx-1?at+1:-1,y>0?at-nx:-1,y<ny-1?at+nx:-1,z>0?at-plane:-1,z<nz-1?at+plane:-1];
        for(const next of neighbors)if(next>=0&&!visited[next]&&field[next]!<0){visited[next]=1;queue[tail++]=next;}
      }
      if(tail>largest.length)largest=Array.from(queue.subarray(0,tail));
    }
    if(largest.length){
      visited.fill(0);for(const at of largest)visited[at]=1;
      for(let i=0;i<total;i++)if(field[i]!<0&&!visited[i])field[i]=Math.max(step*0.25,-field[i]!);
    }
  }
  const ids=new Int32Array(total);ids.fill(-1);
  const vertices:V[]=[],normals:V[]=[];
  function gradient(x:number,y:number,z:number):V{
    return [field[index(Math.min(nx-1,x+1),y,z)]!-field[index(Math.max(0,x-1),y,z)]!,field[index(x,Math.min(ny-1,y+1),z)]!-field[index(x,Math.max(0,y-1),z)]!,field[index(x,y,Math.min(nz-1,z+1))]!-field[index(x,y,Math.max(0,z-1))]!];
  }
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
    const values=corners.map(c=>field[index(x+c[0],y+c[1],z+c[2])]!);
    if(values.every(v=>v>=0)||values.every(v=>v<0))continue;
    let position:V=[0,0,0],normal:V=[0,0,0],count=0;
    for(const [ia,ib] of edges){
      const a=values[ia]!,b=values[ib]!;if((a<0)===(b<0))continue;
      const ca=corners[ia]!,cb=corners[ib]!,t=clamp(a/(a-b));
      position=add(position,add(ca,mul(sub(cb,ca),t)));
      const ga=gradient(x+ca[0],y+ca[1],z+ca[2]),gb=gradient(x+cb[0],y+cb[1],z+cb[2]);
      normal=add(normal,add(mul(ga,1-t),mul(gb,t)));count++;
    }
    if(!count)continue;
    const p=add(lo,mul(add([x,y,z],mul(position,1/count)),step));
    ids[index(x,y,z)]=vertices.length;vertices.push(p);normals.push(unit(normal));
  }
  const trunk=branches[0]!,hasTrunk=Math.abs(trunk.curve[0][1])<1e-8&&trunk.curve[3][1]>2*trunk.baseRadius;
  const trunkHeight=trunk.curve[3][1]-trunk.curve[0][1];
  function quad(indices:number[],positive:boolean){
    if(indices.some(i=>i<0))return;
    if(!positive)indices.reverse();
    const n=unit(indices.reduce<V>((sum,i)=>add(sum,normals[i]!),[0,0,0]));
    const axis=Math.abs(n[0])>Math.abs(n[1])&&Math.abs(n[0])>Math.abs(n[2])?0:Math.abs(n[1])>Math.abs(n[2])?1:2;
    const start=mesh.positions.length/3;
    const center=mul(indices.reduce<V>((sum,i)=>add(sum,vertices[i]!),[0,0,0]),0.25);
    const t=clamp(center[1]/Math.max(trunkHeight,1e-6)),axisCenter=point(trunk.curve,t);
    const cylindrical=hasTrunk&&center[1]>trunk.baseRadius*0.35&&t<0.55&&Math.hypot(center[0]-axisCenter[0],center[2]-axisCenter[2])<trunk.baseRadius*1.5;
    const angles=indices.map(i=>{const p=vertices[i]!,c=point(trunk.curve,clamp(p[1]/Math.max(trunkHeight,1e-6)));return Math.atan2(p[2]-c[2],p[0]-c[0])/(2*Math.PI);});
    const baseAngle=angles[0]!,repeats=Math.max(1,Math.round(2*Math.PI*trunk.baseRadius*barkScale));
    // Cylindrical trunk chart with local seam unwrapping; other surfaces use dominant projection.
    for(let j=0;j<indices.length;j++){
      const i=indices[j]!,p=vertices[i]!,normal=normals[i]!;
      mesh.positions.push(...p);mesh.normals.push(...normal);
      const angle=angles[j]!-Math.round(angles[j]!-baseAngle);
      mesh.uvs.push(cylindrical?angle*repeats:(axis===0?p[2]:p[0])*barkScale,cylindrical?p[1]*barkScale:(axis===1?p[2]:p[1])*barkScale);
      const tint=0.88+0.12*clamp((p[1]-lo[1])*0.8);mesh.colors.push(tint,tint,tint);mesh.weights.push(0);
    }
    mesh.indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)for(let x=1;x<nx-1;x++){
    const at=index(x,y,z),negative=field[at]!<0;
    if(negative!==(field[at+1]!<0))quad([ids[index(x,y-1,z-1)]!,ids[index(x,y,z-1)]!,ids[index(x,y,z)]!,ids[index(x,y-1,z)]!],negative);
    if(negative!==(field[at+nx]!<0))quad([ids[index(x-1,y,z-1)]!,ids[index(x-1,y,z)]!,ids[index(x,y,z)]!,ids[index(x,y,z-1)]!],negative);
    if(negative!==(field[at+plane]!<0))quad([ids[index(x-1,y-1,z)]!,ids[index(x,y-1,z)]!,ids[index(x,y,z)]!,ids[index(x-1,y,z)]!],negative);
  }
}
