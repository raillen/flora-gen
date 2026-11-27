import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assetCategories, getCategoryForPreset, presetCatalog } from '../src/model/catalog';
import { presets } from '../src/model/presets';

test('cada modelo pertence a uma categoria disponível do catálogo', () => {
  const availableCategories = assetCategories.filter(category => category.status === 'available');
  const listedPresets = availableCategories.flatMap(category => category.presets);

  assert.deepEqual([...listedPresets].sort(), Object.keys(presets).sort());
  assert.equal(new Set(assetCategories.map(category => category.identifier)).size, assetCategories.length);

  for (const preset of listedPresets) {
    assert.ok(presetCatalog[preset].name);
    assert.ok(getCategoryForPreset(preset).presets.includes(preset));
  }
});
