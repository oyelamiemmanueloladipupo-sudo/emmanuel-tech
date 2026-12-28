import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileArchive,
  ImagePlus,
  Link2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { AppIcon } from './AppIcon';
import { BANNER_PRESETS, ICON_COLORS, ICON_PRESETS } from '../lib/assets';
import { extractFriendlyError } from '../lib/firebase';
import {
  adminUpdateAppFull,
  createApp,
  getAppById,
  updateAppDeveloper,
  uploadApkFile,
  uploadIconFile,
  validateAppForm,
} from '../lib/storeService';
import {
  CATEGORIES,
  LIMITS,
  type AppCategory,
  type AppFormValues,
  type PageRoute,
  type StoreApp,
  type UserProfile,
} from '../types';

interface AppFormPageProps {
  mode: 'developer' | 'admin';
  editAppId?: string;
  profile: UserProfile;
  onNavigate: (route: PageRoute) => void;
  onSaved: (message: string, target: PageRoute) => void;
}

function createInitialValues(profile: UserProfile, isAdmin: boolean): AppFormValues {
  return {
    name: '',
    packageName: '',
    tagline: '',
    description: '',
    releaseNotes: '',
    category: 'Apps',
    version: '1.0.0',
    minAndroid: 'Android 9.0+',
    sizeLabel: '',
    sizeBytes: 0,
    apkUrl: '',
    apkFileName: '',
    iconType: 'preset',
    iconPreset: 'rocket',
    iconColor: isAdmin ? 'cobalt' : 'emerald',
    iconUrl: '',
    bannerUrl: '',
    developerName: profile.studioName || profile.username,
    featured: false,
    isOfficial: isAdmin,
  };
}

function fromStoreApp(app: StoreApp): AppFormValues {
  return {
    name: app.name,
    packageName: app.packageName,
    tagline: app.tagline,
    description: app.description,
    releaseNotes: app.releaseNotes,
    category: app.category,
    version: app.version,
    minAndroid: app.minAndroid,
    sizeLabel: app.sizeLabel,
    sizeBytes: app.sizeBytes,
    apkUrl: app.apkUrl,
    apkFileName: app.apkFileName,
    iconType: app.iconType,
    iconPreset: app.iconPreset,
    iconColor: app.iconColor,
    iconUrl: app.iconUrl,
    bannerUrl: app.bannerUrl,
    developerName: app.developerName,
    featured: app.featured,
    isOfficial: app.isOfficial,
  };
}

export function AppFormPage({ mode, editAppId, profile, onNavigate, onSaved }: AppFormPageProps) {
  const isAdmin = mode === 'admin' && profile.role === 'admin';
  const isEditing = Boolean(editAppId);

  const [values, setValues] = useState<AppFormValues>(() => createInitialValues(profile, isAdmin));
  const [apkSource, setApkSource] = useState<'upload' | 'url'>('upload');
  const [loadingExisting, setLoadingExisting] = useState(isEditing);
  const [uploadingApk, setUploadingApk] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingApp, setExistingApp] = useState<StoreApp | null>(null);

  useEffect(() => {
    if (!editAppId) {
      setValues(createInitialValues(profile, isAdmin));
      setExistingApp(null);
      setLoadingExisting(false);
      return;
    }
    let active = true;
    setLoadingExisting(true);
    setError(null);
    getAppById(editAppId)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setError('The requested app listing could not be found.');
          return;
        }
        setExistingApp(found);
        setValues(fromStoreApp(found));
        setApkSource(found.apkUrl.startsWith('https://') ? 'url' : 'upload');
      })
      .catch((err) => {
        if (active) setError(extractFriendlyError(err, 'Could not load app details.'));
      })
      .finally(() => {
        if (active) setLoadingExisting(false);
      });
    return () => {
      active = false;
    };
  }, [editAppId, isAdmin, profile]);

  const setField = <K extends keyof AppFormValues>(key: K, value: AppFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const handleApkFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingApk(true);
    try {
      const uploaded = await uploadApkFile(file);
      setValues((prev) => ({
        ...prev,
        apkUrl: uploaded.url,
        apkFileName: uploaded.fileName,
        sizeBytes: uploaded.sizeBytes,
        sizeLabel: uploaded.sizeLabel,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'APK upload failed.');
    } finally {
      setUploadingApk(false);
    }
  };

  const handleIconFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingIcon(true);
    try {
      const url = await uploadIconFile(file);
      setValues((prev) => ({ ...prev, iconType: 'url', iconUrl: url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Icon upload failed.');
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleBannerFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploadingBanner(true);
    try {
      const url = await uploadIconFile(file);
      setField('bannerUrl', url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cover image upload failed.');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (profile.status === 'suspended' && !isAdmin) {
      setError('Suspended accounts cannot submit or edit apps.');
      return;
    }

    const prepared: AppFormValues = {
      ...values,
      apkFileName:
        values.apkFileName.trim() ||
        (values.name.trim()
          ? `${values.name.trim().replace(/[^a-zA-Z0-9._-]/g, '_')}-${values.version.trim() || '1.0'}.apk`
          : ''),
      sizeLabel: values.sizeLabel.trim() || (apkSource === 'url' ? 'External APK' : 'APK'),
    };

    const validationError = validateAppForm(prepared);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (isEditing && editAppId) {
        if (isAdmin) {
          await adminUpdateAppFull(editAppId, prepared);
          onSaved(`"${prepared.name.trim()}" updated successfully.`, { name: 'admin-queue' });
        } else {
          await updateAppDeveloper(editAppId, profile, prepared);
          onSaved(`"${prepared.name.trim()}" resubmitted for admin review.`, { name: 'developer-hub' });
        }
      } else {
        const created = await createApp(profile, prepared, isAdmin);
        if (isAdmin) {
          onSaved(`"${created.name}" is now live on Emmanuel Tech!`, {
            name: 'app-detail',
            appId: created.id,
          });
        } else {
          onSaved(
            `"${created.name}" submitted! Status is Pending Review — you will receive a Gmail notice once approved.`,
            { name: 'developer-hub' }
          );
        }
      }
    } catch (err) {
      setError(extractFriendlyError(err, 'Could not save app listing.'));
    } finally {
      setSubmitting(false);
    }
  };

  const backRoute: PageRoute = isAdmin ? { name: 'admin-queue' } : { name: 'developer-hub' };

  if (loadingExisting) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="h-96 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate(backRoute)}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        {isAdmin ? 'Back to Review Queue' : 'Back to Developer Hub'}
      </button>

      <div className="border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2 text-sm font-semibold mb-1">
          {isAdmin ? (
            <span className="inline-flex items-center gap-1.5 text-[#1D4ED8]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              Direct Owner Publish
            </span>
          ) : (
            <span className="text-[#059669]">Developer Submission</span>
          )}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          {isEditing
            ? `Edit ${existingApp?.name ?? 'app'}`
            : isAdmin
            ? 'Publish an APK directly'
            : 'Submit an app for review'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-2xl">
          {isAdmin
            ? isEditing
              ? 'Update listing details, upload a newer APK build, or adjust storefront placement.'
              : 'As the store owner, apps published here go live immediately without waiting in the review queue.'
            : 'Your submission starts with Pending Review status. Once the Emmanuel Tech admin approves it, it goes live and an email notice is sent to your Gmail.'}
        </p>
      </div>

      {existingApp?.reviewNote && !isAdmin && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
          <span className="font-semibold">Admin feedback:</span> {existingApp.reviewNote}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-8 items-start">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic details */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <h2 className="font-display text-lg font-bold text-slate-900">App information</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="app-name" className="block text-sm font-medium text-slate-700 mb-1.5">
                  App name *
                </label>
                <input
                  id="app-name"
                  type="text"
                  required
                  value={values.name}
                  onChange={(e) => setField('name', e.target.value)}
                  maxLength={LIMITS.appNameMax}
                  placeholder="e.g. Pulse Notes"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="app-pkg" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Android package ID *
                </label>
                <input
                  id="app-pkg"
                  type="text"
                  required
                  value={values.packageName}
                  onChange={(e) => setField('packageName', e.target.value)}
                  maxLength={LIMITS.packageNameMax}
                  placeholder="com.yourstudio.myapp"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="app-cat" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Category *
                </label>
                <select
                  id="app-cat"
                  value={values.category}
                  onChange={(e) => setField('category', e.target.value as AppCategory)}
                  className="w-full h-11 px-3 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-[#1D4ED8]"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="app-devname" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Publisher display name *
                </label>
                <input
                  id="app-devname"
                  type="text"
                  required
                  value={values.developerName}
                  onChange={(e) => setField('developerName', e.target.value)}
                  maxLength={LIMITS.developerNameMax}
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="app-version" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Version *
                </label>
                <input
                  id="app-version"
                  type="text"
                  required
                  value={values.version}
                  onChange={(e) => setField('version', e.target.value)}
                  maxLength={LIMITS.versionMax}
                  placeholder="1.0.0"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="app-android" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Minimum Android
                </label>
                <input
                  id="app-android"
                  type="text"
                  value={values.minAndroid}
                  onChange={(e) => setField('minAndroid', e.target.value)}
                  maxLength={LIMITS.minAndroidMax}
                  placeholder="Android 9.0+"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label htmlFor="app-size" className="block text-sm font-medium text-slate-700 mb-1.5">
                  File size label
                </label>
                <input
                  id="app-size"
                  type="text"
                  value={values.sizeLabel}
                  onChange={(e) => setField('sizeLabel', e.target.value)}
                  maxLength={LIMITS.sizeLabelMax}
                  placeholder="Auto-filled on upload"
                  className="w-full h-11 px-3.5 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="app-tagline" className="block text-sm font-medium text-slate-700 mb-1.5">
                Short tagline *
              </label>
              <input
                id="app-tagline"
                type="text"
                required
                value={values.tagline}
                onChange={(e) => setField('tagline', e.target.value)}
                maxLength={LIMITS.taglineMax}
                placeholder="One crisp sentence shown on the store card"
                className="w-full h-11 px-3.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="app-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
                Full description *
              </label>
              <textarea
                id="app-desc"
                rows={5}
                required
                value={values.description}
                onChange={(e) => setField('description', e.target.value)}
                maxLength={LIMITS.descriptionMax}
                placeholder="Explain what your app does, key features, and permissions users should know about."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="app-notes" className="block text-sm font-medium text-slate-700 mb-1.5">
                Release notes <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <textarea
                id="app-notes"
                rows={2}
                value={values.releaseNotes}
                onChange={(e) => setField('releaseNotes', e.target.value)}
                maxLength={LIMITS.releaseNotesMax}
                placeholder="What is new in this version?"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </section>

          {/* APK package */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900">APK file *</h2>
              <div className="inline-flex p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setApkSource('upload')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                    apkSource === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  Upload .apk
                </button>
                <button
                  type="button"
                  onClick={() => setApkSource('url')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                    apkSource === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Direct HTTPS URL
                </button>
              </div>
            </div>

            {apkSource === 'upload' ? (
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-slate-300 hover:border-[#1D4ED8] bg-slate-50/60 hover:bg-blue-50/30 transition-colors cursor-pointer text-center">
                  <FileArchive className="w-7 h-7 text-[#1D4ED8]" aria-hidden="true" />
                  <span className="text-sm font-semibold text-slate-900">
                    {uploadingApk ? 'Uploading and verifying APK...' : 'Choose an Android .apk file'}
                  </span>
                  <span className="text-xs text-slate-500">
                    Valid .apk archive up to 80 MB. For permanent multi-restart hosting or larger files, use a direct HTTPS URL.
                  </span>
                  <input
                    type="file"
                    accept=".apk,application/vnd.android.package-archive"
                    onChange={handleApkFileChange}
                    disabled={uploadingApk}
                    className="sr-only"
                  />
                </label>

                {values.apkUrl && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span className="font-mono truncate">{values.apkFileName}</span>
                    </div>
                    <span className="font-mono tabular-nums shrink-0">{values.sizeLabel}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="apk-url" className="block text-sm font-medium text-slate-700 mb-1.5">
                    HTTPS download link *
                  </label>
                  <input
                    id="apk-url"
                    type="url"
                    value={values.apkUrl}
                    onChange={(e) => setField('apkUrl', e.target.value)}
                    maxLength={LIMITS.urlMax}
                    placeholder="https://github.com/yourstudio/app/releases/download/v1.0/app.apk"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="apk-filename" className="block text-sm font-medium text-slate-700 mb-1.5">
                    File name shown to users
                  </label>
                  <input
                    id="apk-filename"
                    type="text"
                    value={values.apkFileName}
                    onChange={(e) => setField('apkFileName', e.target.value)}
                    maxLength={LIMITS.apkFileNameMax}
                    placeholder="MyApp-1.0.0.apk"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Icon & Banner */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-900">App icon & artwork</h2>
              <div className="inline-flex p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setField('iconType', 'preset')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    values.iconType === 'preset' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Color icon preset
                </button>
                <button
                  type="button"
                  onClick={() => setField('iconType', 'url')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    values.iconType === 'url' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Upload / Image URL
                </button>
              </div>
            </div>

            {values.iconType === 'preset' ? (
              <div className="space-y-4">
                <div>
                  <span className="block text-xs font-medium text-slate-600 mb-2">Symbol</span>
                  <div className="flex flex-wrap gap-2">
                    {ICON_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setField('iconPreset', preset.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                          values.iconPreset === preset.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-600 mb-2">Color</span>
                  <div className="flex flex-wrap gap-2.5">
                    {ICON_COLORS.map((color) => (
                      <button
                        key={color.id}
                        type="button"
                        onClick={() => setField('iconColor', color.id)}
                        aria-label={color.label}
                        className={`w-8 h-8 rounded-full ${color.bg} cursor-pointer transition-transform ${
                          values.iconColor === color.id
                            ? 'ring-2 ring-offset-2 ring-slate-900 scale-105'
                            : 'hover:scale-105'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <label className="px-4 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0">
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  {uploadingIcon ? 'Uploading...' : 'Upload PNG/JPG'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleIconFileChange}
                    disabled={uploadingIcon}
                    className="sr-only"
                  />
                </label>
                <input
                  type="text"
                  value={values.iconUrl}
                  onChange={(e) => setField('iconUrl', e.target.value)}
                  maxLength={LIMITS.urlMax}
                  placeholder="Or paste an HTTPS icon URL"
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            )}

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-600">
                  Cover banner <span className="text-slate-400">(optional)</span>
                </span>
                <label className="text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer">
                  {uploadingBanner ? 'Uploading...' : 'Upload custom banner'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleBannerFileChange}
                    disabled={uploadingBanner}
                    className="sr-only"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {BANNER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setField('bannerUrl', preset.url)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                      values.bannerUrl === preset.url
                        ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {isAdmin && (
            <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <h2 className="font-display text-lg font-bold text-slate-900">Owner options</h2>
              <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={values.isOfficial}
                  onChange={(e) => setField('isOfficial', e.target.checked)}
                  className="w-4 h-4 rounded accent-[#1D4ED8]"
                />
                <span>Mark as Official Emmanuel Tech App</span>
              </label>
              <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={values.featured}
                  onChange={(e) => setField('featured', e.target.checked)}
                  className="w-4 h-4 rounded accent-[#1D4ED8]"
                />
                <span>Pin to top of the storefront catalog (Featured)</span>
              </label>
            </section>
          )}

          {error && (
            <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate(backRoute)}
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-white border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingApk || uploadingIcon || uploadingBanner}
              className={`px-6 py-2.5 rounded-lg text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                isAdmin ? 'bg-[#1D4ED8] hover:bg-[#1E40AF]' : 'bg-[#059669] hover:bg-[#047857]'
              }`}
            >
              {submitting
                ? 'Saving...'
                : isEditing
                ? isAdmin
                  ? 'Save Changes'
                  : 'Save & Resubmit'
                : isAdmin
                ? 'Publish Live Now'
                : 'Submit for Review'}
            </button>
          </div>
        </form>

        {/* Live Store Card Preview */}
        <aside className="lg:sticky lg:top-24 space-y-3">
          <p className="text-xs font-semibold text-slate-500">Live store card preview</p>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-start gap-4">
              <AppIcon
                name={values.name || 'App'}
                iconType={values.iconType}
                iconPreset={values.iconPreset}
                iconColor={values.iconColor}
                iconUrl={values.iconUrl}
                size="md"
              />
              <div className="min-w-0 flex-1 pt-0.5">
                <h3 className="font-display text-base font-bold text-slate-900 truncate">
                  {values.name.trim() || 'Your App Name'}
                </h3>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {values.developerName.trim() || profile.username}
                  {isAdmin && values.isOfficial ? ' · Official' : ''}
                </p>
                <div className="text-xs text-slate-500 mt-1 tabular-nums truncate">
                  {values.category} · v{values.version || '1.0.0'} · {values.sizeLabel || 'APK'}
                </div>
              </div>
            </div>
            <p className="mt-4 text-sm text-slate-600 leading-relaxed line-clamp-2 min-h-[2.75rem]">
              {values.tagline.trim() || 'Your short tagline will appear here on the storefront.'}
            </p>
            <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {isAdmin ? 'Status: Approved' : 'Status: Pending Review'}
              </span>
              <span className="px-3.5 py-1.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold">
                Get
              </span>
            </div>
          </div>

          {values.bannerUrl && (
            <div className="aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={values.bannerUrl}
                alt="Selected banner preview"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
