import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';

const MAX_FAILED_ATTEMPTS = 5;
const COOLDOWN_SECONDS = 30;

export const VaultLockScreen: React.FC = () => {
  const { unlockVault, t, lang } = useMoneyTracker();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSec((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSec]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying || cooldownSec > 0 || pin.length < 4) return;
    setVerifying(true);
    const ok = await unlockVault(pin);
    setVerifying(false);
    if (!ok) {
      const nextFails = failedAttempts + 1;
      setFailedAttempts(nextFails);
      setError(true);
      setPin('');
      if (nextFails >= MAX_FAILED_ATTEMPTS) {
        setCooldownSec(COOLDOWN_SECONDS);
        setFailedAttempts(0);
      }
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg-canvas)]">
      <div className="surface-card w-full max-w-sm rounded-3xl p-7 text-center space-y-6 shadow-2xl">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight">{t.vaultTitle}</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">{t.vaultDesc}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            disabled={verifying || cooldownSec > 0}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/[^0-9]/g, ''));
              setError(false);
            }}
            placeholder="••••"
            autoFocus
            className="w-full text-center text-2xl tracking-[0.5em] font-bold rounded-2xl py-3.5 surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/50 disabled:opacity-50"
          />
          {cooldownSec > 0 ? (
            <p className="text-xs text-rose-500 font-medium tabular-nums">
              {lang === 'vi'
                ? `Quá nhiều lần nhập sai. Thử lại sau ${cooldownSec}s.`
                : `Too many failed attempts. Try again in ${cooldownSec}s.`}
            </p>
          ) : (
            error && <p className="text-xs text-rose-500 font-medium">{t.vaultWrongPin}</p>
          )}
          <button
            type="submit"
            disabled={verifying || cooldownSec > 0 || pin.length < 4}
            className="w-full py-3 rounded-2xl bg-[var(--text-primary)] text-[var(--bg-canvas)] text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            {verifying
              ? lang === 'vi'
                ? 'Đang xác thực...'
                : 'Verifying...'
              : t.vaultUnlock}
          </button>
        </form>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-tertiary)]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
          <span>
            {lang === 'vi'
              ? 'Bảo vệ bằng mã PIN cục bộ (PBKDF2-SHA256)'
              : 'Protected by local PIN (PBKDF2-SHA256)'}
          </span>
        </div>
      </div>
    </div>
  );
};
