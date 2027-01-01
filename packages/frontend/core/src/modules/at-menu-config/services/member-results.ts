import { I18n } from '@affine/i18n';
import type {
  LinkedMenuGroup,
  LinkedMenuItem,
} from '@blocksuite/affine/widgets/linked-doc';
import { unsafeHTML } from '@blocksuite/affine-shared/utils';
import { computed } from '@preact/signals-core';
import { cssVarV2 } from '@toeverything/theme/v2';
import Fuse, { type FuseResultMatch } from 'fuse.js';
import { html } from 'lit';

import { AuthService, type WorkspaceServerService } from '../../cloud';
import type { MemberSearchService } from '../../permissions';
import { highlighter } from '../../quicksearch/utils/highlighter';

function highlightFuseTitle(
  matches: readonly FuseResultMatch[] | undefined,
  title: string,
  key: string
): string {
  if (!matches) {
    return title;
  }
  const normalizedRange = ([start, end]: [number, number]) =>
    [
      start,
      end + 1 /* in fuse, the `end` is different from the `substring` */,
    ] as [number, number];
  const titleMatches = matches
    ?.filter(match => match.key === key)
    .flatMap(match => match.indices.map(normalizedRange));
  return (
    highlighter(
      title,
      `<span style="color: ${cssVarV2('text/emphasis')}">`,
      '</span>',
      titleMatches ?? []
    ) ?? title
  );
}

export function memberResults(
  query: string,
  workspaceServerService: WorkspaceServerService,
  memberSearchService: MemberSearchService,
  getMenuItem: (
    id: string,
    name?: string | null,
    avatar?: string | null,
    sendNotification?: boolean
  ) => LinkedMenuItem
): LinkedMenuGroup {
  const items = computed<LinkedMenuItem[]>(() => {
    const members = memberSearchService.result$.signal.value;
    const currentUser =
      workspaceServerService.server?.scope.get(AuthService).session.account$
        .signal.value;

    if (query.length === 0) {
      return [
        ...(currentUser
          ? [
              getMenuItem(
                currentUser.id,
                currentUser.info?.name,
                currentUser.info?.avatarUrl,
                false
              ),
            ]
          : []),
        ...members
          .slice(0, 2)
          .filter(member => member.id !== currentUser?.id)
          .map(member => getMenuItem(member.id, member.name, member.avatarUrl)),
      ];
    }

    // Create a single Fuse instance for all members
    const fuse = new Fuse(members, {
      keys: ['name'],
      includeMatches: true,
      includeScore: true,
      ignoreLocation: true,
      threshold: 0.0,
    });
    const searchResults = fuse.search(query);

    return searchResults.map(result => {
      const member = result.item;
      const displayName = highlightFuseTitle(
        result.matches,
        member.name ?? 'Unknown',
        'name'
      );
      return {
        ...getMenuItem(
          member.id,
          member.name,
          member.avatarUrl,
          member.id !== currentUser?.id
        ),
        name: html`${unsafeHTML(displayName)}`,
      };
    });
  });
  const hidden = computed(() => {
    // A workspace without an account has nobody to mention.
    const loading = memberSearchService.isLoading$.signal.value;
    return !loading && items.value.length === 0;
  });

  if (query.length > 0) {
    memberSearchService.search(query);
  }

  return {
    name: I18n.t('com.affine.editor.at-menu.mention-members'),
    items,
    loading: memberSearchService.isLoading$.signal,
    hidden,
    maxDisplay: 3,
    overflowText: computed(() => {
      const totalCount = memberSearchService.result$.signal.value.length;
      const remainingCount = totalCount - 3;
      return I18n.t('com.affine.editor.at-menu.more-members-hint', {
        count: remainingCount,
      });
    }),
  };
}
