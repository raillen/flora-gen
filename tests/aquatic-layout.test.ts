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
