import { LatexBlockSchema } from '@blocksuite/affine-model';
import {
  BlockHtmlAdapterExtension,
  type BlockHtmlAdapterMatcher,
} from '@blocksuite/affine-shared/adapters';

export const latexBlockHtmlAdapterMatcher: BlockHtmlAdapterMatcher = {
  flavour: LatexBlockSchema.model.flavour,
  toMatch: () => false,
  fromMatch: o => o.node.flavour === LatexBlockSchema.model.flavour,
  toBlockSnapshot: {},
  fromBlockSnapshot: {
    enter: (o, context) => {
      const { latex } = o.node.props;
      if (typeof latex !== 'string' || !latex) return;
      context.walkerContext
        .openNode(
          {
            type: 'element',
            tagName: 'p',
            properties: {},
            children: [{ type: 'text', value: `$$${latex}$$` }],
          },
          'children'
        )
        .closeNode();
    },
  },
};

export const LatexBlockHtmlAdapterExtension = BlockHtmlAdapterExtension(
  latexBlockHtmlAdapterMatcher
);
