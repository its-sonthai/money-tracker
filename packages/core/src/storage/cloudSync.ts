import type {
  Account,
  AnomalyConfig,
  AppLanguage,
  Budget,
  CategorizationRule,
  Category,
  MoneyTrackerState,
  NotificationSettings,
  Transaction,
} from '../types/index.ts';

export const CLOUD_VAULT_FILENAME = 'money-tracker-vault.json';
export const CLOUD_VAULT_SCHEMA_VERSION = 2;

/**
 * Portable cloud vault payload stored in the user's private Google Drive `appDataFolder`.
 * Deliberately excludes device-local secrets (PIN hash, OAuth tokens, raw Android allowlist paths).
 */
export interface CloudVaultSnapshot {
  schemaVersion: number;
  updatedAt: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  rules: CategorizationRule[];
  budgets: Budget[];
  anomalyConfig: AnomalyConfig;
  dismissedAnomalyIds: string[];
  notificationSettings: NotificationSettings;
  language: AppLanguage;
  theme: 'system' | 'light' | 'dark';
}

export interface MergeSummary {
  mode: 'restored_from_cloud' | 'merged_both';
  totalAccounts: number;
  totalTransactions: number;
  totalBudgets: number;
}

export function isLocalLedgerEmpty(state: MoneyTrackerState): boolean {
  const activeAccounts = state.accounts.filter((a) => !a.isArchived);
  const activeTxs = state.transactions.filter((t) => !t.deletedAt);
  return (
    activeAccounts.length === 0 &&
    activeTxs.length === 0 &&
    state.budgets.length === 0 &&
    state.rules.length === 0
  );
}

/**
 * Extracts a sanitized, portable cloud snapshot from MoneyTrackerState.
 * Never includes passcodeHash, idToken, or googleWebClientId.
 */
export function extractCloudSnapshot(state: MoneyTrackerState): CloudVaultSnapshot {
  return {
    schemaVersion: CLOUD_VAULT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    accounts: state.accounts,
    categories: state.categories,
    transactions: state.transactions,
    rules: state.rules,
    budgets: state.budgets,
    anomalyConfig: state.anomalyConfig,
    dismissedAnomalyIds: state.dismissedAnomalyIds,
    notificationSettings: state.notificationSettings,
    language: state.language,
    theme: state.theme,
  };
}

export function isValidCloudSnapshot(value: unknown): value is CloudVaultSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Partial<CloudVaultSnapshot>;
  return (
    typeof obj.schemaVersion === 'number' &&
    Array.isArray(obj.accounts) &&
    Array.isArray(obj.transactions) &&
    Array.isArray(obj.budgets) &&
    Array.isArray(obj.categories)
  );
}

function mergeByUpdatedAt<T extends { id: string; updatedAt?: string }>(
  localItems: T[],
  cloudItems: T[]
): T[] {
  const map = new Map<string, T>();
  for (const item of cloudItems) {
    map.set(item.id, item);
  }
  for (const local of localItems) {
    const existing = map.get(local.id);
    if (!existing) {
      map.set(local.id, local);
    } else {
      const localMs = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
      const cloudMs = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
      if (localMs >= cloudMs) {
        map.set(local.id, local);
      }
    }
  }
  return [...map.values()];
}

function mergeCategories(localCats: Category[], cloudCats: Category[]): Category[] {
  const map = new Map<string, Category>();
  for (const c of localCats) map.set(c.id, c);
  for (const c of cloudCats) {
    if (!map.has(c.id)) {
      map.set(c.id, c);
    }
  }
  return [...map.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Deterministically restores or merges a Google Drive AppData snapshot into the local state.
 * - If local device is brand-new / reset (empty ledger), restores the entire cloud snapshot cleanly.
 * - If both local and cloud have data (e.g., offline edits on two devices), merges every entity
 *   by ID using `updatedAt` (including soft-deleted transactions so deletions sync properly).
 */
export function mergeCloudAndLocalState(
  local: MoneyTrackerState,
  cloud: CloudVaultSnapshot
): { mergedState: MoneyTrackerState; summary: MergeSummary } {
  const localEmpty = isLocalLedgerEmpty(local);

  if (localEmpty) {
    const restored: MoneyTrackerState = {
      ...local,
      accounts: cloud.accounts,
      categories: mergeCategories(local.categories, cloud.categories),
      transactions: cloud.transactions,
      rules: cloud.rules ?? [],
      budgets: cloud.budgets ?? [],
      anomalyConfig: cloud.anomalyConfig ?? local.anomalyConfig,
      dismissedAnomalyIds: cloud.dismissedAnomalyIds ?? [],
      notificationSettings: cloud.notificationSettings ?? local.notificationSettings,
    };

    return {
      mergedState: restored,
      summary: {
        mode: 'restored_from_cloud',
        totalAccounts: restored.accounts.filter((a) => !a.isArchived).length,
        totalTransactions: restored.transactions.filter((t) => !t.deletedAt).length,
        totalBudgets: restored.budgets.length,
      },
    };
  }

  const mergedAccounts = mergeByUpdatedAt(local.accounts, cloud.accounts);
  const mergedTransactions = mergeByUpdatedAt(local.transactions, cloud.transactions).sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime()
  );
  const mergedBudgets = mergeByUpdatedAt(local.budgets, cloud.budgets ?? []);
  const mergedRules = mergeByUpdatedAt(local.rules, cloud.rules ?? []);
  const mergedCategories = mergeCategories(local.categories, cloud.categories);
  const mergedDismissed = [...new Set([...local.dismissedAnomalyIds, ...(cloud.dismissedAnomalyIds ?? [])])];

  const merged: MoneyTrackerState = {
    ...local,
    accounts: mergedAccounts,
    categories: mergedCategories,
    transactions: mergedTransactions,
    rules: mergedRules,
    budgets: mergedBudgets,
    dismissedAnomalyIds: mergedDismissed,
  };

  return {
    mergedState: merged,
    summary: {
      mode: 'merged_both',
      totalAccounts: mergedAccounts.filter((a) => !a.isArchived).length,
      totalTransactions: mergedTransactions.filter((t) => !t.deletedAt).length,
      totalBudgets: mergedBudgets.length,
    },
  };
}
