import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createBoxwoodRecipe,createShrubRecipe,parseShrubRecipe} from '../src/model/assets/shrub';
import {buildBoxwoodSkeleton,generateBoxwoodV2} from '../src/generators/vegetation/boxwood-v2';
test('V2 graph deterministic with connected parents and leaf anchors',()=>{
  const recipe=createBoxwoodRecipe(),graph=buildBoxwoodSkeleton(recipe);
  assert.deepEqual(graph,buildBoxwoodSkeleton(recipe));assert.equal(graph.branches.filter(b=>b.parentId===null).length,recipe.parameters.stemCount);
  const ids=new Set(graph.branches.map(b=>b.id));assert.equal(ids.size,graph.branches.length);
  for(const b of graph.branches)if(b.parentId)assert.ok(ids.has(b.parentId));
  for(const leaf of graph.leaves)assert.ok(ids.has(leaf.branchId));
  assert.equal(graph.leaves.length%2,0);assert.ok(graph.leaves.length>0);
});
test('V2 mesh attributes and density; V1 contract unchanged',()=>{
  const recipe=createBoxwoodRecipe();assert.deepEqual(parseShrubRecipe(recipe),recipe);
  assert.equal(parseShrubRecipe(createShrubRecipe()).generatorVersion,1);
  for(const lod of [0,1,2] as const){
    const result=generateBoxwoodV2({...recipe,lod});
    for(const m of result.meshes){assert.ok(m.positions.every(Number.isFinite));assert.ok(m.normals.every(Number.isFinite));assert.equal(m.positions.length/3,m.weights.length);assert.ok(m.indices.every(i=>i>=0&&i<m.positions.length/3));}
  }
  const bare=generateBoxwoodV2({...recipe,parameters:{...recipe.parameters,density:0}});
  assert.deepEqual(bare.meshes.map(m=>m.name),['bark']);
  assert.throws(()=>parseShrubRecipe({...recipe,style:'cartoon'}));
});

import { generateBoxwoodLeafPixels } from '../src/rendering/vegetation/boxwood-material';
test('leaf material maps deterministic and nonuniform',()=>{const maps=generateBoxwoodLeafPixels(64);assert.deepEqual(maps,generateBoxwoodLeafPixels(64));for(const data of [maps.albedo,maps.normal,maps.roughness]){assert.equal(data.length,64*64*4);assert.ok(new Set(data).size>2);for(let i=3;i<data.length;i+=4)assert.equal(data[i],255);}});
