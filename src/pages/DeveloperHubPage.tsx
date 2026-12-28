import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, MailCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import { AppIcon } from '../components/AppIcon';
import { AppStatusLabel } from '../components/StatusLabel';
import { ConfirmModal } from '../components/ConfirmModal';
import { BRAND_ASSETS } from '../lib/assets';
import { extractFriendlyError } from '../lib/firebase';
import { deleteApp, listDeveloperApps } from '../lib/storeService';
import {
  formatCount,
  formatDate,
  type AppStatus,
  type PageRoute,
  type StoreApp,
  type UserProfile,
} from '../types';

interface DeveloperHubPageProps {
  profile: UserProfile;
  onNavigate: (route: PageRoute) => void;
}

export function DeveloperHubPage({ profile, onNavigate }: DeveloperHubPageProps) {
  const [apps, setApps] = useState<StoreApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | AppStatus>('all');
  const [toDelete, setToDelete] = useState<StoreApp | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isSuspended = profile.status === 'suspended';

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listDeveloperApps(profile.uid);
      setApps(data);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not load your submitted apps.'));
    } finally {
      setLoading(false);
    }
  }, [profile.uid]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    return {
      total: apps.length,
      approved: apps.filter((a) => a.status === 'approved').length,
      pending: apps.filter((a) => a.status === 'pending').length,
      downloads: apps.reduce((sum, a) => sum + (a.downloadCount || 0), 0),
    };
  }, [apps]);

  const visibleApps = useMemo(() => {
    if (statusFilter === 'all') return apps;
    return apps.filter((a) => a.status === statusFilter);
  }, [apps, statusFilter]);

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await deleteApp(toDelete.id);
      setApps((prev) => prev.filter((a) => a.id !== toDelete.id));
      setToDelete(null);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not delete submission.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-sm font-semibold text-[#059669] mb-1">
            Welcome, {profile.username} · Developer Hub
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Your app submissions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit Android APKs for review. Once accepted by Emmanuel Tech, your status changes to
            Approved and you receive a Gmail confirmation at {profile.email}.
          </p>
        </div>
        <button
          type="button"
          disabled={isSuspended}
          onClick={() => onNavigate({ name: 'submit-app' })}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-55 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Submit New App
        </button>
      </div>

      {/* KPI Strip */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-2xl divide-y lg:divide-y-0 divide-x divide-slate-200 overflow-hidden tabular-nums">
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Total submissions</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-slate-900">{stats.total}</dd>
        </div>
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Approved live</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-emerald-700">{stats.approved}</dd>
        </div>
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Pending review</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-amber-700">{stats.pending}</dd>
        </div>
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Total downloads</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-[#1D4ED8]">
            {formatCount(stats.downloads)}
          </dd>
        </div>
      </dl>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="h-56 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      )}

      {!loading && apps.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Ready to launch your first app?
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-lg">
              Upload your Android APK package (or paste a direct HTTPS link), customize your colorful
              icon and description, and send it to the Emmanuel Tech review queue.
            </p>
            <div className="mt-6">
              <button
                type="button"
                disabled={isSuspended}
                onClick={() => onNavigate({ name: 'submit-app' })}
                className="px-5 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold cursor-pointer disabled:opacity-55"
              >
                Submit Your First App
              </button>
            </div>
          </div>
          <div className="md:col-span-5 min-h-[200px]">
            <img
              src={BRAND_ASSETS.developerStudio}
              alt="Developer desk with smartphone and notebook"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}

      {!loading && apps.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: `All (${apps.length})` },
                { id: 'pending', label: `Pending (${stats.pending})` },
                { id: 'approved', label: `Approved (${stats.approved})` },
                {
                  id: 'rejected',
                  label: `Changes Needed (${apps.filter((a) => a.status === 'rejected').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-5">App</th>
                  <th className="py-3.5 px-4">Version</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Downloads</th>
                  <th className="py-3.5 px-4">Updated</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {visibleApps.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                      No submissions in this status.
                    </td>
                  </tr>
                ) : (
                  visibleApps.map((app) => (
                    <tr key={app.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <AppIcon
                            name={app.name}
                            iconType={app.iconType}
                            iconPreset={app.iconPreset}
                            iconColor={app.iconColor}
                            iconUrl={app.iconUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate max-w-[220px]">
                              {app.name}
                            </div>
                            <div className="text-xs text-slate-500 truncate max-w-[220px]">
                              {app.category} · <span className="font-mono">{app.packageName}</span>
                            </div>
                            {app.status === 'rejected' && app.reviewNote && (
                              <p className="text-xs text-red-700 mt-1 max-w-sm line-clamp-2">
                                Note: {app.reviewNote}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        v{app.version}
                      </td>
                      <td className="py-4 px-4">
                        <div className="space-y-1">
                          <AppStatusLabel status={app.status} />
                          {app.emailNotified && (
                            <div className="flex items-center gap-1 text-[11px] text-slate-500">
                              <MailCheck className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                              Email sent
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                        {formatCount(app.downloadCount)}
                      </td>
                      <td className="py-4 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(app.updatedAt)}
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onNavigate({ name: 'app-detail', appId: app.id })}
                            title="View listing"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          {app.status !== 'approved' && !isSuspended && (
                            <>
                              <button
                                type="button"
                                onClick={() => onNavigate({ name: 'submit-app', editAppId: app.id })}
                                title="Edit and resubmit"
                                className="p-2 rounded-lg text-slate-500 hover:text-[#1D4ED8] hover:bg-blue-50 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setToDelete(app)}
                                title="Delete submission"
                                className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmModal
        open={toDelete !== null}
        title={`Delete "${toDelete?.name}"?`}
        description="This permanently removes your pending submission from Emmanuel Tech."
        confirmLabel="Delete"
        tone="danger"
        busy={deleting}
        onConfirm={handleDelete}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
