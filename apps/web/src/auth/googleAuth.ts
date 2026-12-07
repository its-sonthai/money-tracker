import type { AuthUserProfile } from '@money-tracker/core';
import {
  isNativeAndroidApp,
  nativeGoogleSignIn,
  nativeGoogleSignOut,
} from '../native/androidBridge.ts';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          disableAutoSelect?: () => void;
        };
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (response: { access_token?: string; error?: string; error_description?: string }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => { requestAccessToken: (overrideConfig?: { prompt?: string }) => void };
        };
      };
    };
  }
}

export function getEnvGoogleWebClientId(): string {
  const val = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_GOOGLE_WEB_CLIENT_ID;
  return val?.trim() ?? '';
}

export function resolveGoogleWebClientId(savedClientId?: string): string {
  return (savedClientId?.trim() || getEnvGoogleWebClientId()).trim();
}

let gisScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisScriptPromise) return gisScriptPromise;

  gisScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Identity Services')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Unable to load Google Identity Services (check internet connection).'));
    };
    document.head.appendChild(script);
  });

  return gisScriptPromise;
}

export interface GoogleSignInResult {
  ok: boolean;
  user?: AuthUserProfile;
  errorCode?: 'MISSING_CLIENT_ID' | 'CANCELLED' | 'NATIVE_ERROR' | 'WEB_ERROR';
  errorMessage?: string;
}

/**
 * Executes real Google Sign-In on both Android (Jetpack Credential Manager) and Web (Google Identity Services).
 * Never fabricates a Google session when OAuth Client ID is missing.
 */
export async function performGoogleSignIn(savedClientId?: string): Promise<GoogleSignInResult> {
  const clientId = resolveGoogleWebClientId(savedClientId);

  // Native Android path (Credential Manager can also fall back to strings.xml / google-services.json)
  if (isNativeAndroidApp()) {
    try {
      const res = await nativeGoogleSignIn(clientId || undefined);
      return {
        ok: true,
        user: {
          id: res.id || res.email,
          name: res.name || res.email.split('@')[0] || 'Google User',
          email: res.email,
          avatarUrl: res.avatarUrl || undefined,
          idToken: res.idToken || undefined,
          provider: 'google',
          signedInAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = err instanceof Error ? err.message : String(err);
      if (code === 'MISSING_CLIENT_ID' || msg.includes('MISSING_CLIENT_ID') || msg.includes('not configured')) {
        return {
          ok: false,
          errorCode: 'MISSING_CLIENT_ID',
          errorMessage: msg,
        };
      }
      if (code === 'CANCELLED' || /cancel/i.test(msg)) {
        return {
          ok: false,
          errorCode: 'CANCELLED',
          errorMessage: msg,
        };
      }
      return {
        ok: false,
        errorCode: 'NATIVE_ERROR',
        errorMessage: msg,
      };
    }
  }

  // Web path (Google Identity Services OAuth2)
  if (!clientId) {
    return {
      ok: false,
      errorCode: 'MISSING_CLIENT_ID',
      errorMessage: 'VITE_GOOGLE_WEB_CLIENT_ID is not configured yet.',
    };
  }

  try {
    await loadGoogleIdentityScript();
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      return {
        ok: false,
        errorCode: 'WEB_ERROR',
        errorMessage: 'Google Identity Services SDK did not initialize.',
      };
    }

    const token = await new Promise<string>((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        prompt: 'select_account',
        callback: (resp) => {
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error_description || resp.error || 'Google sign-in cancelled'));
          } else {
            resolve(resp.access_token);
          }
        },
        error_callback: (err) => {
          reject(new Error(err.message || err.type || 'Google sign-in popup closed'));
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    });

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!userInfoRes.ok) {
      throw new Error('Failed to fetch Google user profile.');
    }
    const profile = (await userInfoRes.json()) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
    };

    if (!profile.email) {
      throw new Error('Google profile did not include an email address.');
    }

    return {
      ok: true,
      user: {
        id: profile.sub || profile.email,
        name: profile.name || profile.email.split('@')[0],
        email: profile.email,
        avatarUrl: profile.picture,
        provider: 'google',
        signedInAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errorCode: /cancel|closed/i.test(msg) ? 'CANCELLED' : 'WEB_ERROR',
      errorMessage: msg,
    };
  }
}

export async function performGoogleSignOut(): Promise<void> {
  if (isNativeAndroidApp()) {
    await nativeGoogleSignOut();
  } else {
    try {
      window.google?.accounts?.id?.disableAutoSelect?.();
    } catch {
      // Ignore
    }
  }
}
