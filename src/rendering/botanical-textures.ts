import { createAssetRandom } from '../../model/assets/seed';
import type { TreeParameters } from '../../model/assets/tree';

function canvas(size:number){const result=document.createElement('canvas');result.width=result.height=size;const ctx=result.getContext('2d');if(!ctx)throw new Error('Canvas indisponível');return {canvas:result,ctx};}
const leafColors={spring:['#659b42','#b5cf67','#4b7735'],summer:['#376d37','#92b658','#244e30'],autumn:['#ad592c','#e8b34c','#783c26'],winter:['#847343','#b2a066','#64513a']} as const;
function drawLeaf(ctx:CanvasRenderingContext2D,x:number,y:number,angle:number,length:number,width:number,species:TreeParameters['species'],colors:readonly string[],random:()=>number){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(width,length);
  ctx.beginPath();ctx.moveTo(0,0);
  if(species==='oak'){
    ctx.bezierCurveTo(-0.32,-0.1,-0.65,-0.14,-0.4,-0.25);ctx.bezierCurveTo(-1,-0.28,-0.83,-0.49,-0.43,-0.49);
    ctx.bezierCurveTo(-0.89,-0.59,-0.56,-0.75,-0.26,-0.71);ctx.quadraticCurveTo(-0.32,-0.91,0,-1);
    ctx.quadraticCurveTo(0.32,-0.91,0.26,-0.71);ctx.bezierCurveTo(0.56,-0.75,0.89,-0.59,0.43,-0.49);
    ctx.bezierCurveTo(0.83,-0.49,1,-0.28,0.4,-0.25);ctx.bezierCurveTo(0.65,-0.14,0.32,-0.1,0,0);
  }else if(species==='maple'){
    for(const [a,b] of [[-0.27,-0.16],[-0.77,-0.22],[-0.52,-0.48],[-0.94,-0.63],[-0.29,-0.63],[-0.21,-0.91],[0,-1],[0.21,-0.91],[0.29,-0.63],[0.94,-0.63],[0.52,-0.48],[0.77,-0.22],[0.27,-0.16],[0,0]])ctx.lineTo(a!,b!);
  }else if(species==='birch'){
    for(let i=1;i<=14;i++){const t=i/14;ctx.lineTo(-Math.sin(Math.PI*t)*(i%2?0.85:0.69),-t);}
    for(let i=13;i>=0;i--){const t=i/14;ctx.lineTo(Math.sin(Math.PI*t)*(i%2?0.85:0.69),-t);}
  }else{ctx.bezierCurveTo(-0.83,-0.27,-0.68,-0.75,0,-1);ctx.bezierCurveTo(0.51,-0.74,0.65,-0.31,0,0);}
  ctx.closePath();
  const gradient=ctx.createLinearGradient(-0.8,0,0.7,-1);gradient.addColorStop(0,colors[2]!);gradient.addColorStop(0.40,colors[0]!);gradient.addColorStop(0.72,colors[1]!);gradient.addColorStop(1,colors[0]!);
  ctx.fillStyle=gradient;ctx.fill();
  ctx.save();ctx.clip();ctx.strokeStyle='rgba(221,235,164,.36)';ctx.lineWidth=0.035;ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-0.06,-0.46,0,-0.95);ctx.stroke();
  ctx.strokeStyle='rgba(209,228,149,.22)';ctx.lineWidth=0.018;
  for(let i=1;i<=5;i++){const t=i*0.14;ctx.beginPath();ctx.moveTo(0,-t);ctx.quadraticCurveTo(-0.26,-t-0.035,-0.57,-t-0.14);ctx.moveTo(0,-t);ctx.quadraticCurveTo(0.26,-t-0.035,0.57,-t-0.14);ctx.stroke();}
  ctx.globalAlpha=0.1;ctx.fillStyle='#f6e8ad';for(let i=0;i<9;i++)ctx.fillRect(random()*1.4-0.7,-random(),0.028,0.014);
  ctx.restore();ctx.restore();
}
/** Four original RGBA branch sprays. Transparent pixels are produced by Canvas, not a background-removal heuristic. */
export function createFoliageAtlas(parameters:TreeParameters){
  const {canvas:atlas,ctx}=canvas(1024),size=512;
  const colors=parameters.health==='dry'?['#89774a','#c5b477','#5b4c31']:leafColors[parameters.season];
  for(let tile=0;tile<4;tile++){
    const rng=createAssetRandom('polycraft-botany-v3/'+parameters.species+'/'+tile);
    ctx.save();ctx.translate(tile%2*size,Math.floor(tile/2)*size);ctx.beginPath();ctx.rect(9,9,494,494);ctx.clip();
    const hanging=parameters.species==='willow',leafWidth=hanging?5.5:parameters.species==='maple'?17:13;
    const stemX=256+(rng()-0.5)*38,stemY=493;
    ctx.strokeStyle='#766449';ctx.lineCap='round';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(stemX,stemY);ctx.quadraticCurveTo(256,250,256,34);ctx.stroke();
    const sprays=10;
    for(let i=0;i<sprays;i++){
      const fraction=(i+1)/(sprays+1),baseY=stemY-420*fraction,side=i%2===0?-1:1;
      const reach=(130+64*Math.sin(fraction*Math.PI))*(0.81+rng()*0.21);
      const tipX=256+side*reach,tipY=baseY-70-rng()*24;
      ctx.strokeStyle=i%3===0?'#817550':'#756943';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(256,baseY);ctx.quadraticCurveTo(256+side*reach*0.42,baseY-53,tipX,tipY);ctx.stroke();
      for(let j=0;j<10;j++){
        const f=(j+0.7)/10,xx=256+side*reach*f,yy=baseY-(baseY-tipY)*f;
        const a=side*(0.8+(j%2?0.65:-0.63))+(rng()-0.5)*0.75;
        const length=(hanging?65:45)*(0.74+rng()*0.55)*(1-0.17*f);
        drawLeaf(ctx,xx,yy,a,length,leafWidth*(0.76+rng()*0.5),parameters.species,colors,rng);
      }
    }
    for(let i=0;i<20;i++){
      const f=(i+0.7)/20;
      drawLeaf(ctx,256+(rng()-0.5)*32,stemY-430*f,(i%2===0?1:-1)*(0.35+rng()*0.65),35+rng()*22,leafWidth,parameters.species,colors,rng);
    }
    ctx.restore();
  }
  return atlas;
}
/** Tileable procedural bark with correlated vertical strata, ridges and birch lenticels. */
export function createBarkTexture(parameters:TreeParameters){
  const {canvas:texture,ctx}=canvas(512),size=texture.width,random=createAssetRandom('polycraft-bark-v3/'+parameters.species);
  const birch=parameters.species==='birch',base=birch?[184,180,155]:parameters.species==='willow'?[108,87,62]:[112,80,54];
  const image=ctx.createImageData(size,size),phases=Array.from({length:6},()=>random()*Math.PI*2);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size*Math.PI*2,v=y/size*Math.PI*2;
    const warp=0.15*Math.sin(v*2+phases[0]!)+0.055*Math.sin(v*7+phases[1]!);
    const line=Math.sin((u+warp)*17+phases[2]!)+0.34*Math.sin((u+warp)*31+phases[3]!);
    const grain=Math.sin(u*73+v*2+phases[4]!)*Math.cos(v*11+phases[5]!);
    const groove=Math.pow(Math.max(0,line),7)*16;
    const mottling=7*Math.sin(u*3+v*2)+5*Math.sin(u*9-v*3);
    const value=birch?mottling+grain*4-groove*0.25:mottling+grain*7+line*9-groove;
    const at=(y*size+x)*4;
    for(let k=0;k<3;k++)image.data[at+k]=Math.max(0,Math.min(255,base[k]!+value));
    image.data[at+3]=255;
  }
  ctx.putImageData(image,0,0);
  if(birch){for(let i=0;i<105;i++){const x=random()*size,y=random()*size,w=4+random()*47,h=1+random()*5;ctx.fillStyle=i%5===0?'#746e60':'#4d483d';for(const offset of [-size,0,size])ctx.fillRect(x+offset,y,w,h);}}
  return texture;
}
