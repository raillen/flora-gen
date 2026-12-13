import type { ShaderMode } from '../model/settings';

export const shaderDefinitions = {
  standard: {
    name: 'PBR Estúdio',
    subtitle: 'Texturas procedurais + iluminação PBR',
    icon: 'ph-sun-dim',
    usesOutline: false,
    vertexSource: `// PBR Estúdio (MeshStandardMaterial & MeshPhysicalMaterial)
// Utiliza mapas procedurais Albedo + Normal + Roughness + AO e sombras PCFSoftShadowMap.`,
    fragmentSource: `// Pipeline PBR Estúdio:
// - Mapas PBR procedurais gerados em memória
// - Iluminação de 3 pontos + ACESFilmicToneMapping + EnvMap procedural`,
  },
  cartoon: {
    name: 'Cartoon Cozy',
    subtitle: 'Superfícies suaves + acabamento fosco',
    icon: 'ph-paint-brush',
    usesOutline: false,
    vertexSource: `// Cartoon Cozy (MeshStandardMaterial fosco)
// Superfícies contínuas sem ruído fotográfico de superfície e resposta luminosa suave.`,
    fragmentSource: `// Pipeline Cartoon Cozy:
// - Cor sólida limpa por elemento com rugosidade fosca equilibrada
// - Mantém silhueta botânica orgânica e movimento suave da água`,
  },
} as const satisfies Record<ShaderMode, {
  name: string;
  subtitle: string;
  icon: string;
  usesOutline: boolean;
  vertexSource: string;
  fragmentSource: string;
}>;


