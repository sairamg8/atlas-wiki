import { Button } from '@affine/component';
import {
  SettingRow,
  SettingWrapper,
} from '@affine/component/setting-components';
import { useUpdates } from '@affine/core/modules/atlas-update';

// The app checks, downloads and verifies by itself, then asks before it installs
// (core/src/modules/atlas-update). After "Not now" the button here remains.
export function UpdateSettings() {
  const controller = useUpdates();
  if (!controller?.available) return null;
  const { update, message, checkedAt, install } = controller;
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
      >
        {install ? (
          <Button variant="primary" onClick={install}>
            Update
          </Button>
        ) : null}
      </SettingRow>
    </SettingWrapper>
  );
}
