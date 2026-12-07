import { describe, expect, it } from 'vitest';
import {
  buildTransactionFingerprint,
  checkDuplicateTransaction,
  createRuleFromCorrection,
  suggestCategory,
  type Transaction,
} from '../index.ts';

describe('Intelligent Categorization Engine', () => {
  it('suggests Food & Drinks with high confidence for GRAB FOOD', () => {
    const res = suggestCategory(
      { merchant: 'GRAB FOOD', rawDescription: 'GRAB FOOD 082xxxx', direction: 'outflow' },
      { rules: [], history: [] }
    );
    expect(res.categoryId).toBe('exp_food');
    expect(res.suggestedKind).toBe('expense');
    expect(res.confidenceLevel).toBe('high');
  });

  it('suggests Subscriptions for NETFLIX.COM', () => {
    const res = suggestCategory(
      { merchant: 'NETFLIX.COM', rawDescription: 'NETFLIX.COM', direction: 'outflow' },
      { rules: [], history: [] }
    );
    expect(res.categoryId).toBe('exp_subscriptions');
    expect(res.confidenceLevel).toBe('high');
  });

  it('does NOT blindly classify outgoing peer bank transfer as Expense', () => {
    const res = suggestCategory(
      {
        merchant: 'MB BANK TRANSFER TO NGUYEN VAN A',
        rawDescription: 'MB BANK TRANSFER TO NGUYEN VAN A',
        direction: 'outflow',
      },
      { rules: [], history: [] }
    );
    expect(res.categoryId).toBe('exp_transfers');
    expect(res.suggestedKind).toBe('external_transfer');
    expect(res.needsUserConfirmation).toBe(true);
  });

  it('distinguishes refunds, ATM cash withdrawals, and credit card payments', () => {
    const refund = suggestCategory(
      { merchant: 'Shopee Refund', rawDescription: 'HOAN TIEN SHOPEE PAY REFUND', direction: 'inflow' },
      { rules: [], history: [] }
    );
    expect(refund.suggestedKind).toBe('refund');
    expect(refund.categoryId).toBe('inc_refunds');

    const atm = suggestCategory(
      { merchant: 'ATM VCB', rawDescription: 'RUT TIEN MAT ATM Q1', direction: 'outflow' },
      { rules: [], history: [] }
    );
    expect(atm.suggestedKind).toBe('cash_withdrawal');

    const ccPay = suggestCategory(
      { merchant: 'VIB Card', rawDescription: 'THANH TOAN DU NO THE TIN DUNG', direction: 'outflow' },
      { rules: [], history: [] }
    );
    expect(ccPay.suggestedKind).toBe('credit_card_payment');
  });

  it('learns from user-created recurring rules and historical decisions', () => {
    const learnedRule = createRuleFromCorrection({
      merchant: 'Boba Corner Q1',
      direction: 'outflow',
      categoryId: 'exp_food',
      kind: 'expense',
    });

    const fromRule = suggestCategory(
      { merchant: 'Boba Corner Q1', rawDescription: 'QR BOBA CORNER Q1', direction: 'outflow' },
      { rules: [learnedRule], history: [] }
    );
    expect(fromRule.categoryId).toBe('exp_food');
    expect(fromRule.confidence).toBeGreaterThanOrEqual(0.95);

    const historyTx: Transaction = {
      id: 'tx_h1',
      accountId: 'acc_mb',
      kind: 'expense',
      direction: 'outflow',
      amount: 120_000,
      currency: 'VND',
      occurredAt: '2026-12-01T12:00:00Z',
      merchant: 'Local Gym Studio',
      rawDescription: 'QR LOCAL GYM STUDIO',
      categoryId: 'exp_healthcare',
      categoryStatus: 'confirmed',
      note: '',
      tags: [],
      attachments: [],
      source: 'manual',
      fingerprint: 'fp_1',
      createdAt: '',
      updatedAt: '',
    };

    const fromHistory = suggestCategory(
      { merchant: 'Local Gym Studio', rawDescription: 'LOCAL GYM STUDIO', direction: 'outflow' },
      { rules: [], history: [historyTx] }
    );
    expect(fromHistory.categoryId).toBe('exp_healthcare');
    expect(fromHistory.reason).toContain('Learned from 1 previous');
  });
});

describe('Duplicate Detection Engine', () => {
  const existingTx: Transaction = {
    id: 'tx_1',
    accountId: 'acc_vcb',
    kind: 'expense',
    direction: 'outflow',
    amount: 185_000,
    currency: 'VND',
    occurredAt: '2026-12-08T05:15:30.000Z',
    merchant: 'Grab Food',
    rawDescription: 'GRAB FOOD 08219234 HCM',
    referenceId: 'MBVCB.892341',
    categoryId: 'exp_food',
    categoryStatus: 'confirmed',
    note: '',
    tags: [],
    attachments: [],
    source: 'android_notification',
    fingerprint: buildTransactionFingerprint({
      accountId: 'acc_vcb',
      direction: 'outflow',
      amount: 185_000,
      occurredAt: '2026-12-08T05:15:30.000Z',
      rawDescription: 'GRAB FOOD 08219234 HCM',
      referenceId: 'MBVCB.892341',
    }),
    createdAt: '',
    updatedAt: '',
  };

  it('catches exact reference ID duplicates', () => {
    const res = checkDuplicateTransaction(
      {
        accountId: 'acc_vcb',
        direction: 'outflow',
        amount: 185_000,
        occurredAt: '2026-12-08T05:19:00.000Z',
        rawDescription: 'GRAB FOOD',
        referenceId: 'MBVCB.892341',
      },
      [existingTx]
    );
    expect(res.isDuplicate).toBe(true);
    expect(res.matchType).toBe('exact_reference');
  });

  it('catches near-duplicate overlap between notification and CSV import within 5 minutes', () => {
    const res = checkDuplicateTransaction(
      {
        accountId: 'acc_vcb',
        direction: 'outflow',
        amount: 185_000,
        occurredAt: '2026-12-08T05:18:10.000Z',
        rawDescription: 'GRAB FOOD 08219234',
      },
      [existingTx]
    );
    expect(res.isDuplicate).toBe(true);
    expect(res.matchType).toBe('near_duplicate');
  });

  it('does not flag genuinely distinct transactions as duplicates', () => {
    const res = checkDuplicateTransaction(
      {
        accountId: 'acc_vcb',
        direction: 'outflow',
        amount: 185_000,
        occurredAt: '2026-12-08T11:30:00.000Z',
        rawDescription: 'GRAB FOOD DINNER',
      },
      [existingTx]
    );
    expect(res.isDuplicate).toBe(false);
  });
});
