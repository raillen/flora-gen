import assert from 'node:assert/strict';
import { test } from 'node:test';
import { encodeArrayBufferBase64, serializePresentationDocument } from '../src/export/presentation-document';

test('base64 preserva bytes binários arbitrários', () => {
  const bytes = new Uint8Array([0, 1, 127, 128, 254, 255]);
  const encoded = encodeArrayBufferBase64(bytes.buffer);
  assert.deepEqual([...Buffer.from(encoded, 'base64')], [...bytes]);
});

test('HTML é autônomo e escapa título e fechamento de script', () => {
  const html = serializePresentationDocument({
    title: '<Árvore & "teste">',
    glb: 'Z2xURg==',
    triangles: 1234,
    meshes: 7,
  }, 'window.close = "</script>";', '.presentation-brand { color: #126257; }');

  assert.ok(html.includes('<title>&lt;Árvore &amp; &quot;teste&quot;&gt; · Flora Gen</title>'));
  assert.ok(html.includes('FloraPresentation.startPresentation('));
  assert.ok(html.includes('window.close = "<\\/script>";'));
  assert.ok(!html.includes('window.close = "</script>";'));
  assert.ok(html.includes('.presentation-brand { color: #126257; }'));
  assert.ok(html.includes('1.234</strong> triângulos'));
});
