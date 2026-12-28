import {
  Button,
  Menu,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@affine/component';
import { SettingRow } from '@affine/component/setting-components';
import {
  type FollowedChannel,
  newerVersion,
  type UpstreamVersions,
} from '@affine/core/modules/atlas-update/upstream';
import { useState } from 'react';

import * as styles from './upstream.css';

/** Upgrade or downgrade to any stable or beta version of AFFiNE. */
export function AffineVersion({
  list,
  followed,
  disabled,
  onStart,
}: {
  list: UpstreamVersions;
  followed: FollowedChannel;
  disabled: boolean;
  onStart: (tag: string) => void;
}) {
  const [chosen, setChosen] = useState('');
  const find = (tag?: string) => list.versions.find(item => item.tag === tag);
  const version = find(chosen) ?? find(newerVersion(list, followed));
  const items = (older: boolean) =>
    list.versions
      .filter(item => item.older === older)
      .map(({ tag }) => (
        <MenuItem
          key={tag}
          selected={tag === version?.tag}
          suffix={older ? 'older' : 'newer'}
          onSelect={() => setChosen(tag)}
        >
          {tag}
        </MenuItem>
      ));
  const [newer, older] = [items(false), items(true)];
  return (
    <SettingRow
      name={`Atlas Wiki has AFFiNE ${list.current}`}
      desc="Upgrade or go back to another version. Atlas first tries it in a scratch copy and asks you before it changes anything."
    >
      <div className={styles.actions}>
        <Menu
          items={
            <>
              {newer}
              {newer.length && older.length ? <MenuSeparator /> : null}
              {older}
            </>
          }
          contentOptions={{ align: 'end', className: styles.versions }}
        >
          <MenuTrigger
            style={{ width: 170 }}
            disabled={disabled || !list.versions.length}
          >
            {version?.tag ?? 'Choose a version'}
          </MenuTrigger>
        </Menu>
        <Button
          disabled={disabled || !version}
          onClick={() => version && onStart(version.tag)}
        >
          {version?.older ? 'Downgrade' : 'Upgrade'}
        </Button>
      </div>
    </SettingRow>
  );
}
