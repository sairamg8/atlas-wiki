import type { Collection as LegacyCollectionInfo } from '@affine/env/filter';
import { Store, yjsGetPath, yjsObserveDeep } from '@toeverything/infra';
import dayjs from 'dayjs';
import { isEqual } from 'lodash-es';
import { nanoid } from 'nanoid';
import { distinctUntilChanged, map, type Observable, switchMap } from 'rxjs';
import { Array as YArray } from 'yjs';

import type { FilterParams } from '../../collection-rules';
import type { WorkspaceService } from '../../workspace';
import {
  changeCollection,
  collectionList,
  mergeCollections,
} from './collection-items';

export interface CollectionInfo {
  id: string;
  name: string;
  rules: {
    filters: FilterParams[];
  };
  allowList: string[];
}

export class CollectionStore extends Store {
  constructor(private readonly workspaceService: WorkspaceService) {
    super();
  }

  private get rootYDoc() {
    return this.workspaceService.workspace.rootYDoc;
  }

  private get workspaceSettingYMap() {
    return this.rootYDoc.getMap('setting');
  }

  watchCollectionDataReady() {
    return this.workspaceService.workspace.engine.doc
      .docState$(this.workspaceService.workspace.id)
      .pipe(
        map(docState => {
          return docState.ready;
        }),
        distinctUntilChanged()
      );
  }

  /** The changes of two devices to one collection are read as one collection. */
  private watchCollections(): Observable<CollectionInfo[]> {
    return yjsGetPath(this.workspaceSettingYMap, 'collections').pipe(
      switchMap(yjsObserveDeep),
      map(list => (list instanceof YArray ? this.read(list) : []))
    );
  }

  private read(list: YArray<any>) {
    return mergeCollections(
      list.map(item => this.migrateCollectionInfo(item as LegacyCollectionInfo))
    );
  }

  watchCollectionMetas() {
    return this.watchCollections().pipe(
      map(list =>
        list.map(({ id, name }) => ({
          id,
          name,
          // for old code compatibility
          title: name,
        }))
      )
    );
  }

  watchCollectionIds() {
    return this.watchCollections().pipe(map(list => list.map(({ id }) => id)));
  }

  watchCollectionInfo(id: string): Observable<CollectionInfo | null> {
    return this.watchCollections().pipe(
      map(list => list.find(info => info.id === id) ?? null),
      distinctUntilChanged(isEqual)
    );
  }

  createCollection(info: Partial<Omit<CollectionInfo, 'id'>>) {
    const id = nanoid();
    collectionList(this.rootYDoc).push([
      {
        id: id,
        name: info.name ?? '',
        rules: info.rules ?? { filters: [] },
        allowList: info.allowList ?? [],
      },
    ]);

    return id;
  }

  deleteCollection(id: string) {
    this.rootYDoc.transact(() => this.takeOut(id));
  }

  /** Takes out every entry of the collection, returns where the first one was. */
  private takeOut(id: string) {
    const list = collectionList(this.rootYDoc);
    let first = -1;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list.get(i).id !== id) continue;
      list.delete(i);
      first = i;
    }
    return first;
  }

  /** `from` is what the person saw when the change began, see `changeCollection`. */
  updateCollectionInfo(
    id: string,
    info: Partial<Omit<CollectionInfo, 'id'>>,
    from?: CollectionInfo
  ) {
    const list = collectionList(this.rootYDoc);
    const item = this.read(list).find(item => item.id === id);
    if (!item) return;
    const next = changeCollection(item, info, from);
    this.rootYDoc.transact(() => list.insert(this.takeOut(id), [next]));
  }

  migrateCollectionInfo(
    legacyCollectionInfo: LegacyCollectionInfo
  ): CollectionInfo {
    if ('rules' in legacyCollectionInfo && legacyCollectionInfo.rules) {
      return legacyCollectionInfo as CollectionInfo;
    }
    return {
      id: legacyCollectionInfo.id,
      name: legacyCollectionInfo.name,
      rules: {
        filters: legacyCollectionInfo.filterList
          ? this.migrateFilterList(legacyCollectionInfo.filterList)
          : [],
      },
      allowList: legacyCollectionInfo.allowList,
    };
  }

  migrateFilterList(
    filterList: LegacyCollectionInfo['filterList']
  ): FilterParams[] {
    try {
      return filterList.map(filter => {
        const leftValue = filter.left.name;
        const method = filter.funcName;
        const args = filter.args.filter(arg => !!arg).map(arg => arg.value);
        const arg0 = args[0];
        if (leftValue === 'Created' || leftValue === 'Updated') {
          const key = leftValue === 'Created' ? 'createdAt' : 'updatedAt';
          if (method === 'after' && typeof arg0 === 'number') {
            return {
              type: 'system',
              key,
              method: 'after',
              value: dayjs(arg0).format('YYYY-MM-DD'),
            };
          } else if (method === 'before' && typeof arg0 === 'number') {
            return {
              type: 'system',
              key,
              method: 'before',
              value: dayjs(arg0).format('YYYY-MM-DD'),
            };
          } else if (method === 'last' && typeof arg0 === 'number') {
            return {
              type: 'system',
              key,
              method: 'last',
              value: dayjs().subtract(arg0, 'day').format('YYYY-MM-DD'),
            };
          }
        } else if (leftValue === 'Is Favourited') {
          if (method === 'is') {
            const value = arg0 ? 'true' : 'false';
            return {
              type: 'system',
              key: 'favorite',
              method: 'is',
              value,
            };
          }
        } else if (leftValue === 'Tags') {
          if (method === 'is not empty') {
            return {
              type: 'system',
              key: 'tags',
              method: 'is-not-empty',
            };
          } else if (method === 'is empty') {
            return {
              type: 'system',
              key: 'tags',
              method: 'is-empty',
            };
          } else if (method === 'contains all' && Array.isArray(arg0)) {
            return {
              type: 'system',
              key: 'tags',
              method: 'include-all',
              value: arg0.join(','),
            };
          } else if (method === 'contains one of' && Array.isArray(arg0)) {
            return {
              type: 'system',
              key: 'tags',
              method: 'include-any-of',
              value: arg0.join(','),
            };
          } else if (
            method === 'does not contains all' &&
            Array.isArray(arg0)
          ) {
            return {
              type: 'system',
              key: 'tags',
              method: 'not-include-all',
              value: arg0.join(','),
            };
          } else if (
            method === 'does not contains one of' &&
            Array.isArray(arg0)
          ) {
            return {
              type: 'system',
              key: 'tags',
              method: 'not-include-any-of',
              value: arg0.join(','),
            };
          }
        } else if (leftValue === 'Is Public' && method === 'is') {
          return {
            type: 'system',
            key: 'shared',
            method: 'is',
            value: arg0 ? 'true' : 'false',
          };
        }

        return {
          type: 'unknown',
          key: 'unknown',
          method: 'unknown',
        };
      });
    } catch (err) {
      console.error('Failed to migrate filter list', err);
      return [];
    }
  }
}
