import { AttachmentBlockSchema } from '@blocksuite/affine-model';
import {
  BlockHtmlAdapterExtension,
  type BlockHtmlAdapterMatcher,
} from '@blocksuite/affine-shared/adapters';

import { exportedFile } from './exported-file.js';

export const attachmentBlockHtmlAdapterMatcher: BlockHtmlAdapterMatcher = {
  flavour: AttachmentBlockSchema.model.flavour,
  toMatch: () => false,
  fromMatch: o => o.node.flavour === AttachmentBlockSchema.model.flavour,
  toBlockSnapshot: {},
  fromBlockSnapshot: {
    enter: async (o, context) => {
      const file = await exportedFile(o.node, context);
      if (!file) return;
      context.walkerContext
        .openNode(
          {
            type: 'element',
            tagName: 'p',
            properties: {},
            children: [
              {
                type: 'element',
                tagName: 'a',
                properties: { href: file.url, download: file.name },
                children: [{ type: 'text', value: file.name }],
              },
            ],
          },
          'children'
        )
        .closeNode();
    },
  },
};

export const AttachmentBlockHtmlAdapterExtension = BlockHtmlAdapterExtension(
  attachmentBlockHtmlAdapterMatcher
);
