import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Pencil,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react';
import { AppIcon } from '../components/AppIcon';
import { AppStatusLabel } from '../components/StatusLabel';
import { ConfirmModal } from '../components/ConfirmModal';
import { extractFriendlyError } from '../lib/firebase';
import {
  deleteAppReview,
  getAppById,
  listAppReviews,
  recordAppDownload,
  submitAppReview,
} from '../lib/storeService';
import {
  LIMITS,
  formatCount,
  formatDate,
  formatRating,
  type AppReview,
  type PageRoute,
  type StoreApp,
  type UserProfile,
} from '../types';

interface AppDetailPageProps {
  appId: string;
  profile: UserProfile;
  onNavigate: (route: PageRoute) => void;
  onCatalogChanged: () => void;
}

export function triggerFileDownload(href: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.rel = 'noopener noreferrer';
  if (href.startsWith('/')) {
    anchor.download = fileName;
  } else {
    anchor.target = '_blank';
  }
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export function AppDetailPage({
  appId,
  profile,
  onNavigate,
  onCatalogChanged,
}: AppDetailPageProps) {
  const [app, setApp] = useState<StoreApp | null>(null);
  const [reviews, setReviews] = useState<AppReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerBroken, setBannerBroken] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewToDelete, setReviewToDelete] = useState<AppReview | null>(null);

  const isAdmin = profile.role === 'admin';
  const isSuspended = profile.status === 'suspended';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setBannerBroken(false);
    try {
      const found = await getAppById(appId);
      setApp(found);
      if (found && found.status === 'approved') {
        const loadedReviews = await listAppReviews(appId);
        setReviews(loadedReviews);
        const mine = loadedReviews.find((r) => r.userId === profile.uid);
        if (mine) {
          setRatingInput(mine.rating);
          setCommentInput(mine.comment);
        }
      } else {
        setReviews([]);
      }
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not load this app.'));
    } finally {
      setLoading(false);
    }
  }, [appId, profile.uid]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleDownload = async () => {
    if (!app) return;
    setDownloading(true);
    setDownloadNotice(null);
    try {
      if (isSuspended && app.status === 'approved') {
        throw new Error('Your account is currently suspended from downloading apps.');
      }
      const href = await recordAppDownload(profile.uid, app);
      triggerFileDownload(href, app.apkFileName);
      setDownloadNotice(`Download started for ${app.apkFileName}.`);
      if (app.status === 'approved') {
        setApp((prev) => (prev ? { ...prev, downloadCount: prev.downloadCount + 1 } : prev));
        onCatalogChanged();
      }
    } catch (err) {
      setDownloadNotice(extractFriendlyError(err, 'Could not start download.'));
    } finally {
      setDownloading(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!app || app.status !== 'approved') return;
    setSavingReview(true);
    setReviewError(null);
    try {
      await submitAppReview(app, profile, ratingInput, commentInput);
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setReviewError(extractFriendlyError(err, 'Could not post review.'));
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!app || !reviewToDelete) return;
    setSavingReview(true);
    try {
      await deleteAppReview(app, reviewToDelete.userId);
      setReviewToDelete(null);
      if (reviewToDelete.userId === profile.uid) {
        setCommentInput('');
        setRatingInput(5);
      }
      await loadData();
      onCatalogChanged();
    } catch (err) {
      setReviewError(extractFriendlyError(err, 'Could not delete review.'));
    } finally {
      setSavingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <div className="animate-pulse space-y-6">
          <div className="h-5 bg-slate-200 rounded w-40" />
          <div className="h-72 bg-slate-200 rounded-3xl" />
          <div className="h-32 bg-slate-200 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-10">
          <h1 className="font-display text-xl font-bold text-slate-900">
            {error ? 'Unable to load app' : 'App not found'}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {error || 'This listing may have been removed or is not yet approved.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'store' })}
            className="mt-6 px-5 py-2.5 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
          >
            Back to Store
          </button>
        </div>
      </div>
    );
  }

  const canDeveloperEdit = app.developerId === profile.uid && app.status !== 'approved' && !isSuspended;
  const myReview = reviews.find((r) => r.userId === profile.uid);
  const isExternalApk = app.apkUrl.startsWith('https://');

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
      {/* Breadcrumb */}
      <button
        type="button"
        onClick={() => onNavigate({ name: 'store' })}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Back to Store
      </button>

      {/* Optional banner */}
      {app.bannerUrl && !bannerBroken && (
        <div className="aspect-[21/9] max-h-[340px] w-full rounded-3xl overflow-hidden border border-slate-200 bg-slate-100">
          <img
            src={app.bannerUrl}
            alt={`${app.name} showcase banner`}
            referrerPolicy="no-referrer"
            onError={() => setBannerBroken(true)}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Main 2-column detail layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-10 items-start">
        {/* Left details */}
        <div className="space-y-10 min-w-0">
          <div className="flex flex-col sm:flex-row items-start gap-6">
            <AppIcon
              name={app.name}
              iconType={app.iconType}
              iconPreset={app.iconPreset}
              iconColor={app.iconColor}
              iconUrl={app.iconUrl}
              size="xl"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight break-words">
                  {app.name}
                </h1>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span className="font-semibold text-[#1D4ED8]">{app.developerName}</span>
                {app.isOfficial && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-emerald-700 font-medium">Official Emmanuel Tech App</span>
                  </>
                )}
                {app.featured && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-[#EA580C] font-medium">Featured</span>
                  </>
                )}
              </div>
              <p className="mt-2.5 text-base text-slate-700 leading-relaxed">{app.tagline}</p>

              {/* Unboxed metrics row */}
              <dl className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-3 pt-5 border-t border-slate-200 text-sm tabular-nums">
                <div>
                  <dt className="text-xs text-slate-500">Rating</dt>
                  <dd className="font-semibold text-slate-900 flex items-center gap-1 mt-0.5">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" aria-hidden="true" />
                    {formatRating(app)}
                    {app.ratingCount > 0 && (
                      <span className="text-xs font-normal text-slate-500">({app.ratingCount})</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Downloads</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{formatCount(app.downloadCount)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Category</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{app.category}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Version</dt>
                  <dd className="font-mono font-semibold text-slate-900 mt-0.5">{app.version}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Requires</dt>
                  <dd className="font-semibold text-slate-900 mt-0.5">{app.minAndroid}</dd>
                </div>
              </dl>
            </div>
          </div>

          {app.status !== 'approved' && (
            <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
              <AppStatusLabel status={app.status} />
              <p className="text-sm text-slate-700 leading-relaxed">
                {app.status === 'pending'
                  ? 'This app is currently awaiting admin review and is not visible to other users yet.'
                  : 'This app needs changes before it can be published.'}
              </p>
              {app.reviewNote && (
                <p className="text-sm text-slate-800 pt-1">
                  <span className="font-semibold">Reviewer note:</span> {app.reviewNote}
                </p>
              )}
            </div>
          )}

          {/* About */}
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold text-slate-900">About this app</h2>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed whitespace-pre-line">
              {app.description}
            </p>
          </section>

          {/* What's new */}
          {app.releaseNotes && (
            <section className="space-y-3 pt-6 border-t border-slate-200">
              <h2 className="font-display text-xl font-bold text-slate-900">What's new</h2>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {app.releaseNotes}
              </p>
            </section>
          )}

          {/* Reviews */}
          {app.status === 'approved' && (
            <section className="space-y-6 pt-8 border-t border-slate-200">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">Ratings & reviews</h2>
                <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
                  {reviews.length === 0
                    ? 'No written reviews yet.'
                    : `${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'} · Average ${formatRating(app)} / 5`}
                </p>
              </div>

              {!isSuspended && (
                <form
                  onSubmit={handleReviewSubmit}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-900">
                      {myReview ? 'Update your review' : 'Rate this app'}
                    </span>
                    <div className="flex items-center gap-1" role="radiogroup" aria-label="Star rating">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatingInput(star)}
                          aria-label={`${star} star${star > 1 ? 's' : ''}`}
                          aria-checked={ratingInput === star}
                          role="radio"
                          className="p-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded"
                        >
                          <Star
                            className={`w-5 h-5 ${
                              star <= ratingInput
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    maxLength={LIMITS.reviewCommentMax}
                    placeholder="Share your experience with this app..."
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 resize-y"
                  />
                  {reviewError && <p className="text-xs text-red-600">{reviewError}</p>}
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-400 tabular-nums">
                      {commentInput.length}/{LIMITS.reviewCommentMax}
                    </span>
                    <button
                      type="submit"
                      disabled={savingReview}
                      className="px-4 py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {savingReview ? 'Saving...' : myReview ? 'Update Review' : 'Post Review'}
                    </button>
                  </div>
                </form>
              )}

              {reviews.length > 0 && (
                <ul className="divide-y divide-slate-200">
                  {reviews.map((rev) => (
                    <li key={rev.userId} className="py-5 first:pt-0">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-semibold text-slate-900">{rev.username}</span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5" aria-label={`${rev.rating} out of 5 stars`}>
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= rev.rating ? 'text-amber-500 fill-amber-500' : 'text-slate-200'
                                  }`}
                                />
                              ))}
                            </span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="text-xs text-slate-500">{formatDate(rev.updatedAt)}</span>
                          </div>
                          <p className="mt-2 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {rev.comment}
                          </p>
                        </div>
                        {(rev.userId === profile.uid || isAdmin) && (
                          <button
                            type="button"
                            onClick={() => setReviewToDelete(rev)}
                            aria-label="Delete review"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>

        {/* Right sticky download module */}
        <aside className="lg:sticky lg:top-24 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <AppStatusLabel status={app.status} />
            <span className="font-mono text-xs text-slate-500 tabular-nums">{app.sizeLabel}</span>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="w-full h-12 px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {isExternalApk ? (
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{downloading ? 'Preparing download...' : 'Download APK'}</span>
          </button>

          {downloadNotice && (
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
              {downloadNotice}
            </p>
          )}

          <dl className="space-y-3 pt-4 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Package ID</dt>
              <dd className="font-mono text-slate-800 truncate max-w-[190px]" title={app.packageName}>
                {app.packageName}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">File name</dt>
              <dd className="font-mono text-slate-800 truncate max-w-[190px]" title={app.apkFileName}>
                {app.apkFileName}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Version</dt>
              <dd className="font-mono text-slate-800 tabular-nums">{app.version}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Android</dt>
              <dd className="text-slate-800">{app.minAndroid}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-500">Updated</dt>
              <dd className="text-slate-800">{formatDate(app.updatedAt)}</dd>
            </div>
          </dl>

          {app.status === 'approved' && (
            <div className="pt-4 border-t border-slate-100 flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" aria-hidden="true" />
              <span>Reviewed and approved by Emmanuel Tech administration.</span>
            </div>
          )}

          {(isAdmin || canDeveloperEdit) && (
            <div className="pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    isAdmin
                      ? { name: 'admin-publish', editAppId: app.id }
                      : { name: 'submit-app', editAppId: app.id }
                  )
                }
                className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                {isAdmin ? 'Edit listing as Admin' : 'Edit & resubmit'}
              </button>
            </div>
          )}
        </aside>
      </div>

      <ConfirmModal
        open={reviewToDelete !== null}
        title="Delete this review?"
        description="This removes the rating and comment permanently from this app listing."
        confirmLabel="Delete Review"
        tone="danger"
        busy={savingReview}
        onConfirm={handleDeleteReview}
        onCancel={() => setReviewToDelete(null)}
      />
    </div>
  );
}
