import * as Three from 'three';
import type { ShaderMode } from '../../model/settings';
import { shaderDefinitions } from '../shaders';
import { getSunDirection } from '../lighting';
import { createPondUniforms,pondVertexFunctions,pondFragmentFunctions,stillPondBend } from './pond-effects';
import type { PondBend,PondUniforms } from './pond-effects';

function findBend(object:Three.Object3D):PondBend{
  let current:Three.Object3D|null=object;
  while(current){if(current.userData.pondBend)return current.userData.pondBend as PondBend;current=current.parent;}
  return stillPondBend;
}

/** Preview materials share source maps but never modify the export material or geometry. */
export function createAquaticComposition(pondUniforms:PondUniforms=createPondUniforms()){
  let mode:ShaderMode='standard',night=false,time=0;
  const entries:{mesh:Three.Mesh;original:Three.MeshStandardMaterial;preview:Three.Material}[]=[];
  const white=new Three.DataTexture(new Uint8Array([255,255,255,255]),1,1,Three.RGBAFormat);white.needsUpdate=true;
  function clear():void{for(const entry of entries){entry.mesh.material=entry.original;entry.preview.dispose();}entries.length=0;}
  function configure(group:Three.Group|undefined,next:ShaderMode):void{
    clear();mode=next;if(!group)return;
    const definition=shaderDefinitions[mode];
    group.traverse(object=>{
      if(!(object instanceof Three.Mesh)||!(object.material instanceof Three.MeshStandardMaterial))return;
      const original=object.material,bend=findBend(object);
      const effectsUniforms={...pondUniforms,uPondBend:{value:new Three.Vector4(bend.bottom,bend.top,bend.span,bend.habit)},uPondPhase:{value:bend.phase}};
      let preview:Three.Material;
      if(mode==='standard'){
        const physical=original.clone();
        physical.envMapIntensity=0.22;
        physical.onBeforeCompile=shader=>{
          Object.assign(shader.uniforms,effectsUniforms);
          shader.vertexShader=pondVertexFunctions+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=pondDeform(transformed);vPondWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
          shader.fragmentShader=pondFragmentFunctions+shader.fragmentShader.replace('#include <tonemapping_fragment>','gl_FragColor.rgb+=pondCausticColor()*pondCaustic(vPondWorld)*.60;\n#include <tonemapping_fragment>');
        };
        physical.customProgramCacheKey=()=> 'flora-aquatic-effects-v1';
        preview=physical;
      }else{
        preview=new Three.ShaderMaterial({
          vertexShader:pondVertexFunctions+definition.vertexSource.replace('vec4 worldPosition = modelMatrix * vec4(position, 1.0);','vec4 worldPosition = modelMatrix * vec4(pondDeform(position), 1.0);vPondWorld=worldPosition.xyz;'),
          fragmentShader:pondFragmentFunctions+definition.fragmentSource.replace('void main()','void pondOriginalMain()')+'\nvoid main(){pondOriginalMain();gl_FragColor.rgb+=pondCausticColor()*pondCaustic(vPondWorld)*.60;}',
          side:original.side,transparent:mode==='holo',depthWrite:mode!=='holo',wireframe:original.wireframe,toneMapped:false,
          uniforms:{...effectsUniforms,
            materialColor:{value:original.color.clone()},surfaceTexture:{value:original.map??white},
            surfaceTextureStrength:{value:original.map?1:0},sunDirection:{value:getSunDirection(45,night)},
            ambientLightColor:{value:new Three.Color(night?'#536c91':'#a2b4bf')},rimLightColor:{value:new Three.Color('#c3e2eb')},
            celBandCount:{value:4},rimLightStrength:{value:.45},emissiveStrength:{value:0},materialOpacity:{value:1},
            glassEnabled:{value:0},nightEnabled:{value:Number(night)},elapsedTime:{value:time},
          },
        });
      }
      entries.push({mesh:object,original,preview});
    });
  }
  return {
    configure,clear,
    setNight(value:boolean){night=value;for(const entry of entries){if(!(entry.preview instanceof Three.ShaderMaterial))continue;entry.preview.uniforms.nightEnabled!.value=Number(night);entry.preview.uniforms.sunDirection!.value=getSunDirection(45,night);entry.preview.uniforms.ambientLightColor!.value.set(night?'#536c91':'#a2b4bf');}},
    update(delta:number){time+=delta;for(const entry of entries)if(entry.preview instanceof Three.ShaderMaterial)entry.preview.uniforms.elapsedTime!.value=time;},
    isAnimated(){return mode==='holo'&&entries.length>0;},
    draw(render:()=>void){try{for(const entry of entries){if(entry.preview instanceof Three.ShaderMaterial||entry.preview instanceof Three.MeshStandardMaterial){entry.preview.wireframe=entry.original.wireframe;}entry.mesh.material=entry.preview;}render();}finally{for(const entry of entries)entry.mesh.material=entry.original;}},
    dispose(){clear();white.dispose();},
  };
}
