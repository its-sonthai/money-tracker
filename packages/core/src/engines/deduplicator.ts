import type { Transaction, TransactionDirection } from '../types/index.ts';
import { normalizeText } from '../utils/format.ts';

export interface FingerprintCandidate {
  accountId: string;
  direction: TransactionDirection;
  amount: number;
  occurredAt: string;
  rawDescription: string;
  referenceId?: string;
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchType: 'none' | 'exact_reference' | 'exact_fingerprint' | 'near_duplicate';
  matchedTransaction?: Transaction;
  reason?: string;
}

/**
 * Fast, deterministic FNV-1a 32-bit hex hash (zero dependencies, works across Node, RN, Web).
 */
function fnv1aHash(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Generates a normalized deduplication fingerprint rounded to a 2-minute bucket
 * so identical notifications and bank statement imports converge cleanly.
 */
export function buildTransactionFingerprint(candidate: FingerprintCandidate): string {
  const ms = new Date(candidate.occurredAt).getTime();
  const twoMinBucket = Number.isFinite(ms) ? Math.floor(ms / 120_000) : 0;
  const normDesc = normalizeText(candidate.rawDescription).slice(0, 64);
  const payload = [
    candidate.accountId,
    candidate.direction,
    Math.round(candidate.amount),
    twoMinBucket,
    candidate.referenceId ? candidate.referenceId.toUpperCase() : normDesc,
  ].join('|');

  return `fp_${fnv1aHash(payload)}`;
}

/**
 * Multi-tier duplicate detection:
 * 1. Exact Bank Reference ID match on same account + amount + direction
 * 2. Exact deterministic fingerprint match
 * 3. Near-duplicate window match (same account + amount + direction within 5 minutes)
 */
export function checkDuplicateTransaction(
  candidate: FingerprintCandidate,
  existing: Transaction[],
  windowMs: number = 5 * 60 * 1000
): DuplicateCheckResult {
  const active = existing.filter((t) => !t.deletedAt);
  const candidateFp = buildTransactionFingerprint(candidate);
  const candidateMs = new Date(candidate.occurredAt).getTime();

  // Tier 1: Exact bank reference match
  if (candidate.referenceId) {
    const normRef = candidate.referenceId.trim().toUpperCase();
    const refMatch = active.find(
      (t) =>
        t.accountId === candidate.accountId &&
        t.direction === candidate.direction &&
        t.amount === Math.round(candidate.amount) &&
        t.referenceId?.trim().toUpperCase() === normRef
    );
    if (refMatch) {
      return {
        isDuplicate: true,
        matchType: 'exact_reference',
        matchedTransaction: refMatch,
        reason: `Duplicate bank reference ID "${normRef}" already recorded on this account.`,
      };
    }
  }

  // Tier 2: Exact fingerprint match
  const fpMatch = active.find((t) => t.fingerprint === candidateFp);
  if (fpMatch) {
    return {
      isDuplicate: true,
      matchType: 'exact_fingerprint',
      matchedTransaction: fpMatch,
      reason: 'Identical transaction fingerprint already exists.',
    };
  }

  // Tier 3: Near-duplicate within time window (catches notification vs CSV import overlap)
  if (Number.isFinite(candidateMs)) {
    const candDesc = normalizeText(candidate.rawDescription);
    const near = active.find((t) => {
      if (
        t.accountId !== candidate.accountId ||
        t.direction !== candidate.direction ||
        t.amount !== Math.round(candidate.amount)
      ) {
        return false;
      }
      const txMs = new Date(t.occurredAt).getTime();
      if (!Number.isFinite(txMs) || Math.abs(txMs - candidateMs) > windowMs) {
        return false;
      }
      const existingDesc = normalizeText(t.rawDescription);
      // Either similar description or within 90 seconds on same account + exact amount
      return (
        Math.abs(txMs - candidateMs) <= 90_000 ||
        (candDesc.length > 4 && existingDesc.includes(candDesc.slice(0, 12))) ||
        (existingDesc.length > 4 && candDesc.includes(existingDesc.slice(0, 12)))
      );
    });

    if (near) {
      return {
        isDuplicate: true,
        matchType: 'near_duplicate',
        matchedTransaction: near,
        reason: 'Matching amount and account detected within duplicate protection window.',
      };
    }
  }

  return { isDuplicate: false, matchType: 'none' };
}
