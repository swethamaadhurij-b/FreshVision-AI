import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Lock, Mail, User } from 'lucide-react';
import type { AuthUser } from '../types.ts';

interface AuthPageProps {
  onAuthSuccess: (user: AuthUser, token: string, syncGuestRecords: boolean) => Promise<void>;
  guestRecordCount: number;
}

export function AuthPage({ onAuthSuccess, guestRecordCount }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [syncGuest, setSyncGuest] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (mode === 'register' && name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login' ? { email, password } : { name: name.trim(), email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }

      setInfo(
        mode === 'login'
          ? 'Signed in. Loading your inspection history...'
          : 'Account created and stored securely in SQLite.'
      );
      await onAuthSuccess(data.user, data.token, syncGuest && guestRecordCount > 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto py-4 panel-enter">
      <div className="bg-white border border-[#DDE4DE] rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-[#111A14]">
            {mode === 'login' ? 'Sign In to FreshVision AI' : 'Create Your Account'}
          </h1>
          <p className="text-sm text-[#4D5E52]">
            {mode === 'login'
              ? 'Access your personal SQLite inspection history and saved reports.'
              : 'Passwords are protected with salted scrypt hashing inside SQLite.'}
          </p>
        </div>

        {/* Segmented toggle */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFF3EF] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-[#111A14] shadow-xs'
                : 'text-[#4D5E52] hover:text-[#111A14]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-[#111A14] shadow-xs'
                : 'text-[#4D5E52] hover:text-[#111A14]'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#14532D] text-sm">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{info}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-name" className="block text-xs font-semibold text-[#111A14]">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#6F8074] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#DDE4DE] bg-white text-sm text-[#111A14] placeholder:text-[#9AA89D] focus:border-[#15803D]"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-xs font-semibold text-[#111A14]">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#6F8074] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#DDE4DE] bg-white text-sm text-[#111A14] placeholder:text-[#9AA89D] focus:border-[#15803D]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-xs font-semibold text-[#111A14]">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#6F8074] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#DDE4DE] bg-white text-sm text-[#111A14] placeholder:text-[#9AA89D] focus:border-[#15803D]"
              />
            </div>
          </div>

          {guestRecordCount > 0 && (
            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[#F6F8F6] border border-[#DDE4DE] cursor-pointer">
              <input
                type="checkbox"
                checked={syncGuest}
                onChange={(e) => setSyncGuest(e.target.checked)}
                className="mt-0.5 accent-[#15803D]"
              />
              <span className="text-xs text-[#4D5E52] leading-relaxed">
                Save my {guestRecordCount} current session{' '}
                {guestRecordCount === 1 ? 'inspection' : 'inspections'} into this SQLite account.
              </span>
            </label>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#15803D] hover:bg-[#14532D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {loading
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
