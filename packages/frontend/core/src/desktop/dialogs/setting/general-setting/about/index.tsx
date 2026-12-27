import {
  SettingHeader,
  SettingRow,
  SettingWrapper,
} from '@affine/component/setting-components';
import { appIconMap, appNames } from '@affine/core/utils/channel';
import { useI18n } from '@affine/i18n';
import { OpenInNewIcon } from '@blocksuite/icons/rc';

import * as styles from './style.css';
import { UpdateSettings } from './updates';
import { UpstreamSettings } from './upstream';

export const AboutAffine = () => {
  const t = useI18n();
  const channel = BUILD_CONFIG.appBuildType;
  const appIcon = appIconMap[channel];
  const appName = appNames[channel];

  return (
    <>
      <SettingHeader
        title={t['com.affine.aboutAFFiNE.title']()}
        subtitle={t['com.affine.aboutAFFiNE.subtitle']()}
        data-testid="about-title"
      />
      <SettingWrapper title={t['com.affine.aboutAFFiNE.version.title']()}>
        <SettingRow
          name={appName}
          desc={BUILD_CONFIG.appVersion}
          className={styles.appImageRow}
        >
          <img src={appIcon} alt={appName} width={56} height={56} />
        </SettingRow>
        <SettingRow
          name={t['com.affine.aboutAFFiNE.version.editor.title']()}
          desc={BUILD_CONFIG.editorVersion}
        />
      </SettingWrapper>
      <UpdateSettings />
      <UpstreamSettings />
      {/* Atlas fork: AFFiNE contact, community and legal links removed. The
          attribution below is kept as the MIT license asks. */}
      <SettingWrapper title="Open source">
        <SettingRow
          name="License"
          desc="Atlas Wiki is licensed under AGPL-3.0-only."
        />
        <a
          className={styles.link}
          rel="noreferrer"
          href="https://github.com/toeverything/AFFiNE"
          target="_blank"
        >
          Built on AFFiNE (MIT license, by toeverything)
          <OpenInNewIcon className="icon" />
        </a>
      </SettingWrapper>
    </>
  );
};
