import { createAssetRandom,deriveAssetSeed } from '../../model/assets/seed';
import type { TreeRecipe } from '../../model/assets/tree';
import { styleDetail,styleLeafCoverage } from '../../model/assets/vegetation-style';
import { applyStyleGeometry } from './style-geometry';
import { appendOrganicWood } from './wood-v7';
import { add,scale,linearColor,plantMesh,crownVolume,crownPoint,surfaceLeaves,blossom,GOLDEN } from './cartoon-geometry';
import type { Vec } from './cartoon-geometry';
const profiles={oak:{spread:0.28,top:0.70,lobes:7,vertical:0.87},willow:{spread:0.35,top:0.75,lobes:9,vertical:1.18},maple:{spread:0.29,top:0.72,lobes:6,vertical:0.85},birch:{spread:0.19,top:0.78,lobes:5,vertical:1.25}} as const;
export function generateCartoonTree(recipe:TreeRecipe){
  const p=recipe.parameters,random=createAssetRandom(deriveAssetSeed(recipe.seed,'cartoon-v1')),phase=random()*Math.PI*2;
  const age=p.age==='young'?.67:p.age==='old'?1.12:1,h=p.height*age,r=p.trunkRadius*age*1.18;
  const profile=p.ornamental?{spread:0.35,top:0.73,lobes:8,vertical:.72}:profiles[p.species];
  const bark=plantMesh('bark'),foliage=plantMesh('foliage'),flowers=plantMesh('flowers');
  const lean=p.curvature*h*.13,top:Vec=[Math.cos(phase)*lean,h*profile.top,Math.sin(phase)*lean];
  const detail=styleDetail(recipe.style,recipe.styleOptions,recipe.lod===0?14:recipe.lod===1?9:5,recipe.lod),coverage=styleLeafCoverage(recipe.style,recipe.styleOptions);
  const wood={phase,twist:.22,barkScale:1,flare:.52,rootExposure:p.rootExposure,rootCount:5};
  appendOrganicWood(bark,[[0,0,0],[0,h*.20,0],scale(top,.65),top],r,r*.13,detail*2,detail*2,wood);
  const woodColor=linearColor(p.species==='birch'?'#c6b99a':'#aa7447');
  const leafColor=linearColor(p.health==='dry'?'#a78f48':p.season==='autumn'?'#db9242':p.season==='spring'?'#8eb65a':'#69a14b');
  const stage=p.bloomStage??(p.ornamental?'bloom':'foliage'),visible=p.health!=='dead'&&stage!=='bare'&&p.season!=='winter';
  const bloom=p.health!=='dead'&&['buds','bloom','fading'].includes(stage);
  const bloomColor=linearColor(p.ornamental==='ipe-yellow'?'#efc947':p.ornamental==='ipe-white'?'#fff0d9':p.ornamental==='ipe-purple'?'#bd82d5':'#e68cb0');
  const shape=p.crownShape??'natural',widthFactor=shape==='columnar'?.66:shape==='spreading'?1.23:shape==='open'?1.12:1;
  const count=Math.max(3,Math.round(profile.lobes*p.density)+2),wide=h*profile.spread*p.crownWidth*widthFactor*(p.branchSpread??1);
  const vertical=profile.vertical*(shape==='columnar'?1.25:shape==='spreading'?.75:shape==='rounded'?.94:1),leafDensity=p.leafDensity??1,flowerDensity=p.flowerDensity??.85;
  for(let i=0;i<count;i++){
    const a=phase+i*GOLDEN,rad=i===0?0:wide*(.57+random()*.38),level=i===0?1:0.58+random()*.32;
    const offset=rad*(1+(p.asymmetry??.3)*.22*Math.sin(a-phase));
    const center:Vec=[top[0]+Math.cos(a)*offset,h*profile.top*level,top[2]+Math.sin(a)*offset];
    const start:Vec=[top[0]*.45,h*((p.branchStart??.32)+i/count*.20),top[2]*.45],end=add(center,[0,-wide*.18,0]);
    appendOrganicWood(bark,[start,add(start,[0,h*.13,0]),scale(add(start,end),.5),end],r*(.36-i/count*.12),r*.045,detail,detail,{...wood,phase:a,rootExposure:0,rootCount:0,flare:.15});
    const size=wide*(i===0?.74:.52+random()*.18),radii:Vec=[size,size*vertical,size*(.80+random()*.2)];
    if(visible&&leafDensity>0&&(!p.ornamental||!bloom||leafDensity>.92)){
      const leafRadii:Vec=scale(radii,.65+.35*leafDensity);
      crownVolume(foliage,center,leafRadii,leafColor,a,.75,detail);
      if(recipe.lod!==2)surfaceLeaves(foliage,center,leafRadii,Math.round((recipe.lod===0?104:30)*leafDensity*coverage),size*.44*(p.leafScale??1),leafColor,a,.75);
    }
    if(bloom&&flowerDensity>0){
      // Flower masses use the same sculpted silhouette, with independent petal geometry on their surface.
      if(p.ornamental&&stage==='bloom'&&flowerDensity>.55)crownVolume(flowers,center,scale(radii,.75+.25*flowerDensity),bloomColor,a,.85,detail);
      const n=Math.round((recipe.lod===0?42:recipe.lod===1?18:7)*flowerDensity*(stage==='buds'?.55:stage==='fading'?.40:1));
      for(let j=0;j<n;j++){const y=1-2*(j+.5)/n,angle=j*GOLDEN+a,radial=Math.sqrt(1-y*y),normal:Vec=[Math.cos(angle)*radial,y,Math.sin(angle)*radial];const spot=add(crownPoint(center,radii,Math.acos(y),angle,a,.85),scale(normal,size*.025));blossom(flowers,spot,normal,size*.32*(p.flowerScale??1)*(stage==='buds'?.45:1),bloomColor);}
    }
  }
  for(let i=0;i<bark.colors.length;i++)bark.colors[i]=bark.colors[i]!*woodColor[i%3]!;
  return {meshes:applyStyleGeometry([bark,foliage,flowers].filter(m=>m.indices.length),recipe.style,recipe.styleOptions,recipe.lod),flowerStats:undefined,flowerFocus:undefined};
}
