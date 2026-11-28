import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { serializeGlb } from '../src/export/asset-glb';

test('GLB contém um documento glTF 2 válido e a malha exportada', async () => {
  class NodeFileReader {
    result: ArrayBuffer | null = null;
    onloadend: (() => void) | null = null;

    readAsArrayBuffer(blob: Blob): void {
      void blob.arrayBuffer().then(result => {
        this.result = result;
        this.onloadend?.();
      });
    }
  }

  Object.defineProperty(globalThis, 'window', { configurable: true, value: { FileReader: NodeFileReader } });
  const group = new Group();
  const geometry = new BoxGeometry(1, 2, 1);
  const material = new MeshStandardMaterial({ color: 0x126257 });
  group.add(new Mesh(geometry, material));

  try {
    const buffer = await serializeGlb(group);
    const view = new DataView(buffer);
    assert.equal(view.getUint32(0, true), 0x46546c67, 'cabeçalho glTF');
    assert.equal(view.getUint32(4, true), 2, 'versão glTF');
    assert.equal(view.getUint32(8, true), buffer.byteLength, 'tamanho declarado');

    const jsonLength = view.getUint32(12, true);
    assert.equal(view.getUint32(16, true), 0x4e4f534a, 'primeiro chunk JSON');
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength))) as {
      meshes: unknown[];
      nodes: unknown[];
    };
    assert.ok(json.meshes.length > 0);
    assert.ok(json.nodes.length > 0);
  } finally {
    geometry.dispose();
    material.dispose();
    Reflect.deleteProperty(globalThis, 'window');
  }
});
