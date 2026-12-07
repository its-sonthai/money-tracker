import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CATEGORIES,
  parseBankNotification,
  parseBankStatementCsv,
  parseQuickNaturalInput,
  SAMPLE_VN_BANK_CSV,
  VIETNAM_BANKS,
  type Account,
} from '../index.ts';

describe('Vietnam Bank Notification Parser', () => {
  it('parses official sample formats across all 8 major Vietnamese banks', () => {
    for (const bank of VIETNAM_BANKS) {
      for (const tpl of bank.sampleNotificationTemplates) {
        const res = parseBankNotification(
          {
            packageName: bank.androidPackage,
            title: tpl.title,
            body: tpl.body,
          },
          [bank.androidPackage]
        );
        expect(res.status, `Failed for ${bank.code}: ${tpl.label}`).toBe('parsed');
        if (res.status === 'parsed') {
          expect(res.data.bankCode).toBe(bank.code);
          expect(res.data.amount).toBeGreaterThan(0);
          expect(res.data.merchant.length).toBeGreaterThan(1);
        }
      }
    }
  });

  it('extracts exact VCB amount, direction, reference, balance, and merchant', () => {
    const res = parseBankNotification(
      {
        packageName: 'com.VCB',
        title: 'VCB Digibank',
        body: 'So du TK VCB xxxxx1234 -185,000 VND luc 08-12-2026 12:15:30. Ref: MBVCB.892341. GRAB FOOD 08219234 HCM. So du: 24,315,000 VND.',
      },
      ['com.VCB']
    );
    expect(res.status).toBe('parsed');
    if (res.status === 'parsed') {
      expect(res.data.direction).toBe('outflow');
      expect(res.data.amount).toBe(185_000);
      expect(res.data.referenceId).toBe('MBVCB.892341');
      expect(res.data.balanceAfter).toBe(24_315_000);
      expect(res.data.rawDescription).toContain('GRAB FOOD');
    }
  });

  it('strictly blocks OTP, SmartOTP, PIN, and password notifications locally', () => {
    const sensitiveSamples = [
      'VCB Digibank: Ma xac thuc SmartOTP cua quy khach la 849201. Khong chia se ma nay.',
      'MB Bank: OTP 192837 to confirm transfer of 5,000,000 VND. Do not share this code.',
      'Techcombank: Your verification code is 441299 for password reset.',
    ];

    for (const body of sensitiveSamples) {
      const res = parseBankNotification(
        { packageName: 'com.VCB', title: 'Security', body },
        ['com.VCB']
      );
      expect(res.status).toBe('blocked_sensitive');
    }
  });

  it('ignores notifications from apps not in the user allowlist', () => {
    const res = parseBankNotification(
      {
        packageName: 'com.facebook.orca',
        title: 'Messenger',
        body: 'Hey, I sent you +500,000 VND',
      },
      ['com.VCB', 'com.mbmobile']
    );
    expect(res.status).toBe('ignored_not_allowlisted');
  });

  it('ignores promotional non-transaction banking alerts', () => {
    const res = parseBankNotification(
      {
        packageName: 'com.mbmobile',
        title: 'MB Bank',
        body: 'Uu dai flash sale mo the tin dung hoan +500,000 VND ngay hom nay!',
      },
      ['com.mbmobile']
    );
    expect(res.status).toBe('ignored_non_transaction');
  });
});

describe('Natural-Language Quick Input Parser', () => {
  const accounts: Account[] = [
    {
      id: 'acc_mb',
      name: 'MB Bank',
      bankCode: 'MB',
      accountType: 'bank',
      currency: 'VND',
      openingBalance: 0,
      balanceSource: 'manual',
      syncStatus: 'manual',
      color: '#2563EB',
      icon: 'landmark',
      includeInNetWorth: true,
      createdAt: '',
      updatedAt: '',
    },
  ];

  it('parses "Spent 150k on lunch today using MB Bank"', () => {
    const now = new Date('2026-12-08T12:00:00+07:00');
    const draft = parseQuickNaturalInput(
      'Spent 150k on lunch today using MB Bank',
      accounts,
      DEFAULT_CATEGORIES,
      now
    );
    expect(draft.amount).toBe(150_000);
    expect(draft.direction).toBe('outflow');
    expect(draft.kind).toBe('expense');
    expect(draft.categoryId).toBe('exp_food');
    expect(draft.accountId).toBe('acc_mb');
    expect(draft.ambiguities).toHaveLength(0);
  });

  it('flags ambiguities when amount or category is unclear', () => {
    const draft = parseQuickNaturalInput('Paid something mysterious', accounts, DEFAULT_CATEGORIES);
    expect(draft.amount).toBeUndefined();
    expect(draft.ambiguities.length).toBeGreaterThanOrEqual(2);
  });
});

describe('CSV Bank Statement Importer', () => {
  it('parses Vietnamese bank Debit/Credit statement CSV cleanly', () => {
    const preview = parseBankStatementCsv(SAMPLE_VN_BANK_CSV);
    expect(preview.errors).toHaveLength(0);
    expect(preview.rows).toHaveLength(6);
    expect(preview.rows[0].amount).toBe(85_000);
    expect(preview.rows[0].direction).toBe('outflow');
    expect(preview.rows[3].amount).toBe(3_500_000);
    expect(preview.rows[3].direction).toBe('inflow');
    expect(preview.rows[3].referenceId).toBe('FT2634004');
  });
});
