import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Mail,
  MailCheck,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { AppIcon } from '../components/AppIcon';
import { AppStatusLabel } from '../components/StatusLabel';
import { ConfirmModal } from '../components/ConfirmModal';
import { triggerFileDownload } from './AppDetailPage';
import { extractFriendlyError } from '../lib/firebase';
import {
  buildApprovalEmailDraft,
  buildRejectionEmailDraft,
  sendGmailMessage,
} from '../lib/gmail';
import {
  adminReviewApp,
  adminToggleAppFlags,
  createEmailLog,
  deleteApp,
  getUserProfile,
  listAllAppsAdmin,
  listEmailLogs,
} from '../lib/storeService';
import {
  formatCount,
  formatDate,
  type AppStatus,
  type EmailLog,
  type PageRoute,
  type StoreApp,
  type UserProfile,
} from '../types';

interface AdminQueuePageProps {
  profile: UserProfile;
  gmailConnected: boolean;
  canSeedSamples: boolean;
  seeding: boolean;
  onConnectGmail: () => Promise<void>;
  onSeedSamples: () => Promise<void>;
  onNavigate: (route: PageRoute) => void;
  onCatalogChanged: () => void;
  onNotify: (msg: string) => void;
}

interface ReviewDialogState {
  mode: 'approve' | 'reject' | 'email-only';
  app: StoreApp;
  developerEmail: string;
  loadingEmail: boolean;
  sendEmail: boolean;
  reason: string;
  subject: string;
  body: string;
}

export function AdminQueuePage({
  profile,
  gmailConnected,
  canSeedSamples,
  seeding,
  onConnectGmail,
  onSeedSamples,
  onNavigate,
  onCatalogChanged,
  onNotify,
}: AdminQueuePageProps) {
  const [section, setSection] = useState<'apps' | 'emails'>('apps');
  const [apps, setApps] = useState<StoreApp[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'all' | AppStatus>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [connectingGmail, setConnectingGmail] = useState(false);

  const [inspectApp, setInspectApp] = useState<StoreApp | null>(null);
  const [inspectEmail, setInspectEmail] = useState<string>('');
  const [dialog, setDialog] = useState<ReviewDialogState | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StoreApp | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allApps, logs] = await Promise.all([listAllAppsAdmin(), listEmailLogs()]);
      setApps(allApps);
      setEmailLogs(logs);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not load admin review queue.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    return {
      pending: apps.filter((a) => a.status === 'pending').length,
      approved: apps.filter((a) => a.status === 'approved').length,
      rejected: apps.filter((a) => a.status === 'rejected').length,
      downloads: apps.reduce((sum, a) => sum + (a.downloadCount || 0), 0),
    };
  }, [apps]);

  const visibleApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.developerName.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q)
      );
    });
  }, [apps, statusFilter, searchQuery]);

  const handleConnectGmailClick = async () => {
    setConnectingGmail(true);
    setDialogError(null);
    setError(null);
    try {
      await onConnectGmail();
      onNotify('Gmail connected for this session.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not connect Gmail.';
      if (dialog) setDialogError(msg);
      else setError(msg);
    } finally {
      setConnectingGmail(false);
    }
  };

  const openInspect = async (app: StoreApp) => {
    setInspectApp(app);
    setInspectEmail('Loading...');
    try {
      const dev = await getUserProfile(app.developerId);
      setInspectEmail(dev?.email || 'No email on file');
    } catch {
      setInspectEmail('Unavailable');
    }
  };

  const openReviewDialog = async (mode: 'approve' | 'reject' | 'email-only', app: StoreApp) => {
    setInspectApp(null);
    setDialogError(null);
    const draft =
      mode === 'reject'
        ? buildRejectionEmailDraft(app.name, app.version, app.developerName, app.reviewNote || '')
        : buildApprovalEmailDraft(app.name, app.version, app.developerName);

    setDialog({
      mode,
      app,
      developerEmail: '',
      loadingEmail: true,
      sendEmail: mode !== 'reject',
      reason: app.reviewNote || '',
      subject: draft.subject,
      body: draft.body,
    });

    try {
      const dev = await getUserProfile(app.developerId);
      setDialog((prev) =>
        prev && prev.app.id === app.id
          ? { ...prev, developerEmail: dev?.email ?? '', loadingEmail: false }
          : prev
      );
    } catch {
      setDialog((prev) =>
        prev && prev.app.id === app.id ? { ...prev, developerEmail: '', loadingEmail: false } : prev
      );
    }
  };

  const handleConfirmDialog = async () => {
    if (!dialog) return;
    setDialogError(null);

    if (dialog.mode === 'reject' && dialog.reason.trim().length < 4) {
      setDialogError('Please enter a brief feedback note explaining what needs to change.');
      return;
    }

    const willSendEmail =
      (dialog.sendEmail || dialog.mode === 'email-only') && Boolean(dialog.developerEmail);

    if (willSendEmail && !gmailConnected) {
      setDialogError('Connect Gmail first or uncheck the email notification option.');
      return;
    }

    setDialogBusy(true);
    try {
      if (dialog.mode === 'approve') {
        await adminReviewApp(dialog.app.id, profile.uid, {
          status: 'approved',
          reviewNote: dialog.reason.trim(),
        });
      } else if (dialog.mode === 'reject') {
        await adminReviewApp(dialog.app.id, profile.uid, {
          status: 'rejected',
          reviewNote: dialog.reason.trim(),
        });
      }

      let emailOutcome: 'none' | 'sent' | 'failed' = 'none';
      if (willSendEmail) {
        try {
          await sendGmailMessage({
            to: dialog.developerEmail,
            subject: dialog.subject.trim(),
            body: dialog.body.trim(),
            fromName: 'Emmanuel Tech',
            fromEmail: profile.email,
          });
          emailOutcome = 'sent';
          await createEmailLog({
            appId: dialog.app.id,
            appName: dialog.app.name,
            recipientEmail: dialog.developerEmail,
            subject: dialog.subject.trim(),
            decision: dialog.mode === 'reject' ? 'rejected' : 'approved',
            status: 'sent',
            sentBy: profile.uid,
          });
          if (dialog.mode !== 'reject') {
            await adminToggleAppFlags(dialog.app.id, { emailNotified: true });
          }
        } catch (mailErr) {
          emailOutcome = 'failed';
          await createEmailLog({
            appId: dialog.app.id,
            appName: dialog.app.name,
            recipientEmail: dialog.developerEmail,
            subject: dialog.subject.trim(),
            decision: dialog.mode === 'reject' ? 'rejected' : 'approved',
            status: 'failed',
            sentBy: profile.uid,
          }).catch(() => undefined);

          const msg =
            mailErr instanceof Error && mailErr.message === 'GMAIL_AUTH_REQUIRED'
              ? 'Your Gmail session expired. Please reconnect Gmail and resend the email.'
              : mailErr instanceof Error
              ? mailErr.message
              : 'Failed to send Gmail notification.';
          setDialogError(
            dialog.mode === 'email-only'
              ? msg
              : `Status updated, but the email failed to send: ${msg}`
          );
          await load();
          onCatalogChanged();
          setDialogBusy(false);
          return;
        }
      }

      const label =
        dialog.mode === 'approve'
          ? `"${dialog.app.name}" approved and published`
          : dialog.mode === 'reject'
          ? `"${dialog.app.name}" returned for changes`
          : `Approval email sent for "${dialog.app.name}"`;
      const suffix =
        emailOutcome === 'sent' && dialog.mode !== 'email-only'
          ? ` — Gmail sent to ${dialog.developerEmail}.`
          : '.';

      setDialog(null);
      await load();
      onCatalogChanged();
      onNotify(`${label}${suffix}`);
    } catch (err) {
      setDialogError(extractFriendlyError(err, 'Could not complete action.'));
    } finally {
      setDialogBusy(false);
    }
  };

  const handleToggleFeatured = async (app: StoreApp) => {
    try {
      await adminToggleAppFlags(app.id, { featured: !app.featured });
      setApps((prev) =>
        prev.map((item) => (item.id === app.id ? { ...item, featured: !item.featured } : item))
      );
      onCatalogChanged();
      onNotify(app.featured ? `Unfeatured "${app.name}".` : `Featured "${app.name}" on storefront.`);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not update featured status.'));
    }
  };

  const handleDeleteApp = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteApp(deleteTarget.id);
      setApps((prev) => prev.filter((a) => a.id !== deleteTarget.id));
      setDeleteTarget(null);
      onCatalogChanged();
      onNotify('App listing deleted.');
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not delete app.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-sm font-semibold text-[#1D4ED8] mb-1">
            Welcome, {profile.username} · Owner & Admin
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Review queue & catalog
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect developer submissions, approve apps with Gmail confirmation emails, or publish
            your own APK apps directly.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start sm:self-auto">
          {canSeedSamples && apps.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                await onSeedSamples();
                await load();
              }}
              className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-sm font-semibold text-slate-800 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {seeding ? 'Loading...' : 'Load 4 Samples'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ name: 'admin-publish' })}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Publish App Directly
          </button>
        </div>
      </div>

      {/* Gmail Session Connection Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              gmailConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            {gmailConnected ? <MailCheck className="w-5 h-5" /> : <Mail className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900">
              {gmailConnected
                ? 'Gmail ready to send approval emails'
                : 'Connect Gmail to send approval emails'}
            </div>
            <p className="text-xs text-slate-500 truncate">
              {gmailConnected
                ? `Sending as ${profile.email} only after you confirm each message.`
                : 'Every email asks for your confirmation and previews the exact message before sending.'}
            </p>
          </div>
        </div>
        {!gmailConnected && (
          <button
            type="button"
            onClick={handleConnectGmailClick}
            disabled={connectingGmail}
            className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 self-start sm:self-auto"
          >
            {connectingGmail ? 'Connecting...' : 'Connect Gmail'}
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-2xl divide-y lg:divide-y-0 divide-x divide-slate-200 overflow-hidden tabular-nums">
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Pending review</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-amber-700">{counts.pending}</dd>
        </div>
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Approved live</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-emerald-700">{counts.approved}</dd>
        </div>
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Changes needed</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-red-700">{counts.rejected}</dd>
        </div>
        <div className="p-5">
          <dt className="text-xs font-medium text-slate-500">Total downloads</dt>
          <dd className="mt-1.5 font-display text-2xl font-bold text-[#1D4ED8]">
            {formatCount(counts.downloads)}
          </dd>
        </div>
      </dl>

      {/* Section Switch: Apps vs Email Logs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSection('apps')}
            className={`px-4 py-2 text-sm font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
              section === 'apps' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            App Submissions ({apps.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('emails')}
            className={`px-4 py-2 text-sm font-semibold rounded-lg whitespace-nowrap cursor-pointer ${
              section === 'emails' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Sent Emails ({emailLogs.length})
          </button>
        </div>

        {section === 'apps' && (
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter apps or developers..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-white border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {section === 'apps' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'pending', label: `Pending (${counts.pending})` },
                { id: 'approved', label: `Approved (${counts.approved})` },
                { id: 'rejected', label: `Changes Needed (${counts.rejected})` },
                { id: 'all', label: `All (${apps.length})` },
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
            {loading ? (
              <div className="h-48 animate-pulse bg-slate-50" />
            ) : (
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-5">App</th>
                    <th className="py-3.5 px-4">Developer</th>
                    <th className="py-3.5 px-4">Version</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Downloads</th>
                    <th className="py-3.5 px-5 text-right">Review & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {visibleApps.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-sm text-slate-500">
                        {statusFilter === 'pending'
                          ? 'No pending developer submissions right now.'
                          : 'No apps match this filter.'}
                      </td>
                    </tr>
                  ) : (
                    visibleApps.map((app) => (
                      <tr key={app.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-4 px-5">
                          <button
                            type="button"
                            onClick={() => openInspect(app)}
                            className="flex items-center gap-3.5 text-left cursor-pointer group"
                          >
                            <AppIcon
                              name={app.name}
                              iconType={app.iconType}
                              iconPreset={app.iconPreset}
                              iconColor={app.iconColor}
                              iconUrl={app.iconUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 group-hover:text-[#1D4ED8] truncate max-w-[200px]">
                                {app.name}
                              </div>
                              <div className="text-xs text-slate-500 truncate max-w-[200px]">
                                {app.category}
                                {app.isOfficial ? ' · Official' : ''}
                                {app.featured ? ' · Featured' : ''}
                              </div>
                            </div>
                          </button>
                        </td>
                        <td className="py-4 px-4 text-xs text-slate-700 truncate max-w-[150px]">
                          {app.developerName}
                        </td>
                        <td className="py-4 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          v{app.version}
                        </td>
                        <td className="py-4 px-4">
                          <div className="space-y-1">
                            <AppStatusLabel status={app.status} />
                            {app.emailNotified && (
                              <div className="text-[11px] text-slate-500">Notified via Gmail</div>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-right font-mono text-xs text-slate-800 tabular-nums">
                          {formatCount(app.downloadCount)}
                        </td>
                        <td className="py-4 px-5">
                          <div className="flex items-center justify-end gap-1.5">
                            {app.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => openReviewDialog('approve', app)}
                                className="px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                Approve
                              </button>
                            )}
                            {app.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => openReviewDialog('reject', app)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-red-50 hover:text-red-700 hover:border-red-200 text-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                            {app.status === 'approved' && !app.emailNotified && app.developerId !== profile.uid && (
                              <button
                                type="button"
                                onClick={() => openReviewDialog('email-only', app)}
                                title="Send approval Gmail"
                                className="p-2 rounded-lg text-[#1D4ED8] hover:bg-blue-50 cursor-pointer"
                              >
                                <Mail className="w-4 h-4" />
                              </button>
                            )}
                            {app.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() => handleToggleFeatured(app)}
                                title={app.featured ? 'Remove from featured' : 'Feature on storefront'}
                                className={`p-2 rounded-lg cursor-pointer ${
                                  app.featured
                                    ? 'text-amber-600 bg-amber-50 hover:bg-amber-100'
                                    : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                                }`}
                              >
                                <Star className={`w-4 h-4 ${app.featured ? 'fill-amber-500' : ''}`} />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onNavigate({ name: 'admin-publish', editAppId: app.id })}
                              title="Edit listing"
                              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(app)}
                              title="Delete app"
                              className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                <th className="py-3.5 px-5">App</th>
                <th className="py-3.5 px-4">Recipient</th>
                <th className="py-3.5 px-4">Subject</th>
                <th className="py-3.5 px-4">Delivery</th>
                <th className="py-3.5 px-5 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {emailLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-slate-500">
                    No approval or update emails have been sent yet.
                  </td>
                </tr>
              ) : (
                emailLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3.5 px-5 font-medium text-slate-900">{log.appName}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">{log.recipientEmail}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-700 truncate max-w-[260px]">
                      {log.subject}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      <span className={log.status === 'sent' ? 'text-emerald-700' : 'text-red-700'}>
                        {log.status === 'sent' ? 'Sent' : 'Failed'}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Inspect App Modal */}
      {inspectApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
              <div className="flex items-center gap-4 min-w-0">
                <AppIcon
                  name={inspectApp.name}
                  iconType={inspectApp.iconType}
                  iconPreset={inspectApp.iconPreset}
                  iconColor={inspectApp.iconColor}
                  iconUrl={inspectApp.iconUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-xl font-bold text-slate-900 truncate">
                    {inspectApp.name}
                  </h2>
                  <p className="text-xs text-slate-500 truncate">
                    {inspectApp.developerName} · {inspectEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectApp(null)}
                aria-label="Close inspection dialog"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4 max-h-[65vh] overflow-y-auto text-sm">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <AppStatusLabel status={inspectApp.status} />
                <span aria-hidden="true">·</span>
                <span>{inspectApp.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">v{inspectApp.version}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{inspectApp.sizeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{inspectApp.packageName}</span>
              </div>
              <p className="font-medium text-slate-900">{inspectApp.tagline}</p>
              <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                {inspectApp.description}
              </p>
              {inspectApp.releaseNotes && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500 mb-1">Release notes</p>
                  <p className="text-slate-700 whitespace-pre-line">{inspectApp.releaseNotes}</p>
                </div>
              )}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">APK file</p>
                  <p className="font-mono text-xs text-slate-800 truncate">{inspectApp.apkFileName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const href = inspectApp.apkUrl.startsWith('/api/apks/')
                      ? `${inspectApp.apkUrl}?name=${encodeURIComponent(inspectApp.apkFileName)}`
                      : inspectApp.apkUrl;
                    triggerFileDownload(href, inspectApp.apkFileName);
                  }}
                  className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Download APK to inspect
                </button>
              </div>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3">
              {inspectApp.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => openReviewDialog('reject', inspectApp)}
                  className="px-4 py-2 rounded-lg bg-white border border-slate-300 hover:bg-red-50 hover:text-red-700 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Request Changes
                </button>
              )}
              {inspectApp.status !== 'approved' && (
                <button
                  type="button"
                  onClick={() => openReviewDialog('approve', inspectApp)}
                  className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold cursor-pointer"
                >
                  Approve & Notify
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Confirmation Dialog for Approve / Reject + Gmail Send */}
      <ConfirmModal
        open={dialog !== null}
        title={
          dialog?.mode === 'approve'
            ? `Approve "${dialog.app.name}"?`
            : dialog?.mode === 'reject'
            ? `Request changes for "${dialog.app.name}"?`
            : `Send approval email for "${dialog?.app.name}"?`
        }
        description={
          dialog?.mode === 'approve'
            ? 'This changes the status from Pending to Approved and makes the APK downloadable by all signed-in users.'
            : dialog?.mode === 'reject'
            ? 'The developer will see your feedback note and can edit and resubmit the app.'
            : 'Confirm the recipient and message below before sending through Gmail.'
        }
        confirmLabel={
          dialog?.mode === 'approve'
            ? dialog.sendEmail && dialog.developerEmail
              ? 'Confirm, Approve & Send Gmail'
              : 'Confirm & Approve'
            : dialog?.mode === 'reject'
            ? dialog.sendEmail && dialog.developerEmail
              ? 'Confirm, Reject & Send Gmail'
              : 'Confirm & Request Changes'
            : 'Confirm & Send Gmail'
        }
        tone={dialog?.mode === 'reject' ? 'danger' : 'success'}
        busy={dialogBusy}
        confirmDisabled={
          !dialog ||
          dialog.loadingEmail ||
          ((dialog.sendEmail || dialog.mode === 'email-only') &&
            Boolean(dialog.developerEmail) &&
            !gmailConnected) ||
          (dialog.mode === 'email-only' && !dialog.developerEmail)
        }
        onConfirm={handleConfirmDialog}
        onCancel={() => {
          if (!dialogBusy) setDialog(null);
        }}
      >
        {dialog && (
          <div className="space-y-4">
            {dialog.mode === 'reject' && (
              <div>
                <label htmlFor="reject-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                  Reviewer feedback (shown to developer) *
                </label>
                <textarea
                  id="reject-reason"
                  rows={3}
                  value={dialog.reason}
                  onChange={(e) => {
                    const nextReason = e.target.value;
                    const updatedDraft = buildRejectionEmailDraft(
                      dialog.app.name,
                      dialog.app.version,
                      dialog.app.developerName,
                      nextReason
                    );
                    setDialog((prev) =>
                      prev ? { ...prev, reason: nextReason, body: updatedDraft.body } : prev
                    );
                  }}
                  placeholder="Describe what needs to be fixed before approval..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            )}

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              {dialog.loadingEmail ? (
                <p className="text-xs text-slate-500">Looking up developer Gmail address...</p>
              ) : !dialog.developerEmail ? (
                <p className="text-xs text-slate-600">
                  No developer email address was found for this account.
                </p>
              ) : (
                <>
                  {dialog.mode !== 'email-only' && (
                    <label className="flex items-start gap-2.5 text-sm font-medium text-slate-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dialog.sendEmail}
                        onChange={(e) =>
                          setDialog((prev) => (prev ? { ...prev, sendEmail: e.target.checked } : prev))
                        }
                        className="mt-0.5 w-4 h-4 rounded accent-[#1D4ED8]"
                      />
                      <span>
                        Send email via Gmail to{' '}
                        <span className="font-mono text-xs text-slate-700">
                          {dialog.developerEmail}
                        </span>
                      </span>
                    </label>
                  )}

                  {(dialog.sendEmail || dialog.mode === 'email-only') && (
                    <>
                      {!gmailConnected && (
                        <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                          <span>Connect Gmail first so this email can be sent on your behalf.</span>
                          <button
                            type="button"
                            onClick={handleConnectGmailClick}
                            disabled={connectingGmail}
                            className="px-3 py-1.5 rounded-md bg-[#1D4ED8] text-white font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                          >
                            {connectingGmail ? 'Connecting...' : 'Connect Gmail'}
                          </button>
                        </div>
                      )}
                      <div>
                        <label htmlFor="mail-to" className="block text-xs font-medium text-slate-600 mb-1">
                          To
                        </label>
                        <input
                          id="mail-to"
                          type="text"
                          readOnly
                          value={dialog.developerEmail}
                          className="w-full h-9 px-3 rounded-lg bg-white border border-slate-200 font-mono text-xs text-slate-700"
                        />
                      </div>
                      <div>
                        <label htmlFor="mail-subject" className="block text-xs font-medium text-slate-600 mb-1">
                          Subject
                        </label>
                        <input
                          id="mail-subject"
                          type="text"
                          value={dialog.subject}
                          onChange={(e) =>
                            setDialog((prev) => (prev ? { ...prev, subject: e.target.value } : prev))
                          }
                          className="w-full h-9 px-3 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                      <div>
                        <label htmlFor="mail-body" className="block text-xs font-medium text-slate-600 mb-1">
                          Message preview
                        </label>
                        <textarea
                          id="mail-body"
                          rows={6}
                          value={dialog.body}
                          onChange={(e) =>
                            setDialog((prev) => (prev ? { ...prev, body: e.target.value } : prev))
                          }
                          className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 leading-relaxed focus:outline-none focus:border-[#1D4ED8]"
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {dialogError && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {dialogError}
              </div>
            )}
          </div>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={deleteTarget !== null}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This permanently deletes the app listing from Emmanuel Tech. This action cannot be undone."
        confirmLabel="Delete App"
        tone="danger"
        busy={deleting}
        onConfirm={handleDeleteApp}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
