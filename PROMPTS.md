# AI Prompts & Engineering Log (`PROMPTS.md`)

> Honest record of AI-assisted engineering, issues caught during review/testing/deployment, and how each was resolved.

---

## Session 1 — Initial MVP Architecture, Testing & Render Setup

### 1. Native `node:sqlite` + Vitest Module Resolution Failure
- **What happened:** The AI selected Node 24's built-in `node:sqlite` (`import { DatabaseSync } from 'node:sqlite'`) for zero-setup local SQLite fallback. Running `vitest run` failed immediately with `Error: Failed to load url sqlite (resolved id: sqlite)` because Vitest 2.1.9's SSR resolver stripped the `node:` prefix.
- **How it was caught & fixed:** Caught by running `npm test`. Fixed in `server/src/db/sqlite.ts` by loading `node:sqlite` via `createRequire(import.meta.url)('node:sqlite')` while keeping only `import type` at the top.

### 2. Async Transaction Serialization on a Single SQLite Handle
- **What happened:** Because `SqliteDbClient` executes `async` callbacks inside `transaction()`, two concurrent requests awaiting DB calls on the same `DatabaseSync` connection would overlap `BEGIN IMMEDIATE` and throw `cannot start a transaction within a transaction`.
- **How it was caught & fixed:** Identified during concurrency review and verified with parallel requests in `server/src/tests/security.test.ts`. Fixed by adding an async promise mutex (`txChain`) inside `SqliteDbClient.transaction`.

### 3. Client Dependency Version Error (`@types/react-dom`)
- **What happened:** Initial `client/package.json` specified `@types/react-dom@^18.3.15`, which failed `npm install` with `ETARGET`.
- **How it was caught & fixed:** Caught during `npm install`, corrected to `@types/react-dom@^18.3.1` and `@types/react@^18.3.12`.

### 4. Windows Vite Dev Server `EACCES ::1:5173`
- **What happened:** Running `npm run dev` in `client/` failed on Windows with `Error: listen EACCES: permission denied ::1:5173` due to IPv6 localhost binding / Hyper-V reserved port ranges.
- **How it was caught & fixed:** Caught when running the local dev server; updated `client/vite.config.ts` to bind `host: '127.0.0.1'`, `port: 3000`, `strictPort: false`.

### 5. Render Build `NODE_ENV=production` Skipping `devDependencies`
- **What happened:** `render.yaml` sets `NODE_ENV=production` in `envVars`, which causes `npm install` during Render's build phase to omit `devDependencies` (`typescript`, `vite`), failing the build.
- **How it was caught & fixed:** Caught while preparing Render Blueprint deployment; updated `render.yaml` `buildCommand` to pass `--include=dev` and pinned `"engines": { "node": ">=22.0.0" }` in root `package.json`.

---

## Session 2 — Security Hardening, Complete Features & UI Upgrade

### 6. Permission Update (`PATCH`) Token Handling Inconsistency (`404` vs `403`)
- **What happened:** When adding `PATCH /api/documents/:id/shares/:target` to update share permissions (`view` <-> `download`) and rotate `share_token`, the initial implementation updated `share_token` in place on the existing `document_shares` row. When `TEST 3 & TEST 4` tested the old `token1` after downgrading permission, `GET /api/shares/${token1}/download` returned `404` instead of `403` because `token1` had been overwritten rather than marked revoked.
- **How it was caught & fixed:** Caught by the automated Vitest run (`AssertionError: expected 404 to be 403`). Fixed `PATCH /api/documents/:id/shares/:target` in `server/src/routes/documents.ts` to mark the previous share row `revoked_at = now` and insert a new share row with the updated permission and fresh `share_token`—matching `POST /shares` and preserving full revocation history (`403` + `access_denied` log on stale token reuse).

### 7. Binary `.docx` Auto-Download Risk in Inline Viewer
- **What happened:** During manual browser testing with a `.docx` file, opening `<iframe src="/api/documents/:id/view">` in Chrome would trigger a browser file save dialog because Chrome lacks a native `.docx` inline renderer.
- **How it was caught & fixed:** Caught during manual testing and fixed in `client/src/ViewerModal.tsx` and `client/src/App.tsx`: `ViewerModal` now checks `isInlinePreviewSupported(mimeType)` and renders a verified metadata/SHA-256 preview card for binary Office formats instead of loading them inside an `<iframe>`, while still enforcing `403` on `/download` on the server.

### 8. Server-Side Upload Validation & Magic-Byte Enforcement
- **What happened:** The initial `POST /api/documents` endpoint trusted the client's `file.mimetype` header and accepted any extension, including executables or spoofed PDFs.
- **How it was caught & fixed:** Added `server/src/services/fileValidation.ts` to reject empty files, block executable extensions (`.exe`, `.bat`, `.ps1`, `.sh`, etc.) and PE/ELF binary headers, verify magic bytes for PDF/PNG/JPEG/GIF/WebP/Office OpenXML, and assign server-generated `storage_key`s (`${docId}${ext}`). Updated test fixtures in `security.test.ts` to use genuine `%PDF-1.4` headers and added negative tests for spoofed PDFs and executables.

---

## Remaining Manual Verification Checklist
- [ ] Push updated code to private GitHub repo and confirm Render builds and runs migration `v2` (`add_profile_session_and_storage_metadata`) cleanly against live PostgreSQL.
- [ ] Test all flows in a private/incognito browser window on the live Render URL across two independent accounts.
- [ ] Keep GitHub repository private until the permitted deadline, then switch to public and submit links.
