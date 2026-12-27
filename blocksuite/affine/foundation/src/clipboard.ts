import {
  AttachmentAdapter,
  ClipboardAdapter,
  HtmlAdapter,
  ImageAdapter,
  MarkdownAdapter,
  MixTextAdapter,
  NotionTextAdapter,
  TEXT_SELECTED_KEY,
} from '@blocksuite/affine-shared/adapters';
import type { AffineTextAttributes } from '@blocksuite/affine-shared/types';
import { ClipboardAdapterConfigExtension } from '@blocksuite/std';
import type {
  DeltaInsert,
  ExtensionType,
  FromSliceSnapshotPayload,
  SliceSnapshot,
} from '@blocksuite/store';
import type { PhrasingContent } from 'mdast';

/** A link whose text is its own address, as a pasted address gets one. */
function isBareAddress({ insert, attributes }: DeltaInsert): boolean {
  const { link } = (attributes ?? {}) as AffineTextAttributes;
  // The editor adds the scheme to an address typed without one.
  return (
    !!link && (insert === link || insert === link.replace(/^\w+:\/\//, ''))
  );
}

function isPlainDelta(delta: DeltaInsert, allowed: string[]): boolean {
  return Object.keys(delta.attributes ?? {}).every(
    key => allowed.includes(key) || (key === 'link' && isBareAddress(delta))
  );
}

/**
 * The text of a selection that has no formatting to keep: plain paragraphs, or
 * (part of) one block without bold, italic or a titled link. Markdown would
 * add backslashes, a heading mark or a code fence to it, so `my_file.ts`, an
 * address or a command would not paste as it was selected.
 *
 * A heading, quote or list item that is selected as a `wholeBlock`, not by its
 * text, keeps its mark.
 */
function unformattedText(
  { content }: SliceSnapshot,
  wholeBlock: boolean
): string | null {
  const blocks = content.flatMap(block =>
    block.flavour === 'affine:note' ? block.children : [block]
  );
  const single = blocks.length === 1;
  const lines: string[] = [];
  for (const { flavour, props, children } of blocks) {
    const plain =
      (flavour === 'affine:paragraph' && props.type === 'text') ||
      (single && flavour === 'affine:code') ||
      (single &&
        !wholeBlock &&
        (flavour === 'affine:paragraph' || flavour === 'affine:list'));
    const { delta } = (props.text ?? { delta: [] }) as { delta: DeltaInsert[] };
    if (!plain || children.length > 0) return null;
    // Code blocks may carry comment marks; they are not part of the text.
    if (
      flavour !== 'affine:code' &&
      !delta.every(op => isPlainDelta(op, single ? ['code'] : []))
    ) {
      return null;
    }
    lines.push(delta.map(op => op.insert).join(''));
  }
  return lines.length > 0 ? lines.join('\n\n') : null;
}

/** The same text, written to Markdown as it is instead of escaped. */
function withoutEscapes(node: PhrasingContent): PhrasingContent {
  if (node.type === 'text') return { type: 'html', value: node.value };
  if (!('children' in node)) return node;
  const children = node.children.map(withoutEscapes);
  return { ...node, children } as PhrasingContent;
}

/**
 * Atlas: copying from a doc puts Markdown in text/plain, so pasting into
 * another app keeps list numbers and bullets, headings, quotes, code fences,
 * bold/italic/links and tables instead of bare lines. A selection without any
 * of these, or text inside one block, is copied as it is. Only the copy side
 * changes: paste still goes through MixTextAdapter (which already reads
 * Markdown), and pasting inside the editor uses the snapshot MIME first.
 */
export class MarkdownCopyTextAdapter extends MixTextAdapter {
  private readonly _copyMarkdown: MarkdownAdapter;

  constructor(...args: ConstructorParameters<typeof MixTextAdapter>) {
    super(...args);
    this._copyMarkdown = new MarkdownAdapter(...args);
    // Markdown apps link an address by themselves, and a backslash breaks it.
    const { deltaConverter } = this._copyMarkdown;
    const format = deltaConverter.applyTextFormatting.bind(deltaConverter);
    deltaConverter.applyTextFormatting = delta => {
      if (!isBareAddress(delta)) return format(delta);
      // A bare "|" would split the cell of a table.
      const insert = delta.insert.replaceAll('|', '%7C');
      const attributes = { ...delta.attributes, link: insert };
      return withoutEscapes(format({ insert, attributes }));
    };
  }

  override async fromSliceSnapshot(payload: FromSliceSnapshotPayload) {
    const wholeBlock = this.configs.get(TEXT_SELECTED_KEY) === 'false';
    const plain = unformattedText(payload.snapshot, wholeBlock);
    if (plain !== null) return { file: plain, assetsIds: [] };
    return this._copyMarkdown.fromSliceSnapshot(payload);
  }
}

const SnapshotClipboardConfig = ClipboardAdapterConfigExtension({
  mimeType: ClipboardAdapter.MIME,
  adapter: ClipboardAdapter,
  priority: 100,
});

const NotionClipboardConfig = ClipboardAdapterConfigExtension({
  mimeType: 'text/_notion-text-production',
  adapter: NotionTextAdapter,
  priority: 95,
});

const HtmlClipboardConfig = ClipboardAdapterConfigExtension({
  mimeType: 'text/html',
  adapter: HtmlAdapter,
  priority: 90,
});

const imageClipboardConfigs = [
  'image/apng',
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/svg+xml',
  'image/webp',
].map(mimeType => {
  return ClipboardAdapterConfigExtension({
    mimeType,
    adapter: ImageAdapter,
    priority: 80,
  });
});

export const PlainTextClipboardConfig = ClipboardAdapterConfigExtension({
  mimeType: 'text/plain',
  adapter: MarkdownCopyTextAdapter,
  priority: 70,
});

const AttachmentClipboardConfig = ClipboardAdapterConfigExtension({
  mimeType: '*/*',
  adapter: AttachmentAdapter,
  priority: 60,
});

export const clipboardConfigs: ExtensionType[] = [
  SnapshotClipboardConfig,
  NotionClipboardConfig,
  HtmlClipboardConfig,
  ...imageClipboardConfigs,
  PlainTextClipboardConfig,
  AttachmentClipboardConfig,
];
