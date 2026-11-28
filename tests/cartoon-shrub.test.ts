import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTreeRecipe,parseTreeRecipe,treeSpecies } from '../src/model/assets/tree';
import type { TreeRecipe } from '../src/model/assets/tree';
import { createShrubRecipe,parseShrubRecipe,shrubTypes,shrubStyles } from '../src/model/assets/shrub';
import { generateCartoonTree } from '../src/generators/vegetation/cartoon-tree';
import { generateShrubGeometry } from '../src/generators/vegetation/shrub';
import type { PlantMesh } from '../src/generators/vegetation/cartoon-geometry';
function verify(meshes:PlantMesh[]){
  assert.ok(meshes.length>0);
  for(const m of meshes){
    assert.ok(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite)&&m.colors.every(Number.isFinite));
    assert.equal(m.positions.length,m.normals.length);assert.equal(m.positions.length,m.colors.length);
    assert.equal(m.positions.length/3,m.weights.length);assert.equal(m.positions.length/3,m.uvs.length/2);
    assert.ok(m.indices.every(i=>Number.isInteger(i)&&i>=0&&i<m.positions.length/3));
  }
}
test('cartoon is opt-in and produces deterministic meshes for every species and LOD',()=>{
  for(const species of treeSpecies)for(const lod of [0,1,2] as const){
    const recipe:TreeRecipe={...createTreeRecipe(species),style:'cartoon',lod};
    assert.deepEqual(parseTreeRecipe(JSON.parse(JSON.stringify(recipe)) as unknown),recipe);
    const a=generateCartoonTree(recipe);verify(a.meshes);assert.deepEqual(a,generateCartoonTree(recipe));
  }
  const recipe:TreeRecipe={...createTreeRecipe(),style:'cartoon'};
  assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:9}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,form:'shrub'}}));
  const floral:TreeRecipe={...recipe,parameters:{...recipe.parameters,ornamental:'ipe-yellow',bloomStage:'bloom'}};
  assert.ok(generateCartoonTree(floral).meshes.some(m=>m.name==='flowers'));
  assert.ok(!generateCartoonTree({...floral,parameters:{...floral.parameters,flowerDensity:0}}).meshes.some(m=>m.name==='flowers'));
});
test('independent shrub recipes round trip across six presets, two styles and three LODs',()=>{
  for(const type of shrubTypes)for(const style of shrubStyles.filter(style=>style==='cartoon'||style==='stylized'))for(const lod of [0,1,2] as const){
    const recipe={...createShrubRecipe(type,'PC-SHRUB-TEST',style),lod};
    assert.deepEqual(parseShrubRecipe(JSON.parse(JSON.stringify(recipe)) as unknown),recipe);
    const meshes=generateShrubGeometry(recipe);verify(meshes);assert.deepEqual(meshes,generateShrubGeometry(recipe));
  }
  const recipe=createShrubRecipe('azalea');assert.ok(generateShrubGeometry(recipe).some(m=>m.name==='flowers'));
  assert.ok(!generateShrubGeometry({...recipe,parameters:{...recipe.parameters,stage:'bare'}}).some(m=>m.name!=='bark'));
  assert.throws(()=>parseTreeRecipe(recipe));assert.throws(()=>parseShrubRecipe(createTreeRecipe()));
  assert.throws(()=>parseShrubRecipe({...recipe,parameters:{...recipe.parameters,stemCount:4.5}}));
});
