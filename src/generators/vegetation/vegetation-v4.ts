import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { appendFusedWood } from './wood-v8';
import type { ImplicitBranch } from './wood-v8';
import { appendOrganicWood, woodRadius } from './wood-v7';
import { vegetationDefaults, woodDefaultsV7, fusionDefaultsV8, crownDefaultsV9 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';

type Vec = [number,number,number];
type Curve = [Vec,Vec,Vec,Vec];
export interface VegetationMeshV4 {
  name: 'bark'|'foliage'|'flowers';
  positions: number[]; normals: number[]; uvs: number[];
  colors: number[]; weights: number[]; indices: number[];
}
const add=(a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const mul=(a:Vec,k:number):Vec=>[a[0]*k,a[1]*k,a[2]*k];
const sub=(a:Vec,b:Vec):Vec=>add(a,mul(b,-1));
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(a:Vec):Vec=>mul(a,1/Math.max(1e-10,Math.hypot(...a)));
const mix=(a:Vec,b:Vec,t:number)=>add(mul(a,1-t),mul(b,t));
const TAU=Math.PI*2,GOLDEN=Math.PI*(3-Math.sqrt(5));
const polar=(a:number,r:number,y:number):Vec=>[Math.cos(a)*r,y,Math.sin(a)*r];
function sample(c:Curve,t:number):Vec{
  const k=1-t;
  return add(add(mul(c[0],k*k*k),mul(c[1],3*k*k*t)),add(mul(c[2],3*k*t*t),mul(c[3],t*t*t)));
}
function mesh(name:VegetationMeshV4['name']):VegetationMeshV4{return {name,positions:[],normals:[],uvs:[],colors:[],weights:[],indices:[]};}
function vertex(m:VegetationMeshV4,p:Vec,n:Vec,u:number,v:number,tint:number,weight=0){
  const index=m.positions.length/3;m.positions.push(...p);m.normals.push(...n);m.uvs.push(u,v);m.colors.push(tint,tint,tint);m.weights.push(weight);return index;
}
function tube(m:VegetationMeshV4,c:Curve,r0:number,r1:number,rings:number,sides:number,flare:number,phase:number){
  const start=m.positions.length/3;
  let frame:Vec=[1,0,0],length=0,last=c[0];
  for(let i=0;i<=rings;i++){
    const t=i/rings,center=sample(c,t),tangent=unit(sub(sample(c,Math.min(1,t+0.001)),sample(c,Math.max(0,t-0.001))));
    length+=Math.hypot(...sub(center,last));last=center;
    frame=sub(frame,mul(tangent,dot(frame,tangent)));
    if(Math.hypot(...frame)<0.01)frame=cross(tangent,Math.abs(tangent[1])<0.9?[0,1,0]:[0,0,1]);
    frame=unit(frame);const binormal=unit(cross(tangent,frame));
    const radius=r1+(r0-r1)*Math.pow(1-t,1.16)+r0*flare*Math.pow(1-t,6);
    for(let j=0;j<=sides;j++){
      const angle=TAU*j/sides,radial=add(mul(frame,Math.cos(angle)),mul(binormal,Math.sin(angle)));
      const ridged=radius*(1+0.11*Math.cos(angle*5+phase)*(0.45+0.55*(1-t))+0.035*Math.sin(angle*3+t*7));
      vertex(m,add(center,mul(radial,ridged)),radial,j/sides,length*0.7,0.78+0.22*Math.min(1,t+0.3));
    }
  }
  for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){const a=start+i*(sides+1)+j,b=a+sides+1;m.indices.push(a,a+1,b,a+1,b+1,b);}
  for(const end of [0,rings]){
    const normal=unit(sub(sample(c,end===0?0:1),sample(c,end===0?0.002:0.998)));
    const center=vertex(m,sample(c,end/rings),normal,0.5,0.5,0.85);
    for(let j=0;j<sides;j++){const at=(start+end*(sides+1)+j)*3;vertex(m,[m.positions[at]!,m.positions[at+1]!,m.positions[at+2]!],normal,0.5+0.48*Math.cos(TAU*j/sides),0.5+0.48*Math.sin(TAU*j/sides),0.85);}
    for(let j=0;j<sides;j++){const a=center+1+j,b=center+1+(j+1)%sides;if(end===0)m.indices.push(center,b,a);else m.indices.push(center,a,b);}
  }
}
function card(m:VegetationMeshV4,base:Vec,direction:Vec,width:number,length:number,roll:number,tile:number,center:Vec,tint:number){
  const forward=unit(direction),side=unit(cross(forward,Math.abs(forward[1])>0.94?[1,0,0]:[0,1,0])),up=unit(cross(side,forward));
  const axis=add(mul(side,Math.cos(roll)),mul(up,Math.sin(roll))),normal=unit(cross(axis,forward));
  const start=m.positions.length/3;
  const col=tile%2,row=Math.floor(tile/2);
  // Two-by-two curved quads; the lower midpoint stays attached to the twig.
  for(let i=0;i<=2;i++)for(let j=0;j<=2;j++){
    const u=j/2,v=i/2;
    const p=add(add(base,mul(forward,length*v)),add(mul(axis,width*(u-0.5)*(0.7+0.3*Math.sin(Math.PI*v))),mul(normal,length*0.09*Math.sin(Math.PI*v)*(1-Math.abs(2*u-1)))));
    const outward=unit(add(sub(p,center),[0,length*0.7,0]));
    const edited=unit(add(mul(outward,0.85),mul(normal,0.15)));
    vertex(m,p,edited,(col+0.018+u*0.964)/2,1-(row+0.982-v*0.964)/2,tint,v*v);
  }
  for(let i=0;i<2;i++)for(let j=0;j<2;j++){const a=start+i*3+j,b=a+3;m.indices.push(a,a+1,b,a+1,b+1,b);}
}
const profiles={
  oak:{spread:0.31,rise:0.19,start:0.32,end:0.81,drop:0.015,leaf:1.0},
  willow:{spread:0.39,rise:0.14,start:0.35,end:0.76,drop:0.28,leaf:0.84},
  maple:{spread:0.30,rise:0.21,start:0.36,end:0.85,drop:0.025,leaf:1.03},
  birch:{spread:0.20,rise:0.24,start:0.36,end:0.91,drop:0.06,leaf:0.78}
};
export interface BotanicalAnchorObserver {
  spray(base:readonly [number,number,number],angle:number,radius:number,id:string,inner:boolean):void;
  ground(offset:number):void;
}
/** The optional observer is used by V5 only; legacy V4 calls retain their output. */
export function generateVegetationV4(recipe:TreeRecipe,observer?:BotanicalAnchorObserver):VegetationMeshV4[]{
  const p=recipe.parameters,options={...vegetationDefaults,...p},isIpe=!!p.ornamental;
  const organic=recipe.generatorVersion>=7,wood={...woodDefaultsV7,...p};
  const fused=recipe.generatorVersion>=8&&recipe.lod!==2, fusion={...fusionDefaultsV8,...p};
  const shaped=recipe.generatorVersion>=9,crown={...crownDefaultsV9,...p};
  const implicit:ImplicitBranch[]=[];
  const ipes={spread:0.37,rise:0.16,start:0.36,end:0.80,drop:0.02,leaf:0.85};
  const q=isIpe?ipes:profiles[p.species],lod=recipe.lod,shrub=p.form==='shrub';
  const shape=options.crownShape,spreadFactor=shape==='columnar'?0.62:shape==='spreading'?1.34:shape==='open'?1.12:shape==='rounded'?1.08:1;
  const riseFactor=shape==='columnar'?1.38:shape==='spreading'?0.72:shape==='rounded'?0.85:1;
  const stage=p.bloomStage??(isIpe?'bloom':'foliage');
  const flowerFraction=stage==='buds'?0.48:stage==='bloom'?1:stage==='fading'?0.36:0;
  const leafFraction=stage==='bare'?0:isIpe&&stage==='bloom'?0.035:isIpe&&stage==='buds'?0.08:isIpe&&stage==='fading'?0.45:1;
  const age=p.age==='young'?0.67:p.age==='old'?1.12:1;
  const h=p.height*age,r=p.trunkRadius*(p.age==='young'?0.62:p.age==='old'?1.2:1)*(shrub?0.49:1);
  const random=(id:string)=>createAssetRandom(deriveAssetSeed(recipe.seed,id));
  const phase=random('v3-trunk')()*TAU,lean=p.curvature*h*0.18;
  const leaderHeight=organic?h*(isIpe?0.83:p.species==='oak'?0.90:1):h;
  const trunk:Curve=[[0,0,0],polar(phase+0.8,lean*0.30,leaderHeight*0.29),polar(phase-0.7,lean*0.76,leaderHeight*0.72),polar(phase,lean,leaderHeight)];
  const bark=mesh('bark'),foliage=mesh('foliage'),flowers=mesh('flowers');
  const hasLeaves=(p.season!=='winter'||isIpe&&stage==='foliage')&&p.health!=='dead'&&leafFraction>0;
  const hasFlowers=p.health!=='dead'&&flowerFraction>0;
  const count=shrub?8+Math.round(p.density*4):8+Math.round(p.density*6);
  const canopyCenter:Vec=[0,h*(shrub?0.52:0.72),0];
  function woodTube(m:VegetationMeshV4,c:Curve,r0:number,r1:number,rings:number,sides:number,flare:number,angle:number,root=false){
    if(!organic){tube(m,c,r0,r1,rings,sides,flare,angle);return;}
    appendOrganicWood(m,c,r0,r1,root?(lod===0?26:lod===1?16:10):rings,root?(lod===0?48:lod===1?32:24):sides,{phase:angle,twist:wood.woodTwist,barkScale:wood.barkScale,flare:root?wood.rootFlare:flare,rootExposure:root?p.rootExposure:0,rootCount:root?wood.rootCount:0});
  }
  if(!shrub){
    if(fused){
      implicit.push({curve:trunk,baseRadius:r,tipRadius:r*0.045,flare:wood.rootFlare});
      if(p.rootExposure>0)for(let i=0;i<wood.rootCount;i++){
        const rng=random('v8-root-'+i),angle=phase+i*TAU/wood.rootCount+(rng()-0.5)*0.4;
        const length=r*(1.4+fusion.rootLength*(0.45+0.55*p.rootExposure))*(0.8+rng()*0.4);
        const rootRadius=r*(0.34+0.13*rng())*Math.sqrt(p.rootExposure);
        const end=polar(angle,length,rootRadius*0.28);
        const rootCurve:Curve=[[0,r*0.68,0],polar(angle-0.22,r*0.9,r*0.55),polar(angle+0.18,length*0.62,rootRadius*0.80),end];
        implicit.push({curve:rootCurve,baseRadius:rootRadius,tipRadius:rootRadius*0.10,flare:0.12});
        if(lod===0&&i%2===0){
          const fork=sample(rootCurve,0.65),tip=add(fork,polar(angle+0.72,length*0.42,-rootRadius*0.18));
          implicit.push({curve:[fork,mix(fork,tip,0.3),mix(fork,tip,0.72),tip],baseRadius:rootRadius*0.43,tipRadius:rootRadius*0.08,flare:0});
        }
      }
    }else woodTube(bark,trunk,r,r*0.045,lod===0?20:lod===1?11:6,lod===0?14:lod===1?9:6,0.25+p.rootExposure*0.32,phase,true);
  }
  if(!organic&&!shrub&&p.rootExposure>0&&lod!==2){
    for(let i=0;i<6;i++){const a=phase+i*TAU/6,rr=random('root-'+i),length=r*(2.1+2.9*p.rootExposure)*(0.8+rr()*0.4);
      const start:Vec=[0,r*0.68,0],end=polar(a,length,r*0.015);
      tube(bark,[start,polar(a,r*0.65,r*0.49),polar(a,length*0.65,r*0.08),end],r*0.31,r*0.025,lod===0?6:3,lod===0?9:6,0.15,a);
    }
  }
  function spray(base:Vec,angle:number,radius:number,id:string,inner=false){
    observer?.spray(base,angle,radius,id,inner);
    if(!hasLeaves&&!hasFlowers)return;
    const rng=random(id);
    if(p.health==='dry'&&rng()<0.31)return;
    const n=lod===0?3:lod===1?2:1;
    const hanging=p.species==='willow'&&!shrub;
    const rawLength=radius*options.leafScale*(0.85+rng()*0.32)*(hanging?1.6:1);
    const length=hanging?Math.min(rawLength,Math.max(0.12,base[1]*0.84)):rawLength;
    for(let j=0;j<n;j++){
      const a=angle+(j-(n-1)/2)*1.02+(rng()-0.5)*0.48;
      const tilt=hanging?(inner?-0.32-rng()*0.45:-0.77-rng()*0.48):shrub?0.03+rng()*0.48:0.17+rng()*0.65;
      const direction=polar(a,1,tilt);
      const tint=Math.min(1,(inner?0.66:0.79)+rng()*0.21);
      const roll=(j%2===0?0.36:-0.56)+rng()*0.78,tile=Math.floor(rng()*4);
      if(hasLeaves&&rng()<options.leafDensity*leafFraction*(shape==='open'?0.70:1))
        card(foliage,base,direction,length*(hanging?0.69:1.02),length,roll,tile,canopyCenter,tint);
      if(!observer&&hasFlowers&&rng()<options.flowerDensity*flowerFraction){
        const flowerLength=radius*options.flowerScale*(stage==='buds'?0.57:0.86)*(0.82+rng()*0.34);
        const flowerDirection=polar(a,1,0.16+rng()*0.58);
        card(flowers,base,flowerDirection,flowerLength*1.14,flowerLength,roll+0.24,tile,canopyCenter,Math.min(1,0.85+rng()*0.15));
      }
    }
  }
  for(let i=0;i<count;i++){
    const rng=random('v3-limb-'+i),fraction=i/(count-1),t=options.branchStart+(Math.max(options.branchStart+0.13,q.end)-options.branchStart)*fraction,a=phase+i*GOLDEN+(rng()-0.5)*(organic?0.65+wood.branchVariation*0.9:0.65);
    const variability=organic?1+wood.branchVariation*0.29*Math.sin(i*2.15+phase):1;
    const lobes=shaped?0.86+0.20*Math.cos(crown.crownLobes*(a-phase)+fraction*1.8):1;
    const envelope=shaped&&!shrub?(p.species==='birch'?0.94-0.30*fraction:shape==='spreading'?1.12-0.42*fraction:0.77+0.36*Math.sin(Math.PI*fraction)):1;
    const start=shrub?polar(a,r*0.21,r*0.11):sample(trunk,t);
    const extent=h*(shrub?0.52:q.spread)*p.crownWidth*(shrub?1.07-0.43*i/(count-1)+rng()*0.22:1.25-0.57*t)*(0.84+rng()*0.33)*options.branchSpread*spreadFactor*(1+options.asymmetry*0.35*Math.sin(a-phase))*variability*(organic&&!shrub?0.83+0.27*Math.sin(Math.PI*fraction):1)*lobes*envelope;
    const rise=h*(shrub?0.24+0.52*i/(count-1):q.rise)*(0.75+rng()*0.42)*riseFactor*(organic?1+wood.branchVariation*0.35*Math.cos(i*1.92+phase):1)*(shaped?crown.crownDepth:1),drop=shrub?0:q.drop*h;
    const end=add(start,polar(a,extent,rise-drop*0.25));
    const curl=organic?wood.branchVariation*0.48*Math.sin(i*3.1+phase):0;
    const limb:Curve=[start,add(start,polar(a-0.17+curl,extent*0.19,rise*0.64)),add(start,polar(a+0.11-curl,extent*0.67,rise+drop*0.12)),end];
    const legacyRadius=r*(shrub?0.63:0.47-0.25*t);
    const br=organic&&!shrub?Math.min(legacyRadius*1.25,woodRadius(r,r*0.045,t)*0.62):legacyRadius;
    if(fused)implicit.push({curve:limb,baseRadius:br,tipRadius:br*0.09,flare:0.28});
    else woodTube(bark,limb,br,br*0.09,lod===0?(organic?15:11):lod===1?6:3,lod===0?(organic?14:10):lod===1?7:5,organic?0.28:0.19,a);
    const leafSize=h*(shrub?0.44:0.25)*q.leaf*p.crownWidth*(lod===2?1.2:1);
    spray(end,a,leafSize,'end-'+i);
    const secondary=lod===0?4:lod===1?3:2;
    for(let j=0;j<secondary;j++){
      const slot=organic&&lod===2?j*2:j;
      const sr=random('v3-twig-'+i+'-'+slot),f=0.31+0.59*slot/(organic?3:secondary-1),s=sample(limb,f),angle=a+(slot%2===0?-1:1)*(0.54+sr()*0.78);
      const len=extent*(0.41+sr()*0.38)*(1-0.23*f),up=rise*(0.36+sr()*0.2),e=add(s,polar(angle,len,up-drop*0.76));
      const twig:Curve=[s,add(s,polar(angle,len*0.27,up*0.54)),add(s,polar(angle+0.16,len*0.76,up-drop*0.32)),e];
      const twigRadius=organic?Math.min(br*(0.45-0.17*f),woodRadius(br,br*0.09,f)*0.58):br*(0.45-0.17*f);
      woodTube(bark,twig,twigRadius,Math.min(br*0.025,twigRadius*0.3),lod===0?(organic?8:6):lod===1?3:2,lod===0?(organic?9:7):lod===1?5:4,organic?0.12:0,angle);
      spray(e,angle,leafSize*(0.83+sr()*0.30),'spray-'+i+'-'+slot);
      if(shaped&&lod!==2&&random('v9-fill-'+i+'-'+slot)()<crown.crownFill){
        const extraBase=sample(twig,0.62),extraAngle=angle+(slot%2?0.73:-0.73),extraLength=len*(0.24+0.24*crown.crownFill);
        const extraEnd=add(extraBase,polar(extraAngle,extraLength,up*0.48-drop*0.21));
        const extraRadius=Math.min(twigRadius*0.30,woodRadius(twigRadius,br*0.025,0.62)*0.48);
        woodTube(bark,[extraBase,mix(extraBase,extraEnd,0.30),mix(extraBase,extraEnd,0.73),extraEnd],extraRadius,extraRadius*0.15,3,5,0,extraAngle);
        spray(extraEnd,extraAngle,leafSize*0.72,'fill-'+i+'-'+slot,true);
      }
      if(lod===0){
        for(let k=0;k<2;k++){
          const t2=0.48+k*0.31,b=sample(twig,t2),aa=angle+(k===0?-0.91:0.91),l=len*0.31,ee=add(b,polar(aa,l,up*0.36-drop*0.3));
          const smallRadius=organic?Math.min(br*0.12,woodRadius(twigRadius,br*0.025,t2)*0.5):br*0.12;
          woodTube(bark,[b,mix(b,ee,0.28),mix(b,ee,0.72),ee],smallRadius,Math.min(br*0.014,smallRadius*0.4),3,5,0,aa);
          spray(ee,aa,leafSize*0.78,'small-'+i+'-'+slot+'-'+k,true);
        }
      }
    }
  }
  if(!shrub)for(let i=0;i<(organic&&isIpe?3:6);i++)spray(sample(trunk,0.82+i*0.034),phase+i*GOLDEN,h*0.25*p.crownWidth,'top-'+i,true);
  if(fused)appendFusedWood(bark,implicit,lod===0?fusion.woodResolution:Math.max(32,Math.round(fusion.woodResolution*0.62)),r*fusion.junctionBlend*0.42,wood.barkScale);
  const result=[bark,foliage,flowers].filter(m=>m.indices.length);
  let low=Infinity;for(const m of observer?[bark]:result)for(let i=1;i<m.positions.length;i+=3)low=Math.min(low,m.positions[i]!);
  observer?.ground(low);
  for(const m of result)for(let i=1;i<m.positions.length;i+=3)m.positions[i]=m.positions[i]!-low;
  return result;
}

