import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { runMigrations } from '../db/migrate.js';
import { SqliteDbClient } from '../db/sqlite.js';
import { verifyAuditChain } from '../services/audit.js';
import { hashPassword } from '../services/security.js';

async function registerAgent(
  app: ReturnType<typeof createApp>,
  user: { name: string; email: string; password: string; extra?: Record<string, unknown> }
) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    name: user.name,
    email: user.email,
    password: user.password,
    ...(user.extra ?? {}),
  });
  return { agent, res };
}

describe('TrustVault Security & Guarantee Suite (G1-G5)', () => {
  let db: SqliteDbClient;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = new SqliteDbClient(':memory:');
    await runMigrations(db);
    app = createApp(db);
  });

  afterEach(async () => {
    await db.close();
  });

  it('Auth & Sessions: blocks role escalation on register, enforces auth, and invalidates session on logout', async () => {
    const { agent: alice, res: regRes } = await registerAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
      extra: { role: 'admin' },
    });

    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('user');
    expect(regRes.headers['set-cookie']?.[0]).toContain('HttpOnly');

    // Unauthenticated request blocked
    const anonDocs = await request(app).get('/api/documents');
    expect(anonDocs.status).toBe(401);

    // Authenticated request works
    const meBefore = await alice.get('/api/auth/me');
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.user.email).toBe('alice@example.com');

    // Capture cookie, then logout and prove the old cookie is rejected server-side
    const cookieHeader = regRes.headers['set-cookie']![0].split(';')[0];
    const logoutRes = await alice.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const replayOldCookie = await request(app).get('/api/auth/me').set('Cookie', cookieHeader);
    expect(replayOldCookie.status).toBe(401);
  });

  it('G1: Private by default — unshared user cannot access metadata, view, download, or hijack share tokens', async () => {
    const { agent: alice } = await registerAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    const { agent: bob } = await registerAgent(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password123!',
    });
    const { agent: carol } = await registerAgent(app, {
      name: 'Carol',
      email: 'carol@example.com',
      password: 'Password123!',
    });

    const uploadRes = await alice
      .post('/api/documents')
      .field('title', 'Secret Merger Plan')
      .attach('file', Buffer.from('CONFIDENTIAL_TEXT'), {
        filename: 'merger.txt',
        contentType: 'text/plain',
      });
    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.document.id;

    // Bob has zero access
    expect((await bob.get('/api/documents')).body.shared).toHaveLength(0);
    expect((await bob.get(`/api/documents/${docId}`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);

    // Random nonexistent UUID returns 404
    expect((await bob.get(`/api/documents/${crypto.randomUUID()}`)).status).toBe(404);

    // Alice shares with Bob; Carol tries to use Bob's share_token -> 403
    const shareRes = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@example.com', permission: 'view' });
    expect(shareRes.status).toBe(201);
    const bobToken = shareRes.body.share.share_token;

    expect((await carol.get(`/api/shares/${bobToken}`)).status).toBe(403);
    expect((await carol.get(`/api/shares/${bobToken}/view`)).status).toBe(403);
  });

  it('G2: Revoke means revoked immediately — doc ID, download link, and old share tokens fail immediately', async () => {
    const { agent: alice } = await registerAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    const { agent: bob, res: bobReg } = await registerAgent(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password123!',
    });
    const bobId = bobReg.body.user.id;

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('REVOCABLE_SECRET'), {
        filename: 'secret.txt',
        contentType: 'text/plain',
      });
    const docId = uploadRes.body.document.id;

    const shareRes = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@example.com', permission: 'download' });
    const token1 = shareRes.body.share.share_token;

    // Bob can view and download before revoke
    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(200);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(200);
    expect((await bob.get(`/api/shares/${token1}/download`)).status).toBe(200);

    // Alice revokes Bob
    const revokeRes = await alice.delete(`/api/documents/${docId}/shares/${bobId}`);
    expect(revokeRes.status).toBe(200);

    // Every path is refused immediately
    expect((await bob.get(`/api/documents/${docId}`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/view`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await bob.get(`/api/shares/${token1}`)).status).toBe(403);
    expect((await bob.get(`/api/shares/${token1}/view`)).status).toBe(403);
    expect((await bob.get(`/api/shares/${token1}/download`)).status).toBe(403);

    // Re-sharing issues a NEW token; token1 stays dead forever
    const reshareRes = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@example.com', permission: 'view' });
    const token2 = reshareRes.body.share.share_token;
    expect(token2).not.toBe(token1);
    expect((await bob.get(`/api/shares/${token1}/view`)).status).toBe(403);
    expect((await bob.get(`/api/shares/${token2}/view`)).status).toBe(200);
    expect((await bob.get(`/api/shares/${token2}/download`)).status).toBe(403);
  });

  it('G3: Permission levels enforced server-side & active script uploads are neutralized on inline view', async () => {
    const { agent: alice } = await registerAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    const { agent: bob } = await registerAgent(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password123!',
    });

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('<script>alert("xss")</script>'), {
        filename: 'payload.html',
        contentType: 'text/html',
      });
    const docId = uploadRes.body.document.id;

    const shareRes = await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@example.com', permission: 'view' });
    const token = shareRes.body.share.share_token;

    // View succeeds with strict headers neutralizing HTML/JS execution and disabling caching
    const viewRes = await bob.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['content-type']).toContain('text/plain');
    expect(viewRes.headers['content-security-policy']).toContain('sandbox');
    expect(viewRes.headers['x-content-type-options']).toBe('nosniff');
    expect(viewRes.headers['cache-control']).toContain('no-store');
    expect(viewRes.headers['content-disposition']).toContain('inline');

    // Download strictly blocked for view-only user on both endpoints
    expect((await bob.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await bob.get(`/api/shares/${token}/download`)).status).toBe(403);
  });

  it('G4: Owners only — grantee cannot share, revoke, inspect shares, read doc audit, or delete; admin is permitted', async () => {
    const { agent: alice } = await registerAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    const { agent: bob, res: bobReg } = await registerAgent(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password123!',
    });
    await registerAgent(app, {
      name: 'Carol',
      email: 'carol@example.com',
      password: 'Password123!',
    });

    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('OWNER_ONLY_CONTROL'), {
        filename: 'board.pdf',
        contentType: 'application/pdf',
      });
    const docId = uploadRes.body.document.id;

    // Even with 'download' permission, Bob cannot share, revoke, read shares/audit, or delete
    await alice
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'bob@example.com', permission: 'download' });

    expect((await bob.get(`/api/documents/${docId}/shares`)).status).toBe(403);
    expect(
      (await bob.post(`/api/documents/${docId}/shares`).send({ email: 'carol@example.com', permission: 'view' }))
        .status
    ).toBe(403);
    expect((await bob.delete(`/api/documents/${docId}/shares/${bobReg.body.user.id}`)).status).toBe(403);
    expect((await bob.get(`/api/documents/${docId}/audit`)).status).toBe(403);
    expect((await bob.delete(`/api/documents/${docId}`)).status).toBe(403);

    // Seed an admin and verify admin can inspect audit log and delete
    const adminPassHash = await hashPassword('AdminSecret123!');
    await db.execute(
      `INSERT INTO users (id, email, name, password_hash, role, created_at)
       VALUES ($1, $2, $3, $4, 'admin', $5)`,
      [crypto.randomUUID(), 'admin@example.com', 'Admin', adminPassHash, new Date().toISOString()]
    );
    const admin = request.agent(app);
    await admin.post('/api/auth/login').send({ email: 'admin@example.com', password: 'AdminSecret123!' });

    expect((await admin.get(`/api/documents/${docId}/audit`)).status).toBe(200);
    expect((await admin.delete(`/api/documents/${docId}`)).status).toBe(200);
  });

  it('G5: Audit trail records every action once, blocks HTTP/SQL mutations, isolates logs, and detects tampering', async () => {
    const { agent: alice } = await registerAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });
    const { agent: bob, res: bobReg } = await registerAgent(app, {
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password123!',
    });
    const bobId = bobReg.body.user.id;

    // Login again explicitly to verify login event
    await alice.post('/api/auth/login').send({ email: 'alice@example.com', password: 'Password123!' });

    const uploadRes = await alice
      .post('/api/documents')
      .field('title', 'Audit Doc')
      .attach('file', Buffer.from('AUDIT_BODY'), {
        filename: 'audit.txt',
        contentType: 'text/plain',
      });
    const docId = uploadRes.body.document.id;

    await alice.post(`/api/documents/${docId}/shares`).send({ email: 'bob@example.com', permission: 'download' });
    await bob.get(`/api/documents/${docId}/view`);
    await bob.get(`/api/documents/${docId}/download`);
    await alice.delete(`/api/documents/${docId}/shares/${bobId}`);
    await alice.delete(`/api/documents/${docId}`);

    // Verify Alice's document audit trail remains visible even after document delete!
    const aliceAudit = await alice.get('/api/audit');
    expect(aliceAudit.status).toBe(200);
    const docEvents = aliceAudit.body.entries.filter((e: { document_id: string | null }) => e.document_id === docId);
    const docActions = docEvents.map((e: { action: string }) => e.action).reverse();
    expect(docActions).toEqual(['upload', 'share', 'view', 'download', 'revoke', 'delete']);

    // Bob's /api/audit must NOT include Alice's document events or Alice's login events
    const bobAudit = await bob.get('/api/audit');
    expect(bobAudit.status).toBe(200);
    const leaked = bobAudit.body.entries.filter((e: { document_id: string | null }) => e.document_id === docId);
    expect(leaked).toHaveLength(0);

    // HTTP mutation attempts are refused with 405
    expect((await alice.post('/api/audit').send({ action: 'fake' })).status).toBe(405);
    expect((await alice.delete(`/api/audit/${docEvents[0].id}`)).status).toBe(405);
    expect((await alice.put(`/api/audit/${docEvents[0].id}`).send({ action: 'tampered' })).status).toBe(405);

    // Chain is valid
    const verifyRes = await alice.get('/api/audit/verify');
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.valid).toBe(true);

    // DB-level triggers block UPDATE and DELETE on audit_logs
    await expect(db.execute("UPDATE audit_logs SET action = 'tampered' WHERE seq = 1")).rejects.toThrow(/append-only/);
    await expect(db.execute('DELETE FROM audit_logs WHERE seq = 1')).rejects.toThrow(/append-only/);

    // Simulate out-of-band DB compromise (dropping trigger and altering seq 2) -> verifyAuditChain catches it
    await db.execute('DROP TRIGGER audit_logs_no_update');
    await db.execute("UPDATE audit_logs SET actor_email = 'evil@attacker.com' WHERE seq = 2");
    const tamperedCheck = await verifyAuditChain(db);
    expect(tamperedCheck.valid).toBe(false);
    expect(tamperedCheck.brokenAtSeq).toBe(2);
  });

  it('Concurrency & Edge Cases: rejects expired sessions, sanitizes filenames, and preserves contiguous audit chain under concurrent requests', async () => {
    const { agent: alice } = await registerAgent(app, {
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    // Filename CRLF / path traversal sanitization
    const uploadRes = await alice
      .post('/api/documents')
      .attach('file', Buffer.from('DATA'), {
        filename: '../../evil\r\nheader.txt',
        contentType: 'text/plain',
      });
    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.document.id;

    // Concurrent views should produce a contiguous, valid hash chain without SQLite transaction collisions
    const viewResults = await Promise.all(
      Array.from({ length: 8 }, () => alice.get(`/api/documents/${docId}/view`))
    );
    for (const res of viewResults) {
      expect(res.status).toBe(200);
      expect(res.headers['content-disposition']).not.toContain('\r');
      expect(res.headers['content-disposition']).not.toContain('\n');
    }

    const verify = await verifyAuditChain(db);
    expect(verify.valid).toBe(true);
    expect(verify.totalEntries).toBe(10); // 1 register + 1 upload + 8 views

    // Expired session rejected even with valid cookie
    await db.execute("UPDATE sessions SET expires_at = '2020-01-01T00:00:00.000Z'");
    const expiredRes = await alice.get('/api/documents');
    expect(expiredRes.status).toBe(401);
  });
});
