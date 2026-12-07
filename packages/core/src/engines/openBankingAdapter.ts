import type { VietnamBankCode } from '../types/index.ts';

export interface OpenBankingSyncCursor {
  accountExternalId: string;
  bankCode: VietnamBankCode;
  lastSyncedAt?: string;
  cursorToken?: string;
}

export interface OpenBankingSyncTransaction {
  externalId: string;
  occurredAt: string;
  amount: number;
  direction: 'inflow' | 'outflow';
  description: string;
  balanceAfter?: number;
}

export interface OpenBankingSyncResult {
  status: 'ok' | 'authorization_expired' | 'provider_unavailable' | 'simulated_only';
  transactions: OpenBankingSyncTransaction[];
  nextCursor?: string;
  reportedBalance?: number;
  message: string;
}

export interface BankSyncProvider {
  readonly providerId: string;
  readonly displayName: string;
  readonly isLiveProductionProvider: boolean;
  getAuthorizationUrl(bankCode: VietnamBankCode, redirectUri: string): Promise<string | null>;
  syncIncremental(cursor: OpenBankingSyncCursor): Promise<OpenBankingSyncResult>;
}

/**
 * Honest Open Banking adapter for Vietnamese banks.
 *
 * Vietnam's SBV Circular 64/2024/TT-NHNN (full compliance deadline March 1, 2027) and
 * licensed Bank Hub aggregators (SePay, Casso) require organizational TPP onboarding and
 * OAuth 2.0 server credentials. No Vietnamese commercial bank provides an unauthenticated
 * public retail API for personal finance apps.
 *
 * This adapter NEVER scrapes banking websites or requests passwords/OTPs.
 * Until production OAuth credentials are configured on a backend, it clearly reports
 * `simulated_only` and directs users to Android Notification Listener or CSV Import.
 */
export class VietnamOpenBankingAdapter implements BankSyncProvider {
  readonly providerId = 'vn_open_banking_circular64';
  readonly displayName = 'Vietnam Open Banking (Circular 64 / Bank Hub)';
  readonly isLiveProductionProvider = false;

  async getAuthorizationUrl(_bankCode: VietnamBankCode, _redirectUri: string): Promise<string | null> {
    return null;
  }

  async syncIncremental(cursor: OpenBankingSyncCursor): Promise<OpenBankingSyncResult> {
    return {
      status: 'simulated_only',
      transactions: [],
      nextCursor: cursor.cursorToken,
      message:
        `Direct Open Banking OAuth sync for ${cursor.bankCode} requires a licensed SBV Circular 64 TPP or SePay/Casso Bank Hub backend credential. Use Android Notification Listener, CSV Statement Import, or the clearly-labeled Dev Simulator instead.`,
    };
  }
}
