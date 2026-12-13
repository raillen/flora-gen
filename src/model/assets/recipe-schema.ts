/**
 * Versioned recipe schema, canonical serialization, and legacy migration pipeline (FG-014).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

import { parseAquaticRecipe } from './aquatic';
import type { AquaticRecipe } from './aquatic';
import { parseMapCompositionRecipe } from './biome-composer';
import type { MapCompositionRecipe } from './biome-composer';
import { isRecord } from './contract';
import { parseNaturePropRecipe } from './nature-prop';
import type { NaturePropRecipe } from './nature-prop';
import { parseShrubRecipe } from './shrub';
import type { ShrubRecipe } from './shrub';
import { parseTreeRecipe } from './tree';
import type { TreeRecipe } from './tree';

export const CURRENT_RECIPE_SCHEMA_VERSION = 2;

export type AnyFloraRecipe =
  | TreeRecipe
  | ShrubRecipe
  | AquaticRecipe
  | NaturePropRecipe
  | MapCompositionRecipe;

export interface RecipeMigrationNote {
  readonly from: string;
  readonly to: string;
  readonly reason: string;
}

export interface MigratedRecipeResult<Recipe extends AnyFloraRecipe> {
  readonly recipe: Recipe;
  readonly schemaVersion: number;
  readonly sourceSchemaVersion: number;
  readonly migrated: boolean;
  readonly migrations: readonly RecipeMigrationNote[];
}

export interface CanonicalRecipeEnvelope<Recipe extends AnyFloraRecipe> {
  readonly schemaVersion: typeof CURRENT_RECIPE_SCHEMA_VERSION;
  readonly recipe: Recipe;
}

const REMOVED_LEGACY_STYLES = new Set([
  'low-poly',
  'hand-painted',
  'toon',
  'voxel',
  'retro-ps1',
]);

function extractSourcePayload(
  raw: unknown,
  migrations: RecipeMigrationNote[],
): { payload: Record<string, unknown>; sourceSchemaVersion: number } {
  if (!isRecord(raw)) {
    throw new Error('Receita JSON inválida: esperado um objeto.');
  }

  let sourceSchemaVersion = 1;
  let candidate: Record<string, unknown> = raw;

  if ('schemaVersion' in raw) {
    const version = raw.schemaVersion;
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
      throw new Error('schemaVersion inválido na receita JSON.');
    }
    if (version > CURRENT_RECIPE_SCHEMA_VERSION) {
      throw new Error(
        `Versão de schema não suportada (${version}). Máxima suportada: ${CURRENT_RECIPE_SCHEMA_VERSION}.`,
      );
    }
    sourceSchemaVersion = version;

    // Supports both canonical envelope { schemaVersion: 2, recipe: {...} } and flat recipes with schemaVersion.
    if (isRecord(raw.recipe)) {
      candidate = raw.recipe;
    } else {
      const rest: Record<string, unknown> = { ...raw };
      delete rest.schemaVersion;
      candidate = rest;
    }
  } else {
    migrations.push({
      from: 'schemaVersion:ausente',
      to: `schemaVersion:${CURRENT_RECIPE_SCHEMA_VERSION}`,
      reason: 'Receita legada sem schemaVersion atualizada para o contrato canônico v2.',
    });
  }

  return { payload: { ...candidate }, sourceSchemaVersion };
}

function migrateLegacyStyleForTree(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  const style = payload.style;
  if (typeof style !== 'string') return;

  if (REMOVED_LEGACY_STYLES.has(style)) {
    const targetStyle = style === 'toon' ? 'cartoon' : 'faceted';
    payload.style = targetStyle;
    delete payload.styleOptions;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" foi descontinuado e migrado para o estilo ativo equivalente.`,
    });
  }

  if (payload.style === 'cartoon' && typeof payload.generatorVersion === 'number' && payload.generatorVersion < 10) {
    const oldVersion = payload.generatorVersion;
    payload.generatorVersion = 10;
    migrations.push({
      from: `generatorVersion:${oldVersion}`,
      to: 'generatorVersion:10',
      reason: 'Estilo Cartoon Cozy exige gerador de árvore V10.',
    });
  }

  if (payload.style === 'faceted' && payload.styleOptions !== undefined) {
    delete payload.styleOptions;
    migrations.push({
      from: 'styleOptions',
      to: 'removido',
      reason: 'Opções de estilo estilizado removidas ao migrar para PBR Estúdio.',
    });
  }
}

function migrateLegacyStyleForShrub(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  const style = payload.style;
  if (typeof style !== 'string') return;

  if (REMOVED_LEGACY_STYLES.has(style)) {
    const isBoxwoodV2 = payload.generatorVersion === 2;
    const targetStyle = !isBoxwoodV2 && style === 'toon' ? 'cartoon' : 'stylized';
    payload.style = targetStyle;
    delete payload.styleOptions;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" foi migrado para "${targetStyle}" compatível com arbustos.`,
    });
  }

  if (payload.style === 'stylized' && payload.styleOptions !== undefined) {
    delete payload.styleOptions;
    migrations.push({
      from: 'styleOptions',
      to: 'removido',
      reason: 'Opções de estilo removidas ao migrar arbusto para PBR Estúdio.',
    });
  }
}

function migrateLegacyStyleForNatureProp(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  if (payload.category === 'rocks') {
    throw new Error('Categoria legada "rocks" foi removida do Flora Gen (estúdio exclusivamente botânico).');
  }

  const style = payload.style;
  if (typeof style === 'string' && REMOVED_LEGACY_STYLES.has(style)) {
    const targetStyle = style === 'toon' ? 'cartoon' : 'stylized';
    payload.style = targetStyle;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" foi migrado para "${targetStyle}".`,
    });
  }
}

function migrateLegacyStyleForBiomeMap(
  payload: Record<string, unknown>,
  migrations: RecipeMigrationNote[],
): void {
  const style = payload.style;
  if (typeof style === 'string' && REMOVED_LEGACY_STYLES.has(style)) {
    const targetStyle = style === 'toon' ? 'cartoon' : 'stylized';
    payload.style = targetStyle;
    migrations.push({
      from: `style:${style}`,
      to: `style:${targetStyle}`,
      reason: `Estilo legado "${style}" do compositor foi migrado para "${targetStyle}".`,
    });
  }
}

export function migrateAndParseTreeRecipe(raw: unknown): MigratedRecipeResult<TreeRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'deciduous-tree') {
    throw new Error('A receita importada não pertence ao gerador de árvores (deciduous-tree).');
  }
  migrateLegacyStyleForTree(payload, migrations);
  const recipe = parseTreeRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseShrubRecipe(raw: unknown): MigratedRecipeResult<ShrubRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'shrub') {
    throw new Error('A receita importada não pertence ao gerador de arbustos (shrub).');
  }
  migrateLegacyStyleForShrub(payload, migrations);
  const recipe = parseShrubRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseAquaticRecipe(raw: unknown): MigratedRecipeResult<AquaticRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'aquatic') {
    throw new Error('A receita importada não pertence ao gerador de aquáticas (aquatic).');
  }
  const recipe = parseAquaticRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseNaturePropRecipe(raw: unknown): MigratedRecipeResult<NaturePropRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.generatorId !== 'nature-prop') {
    throw new Error('A receita importada não pertence ao gerador botânico (nature-prop).');
  }
  migrateLegacyStyleForNatureProp(payload, migrations);
  const recipe = parseNaturePropRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

export function migrateAndParseMapCompositionRecipe(
  raw: unknown,
): MigratedRecipeResult<MapCompositionRecipe> {
  const migrations: RecipeMigrationNote[] = [];
  const { payload, sourceSchemaVersion } = extractSourcePayload(raw, migrations);
  if (payload.schema !== 'flora-gen-map') {
    throw new Error('A receita importada não pertence ao compositor de mapas (flora-gen-map).');
  }
  migrateLegacyStyleForBiomeMap(payload, migrations);
  const recipe = parseMapCompositionRecipe(payload);
  return {
    recipe,
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    sourceSchemaVersion,
    migrated: migrations.length > 0,
    migrations,
  };
}

/** Dispatches any Flora Gen JSON recipe (legacy flat or canonical v2 envelope) to its migrated parser. */
export function migrateAndParseAnyRecipe(raw: unknown): MigratedRecipeResult<AnyFloraRecipe> {
  const previewMigrations: RecipeMigrationNote[] = [];
  const { payload } = extractSourcePayload(raw, previewMigrations);
  if (payload.schema === 'flora-gen-map') {
    return migrateAndParseMapCompositionRecipe(raw);
  }
  switch (payload.generatorId) {
    case 'deciduous-tree':
      return migrateAndParseTreeRecipe(raw);
    case 'shrub':
      return migrateAndParseShrubRecipe(raw);
    case 'aquatic':
      return migrateAndParseAquaticRecipe(raw);
    case 'nature-prop':
      return migrateAndParseNaturePropRecipe(raw);
    default:
      throw new Error(`Gerador desconhecido ou não suportado: ${String(payload.generatorId ?? 'ausente')}.`);
  }
}

/** Serializes a recipe in canonical versioned JSON format (schemaVersion + recipe payload). */
export function serializeCanonicalRecipe<Recipe extends AnyFloraRecipe>(recipe: Recipe): string {
  const envelope: CanonicalRecipeEnvelope<Recipe> = {
    schemaVersion: CURRENT_RECIPE_SCHEMA_VERSION,
    recipe,
  };
  return `${JSON.stringify(envelope, null, 2)}\n`;
}

/** Summarizes migration notes into a short Portuguese status message for the UI toast. */
export function formatMigrationStatus(result: MigratedRecipeResult<AnyFloraRecipe>): string {
  if (!result.migrated) return 'Receita JSON importada.';
  const styleChange = result.migrations.find(note => note.from.startsWith('style:'));
  if (styleChange) {
    return `Receita legada importada e migrada (${styleChange.from.replace('style:', '')} → ${styleChange.to.replace('style:', '')}).`;
  }
  return `Receita legada v${result.sourceSchemaVersion} migrada para o formato atual.`;
}
