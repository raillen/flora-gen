/**
 * In-studio "API 3D / 2.5D / Biomas & MCP" developer integration modal.
 * Lets users copy ready-to-use MCP configs (Streamable HTTP & local stdio),
 * REST cURL commands, CLI commands, and live-test /api/v1/generate (3D),
 * /api/v1/generate-25d (Game Sprites, Sprite Stacking, Impostor Atlas), and
 * /api/v1/generate-biome (full 3D botanical biomes) right from the studio.
 */

import { downloadBlob } from '../../export/download';
import { ENGINE_PRESET_CATALOG } from '../../export/engine-presets';
import { BIOME_PRESET_META, biomePresets } from '../../model/assets/biome-composer';
import { GAME_SPRITE_STYLE_CATALOG } from '../../model/assets/game-sprites';
import { IMPOSTOR_PRESET_CATALOG } from '../../model/assets/impostor';
import { SPRITE_STACK_PRESET_CATALOG } from '../../model/assets/spritestack';

type ConnectTabId = 'mcp' | 'rest' | 'cli' | 'openapi';
type PipelineMode = '3d' | 'game-sprites' | 'sprite-stack' | 'impostor' | 'biome' | 'engine-pack';
type Mode25d = 'game-sprites' | 'sprite-stack' | 'impostor';

interface DetectedStudioContext {
  readonly category: string;
  readonly species: string;
  readonly seed: string;
  readonly initialPipeline: PipelineMode;
}

interface PresetOption {
  readonly id: string;
  readonly label: string;
}

function detectCurrentStudioContext(): DetectedStudioContext {
  const params = new URLSearchParams(window.location.search);
  const props = params.get('props');
  const speciesParam = params.get('species');
  const variantParam = params.get('variant');
  const seedInput = document.querySelector<HTMLInputElement>('#tree-seed, #shrub-seed, #aquatic-seed, #prop-seed, #map-seed');
  const seed = seedInput?.value.trim() || 'AGENT-FLORA-001';

  if (props === 'composer') {
    return { category: 'composer', species: 'oak', seed, initialPipeline: 'biome' };
  }
  if (props === 'shrubs') {
    return { category: 'shrubs', species: variantParam || 'azalea', seed, initialPipeline: '3d' };
  }
  if (props === 'aquatic') {
    return { category: 'aquatic', species: variantParam || 'victoria', seed, initialPipeline: '3d' };
  }
  if (
    props === 'flowers'
    || props === 'grasses'
    || props === 'wild-flora'
    || props === 'vegetables'
    || props === 'fruits'
    || props === 'herbs'
    || props === 'vines'
    || props === 'produce'
  ) {
    const fallbackByCat: Record<string, string> = {
      flowers: 'sunflower',
      grasses: 'pampas',
      'wild-flora': 'fern',
      vegetables: 'tomato-plant',
      fruits: 'pomegranate',
      herbs: 'basil',
      vines: 'wisteria-vine',
      produce: 'produce-avocado',
    };
    const modelParam = params.get('model');
    return {
      category: props,
      species: modelParam || variantParam || fallbackByCat[props] || 'sunflower',
      seed,
      initialPipeline: '3d',
    };
  }
  return {
    category: 'trees',
    species: speciesParam || 'oak',
    seed,
    initialPipeline: '3d',
  };
}

function formatExtensionFor3dFormat(format: string): string {
  if (format === 'obj') return 'obj';
  if (format === 'obj-mtl-zip' || format === 'multi-lod-zip') return 'zip';
  if (format === 'manifest') return 'manifest.json';
  return 'glb';
}

function formatExtensionFor25dFormat(format: string): string {
  if (format === 'png') return 'png';
  if (format === 'manifest') return 'manifest.json';
  return 'zip';
}

function get25dPresetOptions(pipeline: Mode25d): readonly PresetOption[] {
  if (pipeline === 'game-sprites') {
    return GAME_SPRITE_STYLE_CATALOG.map(spec => ({ id: spec.id, label: spec.label }));
  }
  if (pipeline === 'sprite-stack') {
    return SPRITE_STACK_PRESET_CATALOG.map(spec => ({ id: spec.id, label: spec.label }));
  }
  return IMPOSTOR_PRESET_CATALOG.map(spec => ({ id: spec.id, label: spec.label }));
}

function default25dPresetFor(pipeline: Mode25d): string {
  if (pipeline === 'game-sprites') return 'isometric-2to1';
  if (pipeline === 'sprite-stack') return 'classic-25d-32';
  return 'hd2d-turntable-16';
}

async function copyTextWithFeedback(text: string, button: HTMLButtonElement): Promise<void> {
  const original = button.textContent ?? 'Copiar';
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copiado!';
    button.classList.add('is-copied');
  } catch {
    button.textContent = 'Selecione e copie';
  }
  window.setTimeout(() => {
    button.textContent = original;
    button.classList.remove('is-copied');
  }, 1600);
}

export function openAgentConnectModal(): void {
  const existing = document.getElementById('vc-agent-modal-backdrop');
  if (existing) {
    existing.hidden = false;
    return;
  }

  const detected = detectCurrentStudioContext();
  const origin = window.location.origin;

  const backdrop = document.createElement('div');
  backdrop.id = 'vc-agent-modal-backdrop';
  backdrop.className = 'vc-agent-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'vc-agent-modal-title');

  const modal = document.createElement('div');
  modal.className = 'vc-agent-modal';

  modal.innerHTML = `
    <div class="vc-agent-modal-head">
      <div class="vc-agent-modal-title-wrap">
        <i class="ph-bold ph-plugs-connected" aria-hidden="true"></i>
        <div>
          <h2 id="vc-agent-modal-title">API 3D / 2.5D / Biomas &amp; MCP</h2>
          <p class="vc-agent-modal-sub">Conecte code agents, pipelines de jogos ou scripts para gerar modelos 3D, lotes 2.5D e biomas completos headless.</p>
        </div>
      </div>
      <button type="button" class="vc-agent-modal-close" aria-label="Fechar janela API e MCP">
        <i class="ph-bold ph-x" aria-hidden="true"></i>
      </button>
    </div>

    <div class="vc-agent-pipeline-bar" role="group" aria-label="Pipeline de geração headless">
      <button type="button" class="vc-agent-pipeline-btn is-active" data-agent-pipeline="3d" aria-pressed="true">
        <i class="ph-bold ph-cube" aria-hidden="true"></i>
        <span>3D Mesh</span>
      </button>
      <button type="button" class="vc-agent-pipeline-btn" data-agent-pipeline="game-sprites" aria-pressed="false">
        <i class="ph-bold ph-film-strip" aria-hidden="true"></i>
        <span>Game Sprites</span>
      </button>
      <button type="button" class="vc-agent-pipeline-btn" data-agent-pipeline="sprite-stack" aria-pressed="false">
        <i class="ph-bold ph-stack" aria-hidden="true"></i>
        <span>Sprite Stack</span>
      </button>
      <button type="button" class="vc-agent-pipeline-btn" data-agent-pipeline="impostor" aria-pressed="false">
        <i class="ph-bold ph-squares-four" aria-hidden="true"></i>
        <span>Impostor</span>
      </button>
      <button type="button" class="vc-agent-pipeline-btn" data-agent-pipeline="biome" aria-pressed="false">
        <i class="ph-bold ph-map-trifold" aria-hidden="true"></i>
        <span>Bioma 3D</span>
      </button>
      <button type="button" class="vc-agent-pipeline-btn" data-agent-pipeline="engine-pack" aria-pressed="false">
        <i class="ph-bold ph-game-controller" aria-hidden="true"></i>
        <span>Engine Pack</span>
      </button>
    </div>

    <div class="vc-agent-config-bar">
      <label class="vc-agent-field" id="vc-agent-species-wrap">
        <span>Espécie / ID</span>
        <input type="text" id="vc-agent-species" autocomplete="off" />
      </label>
      <label class="vc-agent-field" id="vc-agent-biome-preset-wrap" hidden>
        <span>Bioma (Mapa)</span>
        <select id="vc-agent-biome-preset"></select>
      </label>
      <label class="vc-agent-field">
        <span>Seed</span>
        <input type="text" id="vc-agent-seed" autocomplete="off" />
      </label>
      <label class="vc-agent-field" id="vc-agent-lod-wrap">
        <span>LOD</span>
        <select id="vc-agent-lod">
          <option value="0">LOD 0 (Herói)</option>
          <option value="1" selected>LOD 1 (Game)</option>
          <option value="2">LOD 2 (Leve)</option>
        </select>
      </label>
      <label class="vc-agent-field" id="vc-agent-preset25d-wrap" hidden>
        <span id="vc-agent-preset25d-label">Estilo 2.5D</span>
        <select id="vc-agent-preset25d"></select>
      </label>
      <label class="vc-agent-field" id="vc-agent-format3d-wrap">
        <span>Formato 3D</span>
        <select id="vc-agent-format">
          <option value="glb" selected>GLB Binário (.glb)</option>
          <option value="multi-lod-zip">Multi-LOD 0/1/2 (.zip)</option>
          <option value="obj-mtl-zip">OBJ + MTL + Manifest (.zip)</option>
          <option value="obj">Wavefront OBJ (.obj)</option>
          <option value="manifest">Apenas Manifesto (.json)</option>
        </select>
      </label>
      <label class="vc-agent-field" id="vc-agent-format25d-wrap" hidden>
        <span>Saída 2.5D</span>
        <select id="vc-agent-format-25d">
          <option value="png" selected>Spritesheet / Atlas (.png)</option>
          <option value="zip">Pacote Completo + Preview (.zip)</option>
          <option value="manifest">Apenas Manifesto (.json)</option>
        </select>
      </label>
      <label class="vc-agent-field" id="vc-agent-format-biome-wrap" hidden>
        <span>Saída Bioma</span>
        <select id="vc-agent-format-biome">
          <option value="glb" selected>GLB 3D (.glb)</option>
          <option value="obj-mtl-zip">OBJ + MTL (.zip)</option>
          <option value="obj">Wavefront (.obj)</option>
          <option value="manifest">Manifesto (.json)</option>
        </select>
      </label>
      <label class="vc-agent-field" id="vc-agent-engine-wrap" hidden>
        <span>Engine Alvo</span>
        <select id="vc-agent-engine"></select>
      </label>
    </div>

    <div class="vc-agent-tabs" role="tablist" aria-label="Modos de integração">
      <button type="button" class="vc-agent-tab is-active" role="tab" aria-selected="true" data-agent-tab="mcp">MCP (Agentes)</button>
      <button type="button" class="vc-agent-tab" role="tab" aria-selected="false" data-agent-tab="rest">API REST / cURL</button>
      <button type="button" class="vc-agent-tab" role="tab" aria-selected="false" data-agent-tab="cli">CLI Local</button>
      <button type="button" class="vc-agent-tab" role="tab" aria-selected="false" data-agent-tab="openapi">OpenAPI &amp; Tools</button>
    </div>

    <div class="vc-agent-body">
      <section class="vc-agent-panel" data-agent-panel="mcp">
        <div class="vc-agent-block">
          <div class="vc-agent-block-head">
            <strong>MCP Remoto (Streamable HTTP — 18 tools 3D/2.5D/Biomas/Engines + 8 resources)</strong>
            <button type="button" class="vc-agent-copy-btn" data-copy-target="mcp-http">Copiar</button>
          </div>
          <pre class="vc-agent-code"><code id="vc-code-mcp-http"></code></pre>
        </div>
        <div class="vc-agent-block">
          <div class="vc-agent-block-head">
            <strong>MCP Local via stdio (salva .glb / .png / .zip direto na pasta do projeto)</strong>
            <button type="button" class="vc-agent-copy-btn" data-copy-target="mcp-stdio">Copiar</button>
          </div>
          <pre class="vc-agent-code"><code id="vc-code-mcp-stdio"></code></pre>
        </div>
      </section>

      <section class="vc-agent-panel" data-agent-panel="rest" hidden>
        <div class="vc-agent-block">
          <div class="vc-agent-block-head">
            <strong id="vc-agent-rest-heading">Download direto do binário via POST /api/v1/generate</strong>
            <button type="button" class="vc-agent-copy-btn" data-copy-target="rest-curl">Copiar</button>
          </div>
          <pre class="vc-agent-code"><code id="vc-code-rest-curl"></code></pre>
        </div>
        <div class="vc-agent-live-bar">
          <button type="button" class="vc-agent-run-btn" id="vc-agent-test-btn">
            <i class="ph-bold ph-play" aria-hidden="true"></i>
            <span id="vc-agent-test-btn-label">Testar API e baixar modelo 3D agora</span>
          </button>
          <span class="vc-agent-live-status" id="vc-agent-live-status">Pronto para testar a geração headless.</span>
        </div>
      </section>

      <section class="vc-agent-panel" data-agent-panel="cli" hidden>
        <div class="vc-agent-block">
          <div class="vc-agent-block-head">
            <strong id="vc-agent-cli-heading">Gerar arquivo 3D direto pelo terminal</strong>
            <button type="button" class="vc-agent-copy-btn" data-copy-target="cli-cmd">Copiar</button>
          </div>
          <pre class="vc-agent-code"><code id="vc-code-cli-cmd"></code></pre>
        </div>
        <div class="vc-agent-block">
          <div class="vc-agent-block-head">
            <strong>Explorar espécies, lotes 2.5D, biomas e schemas no terminal</strong>
            <button type="button" class="vc-agent-copy-btn" data-copy-target="cli-list">Copiar</button>
          </div>
          <pre class="vc-agent-code"><code id="vc-code-cli-list"></code></pre>
        </div>
      </section>

      <section class="vc-agent-panel" data-agent-panel="openapi" hidden>
        <div class="vc-agent-live-bar">
          <a class="vc-agent-link-btn" id="vc-agent-sdk-ts-link" download="flora-gen-client.ts">
            <i class="ph-bold ph-file-ts" aria-hidden="true"></i>
            <span>SDK TypeScript (.ts)</span>
          </a>
          <a class="vc-agent-link-btn" id="vc-agent-sdk-py-link" download="flora_gen_client.py">
            <i class="ph-bold ph-file-py" aria-hidden="true"></i>
            <span>SDK Python (.py)</span>
          </a>
          <a class="vc-agent-link-btn" id="vc-agent-openapi-link" target="_blank" rel="noopener noreferrer">
            <i class="ph-bold ph-file-code" aria-hidden="true"></i>
            <span>OpenAPI JSON</span>
          </a>
          <a class="vc-agent-link-btn" id="vc-agent-catalog-link" target="_blank" rel="noopener noreferrer">
            <i class="ph-bold ph-list-bullets" aria-hidden="true"></i>
            <span>Catálogo JSON</span>
          </a>
          <a class="vc-agent-link-btn" id="vc-agent-presets25d-link" target="_blank" rel="noopener noreferrer">
            <i class="ph-bold ph-stack" aria-hidden="true"></i>
            <span>Presets 2.5D</span>
          </a>
          <a class="vc-agent-link-btn" id="vc-agent-biomes-link" target="_blank" rel="noopener noreferrer">
            <i class="ph-bold ph-map-trifold" aria-hidden="true"></i>
            <span>Biomas JSON</span>
          </a>
          <a class="vc-agent-link-btn" id="vc-agent-engines-link" target="_blank" rel="noopener noreferrer">
            <i class="ph-bold ph-game-controller" aria-hidden="true"></i>
            <span>Engines JSON</span>
          </a>
        </div>
        <div class="vc-agent-block">
          <div class="vc-agent-block-head">
            <strong>SDKs Clientes Zero-Dependências (TypeScript &amp; Python)</strong>
            <button type="button" class="vc-agent-copy-btn" data-copy-target="sdk-quick">Copiar</button>
          </div>
          <pre class="vc-agent-code"><code id="vc-code-sdk-quick"></code></pre>
        </div>
        <div class="vc-agent-endpoints">
          <div class="vc-agent-ep-row"><code>GET /api/v1/catalog</code><span>Lista e filtra as 312 espécies &amp; frutos soltos em 11 categorias</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/presets</code><span>Lista as 16 receitas 3D prontas de vitrine</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/25d/presets</code><span>Lista 10 estilos Game Sprites, 5 Sprite Stacks e 5 Impostors</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/biomes</code><span>Lista os 4 biomas botânicos (Montar Mapa) e temas de solo</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/engines</code><span>Lista presets de exportação Godot 4, Unity e Unreal Engine 5</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/generate</code><span>Gera .glb, .obj, .obj+.mtl .zip, Multi-LOD .zip ou manifesto</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/generate-engine-pack</code><span>Gera pacote pronto (.zip) com GLBs + .tscn / .meta+C# / UE5 Python</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/generate-25d</code><span>Renderiza Game Sprites, Sprite Stacking e Impostor Atlas (.png/.zip)</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/batch-25d</code><span>Gera lote de até 6 espécies 2.5D em um único .zip com manifesto</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/generate-biome</code><span>Compõe cena 3D multi-espécies com solo e colisores world-space</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/biomes/share</code><span>Gera link curto compartilhável (?props=composer&amp;biome=fgb1_...)</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/jobs</code><span>Enfileira geração assíncrona com callback HTTPS assinado (HMAC)</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/jobs/:id</code><span>Consulta status do job, entrega do webhook e link de download</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/sdk/typescript</code><span>Baixa SDK cliente TypeScript ESM zero-dependências (.ts)</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/sdk/python</code><span>Baixa SDK cliente Python 3 stdlib (pronto para Blender/CI)</span></div>
          <div class="vc-agent-ep-row"><code>POST /api/v1/batch</code><span>Gera até 8 modelos 3D em um único .zip</span></div>
          <div class="vc-agent-ep-row"><code>POST /mcp</code><span>Servidor MCP 2025-03-26 (18 tools e 8 resources)</span></div>
          <div class="vc-agent-ep-row"><code>GET /api/v1/openapi.json</code><span>Especificação OpenAPI 3.1 completa (v1.8.0)</span></div>
        </div>
      </section>
    </div>
  `;

  backdrop.append(modal);
  document.body.append(backdrop);

  const speciesWrap = modal.querySelector<HTMLElement>('#vc-agent-species-wrap')!;
  const speciesInput = modal.querySelector<HTMLInputElement>('#vc-agent-species')!;
  const biomePresetWrap = modal.querySelector<HTMLElement>('#vc-agent-biome-preset-wrap')!;
  const biomePresetSelect = modal.querySelector<HTMLSelectElement>('#vc-agent-biome-preset')!;
  const seedInput = modal.querySelector<HTMLInputElement>('#vc-agent-seed')!;
  const lodWrap = modal.querySelector<HTMLElement>('#vc-agent-lod-wrap')!;
  const lodSelect = modal.querySelector<HTMLSelectElement>('#vc-agent-lod')!;
  const preset25dWrap = modal.querySelector<HTMLElement>('#vc-agent-preset25d-wrap')!;
  const preset25dLabel = modal.querySelector<HTMLElement>('#vc-agent-preset25d-label')!;
  const preset25dSelect = modal.querySelector<HTMLSelectElement>('#vc-agent-preset25d')!;
  const format3dWrap = modal.querySelector<HTMLElement>('#vc-agent-format3d-wrap')!;
  const formatSelect = modal.querySelector<HTMLSelectElement>('#vc-agent-format')!;
  const format25dWrap = modal.querySelector<HTMLElement>('#vc-agent-format25d-wrap')!;
  const format25dSelect = modal.querySelector<HTMLSelectElement>('#vc-agent-format-25d')!;
  const formatBiomeWrap = modal.querySelector<HTMLElement>('#vc-agent-format-biome-wrap')!;
  const formatBiomeSelect = modal.querySelector<HTMLSelectElement>('#vc-agent-format-biome')!;
  const engineWrap = modal.querySelector<HTMLElement>('#vc-agent-engine-wrap')!;
  const engineSelect = modal.querySelector<HTMLSelectElement>('#vc-agent-engine')!;

  const restHeading = modal.querySelector<HTMLElement>('#vc-agent-rest-heading')!;
  const cliHeading = modal.querySelector<HTMLElement>('#vc-agent-cli-heading')!;
  const testBtn = modal.querySelector<HTMLButtonElement>('#vc-agent-test-btn')!;
  const testBtnLabel = modal.querySelector<HTMLElement>('#vc-agent-test-btn-label')!;
  const liveStatus = modal.querySelector<HTMLElement>('#vc-agent-live-status')!;

  for (const id of biomePresets) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = BIOME_PRESET_META[id].name;
    if (id === 'flower-garden') opt.selected = true;
    biomePresetSelect.append(opt);
  }

  for (const preset of ENGINE_PRESET_CATALOG) {
    const opt = document.createElement('option');
    opt.value = preset.id;
    opt.textContent = `${preset.label} (${preset.engineVersion})`;
    if (preset.id === 'godot4') opt.selected = true;
    engineSelect.append(opt);
  }

  speciesInput.value = detected.species;
  seedInput.value = detected.seed;

  const sdkTsLink = modal.querySelector<HTMLAnchorElement>('#vc-agent-sdk-ts-link')!;
  const sdkPyLink = modal.querySelector<HTMLAnchorElement>('#vc-agent-sdk-py-link')!;
  const openApiLink = modal.querySelector<HTMLAnchorElement>('#vc-agent-openapi-link')!;
  const catalogLink = modal.querySelector<HTMLAnchorElement>('#vc-agent-catalog-link')!;
  const presets25dLink = modal.querySelector<HTMLAnchorElement>('#vc-agent-presets25d-link')!;
  const biomesLink = modal.querySelector<HTMLAnchorElement>('#vc-agent-biomes-link')!;
  const enginesLink = modal.querySelector<HTMLAnchorElement>('#vc-agent-engines-link')!;
  sdkTsLink.href = `${origin}/api/v1/sdk/typescript`;
  sdkPyLink.href = `${origin}/api/v1/sdk/python`;
  openApiLink.href = `${origin}/api/v1/openapi.json`;
  catalogLink.href = `${origin}/api/v1/catalog`;
  presets25dLink.href = `${origin}/api/v1/25d/presets`;
  biomesLink.href = `${origin}/api/v1/biomes`;
  enginesLink.href = `${origin}/api/v1/engines`;

  const codeEls = {
    'mcp-http': modal.querySelector<HTMLElement>('#vc-code-mcp-http')!,
    'mcp-stdio': modal.querySelector<HTMLElement>('#vc-code-mcp-stdio')!,
    'rest-curl': modal.querySelector<HTMLElement>('#vc-code-rest-curl')!,
    'cli-cmd': modal.querySelector<HTMLElement>('#vc-code-cli-cmd')!,
    'cli-list': modal.querySelector<HTMLElement>('#vc-code-cli-list')!,
    'sdk-quick': modal.querySelector<HTMLElement>('#vc-code-sdk-quick')!,
  };

  let activePipeline: PipelineMode = detected.initialPipeline;
  const selectedPresetByMode: Record<Mode25d, string> = {
    'game-sprites': default25dPresetFor('game-sprites'),
    'sprite-stack': default25dPresetFor('sprite-stack'),
    impostor: default25dPresetFor('impostor'),
  };

  function populatePresetSelect(mode: Mode25d): void {
    preset25dSelect.replaceChildren();
    const options = get25dPresetOptions(mode);
    const chosen = selectedPresetByMode[mode];
    for (const opt of options) {
      const el = document.createElement('option');
      el.value = opt.id;
      el.textContent = opt.label;
      if (opt.id === chosen) el.selected = true;
      preset25dSelect.append(el);
    }
    preset25dLabel.textContent = mode === 'game-sprites' ? 'Estilo de Câmera' : 'Preset 2.5D';
  }

  function build25dRequestPayload(
    mode: Mode25d,
    species: string,
    seed: string,
    outputFormat: string,
    includeJsonMode: boolean,
  ): Record<string, unknown> {
    const presetOrStyle = preset25dSelect.value || selectedPresetByMode[mode];
    const base: Record<string, unknown> = {
      mode,
      species,
      seed,
      lod: 1,
      outputFormat,
      ...(includeJsonMode ? { responseMode: 'json' } : {}),
    };

    if (mode === 'game-sprites') {
      return {
        ...base,
        styleId: presetOrStyle,
        directions: 4,
        animFrames: 4,
        frameResolution: 96,
      };
    }
    if (mode === 'sprite-stack') {
      return {
        ...base,
        preset: presetOrStyle,
      };
    }
    return {
      ...base,
      preset: presetOrStyle,
      gridCols: 4,
      gridRows: 4,
      frameResolution: 96,
    };
  }

  function updateSnippets(): void {
    const species = speciesInput.value.trim() || 'oak';
    const seed = seedInput.value.trim() || 'AGENT-FLORA-001';
    const safeSpecies = species.replace(/[^a-z0-9-_]+/gi, '-');

    codeEls['mcp-http'].textContent = JSON.stringify(
      {
        mcpServers: {
          'flora-gen': {
            url: `${origin}/mcp`,
          },
        },
      },
      null,
      2,
    );

    codeEls['mcp-stdio'].textContent = JSON.stringify(
      {
        mcpServers: {
          'flora-gen-local': {
            command: 'npm',
            args: ['run', 'mcp'],
          },
        },
      },
      null,
      2,
    );

    codeEls['cli-list'].textContent =
      `npm run cli -- list --category trees\n`
      + `npm run cli -- presets-25d\n`
      + `npm run cli -- biomes && npm run cli -- engines\n`
      + `npm run cli -- engine-pack --engine godot4 --species ${species} -o assets/${safeSpecies}-godot4.zip\n`
      + `npm run cli -- sdk ts -o flora-gen-client.ts && npm run cli -- sdk py -o flora_gen_client.py`;

    codeEls['sdk-quick'].textContent =
      `// TypeScript (Node 20+ / Browser)\n`
      + `const flora = new FloraGenClient({ baseUrl: "${origin}" });\n`
      + `const pack = await flora.generateEnginePack({ engine: "godot4", species: "${species}" });\n\n`
      + `# Python 3 (stdlib — Blender / Unreal / CI)\n`
      + `flora = FloraGenClient("${origin}")\n`
      + `flora.save_engine_pack("unreal5", "${species}", "${safeSpecies}-ue5.zip")`;

    if (activePipeline === '3d') {
      const lod = Number(lodSelect.value) || 0;
      const format = formatSelect.value || 'glb';
      const ext = formatExtensionFor3dFormat(format);
      const outFile = `flora-${safeSpecies}.${ext}`;
      const requestBody = JSON.stringify({ species, seed, lod, format });

      restHeading.textContent = 'Download direto do binário via POST /api/v1/generate';
      cliHeading.textContent = 'Gerar arquivo 3D direto pelo terminal';
      testBtnLabel.textContent = 'Testar API e baixar modelo 3D agora';

      codeEls['rest-curl'].textContent =
        `curl -X POST "${origin}/api/v1/generate" \\\n`
        + `  -H "Content-Type: application/json" \\\n`
        + `  -d '${requestBody}' \\\n`
        + `  -o "${outFile}"`;

      codeEls['cli-cmd'].textContent =
        `npm run cli -- build --species ${species} --seed ${seed} --lod ${lod} --format ${format} -o assets/${outFile}`;
      return;
    }

    if (activePipeline === 'engine-pack') {
      const engine = engineSelect.value || 'godot4';
      const lod = Number(lodSelect.value) || 0;
      const outFile = `flora-${safeSpecies}-${engine}.zip`;
      const requestBody = JSON.stringify({ engine, species, seed, lod, includeMultiLod: true });

      restHeading.textContent = `Download direto do pacote ${engine.toUpperCase()} via POST /api/v1/generate-engine-pack`;
      cliHeading.textContent = `Gerar pacote pronto para ${engine.toUpperCase()} pelo terminal`;
      testBtnLabel.textContent = 'Testar API e baixar Engine Pack (.zip)';

      codeEls['rest-curl'].textContent =
        `curl -X POST "${origin}/api/v1/generate-engine-pack" \\\n`
        + `  -H "Content-Type: application/json" \\\n`
        + `  -d '${requestBody}' \\\n`
        + `  -o "${outFile}"`;

      codeEls['cli-cmd'].textContent =
        `npm run cli -- engine-pack --engine ${engine} --species ${species} --seed ${seed} -o assets/${outFile}`;
      return;
    }

    if (activePipeline === 'biome') {
      const preset = biomePresetSelect.value || 'flower-garden';
      const lod = Number(lodSelect.value) || 2;
      const format = formatBiomeSelect.value || 'glb';
      const ext = formatExtensionFor3dFormat(format);
      const outFile = `flora-biome-${preset}.${ext}`;
      const requestBody = JSON.stringify({ preset, seed, lod, density: 0.55, format });

      restHeading.textContent = 'Download direto do bioma 3D via POST /api/v1/generate-biome';
      cliHeading.textContent = 'Gerar cena de bioma 3D completa pelo terminal';
      testBtnLabel.textContent = 'Testar API e baixar Bioma 3D agora';

      codeEls['rest-curl'].textContent =
        `curl -X POST "${origin}/api/v1/generate-biome" \\\n`
        + `  -H "Content-Type: application/json" \\\n`
        + `  -d '${requestBody}' \\\n`
        + `  -o "${outFile}"`;

      codeEls['cli-cmd'].textContent =
        `npm run cli -- biome --preset ${preset} --seed ${seed} --lod ${lod} --density 0.55 --format ${format} -o assets/${outFile}`;
      return;
    }

    const outFormat = format25dSelect.value || 'png';
    const ext = formatExtensionFor25dFormat(outFormat);
    const outFile = `flora-${safeSpecies}-${activePipeline}.${ext}`;
    const presetVal = preset25dSelect.value || selectedPresetByMode[activePipeline];
    const requestBody = JSON.stringify(build25dRequestPayload(activePipeline, species, seed, outFormat, false));

    restHeading.textContent = 'Download direto 2.5D via POST /api/v1/generate-25d';
    cliHeading.textContent = 'Renderizar ativo 2.5D headless pelo terminal';
    testBtnLabel.textContent = 'Testar API e baixar 2.5D agora';

    codeEls['rest-curl'].textContent =
      `curl -X POST "${origin}/api/v1/generate-25d" \\\n`
      + `  -H "Content-Type: application/json" \\\n`
      + `  -d '${requestBody}' \\\n`
      + `  -o "${outFile}"`;

    if (activePipeline === 'game-sprites') {
      codeEls['cli-cmd'].textContent =
        `npm run cli -- sprites --species ${species} --seed ${seed} --style-id ${presetVal} --directions 4 --frames 4 --res 96 --out-format ${outFormat} -o assets/${outFile}`;
    } else if (activePipeline === 'sprite-stack') {
      codeEls['cli-cmd'].textContent =
        `npm run cli -- stack --species ${species} --seed ${seed} --preset ${presetVal} --out-format ${outFormat} -o assets/${outFile}`;
    } else {
      codeEls['cli-cmd'].textContent =
        `npm run cli -- impostor --species ${species} --seed ${seed} --preset ${presetVal} --cols 4 --rows 4 --res 96 --out-format ${outFormat} -o assets/${outFile}`;
    }
  }

  const pipelineBtns = Array.from(modal.querySelectorAll<HTMLButtonElement>('[data-agent-pipeline]'));
  function setPipeline(next: PipelineMode): void {
    activePipeline = next;
    for (const btn of pipelineBtns) {
      const active = btn.dataset.agentPipeline === next;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    const is3d = next === '3d';
    const isBiome = next === 'biome';
    const isEnginePack = next === 'engine-pack';
    const is25d = !is3d && !isBiome && !isEnginePack;

    speciesWrap.hidden = isBiome;
    biomePresetWrap.hidden = !isBiome;
    lodWrap.hidden = is25d;
    preset25dWrap.hidden = !is25d;
    format3dWrap.hidden = !is3d;
    format25dWrap.hidden = !is25d;
    formatBiomeWrap.hidden = !isBiome;
    engineWrap.hidden = !isEnginePack;

    if (isBiome) {
      lodSelect.value = '2';
    }
    if (is25d) {
      populatePresetSelect(next);
    }
    liveStatus.textContent = is3d
      ? 'Pronto para testar a geração headless 3D.'
      : isBiome
        ? 'Pronto para compor e baixar um bioma 3D multi-espécies no servidor.'
        : isEnginePack
          ? 'Pronto para empacotar GLBs + cena/importer nativo para Godot 4, Unity ou Unreal 5.'
          : 'Pronto para renderizar sprites/atlas 2.5D headless no servidor.';
    updateSnippets();
  }

  for (const btn of pipelineBtns) {
    btn.addEventListener('click', () => {
      setPipeline((btn.dataset.agentPipeline as PipelineMode) || '3d');
    });
  }

  preset25dSelect.addEventListener('change', () => {
    if (activePipeline === 'game-sprites' || activePipeline === 'sprite-stack' || activePipeline === 'impostor') {
      selectedPresetByMode[activePipeline] = preset25dSelect.value;
    }
    updateSnippets();
  });

  setPipeline(detected.initialPipeline);
  for (const el of [speciesInput, biomePresetSelect, seedInput, lodSelect, formatSelect, format25dSelect, formatBiomeSelect, engineSelect]) {
    el.addEventListener('input', updateSnippets);
    el.addEventListener('change', updateSnippets);
  }

  // Tab switching
  const tabs = Array.from(modal.querySelectorAll<HTMLButtonElement>('[data-agent-tab]'));
  const panels = Array.from(modal.querySelectorAll<HTMLElement>('[data-agent-panel]'));
  function setTab(next: ConnectTabId): void {
    for (const tab of tabs) {
      const active = tab.dataset.agentTab === next;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    }
    for (const panel of panels) {
      panel.hidden = panel.dataset.agentPanel !== next;
    }
  }
  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      setTab((tab.dataset.agentTab as ConnectTabId) || 'mcp');
    });
  }

  // Copy buttons
  for (const btn of modal.querySelectorAll<HTMLButtonElement>('[data-copy-target]')) {
    btn.addEventListener('click', () => {
      const key = btn.dataset.copyTarget as keyof typeof codeEls;
      const text = codeEls[key]?.textContent ?? '';
      void copyTextWithFeedback(text, btn);
    });
  }

  // Live API test & download button (supports 3D, 2.5D, and Biome 3D routes)
  testBtn.addEventListener('click', () => {
    void (async () => {
      testBtn.disabled = true;
      const species = speciesInput.value.trim() || 'oak';
      const seed = seedInput.value.trim() || 'AGENT-FLORA-001';
      const currentPipeline = activePipeline;

      liveStatus.textContent =
        currentPipeline === '3d'
          ? 'Gerando modelo 3D via POST /api/v1/generate...'
          : currentPipeline === 'biome'
            ? 'Compondo bioma 3D via POST /api/v1/generate-biome...'
            : currentPipeline === 'engine-pack'
              ? 'Empacotando Engine Pack (.zip) via POST /api/v1/generate-engine-pack...'
              : 'Renderizando 2.5D headless via POST /api/v1/generate-25d...';

      try {
        const endpoint =
          currentPipeline === '3d'
            ? '/api/v1/generate'
            : currentPipeline === 'biome'
              ? '/api/v1/generate-biome'
              : currentPipeline === 'engine-pack'
                ? '/api/v1/generate-engine-pack'
                : '/api/v1/generate-25d';

        const payload =
          currentPipeline === '3d'
            ? {
                species,
                seed,
                lod: Number(lodSelect.value) || 0,
                format: formatSelect.value || 'glb',
                responseMode: 'json',
              }
            : currentPipeline === 'biome'
              ? {
                  preset: biomePresetSelect.value || 'flower-garden',
                  seed,
                  lod: Number(lodSelect.value) || 2,
                  density: 0.55,
                  format: formatBiomeSelect.value || 'glb',
                  responseMode: 'json',
                }
              : currentPipeline === 'engine-pack'
                ? {
                    engine: engineSelect.value || 'godot4',
                    species,
                    seed,
                    lod: Number(lodSelect.value) || 0,
                    includeMultiLod: true,
                    responseMode: 'json',
                  }
                : build25dRequestPayload(currentPipeline, species, seed, format25dSelect.value || 'png', true);

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json()) as {
          error?: string;
          filename?: string;
          byteLength?: number;
          generationTimeMs?: number;
          downloadPath?: string;
          sheetWidth?: number;
          sheetHeight?: number;
          frameCount?: number;
          plantCount?: number;
          triangles?: number;
          trianglesLod0?: number;
          colliderCount?: number;
          engineLabel?: string;
          entryNames?: readonly string[];
          manifest?: { geometry?: { triangles?: number } };
        };
        if (!res.ok || !data.downloadPath || !data.filename) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        const binRes = await fetch(data.downloadPath);
        if (!binRes.ok) {
          throw new Error(`Falha ao baixar artefato (${binRes.status}).`);
        }
        const blob = await binRes.blob();
        downloadBlob(data.filename, blob);
        const kb = Math.max(1, Math.round((data.byteLength ?? blob.size) / 1024));
        if (currentPipeline === '3d') {
          const tris = data.manifest?.geometry?.triangles?.toLocaleString('pt-BR') ?? '—';
          liveStatus.textContent = `Baixado: ${data.filename} (${kb} KB · ${tris} tris · ${data.generationTimeMs ?? 0} ms).`;
        } else if (currentPipeline === 'biome') {
          const plants = data.plantCount ?? 0;
          const tris = data.triangles?.toLocaleString('pt-BR') ?? '—';
          const colls = data.colliderCount ?? 0;
          liveStatus.textContent = `Baixado: ${data.filename} (${kb} KB · ${plants} plantas · ${tris} tris · ${colls} cápsulas · ${data.generationTimeMs ?? 0} ms).`;
        } else if (currentPipeline === 'engine-pack') {
          const files = data.entryNames?.length ?? 0;
          const colls = data.colliderCount ?? 0;
          liveStatus.textContent = `Baixado (${data.engineLabel ?? 'Engine'}): ${data.filename} (${kb} KB · ${files} arquivos · ${colls} cápsulas · ${data.generationTimeMs ?? 0} ms).`;
        } else {
          const dims =
            typeof data.sheetWidth === 'number' && typeof data.sheetHeight === 'number'
              ? `${data.sheetWidth}×${data.sheetHeight} px`
              : '—';
          const frames = typeof data.frameCount === 'number' ? `${data.frameCount} quadros` : '—';
          liveStatus.textContent = `Baixado: ${data.filename} (${kb} KB · ${dims} · ${frames} · ${data.generationTimeMs ?? 0} ms).`;
        }
      } catch (err) {
        liveStatus.textContent = `Erro: ${err instanceof Error ? err.message : 'Falha na requisição.'}`;
      } finally {
        testBtn.disabled = false;
      }
    })();
  });

  // Close handlers
  function closeModal(): void {
    backdrop.remove();
    document.removeEventListener('keydown', onKeyDown);
  }
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') closeModal();
  }
  modal.querySelector<HTMLButtonElement>('.vc-agent-modal-close')?.addEventListener('click', closeModal);
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', onKeyDown);
}
