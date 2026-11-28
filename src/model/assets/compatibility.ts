import { supportsShrubSprays } from './shrub';
import type { ShrubStage, ShrubStyle, ShrubType } from './shrub';
import type { TreeGeneratorVersion, TreeParameters } from './tree';
import type { TreeStyle } from './vegetation-style';

export function supportsTreeStyle(
  generatorVersion: TreeGeneratorVersion,
  style: TreeStyle,
  form: TreeParameters['form'] = 'tree',
): boolean {
  return style === 'faceted' || (generatorVersion === 10 && form !== 'shrub');
}

export function supportsShrubStyle(
  generatorVersion: 1 | 2 | 3,
  style: ShrubStyle,
  type: ShrubType,
  stage: ShrubStage,
): boolean {
  if (generatorVersion !== 2) return true;
  return style === 'stylized' && type === 'round' && stage !== 'bloom';
}

export function supportsShrubFoliageMode(
  generatorVersion: 1 | 2 | 3,
  style: ShrubStyle,
  mode: 'individual' | 'hybrid',
): boolean {
  return mode === 'individual' || (generatorVersion === 3 && supportsShrubSprays(style));
}
