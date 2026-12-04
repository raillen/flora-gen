import * as Three from 'three';
import type { ShaderMode } from '../../model/settings';

import { pondDefaults } from '../../model/assets/pond-settings';
import type { PondSettings } from '../../model/assets/pond-settings';
export { pondDefaults,pondModes } from '../../model/assets/pond-settings';
export type { PondSettings } from '../../model/assets/pond-settings';
const styles: Record<ShaderMode,{ mode:number; base:string; shallow:string; highlight:string }> = {
  standard:{mode:0,base:'#195b63',shallow:'#70bdb1',highlight:'#def5ed'},
  toon:{mode:1,base:'#237b99',shallow:'#62c5c0',highlight:'#e5fcf4'},
  comic:{mode:2,base:'#174b72',shallow:'#5bb9d5',highlight:'#fff5e6'},
  clay:{mode:3,base:'#a8a59c',shallow:'#ddd8cd',highlight:'#fffaf2'},
  blueprint:{mode:4,base:'#234b82',shallow:'#8dc5e9',highlight:'#e3f6ff'},
  holo:{mode:5,base:'#125483',shallow:'#30c4e4',highlight:'#b1fff4'},
};

const vertexShader = `
uniform float uTime;
uniform float uAgitation;
uniform float uDirection;
uniform float uRadius;
uniform vec2 uFlow;
varying vec2 vPond;
varying vec3 vWorld;
varying vec2 vSlope;
void main(){
  vec2 original=position.xz;
  vec2 p=original-uFlow*uTime*.045;
  vec2 wind=vec2(cos(uDirection),sin(uDirection));
  vec2 across=vec2(-wind.y,wind.x);
  vec2 second=normalize(wind*.55+across*.85);
  vec2 third=normalize(wind*.85-across*.52);
  float a=dot(p,wind)*16.0-uTime*1.3;
  float b=dot(p,second)*24.0-uTime*.9;
  float c=dot(p,third)*35.0-uTime*1.7;
  float fade=1.0-smoothstep(.85,1.0,length(original));
  float height=(sin(a)*.55+sin(b)*.30+sin(c)*.15)*uAgitation*min(.008,uRadius*.008);
  float amplitude=uAgitation*min(.008,uRadius*.008)/uRadius;
  vSlope=(wind*cos(a)*8.8+second*cos(b)*7.2+third*cos(c)*5.25)*amplitude*fade;
  vec4 world=modelMatrix*vec4(position,1.0);
  world.y+=height*fade;
  vWorld=world.xyz;vPond=original;
  gl_Position=projectionMatrix*viewMatrix*world;
}
`;

const fragmentShader = `
uniform float uTime;
uniform float uAgitation;
uniform float uDirection;
uniform float uMode;
uniform float uNight;
uniform float uOpacity;
uniform vec3 uBase;
uniform vec3 uShallow;
uniform vec3 uHighlight;
uniform vec3 uTint;
uniform vec2 uFlow;
uniform sampler2D uReflection;
uniform mat4 uReflectionMatrix;
uniform float uReflectionStrength;
varying vec2 vPond;
varying vec3 vWorld;
varying vec2 vSlope;
void main(){
  float edge=length(vPond);
  if(edge>1.0)discard;
  vec2 wind=vec2(cos(uDirection),sin(uDirection));
  vec2 across=vec2(-wind.y,wind.x);
  vec2 moving=vPond-uFlow*uTime*.045;
  float x=dot(moving,wind),z=dot(moving,across);
  float fine=sin(x*77.0+sin(z*22.0)*1.4-uTime*2.0);
  float fine2=sin(z*93.0+x*19.0+uTime*1.1);
  vec2 slope=vSlope+(wind*fine+across*fine2)*uAgitation*.075;
  vec3 normal=normalize(vec3(-slope.x,1.0,-slope.y));
  vec3 view=normalize(cameraPosition-vWorld);
  float fresnel=pow(1.0-abs(dot(normal,view)),3.3);
  vec3 light=normalize(vec3(.50,.75,.46));
  float glint=pow(max(dot(normal,normalize(light+view)),0.0),54.0);
  float ripples=.5+.5*sin(x*33.0+sin(z*17.0)*1.0-uTime*1.4);
  float broad=.5+.5*sin(x*9.0+sin(z*7.0)*.8-uTime*.33);
  float shade=clamp(.25+.30*broad+.14*ripples*uAgitation,0.0,1.0);
  vec3 color=mix(uBase,uShallow,shade);
  if(uMode<2.5){
    color*=mix(vec3(1.0),uTint*1.5,.37);
  }
  if(uMode>.5 && uMode<2.5){
    float band=floor(shade*5.0)/5.0;
    color=mix(uBase,uShallow,band);
    float stroke=smoothstep(.92,.99,ripples)*(.25+.75*uAgitation);
    color=mix(color,uHighlight,stroke*.53);
    if(uMode>1.5){
      vec2 cell=mod(gl_FragCoord.xy,6.0)-3.0;
      float ink=1.0-smoothstep(1.0,1.5,length(cell));
      color*=1.0-ink*(1.0-band)*.35;
    }
  }else if(uMode>3.5 && uMode<4.5){
    vec2 grid=abs(fract(vPond*12.0)-.5);
    float line=smoothstep(.46,.49,max(grid.x,grid.y));
    color=mix(color,uHighlight,line*.42);
  }else if(uMode>4.5){
    color=mix(color,uHighlight,pow(ripples,12.0)*.48+fresnel*.22);
  }
  color=mix(color,uHighlight,clamp(fresnel*.48+glint*.24,0.0,.70));
  color*=mix(vec3(1.0),vec3(.35,.53,.75),uNight);
  if(uReflectionStrength>0.0&&view.y>0.0){
    vec4 projection=uReflectionMatrix*vec4(vWorld.x,0.0,vWorld.z,1.0);
    vec2 reflectedUV=projection.xy/max(.0001,projection.w)+slope*.055;
    if(projection.w>0.0&&all(greaterThanEqual(reflectedUV,vec2(0.0)))&&all(lessThanEqual(reflectedUV,vec2(1.0)))){
      vec3 reflected=texture2D(uReflection,reflectedUV).rgb;
      float influence=(.18+.76*fresnel)*uReflectionStrength;
      if(uMode>.5&&uMode<2.5)reflected=floor(reflected*7.0)/7.0;
      if(uMode>2.5&&uMode<3.5)influence*=.35;
      if(uMode>3.5)influence*=.6;
      color=mix(color,reflected,clamp(influence,0.0,.9));
    }
  }
  float alpha=(uOpacity+fresnel*.12)*(1.0-smoothstep(.93,1.0,edge));
  // Underwater view is intentionally more transparent for inspection.
  if(view.y<0.0)alpha*=.54;
  gl_FragColor=vec4(color,clamp(alpha,0.0,.96));
  #include <encodings_fragment>
}
`;

/** Surface is a scene-only mesh, never attached to the exportable asset group. */
export function createAquaticWater(){
  const geometry=new Three.PlaneGeometry(2,2,64,64);
  geometry.rotateX(-Math.PI/2);
  const uniforms={
    uTime:{value:0},uAgitation:{value:pondDefaults.agitation},uDirection:{value:0},uRadius:{value:1},
    uMode:{value:0},uNight:{value:0},uOpacity:{value:pondDefaults.opacity},
    uFlow:{value:new Three.Vector2()},uReflection:{value:null as Three.Texture|null},uReflectionMatrix:{value:new Three.Matrix4()},uReflectionStrength:{value:0},
    uBase:{value:new Three.Color()},uShallow:{value:new Three.Color()},uHighlight:{value:new Three.Color()},uTint:{value:new Three.Color(pondDefaults.tint)},
  };
  const material=new Three.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,depthWrite:false,side:Three.DoubleSide,toneMapped:false});
  const mesh=new Three.Mesh(geometry,material);
  mesh.name='pond-preview';mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=1;
  let settings={...pondDefaults},baseRadius=1,mode:ShaderMode='standard',clock=0;
  const clamp=(value:number,min:number,max:number,fallback:number)=>Number.isFinite(value)?Three.MathUtils.clamp(value,min,max):fallback;
  function resize():void{
    const radius=Math.max(.015,baseRadius*settings.size);
    mesh.scale.set(radius,1,radius);uniforms.uRadius.value=radius;
  }
  function applyStyle():void{
    const style=styles[mode];
    uniforms.uMode.value=style.mode;
    uniforms.uBase.value.set(style.base).convertSRGBToLinear();
    uniforms.uShallow.value.set(style.shallow).convertSRGBToLinear();
    uniforms.uHighlight.value.set(style.highlight).convertSRGBToLinear();
    uniforms.uTint.value.set(settings.tint).convertSRGBToLinear();
  }
  function configure(next:PondSettings):void{
    settings={agitation:clamp(next.agitation,0,1,pondDefaults.agitation),speed:clamp(next.speed,0,2,pondDefaults.speed),direction:clamp(next.direction,0,360,pondDefaults.direction),
      size:clamp(next.size,1,3,pondDefaults.size),opacity:clamp(next.opacity,.15,.9,pondDefaults.opacity),tint:/^#[0-9a-f]{6}$/i.test(next.tint)?next.tint:pondDefaults.tint};
    uniforms.uAgitation.value=settings.agitation;uniforms.uDirection.value=Three.MathUtils.degToRad(settings.direction);
    uniforms.uOpacity.value=settings.opacity;resize();applyStyle();
  }
  configure(settings);
  return {
    mesh,configure,
    setRadius(radius:number){baseRadius=radius;resize();},
    setStyle(next:ShaderMode){mode=next;applyStyle();},
    setNight(night:boolean){uniforms.uNight.value=Number(night);},
    isAnimated(){return mesh.visible&&settings.speed>0&&(settings.agitation>0||uniforms.uFlow.value.lengthSq()>0);},
    frame(){return {time:clock,radius:uniforms.uRadius.value,agitation:settings.agitation,windDirection:uniforms.uDirection.value,speed:settings.speed,visible:mesh.visible};},
    setCurrent(strength:number,direction:number){const angle=Three.MathUtils.degToRad(direction);uniforms.uFlow.value.set(Math.cos(angle),Math.sin(angle)).multiplyScalar(strength);},
    setReflection(texture:Three.Texture,matrix:Three.Matrix4,strength:number){uniforms.uReflection.value=texture;uniforms.uReflectionMatrix.value.copy(matrix);uniforms.uReflectionStrength.value=strength;},
    sampleHeight(x:number,z:number):number{
      if(!mesh.visible||settings.agitation===0)return 0;
      const radius=uniforms.uRadius.value,px=x/radius,pz=z/radius,edge=Math.hypot(px,pz);
      if(edge>=1)return 0;
      const direction=uniforms.uDirection.value,windX=Math.cos(direction),windZ=Math.sin(direction);
      const movingX=px-uniforms.uFlow.value.x*clock*.045,movingZ=pz-uniforms.uFlow.value.y*clock*.045;
      const along=movingX*windX+movingZ*windZ,across=-movingX*windZ+movingZ*windX;
      const second=(along*.55+across*.85)/Math.hypot(.55,.85);
      const third=(along*.85-across*.52)/Math.hypot(.85,.52);
      const fade=1-Three.MathUtils.smoothstep(edge,.85,1);
      return (Math.sin(along*16-clock*1.3)*.55+Math.sin(second*24-clock*.9)*.30+Math.sin(third*35-clock*1.7)*.15)*settings.agitation*Math.min(.008,radius*.008)*fade;
    },
    update(delta:number){if(mesh.visible){clock=(clock+Math.max(0,Math.min(.05,delta))*settings.speed)%62831.85307179586;uniforms.uTime.value=clock;}},
    dispose(){geometry.dispose();material.dispose();},
  };
}
