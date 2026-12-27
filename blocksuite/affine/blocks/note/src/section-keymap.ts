import {
  NoteBlockModel,
  NoteBlockSchema,
  NoteDisplayMode,
  ParagraphBlockModel,
  TextAlign,
} from '@blocksuite/affine-model';
import { DocModeProvider } from '@blocksuite/affine-shared/services';
import { matchModels } from '@blocksuite/affine-shared/utils';
import { IS_MAC } from '@blocksuite/global/env';
import {
  BlockSelection,
  type BlockStdScope,
  KeymapExtension,
  TextSelection,
  type UIEventHandler,
} from '@blocksuite/std';
import type { BlockModel } from '@blocksuite/store';

import { updateBlockAlign } from './commands';

/**
 * Atlas: keys that act on what the caret is in.
 *
 * - Alt+ArrowUp / Alt+ArrowDown: jump to the previous / next heading (the
 *   start of a section). The caret lands at the heading's start.
 * - Alt+ArrowLeft / Alt+ArrowRight: step the block's alignment
 *   (right → center → left and back), on the selected blocks or the one with
 *   the caret. Not on macOS, where Option+Left/Right moves by word.
 *
 * Ctrl+Shift+L / E / R (align left / center / right) already exist in
 * note-keymap.ts; Ctrl+A already selects the block's text, then every block.
 */

const ALIGN_ORDER = [TextAlign.Left, TextAlign.Center, TextAlign.Right];

function isHeading(model: BlockModel): boolean {
  return (
    matchModels(model, [ParagraphBlockModel]) &&
    /^h[1-6]$/.test(model.props.type)
  );
}

/** Every block under the doc's notes that are on screen, in reading order. */
function blocksInOrder(std: BlockStdScope): BlockModel[] {
  const out: BlockModel[] = [];
  // The page does not show notes that are only on the canvas, and the other way
  // round.
  const hidden =
    std.get(DocModeProvider).getEditorMode() === 'edgeless'
      ? NoteDisplayMode.DocOnly
      : NoteDisplayMode.EdgelessOnly;
  const walk = (model: BlockModel) => {
    for (const child of model.children) {
      if (
        matchModels(child, [NoteBlockModel]) &&
        child.props.displayMode === hidden
      )
        continue;
      out.push(child);
      walk(child);
    }
  };
  const root = std.store.root;
  if (root) walk(root);
  return out;
}

/** The block the caret is in, or the first selected block. */
function currentBlockId(std: BlockStdScope): string | null {
  const text = std.selection.find(TextSelection);
  if (text) return text.from.blockId;
  return std.selection.find(BlockSelection)?.blockId ?? null;
}

function jumpToHeading(std: BlockStdScope, direction: 1 | -1): boolean {
  const id = currentBlockId(std);
  if (!id) return false;
  const blocks = blocksInOrder(std);
  const at = blocks.findIndex(model => model.id === id);
  if (at < 0) return false;
  for (let i = at + direction; i >= 0 && i < blocks.length; i += direction) {
    const target = blocks[i];
    if (target && isHeading(target)) {
      std.selection.setGroup('note', [
        std.selection.create(TextSelection, {
          from: { blockId: target.id, index: 0, length: 0 },
          to: null,
        }),
      ]);
      std.view.getBlock(target.id)?.scrollIntoView({ block: 'nearest' });
      return true;
    }
  }
  return false;
}

function stepAlign(std: BlockStdScope, direction: 1 | -1): boolean {
  const id = currentBlockId(std);
  const model = id ? std.store.getBlock(id)?.model : null;
  if (!model || !('textAlign' in model.props)) return false;
  const current = (model.props.textAlign as TextAlign | undefined) ?? 'left';
  const index = ALIGN_ORDER.indexOf(current as TextAlign);
  const next = ALIGN_ORDER[Math.max(0, Math.min(2, index + direction))];
  if (!next || next === current) return true;
  const [result] = std.command
    .chain()
    .pipe(updateBlockAlign, { textAlign: next })
    .run();
  return result;
}

/**
 * Runs `action` once per key press. The keymap is bound per note block, so a
 * press can reach this handler more than once; the first run marks the event
 * with preventDefault and later runs see it and stop.
 */
function once(action: () => boolean): UIEventHandler {
  return ctx => {
    const raw = ctx.get('keyboardState').raw;
    if (raw.defaultPrevented) return true;
    if (!action()) return;
    raw.preventDefault();
    return true;
  };
}

export const SectionKeymapExtension = KeymapExtension(
  std => {
    const keys: Record<string, UIEventHandler> = {
      'Alt-ArrowUp': once(() => jumpToHeading(std, -1)),
      'Alt-ArrowDown': once(() => jumpToHeading(std, 1)),
    };
    if (!IS_MAC) {
      keys['Alt-ArrowLeft'] = once(() => stepAlign(std, -1));
      keys['Alt-ArrowRight'] = once(() => stepAlign(std, 1));
    }
    return keys;
  },
  { flavour: NoteBlockSchema.model.flavour }
);
