export function requireDrawingContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('O navegador não disponibilizou o contexto de desenho 2D.');
  return context;
}
