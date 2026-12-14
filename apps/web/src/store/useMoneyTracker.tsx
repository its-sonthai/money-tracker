import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildTransactionFingerprint,
  checkDuplicateTransaction,
  computeNetWorthOverview,
  createEmptyInitialState,
  createInternalTransferPair,
  createRuleFromCorrection,
  decryptVaultJson,
  detectSpendingAnomalies,
  evaluateAllBudgets,
  extractCloudSnapshot,
  formatVND,
  generateId,
  generateMonthlyReport,
  hashPasscode,
  isLegacyPasscodeHash,
  isValidCloudSnapshot,
  mergeCloudAndLocalState,
  normalizeText,
  parseBankNotification,
  suggestCategory,
  toMonthKey,
  verifyPasscode,
  type Account,
  type AccountType,
  type AnomalyAlert,
  type AnomalyConfig,
  type AppLanguage,
  type AuditLogEntry,
  type AuthUserProfile,
  type Budget,
  type BudgetEvaluation,
  type CategorizationRule,
  type Category,
  type CategoryScope,
  type EncryptedVaultPayload,
  type MoneyTrackerState,
  type MonthlyFinancialReport,
  type NetWorthOverview,
  type RawBankNotification,
  type SubscriptionTier,
  type ThemeMode,
  type Transaction,
  type TransactionAttachment,
  type TransactionDirection,
  type TransactionKind,
  type TransactionSource,
  type VietnamBankCode,
} from '@money-tracker/core';
import {
  fireNativeAndroidOneTapNotification,
  getAndroidSystemTheme,
  isNativeAndroidApp,
  subscribeAndroidSystemTheme,
  subscribeNativeAndroidEvents,
  syncAllowedPackagesToAndroid,
  syncAndroidSystemBarTheme,
} from '../native/androidBridge.ts';
import {
  isNativeIOSApp,
  nativeIOSDrainShortcutDrafts,
  nativeIOSLoadVaultSnapshot,
  nativeIOSSaveVaultSnapshot,
  nativeIOSSetTheme,
  subscribeIOSDraftUpdates,
} from '../native/iosBridge.ts';
import { authorizeGoogleDriveAccess, performGoogleSignOut } from '../auth/googleAuth.ts';
import {
  downloadDriveVault,
  DriveSyncError,
  findDriveVaultFile,
  uploadDriveVault,
} from '../sync/googleDriveSync.ts';
import {
  getCategoryDisplayName,
  TRANSLATIONS,
  type Translations,
} from '../i18n/translations.ts';

const LEGACY_DEMO_STORAGE_KEY = 'money_tracker_vault_v1';
const STORAGE_KEY = 'money_tracker_vault_v2';
const LANG_STORAGE_KEY = 'money_tracker_lang_v1';
const THEME_SYSTEM_MIGRATION_KEY = 'money_tracker_theme_system_default_v1';
const SESSION_DRIVE_TOKEN_KEY = 'money_tracker_drive_token_session';

export interface ActiveOneTapToast {
  transaction: Transaction;
  bankName: string;
  isSimulation: boolean;
}

export interface SimulationOutcome {
  status: 'created' | 'duplicate' | 'blocked_sensitive' | 'ignored_not_allowlisted' | 'ignored_non_transaction';
  message: string;
  transaction?: Transaction;
}

export interface UndoDeleteBanner {
  transactionId: string;
  label: string;
  isTransferPair: boolean;
}

interface MoneyTrackerContextValue {
  state: MoneyTrackerState;
  t: Translations;
  lang: AppLanguage;
  catLabel: (category?: Category) => string;
  isLocked: boolean;
  activeToast: ActiveOneTapToast | null;
  dismissToast: () => void;
  netWorth: NetWorthOverview;
  pendingTransactions: Transaction[];
  budgetEvaluations: BudgetEvaluation[];
  anomalies: AnomalyAlert[];
  currentMonthReport: MonthlyFinancialReport;
  getReportForMonth: (monthKey: string) => MonthlyFinancialReport;

  // Auth, Cloud Sync & Language
  setLanguage: (lang: AppLanguage) => void;
  setGoogleWebClientId: (clientId: string) => void;
  completeSignInWithGoogle: (
    user: AuthUserProfile,
    driveAccessToken?: string,
    driveAuthError?: string
  ) => void;
  continueAsLocalGuest: () => void;
  signOut: () => Promise<void>;
  openAuthScreen: () => void;
  syncDriveNow: () => Promise<{ ok: boolean; message: string }>;
  toggleAutoCloudSync: () => void;
  cloudBanner: string | null;
  dismissCloudBanner: () => void;
  storageWarning: string | null;
  dismissStorageWarning: () => void;
  restoreFromEncryptedBackup: (
    rawJson: string,
    passphrase: string
  ) => Promise<{ ok: boolean; message: string }>;

  // Transactions
  addManualTransaction: (params: {
    accountId?: string;
    kind: TransactionKind;
    direction: TransactionDirection;
    amount: number;
    occurredAt: string;
    merchant: string;
    categoryId?: string;
    subcategoryId?: string;
    note?: string;
    tags?: string[];
    source?: TransactionSource;
    referenceId?: string;
    rawDescription?: string;
  }) => { ok: boolean; duplicateReason?: string; transaction?: Transaction };

  addInternalTransfer: (params: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    occurredAt: string;
    note?: string;
  }) => { ok: boolean; error?: string };

  confirmTransactionCategory: (params: {
    transactionId: string;
    categoryId: string;
    subcategoryId?: string;
    kind?: TransactionKind;
    note?: string;
    rememberRule?: boolean;
  }) => void;

  updateTransaction: (
    transactionId: string,
    patch: Partial<
      Pick<
        Transaction,
        | 'merchant'
        | 'amount'
        | 'occurredAt'
        | 'accountId'
        | 'categoryId'
        | 'subcategoryId'
        | 'kind'
        | 'note'
        | 'tags'
        | 'locationLabel'
        | 'linkedContact'
        | 'categoryStatus'
      >
    >,
    rememberRule?: boolean
  ) => void;

  attachReceipt: (transactionId: string, attachment: Omit<TransactionAttachment, 'id' | 'createdAt'>) => void;
  deleteTransaction: (transactionId: string) => void;
  restoreTransaction: (transactionId: string) => void;
  undoDeleteBanner: UndoDeleteBanner | null;
  dismissUndoDelete: () => void;

  simulateBankNotification: (notification: RawBankNotification) => SimulationOutcome;
  importCsvTransactions: (params: {
    accountId?: string;
    rows: {
      occurredAt: string;
      amount: number;
      direction: TransactionDirection;
      description: string;
      referenceId?: string;
      categoryHint?: string;
      kindHint?: TransactionKind;
    }[];
  }) => { imported: number; skippedDuplicates: number };

  // Accounts
  addAccount: (params: {
    name: string;
    accountType: AccountType;
    bankCode?: VietnamBankCode;
    openingBalance: number;
    maskedNumber?: string;
    color: string;
  }) => Account;
  updateAccount: (
    accountId: string,
    patch: Partial<Pick<Account, 'name' | 'openingBalance' | 'accountType' | 'bankCode' | 'color'>>
  ) => void;
  archiveAccount: (accountId: string) => void;
  updateAccountBalanceSource: (accountId: string, openingBalance: number) => void;

  // Categories & Rules
  addCustomCategory: (params: {
    name: string;
    appliesTo: CategoryScope;
    parentId?: string;
    color: string;
    icon: string;
  }) => void;
  updateCustomCategory: (categoryId: string, patch: Partial<Pick<Category, 'name' | 'color' | 'appliesTo'>>) => void;
  deleteCustomCategory: (categoryId: string) => void;
  addRule: (rule: Omit<CategorizationRule, 'id' | 'hitCount' | 'createdAt' | 'updatedAt'>) => void;
  toggleRule: (ruleId: string) => void;
  deleteRule: (ruleId: string) => void;

  // Budgets & Anomalies
  addBudget: (budget: Omit<Budget, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateBudget: (
    budgetId: string,
    patch: Partial<
      Pick<
        Budget,
        'name' | 'periodType' | 'categoryId' | 'amountLimit' | 'startDate' | 'endDate' | 'alertThresholds'
      >
    >
  ) => void;
  toggleBudgetAlerts: (budgetId: string) => void;
  deleteBudget: (budgetId: string) => void;
  updateAnomalyConfig: (patch: Partial<AnomalyConfig>) => void;
  dismissAnomaly: (anomalyId: string) => void;
  restoreDismissedAnomalies: () => void;

  // Settings & Security
  toggleAllowedBankApp: (bankCode: VietnamBankCode) => void;
  setAllBankAppsEnabled: (enabled: boolean) => void;
  linkBankAppAccount: (bankCode: VietnamBankCode, accountId: string) => void;
  updateNotificationSettings: (patch: Partial<MoneyTrackerState['notificationSettings']>) => void;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  isBalanceHidden: boolean;
  formatMoney: (
    amount: number,
    opts?: { compact?: boolean; signed?: boolean; maskStyle?: 'hero' | 'standard' | 'short' }
  ) => string;
  togglePrivacyBlur: () => void;
  setTier: (tier: SubscriptionTier) => void;
  setPasscode: (passcode: string | null) => Promise<void>;
  unlockVault: (passcode: string) => Promise<boolean>;
  lockVaultNow: () => void;
  recordAudit: (action: string, entityType: string, summary: string, entityId?: string) => void;
  clearAllData: () => void;
}

const MoneyTrackerContext = createContext<MoneyTrackerContextValue | null>(null);

function detectDefaultLanguage(): AppLanguage {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'vi' || saved === 'en') return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return 'vi';
}

function loadState(): MoneyTrackerState {
  try {
    // Clear legacy v1 demo seed automatically so existing APK upgrades start strictly clean (0 VND)
    if (localStorage.getItem(LEGACY_DEMO_STORAGE_KEY)) {
      localStorage.removeItem(LEGACY_DEMO_STORAGE_KEY);
    }

    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MoneyTrackerState;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.accounts)) {
        const migratedSystemDefault = localStorage.getItem(THEME_SYSTEM_MIGRATION_KEY) === '1';
        let normalizedTheme: ThemeMode =
          parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'system'
            ? parsed.theme
            : 'system';
        if (!migratedSystemDefault) {
          normalizedTheme = 'system';
          localStorage.setItem(THEME_SYSTEM_MIGRATION_KEY, '1');
        }
        return {
          ...parsed,
          theme: normalizedTheme,
          language: parsed.language === 'en' ? 'en' : 'vi',
          cloudSync: parsed.cloudSync ?? {
            provider: parsed.user?.provider === 'google' ? 'google_drive_appdata' : 'none',
            status: parsed.user?.provider === 'google' ? 'auth_required' : 'offline_local_only',
            autoSyncEnabled: true,
          },
        };
      }
    }
    localStorage.setItem(THEME_SYSTEM_MIGRATION_KEY, '1');
  } catch {
    // Fallback to fresh empty state
  }
  return createEmptyInitialState(detectDefaultLanguage());
}

function readSessionDriveToken(): string | null {
  try {
    return sessionStorage.getItem(SESSION_DRIVE_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeSessionDriveToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(SESSION_DRIVE_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(SESSION_DRIVE_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

export const MoneyTrackerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<MoneyTrackerState>(() => loadState());
  const stateRef = useRef<MoneyTrackerState>(state);
  stateRef.current = state;

  const driveTokenRef = useRef<string | null>(readSessionDriveToken());
  const suppressAutoUploadRef = useRef<boolean>(false);
  const lastUploadedRevRef = useRef<string>('');

  const [isLocked, setIsLocked] = useState<boolean>(() =>
    Boolean(state.securitySettings.passcodeEnabled && state.securitySettings.passcodeHash)
  );
  const [activeToast, setActiveToast] = useState<ActiveOneTapToast | null>(null);
  const [cloudBanner, setCloudBanner] = useState<string | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [undoDeleteBanner, setUndoDeleteBanner] = useState<UndoDeleteBanner | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const dismissCloudBanner = useCallback(() => setCloudBanner(null), []);
  const dismissStorageWarning = useCallback(() => setStorageWarning(null), []);
  const dismissUndoDelete = useCallback(() => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoDeleteBanner(null);
  }, []);

  // Track real-time OS Dark/Light preference (Web matchMedia + Native Android uiMode)
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  useEffect(() => {
    const cleanups: (() => void)[] = [];

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      const onMediaChange = (e: MediaQueryListEvent) => {
        setSystemTheme(e.matches ? 'dark' : 'light');
      };
      if (typeof media.addEventListener === 'function') {
        media.addEventListener('change', onMediaChange);
        cleanups.push(() => media.removeEventListener('change', onMediaChange));
      } else if (typeof media.addListener === 'function') {
        media.addListener(onMediaChange);
        cleanups.push(() => media.removeListener(onMediaChange));
      }
    }

    let cancelled = false;
    void getAndroidSystemTheme().then((nativeTheme) => {
      if (!cancelled && nativeTheme) {
        setSystemTheme(nativeTheme);
      }
    });
    void subscribeAndroidSystemTheme((nativeTheme) => {
      if (!cancelled) {
        setSystemTheme(nativeTheme);
      }
    }).then((unsub) => {
      if (cancelled) {
        unsub();
      } else {
        cleanups.push(unsub);
      }
    });

    return () => {
      cancelled = true;
      for (const fn of cleanups) fn();
    };
  }, []);

  const resolvedTheme: 'light' | 'dark' =
    state.theme === 'system' ? systemTheme : state.theme;

  // Hydrate from native iOS Application Support backup if WKWebView localStorage was empty/evicted
  const iosHydratedRef = useRef<boolean>(!isNativeIOSApp());
  useEffect(() => {
    if (!isNativeIOSApp()) return;
    let cancelled = false;
    void nativeIOSLoadVaultSnapshot().then((raw) => {
      if (cancelled) return;
      try {
        const hasLocal = Boolean(localStorage.getItem(STORAGE_KEY));
        if (!hasLocal && raw) {
          const parsed = JSON.parse(raw) as MoneyTrackerState;
          if (parsed && parsed.version === 2 && Array.isArray(parsed.accounts)) {
            setState(parsed);
            if (parsed.securitySettings?.passcodeEnabled && parsed.securitySettings?.passcodeHash) {
              setIsLocked(true);
            }
          }
        }
      } catch {
        // Ignore malformed native snapshot
      } finally {
        iosHydratedRef.current = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist to localStorage (surface visible warning instead of silently dropping writes on quota exhaustion)
  useEffect(() => {
    try {
      const serialized = JSON.stringify(state);
      localStorage.setItem(STORAGE_KEY, serialized);
      localStorage.setItem(LANG_STORAGE_KEY, state.language);
      setStorageWarning((prev) => (prev ? null : prev));
      if (isNativeIOSApp() && iosHydratedRef.current) {
        void nativeIOSSaveVaultSnapshot(serialized);
      }
    } catch {
      setStorageWarning(
        state.language === 'vi'
          ? 'Bộ nhớ cục bộ gần đầy — không thể lưu thay đổi mới nhất. Hãy xuất sao lưu hoặc xóa bớt ảnh hóa đơn cũ.'
          : 'Local storage quota reached — latest change could not be persisted. Export a backup or remove large receipt images.'
      );
    }
  }, [state]);

  // Apply resolved light/dark theme & lang attribute to <html>, update theme-color meta, and sync Android system bars
  useEffect(() => {
    const root = document.documentElement;
    root.lang = state.language;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const themeColor = resolvedTheme === 'dark' ? '#090B0E' : '#F5F6F8';
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', themeColor);

    void syncAndroidSystemBarTheme(resolvedTheme, state.theme === 'system');
    if (isNativeIOSApp()) {
      void nativeIOSSetTheme(state.theme);
    }
  }, [resolvedTheme, state.theme, state.language]);

  const lang: AppLanguage = state.language;
  const t: Translations = TRANSLATIONS[lang];
  const catLabel = useCallback(
    (category?: Category) => getCategoryDisplayName(category, lang),
    [lang]
  );

  const appendAudit = (
    prev: MoneyTrackerState,
    action: string,
    entityType: string,
    summary: string,
    entityId?: string
  ): AuditLogEntry[] => {
    const entry: AuditLogEntry = {
      id: generateId('aud'),
      action,
      entityType,
      entityId,
      summary,
      createdAt: new Date().toISOString(),
    };
    return [entry, ...prev.auditLogs].slice(0, 120);
  };

  const recordAudit = useCallback(
    (action: string, entityType: string, summary: string, entityId?: string) => {
      setState((prev) => ({
        ...prev,
        auditLogs: appendAudit(prev, action, entityType, summary, entityId),
      }));
    },
    []
  );

  const dismissToast = useCallback(() => setActiveToast(null), []);

  // Auth & Language actions
  const setLanguage = useCallback((nextLang: AppLanguage) => {
    setState((prev) => ({ ...prev, language: nextLang }));
  }, []);

  const setGoogleWebClientId = useCallback((clientId: string) => {
    setState((prev) => ({ ...prev, googleWebClientId: clientId.trim() || undefined }));
  }, []);

  const runDriveTwoWaySync = useCallback(
    async (accessToken: string): Promise<{ ok: boolean; message: string }> => {
      const current = stateRef.current;
      const isVi = current.language === 'vi';
      setState((prev) => ({
        ...prev,
        cloudSync: {
          ...prev.cloudSync,
          provider: 'google_drive_appdata',
          status: 'restoring',
          lastError: undefined,
        },
      }));

      try {
        const existingFile = await findDriveVaultFile(accessToken);
        let workingState = stateRef.current;
        let fileId = existingFile?.id;
        let restoredSummaryMsg: string | null = null;

        if (existingFile) {
          const cloudSnapshot = await downloadDriveVault(accessToken, existingFile.id);
          const { mergedState, summary } = mergeCloudAndLocalState(workingState, cloudSnapshot);
          workingState = mergedState;

          suppressAutoUploadRef.current = true;
          setState((prev) => ({
            ...mergedState,
            user: prev.user,
            googleWebClientId: prev.googleWebClientId,
            hasCompletedOnboarding: prev.hasCompletedOnboarding,
            securitySettings: prev.securitySettings,
            allowedBankApps: prev.allowedBankApps,
            cloudSync: {
              ...prev.cloudSync,
              provider: 'google_drive_appdata',
              status: summary.mode === 'merged_both' ? 'syncing' : 'synced',
              driveFileId: existingFile.id,
              lastSyncedAt: existingFile.modifiedTime ?? new Date().toISOString(),
              lastError: undefined,
            },
            auditLogs: appendAudit(
              prev,
              summary.mode === 'restored_from_cloud' ? 'DRIVE_DATA_RESTORED' : 'DRIVE_DATA_MERGED',
              'cloud_sync',
              `Google Drive AppData ${summary.mode === 'restored_from_cloud' ? 'restored' : 'merged'} (${summary.totalAccounts} accounts, ${summary.totalTransactions} transactions).`
            ),
          }));

          restoredSummaryMsg =
            summary.mode === 'restored_from_cloud'
              ? isVi
                ? `Đã tự động khôi phục ${summary.totalAccounts} ví và ${summary.totalTransactions} giao dịch từ Google Drive.`
                : `Automatically restored ${summary.totalAccounts} account(s) and ${summary.totalTransactions} transaction(s) from Google Drive.`
              : isVi
                ? `Đã gộp & đồng bộ ${summary.totalTransactions} giao dịch với Google Drive.`
                : `Merged & synced ${summary.totalTransactions} transaction(s) with Google Drive.`;

          // Always push merged result back so cloud stays 100% up-to-date
          if (summary.mode === 'merged_both') {
            const uploaded = await uploadDriveVault(
              accessToken,
              extractCloudSnapshot(workingState),
              existingFile.id
            );
            fileId = uploaded.fileId;
            setState((prev) => ({
              ...prev,
              cloudSync: {
                ...prev.cloudSync,
                provider: 'google_drive_appdata',
                status: 'synced',
                driveFileId: uploaded.fileId,
                lastSyncedAt: uploaded.modifiedTime,
                lastError: undefined,
              },
            }));
          }
        } else {
          // First time using Google Drive AppData — create initial vault file
          const uploaded = await uploadDriveVault(
            accessToken,
            extractCloudSnapshot(workingState)
          );
          fileId = uploaded.fileId;
          setState((prev) => ({
            ...prev,
            cloudSync: {
              ...prev.cloudSync,
              provider: 'google_drive_appdata',
              status: 'synced',
              driveFileId: uploaded.fileId,
              lastSyncedAt: uploaded.modifiedTime,
              lastError: undefined,
            },
            auditLogs: appendAudit(
              prev,
              'DRIVE_VAULT_CREATED',
              'cloud_sync',
              'Initialized private money-tracker-vault.json in Google Drive AppData.'
            ),
          }));
          restoredSummaryMsg = isVi
            ? 'Đã kết nối Google Drive AppData — dữ liệu của bạn sẽ tự động sao lưu.'
            : 'Connected to Google Drive AppData — your data will now back up automatically.';
        }

        if (restoredSummaryMsg) {
          setCloudBanner(restoredSummaryMsg);
        }
        return {
          ok: true,
          message: restoredSummaryMsg || (isVi ? 'Đã đồng bộ Google Drive.' : 'Synced with Google Drive.'),
        };
      } catch (err) {
        const isAuth = err instanceof DriveSyncError && err.isAuthExpired;
        const errMsg = err instanceof Error ? err.message : String(err);
        if (isAuth) {
          driveTokenRef.current = null;
          writeSessionDriveToken(null);
        }
        setState((prev) => ({
          ...prev,
          cloudSync: {
            ...prev.cloudSync,
            provider: 'google_drive_appdata',
            status: isAuth ? 'auth_required' : 'error',
            lastError: errMsg,
          },
        }));
        return { ok: false, message: errMsg };
      }
    },
    []
  );

  const completeSignInWithGoogle = useCallback(
    (user: AuthUserProfile, driveAccessToken?: string, driveAuthError?: string) => {
      if (driveAccessToken) {
        driveTokenRef.current = driveAccessToken;
        writeSessionDriveToken(driveAccessToken);
      }

      setState((prev) => ({
        ...prev,
        user,
        hasCompletedOnboarding: true,
        cloudSync: {
          ...prev.cloudSync,
          provider: 'google_drive_appdata',
          status: driveAccessToken ? 'restoring' : 'auth_required',
          lastError: driveAccessToken ? undefined : driveAuthError,
        },
        auditLogs: appendAudit(
          prev,
          'GOOGLE_SIGNED_IN',
          'auth',
          `Linked Google account (${user.email}).`,
          user.id
        ),
      }));

      if (driveAccessToken) {
        setTimeout(() => {
          void runDriveTwoWaySync(driveAccessToken);
        }, 50);
      }
    },
    [runDriveTwoWaySync]
  );

  const syncDriveNow = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    const cur = stateRef.current;
    if (!cur.user || cur.user.provider !== 'google') {
      return {
        ok: false,
        message:
          cur.language === 'vi'
            ? 'Hãy đăng nhập tài khoản Google trước khi đồng bộ Google Drive.'
            : 'Sign in with Google before syncing to Google Drive.',
      };
    }

    let token = driveTokenRef.current;
    if (!token) {
      const auth = await authorizeGoogleDriveAccess(cur.googleWebClientId, cur.user.email);
      if (!auth.ok || !auth.accessToken) {
        const errMsg = auth.error || 'Google Drive permission required.';
        setState((prev) => ({
          ...prev,
          cloudSync: {
            ...prev.cloudSync,
            provider: 'google_drive_appdata',
            status: 'auth_required',
            lastError: errMsg,
          },
        }));
        return { ok: false, message: errMsg };
      }
      token = auth.accessToken;
      driveTokenRef.current = token;
      writeSessionDriveToken(token);
    }

    return runDriveTwoWaySync(token);
  }, [runDriveTwoWaySync]);

  const toggleAutoCloudSync = useCallback(() => {
    setState((prev) => ({
      ...prev,
      cloudSync: {
        ...prev.cloudSync,
        autoSyncEnabled: !prev.cloudSync.autoSyncEnabled,
      },
    }));
  }, []);

  const restoreFromEncryptedBackup = useCallback(
    async (rawJson: string, passphrase: string): Promise<{ ok: boolean; message: string }> => {
      const isVi = stateRef.current.language === 'vi';
      try {
        const payload = JSON.parse(rawJson) as EncryptedVaultPayload;
        const plain = await decryptVaultJson(payload, passphrase);
        const parsed = JSON.parse(plain) as MoneyTrackerState;
        const snap = isValidCloudSnapshot(parsed) ? parsed : extractCloudSnapshot(parsed);
        const { mergedState, summary } = mergeCloudAndLocalState(stateRef.current, snap);

        setState((prev) => ({
          ...mergedState,
          user: prev.user,
          googleWebClientId: prev.googleWebClientId,
          hasCompletedOnboarding: true,
          cloudSync: prev.cloudSync,
          auditLogs: appendAudit(
            prev,
            'ENCRYPTED_BACKUP_RESTORED',
            'security',
            `Restored ${summary.totalAccounts} accounts and ${summary.totalTransactions} transactions from AES-256 backup.`
          ),
        }));

        return {
          ok: true,
          message: isVi
            ? `Đã khôi phục ${summary.totalAccounts} ví và ${summary.totalTransactions} giao dịch từ file sao lưu.`
            : `Restored ${summary.totalAccounts} account(s) and ${summary.totalTransactions} transaction(s) from backup.`,
        };
      } catch (err) {
        return {
          ok: false,
          message: isVi
            ? 'Không thể giải mã bản sao lưu (sai mật khẩu hoặc file không hợp lệ).'
            : err instanceof Error
              ? err.message
              : 'Failed to decrypt backup (wrong passphrase or invalid file).',
        };
      }
    },
    []
  );

  // Automatic debounced cloud backup to Google Drive AppData whenever financial data changes
  const syncableRevision = useMemo(
    () =>
      JSON.stringify({
        a: state.accounts,
        t: state.transactions,
        b: state.budgets,
        r: state.rules,
        c: state.categories,
        an: state.anomalyConfig,
        d: state.dismissedAnomalyIds,
        n: state.notificationSettings,
      }),
    [
      state.accounts,
      state.transactions,
      state.budgets,
      state.rules,
      state.categories,
      state.anomalyConfig,
      state.dismissedAnomalyIds,
      state.notificationSettings,
    ]
  );

  useEffect(() => {
    if (!state.user || state.user.provider !== 'google') return;
    if (!state.cloudSync.autoSyncEnabled) return;
    if (suppressAutoUploadRef.current) {
      suppressAutoUploadRef.current = false;
      lastUploadedRevRef.current = syncableRevision;
      return;
    }
    if (syncableRevision === lastUploadedRevRef.current) return;
    const token = driveTokenRef.current;
    if (!token) return;

    const timer = window.setTimeout(async () => {
      const latest = stateRef.current;
      if (!latest.user || !driveTokenRef.current) return;
      setState((prev) => ({
        ...prev,
        cloudSync: { ...prev.cloudSync, status: 'syncing', lastError: undefined },
      }));
      try {
        const uploaded = await uploadDriveVault(
          driveTokenRef.current,
          extractCloudSnapshot(latest),
          latest.cloudSync.driveFileId
        );
        lastUploadedRevRef.current = syncableRevision;
        setState((prev) => ({
          ...prev,
          cloudSync: {
            ...prev.cloudSync,
            provider: 'google_drive_appdata',
            status: 'synced',
            driveFileId: uploaded.fileId,
            lastSyncedAt: uploaded.modifiedTime,
            lastError: undefined,
          },
        }));
      } catch (err) {
        const isAuth = err instanceof DriveSyncError && err.isAuthExpired;
        if (isAuth) {
          driveTokenRef.current = null;
          writeSessionDriveToken(null);
        }
        setState((prev) => ({
          ...prev,
          cloudSync: {
            ...prev.cloudSync,
            status: isAuth ? 'auth_required' : 'error',
            lastError: err instanceof Error ? err.message : String(err),
          },
        }));
      }
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [syncableRevision, state.user, state.cloudSync.autoSyncEnabled]);

  const continueAsLocalGuest = useCallback(() => {
    setState((prev) => ({
      ...prev,
      hasCompletedOnboarding: true,
    }));
  }, []);

  const openAuthScreen = useCallback(() => {
    setState((prev) => ({
      ...prev,
      hasCompletedOnboarding: false,
    }));
  }, []);

  const signOut = useCallback(async () => {
    driveTokenRef.current = null;
    writeSessionDriveToken(null);
    await performGoogleSignOut();
    setState((prev) => ({
      ...prev,
      user: null,
      hasCompletedOnboarding: false,
      cloudSync: {
        provider: 'none',
        status: 'offline_local_only',
        autoSyncEnabled: prev.cloudSync.autoSyncEnabled,
      },
      auditLogs: appendAudit(prev, 'SIGNED_OUT', 'auth', 'Signed out of Google account.'),
    }));
  }, []);

  const makeDefaultCashWallet = (language: AppLanguage): Account => {
    const now = new Date().toISOString();
    return {
      id: generateId('acc'),
      name: language === 'vi' ? 'Ví tiền mặt' : 'Cash Wallet',
      accountType: 'cash',
      currency: 'VND',
      openingBalance: 0,
      balanceSource: 'manual',
      syncStatus: 'manual',
      color: '#10B981',
      icon: 'wallet',
      includeInNetWorth: true,
      createdAt: now,
      updatedAt: now,
    };
  };

  const addManualTransaction = useCallback<MoneyTrackerContextValue['addManualTransaction']>(
    (params) => {
      const safeAmount = Math.round(params.amount);
      if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
        return {
          ok: false,
          duplicateReason:
            state.language === 'vi'
              ? 'Số tiền phải lớn hơn 0 VND.'
              : 'Amount must be greater than 0 VND.',
        };
      }

      const now = new Date().toISOString();
      const activeAccounts = state.accounts.filter((a) => !a.isArchived);
      const existingAcc = params.accountId
        ? activeAccounts.find((a) => a.id === params.accountId)
        : activeAccounts[0];

      const autoCreatedAccount = existingAcc ? null : makeDefaultCashWallet(state.language);
      const resolvedAccountId = existingAcc?.id ?? autoCreatedAccount!.id;
      const rawDesc = params.rawDescription ?? params.note ?? params.merchant;

      const dup = checkDuplicateTransaction(
        {
          accountId: resolvedAccountId,
          direction: params.direction,
          amount: safeAmount,
          occurredAt: params.occurredAt,
          rawDescription: rawDesc,
          referenceId: params.referenceId,
        },
        state.transactions
      );
      if (dup.isDuplicate && params.source && params.source !== 'manual') {
        return { ok: false, duplicateReason: dup.reason };
      }

      const tx: Transaction = {
        id: generateId('tx'),
        accountId: resolvedAccountId,
        kind: params.kind,
        direction: params.direction,
        amount: safeAmount,
        currency: 'VND',
        occurredAt: params.occurredAt,
        merchant: params.merchant.trim() || (state.language === 'vi' ? 'Giao dịch' : 'Transaction'),
        rawDescription: rawDesc,
        referenceId: params.referenceId,
        categoryId: params.categoryId,
        subcategoryId: params.subcategoryId,
        categoryStatus: params.categoryId ? 'confirmed' : 'pending',
        note: params.note ?? '',
        tags: params.tags ?? [],
        attachments: [],
        source: params.source ?? 'manual',
        fingerprint: buildTransactionFingerprint({
          accountId: resolvedAccountId,
          direction: params.direction,
          amount: safeAmount,
          occurredAt: params.occurredAt,
          rawDescription: rawDesc,
          referenceId: params.referenceId,
        }),
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        accounts: autoCreatedAccount ? [...prev.accounts, autoCreatedAccount] : prev.accounts,
        transactions: [tx, ...prev.transactions],
      }));

      return { ok: true, transaction: tx };
    },
    [state.accounts, state.language, state.transactions]
  );

  const addInternalTransfer = useCallback<MoneyTrackerContextValue['addInternalTransfer']>(
    (params) => {
      const fromAccount = state.accounts.find((a) => a.id === params.fromAccountId);
      const toAccount = state.accounts.find((a) => a.id === params.toAccountId);
      if (!fromAccount || !toAccount) {
        return {
          ok: false,
          error:
            state.language === 'vi'
              ? 'Vui lòng chọn 2 tài khoản nguồn và đích hợp lệ.'
              : 'Please select valid source and destination accounts.',
        };
      }
      try {
        const [outTx, inTx] = createInternalTransferPair({
          fromAccount,
          toAccount,
          amount: params.amount,
          occurredAt: params.occurredAt,
          note: params.note,
        });
        setState((prev) => ({
          ...prev,
          transactions: [outTx, inTx, ...prev.transactions],
          auditLogs: appendAudit(
            prev,
            'INTERNAL_TRANSFER',
            'transaction',
            `Internal transfer ${Math.round(params.amount).toLocaleString()} VND (${fromAccount.name} → ${toAccount.name}).`,
            outTx.transferGroupId
          ),
        }));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Transfer failed.' };
      }
    },
    [state.accounts, state.language]
  );

  const confirmTransactionCategory = useCallback<
    MoneyTrackerContextValue['confirmTransactionCategory']
  >(({ transactionId, categoryId, subcategoryId, kind, note, rememberRule }) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === transactionId);
      if (!target) return prev;

      const resolvedKind: TransactionKind =
        kind ??
        (categoryId === 'exp_transfers'
          ? 'external_transfer'
          : target.direction === 'inflow'
            ? categoryId === 'inc_refunds'
              ? 'refund'
              : 'income'
            : 'expense');

      const nextTransactions = prev.transactions.map((t) =>
        t.id === transactionId
          ? {
              ...t,
              categoryId,
              subcategoryId,
              kind: resolvedKind,
              note: note !== undefined ? note : t.note,
              categoryStatus: 'confirmed' as const,
              updatedAt: now,
            }
          : t
      );

      let nextRules = prev.rules;
      if (rememberRule && target.merchant.trim().length >= 2) {
        const exists = prev.rules.some(
          (r) => r.pattern.toLowerCase() === target.merchant.trim().toLowerCase()
        );
        if (!exists) {
          nextRules = [
            createRuleFromCorrection({
              merchant: target.merchant,
              direction: target.direction,
              categoryId,
              subcategoryId,
              kind: resolvedKind,
            }),
            ...prev.rules,
          ];
        }
      }

      return {
        ...prev,
        transactions: nextTransactions,
        rules: nextRules,
      };
    });

    setActiveToast((cur) => (cur?.transaction.id === transactionId ? null : cur));
  }, []);

  const updateTransaction = useCallback<MoneyTrackerContextValue['updateTransaction']>(
    (transactionId, patch, rememberRule) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const target = prev.transactions.find((t) => t.id === transactionId);
        if (!target) return prev;

        const isLinkedTransfer = Boolean(target.transferGroupId);
        const nextKind: TransactionKind = isLinkedTransfer
          ? target.kind
          : patch.kind ?? target.kind;

        // Keep direction strictly synchronized with accounting kind to prevent phantom balance/report drift
        let nextDirection: TransactionDirection = target.direction;
        if (!isLinkedTransfer && patch.kind && patch.kind !== target.kind) {
          if (patch.kind === 'income' || patch.kind === 'refund') {
            nextDirection = 'inflow';
          } else if (
            patch.kind === 'expense' ||
            patch.kind === 'external_transfer' ||
            patch.kind === 'credit_card_payment' ||
            patch.kind === 'cash_withdrawal'
          ) {
            nextDirection = 'outflow';
          }
        }

        const normalizedPatch = {
          ...patch,
          ...(typeof patch.amount === 'number' && Number.isFinite(patch.amount)
            ? { amount: Math.max(1, Math.round(patch.amount)) }
            : {}),
          kind: nextKind,
          direction: nextDirection,
          ...(isLinkedTransfer ? { accountId: target.accountId } : {}),
        };

        const mergedTx: Transaction = {
          ...target,
          ...normalizedPatch,
          updatedAt: now,
        };
        const updated: Transaction = {
          ...mergedTx,
          fingerprint: buildTransactionFingerprint({
            accountId: mergedTx.accountId,
            direction: mergedTx.direction,
            amount: mergedTx.amount,
            occurredAt: mergedTx.occurredAt,
            rawDescription: mergedTx.rawDescription,
            referenceId: mergedTx.referenceId,
          }),
        };

        let nextRules = prev.rules;
        if (rememberRule && updated.categoryId && updated.merchant.trim().length >= 2) {
          const exists = prev.rules.some(
            (r) => r.pattern.toLowerCase() === updated.merchant.trim().toLowerCase()
          );
          if (!exists) {
            nextRules = [
              createRuleFromCorrection({
                merchant: updated.merchant,
                direction: updated.direction,
                categoryId: updated.categoryId,
                subcategoryId: updated.subcategoryId,
                kind: updated.kind,
              }),
              ...prev.rules,
            ];
          }
        }

        return {
          ...prev,
          transactions: prev.transactions.map((t) => {
            if (t.id === transactionId) return updated;
            // Keep linked internal transfer leg synchronized on amount, timestamp & note edits
            if (target.transferGroupId && t.transferGroupId === target.transferGroupId) {
              const syncedLeg: Transaction = {
                ...t,
                ...(typeof normalizedPatch.amount === 'number'
                  ? { amount: normalizedPatch.amount }
                  : {}),
                ...(normalizedPatch.occurredAt ? { occurredAt: normalizedPatch.occurredAt } : {}),
                ...(normalizedPatch.note !== undefined ? { note: normalizedPatch.note } : {}),
                updatedAt: now,
              };
              return {
                ...syncedLeg,
                fingerprint: buildTransactionFingerprint({
                  accountId: syncedLeg.accountId,
                  direction: syncedLeg.direction,
                  amount: syncedLeg.amount,
                  occurredAt: syncedLeg.occurredAt,
                  rawDescription: syncedLeg.rawDescription,
                  referenceId: syncedLeg.referenceId,
                }),
              };
            }
            return t;
          }),
          rules: nextRules,
        };
      });
    },
    []
  );

  const attachReceipt = useCallback<MoneyTrackerContextValue['attachReceipt']>(
    (transactionId, attachment) => {
      const now = new Date().toISOString();
      const fullAttachment: TransactionAttachment = {
        ...attachment,
        id: generateId('att'),
        createdAt: now,
      };
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === transactionId
            ? { ...t, attachments: [...t.attachments, fullAttachment], updatedAt: now }
            : t
        ),
      }));
    },
    []
  );

  const deleteTransaction = useCallback((transactionId: string) => {
    const existingTarget = stateRef.current.transactions.find((t) => t.id === transactionId);
    if (!existingTarget) return;

    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === transactionId);
      if (!target) return prev;
      const now = new Date().toISOString();
      return {
        ...prev,
        transactions: prev.transactions.map((t) => {
          const match =
            t.id === transactionId ||
            (target.transferGroupId && t.transferGroupId === target.transferGroupId);
          return match ? { ...t, deletedAt: now, updatedAt: now } : t;
        }),
        auditLogs: appendAudit(
          prev,
          'TRANSACTION_DELETED',
          'transaction',
          `Deleted "${target.merchant}" (${target.amount.toLocaleString()} VND).`,
          transactionId
        ),
      };
    });

    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoDeleteBanner({
      transactionId: existingTarget.id,
      label: existingTarget.merchant,
      isTransferPair: Boolean(existingTarget.transferGroupId),
    });
    undoTimerRef.current = window.setTimeout(() => {
      setUndoDeleteBanner(null);
      undoTimerRef.current = null;
    }, 6000);
  }, []);

  const restoreTransaction = useCallback((transactionId: string) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === transactionId);
      if (!target) return prev;
      const now = new Date().toISOString();
      return {
        ...prev,
        transactions: prev.transactions.map((t) => {
          const match =
            t.id === transactionId ||
            (target.transferGroupId && t.transferGroupId === target.transferGroupId);
          return match ? { ...t, deletedAt: undefined, updatedAt: now } : t;
        }),
        auditLogs: appendAudit(
          prev,
          'TRANSACTION_RESTORED',
          'transaction',
          `Restored "${target.merchant}" (${target.amount.toLocaleString()} VND).`,
          transactionId
        ),
      };
    });
    dismissUndoDelete();
  }, [dismissUndoDelete]);

  const simulateBankNotification = useCallback<MoneyTrackerContextValue['simulateBankNotification']>(
    (notification) => {
      const enabledPkgs = state.allowedBankApps
        .filter((a) => a.enabled)
        .map((a) => a.androidPackage);
      // Allow testing in Simulator even when allowlist starts off, while still strictly blocking OTPs
      const allowedFilter = enabledPkgs.length > 0 ? enabledPkgs : undefined;

      const parsed = parseBankNotification(notification, allowedFilter);
      if (parsed.status !== 'parsed') {
        return {
          status: parsed.status,
          message: parsed.reason,
        };
      }

      const data = parsed.data;
      const now = new Date().toISOString();
      const allowedEntry = state.allowedBankApps.find((a) => a.bankCode === data.bankCode);
      const activeAccounts = state.accounts.filter((a) => !a.isArchived);
      let matchedAccount =
        activeAccounts.find((a) => a.id === allowedEntry?.linkedAccountId) ??
        activeAccounts.find((a) => a.bankCode === data.bankCode);

      let newlyCreatedAcc: Account | null = null;
      if (!matchedAccount) {
        newlyCreatedAcc = {
          id: generateId('acc'),
          name: data.bankName,
          bankCode: data.bankCode,
          accountType: 'bank',
          currency: 'VND',
          maskedNumber: data.maskedAccount,
          openingBalance: 0,
          balanceSource: 'simulated',
          syncStatus: 'simulated',
          color: '#059669',
          icon: 'landmark',
          includeInNetWorth: true,
          createdAt: now,
          updatedAt: now,
        };
        matchedAccount = newlyCreatedAcc;
      }

      const dup = checkDuplicateTransaction(
        {
          accountId: matchedAccount.id,
          direction: data.direction,
          amount: data.amount,
          occurredAt: data.occurredAt,
          rawDescription: data.rawDescription,
          referenceId: data.referenceId,
        },
        state.transactions
      );

      if (dup.isDuplicate) {
        return {
          status: 'duplicate',
          message: dup.reason ?? 'Duplicate transaction skipped.',
        };
      }

      const suggestion = suggestCategory(
        {
          merchant: data.merchant,
          rawDescription: data.rawDescription,
          direction: data.direction,
          amount: data.amount,
          accountId: matchedAccount.id,
        },
        {
          rules: state.rules,
          history: state.transactions,
          accounts: newlyCreatedAcc ? [...state.accounts, newlyCreatedAcc] : state.accounts,
        }
      );

      const tx: Transaction = {
        id: generateId('tx'),
        accountId: matchedAccount.id,
        kind: suggestion.suggestedKind,
        direction: data.direction,
        amount: data.amount,
        currency: 'VND',
        occurredAt: data.occurredAt,
        merchant: data.merchant,
        rawDescription: data.rawDescription,
        referenceId: data.referenceId,
        categoryId: suggestion.categoryId,
        subcategoryId: suggestion.subcategoryId,
        categoryStatus: 'pending',
        suggestion,
        note: '',
        tags: [],
        attachments: [],
        source: 'simulated_notification',
        fingerprint: buildTransactionFingerprint({
          accountId: matchedAccount.id,
          direction: data.direction,
          amount: data.amount,
          occurredAt: data.occurredAt,
          rawDescription: data.rawDescription,
          referenceId: data.referenceId,
        }),
        createdAt: now,
        updatedAt: now,
      };

      setState((prev) => ({
        ...prev,
        accounts: newlyCreatedAcc ? [...prev.accounts, newlyCreatedAcc] : prev.accounts,
        transactions: [tx, ...prev.transactions],
        auditLogs: appendAudit(
          prev,
          'SIMULATED_NOTIFICATION_PARSED',
          'transaction',
          `[SIMULATION] Parsed ${data.bankName} (${data.direction === 'inflow' ? '+' : '-'}${data.amount.toLocaleString()} VND) locally.`,
          tx.id
        ),
      }));

      if (state.notificationSettings.oneTapEnabled) {
        setActiveToast({
          transaction: tx,
          bankName: data.bankName,
          isSimulation: true,
        });
        if (isNativeAndroidApp()) {
          void fireNativeAndroidOneTapNotification({
            draftId: tx.id,
            bankName: data.bankName,
            merchant: data.merchant,
            amount: data.amount,
          });
        }
      }

      return {
        status: 'created',
        message: `Draft created from simulated ${data.bankName} notification (${Math.round(suggestion.confidence * 100)}%).`,
        transaction: tx,
      };
    },
    [state.accounts, state.allowedBankApps, state.notificationSettings.oneTapEnabled, state.rules, state.transactions]
  );

  // Sync allowlisted banking packages to Android SharedPreferences
  useEffect(() => {
    const enabledPkgs = state.allowedBankApps
      .filter((a) => a.enabled)
      .map((a) => a.androidPackage);
    void syncAllowedPackagesToAndroid(enabledPkgs);
  }, [state.allowedBankApps]);

  // Subscribe to native Android NotificationListenerService drafts & One-Tap shade actions
  useEffect(() => {
    if (!isNativeAndroidApp()) return;
    let cleanup: (() => void) | undefined;

    void subscribeNativeAndroidEvents({
      onDraft: (event) => {
        setState((prev) => {
          const allowedPkgs = prev.allowedBankApps
            .filter((a) => a.enabled)
            .map((a) => a.androidPackage);
          const parsed = parseBankNotification(
            {
              packageName: event.packageName,
              title: event.title,
              body: event.body,
              receivedAt: new Date(event.receivedAtMs || Date.now()).toISOString(),
            },
            allowedPkgs
          );
          if (parsed.status !== 'parsed') return prev;
          const data = parsed.data;
          const now = new Date().toISOString();
          const allowedEntry = prev.allowedBankApps.find((a) => a.bankCode === data.bankCode);
          const activeAccounts = prev.accounts.filter((a) => !a.isArchived);
          let matchedAccount =
            activeAccounts.find((a) => a.id === allowedEntry?.linkedAccountId) ??
            activeAccounts.find((a) => a.bankCode === data.bankCode);

          let nextAccounts = prev.accounts;
          if (!matchedAccount) {
            matchedAccount = {
              id: generateId('acc'),
              name: data.bankName,
              bankCode: data.bankCode,
              accountType: 'bank',
              currency: 'VND',
              maskedNumber: data.maskedAccount,
              openingBalance: 0,
              balanceSource: 'manual',
              syncStatus: 'manual',
              color: '#059669',
              icon: 'landmark',
              includeInNetWorth: true,
              createdAt: now,
              updatedAt: now,
            };
            nextAccounts = [...prev.accounts, matchedAccount];
          }

          const dup = checkDuplicateTransaction(
            {
              accountId: matchedAccount.id,
              direction: data.direction,
              amount: data.amount,
              occurredAt: data.occurredAt,
              rawDescription: data.rawDescription,
              referenceId: data.referenceId,
            },
            prev.transactions
          );
          if (dup.isDuplicate) return prev;

          const suggestion = suggestCategory(
            {
              merchant: data.merchant,
              rawDescription: data.rawDescription,
              direction: data.direction,
              amount: data.amount,
              accountId: matchedAccount.id,
            },
            { rules: prev.rules, history: prev.transactions, accounts: nextAccounts }
          );

          const tx: Transaction = {
            id: event.draftId || generateId('tx'),
            accountId: matchedAccount.id,
            kind: suggestion.suggestedKind,
            direction: data.direction,
            amount: data.amount,
            currency: 'VND',
            occurredAt: data.occurredAt,
            merchant: data.merchant,
            rawDescription: data.rawDescription,
            referenceId: data.referenceId,
            categoryId: suggestion.categoryId,
            subcategoryId: suggestion.subcategoryId,
            categoryStatus: 'pending',
            suggestion,
            note: '',
            tags: [],
            attachments: [],
            source: 'android_notification',
            fingerprint: buildTransactionFingerprint({
              accountId: matchedAccount.id,
              direction: data.direction,
              amount: data.amount,
              occurredAt: data.occurredAt,
              rawDescription: data.rawDescription,
              referenceId: data.referenceId,
            }),
            createdAt: now,
            updatedAt: now,
          };

          return {
            ...prev,
            accounts: nextAccounts,
            transactions: [tx, ...prev.transactions],
            auditLogs: appendAudit(
              prev,
              'ANDROID_NOTIFICATION_CAPTURED',
              'transaction',
              `Captured ${data.bankName} notification locally (${data.direction === 'inflow' ? '+' : '-'}${data.amount.toLocaleString()} VND).`,
              tx.id
            ),
          };
        });
      },
      onAction: (action) => {
        if (!action.draftId) return;
        const now = new Date().toISOString();
        setState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => {
            if (t.id !== action.draftId) return t;
            const nextCat = action.categoryId || t.categoryId || 'exp_other';
            const nextKind: TransactionKind =
              nextCat === 'exp_transfers'
                ? 'external_transfer'
                : t.direction === 'inflow'
                  ? 'income'
                  : 'expense';
            return {
              ...t,
              categoryId: nextCat,
              kind: nextKind,
              note: action.note ? action.note : t.note,
              categoryStatus: 'confirmed' as const,
              updatedAt: now,
            };
          }),
        }));
        setActiveToast((cur) => (cur?.transaction.id === action.draftId ? null : cur));
      },
    }).then((fn) => {
      cleanup = fn;
    });

    return () => {
      cleanup?.();
    };
  }, []);

  // Subscribe to native iOS Apple Pay / Shortcuts AppIntent drafts & One-Tap notification actions
  useEffect(() => {
    if (!isNativeIOSApp()) return;

    const drainIOSInbox = () => {
      void nativeIOSDrainShortcutDrafts().then(({ drafts, actions }) => {
        if (drafts.length === 0 && actions.length === 0) return;

        setState((prev) => {
          const now = new Date().toISOString();
          let nextAccounts = prev.accounts;
          let nextTransactions = prev.transactions;
          let nextAuditLogs = prev.auditLogs;

          for (const draft of drafts) {
            if (!draft.amountVND || draft.amountVND <= 0) continue;
            if (nextTransactions.some((tx) => tx.id === draft.draftId)) continue;

            const activeAccounts = nextAccounts.filter((a) => !a.isArchived);
            const normalizedCard = draft.cardName ? normalizeText(draft.cardName) : '';
            let matchedAccount =
              (normalizedCard
                ? activeAccounts.find((a) => normalizeText(a.name).includes(normalizedCard))
                : undefined) ?? activeAccounts[0];

            if (!matchedAccount) {
              matchedAccount = {
                id: generateId('acc'),
                name: draft.cardName?.trim() || 'Apple Pay',
                accountType: 'bank',
                currency: 'VND',
                openingBalance: 0,
                balanceSource: 'manual',
                syncStatus: 'manual',
                color: '#059669',
                icon: 'landmark',
                includeInNetWorth: true,
                createdAt: now,
                updatedAt: now,
              };
              nextAccounts = [...nextAccounts, matchedAccount];
            }

            const occurredAt = new Date(draft.receivedAtMs || Date.now()).toISOString();
            const merchant = draft.merchant.trim() || 'Apple Pay';
            const rawDesc = `Apple Pay / Shortcuts: ${merchant}${draft.cardName ? ` (${draft.cardName})` : ''}`;

            const dup = checkDuplicateTransaction(
              {
                accountId: matchedAccount.id,
                direction: 'outflow',
                amount: Math.round(draft.amountVND),
                occurredAt,
                rawDescription: rawDesc,
                referenceId: draft.draftId,
              },
              nextTransactions
            );
            if (dup.isDuplicate) continue;

            const suggestion = suggestCategory(
              {
                merchant,
                rawDescription: rawDesc,
                direction: 'outflow',
                amount: Math.round(draft.amountVND),
                accountId: matchedAccount.id,
              },
              { rules: prev.rules, history: nextTransactions, accounts: nextAccounts }
            );

            const tx: Transaction = {
              id: draft.draftId,
              accountId: matchedAccount.id,
              kind: 'expense',
              direction: 'outflow',
              amount: Math.round(draft.amountVND),
              currency: 'VND',
              occurredAt,
              merchant,
              rawDescription: `Apple Pay / Shortcuts: ${merchant}`,
              categoryId: suggestion.categoryId,
              subcategoryId: suggestion.subcategoryId,
              categoryStatus: 'pending',
              suggestion,
              note: draft.cardName ? `Apple Pay • ${draft.cardName}` : 'Apple Pay',
              tags: ['apple-pay'],
              attachments: [],
              source: 'ios_shortcut',
              fingerprint: buildTransactionFingerprint({
                accountId: matchedAccount.id,
                direction: 'outflow',
                amount: Math.round(draft.amountVND),
                occurredAt,
                rawDescription: merchant,
                referenceId: draft.draftId,
              }),
              createdAt: now,
              updatedAt: now,
            };

            nextTransactions = [tx, ...nextTransactions];
            nextAuditLogs = appendAudit(
              { ...prev, auditLogs: nextAuditLogs },
              'IOS_SHORTCUT_CAPTURED',
              'transaction',
              `Captured Apple Pay / Shortcuts transaction locally (-${Math.round(draft.amountVND).toLocaleString()} VND at ${merchant}).`,
              tx.id
            );
          }

          for (const action of actions) {
            if (!action.draftId) continue;
            nextTransactions = nextTransactions.map((t) => {
              if (t.id !== action.draftId) return t;
              const nextCat = action.categoryId || t.categoryId || 'exp_other';
              return {
                ...t,
                categoryId: nextCat,
                note: action.note ? action.note : t.note,
                categoryStatus: 'confirmed' as const,
                updatedAt: now,
              };
            });
          }

          return {
            ...prev,
            accounts: nextAccounts,
            transactions: nextTransactions,
            auditLogs: nextAuditLogs,
          };
        });
      });
    };

    drainIOSInbox();
    const unsub = subscribeIOSDraftUpdates(drainIOSInbox);
    return () => unsub();
  }, []);

  const importCsvTransactions = useCallback<MoneyTrackerContextValue['importCsvTransactions']>(
    ({ accountId, rows }) => {
      const now = new Date().toISOString();
      const activeAccounts = state.accounts.filter((a) => !a.isArchived);
      const existingAcc = accountId
        ? activeAccounts.find((a) => a.id === accountId)
        : activeAccounts[0];
      const autoAcc = existingAcc
        ? null
        : {
            id: generateId('acc'),
            name: state.language === 'vi' ? 'Tài khoản ngân hàng (CSV)' : 'Imported Bank Account',
            accountType: 'bank' as const,
            currency: 'VND' as const,
            openingBalance: 0,
            balanceSource: 'manual' as const,
            syncStatus: 'manual' as const,
            color: '#2563EB',
            icon: 'landmark',
            includeInNetWorth: true,
            createdAt: now,
            updatedAt: now,
          };
      const resolvedAccountId = existingAcc?.id ?? autoAcc!.id;

      let imported = 0;
      let skippedDuplicates = 0;
      const created: Transaction[] = [];
      const workingPool = [...state.transactions];

      for (const row of rows) {
        const safeAmount = Math.round(row.amount);
        if (!Number.isFinite(safeAmount) || safeAmount <= 0) continue;

        const dup = checkDuplicateTransaction(
          {
            accountId: resolvedAccountId,
            direction: row.direction,
            amount: safeAmount,
            occurredAt: row.occurredAt,
            rawDescription: row.description,
            referenceId: row.referenceId,
          },
          workingPool
        );

        if (dup.isDuplicate) {
          skippedDuplicates++;
          continue;
        }

        const merchant = row.description.slice(0, 44).trim() || 'Imported Transaction';
        const suggestion = suggestCategory(
          {
            merchant,
            rawDescription: row.description,
            direction: row.direction,
            amount: safeAmount,
            accountId: resolvedAccountId,
          },
          {
            rules: state.rules,
            history: workingPool,
            accounts: autoAcc ? [...state.accounts, autoAcc] : state.accounts,
          }
        );

        // Match optional CSV Category hint against English or Vietnamese category names
        let matchedHintCat: Category | undefined;
        if (row.categoryHint) {
          const normHint = normalizeText(row.categoryHint);
          matchedHintCat = state.categories.find(
            (c) =>
              !c.parentId &&
              (normalizeText(c.name) === normHint ||
                normalizeText(getCategoryDisplayName(c, 'vi')) === normHint)
          );
        }

        const resolvedCategoryId = matchedHintCat?.id ?? suggestion.categoryId;
        const resolvedKind: TransactionKind = row.kindHint ?? suggestion.suggestedKind;

        const tx: Transaction = {
          id: generateId('tx'),
          accountId: resolvedAccountId,
          kind: resolvedKind,
          direction: row.direction,
          amount: safeAmount,
          currency: 'VND',
          occurredAt: row.occurredAt,
          merchant,
          rawDescription: row.description,
          referenceId: row.referenceId,
          categoryId: resolvedCategoryId,
          subcategoryId: matchedHintCat ? undefined : suggestion.subcategoryId,
          categoryStatus: matchedHintCat
            ? 'confirmed'
            : suggestion.needsUserConfirmation
              ? 'pending'
              : 'auto_confirmed',
          suggestion,
          note: '',
          tags: ['csv-import'],
          attachments: [],
          source: 'csv_import',
          fingerprint: buildTransactionFingerprint({
            accountId: resolvedAccountId,
            direction: row.direction,
            amount: safeAmount,
            occurredAt: row.occurredAt,
            rawDescription: row.description,
            referenceId: row.referenceId,
          }),
          createdAt: now,
          updatedAt: now,
        };
        created.push(tx);
        workingPool.push(tx);
        imported++;
      }

      if (created.length > 0) {
        setState((prev) => ({
          ...prev,
          accounts: autoAcc ? [...prev.accounts, autoAcc] : prev.accounts,
          transactions: [...created, ...prev.transactions],
          auditLogs: appendAudit(
            prev,
            'CSV_IMPORTED',
            'account',
            `Imported ${imported} transactions from CSV (${skippedDuplicates} duplicates skipped).`,
            resolvedAccountId
          ),
        }));
      }

      return { imported, skippedDuplicates };
    },
    [state.accounts, state.categories, state.language, state.rules, state.transactions]
  );

  const addAccount = useCallback<MoneyTrackerContextValue['addAccount']>((params) => {
    const now = new Date().toISOString();
    const account: Account = {
      id: generateId('acc'),
      name: params.name.trim(),
      accountType: params.accountType,
      bankCode: params.bankCode,
      currency: 'VND',
      maskedNumber: params.maskedNumber?.trim() || undefined,
      openingBalance: Math.round(params.openingBalance),
      balanceSource: 'manual',
      syncStatus: 'manual',
      color: params.color,
      icon:
        params.accountType === 'cash'
          ? 'wallet'
          : params.accountType === 'credit_card'
            ? 'credit-card'
            : params.accountType === 'e_wallet'
              ? 'smartphone'
              : 'landmark',
      includeInNetWorth: true,
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, account],
      auditLogs: appendAudit(prev, 'ACCOUNT_CREATED', 'account', `Created account "${account.name}".`, account.id),
    }));
    return account;
  }, []);

  const updateAccount = useCallback<MoneyTrackerContextValue['updateAccount']>((accountId, patch) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId
          ? {
              ...a,
              ...patch,
              ...(patch.name !== undefined ? { name: patch.name.trim() || a.name } : {}),
              ...(typeof patch.openingBalance === 'number'
                ? { openingBalance: Math.round(patch.openingBalance) }
                : {}),
              updatedAt: now,
            }
          : a
      ),
      auditLogs: appendAudit(prev, 'ACCOUNT_UPDATED', 'account', `Updated account ${accountId}.`, accountId),
    }));
  }, []);

  const archiveAccount = useCallback((accountId: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const target = prev.accounts.find((a) => a.id === accountId);
      if (!target) return prev;
      return {
        ...prev,
        accounts: prev.accounts.map((a) =>
          a.id === accountId ? { ...a, isArchived: true, updatedAt: now } : a
        ),
        allowedBankApps: prev.allowedBankApps.map((app) =>
          app.linkedAccountId === accountId ? { ...app, linkedAccountId: undefined } : app
        ),
        auditLogs: appendAudit(
          prev,
          'ACCOUNT_ARCHIVED',
          'account',
          `Archived account "${target.name}".`,
          accountId
        ),
      };
    });
  }, []);

  const updateAccountBalanceSource = useCallback((accountId: string, openingBalance: number) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      accounts: prev.accounts.map((a) =>
        a.id === accountId ? { ...a, openingBalance: Math.round(openingBalance), updatedAt: now } : a
      ),
      auditLogs: appendAudit(
        prev,
        'ACCOUNT_BALANCE_UPDATED',
        'account',
        `Adjusted opening balance for account ${accountId}.`,
        accountId
      ),
    }));
  }, []);

  const addCustomCategory = useCallback<MoneyTrackerContextValue['addCustomCategory']>((params) => {
    const cat: Category = {
      id: generateId('cat'),
      name: params.name.trim(),
      appliesTo: params.appliesTo,
      parentId: params.parentId,
      color: params.color,
      icon: params.icon,
      isSystem: false,
      sortOrder: 500,
    };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, cat],
    }));
  }, []);

  const updateCustomCategory = useCallback<MoneyTrackerContextValue['updateCustomCategory']>(
    (categoryId, patch) => {
      setState((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === categoryId && !c.isSystem
            ? {
                ...c,
                ...patch,
                ...(patch.name !== undefined ? { name: patch.name.trim() || c.name } : {}),
              }
            : c
        ),
      }));
    },
    []
  );

  const deleteCustomCategory = useCallback((categoryId: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const target = prev.categories.find((c) => c.id === categoryId);
      if (!target || target.isSystem) return prev;
      return {
        ...prev,
        categories: prev.categories.filter((c) => c.id !== categoryId && c.parentId !== categoryId),
        // Safely detach deleted category from existing transactions, budgets, rules, and anomaly exclusions
        transactions: prev.transactions.map((tx) => {
          if (tx.categoryId !== categoryId && tx.subcategoryId !== categoryId) return tx;
          return {
            ...tx,
            categoryId: tx.categoryId === categoryId ? undefined : tx.categoryId,
            subcategoryId: tx.subcategoryId === categoryId ? undefined : tx.subcategoryId,
            updatedAt: now,
          };
        }),
        budgets: prev.budgets.map((b) =>
          b.categoryId === categoryId ? { ...b, categoryId: undefined, updatedAt: now } : b
        ),
        rules: prev.rules.filter((r) => r.targetCategoryId !== categoryId),
        anomalyConfig: {
          ...prev.anomalyConfig,
          excludedCategoryIds: prev.anomalyConfig.excludedCategoryIds.filter((id) => id !== categoryId),
        },
        auditLogs: appendAudit(
          prev,
          'CATEGORY_DELETED',
          'category',
          `Deleted custom category "${target.name}" and detached references safely.`,
          categoryId
        ),
      };
    });
  }, []);

  const addRule = useCallback<MoneyTrackerContextValue['addRule']>((rule) => {
    const now = new Date().toISOString();
    const full: CategorizationRule = {
      ...rule,
      id: generateId('rule'),
      hitCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      rules: [full, ...prev.rules],
    }));
  }, []);

  const toggleRule = useCallback((ruleId: string) => {
    setState((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, isEnabled: !r.isEnabled } : r)),
    }));
  }, []);

  const deleteRule = useCallback((ruleId: string) => {
    setState((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== ruleId),
    }));
  }, []);

  const addBudget = useCallback<MoneyTrackerContextValue['addBudget']>((budget) => {
    const now = new Date().toISOString();
    const full: Budget = {
      ...budget,
      id: generateId('bud'),
      amountLimit: Math.round(budget.amountLimit),
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      budgets: [...prev.budgets, full],
    }));
  }, []);

  const updateBudget = useCallback<MoneyTrackerContextValue['updateBudget']>((budgetId, patch) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) =>
        b.id === budgetId
          ? {
              ...b,
              ...patch,
              ...(typeof patch.amountLimit === 'number'
                ? { amountLimit: Math.max(1, Math.round(patch.amountLimit)) }
                : {}),
              updatedAt: now,
            }
          : b
      ),
    }));
  }, []);

  const toggleBudgetAlerts = useCallback((budgetId: string) => {
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.map((b) =>
        b.id === budgetId ? { ...b, alertsEnabled: !b.alertsEnabled } : b
      ),
    }));
  }, []);

  const deleteBudget = useCallback((budgetId: string) => {
    setState((prev) => ({
      ...prev,
      budgets: prev.budgets.filter((b) => b.id !== budgetId),
    }));
  }, []);

  const updateAnomalyConfig = useCallback((patch: Partial<AnomalyConfig>) => {
    setState((prev) => ({
      ...prev,
      anomalyConfig: { ...prev.anomalyConfig, ...patch },
    }));
  }, []);

  const dismissAnomaly = useCallback((anomalyId: string) => {
    setState((prev) => ({
      ...prev,
      dismissedAnomalyIds: [...new Set([...prev.dismissedAnomalyIds, anomalyId])],
    }));
  }, []);

  const restoreDismissedAnomalies = useCallback(() => {
    setState((prev) => ({
      ...prev,
      dismissedAnomalyIds: [],
    }));
  }, []);

  const toggleAllowedBankApp = useCallback((bankCode: VietnamBankCode) => {
    setState((prev) => ({
      ...prev,
      allowedBankApps: prev.allowedBankApps.map((a) =>
        a.bankCode === bankCode ? { ...a, enabled: !a.enabled } : a
      ),
    }));
  }, []);

  const setAllBankAppsEnabled = useCallback((enabled: boolean) => {
    setState((prev) => ({
      ...prev,
      allowedBankApps: prev.allowedBankApps.map((a) => ({ ...a, enabled })),
    }));
  }, []);

  const linkBankAppAccount = useCallback((bankCode: VietnamBankCode, accountId: string) => {
    setState((prev) => ({
      ...prev,
      allowedBankApps: prev.allowedBankApps.map((a) =>
        a.bankCode === bankCode ? { ...a, linkedAccountId: accountId || undefined } : a
      ),
    }));
  }, []);

  const updateNotificationSettings = useCallback(
    (patch: Partial<MoneyTrackerState['notificationSettings']>) => {
      setState((prev) => ({
        ...prev,
        notificationSettings: { ...prev.notificationSettings, ...patch },
      }));
    },
    []
  );

  const setTheme = useCallback((theme: ThemeMode) => {
    setState((prev) => ({ ...prev, theme }));
  }, []);

  const toggleTheme = useCallback(() => {
    setState((prev) => {
      const currentResolved = prev.theme === 'system' ? systemTheme : prev.theme;
      return {
        ...prev,
        theme: currentResolved === 'dark' ? 'light' : 'dark',
      };
    });
  }, [systemTheme]);

  const isBalanceHidden = state.securitySettings.privacyBlurBalances;

  const formatMoney = useCallback(
    (
      amount: number,
      opts?: { compact?: boolean; signed?: boolean; maskStyle?: 'hero' | 'standard' | 'short' }
    ): string => {
      if (isBalanceHidden) {
        if (opts?.maskStyle === 'hero') return '******** ₫';
        if (opts?.maskStyle === 'short') return '***';
        return '****** ₫';
      }
      return formatVND(amount, { compact: opts?.compact, signed: opts?.signed });
    },
    [isBalanceHidden]
  );

  const togglePrivacyBlur = useCallback(() => {
    setState((prev) => ({
      ...prev,
      securitySettings: {
        ...prev.securitySettings,
        privacyBlurBalances: !prev.securitySettings.privacyBlurBalances,
      },
    }));
  }, []);

  const setTier = useCallback((tier: SubscriptionTier) => {
    setState((prev) => ({ ...prev, tier }));
  }, []);

  const setPasscode = useCallback(async (passcode: string | null) => {
    if (!passcode) {
      setState((prev) => ({
        ...prev,
        securitySettings: {
          ...prev.securitySettings,
          passcodeEnabled: false,
          passcodeHash: undefined,
        },
        auditLogs: appendAudit(prev, 'VAULT_LOCK_DISABLED', 'security', 'Disabled local PIN lock.'),
      }));
      setIsLocked(false);
      return;
    }
    const hashed = await hashPasscode(passcode);
    setState((prev) => ({
      ...prev,
      securitySettings: {
        ...prev.securitySettings,
        passcodeEnabled: true,
        passcodeHash: hashed,
      },
      auditLogs: appendAudit(prev, 'VAULT_LOCK_ENABLED', 'security', 'Enabled SHA-256 local PIN lock.'),
    }));
  }, []);

  const unlockVault = useCallback(
    async (passcode: string): Promise<boolean> => {
      if (!state.securitySettings.passcodeHash) {
        setIsLocked(false);
        return true;
      }
      const ok = await verifyPasscode(passcode, state.securitySettings.passcodeHash);
      if (ok) {
        // Transparently upgrade legacy v1 SHA-256 PIN hash to salted PBKDF2-SHA256 on successful unlock
        if (isLegacyPasscodeHash(state.securitySettings.passcodeHash)) {
          const upgraded = await hashPasscode(passcode);
          setState((prev) => ({
            ...prev,
            securitySettings: {
              ...prev.securitySettings,
              passcodeHash: upgraded,
            },
          }));
        }
        setIsLocked(false);
        recordAudit('VAULT_UNLOCKED', 'security', 'Vault unlocked locally.');
      }
      return ok;
    },
    [recordAudit, state.securitySettings.passcodeHash]
  );

  const lockVaultNow = useCallback(() => {
    if (state.securitySettings.passcodeEnabled && state.securitySettings.passcodeHash) {
      setIsLocked(true);
    }
  }, [state.securitySettings.passcodeEnabled, state.securitySettings.passcodeHash]);

  // OWASP MASVS-AUTH: Automatically re-lock vault when app stays backgrounded >= 30s
  const hiddenAtRef = useRef<number | null>(null);
  useEffect(() => {
    if (!state.securitySettings.passcodeEnabled || !state.securitySettings.passcodeHash) {
      hiddenAtRef.current = null;
      return;
    }
    const AUTO_LOCK_GRACE_MS = 30_000;
    const onVisibilityChange = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current !== null) {
        const elapsed = Date.now() - hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (elapsed >= AUTO_LOCK_GRACE_MS) {
          setIsLocked(true);
        }
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [state.securitySettings.passcodeEnabled, state.securitySettings.passcodeHash]);

  const clearAllData = useCallback(() => {
    setState((prev) => {
      const fresh = createEmptyInitialState(prev.language);
      return {
        ...fresh,
        hasCompletedOnboarding: true,
        user: prev.user,
        googleWebClientId: prev.googleWebClientId,
        theme: prev.theme,
      };
    });
    setActiveToast(null);
  }, []);

  // Derived Financial Computations
  const netWorth = useMemo(
    () => computeNetWorthOverview(state.accounts, state.transactions),
    [state.accounts, state.transactions]
  );

  const pendingTransactions = useMemo(
    () =>
      state.transactions
        .filter((t) => !t.deletedAt && t.categoryStatus === 'pending')
        .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()),
    [state.transactions]
  );

  const budgetEvaluations = useMemo(
    () => evaluateAllBudgets(state.budgets, state.transactions),
    [state.budgets, state.transactions]
  );

  const anomalies = useMemo(
    () =>
      detectSpendingAnomalies({
        transactions: state.transactions,
        categories: state.categories,
        config: state.anomalyConfig,
        dismissedIds: state.dismissedAnomalyIds,
        locale: lang,
        categoryNameResolver: catLabel,
      }),
    [state.transactions, state.categories, state.anomalyConfig, state.dismissedAnomalyIds, lang, catLabel]
  );

  const currentMonthKey = toMonthKey(new Date().toISOString());

  const currentMonthReport = useMemo(
    () =>
      generateMonthlyReport({
        monthKey: currentMonthKey,
        accounts: state.accounts,
        transactions: state.transactions,
        categories: state.categories,
        budgets: state.budgets,
        locale: lang,
        categoryNameResolver: catLabel,
      }),
    [currentMonthKey, state.accounts, state.transactions, state.categories, state.budgets, lang, catLabel]
  );

  const getReportForMonth = useCallback(
    (monthKey: string) =>
      generateMonthlyReport({
        monthKey,
        accounts: state.accounts,
        transactions: state.transactions,
        categories: state.categories,
        budgets: state.budgets,
        locale: lang,
        categoryNameResolver: catLabel,
      }),
    [state.accounts, state.transactions, state.categories, state.budgets, lang, catLabel]
  );

  const value: MoneyTrackerContextValue = {
    state,
    t,
    lang,
    catLabel,
    isLocked,
    activeToast,
    dismissToast,
    netWorth,
    pendingTransactions,
    budgetEvaluations,
    anomalies,
    currentMonthReport,
    getReportForMonth,
    setLanguage,
    setGoogleWebClientId,
    completeSignInWithGoogle,
    continueAsLocalGuest,
    signOut,
    openAuthScreen,
    syncDriveNow,
    toggleAutoCloudSync,
    cloudBanner,
    dismissCloudBanner,
    storageWarning,
    dismissStorageWarning,
    restoreFromEncryptedBackup,
    addManualTransaction,
    addInternalTransfer,
    confirmTransactionCategory,
    updateTransaction,
    attachReceipt,
    deleteTransaction,
    restoreTransaction,
    undoDeleteBanner,
    dismissUndoDelete,
    simulateBankNotification,
    importCsvTransactions,
    addAccount,
    updateAccount,
    archiveAccount,
    updateAccountBalanceSource,
    addCustomCategory,
    updateCustomCategory,
    deleteCustomCategory,
    addRule,
    toggleRule,
    deleteRule,
    addBudget,
    updateBudget,
    toggleBudgetAlerts,
    deleteBudget,
    updateAnomalyConfig,
    dismissAnomaly,
    restoreDismissedAnomalies,
    toggleAllowedBankApp,
    setAllBankAppsEnabled,
    linkBankAppAccount,
    updateNotificationSettings,
    resolvedTheme,
    setTheme,
    toggleTheme,
    isBalanceHidden,
    formatMoney,
    togglePrivacyBlur,
    setTier,
    setPasscode,
    unlockVault,
    lockVaultNow,
    recordAudit,
    clearAllData,
  };

  return <MoneyTrackerContext.Provider value={value}>{children}</MoneyTrackerContext.Provider>;
};

export function useMoneyTracker(): MoneyTrackerContextValue {
  const ctx = useContext(MoneyTrackerContext);
  if (!ctx) throw new Error('useMoneyTracker must be used within MoneyTrackerProvider');
  return ctx;
}
