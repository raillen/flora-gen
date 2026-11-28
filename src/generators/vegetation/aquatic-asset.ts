import * as Three from 'three';
import { aquaticCatalog, parseAquaticRecipe } from '../../model/assets/aquatic';
import type { AquaticRecipe } from '../../model/assets/aquatic';
import type { AssetMetadata, VectorTuple } from '../../model/assets/contract';
import { createAssetRandom } from '../../model/assets/seed';

type Slot = 'leaf' | 'stem' | 'root' | 'rim' | 'petal' | 'center' | 'eye';
export type AquaticTexture = 'radial' | 'quilt' | 'parallel' | 'petal' | 'eye';
export type AquaticTextureProvider = (kind: AquaticTexture) => Three.Texture | undefined;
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
function pad(radius:number,segments:number,rings:number,notch:number,curl:number,raised:boolean):Three.BufferGeometry {
  const positions=[0,0,0],uvs=[.5,.5],indices:number[]=[];
  for(let ring=1;ring<=rings;ring++)for(let i=0;i<=segments;i++){
    const a=notch/2+(TAU-notch)*i/segments,t=ring/rings;
    const r=radius*t*(1+.025*Math.sin(a*9)*t);
    positions.push(Math.cos(a)*r,radius*curl*(raised?.20*t*t:.018*t*Math.sin(a*9)),Math.sin(a)*r);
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
  const {species,lod}=recipe,habit=aquaticCatalog[species].habit;
  const segments=[32,16,8][lod]!,rings=[4,2,1][lod]!,lengthSegments=[10,5,2][lod]!;
  const group=new Three.Group();group.name='Aquatic_'+species;
  const batches=new Map<Slot,MeshBatch>();
  const colors:Record<Slot,string>={leaf:p.leafColor,stem:'#66814a',root:'#694d39',rim:'#8d593f',petal:p.flowerColor,center:'#e8b92e',eye:'#ffffff'};
  function add(slot:Slot,geometry:Three.BufferGeometry,position=point(0,0,0),angle=0,scale=point(1,1,1)):void {
    let batch=batches.get(slot);if(!batch){batch=new MeshBatch();batches.set(slot,batch);}
    const q=new Three.Quaternion().setFromAxisAngle(point(0,1,0),angle);
    batch.add(geometry,new Three.Matrix4().compose(position,q,scale));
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
      const taper=Math.max(.025,Math.sin(Math.PI*v)**.78);
      const side=(u-.5)*width*taper;
      return point(side,rise*v+p.curl*width*Math.sin(Math.PI*v)*(petal?1:.5)+Math.abs(side)*.18,length*v);
    });
    add(slot,geometry,origin,angle);
  }
  function flower(origin:Three.Vector3,size:number,lotus=false,eye=false):void {
    const layers=eye?1:lod===0?3:lod===1?2:1;
    for(let layer=0;layer<layers;layer++){
      const petals=eye?6:Math.max(5,Math.round((lotus?12:10)/(lod+1)));
      for(let i=0;i<petals;i++){
        const a=TAU*i/petals+layer*.29;
        blade(origin,a,size*(.5-layer*.10),size*(eye?.32:.26),size*(.12+layer*.16),eye&&i===0?'eye':'petal',true);
      }
    }
    add('center',new Three.SphereGeometry(size*(lotus?.17:.10),Math.max(6,segments/2),4),origin.clone().add(point(0,size*.12,0)),0,point(1,.65,1));
  }
  const count=Math.max(1,Math.ceil(p.count/(lod===0?1:lod===1?1.6:2.8)));
  let flowerFocus:VectorTuple|undefined;
  if(species==='victoria'||species==='nymphaea'||species==='lotus'){
    for(let i=0;i<count;i++){
      const a=i*2.399963+random()*.22,r=(i===0?0:Math.sqrt((i+.2)/count))*p.spread*.42;
      const center=point(Math.cos(a)*r,species==='lotus'?p.height*(.45+random()*.5):.015,Math.sin(a)*r);
      const radius=p.leafSize*(.43+random()*.10);
      tube('stem',point(0,-p.depth,0),center,radius*.025);
      add('leaf',pad(radius,segments,rings,species==='nymphaea'?.65:0,p.curl,species==='lotus'),center,a);
      if(species==='victoria'){
        const lip=radius*(.06+.15*p.curl);
        add('rim',surface(1,segments,(u,v)=>point(Math.cos(u*TAU)*radius*(1-v*.025),v*lip,Math.sin(u*TAU)*radius*(1-v*.025))),center,a);
        if(lod===0)for(let vein=0;vein<12;vein++){
          const b=TAU*vein/12; tube('rim',center.clone().add(point(0,-radius*.012,0)),center.clone().add(point(Math.cos(b)*radius*.94,-radius*.012,Math.sin(b)*radius*.94)),radius*.006);
        }
      }
    }
    if(p.bloom>0){
      const center=point(p.spread*.18,species==='lotus'?p.height*1.06:Math.max(.025,p.height*p.bloom),-p.spread*.13);
      tube('stem',point(0,-p.depth,0),center,p.flowerSize*.035);flower(center,p.flowerSize*p.bloom,species==='lotus');flowerFocus=tuple(center);
    }
  }else if(species==='hyacinth'){
    for(let i=0;i<count;i++){
      const a=TAU*i/count+random()*.2,origin=point(Math.cos(a)*p.spread*.10,p.height*.23,Math.sin(a)*p.spread*.10);
      const bulb=origin.clone().multiplyScalar(.55);bulb.y=p.height*.11;
      add('stem',new Three.SphereGeometry(p.leafSize*.19,Math.max(6,segments/2),4),bulb,a,point(.8,1.5,.8));
      tube('stem',point(0,0,0),origin,p.leafSize*.05);blade(origin,a,p.leafSize,p.leafSize*.66,p.height*.38);
      tube('root',point(0,0,0),point(Math.cos(a)*p.spread*.14,-p.depth*(.65+random()*.35),Math.sin(a)*p.spread*.14),p.leafSize*.015);
    }
    if(p.bloom>0){
      tube('stem',point(0,0,0),point(0,p.height,0),p.leafSize*.04);
      const flowers=Math.max(1,Math.round((8-lod*2)*p.bloom));
      for(let i=0;i<flowers;i++){const a=i*2.4;const center=point(Math.cos(a)*p.flowerSize*.4,p.height*(.58+.42*i/flowers),Math.sin(a)*p.flowerSize*.4);flower(center,p.flowerSize,false,true);}
      flowerFocus=[0,p.height,0];
    }
  }else if(species==='duckweed'){
    for(let i=0;i<count;i++){
      const a=i*2.399963,r=Math.sqrt((i+.5)/count)*p.spread*.48,center=point(Math.cos(a)*r,random()*p.height*.1,Math.sin(a)*r);
      add('leaf',pad(p.leafSize*.5,Math.max(6,segments/2),1,0,p.curl,false),center,a,point(1,1,.72));
      if(lod<2)tube('root',center,center.clone().add(point(0,-p.depth*(.5+random()*.5),0)),p.leafSize*.035);
    }
  }else if(species==='cattail'){
    for(let i=0;i<count;i++){
      const a=i*2.399963,r=random()*p.spread*.38,base=point(Math.cos(a)*r,-p.depth,Math.sin(a)*r);
      const h=p.height*(.65+random()*.35);
      blade(base,a,p.spread*.55,p.leafSize,h+p.depth);
      if(i%3===0&&p.bloom>0){
        const top=base.clone().add(point(0,h+p.depth,0));tube('stem',base,top,p.leafSize*.17);
        const spikeHeight=h*.17*p.bloom;
        add('rim',new Three.CylinderGeometry(p.flowerSize*.45,p.flowerSize*.45,spikeHeight,Math.max(6,segments/2)),top.clone().add(point(0,-spikeHeight*.55,0)));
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
    const material=new Three.MeshStandardMaterial({color:colors[slot],map:map??null,roughness:slot==='leaf'?(species==='lotus'?.8:.48):.75,side:Three.DoubleSide,flatShading:lod===2});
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
