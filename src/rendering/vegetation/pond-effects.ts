import * as Three from 'three';
import type { PondEffects } from '../../model/assets/pond-settings';
import type { ShaderMode } from '../../model/settings';

export interface PondFrame {time:number;radius:number;agitation:number;windDirection:number;speed:number;visible:boolean;}
export interface PondBend {bottom:number;top:number;span:number;habit:number;phase:number;}
export const stillPondBend:PondBend={bottom:-1,top:1,span:.1,habit:2,phase:0};
export function createPondUniforms(){
  return {
    uPondClock:{value:0},uPondRadius:{value:1},uPondWind:{value:new Three.Vector2()},uPondCurrent:{value:new Three.Vector2()},
    uPondMotion:{value:0},uPondCaustics:{value:0},uPondNight:{value:0},uPondStyle:{value:0},
  };
}
export type PondUniforms=ReturnType<typeof createPondUniforms>;
export function updatePondUniforms(uniforms:PondUniforms,frame:PondFrame,effects:PondEffects,night:boolean,mode:ShaderMode):void{
  const currentDirection=Three.MathUtils.degToRad(effects.currentDirection);
  const active=frame.visible?1:0;
  uniforms.uPondClock.value=frame.time;uniforms.uPondRadius.value=frame.radius;
  uniforms.uPondWind.value.set(Math.cos(frame.windDirection),Math.sin(frame.windDirection)).multiplyScalar(frame.agitation*active);
  uniforms.uPondCurrent.value.set(Math.cos(currentDirection),Math.sin(currentDirection)).multiplyScalar(effects.current*active);
  uniforms.uPondMotion.value=effects.motion*active;uniforms.uPondCaustics.value=effects.quality==='off'?0:effects.caustics*active;
  uniforms.uPondNight.value=Number(night);uniforms.uPondStyle.value=mode==='clay'?1:mode==='blueprint'?2:mode==='holo'?3:mode==='toon'||mode==='comic'?4:0;
}
const common=`
uniform float uPondClock;
uniform float uPondRadius;
uniform vec2 uPondWind;
uniform vec2 uPondCurrent;
uniform float uPondMotion;
uniform float uPondCaustics;
uniform float uPondNight;
uniform float uPondStyle;
varying vec3 vPondWorld;
`;
export const pondVertexFunctions=common+`
uniform vec4 uPondBend;
uniform float uPondPhase;
vec3 pondDeform(vec3 localPosition){
  float base=uPondBend.x,top=uPondBend.y,span=uPondBend.z,habit=uPondBend.w;
  vec3 world=(modelMatrix*vec4(localPosition,1.0)).xyz;
  float height=clamp((localPosition.y-base)/max(.001,top-base),0.0,1.0);
  float above=smoothstep(-.02,.035,world.y);
  vec2 flow=mix(uPondCurrent,uPondWind,above);
  float weight=height*height;
  if(habit<.5){weight=clamp(abs(localPosition.y)/max(.001,max(abs(base),top)),0.0,1.0);}
  if(habit>2.5){weight=clamp(length(localPosition.xz)/max(.001,span*4.0),0.0,1.0)*.22*above;}
  float phase=uPondClock*1.6+dot(world.xz,vec2(2.7,1.9))+uPondPhase;
  vec2 sideways=vec2(-flow.y,flow.x);
  vec2 worldOffset=(flow*(.48+.52*sin(phase))+sideways*.26*sin(phase*1.37))*span*weight*uPondMotion;
  vec3 axisX=normalize(modelMatrix[0].xyz),axisZ=normalize(modelMatrix[2].xyz);
  localPosition.x+=dot(vec3(worldOffset.x,0.0,worldOffset.y),axisX);
  localPosition.z+=dot(vec3(worldOffset.x,0.0,worldOffset.y),axisZ);
  return localPosition;
}
`;
export const pondFragmentFunctions=common+`
float pondCaustic(vec3 world){
  if(world.y>=-.001||uPondCaustics<=0.0)return 0.0;
  float radius=max(.015,uPondRadius);
  float edge=1.0-smoothstep(.90,1.0,length(world.xz)/radius);
  vec2 p=world.xz/max(.025,radius*.09)-uPondCurrent*uPondClock*.7;
  float a=sin(p.x*2.6+sin(p.y*1.8+uPondClock*.7)*1.4);
  float b=sin(p.y*2.9+cos(p.x*1.7-uPondClock*.53)*1.3);
  float c=sin((p.x+p.y)*1.7-uPondClock*.42);
  float ridge=pow(1.0-abs(a*b),10.0)*(.55+.45*c*c);
  if(uPondStyle>3.5)ridge=smoothstep(.46,.61,ridge);
  return ridge*edge*exp(-abs(world.y)/max(.02,radius*.55))*uPondCaustics*(1.0-uPondNight*.80);
}
vec3 pondCausticColor(){
  if(uPondStyle>.5&&uPondStyle<1.5)return vec3(.93,.88,.79);
  if(uPondStyle>1.5)return vec3(.38,.78,1.0);
  return vec3(.76,1.0,.82);
}
`;
export function createPondBed(uniforms:PondUniforms){
  const geometry=new Three.CircleGeometry(1,64);geometry.rotateX(-Math.PI/2);
  const material=new Three.ShaderMaterial({uniforms,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:pondVertexFunctions.split('uniform vec4 uPondBend;')[0]+'\nvoid main(){vPondWorld=(modelMatrix*vec4(position,1.0)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vPondWorld,1.0);}',
    fragmentShader:pondFragmentFunctions+`
      void main(){
        float edge=length(vPondWorld.xz)/max(.015,uPondRadius);
        vec3 base=mix(vec3(.065,.13,.11),vec3(.15,.24,.18),.5+.5*sin(vPondWorld.x*9.0)*sin(vPondWorld.z*8.0));
        if(uPondStyle>.5&&uPondStyle<1.5)base=vec3(.31,.30,.26);
        else if(uPondStyle>1.5&&uPondStyle<3.5)base=vec3(.05,.14,.25);
        base*=1.0-uPondNight*.65;
        gl_FragColor=vec4(base+pondCausticColor()*pondCaustic(vPondWorld)*.64,1.0-smoothstep(.82,1.0,edge));
        #include <encodings_fragment>
      }`,
  });
  const mesh=new Three.Mesh(geometry,material);mesh.name='pond-bed-preview';mesh.visible=false;mesh.renderOrder=0;
  return {mesh,frame(radius:number,depth:number){mesh.scale.set(radius,1,radius);mesh.position.y=-Math.max(.003,depth);},dispose(){geometry.dispose();material.dispose();}};
}
