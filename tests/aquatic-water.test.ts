import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as Three from 'three';
import { createAquaticWater,pondDefaults,pondModes } from '../src/rendering/vegetation/aquatic-water';
import { createAquaticComposition } from '../src/rendering/vegetation/aquatic-composition';
import { generateAquaticAsset } from '../src/generators/vegetation/aquatic-asset';
import { createAquaticRecipe } from '../src/model/assets/aquatic';
import { serializeAssetObject } from '../src/export/asset-obj';

test('pond controls animation independently and bounds surface displacement',()=>{
  const water=createAquaticWater();
  try{
    assert.equal(water.mesh.visible,false);assert.equal(water.isAnimated(),false);
    water.mesh.visible=true;assert.equal(water.isAnimated(),true);
    water.setRadius(2);water.configure({...pondDefaults,size:2});
    assert.equal(water.mesh.scale.x,4);assert.equal(water.mesh.scale.y,1);
    water.update(.04);assert.ok(water.mesh.material.uniforms.uTime!.value>0);
    water.configure({...pondDefaults,agitation:0,size:99,opacity:-3});
    assert.equal(water.isAnimated(),false);assert.equal(water.mesh.scale.x,6);
    assert.equal(water.mesh.material.uniforms.uOpacity!.value,.15);
    const modes=new Set<number>();for(const mode of pondModes){water.setStyle(mode);modes.add(water.mesh.material.uniforms.uMode!.value as number);}
    assert.equal(modes.size,2);assert.equal(water.mesh.material.depthWrite,false);
  }finally{water.dispose();}
});
test('composition shaders do not mutate or export original plant materials or pond',()=>{
  const asset=generateAquaticAsset(createAquaticRecipe()),water=createAquaticWater(),composition=createAquaticComposition();
  try{
    const original=asset.group.children.map(child=>(child as Three.Mesh).material);
    const obj=serializeAssetObject(asset.group);
    for(const mode of pondModes){
      composition.configure(asset.group,mode);composition.draw(()=>{
        if(mode!=='standard'){
          const active=(asset.group.children[0] as Three.Mesh).material;
          assert.ok(active instanceof Three.MeshStandardMaterial);
          assert.notEqual(active,original[0]);
        }
      });
      assert.deepEqual(asset.group.children.map(child=>(child as Three.Mesh).material),original);
    }
    assert.throws(()=>composition.draw(()=>{throw new Error('render failed');}));
    assert.deepEqual(asset.group.children.map(child=>(child as Three.Mesh).material),original);
    assert.equal(serializeAssetObject(asset.group),obj);assert.equal(water.mesh.parent,null);
  }finally{composition.dispose();water.dispose();asset.dispose();}
});
