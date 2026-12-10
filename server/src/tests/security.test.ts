import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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

describe('TrustVault Security & Hackathon Evaluator Suite (Tests 1-14)', () => {
  let db: SqliteDbClient;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = new SqliteDbClient(':memory:');
    await runMigrations(db);
    app = createApp(db, { disableRateLimit: true });
  });

  afterEach(async () => {
    await db.close();
  });

  it('TEST 1 & TEST 6: Private by default (User B & User C blocked, IDOR/UUID manipulation refused)', async () => {
    const { agent: userA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
    });
    const { agent: userB } = await registerAgent(app, {
      name: 'User B',
      email: 'userb@example.com',
      password: 'Vault$ecure91!',
    });
    const { agent: userC } = await registerAgent(app, {
      name: 'User C',
      email: 'userc@example.com',
      password: 'Vault$ecure91!',
    });

    const uploadRes = await userA
      .post('/api/documents')
      .field('title', 'Confidential M&A Brief')
      .attach('file', Buffer.from('PRIVATE_CONTENT'), {
        filename: 'brief.txt',
        contentType: 'text/plain',
      });
    expect(uploadRes.status).toBe(201);
    const docId = uploadRes.body.document.id;

    // Neither User B nor User C sees it or can reach any endpoint
    for (const outsider of [userB, userC]) {
      expect((await outsider.get('/api/documents')).body.shared).toHaveLength(0);
      expect((await outsider.get(`/api/documents/${docId}`)).status).toBe(403);
      expect((await outsider.get(`/api/documents/${docId}/view`)).status).toBe(403);
      expect((await outsider.get(`/api/documents/${docId}/download`)).status).toBe(403);
      expect((await outsider.get(`/api/documents/${crypto.randomUUID()}`)).status).toBe(404);
    }
  });

  it('TEST 2 & TEST 7: VIEW permission allows inline view, blocks direct download API & User C access', async () => {
    const { agent: userA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
    });
    const { agent: userB } = await registerAgent(app, {
      name: 'User B',
      email: 'userb@example.com',
      password: 'Vault$ecure91!',
    });
    const { agent: userC } = await registerAgent(app, {
      name: 'User C',
      email: 'userc@example.com',
      password: 'Vault$ecure91!',
    });

    const uploadRes = await userA
      .post('/api/documents')
      .attach('file', Buffer.from('<script>alert("xss")</script>'), {
        filename: 'report.html',
        contentType: 'text/html',
      });
    const docId = uploadRes.body.document.id;

    const shareRes = await userA
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'userb@example.com', permission: 'view' });
    expect(shareRes.status).toBe(201);
    const token = shareRes.body.share.share_token;

    // User B can view (HTML script neutralized + no-store headers)
    const viewRes = await userB.get(`/api/documents/${docId}/view`);
    expect(viewRes.status).toBe(200);
    expect(viewRes.headers['content-type']).toContain('text/plain');
    expect(viewRes.headers['content-security-policy']).toContain('sandbox');
    expect(viewRes.headers['cache-control']).toContain('no-store');
    expect((await userB.get(`/api/shares/${token}/view`)).status).toBe(200);

    // User B cannot call download endpoint directly
    expect((await userB.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await userB.get(`/api/shares/${token}/download`)).status).toBe(403);

    // User C cannot access doc or hijack User B's share token
    expect((await userC.get(`/api/documents/${docId}/view`)).status).toBe(403);
    expect((await userC.get(`/api/shares/${token}`)).status).toBe(403);
    expect((await userC.get(`/api/shares/${token}/view`)).status).toBe(403);
  });

  it('TEST 3 & TEST 4: DOWNLOAD permission works, and REVOCATION immediately blocks every path & share token', async () => {
    const { agent: userA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
    });
    const { agent: userB, res: userBReg } = await registerAgent(app, {
      name: 'User B',
      email: 'userb@example.com',
      password: 'Vault$ecure91!',
    });
    const userBId = userBReg.body.user.id;

    const uploadRes = await userA
      .post('/api/documents')
      .attach('file', Buffer.from('%PDF-1.4 SECRET_PDF_BYTES'), {
        filename: 'contract.pdf',
        contentType: 'application/pdf',
      });
    const docId = uploadRes.body.document.id;

    const shareRes = await userA
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'userb@example.com', permission: 'download' });
    const token1 = shareRes.body.share.share_token;

    // User B can view & download before revoke
    expect((await userB.get(`/api/documents/${docId}/view`)).status).toBe(200);
    const dlRes = await userB.get(`/api/documents/${docId}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('attachment');
    expect((await userB.get(`/api/shares/${token1}/download`)).status).toBe(200);

    // Downgrade permission via PATCH rotates token and immediately blocks old token & download
    const patchRes = await userA
      .patch(`/api/documents/${docId}/shares/${userBId}`)
      .send({ permission: 'view' });
    expect(patchRes.status).toBe(200);
    const token2 = patchRes.body.share.share_token;
    expect(token2).not.toBe(token1);
    expect((await userB.get(`/api/shares/${token1}/download`)).status).toBe(403);
    expect((await userB.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await userB.get(`/api/shares/${token2}/view`)).status).toBe(200);

    // Revoke User B -> immediate refusal across every path
    const revokeRes = await userA.delete(`/api/documents/${docId}/shares/${userBId}`);
    expect(revokeRes.status).toBe(200);

    expect((await userB.get(`/api/documents/${docId}`)).status).toBe(403);
    expect((await userB.get(`/api/documents/${docId}/view`)).status).toBe(403);
    expect((await userB.get(`/api/documents/${docId}/download`)).status).toBe(403);
    expect((await userB.get(`/api/shares/${token1}`)).status).toBe(403);
    expect((await userB.get(`/api/shares/${token2}`)).status).toBe(403);
    expect((await userB.get(`/api/shares/${token2}/view`)).status).toBe(403);
    expect((await userB.get(`/api/shares/${token2}/download`)).status).toBe(403);
  });

  it('TEST 5: Owner-only controls — User B cannot share, modify permissions, revoke, audit, or delete; Admin can', async () => {
    const { agent: userA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
    });
    const { agent: userB, res: userBReg } = await registerAgent(app, {
      name: 'User B',
      email: 'userb@example.com',
      password: 'Vault$ecure91!',
    });
    await registerAgent(app, {
      name: 'User C',
      email: 'userc@example.com',
      password: 'Vault$ecure91!',
    });

    const uploadRes = await userA
      .post('/api/documents')
      .attach('file', Buffer.from('%PDF-1.4 OWNER_ONLY'), {
        filename: 'board.pdf',
        contentType: 'application/pdf',
      });
    const docId = uploadRes.body.document.id;

    await userA
      .post(`/api/documents/${docId}/shares`)
      .send({ email: 'userb@example.com', permission: 'download' });

    expect((await userB.get(`/api/documents/${docId}/shares`)).status).toBe(403);
    expect(
      (await userB.post(`/api/documents/${docId}/shares`).send({ email: 'userc@example.com', permission: 'view' }))
        .status
    ).toBe(403);
    expect(
      (await userB.patch(`/api/documents/${docId}/shares/${userBReg.body.user.id}`).send({ permission: 'view' }))
        .status
    ).toBe(403);
    expect((await userB.delete(`/api/documents/${docId}/shares/${userBReg.body.user.id}`)).status).toBe(403);
    expect((await userB.get(`/api/documents/${docId}/audit`)).status).toBe(403);
    expect((await userB.delete(`/api/documents/${docId}`)).status).toBe(403);

    // Seeded admin can audit & delete
    const adminHash = await hashPassword('Admin$ecure99!');
    await db.execute(
      `INSERT INTO users (id, email, name, password_hash, role, status, created_at)
       VALUES ($1, $2, $3, $4, 'admin', 'active', $5)`,
      [crypto.randomUUID(), 'admin@example.com', 'Admin', adminHash, new Date().toISOString()]
    );
    const admin = request.agent(app);
    await admin.post('/api/auth/login').send({ email: 'admin@example.com', password: 'Admin$ecure99!' });
    expect((await admin.get(`/api/documents/${docId}/audit`)).status).toBe(200);
    expect((await admin.delete(`/api/documents/${docId}`)).status).toBe(200);
  });

  it('TEST 8, TEST 9 & TEST 14: Complete audit entries, HTTP/SQL immutability, tamper & deletion detection', async () => {
    // Empty audit log verifies cleanly
    expect(await verifyAuditChain(db)).toMatchObject({ valid: true, totalEntries: 0 });

    const { agent: userA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
    });
    const { agent: userB, res: userBReg } = await registerAgent(app, {
      name: 'User B',
      email: 'userb@example.com',
      password: 'Vault$ecure91!',
    });
    const userBId = userBReg.body.user.id;

    // Failed login writes login_failed
    expect((await request(app).post('/api/auth/login').send({ email: 'usera@example.com', password: 'WrongPassword!' })).status).toBe(401);
    // Valid login writes login
    expect((await userA.post('/api/auth/login').send({ email: 'usera@example.com', password: 'Vault$ecure91!' })).status).toBe(200);

    const uploadRes = await userA
      .post('/api/documents')
      .field('title', 'Audit Spec')
      .attach('file', Buffer.from('AUDIT_DATA'), {
        filename: 'spec.txt',
        contentType: 'text/plain',
      });
    const docId = uploadRes.body.document.id;

    await userA.post(`/api/documents/${docId}/shares`).send({ email: 'userb@example.com', permission: 'view' });
    await userB.get(`/api/documents/${docId}/view`);
    // Denied download writes access_denied
    expect((await userB.get(`/api/documents/${docId}/download`)).status).toBe(403);
    await userA.patch(`/api/documents/${docId}/shares/${userBId}`).send({ permission: 'download' });
    await userB.get(`/api/documents/${docId}/download`);
    await userA.delete(`/api/documents/${docId}/shares/${userBId}`);
    await userA.delete(`/api/documents/${docId}`);
    await userB.post('/api/auth/logout');

    // Verify exact 1-to-1 document lifecycle actions
    const auditRes = await userA.get(`/api/audit?documentId=${docId}`);
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.entries.map((e: { action: string }) => e.action).reverse();
    expect(actions).toEqual([
      'upload',
      'share',
      'view',
      'access_denied',
      'permission_change',
      'download',
      'revoke',
      'delete',
    ]);
    expect(auditRes.body.stats).toEqual({
      totalEvents: 11, // register + login_failed + login + 8 doc lifecycle events
      logins: 1,
      uploads: 1,
      shares: 2,
      revocations: 1,
    });

    // HTTP mutations refused
    const sampleId = auditRes.body.entries[0].id;
    expect((await userA.post('/api/audit').send({ action: 'fake' })).status).toBe(405);
    expect((await userA.put(`/api/audit/${sampleId}`).send({ action: 'tamper' })).status).toBe(405);
    expect((await userA.delete(`/api/audit/${sampleId}`)).status).toBe(405);

    // SQL triggers block UPDATE & DELETE
    await expect(db.execute("UPDATE audit_logs SET action = 'tampered' WHERE seq = 2")).rejects.toThrow(/append-only/);
    await expect(db.execute('DELETE FROM audit_logs WHERE seq = 2')).rejects.toThrow(/append-only/);

    // TEST 8: Controlled modification detected by verifyAuditChain
    await db.execute('DROP TRIGGER audit_logs_no_update');
    await db.execute("UPDATE audit_logs SET actor_email = 'attacker@evil.com' WHERE seq = 2");
    const modifiedVerify = await verifyAuditChain(db);
    expect(modifiedVerify.valid).toBe(false);
    expect(modifiedVerify.brokenAtSeq).toBe(2);

    // TEST 9: Controlled deletion on a fresh chain detected by verifyAuditChain
    const db2 = new SqliteDbClient(':memory:');
    await runMigrations(db2);
    const app2 = createApp(db2, { disableRateLimit: true });
    await registerAgent(app2, { name: 'One', email: 'one@test.com', password: 'Vault$ecure91!' });
    await registerAgent(app2, { name: 'Two', email: 'two@test.com', password: 'Vault$ecure91!' });
    await registerAgent(app2, { name: 'Three', email: 'three@test.com', password: 'Vault$ecure91!' });
    await db2.execute('DROP TRIGGER audit_logs_no_delete');
    await db2.execute('DELETE FROM audit_logs WHERE seq = 2');
    const deletedVerify = await verifyAuditChain(db2);
    expect(deletedVerify.valid).toBe(false);
    expect(deletedVerify.brokenAtSeq).toBe(2);
    await db2.close();
  });

  it('TEST 10: Simultaneous audit-generating operations keep sequence numbers contiguous and chain valid', async () => {
    const { agent: userA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
    });

    const uploadRes = await userA
      .post('/api/documents')
      .attach('file', Buffer.from('CONCURRENT_BODY'), {
        filename: 'concurrent.txt',
        contentType: 'text/plain',
      });
    const docId = uploadRes.body.document.id;

    const results = await Promise.all(
      Array.from({ length: 12 }, () => userA.get(`/api/documents/${docId}/view`))
    );
    expect(results.every((r) => r.status === 200)).toBe(true);

    const verify = await verifyAuditChain(db);
    expect(verify.valid).toBe(true);
    expect(verify.totalEntries).toBe(14); // 1 register + 1 upload + 12 views
  });

  it('TEST 11: Unauthenticated requests to all protected endpoints are rejected with 401', async () => {
    const randomId = crypto.randomUUID();
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/dashboard')).status).toBe(401);
    expect((await request(app).get('/api/profile')).status).toBe(401);
    expect((await request(app).patch('/api/profile').send({ name: 'Hacker' })).status).toBe(401);
    expect((await request(app).get('/api/documents')).status).toBe(401);
    expect((await request(app).get(`/api/documents/${randomId}`)).status).toBe(401);
    expect((await request(app).get(`/api/documents/${randomId}/view`)).status).toBe(401);
    expect((await request(app).get(`/api/documents/${randomId}/download`)).status).toBe(401);
    expect((await request(app).get('/api/audit')).status).toBe(401);
    expect((await request(app).get('/api/audit/verify')).status).toBe(401);
    expect((await request(app).get('/api/shares/deadbeefdeadbeef')).status).toBe(401);
  });

  it('TEST 12: Blocks unauthorized profile/role modification, enforces password verification & revokes sessions', async () => {
    const { agent: userA, res: regA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
      extra: { role: 'admin' },
    });
    expect(regA.body.user.role).toBe('user');

    // Attempt mass-assignment / role escalation via PATCH /api/profile -> 403
    expect((await userA.patch('/api/profile').send({ name: 'Hacked', role: 'admin' })).status).toBe(403);
    expect((await userA.patch('/api/profile').send({ status: 'suspended' })).status).toBe(403);
    expect((await userA.patch('/api/profile').send({ email: 'other@example.com' })).status).toBe(403);

    // Valid name update works
    const okPatch = await userA.patch('/api/profile').send({ name: 'Alice Updated' });
    expect(okPatch.status).toBe(200);
    expect(okPatch.body.user.name).toBe('Alice Updated');

    // Second session for User A + User B attempting to revoke User A's session
    const secondSession = request.agent(app);
    await secondSession.post('/api/auth/login').send({ email: 'usera@example.com', password: 'Vault$ecure91!' });
    const sessionsRes = await userA.get('/api/profile/sessions');
    expect(sessionsRes.status).toBe(200);
    expect(sessionsRes.body.sessions.length).toBe(2);

    const { agent: userB } = await registerAgent(app, {
      name: 'User B',
      email: 'userb@example.com',
      password: 'Vault$ecure91!',
    });
    const sessionPublicId = sessionsRes.body.sessions[0].id;
    expect((await userB.delete(`/api/profile/sessions/${sessionPublicId}`)).status).toBe(404);

    // Wrong current password rejected
    expect(
      (await userA.post('/api/profile/password').send({ currentPassword: 'Wrong123!', newPassword: 'Vault$ecure92!' }))
        .status
    ).toBe(401);

    // Valid password change revokes secondSession immediately
    const pwRes = await userA
      .post('/api/profile/password')
      .send({ currentPassword: 'Vault$ecure91!', newPassword: 'Vault$ecure92!' });
    expect(pwRes.status).toBe(200);
    expect(pwRes.body.revokedOtherSessions).toBe(1);
    expect((await secondSession.get('/api/auth/me')).status).toBe(401);
    expect((await userA.get('/api/auth/me')).status).toBe(200);

    // Verify dashboard stats reflect real data
    const dashRes = await userA.get('/api/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.auditStatus.valid).toBe(true);
  });

  it('TEST 13: Persistent storage — uploaded document survives database/server restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'trustvault-persist-'));
    const dbFile = path.join(tmpDir, 'vault.db');

    try {
      // Boot instance 1
      const db1 = new SqliteDbClient(dbFile);
      await runMigrations(db1);
      const app1 = createApp(db1, { disableRateLimit: true });

      const { agent: alice1 } = await registerAgent(app1, {
        name: 'Alice',
        email: 'alice@persist.com',
        password: 'Vault$ecure91!',
      });
      const uploadRes = await alice1
        .post('/api/documents')
        .field('title', 'Persistent Contract')
        .attach('file', Buffer.from('%PDF-1.4 PERSISTENT_DATA'), {
          filename: 'persist.pdf',
          contentType: 'application/pdf',
        });
      expect(uploadRes.status).toBe(201);
      const docId = uploadRes.body.document.id;
      await db1.close();

      // Boot instance 2 against the same persisted DB file
      const db2 = new SqliteDbClient(dbFile);
      await runMigrations(db2);
      const app2 = createApp(db2, { disableRateLimit: true });

      const alice2 = request.agent(app2);
      expect(
        (await alice2.post('/api/auth/login').send({ email: 'alice@persist.com', password: 'Vault$ecure91!' })).status
      ).toBe(200);

      const dlRes = await alice2.get(`/api/documents/${docId}/download`);
      expect(dlRes.status).toBe(200);
      expect(dlRes.body.toString()).toBe('%PDF-1.4 PERSISTENT_DATA');
      await db2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('Upload Validation & Rate Limiting: blocks executable/spoofed uploads and throttles brute-force logins', async () => {
    const { agent: userA } = await registerAgent(app, {
      name: 'User A',
      email: 'usera@example.com',
      password: 'Vault$ecure91!',
    });

    // Rejects blocked executable extension
    const exeRes = await userA
      .post('/api/documents')
      .attach('file', Buffer.from('MZ_FAKE_EXE'), {
        filename: 'malware.exe',
        contentType: 'application/octet-stream',
      });
    expect(exeRes.status).toBe(400);

    // Rejects spoofed PDF magic bytes
    const fakePdfRes = await userA
      .post('/api/documents')
      .attach('file', Buffer.from('NOT_A_REAL_PDF'), {
        filename: 'spoof.pdf',
        contentType: 'application/pdf',
      });
    expect(fakePdfRes.status).toBe(400);

    // Rejects empty 0-byte upload
    const emptyRes = await userA
      .post('/api/documents')
      .attach('file', Buffer.alloc(0), {
        filename: 'empty.txt',
        contentType: 'text/plain',
      });
    expect(emptyRes.status).toBe(400);

    // Rate limiting active on default app (30 auth requests per 15m window -> 31st returns 429)
    const rateLimitedApp = createApp(db);
    for (let i = 0; i < 30; i++) {
      await request(rateLimitedApp).post('/api/auth/login').send({ email: 'x@y.com', password: 'bad' });
    }
    const throttled = await request(rateLimitedApp)
      .post('/api/auth/login')
      .send({ email: 'x@y.com', password: 'bad' });
    expect(throttled.status).toBe(429);
  });
});
