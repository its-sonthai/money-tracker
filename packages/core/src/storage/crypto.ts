/**
 * Zero-dependency Web Crypto utilities for encryption-at-rest and local PIN hashing.
 * Uses PBKDF2-SHA256 (120,000 iterations) + AES-256-GCM.
 */

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const PASSCODE_PBKDF2_PREFIX = 'pbkdf2_v2:';
const PASSCODE_PBKDF2_ITERATIONS = 120_000;

async function derivePasscodeBits(passcode: string, salt: Uint8Array): Promise<Uint8Array> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passcode),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PASSCODE_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return new Uint8Array(bits);
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function legacyHashPasscodeV1(passcode: string): Promise<string> {
  const enc = new TextEncoder().encode(`money-tracker-v1:${passcode}`);
  const digest = await crypto.subtle.digest('SHA-256', enc);
  return toBase64(new Uint8Array(digest));
}

export async function hashPasscode(passcode: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePasscodeBits(passcode, salt);
  return `${PASSCODE_PBKDF2_PREFIX}${toBase64(salt)}:${toBase64(derived)}`;
}

export async function verifyPasscode(passcode: string, expectedHash: string): Promise<boolean> {
  if (expectedHash.startsWith(PASSCODE_PBKDF2_PREFIX)) {
    const rest = expectedHash.slice(PASSCODE_PBKDF2_PREFIX.length);
    const parts = rest.split(':');
    if (parts.length !== 2) return false;
    try {
      const salt = fromBase64(parts[0]);
      const expectedBytes = fromBase64(parts[1]);
      const actualBytes = await derivePasscodeBits(passcode, salt);
      return timingSafeEqual(actualBytes, expectedBytes);
    } catch {
      return false;
    }
  }
  // Backwards-compatible verification for legacy v1 SHA-256 hashes
  const computed = await legacyHashPasscodeV1(passcode);
  return computed === expectedHash;
}

export function isLegacyPasscodeHash(storedHash: string): boolean {
  return Boolean(storedHash) && !storedHash.startsWith(PASSCODE_PBKDF2_PREFIX);
}

export interface EncryptedVaultPayload {
  format: 'money-tracker-aes-gcm-v1';
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 120_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultJson(
  plainJson: string,
  passphrase: string
): Promise<EncryptedVaultPayload> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const encoded = new TextEncoder().encode(plainJson);
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);

  return {
    format: 'money-tracker-aes-gcm-v1',
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
    exportedAt: new Date().toISOString(),
  };
}

export async function decryptVaultJson(
  payload: EncryptedVaultPayload,
  passphrase: string
): Promise<string> {
  if (payload.format !== 'money-tracker-aes-gcm-v1') {
    throw new Error('Unsupported encrypted vault format.');
  }
  const salt = fromBase64(payload.salt);
  const iv = fromBase64(payload.iv);
  const ciphertext = fromBase64(payload.ciphertext);
  const key = await deriveAesKey(passphrase, salt);

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ciphertext as BufferSource
  );
  return new TextDecoder().decode(decrypted);
}
