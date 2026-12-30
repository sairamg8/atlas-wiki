import {
  createAttachmentBlockSnapshot,
  getImageFullPath,
} from '@blocksuite/affine-shared/adapters';
import type {
  AssetsManager,
  BlockSnapshot,
  DocSnapshot,
} from '@blocksuite/store';
import { nanoid } from '@blocksuite/store';

/** Blocks that can have a file among their children. */
const FILE_HOLDERS = new Set([
  'affine:note',
  'affine:paragraph',
  'affine:list',
]);

const ending = (name: string) => /\.\w+$/.exec(name)?.[0].toLowerCase();

/**
 * A link from a note to a file of the same archive leads nowhere once the note
 * is in the app. The file becomes an attachment: in place of a line that only
 * has its name, otherwise below the text.
 */
export function attachLinkedFiles(
  snapshot: DocSnapshot,
  assets: AssetsManager,
  notePath: string,
  find = (path: string) =>
    assets.getPathBlobIdMap().get(getImageFullPath(notePath, path))
) {
  const fileOf = (link: string, text: string) => {
    if (/^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(link)) return;
    const path = [link, link.replace(/[?#].*$/, '')].find(find);
    const sourceId = path && find(path);
    const file = sourceId && assets.getAssets().get(sourceId);
    if (!file) return;
    const fileName = (file as File).name.split('/').pop() ?? '';
    return createAttachmentBlockSnapshot({
      id: nanoid(),
      props: {
        // Atlas exports a file under its ID, its name is the text of the link.
        name: ending(text) === ending(fileName) ? text.trim() : fileName,
        size: file.size,
        type: file.type || 'application/octet-stream',
        sourceId,
        embed: false,
        style: 'horizontalThin',
        footnoteIdentifier: null,
      },
    });
  };

  /** Takes the links to files out of the texts of a block, also in a table. */
  const takeFiles = (value: unknown, files: Map<unknown, BlockSnapshot>) => {
    if (!value || typeof value !== 'object') return files;
    const { insert, attributes } = value as {
      insert?: unknown;
      attributes?: { link?: unknown };
    };
    if (typeof insert === 'string' && typeof attributes?.link === 'string') {
      const file = fileOf(attributes.link, insert);
      if (file) {
        delete attributes.link;
        if (!files.has(file.props.sourceId))
          files.set(file.props.sourceId, file);
      }
      return files;
    }
    Object.values(value).forEach(inner => takeFiles(inner, files));
    return files;
  };

  const isOnlyName = ({ props, children }: BlockSnapshot, name: unknown) => {
    const { delta = [] } = (props.text ?? {}) as {
      delta?: { insert: string; attributes?: object }[];
    };
    // A link to a page is a space with attributes.
    const parts = delta.filter(
      ({ insert, attributes = {} }) =>
        insert.trim() || Object.keys(attributes).length
    );
    return (
      props.type === 'text' &&
      !children.length &&
      parts.length === 1 &&
      parts[0].insert.trim() === name
    );
  };

  /** Gives the files that cannot be inside this block. */
  const visit = (block: BlockSnapshot): BlockSnapshot[] => {
    const loose: BlockSnapshot[] = [];
    block.children = block.children.flatMap(child => {
      const own = [...takeFiles(child.props, new Map()).values()];
      const files = [...own, ...visit(child)];
      if (!files.length) return child;
      if (!FILE_HOLDERS.has(block.flavour)) {
        loose.push(...files);
        return child;
      }
      return own.length === 1 && isOnlyName(child, own[0].props.name)
        ? files
        : [child, ...files];
    });
    return loose;
  };
  visit(snapshot.blocks);
}
