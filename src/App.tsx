import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { Ban, CheckCircle2, LogOut, RefreshCw, WifiOff, X } from 'lucide-react';
import { Navbar, Footer } from './components/Navbar';
import { AppFormPage } from './components/AppFormPage';
import { AuthLandingPage, type PendingSignupDraft } from './pages/AuthLandingPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { StorefrontPage } from './pages/StorefrontPage';
import { AppDetailPage } from './pages/AppDetailPage';
import { DownloadsPage } from './pages/DownloadsPage';
import { AccountPage } from './pages/AccountPage';
import { DeveloperHubPage } from './pages/DeveloperHubPage';
import { AdminQueuePage } from './pages/AdminQueuePage';
import { AdminAccountsPage } from './pages/AdminAccountsPage';
import { BRAND_ASSETS } from './lib/assets';
import {
  auth,
  clearGmailAccessToken,
  extractFriendlyError,
  googleSignIn,
  logout,
  requestGmailAccess,
  subscribeGmailConnection,
} from './lib/firebase';
import {
  checkSeeded,
  createUserProfile,
  getUserProfile,
  listAllAppsAdmin,
  listApprovedApps,
  seedSampleAppsOnce,
} from './lib/storeService';
import type { PageRoute, StoreApp, UserProfile } from './types';

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);
  const [profileLoadError, setProfileLoadError] = useState<string | null>(null);

  const profileLoadSeqRef = useRef(0);
  const pendingDraftRef = useRef<PendingSignupDraft | undefined>(undefined);
  const [signupDraftState, setSignupDraftState] = useState<PendingSignupDraft | undefined>(undefined);

  const [gmailConnected, setGmailConnected] = useState(false);
  const [route, setRoute] = useState<PageRoute>({ name: 'store' });

  const [apps, setApps] = useState<StoreApp[]>([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [canSeedSamples, setCanSeedSamples] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return subscribeGmailConnection(setGmailConnected);
  }, []);

  const navigate = useCallback((next: PageRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const refreshCatalog = useCallback(async (activeProfile: UserProfile | null) => {
    if (!activeProfile) return;
    setAppsLoading(true);
    setAppsError(null);
    try {
      const approved = await listApprovedApps();
      setApps(approved);
      if (activeProfile.role === 'admin') {
        const [allApps, alreadySeeded] = await Promise.all([listAllAppsAdmin(), checkSeeded()]);
        setPendingCount(allApps.filter((a) => a.status === 'pending').length);
        setCanSeedSamples(!alreadySeeded);
      } else {
        setPendingCount(0);
        setCanSeedSamples(false);
      }
    } catch (err) {
      setAppsError(extractFriendlyError(err, 'Could not load the app store catalog.'));
    } finally {
      setAppsLoading(false);
    }
  }, []);

  const loadUserProfile = useCallback(
    async (user: FirebaseUser) => {
      const seq = ++profileLoadSeqRef.current;
      setIsCheckingAuth(true);
      setOnboardingError(null);
      setProfileLoadError(null);
      try {
        const existing = await getUserProfile(user.uid);
        if (seq !== profileLoadSeqRef.current) return;
        if (existing) {
          setProfile(existing);
          pendingDraftRef.current = undefined;
          setSignupDraftState(undefined);
        } else {
          // If the user filled out the Create Account form before clicking Google sign-in, auto-create!
          const draft = pendingDraftRef.current;
          if (draft && draft.username.trim().length >= 2) {
            try {
              const created = await createUserProfile(user, {
                username: draft.username,
                accountType: draft.accountType,
              });
              if (seq !== profileLoadSeqRef.current) return;
              setProfile(created);
              pendingDraftRef.current = undefined;
              setSignupDraftState(undefined);
              showToast(`Welcome to Emmanuel Tech, ${created.username}!`);
            } catch (createErr) {
              if (seq !== profileLoadSeqRef.current) return;
              setProfile(null);
              setSignupDraftState(draft);
              setOnboardingError(extractFriendlyError(createErr, 'Please finish creating your account.'));
            }
          } else {
            setProfile(null);
          }
        }
      } catch (err) {
        if (seq !== profileLoadSeqRef.current) return;
        setProfileLoadError(extractFriendlyError(err, 'Could not load your account profile.'));
        setProfile(null);
      } finally {
        if (seq === profileLoadSeqRef.current) {
          setIsCheckingAuth(false);
        }
      }
    },
    [showToast]
  );

  // Auth state readiness listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        profileLoadSeqRef.current += 1;
        setFirebaseUser(null);
        setProfile(null);
        setProfileLoadError(null);
        setOnboardingError(null);
        setApps([]);
        setPendingCount(0);
        setCanSeedSamples(false);
        setRoute({ name: 'store' });
        setIsCheckingAuth(false);
        return;
      }

      setFirebaseUser(user);
      void loadUserProfile(user);
    });
    return unsubscribe;
  }, [loadUserProfile]);

  const profileUid = profile?.uid ?? null;
  const profileRole = profile?.role ?? null;

  useEffect(() => {
    if (!profileUid || !profileRole || !profile) return;
    void refreshCatalog(profile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileUid, profileRole]);

  const handleSignIn = async (draft?: PendingSignupDraft) => {
    setIsSigningIn(true);
    setAuthNotice(null);
    pendingDraftRef.current = draft;
    setSignupDraftState(draft);
    try {
      await googleSignIn(false);
    } catch (err) {
      pendingDraftRef.current = undefined;
      console.error('Sign-in error:', err);
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCompleteOnboarding = async (data: {
    username: string;
    accountType: 'user' | 'developer';
    studioName: string;
  }) => {
    if (!firebaseUser) return;
    setOnboardingBusy(true);
    setOnboardingError(null);
    try {
      const created = await createUserProfile(firebaseUser, data);
      setProfile(created);
      pendingDraftRef.current = undefined;
      setSignupDraftState(undefined);
      showToast(`Welcome to Emmanuel Tech, ${created.username}!`);
    } catch (err) {
      setOnboardingError(extractFriendlyError(err, 'Could not create your profile.'));
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setAuthNotice(null);
    setProfileLoadError(null);
  };

  const handleConnectGmail = async () => {
    await requestGmailAccess(profile?.email || firebaseUser?.email || undefined);
  };

  const handleSeedSamples = async () => {
    if (!profile || profile.role !== 'admin') return;
    setSeeding(true);
    try {
      await seedSampleAppsOnce(profile);
      await refreshCatalog(profile);
      showToast('4 sample starter apps loaded. You can edit or replace their APKs anytime.');
    } catch (err) {
      setAppsError(extractFriendlyError(err, 'Could not load sample apps.'));
    } finally {
      setSeeding(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-6">
        <img
          src={BRAND_ASSETS.logo}
          alt="Emmanuel Tech"
          referrerPolicy="no-referrer"
          className="w-12 h-12 rounded-xl object-cover border border-slate-200 mb-4"
        />
        <p className="text-sm font-medium text-slate-600">Loading Emmanuel Tech...</p>
      </div>
    );
  }

  // Layer 1: Signed-out Auth Gate
  if (!firebaseUser) {
    return (
      <AuthLandingPage isSigningIn={isSigningIn} notice={authNotice} onSignIn={handleSignIn} />
    );
  }

  // Layer 1a: Signed-in user whose profile failed to load (e.g. transient network/offline error)
  if (!profile && profileLoadError) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-5">
            <WifiOff className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900 mb-2">
            Could not reach your account
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">{profileLoadError}</p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadUserProfile(firebaseUser)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Try again
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Layer 1b: First-time Google user completes username & account type
  if (!profile) {
    return (
      <OnboardingPage
        firebaseUser={firebaseUser}
        initialUsername={signupDraftState?.username}
        initialAccountType={signupDraftState?.accountType}
        busy={onboardingBusy}
        error={onboardingError}
        onSubmit={handleCompleteOnboarding}
        onSignOut={handleSignOut}
      />
    );
  }

  const isAdmin = profile.role === 'admin';
  const isDeveloper = profile.accountType === 'developer' || isAdmin;

  const renderPage = () => {
    switch (route.name) {
      case 'app-detail':
        return (
          <AppDetailPage
            appId={route.appId}
            profile={profile}
            onNavigate={navigate}
            onCatalogChanged={() => void refreshCatalog(profile)}
          />
        );
      case 'downloads':
        return <DownloadsPage profile={profile} onNavigate={navigate} />;
      case 'account':
        return (
          <AccountPage
            profile={profile}
            gmailConnected={gmailConnected}
            onConnectGmail={handleConnectGmail}
            onDisconnectGmail={clearGmailAccessToken}
            onProfileUpdated={(updated) => {
              setProfile(updated);
              showToast('Profile saved.');
            }}
            onSignOut={handleSignOut}
          />
        );
      case 'developer-hub':
        if (!isDeveloper) {
          return (
            <StorefrontPage
              profile={profile}
              apps={apps}
              loading={appsLoading}
              error={appsError}
              canSeedSamples={false}
              seeding={false}
              onRetry={() => void refreshCatalog(profile)}
              onSeedSamples={handleSeedSamples}
              onNavigate={navigate}
            />
          );
        }
        return <DeveloperHubPage profile={profile} onNavigate={navigate} />;
      case 'submit-app':
        if (!isDeveloper) {
          return (
            <AccountPage
              profile={profile}
              gmailConnected={gmailConnected}
              onConnectGmail={handleConnectGmail}
              onDisconnectGmail={clearGmailAccessToken}
              onProfileUpdated={setProfile}
              onSignOut={handleSignOut}
            />
          );
        }
        return (
          <AppFormPage
            mode="developer"
            editAppId={route.editAppId}
            profile={profile}
            onNavigate={navigate}
            onSaved={(msg, target) => {
              showToast(msg);
              void refreshCatalog(profile);
              navigate(target);
            }}
          />
        );
      case 'admin-queue':
        if (!isAdmin) {
          return (
            <StorefrontPage
              profile={profile}
              apps={apps}
              loading={appsLoading}
              error={appsError}
              canSeedSamples={false}
              seeding={false}
              onRetry={() => void refreshCatalog(profile)}
              onSeedSamples={handleSeedSamples}
              onNavigate={navigate}
            />
          );
        }
        return (
          <AdminQueuePage
            profile={profile}
            gmailConnected={gmailConnected}
            canSeedSamples={canSeedSamples}
            seeding={seeding}
            onConnectGmail={handleConnectGmail}
            onSeedSamples={handleSeedSamples}
            onNavigate={navigate}
            onCatalogChanged={() => void refreshCatalog(profile)}
            onNotify={showToast}
          />
        );
      case 'admin-publish':
        if (!isAdmin) {
          return (
            <StorefrontPage
              profile={profile}
              apps={apps}
              loading={appsLoading}
              error={appsError}
              canSeedSamples={false}
              seeding={false}
              onRetry={() => void refreshCatalog(profile)}
              onSeedSamples={handleSeedSamples}
              onNavigate={navigate}
            />
          );
        }
        return (
          <AppFormPage
            mode="admin"
            editAppId={route.editAppId}
            profile={profile}
            onNavigate={navigate}
            onSaved={(msg, target) => {
              showToast(msg);
              void refreshCatalog(profile);
              navigate(target);
            }}
          />
        );
      case 'admin-accounts':
        if (!isAdmin) {
          return (
            <StorefrontPage
              profile={profile}
              apps={apps}
              loading={appsLoading}
              error={appsError}
              canSeedSamples={false}
              seeding={false}
              onRetry={() => void refreshCatalog(profile)}
              onSeedSamples={handleSeedSamples}
              onNavigate={navigate}
            />
          );
        }
        return <AdminAccountsPage profile={profile} onNotify={showToast} />;
      case 'store':
      default:
        return (
          <StorefrontPage
            profile={profile}
            apps={apps}
            loading={appsLoading}
            error={appsError}
            canSeedSamples={canSeedSamples}
            seeding={seeding}
            onRetry={() => void refreshCatalog(profile)}
            onSeedSamples={handleSeedSamples}
            onNavigate={navigate}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <Navbar
        profile={profile}
        route={route}
        pendingCount={pendingCount}
        onNavigate={navigate}
      />

      {profile.status === 'suspended' && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-3 text-center text-xs sm:text-sm text-red-800 flex items-center justify-center gap-2">
          <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Your account is currently suspended by an administrator. Downloads, reviews, and app
            submissions are disabled.
          </span>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-start gap-3 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span className="leading-snug flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1">{renderPage()}</main>

      <Footer profile={profile} onNavigate={navigate} />
    </div>
  );
}
