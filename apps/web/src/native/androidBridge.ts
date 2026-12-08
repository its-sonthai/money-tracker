import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface NativePermissionStatus {
  isNativeAndroid: boolean;
  notificationAccessGranted: boolean;
  postNotificationsGranted: boolean;
  androidSdkInt?: number;
  isDebugBuild?: boolean;
}

export interface NativeBankDraftEvent {
  draftId: string;
  packageName: string;
  title: string;
  body: string;
  receivedAtMs: number;
}

export interface NativeQuickCategorizeEvent {
  draftId: string;
  categoryId?: string;
  note?: string;
}

export interface NativeGoogleSignInResponse {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  idToken?: string;
  authMode?: 'oauth_credential_manager' | 'android_account_picker';
}

export interface NativeGoogleDriveAuthResponse {
  granted: boolean;
  accessToken?: string;
  errorCode?: 'UNREGISTERED_ANDROID_OAUTH' | 'CANCELLED' | 'OAUTH_ERROR';
  error?: string;
}

export interface NativeAppSigningInfo {
  packageName: string;
  sha1: string;
}

interface MoneyTrackerNativePlugin {
  getAppSigningInfo(): Promise<NativeAppSigningInfo>;
  getSystemTheme(): Promise<{ theme: 'light' | 'dark' }>;
  setSystemBarTheme(options: { theme: 'light' | 'dark'; followSystem?: boolean }): Promise<void>;
  getPermissionStatus(): Promise<{
    notificationAccessGranted: boolean;
    postNotificationsGranted: boolean;
    androidSdkInt: number;
    isDebugBuild?: boolean;
  }>;
  openNotificationAccessSettings(): Promise<void>;
  requestPostNotificationsPermission(): Promise<{ granted: boolean }>;
  setAllowedPackages(options: { packages: string[] }): Promise<void>;
  fireTestOneTapNotification(options: {
    draftId: string;
    bankName: string;
    merchant: string;
    amount: number;
  }): Promise<{ posted: boolean }>;
  drainPendingEvents(): Promise<{
    drafts: NativeBankDraftEvent[];
    actions: NativeQuickCategorizeEvent[];
  }>;
  signInWithGoogle(options: { webClientId?: string }): Promise<NativeGoogleSignInResponse>;
  authorizeGoogleDrive(options: { accountEmail?: string }): Promise<NativeGoogleDriveAuthResponse>;
  signOutGoogle(): Promise<void>;
  shareTextFile(options: {
    fileName: string;
    mimeType: string;
    content: string;
    dialogTitle?: string;
  }): Promise<{ shared: boolean }>;
  printHtmlDocument(options: { jobName: string; html: string }): Promise<{ printed: boolean }>;
  addListener(
    eventName: 'bankNotificationDraft',
    listenerFunc: (event: NativeBankDraftEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'quickCategorizeAction',
    listenerFunc: (event: NativeQuickCategorizeEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'systemThemeChanged',
    listenerFunc: (event: { theme: 'light' | 'dark' }) => void
  ): Promise<PluginListenerHandle>;
}

const MoneyTrackerNative = registerPlugin<MoneyTrackerNativePlugin>('MoneyTrackerNative');

export function isNativeAndroidApp(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function getAndroidNativeStatus(): Promise<NativePermissionStatus> {
  if (!isNativeAndroidApp()) {
    return {
      isNativeAndroid: false,
      notificationAccessGranted: false,
      postNotificationsGranted: false,
    };
  }
  try {
    const res = await MoneyTrackerNative.getPermissionStatus();
    return {
      isNativeAndroid: true,
      notificationAccessGranted: res.notificationAccessGranted,
      postNotificationsGranted: res.postNotificationsGranted,
      androidSdkInt: res.androidSdkInt,
      isDebugBuild: Boolean(res.isDebugBuild),
    };
  } catch {
    return {
      isNativeAndroid: true,
      notificationAccessGranted: false,
      postNotificationsGranted: false,
    };
  }
}

export async function openAndroidNotificationAccess(): Promise<void> {
  if (!isNativeAndroidApp()) return;
  await MoneyTrackerNative.openNotificationAccessSettings();
}

export async function requestAndroidPostNotifications(): Promise<boolean> {
  if (!isNativeAndroidApp()) return false;
  try {
    const res = await MoneyTrackerNative.requestPostNotificationsPermission();
    return res.granted;
  } catch {
    return false;
  }
}

export async function syncAllowedPackagesToAndroid(packages: string[]): Promise<void> {
  if (!isNativeAndroidApp()) return;
  try {
    await MoneyTrackerNative.setAllowedPackages({ packages });
  } catch {
    // Ignore when bridge unavailable
  }
}

export async function fireNativeAndroidOneTapNotification(params: {
  draftId: string;
  bankName: string;
  merchant: string;
  amount: number;
}): Promise<boolean> {
  if (!isNativeAndroidApp()) return false;
  try {
    const res = await MoneyTrackerNative.fireTestOneTapNotification(params);
    return res.posted;
  } catch {
    return false;
  }
}

export async function getAndroidAppSigningInfo(): Promise<NativeAppSigningInfo | null> {
  if (!isNativeAndroidApp()) return null;
  try {
    return await MoneyTrackerNative.getAppSigningInfo();
  } catch {
    return null;
  }
}

export async function getAndroidSystemTheme(): Promise<'light' | 'dark' | null> {
  if (!isNativeAndroidApp()) return null;
  try {
    const res = await MoneyTrackerNative.getSystemTheme();
    return res.theme === 'dark' ? 'dark' : 'light';
  } catch {
    return null;
  }
}

export async function subscribeAndroidSystemTheme(
  onChange: (theme: 'light' | 'dark') => void
): Promise<() => void> {
  if (!isNativeAndroidApp()) return () => {};
  try {
    const handle = await MoneyTrackerNative.addListener('systemThemeChanged', (ev) => {
      onChange(ev.theme === 'dark' ? 'dark' : 'light');
    });
    return () => {
      handle.remove().catch(() => {});
    };
  } catch {
    return () => {};
  }
}

export async function syncAndroidSystemBarTheme(
  theme: 'light' | 'dark',
  followSystem = false
): Promise<void> {
  if (!isNativeAndroidApp()) return;
  try {
    await MoneyTrackerNative.setSystemBarTheme({ theme, followSystem });
  } catch {
    // Ignore when bridge unavailable
  }
}

export async function nativeGoogleSignIn(
  webClientId?: string
): Promise<NativeGoogleSignInResponse> {
  return MoneyTrackerNative.signInWithGoogle({ webClientId });
}

export async function nativeAuthorizeGoogleDrive(
  accountEmail?: string
): Promise<NativeGoogleDriveAuthResponse> {
  return MoneyTrackerNative.authorizeGoogleDrive({ accountEmail });
}

export async function nativeGoogleSignOut(): Promise<void> {
  if (!isNativeAndroidApp()) return;
  try {
    await MoneyTrackerNative.signOutGoogle();
  } catch {
    // Ignore when no credential state exists
  }
}

export async function nativeShareTextFile(options: {
  fileName: string;
  mimeType: string;
  content: string;
  dialogTitle?: string;
}): Promise<boolean> {
  if (!isNativeAndroidApp()) return false;
  try {
    const res = await MoneyTrackerNative.shareTextFile(options);
    return Boolean(res?.shared);
  } catch {
    return false;
  }
}

export async function nativePrintHtmlDocument(options: {
  jobName: string;
  html: string;
}): Promise<boolean> {
  if (!isNativeAndroidApp()) return false;
  try {
    const res = await MoneyTrackerNative.printHtmlDocument(options);
    return Boolean(res?.printed);
  } catch {
    return false;
  }
}

export async function subscribeNativeAndroidEvents(handlers: {
  onDraft: (event: NativeBankDraftEvent) => void;
  onAction: (event: NativeQuickCategorizeEvent) => void;
}): Promise<() => void> {
  if (!isNativeAndroidApp()) return () => {};

  const handles: PluginListenerHandle[] = [];
  try {
    handles.push(await MoneyTrackerNative.addListener('bankNotificationDraft', handlers.onDraft));
    handles.push(await MoneyTrackerNative.addListener('quickCategorizeAction', handlers.onAction));

    // Drain any events captured while WebView was paused/backgrounded
    const pending = await MoneyTrackerNative.drainPendingEvents();
    for (const draft of pending.drafts ?? []) {
      handlers.onDraft(draft);
    }
    for (const action of pending.actions ?? []) {
      handlers.onAction(action);
    }
  } catch {
    // Ignore bridge setup errors in web mode
  }

  return () => {
    for (const h of handles) {
      h.remove().catch(() => {});
    }
  };
}
