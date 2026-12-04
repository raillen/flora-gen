import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Three from 'three';
import { aquaticSpecies,createAquaticRecipe,parseAquaticRecipe } from '../src/model/assets/aquatic';
import { generateAquaticAsset } from '../src/generators/vegetation/aquatic-asset';
import { serializeAssetObject,serializeAssetRecipe } from '../src/export/asset-obj';

for(const species of aquaticSpecies)test('Aquatic '+species+' deterministic LODs and export',()=>{
  const recipe=createAquaticRecipe(species);
  assert.deepEqual(parseAquaticRecipe(JSON.parse(serializeAssetRecipe(recipe))),recipe);
  const counts:number[]=[];
  for(const lod of [0,1,2] as const){
    const asset=generateAquaticAsset({...recipe,lod}),repeat=generateAquaticAsset({...recipe,lod});
    try{
      assert.ok(asset.triangles>0&&asset.group.children.length<=7);
      assert.deepEqual(asset.metadata.pivot,[0,0,0]);assert.equal(asset.metadata.connectors[0]?.id,'waterline');
      assert.equal(serializeAssetObject(asset.group),serializeAssetObject(repeat.group));
      for(const child of asset.group.children){
        assert.ok(child instanceof Three.Mesh);
        const position=child.geometry.getAttribute('position'),normal=child.geometry.getAttribute('normal'),uv=child.geometry.getAttribute('uv');
        assert.equal(position.count,normal.count);assert.equal(position.count,uv.count);
        for(let i=0;i<position.count;i++)assert.ok([position.getX(i),position.getY(i),position.getZ(i),normal.getX(i),normal.getY(i),normal.getZ(i),uv.getX(i),uv.getY(i)].every(Number.isFinite));
      }
      counts.push(asset.triangles);
      if(species==='milfoil')assert.ok(asset.metadata.bounds.max[1]<0);
      if(species==='victoria')assert.ok(asset.group.children.some(child=>child.name==='rim'));
    }finally{asset.dispose();repeat.dispose();}
  }
  assert.ok(counts[0]!>counts[1]!&&counts[1]!>counts[2]!);
});
test('aquatic recipe rejects invalid seeds, dimensions and fractional count',()=>{
  const recipe=createAquaticRecipe();
  assert.throws(()=>parseAquaticRecipe({...recipe,seed:''}));
  assert.throws(()=>parseAquaticRecipe({...recipe,parameters:{...recipe.parameters,leafSize:NaN}}));
  assert.throws(()=>parseAquaticRecipe({...recipe,parameters:{...recipe.parameters,count:1.5}}));
});

 test('V1 recipe is retained and V2 supports distinct botanical controls',()=>{
  const current=createAquaticRecipe('victoria');
  const legacy=parseAquaticRecipe({...current,generatorVersion:1});
  assert.equal(legacy.generatorVersion,1);assert.equal(legacy.botany,undefined);
  assert.throws(()=>parseAquaticRecipe({...current,botany:{...current.botany,petalLayers:7}}));
  const low=generateAquaticAsset(parseAquaticRecipe({...current,botany:{...current.botany,petalLayers:1,rimHeight:.04}}));
  const high=generateAquaticAsset(parseAquaticRecipe({...current,botany:{...current.botany,petalLayers:5,rimHeight:.18}}));
  try{assert.ok(high.triangles>low.triangles);assert.notEqual(serializeAssetObject(low.group),serializeAssetObject(high.group));}finally{low.dispose();high.dispose();}
});
