import { createAssetRandom } from '../model/assets/seed';
import type { TreeParameters } from '../model/assets/tree';
import { createFoliageAtlas } from './botanical-textures';

function surface(size:number){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas indisponível');
  return {canvas,ctx};
}
function noise(u:number,v:number,nx:number,ny:number,seed:number){
  const px=u*nx,py=v*ny,x=Math.floor(px),y=Math.floor(py),smooth=(t:number)=>t*t*(3-2*t),fx=smooth(px-x),fy=smooth(py-y);
  function lattice(ix:number,iy:number){
    const a=((ix%nx)+nx)%nx,b=((iy%ny)+ny)%ny;
    let h=Math.imul(a+seed,374761393)^Math.imul(b+seed,668265263);h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967295;
  }
  return (lattice(x,y)*(1-fx)+lattice(x+1,y)*fx)*(1-fy)+(lattice(x,y+1)*(1-fx)+lattice(x+1,y+1)*fx)*fy;
}
function clamp(value:number,min=0,max=1){return Math.min(max,Math.max(min,value));}
export interface BarkMapsV4 { albedo:HTMLCanvasElement; normal:HTMLCanvasElement; roughness:HTMLCanvasElement; }
/** Three correlated, tileable maps. No lighting is baked into the albedo. */
export function createBarkMapsV4(p:TreeParameters):BarkMapsV4{
  const size=1024,base=p.ornamental?[107,100,84]:p.species==='birch'?[196,190,169]:p.species==='willow'?[108,87,62]:p.species==='maple'?[120,106,91]:[114,83,59];
  const birch=!p.ornamental&&p.species==='birch',relief=p.barkRelief??0.8,moss=p.moss??0.15;
  const rng=createAssetRandom('polycraft-bark-v4/'+(p.ornamental?'ipe':p.species)),seed=Math.floor(rng()*1e6);
  const albedo=surface(size),normal=surface(size),roughness=surface(size);
  const a=albedo.ctx.createImageData(size,size),n=normal.ctx.createImageData(size,size),r=roughness.ctx.createImageData(size,size);
  const height=new Float32Array(size*size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,at=y*size+x;
    const warp=(noise(u,v,5,8,seed)-0.5)*0.10+(noise(u,v,15,19,seed+2)-0.5)*0.025;
    const broad=noise(u+warp,v,21,5,seed+11),grain=noise(u+warp,v,67,21,seed+37),fine=noise(u,v,180,145,seed+53);
    const plate=1-Math.pow(1-clamp(Math.abs(broad-0.47)*7),4);
    const crossCrack=Math.pow(Math.max(0,1-Math.abs(noise(u+warp,v,27,31,seed+81)-0.5)*13),6);
    const fleck=noise(u,v,9,15,seed+71);
    const lenticel=birch?Math.pow(Math.max(0,(noise(u,v,32,180,seed+93)-0.72)/0.28),0.7):0;
    const depth=birch?0.16*grain+0.035*fine-0.08*lenticel:0.54*plate+0.22*grain+0.065*fine-crossCrack*0.15;
    height[at]=depth*relief;
    const dark=(birch?lenticel*106:(1-plate)*42+crossCrack*17)*relief;
    const tint=(fleck-0.5)*29+(grain-0.5)*17+(fine-0.5)*12-dark;
    const mossMask=clamp((noise(u,v,8,7,seed+101)*0.65+noise(u,v,29,23,seed+111)*0.35-(1-moss*0.88))*4)*moss;
    const rgb=[58,82,43];
    for(let k=0;k<3;k++)a.data[at*4+k]=clamp((base[k]!+tint)*(1-mossMask)+rgb[k]!*mossMask,0,255);
    a.data[at*4+3]=255;
    const rough=clamp(0.66+(1-plate)*0.22+fleck*0.09+mossMask*0.09)*255;
    r.data[at*4]=r.data[at*4+1]=r.data[at*4+2]=rough;r.data[at*4+3]=255;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const at=y*size+x,dx=(height[y*size+(x+1)%size]!-height[y*size+(x+size-1)%size]!)*10;
    const dy=(height[((y+1)%size)*size+x]!-height[((y+size-1)%size)*size+x]!)*10;
    const length=Math.hypot(dx,dy,1);
    n.data[at*4]=127.5*(1-dx/length);n.data[at*4+1]=127.5*(1+dy/length);n.data[at*4+2]=127.5*(1+1/length);n.data[at*4+3]=255;
  }
  albedo.ctx.putImageData(a,0,0);normal.ctx.putImageData(n,0,0);roughness.ctx.putImageData(r,0,0);
  return {albedo:albedo.canvas,normal:normal.canvas,roughness:roughness.canvas};
}
const flowerPalettes={
  'ipe-yellow':['#a76509','#e4a81b','#ffdb58','#fff2a2'],
  'ipe-pink':['#9d3863','#d971a5','#efa9cc','#ffe2ee'],
  'ipe-purple':['#692e75','#ab58bd','#d88ee2','#f4c5ec'],
  'ipe-white':['#a99b78','#ddd3bc','#f8f1df','#fffdf6']
} as const;
function flower(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,angle:number,palette:readonly string[],buds:boolean){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  if(buds){
    const grad=ctx.createLinearGradient(-r,0,r,0);grad.addColorStop(0,palette[0]!);grad.addColorStop(0.55,palette[2]!);grad.addColorStop(1,palette[1]!);
    ctx.fillStyle=grad;ctx.beginPath();ctx.ellipse(0,-r*0.42,r*0.38,r*0.92,0,0,Math.PI*2);ctx.fill();ctx.restore();return;
  }
  ctx.fillStyle=palette[0]!;ctx.beginPath();ctx.moveTo(-r*0.16,r*0.85);ctx.quadraticCurveTo(-r*0.25,0,-r*0.46,-r*0.32);ctx.lineTo(r*0.46,-r*0.32);ctx.quadraticCurveTo(r*0.25,0,r*0.14,r*0.85);ctx.fill();
  const gradient=ctx.createRadialGradient(0,0,r*0.08,0,0,r);gradient.addColorStop(0,palette[0]!);gradient.addColorStop(0.40,palette[1]!);gradient.addColorStop(0.78,palette[2]!);gradient.addColorStop(1,palette[3]!);
  ctx.fillStyle=gradient;ctx.beginPath();
  for(let i=0;i<=90;i++){
    const t=i/90*Math.PI*2,rr=r*(0.80+0.18*Math.cos(t*5)+0.025*Math.sin(t*11)),xx=Math.cos(t)*rr,yy=Math.sin(t)*rr*0.83-r*0.22;
    if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy);
  }
  ctx.closePath();ctx.fill();
  ctx.fillStyle=palette[0]!;ctx.beginPath();ctx.ellipse(0,-r*0.18,r*0.22,r*0.15,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle=palette[1]!;ctx.lineWidth=Math.max(0.7,r*0.035);
  for(let i=0;i<5;i++){const t=i*Math.PI*2/5;ctx.beginPath();ctx.moveTo(Math.cos(t)*r*0.25,Math.sin(t)*r*0.2-r*0.22);ctx.quadraticCurveTo(Math.cos(t+0.1)*r*0.48,Math.sin(t+0.1)*r*0.43-r*0.22,Math.cos(t)*r*0.70,Math.sin(t)*r*0.55-r*0.22);ctx.stroke();}
  ctx.restore();
}
export function createFlowerAtlasV4(p:TreeParameters){
  const {canvas,ctx}=surface(1024),palette=flowerPalettes[p.ornamental??'ipe-pink'];
  for(let tile=0;tile<4;tile++){
    const rng=createAssetRandom('polycraft-flower-v4/'+tile),buds=p.bloomStage==='buds';
    ctx.save();ctx.translate(tile%2*512,Math.floor(tile/2)*512);ctx.beginPath();ctx.rect(10,10,492,492);ctx.clip();
    const spots:Array<{x:number;y:number;r:number;angle:number}>=[];
    for(let j=0;j<23;j++){
      const theta=j*Math.PI*(3-Math.sqrt(5)),radius=172*Math.sqrt((j+0.5)/23);
      const x=256+Math.cos(theta)*radius*(0.9+rng()*0.16),y=220+Math.sin(theta)*radius*0.78;
      spots.push({x,y,r:(buds?32:54)*(0.72+rng()*0.47),angle:(rng()-0.5)*Math.PI});
    }
    ctx.lineCap='round';ctx.strokeStyle='#716044';
    for(const spot of spots){ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(256,500);ctx.quadraticCurveTo(256+(spot.x-256)*0.4,320,spot.x,spot.y+spot.r*0.4);ctx.stroke();}
    spots.sort((a,b)=>a.y-b.y);
    for(const spot of spots)flower(ctx,spot.x,spot.y,spot.r,spot.angle,palette,buds);
    ctx.restore();
  }
  return canvas;
}
/** Ipê leaf sprays use palmate groups rather than the oak silhouette. */
export function createFoliageAtlasV4(p:TreeParameters){
  if(!p.ornamental)return createFoliageAtlas(p);
  const {canvas,ctx}=surface(1024);
  for(let tile=0;tile<4;tile++){
    const rng=createAssetRandom('polycraft-ipe-leaf/'+tile);
    ctx.save();ctx.translate(tile%2*512,Math.floor(tile/2)*512);ctx.beginPath();ctx.rect(10,10,492,492);ctx.clip();
    ctx.lineCap='round';ctx.strokeStyle='#736548';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(256,500);ctx.quadraticCurveTo(240,280,256,42);ctx.stroke();
    for(let j=0;j<9;j++){
      const y=448-j*44,side=j%2?1:-1,x=256+side*(80+rng()*57);
      ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(256,y+22);ctx.lineTo(x,y);ctx.stroke();
      for(let k=0;k<5;k++){
        const angle=(k-2)*0.58+side*0.32,len=(58+rng()*30)*(k===2?1.17:0.90),w=len*0.24;
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        const grad=ctx.createLinearGradient(-w,0,w,-len);grad.addColorStop(0,'#315f35');grad.addColorStop(0.5,'#65994c');grad.addColorStop(1,'#a3b967');
        ctx.fillStyle=grad;ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-w*1.3,-len*0.3,-w,-len*0.8,0,-len);ctx.bezierCurveTo(w,-len*0.8,w*1.3,-len*0.3,0,0);ctx.fill();
        ctx.strokeStyle='rgba(218,228,158,.48)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-len*0.92);ctx.stroke();ctx.restore();
      }
    }
    ctx.restore();
  }
  return canvas;
}
