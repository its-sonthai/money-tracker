import React, { useState } from 'react';
import { Fingerprint, Lock, ShieldCheck } from 'lucide-react';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';

export const VaultLockScreen: React.FC = () => {
  const { unlockVault, t } = useMoneyTracker();
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await unlockVault(pin);
    if (!ok) {
      setError(true);
      setPin('');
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
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setError(false);
            }}
            placeholder="••••"
            autoFocus
            className="w-full text-center text-2xl tracking-[0.5em] font-bold rounded-2xl py-3.5 surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
          />
          {error && <p className="text-xs text-rose-500 font-medium">{t.vaultWrongPin}</p>}
          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[var(--text-primary)] text-[var(--bg-canvas)] text-sm font-semibold cursor-pointer"
          >
            {t.vaultUnlock}
          </button>
        </form>

        <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-tertiary)]">
          <Fingerprint className="w-3.5 h-3.5 text-emerald-500" />
          <span>FaceID / Android Biometrics Ready</span>
        </div>
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-tertiary)]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{t.googleFeature3}</span>
        </div>
      </div>
    </div>
  );
};
