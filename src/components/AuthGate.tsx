import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import {
  requestPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';

interface AuthGateProps {
  onError?: (message: string) => void;
}

type AuthMode = 'signin' | 'signup' | 'reset';

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'auth/operation-not-allowed') {
    return 'Email & password sign-in is not yet enabled in Firebase Console. Please continue with Google Sign-In below.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account already exists with this email. Try signing in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Please choose a password of at least 6 characters.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Sign-in window was closed before completing.';
  }
  return err instanceof Error ? err.message : 'Unable to sign in right now.';
}

export function AuthGate({ onError }: AuthGateProps) {
  const [mode, setMode] = useState<AuthMode>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = mapAuthError(err);
      setError(msg);
      onError?.(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
      } else if (mode === 'signup') {
        await signUpWithEmail(email.trim(), password, name);
      } else {
        await requestPasswordReset(email.trim());
        setNotice('Password reset link sent. Please check your inbox.');
      }
    } catch (err) {
      const msg = mapAuthError(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col lg:flex-row">
      {/* Left calm product introduction */}
      <div className="hidden lg:flex lg:w-[48%] flex-col justify-between p-12 bg-white border-r border-slate-200">
        <div className="flex items-center gap-2.5">
          <svg viewBox="0 0 28 28" fill="none" className="w-8 h-8" aria-hidden="true">
            <rect width="28" height="28" rx="7" fill="#2563EB" />
            <path d="M8 19V9L16.5 19V9" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="20.5" cy="18.5" r="2" fill="#FFFFFF" fillOpacity="0.9" />
          </svg>
          <span className="font-display text-xl font-bold tracking-tight text-slate-900">
            Nexora
          </span>
        </div>

        <div className="max-w-md space-y-6">
          <h1 className="font-display text-3xl xl:text-4xl font-bold tracking-tight text-slate-900 leading-[1.15]">
            Your private workspace for intelligent business dashboards.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Upload spreadsheets or ZIP archives, review automatic data quality checks,
            explore interactive charts with custom palettes, and ask follow-up questions
            backed by real calculations.
          </p>
          <ul className="space-y-3 text-sm text-slate-700 pt-2">
            {[
              'Private datasets, projects, and saved dashboards per account',
              '20 curated dashboard palettes separated from the app theme',
              'Evidence-linked business insights and multi-turn AI Analyst',
            ].map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Every dataset and dashboard stays isolated to your personal account.</span>
        </div>
      </div>

      {/* Right clean Auth Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-7 sm:p-9 shadow-sm">
          <div className="lg:hidden flex items-center gap-2 mb-6">
            <svg viewBox="0 0 28 28" fill="none" className="w-7 h-7" aria-hidden="true">
              <rect width="28" height="28" rx="7" fill="#2563EB" />
              <path d="M8 19V9L16.5 19V9" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="20.5" cy="18.5" r="2" fill="#FFFFFF" fillOpacity="0.9" />
            </svg>
            <span className="font-display text-lg font-bold text-slate-900">Nexora</span>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            {mode === 'signin'
              ? 'Welcome back'
              : mode === 'signup'
                ? 'Create your workspace'
                : 'Reset password'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {mode === 'signin'
              ? 'Sign in to access your private datasets, dashboards, and saved analyses.'
              : mode === 'signup'
                ? 'Start turning spreadsheets into interactive business dashboards.'
                : 'Enter your account email and we will send a recovery link.'}
          </p>

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogle()}
                className="mt-6 w-full h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-800 inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg>
                )}
                Continue with Google
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200" />
                <span>or use email</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Email address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-slate-700">Password</label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-xs text-blue-600 hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-10 px-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 leading-relaxed"
              >
                {error}
              </div>
            )}
            {notice && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 leading-relaxed">
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signin'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create account'
                  : 'Send reset link'}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-6 text-center text-xs text-slate-600">
            {mode === 'signin' ? (
              <>
                New to Nexora?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                    setNotice(null);
                  }}
                  className="font-medium text-blue-600 hover:underline cursor-pointer"
                >
                  Create an account
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setError(null);
                  setNotice(null);
                }}
                className="font-medium text-blue-600 hover:underline cursor-pointer"
              >
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
