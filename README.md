# TrustVault — Zero-Trust Document Sharing System

**TrustVault** is a secure, enterprise-grade document-sharing web application built for the Snovasys Hackathon. Documents uploaded to TrustVault are private by default, every view/download/share/revocation decision is enforced on the server against live database state, and every security-relevant event is recorded in a tamper-evident, SHA-256 hash-chained audit trail.

---

## Problem Statement

Confidential document sharing fails when access checks live in the UI, when static file URLs or pre-signed links remain accessible after revocation, or when audit logs can be silently edited. TrustVault enforces **Zero-Trust server-side authorization** on every API call and maintains an append-only cryptographic audit chain.

---

## Key Features & Guarantees

- **G1 — No Unauthorized Access (Server-Side Authorization):** Documents are private on upload, stored as binary blobs inside the database (`document_blobs`), and never exposed as static files. Every route checks session identity and live permissions via `resolveDocumentAccess`.
- **G2 — Immediate Revocation:** Revoking a recipient sets `revoked_at` immediately. All `/api/documents/:id/*` and `/api/shares/:token/*` routes re-check `revoked_at IS NULL` on every request with `Cache-Control: no-store, private`. Updating permissions or re-sharing rotates `share_token` so older links remain permanently invalid.
- **G3 — Strict Permission Enforcement (`VIEW` vs `DOWNLOAD`):** `view` grants inline preview only (`403 Forbidden` on `/download`). Scriptable uploads (`.html`, `.svg`, `.xml`) are neutralized to `text/plain` with `Content-Security-Policy: default-src 'none'; sandbox` on inline view, and binary Office files (`.docx`, `.xlsx`, `.pptx`) are blocked from auto-downloading inside inline preview.
- **G4 — Owner-Only Controls:** Only the document owner (or an `admin`) can list shares, grant/modify/revoke access, view document audit logs, or delete documents.
- **G5 — Tamper-Evident Append-Only Audit Trail:** Every `register`, `login`, `login_failed`, `logout`, `upload`, `share`, `permission_change`, `revoke`, `view`, `download`, `delete`, `profile_update`, `password_change`, `session_revoke`, and `access_denied` writes a contiguous sequenced (`seq = lastSeq + 1`), SHA-256 hash-chained entry protected by database triggers (`BEFORE UPDATE`/`BEFORE DELETE`) and HTTP `405` guards.
- **Complete Dashboard, Profile & Settings:** Real-time dashboard KPIs, search/filter/sort/pagination across documents and audit logs, display name editing, password rotation (revoking other sessions), and active server-side session management.

---

## Architecture & Tech Stack

- **Backend:** Node.js (v22+/v24+), TypeScript, Express, Helmet, Multer (in-memory 15 MB limit + magic-byte validation), custom sliding-window rate limiter
- **Frontend:** React 18, TypeScript, Vite, Lucide Icons
- **Database:** PostgreSQL (`DATABASE_URL`) in production; built-in SQLite (`node:sqlite`) fallback for zero-setup local dev & Vitest suites
- **Testing:** Vitest + Supertest (`server/src/tests/security.test.ts`)

### Project Structure

```text
├── client/                     # React + Vite frontend
│   └── src/
│       ├── api.ts              # Typed API client (credentials: include)
│       ├── App.tsx             # Sidebar shell, mobile drawer, routing, /share/:token view
│       ├── AuthPage.tsx        # Login & Register (strength meter, confirm password)
│       ├── DashboardPage.tsx   # Real-time KPIs, recent docs & activity, audit status
│       ├── DocumentsPage.tsx   # My Documents & Shared with Me (search, filter, sort, pagination)
│       ├── ShareModal.tsx      # Grant, modify (VIEW <-> DOWNLOAD), copy link, revoke
│       ├── ViewerModal.tsx     # Safe inline preview / binary preview guard
│       ├── AuditPage.tsx       # Enterprise security monitor + live Re-verify button
│       └── ProfileSettingsPage.tsx # Profile stats, password change, active session revocation
├── server/                     # Express + TypeScript backend
│   └── src/
│       ├── app.ts              # Express app factory, Helmet CSP, CORS, error handling
│       ├── index.ts            # Production entrypoint (migrations + serves client/dist)
│       ├── db/
│       │   ├── index.ts        # Postgres / SQLite client factory
│       │   ├── migrate.ts      # Versioned migrations (v1 initial, v2 profile/session/storage)
│       │   ├── postgres.ts     # pg.Pool wrapper with EXCLUSIVE lock for audit txs
│       │   └── sqlite.ts       # node:sqlite wrapper with async tx mutex
│       ├── middleware/
│       │   ├── auth.ts         # Server-side session cookie authentication
│       │   └── rateLimit.ts    # Sliding-window IP rate limiter
│       ├── routes/
│       │   ├── auth.ts         # Register, login, logout, me
│       │   ├── dashboard.ts    # Real dashboard stats & recent activity
│       │   ├── profile.ts      # Profile update, password rotation, session management
│       │   ├── documents.ts    # Upload, list, view, download, share, patch, revoke, delete
│       │   ├── shares.ts       # Token-based authenticated share access
│       │   └── audit.ts        # Scoped audit query, pagination, /verify, 405 guards
│       ├── services/
│       │   ├── audit.ts        # SHA-256 hash chain append & full-chain verifier
│       │   ├── authz.ts        # Central Zero-Trust authorization policy
│       │   ├── fileValidation.ts # Extension allowlist, magic bytes, safe storage keys
│       │   └── security.ts     # scrypt hashing, SHA-256 session tokens, IP helper
│       └── tests/
│           └── security.test.ts # Automated evaluator test suite (Tests 1-14+)
├── render.yaml                 # Render Blueprint (PostgreSQL + Node web service)
├── THREATS.md                  # Detailed threat model & test mappings
└── PROMPTS.md                  # AI-assisted engineering & debugging log
```

---

## Database Design

- `schema_migrations`: tracks applied schema versions (`1`, `2`).
- `users`: `id` (UUID), `email` (unique), `name`, `password_hash` (`scrypt$salt$hash`), `role` (`user`|`admin`), `status`, `created_at`.
- `sessions`: `id` (`SHA-256(token)`), `public_id`, `user_id`, `ip_address`, `user_agent`, `created_at`, `expires_at`, `revoked_at`.
- `documents`: `id` (UUID), `owner_id`, `title`, `original_filename`, `mime_type`, `size_bytes`, `sha256`, `storage_key`, `created_at`, `updated_at`.
- `document_blobs`: `document_id` (PK, FK `ON DELETE CASCADE`), `content` (`BYTEA` / `BLOB`) — ensures persistent storage across ephemeral container restarts.
- `document_shares`: `id`, `document_id`, `user_id`, `permission` (`view`|`download`), `share_token`, `granted_by`, `created_at`, `updated_at`, `revoked_at` (with partial unique index on active shares).
- `audit_logs`: `seq` (contiguous primary key), `id`, `actor_id`, `actor_email`, `action`, `document_id`, `document_owner_id`, `document_title`, `target_user_id`, `target_user_email`, `details`, `ip_address`, `created_at`, `prev_hash`, `entry_hash` + DB triggers blocking `UPDATE`/`DELETE`.

---

## API Documentation

| Method & Endpoint | Auth | Description |
|---|---|---|
| `GET /api/health` | Public | DB connectivity check (`{ ok, dialect }`) |
| `POST /api/auth/register` | Public | Create `user` account + server session |
| `POST /api/auth/login` | Public | Authenticate + set `HttpOnly` cookie |
| `POST /api/auth/logout` | Cookie | Revoke server session & clear cookie |
| `GET /api/auth/me` | Required | Current authenticated user |
| `GET /api/dashboard` | Required | Real stats, recent docs, audit status |
| `GET /api/profile` | Required | Profile info, counts, recent activity |
| `PATCH /api/profile` | Required | Update display name (blocks `role`/`status`/`email`) |
| `POST /api/profile/password` | Required | Verify current password, update hash, revoke other sessions |
| `GET /api/profile/sessions` | Required | List active sessions (`public_id`, IP, UA) |
| `DELETE /api/profile/sessions/:publicId` | Required | Revoke another active session |
| `POST /api/profile/sessions/revoke-others` | Required | Revoke all sessions except current |
| `GET /api/documents` | Required | List owned & shared docs (`search`, `type`, `sharing`, `sort`) |
| `POST /api/documents` | Required | Upload validated file (`multipart/form-data`, max 15 MB) |
| `GET /api/documents/:id` | View+ | Document metadata + active shares (owner/admin) |
| `GET /api/documents/:id/view` | View+ | Inline stream (`no-store`, script neutralization) |
| `GET /api/documents/:id/download` | Download+ | Attachment stream (`403` for `view`-only) |
| `POST /api/documents/:id/shares` | Owner/Admin | Grant access (`view` or `download`) |
| `PATCH /api/documents/:id/shares/:target` | Owner/Admin | Update permission + rotate `share_token` |
| `DELETE /api/documents/:id/shares/:target` | Owner/Admin | Immediately revoke access |
| `DELETE /api/documents/:id` | Owner/Admin | Delete document & blobs (preserves audit log) |
| `GET /api/shares/:token` | Recipient | Resolve token metadata (`403` if revoked or wrong user) |
| `GET /api/shares/:token/view` | Recipient | Inline stream via token |
| `GET /api/shares/:token/download` | Recipient (`download`) | Download stream via token |
| `GET /api/audit` | Owner/Admin | Scoped audit trail (`action`, `documentId`, `search`, `page`) |
| `GET /api/audit/verify` | Required | Full SHA-256 hash-chain verification |

---

## Local Setup & Execution

### Prerequisites
- Node.js v22.5+ or v24+
- npm

### Commands
```powershell
# 1. Install all dependencies
npm run install:all

# 2. (Optional) Copy .env.example to server/.env and configure DATABASE_URL / ADMIN_*

# 3. Run migrations (also runs automatically on server startup)
npm run migrate

# 4a. Development mode (two terminals)
npm --prefix server run dev
npm --prefix client run dev   # Opens on http://127.0.0.1:3000

# 4b. Production build & single-server start
npm run build
npm run start                 # Serves API + React bundle on http://localhost:4000
```

### Environment Variables
See [.env.example](./.env.example):
- `PORT`: Server port (default `4000`)
- `DATABASE_URL`: PostgreSQL connection string (if unset, uses SQLite at `SQLITE_PATH`)
- `DATABASE_SSL`: Force SSL (`true`/`false`)
- `SQLITE_PATH`: Local SQLite file path (default `./data/trustvault.db`)
- `COOKIE_SECURE`: Override `Secure` cookie flag (`true` in HTTPS production)
- `CORS_ORIGIN`: Optional comma-separated allowed origins
- `ADMIN_EMAIL` / `ADMIN_PASSWORD`: Optional seeded admin account on startup

---

## Running Tests

```powershell
npm test
```
Runs [server/src/tests/security.test.ts](./server/src/tests/security.test.ts) covering all 14 evaluator scenarios (G1–G5, IDOR, immediate revocation, permission enforcement, audit tampering/deletion detection, concurrency, profile/role protections, persistent storage across restarts, upload validation, and rate limiting).

---

## Deployment on Render

1. Push your **private** repository to GitHub (keep private until deadline).
2. Use `render.yaml` Blueprint on Render to provision the managed PostgreSQL database (`trustvault-db`) and Node web service (`trustvault`).
3. File blobs are stored in PostgreSQL `BYTEA` (`document_blobs`), so uploaded documents persist across Render redeploys and container restarts without ephemeral disk loss.

---

## Known Limitations

- Rate limiting uses an in-memory per-process sliding window; horizontally scaled multi-instance deployments would require a shared Redis store.
- Office binary formats (`.docx`, `.xlsx`, `.pptx`) do not render inline in browsers; `view`-only recipients see a verified metadata/SHA-256 summary rather than an inline document render.
- File upload cap is 15 MB per file because blobs are stored transactionally inside PostgreSQL `BYTEA`.
