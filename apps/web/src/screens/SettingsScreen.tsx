import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Check,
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
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserCircle2,
} from 'lucide-react';
import {
  encryptVaultJson,
  exportTransactionsToCsv,
  formatVND,
  VIETNAM_BANKS,
  type AccountType,
  type AppLanguage,
  type CategoryScope,
  type ThemeMode,
  type VietnamBankCode,
} from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { AppSelect } from '../components/AppSelect.tsx';
import {
  getAndroidAppSigningInfo,
  getAndroidNativeStatus,
  openAndroidNotificationAccess,
  requestAndroidPostNotifications,
  type NativeAppSigningInfo,
  type NativePermissionStatus,
} from '../native/androidBridge.ts';
import { performGoogleSignIn, resolveGoogleWebClientId } from '../auth/googleAuth.ts';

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
    addCustomCategory,
    toggleRule,
    deleteRule,
    toggleAllowedBankApp,
    linkBankAppAccount,
    setTheme,
    togglePrivacyBlur,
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

  // New Account form
  const [showNewAcc, setShowNewAcc] = useState(false);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accBank, setAccBank] = useState<VietnamBankCode | ''>('VCB');
  const [accOpening, setAccOpening] = useState('0');

  // New Category form
  const [catName, setCatName] = useState('');
  const [catScope, setCatScope] = useState<CategoryScope>('expense');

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
  const [copiedField, setCopiedField] = useState<'pkg' | 'sha1' | null>(null);

  useEffect(() => {
    const refresh = () => {
      void getAndroidNativeStatus().then(setAndroidStatus);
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
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      const passphrase = window.prompt(
        lang === 'vi'
          ? 'Nhập mật khẩu giải mã file sao lưu AES-256:'
          : 'Enter passphrase to decrypt your AES-256 backup:'
      );
      if (!passphrase) return;
      const res = await restoreFromEncryptedBackup(reader.result, passphrase);
      setVaultStatus(res.message);
    };
    reader.readAsText(file);
  };

  const handleSaveClientId = () => {
    setGoogleWebClientId(clientIdInput.trim());
    setClientIdSaved(true);
    setGoogleError(null);
    setTimeout(() => setClientIdSaved(false), 2000);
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

  const handleEncryptedBackup = async () => {
    const passphrase = window.prompt(
      lang === 'vi'
        ? 'Nhập mật khẩu để mã hóa bản sao lưu (AES-256-GCM):'
        : 'Enter a strong passphrase to encrypt your vault backup (AES-256-GCM):'
    );
    if (!passphrase || passphrase.length < 4) return;
    const encrypted = await encryptVaultJson(JSON.stringify(state), passphrase);
    const blob = new Blob([JSON.stringify(encrypted, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `money-tracker-vault-encrypted-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    recordAudit('ENCRYPTED_BACKUP_EXPORTED', 'security', 'Exported AES-256-GCM encrypted backup.');
    setVaultStatus(
      lang === 'vi' ? 'Đã tải xuống bản sao lưu mã hóa AES-256.' : 'Encrypted AES-256 backup downloaded.'
    );
  };

  const handleExportAllCsv = () => {
    const csv = exportTransactionsToCsv(state.transactions, state.accounts, state.categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'money-tracker-all-transactions.csv';
    a.click();
    URL.revokeObjectURL(url);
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
    setVaultStatus(lang === 'vi' ? 'Đã bật khóa mã PIN SHA-256.' : 'SHA-256 local PIN lock enabled.');
  };

  const handleClearData = () => {
    if (window.confirm(t.clearAllConfirm)) {
      clearAllData();
    }
  };

  const userInitial =
    state.user?.name?.charAt(0)?.toUpperCase() || state.user?.email?.charAt(0)?.toUpperCase() || 'G';
  const activeTxCount = state.transactions.filter((tx) => !tx.deletedAt).length;
  const rawSyncError = syncMessage || state.cloudSync.lastError || '';
  const isUnregisteredOAuthError =
    rawSyncError === 'UNREGISTERED_ANDROID_OAUTH' ||
    rawSyncError.includes('SHA-1') ||
    rawSyncError.includes('not registered');
  const displaySyncError = isUnregisteredOAuthError
    ? t.cloudUnregisteredOAuthError
    : rawSyncError;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-[var(--text-tertiary)] uppercase tracking-wider">
          {t.settingsSub}
        </p>
        <h1 className="text-2xl font-bold tracking-tight mt-0.5">{t.settingsTitle}</h1>
      </div>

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
                  <div className="text-sm font-bold truncate">{state.user.name}</div>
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

            {state.user && state.cloudSync.status !== 'synced' && androidStatus.isNativeAndroid && (
              <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-3 space-y-2.5 text-[11px]">
                <div className="font-semibold text-[var(--text-primary)]">{t.cloudSetupTitle}</div>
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

                <div className="space-y-1.5 pt-1">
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

          {/* Inline Google OAuth Web Client ID config */}
          <div className="space-y-2 pt-1">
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
            {googleError && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-2.5 text-[11px] text-amber-500 flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{googleError}</span>
              </div>
            )}
          </div>
        </section>

        {/* Language & Appearance Card */}
        <section className="lg:col-span-5 surface-card rounded-3xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-semibold">{t.languageSection}</h2>
            </div>
            <p className="text-xs text-[var(--text-tertiary)]">{t.languageDesc}</p>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {([
                { code: 'vi', label: 'Tiếng Việt', sub: 'Vietnamese (VI)' },
                { code: 'en', label: 'English', sub: 'Tiếng Anh (EN)' },
              ] as { code: AppLanguage; label: string; sub: string }[]).map((opt) => {
                const selected = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10'
                        : 'surface-subtle hover:border-emerald-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{opt.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-emerald-500" />}
                    </div>
                    <div className="text-[10px] text-[var(--text-tertiary)] mt-0.5">{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">{t.themeLabel}</span>
              {state.theme === 'system' && (
                <span className="text-[10px] font-medium text-emerald-500">{t.systemMode}</span>
              )}
            </div>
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
            {state.theme === 'system' && (
              <p className="text-[11px] text-[var(--text-tertiary)]">{t.themeFollowsDevice}</p>
            )}
            <button
              type="button"
              onClick={togglePrivacyBlur}
              className="w-full px-3 py-2 rounded-xl text-xs font-semibold surface-subtle cursor-pointer"
            >
              {t.privacyBlur}: {state.securitySettings.privacyBlurBalances ? t.on : t.off}
            </button>
          </div>
        </section>
      </div>

      {/* 1. SMART DETECTION & BANK INTEGRATIONS */}
      <section className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">{t.smartDetectionSection}</h2>
              <p className="text-xs text-[var(--text-tertiary)] mt-0.5">{t.smartDetectionSub}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenSimulator}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer shrink-0"
          >
            <BellRing className="w-3.5 h-3.5" /> {t.openSimulator}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-2xl surface-subtle p-3.5 space-y-1">
            <div className="font-semibold flex items-center justify-between">
              <span>Vietnam Open Banking</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500">
                TT64/2024
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              {lang === 'vi'
                ? 'Thông tư 64/2024/TT-NHNN mở lộ trình Open API đến 03/2027. Đồng bộ trực tiếp cần kết nối TPP/SePay/Casso. App không bao giờ cào web hay hỏi mật khẩu ngân hàng.'
                : 'SBV Circular 64/2024 mandates Open APIs by Mar 2027. Direct sync requires licensed TPP / SePay / Casso OAuth. We never scrape or ask for bank passwords.'}
            </p>
          </div>

          <div className="rounded-2xl surface-subtle p-3.5 space-y-2">
            <div className="font-semibold flex items-center justify-between">
              <span>Android Notification Listener</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded ${
                  androidStatus.isNativeAndroid
                    ? androidStatus.notificationAccessGranted
                      ? 'bg-emerald-500/15 text-emerald-500'
                      : 'bg-amber-500/15 text-amber-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {androidStatus.isNativeAndroid
                  ? androidStatus.notificationAccessGranted
                    ? lang === 'vi'
                      ? 'Đang bật'
                      : 'Active'
                    : lang === 'vi'
                      ? 'Cần cấp quyền'
                      : 'Permission Needed'
                  : 'Native Ready'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              {lang === 'vi'
                ? 'Đọc thông báo từ đúng các app ngân hàng bạn bật bên dưới 100% trên máy, chặn cứng OTP/PIN và gửi thông báo phân loại 1 chạm.'
                : 'Reads only allowlisted bank notifications 100% locally, hard-blocks OTPs/PINs, and posts one-tap action notifications.'}
            </p>
            {androidStatus.isNativeAndroid && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => void openAndroidNotificationAccess()}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                >
                  {lang === 'vi' ? 'Cấp quyền đọc thông báo' : 'Grant Notification Access'}
                </button>
                {!androidStatus.postNotificationsGranted && (
                  <button
                    type="button"
                    onClick={async () => {
                      await requestAndroidPostNotifications();
                      setAndroidStatus(await getAndroidNativeStatus());
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] font-semibold cursor-pointer"
                  >
                    {lang === 'vi' ? 'Cho phép gửi thông báo' : 'Allow One-Tap Alerts'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl surface-subtle p-3.5 space-y-1">
            <div className="font-semibold flex items-center justify-between">
              <span>iOS Apple Pay Shortcuts</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400">
                AppIntents
              </span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
              {lang === 'vi'
                ? 'iOS không cho phép app thứ 3 đọc thông báo của app ngân hàng. Dùng Swift AppIntents với tự động hóa Apple Pay NFC và nhập sao kê CSV.'
                : 'iOS sandboxing blocks reading other apps’ notifications. Use Swift AppIntents for Apple Pay NFC automations + CSV import.'}
            </p>
          </div>
        </div>

        {/* Allowlisted Banking Apps */}
        <div>
          <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
            {t.allowlistTitle}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {state.allowedBankApps.map((app) => {
              const spec = VIETNAM_BANKS.find((b) => b.code === app.bankCode);
              return (
                <div
                  key={app.bankCode}
                  className="rounded-2xl surface-subtle px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: spec?.color ?? '#64748B' }}
                      />
                      <span className="text-xs font-semibold truncate">{app.bankName}</span>
                    </div>
                    <div className="text-[10px] font-mono text-[var(--text-tertiary)] truncate">
                      {app.androidPackage}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <AppSelect
                      compact
                      title={app.bankName}
                      value={app.linkedAccountId ?? ''}
                      onChange={(val) => linkBankAppAccount(app.bankCode, val)}
                      className="max-w-[128px] !bg-[var(--bg-surface)]"
                      options={[
                        { value: '', label: t.autoAccount },
                        ...state.accounts.map((a) => ({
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
      </section>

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
                value={accOpening}
                onChange={(e) => setAccOpening(e.target.value)}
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
            {netWorth.accounts.map(({ account, computedBalance }) => (
              <div key={account.id} className="rounded-2xl surface-subtle p-4 flex flex-col justify-between gap-2">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-semibold">{account.name}</div>
                    <div className="text-[11px] text-[var(--text-tertiary)] capitalize">
                      {account.accountType.replace(/_/g, ' ')}{' '}
                      {account.maskedNumber ? `• ${account.maskedNumber}` : ''}
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                    {account.balanceSource}
                  </span>
                </div>
                <div className="text-base font-bold tabular-nums">{formatVND(computedBalance)}</div>
              </div>
            ))}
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
                onClick={handleExportAllCsv}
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

        <div>
          <div className="text-xs font-medium text-[var(--text-secondary)] mb-2">
            {t.auditLogTitle} ({state.auditLogs.length})
          </div>
          {state.auditLogs.length === 0 ? (
            <div className="rounded-2xl surface-subtle p-3.5 text-xs text-[var(--text-tertiary)]">
              {t.noAuditLogs}
            </div>
          ) : (
            <div className="rounded-2xl surface-subtle divide-y divide-[var(--border-hairline)] max-h-40 overflow-y-auto">
              {state.auditLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-[11px]">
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
          )}
        </div>
      </section>

      {/* 5. FREEMIUM PLAN */}
      <section className="surface-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-semibold">{t.freemiumTitle}</h2>
          </div>
          <div className="inline-flex p-1 rounded-xl surface-subtle text-xs">
            <button
              type="button"
              onClick={() => setTier('free')}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                state.tier === 'free' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              Free
            </button>
            <button
              type="button"
              onClick={() => setTier('premium')}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                state.tier === 'premium' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[var(--text-secondary)]'
              }`}
            >
              Premium
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="rounded-2xl surface-subtle p-4 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="font-bold text-sm">Free</span>
              <span className="font-semibold text-emerald-500">0 VND</span>
            </div>
            <ul className="space-y-1.5 text-[var(--text-secondary)]">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                {lang === 'vi'
                  ? 'Ghi chi tiêu nhanh, ngân sách & báo cáo tháng cơ bản'
                  : 'Quick Add, basic budgets & monthly reports'}
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                {lang === 'vi'
                  ? 'Khóa PIN, sao lưu AES-256 & xuất CSV (luôn miễn phí)'
                  : 'PIN lock, AES-256 backup & CSV export (always free)'}
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="font-bold text-sm">Premium</span>
              <span className="font-semibold tabular-nums">69,000 VND / mo</span>
            </div>
            <ul className="space-y-1.5 text-[var(--text-secondary)]">
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                {lang === 'vi'
                  ? 'Không giới hạn tài khoản, quy tắc thông minh & phát hiện bất thường'
                  : 'Unlimited accounts, smart rules & anomaly detection'}
              </li>
              <li className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                {lang === 'vi'
                  ? 'Báo cáo PDF, đồng bộ đa thiết bị mã hóa đầu cuối'
                  : 'PDF reports & cross-device E2EE synchronization'}
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
};
