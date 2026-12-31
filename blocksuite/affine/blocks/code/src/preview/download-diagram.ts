import { convertToPng, downloadBlob } from '@blocksuite/affine-shared/utils';

export type DiagramFileType = 'svg' | 'png';

const PNG_SCALE = 2;
// A browser refuses to draw a canvas that is much larger than this.
const MAX_PNG_SIDE = 8192;

/** Gives the drawing a fixed size and white paper. Its own background is transparent. */
export function toStandaloneSvg(svg: string, type: DiagramFileType): string {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  const [x, y, width, height] = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (!(width > 0 && height > 0)) {
    throw new Error('The drawing has no size.');
  }

  const paper = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
  Object.entries({ x, y, width, height }).forEach(([name, value]) =>
    paper.setAttribute(name, String(value))
  );
  // An attribute would lose against the style sheet of the drawing.
  paper.setAttribute('style', 'fill: white; stroke: none');
  root.prepend(paper);

  const scale =
    type === 'png'
      ? Math.min(PNG_SCALE, MAX_PNG_SIDE / Math.max(width, height))
      : 1;
  root.setAttribute('width', String(width * scale));
  root.setAttribute('height', String(height * scale));
  // Mermaid limits its own width here.
  root.removeAttribute('style');

  return new XMLSerializer().serializeToString(root);
}

export async function downloadDiagram(
  svg: string,
  name: string,
  type: DiagramFileType
) {
  const svgBlob = new Blob([toStandaloneSvg(svg, type)], {
    type: 'image/svg+xml',
  });
  const blob = type === 'png' ? await convertToPng(svgBlob) : svgBlob;
  if (!blob) {
    throw new Error('The drawing could not be turned into a PNG picture.');
  }
  await downloadBlob(blob, `${name}.${type}`);
}
