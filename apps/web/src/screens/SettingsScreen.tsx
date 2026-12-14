import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Copy,
  Crown,
  Download,
  Globe,
  HardDrive,
  KeyRound,
  Landmark,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  encryptVaultJson,
  exportTransactionsToCsv,
  VIETNAM_BANKS,
  type AccountType,
  type AppLanguage,
  type CategoryScope,
  type ThemeMode,
  type VietnamBankCode,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from '../components/AppSelect.tsx';
import { AppDialog, type AppDialogConfig } from '../components/AppDialog.tsx';
import { PremiumPlanModal } from '../components/PremiumPlanModal.tsx';
import {
  getAndroidAppSigningInfo,
  getAndroidNativeStatus,
  openAndroidNotificationAccess,
  requestAndroidPostNotifications,
  type NativeAppSigningInfo,
  type NativePermissionStatus,
} from '../native/androidBridge.ts';
import {
  getIOSNativeInfo,
  isNativeIOSApp,
  nativeIOSRequestNotifications,
  type NativeIOSInfo,
} from '../native/iosBridge.ts';
import { performGoogleSignIn, resolveGoogleWebClientId } from '../auth/googleAuth.ts';
import { exportTextFile } from '../utils/fileExport.ts';

interface SettingsScreenProps {
  onOpenSimulator: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onOpenSimulator }) => {
  const {
    state,
    t,
    lang,
    catLabel,
    netWorth,
    setLanguage,
    setGoogleWebClientId,
    completeSignInWithGoogle,
    signOut,
    openAuthScreen,
    syncDriveNow,
    toggleAutoCloudSync,
    restoreFromEncryptedBackup,
    addAccount,
    updateAccount,
    archiveAccount,
    addCustomCategory,
    updateCustomCategory,
    deleteCustomCategory,
    toggleRule,
    deleteRule,
    toggleAllowedBankApp,
    setAllBankAppsEnabled,
    linkBankAppAccount,
    setTheme,
    formatMoney,
    setTier,
    setPasscode,
    lockVaultNow,
    recordAudit,
    clearAllData,
  } = useMoneyTracker();

  // Google Auth & Cloud Sync UI state
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncingManual, setSyncingManual] = useState(false);
  const [clientIdInput, setClientIdInput] = useState(() =>
    resolveGoogleWebClientId(state.googleWebClientId)
  );
  const [clientIdSaved, setClientIdSaved] = useState(false);
  const [showDriveSetup, setShowDriveSetup] = useState(false);
  const [showBankCustomize, setShowBankCustomize] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [activeDialog, setActiveDialog] = useState<AppDialogConfig | null>(null);

  // New & Edit Account state
  const [showNewAcc, setShowNewAcc] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accBank, setAccBank] = useState<VietnamBankCode | ''>('VCB');
  const [accOpening, setAccOpening] = useState('0');
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccOpening, setEditAccOpening] = useState('0');

  // New & Edit Category state
  const [catName, setCatName] = useState('');
  const [catScope, setCatScope] = useState<CategoryScope>('expense');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');

  // Vault PIN form
  const [pinInput, setPinInput] = useState('');
  const [vaultStatus, setVaultStatus] = useState<string | null>(null);

  // Live native Android permission status & APK signing info
  const [androidStatus, setAndroidStatus] = useState<NativePermissionStatus>({
    isNativeAndroid: false,
    notificationAccessGranted: false,
    postNotificationsGranted: false,
  });
  const [signingInfo, setSigningInfo] = useState<NativeAppSigningInfo | null>(null);
  const [iosInfo, setIosInfo] = useState<NativeIOSInfo | null>(null);
  const [copiedField, setCopiedField] = useState<'pkg' | 'sha1' | null>(null);
  const runningOnIOS = isNativeIOSApp();

  useEffect(() => {
    const refresh = () => {
      void getAndroidNativeStatus().then(setAndroidStatus);
      if (isNativeIOSApp()) {
        void getIOSNativeInfo().then((info) => {
          if (info) setIosInfo(info);
        });
      }
    };
    refresh();
    void getAndroidAppSigningInfo().then((info) => {
      if (info) setSigningInfo(info);
    });
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const handleCopyText = async (value: string, field: 'pkg' | 'sha1') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField((cur) => (cur === field ? null : cur)), 1800);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const handleLinkGoogle = async () => {
    setGoogleLoading(true);
    setGoogleError(null);
    const res = await performGoogleSignIn(clientIdInput || state.googleWebClientId);
    setGoogleLoading(false);
    if (res.ok && res.user) {
      completeSignInWithGoogle(res.user, res.driveAccessToken, res.driveAuthError);
      return;
    }
    if (res.errorCode === 'MISSING_CLIENT_ID') {
      setGoogleError(t.googleNotConfiguredDesc);
    } else if (res.errorCode !== 'CANCELLED') {
      setGoogleError(res.errorMessage || 'Google Sign-In failed.');
    }
  };

  const handleSyncDriveNow = async () => {
    setSyncingManual(true);
    setSyncMessage(null);
    const res = await syncDriveNow();
    setSyncingManual(false);
    setSyncMessage(res.message);
  };

  const handleRestoreEncryptedFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const fileContent = reader.result;
      setActiveDialog({
        mode: 'prompt',
        title: t.restoreEncryptedBackup,
        description:
          lang === 'vi'
            ? 'Nhập mật khẩu bạn đã đặt khi tạo bản sao lưu AES-256.'
            : 'Enter the passphrase used to encrypt this AES-256 backup.',
        inputType: 'password',
        inputPlaceholder: lang === 'vi' ? 'Mật khẩu giải mã...' : 'Decryption passphrase...',
        minLength: 4,
        confirmLabel: lang === 'vi' ? 'Khôi phục' : 'Restore',
        onConfirm: async (passphrase) => {
          if (!passphrase) return;
          const res = await restoreFromEncryptedBackup(fileContent, passphrase);
          setVaultStatus(res.message);
        },
      });
    };
    reader.readAsText(file);
  };

  const handleSaveClientId = () => {
    setGoogleWebClientId(clientIdInput.trim());
    setClientIdSaved(true);
    setGoogleError(null);
    setTimeout(() => setClientIdSaved(false), 2000);
  };

  const formatSignedNumericInput = (raw: string): string => {
    const trimmed = raw.trim();
    const isNeg = trimmed.startsWith('-');
    const digits = trimmed.replace(/[^0-9]/g, '').slice(0, 15);
    if (!digits) return isNeg ? '-' : '';
    const num = Number.parseInt(digits, 10);
    return `${isNeg ? '-' : ''}${num.toLocaleString('en-US')}`;
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    addAccount({
      name: accName,
      accountType: accType,
      bankCode: accType === 'bank' && accBank ? accBank : undefined,
      openingBalance: Number.parseInt(accOpening.replace(/[^0-9-]/g, ''), 10) || 0,
      color: accType === 'credit_card' ? '#4F46E5' : accType === 'cash' ? '#D97706' : '#059669',
    });
    setAccName('');
    setAccOpening('0');
    setShowNewAcc(false);
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    addCustomCategory({
      name: catName,
      appliesTo: catScope,
      color: catScope === 'income' ? '#10B981' : '#3B82F6',
      icon: 'sparkles',
    });
    setCatName('');
  };

  const handleEncryptedBackup = () => {
    setActiveDialog({
      mode: 'prompt',
      title: t.encryptedBackup,
      description:
        lang === 'vi'
          ? 'Đặt mật khẩu (tối thiểu 4 ký tự) để mã hóa bản sao lưu AES-256-GCM.'
          : 'Choose a passphrase (at least 4 characters) to encrypt your AES-256-GCM backup.',
      inputType: 'password',
      inputPlaceholder: lang === 'vi' ? 'Nhập mật khẩu mã hóa...' : 'Encryption passphrase...',
      minLength: 4,
      confirmLabel: lang === 'vi' ? 'Tải bản sao lưu' : 'Download Backup',
      onConfirm: async (passphrase) => {
        if (!passphrase || passphrase.length < 4) return;
        const encrypted = await encryptVaultJson(JSON.stringify(state), passphrase);
        const dateStamp = new Date().toISOString().slice(0, 10);
        await exportTextFile({
          fileName: `money-tracker-vault-encrypted-${dateStamp}.json`,
          mimeType: 'application/json',
          content: JSON.stringify(encrypted, null, 2),
          dialogTitle: t.encryptedBackup,
        });
        recordAudit('ENCRYPTED_BACKUP_EXPORTED', 'security', 'Exported AES-256-GCM encrypted backup.');
        setVaultStatus(
          lang === 'vi' ? 'Đã xuất bản sao lưu mã hóa AES-256.' : 'Encrypted AES-256 backup exported.'
        );
      },
    });
  };

  const handleExportAllCsv = async () => {
    const csv = exportTransactionsToCsv(state.transactions, state.accounts, state.categories);
    await exportTextFile({
      fileName: 'money-tracker-all-transactions.csv',
      mimeType: 'text/csv',
      content: csv,
      dialogTitle: t.exportAllCsv,
    });
    recordAudit('FULL_CSV_EXPORTED', 'security', 'Exported full transaction history CSV.');
  };

  const handleTogglePin = async () => {
    if (state.securitySettings.passcodeEnabled) {
      await setPasscode(null);
      setVaultStatus(lang === 'vi' ? 'Đã tắt mã PIN cục bộ.' : 'Local PIN lock disabled.');
      return;
    }
    if (pinInput.trim().length < 4) {
      setVaultStatus(lang === 'vi' ? 'Nhập ít nhất 4 chữ số.' : 'Enter at least 4 digits.');
      return;
    }
    await setPasscode(pinInput.trim());
    setPinInput('');
    setVaultStatus(
      lang === 'vi' ? 'Đã bật khóa mã PIN PBKDF2-SHA256.' : 'PBKDF2-SHA256 local PIN lock enabled.'
    );
  };

  const handleClearData = () => {
    setActiveDialog({
      mode: 'confirm',
      tone: 'danger',
      title: t.clearAllData,
      description: t.clearAllConfirm,
      confirmLabel: t.clearAllData,
      onConfirm: () => {
        clearAllData();
      },
    });
  };

  const userInitial =
    state.user?.name?.charAt(0)?.toUpperCase() || state.user?.email?.charAt(0)?.toUpperCase() || 'G';
  const activeTxCount = state.transactions.filter((tx) => !tx.deletedAt).length;
  const rawSyncError = syncMessage || state.cloudSync.lastError || '';
  const isUnregisteredOAuthError =
    rawSyncError === 'UNREGISTERED_ANDROID_OAUTH' ||
    rawSyncError.includes('UNREGISTERED_ON_API_CONSOLE') ||
    rawSyncError.includes('SHA-1') ||
    rawSyncError.includes('not registered');
  const displaySyncError = isUnregisteredOAuthError
    ? t.cloudUnregisteredOAuthError
    : rawSyncError;

  const enabledBankCount = state.allowedBankApps.filter((a) => a.enabled).length;
  const totalBankCount = state.allowedBankApps.length;
  const allBanksEnabled = totalBankCount > 0 && enabledBankCount === totalBankCount;

  const handleGrantAndroidNotificationAccess = () => {
    if (enabledBankCount === 0) {
      setAllBankAppsEnabled(true);
    }
    void openAndroidNotificationAccess();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{t.settingsTitle}</h1>

      {/* 0. GOOGLE ACCOUNT PROFILE & LANGUAGE */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Google Profile & Sign Out */}
        <section className="lg:col-span-7 surface-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <UserCircle2 className="w-4 h-4 text-emerald-500" />
              {t.accountProfileSection}
            </h2>
            {state.user ? (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500">
                {t.linkedWithGoogle}
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md surface-subtle text-[var(--text-secondary)]">
                {t.localOfflineMode}
              </span>
            )}
          </div>

          {state.user ? (
            <div className="rounded-2xl surface-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {state.user.avatarUrl ? (
                  <img
                    src={state.user.avatarUrl}
                    alt={state.user.name}
                    className="w-12 h-12 rounded-full object-cover border border-[var(--border-hairline)] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-emerald-500 text-white text-lg font-bold flex items-center justify-center shrink-0">
                    {userInitial}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold truncate">{state.user.name}</span>
                    {state.tier === 'premium' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30 shrink-0">
                        <Crown className="w-2.5 h-2.5" /> PREMIUM
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--bg-surface)] text-[var(--text-secondary)] border border-[var(--border-hairline)] shrink-0">
                        FREE
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] truncate">{state.user.email}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-rose-500 bg-rose-500/10 hover:bg-rose-500/20 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" /> {t.signOut}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl surface-subtle p-4 space-y-3">
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{t.localGuestDesc}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => void handleLinkGoogle()}
                  className="px-4 py-2 rounded-xl bg-white text-slate-900 border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                >
                  {googleLoading ? t.signingInGoogle : t.linkGoogleAccount}
                </button>
                <button
                  type="button"
                  onClick={openAuthScreen}
                  className="px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                >
                  {t.switchToLogin}
                </button>
              </div>
            </div>
          )}

          {/* Google Drive AppData Cloud Sync Status */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                {state.cloudSync.status === 'synced' ? (
                  <Cloud className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <CloudOff className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold">{t.cloudSyncTitle}</div>
                  <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5 leading-relaxed">
                    {t.cloudSyncSub}
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md shrink-0 ${
                  state.cloudSync.status === 'synced'
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : state.cloudSync.status === 'syncing' || state.cloudSync.status === 'restoring'
                      ? 'bg-blue-500/15 text-blue-400'
                      : state.cloudSync.status === 'error'
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                {state.cloudSync.status === 'synced'
                  ? t.cloudStatusSynced
                  : state.cloudSync.status === 'syncing'
                    ? t.cloudStatusSyncing
                    : state.cloudSync.status === 'restoring'
                      ? t.cloudStatusRestoring
                      : state.cloudSync.status === 'auth_required'
                        ? t.cloudStatusAuthRequired
                        : state.cloudSync.status === 'error'
                          ? t.cloudStatusError
                          : t.cloudStatusLocalOnly}
              </span>
            </div>

            {/* Local On-Device Storage Confirmation */}
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] px-3 py-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                <HardDrive className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>{t.localSavedSummary}</span>
              </span>
              <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                {state.accounts.length} {t.accountsCount} • {activeTxCount}{' '}
                {lang === 'vi' ? 'giao dịch' : 'txns'}
              </span>
            </div>

            {state.user && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border-hairline)]">
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {t.cloudLastSynced}:{' '}
                  <strong className="tabular-nums">
                    {state.cloudSync.lastSyncedAt
                      ? new Date(state.cloudSync.lastSyncedAt).toLocaleString()
                      : t.cloudNeverSynced}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={state.cloudSync.autoSyncEnabled}
                      onChange={toggleAutoCloudSync}
                      className="accent-emerald-500"
                    />
                    <span>{t.cloudAutoSync}</span>
                  </label>
                  <button
                    type="button"
                    disabled={syncingManual}
                    onClick={() => void handleSyncDriveNow()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 text-white text-xs font-semibold hover:bg-emerald-600 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingManual ? 'animate-spin' : ''}`} />
                    {state.cloudSync.status === 'auth_required'
                      ? t.cloudConnectDrive
                      : t.cloudSyncNow}
                  </button>
                </div>
              </div>
            )}

            {displaySyncError && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-[11px] text-amber-600 dark:text-amber-400 flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{displaySyncError}</span>
              </div>
            )}
          </div>

          {googleError && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-[11px] text-amber-500 flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{googleError}</span>
            </div>
          )}
        </section>

        {/* Language & Appearance Card */}
        <section className="lg:col-span-5 surface-card rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-semibold">{t.languageSection}</h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {([
                { code: 'vi', label: 'Tiếng Việt' },
                { code: 'en', label: 'English' },
              ] as { code: AppLanguage; label: string }[]).map((opt) => {
                const selected = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`px-3 py-2.5 rounded-2xl border flex items-center justify-between transition-all cursor-pointer ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'surface-subtle hover:border-emerald-500/30'
                    }`}
                  >
                    <span className="text-xs font-bold">{opt.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]">
            <span className="text-xs font-semibold text-[var(--text-primary)] block">
              {t.themeLabel}
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl surface-subtle">
              {([
                { value: 'system', label: t.systemMode, Icon: Monitor },
                { value: 'dark', label: t.darkMode, Icon: Moon },
                { value: 'light', label: t.lightMode, Icon: Sun },
              ] as { value: ThemeMode; label: string; Icon: React.ComponentType<{ className?: string }> }[]).map(
                ({ value, label, Icon }) => {
                  const active = state.theme === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setTheme(value)}
                      className={`py-2 px-2 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs border border-emerald-500/35'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-emerald-500' : ''}`} />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                }
              )}
            </div>
          </div>
        </section>
      </div>

      {/* 1. SMART BANK ALERT DETECTION (Android) OR APPLE PAY SHORTCUTS (iOS) */}
      {runningOnIOS ? (
        <section className="surface-card rounded-3xl p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm font-semibold">
                  {lang === 'vi' ? 'Apple Pay & Phím tắt (iOS)' : 'Apple Pay & Shortcuts (iOS)'}
                </h2>
                <p className="text-xs text-[var(--text-tertiary)] mt-0.5">
                  {lang === 'vi'
                    ? 'iOS không cho đọc thông báo app ngân hàng — dùng Tự động hóa Apple Pay để ghi chi tiêu 1 chạm'
                    : 'iOS blocks reading bank notifications — use Apple Pay Shortcuts Automation for 1-tap logging'}
                </p>
              </div>
            </div>

            {iosInfo?.notificationsAuthorized ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-500 self-start sm:self-auto">
                <Check className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'Đã bật thông báo 1 chạm' : '1-Tap Alerts Active'}
              </span>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  const granted = await nativeIOSRequestNotifications();
                  setIosInfo((cur) =>
                    cur
                      ? { ...cur, notificationsAuthorized: granted }
                      : {
                          platform: 'ios',
                          appVersion: '1.0.0',
                          isDebugBuild: false,
                          notificationsAuthorized: granted,
                        }
                  );
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold cursor-pointer self-start sm:self-auto"
              >
                {lang === 'vi' ? 'Bật thông báo phân loại nhanh' : 'Enable 1-Tap Alerts'}
              </button>
            )}
          </div>

          <div className="rounded-2xl surface-subtle p-3.5 space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
            <div className="font-semibold text-[var(--text-primary)]">
              {lang === 'vi' ? 'Tự động ghi khi chạm Apple Pay (3 bước):' : 'Auto-log on Apple Pay tap (3 steps):'}
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[11px]">
              <li>
                {lang === 'vi'
                  ? 'Mở app Phím tắt (Shortcuts) → Tự động hóa (Automation) → dấu +'
                  : 'Open Shortcuts app → Automation → tap +'}
              </li>
              <li>
                {lang === 'vi'
                  ? 'Chọn Giao dịch (Transaction) → chọn thẻ Apple Pay → Chạy ngay lập tức'
                  : 'Select Transaction → pick your Apple Pay card → Run Immediately'}
              </li>
              <li>
                {lang === 'vi'
                  ? 'Thêm tác vụ "Ghi giao dịch Money Tracker" và nối Số tiền + Nơi chi từ giao dịch'
                  : 'Add action "Log Transaction to Money Tracker" and pass Amount + Merchant'}
              </li>
            </ol>
          </div>
        </section>
      ) : (
      <section className="surface-card rounded-3xl p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">{t.smartDetectionSection}</h2>
              <p className="text-xs text-[var(--text-tertiary)] mt-0.5">
                {lang === 'vi'
                  ? 'Chỉ cần cấp quyền — tự động nhận biến động số dư và chặn tuyệt đối OTP'
                  : 'Grant access once — auto-detects bank balance alerts while blocking OTPs'}
              </p>
            </div>
          </div>

          {androidStatus.isNativeAndroid && (
            <div className="flex flex-wrap gap-1.5">
              {!androidStatus.notificationAccessGranted ? (
                <button
                  type="button"
                  onClick={handleGrantAndroidNotificationAccess}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                >
                  {lang === 'vi' ? 'Cấp quyền thông báo' : 'Grant Access'}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-500">
                  <Check className="w-3.5 h-3.5" />
                  {lang === 'vi' ? 'Đã cấp quyền' : 'Active'}
                </span>
              )}
              {androidStatus.notificationAccessGranted && !androidStatus.postNotificationsGranted && (
                <button
                  type="button"
                  onClick={async () => {
                    await requestAndroidPostNotifications();
                    setAndroidStatus(await getAndroidNativeStatus());
                  }}
                  className="px-3 py-1.5 rounded-xl surface-subtle text-xs font-semibold cursor-pointer"
                >
                  {lang === 'vi' ? 'Bật thông báo nhanh' : 'Allow Alerts'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Master auto-capture summary + single toggle */}
        <div className="rounded-2xl surface-subtle px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              {enabledBankCount > 0
                ? lang === 'vi'
                  ? `Tự động đọc ${enabledBankCount}/${totalBankCount} ngân hàng Việt Nam`
                  : `Auto-detecting ${enabledBankCount}/${totalBankCount} Vietnamese banks`
                : lang === 'vi'
                  ? 'Đang tạm dừng đọc thông báo ngân hàng'
                  : 'Bank notification capture paused'}
            </div>
            <div className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
              {lang === 'vi'
                ? 'Tự bỏ qua Zalo, tin nhắn thường, quảng cáo & mã OTP'
                : 'Ignores chats, promos & OTP codes automatically'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAllBankAppsEnabled(!allBanksEnabled)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
              enabledBankCount > 0
                ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25'
                : 'bg-emerald-500 text-white hover:bg-emerald-600'
            }`}
          >
            {allBanksEnabled
              ? lang === 'vi'
                ? 'Tạm dừng'
                : 'Pause'
              : lang === 'vi'
                ? 'Bật tất cả'
                : 'Enable all'}
          </button>
        </div>

        {/* Optional collapsed customization for per-bank toggles & wallet linking */}
        <div className="rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowBankCustomize((s) => !s)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>
              {lang === 'vi'
                ? `Tùy chỉnh từng ngân hàng & gắn ví (${enabledBankCount}/${totalBankCount})`
                : `Customize banks & wallet mapping (${enabledBankCount}/${totalBankCount})`}
            </span>
            {showBankCustomize ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {showBankCustomize && (
            <div className="px-3.5 pb-3.5 pt-2 space-y-2.5 border-t border-[var(--border-hairline)]">
              <p className="text-[11px] text-[var(--text-tertiary)] leading-relaxed">
                {lang === 'vi'
                  ? 'Mặc định app tự chọn hoặc tạo ví khớp tên ngân hàng. Chỉ cần chỉnh nếu bạn muốn tắt riêng 1 ngân hàng hoặc gắn vào ví cố định.'
                  : 'By default, transactions match or create a wallet by bank name. Adjust here only to mute a bank or pin a specific wallet.'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {state.allowedBankApps.map((app) => {
                  const spec = VIETNAM_BANKS.find((b) => b.code === app.bankCode);
                  return (
                    <div
                      key={app.bankCode}
                      className="rounded-2xl surface-subtle px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: spec?.color ?? '#64748B' }}
                        />
                        <span className="text-xs font-semibold truncate">{app.bankName}</span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <AppSelect
                          compact
                          title={app.bankName}
                          value={app.linkedAccountId ?? ''}
                          onChange={(val) => linkBankAppAccount(app.bankCode, val)}
                          className="max-w-[124px] !bg-[var(--bg-surface)]"
                          options={[
                            { value: '', label: t.autoAccount },
                            ...state.accounts
                              .filter((a) => !a.isArchived)
                              .map((a) => ({
                                value: a.id,
                                label: a.name,
                                dotColor: a.color,
                              })),
                          ]}
                        />
                        <button
                          type="button"
                          onClick={() => toggleAllowedBankApp(app.bankCode)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            app.enabled
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-[var(--bg-surface)] text-[var(--text-tertiary)]'
                          }`}
                        >
                          {app.enabled ? t.on : t.off}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
      )}

      {/* 2. ACCOUNTS MANAGER */}
      <section className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">
              {t.accountsSection} ({netWorth.accounts.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowNewAcc((s) => !s)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold surface-subtle hover:border-emerald-500/40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {t.addAccount}
          </button>
        </div>

        {showNewAcc && (
          <form onSubmit={handleCreateAccount} className="rounded-2xl surface-subtle p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder={t.accountNamePlaceholder}
              className="rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
              required
            />
            <AppSelect
              title={t.addAccount}
              value={accType}
              onChange={(val) => setAccType(val as AccountType)}
              className="!bg-[var(--bg-surface)] text-xs"
              options={[
                { value: 'bank', label: t.banks },
                { value: 'cash', label: t.cash },
                { value: 'credit_card', label: t.creditCard },
                { value: 'e_wallet', label: t.eWallets },
                { value: 'savings', label: lang === 'vi' ? 'Tiết kiệm' : 'Savings' },
              ]}
            />
            {accType === 'bank' ? (
              <AppSelect
                title={t.banks}
                value={accBank}
                onChange={(val) => setAccBank(val as VietnamBankCode)}
                className="!bg-[var(--bg-surface)] text-xs"
                options={VIETNAM_BANKS.map((b) => ({
                  value: b.code,
                  label: b.name,
                  sublabel: b.shortName,
                  dotColor: b.color,
                }))}
              />
            ) : (
              <input
                type="text"
                disabled
                value="—"
                className="rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] opacity-50"
              />
            )}
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={formatSignedNumericInput(accOpening)}
                onChange={(e) => setAccOpening(e.target.value.replace(/[^0-9-]/g, ''))}
                placeholder={t.openingBalancePlaceholder}
                className="w-full rounded-xl px-3 py-2 text-xs tabular-nums bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
              >
                {t.addBtn}
              </button>
            </div>
          </form>
        )}

        {netWorth.accounts.length === 0 ? (
          <div className="rounded-2xl surface-subtle p-4 text-xs text-[var(--text-secondary)]">
            {t.emptyAccountHint}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {netWorth.accounts.map(({ account, computedBalance }) => {
              const isEditing = editingAccountId === account.id;
              return (
                <div key={account.id} className="rounded-2xl surface-subtle p-4 flex flex-col justify-between gap-2.5">
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editAccName}
                        onChange={(e) => setEditAccName(e.target.value)}
                        placeholder={t.accountNamePlaceholder}
                        className="w-full rounded-lg px-2.5 py-1.5 text-xs bg-[var(--bg-surface)] border border-[var(--border-hairline)] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                      <div>
                        <label className="text-[10px] text-[var(--text-tertiary)] block mb-0.5">
                          {t.openingBalancePlaceholder}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatSignedNumericInput(editAccOpening)}
                          onChange={(e) => setEditAccOpening(e.target.value.replace(/[^0-9-]/g, ''))}
                          className="w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums bg-[var(--bg-surface)] border border-[var(--border-hairline)] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingAccountId(null)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--bg-surface)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const trimmed = editAccName.trim();
                            if (!trimmed) return;
                            const parsedOpening =
                              Number.parseInt(editAccOpening.replace(/[^0-9-]/g, ''), 10) || 0;
                            updateAccount(account.id, {
                              name: trimmed,
                              openingBalance: parsedOpening,
                            });
                            setEditingAccountId(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500 text-white cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> {lang === 'vi' ? 'Lưu' : 'Save'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: account.color || '#10B981' }}
                          />
                          <div className="text-xs font-semibold truncate">{account.name}</div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            aria-label={lang === 'vi' ? 'Sửa ví' : 'Edit account'}
                            onClick={() => {
                              setEditingAccountId(account.id);
                              setEditAccName(account.name);
                              setEditAccOpening(String(account.openingBalance));
                            }}
                            className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={lang === 'vi' ? 'Lưu trữ ví' : 'Archive account'}
                            onClick={() =>
                              setActiveDialog({
                                mode: 'confirm',
                                tone: 'danger',
                                title: lang === 'vi' ? 'Lưu trữ tài khoản?' : 'Archive account?',
                                description:
                                  lang === 'vi'
                                    ? `Ẩn "${account.name}" khỏi tổng số dư hiện tại? Lịch sử giao dịch cũ vẫn được giữ nguyên.`
                                    : `Hide "${account.name}" from active net worth? Past transaction history will remain intact.`,
                                confirmLabel: lang === 'vi' ? 'Lưu trữ' : 'Archive',
                                onConfirm: () => archiveAccount(account.id),
                              })
                            }
                            className="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-base font-bold tabular-nums">{formatMoney(computedBalance)}</div>
                        {account.maskedNumber && (
                          <span className="text-[10px] text-[var(--text-tertiary)] font-mono shrink-0">
                            {account.maskedNumber}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. LEARNED RULES & CUSTOM CATEGORIES */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="surface-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">
              {t.learnedRulesTitle} ({state.rules.length})
            </h2>
          </div>
          {state.rules.length === 0 ? (
            <p className="text-xs text-[var(--text-tertiary)]">{t.noRulesHint}</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {state.rules.map((rule) => {
                const targetCat = state.categories.find((c) => c.id === rule.targetCategoryId);
                return (
                  <div
                    key={rule.id}
                    className="rounded-xl surface-subtle px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{rule.name}</div>
                      <div className="text-[11px] text-[var(--text-tertiary)] truncate">
                        “{rule.pattern}” → {catLabel(targetCat)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleRule(rule.id)}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          rule.isEnabled
                            ? 'bg-emerald-500/15 text-emerald-500'
                            : 'bg-[var(--bg-surface)] text-[var(--text-tertiary)]'
                        }`}
                      >
                        {rule.isEnabled ? t.active : t.paused}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteRule(rule.id)}
                        className="p-1 text-[var(--text-tertiary)] hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="surface-card rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-semibold">{t.addCustomCategory}</h2>
          <form onSubmit={handleCreateCategory} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={t.customCatPlaceholder}
              className="flex-1 rounded-xl px-3 py-2 text-xs surface-subtle focus:outline-none"
            />
            <AppSelect
              title={t.addCustomCategory}
              value={catScope}
              onChange={(val) => setCatScope(val as CategoryScope)}
              className="sm:w-36 text-xs"
              options={[
                { value: 'expense', label: t.expense, dotColor: '#F43F5E' },
                { value: 'income', label: t.income, dotColor: '#10B981' },
              ]}
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[var(--text-primary)] text-[var(--bg-canvas)] text-xs font-semibold cursor-pointer"
            >
              {t.addBtn}
            </button>
          </form>
          <p className="text-[11px] text-[var(--text-tertiary)]">
            {state.categories.length} {t.categoriesConfigured}
          </p>
          {state.categories.some((c) => !c.isSystem) && (
            <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 pt-1">
              {state.categories
                .filter((c) => !c.isSystem)
                .map((cat) => {
                  const isEditing = editingCategoryId === cat.id;
                  return (
                    <div
                      key={cat.id}
                      className="rounded-xl surface-subtle px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={editCatName}
                            onChange={(e) => setEditCatName(e.target.value)}
                            className="flex-1 rounded-lg px-2 py-1 text-xs bg-[var(--bg-surface)] border border-[var(--border-hairline)] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (editCatName.trim()) {
                                updateCustomCategory(cat.id, { name: editCatName.trim() });
                              }
                              setEditingCategoryId(null);
                            }}
                            className="p-1 rounded-lg bg-emerald-500 text-white cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCategoryId(null)}
                            className="p-1 rounded-lg bg-[var(--bg-surface)] text-[var(--text-secondary)] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span className="font-medium truncate">{cat.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-tertiary)] shrink-0">
                              {cat.appliesTo === 'income' ? t.income : t.expense}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={lang === 'vi' ? 'Đổi tên danh mục' : 'Rename category'}
                              onClick={() => {
                                setEditingCategoryId(cat.id);
                                setEditCatName(cat.name);
                              }}
                              className="p-1 text-[var(--text-tertiary)] hover:text-emerald-500 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={lang === 'vi' ? 'Xóa danh mục' : 'Delete category'}
                              onClick={() =>
                                setActiveDialog({
                                  mode: 'confirm',
                                  tone: 'danger',
                                  title: lang === 'vi' ? 'Xóa danh mục tùy chỉnh?' : 'Delete custom category?',
                                  description:
                                    lang === 'vi'
                                      ? `Xóa "${cat.name}"? Các giao dịch đang dùng danh mục này vẫn được giữ lại ở trạng thái Chưa phân loại.`
                                      : `Delete "${cat.name}"? Existing transactions using it will remain safe as Uncategorized.`,
                                  confirmLabel: lang === 'vi' ? 'Xóa danh mục' : 'Delete',
                                  onConfirm: () => deleteCustomCategory(cat.id),
                                })
                              }
                              className="p-1 text-[var(--text-tertiary)] hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      </div>

      {/* 4. SECURITY, PRIVACY & DATA CONTROL */}
      <section className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <h2 className="text-sm font-semibold">{t.securitySection}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl surface-subtle p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Lock className="w-3.5 h-3.5 text-emerald-500" />
                <span>{t.localPinLock}</span>
              </div>
              {state.securitySettings.passcodeEnabled && (
                <button
                  type="button"
                  onClick={lockVaultNow}
                  className="text-[11px] font-semibold text-emerald-500 hover:underline cursor-pointer"
                >
                  {t.lockNow}
                </button>
              )}
            </div>
            <div className="flex gap-2">
              {!state.securitySettings.passcodeEnabled && (
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="4–8 PIN"
                  className="flex-1 rounded-xl px-3 py-2 text-xs bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
                />
              )}
              <button
                type="button"
                onClick={() => void handleTogglePin()}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--text-primary)] text-[var(--bg-canvas)] cursor-pointer"
              >
                {state.securitySettings.passcodeEnabled ? t.disablePin : t.enablePin}
              </button>
            </div>
            {vaultStatus && <p className="text-[11px] text-emerald-500">{vaultStatus}</p>}
          </div>

          <div className="rounded-2xl surface-subtle p-4 space-y-3">
            <div className="text-xs font-semibold">{t.dataOwnershipTitle}</div>
            <p className="text-[11px] text-[var(--text-secondary)]">{t.dataOwnershipDesc}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleEncryptedBackup()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> {t.encryptedBackup}
              </button>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-emerald-500/40 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-emerald-500" /> {t.restoreEncryptedBackup}
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreEncryptedFile}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => void handleExportAllCsv()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-hairline)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> {t.exportAllCsv}
              </button>
              <button
                type="button"
                onClick={handleClearData}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> {t.clearAllData}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5. MEMBERSHIP STATUS (Industry-Standard Free / Upgrade vs Active Premium) */}
      <section className="surface-card rounded-3xl p-5">
        {state.tier === 'premium' ? (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <Crown className="w-5 h-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-bold">Money Tracker Premium</h2>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                      {lang === 'vi' ? 'Đang hoạt động' : 'Active'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-tertiary)] mt-0.5">
                    {lang === 'vi'
                      ? 'Gói thử nghiệm nội bộ • Không trừ phí'
                      : 'Local preview membership • No charge'}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl surface-subtle p-3.5 space-y-2 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>
                  {lang === 'vi'
                    ? 'Không giới hạn ví, quy tắc thông minh & cảnh báo bất thường'
                    : 'Unlimited wallets, smart rules & anomaly alerts'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>
                  {lang === 'vi'
                    ? 'Xuất báo cáo PDF & đồng bộ đa thiết bị tự động'
                    : 'PDF reports & automatic cross-device sync'}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowUpgradeModal(true)}
                className="text-xs font-semibold text-emerald-500 hover:underline cursor-pointer"
              >
                {lang === 'vi' ? 'Xem quyền lợi gói' : 'View plan benefits'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveDialog({
                    mode: 'confirm',
                    title: lang === 'vi' ? 'Quay về gói Miễn phí?' : 'Switch to Free plan?',
                    description:
                      lang === 'vi'
                        ? 'Tài khoản sẽ chuyển về gói Free (0 ₫). Toàn bộ ví và giao dịch của bạn vẫn được giữ nguyên.'
                        : 'Your account will return to the Free plan. All wallets and transactions remain safe.',
                    confirmLabel: lang === 'vi' ? 'Chuyển về Free' : 'Switch to Free',
                    onConfirm: () => setTier('free'),
                  })
                }
                className="text-xs font-medium text-[var(--text-tertiary)] hover:text-rose-500 cursor-pointer"
              >
                {lang === 'vi' ? 'Quay về gói Free' : 'Switch to Free'}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">
                    {lang === 'vi' ? 'Gói dịch vụ' : 'Subscription Plan'}
                  </h2>
                  <p className="text-[11px] text-[var(--text-tertiary)]">
                    {lang === 'vi' ? 'Gói hiện tại: ' : 'Current plan: '}
                    <strong className="text-[var(--text-primary)]">Free (0 ₫)</strong>
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-semibold px-2.5 py-1 rounded-full surface-subtle text-[var(--text-secondary)]">
                FREE
              </span>
            </div>

            <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/12 via-emerald-500/[0.04] to-transparent p-4 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {lang === 'vi' ? 'Nâng cấp lên Premium' : 'Upgrade to Premium'}
                </span>
                <span className="text-xs font-bold text-emerald-500 tabular-nums shrink-0">
                  {lang === 'vi' ? 'Từ 49,000 ₫/tháng' : 'From 49,000 ₫/mo'}
                </span>
              </div>

              <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? 'Không giới hạn ví, quy tắc tự phân loại & cảnh báo chi bất thường'
                      : 'Unlimited wallets, smart auto-rules & anomaly alerts'}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>
                    {lang === 'vi'
                      ? 'Xuất báo cáo PDF chuyên nghiệp & đồng bộ đa thiết bị'
                      : 'Printable PDF reports & cross-device sync'}
                  </span>
                </li>
              </ul>

              <button
                type="button"
                onClick={() => setShowUpgradeModal(true)}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                {lang === 'vi' ? 'Xem gói & Nâng cấp Premium' : 'Compare Plans & Upgrade'}
              </button>
            </div>
          </div>
        )}
      </section>

      <PremiumPlanModal
        open={showUpgradeModal}
        isPremium={state.tier === 'premium'}
        onClose={() => setShowUpgradeModal(false)}
        onActivate={() => setTier('premium')}
      />

      <AppDialog dialog={activeDialog} onClose={() => setActiveDialog(null)} />

      {/* 6. COLLAPSIBLE ADVANCED & DEVELOPER TOOLS */}
      <section className="surface-card rounded-3xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((s) => !s)}
          className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <span>{lang === 'vi' ? 'Nâng cao & Công cụ kiểm thử' : 'Advanced & Developer Tools'}</span>
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAdvanced && (
          <div className="px-5 pb-5 pt-1 space-y-4 border-t border-[var(--border-hairline)]">
            {(!androidStatus.isNativeAndroid || androidStatus.isDebugBuild) && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <span className="text-xs text-[var(--text-secondary)]">
                  {lang === 'vi' ? 'Kiểm thử bộ đọc thông báo ngân hàng' : 'Test local bank alert parser'}
                </span>
                <button
                  type="button"
                  onClick={onOpenSimulator}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold surface-subtle hover:border-emerald-500/40 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5 text-emerald-500" /> {t.openSimulator}
                </button>
              </div>
            )}

            {androidStatus.isNativeAndroid && androidStatus.isDebugBuild && (
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-hidden text-[11px]">
                <button
                  type="button"
                  onClick={() => setShowDriveSetup((s) => !s)}
                  className="w-full px-3 py-2.5 flex items-center justify-between gap-2 font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  <span className="text-left">{t.cloudSetupTitle}</span>
                  {showDriveSetup ? (
                    <ChevronUp className="w-3.5 h-3.5 shrink-0 text-[var(--text-tertiary)]" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--text-tertiary)]" />
                  )}
                </button>

                {showDriveSetup && (
                  <div className="px-3 pb-3 space-y-2.5 border-t border-[var(--border-hairline)] pt-2.5">
                    <ol className="list-decimal list-inside space-y-1 text-[var(--text-secondary)] leading-relaxed">
                      <li>
                        {lang === 'vi'
                          ? 'Mở Google Cloud Console → APIs & Services → bật Google Drive API.'
                          : 'Open Google Cloud Console → APIs & Services → enable Google Drive API.'}
                      </li>
                      <li>
                        {lang === 'vi'
                          ? 'Vào OAuth consent screen → thêm email của bạn vào mục Test users.'
                          : 'In OAuth consent screen → add your email under Test users.'}
                      </li>
                      <li>
                        {lang === 'vi'
                          ? 'Vào Credentials → Create OAuth client ID → chọn Android và dán 2 giá trị bên dưới:'
                          : 'In Credentials → Create OAuth client ID → choose Android and paste the 2 values below:'}
                      </li>
                    </ol>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 rounded-lg surface-subtle px-2.5 py-1.5">
                        <div className="min-w-0">
                          <span className="text-[10px] text-[var(--text-tertiary)] block">Package name</span>
                          <code className="text-[11px] font-mono text-[var(--text-primary)] break-all">
                            {signingInfo?.packageName || 'com.moneytracker.app'}
                          </code>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(signingInfo?.packageName || 'com.moneytracker.app', 'pkg')
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[10px] font-semibold shrink-0 cursor-pointer"
                        >
                          {copiedField === 'pkg' ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" /> {t.copiedBtn}
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> {t.copyBtn}
                            </>
                          )}
                        </button>
                      </div>

                      {signingInfo?.sha1 && (
                        <div className="flex items-center justify-between gap-2 rounded-lg surface-subtle px-2.5 py-1.5">
                          <div className="min-w-0">
                            <span className="text-[10px] text-[var(--text-tertiary)] block">
                              SHA-1 Certificate Fingerprint
                            </span>
                            <code className="text-[10px] font-mono text-[var(--text-primary)] break-all">
                              {signingInfo.sha1}
                            </code>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(signingInfo.sha1, 'sha1')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[10px] font-semibold shrink-0 cursor-pointer"
                          >
                            {copiedField === 'sha1' ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" /> {t.copiedBtn}
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> {t.copyBtn}
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-[var(--text-secondary)] block">
                {t.googleClientIdLabel}
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={clientIdInput}
                  onChange={(e) => setClientIdInput(e.target.value)}
                  placeholder={t.googleClientIdPlaceholder}
                  className="flex-1 rounded-xl px-3 py-2 text-xs font-mono surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                <button
                  type="button"
                  onClick={handleSaveClientId}
                  className="px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  {clientIdSaved ? <Check className="w-4 h-4" /> : t.saveClientId}
                </button>
              </div>
            </div>

            {state.auditLogs.length > 0 && (
              <div>
                <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
                  {t.auditLogTitle} ({state.auditLogs.length})
                </div>
                <div className="rounded-2xl surface-subtle divide-y divide-[var(--border-hairline)] max-h-36 overflow-y-auto">
                  {state.auditLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="truncate">
                        <strong className="font-mono text-[10px] text-emerald-500 mr-2">{log.action}</strong>
                        {log.summary}
                      </span>
                      <span className="text-[var(--text-tertiary)] tabular-nums shrink-0">
                        {new Date(log.createdAt).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
