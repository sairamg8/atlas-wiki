import {
  applyUpdate,
  Array as YArray,
  Doc as YDoc,
  encodeStateAsUpdate,
  Map as YMap,
  transact,
} from 'yjs';

type TagFields = Record<string, unknown> & { id: string };

/**
 * The empty tag list. Its author number is fixed, so two devices that both make
 * the first tag of a workspace offline create the very same list, not two lists
 * of which one gets lost.
 */
function emptyTagList() {
  const doc = new YDoc();
  doc.clientID = 1;
  doc
    .getMap('meta')
    .set(
      'properties',
      new YMap([['tags', new YMap([['options', new YArray()]])]])
    );
  return encodeStateAsUpdate(doc);
}

function tagOptions(rootDoc: YDoc): YArray<YMap<unknown>> {
  const meta = rootDoc.getMap('meta');
  if (!meta.has('properties')) applyUpdate(rootDoc, emptyTagList());
  let properties = meta.get('properties');
  if (!(properties instanceof YMap)) {
    properties = new YMap();
    meta.set('properties', properties);
  }
  let tags = (properties as YMap<unknown>).get('tags');
  if (!(tags instanceof YMap)) {
    tags = new YMap();
    (properties as YMap<unknown>).set('tags', tags);
  }
  let options = (tags as YMap<unknown>).get('options');
  if (!(options instanceof YArray)) {
    options = new YArray();
    (tags as YMap<unknown>).set('options', options);
  }
  return options as YArray<YMap<unknown>>;
}

/** `force` also updates the copy of the list that the workspace keeps. */
function edit(rootDoc: YDoc, change: (options: YArray<YMap<unknown>>) => void) {
  transact(rootDoc, () => change(tagOptions(rootDoc)), { force: true });
}

/** The changes touch only one tag: the changes of two devices are merged. */
export function addTagOption(rootDoc: YDoc, tag: TagFields) {
  edit(rootDoc, options => options.push([new YMap(Object.entries(tag))]));
}

export function changeTagOption(
  rootDoc: YDoc,
  id: string,
  changes: Record<string, unknown>
) {
  edit(rootDoc, options => {
    options.forEach(tag => {
      if (tag.get('id') !== id) return;
      for (const [key, value] of Object.entries(changes)) {
        if (tag.get(key) !== value) tag.set(key, value);
      }
    });
  });
}

export function deleteTagOption(rootDoc: YDoc, id: string) {
  edit(rootDoc, options => {
    for (let index = options.length - 1; index >= 0; index--) {
      if (options.get(index).get('id') === id) options.delete(index);
    }
  });
}
