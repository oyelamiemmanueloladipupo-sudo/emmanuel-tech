import { useState } from 'react';
import { Code2, LogOut, Mail, ShieldCheck, User } from 'lucide-react';
import { AccountStatusLabel } from '../components/StatusLabel';
import { extractFriendlyError } from '../lib/firebase';
import { updateUserProfile } from '../lib/storeService';
import { LIMITS, formatDate, type AccountType, type UserProfile } from '../types';

interface AccountPageProps {
  profile: UserProfile;
  gmailConnected: boolean;
  onConnectGmail: () => Promise<void>;
  onDisconnectGmail: () => void;
  onProfileUpdated: (updated: UserProfile) => void;
  onSignOut: () => void;
}

export function AccountPage({
  profile,
  gmailConnected,
  onConnectGmail,
  onDisconnectGmail,
  onProfileUpdated,
  onSignOut,
}: AccountPageProps) {
  const isAdmin = profile.role === 'admin';
  const isSuspended = profile.status === 'suspended';

  const [username, setUsername] = useState(profile.username);
  const [studioName, setStudioName] = useState(profile.studioName);
  const [bio, setBio] = useState(profile.bio);
  const [accountType, setAccountType] = useState<AccountType>(profile.accountType);
  const [saving, setSaving] = useState(false);
  const [connectingGmail, setConnectingGmail] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const updated = await updateUserProfile(profile.uid, {
        username,
        studioName,
        bio,
        accountType: isAdmin ? 'admin' : accountType,
      });
      onProfileUpdated(updated);
      setMessage({ tone: 'ok', text: 'Your profile has been saved.' });
    } catch (err) {
      setMessage({ tone: 'err', text: extractFriendlyError(err, 'Could not save changes.') });
    } finally {
      setSaving(false);
    }
  };

  const handleGmailToggle = async () => {
    if (gmailConnected) {
      onDisconnectGmail();
      return;
    }
    setConnectingGmail(true);
    setMessage(null);
    try {
      await onConnectGmail();
      setMessage({ tone: 'ok', text: 'Gmail connected for this session. You can now send approval emails.' });
    } catch (err) {
      setMessage({
        tone: 'err',
        text: err instanceof Error ? err.message : 'Could not connect Gmail.',
      });
    } finally {
      setConnectingGmail(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-sm font-semibold text-[#1D4ED8] mb-1">Welcome, {profile.username}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Account settings
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{profile.email}</span>
            <span aria-hidden="true">·</span>
            <AccountStatusLabel status={profile.status} />
            <span aria-hidden="true">·</span>
            <span>Joined {formatDate(profile.createdAt)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-sm font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          Sign out
        </button>
      </div>

      {isAdmin && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#1D4ED8] flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Gmail approval notifications
                </h2>
                <p className="text-sm text-slate-600 mt-0.5 max-w-md">
                  {gmailConnected
                    ? `Connected in memory for ${profile.email}. Approval emails send when you confirm them.`
                    : 'Connect Gmail (with permission) to email developers directly from your account when you approve their apps. Access clears automatically when you sign out.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleGmailToggle}
              disabled={connectingGmail}
              className={`px-4 py-2 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                gmailConnected
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                  : 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
              }`}
            >
              {connectingGmail
                ? 'Connecting...'
                : gmailConnected
                ? 'Disconnect Gmail'
                : 'Connect Gmail'}
            </button>
          </div>
        </section>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
      >
        <h2 className="font-display text-lg font-bold text-slate-900">Profile details</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label htmlFor="acc-username" className="block text-sm font-medium text-slate-700 mb-1.5">
              Username
            </label>
            <input
              id="acc-username"
              type="text"
              required
              disabled={isSuspended}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              maxLength={LIMITS.usernameMax}
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] disabled:bg-slate-50"
            />
          </div>
          <div>
            <label htmlFor="acc-studio" className="block text-sm font-medium text-slate-700 mb-1.5">
              Studio / Publisher name
            </label>
            <input
              id="acc-studio"
              type="text"
              disabled={isSuspended}
              value={studioName}
              onChange={(e) => setStudioName(e.target.value)}
              maxLength={LIMITS.studioNameMax}
              placeholder="Optional public display name"
              className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] disabled:bg-slate-50"
            />
          </div>
        </div>

        <div>
          <label htmlFor="acc-bio" className="block text-sm font-medium text-slate-700 mb-1.5">
            Short bio
          </label>
          <textarea
            id="acc-bio"
            rows={3}
            disabled={isSuspended}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={LIMITS.bioMax}
            placeholder="Tell visitors a little about yourself or what you build..."
            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] disabled:bg-slate-50"
          />
        </div>

        {isAdmin ? (
          <div className="flex items-center gap-2.5 text-sm text-slate-700 pt-2">
            <ShieldCheck className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>
              Account role: <strong className="text-slate-900">Owner & Admin</strong>
            </span>
          </div>
        ) : (
          <div>
            <span className="block text-sm font-medium text-slate-700 mb-2">Account type</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={isSuspended}
                onClick={() => setAccountType('user')}
                className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                  accountType === 'user'
                    ? 'border-[#1D4ED8] bg-blue-50/60'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <User className={`w-5 h-5 mt-0.5 ${accountType === 'user' ? 'text-[#1D4ED8]' : 'text-slate-400'}`} />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Ordinary User</div>
                  <p className="text-xs text-slate-500 mt-0.5">Browse, download, and rate apps.</p>
                </div>
              </button>
              <button
                type="button"
                disabled={isSuspended}
                onClick={() => setAccountType('developer')}
                className={`flex items-start gap-3 p-4 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 ${
                  accountType === 'developer'
                    ? 'border-[#059669] bg-emerald-50/60'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Code2 className={`w-5 h-5 mt-0.5 ${accountType === 'developer' ? 'text-[#059669]' : 'text-slate-400'}`} />
                <div>
                  <div className="text-sm font-semibold text-slate-900">Developer</div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Unlock the Developer Hub and submit APK apps for admin approval.
                  </p>
                </div>
              </button>
            </div>
          </div>
        )}

        {message && (
          <div
            role="status"
            className={`px-4 py-3 rounded-lg text-sm ${
              message.tone === 'ok'
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                : 'bg-red-50 border border-red-200 text-red-700'
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving || isSuspended}
            className="px-6 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
