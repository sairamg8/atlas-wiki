import type { Framework } from '@toeverything/infra';

import { DocsService } from '../doc';
import { FolderStore } from '../organize/stores/folder';
import { WorkspaceScope } from '../workspace';
import { CanvasService } from './services/canvas';

export { type CanvasPosition, CanvasService } from './services/canvas';
export {
  type CanvasEntry,
  type CanvasFolder,
  canvasFolderPath,
  canvasIdsIn,
  type CanvasItem,
  findCanvas,
} from './tree';

export function configureCanvasModule(framework: Framework) {
  framework
    .scope(WorkspaceScope)
    .service(CanvasService, [DocsService, FolderStore]);
}
