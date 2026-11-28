import * as Three from 'three';
import type { ShaderMode } from '../../model/settings';
import { shaderDefinitions } from '../shaders';
import { getSunDirection } from '../lighting';

/** Reuse the suite shader sources only for presentation. Restore export materials after every draw. */
export function createAquaticComposition(){
  let mode:ShaderMode='standard',night=false,time=0;
  const entries:{mesh:Three.Mesh; original:Three.Material; preview:Three.ShaderMaterial}[]=[];
  const white=new Three.DataTexture(new Uint8Array([255,255,255,255]),1,1,Three.RGBAFormat);white.needsUpdate=true;
  function clear():void{for(const entry of entries){entry.mesh.material=entry.original;entry.preview.dispose();}entries.length=0;}
  function configure(group:Three.Group|undefined,next:ShaderMode):void{
    clear();mode=next;
    if(!group||mode==='standard')return;
    const definition=shaderDefinitions[mode];
    group.traverse(object=>{
      if(!(object instanceof Three.Mesh)||!(object.material instanceof Three.MeshStandardMaterial))return;
      const original=object.material;
      const preview=new Three.ShaderMaterial({
        vertexShader:definition.vertexSource,fragmentShader:definition.fragmentSource,
        side:original.side,transparent:mode==='holo',depthWrite:mode!=='holo',wireframe:original.wireframe,toneMapped:false,
        uniforms:{
          materialColor:{value:original.color.clone()},surfaceTexture:{value:original.map??white},
          surfaceTextureStrength:{value:original.map?1:0},sunDirection:{value:getSunDirection(45,night)},
          ambientLightColor:{value:new Three.Color(night?'#536c91':'#a2b4bf')},rimLightColor:{value:new Three.Color('#c3e2eb')},
          celBandCount:{value:4},rimLightStrength:{value:.45},emissiveStrength:{value:0},materialOpacity:{value:1},
          glassEnabled:{value:0},nightEnabled:{value:Number(night)},elapsedTime:{value:time},
        },
      });
      entries.push({mesh:object,original,preview});
    });
  }
  return {
    configure,clear,
    setNight(value:boolean){night=value;for(const entry of entries){entry.preview.uniforms.nightEnabled!.value=Number(night);entry.preview.uniforms.sunDirection!.value=getSunDirection(45,night);entry.preview.uniforms.ambientLightColor!.value.set(night?'#536c91':'#a2b4bf');}},
    update(delta:number){time+=delta;for(const entry of entries)entry.preview.uniforms.elapsedTime!.value=time;},
    isAnimated(){return mode==='holo'&&entries.length>0;},
    draw(render:()=>void){try{for(const entry of entries){entry.preview.wireframe=(entry.original as Three.MeshStandardMaterial).wireframe;entry.mesh.material=entry.preview;}render();}finally{for(const entry of entries)entry.mesh.material=entry.original;}},
    dispose(){clear();white.dispose();},
  };
}
