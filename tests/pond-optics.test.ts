import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as Three from 'three';
import {configureReflectionCamera,reflectionBudget} from '../src/rendering/vegetation/pond-reflection';
import {createPondUniforms,updatePondUniforms} from '../src/rendering/vegetation/pond-effects';
import {pondEffectsDefaults,parsePondAppearance,createPondAppearance} from '../src/model/assets/pond-settings';
import {createAquaticWater,pondDefaults} from '../src/rendering/vegetation/aquatic-water';

test('planar reflection mirrors camera and clips below the waterline',()=>{
  const source=new Three.PerspectiveCamera(40,1.5,.05,100),mirror=new Three.PerspectiveCamera(),matrix=new Three.Matrix4();
  source.position.set(2,3,4);source.lookAt(0,0,0);source.updateMatrixWorld(true);
  assert.equal(configureReflectionCamera(source,mirror,matrix),true);
  assert.deepEqual(mirror.position.toArray(),[2,-3,4]);
  assert.ok(matrix.elements.every(Number.isFinite));
  const above=new Three.Vector3(0,.5,0).project(mirror),below=new Three.Vector3(0,-.5,0).project(mirror);
  assert.ok(above.z>=-1&&above.z<=1);assert.ok(below.z< -1);
  source.position.y=-1;assert.equal(configureReflectionCamera(source,mirror,matrix),false);
  assert.equal(reflectionBudget.off.size,0);assert.ok(reflectionBudget.high.size>reflectionBudget.low.size);
});
test('current modifies shared wave phase and optical effects stay bounded and serializable',()=>{
  const water=createAquaticWater();
  try{
    water.mesh.visible=true;water.configure({...pondDefaults,agitation:1});water.update(.04);
    const before=water.sampleHeight(.2,.3);water.setCurrent(1,90);assert.notEqual(water.sampleHeight(.2,.3),before);
    assert.ok(Math.abs(water.sampleHeight(.2,.3))<=.008);
    const uniforms=createPondUniforms();updatePondUniforms(uniforms,water.frame(),{...pondEffectsDefaults,quality:'off'},false,'standard');
    assert.equal(uniforms.uPondCaustics.value,0);assert.ok(uniforms.uPondCurrent.value.length()>0);
    const appearance={...createPondAppearance(),effects:{...pondEffectsDefaults}};
    assert.deepEqual(parsePondAppearance(JSON.parse(JSON.stringify(appearance))),appearance);
    assert.throws(()=>parsePondAppearance({...appearance,effects:{...pondEffectsDefaults,current:2}}));
  }finally{water.dispose();}
});
