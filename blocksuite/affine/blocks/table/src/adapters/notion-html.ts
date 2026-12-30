import { TableBlockSchema, TableModelFlavour } from '@blocksuite/affine-model';
import {
  BlockNotionHtmlAdapterExtension,
  type BlockNotionHtmlAdapterMatcher,
  HastUtils,
} from '@blocksuite/affine-shared/adapters';
import { nanoid } from '@blocksuite/store';

import { parseTableFromHtml } from './utils';

// The other tables of a Notion export are databases.
export const tableBlockNotionHtmlAdapterMatcher: BlockNotionHtmlAdapterMatcher =
  {
    flavour: TableBlockSchema.model.flavour,
    toMatch: o =>
      HastUtils.isElement(o.node) && HastUtils.isNotionSimpleTable(o.node),
    fromMatch: () => false,
    toBlockSnapshot: {
      enter: (o, context) => {
        if (!HastUtils.isElement(o.node)) {
          return;
        }
        const { walkerContext, deltaConverter, pageMap } = context;
        const props = parseTableFromHtml(o.node, ast =>
          deltaConverter.astToDelta(ast, { pageMap })
        );
        walkerContext
          .openNode(
            {
              type: 'block',
              id: nanoid(),
              flavour: TableModelFlavour,
              props: props as unknown as Record<string, unknown>,
              children: [],
            },
            'children'
          )
          .closeNode();
        walkerContext.skipAllChildren();
      },
    },
    fromBlockSnapshot: {},
  };

export const TableBlockNotionHtmlAdapterExtension =
  BlockNotionHtmlAdapterExtension(tableBlockNotionHtmlAdapterMatcher);
