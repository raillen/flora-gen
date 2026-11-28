import * as Three from 'three';
import type { AquaticTexture, AquaticTextureProvider } from '../../generators/vegetation/aquatic-asset';
import radial from '../../assets/aquatic/radial.svg';
import quilt from '../../assets/aquatic/quilt.svg';
import parallel from '../../assets/aquatic/parallel.svg';
import petal from '../../assets/aquatic/petal.svg';
import eye from '../../assets/aquatic/eye.svg';

const urls:Record<AquaticTexture,string>={radial,quilt,parallel,petal,eye};
export async function loadAquaticTextures():Promise<AquaticTextureProvider>{
  const canvases=new Map<AquaticTexture,HTMLCanvasElement>();
  await Promise.all((Object.keys(urls) as AquaticTexture[]).map(async kind=>{
    const image=new Image();image.src=urls[kind];await image.decode();
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas indisponível');
    context.drawImage(image,0,0,512,512);canvases.set(kind,canvas);
  }));
  return kind=>{const canvas=canvases.get(kind);if(!canvas)return undefined;const texture=new Three.CanvasTexture(canvas);texture.encoding=Three.sRGBEncoding;return texture;};
}
