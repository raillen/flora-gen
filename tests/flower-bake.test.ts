import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTreeRecipe, parseTreeRecipe } from '../src/model/assets/tree';
import type { TreeRecipe } from '../src/model/assets/tree';
import { createBakeSources, generateVegetationV6 } from '../src/generators/vegetation/vegetation-v6';
import { bakeFlowerMaps } from '../src/rendering/vegetation/flower-bake-v6';
const recipe:TreeRecipe={...createTreeRecipe('oak','PC-IPE-006'),generatorVersion:6,parameters:{...createTreeRecipe().parameters,ornamental:'ipe-yellow',bloomStage:'bloom',flowerDensity:1,leafDensity:0,flowerModel:'hybrid'}};
test('V6 bake retains color, surface normal and depth in occupied cells',()=>{
  const sources=createBakeSources(recipe),maps=bakeFlowerMaps(sources,64);
  assert.equal(sources.length,13);assert.equal(maps.size,256);
  for(const source of sources){
    let count=0;
    const ox=source.tile%4*64,oy=Math.floor(source.tile/4)*64;
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const pixelOffset:number=((oy+y)*maps.size+ox+x)*4;
      assert.equal(maps.albedo[pixelOffset+3],maps.normal[pixelOffset+3]);
      assert.equal(maps.albedo[pixelOffset+3],maps.depth[pixelOffset+3]);
      if(maps.albedo[pixelOffset+3]===255)count++;
    }
    assert.ok(count>8,'empty projected cell '+source.tile);
  }
  assert.deepEqual(maps,bakeFlowerMaps(sources,64));
});
test('V6 cluster cards use the same flower anchors and fewer triangles',()=>{
  const lod0=generateVegetationV6(recipe),baked=generateVegetationV6({...recipe,parameters:{...recipe.parameters,flowerModel:'baked'}});
  const anchors=(result:ReturnType<typeof generateVegetationV6>)=>result.flowerAnchors.map(f=>[f.id,f.base,f.direction,f.diameter]);
  assert.deepEqual(anchors(lod0),anchors(baked));
  assert.equal(baked.flowerStats.bakedClusters,baked.flowerStats.clusterCount);
  const triangles=(result:ReturnType<typeof generateVegetationV6>)=>result.meshes.reduce((sum,m)=>sum+m.indices.length/3,0);
  assert.ok(triangles(baked)<triangles(lod0));
  const lod1=generateVegetationV6({...recipe,lod:1}),lod2=generateVegetationV6({...recipe,lod:2});
  assert.ok(triangles(lod2)<triangles(lod1)&&triangles(lod1)<triangles(lod0));
  for(const result of [lod0,baked,lod1,lod2])for(const mesh of result.meshes){
    assert.ok(mesh.positions.every(Number.isFinite)&&mesh.normals.every(Number.isFinite));
    assert.ok(mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.positions.length/3));
    assert.equal(mesh.positions.length/3,mesh.weights.length);
    assert.equal(mesh.positions.length/3,mesh.uvs.length/2);
  }
  assert.equal(generateVegetationV6({...recipe,parameters:{...recipe.parameters,bloomStage:'bare'}}).flowerStats.flowerCount,0);
  assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:5,parameters:{...recipe.parameters,flowerModel:'baked'}}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,corollaFraction:1.1}}));
});
