import { useAsyncCallback } from '@affine/core/components/hooks/affine-async-hooks';
import { CanvasService } from '@affine/core/modules/canvas';
import { DocsService } from '@affine/core/modules/doc';
import { WorkspaceService } from '@affine/core/modules/workspace';
import { useService } from '@toeverything/infra';
import { useCallback } from 'react';

import { useNavigateHelper } from '../use-navigate-helper';

export function useBlockSuiteMetaHelper() {
  const workspace = useService(WorkspaceService).workspace;
  const { openPage } = useNavigateHelper();
  const docsService = useService(DocsService);
  const docRecordList = useService(DocsService).list;
  const canvasService = useService(CanvasService);

  // TODO-Doma
  // "Remove" may cause ambiguity here. Consider renaming as "moveToTrash".
  const removeToTrash = useCallback(
    async (docId: string) => {
      const docRecord = docRecordList.doc$(docId).value;
      if (docRecord) {
        await docRecord.moveToTrash();
      }
    },
    [docRecordList]
  );

  const restoreFromTrash = useCallback(
    async (docId: string) => {
      const docRecord = docRecordList.doc$(docId).value;
      if (docRecord) {
        await docRecord.restoreFromTrash();
      }
    },
    [docRecordList]
  );

  const permanentlyDeletePage = useCallback(
    (pageId: string) => {
      const docRecord = docRecordList.doc$(pageId).value;
      return docRecord?.deletePermanently();
    },
    [docRecordList]
  );

  const duplicate = useAsyncCallback(
    async (pageId: string, openPageAfterDuplication: boolean = true) => {
      // Atlas: the copy of a canvas is a canvas too, in the same folder.
      const newPageId = canvasService.isCanvas(pageId)
        ? await canvasService.duplicateCanvas(pageId)
        : await docsService.duplicate(pageId);
      openPageAfterDuplication &&
        openPage(workspace.docCollection.id, newPageId);
    },
    [canvasService, docsService, openPage, workspace.docCollection.id]
  );

  return {
    removeToTrash,
    restoreFromTrash,
    permanentlyDeletePage,

    duplicate,
  };
}
