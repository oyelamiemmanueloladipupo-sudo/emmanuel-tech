import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { BRAND_ASSETS } from '../lib/assets';
import type { PageRoute, UserProfile } from '../types';

interface NavbarProps {
  profile: UserProfile;
  route: PageRoute;
  pendingCount: number;
  onNavigate: (route: PageRoute) => void;
}

interface NavItem {
  label: string;
  route: PageRoute;
  activeNames: PageRoute['name'][];
  count?: number;
}

export function Navbar({ profile, route, pendingCount, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAdmin = profile.role === 'admin';
  const isDeveloper = profile.accountType === 'developer';

  const navItems: NavItem[] = isAdmin
    ? [
        { label: 'Store', route: { name: 'store' }, activeNames: ['store', 'app-detail'] },
        {
          label: 'Review Queue',
          route: { name: 'admin-queue' },
          activeNames: ['admin-queue'],
          count: pendingCount > 0 ? pendingCount : undefined,
        },
        { label: 'Accounts', route: { name: 'admin-accounts' }, activeNames: ['admin-accounts'] },
        { label: 'Account', route: { name: 'account' }, activeNames: ['account'] },
      ]
    : isDeveloper
    ? [
        { label: 'Store', route: { name: 'store' }, activeNames: ['store', 'app-detail'] },
        { label: 'Developer Hub', route: { name: 'developer-hub' }, activeNames: ['developer-hub'] },
        { label: 'Downloads', route: { name: 'downloads' }, activeNames: ['downloads'] },
        { label: 'Account', route: { name: 'account' }, activeNames: ['account'] },
      ]
    : [
        { label: 'Store', route: { name: 'store' }, activeNames: ['store', 'app-detail'] },
        { label: 'My Downloads', route: { name: 'downloads' }, activeNames: ['downloads'] },
        { label: 'Account', route: { name: 'account' }, activeNames: ['account'] },
      ];

  const primaryAction = isAdmin
    ? { label: 'Publish App', route: { name: 'admin-publish' } as PageRoute }
    : isDeveloper
    ? { label: 'Submit App', route: { name: 'submit-app' } as PageRoute }
    : { label: profile.username, route: { name: 'account' } as PageRoute };

  const go = (target: PageRoute) => {
    setMobileOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div
        className="h-[3px] w-full bg-gradient-to-r from-[#0A53A8] via-[#059669] to-[#EA580C]"
        aria-hidden="true"
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand mark + single-line wordmark */}
        <button
          type="button"
          onClick={() => go({ name: 'store' })}
          className="inline-flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] focus-visible:outline-offset-2 rounded-lg"
        >
          <img
            src={BRAND_ASSETS.logo}
            alt="Emmanuel Tech logo"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover border border-slate-200/80 shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Emmanuel Tech
          </span>
        </button>

        {/* Zone 2: Clean single-line nav links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = item.activeNames.includes(route.name);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => go(item.route)}
                className={`relative py-5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                  active ? 'text-[#1D4ED8] font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span className="font-mono text-xs tabular-nums font-semibold text-[#EA580C]">
                    ({item.count})
                  </span>
                )}
                {active && (
                  <span
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#1D4ED8]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action (desktop) + menu trigger (mobile) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => go(primaryAction.route)}
            className="hidden md:inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 max-w-[180px] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1D4ED8] focus-visible:outline-offset-2"
          >
            {primaryAction.label}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden p-2.5 rounded-lg text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-1">
          {navItems.map((item) => {
            const active = item.activeNames.includes(route.name);
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => go(item.route)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-left cursor-pointer ${
                  active ? 'bg-blue-50 text-[#1D4ED8] font-semibold' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.count === 'number' && (
                  <span className="font-mono text-xs tabular-nums font-semibold text-[#EA580C]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
          {(isAdmin || isDeveloper) && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => go(primaryAction.route)}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1D4ED8] text-white text-sm font-semibold text-center cursor-pointer"
              >
                {primaryAction.label}
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

export function Footer({
  profile,
  onNavigate,
}: {
  profile: UserProfile;
  onNavigate: (route: PageRoute) => void;
}) {
  return (
    <footer className="mt-20 border-t border-slate-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <img
            src={BRAND_ASSETS.logo}
            alt="Emmanuel Tech"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-slate-200"
          />
          <div className="text-sm text-slate-600">
            <span className="font-display font-bold text-slate-900">Emmanuel Tech</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>Reviewed Android App Store</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-sm text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'store' })}
            className="hover:text-slate-900 transition-colors cursor-pointer"
          >
            Store
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'downloads' })}
            className="hover:text-slate-900 transition-colors cursor-pointer"
          >
            My Downloads
          </button>
          {profile.accountType === 'developer' && (
            <button
              type="button"
              onClick={() => onNavigate({ name: 'developer-hub' })}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Developer Hub
            </button>
          )}
          {profile.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate({ name: 'admin-queue' })}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Review Queue
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate({ name: 'account' })}
            className="hover:text-slate-900 transition-colors cursor-pointer"
          >
            Account
          </button>
        </div>
      </div>
    </footer>
  );
}
