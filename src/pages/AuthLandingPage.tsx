import { useState } from 'react';
import { Code2, Download, MailCheck, ShieldCheck, User } from 'lucide-react';
import { BRAND_ASSETS } from '../lib/assets';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { LIMITS } from '../types';

export interface PendingSignupDraft {
  username: string;
  accountType: 'user' | 'developer';
}

interface AuthLandingPageProps {
  isSigningIn: boolean;
  notice: string | null;
  onSignIn: (draft?: PendingSignupDraft) => void;
}

export function AuthLandingPage({ isSigningIn, notice, onSignIn }: AuthLandingPageProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [accountType, setAccountType] = useState<'user' | 'developer'>('user');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleContinue = () => {
    setLocalError(null);
    if (mode === 'signup') {
      const clean = username.trim();
      if (clean.length < LIMITS.usernameMin || clean.length > LIMITS.usernameMax) {
        setLocalError(`Please enter a username between ${LIMITS.usernameMin} and ${LIMITS.usernameMax} characters.`);
        return;
      }
      onSignIn({ username: clean, accountType });
      return;
    }
    onSignIn(undefined);
  };

  const scrollToAuth = (targetMode: 'signin' | 'signup') => {
    setMode(targetMode);
    setLocalError(null);
    const el = document.getElementById('auth-panel');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <div
        className="h-[3px] w-full bg-gradient-to-r from-[#0A53A8] via-[#059669] to-[#EA580C]"
        aria-hidden="true"
      />

      {/* Signed-out 3-zone top bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <img
              src={BRAND_ASSETS.logo}
              alt="Emmanuel Tech logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover border border-slate-200/80"
            />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900">
              Emmanuel Tech
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600" aria-label="Overview">
            <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#for-developers" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              For Developers
            </a>
            <a href="#safety" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Review & Safety
            </a>
          </nav>

          <button
            type="button"
            onClick={() => scrollToAuth('signin')}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sign in
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero & Auth Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-semibold text-[#1D4ED8] mb-3">
                Android App Store & Developer Hub
              </p>
              <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-bold leading-[1.08] tracking-tight text-slate-900 [text-wrap:balance]">
                Apps reviewed with care, ready to download.
              </h1>
              <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                Sign in or create an Emmanuel Tech account to browse and download reviewed Android
                APK apps, or register as a developer to submit your own builds for approval.
              </p>

              {/* Auth Card */}
              <div
                id="auth-panel"
                className="mt-8 w-full max-w-md bg-white border border-slate-200 rounded-2xl p-6"
              >
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setLocalError(null);
                    }}
                    className={`py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setLocalError(null);
                    }}
                    className={`py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Create account
                  </button>
                </div>

                {mode === 'signup' && (
                  <div className="space-y-4 mb-5">
                    <div>
                      <label htmlFor="signup-username" className="block text-sm font-medium text-slate-700 mb-1.5">
                        Choose a username
                      </label>
                      <input
                        id="signup-username"
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        maxLength={LIMITS.usernameMax}
                        placeholder="e.g. Emmanuel"
                        className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
                      />
                    </div>

                    <div>
                      <span className="block text-sm font-medium text-slate-700 mb-1.5">
                        Account type
                      </span>
                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setAccountType('user')}
                          className={`flex flex-col items-start gap-1 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            accountType === 'user'
                              ? 'border-[#1D4ED8] bg-blue-50/60 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <User className={`w-4 h-4 ${accountType === 'user' ? 'text-[#1D4ED8]' : 'text-slate-400'}`} />
                          <span className="text-sm font-semibold">User</span>
                          <span className="text-xs text-slate-500">Download & review apps</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAccountType('developer')}
                          className={`flex flex-col items-start gap-1 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            accountType === 'developer'
                              ? 'border-[#059669] bg-emerald-50/60 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          <Code2 className={`w-4 h-4 ${accountType === 'developer' ? 'text-[#059669]' : 'text-slate-400'}`} />
                          <span className="text-sm font-semibold">Developer</span>
                          <span className="text-xs text-slate-500">Submit APKs for review</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {(localError || notice) && (
                  <div
                    role="alert"
                    className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 leading-relaxed"
                  >
                    {localError || notice}
                  </div>
                )}

                <GoogleSignInButton
                  fullWidth
                  disabled={isSigningIn}
                  label={
                    isSigningIn
                      ? 'Connecting to Google...'
                      : mode === 'signup'
                      ? 'Continue with Google'
                      : 'Sign in with Google'
                  }
                  onClick={handleContinue}
                />

                <p className="mt-3.5 text-xs text-slate-500 leading-relaxed">
                  Uses your verified Google account to sign in. New accounts can confirm their
                  username right after signing in. Store administrators can also connect Gmail
                  (with permission) inside the Review Queue to email developers when apps are
                  approved.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] lg:min-h-[480px] rounded-3xl overflow-hidden border border-slate-200 bg-white">
                <img
                  src={BRAND_ASSETS.heroBanner}
                  alt="Smartphones displaying colorful geometric app interfaces for Emmanuel Tech"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Three-pillar visual overview */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 [text-wrap:balance]">
              Built for everyday users, indie builders, and store owners
            </h2>
            <p className="mt-2 text-base text-slate-600">
              Every role opens its own dedicated workspace with clear review stages from upload to download.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <article className="flex flex-col">
              <div className="aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-white mb-4">
                <img
                  src={BRAND_ASSETS.productivityBanner}
                  alt="Colorful layered productivity geometric tiles"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#059669] mb-1">
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>01. Direct APK Downloads</span>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900">Browse & save your apps</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Search approved apps across categories, view version notes and ratings, download APK
                files straight from the site, and revisit your personal download history anytime.
              </p>
            </article>

            <article id="for-developers" className="flex flex-col">
              <div className="aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-white mb-4">
                <img
                  src={BRAND_ASSETS.developerStudio}
                  alt="Modern independent developer desk with laptop and smartphone"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1D4ED8] mb-1">
                <Code2 className="w-4 h-4" aria-hidden="true" />
                <span>02. Developer Submissions</span>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900">Upload builds & track status</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                Switch to a Developer account to submit APK packages with custom icons and release
                notes. Track every app as it moves from Pending Review to Approved.
              </p>
            </article>

            <article id="safety" className="flex flex-col">
              <div className="aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-white mb-4">
                <img
                  src={BRAND_ASSETS.creativeBanner}
                  alt="Refracting cobalt, coral, and emerald glass prisms beside aluminum dial"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#EA580C] mb-1">
                <MailCheck className="w-4 h-4" aria-hidden="true" />
                <span>03. Admin Review & Gmail</span>
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900">Every release verified first</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                The Emmanuel Tech admin reviews every external app before it goes live and sends an
                approval notification via Gmail once accepted, keeping listings trustworthy.
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#059669]" aria-hidden="true" />
            <span className="font-medium text-slate-700">Emmanuel Tech</span>
            <span aria-hidden="true">·</span>
            <span>Curated Android App Store</span>
          </div>
          <button
            type="button"
            onClick={() => scrollToAuth('signup')}
            className="text-sm font-medium text-[#1D4ED8] hover:underline cursor-pointer"
          >
            Create your free account
          </button>
        </div>
      </footer>
    </div>
  );
}
