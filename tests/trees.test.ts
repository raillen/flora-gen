import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Three from 'three';
import { createAssetRandom } from '../src/model/assets/seed';
import { createTreeRecipe, parseTreeRecipe, treeSpecies } from '../src/model/assets/tree';
import type { AssetLod, TreeRecipe } from '../src/model/assets/tree';
import { generateTreeMeshV2 } from '../src/generators/vegetation/tree-mesh-v2';
import { generateDeciduousTree } from '../src/generators/vegetation/deciduous-tree';
import { serializeAssetObject, serializeTreeRecipe } from '../src/export/asset-obj';

function inspect(recipe:TreeRecipe){
  const asset=generateDeciduousTree(recipe);
  try{
    assert.ok(asset.triangles>0);
    assert.ok(Math.abs(asset.metadata.bounds.min[1])<1e-5);
    assert.equal(asset.metadata.connectors[0]?.id,'ground');
    assert.ok(asset.group.children.length<=4);
    asset.group.traverse(object=>{
      if(!(object instanceof Three.Mesh))return;
      const geometry=object.geometry;
      const positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal'),uvs=geometry.getAttribute('uv'),indices=geometry.index;
      assert.ok(indices);assert.equal(indices.count%3,0);
      assert.equal(positions.count,normals.count);assert.equal(positions.count,uvs.count);
      for(let index=0;index<positions.count;index++){
        assert.ok([positions.getX(index),positions.getY(index),positions.getZ(index),uvs.getX(index),uvs.getY(index)].every(Number.isFinite));
        const length=Math.hypot(normals.getX(index),normals.getY(index),normals.getZ(index));
        assert.ok(Math.abs(length-1)<1e-3);
      }
      for(let index=0;index<indices.count;index++)assert.ok(indices.getX(index)>=0&&indices.getX(index)<positions.count);
      const a=new Three.Vector3(),b=new Three.Vector3(),c=new Three.Vector3();
      for(let index=0;index<indices.count;index+=3){
        a.fromBufferAttribute(positions,indices.getX(index));b.fromBufferAttribute(positions,indices.getX(index+1));c.fromBufferAttribute(positions,indices.getX(index+2));
        assert.ok(b.sub(a).cross(c.sub(a)).lengthSq()>1e-18,'degenerate triangle');
      }
    });
    return {triangles:asset.triangles,meshNames:asset.metadata.materialSlots,obj:serializeAssetObject(asset.group)};
  }finally{asset.dispose();}
}

test('seed is deterministic and differs by seed',()=>{
  const a=createAssetRandom('PC-1'),b=createAssetRandom('PC-1'),c=createAssetRandom('PC-2');
  assert.deepEqual(Array.from({length:20},a),Array.from({length:20},b));
  assert.notEqual(createAssetRandom('PC-1')(),c());
});
test('recipe round-trip and runtime validation',()=>{
  const recipe=createTreeRecipe();
  assert.deepEqual(parseTreeRecipe(JSON.parse(serializeTreeRecipe(recipe)) as unknown),recipe);
  assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:3}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,height:NaN}}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,trunkRadius:-1}}));
});
for(const species of treeSpecies){
  test(species+' has valid deterministic geometry and LODs',()=>{
    const recipe=createTreeRecipe(species);
    const results=([0,1,2] as const).map(lod=>inspect({...recipe,lod}));
    assert.ok(results[0]!.triangles>results[1]!.triangles&&results[1]!.triangles>results[2]!.triangles);
    assert.ok(results[0]!.triangles<=8000&&results[1]!.triangles<=2000&&results[2]!.triangles<=300);
    assert.equal(results[0]!.obj,inspect(recipe).obj);
    assert.notEqual(results[0]!.obj,inspect({...recipe,seed:'PC-other'}).obj);
    assert.match(results[0]!.obj,/^vt /m);assert.match(results[0]!.obj,/^vn /m);
  });
}
test('winter and dead trees retain woody skeleton but no foliage',()=>{
  const recipe=createTreeRecipe();
  for(const parameters of [{...recipe.parameters,season:'winter' as const},{...recipe.parameters,health:'dead' as const}]){
    assert.deepEqual(inspect({...recipe,parameters}).meshNames,['bark']);
  }
});
test('five fixed seeds and parameter extremes stay valid',()=>{
  for(const seed of ['PC-OAK-001','PC-OAK-002','PC-OAK-003','PC-OAK-004','PC-OAK-005']){
    const recipe=createTreeRecipe('oak',seed);
    for(const lod of [0,1,2] as readonly AssetLod[]){
      inspect({...recipe,lod,parameters:{...recipe.parameters,age:'young',height:1.5,trunkRadius:0.06,curvature:1,density:0.2,rootExposure:1}});
      inspect({...recipe,lod,parameters:{...recipe.parameters,age:'old',height:12,trunkRadius:0.9,crownWidth:1.5,density:1}});
    }
  }
});


test('V1 remains reproducible and V2 is selected for new recipes',()=>{
  const current=createTreeRecipe();
  assert.equal(current.generatorVersion,2);
  const legacy:TreeRecipe={...current,generatorVersion:1};
  assert.deepEqual(parseTreeRecipe(JSON.parse(serializeTreeRecipe(legacy)) as unknown),legacy);
  assert.equal(inspect(legacy).obj,inspect(legacy).obj);
  assert.notEqual(inspect(legacy).obj,inspect(current).obj);
});

test('V2 pure geometry stays within budgets across species, seasons, health and five seeds',()=>{
  for(const species of treeSpecies)for(const season of ['spring','summer','autumn','winter'] as const)
  for(const health of ['healthy','dry','dead'] as const)for(const lod of [0,1,2] as const)
  for(const seed of ['PC-OAK-001','PC-OAK-002','PC-OAK-003','PC-OAK-004','PC-OAK-005']){
    const base=createTreeRecipe(species,seed);
    const meshes=generateTreeMeshV2({...base,lod,parameters:{...base.parameters,season,health}});
    assert.ok(meshes.reduce((total,mesh)=>total+mesh.indices.length/3,0)<=[8000,2000,300][lod]!);
    for(const mesh of meshes){
      assert.ok(mesh.positions.every(Number.isFinite));
      assert.ok(mesh.uvs.every(Number.isFinite));
      assert.equal(mesh.positions.length/3,mesh.uvs.length/2);
      assert.ok(mesh.indices.every(index=>Number.isInteger(index)&&index>=0&&index<mesh.positions.length/3));
    }
  }
});
