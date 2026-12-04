import type { ShaderMode } from '../settings';
import { isBoundedNumber,isHexColor,isOption,isRecord } from './contract';

export interface PondSettings {
  agitation:number; speed:number; direction:number; size:number; opacity:number; tint:string;
}
export const pondDefaults:Readonly<PondSettings>={agitation:.28,speed:.7,direction:35,size:1.25,opacity:.68,tint:'#4e9c9c'};
export const pondModes=['standard','toon','comic','clay','blueprint','holo'] as const;
export const pondQualityLevels=['off','low','balanced','high'] as const;
export type PondQuality=typeof pondQualityLevels[number];
export interface PondEffects {quality:PondQuality;reflection:number;caustics:number;motion:number;current:number;currentDirection:number;}
export const pondEffectsDefaults:Readonly<PondEffects>={quality:'balanced',reflection:.65,caustics:.55,motion:.6,current:.25,currentDirection:35};
export function parsePondEffects(raw:unknown):PondEffects{
  if(!isRecord(raw)||!isOption(raw.quality,pondQualityLevels)||!isBoundedNumber(raw.reflection,0,1)||!isBoundedNumber(raw.caustics,0,1)||!isBoundedNumber(raw.motion,0,1)||!isBoundedNumber(raw.current,0,1)||!isBoundedNumber(raw.currentDirection,0,360))throw new Error('Efeitos da lagoa inválidos.');
  return {quality:raw.quality,reflection:raw.reflection,caustics:raw.caustics,motion:raw.motion,current:raw.current,currentDirection:raw.currentDirection};
}
export interface PondAppearance {water:PondSettings;shader:ShaderMode;visible:boolean;night:boolean;effects?:PondEffects;}
export function createPondAppearance():PondAppearance{return {water:{...pondDefaults},shader:'standard',visible:true,night:false};}
export function parsePondAppearance(raw:unknown):PondAppearance{
  if(!isRecord(raw)||!isRecord(raw.water)||!isOption(raw.shader,pondModes)||typeof raw.visible!=='boolean'||typeof raw.night!=='boolean')throw new Error('Aparência da lagoa inválida.');
  const {agitation,speed,direction,size,opacity,tint}=raw.water;
  if(!isBoundedNumber(agitation,0,1)||!isBoundedNumber(speed,0,2)||!isBoundedNumber(direction,0,360)||!isBoundedNumber(size,1,3)||!isBoundedNumber(opacity,.15,.9)||!isHexColor(tint))throw new Error('Parâmetros de água inválidos.');
  return {water:{agitation,speed,direction,size,opacity,tint},shader:raw.shader,visible:raw.visible,night:raw.night,...(raw.effects===undefined?{}:{effects:parsePondEffects(raw.effects)})};
}
