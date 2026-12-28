import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { SAMPLE_APPS } from './assets';
import {
  ADMIN_EMAIL,
  CATEGORIES,
  LIMITS,
  PATTERNS,
  isSafeApkUrl,
  isSafeMediaUrl,
  type AccountStatus,
  type AccountType,
  type AppFormValues,
  type AppReview,
  type AppStatus,
  type DownloadReceipt,
  type EmailLog,
  type StoreApp,
  type UserProfile,
} from '../types';

function clamp(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function makeDocId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return `${prefix}-${rand}`;
}

export function sortByNewest<T extends { createdAt?: Timestamp | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ta = a.createdAt?.toMillis?.() ?? 0;
    const tb = b.createdAt?.toMillis?.() ?? 0;
    return tb - ta;
  });
}

// --- Users ---
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createUserProfile(
  firebaseUser: User,
  input: { username: string; accountType: 'user' | 'developer'; studioName?: string; bio?: string }
): Promise<UserProfile> {
  const uid = firebaseUser.uid;
  const email = firebaseUser.email ?? '';
  const isOwnerAdmin = email.toLowerCase() === ADMIN_EMAIL && firebaseUser.emailVerified;
  const username = clamp(input.username, LIMITS.usernameMax);
  if (username.length < LIMITS.usernameMin) {
    throw new Error(`Username must be at least ${LIMITS.usernameMin} characters.`);
  }

  const payload = {
    uid,
    email,
    username,
    studioName: clamp(input.studioName ?? '', LIMITS.studioNameMax),
    bio: clamp(input.bio ?? '', LIMITS.bioMax),
    role: isOwnerAdmin ? ('admin' as const) : ('user' as const),
    accountType: isOwnerAdmin ? ('admin' as const) : input.accountType,
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), payload);
    const created = await getDoc(doc(db, 'users', uid));
    return created.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: { username: string; studioName: string; bio: string; accountType: AccountType }
): Promise<UserProfile> {
  const username = clamp(updates.username, LIMITS.usernameMax);
  if (username.length < LIMITS.usernameMin) {
    throw new Error(`Username must be at least ${LIMITS.usernameMin} characters.`);
  }
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      username,
      studioName: clamp(updates.studioName, LIMITS.studioNameMax),
      bio: clamp(updates.bio, LIMITS.bioMax),
      accountType: updates.accountType,
      updatedAt: serverTimestamp(),
    });
    const updated = await getDoc(doc(db, 'users', uid));
    return updated.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), where('uid', '>', ''), limit(200));
    const snap = await getDocs(q);
    return sortByNewest(snap.docs.map((d) => d.data() as UserProfile));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminUpdateUser(
  uid: string,
  updates: { accountType: AccountType; status: AccountStatus }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      accountType: updates.accountType,
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUser(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Validation for AppFormValues ---
export function validateAppForm(values: AppFormValues): string | null {
  const name = values.name.trim();
  const pkg = values.packageName.trim();
  const tagline = values.tagline.trim();
  const desc = values.description.trim();
  const apkUrl = values.apkUrl.trim();
  const apkFileName = values.apkFileName.trim();

  if (name.length < LIMITS.appNameMin || name.length > LIMITS.appNameMax) {
    return `App name must be ${LIMITS.appNameMin}–${LIMITS.appNameMax} characters.`;
  }
  if (pkg.length < LIMITS.packageNameMin || pkg.length > LIMITS.packageNameMax || !PATTERNS.packageName.test(pkg)) {
    return 'Package ID must use letters, numbers, dots, hyphens, or underscores (e.g. com.studio.myapp).';
  }
  if (tagline.length < LIMITS.taglineMin || tagline.length > LIMITS.taglineMax) {
    return `Short tagline must be ${LIMITS.taglineMin}–${LIMITS.taglineMax} characters.`;
  }
  if (desc.length < LIMITS.descriptionMin || desc.length > LIMITS.descriptionMax) {
    return `Description must be ${LIMITS.descriptionMin}–${LIMITS.descriptionMax} characters.`;
  }
  if (!CATEGORIES.includes(values.category)) {
    return 'Please select a valid category.';
  }
  if (!values.version.trim()) {
    return 'Version number is required (e.g. 1.0.0).';
  }
  if (!isSafeApkUrl(apkUrl)) {
    return 'Please upload an APK file or provide a valid HTTPS download link.';
  }
  if (apkFileName.length < 4) {
    return 'APK filename is required.';
  }
  if (values.iconType === 'url' && (!values.iconUrl.trim() || !isSafeMediaUrl(values.iconUrl))) {
    return 'Custom icon must be an uploaded image or a valid HTTPS URL.';
  }
  if (values.bannerUrl.trim() && !isSafeMediaUrl(values.bannerUrl)) {
    return 'Cover image must be an uploaded image, preset banner, or HTTPS URL.';
  }
  return null;
}

// --- Apps ---
export async function listApprovedApps(): Promise<StoreApp[]> {
  const path = 'apps';
  try {
    const q = query(collection(db, 'apps'), where('status', '==', 'approved'), limit(100));
    const snap = await getDocs(q);
    return sortByNewest(snap.docs.map((d) => d.data() as StoreApp));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listDeveloperApps(developerId: string): Promise<StoreApp[]> {
  const path = 'apps';
  try {
    const q = query(collection(db, 'apps'), where('developerId', '==', developerId), limit(100));
    const snap = await getDocs(q);
    return sortByNewest(snap.docs.map((d) => d.data() as StoreApp));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function listAllAppsAdmin(): Promise<StoreApp[]> {
  const path = 'apps';
  try {
    const q = query(collection(db, 'apps'), limit(200));
    const snap = await getDocs(q);
    return sortByNewest(snap.docs.map((d) => d.data() as StoreApp));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function getAppById(appId: string): Promise<StoreApp | null> {
  const path = `apps/${appId}`;
  try {
    const snap = await getDoc(doc(db, 'apps', appId));
    if (!snap.exists()) return null;
    return snap.data() as StoreApp;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createApp(
  profile: UserProfile,
  values: AppFormValues,
  isAdminDirectPublish: boolean
): Promise<StoreApp> {
  const validationError = validateAppForm(values);
  if (validationError) throw new Error(validationError);

  const id = makeDocId('app');
  const developerName = clamp(
    values.developerName || profile.studioName || profile.username,
    LIMITS.developerNameMax
  );
  const sizeBytes = Math.max(0, Math.min(LIMITS.maxSizeBytes, Math.floor(Number(values.sizeBytes) || 0)));

  const payload = {
    id,
    name: clamp(values.name, LIMITS.appNameMax),
    packageName: clamp(values.packageName, LIMITS.packageNameMax),
    tagline: clamp(values.tagline, LIMITS.taglineMax),
    description: clamp(values.description, LIMITS.descriptionMax),
    releaseNotes: clamp(values.releaseNotes, LIMITS.releaseNotesMax),
    category: values.category,
    version: clamp(values.version, LIMITS.versionMax),
    minAndroid: clamp(values.minAndroid || 'Android 9.0+', LIMITS.minAndroidMax),
    sizeLabel: clamp(values.sizeLabel || 'APK', LIMITS.sizeLabelMax),
    sizeBytes,
    apkUrl: clamp(values.apkUrl, LIMITS.urlMax),
    apkFileName: clamp(values.apkFileName, LIMITS.apkFileNameMax),
    iconType: values.iconType,
    iconPreset: clamp(values.iconPreset || 'rocket', 40),
    iconColor: clamp(values.iconColor || 'cobalt', 30),
    iconUrl: values.iconType === 'url' ? clamp(values.iconUrl, LIMITS.urlMax) : '',
    bannerUrl: clamp(values.bannerUrl, LIMITS.urlMax),
    developerId: profile.uid,
    developerName: developerName.length >= 2 ? developerName : profile.username,
    status: isAdminDirectPublish ? ('approved' as const) : ('pending' as const),
    isOfficial: isAdminDirectPublish ? Boolean(values.isOfficial) : false,
    featured: isAdminDirectPublish ? Boolean(values.featured) : false,
    downloadCount: 0,
    ratingSum: 0,
    ratingCount: 0,
    reviewNote: '',
    reviewedBy: isAdminDirectPublish ? profile.uid : '',
    emailNotified: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `apps/${id}`;
  try {
    await setDoc(doc(db, 'apps', id), payload);
    const snap = await getDoc(doc(db, 'apps', id));
    return snap.data() as StoreApp;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateAppDeveloper(
  appId: string,
  profile: UserProfile,
  values: AppFormValues
): Promise<void> {
  const validationError = validateAppForm(values);
  if (validationError) throw new Error(validationError);

  const developerName = clamp(
    values.developerName || profile.studioName || profile.username,
    LIMITS.developerNameMax
  );
  const sizeBytes = Math.max(0, Math.min(LIMITS.maxSizeBytes, Math.floor(Number(values.sizeBytes) || 0)));

  const path = `apps/${appId}`;
  try {
    await updateDoc(doc(db, 'apps', appId), {
      name: clamp(values.name, LIMITS.appNameMax),
      packageName: clamp(values.packageName, LIMITS.packageNameMax),
      tagline: clamp(values.tagline, LIMITS.taglineMax),
      description: clamp(values.description, LIMITS.descriptionMax),
      releaseNotes: clamp(values.releaseNotes, LIMITS.releaseNotesMax),
      category: values.category,
      version: clamp(values.version, LIMITS.versionMax),
      minAndroid: clamp(values.minAndroid || 'Android 9.0+', LIMITS.minAndroidMax),
      sizeLabel: clamp(values.sizeLabel || 'APK', LIMITS.sizeLabelMax),
      sizeBytes,
      apkUrl: clamp(values.apkUrl, LIMITS.urlMax),
      apkFileName: clamp(values.apkFileName, LIMITS.apkFileNameMax),
      iconType: values.iconType,
      iconPreset: clamp(values.iconPreset || 'rocket', 40),
      iconColor: clamp(values.iconColor || 'cobalt', 30),
      iconUrl: values.iconType === 'url' ? clamp(values.iconUrl, LIMITS.urlMax) : '',
      bannerUrl: clamp(values.bannerUrl, LIMITS.urlMax),
      developerName: developerName.length >= 2 ? developerName : profile.username,
      status: 'pending' as const,
      reviewNote: '',
      reviewedBy: '',
      emailNotified: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminUpdateAppFull(appId: string, values: AppFormValues): Promise<void> {
  const validationError = validateAppForm(values);
  if (validationError) throw new Error(validationError);

  const sizeBytes = Math.max(0, Math.min(LIMITS.maxSizeBytes, Math.floor(Number(values.sizeBytes) || 0)));
  const path = `apps/${appId}`;
  try {
    await updateDoc(doc(db, 'apps', appId), {
      name: clamp(values.name, LIMITS.appNameMax),
      packageName: clamp(values.packageName, LIMITS.packageNameMax),
      tagline: clamp(values.tagline, LIMITS.taglineMax),
      description: clamp(values.description, LIMITS.descriptionMax),
      releaseNotes: clamp(values.releaseNotes, LIMITS.releaseNotesMax),
      category: values.category,
      version: clamp(values.version, LIMITS.versionMax),
      minAndroid: clamp(values.minAndroid || 'Android 9.0+', LIMITS.minAndroidMax),
      sizeLabel: clamp(values.sizeLabel || 'APK', LIMITS.sizeLabelMax),
      sizeBytes,
      apkUrl: clamp(values.apkUrl, LIMITS.urlMax),
      apkFileName: clamp(values.apkFileName, LIMITS.apkFileNameMax),
      iconType: values.iconType,
      iconPreset: clamp(values.iconPreset || 'rocket', 40),
      iconColor: clamp(values.iconColor || 'cobalt', 30),
      iconUrl: values.iconType === 'url' ? clamp(values.iconUrl, LIMITS.urlMax) : '',
      bannerUrl: clamp(values.bannerUrl, LIMITS.urlMax),
      developerName: clamp(values.developerName, LIMITS.developerNameMax),
      featured: Boolean(values.featured),
      isOfficial: Boolean(values.isOfficial),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminReviewApp(
  appId: string,
  adminUid: string,
  decision: {
    status: AppStatus;
    reviewNote: string;
    emailNotified?: boolean;
  }
): Promise<void> {
  const path = `apps/${appId}`;
  const patch: Record<string, unknown> = {
    status: decision.status,
    reviewNote: clamp(decision.reviewNote, LIMITS.reviewNoteMax),
    reviewedBy: adminUid,
    updatedAt: serverTimestamp(),
  };
  if (typeof decision.emailNotified === 'boolean') {
    patch.emailNotified = decision.emailNotified;
  }
  try {
    await updateDoc(doc(db, 'apps', appId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminToggleAppFlags(
  appId: string,
  flags: { featured?: boolean; isOfficial?: boolean; emailNotified?: boolean }
): Promise<void> {
  const path = `apps/${appId}`;
  try {
    await updateDoc(doc(db, 'apps', appId), {
      ...flags,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteApp(appId: string): Promise<void> {
  const path = `apps/${appId}`;
  try {
    await deleteDoc(doc(db, 'apps', appId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Atomic Downloads ---
export async function recordAppDownload(uid: string, app: StoreApp): Promise<string> {
  const downloadHref = app.apkUrl.startsWith('/api/apks/')
    ? `${app.apkUrl}?name=${encodeURIComponent(app.apkFileName)}`
    : app.apkUrl;

  // Only increment store counter & record receipt for approved apps
  if (app.status !== 'approved') {
    return downloadHref;
  }

  const receiptRef = doc(db, 'users', uid, 'downloads', app.id);
  const appRef = doc(db, 'apps', app.id);
  const path = `users/${uid}/downloads/${app.id}`;

  try {
    const existingSnap = await getDoc(receiptRef);
    const freshAppSnap = await getDoc(appRef);
    const currentCount = freshAppSnap.exists()
      ? Number((freshAppSnap.data() as StoreApp).downloadCount) || 0
      : app.downloadCount;

    const batch = writeBatch(db);
    if (existingSnap.exists()) {
      const prev = existingSnap.data() as DownloadReceipt;
      batch.update(receiptRef, {
        appName: app.name,
        version: app.version,
        sizeLabel: app.sizeLabel,
        category: app.category,
        iconType: app.iconType,
        iconPreset: app.iconPreset,
        iconColor: app.iconColor,
        iconUrl: app.iconUrl,
        apkUrl: app.apkUrl,
        apkFileName: app.apkFileName,
        downloadTimes: (Number(prev.downloadTimes) || 1) + 1,
        lastDownloadedAt: serverTimestamp(),
      });
    } else {
      batch.set(receiptRef, {
        appId: app.id,
        appName: app.name,
        version: app.version,
        sizeLabel: app.sizeLabel,
        category: app.category,
        iconType: app.iconType,
        iconPreset: app.iconPreset,
        iconColor: app.iconColor,
        iconUrl: app.iconUrl,
        apkUrl: app.apkUrl,
        apkFileName: app.apkFileName,
        downloadTimes: 1,
        firstDownloadedAt: serverTimestamp(),
        lastDownloadedAt: serverTimestamp(),
      });
    }
    batch.update(appRef, { downloadCount: currentCount + 1 });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }

  return downloadHref;
}

export async function listUserDownloads(uid: string): Promise<DownloadReceipt[]> {
  const path = `users/${uid}/downloads`;
  try {
    const q = query(collection(db, 'users', uid, 'downloads'), where('appId', '>', ''), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DownloadReceipt)
      .sort((a, b) => (b.lastDownloadedAt?.toMillis?.() ?? 0) - (a.lastDownloadedAt?.toMillis?.() ?? 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function removeUserDownload(uid: string, appId: string): Promise<void> {
  const path = `users/${uid}/downloads/${appId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'downloads', appId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Atomic Reviews ---
export async function listAppReviews(appId: string): Promise<AppReview[]> {
  const path = `apps/${appId}/reviews`;
  try {
    const q = query(collection(db, 'apps', appId, 'reviews'), where('appId', '==', appId), limit(100));
    const snap = await getDocs(q);
    return sortByNewest(snap.docs.map((d) => d.data() as AppReview));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function submitAppReview(
  app: StoreApp,
  profile: UserProfile,
  rating: number,
  comment: string
): Promise<void> {
  const cleanRating = Math.max(1, Math.min(5, Math.round(rating)));
  const cleanComment = clamp(comment, LIMITS.reviewCommentMax);
  if (cleanComment.length < LIMITS.reviewCommentMin) {
    throw new Error('Please write a short comment (at least 2 characters).');
  }

  const reviewRef = doc(db, 'apps', app.id, 'reviews', profile.uid);
  const appRef = doc(db, 'apps', app.id);
  const path = `apps/${app.id}/reviews/${profile.uid}`;

  try {
    const [existingReviewSnap, freshAppSnap] = await Promise.all([getDoc(reviewRef), getDoc(appRef)]);
    const freshApp = (freshAppSnap.data() as StoreApp) ?? app;
    const batch = writeBatch(db);

    if (existingReviewSnap.exists()) {
      const prev = existingReviewSnap.data() as AppReview;
      batch.update(reviewRef, {
        username: profile.username,
        rating: cleanRating,
        comment: cleanComment,
        updatedAt: serverTimestamp(),
      });
      batch.update(appRef, {
        ratingSum: freshApp.ratingSum - prev.rating + cleanRating,
        ratingCount: freshApp.ratingCount,
      });
    } else {
      batch.set(reviewRef, {
        appId: app.id,
        userId: profile.uid,
        username: profile.username,
        rating: cleanRating,
        comment: cleanComment,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(appRef, {
        ratingSum: freshApp.ratingSum + cleanRating,
        ratingCount: freshApp.ratingCount + 1,
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAppReview(app: StoreApp, reviewUserId: string): Promise<void> {
  const reviewRef = doc(db, 'apps', app.id, 'reviews', reviewUserId);
  const appRef = doc(db, 'apps', app.id);
  const path = `apps/${app.id}/reviews/${reviewUserId}`;

  try {
    const [reviewSnap, freshAppSnap] = await Promise.all([getDoc(reviewRef), getDoc(appRef)]);
    if (!reviewSnap.exists()) return;
    const prev = reviewSnap.data() as AppReview;
    const freshApp = (freshAppSnap.data() as StoreApp) ?? app;
    const batch = writeBatch(db);
    batch.delete(reviewRef);
    batch.update(appRef, {
      ratingSum: Math.max(0, freshApp.ratingSum - prev.rating),
      ratingCount: Math.max(0, freshApp.ratingCount - 1),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Email Logs (Admin only) ---
export async function listEmailLogs(): Promise<EmailLog[]> {
  const path = 'emailLogs';
  try {
    const q = query(collection(db, 'emailLogs'), where('sentBy', '>', ''), limit(100));
    const snap = await getDocs(q);
    return sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EmailLog, 'id'>) })));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createEmailLog(entry: {
  appId: string;
  appName: string;
  recipientEmail: string;
  subject: string;
  decision: 'approved' | 'rejected';
  status: 'sent' | 'failed';
  sentBy: string;
}): Promise<void> {
  const id = makeDocId('mail');
  const path = `emailLogs/${id}`;
  try {
    await setDoc(doc(db, 'emailLogs', id), {
      appId: entry.appId,
      appName: clamp(entry.appName, LIMITS.appNameMax),
      recipientEmail: clamp(entry.recipientEmail, 254),
      subject: clamp(entry.subject, LIMITS.emailSubjectMax),
      decision: entry.decision,
      status: entry.status,
      sentBy: entry.sentBy,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// --- Optional one-time admin sample catalog seed ---
export async function checkSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'seed'));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function seedSampleAppsOnce(adminProfile: UserProfile): Promise<void> {
  const path = 'meta/seed';
  try {
    const sentinel = await getDoc(doc(db, 'meta', 'seed'));
    if (sentinel.exists()) {
      throw new Error('Sample apps have already been loaded once.');
    }
    const batch = writeBatch(db);
    batch.set(doc(db, 'meta', 'seed'), {
      seededBy: adminProfile.uid,
      seededAt: serverTimestamp(),
    });
    for (const sample of SAMPLE_APPS) {
      batch.set(doc(db, 'apps', sample.id), {
        id: sample.id,
        name: sample.name,
        packageName: sample.packageName,
        tagline: sample.tagline,
        description: sample.description,
        releaseNotes: sample.releaseNotes,
        category: sample.category,
        version: sample.version,
        minAndroid: sample.minAndroid,
        sizeLabel: sample.sizeLabel,
        sizeBytes: sample.sizeBytes,
        apkUrl: sample.apkUrl,
        apkFileName: sample.apkFileName,
        iconType: 'preset',
        iconPreset: sample.iconPreset,
        iconColor: sample.iconColor,
        iconUrl: '',
        bannerUrl: sample.bannerUrl,
        developerId: adminProfile.uid,
        developerName: 'Emmanuel Tech',
        status: 'approved',
        isOfficial: true,
        featured: sample.featured,
        downloadCount: 0,
        ratingSum: 0,
        ratingCount: 0,
        reviewNote: '',
        reviewedBy: adminProfile.uid,
        emailNotified: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Express File Uploads ---
async function getAuthHeader(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Please sign in to upload files.');
  const token = await user.getIdToken();
  return `Bearer ${token}`;
}

export async function uploadApkFile(file: File): Promise<{
  url: string;
  fileName: string;
  sizeBytes: number;
  sizeLabel: string;
}> {
  const authorization = await getAuthHeader();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/uploads/apk', {
    method: 'POST',
    headers: { Authorization: authorization },
    body: form,
  });
  const data = (await res.json()) as {
    url?: string;
    fileName?: string;
    sizeBytes?: number;
    sizeLabel?: string;
    error?: string;
  };
  if (!res.ok || !data.url || !data.fileName) {
    throw new Error(data.error || 'Failed to upload APK file.');
  }
  return {
    url: data.url,
    fileName: data.fileName,
    sizeBytes: data.sizeBytes ?? file.size,
    sizeLabel: data.sizeLabel ?? 'APK',
  };
}

export async function uploadIconFile(file: File): Promise<string> {
  const authorization = await getAuthHeader();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch('/api/uploads/icon', {
    method: 'POST',
    headers: { Authorization: authorization },
    body: form,
  });
  const data = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !data.url) {
    throw new Error(data.error || 'Failed to upload image.');
  }
  return data.url;
}
