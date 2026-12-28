import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = ['https://www.googleapis.com/auth/gmail.send'] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Force classic long-polling so buffering proxies, mobile ISPs, and iframes
// cannot stall Firestore's default chunked WebChannel stream until the 10s timeout.
function initFirestore(): Firestore {
  const settings: FirestoreSettings & { useFetchStreams?: boolean } = {
    localCache: memoryLocalCache(),
    experimentalForceLongPolling: true,
    experimentalLongPollingOptions: { timeoutSeconds: 15 },
    ignoreUndefinedProperties: true,
    useFetchStreams: false,
  };
  try {
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = initFirestore();
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

// Strictly in-memory Gmail OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;
const tokenListeners = new Set<(connected: boolean) => void>();

function notifyTokenListeners(): void {
  const connected = cachedGmailAccessToken !== null;
  for (const listener of tokenListeners) {
    listener(connected);
  }
}

export function subscribeGmailConnection(listener: (connected: boolean) => void): () => void {
  tokenListeners.add(listener);
  listener(cachedGmailAccessToken !== null);
  return () => {
    tokenListeners.delete(listener);
  };
}

export function getGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function hasGmailAccess(): boolean {
  return cachedGmailAccessToken !== null;
}

export function clearGmailAccessToken(): void {
  if (cachedGmailAccessToken !== null) {
    cachedGmailAccessToken = null;
    notifyTokenListeners();
  }
}

// Clear cached Gmail token automatically whenever the user signs out or switches accounts
let lastSignedInUid: string | null = null;
onAuthStateChanged(auth, (user) => {
  if (!user || (lastSignedInUid && lastSignedInUid !== user.uid)) {
    clearGmailAccessToken();
  }
  lastSignedInUid = user?.uid ?? null;
});

// Standard Google sign-in (least privilege — does not prompt regular users for Gmail send scope)
export async function googleSignIn(includeGmailScope = false): Promise<{
  user: User;
  gmailToken: string | null;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  if (includeGmailScope) {
    for (const scope of SCOPES) {
      provider.addScope(scope);
    }
  }
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  let gmailToken: string | null = null;
  if (includeGmailScope && credential?.accessToken) {
    cachedGmailAccessToken = credential.accessToken;
    gmailToken = credential.accessToken;
    notifyTokenListeners();
  }
  return { user: result.user, gmailToken };
}

// Admin-only Gmail authorization for sending developer approval emails
export async function requestGmailAccess(loginHint?: string): Promise<string> {
  const provider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    provider.addScope(scope);
  }
  const params: Record<string, string> = { prompt: 'consent select_account' };
  if (loginHint) {
    params.login_hint = loginHint;
  }
  provider.setCustomParameters(params);

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Could not obtain Gmail send permission from Google sign-in.');
  }
  cachedGmailAccessToken = credential.accessToken;
  notifyTokenListeners();
  return credential.accessToken;
}

export async function logout(): Promise<void> {
  clearGmailAccessToken();
  await auth.signOut();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function extractFriendlyError(err: unknown, fallback = 'Something went wrong.'): string {
  if (!(err instanceof Error)) return fallback;
  const offlineMessage =
    'Could not reach the database server. Check your internet connection or disable any VPN or ad-blocker blocking firestore.googleapis.com, then try again.';
  const isOffline = (msg: string): boolean => {
    const lower = msg.toLowerCase();
    return (
      lower.includes('the client is offline') ||
      lower.includes('could not reach cloud firestore')
    );
  };
  try {
    const parsed = JSON.parse(err.message) as Partial<FirestoreErrorInfo>;
    if (typeof parsed.error === 'string') {
      if (parsed.error.includes('Quota exceeded')) {
        return `Daily database quota exceeded. It resets at midnight Pacific. Upgrade at https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;
      }
      if (parsed.error.includes('Missing or insufficient permissions')) {
        return 'You do not have permission to perform this action.';
      }
      if (isOffline(parsed.error)) {
        return offlineMessage;
      }
      return parsed.error;
    }
  } catch {
    // Plain error string
  }
  if (isOffline(err.message)) {
    return offlineMessage;
  }
  return err.message || fallback;
}

// Startup connectivity verification
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
