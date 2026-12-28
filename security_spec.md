# Emmanuel Tech Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User email addresses exist exclusively in `/users/{userId}`, `/admins/{userId}`, and `/emailLogs/{logId}`. Only the owning user (for `/users/{userId}`) or a verified admin may read them. `/apps/{appId}` and `/apps/{appId}/reviews/{reviewUserId}` never contain email addresses.
2. **Role Integrity**: Standard users cannot self-assign `role: "admin"`, `accountType: "admin"`, or create documents in `/admins`. Only the verified bootstrap owner email (`jacknicolas293@gmail.com` with `email_verified == true`) receives automatic admin status.
3. **Approval Gate**: Non-admin developers may only create apps with `status: "pending"`, `isOfficial: false`, `featured: false`, and zeroed counters. Only an admin may transition an app to `approved` or `rejected` or directly publish an `approved` app.
4. **Terminal State Locking**: Once an app is `approved`, its developer can no longer mutate or delete it; only `pending` or `rejected` submissions may be edited/resubmitted (always returning to `pending`) or deleted by their developer. Admin retains full override.
5. **Atomic Counters**: Incrementing `downloadCount` requires an atomic sibling write to `/users/{uid}/downloads/{appId}` (`existsAfter`). Updating `ratingSum`/`ratingCount` requires an atomic sibling create/update/delete on `/apps/{appId}/reviews/{uid}` and exact delta matching via `get`/`getAfter`.
6. **Verified & Active Actors**: All writes require `request.auth != null && request.auth.token.email_verified == true`. Suspended accounts (`status == "suspended"`) cannot edit profiles, submit apps, post reviews, or record downloads.
7. **Temporal & ID Integrity**: Document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars). `createdAt`/`updatedAt` strictly equal `request.time`. All strings enforce strict upper length bounds and all URLs enforce safe protocol prefixes (blocking `javascript:` and `data:`).
8. **Secure List Queries**: `/apps` list queries restrict callers to `status == "approved"`, `developerId == request.auth.uid`, or `isAdmin()`. `/users` list queries are restricted exclusively to `isAdmin()`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Signup**: User `alice` creates `/users/alice` with `role: "admin"`.
2. **Unverified Admin Email Spoof**: Caller with `email: "jacknicolas293@gmail.com"` and `email_verified: false` attempts to list `/users`.
3. **PII Read by Peer**: User `alice` calls `get` on `/users/bob`.
4. **Self-Role Escalation Update**: User `alice` updates `/users/alice` adding `role: "admin"` or flipping `status` from `"suspended"` to `"active"`.
5. **Shadow Ghost Field Injection**: Developer `dev1` creates `/apps/app1` with an extra field `isVerified: true`.
6. **Bypassing Review Queue on Create**: Developer `dev1` creates `/apps/app1` with `status: "approved"`.
7. **Self-Approval on Update**: Developer `dev1` updates their own pending `/apps/app1` setting `status: "approved"`.
8. **Identity Spoofing on App Create**: Developer `dev1` creates `/apps/app1` with `developerId: "dev2"`.
9. **Unauthorized Pending App List**: Ordinary user `alice` runs an unfiltered `list` query on `/apps` (or `where('status', '==', 'pending')`).
10. **Non-Atomic Download Inflation**: User `alice` updates `/apps/approved1` with `downloadCount: 9999` without writing `/users/alice/downloads/approved1`.
11. **Manipulated Rating Delta**: User `alice` creates a 1-star review while incrementing `ratingSum` by `+50` on `/apps/approved1`.
12. **XSS / Unsafe URL Scheme**: Developer `dev1` submits `/apps/app1` with `apkUrl: "javascript:alert(1)"` or `iconUrl: "data:text/html,<script>..."`.
