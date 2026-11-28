import * as Three from 'three';
import { styleValue } from '../model/assets/vegetation-style';
import type { StyleOptions,VegetationStyle } from '../model/assets/vegetation-style';
function paintedTexture(style:VegetationStyle,options:StyleOptions|undefined,bark:boolean){
  const retro=style==='retro-ps1',size=retro?Math.round(styleValue(style,options,'textureSize',64)):128;
  const pixels=new Uint8Array(size*size*4),strength=retro?.42:styleValue(style,options,'brushStrength',.55),scale=styleValue(style,options,'brushScale',3);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,k=(y*size+x)*4;
    const broad=Math.sin((u*scale*4+Math.sin(v*6.283)*.35)*6.283),fine=Math.cos((u*(bark?24:11)*scale+v*scale)*6.283);
    const stroke=.65+.26*broad+.09*fine,noise=(Math.sin(x*13.17+y*71.31)*43758.54)%1;
    let value=1-strength*(1-stroke)*.65+strength*.065*noise;
    if(retro){const steps=styleValue(style,options,'paletteSteps',12);value=Math.round(value*(steps-1))/(steps-1);}
    pixels[k]=pixels[k+1]=pixels[k+2]=Math.round(Math.max(0,Math.min(1,value))*255);pixels[k+3]=255;
  }
  const map=new Three.DataTexture(pixels,size,size,Three.RGBAFormat);map.wrapS=map.wrapT=Three.RepeatWrapping;
  map.magFilter=retro?Three.NearestFilter:Three.LinearFilter;map.minFilter=retro?Three.NearestFilter:Three.LinearFilter;
  map.generateMipmaps=false;map.needsUpdate=true;return map;
}
export function createArtMaterial(style:VegetationStyle,options:StyleOptions|undefined,base:Three.MeshStandardMaterial,bark:boolean):Three.Material{
  if(style==='toon'){
    const bands=Math.round(styleValue(style,options,'bands',3)),pixels=new Uint8Array(bands*4);
    for(let i=0;i<bands;i++){const value=Math.round(255*(.25+.75*i/(bands-1)));pixels.set([value,value,value,255],i*4);}
    const gradient=new Three.DataTexture(pixels,bands,1,Three.RGBAFormat);gradient.minFilter=gradient.magFilter=Three.NearestFilter;gradient.needsUpdate=true;
    return new Three.MeshToonMaterial({vertexColors:true,color:0xffffff,side:base.side,gradientMap:gradient});
  }
  if(style==='hand-painted'||style==='retro-ps1')base.map=paintedTexture(style,options,bark);
  if(style==='low-poly'||style==='voxel'||style==='retro-ps1')base.flatShading=true;
  return base;
}
export function disposePlantMaterial(material:Three.Material){
  if(material instanceof Three.MeshStandardMaterial)for(const texture of new Set([material.map,material.bumpMap,material.normalMap,material.roughnessMap]))texture?.dispose();
  if(material instanceof Three.MeshToonMaterial){material.map?.dispose();material.gradientMap?.dispose();}
  material.dispose();
}
