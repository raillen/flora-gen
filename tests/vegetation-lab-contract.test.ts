import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Os laboratórios montam o DOM por string e falham por completo quando um id
// esperado não existe. Esta checagem estática cobre os ids literais; ids
// montados por template (campos numéricos e vento) são verificados pelos testes
// de geração que exercitam os mesmos arrays de campos.
const sources = ['tree-lab.ts', 'shrub-lab.ts', 'aquatic-lab.ts', 'lab-shared.ts', 'map-lab.ts'].map(file =>
  readFileSync(new URL(`../src/ui/vegetation/${file}`, import.meta.url), 'utf8'),
);

const markup = sources.join('\n');
const declaredIds = new Set(
  [...markup.matchAll(/\bid="([^"$]+)"/g)].map(([, id]) => id!),
);
const requiredIds = new Set(
  sources.flatMap(source =>
    [...source.matchAll(/requireControl(?:<[^>]*>)?\(\s*'([^'$]+)'/g)].map(([, id]) => id!),
  ),
);
const dynamicPrefixes = [...markup.matchAll(/\bid="([^"$]+)-\$\{key\}"/g)].map(([, prefix]) => prefix!);

test('todo id exigido pelos laboratórios de vegetação existe no markup', () => {
  const missing = [...requiredIds].filter(id =>
    !declaredIds.has(id) && !dynamicPrefixes.some(prefix => id.startsWith(`${prefix}-`)),
  ).sort();
  assert.deepEqual(missing, []);
});

test('categoria usa dropdown e o menu de ângulos foi removido', () => {
  assert.ok(declaredIds.has('nature-category-select'));
  assert.ok(!markup.includes('data-view='));
  assert.ok(!markup.includes('class="tree-views"'));
});

test('ipês consolidados em um único card com controles de cor das flores nos laboratórios', () => {
  assert.ok(declaredIds.has('tree-quick-flower-card'));
  assert.ok(declaredIds.has('tree-quick-flower-color'));
  assert.ok(declaredIds.has('shrub-quick-flower-card'));
  assert.ok(declaredIds.has('shrub-quick-flower-color'));
  const treeLabSource = sources[0]!;
  assert.ok(!treeLabSource.includes("name: 'Ipê-amarelo'"));
  assert.ok(!treeLabSource.includes("name: 'Ipê-rosa'"));
  assert.ok(!treeLabSource.includes("name: 'Ipê-roxo'"));
  assert.ok(!treeLabSource.includes("name: 'Ipê-branco'"));
  assert.ok(treeLabSource.includes("name: 'Ipê'"));
});

test('árvores com flor usam Corolas 3D como padrão inicial', () => {
  const treeLabSource = sources[0]!;
  assert.ok(treeLabSource.includes("flowerModel: 'corolla' as const"));
  assert.ok(treeLabSource.includes("flowerModelSelect.value = p.flowerModel ?? 'corolla';"));
});

test('árvores organizadas por famílias sem frutíferas, frutíferas integradas em Frutas e lavouras removidas', () => {
  const treeLabSource = sources[0]!;
  const labSharedSource = sources[3]!;
  const orchardCatalogSource = readFileSync(
    new URL('../src/ui/vegetation/orchard-catalog.ts', import.meta.url),
    'utf8',
  );
  const propLabSource = readFileSync(new URL('../src/ui/props/prop-lab.ts', import.meta.url), 'utf8');

  assert.ok(labSharedSource.includes("['trees', 'Árvores (55)']"));
  assert.ok(labSharedSource.includes("['fruits', 'Frutas e Frutíferas (48)']"));
  assert.ok(!labSharedSource.includes("'crops'"));
  assert.ok(!labSharedSource.includes('Lavoura e Colheita'));

  for (const moved of [
    'Macieira', 'Laranjeira', 'Limoeiro', 'Mangueira', 'Jabuticabeira', 'Pessegueiro',
    'Durianzeiro', 'Lichieira', 'Fruta-Pão', 'Figueira-Comum', 'Pereira', 'Ameixeira',
    'Nogueira', 'Cacaueiro', 'Cupuaçuzeiro', 'Açaizeiro', 'Pequizeiro', 'Jaqueira',
    'Gravioleira', 'Caramboleira', 'Cafeeiro',
  ]) {
    assert.ok(!treeLabSource.includes(`name: '${moved}'`), `${moved} não deve ficar no catálogo de Árvores`);
    assert.ok(orchardCatalogSource.includes(`name: '${moved}'`), `${moved} deve existir no catálogo de Árvores de Pomar`);
  }
  assert.ok(propLabSource.includes('ORCHARD_TREE_CARDS'), 'Frutas e Frutíferas deve exibir as árvores de pomar');
  assert.ok(labSharedSource.includes("['flowers', 'Flores e Ornamentais (28)']"));
  assert.ok(labSharedSource.includes("['grasses', 'Gramíneas (6)']"));
  assert.ok(labSharedSource.includes("['wild-flora', 'Flora Silvestre (13)']"));
  assert.ok(labSharedSource.includes("['herbs', 'Ervas e Medicinais (31)']"));
  assert.ok(labSharedSource.includes("['vegetables', 'Verduras e Legumes (67)']"));
  assert.ok(labSharedSource.includes("['vines', 'Trepadeiras & Cipós (11)']"));
  assert.ok(propLabSource.includes('data-section-family="tropical-flowers"'));
  assert.ok(propLabSource.includes('data-section-family="ornamental-foliage"'));
  assert.ok(propLabSource.includes('data-section-family="medicinal-herbs"'));
  assert.ok(propLabSource.includes('data-section-family="complementary-vegetables"'));
});



