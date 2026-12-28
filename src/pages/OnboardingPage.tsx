import { useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Code2, ShieldCheck, User } from 'lucide-react';
import { BRAND_ASSETS } from '../lib/assets';
import { ADMIN_EMAIL, LIMITS } from '../types';

interface OnboardingPageProps {
  firebaseUser: FirebaseUser;
  initialUsername?: string;
  initialAccountType?: 'user' | 'developer';
  busy: boolean;
  error: string | null;
  onSubmit: (data: { username: string; accountType: 'user' | 'developer'; studioName: string }) => void;
  onSignOut: () => void;
}

export function OnboardingPage({
  firebaseUser,
  initialUsername,
  initialAccountType = 'user',
  busy,
  error,
  onSubmit,
  onSignOut,
}: OnboardingPageProps) {
  const isOwnerAdmin =
    (firebaseUser.email ?? '').toLowerCase() === ADMIN_EMAIL && firebaseUser.emailVerified;

  const defaultName =
    initialUsername?.trim() ||
    (isOwnerAdmin ? 'Emmanuel' : (firebaseUser.displayName ?? '').trim().slice(0, LIMITS.usernameMax));

  const [username, setUsername] = useState(defaultName);
  const [accountType, setAccountType] = useState<'user' | 'developer'>(initialAccountType);
  const [studioName, setStudioName] = useState(isOwnerAdmin ? 'Emmanuel Tech' : '');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const clean = username.trim();
    if (clean.length < LIMITS.usernameMin || clean.length > LIMITS.usernameMax) {
      setLocalError(`Username must be ${LIMITS.usernameMin}–${LIMITS.usernameMax} characters.`);
      return;
    }
    onSubmit({
      username: clean,
      accountType,
      studioName: studioName.trim().slice(0, LIMITS.studioNameMax),
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div
        className="h-[3px] w-full bg-gradient-to-r from-[#0A53A8] via-[#059669] to-[#EA580C]"
        aria-hidden="true"
      />
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <img
              src={BRAND_ASSETS.logo}
              alt="Emmanuel Tech logo"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover border border-slate-200"
            />
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Complete your profile
              </h1>
              <p className="text-sm text-slate-500">{firebaseUser.email}</p>
            </div>
          </div>

          {isOwnerAdmin && (
            <div className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-sm text-slate-800">
              <ShieldCheck className="w-5 h-5 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-slate-900">Owner & Admin account recognized</p>
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  You can publish your own APK apps directly without review, approve or reject
                  developer submissions, send Gmail notices, and manage all user accounts.
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="onboard-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                Username
              </label>
              <input
                id="onboard-username"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={LIMITS.usernameMax}
                placeholder="How should we welcome you?"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
            </div>

            {!isOwnerAdmin && (
              <div>
                <span className="block text-sm font-medium text-slate-700 mb-2">
                  Choose your account type
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setAccountType('user')}
                    className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                      accountType === 'user'
                        ? 'border-[#1D4ED8] bg-blue-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <User className={`w-5 h-5 mt-0.5 ${accountType === 'user' ? 'text-[#1D4ED8]' : 'text-slate-400'}`} />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Ordinary User</div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Explore, rate, and download reviewed Android apps.
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccountType('developer')}
                    className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                      accountType === 'developer'
                        ? 'border-[#059669] bg-emerald-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <Code2 className={`w-5 h-5 mt-0.5 ${accountType === 'developer' ? 'text-[#059669]' : 'text-slate-400'}`} />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">Developer</div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Submit APK apps for review and track approval status.
                      </p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {(isOwnerAdmin || accountType === 'developer') && (
              <div>
                <label htmlFor="onboard-studio" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Publisher / Studio name <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  id="onboard-studio"
                  type="text"
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  maxLength={LIMITS.studioNameMax}
                  placeholder="Shown publicly beneath your apps"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                />
              </div>
            )}

            {(localError || error) && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {localError || error}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 pt-2">
              <button
                type="button"
                onClick={onSignOut}
                disabled={busy}
                className="text-sm font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Use another account
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-6 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                {busy ? 'Creating account...' : 'Enter Emmanuel Tech'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
