import React, { useEffect, useState } from 'react';
import { BellRing, ShieldAlert, ShieldCheck, Sparkles, X } from 'lucide-react';
import { VIETNAM_BANKS, type VietnamBankCode } from '@money-tracker/core';
import { useMoneyTracker, type SimulationOutcome } from '../store/useMoneyTracker.tsx';

interface BankSimulatorModalProps {
  open: boolean;
  onClose: () => void;
}

export const BankSimulatorModal: React.FC<BankSimulatorModalProps> = ({ open, onClose }) => {
  const { state, t, simulateBankNotification, toggleAllowedBankApp } = useMoneyTracker();
  const [selectedBank, setSelectedBank] = useState<VietnamBankCode>('VCB');
  const [customBody, setCustomBody] = useState(
    'So du TK VCB xxxxx1234 -185,000 VND luc 08-12-2026 12:15:30. Ref: MBVCB.892341. GRAB FOOD 08219234 HCM. So du: 24,315,000 VND.'
  );
  const [outcome, setOutcome] = useState<SimulationOutcome | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const bankSpec = VIETNAM_BANKS.find((b) => b.code === selectedBank) ?? VIETNAM_BANKS[0];
  const allowState = state.allowedBankApps.find((a) => a.bankCode === selectedBank);

  const fire = (pkg: string, title: string, body: string) => {
    const res = simulateBankNotification({
      packageName: pkg,
      title,
      body,
      receivedAt: new Date().toISOString(),
    });
    setOutcome(res);
    if (res.status === 'created') {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.simTitle}
        onClick={(e) => e.stopPropagation()}
        className="surface-card w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90vh] overflow-y-auto safe-pb"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-semibold">{t.simTitle}</h2>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-500 border border-amber-500/30">
                {t.simBadge}
              </span>
            </div>
            <p className="text-xs text-[var(--text-tertiary)] mt-0.5">{t.simSub}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-amber-600 dark:text-amber-300 leading-relaxed">
            {t.simNotice}
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[var(--text-secondary)]">
                {bankSpec.appName} ({bankSpec.androidPackage})
              </label>
              <button
                type="button"
                onClick={() => toggleAllowedBankApp(selectedBank)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg cursor-pointer ${
                  allowState?.enabled
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'surface-subtle text-[var(--text-secondary)]'
                }`}
              >
                {allowState?.enabled ? `${t.on} ✓` : t.off}
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {VIETNAM_BANKS.map((bank) => {
                const enabled = state.allowedBankApps.find((a) => a.bankCode === bank.code)?.enabled;
                return (
                  <button
                    key={bank.code}
                    type="button"
                    onClick={() => {
                      setSelectedBank(bank.code);
                      setCustomBody(bank.sampleNotificationTemplates[0]?.body ?? '');
                      setOutcome(null);
                    }}
                    className={`p-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                      selectedBank === bank.code
                        ? 'border-emerald-500 bg-emerald-500/10 text-[var(--text-primary)]'
                        : 'surface-subtle text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span>{bank.shortName}</span>
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${enabled ? 'bg-emerald-500' : 'bg-zinc-500/40'}`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            {bankSpec.sampleNotificationTemplates.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  const bodyWithRef = tpl.body.includes('Ref:')
                    ? tpl.body.replace(/Ref:\s*([A-Z0-9.]+)/, `Ref: $1.${Math.floor(Math.random() * 90 + 10)}`)
                    : `${tpl.body} [Ref:${Math.floor(100000 + Math.random() * 900000)}]`;
                  fire(bankSpec.androidPackage, tpl.title, bodyWithRef);
                }}
                className="w-full text-left p-3 rounded-xl surface-subtle hover:border-emerald-500/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{tpl.label}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500">
                    <BellRing className="w-3 h-3" /> {t.simFireAlert}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-tertiary)] mt-1 line-clamp-2 font-mono">
                  {tpl.body}
                </p>
              </button>
            ))}

            <button
              type="button"
              onClick={() =>
                fire(
                  bankSpec.androidPackage,
                  `${bankSpec.appName} Security`,
                  `${bankSpec.shortName}: Ma xac thuc SmartOTP cua quy khach la 849201 cho giao dich 5,000,000 VND. Khong chia se ma nay.`
                )
              }
              className="w-full text-left p-3 rounded-xl border border-rose-500/25 bg-rose-500/5 hover:bg-rose-500/10 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-rose-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" /> {t.simOtpTitle}
                </span>
                <span className="text-[11px] font-medium text-rose-500">{t.simOtpBadge}</span>
              </div>
              <p className="text-[11px] text-[var(--text-tertiary)] mt-1">{t.simOtpDesc}</p>
            </button>
          </div>

          <div>
            <textarea
              rows={3}
              value={customBody}
              onChange={(e) => setCustomBody(e.target.value)}
              className="w-full rounded-xl p-3 text-xs font-mono surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <button
              type="button"
              onClick={() => fire(bankSpec.androidPackage, bankSpec.appName, customBody)}
              className="mt-2 w-full py-2.5 rounded-xl bg-[var(--text-primary)] text-[var(--bg-canvas)] text-xs font-semibold flex items-center justify-center gap-2 hover:opacity-90 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" /> {t.simParseBtn}
            </button>
          </div>

          {outcome && (
            <div
              className={`rounded-xl p-3 text-xs flex items-start gap-2 border ${
                outcome.status === 'blocked_sensitive' || outcome.status === 'created'
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-500'
                  : 'bg-amber-500/10 border-amber-500/25 text-amber-500'
              }`}
            >
              {outcome.status === 'blocked_sensitive' ? (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold uppercase text-[10px] tracking-wider">
                  {outcome.status.replace(/_/g, ' ')}
                </div>
                <div className="mt-0.5">{outcome.message}</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
