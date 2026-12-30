import type { PreviewRenderRequestMap, PreviewRenderResultMap } from './types';

type Render = (
  request: PreviewRenderRequestMap['mermaid']
) => Promise<PreviewRenderResultMap['mermaid']>;

/**
 * The native renderer draws in light colours on white, whatever theme it is
 * told. A line in the diagram's own language does choose the theme.
 */
export async function renderNativeMermaid(
  render: Render,
  request: PreviewRenderRequestMap['mermaid']
) {
  // A diagram that brings its own setup keeps it, on white.
  const hasSetup = /^\s*---|%%\{/.test(request.code);
  if (request.options?.theme !== 'dark' || hasSetup) return render(request);

  const code = `%%{init: {"theme": "dark"}}%%\n${request.code}`;
  const { svg } = await render({ ...request, code });
  return { svg: svg.replace(/background-color:\s*white;?/, '') };
}
