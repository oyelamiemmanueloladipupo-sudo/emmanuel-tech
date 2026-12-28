import { useCallback, useEffect, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { AppIcon } from '../components/AppIcon';
import { ConfirmModal } from '../components/ConfirmModal';
import { triggerFileDownload } from './AppDetailPage';
import { extractFriendlyError } from '../lib/firebase';
import { listUserDownloads, removeUserDownload } from '../lib/storeService';
import { formatDate, type DownloadReceipt, type PageRoute, type UserProfile } from '../types';

interface DownloadsPageProps {
  profile: UserProfile;
  onNavigate: (route: PageRoute) => void;
}

export function DownloadsPage({ profile, onNavigate }: DownloadsPageProps) {
  const [items, setItems] = useState<DownloadReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toRemove, setToRemove] = useState<DownloadReceipt | null>(null);
  const [removing, setRemoving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listUserDownloads(profile.uid);
      setItems(data);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not load your downloads.'));
    } finally {
      setLoading(false);
    }
  }, [profile.uid]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRemove = async () => {
    if (!toRemove) return;
    setRemoving(true);
    try {
      await removeUserDownload(profile.uid, toRemove.appId);
      setItems((prev) => prev.filter((i) => i.appId !== toRemove.appId));
      setToRemove(null);
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not remove item.'));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-8">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-sm font-semibold text-[#1D4ED8] mb-1">Welcome, {profile.username}</p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">My Downloads</h1>
        <p className="mt-1 text-sm text-slate-600">
          Apps you have downloaded from Emmanuel Tech are saved here for quick access.
        </p>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      )}

      {!loading && items.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-4">
            <Download className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-bold text-slate-900">No downloads yet</h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Browse the store and download any approved APK app to see it recorded here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'store' })}
            className="mt-6 px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold cursor-pointer"
          >
            Browse Store
          </button>
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-200 overflow-hidden">
          {items.map((item) => {
            const href = item.apkUrl.startsWith('/api/apks/')
              ? `${item.apkUrl}?name=${encodeURIComponent(item.apkFileName)}`
              : item.apkUrl;
            return (
              <div
                key={item.appId}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'app-detail', appId: item.appId })}
                  className="flex items-center gap-4 text-left min-w-0 cursor-pointer"
                >
                  <AppIcon
                    name={item.appName}
                    iconType={item.iconType}
                    iconPreset={item.iconPreset}
                    iconColor={item.iconColor}
                    iconUrl={item.iconUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-slate-900 truncate hover:text-[#1D4ED8]">
                      {item.appName}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mt-0.5 tabular-nums">
                      <span>{item.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">v{item.version}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.sizeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Last downloaded {formatDate(item.lastDownloadedAt)}</span>
                      {item.downloadTimes > 1 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{item.downloadTimes} times</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => triggerFileDownload(href, item.apkFileName)}
                    className="px-3.5 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Download Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setToRemove(item)}
                    aria-label={`Remove ${item.appName} from history`}
                    className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={toRemove !== null}
        title={`Remove "${toRemove?.appName}" from history?`}
        description="This only clears the entry from your personal download list."
        confirmLabel="Remove"
        tone="danger"
        busy={removing}
        onConfirm={handleRemove}
        onCancel={() => setToRemove(null)}
      />
    </div>
  );
}
