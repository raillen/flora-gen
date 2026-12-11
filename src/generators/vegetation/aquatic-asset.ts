import * as Three from 'three';
import { aquaticCatalog, parseAquaticRecipe } from '../../model/assets/aquatic';
import type { AquaticRecipe } from '../../model/assets/aquatic';
import type { AssetMetadata, VectorTuple } from '../../model/assets/contract';
import { createAssetRandom } from '../../model/assets/seed';

type Slot = 'leaf' | 'stem' | 'root' | 'rim' | 'petal' | 'center' | 'eye';
export type AquaticTexture = 'radial' | 'quilt' | 'parallel' | 'petal' | 'eye';
export type AquaticTextureProvider = (kind: AquaticTexture,channel?:'color'|'normal') => Three.Texture | undefined;
const TAU = Math.PI*2;
const tuple=(vector:Three.Vector3):VectorTuple=>[vector.x,vector.y,vector.z];
const point=(x:number,y:number,z:number)=>new Three.Vector3(x,y,z);

/** Batches ordinary meshes by material, preserving UVs and normals for OBJ/GLB. */
class MeshBatch {
  private positions:number[]=[]; private normals:number[]=[]; private uvs:number[]=[];
  add(source:Three.BufferGeometry, transform:Three.Matrix4):void {
    const geometry=source.index?source.toNonIndexed():source;
    geometry.applyMatrix4(transform);
    const positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal'),uvs=geometry.getAttribute('uv');
    for(let i=0;i<positions.count;i++){
      this.positions.push(positions.getX(i),positions.getY(i),positions.getZ(i));
      this.normals.push(normals.getX(i),normals.getY(i),normals.getZ(i));
      this.uvs.push(uvs?.getX(i)??0,uvs?.getY(i)??0);
    }
    geometry.dispose();if(geometry!==source)source.dispose();
  }
  build():Three.BufferGeometry|undefined {
    if(!this.positions.length)return undefined;
    const geometry=new Three.BufferGeometry();
    geometry.setAttribute('position',new Three.Float32BufferAttribute(this.positions,3));
    geometry.setAttribute('normal',new Three.Float32BufferAttribute(this.normals,3));
    geometry.setAttribute('uv',new Three.Float32BufferAttribute(this.uvs,2));
    geometry.computeBoundingSphere();return geometry;
  }
}
function surface(rows:number,columns:number,sample:(u:number,v:number)=>Three.Vector3):Three.BufferGeometry {
  const positions:number[]=[],uvs:number[]=[],indices:number[]=[];
  for(let row=0;row<=rows;row++)for(let column=0;column<=columns;column++){
    const u=column/columns,v=row/rows,p=sample(u,v);positions.push(p.x,p.y,p.z);uvs.push(u,v);
  }
  for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
    const a=row*(columns+1)+column,b=a+1,c=a+columns+1,d=c+1;indices.push(a,c,b,b,c,d);
  }
  const geometry=new Three.BufferGeometry();
  geometry.setAttribute('position',new Three.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Three.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
/** Radial fan: no collapsed center quads, notch has open boundary. */
function pad(radius:number,segments:number,rings:number,notch:number,curl:number,raised:boolean,variation=0):Three.BufferGeometry {
  const positions=[0,0,0],uvs=[.5,.5],indices:number[]=[];
  for(let ring=1;ring<=rings;ring++)for(let i=0;i<=segments;i++){
    const a=notch/2+(TAU-notch)*i/segments,t=ring/rings;
    const r=radius*t*(1+(.025+.028*variation)*Math.sin(a*9)*t);
    positions.push(Math.cos(a)*r,radius*curl*(raised?.20*t*t:.018*t*Math.sin(a*9))+radius*variation*.009*Math.sin(a*13)*Math.sin(t*Math.PI*3)*t,Math.sin(a)*r);
    uvs.push(.5+.49*t*Math.cos(a),.5+.49*t*Math.sin(a));
  }
  for(let i=0;i<segments;i++)indices.push(0,i+2,i+1);
  for(let ring=1;ring<rings;ring++)for(let i=0;i<segments;i++){
    const a=1+(ring-1)*(segments+1)+i,b=a+segments+1;indices.push(a,a+1,b,b,a+1,b+1);
  }
  const g=new Three.BufferGeometry();g.setAttribute('position',new Three.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new Three.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();return g;
}

export function generateAquaticAsset(input:AquaticRecipe,textureProvider?:AquaticTextureProvider) {
  const recipe=parseAquaticRecipe(input),p=recipe.parameters,random=createAssetRandom(recipe.seed);
  const {species,lod}=recipe,habit=aquaticCatalog[species].habit,botany=recipe.generatorVersion===2?recipe.botany:undefined;
  const segments=(botany?[48,24,12]:[32,16,8])[lod]!,rings=(botany?[6,3,1]:[4,2,1])[lod]!,lengthSegments=(botany?[14,7,3]:[10,5,2])[lod]!;
  const group=new Three.Group();group.name='Aquatic_'+species;
  const batches=new Map<Slot,MeshBatch>();
  const colors:Record<Slot,string>={leaf:p.leafColor,stem:'#66814a',root:'#694d39',rim:'#8d593f',petal:p.flowerColor,center:'#e8b92e',eye:'#ffffff'};
  function add(slot:Slot,geometry:Three.BufferGeometry,position=point(0,0,0),angle=0,scale=point(1,1,1)):void {
    let batch=batches.get(slot);if(!batch){batch=new MeshBatch();batches.set(slot,batch);}
    const q=new Three.Quaternion().setFromAxisAngle(point(0,1,0),angle);
    batch.add(geometry,new Three.Matrix4().compose(position,q,scale));
  }
  function addOriented(slot:Slot,geometry:Three.BufferGeometry,position:Three.Vector3,quaternion:Three.Quaternion,scale=point(1,1,1)):void {
    let batch=batches.get(slot);if(!batch){batch=new MeshBatch();batches.set(slot,batch);}
    batch.add(geometry,new Three.Matrix4().compose(position,quaternion,scale));
  }
  function tube(slot:Slot,start:Three.Vector3,end:Three.Vector3,radius:number,bulge=1):void {
    const delta=end.clone().sub(start);if(delta.lengthSq()<1e-12)return;
    const geometry=new Three.CylinderGeometry(radius*.7,radius,delta.length(),Math.max(4,segments/4),1);
    const q=new Three.Quaternion().setFromUnitVectors(point(0,1,0),delta.clone().normalize());
    let batch=batches.get(slot);if(!batch){batch=new MeshBatch();batches.set(slot,batch);}
    batch.add(geometry,new Three.Matrix4().compose(start.clone().lerp(end,.5),q,point(bulge,1,bulge)));
  }
  function blade(origin:Three.Vector3,angle:number,length:number,width:number,rise:number,slot:Slot='leaf',petal=false):void {
    const geometry=surface(lengthSegments,lod===0?4:2,(u,v)=>{
      const taper=Math.max(.025,Math.sin(Math.PI*v)**(botany&&petal?.55:.78));
      const side=(u-.5)*width*taper;
      const cup=botany&&petal?width*(.18+.18*p.curl)*Math.pow(Math.abs(u-.5)*2,1.7)*Math.sin(Math.PI*v):0;
      const ripple=botany?botany.variation*width*.045*Math.sin(v*19+u*6)*Math.sin(Math.PI*v):0;
      return point(side,rise*v+p.curl*width*Math.sin(Math.PI*v)*(petal?1:.5)+Math.abs(side)*.18+cup+ripple,length*v);
    });
    add(slot,geometry,origin,angle);
  }
  /** Sculpted 3D botanical petal surface supporting rounded spoon-cupped or crisp star-pointed apices. */
  function sculptedPetal(options:{
    length:number;width:number;pitch:number;cup:number;recurve:number;tipRoundness:number;
    baseWidth?:number;arch?:number;phase?:number;rows?:number;cols?:number;
  }):Three.BufferGeometry {
    const rows=options.rows??(lod===0?7:lod===1?4:2);
    const cols=options.cols??(lod===0?4:2);
    const baseW=options.baseWidth??.24;
    const arch=options.arch??0;
    const phase=options.phase??0;
    const cosP=Math.cos(options.pitch),sinP=Math.sin(options.pitch);
    return surface(rows,cols,(u,v)=>{
      const s=(u-.5)*2;
      let profile:number;
      if(options.tipRoundness>0){
        const basal=Math.min(1,baseW+(1-baseW)*Math.pow(Math.min(1,v/.42),.72));
        const apical=Math.pow(Math.max(0,1-v*v),options.tipRoundness);
        profile=Math.max(.02,basal*apical);
      }else{
        profile=Math.max(.02,Math.sin(Math.PI*Math.pow(v,.76)));
      }
      const x=s*options.width*.5*profile;
      const envelope=Math.sin(Math.PI*Math.pow(v,.72));
      const localCup=options.cup*s*s*envelope;
      const ripple=botany?botany.variation*options.width*.035*Math.sin(v*15+phase+u*5)*envelope:0;
      const along=options.length*v;
      const lift=arch*Math.sin(Math.PI*v)-options.recurve*v*v*options.length+localCup+ripple;
      return point(x,along*sinP+lift*cosP,along*cosP-lift*sinP);
    });
  }
  /** Victoria amazonica: grand multi-whorl rosette with burgundy calyx, recurved outer petals, cupped inner crown, and golden staminode ring. */
  function victoriaFlower(origin:Three.Vector3,size:number):void {
    const opening=botany?botany.opening:1;
    const baseLayers=botany?Math.max(1,botany.petalLayers-lod):lod===0?4:lod===1?2:1;
    const totalWhorls=lod===0?baseLayers+1:baseLayers;
    // 4 broad curved burgundy-brown calyx sepals cradling the base
    for(let s=0;s<4;s++){
      const a=TAU*s/4+.35;
      const sepal=sculptedPetal({length:size*.54,width:size*.28,pitch:-.06,cup:size*.04,recurve:.16,tipRoundness:.36,baseWidth:.32,rows:lod===0?5:2,cols:2});
      add('rim',sepal,origin.clone().add(point(0,-size*.015,0)),a);
    }
    for(let w=0;w<totalWhorls;w++){
      const ratio=totalWhorls===1?.5:w/(totalWhorls-1);
      const count=Math.max(6,Math.round((16-w*1.6)/(lod===0?1:lod===1?1.5:2.4)));
      const petalLen=size*(.58-.24*ratio)*(.82+.22*opening);
      const petalW=size*(.25-.06*ratio);
      const pitch=.08+ratio*1.12+(1-opening)*.32;
      const recurve=ratio<.45?.22*(1-ratio*2):-.16*(ratio-.45);
      const cup=size*(.03+.06*ratio+.03*p.curl);
      for(let i=0;i<count;i++){
        const a=TAU*i/count+w*.43;
        const jitter=botany?1+botany.variation*.08*Math.sin(i*3.7+w):1;
        const geom=sculptedPetal({length:petalLen*jitter,width:petalW,pitch,cup,recurve,tipRoundness:.46,baseWidth:.28,arch:size*.04*(1-ratio),phase:i*1.7+w});
        add('petal',geom,origin.clone().add(point(0,size*.025*ratio,0)),a);
      }
    }
    // Lush creamy-golden central staminode crown and stigma basin
    add('center',new Three.CylinderGeometry(size*.14,size*.09,size*.09,Math.max(8,segments/2)),origin.clone().add(point(0,size*.075,0)));
    if(lod<2){
      const staminodes=lod===0?30:14;
      for(let i=0;i<staminodes;i++){
        const a=TAU*i/staminodes,r=size*.145;
        const base=origin.clone().add(point(Math.cos(a)*r*.75,size*.06,Math.sin(a)*r*.75));
        const tip=origin.clone().add(point(Math.cos(a)*r*1.08,size*.22,Math.sin(a)*r*1.08));
        tube('center',base,tip,size*.009);
      }
    }
  }
  /** Nymphaea lotus: crisp floating star-burst water lily with 4 flat green sepals, slender pointed radiating petals, and curved golden stamen crown. */
  function nymphaeaFlower(origin:Three.Vector3,size:number):void {
    const opening=botany?botany.opening:1;
    const whorls=botany?Math.max(1,botany.petalLayers-lod):lod===0?3:lod===1?2:1;
    // 4 pointed green outer sepals lying flat on the water surface
    for(let s=0;s<4;s++){
      const a=TAU*s/4+.785;
      const sepal=sculptedPetal({length:size*.58,width:size*.18,pitch:.05,cup:size*.018,recurve:.04,tipRoundness:0,rows:lod===0?5:2,cols:2});
      add('leaf',sepal,origin.clone().add(point(0,-size*.008,0)),a);
    }
    for(let w=0;w<whorls;w++){
      const ratio=whorls===1?.4:w/(whorls-1);
      const count=Math.max(6,Math.round((12-w)/(lod===0?1:lod===1?1.4:2.1)));
      const petalLen=size*(.58-.16*ratio)*(.84+.20*opening);
      const petalW=size*(.21-.04*ratio);
      const pitch=.14+ratio*.78+(1-opening)*.30;
      const cup=size*(.028+.035*ratio+.02*p.curl);
      for(let i=0;i<count;i++){
        const a=TAU*i/count+w*.26;
        const jitter=botany?1+botany.variation*.07*Math.sin(i*4.1+w):1;
        const geom=sculptedPetal({length:petalLen*jitter,width:petalW,pitch,cup,recurve:.03*(1-ratio),tipRoundness:0,arch:size*.025,phase:i*2.1+w});
        add('petal',geom,origin.clone().add(point(0,size*.015*ratio,0)),a);
      }
    }
    // Golden radiating stamen sunburst & stigma disc
    add('center',new Three.CylinderGeometry(size*.12,size*.08,size*.06,Math.max(8,segments/2)),origin.clone().add(point(0,size*.05,0)));
    if(lod<2){
      const stamens=lod===0?28:14;
      for(let i=0;i<stamens;i++){
        const a=TAU*i/stamens,ring=i%2===0?1:.76,r=size*.13*ring;
        const base=origin.clone().add(point(Math.cos(a)*r*.65,size*.045,Math.sin(a)*r*.65));
        const tip=origin.clone().add(point(Math.cos(a)*r*1.12,size*(.18+.05*ring),Math.sin(a)*r*1.12));
        tube('center',base,tip,size*.008);
      }
    }
  }
  /** Nelumbo nucifera: elevated sacred goblet of broad, plush spoon-cupped rounded boat petals cradling the iconic pitted seed receptacle. */
  function lotusFlower(origin:Three.Vector3,size:number):void {
    const opening=botany?botany.opening:1;
    const whorls=botany?Math.max(1,botany.petalLayers-lod):lod===0?3:lod===1?2:1;
    // Small olive-green outer calyx bracts cupping the base
    for(let s=0;s<4;s++){
      const a=TAU*s/4+.4;
      const bract=sculptedPetal({length:size*.32,width:size*.18,pitch:.18,cup:size*.04,recurve:.12,tipRoundness:.44,baseWidth:.34,rows:lod===0?4:2,cols:2});
      add('stem',bract,origin.clone().add(point(0,-size*.02,0)),a);
    }
    for(let w=0;w<whorls;w++){
      const ratio=whorls===1?.5:w/(whorls-1);
      const count=Math.max(5,Math.round((9-w*.8)/(lod===0?1:lod===1?1.3:1.8)));
      const petalLen=size*(.64-.12*ratio)*(.84+.20*opening);
      const petalW=size*(.39-.05*ratio);
      const pitch=.24+ratio*.92+(1-opening)*.30;
      const cup=size*(.095+.045*ratio+.04*p.curl);
      const recurve=ratio<.35?.14:-.18*(ratio-.2);
      for(let i=0;i<count;i++){
        const a=TAU*i/count+w*.46;
        const jitter=botany?1+botany.variation*.07*Math.sin(i*3.1+w):1;
        const geom=sculptedPetal({length:petalLen*jitter,width:petalW,pitch,cup,recurve,tipRoundness:.40,baseWidth:.26,arch:size*.065,phase:i*1.9+w});
        add('petal',geom,origin.clone().add(point(0,size*.025*ratio,0)),a);
      }
    }
    // Iconic obconical flat-topped lotus seed pod with sunken Fibonacci carpels + golden stamen halo
    const crown=origin.clone().add(point(0,size*.18,0));
    add('center',new Three.CylinderGeometry(size*.165,size*.075,size*.17,Math.max(8,segments/2)),crown);
    if(lod<2){
      const seeds=lod===0?21:9;
      for(let seed=0;seed<seeds;seed++){
        const a=seed*2.399963,r=size*.128*Math.sqrt((seed+.5)/seeds);
        add('rim',new Three.SphereGeometry(size*.014,6,3),crown.clone().add(point(Math.cos(a)*r,size*.086,Math.sin(a)*r)),0,point(1,.32,1));
      }
      const stamens=lod===0?26:12;
      for(let i=0;i<stamens;i++){
        const a=TAU*i/stamens,r=size*.19;
        const base=origin.clone().add(point(Math.cos(a)*r*.68,size*.08,Math.sin(a)*r*.68));
        const tip=origin.clone().add(point(Math.cos(a)*r*1.02,size*.26,Math.sin(a)*r*1.02));
        tube('center',base,tip,size*.0085);
      }
    }
  }
  /** Pontederia/Eichhornia crassipes: outward-facing bilateral 6-tepal funnel blossom with enlarged upright dorsal peacock-eye banner tepal. */
  function hyacinthBlossom(spikeAnchor:Three.Vector3,azimuth:number,size:number):void {
    const forward=point(Math.cos(azimuth)*.90,.44,Math.sin(azimuth)*.90).normalize();
    const right=point(-Math.sin(azimuth),0,Math.cos(azimuth)).normalize();
    const up=new Three.Vector3().crossVectors(right,forward).normalize();
    // Fused lavender floral tube emerging radially outward from the central spike
    const throat=spikeAnchor.clone().addScaledVector(forward,size*.32);
    const tubeMesh=new Three.CylinderGeometry(size*.11,size*.055,size*.34,Math.max(6,segments/4),1);
    const tubeQuat=new Three.Quaternion().setFromUnitVectors(point(0,1,0),forward);
    addOriented('petal',tubeMesh,spikeAnchor.clone().lerp(throat,.5),tubeQuat);
    // 6 zygomorphic rounded obovate tepals radiating from the throat (dorsal banner upright with peacock eye)
    const tepalDefs:Array<{roll:number;len:number;width:number;flare:number;slot:Slot}>=[
      {roll:0,len:size*.56,width:size*.42,flare:.72,slot:'eye'},
      {roll:1.02,len:size*.45,width:size*.29,flare:.64,slot:'petal'},
      {roll:-1.02,len:size*.45,width:size*.29,flare:.64,slot:'petal'},
      {roll:2.05,len:size*.43,width:size*.27,flare:.60,slot:'petal'},
      {roll:-2.05,len:size*.43,width:size*.27,flare:.60,slot:'petal'},
      {roll:Math.PI,len:size*.41,width:size*.24,flare:.56,slot:'petal'},
    ];
    for(let i=0;i<tepalDefs.length;i++){
      const def=tepalDefs[i]!;
      // Build local basis where +Z points radially outward in the tepal direction and +Y faces toward the viewer (forward)
      const radial=up.clone().multiplyScalar(Math.cos(def.roll)).addScaledVector(right,Math.sin(def.roll)).normalize();
      const tepalZ=radial.clone().multiplyScalar(Math.sin(def.flare)).addScaledVector(forward,Math.cos(def.flare)).normalize();
      const tepalX=new Three.Vector3().crossVectors(forward,radial).normalize();
      const tepalY=new Three.Vector3().crossVectors(tepalZ,tepalX).normalize();
      const basis=new Three.Matrix4().makeBasis(tepalX,tepalY,tepalZ);
      const q=new Three.Quaternion().setFromRotationMatrix(basis);
      const geom=sculptedPetal({
        length:def.len,
        width:def.width,
        pitch:.06,
        cup:size*(def.slot==='eye'?.032:.026),
        recurve:def.slot==='eye'?.14:.18,
        tipRoundness:.38,
        baseWidth:.28,
        arch:size*.025,
        phase:azimuth+i,
        rows:lod===0?5:lod===1?3:2,
        cols:lod===0?4:2,
      });
      addOriented(def.slot,geom,throat,q);
    }
    // 6 curved stamens (3 longer + 3 shorter) with golden anthers emerging from the funnel throat
    if(lod<2){
      const stamenCount=lod===0?6:3;
      for(let s=0;s<stamenCount;s++){
        const spread=(s/(stamenCount-1)-.5)*1.1;
        const reach=size*(s%2===0?.24:.16);
        const tip=throat.clone()
          .addScaledVector(forward,reach)
          .addScaledVector(right,Math.sin(spread)*size*.065)
          .addScaledVector(up,size*.055);
        tube('center',throat,tip,size*.008);
        if(lod===0)add('center',new Three.SphereGeometry(size*.016,5,3),tip);
      }
    }else{
      add('center',new Three.SphereGeometry(size*.055,5,3),throat.clone().addScaledVector(forward,size*.08));
    }
  }
  const count=Math.max(1,Math.ceil(p.count/(lod===0?1:lod===1?1.6:2.8)));
  let flowerFocus:VectorTuple|undefined;
  if(species==='victoria'||species==='nymphaea'||species==='lotus'){
    for(let i=0;i<count;i++){
      const spreadFactor=species==='victoria'?.50:.42;
      const a=i*2.399963+random()*.22,r=(i===0?0:Math.sqrt((i+.2)/count))*p.spread*spreadFactor;
      const center=point(Math.cos(a)*r,species==='lotus'?p.height*(.45+random()*.5):.015,Math.sin(a)*r);
      const radius=p.leafSize*(.43+random()*.10);
      tube('stem',point(0,-p.depth,0),center,radius*.025);
      add('leaf',pad(radius,segments,rings,species==='nymphaea'?.65:0,p.curl,species==='lotus',botany?.variation??0),center,a);
      if(species==='victoria'){
        const lip=radius*(botany?botany.rimHeight:(.06+.15*p.curl));
        if(botany){
          add('rim',surface(4,segments,(u,v)=>{
            const angle=u*TAU,rr=radius*(1+.025*Math.sin(angle*9))*(1-.018*Math.sin(v*Math.PI)+.012*v);
            const notch=1-.68*Math.pow(Math.max(0,Math.cos(angle*2)),40);
            return point(Math.cos(angle)*rr,v*lip*notch+radius*.012*Math.sin(angle*9),Math.sin(angle)*rr);
          }),center,a);
          add('leaf',surface(2,segments,(u,v)=>{
            const angle=u*TAU,rr=radius*(1+.025*Math.sin(angle*9))*(1+.012-.027*v);
            const notch=1-.68*Math.pow(Math.max(0,Math.cos(angle*2)),40);
            return point(Math.cos(angle)*rr,lip*notch-radius*.012*v+radius*.012*Math.sin(angle*9),Math.sin(angle)*rr);
          }),center,a);
        }else add('rim',surface(1,segments,(u,v)=>point(Math.cos(u*TAU)*radius*(1-v*.025),v*lip,Math.sin(u*TAU)*radius*(1-v*.025))),center,a);
        if(botany&&lod<2){
          const spokes=lod===0?18:10,thickness=radius*.009*botany.veinStrength;
          const at=(angle:number,r:number)=>center.clone().add(point(Math.cos(angle)*radius*r,-radius*(.025+.012*(1-r)),Math.sin(angle)*radius*r));
          for(let vein=0;vein<spokes;vein++){
            const angle=a+TAU*vein/spokes;
            tube('rim',at(angle,0),at(angle,.96),thickness);
            for(let ring=1;ring<=(lod===0?5:2);ring++){
              const start=.14+ring*.125,end=Math.min(.96,start+.17);
              tube('rim',at(angle,start),at(angle+TAU/spokes*.5,end),thickness*.5);
              tube('rim',at(angle,start),at(angle-TAU/spokes*.5,end),thickness*.5);
              if(lod===0)tube('rim',at(angle,start),at(angle+TAU/spokes,start),thickness*.36);
            }
          }
        }else if(lod===0)for(let vein=0;vein<12;vein++){
          const b=TAU*vein/12; tube('rim',center.clone().add(point(0,-radius*.012,0)),center.clone().add(point(Math.cos(b)*radius*.94,-radius*.012,Math.sin(b)*radius*.94)),radius*.006);
        }
      }
    }
    if(p.bloom>0){
      const center=point(p.spread*.18,species==='lotus'?p.height*1.06:Math.max(.025,p.height*p.bloom),-p.spread*.13);
      tube('stem',point(0,-p.depth,0),center,p.flowerSize*.035);
      const bloomSize=p.flowerSize*p.bloom;
      if(species==='victoria')victoriaFlower(center,bloomSize);
      else if(species==='nymphaea')nymphaeaFlower(center,bloomSize);
      else lotusFlower(center,bloomSize);
      flowerFocus=tuple(center);
    }
  }else if(species==='hyacinth'){
    for(let i=0;i<count;i++){
      const a=TAU*i/count+random()*.2,origin=point(Math.cos(a)*p.spread*.10,p.height*.23,Math.sin(a)*p.spread*.10);
      const bulb=origin.clone().multiplyScalar(.55);bulb.y=p.height*.11;
      add('stem',new Three.SphereGeometry(p.leafSize*.19,Math.max(8,segments/3),lod===0?8:5),bulb,a,point(.82,1.48,.82));
      tube('stem',point(0,0,0),origin,p.leafSize*.05);blade(origin,a,p.leafSize,p.leafSize*.66,p.height*.38);
      const rootTip=point(Math.cos(a)*p.spread*.14,-p.depth*(.65+random()*.35),Math.sin(a)*p.spread*.14);
      tube('root',point(0,0,0),rootTip,p.leafSize*.015);
      if(botany&&lod<2)for(let fiber=0;fiber<Math.round(botany.rootDensity*(lod===0?10:4));fiber++){
        const t=(fiber+1)/(Math.round(botany.rootDensity*(lod===0?10:4))+1),base=rootTip.clone().multiplyScalar(t);
        const angle=a+fiber*2.399963;
        tube('root',base,base.clone().add(point(Math.cos(angle)*p.depth*.13,-p.depth*.13,Math.sin(angle)*p.depth*.13)),p.leafSize*.004);
      }
    }
    if(p.bloom>0){
      tube('stem',point(0,0,0),point(0,p.height*.98,0),p.leafSize*.042);
      const flowers=Math.max(2,Math.round((10-lod*3)*p.bloom));
      for(let i=0;i<flowers;i++){
        const frac=flowers===1?.5:i/(flowers-1);
        const a=i*2.399963;
        const anchor=point(Math.cos(a)*p.leafSize*.028,p.height*(.50+.46*frac),Math.sin(a)*p.leafSize*.028);
        const scale=(1.08-.24*frac);
        hyacinthBlossom(anchor,a,p.flowerSize*scale);
      }
      flowerFocus=[0,p.height*.78,0];
    }
  }else if(species==='duckweed'){
    for(let i=0;i<count;i++){
      const a=i*2.399963,r=Math.sqrt((i+.5)/count)*p.spread*.48,center=point(Math.cos(a)*r,random()*p.height*.1,Math.sin(a)*r);
      add('leaf',pad(p.leafSize*.5,Math.max(8,segments/3),lod===0?2:1,0,p.curl*.65,false,botany?.variation??0),center,a,point(1,1,.74));
      if(lod<2)tube('root',center,center.clone().add(point(0,-p.depth*(.5+random()*.5),0)),p.leafSize*.035);
    }
  }else if(species==='cattail'){
    for(let i=0;i<count;i++){
      const a=i*2.399963,r=random()*p.spread*.38,base=point(Math.cos(a)*r,-p.depth,Math.sin(a)*r);
      const h=p.height*(.65+random()*.35);
      blade(base,a,p.spread*.55,p.leafSize,h+p.depth);
      if(i%3===0&&p.bloom>0){
        const top=base.clone().add(point(0,h+p.depth,0));tube('stem',base,top,p.leafSize*.16);
        const spikeHeight=h*.18*p.bloom;
        const cigarRadius=p.flowerSize*.46;
        const capBodyLen=Math.max(cigarRadius*.5,spikeHeight-cigarRadius*2);
        // Rounded velvety female cattail cigar + slender golden-tan upper male pollen spike
        const cigarCenter=top.clone().add(point(0,-spikeHeight*.56,0));
        const cylSegs=Math.max(8,segments/3);
        add('rim',new Three.CylinderGeometry(cigarRadius,cigarRadius,capBodyLen,cylSegs),cigarCenter);
        add('rim',new Three.SphereGeometry(cigarRadius,cylSegs,lod===0?6:4),cigarCenter.clone().add(point(0,capBodyLen*.5,0)));
        add('rim',new Three.SphereGeometry(cigarRadius,cylSegs,lod===0?6:4),cigarCenter.clone().add(point(0,-capBodyLen*.5,0)));
        const maleLen=spikeHeight*.38;
        add('center',new Three.ConeGeometry(cigarRadius*.28,maleLen,Math.max(6,segments/4)),top.clone().add(point(0,maleLen*.42,0)));
        if(!flowerFocus)flowerFocus=tuple(top);
      }
    }
  }else{
    for(let i=0;i<count;i++){
      const a=i*2.399963,r=random()*p.spread*.4,base=point(Math.cos(a)*r,-p.depth,Math.sin(a)*r);
      const height=Math.min(p.height,p.depth*.94),top=base.clone().add(point(Math.cos(a)*p.spread*.16,height,Math.sin(a)*p.spread*.16));
      tube('stem',base,top,p.leafSize*.07);
      for(let node=1;node<=(lod===0?9:lod===1?5:3);node++){
        const origin=base.clone().lerp(top,node/(lod===0?10:lod===1?6:4));
        for(let leaf=0;leaf<(lod===2?3:5);leaf++){
          const direction=TAU*leaf/(lod===2?3:5)+node*.42;
          blade(origin,direction,p.leafSize,p.leafSize*.12,p.leafSize*.24);
          if(lod===0)for(let pin=1;pin<=3;pin++){
            const attachment=origin.clone().add(point(Math.sin(direction)*p.leafSize*pin/4,p.leafSize*.24*pin/4,Math.cos(direction)*p.leafSize*pin/4));
            blade(attachment,direction+.75,p.leafSize*.34,p.leafSize*.055,.006);
            blade(attachment,direction-.75,p.leafSize*.34,p.leafSize*.055,.006);
          }
        }
      }
    }
  }
  let triangles=0;
  const textures=new Set<Three.Texture>();
  for(const [slot,batch] of batches){
    const geometry=batch.build();if(!geometry)continue;
    const textureKind:AquaticTexture|undefined=slot==='leaf'?(species==='victoria'?'quilt':species==='lotus'||species==='nymphaea'?'radial':'parallel'):slot==='petal'?'petal':slot==='eye'?'eye':undefined;
    const map=textureKind?textureProvider?.(textureKind):undefined;
    if(map)textures.add(map);
    const normal=botany&&textureKind&&lod<2&&botany.surfaceRelief>0?textureProvider?.(textureKind,'normal'):undefined;
    if(normal)textures.add(normal);
    const isWetLeaf=slot==='leaf'&&species!=='lotus';
    const material=new Three.MeshStandardMaterial({
      color:colors[slot],map:map??null,normalMap:normal??null,
      normalScale:new Three.Vector2(botany?.surfaceRelief??0,botany?.surfaceRelief??0),
      roughness:slot==='leaf'?(botany?.leafRoughness??(isWetLeaf?.54:.80)):slot==='petal'||slot==='eye'?.78:.75,
      envMapIntensity:isWetLeaf?.38:.22,
      side:Three.DoubleSide,flatShading:lod===2,
    });
    material.name=slot;const mesh=new Three.Mesh(geometry,material);mesh.name=slot;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
    triangles+=geometry.getAttribute('position').count/3;
  }
  const bounds=new Three.Box3().setFromObject(group);
  const metadata:AssetMetadata={dimensions:tuple(bounds.getSize(point(0,0,0))),pivot:[0,0,0],bounds:{min:tuple(bounds.min),max:tuple(bounds.max)},
    connectors:[{id:'waterline',type:'surface',position:[0,0,0],rotation:[0,0,0],compatibleTags:['water','pond']},...(habit==='free-floating'?[]:[{id:'substrate',type:'surface' as const,position:[0,-p.depth,0] as VectorTuple,rotation:[0,0,0] as VectorTuple,compatibleTags:['sediment']}])],
    supportSurfaces:[],collisionBounds:[],materialSlots:group.children.map(child=>child.name),lodLevels:[0,1,2],styleTags:['aquatic',species,habit],exportSettings:{unitScale:1}};
  return {group,recipe,triangles,metadata,flowerFocus,setWind(_time:number,_strength:number,_direction:number){/* Static V1; current animation is a separate future capability. */},
    dispose(){for(const child of group.children){if(child instanceof Three.Mesh){child.geometry.dispose();(child.material as Three.Material).dispose();}}for(const texture of textures)texture.dispose();}};
}
