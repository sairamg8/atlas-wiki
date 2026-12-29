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
  const { update, message, checkedAt, install, back } = controller;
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
      {back ? (
        <SettingRow
          name="Earlier version"
          desc={
            <span role="status">
              {back.message ||
                'If this version gives you trouble: go back to the one before it. Everything you wrote stays.'}
            </span>
          }
        >
          <Button
            disabled={back.busy}
            onClick={() => {
              back.goBack().catch(console.error);
            }}
          >
            Go back…
          </Button>
        </SettingRow>
      ) : null}
    </SettingWrapper>
  );
}
