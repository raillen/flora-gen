import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Three from 'three';
import { createAssetRandom } from '../src/model/assets/seed';
import { createTreeRecipe, parseTreeRecipe, treeSpecies } from '../src/model/assets/tree';
import type { AssetLod, TreeRecipe } from '../src/model/assets/tree';
import { generateVegetationV5 } from '../src/generators/vegetation/vegetation-v5';
import { generateVegetationV4 } from '../src/generators/vegetation/vegetation-v4';
import { generateVegetationV3, deformVegetation } from '../src/generators/vegetation/vegetation-v3';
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
  const recipe:TreeRecipe={...createTreeRecipe(),generatorVersion:2};
  assert.deepEqual(parseTreeRecipe(JSON.parse(serializeTreeRecipe(recipe)) as unknown),recipe);
  assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:11}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,height:NaN}}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,trunkRadius:-1}}));
});
for(const species of treeSpecies){
  test(species+' has valid deterministic geometry and LODs',()=>{
    const recipe:TreeRecipe={...createTreeRecipe(species),generatorVersion:2};
    const results=([0,1,2] as const).map(lod=>inspect({...recipe,lod}));
    assert.ok(results[0]!.triangles>results[1]!.triangles&&results[1]!.triangles>results[2]!.triangles);
    assert.ok(results[0]!.triangles<=8000&&results[1]!.triangles<=2000&&results[2]!.triangles<=300);
    assert.equal(results[0]!.obj,inspect(recipe).obj);
    assert.notEqual(results[0]!.obj,inspect({...recipe,seed:'PC-other'}).obj);
    assert.match(results[0]!.obj,/^vt /m);assert.match(results[0]!.obj,/^vn /m);
  });
}
test('V2 retains named faceted standard materials for legacy recipes',()=>{
  const recipe:TreeRecipe={...createTreeRecipe(),generatorVersion:2};
  const asset=generateDeciduousTree(recipe);
  try{
    assert.ok(asset.group.children.length>0);
    for(const child of asset.group.children){
      assert.ok(child instanceof Three.Mesh);
      assert.ok(child.material instanceof Three.MeshStandardMaterial);
      assert.equal(child.material.name,child.name);
      assert.equal(child.material.flatShading,true);
      assert.equal(child.material.side,child.name==='bark'?Three.FrontSide:Three.DoubleSide);
    }
  }finally{asset.dispose();}
});

test('winter and dead trees retain woody skeleton but no foliage',()=>{
  const recipe=createTreeRecipe();
  for(const parameters of [{...recipe.parameters,season:'winter' as const},{...recipe.parameters,health:'dead' as const}]){
    assert.deepEqual(inspect({...recipe,parameters}).meshNames,['bark']);
  }
});
test('five fixed seeds and parameter extremes stay valid',()=>{
  for(const seed of ['PC-OAK-001','PC-OAK-002','PC-OAK-003','PC-OAK-004','PC-OAK-005']){
    const recipe:TreeRecipe={...createTreeRecipe('oak',seed),generatorVersion:2};
    for(const lod of [0,1,2] as readonly AssetLod[]){
      inspect({...recipe,lod,parameters:{...recipe.parameters,age:'young',height:1.5,trunkRadius:0.06,curvature:1,density:0.2,rootExposure:1}});
      inspect({...recipe,lod,parameters:{...recipe.parameters,age:'old',height:12,trunkRadius:0.9,crownWidth:1.5,density:1}});
    }
  }
});


test('V1 remains reproducible and V10 is selected for new recipes',()=>{
  const current=createTreeRecipe();
  assert.equal(current.generatorVersion,10);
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


test('V3 botanical geometry, shrub, LOD and wind invariants',()=>{
  for(const species of treeSpecies)for(const form of ['tree','shrub'] as const){
    const base=createTreeRecipe(species),recipe:TreeRecipe={...base,generatorVersion:3,parameters:{...base.parameters,form,...(form==='shrub'?{height:1.45,trunkRadius:0.075}:{})}};
    assert.deepEqual(parseTreeRecipe(JSON.parse(serializeTreeRecipe(recipe)) as unknown),recipe);
    const results=([0,1,2] as const).map(lod=>generateVegetationV3({...recipe,lod}));
    const totals=results.map(meshes=>meshes.reduce((total,m)=>total+m.indices.length/3,0));
    assert.ok(totals[0]!>totals[1]!&&totals[1]!>totals[2]!);
    assert.deepEqual(results[0],generateVegetationV3(recipe));
    for(const meshes of results)for(const m of meshes){
      assert.ok(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite)&&m.uvs.every(Number.isFinite));
      assert.equal(m.weights.length,m.positions.length/3);assert.equal(m.colors.length,m.positions.length);
      assert.ok(m.indices.every(index=>Number.isInteger(index)&&index>=0&&index<m.positions.length/3));
      const rest=new Float32Array(m.positions),target=new Float32Array(rest.length);
      deformVegetation(rest,m.weights,target,recipe.parameters.height,1,0,0.5);assert.deepEqual(target,rest);
      deformVegetation(rest,m.weights,target,recipe.parameters.height,1,1,0.5);assert.ok(target.every(Number.isFinite));assert.notDeepEqual(target,rest);
      for(let i=0;i<rest.length;i+=3)if(rest[i+1]===0&&m.weights[i/3]===0)assert.deepEqual(target.slice(i,i+3),rest.slice(i,i+3));
    }
    const winter=generateVegetationV3({...recipe,parameters:{...recipe.parameters,season:'winter'}});assert.deepEqual(winter.map(m=>m.name),['bark']);
  }
});


test('V3 foliage cards have atlas coordinates, anchored bases and flutter tips',()=>{
  const recipe:TreeRecipe={...createTreeRecipe('oak','PC-ATLAS'),generatorVersion:3};
  const foliage=generateVegetationV3(recipe).find(mesh=>mesh.name==='foliage');
  assert.ok(foliage);assert.equal(foliage.positions.length/3%9,0);
  assert.ok(foliage.uvs.every(value=>value>=0&&value<=1));
  for(let index=0;index<foliage.weights.length;index+=9){
    assert.deepEqual(foliage.weights.slice(index,index+3),[0,0,0]);
    assert.deepEqual(foliage.weights.slice(index+6,index+9),[1,1,1]);
  }
});


test('V4 ornamental phenology, texture coordinates and legacy isolation',()=>{
  const base:TreeRecipe={...createTreeRecipe(),generatorVersion:4};
  for(const ornamental of ['ipe-yellow','ipe-pink','ipe-purple','ipe-white'] as const){
    const recipe:TreeRecipe={...base,parameters:{...base.parameters,ornamental,bloomStage:'bloom',flowerDensity:1,leafDensity:0}};
    assert.deepEqual(parseTreeRecipe(JSON.parse(serializeTreeRecipe(recipe)) as unknown),recipe);
    const bloom=generateVegetationV4(recipe);assert.deepEqual(bloom.map(m=>m.name),['bark','flowers']);
    assert.deepEqual(bloom,generateVegetationV4(recipe));
    const bare=generateVegetationV4({...recipe,parameters:{...recipe.parameters,bloomStage:'bare'}});assert.deepEqual(bare.map(m=>m.name),['bark']);
    const dead=generateVegetationV4({...recipe,parameters:{...recipe.parameters,health:'dead'}});assert.deepEqual(dead.map(m=>m.name),['bark']);
    for(const m of bloom){assert.ok(m.positions.every(Number.isFinite));assert.ok(m.indices.every(index=>index>=0&&index<m.positions.length/3));assert.equal(m.weights.length,m.positions.length/3);}
    assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:3}));
    assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,flowerDensity:1.5}}));
  }
});


test('V5 individual flower anchors remain stable across representations and bloom settings',()=>{
  const base:TreeRecipe={...createTreeRecipe('oak','PC-IPE-005'),generatorVersion:5};
  const recipe:TreeRecipe={...base,parameters:{...base.parameters,ornamental:'ipe-yellow',bloomStage:'bloom',flowerDensity:1,leafDensity:0,flowerModel:'hybrid'}};
  assert.deepEqual(parseTreeRecipe(JSON.parse(serializeTreeRecipe(recipe)) as unknown),recipe);
  const hybrid=generateVegetationV5(recipe);
  const cards=generateVegetationV5({...recipe,parameters:{...recipe.parameters,flowerModel:'cards'}});
  const corollas=generateVegetationV5({...recipe,parameters:{...recipe.parameters,flowerModel:'corolla'}});
  const anchors=(r:ReturnType<typeof generateVegetationV5>)=>r.flowerAnchors.map(({id,base,direction,diameter})=>({id,base,direction,diameter}));
  assert.deepEqual(anchors(hybrid),anchors(cards));assert.deepEqual(anchors(hybrid),anchors(corollas));
  assert.ok(hybrid.flowerStats.flowerCount>0&&hybrid.flowerStats.corollaCount>0&&hybrid.flowerStats.corollaCount<hybrid.flowerStats.flowerCount);
  assert.equal(cards.flowerStats.corollaCount,0);
  assert.equal(corollas.flowerStats.corollaCount,corollas.flowerStats.flowerCount);
  assert.deepEqual(hybrid,generateVegetationV5(recipe));
  const resized=generateVegetationV5({...recipe,parameters:{...recipe.parameters,flowerDiameter:0.20}});
  assert.deepEqual(hybrid.flowerAnchors.map(f=>f.base),resized.flowerAnchors.map(f=>f.base));
  assert.ok(resized.flowerAnchors[0]!.diameter>hybrid.flowerAnchors[0]!.diameter);
  for(const result of [hybrid,cards,corollas])for(const m of result.meshes){
    assert.ok(m.positions.every(Number.isFinite)&&m.normals.every(Number.isFinite)&&m.uvs.every(Number.isFinite));
    assert.equal(m.positions.length/3,m.weights.length);assert.equal(m.positions.length,m.colors.length);
    assert.ok(m.indices.every(index=>Number.isInteger(index)&&index>=0&&index<m.positions.length/3));
    const rest=new Float32Array(m.positions),target=new Float32Array(rest.length);
    deformVegetation(rest,m.weights,target,recipe.parameters.height,1,0,0);assert.deepEqual(target,rest);
  }
  const bare=generateVegetationV5({...recipe,parameters:{...recipe.parameters,bloomStage:'bare'}});
  assert.equal(bare.flowerStats.flowerCount,0);assert.deepEqual(bare.meshes[0],hybrid.meshes[0]);
  assert.throws(()=>parseTreeRecipe({...recipe,generatorVersion:4}));
  assert.throws(()=>parseTreeRecipe({...recipe,parameters:{...recipe.parameters,flowersPerCluster:3.5}}));
});