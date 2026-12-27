import { isEqual } from 'lodash-es';
import {
  applyUpdate,
  Array as YArray,
  Doc as YDoc,
  encodeStateAsUpdate,
} from 'yjs';

import type { CollectionInfo } from './collection';

/**
 * One stored collection. A change replaces the whole entry, so two devices that
 * change one collection leave two entries with the same id. `changed` tells when
 * each part was changed, and with that the entries are read as one collection.
 */
export type CollectionItem = CollectionInfo & {
  changed?: {
    name?: number;
    rules?: number;
    /** Added at this time, or taken out if the time is negative. */
    docs?: Record<string, number>;
  };
};

/** The author number is fixed: two devices that make it offline make the same list. */
function emptyList() {
  const doc = new YDoc();
  doc.clientID = 2;
  doc.getMap('setting').set('collections', new YArray());
  return encodeStateAsUpdate(doc);
}

export function collectionList(rootDoc: YDoc) {
  const setting = rootDoc.getMap('setting');
  if (!setting.has('collections')) applyUpdate(rootDoc, emptyList());
  let list = setting.get('collections');
  if (!(list instanceof YArray)) {
    list = new YArray();
    setting.set('collections', list);
  }
  return list as YArray<CollectionItem>;
}

function newest(items: CollectionItem[], part: 'name' | 'rules') {
  const time = (item: CollectionItem) => item.changed?.[part] ?? 0;
  return items.reduce((a, b) => (time(b) > time(a) ? b : a));
}

function mergeCopies(copies: CollectionItem[]): CollectionItem {
  if (copies.length === 1) return copies[0];
  const docs: Record<string, number> = {};
  for (const item of copies) {
    for (const [id, time] of Object.entries(item.changed?.docs ?? {})) {
      if (Math.abs(time) > Math.abs(docs[id] ?? 0)) docs[id] = time;
    }
  }
  const name = newest(copies, 'name');
  const rules = newest(copies, 'rules');
  const allowList = new Set(copies.flatMap(item => item.allowList));
  return {
    ...copies[0],
    name: name.name,
    rules: rules.rules,
    allowList: [...allowList].filter(id => (docs[id] ?? 1) > 0),
    changed: { name: name.changed?.name, rules: rules.changed?.rules, docs },
  };
}

/** Each collection once, with the changes of all devices. */
export function mergeCollections(items: CollectionItem[]): CollectionItem[] {
  const byId = new Map<string, CollectionItem[]>();
  for (const item of items) {
    const copies = byId.get(item.id);
    if (copies) copies.push(item);
    else byId.set(item.id, [item]);
  }
  return [...byId.values()].map(mergeCopies);
}

/**
 * `from` is what the person saw when the change began: only what differs from it
 * is a change, the rest may have been changed on another device since then.
 */
export function changeCollection(
  item: CollectionItem,
  info: Partial<Omit<CollectionInfo, 'id'>>,
  from: CollectionInfo = item,
  now = Date.now()
): CollectionItem {
  const next = { ...item, changed: { ...item.changed } };
  if (info.name !== undefined && info.name !== from.name) {
    next.name = info.name;
    next.changed.name = now;
  }
  if (info.rules && !isEqual(info.rules, from.rules)) {
    next.rules = info.rules;
    next.changed.rules = now;
  }
  if (info.allowList) {
    const wanted = new Set(info.allowList);
    const added = info.allowList.filter(id => !from.allowList.includes(id));
    const removed = from.allowList.filter(id => !wanted.has(id));
    next.allowList = [...new Set([...item.allowList, ...added])].filter(
      id => !removed.includes(id)
    );
    next.changed.docs = {
      ...next.changed.docs,
      ...Object.fromEntries(added.map(id => [id, now])),
      ...Object.fromEntries(removed.map(id => [id, -now])),
    };
  }
  return next;
}
