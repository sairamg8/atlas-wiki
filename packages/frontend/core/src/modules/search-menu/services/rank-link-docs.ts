import type { DocMeta } from '@blocksuite/affine/store';

interface LinkCandidates {
  query: string;
  currentDocId: string;
  docs: DocMeta[];
  nearby: Set<string>;
  recent: string[];
  /** Docs that another group of the menu offers. */
  isElsewhere: (docId: string) => boolean;
}

/** Only the active workspace's metadata can supply a link target. */
export function rankLinkDocs(
  { query, currentDocId, docs, nearby, recent, isElsewhere }: LinkCandidates,
  matches: { id: string }[]
) {
  const needle = query.toLowerCase();
  const available = new Map(
    docs
      .filter(doc => !doc.trash && doc.id !== currentDocId)
      .map(doc => [doc.id, doc])
  );
  const local: DocMeta[] = [];
  const rest: DocMeta[] = [];
  function add(id: string) {
    const doc = available.get(id);
    if (!doc || isElsewhere(id)) return;
    (nearby.has(id) ? local : rest).push(doc);
    available.delete(id);
  }

  // Keep recency or search relevance within each group.
  if (needle) matches.forEach(match => add(match.id));
  else recent.forEach(add);
  // Newly created and renamed docs may not be indexed yet.
  for (const doc of available.values()) {
    if (!needle || doc.title.toLowerCase().includes(needle)) add(doc.id);
  }
  return local.concat(rest);
}
