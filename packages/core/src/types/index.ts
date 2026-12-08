export type CurrencyCode = 'VND' | 'USD';

export type AccountType = 'bank' | 'cash' | 'credit_card' | 'e_wallet' | 'savings';

export type BalanceSource = 'manual' | 'open_banking_synced' | 'simulated';

export type SyncStatus = 'manual' | 'connected' | 'expired' | 'error' | 'simulated';

export type VietnamBankCode =
  | 'VCB'
  | 'BIDV'
  | 'VTB'
  | 'TCB'
  | 'MB'
  | 'TPB'
  | 'VPB'
  | 'ACB';

export interface Account {
  id: string;
  name: string;
  bankCode?: VietnamBankCode;
  accountType: AccountType;
  currency: CurrencyCode;
  maskedNumber?: string;
  openingBalance: number; // Integer VND (for credit_card, negative = outstanding debt)
  balanceSource: BalanceSource;
  syncedBalance?: number;
  lastSyncedAt?: string;
  syncStatus: SyncStatus;
  color: string;
  icon: string;
  includeInNetWorth: boolean;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type CategoryScope = 'expense' | 'income' | 'transfer';

export interface Category {
  id: string;
  name: string;
  parentId?: string;
  appliesTo: CategoryScope;
  icon: string;
  color: string;
  isSystem: boolean;
  sortOrder: number;
}

export type TransactionKind =
  | 'expense'
  | 'income'
  | 'internal_transfer'
  | 'external_transfer'
  | 'credit_card_payment'
  | 'refund'
  | 'cash_withdrawal';

export type TransactionDirection = 'inflow' | 'outflow';

export type CategoryStatus = 'pending' | 'confirmed' | 'auto_confirmed';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type TransactionSource =
  | 'manual'
  | 'android_notification'
  | 'ios_shortcut'
  | 'csv_import'
  | 'open_banking'
  | 'simulated_notification';

export interface CategorySuggestion {
  categoryId: string;
  subcategoryId?: string;
  suggestedKind: TransactionKind;
  confidence: number; // 0 to 1
  confidenceLevel: ConfidenceLevel;
  reason: string;
  needsUserConfirmation: boolean;
}

export interface TransactionAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  createdAt: string;
}

export interface Transaction {
  id: string;
  accountId: string;
  kind: TransactionKind;
  direction: TransactionDirection;
  amount: number; // Always positive integer VND
  currency: CurrencyCode;
  occurredAt: string; // ISO-8601 timestamp

  merchant: string;
  rawDescription: string;
  referenceId?: string;

  categoryId?: string;
  subcategoryId?: string;
  categoryStatus: CategoryStatus;
  suggestion?: CategorySuggestion;

  transferGroupId?: string;
  counterpartyAccountId?: string;

  note: string;
  tags: string[];
  attachments: TransactionAttachment[];
  locationLabel?: string;
  linkedContact?: string;

  source: TransactionSource;
  fingerprint: string;
  isReconciled?: boolean;

  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface CategorizationRule {
  id: string;
  name: string;
  matchType: 'contains' | 'exact' | 'regex' | 'starts_with';
  pattern: string;
  directionFilter?: TransactionDirection;
  targetCategoryId: string;
  targetSubcategoryId?: string;
  targetKind?: TransactionKind;
  priority: number;
  isEnabled: boolean;
  hitCount: number;
  createdFromUserCorrection: boolean;
  createdAt: string;
  updatedAt: string;
}

export type BudgetPeriodType = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface Budget {
  id: string;
  name: string;
  periodType: BudgetPeriodType;
  categoryId?: string; // undefined => overall budget
  amountLimit: number;
  currency: CurrencyCode;
  startDate?: string; // YYYY-MM-DD (for custom)
  endDate?: string;   // YYYY-MM-DD (for custom)
  alertThresholds: number[]; // e.g., [50, 80, 100]
  alertsEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetEvaluation {
  budget: Budget;
  periodStart: string;
  periodEnd: string;
  spent: number;
  remaining: number;
  percentUsed: number;
  projectedEndOfPeriod: number;
  triggeredThresholds: number[];
  status: 'on_track' | 'warning' | 'exceeded';
}

export interface AnomalyConfig {
  enabled: boolean;
  dailySpikeMultiplier: number; // e.g. 2.5x rolling 30d daily average
  singleTxThreshold: number; // e.g. 1_500_000 VND
  categorySpikeMultiplier: number; // e.g. 1.8x monthly average
  burstWindowMinutes: number; // e.g. 90 mins
  burstCountThreshold: number; // e.g. 3 txns
  burstMinTotal: number; // e.g. 1_000_000 VND
  quietHoursStart: string; // '22:00'
  quietHoursEnd: string; // '07:30'
  excludedCategoryIds: string[];
}

export type AnomalyType =
  | 'daily_spike'
  | 'single_large_tx'
  | 'category_spike'
  | 'burst_activity';

export interface AnomalyAlert {
  id: string;
  type: AnomalyType;
  severity: 'info' | 'warning' | 'high';
  title: string;
  message: string;
  observedAmount: number;
  baselineAmount: number;
  comparisonRatio: number;
  relatedTransactionIds: string[];
  categoryId?: string;
  detectedAt: string;
  suggestedActions: string[];
  dismissed?: boolean;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt: string;
}

export interface AllowedBankApp {
  bankCode: VietnamBankCode;
  bankName: string;
  appName: string;
  androidPackage: string;
  enabled: boolean;
  linkedAccountId?: string;
}

export interface NotificationSettings {
  oneTapEnabled: boolean;
  pendingReminderEnabled: boolean;
  pendingReminderHours: number;
  monthlyReportNotificationEnabled: boolean;
  emailReportConsent: boolean;
  emailReportAddress?: string;
}

export type SubscriptionTier = 'free' | 'premium';

export type AppLanguage = 'vi' | 'en';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface AuthUserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  provider: 'google' | 'local_guest';
  idToken?: string;
  signedInAt: string;
}

export type CloudSyncState =
  | 'idle'
  | 'syncing'
  | 'restoring'
  | 'synced'
  | 'offline_local_only'
  | 'auth_required'
  | 'error';

export interface CloudSyncMeta {
  provider: 'google_drive_appdata' | 'none';
  status: CloudSyncState;
  driveFileId?: string;
  lastSyncedAt?: string;
  lastError?: string;
  autoSyncEnabled: boolean;
}

export interface SecuritySettings {
  passcodeEnabled: boolean;
  passcodeHash?: string;
  biometricPreferred: boolean;
  privacyBlurBalances: boolean;
  localProcessingOnly: boolean;
  sendRawNotificationsToAI: boolean; // Always false by default
}

export interface MoneyTrackerState {
  version: number;
  language: AppLanguage;
  hasCompletedOnboarding: boolean;
  user: AuthUserProfile | null;
  googleWebClientId?: string;
  cloudSync: CloudSyncMeta;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  rules: CategorizationRule[];
  budgets: Budget[];
  anomalyConfig: AnomalyConfig;
  dismissedAnomalyIds: string[];
  allowedBankApps: AllowedBankApp[];
  notificationSettings: NotificationSettings;
  securitySettings: SecuritySettings;
  auditLogs: AuditLogEntry[];
  tier: SubscriptionTier;
  theme: ThemeMode;
}
