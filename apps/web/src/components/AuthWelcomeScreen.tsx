import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type { AppLanguage } from '@money-tracker/core';
import { useMoneyTracker } from '../store/useMoneyTracker.tsx';
import { performGoogleSignIn, resolveGoogleWebClientId } from '../auth/googleAuth.ts';

const GoogleMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.94-2.91l-3.88-3c-1.08.72-2.45 1.16-4.06 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.99-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.72-4.96z"
    />
  </svg>
);

export const AuthWelcomeScreen: React.FC = () => {
  const {
    state,
    t,
    setLanguage,
    completeSignInWithGoogle,
    continueAsLocalGuest,
    setGoogleWebClientId,
  } = useMoneyTracker();

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [clientIdInput, setClientIdInput] = useState(
    () => resolveGoogleWebClientId(state.googleWebClientId)
  );
  const [savedNotice, setSavedNotice] = useState(false);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await performGoogleSignIn(clientIdInput || state.googleWebClientId);
    setLoading(false);

    if (res.ok && res.user) {
      completeSignInWithGoogle(res.user);
      return;
    }

    if (res.errorCode === 'MISSING_CLIENT_ID') {
      setShowConfig(true);
      setErrorMsg(t.googleNotConfiguredDesc);
    } else if (res.errorCode !== 'CANCELLED') {
      setErrorMsg(res.errorMessage || 'Google Sign-In failed.');
    }
  };

  const handleSaveClientId = () => {
    setGoogleWebClientId(clientIdInput.trim());
    setSavedNotice(true);
    setErrorMsg(null);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const renderLangButton = (code: AppLanguage, label: string) => {
    const active = state.language === code;
    return (
      <button
        type="button"
        onClick={() => setLanguage(code)}
        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
          active
            ? 'bg-[var(--text-primary)] text-[var(--bg-canvas)] shadow-xs'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between px-5 py-6 sm:py-10">
      {/* Top Language Selector Bar */}
      <div className="w-full max-w-md mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
            <Wallet className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold tracking-tight">{t.appName}</span>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl surface-card"
          aria-label={t.chooseLanguage}
        >
          <Globe className="w-3.5 h-3.5 text-[var(--text-tertiary)] ml-1.5 mr-0.5" />
          {renderLangButton('vi', 'Tiếng Việt')}
          {renderLangButton('en', 'English')}
        </div>
      </div>

      {/* Main Welcome & Auth Card */}
      <div className="w-full max-w-md mx-auto my-8 space-y-6">
        <div className="text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-500 border border-emerald-500/20">
            <ShieldCheck className="w-3.5 h-3.5" />
            {t.welcomeBadge}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{t.welcomeTitle}</h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{t.welcomeDesc}</p>
        </div>

        {/* Auth Card */}
        <div className="surface-card rounded-3xl p-6 space-y-4 shadow-xl shadow-black/15">
          {/* Primary Google Sign-In Button */}
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleSignIn()}
            className="w-full py-3.5 px-4 rounded-2xl bg-white text-slate-900 border border-slate-200 font-semibold text-sm flex items-center justify-center gap-3 hover:bg-slate-50 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer shadow-xs"
          >
            <GoogleMark className="w-5 h-5" />
            <span>{loading ? t.signingInGoogle : t.signInWithGoogle}</span>
          </button>

          {/* Local Offline Option */}
          <button
            type="button"
            onClick={continueAsLocalGuest}
            className="w-full py-3 px-4 rounded-2xl surface-subtle text-[var(--text-primary)] font-semibold text-xs hover:border-emerald-500/40 transition-colors cursor-pointer"
          >
            {t.continueOffline}
          </button>

          {errorMsg && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-3.5 text-xs text-amber-500 flex items-start gap-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">{t.googleNotConfiguredTitle}</div>
                <p className="mt-0.5 opacity-90">{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Expandable Google OAuth Client ID Config */}
          <div className="pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => setShowConfig((s) => !s)}
              className="w-full flex items-center justify-between text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] py-1 cursor-pointer"
            >
              <span>{t.googleSetupToggle}</span>
              {showConfig ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showConfig && (
              <div className="mt-3 space-y-2.5 text-xs">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)]">
                  {t.googleClientIdLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={clientIdInput}
                    onChange={(e) => setClientIdInput(e.target.value)}
                    placeholder={t.googleClientIdPlaceholder}
                    className="flex-1 rounded-xl px-3 py-2 text-xs font-mono surface-subtle focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  <button
                    type="button"
                    onClick={handleSaveClientId}
                    className="px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {savedNotice ? <Check className="w-4 h-4" /> : t.saveClientId}
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-tertiary)] leading-relaxed">
                  Android Package: <code className="text-[var(--text-primary)]">com.moneytracker.app</code>
                  {' • '}Firebase: <code className="text-[var(--text-primary)]">google-services.json</code>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Highlights */}
        <div className="space-y-2.5 px-1">
          {[t.googleFeature1, t.googleFeature2, t.googleFeature3].map((feat) => (
            <div key={feat} className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
              <span className="w-5 h-5 rounded-full bg-emerald-500/12 text-emerald-500 flex items-center justify-center shrink-0">
                <Sparkles className="w-3 h-3" />
              </span>
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer tagline */}
      <p className="text-center text-[11px] text-[var(--text-tertiary)]">{t.tagline}</p>
    </div>
  );
};
