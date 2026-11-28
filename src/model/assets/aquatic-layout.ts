import { parseAquaticRecipe } from './aquatic';
import type { AquaticRecipe } from './aquatic';
import { isBoundedNumber,isRecord } from './contract';
import { parsePondAppearance } from './pond-settings';
import type { PondAppearance } from './pond-settings';

export const maximumPondPlants=8;
export const maximumPondTriangles=600000;
export interface PondPlacement {
  id:number;
  recipe:AquaticRecipe;
  x:number;
  z:number;
  rotation:number;
  scale:number;
}
export interface AquaticLayout {
  schema:'flora-gen-aquatic-layout';
  version:1|2;
  appearance?:PondAppearance;
  selectedId:number;
  plants:PondPlacement[];
}
export function parseAquaticLayout(raw:unknown):AquaticLayout{
  if(!isRecord(raw)||raw.schema!=='flora-gen-aquatic-layout'||(raw.version!==1&&raw.version!==2)||
    !Array.isArray(raw.plants)||raw.plants.length<1||raw.plants.length>maximumPondPlants||
    !isBoundedNumber(raw.selectedId,1,1000000)||!Number.isInteger(raw.selectedId))throw new Error('Composição aquática inválida.');
  const identifiers=new Set<number>();
  const plants=raw.plants.map((plant:unknown):PondPlacement=>{
    if(!isRecord(plant)||!isBoundedNumber(plant.id,1,1000000)||!Number.isInteger(plant.id)||identifiers.has(plant.id)||
      !isBoundedNumber(plant.x,-12,12)||!isBoundedNumber(plant.z,-12,12)||!isBoundedNumber(plant.rotation,0,360)||!isBoundedNumber(plant.scale,.25,3))throw new Error('Posição ou identificador inválido.');
    identifiers.add(plant.id);
    return {id:plant.id,recipe:parseAquaticRecipe(plant.recipe),x:plant.x,z:plant.z,rotation:plant.rotation,scale:plant.scale};
  });
  if(!identifiers.has(raw.selectedId))throw new Error('Exemplar selecionado não encontrado.');
  const base={schema:'flora-gen-aquatic-layout' as const,selectedId:raw.selectedId,plants};
  return raw.version===2?{...base,version:2,appearance:parsePondAppearance(raw.appearance)}:{...base,version:1};
}
