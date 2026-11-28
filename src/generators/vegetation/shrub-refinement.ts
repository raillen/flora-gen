import type { ShrubType,ShrubRecipe } from '../../model/assets/shrub';
import type { PlantMesh,Vec } from './cartoon-geometry';
import { add,scale } from './cartoon-geometry';
const clamp=(value:number)=>Math.max(0,Math.min(1,value));
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(v:Vec):Vec=>scale(v,1/Math.max(1e-9,Math.hypot(...v)));
const sub=(a:Vec,b:Vec):Vec=>add(a,scale(b,-1));
/** Keep the primary shoots and replace redundant distal splits with longer leafy shoots. */
export function refinedBranchCount(type:ShrubType,level:number){
  if(level===1)return type==='hydrangea'?3:type==='upright'?4:5;
  return level===2?2:1;
}
export function refinedAttachment(level:number,index:number,count:number,baseFill:number){
  const fraction=(index+.5)/count;
  return level===1?.035+.91*Math.pow(fraction,1+baseFill*.8):.16+.78*fraction;
}
export function refinedLeafDetail(recipe:ShrubRecipe,leafLength:number,cartoonDetail:number){
  const high=recipe.refinement?.detail==='high';
  if(recipe.lod>0)return 1;
  if(recipe.parameters.type==='hydrangea')return high?8:4;
  if(recipe.style==='cartoon')return Math.max(2,Math.round(cartoonDetail/(high?4:7)));
  if(recipe.style==='toon')return high?3:2;
  return high?4:leafLength<.095?2:3;
}
export function refinedLeafPigment(tint:number,position:Vec,height:number){
  const exposure=clamp(position[1]/Math.max(height,.001));
  // Muted interior leaves, younger and warmer outer tips; no per-face noise.
  return tint*(.80+.20*exposure);
}
function vertex(mesh:PlantMesh,point:Vec,normal:Vec,u:number,v:number,color:Vec,weight:number){
  const index=mesh.positions.length/3;
  mesh.positions.push(...point);mesh.normals.push(...normal);mesh.uvs.push(u,v);mesh.colors.push(...color);mesh.weights.push(weight);
  return index;
}
/** Four broad, individually curved sepals. Each has a central ridge and a cupped tip.
 * The same organ is used by the geometry renderer and the distant CPU atlas.
 */
export function appendHydrangeaFloret(mesh:PlantMesh,center:Vec,axis:Vec,diameter:number,color:Vec,rotation:number,highDetail:boolean){
  const normal=unit(axis),right=unit(cross(normal,Math.abs(normal[1])>.93?[1,0,0]:[0,1,0])),up=unit(cross(normal,right));
  for(let petal=0;petal<4;petal++){
    const angle=rotation+petal*Math.PI/2,direction=add(scale(right,Math.cos(angle)),scale(up,Math.sin(angle))),side=unit(cross(normal,direction));
    const point=(length:number,width:number,height:number)=>add(center,add(scale(direction,diameter*length),add(scale(side,diameter*width),scale(normal,diameter*height))));
    const start=vertex(mesh,point(.035,0,0),normal,.5,0,scale(color,.73),0);
    const left=vertex(mesh,point(.29,-.22,.03),unit(add(normal,scale(side,-.28))),0,.55,color,.25);
    const ridge=vertex(mesh,point(.31,0,.11),normal,.5,.60,scale(color,1.05),.30);
    const rightIndex=vertex(mesh,point(.29,.22,.03),unit(add(normal,scale(side,.28))),1,.55,color,.25);
    const tip=vertex(mesh,point(.51,0,.07),unit(add(normal,scale(direction,.22))),.5,1,scale(color,.95),.40);
    mesh.indices.push(start,left,ridge,start,ridge,rightIndex,left,tip,ridge,ridge,tip,rightIndex);
    if(highDetail){
      const shoulderLeft=vertex(mesh,point(.43,-.15,.06),normal,.12,.82,color,.36),shoulderRight=vertex(mesh,point(.43,.15,.06),normal,.88,.82,color,.36);
      mesh.indices.splice(mesh.indices.length-6,6,left,shoulderLeft,ridge,shoulderLeft,tip,ridge,ridge,tip,shoulderRight,ridge,shoulderRight,rightIndex);
    }
  }
  const top=vertex(mesh,add(center,scale(normal,diameter*.08)),normal,.5,.5,scale(color,.58),.08);
  const ring: number[]=[];
  for(let i=0;i<4;i++){const a=i*Math.PI/2;ring.push(vertex(mesh,add(center,add(scale(right,diameter*.065*Math.cos(a)),scale(up,diameter*.065*Math.sin(a)))),normal,.5,.1,scale(color,.70),0));}
  for(let i=0;i<4;i++)mesh.indices.push(top,ring[i]!,ring[(i+1)%4]!);
}
/** A tapered petiole bridges the attachment and leaf blade, rather than floating the blade. */
export function appendShrubPetiole(mesh:PlantMesh,position:Vec,direction:Vec,normal:Vec,length:number,width:number,color:Vec):Vec{
  const end=add(position,scale(direction,length)),side=unit(cross(direction,normal)),half=Math.min(width*.045,length*.16),base=mesh.positions.length/3;
  const points=[add(position,scale(side,-half)),add(position,scale(side,half)),add(end,scale(side,half*.5)),add(end,scale(side,-half*.5))];
  const face=unit(cross(sub(points[1]!,points[0]!),sub(points[2]!,points[0]!)));
  for(const [i,point] of points.entries())vertex(mesh,point,face,.5,i<2?0:.15,scale(color,.68),i<2?0:.08);
  mesh.indices.push(base,base+1,base+2,base,base+2,base+3);return end;
}

/** Three bands of deterministic occupancy targets. No mass is emitted; these are search targets only. */
export function shrubFillTargets(recipe:ShrubRecipe,phase:number):Vec[]{
  const {parameters:p,refinement}=recipe;
  if(!refinement||refinement.crownFill===0)return [];
  const count=Math.max(1,Math.round(p.stemCount*refinement.crownFill*(p.type==='hydrangea'?.65:1.4))),targets:Vec[]=[];
  const levels=p.type==='spreading'?[.14,.31,.54]:p.type==='upright'?[.23,.51,.79]:[.19,.48,.77];
  for(const [band,height] of levels.entries())for(let i=0;i<count;i++){
    const angle=phase+band*.78+i*Math.PI*2/count;
    if(p.type==='hedge'){
      const x=((i+.5)/count-.5)*p.width*.91,z=(i%2===0?-1:1)*p.depth*.40;
      targets.push([x,height*p.height,z]);
    }else{
      const radius=p.type==='upright'?.84:p.type==='spreading'?.90:band===1?.88:.72;
      targets.push([Math.cos(angle)*p.width*.5*radius,height*p.height,Math.sin(angle)*p.depth*.5*radius]);
    }
  }
  return targets;
}
