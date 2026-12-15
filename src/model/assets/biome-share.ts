/**
 * Pure compact URL-safe encoder/decoder for shareable Flora Gen Biome ("Montar Mapa") recipes.
 * Zero DOM, Three.js, or Node.js dependencies so it runs identically in browsers and Node.js.
 */

import {
  MAP_PALETTE_ITEMS,
  MAX_MAP_PLACEMENTS,
  biomePresets,
  generateBiomePlacements,
  groundThemes,
  mapStyles,
  parseMapCompositionRecipe,
  type BiomePresetId,
  type GroundTheme,
  type MapAssetRef,
  type MapCompositionRecipe,
  type MapPlacement,
  type MapStyle,
} from './biome-composer';
import { isAssetLod, isOption, isRecord, isValidSeed, type AssetLod } from './contract';
import { environmentalConditions, type EnvironmentalCondition } from './tree';

export const BIOME_SHARE_PREFIX = 'fgb1_';
export const MAX_BIOME_SHARE_TOKEN_LENGTH = 8192;
const MAX_BIOME_SHARE_JSON_BYTES = 24_576;
const SAFE_BASE64URL_RE = /^[A-Za-z0-9_-]+$/;
const UNSAFE_SEED_CHARS_RE = /[<>"'&\\]/;

type CompactPlacementTuple =
  | readonly [number | string, number, number, number, number]
  | readonly [number | string, number, number, number, number, string];

interface CompactBiomeSharePayload {
  readonly v: 1;
  readonly p: number; // biomePresets index
  readonly s: string; // seed
  readonly st: number; // mapStyles index
  readonly l: AssetLod;
  readonly r: number; // plotRadius * 10
  readonly d: number; // density * 100
  readonly g: 0 | 1; // showGround
  readonly gt: number; // groundThemes index
  readonly ec?: number; // environmentalConditions index (omitted when 0 / 'none')
  readonly age?: number; // forestAgeYears (omitted when 0)
  readonly pl?: readonly CompactPlacementTuple[]; // omitted when matching default preset layout
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const B64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i += 1) {
  B64_LOOKUP[B64_ALPHABET.charCodeAt(i)] = i;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i]!;
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? bytes[i + 1]! : 0;
    const b2 = has2 ? bytes[i + 2]! : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += B64_ALPHABET[(triplet >>> 18) & 63];
    out += B64_ALPHABET[(triplet >>> 12) & 63];
    if (has1) out += B64_ALPHABET[(triplet >>> 6) & 63];
    if (has2) out += B64_ALPHABET[triplet & 63];
  }
  return out;
}

function base64UrlToBytes(input: string): Uint8Array {
  if (input.length === 0 || !SAFE_BASE64URL_RE.test(input)) {
    throw new Error('Token de bioma inválido ou corrompido.');
  }
  const rem = input.length % 4;
  if (rem === 1) {
    throw new Error('Comprimento do token de bioma inválido.');
  }
  const outLen = Math.floor((input.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let outIdx = 0;

  for (let i = 0; i < input.length; i += 4) {
    const c0 = input.charCodeAt(i);
    const c1 = input.charCodeAt(i + 1);
    const c2 = i + 2 < input.length ? input.charCodeAt(i + 2) : -1;
    const c3 = i + 3 < input.length ? input.charCodeAt(i + 3) : -1;

    const v0 = c0 < 128 ? B64_LOOKUP[c0]! : -1;
    const v1 = c1 < 128 ? B64_LOOKUP[c1]! : -1;
    const v2 = c2 === -1 ? 0 : c2 < 128 ? B64_LOOKUP[c2]! : -1;
    const v3 = c3 === -1 ? 0 : c3 < 128 ? B64_LOOKUP[c3]! : -1;
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) {
      throw new Error('Caractere inválido no token de bioma.');
    }

    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (outIdx < outLen) out[outIdx++] = (triplet >>> 16) & 0xff;
    if (c2 !== -1 && outIdx < outLen) out[outIdx++] = (triplet >>> 8) & 0xff;
    if (c3 !== -1 && outIdx < outLen) out[outIdx++] = triplet & 0xff;
  }

  return out;
}

function assetRefKey(asset: MapAssetRef): string {
  if (asset.kind === 'tree') {
    return asset.ornamental ? `t:${asset.species}:${asset.ornamental}` : `t:${asset.species}`;
  }
  if (asset.kind === 'shrub') {
    return `s:${asset.shrubType}`;
  }
  return `p:${asset.variant}`;
}

const PALETTE_INDEX_BY_ASSET_KEY = new Map<string, number>();
for (let i = 0; i < MAP_PALETTE_ITEMS.length; i += 1) {
  const item = MAP_PALETTE_ITEMS[i]!;
  const key = assetRefKey(item.asset);
  if (!PALETTE_INDEX_BY_ASSET_KEY.has(key)) {
    PALETTE_INDEX_BY_ASSET_KEY.set(key, i);
  }
}

function encodeAssetRef(asset: MapAssetRef): number | string {
  const key = assetRefKey(asset);
  const idx = PALETTE_INDEX_BY_ASSET_KEY.get(key);
  return idx !== undefined ? idx : key;
}

function decodeAssetRef(code: unknown): { readonly asset: MapAssetRef; readonly label: string } {
  if (typeof code === 'number' && Number.isInteger(code) && code >= 0 && code < MAP_PALETTE_ITEMS.length) {
    const item = MAP_PALETTE_ITEMS[code]!;
    return { asset: item.asset, label: item.label };
  }
  if (typeof code === 'string' && code.length >= 3 && code.length <= 64) {
    const parts = code.split(':');
    const kindCode = parts[0];
    if (kindCode === 't' && parts[1]) {
      const asset: MapAssetRef = parts[2]
        ? ({ kind: 'tree', species: parts[1], ornamental: parts[2] } as MapAssetRef)
        : ({ kind: 'tree', species: parts[1] } as MapAssetRef);
      const matched = MAP_PALETTE_ITEMS.find(item => assetRefKey(item.asset) === code);
      return { asset, label: matched?.label ?? parts[1] };
    }
    if (kindCode === 's' && parts[1]) {
      const asset = { kind: 'shrub', shrubType: parts[1] } as MapAssetRef;
      const matched = MAP_PALETTE_ITEMS.find(item => assetRefKey(item.asset) === code);
      return { asset, label: matched?.label ?? parts[1] };
    }
    if (kindCode === 'p' && parts[1]) {
      const asset = { kind: 'prop', variant: parts[1] } as MapAssetRef;
      const matched = MAP_PALETTE_ITEMS.find(item => assetRefKey(item.asset) === code);
      return { asset, label: matched?.label ?? parts[1] };
    }
  }
  throw new Error('Referência de planta inválida no link compartilhado.');
}

function sanitizeShareSeed(seed: string): string {
  const trimmed = seed.trim();
  if (!isValidSeed(trimmed) || UNSAFE_SEED_CHARS_RE.test(trimmed)) {
    throw new Error('Seed inválida no link de bioma compartilhado.');
  }
  return trimmed;
}

function placementsMatchDefault(
  recipe: MapCompositionRecipe,
  defaultPlacements: readonly MapPlacement[],
): boolean {
  if (recipe.placements.length !== defaultPlacements.length) return false;
  for (let i = 0; i < recipe.placements.length; i += 1) {
    const a = recipe.placements[i]!;
    const b = defaultPlacements[i]!;
    if (assetRefKey(a.asset) !== assetRefKey(b.asset)) return false;
    if (Math.round(a.x * 100) !== Math.round(b.x * 100)) return false;
    if (Math.round(a.z * 100) !== Math.round(b.z * 100)) return false;
    if (Math.round(a.rotation) !== Math.round(b.rotation)) return false;
    if (Math.round(a.scale * 100) !== Math.round(b.scale * 100)) return false;
    if (a.seed !== b.seed) return false;
  }
  return true;
}

/**
 * Encodes a validated MapCompositionRecipe into a compact URL-safe token (`fgb1_...`).
 * Pure preset scenes omit redundant placements for ultra-short URLs (~60-90 chars).
 */
export function encodeBiomeShareToken(recipe: MapCompositionRecipe): string {
  const validated = parseMapCompositionRecipe(recipe);
  const safeSeed = sanitizeShareSeed(validated.seed);
  const presetIdx = biomePresets.indexOf(validated.preset);
  const styleIdx = mapStyles.indexOf(validated.style);
  const groundIdx = groundThemes.indexOf(validated.groundTheme);
  const conditionIdx = validated.environmentCondition
    ? environmentalConditions.indexOf(validated.environmentCondition)
    : 0;
  const ageYears = validated.forestAgeYears ?? 0;

  const defaultPlacements = generateBiomePlacements(
    validated.preset,
    safeSeed,
    validated.plotRadius,
    validated.density,
  );
  const isDefaultLayout = placementsMatchDefault(validated, defaultPlacements);

  const payload: CompactBiomeSharePayload = {
    v: 1,
    p: presetIdx >= 0 ? presetIdx : 0,
    s: safeSeed,
    st: styleIdx >= 0 ? styleIdx : 0,
    l: validated.lod,
    r: Math.round(validated.plotRadius * 10),
    d: Math.round(validated.density * 100),
    g: validated.showGround ? 1 : 0,
    gt: groundIdx >= 0 ? groundIdx : 0,
    ...(conditionIdx > 0 ? { ec: conditionIdx } : {}),
    ...(ageYears > 0 ? { age: ageYears } : {}),
    ...(!isDefaultLayout
      ? {
          pl: validated.placements.map((item, idx): CompactPlacementTuple => {
            const expectedSeed = `${safeSeed}-${idx + 1}`;
            const code = encodeAssetRef(item.asset);
            const x = Math.round(item.x * 100);
            const z = Math.round(item.z * 100);
            const rot = ((Math.round(item.rotation) % 360) + 360) % 360;
            const sc = Math.round(item.scale * 100);
            if (item.seed !== expectedSeed && !UNSAFE_SEED_CHARS_RE.test(item.seed)) {
              return [code, x, z, rot, sc, item.seed];
            }
            return [code, x, z, rot, sc];
          }),
        }
      : {}),
  };

  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  if (jsonBytes.byteLength > MAX_BIOME_SHARE_JSON_BYTES) {
    throw new Error('Cena grande demais para link compartilhável. Exporte como arquivo JSON.');
  }

  const token = `${BIOME_SHARE_PREFIX}${bytesToBase64Url(jsonBytes)}`;
  if (token.length > MAX_BIOME_SHARE_TOKEN_LENGTH) {
    throw new Error('Link de bioma excede o limite máximo seguro de caracteres.');
  }
  return token;
}

/**
 * Decodes and strictly validates a shareable biome token (`fgb1_...`) into a MapCompositionRecipe.
 * Rejects malformed tokens, oversized inputs, prototype-pollution keys, and unknown species.
 */
export function decodeBiomeShareToken(rawToken: unknown): MapCompositionRecipe {
  if (typeof rawToken !== 'string') {
    throw new Error('Token de bioma deve ser uma string.');
  }
  const trimmed = rawToken.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_BIOME_SHARE_TOKEN_LENGTH) {
    throw new Error('Token de bioma ausente ou acima do limite permitido.');
  }
  if (!trimmed.startsWith(BIOME_SHARE_PREFIX)) {
    throw new Error('Prefixo do token de bioma inválido (esperado fgb1_).');
  }

  const encodedBody = trimmed.slice(BIOME_SHARE_PREFIX.length);
  const bytes = base64UrlToBytes(encodedBody);
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BIOME_SHARE_JSON_BYTES) {
    throw new Error('Conteúdo decodificado do link de bioma excede o limite permitido.');
  }

  let parsed: unknown;
  try {
    const jsonText = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    if (
      jsonText.includes('"__proto__"') ||
      jsonText.includes('"constructor"') ||
      jsonText.includes('"prototype"')
    ) {
      throw new Error('Chaves proibidas detectadas no token de bioma.');
    }
    parsed = JSON.parse(jsonText);
  } catch (err) {
    throw new Error(
      err instanceof Error && err.message.includes('Chaves proibidas')
        ? err.message
        : 'Token de bioma inválido ou corrompido.',
    );
  }

  if (!isRecord(parsed) || parsed.v !== 1) {
    throw new Error('Versão do link de bioma não suportada.');
  }

  const preset: BiomePresetId | undefined =
    typeof parsed.p === 'number' && Number.isInteger(parsed.p) ? biomePresets[parsed.p] : undefined;
  const style: MapStyle | undefined =
    typeof parsed.st === 'number' && Number.isInteger(parsed.st) ? mapStyles[parsed.st] : undefined;
  const groundTheme: GroundTheme | undefined =
    typeof parsed.gt === 'number' && Number.isInteger(parsed.gt)
      ? groundThemes[parsed.gt]
      : undefined;
  if (!preset || !style || !groundTheme || !isAssetLod(parsed.l)) {
    throw new Error('Parâmetros básicos do link de bioma inválidos.');
  }

  const seed = sanitizeShareSeed(typeof parsed.s === 'string' ? parsed.s : '');
  const plotRadius =
    typeof parsed.r === 'number' && Number.isFinite(parsed.r) ? parsed.r / 10 : 7.5;
  const density =
    typeof parsed.d === 'number' && Number.isFinite(parsed.d) ? parsed.d / 100 : 1;
  const showGround = parsed.g === 1;

  const conditionRaw =
    typeof parsed.ec === 'number' && Number.isInteger(parsed.ec)
      ? environmentalConditions[parsed.ec]
      : 'none';
  const environmentCondition: EnvironmentalCondition = isOption(
    conditionRaw,
    environmentalConditions,
  )
    ? conditionRaw
    : 'none';

  const forestAgeYears =
    typeof parsed.age === 'number' && Number.isFinite(parsed.age)
      ? Math.max(0, Math.min(120, Math.round(parsed.age)))
      : 0;

  let placements: MapPlacement[];
  if (parsed.pl === undefined) {
    placements = generateBiomePlacements(preset, seed, plotRadius, density);
  } else {
    if (!Array.isArray(parsed.pl) || parsed.pl.length > MAX_MAP_PLACEMENTS) {
      throw new Error('Lista de plantas no link de bioma inválida ou acima do limite.');
    }
    placements = parsed.pl.map((entry, idx) => {
      if (!Array.isArray(entry) || entry.length < 5 || entry.length > 6) {
        throw new Error(`Planta #${idx + 1} corrompida no link de bioma.`);
      }
      const [code, x100, z100, rotDeg, scale100, customSeed] = entry;
      if (
        typeof x100 !== 'number' ||
        typeof z100 !== 'number' ||
        typeof rotDeg !== 'number' ||
        typeof scale100 !== 'number'
      ) {
        throw new Error(`Coordenadas inválidas na planta #${idx + 1} do link de bioma.`);
      }
      const { asset, label } = decodeAssetRef(code);
      const itemSeed =
        typeof customSeed === 'string' && customSeed.trim().length > 0
          ? sanitizeShareSeed(customSeed)
          : `${seed}-${idx + 1}`;
      return {
        id: idx + 1,
        asset,
        label,
        x: x100 / 100,
        z: z100 / 100,
        rotation: rotDeg,
        scale: scale100 / 100,
        seed: itemSeed,
      };
    });
  }

  return parseMapCompositionRecipe({
    schema: 'flora-gen-map',
    version: 1,
    preset,
    style,
    lod: parsed.l,
    seed,
    plotRadius,
    density,
    showGround,
    groundTheme,
    environmentCondition,
    forestAgeYears,
    selectedId: placements[0]?.id ?? 0,
    placements,
  });
}

/**
 * Builds a shareable composer URL (`?props=composer&biome=fgb1_...`).
 */
export function buildBiomeShareUrl(recipe: MapCompositionRecipe, baseOrigin = ''): {
  readonly token: string;
  readonly relativeUrl: string;
  readonly url: string;
  readonly compactPresetMode: boolean;
} {
  const token = encodeBiomeShareToken(recipe);
  const relativeUrl = `/?props=composer&biome=${encodeURIComponent(token)}`;
  const normalizedOrigin = baseOrigin.replace(/\/+$/, '');
  const url = normalizedOrigin ? `${normalizedOrigin}${relativeUrl}` : relativeUrl;
  const defaultPlacements = generateBiomePlacements(
    recipe.preset,
    recipe.seed,
    recipe.plotRadius,
    recipe.density,
  );
  return {
    token,
    relativeUrl,
    url,
    compactPresetMode: placementsMatchDefault(recipe, defaultPlacements),
  };
}

/**
 * Extracts the `biome` token from a query string, hash string, or full URL.
 */
export function extractBiomeShareTokenFromUrl(searchOrUrl: string): string | null {
  const trimmed = searchOrUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(BIOME_SHARE_PREFIX)) {
    return trimmed;
  }
  const queryStart = trimmed.indexOf('?');
  const hashStart = trimmed.indexOf('#');
  const candidates: string[] = [];
  if (queryStart >= 0) {
    candidates.push(trimmed.slice(queryStart + 1, hashStart >= 0 ? hashStart : undefined));
  } else if (!trimmed.includes('://') && trimmed.includes('biome=')) {
    candidates.push(trimmed);
  }
  if (hashStart >= 0) {
    candidates.push(trimmed.slice(hashStart + 1));
  }
  for (const part of candidates) {
    const params = new URLSearchParams(part);
    const value = params.get('biome');
    if (value && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}
