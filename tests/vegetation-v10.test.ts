import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTreeRecipe, parseTreeRecipe } from '../src/model/assets/tree';
import type { TreeRecipe } from '../src/model/assets/tree';
import { appendFusedWood } from '../src/generators/vegetation/wood-v8';
import type { WoodBuffers } from '../src/generators/vegetation/wood-v7';
import { generateVegetationV6 } from '../src/generators/vegetation/vegetation-v6';
import { generateBarkPixelsV7 } from '../src/rendering/vegetation/bark-v7';
test('V8 implicit trunk and branch surface is finite and deterministic',()=>{
  function build(){
    const mesh:WoodBuffers={positions:[],normals:[],uvs:[],colors:[],weights:[],indices:[]};
    appendFusedWood(mesh,[{curve:[[0,0,0],[0,1,0],[0,2,0],[0,3,0]],baseRadius:0.32,tipRadius:0.09,flare:0.35},{curve:[[0,1.2,0],[0.45,1.55,0],[0.8,1.7,0],[1.2,2,0]],baseRadius:0.18,tipRadius:0.06,flare:0.15}],64,0.09,1.4);
    return mesh;
  }
  const mesh=build();assert.ok(mesh.indices.length>0);assert.deepEqual(mesh,build());
  assert.ok(mesh.positions.every(Number.isFinite)&&mesh.normals.every(Number.isFinite));
  assert.ok(mesh.indices.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.positions.length/3));
  for(let i=1;i<mesh.positions.length;i+=3)assert.ok(mesh.positions[i]!>=-1e-5);
});
test('V9 V10 recipes preserve anchors across floral representations',()=>{
  const base=createTreeRecipe('oak','PC-IPE-010');
  const recipe:TreeRecipe={...base,lod:1,parameters:{...base.parameters,ornamental:'ipe-yellow',bloomStage:'bloom',flowerDensity:1,crownFill:0.8,rootLength:4,flowerModel:'baked'}};
  assert.deepEqual(parseTreeRecipe(JSON.parse(JSON.stringify(recipe)) as unknown),recipe);
  const baked=generateVegetationV6(recipe),real=generateVegetationV6({...recipe,parameters:{...recipe.parameters,flowerModel:'corolla'}});
  assert.ok(baked.flowerStats.flowerCount>0);
  assert.deepEqual(baked.flowerAnchors.map(f=>[f.id,f.base]),real.flowerAnchors.map(f=>[f.id,f.base]));
  for(const m of baked.meshes){assert.ok(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite));assert.equal(m.positions.length/3,m.weights.length);}
  assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:8}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,crownLobes:3.5}}));
});
test('V10 fibrous and weathered bark has coherent deterministic maps',()=>{
  const p=createTreeRecipe().parameters;
  const old=generateBarkPixelsV7(p,128),newer=generateBarkPixelsV7(p,128,true);
  assert.notDeepEqual(old.albedo,newer.albedo);assert.notDeepEqual(old.normal,newer.normal);
  assert.deepEqual(newer,generateBarkPixelsV7(p,128,true));
  assert.notDeepEqual(newer.height,generateBarkPixelsV7({...p,barkFibers:0},128,true).height);
});
