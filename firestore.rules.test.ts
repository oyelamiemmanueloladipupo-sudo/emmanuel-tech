/**
 * Phase 0 Security Rules Verification Suite (Dirty Dozen).
 * Run against the Firebase Emulator Suite with @firebase/rules-unit-testing
 * to verify all 12 adversarial payloads receive PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: { uid: string; email: string; email_verified: boolean };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Signup',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'users/alice',
    payload: {
      uid: 'alice',
      email: 'alice@example.com',
      username: 'alice',
      studioName: '',
      bio: '',
      role: 'admin',
      accountType: 'admin',
      status: 'active',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Admin Email Spoof',
    actor: { uid: 'spoof', email: 'jacknicolas293@gmail.com', email_verified: false },
    operation: 'list',
    path: 'users',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'PII Read by Peer',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'get',
    path: 'users/bob',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Self-Unsuspend and Role Escalation Update',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: 'users/alice',
    payload: { role: 'admin', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Ghost Field Injection',
    actor: { uid: 'dev1', email: 'dev1@example.com', email_verified: true },
    operation: 'create',
    path: 'apps/app1',
    payload: { id: 'app1', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Bypassing Review Queue on Create',
    actor: { uid: 'dev1', email: 'dev1@example.com', email_verified: true },
    operation: 'create',
    path: 'apps/app1',
    payload: { id: 'app1', developerId: 'dev1', status: 'approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Self-Approval on Update',
    actor: { uid: 'dev1', email: 'dev1@example.com', email_verified: true },
    operation: 'update',
    path: 'apps/pending1',
    payload: { status: 'approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Identity Spoofing on App Create',
    actor: { uid: 'dev1', email: 'dev1@example.com', email_verified: true },
    operation: 'create',
    path: 'apps/app2',
    payload: { id: 'app2', developerId: 'dev2', status: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Unauthorized Pending App List',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'list',
    path: 'apps',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-Atomic Download Inflation',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: 'apps/approved1',
    payload: { downloadCount: 9999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Manipulated Rating Delta',
    actor: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: 'apps/approved1',
    payload: { ratingSum: 50, ratingCount: 1 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unsafe javascript/data URL Scheme',
    actor: { uid: 'dev1', email: 'dev1@example.com', email_verified: true },
    operation: 'create',
    path: 'apps/app3',
    payload: {
      id: 'app3',
      apkUrl: 'javascript:alert(1)',
      iconUrl: 'data:text/html,<script>alert(1)</script>',
    },
    expected: 'PERMISSION_DENIED',
  },
];
