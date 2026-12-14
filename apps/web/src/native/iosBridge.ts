export interface NativeIOSInfo {
  platform: 'ios';
  appVersion: string;
  isDebugBuild: boolean;
  notificationsAuthorized: boolean;
}

export interface NativeIOSShortcutDraft {
  draftId: string;
  amountVND: number;
  merchant: string;
  cardName?: string;
  receivedAtMs: number;
  source: string;
}

export interface NativeIOSQuickAction {
  draftId: string;
  categoryId?: string;
  note?: string;
  actedAtMs: number;
}

interface MoneyTrackerIOSHost {
  platform: 'ios';
  invoke<T = unknown>(action: string, payload?: Record<string, unknown>): Promise<T>;
}

declare global {
  interface Window {
    __MONEY_TRACKER_IOS__?: MoneyTrackerIOSHost;
  }
}

export function isNativeIOSApp(): boolean {
  return typeof window !== 'undefined' && window.__MONEY_TRACKER_IOS__?.platform === 'ios';
}

async function invokeIOS<T>(action: string, payload?: Record<string, unknown>): Promise<T | null> {
  if (!isNativeIOSApp() || !window.__MONEY_TRACKER_IOS__) return null;
  try {
    return await window.__MONEY_TRACKER_IOS__.invoke<T>(action, payload);
  } catch {
    return null;
  }
}

export async function getIOSNativeInfo(): Promise<NativeIOSInfo | null> {
  return invokeIOS<NativeIOSInfo>('getInfo');
}

export async function nativeIOSSaveVaultSnapshot(json: string): Promise<boolean> {
  const res = await invokeIOS<{ saved?: boolean }>('saveVaultSnapshot', { json });
  return Boolean(res?.saved);
}

export async function nativeIOSLoadVaultSnapshot(): Promise<string | null> {
  const res = await invokeIOS<{ json?: string | null }>('loadVaultSnapshot');
  return typeof res?.json === 'string' && res.json.length > 0 ? res.json : null;
}

export async function nativeIOSSetTheme(mode: 'light' | 'dark' | 'system'): Promise<void> {
  await invokeIOS('setTheme', { mode });
}

export async function nativeIOSHaptic(style: 'light' | 'medium' | 'success' | 'warning' = 'light'): Promise<void> {
  await invokeIOS('haptic', { style });
}

export async function nativeIOSShareTextFile(params: {
  fileName: string;
  mimeType: string;
  content: string;
  dialogTitle?: string;
}): Promise<boolean> {
  const res = await invokeIOS<{ shared?: boolean }>('shareTextFile', params);
  return Boolean(res?.shared);
}

export async function nativeIOSPrintHtmlDocument(params: {
  jobName: string;
  html: string;
}): Promise<boolean> {
  const res = await invokeIOS<{ printed?: boolean }>('printHtmlDocument', params);
  return Boolean(res?.printed);
}

export async function nativeIOSRequestNotifications(): Promise<boolean> {
  const res = await invokeIOS<{ granted?: boolean }>('requestNotifications');
  return Boolean(res?.granted);
}

export async function nativeIOSDrainShortcutDrafts(): Promise<{
  drafts: NativeIOSShortcutDraft[];
  actions: NativeIOSQuickAction[];
}> {
  const res = await invokeIOS<{
    drafts?: NativeIOSShortcutDraft[];
    actions?: NativeIOSQuickAction[];
  }>('drainShortcutDrafts');
  return {
    drafts: Array.isArray(res?.drafts) ? res.drafts : [],
    actions: Array.isArray(res?.actions) ? res.actions : [],
  };
}

export function subscribeIOSDraftUpdates(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = () => handler();
  window.addEventListener('mt-ios-drafts-updated', listener);
  return () => window.removeEventListener('mt-ios-drafts-updated', listener);
}
