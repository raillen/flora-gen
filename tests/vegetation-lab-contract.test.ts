import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Os laboratórios montam o DOM por string e falham por completo quando um id
// esperado não existe. Esta checagem estática cobre os ids literais; ids
// montados por template (campos numéricos e vento) são verificados pelos testes
// de geração que exercitam os mesmos arrays de campos.
const sources = ['tree-lab.ts', 'shrub-lab.ts', 'aquatic-lab.ts', 'lab-shared.ts'].map(file =>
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


