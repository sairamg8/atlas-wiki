import { InlineDeltaToHtmlAdapterExtension } from '@blocksuite/affine-shared/adapters';

export const latexDeltaToHtmlAdapterMatcher = InlineDeltaToHtmlAdapterExtension(
  {
    name: 'inlineLatex',
    match: delta => !!delta.attributes?.latex,
    toAST: delta => ({
      type: 'text',
      value: `$${delta.attributes?.latex}$`,
    }),
  }
);
