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
  const normals=new Map<AquaticTexture,HTMLCanvasElement>();
  await Promise.all((Object.keys(urls) as AquaticTexture[]).map(async kind=>{
    const image=new Image();image.src=urls[kind];await image.decode();
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas indisponível');
    context.drawImage(image,0,0,512,512);canvases.set(kind,canvas);
    const size=512,pixels=context.getImageData(0,0,size,size).data;
    const normal=document.createElement('canvas');normal.width=normal.height=size;
    const normalContext=normal.getContext('2d');if(!normalContext)throw new Error('Canvas indisponível');
    const output=normalContext.createImageData(size,size);
    const height=(x:number,y:number)=>{const offset=(Math.min(size-1,Math.max(0,y))*size+Math.min(size-1,Math.max(0,x)))*4;return (.2126*pixels[offset]!+.7152*pixels[offset+1]!+.0722*pixels[offset+2]!)/255;};
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=(height(x-1,y)-height(x+1,y))*2.8,dy=(height(x,y+1)-height(x,y-1))*2.8;
      const length=Math.hypot(dx,dy,1),i=(y*size+x)*4;
      output.data[i]=(dx/length*.5+.5)*255;output.data[i+1]=(dy/length*.5+.5)*255;output.data[i+2]=(1/length*.5+.5)*255;output.data[i+3]=255;
    }
    normalContext.putImageData(output,0,0);normals.set(kind,normal);
  }));
  return (kind,channel='color')=>{const canvas=(channel==='normal'?normals:canvases).get(kind);if(!canvas)return undefined;const texture=new Three.CanvasTexture(canvas);texture.colorSpace=channel==='normal'?Three.NoColorSpace:Three.SRGBColorSpace;return texture;};
}
