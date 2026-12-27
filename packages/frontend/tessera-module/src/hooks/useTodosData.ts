import { useMemo } from 'react';
import type { TesseraItem, Tether } from '@tessera/core';
import { todoDayKey } from '../services/todoDateGroups';

interface Args {
  items: TesseraItem[];
  tethers: Tether[];
  todayIso: string;
  search: string;
  expandedPlanning: boolean;
}

/** Derived data for the Todos view: today's counts, search-filtered items and tether chains. */
export function useTodosData({
  items,
  tethers,
  todayIso,
  search,
  expandedPlanning,
}: Args) {
  const counts = useMemo(() => {
    const live = items.filter(it => !it.deletedAt);
    const todayOpen = live.filter(
      it => todoDayKey(it) === todayIso && it.status !== 'done'
    );
    return {
      openToday: todayOpen.length,
      carriedToday: todayOpen.filter(it => Boolean(it.carriedFromDate)).length,
    };
  }, [items, todayIso]);

  const scopedItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tagQ = q.replace(/^#+/, '');
    return items.filter(item => {
      if (item.deletedAt) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        (tagQ.length > 0 && item.tags.some(t => t.toLowerCase().includes(tagQ)))
      );
    });
  }, [items, search]);

  const { blockedByMap, nextInChainMap } = useMemo(() => {
    const blocked = new Map<string, TesseraItem[]>();
    const nextMap = new Map<string, TesseraItem[]>();
    if (!expandedPlanning || tethers.length === 0) {
      return { blockedByMap: blocked, nextInChainMap: nextMap };
    }
    const byId = new Map(items.filter(i => !i.deletedAt).map(i => [i.id, i]));
    for (const t of tethers) {
      if (t.deletedAt) continue;
      const fromItem = byId.get(t.from);
      const toItem = byId.get(t.to);
      if (!fromItem || !toItem) continue;
      if (fromItem.status !== 'done') {
        const list = blocked.get(toItem.id) ?? [];
        list.push(fromItem);
        blocked.set(toItem.id, list);
      }
      if (toItem.status !== 'done') {
        const nextList = nextMap.get(fromItem.id) ?? [];
        nextList.push(toItem);
        nextMap.set(fromItem.id, nextList);
      }
    }
    return { blockedByMap: blocked, nextInChainMap: nextMap };
  }, [expandedPlanning, tethers, items]);

  return { counts, scopedItems, blockedByMap, nextInChainMap };
}
