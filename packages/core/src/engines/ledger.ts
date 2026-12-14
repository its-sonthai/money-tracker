import type { Account, Transaction, TransactionSource } from '../types/index.ts';
import { generateId, normalizeText } from '../utils/format.ts';
import { buildTransactionFingerprint } from './deduplicator.ts';

export interface AccountBalanceSummary {
  account: Account;
  computedBalance: number;
  syncedBalance?: number;
  discrepancy?: number; // syncedBalance - computedBalance
  isEstimated: boolean;
}

export interface NetWorthOverview {
  totalNetWorth: number;
  liquidBankBalance: number;
  cashBalance: number;
  eWalletBalance: number;
  savingsBalance: number;
  creditCardDebt: number; // Positive magnitude of outstanding credit card liability
  syncedAccountsTotal: number;
  manualAccountsTotal: number;
  accounts: AccountBalanceSummary[];
}

/**
 * Determines whether a transaction counts as an expense in spending reports & budgets.
 * CRITICAL ACCOUNTING RULE: Internal transfers, credit card payments, and cash withdrawals
 * NEVER count as expenses.
 */
export function isCountableExpense(tx: Transaction): boolean {
  if (tx.deletedAt) return false;
  return tx.kind === 'expense' && tx.direction === 'outflow';
}

/**
 * Determines whether a transaction counts as income in cash-flow reports.
 * CRITICAL ACCOUNTING RULE: Internal transfers NEVER count as income.
 */
export function isCountableIncome(tx: Transaction): boolean {
  if (tx.deletedAt) return false;
  return (tx.kind === 'income' || tx.kind === 'refund') && tx.direction === 'inflow';
}

/**
 * Computes the exact current ledger balance for a single account.
 */
export function computeAccountBalance(account: Account, transactions: Transaction[]): number {
  let balance = Math.round(account.openingBalance);
  for (const tx of transactions) {
    if (tx.deletedAt || tx.accountId !== account.id) continue;
    balance += tx.direction === 'inflow' ? Math.round(tx.amount) : -Math.round(tx.amount);
  }
  return balance;
}

/**
 * Computes balances across all active accounts and clearly separates
 * synchronized balances from manual/estimated balances.
 */
export function computeNetWorthOverview(
  accounts: Account[],
  transactions: Transaction[]
): NetWorthOverview {
  const activeAccounts = accounts.filter((a) => !a.isArchived);

  let totalNetWorth = 0;
  let liquidBankBalance = 0;
  let cashBalance = 0;
  let eWalletBalance = 0;
  let savingsBalance = 0;
  let creditCardDebt = 0;
  let syncedAccountsTotal = 0;
  let manualAccountsTotal = 0;

  const summaries: AccountBalanceSummary[] = activeAccounts.map((account) => {
    const computedBalance = computeAccountBalance(account, transactions);
    const hasSynced =
      account.balanceSource === 'open_banking_synced' && typeof account.syncedBalance === 'number';
    const effectiveBalance = hasSynced ? account.syncedBalance! : computedBalance;
    const discrepancy =
      typeof account.syncedBalance === 'number'
        ? account.syncedBalance - computedBalance
        : undefined;

    if (account.includeInNetWorth) {
      totalNetWorth += effectiveBalance;

      switch (account.accountType) {
        case 'bank':
          liquidBankBalance += effectiveBalance;
          break;
        case 'cash':
          cashBalance += effectiveBalance;
          break;
        case 'e_wallet':
          eWalletBalance += effectiveBalance;
          break;
        case 'savings':
          savingsBalance += effectiveBalance;
          break;
        case 'credit_card':
          creditCardDebt += effectiveBalance < 0 ? Math.abs(effectiveBalance) : 0;
          break;
      }

      if (account.balanceSource === 'open_banking_synced') {
        syncedAccountsTotal += effectiveBalance;
      } else {
        manualAccountsTotal += effectiveBalance;
      }
    }

    return {
      account,
      computedBalance,
      syncedBalance: account.syncedBalance,
      discrepancy,
      isEstimated: account.balanceSource !== 'open_banking_synced',
    };
  });

  return {
    totalNetWorth,
    liquidBankBalance,
    cashBalance,
    eWalletBalance,
    savingsBalance,
    creditCardDebt,
    syncedAccountsTotal,
    manualAccountsTotal,
    accounts: summaries,
  };
}

export interface CreateInternalTransferParams {
  fromAccount: Account;
  toAccount: Account;
  amount: number;
  occurredAt: string;
  note?: string;
  tags?: string[];
  source?: TransactionSource;
}

/**
 * Creates two linked account ledger entries for an internal transfer (or credit card payment / cash withdrawal).
 * Guarantees that transferring e.g. 5,000,000 VND from MB Bank to Vietcombank:
 * - Reduces MB Bank balance by 5,000,000 VND
 * - Increases Vietcombank balance by 5,000,000 VND
 * - Preserves Total Net Worth (delta = 0)
 * - Is completely excluded from Income and Expense totals
 */
export function createInternalTransferPair(
  params: CreateInternalTransferParams
): [Transaction, Transaction] {
  if (params.fromAccount.id === params.toAccount.id) {
    throw new Error('Source and destination accounts must be different for an internal transfer.');
  }
  const amount = Math.round(params.amount);
  if (amount <= 0) {
    throw new Error('Transfer amount must be greater than zero.');
  }

  const now = new Date().toISOString();
  const transferGroupId = generateId('xfer');
  const source = params.source ?? 'manual';

  const kind =
    params.toAccount.accountType === 'credit_card'
      ? 'credit_card_payment'
      : params.toAccount.accountType === 'cash'
        ? 'cash_withdrawal'
        : 'internal_transfer';

  const outDesc = `Transfer to ${params.toAccount.name}`;
  const inDesc = `Transfer from ${params.fromAccount.name}`;

  const outgoing: Transaction = {
    id: generateId('tx'),
    accountId: params.fromAccount.id,
    kind,
    direction: 'outflow',
    amount,
    currency: params.fromAccount.currency,
    occurredAt: params.occurredAt,
    merchant: outDesc,
    rawDescription: params.note ? `${outDesc} — ${params.note}` : outDesc,
    categoryId: 'exp_transfers',
    categoryStatus: 'confirmed',
    transferGroupId,
    counterpartyAccountId: params.toAccount.id,
    note: params.note ?? '',
    tags: params.tags ?? ['transfer'],
    attachments: [],
    source,
    fingerprint: buildTransactionFingerprint({
      accountId: params.fromAccount.id,
      direction: 'outflow',
      amount,
      occurredAt: params.occurredAt,
      rawDescription: `${transferGroupId}_out`,
    }),
    createdAt: now,
    updatedAt: now,
  };

  const incoming: Transaction = {
    id: generateId('tx'),
    accountId: params.toAccount.id,
    kind,
    direction: 'inflow',
    amount,
    currency: params.toAccount.currency,
    occurredAt: params.occurredAt,
    merchant: inDesc,
    rawDescription: params.note ? `${inDesc} — ${params.note}` : inDesc,
    categoryId: 'exp_transfers',
    categoryStatus: 'confirmed',
    transferGroupId,
    counterpartyAccountId: params.fromAccount.id,
    note: params.note ?? '',
    tags: params.tags ?? ['transfer'],
    attachments: [],
    source,
    fingerprint: buildTransactionFingerprint({
      accountId: params.toAccount.id,
      direction: 'inflow',
      amount,
      occurredAt: params.occurredAt,
      rawDescription: `${transferGroupId}_in`,
    }),
    createdAt: now,
    updatedAt: now,
  };

  return [outgoing, incoming];
}

export interface TransactionDisplayItem {
  type: 'single' | 'group';
  id: string;
  merchant: string;
  occurredAt: string;
  totalAmount: number;
  direction: 'inflow' | 'outflow';
  transactions: Transaction[];
}

/**
 * Visually groups 2+ transactions at the same merchant within a short window (default 2 hours)
 * so e.g. three orders at the same restaurant display tidily together,
 * while NEVER merging separate financial transactions into a single accounting row.
 */
export function groupTransactionsForDisplay(
  transactions: Transaction[],
  windowMs: number = 2 * 60 * 60 * 1000
): TransactionDisplayItem[] {
  const sorted = [...transactions]
    .filter((t) => !t.deletedAt)
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());

  const items: TransactionDisplayItem[] = [];

  for (const tx of sorted) {
    const normMerchant = normalizeText(tx.merchant);
    const txTime = new Date(tx.occurredAt).getTime();

    const last = items[items.length - 1];
    const canGroupWithLast =
      last &&
      normMerchant.length >= 3 &&
      tx.kind === 'expense' &&
      last.transactions[0].kind === 'expense' &&
      normalizeText(last.merchant) === normMerchant &&
      last.direction === tx.direction &&
      Math.abs(new Date(last.transactions[last.transactions.length - 1].occurredAt).getTime() - txTime) <=
        windowMs;

    if (canGroupWithLast) {
      last.type = 'group';
      last.transactions.push(tx);
      last.totalAmount += tx.amount;
    } else {
      items.push({
        type: 'single',
        id: tx.id,
        merchant: tx.merchant,
        occurredAt: tx.occurredAt,
        totalAmount: tx.amount,
        direction: tx.direction,
        transactions: [tx],
      });
    }
  }

  return items;
}
