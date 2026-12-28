import { MenuItem, MenuSub } from '@affine/component';
import {
  type CanvasFolder,
  canvasFolderPath,
  CanvasService,
  findCanvas,
} from '@affine/core/modules/canvas';
import { FolderIcon, MoveToIcon } from '@blocksuite/icons/rc';
import { useLiveData, useService } from '@toeverything/infra';

interface Destination {
  folder: CanvasFolder;
  depth: number;
}

export const listFolders = (folder: CanvasFolder, depth = 0): Destination[] => [
  { folder, depth },
  ...folder.children.flatMap(entry =>
    entry.type === 'folder' ? listFolders(entry, depth + 1) : []
  ),
];

/** The folders to move to, indented like the tree. */
export const CanvasDestinations = ({
  destinations,
  current,
  onMove,
}: {
  destinations: Destination[];
  current: string;
  onMove: (folderId: string) => void;
}) =>
  destinations.map(({ folder, depth }) => (
    <MenuItem
      key={folder.id}
      prefixIcon={<FolderIcon />}
      style={{ paddingLeft: 4 + Math.min(depth, 5) * 16 }}
      selected={folder.id === current}
      disabled={folder.id === current}
      onSelect={() => onMove(folder.id)}
    >
      {depth === 0 ? 'Top level' : folder.name || 'Untitled folder'}
    </MenuItem>
  ));

/**
 * Atlas: "Move to folder" for one canvas (`docId`) or one canvas folder
 * (`folderId`), so moving also works where dragging is hard, such as phones.
 * Renders nothing for a doc that is not a canvas or when there is no other
 * folder to move to.
 */
export const CanvasMoveMenu = ({
  docId,
  folderId,
}: {
  docId?: string;
  folderId?: string;
}) => {
  const canvasService = useService(CanvasService);
  const tree = useLiveData(canvasService.tree$);

  const current = docId
    ? findCanvas(tree, docId)?.folder.id
    : folderId
      ? canvasFolderPath(tree, folderId)?.at(-2)?.id
      : undefined;
  const destinations = listFolders(tree).filter(
    ({ folder }) =>
      !folderId || canvasService.canMoveFolder(folderId, folder.id)
  );
  if (!current || destinations.length < 2) return null;

  const move = (target: string) => {
    if (docId) canvasService.moveCanvas(docId, target);
    else if (folderId) canvasService.moveFolder(folderId, target);
  };

  return (
    <MenuSub
      triggerOptions={{
        prefixIcon: <MoveToIcon />,
        'data-testid': 'canvas-move-menu',
      }}
      subContentOptions={{ style: { maxHeight: 320, overflowY: 'auto' } }}
      items={
        <CanvasDestinations
          destinations={destinations}
          current={current}
          onMove={move}
        />
      }
    >
      Move to folder
    </MenuSub>
  );
};
