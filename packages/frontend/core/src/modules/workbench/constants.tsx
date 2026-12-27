import {
  AiIcon,
  AllDocsIcon,
  AttachmentIcon,
  CheckBoxCheckLinearIcon,
  DeleteIcon,
  EdgelessIcon,
  ExportToPdfIcon,
  HomeIcon,
  PageIcon,
  TagIcon,
  TodayIcon,
  ViewLayersIcon,
} from '@blocksuite/icons/rc';
import type { ReactNode } from 'react';

import { HabitIcon } from '../habits/icons';

export const iconNameToIcon = {
  allDocs: <AllDocsIcon />,
  collection: <ViewLayersIcon />,
  doc: <PageIcon />,
  page: <PageIcon />,
  edgeless: <EdgelessIcon />,
  journal: <TodayIcon />,
  tag: <TagIcon />,
  trash: <DeleteIcon />,
  attachment: <AttachmentIcon />,
  pdf: <ExportToPdfIcon />,
  ai: <AiIcon />,
  todos: <CheckBoxCheckLinearIcon />,
  canvas: <EdgelessIcon />,
  habits: <HabitIcon />,
  home: <HomeIcon />,
} satisfies Record<string, ReactNode>;

export type ViewIconName = keyof typeof iconNameToIcon;

/** Atlas: the quote screen a tab shows once all its docs are closed. */
export const WORKBENCH_HOME_PATH = '/home';

export const isWorkbenchHomePath = (pathname: string | undefined) =>
  !!pathname &&
  (pathname === WORKBENCH_HOME_PATH ||
    pathname.endsWith(`/${WORKBENCH_HOME_PATH.slice(1)}`));
