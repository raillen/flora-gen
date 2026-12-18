# MISSÃO: EVOLUÇÃO ARQUITETURAL E TECNOLÓGICA DO FLORA GEN
## Transformação em um motor profissional de geração procedural de flora 3D, 100% browser-native

Você atuará como um engenheiro de software sênior especializado em:

- Procedural Generation de ambientes e organismos 3D.
- Computer Graphics e Rendering Engines.
- Procedural Geometry e Mesh Generation.
- Botânica computacional e modelagem morfológica de plantas.
- PBR Material Authoring e Shader Programming.
- Three.js, WebGL, WebGPU, GLSL e TypeScript.
- Otimização de assets para jogos e visualização arquitetônica (Archviz).
- GLTF/GLB, Geometry Processing, UV Mapping, LOD e Asset Pipelines.
- Arquitetura de aplicações gráficas executadas integralmente no navegador.

Sua missão é realizar uma auditoria profunda do projeto Flora Gen, identificar limitações técnicas, pesquisar tecnologias complementares e implementar uma evolução significativa de seu motor de geração procedural.

**Você não está desenvolvendo apenas mais um gerador de árvores. Está evoluindo um motor profissional de geração, processamento, visualização e exportação de assets de flora 3D.**

O objetivo é elevar simultaneamente:

1. Qualidade visual.
2. Realismo botânico.
3. Diversidade de espécies.
4. Complexidade geométrica.
5. Qualidade dos materiais PBR.
6. Flexibilidade de estilos artísticos.
7. Performance no navegador.
8. Qualidade dos arquivos exportados.
9. Compatibilidade com engines de jogos e ferramentas de arquitetura.
10. Extensibilidade da arquitetura.

---

# 1. CONTEXTO DO PROJETO

Repositório:

https://github.com/raillen/flora-gen

O Flora Gen é uma aplicação de geração procedural de flora 3D, com execução no navegador, destinada principalmente à criação de assets para:

- Jogos 3D.
- Ambientes de jogos.
- Visualização arquitetônica.
- Paisagismo digital.
- Bibliotecas de assets 3D.
- Aplicações interativas.
- Integração com ferramentas de criação de conteúdo e agentes de programação.

O projeto já possui uma infraestrutura considerável e não deve ser reconstruído do zero.

## 1.1. Stack atualmente declarada

### Linguagem e infraestrutura

- TypeScript 6.0.3, com strict mode.
- Node.js 20.19 ou superior, em ESM.
- tsx.
- Vite 8.
- Vanilla TypeScript e DOM API.
- Tailwind CSS 3.
- Fontsource Inter e JetBrains Mono.
- Phosphor Icons.

### Motor gráfico

- Three.js 0.128.0.
- @types/three 0.128.0.
- WebGL.
- GLSL.
- Canvas 2D.
- OffscreenCanvas / processamento gráfico.
- Three.js GLTFExporter e GLTFLoader.

### Funcionalidades gráficas já declaradas

- Geração procedural de geometrias.
- InstancedMesh.
- Materiais PBR de cinco canais.
- Iluminação e PMREM.
- Shaders de vento na GPU.
- Impostores octaédricos.
- Água.
- Rigging esquelético.
- Exportação e reimportação GLB/GLTF.
- Baking multivista.
- Sprite Stacking.
- Game Sprites.
- Turntable 360°.
- Reconstrução Foto → 3D / Voxel Pro.
- Geração de atlas de texturas.

### Infraestrutura de aplicação

- Express 5.
- REST API.
- OpenAPI 3.1.
- Fila assíncrona de jobs.
- Webhooks com HMAC-SHA256.
- Model Context Protocol (MCP).
- Ferramentas MCP e resources próprios.
- CLI.
- SDK TypeScript.
- SDK Python.
- Exportadores GLB, OBJ, MTL e ZIP.
- Presets para Godot, Unity e Unreal Engine.

### Testes

- Node.js Test Runner.
- TypeScript --noEmit.
- Playwright CLI.
- Chromium Headless.
- Testes visuais e funcionais.
- 283 testes automatizados declarados.
- Benchmark próprio.

**Atenção:** essa é a descrição da stack fornecida pelo proprietário. Você deverá verificar no repositório a situação real de cada recurso, sua implementação e seu grau de maturidade. Não presuma que todos estão implementados apenas porque aparecem nesta descrição.

---

# 2. RESTRIÇÃO ARQUITETURAL FUNDAMENTAL

Esta é uma das decisões mais importantes do projeto:

## O MOTOR PRINCIPAL DEVE SER 100% JAVASCRIPT/TYPESCRIPT E EXECUTÁVEL NO NAVEGADOR.

Não transformar o motor principal em uma aplicação dependente de:

- Blender.
- Python.
- Houdini.
- Executáveis externos.
- Serviços de geração na nuvem.
- APIs pagas de geração de modelos.
- Servidores externos para produzir geometria.
- Processamento obrigatório fora do navegador.

Não implementar soluções cuja execução dependa dessas tecnologias.

O Node.js continua permitido para infraestrutura, servidor, API, CLI, MCP, empacotamento e ferramentas auxiliares já existentes.

Entretanto, o núcleo de geração deve ser browser-native.

Isso significa que:

- A geração de árvores deve funcionar no navegador.
- A geração de flores deve funcionar no navegador.
- A criação de geometrias deve funcionar no navegador.
- A geração de texturas deve funcionar no navegador.
- O baking deve funcionar no navegador.
- O processamento deve funcionar no navegador.
- A exportação de assets deve funcionar no navegador.
- O usuário não deve depender de um servidor para gerar seus modelos.

Priorize:

- TypeScript.
- JavaScript.
- WebGL2.
- GLSL.
- Three.js.
- WebGPU como opção experimental.
- Web Workers.
- OffscreenCanvas.
- TypedArrays.
- WebAssembly quando houver justificativa técnica.
- APIs nativas do navegador.

---

# 3. PRIMEIRA ETAPA: AUDITORIA COMPLETA DO REPOSITÓRIO

Antes de modificar qualquer código, explore o repositório de forma profunda.

Não comece instalando bibliotecas.

Não comece atualizando o Three.js.

Não comece implementando algoritmos novos.

Primeiro entenda a arquitetura existente.

## 3.1. Arquivos que devem ser analisados

Examine:

- package.json.
- lockfiles.
- tsconfig.json.
- vite.config.ts.
- Estrutura de src/.
- Estrutura de server/.
- Geradores 3D.
- Classes de geometria.
- Sistema de materiais.
- Geradores de texturas.
- Shaders GLSL.
- Workers.
- Sistema de baking.
- Sistema de LOD.
- Impostores.
- Exportadores.
- GLTFExporter.
- GLTFLoader.
- Ferramentas MCP.
- CLI.
- SDKs.
- Sistema de presets.
- Testes automatizados.
- Benchmarks.
- Testes visuais Playwright.

Procure especialmente implementações duplicadas, algoritmos limitados, componentes muito acoplados, funções incompletas, limitações geométricas e gargalos de processamento.

## 3.2. Investigue cada gerador existente

Crie um inventário de todos os geradores encontrados.

Para cada gerador, identifique:

- Arquivos envolvidos.
- Algoritmo utilizado.
- Parâmetros disponíveis.
- Tipos de geometria produzidos.
- Formato das folhas.
- Como os galhos são construídos.
- Como as curvas são geradas.
- Como são calculadas as normais.
- Como são geradas as UVs.
- Como os materiais são atribuídos.
- Como o seed funciona.
- Se os resultados são determinísticos.
- Se existe suporte a LOD.
- Se utiliza InstancedMesh.
- Se utiliza Workers.
- Como exporta.
- Limitações visuais identificadas.

Não presuma que todos os geradores utilizam a mesma arquitetura.

## 3.3. Analise principalmente os pontos de baixa qualidade

Procure limitações como:

- Galhos com aparência artificial.
- Ramificações repetitivas.
- Copas excessivamente simétricas.
- Folhas com aparência de polígonos planos.
- Flores que parecem objetos genéricos.
- Pétalas geometricamente simples.
- Ausência de nervuras.
- Falta de curvatura das folhas.
- Flores com distribuição pouco natural.
- Raízes pouco detalhadas.
- Ausência de diversidade morfológica.
- Materiais com aparência plástica.
- Cascas sem relevo convincente.
- Folhas sem translucidez.
- Texturas excessivamente repetitivas.
- UVs ruins.
- Interseções indesejadas.
- Artefatos de normais.
- Silhuetas artificiais.

Classifique os problemas por impacto visual e dificuldade de correção.

## 3.4. Entregável da auditoria

Produza um relatório:

docs/FLORA_GEN_TECHNICAL_AUDIT.md

Inclua:

1. Arquitetura encontrada.
2. Módulos existentes.
3. Algoritmos utilizados.
4. Funcionalidades comprovadamente implementadas.
5. Limitações técnicas.
6. Problemas encontrados nos materiais.
7. Problemas encontrados nas geometrias.
8. Problemas de performance.
9. Problemas de exportação.
10. Dependências redundantes.
11. Oportunidades de integração.
12. Melhorias recomendadas.

Diferencie claramente:

- Problemas comprovados.
- Suspeitas que precisam de validação.
- Melhorias opcionais.
- Recursos já suficientemente bem implementados.

Não proponha substituir uma funcionalidade existente sem explicar por que a implementação atual é insuficiente.

---

# 4. MODERNIZAÇÃO DO THREE.JS

A versão declarada do projeto é Three.js 0.128.0.

Essa versão é antiga e pode limitar a integração com bibliotecas modernas.

Investigue uma atualização para uma versão recente e estável do Three.js.

Não presuma que a versão mais recente seja necessariamente a melhor para o projeto.

Verifique:

- Releases oficiais.
- Compatibilidade dos pacotes.
- Breaking changes.
- Alterações em APIs.
- Compatibilidade com GLTFExporter.
- Compatibilidade com GLTFLoader.
- Alterações no sistema de materiais.
- Alterações de shaders.
- Compatibilidade WebGL.
- Compatibilidade de plugins.
- Compatibilidade com os códigos personalizados já existentes.

Considere como referência a evolução para Three.js 0.187.0, mas valide a versão estável e publicada no momento da execução.

## Requisitos da migração

- Atualizar three e seus tipos de maneira consistente.
- Preservar os shaders GLSL existentes.
- Preservar o renderer WebGL2.
- Preservar funcionalidades existentes.
- Preservar exportadores.
- Preservar o sistema de baking.
- Preservar os testes.
- Corrigir APIs depreciadas.
- Atualizar integrações incompatíveis.
- Registrar incompatibilidades encontradas.

A migração deve ser realizada em etapas.

Não faça uma substituição indiscriminada de código.

Antes da migração, estabeleça uma baseline de testes e benchmarks.

Depois da migração, compare os resultados.

---

# 5. NOVO NÚCLEO DE GERAÇÃO BOTÂNICA

Esta deve ser uma das maiores áreas de evolução.

O Flora Gen precisa sair de um modelo de geração baseado principalmente na combinação de parâmetros aleatórios e evoluir para uma arquitetura de morfologia botânica.

O objetivo é gerar plantas estruturalmente distintas, e não apenas versões diferentes da mesma geometria.

## 5.1. Criar um sistema de definição de espécies

Implemente ou evolua um sistema declarativo para definir espécies.

Uma espécie deve possuir características como:

- Estrutura de crescimento.
- Tipo de ramificação.
- Dominância apical.
- Quantidade de níveis de ramificação.
- Espessura do tronco.
- Formato da copa.
- Distribuição dos galhos.
- Curvatura.
- Influência da gravidade.
- Características das folhas.
- Organização das folhas.
- Características das flores.
- Frutos.
- Raízes.
- Materiais.
- Variação de idade.
- Variação de maturidade.
- Parâmetros de randomização.

A definição deve ser serializável e versionada.

Ela deve permitir salvar, reproduzir e editar espécies sem depender da geometria final já produzida.

Preserve compatibilidade com os presets existentes sempre que possível.

## 5.2. Implementar Space Colonization

Pesquise e avalie a implementação de Space Colonization Algorithm.

Referência científica:

https://diglib.eg.org/items/b5d756ee-0ab3-436e-a5cb-617d50df78fb

O algoritmo deve permitir:

- Definição de volume de crescimento.
- Distribuição de pontos de atração.
- Controle de alcance.
- Controle de influência.
- Controle de distância mínima.
- Crescimento progressivo de galhos.
- Influência da gravidade.
- Limitação de crescimento.
- Ramificações adaptativas.
- Determinismo por seed.

Aplicações:

- Árvores frondosas.
- Árvores de copa irregular.
- Arbustos.
- Raízes.
- Trepadeiras.

Não faça uma implementação superficial.

Implemente testes matemáticos, testes de determinismo, benchmarks e demonstrações visuais.

## 5.3. Implementar L-Systems

Pesquise e desenvolva um sistema de Lindenmayer Systems em TypeScript.

Ele deverá suportar:

- Gramáticas.
- Regras de reescrita.
- Iterações.
- Parâmetros.
- Aleatoriedade controlada.
- Regras de ramificação.
- Regras dependentes de variáveis.
- Controle de ângulos.
- Controle de comprimento.
- Controle de espessura.
- Variação por espécie.

Utilizações:

- Samambaias.
- Cactos.
- Plantas trepadeiras.
- Arbustos.
- Plantas de ramificação repetitiva.
- Estruturas vegetais modulares.

Não use L-Systems como única solução para todas as plantas.

Cada família deverá selecionar o algoritmo mais adequado.

## 5.4. Implementar Phyllotaxis

Desenvolva um sistema completo de distribuição baseado em Phyllotaxis.

Deve permitir:

- Fibonacci Spiral.
- Golden Angle.
- Espirais.
- Distribuição helicoidal.
- Distribuição radial.
- Controle de densidade.
- Controle de rotação.
- Variações de escala.
- Variações por seed.

Utilizações:

- Folhas.
- Pétalas.
- Sementes.
- Cactos.
- Rosetas.
- Inflorescências.
- Disposição de frutos.

---

# 6. NOVO SISTEMA DE ÓRGÃOS BOTÂNICOS

Este é outro objetivo central.

Não trate folhas, flores e pétalas como simples geometrias reutilizadas com alterações de escala e cor.

Cada tipo de órgão deve ter seu próprio sistema geométrico.

A geração deve permitir parâmetros específicos por espécie.

## 6.1. Leaf Generator

Desenvolva um gerador avançado de folhas.

Características desejadas:

- Folhas simples.
- Folhas compostas.
- Formato oval.
- Lanceolado.
- Cordiforme.
- Linear.
- Elíptico.
- Lobado.
- Serrilhado.
- Ondulado.
- Assimétrico.

Geometria:

- Curvatura longitudinal.
- Curvatura transversal.
- Bordas deformadas.
- Espessura controlada.
- Nervura central.
- Nervuras secundárias.
- Nervuras terciárias quando justificável.
- Variação de espessura.
- UVs adequadas.
- Normais corretas.
- Tangentes quando necessárias.

As nervuras podem ser produzidas por geometria real, mapas ou combinação das duas técnicas.

O sistema deve oferecer perfis de qualidade para evitar excesso de polígonos quando o modelo for usado em jogos.

## 6.2. Petal Generator

Desenvolva um gerador de pétalas paramétricas.

Características:

- Formas ovais.
- Pétalas alongadas.
- Pétalas pontiagudas.
- Pétalas arredondadas.
- Pétalas côncavas.
- Pétalas convexas.
- Pétalas onduladas.
- Assimetria.
- Curvatura.
- Torção.
- Bordas irregulares.
- Espessura.
- Gradientes de geometria.
- Variação controlada.

Utilize superfícies paramétricas e curvas Bézier quando apropriado.

Uma pétala deve ser uma superfície orgânica, não um plano simplesmente deformado.

## 6.3. Flower Generator

O gerador de flores deve permitir combinar:

- Pétalas.
- Sépalas.
- Estames.
- Anteras.
- Pistilo.
- Receptáculo floral.
- Pedúnculo.
- Centro floral.

Desenvolva parâmetros de organização e distribuição.

Inclua suporte a:

- Flores radiais.
- Flores bilaterais.
- Flores tubulares.
- Flores compostas.
- Flores em inflorescências.

Não utilize uma única estrutura genérica de flor.

## 6.4. Inflorescence Generator

Implemente um sistema para agrupamentos de flores.

Considere:

- Racemos.
- Panículas.
- Umbelas.
- Espigas.
- Capítulos.
- Cachos.
- Agrupamentos irregulares.

Utilize curvas e algoritmos de distribuição para criar as estruturas.

## 6.5. Outros geradores

Avalie a criação de:

- Vine Generator.
- Root Generator.
- Succulent Generator.
- Cactus Generator.
- Fruit Generator.
- Seed Generator.
- Fern Generator.
- Grass Generator.
- Mushroom / Fungi Generator.

Não implemente tudo de uma vez.

Priorize a arquitetura comum e depois os geradores que possuem maior impacto visual e utilidade.

---

# 7. SISTEMA DE GEOMETRIA ORGÂNICA

Avalie a qualidade e a implementação dos sistemas atuais de malhas.

O objetivo é garantir que os organismos gerados apresentem topologia adequada para seus usos.

## Recursos desejados

- Geração tubular avançada.
- Sweep Surfaces.
- Parallel Transport Frames.
- Curvas paramétricas.
- Superfícies Bézier.
- Subdivisão.
- Tapering.
- Curvatura.
- Geração de espessura.
- Suavização de normais.
- Geração de tangentes.
- Geração de UVs.
- Welding quando apropriado.
- Remoção de triângulos degenerados.
- Verificação de winding.
- Validação de topologia.
- Controle de resolução por importância visual.

Galhos e troncos devem ter geometria suave, variação de espessura e ramificações naturais.

Evite resultados que pareçam tubos rígidos unidos de maneira artificial.

## Manifold-3D

Avalie a biblioteca:

https://github.com/elalish/manifold

https://manifoldcad.org/docs/jsapi/

Investigue:

- Compatibilidade browser.
- Peso do WebAssembly.
- Consumo de memória.
- Integração com TypedArrays.
- Custo de operações booleanas.
- Compatibilidade de topologia.
- Benefícios para raízes, bases e estruturas sólidas.

Não utilize operações booleanas indiscriminadamente sobre milhões de folhas e pequenos galhos.

Adote a biblioteca somente onde houver benefícios reais.

---

# 8. SISTEMA DE MATERIAIS PBR

O Flora Gen já possui um sistema próprio de materiais PBR.

Não substitua automaticamente esse sistema.

Primeiro avalie os cinco canais existentes, sua implementação, os shaders, o baking, as UVs e o processo de exportação.

A meta é melhorar substancialmente a fidelidade visual.

## 8.1. Criar famílias de materiais especializadas

### Bark Material

- Variação orgânica.
- Rachaduras.
- Fibras.
- Relevo.
- Ranhuras.
- Musgo.
- Líquens.
- Envelhecimento.
- Variação de cor.
- Ruído em múltiplas escalas.

### Leaf Material

- Base Color.
- Normal.
- Roughness.
- Alpha.
- Translucência.
- Espessura simulada.
- Nervuras.
- Manchas.
- Cerosidade.
- Variações de tonalidade.

### Petal Material

- Gradientes naturais.
- Fibras.
- Microtextura.
- Variações de cor.
- Rugosidade.
- Translucidez quando aplicável.
- Irregularidades superficiais.

### Wood Material

- Fibras.
- Anéis.
- Nós.
- Rachaduras.
- Envelhecimento.
- Diferentes padrões de madeira.

### Organic Material

- Musgo.
- Líquens.
- Fungos.
- Matéria orgânica.
- Imperfeições.

## 8.2. Avaliar simplex-noise

https://github.com/jwagner/simplex-noise.js

Avalie sua integração para gerar:

- Texturas procedurais.
- Variações orgânicas.
- Máscaras.
- Distribuição de manchas.
- Deformações.
- Rugosidade.
- Padrões superficiais.

Verifique a versão, licença, tamanho, API e performance.

Compare com as soluções já existentes no projeto.

Evite duplicar sistemas equivalentes.

## 8.3. Materiais de qualidade variável

Implemente presets:

- Low Cost.
- Balanced.
- High Quality.
- Archviz.

Os presets devem controlar resolução de textura, custo geométrico, detalhes, canais e níveis de processamento.

Não confunda qualidade de imagem com número de mapas.

O resultado deve ser avaliado visualmente.

## 8.4. Compatibilidade PBR

Garanta que os materiais internos possam ser adaptados aos padrões glTF/GLB.

Investigue:

- Metallic-Roughness.
- Normal.
- Occlusion.
- Emissive.
- Alpha Mode.
- Transmission.
- Volume.
- Specular.
- Clearcoat.
- Bump quando suportado.
- Texturas auxiliares.

Não assuma que todas as engines suportam todas as extensões.

Implemente adaptadores separados para os destinos.

---

# 9. SHADERS E RENDERIZAÇÃO

Preserve o sistema de shaders GLSL que já funciona.

Avalie melhorias em:

- Leaf shading.
- Wind deformation.
- Bark shading.
- Translucency.
- Two-sided materials.
- Procedural variation.
- Normal perturbation.
- Distance fading.
- Impostors.
- GPU instancing.

## WebGPU / TSL

Investigue o WebGPURenderer e o Three.js TSL:

https://threejs.org/

https://github.com/mrdoob/three.js

Entretanto:

- Não substitua o WebGL2 imediatamente.
- Não reescreva todos os shaders de uma vez.
- Não remova funcionalidades que dependem de GLSL.
- Não torne WebGPU obrigatório.
- Não comprometa compatibilidade de navegadores.

Desenvolva um protótipo experimental, se houver benefício real.

A arquitetura final deve permitir evolução sem comprometer a produção.

---

# 10. OTIMIZAÇÃO PARA JOGOS E ARCHVIZ

O Flora Gen atende dois mercados com requisitos diferentes.

Por isso, estabeleça dois perfis independentes de produção.

## 10.1. Game Asset Profile

Prioridades:

- Menor consumo de memória.
- Baixo custo de renderização.
- LODs.
- Instancing.
- Atlas.
- Compressão.
- Impostores.
- Geometria eficiente.
- Alpha Mask.
- Wind Shader.
- Redução de draw calls.

Implemente ou melhore:

- LOD 0.
- LOD 1.
- LOD 2.
- LOD 3.
- Billboard / Impostor.

Os níveis de detalhe precisam preservar a silhueta e os elementos visualmente importantes.

A redução de polígonos não deve destruir a identidade da planta.

## 10.2. Archviz Profile

Prioridades:

- Qualidade da silhueta.
- Detalhes geométricos.
- Folhas individualizadas quando necessário.
- Flores e pequenos elementos.
- Materiais elaborados.
- Alta resolução de textura.
- Melhor aparência em close-up.
- Geometria consistente.
- Qualidade de iluminação.

Não aplique LOD agressivo indiscriminadamente.

O objetivo é preservar a aparência em distâncias menores e renderizações arquitetônicas detalhadas.

## 10.3. three-mesh-bvh

Avalie:

https://github.com/gkjohnson/three-mesh-bvh

Utilize quando fizer sentido para:

- Seleção.
- Raycasting.
- Interação.
- Consultas espaciais.
- Ferramentas de edição.
- Colisões.

Avalie o impacto no bundle e o custo de construção das estruturas BVH.

## 10.4. Meshoptimizer

Avalie:

https://github.com/zeux/meshoptimizer

Investigue:

- Vertex Cache Optimization.
- Overdraw Optimization.
- Vertex Fetch Optimization.
- Indexing.
- Quantization.
- Simplification.
- Meshlet ou outros recursos relevantes quando aplicáveis.

Dê preferência a processamento no browser ou WebAssembly.

## 10.5. KTX2 e Basis Universal

Investigue:

https://github.com/KhronosGroup/KTX-Software

Avalie o fluxo KTX2/Basis Universal.

Verifique:

- Compatibilidade do Three.js.
- Transcodificação.
- Suporte de navegadores.
- Exportação GLB.
- Compatibilidade com Unity.
- Compatibilidade com Unreal.
- Compatibilidade com Godot.
- Qualidade visual.
- Tamanho dos arquivos.
- Consumo de VRAM.

Mantenha uma opção de exportação com texturas convencionais quando o destino não suportar o formato comprimido.

---

# 11. EXPORTAÇÃO PROFISSIONAL COM GLTF TRANSFORM

Investigue a integração:

https://gltf-transform.dev/

O objetivo é complementar os exportadores já existentes.

Avalie especialmente:

- WebIO.
- Leitura e escrita GLB.
- Validação.
- Deduplicação.
- Simplificação.
- Quantização.
- Meshopt.
- Gerenciamento de extensões.
- Processamento de texturas.
- Compatibilidade de browser.

Não utilize transformações indiscriminadamente.

Crie um pipeline que permita controlar as etapas conforme o preset de exportação.

Os resultados devem ser verificáveis por meio de GLTFLoader e ferramentas de validação glTF.

---

# 12. WORKERS E PROCESSAMENTO ASSÍNCRONO

O navegador não pode ficar bloqueado durante a geração de organismos complexos.

Audite os Workers existentes.

Implemente melhorias onde necessário.

Priorize:

- Geometry Workers.
- Texture Workers.
- Baking Workers.
- LOD Workers.
- Mesh Processing Workers.

Utilize:

- Transferable ArrayBuffers.
- TypedArrays.
- OffscreenCanvas.
- Mensagens estruturadas.
- Progresso dos jobs.
- Cancelamento.
- Tratamento de erros.
- Controle de memória.

Evite copiar grandes buffers desnecessariamente entre threads.

Garanta que o gerenciamento de memória, incluindo recursos Three.js e instâncias WASM, seja correto.

O usuário deve conseguir continuar utilizando a interface enquanto um organismo complexo está sendo gerado.

---

# 13. DETERMINISMO E REPRODUÇÃO DE ASSETS

Esse recurso é essencial para um produto profissional.

Uma geração deve ser reproduzível.

Implemente ou melhore:

- Seed determinístico.
- Configuração serializável.
- Versionamento dos algoritmos.
- Versionamento dos presets.
- Reprodução exata quando tecnicamente possível.
- Identificação da versão do motor.
- Metadados de geração.
- Exportação da configuração da espécie.

Duas gerações com a mesma configuração e versão dos algoritmos devem produzir resultados equivalentes.

Não utilizar Math.random() sem controle em caminhos que precisam ser determinísticos.

---

# 14. ARQUITETURA RECOMENDADA

Avalie a arquitetura atual e evolua em direção a uma separação clara:

```text
src/
  engine/
    core/
    math/
    random/
    species/
    configuration/

  morphology/
    lsystems/
    space-colonization/
    phyllotaxis/
    growth-rules/

  generators/
    trees/
    shrubs/
    grasses/
    flowers/
    vines/
    succulents/
    cacti/
    ferns/
    fungi/

  organs/
    trunks/
    branches/
    roots/
    leaves/
    petals/
    sepals/
    stamens/
    fruits/
    seeds/

  geometry/
    tubular/
    parametric-surfaces/
    curves/
    uv/
    normals/
    topology/
    validation/

  materials/
    bark/
    leaf/
    petal/
    wood/
    organic/
    pbr/

  rendering/
    webgl/
    webgpu/
    shaders/
    wind/
    impostors/

  optimization/
    lod/
    instancing/
    mesh/
    textures/
    compression/

  baking/
    atlas/
    multiview/
    impostors/
    sprites/

  workers/
    geometry/
    materials/
    baking/
    optimization/

  exporters/
    gltf/
    obj/
    unity/
    unreal/
    godot/
```

Essa é uma arquitetura de referência, não uma ordem para reorganizar todo o repositório.

Preserve a organização atual sempre que ela já estiver adequada.

Não crie abstrações desnecessárias.

---

# 15. COMO AVALIAR E ESCOLHER NOVAS BIBLIOTECAS

Não instale todas as bibliotecas encontradas.

Antes de incorporar qualquer dependência, verifique:

1. Licença.
2. Manutenção.
3. Última versão publicada.
4. Histórico de releases.
5. Atividade do repositório.
6. Compatibilidade com TypeScript.
7. Compatibilidade com ESM.
8. Compatibilidade com navegadores.
9. Compatibilidade com a versão do Three.js.
10. Compatibilidade com Vite.
11. Dependências transitivas.
12. Tamanho de bundle.
13. Necessidade de WebAssembly.
14. Custo de memória.
15. Performance.
16. Qualidade dos resultados.
17. Possibilidade de integração parcial.
18. Existência de funcionalidades duplicadas no Flora Gen.

Bibliotecas que devem ser investigadas prioritariamente:

- EZ-Tree:
  https://github.com/dgreenheck/ez-tree

- vegetation:
  https://github.com/yomotsu/vegetation

- glTF Transform:
  https://gltf-transform.dev/

- Manifold-3D:
  https://github.com/elalish/manifold

- simplex-noise:
  https://github.com/jwagner/simplex-noise.js

- three-mesh-bvh:
  https://github.com/gkjohnson/three-mesh-bvh

- meshoptimizer:
  https://github.com/zeux/meshoptimizer

Também pesquise alternativas relevantes que não estejam nessa lista.

Para cada biblioteca, produza uma avaliação objetiva.

Classifique:

- Integrar integralmente.
- Integrar parcialmente.
- Utilizar como referência de implementação.
- Implementar algoritmo próprio.
- Não utilizar.

Justifique cada decisão.

Não adicione bibliotecas apenas porque são conhecidas ou possuem muitos recursos.

O critério é melhorar efetivamente o Flora Gen.

---

# 16. QUALIDADE VISUAL: O CRITÉRIO PRINCIPAL

Uma implementação não deve ser considerada bem-sucedida apenas porque compila.

O objetivo é obter melhorias visuais reais.

Para cada novo gerador, crie exemplos comparativos.

Utilize:

- Modelos existentes como baseline.
- Modelos produzidos com o algoritmo novo.
- Iluminação equivalente.
- Materiais equivalentes.
- Distância de câmera equivalente.
- Resolução equivalente.

Avalie:

- Silhueta.
- Naturalidade.
- Distribuição de elementos.
- Geometria.
- Materiais.
- UVs.
- Normais.
- Aparência em close-up.
- Aparência em distância.
- Diversidade entre seeds.

Crie uma galeria de testes visuais com exemplos de:

1. Carvalho.
2. Pinheiro.
3. Salgueiro.
4. Bétula.
5. Arbusto.
6. Samambaia.
7. Rosa.
8. Orquídea.
9. Girassol.
10. Margarida.
11. Cacto.
12. Trepadeira.

Não é necessário implementar todas as espécies imediatamente, mas o sistema deve provar que é capaz de representar morfologias variadas.

---

# 17. TESTES E BENCHMARKS

O projeto possui uma suíte de aproximadamente 283 testes declarados.

Preserve os testes existentes.

Não remova testes para facilitar a implementação.

Adicione testes para os novos sistemas.

## Testes matemáticos

- Curvas.
- Vetores.
- Matrizes.
- Transformações.
- Distribuições.
- Phyllotaxis.
- L-Systems.
- Space Colonization.
- Interseções.

## Testes geométricos

- Índices.
- Vértices.
- Normais.
- UVs.
- Tangentes.
- Degenerações.
- Topologia.
- Espessura.
- Bounding boxes.
- Determinismo.

## Testes de materiais

- Canais PBR.
- UV mapping.
- Texturas.
- Normal Maps.
- Alpha.
- Compatibilidade GLB.
- Round-trip.

## Testes de exportação

- GLB.
- glTF.
- OBJ.
- MTL.
- Texturas.
- Metadados.
- Reimportação.
- Integridade dos arquivos.

## Testes de performance

Meça antes e depois:

- Tempo de geração.
- Número de vértices.
- Número de triângulos.
- Draw calls.
- Memória de geometria.
- Memória de texturas.
- Tamanho do GLB.
- Tempo de baking.
- Tempo de exportação.
- Tempo de carregamento.

Não invente benchmarks.

Execute medições reproduzíveis e registre o ambiente de teste.

## Testes visuais

Amplie os testes Playwright para verificar:

- Console do navegador.
- Erros WebGL.
- Renderização.
- Materiais.
- Shaders.
- Responsividade.
- Geração de modelos.
- Exportação.

Mantenha testes de referência para detectar regressões visuais.

---

# 18. ESTRATÉGIA DE IMPLEMENTAÇÃO

Não tente reescrever todo o projeto em uma única operação.

Trabalhe em etapas independentes e verificáveis.

## FASE 1 — Auditoria e baseline

- Inspecionar repositório.
- Identificar arquitetura.
- Executar todos os testes existentes.
- Executar benchmarks.
- Registrar limitações.
- Identificar incompatibilidades.

Entregáveis:

- FLORA_GEN_TECHNICAL_AUDIT.md
- FLORA_GEN_BASELINE.md

## FASE 2 — Atualização da fundação gráfica

- Planejar migração Three.js.
- Atualizar APIs incompatíveis.
- Validar GLSL.
- Validar exportadores.
- Validar renderização.
- Validar shaders existentes.

Não começar os novos geradores antes de garantir a estabilidade da fundação.

## FASE 3 — Evolução da geometria botânica

- Desenvolver ou aprimorar Space Colonization.
- Desenvolver L-Systems.
- Desenvolver Phyllotaxis.
- Melhorar galhos.
- Melhorar troncos.
- Melhorar raízes.

## FASE 4 — Órgãos botânicos

Priorizar:

1. Leaf Generator.
2. Petal Generator.
3. Flower Generator.
4. Inflorescence Generator.
5. Vine Generator.
6. Outros geradores especializados.

## FASE 5 — Materiais

- Melhorar Bark.
- Melhorar Leaf.
- Melhorar Petal.
- Melhorar Wood.
- Melhorar Organic Materials.
- Incorporar ruídos e variações orgânicas.
- Melhorar baking.
- Garantir compatibilidade PBR.

## FASE 6 — Otimização

- Meshoptimizer.
- KTX2.
- LOD.
- Instancing.
- Impostores.
- Workers.
- Compressão.
- Perfis de exportação.

## FASE 7 — Exportação

- Integrar glTF Transform.
- Criar validação.
- Melhorar metadados.
- Criar adaptadores para Unity.
- Criar adaptadores para Unreal.
- Criar adaptadores para Godot.

## FASE 8 — Validação completa

- Executar testes.
- Executar benchmarks.
- Executar Playwright.
- Testar GLB.
- Testar reimportação.
- Comparar imagens.
- Documentar limitações restantes.

---

# 19. REGRAS OBRIGATÓRIAS DURANTE O DESENVOLVIMENTO

1. Não reconstruir o projeto do zero.
2. Não remover funcionalidades existentes sem justificativa técnica.
3. Não substituir Vanilla TypeScript por React, Vue ou outro framework.
4. Não introduzir dependências de Python ou Blender no motor.
5. Não adicionar serviços externos obrigatórios.
6. Não instalar bibliotecas sem avaliar compatibilidade e licença.
7. Não duplicar sistemas que já funcionam adequadamente.
8. Não implementar algoritmos superficiais apenas para marcar funcionalidades como concluídas.
9. Não comprometer a geração browser-native.
10. Não misturar dependências de Node.js com o núcleo executado no navegador.
11. Não comprometer determinismo.
12. Não aumentar draw calls desnecessariamente.
13. Não ignorar gerenciamento de memória.
14. Não eliminar testes existentes.
15. Não declarar um recurso como concluído apenas porque compila.
16. Não considerar a quantidade de polígonos como único indicador de qualidade.
17. Não fazer mudanças destrutivas em massa.
18. Não alterar contratos da API e MCP sem avaliar compatibilidade.
19. Preservar a exportação de projetos e assets existentes.
20. Documentar cada mudança arquitetural importante.

Sempre que uma mudança não tiver justificativa suficiente, não a implemente apenas por preferência pessoal.

---

# 20. COMO VOCÊ DEVE TOMAR DECISÕES

Adote a seguinte ordem de prioridade:

1. Qualidade visual.
2. Qualidade geométrica.
3. Diversidade botânica.
4. Compatibilidade browser.
5. Qualidade de exportação.
6. Performance.
7. Manutenibilidade.
8. Tamanho do bundle.
9. Facilidade de evolução.

Performance e qualidade não devem ser tratadas como objetivos incompatíveis.

O projeto precisa oferecer diferentes níveis de qualidade e exportação.

Sempre que possível, prefira:

- Algoritmos especializados.
- Geração baseada em parâmetros.
- TypedArrays.
- Processamento assíncrono.
- GPU para operações apropriadas.
- Reutilização de geometrias.
- Materiais compartilhados.
- Procedural generation determinística.

---

# 21. ENTREGÁVEIS FINAIS

Ao concluir o trabalho, produza:

## A. Relatório técnico

`docs/FLORA_GEN_TECHNICAL_AUDIT.md`

Análise completa do estado atual.

## B. Análise da stack

`docs/FLORA_GEN_STACK_RECOMMENDATIONS.md`

Para cada tecnologia:

- Versão identificada.
- Compatibilidade.
- Justificativa.
- Benefícios.
- Limitações.
- Licença.
- Impacto no bundle.
- Decisão de integração.

## C. Arquitetura futura

`docs/FLORA_GEN_ARCHITECTURE.md`

Documentação da arquitetura proposta e dos módulos existentes e novos.

## D. Roadmap

`docs/FLORA_GEN_ROADMAP.md`

Organizado por prioridade, dependências, complexidade e impacto esperado.

## E. Relatório de implementação

`docs/FLORA_GEN_IMPLEMENTATION_REPORT.md`

Inclua:

- Arquivos modificados.
- Arquivos criados.
- Dependências adicionadas.
- Dependências atualizadas.
- Funcionalidades implementadas.
- Testes executados.
- Resultados.
- Benchmarks.
- Problemas conhecidos.
- Limitações restantes.

## F. Código funcional

Implemente as melhorias aprovadas e justificadas.

O código precisa estar integrado ao projeto existente, e não apenas em exemplos isolados.

---

# 22. FORMATO DA ENTREGA E COMUNICAÇÃO

Não apresente apenas uma lista de recomendações.

Quero que você realmente trabalhe no projeto.

Siga esta ordem:

**Primeiro:** analise o repositório.

**Segundo:** apresente um diagnóstico técnico objetivo.

**Terceiro:** pesquise bibliotecas, algoritmos e suas versões atuais.

**Quarto:** determine o que deve ser mantido, atualizado, integrado e desenvolvido.

**Quinto:** elabore a estratégia de implementação.

**Sexto:** implemente as melhorias em etapas, com testes após cada etapa.

**Sétimo:** apresente um relatório final com os resultados reais.

Se encontrar um problema de compatibilidade, resolva ou documente a limitação.

Se uma biblioteca não for adequada, não a incorpore.

Se uma implementação própria existente for superior à alternativa encontrada, preserve-a.

Se houver risco de regressão, implemente a mudança isoladamente e valide antes de prosseguir.

Não declare funcionalidades como prontas sem evidências.

---

# 23. OBJETIVO FINAL DO PRODUTO

O Flora Gen deve evoluir para um motor profissional de geração procedural de flora 3D, capaz de produzir:

- Árvores realistas.
- Árvores estilizadas.
- Árvores de diferentes famílias botânicas.
- Arbustos.
- Plantas ornamentais.
- Flores complexas.
- Samambaias.
- Cactos.
- Suculentas.
- Trepadeiras.
- Gramíneas.
- Plantas aquáticas.
- Musgos.
- Fungos.
- Frutos.
- Raízes.
- Vegetação de ambientes variados.

Os resultados devem possuir:

- Geometria convincente.
- Silhuetas naturais.
- Materiais PBR de qualidade.
- Texturas detalhadas.
- UVs adequadas.
- Normais corretas.
- Variações naturais.
- Diversidade por seed.
- LODs.
- Otimização.
- Exportação profissional.

O mesmo sistema deverá conseguir produzir tanto assets leves destinados a jogos quanto modelos detalhados para visualização arquitetônica.

**VISÃO FINAL:**

Transformar o Flora Gen em uma plataforma browser-native de geração procedural de flora, com um núcleo geométrico e botânico independente da renderização, capaz de combinar algoritmos especializados, produzir organismos visualmente convincentes, processar materiais avançados e exportar assets prontos para os principais motores 3D.

Não queremos apenas mais opções de geração.

Queremos aumentar significativamente a qualidade, a diversidade, a naturalidade e a capacidade de produção do Flora Gen.