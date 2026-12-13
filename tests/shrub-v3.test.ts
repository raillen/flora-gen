import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createBotanicalShrubRecipe,createBoxwoodRecipe,createShrubRecipe,parseShrubRecipe,shrubTypes,shrubStyles} from '../src/model/assets/shrub';
import {buildShrubSkeletonV3,generateBotanicalShrubV3} from '../src/generators/vegetation/shrub-v3';
test('six habits and two styles preserve valid recipes and geometry in three LODs',()=>{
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
  assert.deepEqual(buildShrubSkeletonV3(recipe),buildShrubSkeletonV3({...recipe,style:'cartoon',lod:2}));
  const bare=generateBotanicalShrubV3({...recipe,parameters:{...recipe.parameters,density:0}});
  assert.deepEqual(bare.meshes.map(m=>m.name),['bark']);
  assert.equal(parseShrubRecipe(createShrubRecipe()).generatorVersion,1);
  assert.equal(parseShrubRecipe(createBoxwoodRecipe()).generatorVersion,2);
  assert.throws(()=>parseShrubRecipe({...recipe,botany:{...recipe.botany,branchLevels:9}}));
});

test('hybrid LODs bake branch groups and retain a much smaller geometry',()=>{
  const base=createBotanicalShrubRecipe('round','PC-SPRAY-TEST','stylized');
  for(const lod of [1,2] as const){
    const recipe={...base,lod},hybrid=generateBotanicalShrubV3(recipe),individual=generateBotanicalShrubV3({...recipe,foliageMode:'individual'});
    assert.ok(hybrid.sprayAtlas);assert.ok(hybrid.sprayAtlas.width<=2048);
    assert.equal(hybrid.sprayAtlas.albedo.length,hybrid.sprayAtlas.width*hybrid.sprayAtlas.height*4);
    const foliage=hybrid.meshes.find(m=>m.name==='foliage');assert.ok(foliage);
    assert.equal(foliage.indices.length/3,hybrid.sprayAtlas.cards*2);
    assert.ok(foliage.uvs.every(v=>v>=0&&v<=1));
    assert.ok(hybrid.sprayAtlas.albedo.some((v,i)=>i%4===3&&v===255));
    assert.ok(hybrid.sprayAtlas.albedo.some((v,i)=>i%4===3&&v===0));
    assert.ok(hybrid.meshes.reduce((n,m)=>n+m.indices.length,0)<individual.meshes.reduce((n,m)=>n+m.indices.length,0));
    assert.deepEqual(hybrid,generateBotanicalShrubV3(recipe));
  }
  assert.equal(generateBotanicalShrubV3({...base,lod:0}).sprayAtlas,undefined);
  assert.equal(generateBotanicalShrubV3({...base,style:'cartoon',lod:1}).sprayAtlas,undefined);
  assert.throws(()=>parseShrubRecipe({...base,foliageMode:'unknown'}));
});

test('flowering hybrid LOD2 preserves color in the atlas without full flower geometry',()=>{
  for(const type of ['azalea','hydrangea'] as const){
    const recipe={...createBotanicalShrubRecipe(type,'PC-SPRAY-TEST','stylized'),lod:2 as const};
    const result=generateBotanicalShrubV3(recipe),withoutFlowers=generateBotanicalShrubV3({...recipe,parameters:{...recipe.parameters,flowerDensity:0}});
    assert.ok(result.sprayAtlas&&withoutFlowers.sprayAtlas);
    assert.ok(!result.meshes.some(mesh=>mesh.name==='flowers'));
    assert.notDeepEqual(result.sprayAtlas.albedo,withoutFlowers.sprayAtlas.albedo);
    assert.ok(result.meshes.reduce((n,m)=>n+m.indices.length/3,0)<=500);
  }
});

test('optional refinement preserves historical recipes and reduces closeup geometry',()=>{
  for(const type of shrubTypes){
    const recipe=createBotanicalShrubRecipe(type,'PC-CLOSEUP-TEST','stylized');
    const legacy={...recipe,refinement:undefined};
    assert.equal(parseShrubRecipe(legacy).refinement,undefined);
    assert.deepEqual(parseShrubRecipe(recipe),recipe);
    const refined=generateBotanicalShrubV3(recipe),previous=generateBotanicalShrubV3(legacy);
    assert.ok(refined.graph.leaves.length>0);
    assert.ok(refined.meshes.reduce((n,m)=>n+m.indices.length,0)<previous.meshes.reduce((n,m)=>n+m.indices.length,0));
    assert.deepEqual(refined,generateBotanicalShrubV3(recipe));
    assert.deepEqual(buildShrubSkeletonV3(recipe),buildShrubSkeletonV3({...recipe,lod:2,style:'cartoon'}));
  }
  const recipe=createBotanicalShrubRecipe();
  assert.throws(()=>parseShrubRecipe({...recipe,refinement:{baseFill:2,crownFill:.65,detail:'adaptive'}}));
  const withoutLeaves=generateBotanicalShrubV3({...recipe,parameters:{...recipe.parameters,density:0}});
  assert.deepEqual(withoutLeaves.meshes.map(m=>m.name),['bark']);
});

test('gap fill adds attached shoots while retaining the requested branch depth',()=>{
  for(const type of shrubTypes){
    const recipe=createBotanicalShrubRecipe(type,'PC-CLOSEUP-TEST','stylized'),refinement=recipe.refinement!;
    const empty=buildShrubSkeletonV3({...recipe,refinement:{...refinement,crownFill:0}}),full=buildShrubSkeletonV3(recipe);
    assert.ok(full.branches.length>=empty.branches.length);
    const ids=new Set(full.branches.map(branch=>branch.id));
    for(const branch of full.branches.filter(branch=>branch.id.startsWith('fill-'))){
      assert.ok(branch.parentId&&ids.has(branch.parentId));assert.ok(branch.level<=recipe.botany!.branchLevels);
    }
    assert.ok(full.leaves.length>=empty.leaves.length);
  }
});
