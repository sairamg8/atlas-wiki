/** True while a menu or a dialog in front of the editor has the focus: it closes when it loses it. */
export function isFocusInOpenLayer(editorHost: HTMLElement) {
  const layer = document.activeElement?.closest(
    '[role="menu"], [role="listbox"], [role="dialog"]'
  );
  return !!layer && !layer.contains(editorHost) && !editorHost.contains(layer);
}
