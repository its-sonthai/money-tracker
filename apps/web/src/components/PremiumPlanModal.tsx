import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Crown, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';

interface PremiumPlanModalProps {
  open: boolean;
  isPremium?: boolean;
  onClose: () => void;
  onActivate: () => void;
}

export const PremiumPlanModal: React.FC<PremiumPlanModalProps> = ({
  open,
  isPremium = false,
  onClose,
  onActivate,
}) => {
  const { lang } = useMoneyTracker();
  const [cycle, setCycle] = useState<'yearly' | 'monthly'>('yearly');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const isVi = lang === 'vi';

  const features: { label: string; free: boolean; premium: boolean }[] = isVi
    ? [
        { label: 'Ghi thu chi, ngân sách & báo cáo tháng', free: true, premium: true },
        { label: 'Khóa PIN, sao lưu AES-256 & xuất CSV', free: true, premium: true },
        { label: 'Không giới hạn ví & tài khoản ngân hàng', free: false, premium: true },
        { label: 'Quy tắc tự phân loại & cảnh báo chi bất thường', free: false, premium: true },
        { label: 'Xuất báo cáo PDF & đồng bộ đa thiết bị tự động', free: false, premium: true },
      ]
    : [
        { label: 'Quick Add, budgets & monthly reports', free: true, premium: true },
        { label: 'PIN lock, AES-256 backup & CSV export', free: true, premium: true },
        { label: 'Unlimited wallets & bank accounts', free: false, premium: true },
        { label: 'Smart auto-rules & anomaly spending alerts', free: false, premium: true },
        { label: 'PDF reports & automatic cross-device sync', free: false, premium: true },
      ];

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
      >
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-400/35" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Crown className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold">Money Tracker Premium</h3>
              <p className="text-[11px] text-[var(--text-tertiary)]">
                {isVi ? 'Mở khóa toàn bộ tính năng thông minh' : 'Unlock all smart finance features'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isVi ? 'Đóng' : 'Close'}
            className="w-8 h-8 rounded-full surface-subtle flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 pb-7 sm:pb-5 space-y-4">
          {/* Billing Cycle Selector */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setCycle('yearly')}
              className={`relative rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
                cycle === 'yearly'
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'surface-subtle hover:border-emerald-500/35'
              }`}
            >
              <span className="absolute -top-2 right-2.5 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-bold">
                {isVi ? 'Tiết kiệm 29%' : 'Save 29%'}
              </span>
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                {isVi ? 'Gói Năm' : 'Yearly'}
              </div>
              <div className="text-lg font-bold tabular-nums mt-1">590,000 ₫</div>
              <div className="text-[10px] text-[var(--text-tertiary)] tabular-nums">
                {isVi ? '~49,000 ₫ / tháng' : '~49,000 ₫ / mo'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setCycle('monthly')}
              className={`rounded-2xl p-3.5 text-left border transition-all cursor-pointer ${
                cycle === 'monthly'
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'surface-subtle hover:border-emerald-500/35'
              }`}
            >
              <div className="text-xs font-semibold text-[var(--text-secondary)]">
                {isVi ? 'Gói Tháng' : 'Monthly'}
              </div>
              <div className="text-lg font-bold tabular-nums mt-1">69,000 ₫</div>
              <div className="text-[10px] text-[var(--text-tertiary)]">
                {isVi ? 'Hủy bất cứ lúc nào' : 'Cancel anytime'}
              </div>
            </button>
          </div>

          {/* Comparison Table */}
          <div className="rounded-2xl surface-subtle overflow-hidden">
            <div className="grid grid-cols-12 px-3.5 py-2 border-b border-[var(--border-hairline)] text-[10px] font-bold uppercase tracking-wider text-[var(--text-tertiary)]">
              <span className="col-span-8">{isVi ? 'Tính năng' : 'Feature'}</span>
              <span className="col-span-2 text-center">Free</span>
              <span className="col-span-2 text-center text-emerald-500">Pro</span>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {features.map((row) => (
                <div key={row.label} className="grid grid-cols-12 items-center px-3.5 py-2.5 text-xs gap-1">
                  <span className="col-span-8 text-[var(--text-primary)] leading-snug">
                    {row.label}
                  </span>
                  <span className="col-span-2 flex justify-center">
                    {row.free ? (
                      <Check className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    ) : (
                      <span className="text-[var(--text-tertiary)]">—</span>
                    )}
                  </span>
                  <span className="col-span-2 flex justify-center">
                    <Check className="w-4 h-4 text-emerald-500" />
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* CTA */}
          <div className="space-y-2 pt-1">
            {isPremium ? (
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-2xl surface-subtle text-[var(--text-primary)] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Check className="w-4 h-4 text-emerald-500" />
                {isVi ? 'Bạn đang sử dụng gói Premium' : 'You are on Premium'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onActivate();
                    onClose();
                  }}
                  className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  {isVi ? 'Kích hoạt Premium (Dùng thử miễn phí)' : 'Activate Premium (Free Preview)'}
                </button>
                <p className="text-[10px] text-center text-[var(--text-tertiary)] flex items-center justify-center gap-1 leading-relaxed">
                  <ShieldCheck className="w-3 h-3 text-emerald-500 shrink-0" />
                  <span>
                    {isVi
                      ? 'Chế độ thử nghiệm nội bộ (không thu phí). Bản phát hành sẽ dùng Google Play Billing.'
                      : 'Local preview mode (no charge). Production builds use Google Play Billing.'}
                  </span>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
