# AI Prompts & Engineering Log (`PROMPTS.md`)

> Keep updating this file honestly as you continue working on, testing, and deploying TrustVault. Recording where AI-generated code or assumptions were wrong—and how you caught and fixed them—is explicitly graded.

---

## Session 1 — Architecture, Implementation & Verification

### 1. Native `node:sqlite` + Vitest Module Resolution Failure
- **What happened:** The AI chose Node 24's built-in `node:sqlite` (`import { DatabaseSync } from 'node:sqlite'`) for zero-setup SQLite fallback so no native C++ compilation would be required. When running `npm test` with Vitest 2.1.9, Vite's SSR resolver stripped the `node:` prefix and threw `Error: Failed to load url sqlite (resolved id: sqlite)`.
- **How it was caught & fixed:** Caught immediately when running `vitest run`. Fixed in `server/src/db/sqlite.ts` by loading `node:sqlite` via `createRequire(import.meta.url)('node:sqlite')` (keeping only TypeScript `import type` at the top) so Vitest does not try to bundle the Node built-in.

### 2. Async Transaction Serialization on a Single SQLite Handle
- **What happened:** While designing the SQLite driver wrapper (`SqliteDbClient.transaction`), `tx.query` and `tx.execute` are `async` functions. If two concurrent HTTP requests enter `transaction()` on the same `DatabaseSync` connection and yield at an `await`, SQLite throws `cannot start a transaction within a transaction`.
- **How it was caught & fixed:** Identified during design review and verified with an 8-way parallel `GET /api/documents/:id/view` concurrency test in `server/src/tests/security.test.ts`. Fixed by adding an async promise mutex (`txChain`) inside `SqliteDbClient.transaction` so transactions execute strictly sequentially on the single SQLite handle, mirroring PostgreSQL's `LOCK TABLE audit_logs IN EXCLUSIVE MODE`.

### 3. Client Package Version Mismatch (`@types/react-dom`)
- **What happened:** Initial `client/package.json` specified `@types/react-dom@^18.3.15`, which does not exist in the npm registry (`ETARGET`).
- **How it was caught & fixed:** Caught during `npm install` in `client/`, updated to `@types/react-dom@^18.3.1` and `@types/react@^18.3.12`, and verified `npm run build` succeeded cleanly.

### 4. Stored XSS Risk on Inline Document Viewing & Reverse-Proxy Cookie Flags
- **What happened / Preventive fixes:**
  - Serving uploaded `.html` or `.svg` files inline on the same origin would allow Stored XSS. Fixed in `sendProtectedDocument` (`server/src/routes/documents.ts`) by downgrading active/scriptable MIME types to `text/plain; charset=utf-8` and adding `Content-Security-Policy: default-src 'none'; sandbox` + `X-Content-Type-Options: nosniff`.
  - Setting `Secure` unconditionally in `NODE_ENV=production` breaks local HTTP production smoke-tests. Fixed in `shouldUseSecureCookie` (`server/src/middleware/auth.ts`) to check `req.secure || req.headers['x-forwarded-proto'] === 'https'` (with `app.set('trust proxy', 1)`), and configurable `COOKIE_SECURE`.

### 5. Things Still Left for Manual Verification / Deployment
- [ ] Configure a live PostgreSQL instance (e.g., Render / Neon / Supabase) and run the test/smoke flow against PostgreSQL to verify `BYTEA`, `BIGINT`, and PL/pgSQL triggers end-to-end in production.
- [ ] Deploy to public URL, then test in a private browser window on a separate device (login, upload, share `view` vs `download`, revoke, verify audit trail & chain verification).
- [ ] Replace or upgrade `multer@1.x` to `2.x` if desired after verifying `@types/multer` compatibility.
