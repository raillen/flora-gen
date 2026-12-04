import type { Group } from 'three';
import { downloadFile } from '../../export/download';
import { serializeAssetObject, serializeAssetRecipe } from '../../export/asset-obj';
import type { AquaticRecipe } from '../../model/assets/aquatic';
import type { NaturePropRecipe } from '../../model/assets/nature-prop';
import type { ShrubRecipe } from '../../model/assets/shrub';
import type { TreeRecipe } from '../../model/assets/tree';
import { requireControl } from './lab-shared';

interface ExportableNatureAsset {
  group: Group;
  triangles: number;
  metadata: { dimensions: readonly [number, number, number] };
  setWind(time: number, strength: number, direction: number): void;
}

interface NatureExportOptions {
  prefix: 'tree' | 'shrub' | 'aquatic' | 'prop';
  title: string;
  getAsset: () => ExportableNatureAsset | undefined;
  getRecipe: () => TreeRecipe | ShrubRecipe | AquaticRecipe | NaturePropRecipe;
  beforeExport: () => void;
  onStatus: (message: string, isError?: boolean) => void;
}

export function bindNatureExports(options: NatureExportOptions): void {
  const filename = `flora-gen-${options.prefix}`;

  bindExport(`${options.prefix}-obj`, async () => {
    const asset = options.getAsset();
    if (!asset) throw new Error('Gere um modelo antes de exportar.');
    asset.setWind(0, 0, 0);
    downloadFile(serializeAssetObject(asset.group), 'text/plain;charset=utf-8', `${filename}.obj`);
  }, 'OBJ');

  bindExport(`${options.prefix}-json`, async () => {
    downloadFile(serializeAssetRecipe(options.getRecipe()), 'application/json', `${filename}.json`);
  }, 'JSON');

  bindExport(`${options.prefix}-glb`, async () => {
    const asset = options.getAsset();
    if (!asset) throw new Error('Gere um modelo antes de exportar.');
    asset.setWind(0, 0, 0);
    const { serializeGlb } = await import('../../export/asset-glb');
    downloadFile(await serializeGlb(asset.group), 'model/gltf-binary', `${filename}.glb`);
  }, 'GLB');

  bindExport(`${options.prefix}-html`, async () => {
    const asset = options.getAsset();
    if (!asset) throw new Error('Gere um modelo antes de exportar.');
    asset.setWind(0, 0, 0);
    const { serializeAssetPresentation } = await import('../../export/asset-presentation');
    const html = await serializeAssetPresentation(asset.group, {
      title: options.title,
      triangles: asset.triangles,
      meshes: asset.group.children.length,
    });
    downloadFile(html, 'text/html;charset=utf-8', `${filename}.html`);
  }, 'HTML');

  function bindExport(id: string, exportFile: () => Promise<void>, format: string): void {
    const button = requireControl<HTMLButtonElement>(id);
    button.addEventListener('click', async () => {
      options.beforeExport();
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      options.onStatus(`Preparando exportação ${format}…`);
      try {
        await exportFile();
        options.onStatus(`Exportação ${format} concluída.`);
      } catch (error) {
        options.onStatus(error instanceof Error ? error.message : `Falha ao exportar ${format}.`, true);
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  }
}
