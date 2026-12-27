import { Button } from '@affine/component';
import { usePageHelper } from '@affine/core/blocksuite/block-suite-page-list/utils';
import {
  ViewBody,
  ViewHeader,
  ViewIcon,
  ViewTitle,
  WorkbenchService,
} from '@affine/core/modules/workbench';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { useService } from '@toeverything/infra';
import { useState } from 'react';

import * as styles from './index.css';
import { QUOTES, randomQuoteIndex } from './quotes';

/**
 * Atlas: what a tab shows once every doc in it is closed. A quote and a few
 * ways back in. Reached at `/home` (see workbench-router.ts).
 */
export const Component = () => {
  const workbench = useService(WorkbenchService).workbench;
  const workspace = useService(WorkspaceService).workspace;
  const { createPage } = usePageHelper(workspace.docCollection);
  const [index, setIndex] = useState(() => randomQuoteIndex());
  const quote = QUOTES[index];

  return (
    <>
      <ViewTitle title="Home" />
      <ViewIcon icon="home" />
      <ViewHeader>
        <span />
      </ViewHeader>
      <ViewBody>
        <div className={styles.root} data-testid="atlas-home">
          <figure
            className={styles.quote}
            title="Click for another quote"
            onClick={() => setIndex(i => randomQuoteIndex(i))}
          >
            <blockquote className={styles.text}>“{quote.text}”</blockquote>
            <figcaption className={styles.author}>— {quote.author}</figcaption>
          </figure>
          <div className={styles.actions}>
            <Button
              variant="primary"
              // A double click makes one doc, not two.
              onClick={e => e.detail < 2 && createPage()}
            >
              New doc
            </Button>
            <Button onClick={() => workbench.open('/all')}>All docs</Button>
            <Button onClick={() => workbench.open('/todos')}>Todos</Button>
          </div>
        </div>
      </ViewBody>
    </>
  );
};
