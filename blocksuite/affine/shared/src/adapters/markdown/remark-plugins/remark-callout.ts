import type { Root } from 'mdast';
import type { Plugin } from 'unified';
import { visit } from 'unist-util-visit';

const CALLOUT_TYPE_MAP: Record<string, string> = {
  note: '💡',
  info: 'ℹ️',
  tip: '🔥',
  hint: '✅',
  important: '‼️',
  warning: '⚠️',
  caution: '⚠️',
  attention: '⚠️',
  danger: '⚠️',
  error: '🚨',
  bug: '🐛',
  example: '📌',
  quote: '💬',
  cite: '💬',
  abstract: '📋',
  summary: '📋',
  todo: '☑️',
  success: '✅',
  check: '✅',
  done: '✅',
  failure: '❌',
  fail: '❌',
  missing: '❌',
  question: '❓',
  help: '❓',
  faq: '❓',
};

const DEFAULT_CALLOUT_EMOJI = '💡';

/**
 * Our own export writes the emoji of a callout, or nothing: `[!💡]`, `[!]`.
 * GitHub, Obsidian and others write its type: `[!WARNING]`.
 */
const calloutRegex = /^\[!([^\]\n]*)\]/;

function toCalloutEmoji(mark: string) {
  if (!/^\p{Letter}/u.test(mark)) return mark;
  const type = mark.split('|')[0].trim().toLowerCase();
  return CALLOUT_TYPE_MAP[type] ?? DEFAULT_CALLOUT_EMOJI;
}

export const remarkCallout: Plugin<[], Root> = () => {
  return tree => {
    visit(tree, 'blockquote', node => {
      // Only process the first child of the blockquote
      const firstChild = node.children[0];
      let children = node.children;
      if (firstChild?.type === 'paragraph') {
        const firstNode = firstChild.children[0];
        if (firstNode?.type === 'text') {
          const text = firstNode.value;
          const match = text.match(calloutRegex);
          if (match) {
            const calloutEmoji = toCalloutEmoji(match[1]);
            // Set the callout data
            node.data = {
              isCallout: true,
              calloutEmoji,
            };

            // Remove the matched callout pattern
            const currentText = text
              .replace(calloutRegex, '')
              .replace(/^\n/, '');

            // If only one child node and it's empty text, remove all children
            if (firstChild.children.length === 1 && currentText.length === 0) {
              firstChild.children = [];
              // If the first child only has one text node, and the text is only whitespace, remove the first child of blockquote
              children = children.slice(1);
            } else {
              // Otherwise keep remaining children with the callout pattern removed
              firstChild.children[0] = {
                type: 'text',
                // The space before a link or a bold word stays.
                value:
                  firstChild.children.length > 1
                    ? currentText.trimStart()
                    : currentText.trim(),
              };
            }
          }
        }
      }

      node.children = [...children];
    });
  };
};

/**
 * Extend the BlockquoteData interface to include isCallout and calloutEmoji properties
 */
declare module 'mdast' {
  interface BlockquoteData {
    isCallout?: boolean;
    calloutEmoji?: string;
  }
}
