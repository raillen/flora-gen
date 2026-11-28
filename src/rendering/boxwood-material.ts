import * as Three from 'three';

export interface BoxwoodLeafPixels {
  size:number;
  albedo:Uint8Array;
  normal:Uint8Array;
  roughness:Uint8Array;
}
const clamp=(value:number)=>Math.max(0,Math.min(1,value));
/** Neutral pigment multiplier; the leaf's base hue comes from vertex color.
 * The midrib and paired lateral veins follow the longitudinal UV of each actual leaf.
 */
export function generateBoxwoodLeafPixels(size=128):BoxwoodLeafPixels{
  if(!Number.isInteger(size)||size<32||size>512)throw new Error('Resolução foliar inválida.');
  const albedo=new Uint8Array(size*size*4),normal=new Uint8Array(albedo.length),roughness=new Uint8Array(albedo.length),height=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5)/size,v=(y+.5)/size,center=Math.abs(u-.5),at=y*size+x,pixel=at*4;
    const midrib=Math.exp(-Math.pow((u-.5)/.022,2));
    const lateral=Math.exp(-Math.pow(Math.sin(Math.PI*(v*8-center*3.6))/.17,2))*(1-Math.min(1,center*1.7));
    const grain=.5+.25*Math.sin(u*83+Math.sin(v*47)*2)+.25*Math.sin(v*117+u*63);
    const vein=Math.max(midrib,lateral*.45)*Math.sin(Math.PI*v)**.45;
    height[at]=vein*.027+grain*.002;
    const tone=clamp(.83+.11*grain+.08*vein-.07*center);
    const rough=clamp(.54+.20*grain+.13*vein);
    for(let c=0;c<3;c++){albedo[pixel+c]=Math.round(tone*255);roughness[pixel+c]=Math.round(rough*255);}
    albedo[pixel+3]=roughness[pixel+3]=255;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const at=(y*size+x)*4,dx=(height[y*size+Math.min(size-1,x+1)]!-height[y*size+Math.max(0,x-1)]!)*size*.18,dy=(height[Math.min(size-1,y+1)*size+x]!-height[Math.max(0,y-1)*size+x]!)*size*.18,len=Math.hypot(dx,dy,1);
    normal[at]=Math.round(127.5*(1-dx/len));normal[at+1]=Math.round(127.5*(1-dy/len));normal[at+2]=Math.round(127.5*(1+1/len));normal[at+3]=255;
  }
  return {size,albedo,normal,roughness};
}
function leafTexture(data:Uint8Array,size:number){
  const texture=new Three.DataTexture(data,size,size,Three.RGBAFormat);
  texture.magFilter=Three.LinearFilter;texture.minFilter=Three.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;texture.needsUpdate=true;
  return texture;
}
let cachedPixels:BoxwoodLeafPixels|undefined;
export function configureBoxwoodLeafMaterial(material:Three.MeshStandardMaterial,gloss:number){
  const pixels=cachedPixels??=generateBoxwoodLeafPixels();
  material.map=leafTexture(pixels.albedo,pixels.size);
  // Neutral multiplier is authored in linear space, not a photographic sRGB color.
  material.normalMap=leafTexture(pixels.normal,pixels.size);material.normalScale.set(.55,.55);
  material.roughnessMap=leafTexture(pixels.roughness,pixels.size);
  material.roughness=1-clamp(gloss)*.65;material.emissive.set('#2c451c');material.emissiveIntensity=.07;
  material.needsUpdate=true;
}
