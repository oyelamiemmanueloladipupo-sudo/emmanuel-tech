import { useMemo, useState } from 'react';
import { ArrowRight, Download, PackageOpen, Search, Star, X } from 'lucide-react';
import { BRAND_ASSETS, CURATED_COLLECTIONS } from '../lib/assets';
import { AppIcon } from '../components/AppIcon';
import {
  CATEGORIES,
  formatCount,
  formatRating,
  type AppCategory,
  type PageRoute,
  type StoreApp,
  type UserProfile,
} from '../types';

interface StorefrontPageProps {
  profile: UserProfile;
  apps: StoreApp[];
  loading: boolean;
  error: string | null;
  canSeedSamples: boolean;
  seeding: boolean;
  onRetry: () => void;
  onSeedSamples: () => void;
  onNavigate: (route: PageRoute) => void;
}

type SortKey = 'newest' | 'downloads' | 'rating';

export function StorefrontPage({
  profile,
  apps,
  loading,
  error,
  canSeedSamples,
  seeding,
  onRetry,
  onSeedSamples,
  onNavigate,
}: StorefrontPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | AppCategory>('All');
  const [sortBy, setSortBy] = useState<SortKey>('newest');

  const isAdmin = profile.role === 'admin';
  const isDeveloper = profile.accountType === 'developer';
  const roleLabel = isAdmin ? 'Store Owner' : isDeveloper ? 'Developer Account' : 'Member Account';

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = apps.filter((app) => {
      if (selectedCategory !== 'All' && app.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.tagline.toLowerCase().includes(q) ||
        app.developerName.toLowerCase().includes(q) ||
        app.category.toLowerCase().includes(q) ||
        app.packageName.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'downloads') {
      return [...list].sort((a, b) => b.downloadCount - a.downloadCount);
    }
    if (sortBy === 'rating') {
      const score = (a: StoreApp) => (a.ratingCount > 0 ? a.ratingSum / a.ratingCount : 0);
      return [...list].sort((a, b) => score(b) - score(a) || b.ratingCount - a.ratingCount);
    }
    return [...list].sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
  }, [apps, searchQuery, selectedCategory, sortBy]);

  const jumpToCategory = (category: AppCategory) => {
    setSelectedCategory(category);
    document.getElementById('app-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const heroCta = isAdmin
    ? { label: 'Publish New App', onClick: () => onNavigate({ name: 'admin-publish' }) }
    : isDeveloper
    ? { label: 'Submit Your App', onClick: () => onNavigate({ name: 'submit-app' }) }
    : {
        label: 'Browse Catalog',
        onClick: () =>
          document.getElementById('app-catalog')?.scrollIntoView({ behavior: 'smooth' }),
      };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-14">
      {/* 1. Welcome & Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 mb-3">
            <span className="font-semibold text-[#1D4ED8]">Welcome, {profile.username}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span>{roleLabel}</span>
          </div>

          <h1 className="font-display text-[clamp(2.1rem,3.6vw,3.25rem)] font-bold leading-[1.1] tracking-tight text-slate-900 [text-wrap:balance]">
            Discover colorful, reviewed Android apps
          </h1>
          <p className="mt-3.5 text-base text-slate-600 leading-relaxed max-w-xl">
            Every APK listed on Emmanuel Tech is checked before publishing. Find utilities, games,
            and creative tools ready for direct download.
          </p>

          <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-xl">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search apps, games, or developers..."
                aria-label="Search apps"
                className="w-full h-11 pl-10 pr-9 rounded-xl bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={heroCta.onClick}
              className="h-11 px-5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {heroCta.label}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[240px] lg:min-h-[340px] rounded-3xl overflow-hidden border border-slate-200 bg-white">
            <img
              src={BRAND_ASSETS.heroBanner}
              alt="Featured Android smartphones on Emmanuel Tech"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* 2. Curated Collections */}
      <section aria-labelledby="collections-heading">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 id="collections-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Curated collections
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Jump straight into popular categories on the store.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {CURATED_COLLECTIONS.map((col) => (
            <button
              key={col.id}
              type="button"
              onClick={() => jumpToCategory(col.category)}
              className="group relative aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] focus-visible:outline-offset-2"
            >
              <img
                src={col.image}
                alt={col.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-white/80">{col.category}</p>
                  <h3 className="font-display text-lg font-bold text-white truncate">
                    {col.title}
                  </h3>
                  <p className="text-xs text-white/85 truncate mt-0.5">{col.subtitle}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-white shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* 3. Live Approved App Catalog */}
      <section id="app-catalog" aria-labelledby="catalog-heading" className="scroll-mt-24">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 id="catalog-heading" className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              {selectedCategory === 'All' ? 'All approved apps' : `${selectedCategory} apps`}
            </h2>
            <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
              {loading ? 'Loading catalog...' : `${filteredApps.length} ${filteredApps.length === 1 ? 'app' : 'apps'} available`}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <label htmlFor="sort-apps" className="text-xs font-medium text-slate-500 whitespace-nowrap">
              Sort by
            </label>
            <select
              id="sort-apps"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="h-9 px-3 rounded-lg bg-white border border-slate-300 text-sm text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="newest">Featured & Newest</option>
              <option value="downloads">Most Downloaded</option>
              <option value="rating">Top Rated</option>
            </select>
          </div>
        </div>

        {/* Category Filter Bar (functional buttons) */}
        <div className="mt-5 flex items-center gap-1.5 overflow-x-auto pb-2" role="tablist" aria-label="Filter by category">
          {(['All', ...CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-6 p-5 rounded-2xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-red-700">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="px-4 py-2 rounded-lg bg-white border border-red-300 text-sm font-semibold text-red-700 hover:bg-red-100 cursor-pointer self-start sm:self-auto"
            >
              Retry
            </button>
          </div>
        )}

        {loading && !error && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white border border-slate-200 rounded-2xl p-5 animate-pulse">
                <div className="flex items-start gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-slate-200 shrink-0" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-4 bg-slate-200 rounded w-2/3" />
                    <div className="h-3 bg-slate-100 rounded w-1/2" />
                  </div>
                </div>
                <div className="mt-4 h-3 bg-slate-100 rounded w-full" />
                <div className="mt-2 h-3 bg-slate-100 rounded w-4/5" />
                <div className="mt-5 h-8 bg-slate-100 rounded-lg w-full" />
              </div>
            ))}
          </div>
        )}

        {!loading && !error && filteredApps.length === 0 && (
          <div className="mt-8 bg-white border border-slate-200 rounded-2xl p-12 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mb-4">
              <PackageOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900">
              {apps.length === 0 ? 'No apps published yet' : 'No matching apps found'}
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              {apps.length === 0
                ? isAdmin
                  ? 'Publish your first Android APK directly without waiting for review, or optionally load 4 starter demo listings.'
                  : isDeveloper
                  ? 'Be the first developer to submit an Android app for review on Emmanuel Tech.'
                  : 'New apps are currently being prepared and reviewed. Check back soon!'
                : 'Try a different search word or switch back to All categories.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {apps.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                  }}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  Clear filters
                </button>
              )}
              {apps.length === 0 && isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'admin-publish' })}
                    className="px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-semibold cursor-pointer"
                  >
                    Publish Your First App
                  </button>
                  {canSeedSamples && (
                    <button
                      type="button"
                      onClick={onSeedSamples}
                      disabled={seeding}
                      className="px-5 py-2.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {seeding ? 'Loading samples...' : 'Load 4 Sample Apps'}
                    </button>
                  )}
                </>
              )}
              {apps.length === 0 && isDeveloper && (
                <button
                  type="button"
                  onClick={() => onNavigate({ name: 'submit-app' })}
                  className="px-5 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold cursor-pointer"
                >
                  Submit Your First App
                </button>
              )}
            </div>
          </div>
        )}

        {!loading && !error && filteredApps.length > 0 && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredApps.map((app) => (
              <article
                key={app.id}
                className="group bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'app-detail', appId: app.id })}
                    className="w-full flex items-start gap-4 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded-xl"
                  >
                    <AppIcon
                      name={app.name}
                      iconType={app.iconType}
                      iconPreset={app.iconPreset}
                      iconColor={app.iconColor}
                      iconUrl={app.iconUrl}
                      size="md"
                    />
                    <div className="min-w-0 flex-1 pt-0.5">
                      <h3 className="font-display text-base font-bold text-slate-900 truncate group-hover:text-[#1D4ED8] transition-colors">
                        {app.name}
                      </h3>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {app.developerName}
                        {app.isOfficial ? ' · Official' : ''}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-1 tabular-nums truncate">
                        <span>{app.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">v{app.version}</span>
                        <span aria-hidden="true">·</span>
                        <span>{app.sizeLabel}</span>
                      </div>
                    </div>
                  </button>

                  <p className="mt-4 text-sm text-slate-600 leading-relaxed line-clamp-2 min-h-[2.75rem]">
                    {app.tagline}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs text-slate-600 tabular-nums">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                      <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" aria-hidden="true" />
                      {formatRating(app)}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Download className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      {formatCount(app.downloadCount)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'app-detail', appId: app.id })}
                    className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-[#059669] text-slate-900 hover:text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Get
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
