// A continuous sweep with a radial buttress footprint. Independent of Three.js.
export type WoodVector=[number,number,number];
export type WoodCurve=[WoodVector,WoodVector,WoodVector,WoodVector];
export interface WoodBuffers { positions:number[];normals:number[];uvs:number[];colors:number[];weights:number[];indices:number[]; }
export interface OrganicWoodOptions { phase:number; twist:number; barkScale:number; flare:number; rootExposure:number; rootCount:number; }
const add=(a:WoodVector,b:WoodVector):WoodVector=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a:WoodVector,k:number):WoodVector=>[a[0]*k,a[1]*k,a[2]*k];
const sub=(a:WoodVector,b:WoodVector):WoodVector=>add(a,mul(b,-1));
const dot=(a:WoodVector,b:WoodVector)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:WoodVector,b:WoodVector):WoodVector=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:WoodVector):WoodVector=>mul(a,1/Math.max(1e-12,Math.hypot(...a)));
const TAU=2*Math.PI;
function point(c:WoodCurve,t:number):WoodVector{
  const k=1-t;return add(add(mul(c[0],k*k*k),mul(c[1],3*k*k*t)),add(mul(c[2],3*k*t*t),mul(c[3],t*t*t)));
}
export function woodRadius(r0:number,r1:number,t:number){return r1+(r0-r1)*Math.pow(Math.max(0,1-t),0.88);}
function append(m:WoodBuffers,p:WoodVector,n:WoodVector,u:number,v:number,tone:number){
  const i=m.positions.length/3;m.positions.push(...p);m.normals.push(...n);m.uvs.push(u,v);m.colors.push(tone,tone,tone);m.weights.push(0);return i;
}
/** A single indexed trunk surface includes the radial roots; branch sweeps remain intersecting shells. */
export function appendOrganicWood(m:WoodBuffers,c:WoodCurve,r0:number,r1:number,rings:number,sides:number,o:OrganicWoodOptions){
  const root=o.rootExposure>0&&o.rootCount>0,start=m.positions.length/3;
  const chord=Math.max(r0,Math.hypot(...sub(c[3],c[0]))),rootZone=Math.min(0.28,Math.max(0.035,r0*2.1/chord));
  const baseRings=root?Math.max(2,Math.round(rings*0.35)):0;
  const roots=Array.from({length:o.rootCount},(_,i)=>({
    angle:o.phase+i*TAU/o.rootCount+0.16*Math.sin(i*7.7+o.phase),
    length:(1.25+0.68*Math.sin(i*4.9+o.phase)+0.24*Math.cos(i*7.1))*o.rootExposure,
    width:0.16+0.08*(0.5+0.5*Math.sin(i*5.2+o.phase)),
    height:0.75+0.24*Math.cos(i*3.1+o.phase)
  }));
  let frame:WoodVector=[1,0,0],last=c[0],distance=0;
  const points:WoodVector[][]=[],tangents:WoodVector[]=[],tones:number[]=[];
  const us:number[]=[];const vs:number[]=[];
  for(let i=0;i<=rings;i++){
    const t=root?(i<=baseRings?rootZone*i/baseRings:rootZone+(1-rootZone)*(i-baseRings)/(rings-baseRings)):i/rings;
    const center=point(c,t);
    let tangent=unit(sub(point(c,Math.min(1,t+0.0005)),point(c,Math.max(0,t-0.0005))));
    if(root&&i===0)tangent=[0,1,0];
    distance+=Math.hypot(...sub(center,last));last=center;
    frame=sub(frame,mul(tangent,dot(frame,tangent)));
    if(Math.hypot(...frame)<0.01)frame=cross(tangent,Math.abs(tangent[1])<0.9?[0,1,0]:[0,0,1]);
    frame=unit(frame);
    const binormal=unit(cross(tangent,frame));
    const turn=o.twist*0.7*t+0.12*Math.sin(t*7+o.phase)*Math.sin(Math.PI*t);
    const radius=woodRadius(r0,r1,t)+r0*o.flare*Math.pow(1-t,8);
    const row:WoodVector[]=[];
    for(let j=0;j<sides;j++){
      const a=TAU*j/sides,angle=a+turn;
      const irregular=1+0.075*Math.cos(3*angle+o.phase+t*2.6)+0.043*Math.sin(7*angle-o.phase+t*4.1)+0.022*Math.sin(11*angle+o.phase+t*12);
      let buttress=0;
      if(root)for(const item of roots){
        const delta=Math.atan2(Math.sin(a-item.angle),Math.cos(a-item.angle));
        const fall=Math.max(0,1-t/(rootZone*item.height));
        buttress+=r0*item.length*Math.exp(-0.5*(delta/item.width)**2)*fall*fall;
      }
      const dir=add(mul(frame,Math.cos(angle)),mul(binormal,Math.sin(angle)));
      const pos=add(center,mul(dir,radius*irregular+buttress));
      row.push(pos);
    }
    points.push(row);tangents.push(tangent);
    tones.push(0.88+0.12*Math.min(1,t*2.4));vs.push(distance*o.barkScale);
    us.push(Math.max(1,Math.round(TAU*r0*o.barkScale)));
  }
  // Derivatives across adjacent rings and the periodic angular seam provide continuous normals.
  for(let i=0;i<=rings;i++)for(let j=0;j<=sides;j++){
    const k=j%sides,row=points[i]!;
    const around=sub(row[(k+1)%sides]!,row[(k+sides-1)%sides]!);
    const along=sub(points[Math.min(rings,i+1)]![k]!,points[Math.max(0,i-1)]![k]!);
    append(m,row[k]!,unit(cross(around,along)),j/sides*us[i]!,vs[i]!,tones[i]!);
  }
  for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){const a=start+i*(sides+1)+j,b=a+sides+1;m.indices.push(a,a+1,b,a+1,b+1,b);}
  for(const end of [0,rings]){
    const center=point(c,end===0?0:1),normal=mul(tangents[end]!,end===0?-1:1),at=append(m,center,normal,0.5,0.5,0.85);
    for(let j=0;j<sides;j++)append(m,points[end]![j]!,normal,0.5+0.48*Math.cos(TAU*j/sides),0.5+0.48*Math.sin(TAU*j/sides),0.85);
    for(let j=0;j<sides;j++){const a=at+1+j,b=at+1+(j+1)%sides;if(end===0)m.indices.push(at,b,a);else m.indices.push(at,a,b);}
  }
}
