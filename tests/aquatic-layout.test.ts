import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAquaticRecipe } from '../src/model/assets/aquatic';
import { parseAquaticLayout,maximumPondPlants } from '../src/model/assets/aquatic-layout';
import { generateAquaticAsset } from '../src/generators/vegetation/aquatic-asset';
import { createAquaticScene } from '../src/rendering/vegetation/aquatic-scene';
import { createAquaticWater,pondDefaults } from '../src/rendering/vegetation/aquatic-water';
import { serializeAssetObject } from '../src/export/asset-obj';

const plant=(id:number)=>({id,recipe:createAquaticRecipe(id===1?'hyacinth':'victoria'),x:.5*id,z:-.2,rotation:45,scale:1});
const layout={schema:'flora-gen-aquatic-layout',version:1,selectedId:1,plants:[plant(1),plant(2)]};
test('aquatic layouts round trip and reject invalid placements',()=>{
  assert.deepEqual(parseAquaticLayout(JSON.parse(JSON.stringify(layout))),layout);
  assert.throws(()=>parseAquaticLayout({...layout,selectedId:9}));
  assert.throws(()=>parseAquaticLayout({...layout,plants:[plant(1),plant(1)]}));
  assert.throws(()=>parseAquaticLayout({...layout,plants:[{...plant(1),x:13}]}));
  assert.throws(()=>parseAquaticLayout({...layout,plants:Array.from({length:maximumPondPlants+1},(_,i)=>plant(i+1))}));
});
test('pond transforms and buoyancy do not affect original export geometry',()=>{
  const scene=createAquaticScene();
  const plants=layout.plants.map(p=>({...p,asset:generateAquaticAsset(p.recipe)}));
  const first=plants[0]!,original=serializeAssetObject(first.asset.group);
  try{
    scene.sync(plants,1);assert.equal(scene.root.children.length,2);assert.equal(scene.marker.visible,true);
    scene.animate(()=>.004);
    assert.equal(scene.root.children[0]!.position.y,.004);assert.equal(scene.root.children[1]!.position.y,0);
    assert.equal(first.asset.group.parent,null);assert.equal(serializeAssetObject(first.asset.group),original);
    scene.sync([first],1);assert.equal(scene.root.children.length,1);assert.equal(scene.marker.visible,false);
  }finally{scene.dispose();}
});
test('water height sampling is bounded, deterministic and disabled when hidden',()=>{
  const water=createAquaticWater();
  try{
    water.mesh.visible=true;water.setRadius(1);water.configure({...pondDefaults,agitation:1,size:1});water.update(.04);
    const height=water.sampleHeight(.2,.3);
    assert.ok(Math.abs(height)<=.008);assert.equal(height,water.sampleHeight(.2,.3));
    assert.equal(water.sampleHeight(2,2),0);
    water.mesh.visible=false;assert.equal(water.sampleHeight(.2,.3),0);
  }finally{water.dispose();}
});

import * as Three from 'three';
import { createPondAppearance } from '../src/model/assets/pond-settings';
import { clampPondPosition,pickPondPlant } from '../src/rendering/vegetation/pond-interaction';
test('V2 layout saves pond settings and rejects invalid appearance',()=>{
  const appearance=createPondAppearance();appearance.shader='cartoon';appearance.night=true;appearance.water.agitation=.45;
  const next={...layout,version:2,appearance};
  assert.deepEqual(parseAquaticLayout(JSON.parse(JSON.stringify(next))),next);
  for(const removed of ['invalid','toon','comic','clay','blueprint','holo']){
    assert.throws(()=>parseAquaticLayout({...next,appearance:{...appearance,shader:removed}}));
  }
  assert.throws(()=>parseAquaticLayout({...next,appearance:{...appearance,water:{...appearance.water,opacity:2}}}));
  assert.equal(parseAquaticLayout(layout).version,1);
});
test('pointer ray selects a plant and placement preview leaves its source intact',()=>{
  const scene=createAquaticScene(),first=plant(1),asset=generateAquaticAsset(first.recipe);
  try{
    scene.sync([{...first,asset}],1);
    const node=scene.root.children[0]!;
    const box=new Three.Box3().setFromObject(node);const center=box.getCenter(new Three.Vector3());
    const proxy=new Three.Mesh(new Three.SphereGeometry(.1),new Three.MeshBasicMaterial());
    proxy.position.copy(node.worldToLocal(center.clone()));node.add(proxy);
    const raycaster=new Three.Raycaster(center.clone().add(new Three.Vector3(0,5,0)),new Three.Vector3(0,-1,0));
    assert.equal(pickPondPlant(raycaster,scene.root),1);
    scene.move(1,2,3);assert.equal(node.position.x,2);assert.equal(node.position.z,3);assert.equal(asset.group.position.x,0);
    assert.deepEqual(clampPondPosition(30,-25),{x:12,z:-12});
    proxy.geometry.dispose();proxy.material.dispose();
  }finally{scene.dispose();}
});
