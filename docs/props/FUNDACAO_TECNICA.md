# Fundação técnica dos geradores procedurais

[Índice](README.md) · [Roadmap](../../ROADMAP.md)

**Proposta de arquitetura, não implementação.** Preservar TypeScript estrito e os limites atuais de model, building, rendering, export e UI. Ler [AGENTS.md](../../AGENTS.md). O projeto já evoluiu com anexos, aberturas, sacadas e coberturas avançadas; reaproveitar os módulos atuais, sem substituir funcionalidades entregues.

## 1. Contrato comum

Usar unidades em metros, eixo Y para cima, pivô na base central por padrão e eixos locais documentados. Geradores devem depender de entradas explícitas e de serviços de geometria/material, sem DOM. A composição deve produzir uma descrição de asset e uma representação Three.js adaptada à revisão instalada.

```ts
type VectorTuple = readonly [number, number, number];
type ConnectorType = 'linear' | 'surface' | 'socket' | 'corner' | 'stack' | 'path';

interface AssetConnector {
  id: string;
  type: ConnectorType;
  position: VectorTuple;
  rotation: VectorTuple; // Euler XYZ, radianos
  compatibleTags: readonly string[];
}
interface AssetRecipe<Parameters> {
  generatorId: string;
  generatorVersion: number;
  seed: string;
  category: string;
  style: string;
  parameters: Parameters;
}
interface AssetMetadata {
  dimensions: VectorTuple;
  pivot: VectorTuple;
  bounds: { min: VectorTuple; max: VectorTuple };
  connectors: readonly AssetConnector[];
  supportSurfaces: readonly { id: string; polygon: readonly VectorTuple[]; normal: VectorTuple }[];
  collisionBounds: readonly { min: VectorTuple; max: VectorTuple }[];
  materialSlots: readonly string[];
  lodLevels: readonly number[];
  styleTags: readonly string[];
  exportSettings: { unitScale: number };
}
```

Validar receitas externas como unknown, rejeitar valores não finitos, enum inválido, dimensões negativas e versões incompatíveis. Versionar sem quebrar receitas de casas existentes. PRNG com algoritmo documentado e sub-seeds estáveis por família/componente; não usar Math.random dentro do gerador. Mesma receita, versão e LOD devem produzir o mesmo resultado. Separar descrição serializável dos recursos GPU.

## 2. Motores compartilhados

| Motor | Implementação | Famílias |
|---|---|---|
| Revolution | Perfil radial, anéis indexados, tampas ou parede interna; LatheGeometry quando adequado | Vasos, barris, garrafas, baldes, postes |
| Loft | Seções interpoladas com raios positivos, tangentes limitadas, costura UV e normais coerentes | Troncos, cascos, almofadas, veículos |
| Sweep | Caminho por spline, frames de transporte paralelo, seção variável, UV por comprimento | Cordas, tubos, galhos, corrimãos |
| Branching | Grafo recursivo com profundidade limitada, afunilamento e sub-seeds | Árvores, raízes, corais, trepadeiras |
| Botanical | Filotaxia, simetria radial, superfícies paramétricas de folhas e pétalas | Flores, plantas, samambaias |
| Bevel | Extrusão de contorno com chanfro limitado pela espessura | Móveis, caixas, estruturas |
| Panel | Divisão por intervalos e polígonos, reservas de aberturas | Portas, armários, cercas, fachadas |
| Rock | Deformação convexa de baixa frequência, facetas e corte de base | Pedras, cristais, penhascos |
| Fabric | Superfície parametrizada com âncoras, ondulação e pregas, sem simulação obrigatória | Cortinas, tendas, sacos, bandeiras |
| Tiling | Grade, espaçamento por comprimento e recorte de borda | Ruas, pisos, telhados, muros |
| Fracture | Recortes controlados, faces de fratura e detritos | Ruínas, pedras e madeira quebrada |
| Scattering | Distribuição seedada, distância mínima, máscaras e consulta espacial | Florestas, jardins, plantações |
| Terrain | Heightfield, amostras globais, triangulação e costuras LOD | Montanhas, ilhas, terrenos |
| Assembly | Transformações locais, sockets, suporte e compatibilidade | Móveis, veículos, construções |
| Layout/Grammar | Grafo de circulação, regras de ocupação, lotes e arquétipos | Cidades, interiores, biomas |

Construir apenas os motores necessários ao próximo asset. Não antecipar um framework completo. Usar BufferGeometry, ExtrudeGeometry, LatheGeometry e TubeGeometry conforme a revisão do Three.js. Validar winding, índices, UVs, normais, faces degeneradas e fronteiras. Preservar bordas facetadas intencionais.

![Perfil de revolução](diagramas/revolucao.svg)

## 3. Árvores: primeiro protótipo artístico

![Etapas da árvore](diagramas/arvore.svg)

1. Definir espécie e silhueta de referência (carvalho antes das demais). Criar tronco curvo e afunilado com seções e raízes; usar junções embutidas ou superfície contínua conforme o LOD.
2. Gerar níveis de galhos com ângulos, comprimento e raio decrescentes, sementes independentes e limite de ramificação. Evitar simetria perfeita. Distribuir copa pelos terminais com massas deformadas, sobreposição controlada e variações de cor suaves.
3. Adicionar folhas em grupos ou cartões somente se necessário; escolher instâncias opacas para silhueta próxima e impostores distantes. Vento opcional no viewport, não obrigatório na exportação.
4. Expor tronco (altura, raio, curvatura, taper), galhos (quantidade, níveis, ângulo, comprimento), raízes (exposição), copa (volume, densidade, assimetria), folhas (forma, escala), casca (cor, sulcos), estação, idade, saúde, frutos, vento e LOD.
5. Testar muda/adulta/antiga, verão/inverno, árvore saudável/seca, limites de raio/altura e cinco seeds fixas. Validar frente, lado, costas e três quartos. A variante de inverno deve manter galhos coerentes sem folhas.

Reaproveitar os modelos básicos de pinheiro e carvalho de [terrain.ts](../../src/building/terrain.ts) como baseline, não como teto de qualidade.

## 4. Flores e plantas

![Parâmetros de pétala](diagramas/flor.svg)

Representar pétala por superfície (u longitudinal, v transversal). Largura varia com u, ponta afunilada, curvatura longitudinal/transversal e espessura opcional. Derivar UV e normais da superfície. Distribuir pétalas em anéis ou espiral por ângulo áureo, conforme espécie; adicione sépalas, miolo, caule afunilado e folhas. Definir controles de quantidade, comprimento, largura, abertura, cor, camadas e estágio de crescimento. Testar botão e flor aberta; rosa em camadas, girassol com disco central, tulipa em taça, margarida radial. Use o mesmo motor de folhas para samambaias, gramíneas e hortaliças.

## 5. Modularidade

![Conectores de cerca](diagramas/conectores.svg)

Calcular encaixe pela transformação da âncora alvo multiplicada pela inversa da âncora de origem, incluindo rotação de oposição quando o conector exigir. Validar tags, dimensões, orientação e ocupação. AABB como broad phase; usar volumes locais ou polígonos para checagem fina quando necessário. Permitir interseções intencionais explicitamente (parafuso, encaixe, galho) sem ocultar colisões indevidas. Suporte para superfície de mesa, vaso/planta, canto de muro, rua e escada. A cena deve saber onde colocar um objeto sem que flutue ou atravesse o apoio.

## 6. Estilos e materiais

Separar categoria, subtipo, tema (moderno, medieval, rural, fantasia, cyberpunk), estilo geométrico (rounded/HQ low poly, faceted, voxel), shader (Standard, Toon, Hand Painted, Retro), paleta, condição (novo, antigo, danificado) e LOD. Não prometer que todos os estilos já estão implementados. Criar descrição de material reutilizável entre viewport e exportação; mapear albedo, normal, roughness, metalness, emissive e transparência. Procedural CanvasTexture quando útil, UV em escala consistente. Shaders de apresentação não são automaticamente exportáveis.

## 7. Orçamento inicial (triângulos por asset)

| Asset | LOD0 | LOD1 | LOD2 |
|---|---:|---:|---:|
| Tufo de grama | 20–120 | 8–40 | 2–8 |
| Flor | 100–600 | 40–150 | 8–30 |
| Pedra | 40–300 | 20–100 | 8–30 |
| Arbusto | 300–1500 | 100–500 | 20–100 |
| Árvore | 1500–8000 | 500–2000 | 50–300 |
| Caixa | 12–300 | 12–100 | 12 |
| Barril | 100–800 | 40–200 | 20–60 |
| Banco | 150–1200 | 60–400 | 20–100 |
| Poste | 200–1500 | 80–500 | 20–100 |
| Cerca por módulo | 60–500 | 20–150 | 12–50 |
| Móvel simples | 100–1500 | 50–500 | 12–150 |
| Móvel complexo | 500–4000 | 200–1500 | 50–300 |
| Veículo | 2000–12000 | 800–4000 | 150–800 |

São hipóteses, não limites universais. Medir tempo de geração, memória, triângulos, draw calls reais e tempo de frame na mesma cena. Instancing para repetidos, cache com ownership explícito, consolidação por material, sem mesclar transparências inadequadamente. Usar invalidação seletiva para parâmetros; evitar reconstrução a cada evento de slider. Validar exportação de instâncias ou expandi-las para meshes no exportador compatível.

## 8. Arquitetura incremental

```mermaid
flowchart TD
  A["Receita + seed + estilo"] --> B["Contrato de gerador"]
  B --> C["Motores geométricos"]
  B --> D["Materiais"]
  C --> E["Asset + conectores + limites"]
  D --> E
  E --> F["Validação e LOD"]
  F --> G["Viewport Three.js"]
  F --> H["Exportadores"]
  F --> I["Compositor de ambientes"]
  I --> G
  I --> H
```

Destino proposto: `src/core/{seed,geometry,materials,connectors,optimization,validation}`, `src/generators/{vegetation,nature,infrastructure,furniture,containers,agriculture,decorations,industrial,vehicles}`, `src/environment/{scattering,biomes,layout,composition}`. Manter `src/building` até existir motivo concreto para extração compartilhada. Preservar model, rendering, export e UI. CharsCraft pode futuramente compartilhar seed, geometria, materiais e validação, mas não unificar repositórios prematuramente.

## 9. Validação por família

- Executar npm test e npm run build. Adicionar testes node: geometria finita, índices válidos, normais, receita seedada, conectores, limites, LOD e serialização. Preservar regressões antigas; não alterar hash sem justificar mudança.
- Fixar parâmetros e câmera; capturar frente, lateral, costas, topo e três quartos; comparar Standard e visual estilizado. Avaliar um asset de referência antes de multiplicar presets.
- Testar extremos de parâmetros e amostra de seeds; detectar colisões e vazamentos de recursos.
- Validar OBJ existente (geometria) e JSON; adicionar GLB/glTF com material PBR, UVs, normais e texturas como etapa própria. Reimportar e validar em visualizador/engine; não assumir paridade do shader.
- Testar interface e acessibilidade, catálogo planned/available, persistência e mensagens de erro. Documentar evidências e limitações no PR.

## 10. Prompt operacional

> Atue como Senior Technical Artist e engenheiro Three.js. Leia AGENTS.md, README.md, ROADMAP.md e todos os documentos desta pasta. Preserve casas e prédios, contratos e testes. Trabalhe em TypeScript estrito. Comece pelo contrato mínimo, PRNG e árvore frondosa P0. Faça um protótipo de alta qualidade, capture múltiplas vistas reais, execute npm test e npm run build e registre métricas e limitações. Reutilize geometria de forma incremental, implemente conectores, LOD e exportação conforme a ficha. Não avance para a família seguinte antes de aprovação visual. Não invente testes executados. Atualize status e documentação a cada entrega.


## Especialização de vegetação de alta qualidade

Para árvores, arbustos e flores, aplicar a [pesquisa especializada](PESQUISA_VEGETACAO.md) e o [guia de flores volumétricas](FLORES_VOLUMETRICAS.md). Os orçamentos históricos da tabela são referências para low poly simples; os alvos experimentais ampliados para vegetação HQ estão no guia. Aprovação visual e medições reais vêm antes de reduções agressivas. Preservar a separação entre contratos de domínio e recursos de renderização.
