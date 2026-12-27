import {
  SettingRow,
  SettingWrapper,
} from '@affine/component/setting-components';
import { useUpdates } from '@affine/core/modules/atlas-update';

// Status only: the app checks, downloads, verifies and installs by itself
// (core/src/modules/atlas-update). The system shows the only prompt.
export function UpdateSettings() {
  const controller = useUpdates();
  if (!controller?.available) return null;
  const { update, message, checkedAt } = controller;
  return (
    <SettingWrapper title="Application updates">
      <SettingRow
        name={
          update
            ? `Version ${update.version} · ${Math.ceil(update.bytes / 1048576)} MB`
            : 'Automatic updates'
        }
        desc={
          <span role="status">
            {message || 'Checks shortly after start and every six hours.'}
            {checkedAt
              ? ` Last checked ${new Date(checkedAt).toLocaleTimeString()}.`
              : ''}
          </span>
        }
      />
    </SettingWrapper>
  );
}
