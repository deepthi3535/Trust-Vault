# TrustVault Threat Model (`THREATS.md`)

This document describes the concrete attack vectors considered when building **TrustVault**, how each threat is mitigated in code and database design, and the automated tests in `server/src/tests/security.test.ts` that verify each defense.

---

## 1. Direct Object Reference / ID Guessing (G1)

- **Threat:** An authenticated user guesses or enumerates a document UUID, or calls `/api/documents/:id`, `/api/documents/:id/view`, or `/api/documents/:id/download` directly via `curl` or DevTools for a document never shared with them.
- **Mitigation:**
  - All document IDs are 128-bit UUIDv4 values (`crypto.randomUUID()`), making enumeration infeasible.
  - Every document route runs `requireAuth` followed by `resolveDocumentAccess(db, req.user, id)` (`server/src/services/authz.ts`), checking ownership (`owner_id === user.id`), `admin` role, or an active `document_shares` row (`revoked_at IS NULL`).
  - Uploaded file bytes are stored inside the `document_blobs` database table—never in a public or static filesystem directory—so there is no static file URL to bypass API authorization.
- **Verification:** `G1: Private by default — unshared user cannot access metadata, view, download, or hijack share tokens`.

---

## 2. Stale Cache, Signed URLs, or Old Share Links After Revocation (G2)

- **Threat:** A user whose access was revoked continues to access the document using a saved direct download URL, a previously issued `/share/:token` link, browser cache, or an older share token after being re-shared.
- **Mitigation:**
  - No stateless or pre-signed CDN/S3 URLs are ever issued. Every `/api/documents/:id/{view,download}` and `/api/shares/:token/{view,download}` request authenticates the caller and queries live `document_shares` state (`revoked_at IS NULL`) on the server.
  - Share tokens are bound to `share.user_id === req.user.id`, so a leaked link cannot be used by another user.
  - Re-sharing revokes previous active rows and generates a fresh random `share_token` (`generateOpaqueToken(24)`), ensuring old tokens stay permanently invalid.
  - All file responses include `Cache-Control: no-store, no-cache, must-revalidate, private`, `Pragma: no-cache`, and `Expires: 0` to prevent browser or proxy caching after revocation.
- **Verification:** `G2: Revoke means revoked immediately — doc ID, download link, and old share tokens fail immediately`.

---

## 3. View-Only User Escalating to Download or Sharing (G3, G4)

- **Threat:** A user granted `view` access ignores the UI and calls `GET /api/documents/:id/download` or `GET /api/shares/:token/download`, or a `download` grantee calls `POST /api/documents/:id/shares` / `DELETE /api/documents/:id/shares/:target` / `DELETE /api/documents/:id`.
- **Mitigation:**
  - Central policy helpers `canView`, `canDownload`, and `canManage` (`server/src/services/authz.ts`) separate capabilities strictly on the server:
    - `view` grants `canView` only (`403` on `/download`).
    - `download` grants `canView` and `canDownload` (`403` on `/shares`, `/revoke`, `/audit`, `DELETE`).
    - `owner` and `admin` grant `canManage`.
  - Denied attempts are recorded as `access_denied` in `audit_logs`.
- **Verification:**
  - `G3: Permission levels enforced server-side & active script uploads are neutralized on inline view`
  - `G4: Owners only — grantee cannot share, revoke, inspect shares, read doc audit, or delete; admin is permitted`

---

## 4. Privilege Escalation & Session Hijacking / Replay

- **Threat:**
  1. A user supplies `"role": "admin"` in the `/api/auth/register` JSON body.
  2. An attacker steals or replays a session cookie after logout, or uses an expired session.
  3. An attacker reads the `sessions` table and impersonates active sessions.
- **Mitigation:**
  - `/api/auth/register` ignores any client-supplied `role` and hardcodes `role = 'user'`.
  - Passwords are salted and hashed with `crypto.scrypt` (`server/src/services/security.ts`) and verified using `crypto.timingSafeEqual`.
  - Sessions are opaque 256-bit random tokens sent in `HttpOnly; SameSite=Lax` cookies; the database stores only `SHA-256(token)` (`sessions.id`), plus `expires_at` and `revoked_at`.
  - `/api/auth/logout` sets `revoked_at` in the database so replaying the old cookie immediately returns `401`.
- **Verification:**
  - `Auth & Sessions: blocks role escalation on register, enforces auth, and invalidates session on logout`
  - `Concurrency & Edge Cases: ... rejects expired sessions ...`

---

## 5. Stored XSS via Uploaded HTML / SVG Documents

- **Threat:** A malicious user uploads an `.html` or `.svg` file containing `<script>` tags and shares it with a victim. When the victim opens `/api/documents/:id/view` inline on the same origin, the script executes in the victim's browser session.
- **Mitigation:**
  - On `/view`, scriptable MIME types (`text/html`, `application/xhtml+xml`, `image/svg+xml`, `application/javascript`, `text/javascript`, `text/xml`, `application/xml`) are downgraded to `text/plain; charset=utf-8`.
  - All `/view` responses include `Content-Security-Policy: default-src 'none'; sandbox` and `X-Content-Type-Options: nosniff`.
  - Session cookies are `HttpOnly`, preventing JavaScript access even if a script ever ran.
- **Verification:** `G3: Permission levels enforced server-side & active script uploads are neutralized on inline view`.

---

## 6. Path Traversal & HTTP Response Header Injection in Filenames

- **Threat:** An uploader supplies a filename like `../../evil\r\nSet-Cookie: ...` to break out of storage paths or inject headers into `Content-Disposition`.
- **Mitigation:**
  - Files are stored in DB `BLOB`/`BYTEA` keyed by server-generated UUIDs, eliminating filesystem path traversal.
  - `sanitizeFilename` and `buildContentDisposition` (`server/src/routes/documents.ts`) strip `\r`, `\n`, `\0`, `"`, `\`, and `/` and RFC-5987 encode `filename*`.
- **Verification:** `Concurrency & Edge Cases: ... sanitizes filenames ...`.

---

## 7. Audit Log Tampering, Gaps, or Deletion (G5)

- **Threat:**
  1. A user or attacker calls `POST`/`PUT`/`PATCH`/`DELETE` on `/api/audit` to forge, alter, or delete log entries.
  2. Concurrent requests create sequence gaps or fork the hash chain.
  3. Out-of-band SQL `UPDATE` or `DELETE` alters historical records silently.
  4. Deleting a document cascades and erases its audit history or prevents the owner from viewing it.
- **Mitigation:**
  - HTTP `POST`, `PUT`, `PATCH`, `DELETE` on `/api/audit` and `/api/audit/:entryId` explicitly return `405 Method Not Allowed`.
  - Database triggers (`audit_logs_no_update`, `audit_logs_no_delete` in both SQLite and PostgreSQL) abort any `UPDATE` or `DELETE` on `audit_logs`.
  - Every audit write runs inside an exclusive transaction (`BEGIN IMMEDIATE` in SQLite with async mutex; `LOCK TABLE audit_logs IN EXCLUSIVE MODE` in PostgreSQL) assigning `seq = lastSeq + 1` and chaining `entry_hash = SHA-256(canonical_fields + prev_hash)`.
  - `GET /api/audit/verify` (`verifyAuditChain`) recomputes every row's hash and checks contiguous `seq` numbers from `1` to head, detecting any gap, reordering, or modification.
  - `audit_logs` stores `document_owner_id` and `document_title` as immutable snapshots without `ON DELETE CASCADE`, so owners retain the full trail even after deleting a document.
- **Verification:**
  - `G5: Audit trail records every action once, blocks HTTP/SQL mutations, isolates logs, and detects tampering`
  - `Concurrency & Edge Cases: ... preserves contiguous audit chain under concurrent requests`.
