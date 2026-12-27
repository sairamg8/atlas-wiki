import type { DeviceCodePrompt } from './nativeBridge.ts';
import { getCapacitorNativePlugin, getTauriInvoke } from './nativeBridge.ts';
import { getExternalOAuthProvider } from './externalOAuth.ts';

/**
 * Google device-code sign-in and sign-out over Tauri, Capacitor or the dev
 * server API (re-exported by googleOAuth.ts).
 */

export async function disconnectLocalOAuth(): Promise<void> {
  // The host app owns the account; Todos never signs it out.
  if (getExternalOAuthProvider()) return;
  const invoke = getTauriInvoke();
  if (invoke) {
    try {
      await invoke('tessera_oauth_google_disconnect');
    } catch {
      // Ignore
    }
    return;
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    try {
      await capPlugin.oauthGoogleDisconnect();
    } catch {
      // Ignore
    }
    return;
  }
  try {
    await fetch('/api/oauth/google/disconnect', { method: 'POST' });
  } catch {
    // Ignore when static preview is running
  }
}

export async function startDeviceCodeSignIn(): Promise<DeviceCodePrompt> {
  const external = getExternalOAuthProvider();
  if (external) throw new Error(external.signInHint);
  const invoke = getTauriInvoke();
  if (invoke) {
    return invoke<DeviceCodePrompt>('tessera_oauth_google_device_start');
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    return capPlugin.oauthGoogleDeviceStart();
  }
  const res = await fetch('/api/oauth/google/device/start', { method: 'POST' });
  if (!res.ok) {
    let errMsg = `Could not start Google sign-in (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData?.error) errMsg = errData.error;
    } catch {
      // Non-JSON error response
    }
    throw new Error(errMsg);
  }
  const data = (await res.json()) as DeviceCodePrompt & { error?: string };
  if (!data.deviceCode || !data.userCode) {
    throw new Error(data.error || 'Could not start Google sign-in');
  }
  return data;
}

export async function pollDeviceCodeToken(deviceCode: string): Promise<{
  status: 'pending' | 'slow_down' | 'authorized' | 'error';
  accessToken?: string;
  expiresAt?: number;
  email?: string | null;
  error?: string;
}> {
  const invoke = getTauriInvoke();
  if (invoke) {
    return invoke('tessera_oauth_google_device_poll', { deviceCode });
  }
  const capPlugin = getCapacitorNativePlugin();
  if (capPlugin) {
    return capPlugin.oauthGoogleDevicePoll({ deviceCode });
  }
  const res = await fetch('/api/oauth/google/device/poll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceCode }),
  });
  if (!res.ok) {
    try {
      const errData = (await res.json()) as { error?: string };
      return {
        status: 'error',
        error: errData?.error || `Poll failed (${res.status})`,
      };
    } catch {
      return { status: 'error', error: `Poll failed (${res.status})` };
    }
  }
  return (await res.json()) as {
    status: 'pending' | 'slow_down' | 'authorized' | 'error';
    accessToken?: string;
    expiresAt?: number;
    email?: string | null;
    error?: string;
  };
}
