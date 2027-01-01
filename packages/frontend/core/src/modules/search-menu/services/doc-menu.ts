import { UserFriendlyError } from '@affine/error';
import { I18n } from '@affine/i18n';
import { createSignalFromObservable } from '@blocksuite/affine/shared/utils';
import type { DocMeta } from '@blocksuite/affine/store';
import type {
  LinkedMenuGroup,
  LinkedMenuItem,
} from '@blocksuite/affine/widgets/linked-doc';
import { unsafeHTML } from '@blocksuite/affine-shared/utils';
import { WarningIcon } from '@blocksuite/icons/lit';
import { computed, signal } from '@preact/signals-core';
import { cssVarV2 } from '@toeverything/theme/v2';
import { html } from 'lit';
import { catchError, map, of } from 'rxjs';

import { normalizeSearchText } from '../../../utils/normalize-search-text';
import type { DocDisplayMetaService } from '../../doc-display-meta';
import type { DocsSearchService } from '../../docs-search';
import { rankLinkDocs } from './rank-link-docs';

const MAX_DOCS = 6;

export type SearchDocMenuAction = (meta: DocMeta) => Promise<void> | void;

interface DocMenuOptions {
  query: string;
  currentDocId: string;
  docs: DocMeta[];
  nearby: Set<string>;
  recent: string[];
  isElsewhere: (docId: string) => boolean;
  display: DocDisplayMetaService;
  search: DocsSearchService;
  action: SearchDocMenuAction;
  abortSignal: AbortSignal;
}

export function createDocMenu(options: DocMenuOptions): LinkedMenuGroup {
  const { query, action, display, search, abortSignal } = options;
  function items(
    matches: { id: string; highlights?: string }[]
  ): LinkedMenuItem[] {
    const highlights = new Map(matches.map(m => [m.id, m.highlights]));
    return rankLinkDocs(options, matches).map(meta => ({
      key: meta.id,
      // Only the visible rows need display metadata and icons.
      get name() {
        const match = highlights.get(meta.id);
        return match
          ? html`${unsafeHTML(match)}`
          : display.title$(meta.id, { reference: true }).value;
      },
      get icon() {
        return display.icon$(meta.id, { type: 'lit', reference: true }).value();
      },
      action: () => action(meta),
    }));
  }

  const initial = items([]);
  const more = (count: number) =>
    I18n.t('com.affine.editor.at-menu.more-docs-hint', {
      count: count > 100 ? '100+' : count,
    });
  if (!query) {
    return {
      name: I18n.t('com.affine.docs.header'),
      items: initial,
      maxDisplay: MAX_DOCS,
      overflowText: more(initial.length - MAX_DOCS),
    };
  }

  const loading = signal(true);
  const { signal: results, cleanup } = createSignalFromObservable(
    searchTitles(search, query).pipe(
      map(matches => {
        loading.value = false;
        return items(matches);
      }),
      catchError(err => {
        loading.value = false;
        const userFriendlyError = UserFriendlyError.fromAny(err);
        return of([
          ...initial,
          {
            name: html`<span style="color: ${cssVarV2('status/error')}"
              >${I18n.t(
                `error.${userFriendlyError.name}`,
                userFriendlyError.data
              )}</span
            >`,
            key: 'error',
            icon: WarningIcon(),
            disabled: true,
            action: () => {},
          },
        ]);
      })
    ),
    initial
  );
  abortSignal.addEventListener('abort', cleanup, { once: true });
  return {
    name: I18n.t('com.affine.editor.at-menu.link-to-doc', { query }),
    items: results,
    loading,
    maxDisplay: MAX_DOCS,
    overflowText: computed(() => more(results.value.length - MAX_DOCS)),
  };
}

function searchTitles(search: DocsSearchService, query: string) {
  return search.indexer
    .search$(
      'doc',
      {
        type: 'match',
        field: 'title',
        match: query,
      },
      {
        pagination: { skip: 0, limit: Infinity },
        fields: ['docId', 'title'],
        highlights: [
          {
            field: 'title',
            before: `<span style="color: ${cssVarV2('text/emphasis')}">`,
            end: '</span>',
          },
        ],
      }
    )
    .pipe(
      map(({ nodes }) =>
        nodes.map(node => {
          const id =
            typeof node.fields.docId === 'string'
              ? node.fields.docId
              : node.fields.docId[0];
          const highlights = normalizeSearchText(node.highlights?.title?.[0]);
          return { id, highlights: highlights || undefined };
        })
      )
    );
}
