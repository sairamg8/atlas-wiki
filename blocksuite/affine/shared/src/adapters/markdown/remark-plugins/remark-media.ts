import type { Definition, Image, Nodes, PhrasingContent, Root } from 'mdast';
import type { Plugin } from 'unified';
import { SKIP, visit } from 'unist-util-visit';

const MEDIA_TAG = /^\s*<(img|video|audio)\b[^>]*?\ssrc\s*=\s*["']([^"']+)["']/i;

/** `<img src="a.png" width="200">` is a picture, a video is a link to its file. */
function readMediaTag(html: string): PhrasingContent | null {
  const [, tag, url] = MEDIA_TAG.exec(html) ?? [];
  // Other HTML around it stays as it is.
  if (!url || /<(?!\/?(img|video|audio|source)\b)/i.test(html)) return null;
  if (tag.toLowerCase() === 'img') return { type: 'image', url };
  const value = url.split('/').pop() ?? url;
  return { type: 'link', url, children: [{ type: 'text', value }] };
}

function takeImages(node: Nodes): Image[] {
  if (!('children' in node)) return [];
  const images: Image[] = [];
  const rest = (node.children as Nodes[]).filter(child => {
    if (child.type === 'image') images.push(child);
    else images.push(...takeImages(child));
    return child.type !== 'image';
  });
  (node as { children: Nodes[] }).children = rest;
  return images;
}

/**
 * Finds the pictures and links that are written in another way, and puts the
 * pictures of a quote, a list item or a table below it: these hold only text.
 */
export const remarkMedia: Plugin<[], Root> = () => {
  return tree => {
    const definitions = new Map<string, Definition>();
    visit(tree, 'definition', node => {
      if (!definitions.has(node.identifier))
        definitions.set(node.identifier, node);
    });

    visit(tree, (node, index, parent) => {
      if (!parent || index === undefined) return;
      const siblings = parent.children as Nodes[];
      if (node.type === 'html') {
        const media = readMediaTag(node.value);
        if (media) siblings[index] = media;
        return;
      }
      if (node.type !== 'linkReference' && node.type !== 'imageReference')
        return;
      // `[text][1]` with `[1]: https://…` elsewhere in the file
      const definition = definitions.get(node.identifier);
      if (!definition) return;
      const { url, title } = definition;
      siblings[index] =
        node.type === 'linkReference'
          ? { type: 'link', url, title, children: node.children }
          : { type: 'image', url, title, alt: node.alt };
    });

    visit(tree, ['blockquote', 'listItem', 'table'], (node, index, parent) => {
      if (!parent || index === undefined) return;
      if (node.type === 'listItem') {
        const [text] = node.children;
        if (text?.type === 'paragraph')
          (node.children as Nodes[]).splice(1, 0, ...takeImages(text));
        return;
      }
      if (node.type === 'blockquote' && node.data?.isCallout) return;
      (parent.children as Nodes[]).splice(
        index + 1,
        0,
        ...takeImages(node as Nodes)
      );
      return SKIP;
    });
  };
};
