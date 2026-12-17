#!/usr/bin/env tsx
/**
 * Flora Gen 3D Headless CLI (`npm run cli -- ...`).
 *
 * Examples:
 *   npm run cli -- list --category trees
 *   npm run cli -- presets
 *   npm run cli -- schema oak
 *   npm run cli -- build --species ipe-yellow --seed HERO-01 --lod 1 --format glb -o out/ipe.glb
 *   npm run cli -- build --preset sakura-primavera --format multi-lod-zip -o out/sakura-lods.zip
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  getCategoryOrSpeciesSchema,
  listCuratedPresets,
  queryFloraCatalog,
} from '../src/api/flora-catalog';
import { generateFlora3dAsset } from '../src/api/flora-engine';
import {
  generateFlora25dAsset,
  generateFlora25dBatchZip,
  list25dPresetsAndStyles,
  type Flora25dMode,
} from '../src/api/flora-25d-engine';
import {
  generateFloraBiome3d,
  listBiomesCatalog,
  resolveBiomeRecipeForShare,
} from '../src/api/flora-biome-engine';
import { resolveConfinedOutputPath } from '../src/api/mcp-handler';
import { generatePythonSdkSource, generateTypeScriptSdkSource } from '../src/api/sdk-generator';
import { generateFloraEnginePackZip, listEnginePresetsCatalog } from '../src/api/flora-engine-pack';
import { buildBiomeShareUrl } from '../src/model/assets/biome-share';

function parseFlags(argv: readonly string[]): { positional: string[]; flags: Map<string, string> } {
  const positional: string[] = [];
  const flags = new Map<string, string>();
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (token.startsWith('--')) {
      const eq = token.indexOf('=');
      if (eq > 2) {
        flags.set(token.slice(2, eq), token.slice(eq + 1));
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('-')) {
          flags.set(token.slice(2), next);
          i += 1;
        } else {
          flags.set(token.slice(2), 'true');
        }
      }
    } else if (token === '-o' && argv[i + 1]) {
      flags.set('out', argv[i + 1]!);
      i += 1;
    } else {
      positional.push(token);
    }
  }
  return { positional, flags };
}

function printHelp(): void {
  process.stdout.write(
    [
      'Flora Gen 3D & 2.5D CLI',
      '',
      'Comandos 3D:',
      '  list [--category <cat>] [--search <texto>] [--limit <n>]',
      '  presets',
      '  schema <categoria-ou-especie>',
      '  build --species <id> [--seed <seed>] [--style faceted|stylized|cartoon] [--lod 0|1|2] [--presentation whole|halved|cluster] [--ripeness unripe|ripe|overripe|rotten] [--support-mode wall|arch|hanging|ground] [--subtype <id>] [--format glb|obj|obj-mtl-zip|multi-lod-zip|manifest] [--preset <id>] [-o <caminho>]',
      '',
      'Comandos 2.5D:',
      '  presets-25d',
      '  sprites --species <id> [--style-id isometric-2to1] [--directions 4] [--frames 4] [--res 96] [--out-format zip|png|manifest] [-o <caminho>]',
      '  stack --species <id> [--preset classic-25d-32] [--slices 24] [--res 64] [--layout horizontal-strip|vertical-strip|compact-grid] [--out-format zip|png|manifest] [-o <caminho>]',
      '  impostor --species <id> [--preset hd2d-turntable-16] [--cols 4] [--rows 4] [--res 96] [--out-format zip|png|manifest] [-o <caminho>]',
      '  batch-25d --species <id1,id2,...> [--mode game-sprites|sprite-stack|impostor] [--style-id isometric-2to1] [--res 64] [-o <caminho.zip>]',
      '',
      'Comandos de Bioma 3D (Montar Mapa), Engines & SDKs:',
      '  biomes',
      '  biome --preset <flower-garden|vegetable-farm|fruit-orchard|mixed-forest> [--seed <seed>] [--style stylized|cartoon] [--lod 0|1|2] [--density 0.65] [--condition none|snow|moss|...] [--age 0..120] [--format glb|obj|obj-mtl-zip|manifest] [-o <caminho>]',
      '  biome-link --preset <flower-garden|vegetable-farm|fruit-orchard|mixed-forest> [--seed <seed>] [--density 0.65] [--base-url http://localhost:3000]',
      '  engines',
      '  engine-pack --engine <godot4|unity|unreal5> --species <id> [--seed <seed>] [--style stylized|cartoon] [--lod 0|1|2] [--single-lod] [-o <caminho.zip>]',
      '  sdk <ts|py> [--base-url http://localhost:3000] [-o <caminho>]',
      '',
      'Exemplos:',
      '  npm run cli -- list --category produce',
      '  npm run cli -- build --species produce-avocado --presentation halved --ripeness ripe -o assets/avocado-half.glb',
      '  npm run cli -- build --species oak --lod 1 --format glb -o assets/oak.glb',
      '  npm run cli -- sprites --species sunflower --style-id isometric-2to1 --directions 4 --frames 4 -o assets/sunflower-iso.zip',
      '  npm run cli -- batch-25d --species sunflower,rose,tulip --mode game-sprites --style-id topdown-rpg-45 -o assets/flowers-pack.zip',
      '  npm run cli -- biome --preset mixed-forest --lod 2 --format glb -o assets/forest-biome.glb',
      '  npm run cli -- biome-link --preset flower-garden --seed GARDEN-01',
      '  npm run cli -- engine-pack --engine godot4 --species oak -o assets/oak-godot4.zip',
      '  npm run cli -- sdk ts -o flora-gen-client.ts',
      '  npm run cli -- sdk py -o flora_gen_client.py',
      '',
    ].join('\n'),
  );
}

async function main(): Promise<void> {
  const { positional, flags } = parseFlags(process.argv.slice(2));
  const command = positional[0];

  if (!command || command === 'help' || flags.has('help')) {
    printHelp();
    return;
  }

  if (command === 'list') {
    const result = queryFloraCatalog({
      category: flags.get('category'),
      search: flags.get('search'),
      limit: flags.has('limit') ? Number(flags.get('limit')) : 500,
    });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  if (command === 'presets') {
    process.stdout.write(`${JSON.stringify({ presets: listCuratedPresets() }, null, 2)}\n`);
    return;
  }

  if (command === 'schema') {
    const target = positional[1] || flags.get('target') || 'trees';
    process.stdout.write(`${JSON.stringify(getCategoryOrSpeciesSchema(target), null, 2)}\n`);
    return;
  }

  if (command === 'build') {
    const rawParams = flags.get('params');
    const parameters = rawParams ? (JSON.parse(rawParams) as Record<string, unknown>) : undefined;
    const lodFlag = flags.get('lod');
    const payload: Record<string, unknown> = {
      ...(flags.get('category') ? { category: flags.get('category') } : {}),
      ...(flags.get('species') ? { species: flags.get('species') } : {}),
      ...(flags.get('preset') ? { presetId: flags.get('preset') } : {}),
      ...(flags.get('seed') ? { seed: flags.get('seed') } : {}),
      ...(flags.get('style') ? { style: flags.get('style') } : {}),
      ...(lodFlag !== undefined ? { lod: Number(lodFlag) } : {}),
      ...(flags.get('format') ? { format: flags.get('format') } : {}),
      ...(flags.get('filename') ? { filename: flags.get('filename') } : {}),
      ...(flags.get('presentation') ? { presentation: flags.get('presentation') } : {}),
      ...(flags.get('ripeness') ? { ripeness: flags.get('ripeness') } : {}),
      ...(flags.get('support-mode') ? { supportMode: flags.get('support-mode') } : {}),
      ...(flags.get('subtype') ? { subType: flags.get('subtype') } : {}),
      ...(parameters ? { parameters } : {}),
    };

    const generated = await generateFlora3dAsset(payload);
    const outArg = flags.get('out') || generated.filename;
    const allowedBase = process.env.FLORA_OUTPUT_DIR?.trim() || process.cwd();
    const resolvedOut = resolveConfinedOutputPath(allowedBase, outArg);
    await mkdir(dirname(resolvedOut), { recursive: true });
    await writeFile(resolvedOut, generated.bytes);

    process.stdout.write(
      `${JSON.stringify(
        {
          savedTo: resolvedOut,
          filename: generated.filename,
          format: generated.format,
          byteLength: generated.byteLength,
          generationTimeMs: generated.generationTimeMs,
          triangles: generated.manifest.geometry.triangles,
          meshes: generated.manifest.geometry.meshCount,
          bounds: generated.manifest.bounds,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === 'presets-25d') {
    process.stdout.write(`${JSON.stringify(list25dPresetsAndStyles(), null, 2)}\n`);
    return;
  }

  if (command === 'sprites' || command === 'stack' || command === 'impostor') {
    const modeMap: Record<string, Flora25dMode> = {
      sprites: 'game-sprites',
      stack: 'sprite-stack',
      impostor: 'impostor',
    };
    const payload: Record<string, unknown> = {
      mode: modeMap[command],
      ...(flags.get('category') ? { category: flags.get('category') } : {}),
      ...(flags.get('species') ? { species: flags.get('species') } : {}),
      ...(flags.get('preset-tree') ? { presetId: flags.get('preset-tree') } : {}),
      ...(flags.get('seed') ? { seed: flags.get('seed') } : {}),
      ...(flags.get('style') ? { style: flags.get('style') } : {}),
      ...(flags.get('lod') !== undefined ? { lod: Number(flags.get('lod')) } : {}),
      ...(flags.get('out-format') ? { outputFormat: flags.get('out-format') } : {}),
      ...(flags.get('filename') ? { filename: flags.get('filename') } : {}),
      ...(flags.get('presentation') ? { presentation: flags.get('presentation') } : {}),
      ...(flags.get('ripeness') ? { ripeness: flags.get('ripeness') } : {}),
      ...(flags.get('support-mode') ? { supportMode: flags.get('support-mode') } : {}),
      ...(flags.get('subtype') ? { subType: flags.get('subtype') } : {}),
      ...(flags.get('style-id') ? { styleId: flags.get('style-id') } : {}),
      ...(flags.get('directions') !== undefined ? { directions: Number(flags.get('directions')) } : {}),
      ...(flags.get('frames') !== undefined ? { animFrames: Number(flags.get('frames')) } : {}),
      ...(flags.get('res') !== undefined ? { frameResolution: Number(flags.get('res')), sliceResolution: Number(flags.get('res')) } : {}),
      ...(flags.get('preset') ? { preset: flags.get('preset') } : {}),
      ...(flags.get('slices') !== undefined ? { sliceCount: Number(flags.get('slices')) } : {}),
      ...(flags.get('layout') ? { sheetLayout: flags.get('layout') } : {}),
      ...(flags.get('cols') !== undefined ? { gridCols: Number(flags.get('cols')) } : {}),
      ...(flags.get('rows') !== undefined ? { gridRows: Number(flags.get('rows')) } : {}),
      ...(flags.get('projection') ? { projectionMode: flags.get('projection') } : {}),
      ...(flags.has('no-pixel-art') ? { pixelArtMode: false } : {}),
    };

    const generated = await generateFlora25dAsset(payload);
    const outArg = flags.get('out') || generated.filename;
    const allowedBase = process.env.FLORA_OUTPUT_DIR?.trim() || process.cwd();
    const resolvedOut = resolveConfinedOutputPath(allowedBase, outArg);
    await mkdir(dirname(resolvedOut), { recursive: true });
    await writeFile(resolvedOut, generated.bytes);

    process.stdout.write(
      `${JSON.stringify(
        {
          savedTo: resolvedOut,
          mode: generated.mode,
          filename: generated.filename,
          outputFormat: generated.outputFormat,
          byteLength: generated.byteLength,
          sheetWidth: generated.sheetWidth,
          sheetHeight: generated.sheetHeight,
          frameCount: generated.frameCount,
          generationTimeMs: generated.generationTimeMs,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === 'batch-25d') {
    const speciesRaw = flags.get('species') ?? '';
    const speciesList = speciesRaw
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    if (speciesList.length === 0) {
      throw new Error('Informe --species id1,id2,... (1 a 6 espécies) para o lote 2.5D.');
    }
    const defaults: Record<string, unknown> = {
      mode: flags.get('mode') || 'game-sprites',
      ...(flags.get('style-id') ? { styleId: flags.get('style-id') } : {}),
      ...(flags.get('preset') ? { preset: flags.get('preset') } : {}),
      ...(flags.get('directions') !== undefined ? { directions: Number(flags.get('directions')) } : {}),
      ...(flags.get('frames') !== undefined ? { animFrames: Number(flags.get('frames')) } : {}),
      ...(flags.get('res') !== undefined ? { frameResolution: Number(flags.get('res')), sliceResolution: Number(flags.get('res')) } : {}),
      ...(flags.get('slices') !== undefined ? { sliceCount: Number(flags.get('slices')) } : {}),
      ...(flags.get('cols') !== undefined ? { gridCols: Number(flags.get('cols')) } : {}),
      ...(flags.get('rows') !== undefined ? { gridRows: Number(flags.get('rows')) } : {}),
      ...(flags.get('lod') !== undefined ? { lod: Number(flags.get('lod')) } : {}),
    };
    const batch = await generateFlora25dBatchZip({
      ...(flags.get('filename') ? { filename: flags.get('filename') } : {}),
      defaults,
      items: speciesList.map((species, idx) => ({
        species,
        ...(flags.get('seed') ? { seed: `${flags.get('seed')}-${idx + 1}` } : {}),
      })),
    });
    const outArg = flags.get('out') || batch.filename;
    const allowedBase = process.env.FLORA_OUTPUT_DIR?.trim() || process.cwd();
    const resolvedOut = resolveConfinedOutputPath(allowedBase, outArg);
    await mkdir(dirname(resolvedOut), { recursive: true });
    await writeFile(resolvedOut, batch.bytes);

    process.stdout.write(
      `${JSON.stringify(
        {
          savedTo: resolvedOut,
          filename: batch.filename,
          itemCount: batch.items.length,
          totalPixels: batch.totalPixels,
          byteLength: batch.byteLength,
          generationTimeMs: batch.generationTimeMs,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === 'biomes') {
    process.stdout.write(`${JSON.stringify(listBiomesCatalog(), null, 2)}\n`);
    return;
  }

  if (command === 'biome') {
    const payload: Record<string, unknown> = {
      preset: flags.get('preset') || 'mixed-forest',
      ...(flags.get('seed') ? { seed: flags.get('seed') } : {}),
      ...(flags.get('style') ? { style: flags.get('style') } : {}),
      ...(flags.get('lod') !== undefined ? { lod: Number(flags.get('lod')) } : {}),
      ...(flags.get('density') !== undefined ? { density: Number(flags.get('density')) } : {}),
      ...(flags.get('radius') !== undefined ? { plotRadius: Number(flags.get('radius')) } : {}),
      ...(flags.get('condition') ? { environmentCondition: flags.get('condition') } : {}),
      ...(flags.get('age') !== undefined ? { forestAgeYears: Number(flags.get('age')) } : {}),
      ...(flags.has('no-ground') ? { showGround: false } : {}),
      ...(flags.get('format') ? { format: flags.get('format') } : {}),
      ...(flags.get('filename') ? { filename: flags.get('filename') } : {}),
    };

    const generated = await generateFloraBiome3d(payload);
    const outArg = flags.get('out') || generated.filename;
    const allowedBase = process.env.FLORA_OUTPUT_DIR?.trim() || process.cwd();
    const resolvedOut = resolveConfinedOutputPath(allowedBase, outArg);
    await mkdir(dirname(resolvedOut), { recursive: true });
    await writeFile(resolvedOut, generated.bytes);

    process.stdout.write(
      `${JSON.stringify(
        {
          savedTo: resolvedOut,
          preset: generated.preset,
          seed: generated.seed,
          format: generated.format,
          plantCount: generated.plantCount,
          triangles: generated.triangles,
          colliderCount: generated.colliderCount,
          byteLength: generated.byteLength,
          generationTimeMs: generated.generationTimeMs,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === 'biome-link') {
    const recipe = resolveBiomeRecipeForShare({
      preset: flags.get('preset') || 'mixed-forest',
      ...(flags.get('seed') ? { seed: flags.get('seed') } : {}),
      ...(flags.get('style') ? { style: flags.get('style') } : {}),
      ...(flags.get('lod') !== undefined ? { lod: Number(flags.get('lod')) } : {}),
      ...(flags.get('density') !== undefined ? { density: Number(flags.get('density')) } : {}),
      ...(flags.get('radius') !== undefined ? { plotRadius: Number(flags.get('radius')) } : {}),
      ...(flags.get('condition') ? { environmentCondition: flags.get('condition') } : {}),
      ...(flags.get('age') !== undefined ? { forestAgeYears: Number(flags.get('age')) } : {}),
      ...(flags.has('no-ground') ? { showGround: false } : {}),
    });
    const baseUrl = flags.get('base-url') ?? 'http://localhost:3000';
    const shared = buildBiomeShareUrl(recipe, baseUrl);
    process.stdout.write(
      `${JSON.stringify(
        {
          preset: recipe.preset,
          seed: recipe.seed,
          plantCount: recipe.placements.length,
          compactPresetMode: shared.compactPresetMode,
          tokenLength: shared.token.length,
          token: shared.token,
          shareUrl: shared.url,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  if (command === 'sdk') {
    const lang = (positional[1] ?? flags.get('lang') ?? 'ts').toLowerCase();
    const baseUrl = flags.get('base-url') ?? 'http://localhost:3000';
    const isPy = lang === 'py' || lang === 'python';
    const isTs = lang === 'ts' || lang === 'typescript';
    if (!isPy && !isTs) {
      throw new Error('Linguagem SDK inválida. Use: ts ou py.');
    }
    const source = isPy ? generatePythonSdkSource(baseUrl) : generateTypeScriptSdkSource(baseUrl);
    const outArg = flags.get('out');
    if (outArg) {
      const allowedBase = process.env.FLORA_OUTPUT_DIR?.trim() || process.cwd();
      const resolvedOut = resolveConfinedOutputPath(allowedBase, outArg);
      await mkdir(dirname(resolvedOut), { recursive: true });
      await writeFile(resolvedOut, source, 'utf8');
      process.stdout.write(
        `${JSON.stringify({ savedTo: resolvedOut, language: isPy ? 'python' : 'typescript', bytes: Buffer.byteLength(source, 'utf8') }, null, 2)}\n`,
      );
      return;
    }
    process.stdout.write(source);
    if (!source.endsWith('\n')) process.stdout.write('\n');
    return;
  }

  if (command === 'engines') {
    process.stdout.write(`${JSON.stringify(listEnginePresetsCatalog(), null, 2)}\n`);
    return;
  }

  if (command === 'engine-pack') {
    const payload: Record<string, unknown> = {
      engine: flags.get('engine') || 'godot4',
      ...(flags.get('category') ? { category: flags.get('category') } : {}),
      ...(flags.get('species') ? { species: flags.get('species') } : {}),
      ...(flags.get('preset') ? { presetId: flags.get('preset') } : {}),
      ...(flags.get('seed') ? { seed: flags.get('seed') } : {}),
      ...(flags.get('style') ? { style: flags.get('style') } : {}),
      ...(flags.get('lod') !== undefined ? { lod: Number(flags.get('lod')) } : {}),
      ...(flags.get('presentation') ? { presentation: flags.get('presentation') } : {}),
      ...(flags.get('ripeness') ? { ripeness: flags.get('ripeness') } : {}),
      ...(flags.get('support-mode') ? { supportMode: flags.get('support-mode') } : {}),
      ...(flags.get('subtype') ? { subType: flags.get('subtype') } : {}),
      ...(flags.has('single-lod') ? { includeMultiLod: false } : {}),
      ...(flags.has('multi-lod') ? { includeMultiLod: true } : {}),
      ...(flags.get('filename') ? { filename: flags.get('filename') } : {}),
    };

    const generated = await generateFloraEnginePackZip(payload);
    const outArg = flags.get('out') || generated.filename;
    const allowedBase = process.env.FLORA_OUTPUT_DIR?.trim() || process.cwd();
    const resolvedOut = resolveConfinedOutputPath(allowedBase, outArg);
    await mkdir(dirname(resolvedOut), { recursive: true });
    await writeFile(resolvedOut, generated.bytes);

    process.stdout.write(
      `${JSON.stringify(
        {
          savedTo: resolvedOut,
          engine: generated.engine,
          species: generated.species,
          seed: generated.seed,
          lods: generated.lods,
          trianglesLod0: generated.trianglesLod0,
          colliderCount: generated.colliderCount,
          entryCount: generated.entryNames.length,
          byteLength: generated.byteLength,
          generationTimeMs: generated.generationTimeMs,
        },
        null,
        2,
      )}\n`,
    );
    return;
  }

  throw new Error(`Comando desconhecido: "${command}". Use "help" para ver os comandos.`);
}

void main().catch(err => {
  process.stderr.write(`Erro: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
