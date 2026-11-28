import { generateBotanicalShrubV3 } from './shrub-v3';
import { generateBoxwoodV2 } from './boxwood-v2';
import { createAssetRandom,deriveAssetSeed } from '../../model/assets/seed';
import { parseShrubRecipe } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import { styleDetail,styleLeafCoverage } from '../../model/assets/vegetation-style';
import { applyStyleGeometry } from './style-geometry';
import { appendOrganicWood } from './wood-v7';
import { plantMesh,linearColor,crownVolume,crownPoint,surfaceLeaves,blossom,GOLDEN,add,scale } from './cartoon-geometry';
import type { Vec } from './cartoon-geometry';
export function generateShrubGeometry(input:ShrubRecipe){
  const recipe=parseShrubRecipe(input);if(recipe.generatorVersion===3)return generateBotanicalShrubV3(recipe).meshes;if(recipe.generatorVersion===2)return generateBoxwoodV2(recipe).meshes;
  const p=recipe.parameters,rng=createAssetRandom(deriveAssetSeed(recipe.seed,'shrub-v1'));
  const bark=plantMesh('bark'),foliage=plantMesh('foliage'),flowers=plantMesh('flowers');
  const leafColor=linearColor(p.leafColor),flowerColor=linearColor(p.flowerColor),woodColor=linearColor('#846344');
  const detail=styleDetail(recipe.style,recipe.styleOptions,recipe.lod===0?12:recipe.lod===1?8:4,recipe.lod),cartoon=recipe.style!=='stylized',phase=rng()*Math.PI*2,coverage=styleLeafCoverage(recipe.style,recipe.styleOptions);
  const count=Math.max(3,Math.round(p.stemCount*(recipe.lod===2?.65:1)));
  for(let i=0;i<count;i++){
    const angle=phase+i*GOLDEN,ring=i===0?0:.55+.34*rng();
    const hedge=p.type==='hedge',x=hedge?(i/(count-1)-.5)*p.width*.73:Math.cos(angle)*p.width*.31*ring,z=hedge?Math.sin(angle)*p.depth*.16:Math.sin(angle)*p.depth*.31*ring;
    const height=p.height*(i===0?.56:.39+.15*rng())*(p.type==='upright'?1.06:1);
    const center:Vec=[x,height,z],start:Vec=[x*.35,0,z*.35];
    const radius=Math.min(p.height,p.width,p.depth)*.035;
    appendOrganicWood(bark,[start,add(start,[0,height*.35,0]),[x*.72,height*.68,z*.72],center],radius,radius*.16,detail,6,{phase:angle,twist:.15,barkScale:1,flare:.15,rootExposure:0,rootCount:0});
    if(p.stage==='bare')continue;
    const factor=(.78+.22*p.density)*(1+(rng()-.5)*p.irregularity*.24),rx=p.width*(hedge?.23:.30)*factor,rz=p.depth*(hedge?.39:.30)*factor,ry=p.height*(p.type==='upright'?.47:.45)*factor;
    const radii:Vec=[rx,ry,rz];
    const lobeIrregularity=cartoon?p.irregularity*.7:Math.min(1,p.irregularity+.35);
    crownVolume(foliage,center,radii,leafColor,angle,lobeIrregularity,detail);
    if(recipe.lod!==2)surfaceLeaves(foliage,center,radii,Math.round((cartoon?78:110)*coverage*p.density*(recipe.lod===1?.45:1)),p.leafSize,leafColor,angle,lobeIrregularity);
    if(p.stage==='bloom'){
      const flowersPer=Math.round((recipe.lod===0?12:recipe.lod===1?6:3)*p.flowerDensity);
      for(let j=0;j<flowersPer;j++){
        const y=.12+.85*(j+.5)/flowersPer,a=angle+j*GOLDEN,rad=Math.sqrt(1-y*y),n:Vec=[rad*Math.cos(a),y,rad*Math.sin(a)],point=add(crownPoint(center,radii,Math.acos(y),a,angle,lobeIrregularity),scale(n,p.flowerSize*.07));
        if(p.type==='hydrangea')for(let k=0;k<5;k++){const b=k*GOLDEN;blossom(flowers,add(point,scale([Math.cos(b),.45,Math.sin(b)],p.flowerSize*.24)),n,p.flowerSize*.55,flowerColor,4);}
        else blossom(flowers,point,n,p.flowerSize,flowerColor,5);
      }
    }
  }
  for(let i=0;i<bark.colors.length;i++)bark.colors[i]=bark.colors[i]!*woodColor[i%3]!;
  const meshes=[bark,foliage,flowers].filter(m=>m.indices.length);
  let low=Infinity;for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)low=Math.min(low,m.positions[i]!);
  for(const m of meshes)for(let i=1;i<m.positions.length;i+=3)m.positions[i]=m.positions[i]!-low;
  return applyStyleGeometry(meshes,recipe.style,recipe.styleOptions,recipe.lod);
}
