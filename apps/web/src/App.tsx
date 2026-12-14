import React, { lazy, Suspense, useEffect, useState } from 'react';
import {
  BarChart3,
  Cloud,
  Globe,
  Home,
  ListOrdered,
  Lock,
  Moon,
  PieChart,
  Plus,
  RotateCcw,
  Settings,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type { Transaction } from '@money-tracker/core';
import { MoneyTrackerProvider, useMoneyTracker } from './store/useMoneyTracker.tsx';
import { AuthWelcomeScreen } from './components/AuthWelcomeScreen.tsx';
import { VaultLockScreen } from './components/VaultLockScreen.tsx';
import { OneTapNotificationToast } from './components/OneTapNotificationToast.tsx';

// Lazy-loaded screens & modals so initial startup (Welcome/Auth) does not parse Recharts or heavy views into WebView RAM
const HomeScreen = lazy(() =>
  import('./screens/HomeScreen.tsx').then((m) => ({ default: m.HomeScreen }))
);
const TransactionsScreen = lazy(() =>
  import('./screens/TransactionsScreen.tsx').then((m) => ({ default: m.TransactionsScreen }))
);
const BudgetsScreen = lazy(() =>
  import('./screens/BudgetsScreen.tsx').then((m) => ({ default: m.BudgetsScreen }))
);
const ReportsScreen = lazy(() =>
  import('./screens/ReportsScreen.tsx').then((m) => ({ default: m.ReportsScreen }))
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen.tsx').then((m) => ({ default: m.SettingsScreen }))
);
const QuickAddModal = lazy(() =>
  import('./components/QuickAddModal.tsx').then((m) => ({ default: m.QuickAddModal }))
);
const BankSimulatorModal = lazy(() =>
  import('./components/BankSimulatorModal.tsx').then((m) => ({ default: m.BankSimulatorModal }))
);
const CsvImportModal = lazy(() =>
  import('./components/CsvImportModal.tsx').then((m) => ({ default: m.CsvImportModal }))
);
const TransactionDetailDrawer = lazy(() =>
  import('./components/TransactionDetailDrawer.tsx').then((m) => ({
    default: m.TransactionDetailDrawer,
  }))
);

type NavTab = 'home' | 'transactions' | 'budgets' | 'reports' | 'settings';

const ScreenFallback: React.FC = () => (
  <div className="py-20 flex items-center justify-center">
    <div className="w-6 h-6 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
  </div>
);

const MoneyTrackerShell: React.FC = () => {
  const {
    state,
    t,
    lang,
    setLanguage,
    isLocked,
    pendingTransactions,
    anomalies,
    cloudBanner,
    dismissCloudBanner,
    storageWarning,
    dismissStorageWarning,
    undoDeleteBanner,
    restoreTransaction,
    dismissUndoDelete,
    resolvedTheme,
    toggleTheme,
    lockVaultNow,
  } = useMoneyTracker();

  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  const [selectedTx, setSelectedTx] = useState<Transaction | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setQuickAddOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (isLocked) {
    return <VaultLockScreen />;
  }

  if (!state.hasCompletedOnboarding) {
    return <AuthWelcomeScreen />;
  }

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'home', label: t.navHome, icon: Home },
    {
      id: 'transactions',
      label: t.navTransactions,
      icon: ListOrdered,
      badge: pendingTransactions.length || undefined,
    },
    {
      id: 'budgets',
      label: t.navBudgets,
      icon: PieChart,
      badge: anomalies.length || undefined,
    },
    { id: 'reports', label: t.navReports, icon: BarChart3 },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const userInitial =
    state.user?.name?.charAt(0)?.toUpperCase() || state.user?.email?.charAt(0)?.toUpperCase();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex">
      <OneTapNotificationToast />

      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] sticky top-0 h-screen p-5 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
              <Wallet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight leading-none">{t.appName}</div>
              <div className="text-[11px] text-[var(--text-tertiary)] mt-0.5 truncate">
                {t.appSubtitle}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="w-full py-2.5 px-4 rounded-2xl bg-[var(--text-primary)] text-[var(--bg-canvas)] text-xs font-semibold flex items-center justify-between hover:opacity-90 transition-opacity cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="w-4 h-4" /> {t.quickAdd}
            </span>
            <kbd className="text-[10px] opacity-60 px-1.5 py-0.5 rounded border border-current">
              N
            </kbd>
          </button>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]/50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-emerald-500' : ''}`} />
                    {item.label}
                  </span>
                  {item.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        item.id === 'budgets'
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-amber-500/15 text-amber-500'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-[var(--border-hairline)]">
          {state.user && (
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="w-full flex items-center gap-2.5 p-2 rounded-xl surface-subtle text-left hover:border-emerald-500/40 cursor-pointer"
            >
              {state.user.avatarUrl ? (
                <img
                  src={state.user.avatarUrl}
                  alt={state.user.name}
                  className="w-7 h-7 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-7 h-7 rounded-full bg-emerald-500 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {userInitial}
                </span>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold truncate">{state.user.name}</span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                      state.tier === 'premium'
                        ? 'bg-amber-500/15 text-amber-500'
                        : 'bg-[var(--bg-surface)] text-[var(--text-tertiary)]'
                    }`}
                  >
                    {state.tier === 'premium' ? 'PRO' : 'FREE'}
                  </span>
                </div>
                <div className="text-[10px] text-[var(--text-tertiary)] truncate">
                  {state.user.email}
                </div>
              </div>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(lang === 'vi' ? 'en' : 'vi')}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold surface-subtle inline-flex items-center gap-1 cursor-pointer"
              title={t.chooseLanguage}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-500" />
              {lang.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium surface-subtle cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" /> {t.lightMode}
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" /> {t.darkMode}
                </>
              )}
            </button>
            {state.securitySettings.passcodeEnabled && (
              <button
                type="button"
                onClick={lockVaultNow}
                title={t.lockVault}
                className="p-2 rounded-xl surface-subtle text-[var(--text-secondary)] hover:text-emerald-500 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 safe-pt border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="text-sm font-bold tracking-tight truncate">{t.appName}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {state.securitySettings.passcodeEnabled && (
              <button
                type="button"
                onClick={lockVaultNow}
                title={t.lockVault}
                aria-label={t.lockVault}
                className="p-2 rounded-xl surface-subtle text-[var(--text-secondary)] hover:text-emerald-500 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              title={t.themeLabel}
              className="p-2 rounded-xl surface-subtle text-[var(--text-secondary)] cursor-pointer"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setLanguage(lang === 'vi' ? 'en' : 'vi')}
              className="px-2 py-1.5 rounded-xl surface-subtle text-[11px] font-bold text-[var(--text-primary)] cursor-pointer"
              title={t.chooseLanguage}
            >
              {lang.toUpperCase()}
            </button>
            {state.user && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="w-8 h-8 rounded-full overflow-hidden border border-[var(--border-hairline)] shrink-0 cursor-pointer"
                title={state.user.email}
              >
                {state.user.avatarUrl ? (
                  <img
                    src={state.user.avatarUrl}
                    alt={state.user.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="w-full h-full bg-emerald-500 text-white text-xs font-bold flex items-center justify-center">
                    {userInitial}
                  </span>
                )}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-28 lg:pb-10">
          {storageWarning && (
            <div className="mb-4 rounded-2xl bg-amber-500/12 border border-amber-500/30 px-4 py-3 flex items-center justify-between gap-3 text-xs text-amber-600 dark:text-amber-400">
              <span className="font-medium leading-relaxed">{storageWarning}</span>
              <button
                type="button"
                onClick={dismissStorageWarning}
                className="p-1 rounded-lg hover:bg-amber-500/15 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {cloudBanner && (
            <div className="mb-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-500">
              <div className="flex items-center gap-2 min-w-0">
                <Cloud className="w-4 h-4 shrink-0" />
                <span className="font-medium">{cloudBanner}</span>
              </div>
              <button
                type="button"
                onClick={dismissCloudBanner}
                className="p-1 rounded-lg hover:bg-emerald-500/15 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <Suspense fallback={<ScreenFallback />}>
            {activeTab === 'home' && (
              <HomeScreen
                onNavigate={setActiveTab}
                onSelectTransaction={setSelectedTx}
                onOpenSimulator={() => setSimulatorOpen(true)}
                onOpenQuickAdd={() => setQuickAddOpen(true)}
              />
            )}
            {activeTab === 'transactions' && (
              <TransactionsScreen
                onSelectTransaction={setSelectedTx}
                onOpenCsvImport={() => setCsvOpen(true)}
                onOpenQuickAdd={() => setQuickAddOpen(true)}
              />
            )}
            {activeTab === 'budgets' && <BudgetsScreen />}
            {activeTab === 'reports' && <ReportsScreen />}
            {activeTab === 'settings' && (
              <SettingsScreen onOpenSimulator={() => setSimulatorOpen(true)} />
            )}
          </Suspense>
        </main>
      </div>

      {/* Undo Delete Recovery Toast */}
      {undoDeleteBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed left-4 right-4 sm:left-auto sm:right-6 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6 z-40 sm:max-w-sm"
        >
          <div className="rounded-2xl bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
            <span className="truncate font-medium">
              {lang === 'vi'
                ? undoDeleteBanner.isTransferPair
                  ? `Đã xóa cặp chuyển khoản "${undoDeleteBanner.label}"`
                  : `Đã xóa "${undoDeleteBanner.label}"`
                : undoDeleteBanner.isTransferPair
                  ? `Deleted transfer pair "${undoDeleteBanner.label}"`
                  : `Deleted "${undoDeleteBanner.label}"`}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => restoreTransaction(undoDeleteBanner.transactionId)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-semibold hover:bg-emerald-600 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                {lang === 'vi' ? 'Hoàn tác' : 'Undo'}
              </button>
              <button
                type="button"
                onClick={dismissUndoDelete}
                aria-label={t.close}
                className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Quick-Add FAB (Mobile, unobstructed above safe-area bottom nav) */}
      <button
        type="button"
        onClick={() => setQuickAddOpen(true)}
        aria-label={t.quickAdd}
        className="lg:hidden fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40 w-14 h-14 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white shadow-xl shadow-emerald-500/35 flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Symmetric 5-Tab Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Primary Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-1 safe-pb"
      >
        <div className="max-w-lg mx-auto grid grid-cols-5 items-center h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 py-1.5 min-h-[48px] cursor-pointer transition-colors ${
                  active ? 'text-emerald-500' : 'text-[var(--text-tertiary)]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium truncate max-w-full px-0.5">
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`absolute top-1 right-3 min-w-[16px] h-4 px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center ${
                      item.id === 'budgets' ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Lazy-loaded Modals & Drawers */}
      <Suspense fallback={null}>
        {quickAddOpen && <QuickAddModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />}
        {simulatorOpen && (
          <BankSimulatorModal open={simulatorOpen} onClose={() => setSimulatorOpen(false)} />
        )}
        {csvOpen && <CsvImportModal open={csvOpen} onClose={() => setCsvOpen(false)} />}
        {selectedTx && (
          <TransactionDetailDrawer transaction={selectedTx} onClose={() => setSelectedTx(null)} />
        )}
      </Suspense>
    </div>
  );
};

export function App() {
  return (
    <MoneyTrackerProvider>
      <MoneyTrackerShell />
    </MoneyTrackerProvider>
  );
}

export default App;
