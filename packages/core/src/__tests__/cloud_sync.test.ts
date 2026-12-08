import { describe, expect, it } from 'vitest';
import {
  createEmptyInitialState,
  createInitialSeedState,
  extractCloudSnapshot,
  isLocalLedgerEmpty,
  isValidCloudSnapshot,
  mergeCloudAndLocalState,
} from '../index.ts';

describe('Google Drive AppData Cloud Sync & Merge Engine', () => {
  it('extracts a sanitized cloud snapshot without device-local PIN hash or OAuth tokens', () => {
    const seed = createInitialSeedState(new Date('2026-12-08T12:00:00+07:00'));
    seed.securitySettings.passcodeEnabled = true;
    seed.securitySettings.passcodeHash = 'super-secret-pin-hash';
    seed.googleWebClientId = '12345.apps.googleusercontent.com';
    seed.user = {
      id: 'u1',
      name: 'Son Thai',
      email: 'son@example.com',
      provider: 'google',
      idToken: 'secret-jwt-token',
      signedInAt: '2026-12-08T12:00:00Z',
    };

    const snap = extractCloudSnapshot(seed);
    expect(isValidCloudSnapshot(snap)).toBe(true);
    const json = JSON.stringify(snap);
    expect(json).not.toContain('super-secret-pin-hash');
    expect(json).not.toContain('secret-jwt-token');
    expect(json).not.toContain('12345.apps.googleusercontent.com');
    expect(snap.accounts.length).toBe(seed.accounts.length);
    expect(snap.transactions.length).toBe(seed.transactions.length);
  });

  it('fully restores cloud data onto a fresh/wiped device (0 VND empty state)', () => {
    const oldDevice = createInitialSeedState(new Date('2026-12-08T12:00:00+07:00'));
    const cloudSnap = extractCloudSnapshot(oldDevice);

    const newDevice = createEmptyInitialState('vi');
    expect(isLocalLedgerEmpty(newDevice)).toBe(true);

    const { mergedState, summary } = mergeCloudAndLocalState(newDevice, cloudSnap);
    expect(summary.mode).toBe('restored_from_cloud');
    expect(mergedState.accounts.length).toBe(oldDevice.accounts.length);
    expect(mergedState.transactions.length).toBe(oldDevice.transactions.length);
    expect(mergedState.budgets.length).toBe(oldDevice.budgets.length);
    expect(mergedState.rules.length).toBe(oldDevice.rules.length);
  });

  it('merges offline edits from two devices deterministically by updatedAt and respects soft-deletes', () => {
    const deviceA = createInitialSeedState(new Date('2026-12-08T12:00:00+07:00'));
    const deviceB = createInitialSeedState(new Date('2026-12-08T12:00:00+07:00'));

    // Device A edits a transaction note later
    deviceA.transactions[0] = {
      ...deviceA.transactions[0],
      note: 'Updated on Device A',
      updatedAt: '2026-12-08T18:00:00.000Z',
    };

    // Device B soft-deletes transaction[1] later and adds a brand-new offline transaction
    deviceB.transactions[1] = {
      ...deviceB.transactions[1],
      deletedAt: '2026-12-08T19:00:00.000Z',
      updatedAt: '2026-12-08T19:00:00.000Z',
    };
    deviceB.transactions.unshift({
      ...deviceB.transactions[0],
      id: 'tx_offline_b',
      merchant: 'Offline Pho Shop',
      amount: 65_000,
      updatedAt: '2026-12-08T19:05:00.000Z',
    });

    const cloudSnapFromB = extractCloudSnapshot(deviceB);
    const { mergedState, summary } = mergeCloudAndLocalState(deviceA, cloudSnapFromB);

    expect(summary.mode).toBe('merged_both');
    const tx0 = mergedState.transactions.find((t) => t.id === deviceA.transactions[0].id);
    const tx1 = mergedState.transactions.find((t) => t.id === deviceB.transactions[2].id); // shifted by unshift
    const offlineTx = mergedState.transactions.find((t) => t.id === 'tx_offline_b');

    expect(tx0?.note).toBe('Updated on Device A');
    expect(tx1?.deletedAt).toBe('2026-12-08T19:00:00.000Z');
    expect(offlineTx?.merchant).toBe('Offline Pho Shop');
  });
});
