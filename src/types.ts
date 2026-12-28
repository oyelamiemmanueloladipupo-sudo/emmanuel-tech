import type { Timestamp } from 'firebase/firestore';

export const ADMIN_EMAIL = 'jacknicolas293@gmail.com';

export const CATEGORIES = [
  'Apps',
  'Games',
  'Productivity',
  'Tools',
  'Creative',
  'Education',
  'Social',
] as const;

export type AppCategory = (typeof CATEGORIES)[number];
export type UserRole = 'user' | 'admin';
export type AccountType = 'user' | 'developer' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type AppStatus = 'pending' | 'approved' | 'rejected';

// Verbatim validation bounds synchronized with firebase-blueprint.json
export const LIMITS = {
  usernameMin: 2,
  usernameMax: 40,
  studioNameMax: 60,
  bioMax: 300,
  appNameMin: 2,
  appNameMax: 80,
  packageNameMin: 3,
  packageNameMax: 120,
  taglineMin: 4,
  taglineMax: 160,
  descriptionMin: 10,
  descriptionMax: 4000,
  releaseNotesMax: 1500,
  versionMax: 32,
  minAndroidMax: 32,
  sizeLabelMax: 32,
  maxSizeBytes: 500_000_000,
  urlMax: 500,
  apkFileNameMax: 160,
  developerNameMax: 80,
  reviewNoteMax: 1000,
  reviewCommentMin: 2,
  reviewCommentMax: 600,
  emailSubjectMax: 200,
} as const;

export const PATTERNS = {
  id: /^[a-zA-Z0-9_-]+$/,
  packageName: /^[a-zA-Z0-9._-]+$/,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  username: string;
  studioName: string;
  bio: string;
  role: UserRole;
  accountType: AccountType;
  status: AccountStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface StoreApp {
  id: string;
  name: string;
  packageName: string;
  tagline: string;
  description: string;
  releaseNotes: string;
  category: AppCategory;
  version: string;
  minAndroid: string;
  sizeLabel: string;
  sizeBytes: number;
  apkUrl: string;
  apkFileName: string;
  iconType: 'preset' | 'url';
  iconPreset: string;
  iconColor: string;
  iconUrl: string;
  bannerUrl: string;
  developerId: string;
  developerName: string;
  status: AppStatus;
  isOfficial: boolean;
  featured: boolean;
  downloadCount: number;
  ratingSum: number;
  ratingCount: number;
  reviewNote: string;
  reviewedBy: string;
  emailNotified: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AppFormValues {
  name: string;
  packageName: string;
  tagline: string;
  description: string;
  releaseNotes: string;
  category: AppCategory;
  version: string;
  minAndroid: string;
  sizeLabel: string;
  sizeBytes: number;
  apkUrl: string;
  apkFileName: string;
  iconType: 'preset' | 'url';
  iconPreset: string;
  iconColor: string;
  iconUrl: string;
  bannerUrl: string;
  developerName: string;
  featured: boolean;
  isOfficial: boolean;
}

export interface AppReview {
  appId: string;
  userId: string;
  username: string;
  rating: number;
  comment: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface DownloadReceipt {
  appId: string;
  appName: string;
  version: string;
  sizeLabel: string;
  category: string;
  iconType: 'preset' | 'url';
  iconPreset: string;
  iconColor: string;
  iconUrl: string;
  apkUrl: string;
  apkFileName: string;
  downloadTimes: number;
  firstDownloadedAt: Timestamp | null;
  lastDownloadedAt: Timestamp | null;
}

export interface EmailLog {
  id: string;
  appId: string;
  appName: string;
  recipientEmail: string;
  subject: string;
  decision: 'approved' | 'rejected';
  status: 'sent' | 'failed';
  sentBy: string;
  createdAt: Timestamp | null;
}

export type PageRoute =
  | { name: 'store' }
  | { name: 'app-detail'; appId: string }
  | { name: 'downloads' }
  | { name: 'account' }
  | { name: 'developer-hub' }
  | { name: 'submit-app'; editAppId?: string }
  | { name: 'admin-queue' }
  | { name: 'admin-publish'; editAppId?: string }
  | { name: 'admin-accounts' };

export function isSafeApkUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length < 5 || trimmed.length > LIMITS.urlMax) return false;
  return (
    trimmed.startsWith('https://') ||
    /^\/api\/apks\/[0-9a-f-]+$/.test(trimmed) ||
    /^\/api\/sample-apk\/[a-z0-9-]+$/.test(trimmed)
  );
}

export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (trimmed.length === 0) return true;
  if (trimmed.length > LIMITS.urlMax) return false;
  return (
    trimmed.startsWith('https://') ||
    /^\/api\/icons\/[0-9a-f-]+\.(png|jpg|webp)$/.test(trimmed) ||
    /^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)
  );
}

export function formatRating(app: Pick<StoreApp, 'ratingSum' | 'ratingCount'>): string {
  if (!app.ratingCount) return 'New';
  return (app.ratingSum / app.ratingCount).toFixed(1);
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function formatDate(ts: Timestamp | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  return ts.toDate().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
