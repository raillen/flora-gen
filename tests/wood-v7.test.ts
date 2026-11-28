import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTreeRecipe, parseTreeRecipe, treeSpecies } from '../src/model/assets/tree';
import type { TreeRecipe } from '../src/model/assets/tree';
import { appendOrganicWood } from '../src/generators/vegetation/wood-v7';
import type { WoodBuffers, WoodCurve } from '../src/generators/vegetation/wood-v7';
import { generateVegetationV6 } from '../src/generators/vegetation/vegetation-v6';
import { generateBarkPixelsV7 } from '../src/rendering/vegetation/bark-v7';

test('V7 continuous root base, periodic normals and UV seam',()=>{
  const c:WoodCurve=[[0,0,0],[0,1,0],[0.15,3,0.1],[0.25,5,0.2]];
  function build(rootExposure:number){
    const m:WoodBuffers={positions:[],normals:[],uvs:[],colors:[],weights:[],indices:[]};
    appendOrganicWood(m,c,0.3,0.015,26,48,{phase:0.6,twist:0.35,barkScale:1.4,flare:0.65,rootExposure,rootCount:6});
    return m;
  }
  const root=build(1),plain=build(0);
  assert.equal(root.indices.length,plain.indices.length);
  const baseMax=(m:WoodBuffers)=>Math.max(...Array.from({length:48},(_,i)=>Math.hypot(m.positions[3*i]!,m.positions[3*i+2]!)));
  assert.ok(baseMax(root)>baseMax(plain)*1.4);
  for(let i=0;i<=26;i++){
    const a=i*49,b=a+48;
    assert.deepEqual(root.positions.slice(a*3,a*3+3),root.positions.slice(b*3,b*3+3));
    assert.deepEqual(root.normals.slice(a*3,a*3+3),root.normals.slice(b*3,b*3+3));
    assert.ok(Number.isInteger(root.uvs[b*2]!-root.uvs[a*2]!));
  }
  assert.deepEqual(root,build(1));
});
test('V7 geometry finite, indexed and deterministic for four species and LODs',()=>{
  for(const species of treeSpecies)for(const lod of [0,1,2] as const){
    const recipe:TreeRecipe={...createTreeRecipe(species),generatorVersion:7,lod};
    const a=generateVegetationV6(recipe);
    assert.deepEqual(a,generateVegetationV6(recipe));
    for(const m of a.meshes){
      assert.ok(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite)&&m.uvs.every(Number.isFinite));
      assert.equal(m.positions.length/3,m.weights.length);assert.equal(m.positions.length/3,m.uvs.length/2);
      assert.ok(m.indices.every(i=>Number.isInteger(i)&&i>=0&&i<m.positions.length/3));
    }
  }
  const recipe=createTreeRecipe();
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,rootCount:3.5}}));
  assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:6,parameters:{...recipe.parameters,rootCount:5}}));
});
test('V7 bark PBR maps deterministic, distinct by species and responsive to fissures',()=>{
  const oak=createTreeRecipe('oak').parameters,birch=createTreeRecipe('birch').parameters;
  const a=generateBarkPixelsV7(oak,128),b=generateBarkPixelsV7(birch,128);
  assert.deepEqual(a,generateBarkPixelsV7(oak,128));assert.notDeepEqual(a.albedo,b.albedo);
  assert.notDeepEqual(a.height,generateBarkPixelsV7({...oak,barkFissures:0},128).height);
  assert.notDeepEqual(b.height,generateBarkPixelsV7({...birch,barkFissures:0},128).height);
  for(const map of [a.albedo,a.normal,a.roughness,a.height]){
    assert.equal(map.length,128*128*4);for(let i=3;i<map.length;i+=4)assert.equal(map[i],255);
  }
});
