import { cssVarV2 } from '@toeverything/theme/v2';
import clsx from 'clsx';
import type { HTMLAttributes } from 'react';

import { Button, IconButton } from '../button';
import { AffineIconRenderer } from './renderer/affine-icon';
import { type IconData, IconType } from './type';
import * as styles from './wiki-icon-picker.css';

/**
 * Atlas: the doc-title icon picker. A short, wiki-style set instead of the
 * full emoji + icon library (which stays available for callouts and folders).
 * Names are `@blocksuite/icons` "Panel" icons, rendered as `${name}Icon`.
 */
export const WIKI_ICONS: ReadonlyArray<{ name: string; label: string }> = [
  { name: 'FilePanel', label: 'Page' },
  { name: 'BookPanel', label: 'Guide' },
  { name: 'FolderPanel', label: 'Topic' },
  { name: 'InformationPanel', label: 'Reference' },
  { name: 'LightPanel', label: 'Idea' },
  { name: 'StarPanel', label: 'Important' },
  { name: 'FlagPanel', label: 'Milestone' },
  { name: 'CalendarPanel', label: 'Meeting' },
  { name: 'CodePanel', label: 'Code' },
  { name: 'DataPanel', label: 'Data' },
  { name: 'ChartPanel', label: 'Report' },
  { name: 'TagPanel', label: 'Index' },
];

const ICON_COLOR = cssVarV2.block.callout.icon.blue;

export const WikiIconPicker = ({
  className,
  style,
  onSelect,
}: Omit<HTMLAttributes<HTMLDivElement>, 'onSelect'> & {
  onSelect?: (data?: IconData) => void;
}) => (
  <div className={clsx(styles.container, className)} style={style}>
    <header className={styles.header}>
      <span className={styles.title}>Icon</span>
      <Button
        variant="plain"
        style={{ color: cssVarV2.text.secondary, fontWeight: 500 }}
        onClick={() => onSelect?.()}
      >
        Remove
      </Button>
    </header>
    <div className={styles.grid}>
      {WIKI_ICONS.map(icon => (
        <IconButton
          key={icon.name}
          size={24}
          tooltip={icon.label}
          aria-label={icon.label}
          data-testid={`wiki-icon-${icon.name}`}
          className={styles.item}
          onClick={() =>
            onSelect?.({
              type: IconType.AffineIcon,
              name: icon.name,
              color: ICON_COLOR,
            })
          }
        >
          <AffineIconRenderer name={icon.name} style={{ color: ICON_COLOR }} />
        </IconButton>
      ))}
    </div>
  </div>
);
