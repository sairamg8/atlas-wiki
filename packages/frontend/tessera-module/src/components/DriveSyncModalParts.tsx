import type { Dispatch, SetStateAction } from 'react';
import { copyTextToClipboard, openExternalUrl } from '../services/storage';

/** Panels of DriveSyncModal (DriveSyncModal.tsx). */

/** Google device sign-in: the user code, copy/open buttons, check and cancel. */
export function DriveDeviceCodePrompt({
  devicePrompt,
  onCheckSignInNow,
  onCancelSignIn,
}: {
  devicePrompt: { userCode: string; verificationUrl: string };
  onCheckSignInNow?: () => void;
  onCancelSignIn: () => void;
}) {
  return (
    <div
      style={{
        padding: 12,
        borderRadius: 12,
        background: 'var(--accent-glow)',
        border: '1px solid var(--accent-primary)',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div style={{ fontSize: 'var(--text-meta)', fontWeight: 600 }}>
        Enter this code in the Google tab that opened (auto-connecting once
        approved):
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <code
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 'var(--text-headline)',
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: 'var(--accent-primary)',
          }}
        >
          {devicePrompt.userCode}
        </code>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="pill-btn"
            onClick={() => void copyTextToClipboard(devicePrompt.userCode)}
          >
            Copy Code
          </button>
          <a
            className="primary-btn"
            href={devicePrompt.verificationUrl}
            target="_blank"
            rel="noreferrer"
            onClick={e => {
              e.preventDefault();
              void openExternalUrl(devicePrompt.verificationUrl);
            }}
            style={{ textDecoration: 'none', padding: '5px 10px' }}
          >
            Open Google ↗
          </a>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          fontSize: 'var(--text-meta)',
          color: 'var(--text-secondary)',
        }}
      >
        <span>Waiting for Google approval…</span>
        <div style={{ display: 'flex', gap: 6 }}>
          {onCheckSignInNow && (
            <button
              type="button"
              className="pill-btn"
              style={{ padding: '2px 8px' }}
              onClick={onCheckSignInNow}
            >
              Check Status
            </button>
          )}
          <button
            type="button"
            className="pill-btn"
            style={{ padding: '2px 8px' }}
            onClick={onCancelSignIn}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Import or paste the Google OAuth client JSON (native desktop/Android).
 * The pasted text lives in DriveSyncModal so it survives closing the modal.
 */
export function DriveOAuthImport({
  androidNative,
  oauthJsonDraft,
  setOauthJsonDraft,
  onImportOAuthJson,
}: {
  androidNative?: boolean;
  oauthJsonDraft: string;
  setOauthJsonDraft: Dispatch<SetStateAction<string>>;
  onImportOAuthJson: (jsonText: string) => Promise<void> | void;
}) {
  return (
    <div
      style={{
        padding: 10,
        borderRadius: 10,
        background: 'var(--surface-2)',
        border: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
      }}
    >
      <div style={{ fontSize: 'var(--text-meta)', fontWeight: 600 }}>
        {androidNative ? 'Android OAuth Setup' : 'Desktop OAuth Setup'}
      </div>
      <div
        style={{
          fontSize: 'var(--text-micro)',
          color: 'var(--text-secondary)',
        }}
      >
        Import or paste your Google OAuth <code>client_secret_*.json</code> once
        to enable Drive sync:
      </div>
      <input
        type="file"
        accept={androidNative ? '*/*' : '.json,application/json'}
        style={{ fontSize: 'var(--text-micro)' }}
        onChange={e => {
          const file = e.target.files?.[0];
          if (!file) return;
          void file.text().then(text => {
            setOauthJsonDraft(text);
            return onImportOAuthJson(text);
          });
        }}
      />
      <textarea
        rows={3}
        value={oauthJsonDraft}
        onChange={e => setOauthJsonDraft(e.target.value)}
        placeholder='Paste {"installed":{"client_id":...,"client_secret":...}}'
        style={{
          width: '100%',
          fontFamily: 'var(--font-mono)',
          padding: 6,
          borderRadius: 6,
          border: '1px solid var(--border-subtle)',
          background: 'var(--surface-1)',
          color: 'var(--text-primary)',
        }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="pill-btn"
          disabled={!oauthJsonDraft.trim()}
          onClick={() => void onImportOAuthJson(oauthJsonDraft)}
        >
          Save OAuth Config
        </button>
      </div>
    </div>
  );
}
