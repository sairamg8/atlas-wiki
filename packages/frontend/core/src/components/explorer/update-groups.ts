import type { DocExplorerContextType } from './context';

type DocGroups = DocExplorerContextType['groups$']['value'];

/**
 * Atlas: shows new groups in a doc list. A doc that is no longer listed must
 * not be deleted with the selection, nor be where the next Shift selection
 * starts. A collapsed group still counts as listed.
 */
export function updateExplorerGroups(
  explorer: Pick<
    DocExplorerContextType,
    'groups$' | 'selectedDocIds$' | 'prevCheckAnchorId$'
  >,
  groups: DocGroups
) {
  explorer.groups$.next(groups);

  const listed = new Set(groups.flatMap(group => group.items));
  const selected = explorer.selectedDocIds$.value;
  const stillListed = selected.filter(id => listed.has(id));
  const hasLeft = stillListed.length < selected.length;
  if (hasLeft) explorer.selectedDocIds$.next(stillListed);

  // The anchor names a doc in a group, as DocListItem writes it.
  const anchor = explorer.prevCheckAnchorId$?.value;
  const isAnchorListed = groups.some(({ key, items }) =>
    items.some(id => `${key}||${id}` === anchor)
  );
  if (anchor && (hasLeft || !isAnchorListed)) {
    explorer.prevCheckAnchorId$?.next(null);
  }
}
