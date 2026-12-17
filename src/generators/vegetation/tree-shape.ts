import * as Three from 'three';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { TreeRecipe, TreeSpecies } from '../../model/assets/tree';

export interface TreeBranch { points: Three.Vector3[]; startRadius: number; endRadius: number; level: number; }
export interface CrownAnchor { position: Three.Vector3; scale: Three.Vector3; seed: string; tone: number; }
export interface TreeShape { branches: TreeBranch[]; crowns: CrownAnchor[]; trunk: Three.CatmullRomCurve3; }
const speciesProfiles: Record<TreeSpecies, { spread: number; rise: number; droop: number; crownY: number }> = {
  oak: { spread: 0.26, rise: 0.17, droop: 0.0, crownY: 0.82 },
  willow: { spread: 0.31, rise: 0.16, droop: 0.14, crownY: 1.38 },
  maple: { spread: 0.23, rise: 0.22, droop: 0.0, crownY: 0.92 },
  birch: { spread: 0.15, rise: 0.27, droop: 0.015, crownY: 1.28 },
  ginkgo: { spread: 0.22, rise: 0.24, droop: 0.0, crownY: 1.08 },
  aspen: { spread: 0.14, rise: 0.28, droop: 0.01, crownY: 1.34 },
  pine: { spread: 0.24, rise: 0.12, droop: 0.02, crownY: 0.72 },
  spruce: { spread: 0.21, rise: 0.08, droop: 0.08, crownY: 0.88 },
  cypress: { spread: 0.10, rise: 0.28, droop: 0.0, crownY: 1.55 },
  araucaria: { spread: 0.30, rise: 0.14, droop: 0.0, crownY: 0.56 },
  palm: { spread: 0.26, rise: 0.12, droop: 0.16, crownY: 0.64 },
  coconut: { spread: 0.28, rise: 0.10, droop: 0.20, crownY: 0.62 },
  sequoia: { spread: 0.20, rise: 0.10, droop: 0.06, crownY: 1.05 },
  cedar: { spread: 0.36, rise: 0.08, droop: 0.01, crownY: 0.52 },
  baobab: { spread: 0.30, rise: 0.16, droop: 0.0, crownY: 0.62 },
  banyan: { spread: 0.38, rise: 0.12, droop: 0.04, crownY: 0.68 },
  eucalyptus: { spread: 0.22, rise: 0.24, droop: 0.10, crownY: 1.24 },
  jatoba: { spread: 0.32, rise: 0.18, droop: 0.01, crownY: 0.78 },
  bonsai: { spread: 0.36, rise: 0.10, droop: 0.02, crownY: 0.56 },
  olive: { spread: 0.32, rise: 0.14, droop: 0.02, crownY: 0.72 },
  mangrove: { spread: 0.34, rise: 0.14, droop: 0.03, crownY: 0.74 },
  'dragon-tree': { spread: 0.32, rise: 0.18, droop: 0.0, crownY: 0.54 },
  apple: { spread: 0.28, rise: 0.18, droop: 0.02, crownY: 0.84 },
  orange: { spread: 0.24, rise: 0.18, droop: 0.01, crownY: 0.92 },
  lemon: { spread: 0.25, rise: 0.17, droop: 0.03, crownY: 0.88 },
  mango: { spread: 0.31, rise: 0.16, droop: 0.04, crownY: 0.80 },
  jabuticaba: { spread: 0.26, rise: 0.19, droop: 0.02, crownY: 0.88 },
  peach: { spread: 0.29, rise: 0.19, droop: 0.04, crownY: 0.82 },
  'japanese-maple': { spread: 0.33, rise: 0.16, droop: 0.06, crownY: 0.68 },
  teak: { spread: 0.27, rise: 0.20, droop: 0.01, crownY: 0.90 },
  'tea-tree': { spread: 0.28, rise: 0.17, droop: 0.03, crownY: 0.84 },
  beech: { spread: 0.30, rise: 0.18, droop: 0.01, crownY: 0.86 },
  poplar: { spread: 0.13, rise: 0.27, droop: 0.0, crownY: 1.50 },
  larch: { spread: 0.22, rise: 0.10, droop: 0.07, crownY: 0.90 },
  'scots-pine': { spread: 0.27, rise: 0.14, droop: 0.02, crownY: 0.68 },
  'date-palm': { spread: 0.27, rise: 0.11, droop: 0.18, crownY: 0.62 },
  buriti: { spread: 0.27, rise: 0.12, droop: 0.14, crownY: 0.64 },
  carnauba: { spread: 0.24, rise: 0.12, droop: 0.12, crownY: 0.66 },
  'giant-bamboo': { spread: 0.20, rise: 0.22, droop: 0.05, crownY: 0.96 },
  'umbrella-acacia': { spread: 0.40, rise: 0.11, droop: 0.0, crownY: 0.44 },
  'joshua-tree': { spread: 0.28, rise: 0.18, droop: 0.0, crownY: 0.58 },
  banksia: { spread: 0.29, rise: 0.16, droop: 0.01, crownY: 0.78 },
  marula: { spread: 0.32, rise: 0.17, droop: 0.02, crownY: 0.76 },
  kapok: { spread: 0.37, rise: 0.15, droop: 0.01, crownY: 0.66 },
  'brazil-nut-tree': { spread: 0.30, rise: 0.17, droop: 0.01, crownY: 0.74 },
  'rubber-tree': { spread: 0.28, rise: 0.18, droop: 0.02, crownY: 0.84 },
  brazilwood: { spread: 0.30, rise: 0.17, droop: 0.02, crownY: 0.78 },
  'pau-ferro': { spread: 0.30, rise: 0.17, droop: 0.02, crownY: 0.78 },
  cecropia: { spread: 0.28, rise: 0.16, droop: 0.02, crownY: 0.70 },
  'dead-snag': { spread: 0.22, rise: 0.18, droop: 0.01, crownY: 0.70 },
  'charred-ashwood': { spread: 0.20, rise: 0.19, droop: 0.01, crownY: 0.70 },
  'swamp-hollow': { spread: 0.34, rise: 0.15, droop: 0.03, crownY: 0.72 },
  'durian-tree': { spread: 0.27, rise: 0.17, droop: 0.02, crownY: 0.82 },
  'lychee-tree': { spread: 0.30, rise: 0.17, droop: 0.03, crownY: 0.78 },
  'breadfruit-tree': { spread: 0.29, rise: 0.17, droop: 0.02, crownY: 0.80 },
  'fig-tree': { spread: 0.32, rise: 0.15, droop: 0.03, crownY: 0.74 },
  'pear-tree': { spread: 0.22, rise: 0.21, droop: 0.01, crownY: 0.96 },
  'plum-tree': { spread: 0.26, rise: 0.18, droop: 0.02, crownY: 0.84 },
  'walnut-tree': { spread: 0.32, rise: 0.17, droop: 0.02, crownY: 0.78 },
  'cocoa-tree': { spread: 0.28, rise: 0.17, droop: 0.03, crownY: 0.82 },
  'cupuacu-tree': { spread: 0.29, rise: 0.16, droop: 0.03, crownY: 0.80 },
  'acai-tree': { spread: 0.24, rise: 0.12, droop: 0.16, crownY: 0.64 },
  'pequi-tree': { spread: 0.32, rise: 0.15, droop: 0.02, crownY: 0.72 },
  'jackfruit-tree': { spread: 0.29, rise: 0.17, droop: 0.02, crownY: 0.80 },
  'soursop-tree': { spread: 0.25, rise: 0.18, droop: 0.02, crownY: 0.86 },
  'starfruit-tree': { spread: 0.27, rise: 0.18, droop: 0.03, crownY: 0.84 },
  'coffee-tree': { spread: 0.22, rise: 0.16, droop: 0.04, crownY: 0.88 },
};
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function branchPoints(start: Three.Vector3, angle: number, length: number, rise: number, droop: number) {
  const horizontal = new Three.Vector3(Math.cos(angle)*length, 0, Math.sin(angle)*length);
  return [start.clone(), start.clone().addScaledVector(horizontal,0.42).add(new Three.Vector3(0,rise*0.65,0)),
    start.clone().add(horizontal).add(new Three.Vector3(0,rise-droop,0))];
}
function addCrown(crowns: CrownAnchor[], position: Three.Vector3, radius: number, crownY: number, seed: string, tone: number) {
  crowns.push({position:position.clone(),scale:new Three.Vector3(radius,radius*crownY,radius*0.88),seed,tone});
}

export function buildTreeShape(recipe: TreeRecipe): TreeShape {
  const p = recipe.parameters, profile = speciesProfiles[p.species];
  const random = createAssetRandom(deriveAssetSeed(recipe.seed,'trunk'));
  const ageScale = p.age === 'young' ? 0.64 : p.age === 'old' ? 1.13 : 1;
  const height = p.height * ageScale, radius = p.trunkRadius * (p.age === 'young' ? 0.55 : p.age === 'old' ? 1.28 : 1);
  const direction = random()*Math.PI*2;
  const lean = p.curvature*height*0.14;
  const points = [0,0.22,0.48,0.72,1].map((fraction,index) =>
    new Three.Vector3(Math.cos(direction)*lean*fraction*fraction + Math.sin(index*1.7)*lean*0.16*fraction,
      height*fraction, Math.sin(direction)*lean*fraction*fraction));
  const trunk = new Three.CatmullRomCurve3(points);
  const branches: TreeBranch[] = [{points,startRadius:radius,endRadius:radius*0.07,level:0}];
  const crowns: CrownAnchor[] = [];
  const count = 5 + Math.round(p.density*3);
  for (let index=0; index<count; index++) {
    const seed = deriveAssetSeed(recipe.seed,'branch-'+index), branchRandom = createAssetRandom(seed);
    const fraction = 0.42 + index/(count-1)*0.42;
    const start = trunk.getPointAt(fraction);
    const angle = direction + index*goldenAngle + (branchRandom()-0.5)*0.58;
    const length = height*profile.spread*p.crownWidth*(1.2-fraction*0.55)*(0.8+branchRandom()*0.42);
    const rise = height*profile.rise*(0.78+branchRandom()*0.38);
    const primary = branchPoints(start,angle,length,rise,profile.droop*height*0.35);
    const branchRadius = radius*(0.29-fraction*0.12);
    branches.push({points:primary,startRadius:branchRadius,endRadius:branchRadius*0.28,level:1});
    const end = primary[2]!;
    const crownRadius = height*(p.species==='birch'?0.11:0.135)*p.crownWidth*(0.78+branchRandom()*0.32);
    addCrown(crowns,end,crownRadius,profile.crownY,seed, index%3);
    for(let child=0;child<2;child++){
      const childSeed = deriveAssetSeed(seed,'twig-'+child), childRandom=createAssetRandom(childSeed);
      const parentCurve = new Three.CatmullRomCurve3(primary);
      const childStart=parentCurve.getPointAt(0.62+child*0.24);
      const childPoints=branchPoints(childStart,angle+(child===0?-1:1)*(0.55+childRandom()*0.55),
        length*(0.38+childRandom()*0.22),rise*0.5,profile.droop*height*0.65);
      branches.push({points:childPoints,startRadius:branchRadius*0.46,endRadius:branchRadius*0.06,level:2});
      addCrown(crowns,childPoints[2]!,crownRadius*(0.75+childRandom()*0.2),profile.crownY,childSeed,(index+child+1)%3);
    }
  }
  addCrown(crowns,trunk.getPointAt(0.96),height*0.15*p.crownWidth,profile.crownY,deriveAssetSeed(recipe.seed,'apex'),1);
  if(p.rootExposure>0){
    for(let index=0;index<5;index++){
      const rootRandom=createAssetRandom(deriveAssetSeed(recipe.seed,'root-'+index));
      const angle=direction+index*Math.PI*2/5+(rootRandom()-0.5)*0.3;
      const length=radius*(1.6+p.rootExposure*2.6)*(0.8+rootRandom()*0.35);
      const endpoint=new Three.Vector3(Math.cos(angle)*length,radius*0.055,Math.sin(angle)*length);
      const start=new Three.Vector3(0,radius*0.7*p.rootExposure,0);
      const middle=start.clone().lerp(endpoint,0.48); middle.y=Math.max(radius*0.1,middle.y);
      branches.push({points:[start,middle,endpoint],startRadius:radius*0.24,endRadius:radius*0.035,level:3});
    }
  }
  return {branches,crowns,trunk};
}
