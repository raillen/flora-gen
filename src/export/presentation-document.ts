export interface AssetPresentationSnapshot {
  title: string;
  glb: string;
  triangles: number;
  meshes: number;
}

export function encodeArrayBufferBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

export function serializePresentationDocument(
  snapshot: AssetPresentationSnapshot,
  viewerScript: string,
  viewerStyles: string,
): string {
  const title = escapeHtml(snapshot.title);
  const data = JSON.stringify(snapshot).replaceAll('<', '\\u003c');
  const script = viewerScript.replace(/<\/script/gi, '<\\/script');
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${title} · Flora Gen</title>
  <style>${viewerStyles}</style>
</head>
<body>
  <main id="presentation-stage">
    <canvas id="presentation-canvas" tabindex="0" aria-label="Modelo 3D" aria-describedby="presentation-instructions"></canvas>
    <p id="presentation-instructions" class="invisible-description">Arraste para orbitar. Use a roda para aproximar, Shift e arraste para deslocar e os botões para reenquadrar ou girar.</p>
    <header class="presentation-title">
      <h1>${title}</h1>
      <p><strong id="presentation-triangles">${snapshot.triangles.toLocaleString('pt-BR')}</strong> triângulos · <strong id="presentation-meshes">${snapshot.meshes.toLocaleString('pt-BR')}</strong> meshes</p>
    </header>
    <div class="presentation-brand">Flora Gen</div>
    <div class="presentation-kit" role="group" aria-label="Controles da câmera">
      <button type="button" data-action="zoom-in" aria-label="Aproximar" title="Aproximar">+</button>
      <button type="button" data-action="zoom-out" aria-label="Afastar" title="Afastar">−</button>
      <button type="button" data-action="frame">Reenquadrar</button>
      <button type="button" data-action="rotate" aria-pressed="false">Girar</button>
      <button type="button" data-action="grid" aria-pressed="true">Grade</button>
      <button type="button" data-action="wireframe" aria-pressed="false">Wireframe</button>
      <button type="button" data-action="night" aria-pressed="false">Noite</button>
    </div>
    <p id="presentation-error" class="presentation-error" role="alert" hidden>O visualizador 3D precisa de um navegador com WebGL disponível.</p>
    <noscript><p class="presentation-error">Ative JavaScript para abrir o modelo 3D.</p></noscript>
  </main>
  <script>${script}\nFloraPresentation.startPresentation(${data});</script>
</body>
</html>`;
}

function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}
