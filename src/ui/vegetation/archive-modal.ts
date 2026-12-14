export interface ArchiveModalOptions {
  onExportGlb: () => void;
  onExportObj: () => void;
  onExportJson: () => void;
  onExportHtml: () => void;
  onOpenMaterialStudio: () => void;
  onDownloadAllMaterialsZip: () => void;
  onImportJsonText: (text: string) => void;
  onTriggerImportFile: () => void;
}

export interface ArchiveModalController {
  open(): void;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

export function createArchiveModal(options: ArchiveModalOptions): ArchiveModalController {
  const backdrop = document.createElement('div');
  backdrop.className = 'flora-modal-backdrop';
  backdrop.hidden = true;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-labelledby', 'archive-modal-title');

  backdrop.innerHTML = `
    <div class="flora-modal flora-archive-modal">
      <header class="flora-modal-header">
        <div>
          <p class="flora-modal-eyebrow">CENTRAL DE ARQUIVOS</p>
          <h2 id="archive-modal-title">Arquivo e Exportação</h2>
          <p class="flora-modal-subtitle">Exporte malhas 3D, pacote completo de texturas PBR ou importe uma receita JSON salva.</p>
        </div>
        <button type="button" class="flora-icon-close" data-ar-close aria-label="Fechar central de arquivos">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg>
        </button>
      </header>

      <div class="flora-ar-body">
        <section class="flora-ar-section">
          <h3>Exportar modelo e materiais</h3>
          <div class="flora-ar-grid">
            <button type="button" class="flora-ar-card" data-ar-action="glb">
              <span class="flora-ar-icon">GLB</span>
              <strong>GLB 2.0 (Recomendado)</strong>
              <small>Geometria, materiais PBR e texturas embutidas para Blender, Unity, Godot e Unreal.</small>
            </button>
            <button type="button" class="flora-ar-card" data-ar-action="zip">
              <span class="flora-ar-icon flora-ar-icon-teal">ZIP</span>
              <strong>Todos os Materiais PBR (.zip)</strong>
              <small>Albedo, Normal, Roughness, AO e Height de cada material em pastas organizadas.</small>
            </button>
            <button type="button" class="flora-ar-card" data-ar-action="obj">
              <span class="flora-ar-icon">OBJ</span>
              <strong>Wavefront OBJ + MTL (.zip)</strong>
              <small>Pacote com malha .obj, materiais .mtl e manifesto LOD/colisão para Blender e CAD.</small>
            </button>
            <button type="button" class="flora-ar-card" data-ar-action="html">
              <span class="flora-ar-icon">HTML</span>
              <strong>Viewer 3D Interativo (.html)</strong>
              <small>Apresentação autônoma que abre offline em qualquer navegador.</small>
            </button>
            <button type="button" class="flora-ar-card" data-ar-action="json">
              <span class="flora-ar-icon">JSON</span>
              <strong>Salvar Receita (.json)</strong>
              <small>Salva seed, parâmetros e estilo para reproduzir exatamente o mesmo modelo.</small>
            </button>
            <button type="button" class="flora-ar-card" data-ar-action="studio">
              <span class="flora-ar-icon flora-ar-icon-amber">PBR</span>
              <strong>Abrir Estúdio de Materiais</strong>
              <small>Inspecione mapas, envie texturas próprias e ajuste rugosidade e relevo.</small>
            </button>
          </div>
        </section>

        <section class="flora-ar-section">
          <div class="flora-ar-import-head">
            <h3>Importar receita JSON</h3>
            <button type="button" class="flora-btn-secondary" data-ar-action="import-file">Carregar arquivo .json</button>
          </div>
          <textarea
            class="flora-ar-textarea"
            data-ar-json-input
            rows="4"
            placeholder='Cole aqui o JSON de uma receita do Flora Gen (ex: {"generatorId": "deciduous-tree", ...})'
          ></textarea>
          <div class="flora-ar-import-footer">
            <span class="flora-ar-hint">Se a receita for inválida, o modelo atual permanece intacto.</span>
            <button type="button" class="flora-btn-primary" data-ar-apply-json>Aplicar receita JSON</button>
          </div>
        </section>
      </div>
    </div>
  `;

  document.body.appendChild(backdrop);

  const textarea = backdrop.querySelector<HTMLTextAreaElement>('[data-ar-json-input]')!;

  function close(): void {
    backdrop.hidden = true;
  }

  for (const button of backdrop.querySelectorAll<HTMLButtonElement>('[data-ar-close]')) {
    button.addEventListener('click', close);
  }
  backdrop.addEventListener('click', event => {
    if (event.target === backdrop) close();
  });

  backdrop.addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-ar-action]');
    if (!button) return;
    const action = button.dataset.arAction;
    if (action === 'glb') {
      options.onExportGlb();
      close();
    } else if (action === 'obj') {
      options.onExportObj();
      close();
    } else if (action === 'json') {
      options.onExportJson();
      close();
    } else if (action === 'html') {
      options.onExportHtml();
      close();
    } else if (action === 'zip') {
      options.onDownloadAllMaterialsZip();
      close();
    } else if (action === 'studio') {
      close();
      options.onOpenMaterialStudio();
    } else if (action === 'import-file') {
      options.onTriggerImportFile();
      close();
    }
  });

  backdrop.querySelector<HTMLButtonElement>('[data-ar-apply-json]')?.addEventListener('click', () => {
    const raw = textarea.value.trim();
    if (!raw) return;
    options.onImportJsonText(raw);
    textarea.value = '';
    close();
  });

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!backdrop.hidden && event.key === 'Escape') close();
  };
  window.addEventListener('keydown', handleKeyDown);

  return {
    open() {
      backdrop.hidden = false;
    },
    close,
    isOpen: () => !backdrop.hidden,
    dispose() {
      window.removeEventListener('keydown', handleKeyDown);
      backdrop.remove();
    },
  };
}
