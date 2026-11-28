import type { TreeParameters } from '../model/assets/tree';
export interface BarkPixels {size:number;albedo:Uint8ClampedArray;normal:Uint8ClampedArray;roughness:Uint8ClampedArray;height:Uint8ClampedArray;}
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t);};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
function hash(x:number,y:number,seed:number){
  let h=Math.imul(x+seed,374761393)^Math.imul(y+seed,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295;
}
const wrap=(x:number,n:number)=>((x%n)+n)%n;
function noise(u:number,v:number,nx:number,ny:number,seed:number){
  const x=u*nx,y=v*ny,i=Math.floor(x),j=Math.floor(y),fx=smooth(x-i),fy=smooth(y-j);
  const a=hash(wrap(i,nx),wrap(j,ny),seed),b=hash(wrap(i+1,nx),wrap(j,ny),seed);
  const c=hash(wrap(i,nx),wrap(j+1,ny),seed),d=hash(wrap(i+1,nx),wrap(j+1,ny),seed);
  return lerp(lerp(a,b,fx),lerp(c,d,fx),fy);
}
interface CellField {nx:number;ny:number;points:Float32Array;}
function cells(nx:number,ny:number,seed:number):CellField{
  const points=new Float32Array(nx*ny*3);
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const k=(j*nx+i)*3;points[k]=0.12+hash(i,j,seed)*0.76;points[k+1]=0.12+hash(i,j,seed+19)*0.76;points[k+2]=hash(i,j,seed+61);
  }
  return {nx,ny,points};
}
/** Periodic elongated cells: nearest/second-nearest distances provide plate boundaries. */
function cellSample(u:number,v:number,field:CellField){
  const x=u*field.nx,y=v*field.ny,i=Math.floor(x),j=Math.floor(y);
  let d1=Infinity,d2=Infinity,tone=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    const xx=i+dx,yy=j+dy,k=(wrap(yy,field.ny)*field.nx+wrap(xx,field.nx))*3;
    const sx=xx+field.points[k]!-x,sy=yy+field.points[k+1]!-y,d=sx*sx+sy*sy;
    if(d<d1){d2=d1;d1=d;tone=field.points[k+2]!;}else if(d<d2)d2=d;
  }
  return {edge:Math.max(0,Math.sqrt(d2)-Math.sqrt(d1)),tone};
}
const profiles={
  oak:{base:[116,82,53],nx:21,ny:7,rough:0.82,depth:1.0},
  willow:{base:[112,91,67],nx:29,ny:4,rough:0.79,depth:0.85},
  maple:{base:[126,110,91],nx:17,ny:13,rough:0.77,depth:0.72},
  birch:{base:[197,190,166],nx:15,ny:15,rough:0.68,depth:0.28},
  ipe:{base:[120,109,90],nx:24,ny:8,rough:0.86,depth:0.95}
} as const;
/** Original PBR data, tiled in both axes. Albedo contains pigment, not baked directional lighting. */
export function generateBarkPixelsV7(p:TreeParameters,size=1024,artistic=false):BarkPixels{
  if(!Number.isInteger(size)||size<64||size>2048)throw new Error('Resolução de casca inválida.');
  const species=p.ornamental?'ipe':p.species,profile=profiles[species],birch=species==='birch';
  const seed=species.split('').reduce((s,c)=>Math.imul(s,31)+c.charCodeAt(0),27);
  const coarse=cells(profile.nx,profile.ny,seed),fineCells=cells(profile.nx*2,profile.ny*2+3,seed+43);
  const albedo=new Uint8ClampedArray(size*size*4),normal=new Uint8ClampedArray(albedo.length),roughness=new Uint8ClampedArray(albedo.length),height=new Uint8ClampedArray(albedo.length);
  const field=new Float32Array(size*size),fissures=p.barkFissures??0.75,relief=p.barkRelief??0.8,moss=p.moss??0.15,lichen=p.lichen??0.15;
  const fibers=artistic?(p.barkFibers??0.65):0,weathering=artistic?(p.barkWeathering??0.45):0;
  const age=p.age==='old'?1.2:p.age==='young'?0.65:1;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,k=y*size+x,at=k*4;
    const warp=(noise(u,v,5,6,seed+5)-0.5)*0.075+(noise(u,v,17,19,seed+9)-0.5)*0.017;
    const along=(noise(u,v,9,5,seed+13)-0.5)*0.035;
    const fiberWarp=artistic?(noise(u,v,8,17,seed+203)-0.5)*0.05*fibers:0;
    const plate=cellSample(u+warp+fiberWarp,v+along,coarse),small=cellSample(u+warp*0.5+fiberWarp,v+along,fineCells);
    const border=1-smooth(plate.edge/(0.07+0.12*fissures)),minor=1-smooth(small.edge/0.12);
    const grain=noise(u+warp,v,94,22,seed+71),micro=noise(u,v,191,167,seed+79),broad=noise(u,v,7,12,seed+83);
    const lenticel=birch?smooth((noise(u,v,19,176,seed+101)-0.68)*5):0;
    const peeling=birch?smooth((noise(u,v,9,36,seed+109)-0.55)*3):0;
    const fiberNoise=artistic?noise(u+warp+fiberWarp,v,birch?36:140,birch?120:14,seed+213):0.5;
    const fiberRidge=artistic?Math.pow(Math.abs(fiberNoise-0.5)*2,1.6):0;
    const weatherMask=artistic?smooth((noise(u,v,8,12,seed+221)*0.75+noise(u,v,31,43,seed+223)*0.25-0.30)*2.0)*weathering:0;
    const crack=birch?lenticel*0.2*fissures:border*fissures*0.45+minor*fissures*0.09;
    const plateHeight=birch?0.16*peeling:0.19*plate.tone+0.13*smooth(plate.edge/0.34);
    field[k]=(0.42+plateHeight+0.13*grain+0.035*micro-crack+fiberRidge*fibers*0.13)*profile.depth*relief*age;
    const pigment=(broad-0.5)*28+(plate.tone-0.5)*(birch?9:28)+(grain-0.5)*17+(micro-0.5)*9+(fiberNoise-0.5)*fibers*29;
    const dark=birch?lenticel*112*fissures+peeling*12:border*fissures*52*(1-0.38*fibers)+minor*fissures*13;
    const mossNoise=noise(u,v,11,8,seed+151)*0.7+noise(u,v,47,35,seed+157)*0.3;
    const mossMask=smooth((mossNoise-(0.79-moss*0.43))*6)*moss;
    const lichenNoise=noise(u,v,33,27,seed+171)*0.75+noise(u,v,93,83,seed+179)*0.25;
    const lichenMask=smooth((lichenNoise-(0.81-lichen*0.34))*9)*lichen*(1-mossMask);
    const mossColor=[63,88,45],lichenColor=[158,164,130];
    for(let c=0;c<3;c++){
      const base=profile.base[c]!+pigment-dark-(p.health==='dead'?13:0)+(p.health==='dry'&&c===0?9:0);
      const weathered=lerp(base,[151,145,127][c]!,weatherMask*0.62);
      albedo[at+c]=lerp(lerp(weathered,mossColor[c]!,mossMask),lichenColor[c]!,lichenMask);
    }
    albedo[at+3]=255;
    const rough=clamp(profile.rough+border*0.09+(micro-0.5)*0.12+mossMask*0.08-lichenMask*0.07+weatherMask*0.06);
    for(let c=0;c<3;c++)roughness[at+c]=rough*255;roughness[at+3]=255;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=y*size+x,at=k*4;
    const dx=(field[y*size+(x+1)%size]!-field[y*size+(x+size-1)%size]!)*size/105;
    const dy=(field[((y+1)%size)*size+x]!-field[((y+size-1)%size)*size+x]!)*size/105;
    const len=Math.hypot(dx,dy,1);
    normal[at]=127.5*(1-dx/len);normal[at+1]=127.5*(1+dy/len);normal[at+2]=127.5*(1+1/len);normal[at+3]=255;
    for(let c=0;c<3;c++)height[at+c]=255*clamp(field[k]!);height[at+3]=255;
  }
  return {size,albedo,normal,roughness,height};
}
