import type { AtRule, Node, PluginCreator, Rule } from 'postcss';
import selectorParser from 'postcss-selector-parser';

/**
 * Atlas: the ported Tessera Todos screen (packages/frontend/tessera-module,
 * atlas-theme) ships plain global CSS written for a page of its own: rules
 * on html, body, #root, :root and bare element selectors. Inside Atlas the
 * screen is mounted in `.atlas-scope-tessera` (Tessera already wraps its
 * portals in that class), so every rule from those packages is scoped to it
 * at build time and the source CSS stays as in Tessera:
 *
 *   html / :root (+ attrs) -> :root(+ attrs) .atlas-scope-tessera
 *   [data-atlas-theme=x]   -> :root[data-atlas-theme=x] .atlas-scope-tessera
 *   body / #root (+ rest)  -> .atlas-scope-tessera(+ rest)
 *   anything else          -> .atlas-scope-tessera <selector>
 *
 * The theme attribute (data-atlas-theme) stays on <html>, where
 * atlas-theme's applyAtlasTheme puts it.
 *
 * env(safe-area-inset-top) becomes 0px: Atlas already pads the page below
 * the status bar and puts its own header above the screen.
 */
const TOP_INSET =
  /env\(\s*safe-area-inset-top\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g;
const SCOPE = 'atlas-scope-tessera';
const SCOPED_PACKAGES = [
  '/packages/frontend/tessera-module/',
  '/packages/frontend/atlas-theme/',
];

function isInKeyframes(rule: Rule) {
  let parent: Node | undefined = rule.parent;
  while (parent) {
    if (parent.type === 'atrule') {
      const name = (parent as AtRule).name?.toLowerCase();
      if (name?.endsWith('keyframes')) return true;
    }
    parent = parent.parent;
  }
  return false;
}

const isRootNode = (n: selectorParser.Node) =>
  (n.type === 'tag' && n.value.toLowerCase() === 'html') ||
  (n.type === 'pseudo' && n.value === ':root');

/** atlas-theme puts data-atlas-theme on <html>, outside the scope. */
const isThemeAttr = (n: selectorParser.Node) =>
  n.type === 'attribute' && n.attribute === 'data-atlas-theme';

const isBodyNode = (n: selectorParser.Node) =>
  (n.type === 'tag' && n.value.toLowerCase() === 'body') ||
  (n.type === 'id' && n.value === 'root');

const scopeSelector = selectorParser(selectors => {
  selectors.each(selector => {
    if (selector.toString().trim().startsWith(`.${SCOPE}`)) return;
    const nodes = selector.nodes;
    const first = nodes[0];
    const space = () => selectorParser.combinator({ value: ' ' });
    const scopeClass = () => selectorParser.className({ value: SCOPE });

    if (first && (isRootNode(first) || isThemeAttr(first))) {
      // Keep the rest of the first compound (e.g. [data-atlas-theme="dark"]).
      const start = isThemeAttr(first) ? 0 : 1;
      let end = start;
      while (end < nodes.length && nodes[end]?.type !== 'combinator') end++;
      const compound = nodes.slice(start, end).map(n => n.clone());
      const rest = nodes.slice(end).map(n => n.clone());
      selector.nodes = [
        selectorParser.pseudo({ value: ':root' }),
        ...compound,
        space(),
        scopeClass(),
        ...rest,
      ];
      return;
    }
    if (first && isBodyNode(first)) {
      selector.nodes = [scopeClass(), ...nodes.slice(1).map(n => n.clone())];
      return;
    }
    selector.nodes = [scopeClass(), space(), ...nodes.map(n => n.clone())];
  });
});

export const tesseraScopePostcssPlugin: PluginCreator<void> = () => ({
  postcssPlugin: 'atlas-tessera-scope',
  Once(root, { result }) {
    const from = (
      root.source?.input.file ||
      root.source?.input.from ||
      result.opts.from ||
      ''
    )
      .replaceAll('\\', '/')
      .split('?')[0];
    if (!SCOPED_PACKAGES.some(dir => from.includes(dir))) return;
    root.walkRules(rule => {
      if (!rule.selector || isInKeyframes(rule)) return;
      rule.selector = scopeSelector.processSync(rule.selector);
    });
    root.walkDecls(decl => {
      if (decl.value.includes('safe-area-inset-top')) {
        decl.value = decl.value.replace(TOP_INSET, '0px');
      }
    });
  },
});

tesseraScopePostcssPlugin.postcss = true;
