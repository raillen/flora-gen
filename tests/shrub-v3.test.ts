import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createBotanicalShrubRecipe,createBoxwoodRecipe,createShrubRecipe,parseShrubRecipe,shrubTypes,shrubStyles} from '../src/model/assets/shrub';
import {buildShrubSkeletonV3,generateBotanicalShrubV3} from '../src/generators/vegetation/shrub-v3';
test('six habits and seven styles preserve valid recipes and geometry in three LODs',()=>{
  for(const type of shrubTypes)for(const style of shrubStyles)for(const lod of [0,1,2] as const){
    const recipe={...createBotanicalShrubRecipe(type,'PC-V3-TEST',style),lod};
    assert.deepEqual(parseShrubRecipe(recipe),recipe);
    const result=generateBotanicalShrubV3(recipe);assert.ok(result.meshes.length);
    const ids=new Set(result.graph.branches.map(b=>b.id));
    for(const branch of result.graph.branches)if(branch.parentId)assert.ok(ids.has(branch.parentId));
    for(const anchor of result.graph.leaves)assert.ok(ids.has(anchor.branchId));
    for(const mesh of result.meshes){
      assert.ok(mesh.positions.every(Number.isFinite)&&mesh.normals.every(Number.isFinite)&&mesh.uvs.every(Number.isFinite));
      assert.equal(mesh.positions.length/3,mesh.weights.length);
      assert.ok(mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.positions.length/3));
    }
  }
});
test('style and LOD do not change the underlying graph; zero density removes leaves',()=>{
  const recipe=createBotanicalShrubRecipe();
  assert.deepEqual(buildShrubSkeletonV3(recipe),buildShrubSkeletonV3({...recipe,style:'toon',lod:2}));
  const bare=generateBotanicalShrubV3({...recipe,parameters:{...recipe.parameters,density:0}});
  assert.deepEqual(bare.meshes.map(m=>m.name),['bark']);
  assert.equal(parseShrubRecipe(createShrubRecipe()).generatorVersion,1);
  assert.equal(parseShrubRecipe(createBoxwoodRecipe()).generatorVersion,2);
  assert.throws(()=>parseShrubRecipe({...recipe,botany:{...recipe.botany,branchLevels:9}}));
});
