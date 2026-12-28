import { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, CheckCircle2, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { AccountStatusLabel } from '../components/StatusLabel';
import { ConfirmModal } from '../components/ConfirmModal';
import { extractFriendlyError } from '../lib/firebase';
import { adminDeleteUser, adminUpdateUser, listAllAppsAdmin, listAllUsers } from '../lib/storeService';
import {
  ADMIN_EMAIL,
  formatDate,
  type AccountType,
  type UserProfile,
} from '../types';

interface AdminAccountsPageProps {
  profile: UserProfile;
  onNotify: (msg: string) => void;
}

type PendingAction =
  | { kind: 'suspend'; user: UserProfile }
  | { kind: 'restore'; user: UserProfile }
  | { kind: 'role'; user: UserProfile; nextType: 'user' | 'developer' }
  | { kind: 'delete'; user: UserProfile };

export function AdminAccountsPage({ profile, onNotify }: AdminAccountsPageProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [appCounts, setAppCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | AccountType>('all');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allUsers, allApps] = await Promise.all([listAllUsers(), listAllAppsAdmin()]);
      const counts: Record<string, number> = {};
      for (const app of allApps) {
        counts[app.developerId] = (counts[app.developerId] ?? 0) + 1;
      }
      setUsers(allUsers);
      setAppCounts(counts);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not load user accounts.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (typeFilter !== 'all' && u.accountType !== typeFilter) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.studioName.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, typeFilter]);

  const handleConfirm = async () => {
    if (!pendingAction) return;
    setBusy(true);
    setError(null);
    try {
      const { user } = pendingAction;
      if (pendingAction.kind === 'suspend') {
        await adminUpdateUser(user.uid, { accountType: user.accountType, status: 'suspended' });
        setUsers((prev) => prev.map((u) => (u.uid === user.uid ? { ...u, status: 'suspended' } : u)));
        onNotify(`Suspended ${user.username}.`);
      } else if (pendingAction.kind === 'restore') {
        await adminUpdateUser(user.uid, { accountType: user.accountType, status: 'active' });
        setUsers((prev) => prev.map((u) => (u.uid === user.uid ? { ...u, status: 'active' } : u)));
        onNotify(`Restored ${user.username}.`);
      } else if (pendingAction.kind === 'role') {
        await adminUpdateUser(user.uid, {
          accountType: pendingAction.nextType,
          status: user.status,
        });
        setUsers((prev) =>
          prev.map((u) =>
            u.uid === user.uid ? { ...u, accountType: pendingAction.nextType } : u
          )
        );
        onNotify(`Updated ${user.username} to ${pendingAction.nextType} account.`);
      } else if (pendingAction.kind === 'delete') {
        await adminDeleteUser(user.uid);
        setUsers((prev) => prev.filter((u) => u.uid !== user.uid));
        onNotify(`Removed ${user.username}'s profile.`);
      }
      setPendingAction(null);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not update account.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-sm font-semibold text-[#1D4ED8] mb-1">
          Welcome, {profile.username} · Owner & Admin
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Account management
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          View all registered Emmanuel Tech accounts, switch between User and Developer roles, or
          suspend accounts that violate store rules.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: `All (${users.length})` },
              { id: 'user', label: `Users (${users.filter((u) => u.accountType === 'user').length})` },
              {
                id: 'developer',
                label: `Developers (${users.filter((u) => u.accountType === 'developer').length})`,
              },
              { id: 'admin', label: `Admin (${users.filter((u) => u.accountType === 'admin').length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                typeFilter === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search username or email..."
            className="w-full h-10 pl-9 pr-3 rounded-lg bg-white border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        {loading ? (
          <div className="h-48 animate-pulse bg-slate-50" />
        ) : (
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5">User</th>
                <th className="py-3.5 px-4">Account Type</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Apps</th>
                <th className="py-3.5 px-4">Joined</th>
                <th className="py-3.5 px-5 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    No accounts match your search.
                  </td>
                </tr>
              ) : (
                filtered.map((user) => {
                  const isOwner = user.email.toLowerCase() === ADMIN_EMAIL;
                  return (
                    <tr key={user.uid} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-4 px-5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{user.username}</span>
                          {isOwner && (
                            <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-label="Owner" />
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {user.email}
                          {user.studioName ? ` · ${user.studioName}` : ''}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs font-medium text-slate-800 capitalize">
                        {isOwner ? 'Owner & Admin' : user.accountType}
                      </td>
                      <td className="py-4 px-4">
                        <AccountStatusLabel status={user.status} />
                      </td>
                      <td className="py-4 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                        {appCounts[user.uid] ?? 0}
                      </td>
                      <td className="py-4 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(user.createdAt)}
                      </td>
                      <td className="py-4 px-5">
                        {isOwner ? (
                          <span className="block text-right text-xs text-slate-400">Protected</span>
                        ) : (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  kind: 'role',
                                  user,
                                  nextType: user.accountType === 'developer' ? 'user' : 'developer',
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
                            >
                              {user.accountType === 'developer' ? 'Make User' : 'Make Developer'}
                            </button>
                            {user.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => setPendingAction({ kind: 'suspend', user })}
                                title="Suspend account"
                                className="p-2 rounded-lg text-slate-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPendingAction({ kind: 'restore', user })}
                                title="Restore account"
                                className="p-2 rounded-lg text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPendingAction({ kind: 'delete', user })}
                              title="Delete account profile"
                              className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmModal
        open={pendingAction !== null}
        title={
          pendingAction?.kind === 'suspend'
            ? `Suspend ${pendingAction.user.username}?`
            : pendingAction?.kind === 'restore'
            ? `Restore ${pendingAction.user.username}?`
            : pendingAction?.kind === 'role'
            ? `Change ${pendingAction.user.username} to ${pendingAction.nextType}?`
            : `Delete ${pendingAction?.user.username}'s account profile?`
        }
        description={
          pendingAction?.kind === 'suspend'
            ? 'Suspended accounts cannot submit apps, post reviews, edit their profile, or download apps.'
            : pendingAction?.kind === 'restore'
            ? 'This restores full access for this user.'
            : pendingAction?.kind === 'role'
            ? pendingAction.nextType === 'developer'
              ? 'This grants access to the Developer Hub so they can submit APKs for your review.'
              : 'This switches them back to an ordinary User account.'
            : 'This removes their profile document from Emmanuel Tech. Existing approved apps remain untouched unless deleted separately.'
        }
        confirmLabel={
          pendingAction?.kind === 'delete'
            ? 'Delete Profile'
            : pendingAction?.kind === 'suspend'
            ? 'Suspend Account'
            : 'Confirm'
        }
        tone={
          pendingAction?.kind === 'delete' || pendingAction?.kind === 'suspend'
            ? 'danger'
            : 'primary'
        }
        busy={busy}
        onConfirm={handleConfirm}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
