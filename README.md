# TrustVault

**TrustVault** is a zero-trust document-sharing web application where documents are private by default, permissions (`view` vs `download`) and ownership are enforced server-side on every request, revocation takes effect immediately across all links and IDs, and every security-relevant action is recorded in a tamper-evident, hash-chained append-only audit trail.

## Tech Stack

- **Backend:** Node.js (v22+/v24), TypeScript, Express, Helmet, Multer
- **Frontend:** React 18, TypeScript, Vite, Lucide Icons
- **Database:** PostgreSQL (`DATABASE_URL`) for production deployments, with built-in SQLite (`node:sqlite`) fallback for zero-setup local development and automated tests
- **Testing:** Vitest + Supertest

---

## Core Guarantees

- **G1 — Server-Side Authorization:** Every document metadata, view, download, share, and audit endpoint authenticates the session cookie server-side and checks ownership, admin role, or an active share row. File bytes live in the database (`document_blobs`), never in a static public folder.
- **G2 — Immediate Revocation:** Revoking a share marks `revoked_at` in `document_shares` immediately. All direct document routes (`/api/documents/:id/...`) and share token routes (`/api/shares/:token/...`) check live database state with `Cache-Control: no-store, private`.
- **G3 — Permission Enforcement:** `view` shares allow inline viewing only (`403` on `/download`). Scriptable uploads (HTML, SVG, JS, XML) are neutralized to `text/plain` with `Content-Security-Policy: default-src 'none'; sandbox` on inline view.
- **G4 — Owner-Only Controls:** Only the document owner (or an `admin`) can list shares, grant access, revoke access, view document audit logs, or delete the document.
- **G5 — Tamper-Evident Append-Only Audit Trail:** Every `register`, `login`, `logout`, `upload`, `share`, `revoke`, `view`, `download`, `delete`, and `access_denied` writes a contiguous sequenced (`seq = lastSeq + 1`), SHA-256 hash-chained entry protected by database triggers (`BEFORE UPDATE`/`BEFORE DELETE`) and `405 Method Not Allowed` HTTP guards. `GET /api/audit/verify` validates the entire chain.

---

## Local Setup & Running

### Prerequisites
- **Node.js v22.5+ or v24+** (includes built-in `node:sqlite`)
- **npm**
- Optional: **PostgreSQL** (if you set `DATABASE_URL`; otherwise SQLite is used automatically at `server/data/trustvault.db`)

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Configure environment (optional for local SQLite)
Copy `.env.example` to `server/.env` if you want to customize `PORT`, `DATABASE_URL`, or seed an admin account (`ADMIN_EMAIL` / `ADMIN_PASSWORD`).

### 3. Run database migrations
```bash
npm run migrate
```
*(Migrations also run automatically on server startup.)*

### 4. Run in development mode
Start the backend API (port `4000`) and Vite frontend (port `3000`, proxies `/api` to `4000`) in two terminals:

```bash
# Terminal 1
npm --prefix server run dev

# Terminal 2
npm --prefix client run dev
```
Open http://127.0.0.1:3000

### 5. Build & run in production mode (single server)
```bash
npm run build
npm run start
```
Express serves both `/api/*` and the compiled React bundle from `client/dist` on `PORT` (default `4000`).

---

## Running the Security & Functional Tests

```bash
npm test
```
This runs `server/src/tests/security.test.ts` against a real in-memory SQLite database with full migrations and append-only triggers, testing:
- Server-side session lifecycle, role-escalation blocking, and cookie invalidation on logout
- G1 unshared access refusal & share-token hijacking prevention
- G2 immediate revocation across document IDs, download links, and share tokens
- G3 `view` vs `download` enforcement & Stored XSS neutralization
- G4 owner-only share/revoke/delete/audit enforcement
- G5 completeness, HTTP `405` & SQL trigger immutability, owner log isolation, and hash-chain tamper detection
- Concurrency, filename sanitization, and session expiration

See [THREATS.md](./THREATS.md) for the full threat model.

---

## Deploying to Render (PostgreSQL + Node)

1. Push your **private** GitHub repository (keep it private until the hackathon deadline).
2. On Render, create a **Blueprint** from your repo using `render.yaml` (provisions a managed PostgreSQL database + Node web service automatically).
3. Optionally set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the Render service's Environment tab if you want a seeded admin user.
4. Open your deployed public URL in a private browser window to verify end-to-end flows.
