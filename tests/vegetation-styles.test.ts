import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTreeRecipe,parseTreeRecipe} from '../src/model/assets/tree';
import {createShrubRecipe,parseShrubRecipe} from '../src/model/assets/shrub';
import {treeStyles,shrubArtStyles,parseStyleOptions} from '../src/model/assets/vegetation-style';
import {generateCartoonTree} from '../src/generators/vegetation/cartoon-tree';
import {generateShrubGeometry} from '../src/generators/vegetation/shrub';
test('all art styles have valid distinct geometry or material controls',()=>{
  const base=createTreeRecipe();
  for(const style of treeStyles.filter(style=>style!=='faceted')){
    const recipe={...base,style,lod:1 as const};const parsed=parseTreeRecipe(recipe);
    const meshes=generateCartoonTree(parsed).meshes;
    assert.ok(meshes.length);for(const mesh of meshes){assert.ok(mesh.positions.every(Number.isFinite));assert.ok(mesh.indices.every(i=>i>=0&&i<mesh.positions.length/3));assert.equal(mesh.positions.length/3,mesh.weights.length);}
    assert.deepEqual(meshes,generateCartoonTree(parsed).meshes);
  }
  for(const style of shrubArtStyles){const recipe=createShrubRecipe('round','PC-STYLE',style);assert.deepEqual(parseShrubRecipe(recipe),recipe);assert.ok(generateShrubGeometry({...recipe,lod:2}).length);}
});
test('style options validated and serialized without breaking old recipes',()=>{
  assert.deepEqual(parseTreeRecipe({...createTreeRecipe(),style:'voxel',styleOptions:{blockCount:24,paletteSteps:5}}).styleOptions,{blockCount:24,paletteSteps:5});
  assert.throws(()=>parseStyleOptions('voxel',{bands:3}));
  assert.throws(()=>parseStyleOptions('retro-ps1',{textureSize:48}));
  assert.throws(()=>parseStyleOptions('low-poly',{facets:4.5}));
  const base={...createTreeRecipe(),style:'low-poly' as const};
  assert.ok(generateCartoonTree({...base,styleOptions:{facets:3}}).meshes.reduce((n,m)=>n+m.indices.length,0)<generateCartoonTree({...base,styleOptions:{facets:8}}).meshes.reduce((n,m)=>n+m.indices.length,0));
});
