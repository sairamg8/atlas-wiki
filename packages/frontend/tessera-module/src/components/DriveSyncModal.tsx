import { useEffect, useState } from 'react';
import type {
  Attachment,
  DriveSyncMeta,
  SyncConflict,
  TaskPriority,
  TesseraItem,
  TonePreset,
  ToneSettings,
  ViewLens,
  Workspace,
} from '@tessera/core';
import { formatTimeAgo } from '@tessera/core';
import { Bell, Cloud, Pin, Search } from 'lucide-react';
import {
  checkAndroidNotificationPermission,
  checkAndroidOverlayPermission,
  isAndroidNative,
  isDesktopNative,
  requestAndroidNotificationPermission,
  requestAndroidOverlayPermission,
} from '../services/storage';
import { DriveDeviceCodePrompt, DriveOAuthImport } from './DriveSyncModalParts';
export function DriveSyncModal({
  open,
  meta,
  itemCount,
  syncing,
  localOAuthConfigured,
  androidNative,
  devicePrompt,
  onClose,
  onConnectToggle,
  onCancelSignIn,
  onCheckSignInNow,
  onImportOAuthJson,
  onClearOAuthConfig,
  onSyncNow,
}: {
  open: boolean;
  meta: DriveSyncMeta;
  itemCount: number;
  syncing: boolean;
  localOAuthConfigured?: boolean;
  androidNative?: boolean;
  devicePrompt: { userCode: string; verificationUrl: string } | null;
  onClose: () => void;
  onConnectToggle: () => void;
  onCancelSignIn: () => void;
  onCheckSignInNow?: () => void;
  onImportOAuthJson?: (jsonText: string) => Promise<void> | void;
  onClearOAuthConfig?: () => Promise<void> | void;
  onSyncNow: () => void;
}) {
  const [oauthJsonDraft, setOauthJsonDraft] = useState('');
  if (!open) return null;

  const nativeOAuthSupported = Boolean(androidNative || isDesktopNative());

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (!devicePrompt) onClose();
      }}
    >
      <div className="modal-card" onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Cloud size={18} color="var(--accent-primary)" />
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>
            Google Drive Sync
          </h3>
        </div>

        <div
          style={{
            padding: 12,
            borderRadius: 10,
            background: 'var(--surface-2)',
            fontSize: 'var(--text-meta)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: 4,
            }}
          >
            <span>
              Status:{' '}
              <strong>
                {meta.connected
                  ? `Connected (${meta.accountEmail || 'Google User'})`
                  : 'Not signed in'}
              </strong>
            </span>
            <span className="key-badge">{itemCount} items</span>
          </div>
          <div
            style={{ fontSize: 'var(--text-meta)', color: 'var(--text-muted)' }}
          >
            Last synced:{' '}
            {meta.lastSyncedAt
              ? `${formatTimeAgo(meta.lastSyncedAt)} (${meta.syncCount} syncs)`
              : 'Never'}
            {meta.lastSummary ? ` · ${meta.lastSummary}` : ''}
            {localOAuthConfigured ? ' · Google OAuth Ready ✓' : ''}
          </div>
        </div>

        {devicePrompt && (
          <DriveDeviceCodePrompt
            devicePrompt={devicePrompt}
            onCheckSignInNow={onCheckSignInNow}
            onCancelSignIn={onCancelSignIn}
          />
        )}

        {nativeOAuthSupported && !localOAuthConfigured && onImportOAuthJson && (
          <DriveOAuthImport
            androidNative={androidNative}
            oauthJsonDraft={oauthJsonDraft}
            setOauthJsonDraft={setOauthJsonDraft}
            onImportOAuthJson={onImportOAuthJson}
          />
        )}

        {nativeOAuthSupported &&
          localOAuthConfigured &&
          onClearOAuthConfig &&
          !devicePrompt && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 'var(--text-meta)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>OAuth client credentials configured</span>
              <button
                type="button"
                className="pill-btn"
                style={{ padding: '2px 8px', fontSize: 'var(--text-micro)' }}
                onClick={() => void onClearOAuthConfig()}
              >
                Reset OAuth JSON
              </button>
            </div>
          )}

        <div
          style={{
            display: 'flex',
            gap: 8,
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            marginTop: 4,
          }}
        >
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="pill-btn"
              disabled={Boolean(devicePrompt)}
              onClick={onConnectToggle}
            >
              {meta.connected
                ? 'Disconnect'
                : devicePrompt
                  ? 'Signing in…'
                  : 'Sign in with Google'}
            </button>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="pill-btn" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="primary-btn"
              disabled={syncing || !meta.connected}
              onClick={onSyncNow}
            >
              {syncing ? 'Syncing…' : 'Sync Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
