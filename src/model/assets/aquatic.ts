import { isAssetLod, isBoundedNumber, isHexColor, isOption, isRecord, isValidSeed } from './contract';
import type { AssetLod } from './contract';

export const aquaticSpecies = ['nymphaea', 'victoria', 'lotus', 'hyacinth', 'duckweed', 'cattail', 'milfoil'] as const;
export type AquaticSpecies = typeof aquaticSpecies[number];
export type AquaticHabit = 'floating-leaved' | 'emergent' | 'free-floating' | 'submerged';
export interface AquaticParameters {
  spread: number; height: number; depth: number; count: number; leafSize: number;
  curl: number; bloom: number; flowerSize: number; leafColor: string; flowerColor: string;
}
export interface AquaticBotany {
  rimHeight:number; veinStrength:number; petalLayers:number; opening:number;
  leafRoughness:number; surfaceRelief:number; variation:number; rootDensity:number;
}
export const aquaticBotanyFields = [
  ['rimHeight','Altura da borda / raio',.025,.22,.005],
  ['veinStrength','Espessura das nervuras',.15,1.5,.05],
  ['petalLayers','Camadas de pétalas',1,5,1],
  ['opening','Abertura floral',.15,1,.05],
  ['leafRoughness','Rugosidade foliar',.15,1,.05],
  ['surfaceRelief','Relevo de superfície',0,1,.05],
  ['variation','Variação orgânica',0,1,.05],
  ['rootDensity','Densidade de raízes',0,1,.05],
] as const;
export const aquaticBotanyDefaults: Readonly<AquaticBotany>={rimHeight:.10,veinStrength:.85,petalLayers:4,opening:.85,leafRoughness:.48,surfaceRelief:.55,variation:.4,rootDensity:.55};
export interface AquaticRecipe {
  generatorId: 'aquatic'; generatorVersion: 1 | 2; category: 'vegetation';
  botany?: AquaticBotany;
  species: AquaticSpecies; seed: string; lod: AssetLod; parameters: AquaticParameters;
}
export const aquaticCatalog: Record<AquaticSpecies, { name: string; scientific: string; habit: AquaticHabit; description: string; parameters: AquaticParameters }> = {
  nymphaea: {name:'Ninfeia',scientific:'Nymphaea lotus',habit:'floating-leaved',description:'Folha recortada e flor radial',parameters:{spread:.9,height:.12,depth:.55,count:5,leafSize:.26,curl:.15,bloom:1,flowerSize:.16,leafColor:'#6f9e48',flowerColor:'#fff2ed'}},
  victoria: {name:'Vitória-régia',scientific:'Victoria amazonica',habit:'floating-leaved',description:'Disco gigante com borda elevada',parameters:{spread:3.2,height:.18,depth:.8,count:3,leafSize:1.6,curl:.35,bloom:1,flowerSize:.28,leafColor:'#739943',flowerColor:'#f9e4dc'}},
  lotus: {name:'Lótus',scientific:'Nelumbo nucifera',habit:'emergent',description:'Folhas peltadas e flor elevada',parameters:{spread:1.3,height:.95,depth:.35,count:6,leafSize:.48,curl:.45,bloom:1,flowerSize:.24,leafColor:'#719e65',flowerColor:'#efa3bd'}},
  hyacinth: {name:'Aguapé',scientific:'Pontederia crassipes',habit:'free-floating',description:'Roseta, pecíolos inflados e espiga lilás',parameters:{spread:.42,height:.3,depth:.16,count:7,leafSize:.15,curl:.4,bloom:1,flowerSize:.05,leafColor:'#5b984a',flowerColor:'#bb9ae5'}},
  duckweed: {name:'Lentilha-d’água',scientific:'Lemna minor',habit:'free-floating',description:'Colônia de pequenas frondes',parameters:{spread:.09,height:.015,depth:.035,count:38,leafSize:.006,curl:.12,bloom:0,flowerSize:.005,leafColor:'#9abf47',flowerColor:'#ffffff'}},
  cattail: {name:'Taboa',scientific:'Typha latifolia',habit:'emergent',description:'Folhas em fita e espiga marrom',parameters:{spread:.5,height:1.6,depth:.2,count:8,leafSize:.045,curl:.6,bloom:1,flowerSize:.07,leafColor:'#6f8c42',flowerColor:'#805332'}},
  milfoil: {name:'Mil-folhas aquático',scientific:'Myriophyllum spicatum',habit:'submerged',description:'Hastes submersas com folhas em verticilos',parameters:{spread:.4,height:.55,depth:.8,count:5,leafSize:.045,curl:.3,bloom:0,flowerSize:.01,leafColor:'#679b48',flowerColor:'#bf936e'}},
};
export const aquaticFields = [
  ['spread','Diâmetro do conjunto (m)',.01,8,.01],['height','Altura (m)',.005,4,.005],
  ['depth','Profundidade / raízes (m)',.005,3,.005],['count','Quantidade de folhas / hastes',1,80,1],
  ['leafSize','Tamanho foliar (m)',.003,3,.001],['curl','Curvatura / relevo',0,1,.01],
  ['bloom','Florada',0,1,.01],['flowerSize','Diâmetro floral (m)',.003,.8,.001],
] as const;

export function createAquaticRecipe(species: AquaticSpecies = 'victoria', seed = 'FL-A-001'): AquaticRecipe {
  return {generatorId:'aquatic',generatorVersion:2,category:'vegetation',species,seed,lod:0,parameters:{...aquaticCatalog[species].parameters},botany:{...aquaticBotanyDefaults,leafRoughness:species==='lotus'?.65:.45}};
}
export function parseAquaticRecipe(raw: unknown): AquaticRecipe {
  if (!isRecord(raw) || raw.generatorId !== 'aquatic' || (raw.generatorVersion !== 1 && raw.generatorVersion !== 2) || raw.category !== 'vegetation' ||
      !isOption(raw.species,aquaticSpecies) || !isValidSeed(raw.seed) || !isAssetLod(raw.lod) || !isRecord(raw.parameters)) {
    throw new Error('Receita aquática inválida.');
  }
  const values = raw.parameters;
  const parameters = {...aquaticCatalog[raw.species].parameters};
  for (const [key,,minimum,maximum] of aquaticFields) {
    const value = values[key];
    if (!isBoundedNumber(value,minimum,maximum) || (key === 'count' && !Number.isInteger(value))) throw new Error('Parâmetro inválido: '+key);
    parameters[key] = value;
  }
  if (!isHexColor(values.leafColor) || !isHexColor(values.flowerColor)) throw new Error('Cor inválida.');
  parameters.leafColor=values.leafColor; parameters.flowerColor=values.flowerColor;
  if(raw.generatorVersion===1)return {generatorId:'aquatic',generatorVersion:1,category:'vegetation',species:raw.species,seed:raw.seed,lod:raw.lod,parameters};
  if(!isRecord(raw.botany))throw new Error('Botânica aquática V2 inválida.');
  const botany={...aquaticBotanyDefaults};
  for(const [key,,minimum,maximum] of aquaticBotanyFields){
    const value=raw.botany[key];
    if(!isBoundedNumber(value,minimum,maximum)||(key==='petalLayers'&&!Number.isInteger(value)))throw new Error('Parâmetro botânico inválido: '+key);
    botany[key]=value;
  }
  return {generatorId:'aquatic',generatorVersion:2,category:'vegetation',species:raw.species,seed:raw.seed,lod:raw.lod,parameters,botany};
}
