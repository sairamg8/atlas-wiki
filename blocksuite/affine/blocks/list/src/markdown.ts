import {
  ListBlockModel,
  ListBlockSchema,
  ParagraphBlockModel,
} from '@blocksuite/affine-model';
import { focusTextModel } from '@blocksuite/affine-rich-text';
import type { AffineTextAttributes } from '@blocksuite/affine-shared/types';
import { matchModels, toNumberedList } from '@blocksuite/affine-shared/utils';
import type { BlockComponent } from '@blocksuite/std';
import { InlineMarkdownExtension } from '@blocksuite/std/inline';

export const ListMarkdownExtension =
  InlineMarkdownExtension<AffineTextAttributes>({
    name: 'list',
    pattern: /^(?:(\d+|[aA])\.|[-*]|(?:- )?\[([ xX]?)\])\s$/,
    action: ({ inlineEditor, pattern, inlineRange, prefixText }) => {
      if (inlineEditor.yTextString.slice(0, inlineRange.index).includes('\n')) {
        return;
      }

      const match = prefixText.match(pattern);
      if (!match) return;

      const [, marker, checkbox] = match;
      const checked = checkbox?.toLowerCase() === 'x';

      if (!inlineEditor.rootElement) return;
      const blockComponent =
        inlineEditor.rootElement.closest<BlockComponent>('[data-block-id]');
      if (!blockComponent) return;

      const { model, std, store } = blockComponent;
      // Typing "- " already creates a bullet before the checkbox arrives.
      if (
        checkbox !== undefined &&
        matchModels(model, [ListBlockModel]) &&
        model.props.type === 'bulleted'
      ) {
        store.captureSync();
        inlineEditor.deleteText({ index: 0, length: inlineRange.index });
        store.updateBlock(model, { type: 'todo', checked });
        focusTextModel(std, model.id);
        return;
      }
      if (!matchModels(model, [ParagraphBlockModel])) return;

      const parent = store.getParent(model);
      if (!parent) return;
      store.captureSync();
      inlineEditor.deleteText({ index: 0, length: inlineRange.index });

      if (marker) {
        const style = marker === 'a' || marker === 'A' ? marker : undefined;
        const order = Number(marker);
        const id = toNumberedList(
          std,
          model,
          Number.isInteger(order) ? order : 1,
          style
        );
        if (id) focusTextModel(std, id);
        return;
      }

      const id = store.addBlock<ListBlockModel>(
        ListBlockSchema.model.flavour,
        {
          type: checkbox === undefined ? 'bulleted' : 'todo',
          text: model.text?.clone(),
          children: model.children,
          checked,
        },
        parent,
        parent.children.indexOf(model)
      );
      store.deleteBlock(model, { deleteChildren: false });
      focusTextModel(std, id);
    },
  });
