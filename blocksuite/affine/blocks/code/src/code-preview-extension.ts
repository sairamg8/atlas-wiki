import type { CodeBlockModel } from '@blocksuite/affine-model';
import { createIdentifier } from '@blocksuite/global/di';
import type { ExtensionType } from '@blocksuite/store';
import type { HTMLTemplateResult } from 'lit';

export type CodeBlockPreviewRenderer = (
  model: CodeBlockModel
) => HTMLTemplateResult | null;

/** Draws the code as an SVG file with dark lines, for a white background. */
export type CodeBlockSvgRenderer = (code: string) => Promise<string>;

export type CodeBlockPreviewContext = {
  renderer: CodeBlockPreviewRenderer;
  lang: string;
  /** Only diagrams have it: they can show their code below and be downloaded. */
  renderSvg?: CodeBlockSvgRenderer;
};

export const CodeBlockPreviewIdentifier =
  createIdentifier<CodeBlockPreviewContext>('CodeBlockPreview');

export function CodeBlockPreviewExtension(
  lang: string,
  renderer: CodeBlockPreviewRenderer,
  renderSvg?: CodeBlockSvgRenderer
): ExtensionType {
  return {
    setup: di => {
      di.addImpl(CodeBlockPreviewIdentifier(lang), {
        renderer,
        lang,
        renderSvg,
      });
    },
  };
}
