import crypto from 'node:crypto';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { runMigrations } from '../db/migrate.js';
import { SqliteDbClient } from '../db/sqlite.js';
import { hashPassword, hashSessionToken } from '../services/security.js';

describe('TrustVault Advanced Password Security & Auth Hardening Suite (Tests 1-18)', () => {
  let db: SqliteDbClient;
  let capturedResetTokens: Array<{ email: string; token: string; expiresAt: string }>;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = new SqliteDbClient(':memory:');
    await runMigrations(db);
    capturedResetTokens = [];
    app = createApp(db, {
      disableRateLimit: true,
      onPasswordResetToken: (info) => {
        capturedResetTokens.push(info);
      },
    });
  });

  afterEach(async () => {
    await db.close();
  });

  it('Tests 1-8: Rejects weak, short, missing-class, space-containing, personal, common, and mismatched passwords', async () => {
    const baseUser = {
      name: 'Alice Wonder',
      email: 'alice.wonder@company.com',
    };

    const invalidCases: Array<{ label: string; password: string; confirmPassword?: string }> = [
      { label: '1. shorter than 8 chars', password: 'Aa1!xyz' },
      { label: '2. missing uppercase', password: 'vault$ecure91!' },
      { label: '3. missing lowercase', password: 'VAULT$ECURE91!' },
      { label: '4. missing digit', password: 'Vault$ecure!!' },
      { label: '5. missing special char', password: 'VaultSecure91' },
      { label: '6. contains space', password: 'Vault $ecure91!' },
      { label: '7a. common weak password (Password123!)', password: 'Password123!' },
      { label: '7b. common weak password (Qwerty123!)', password: 'Qwerty123!' },
      { label: '7c. contains user email local-part', password: 'My!Alice.Wonder99' },
      { label: '7d. contains user name token', password: 'Super!Wonder99' },
      {
        label: '8. mismatched confirmation',
        password: 'Vault$ecure91!',
        confirmPassword: 'Vault$ecure92!',
      },
    ];

    for (const tc of invalidCases) {
      const res = await request(app)
        .post('/api/auth/register')
        .send({
          ...baseUser,
          password: tc.password,
          ...(tc.confirmPassword !== undefined
            ? { confirmPassword: tc.confirmPassword }
            : { confirmPassword: tc.password }),
        });
      expect(res.status, tc.label).toBe(400);
    }

    // Also verify password-change endpoint enforces the exact same policy and confirmation
    const reg = await request.agent(app).post('/api/auth/register').send({
      ...baseUser,
      password: 'Vault$ecure91!',
      confirmPassword: 'Vault$ecure91!',
    });
    expect(reg.status).toBe(201);

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: baseUser.email, password: 'Vault$ecure91!' });

    expect(
      (
        await agent.post('/api/profile/password').send({
          currentPassword: 'Vault$ecure91!',
          newPassword: 'short',
          confirmPassword: 'short',
        })
      ).status
    ).toBe(400);

    expect(
      (
        await agent.post('/api/profile/password').send({
          currentPassword: 'Vault$ecure91!',
          newPassword: 'Vault$ecure92!',
          confirmPassword: 'Mismatch$ecure92!',
        })
      ).status
    ).toBe(400);
  });

  it('Tests 9, 12 & 13: Accepts strong password & long passphrase, hashes with salted Argon2id, never leaks hashes', async () => {
    const strongPassphrase = 'Correct!Horse99Battery&StapleVaultKey2026';
    const res1 = await request(app).post('/api/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: strongPassphrase,
      confirmPassword: strongPassphrase,
    });
    expect(res1.status).toBe(201);
    expect(JSON.stringify(res1.body)).not.toContain('argon2id');
    expect(JSON.stringify(res1.body)).not.toContain('password_hash');
    expect(res1.body.user.password_hash).toBeUndefined();

    // Second user with same password gets a unique salt & different hash
    const res2 = await request(app).post('/api/auth/register').send({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      password: strongPassphrase,
      confirmPassword: strongPassphrase,
    });
    expect(res2.status).toBe(201);

    const users = await db.query<{ email: string; password_hash: string }>(
      'SELECT email, password_hash FROM users ORDER BY email ASC'
    );
    expect(users).toHaveLength(2);
    expect(users[0].password_hash.startsWith('argon2id$')).toBe(true);
    expect(users[1].password_hash.startsWith('argon2id$')).toBe(true);
    expect(users[0].password_hash).not.toBe(users[1].password_hash);
    expect(users[0].password_hash).not.toContain(strongPassphrase);

    // Legacy scrypt hash still logs in AND transparently upgrades to argon2id
    const legacySalt = crypto.randomBytes(16).toString('hex');
    const legacyKey = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt('Legacy$Vault91!', legacySalt, 64, { N: 16384, r: 8, p: 1 }, (err, k) =>
        err ? reject(err) : resolve(k)
      );
    });
    await db.execute(
      `INSERT INTO users (id, email, name, password_hash, role, status, created_at)
       VALUES ($1, $2, $3, $4, 'user', 'active', $5)`,
      [
        crypto.randomUUID(),
        'legacy@example.com',
        'Legacy User',
        `scrypt$${legacySalt}$${legacyKey.toString('hex')}`,
        new Date().toISOString(),
      ]
    );
    const legacyLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'legacy@example.com', password: 'Legacy$Vault91!' });
    expect(legacyLogin.status).toBe(200);
    const upgraded = await db.queryOne<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE email = $1',
      ['legacy@example.com']
    );
    expect(upgraded?.password_hash.startsWith('argon2id$')).toBe(true);
  });

  it('Tests 10 & 11: Rejects invalid credentials uniformly and throttles repeated failed logins without permanent lockout', async () => {
    const throttledApp = createApp(db); // rate limit & per-email login throttle enabled

    await request(throttledApp).post('/api/auth/register').send({
      name: 'Target User',
      email: 'target@example.com',
      password: 'Vault$ecure91!',
      confirmPassword: 'Vault$ecure91!',
    });

    // Unknown email vs wrong password return identical generic message
    const unknownRes = await request(throttledApp)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'Vault$ecure91!' });
    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body.error).toBe('Invalid email or password');

    // 5 failed login attempts trigger temporary throttle on 6th attempt
    for (let i = 0; i < 5; i++) {
      const bad = await request(throttledApp)
        .post('/api/auth/login')
        .send({ email: 'target@example.com', password: `Wrong$Pass${i}!` });
      expect(bad.status).toBe(401);
      expect(bad.body.error).toBe('Invalid email or password');
    }

    const blocked = await request(throttledApp)
      .post('/api/auth/login')
      .send({ email: 'target@example.com', password: 'Vault$ecure91!' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers['retry-after']).toBeDefined();
  });

  it('Tests 14, 15 & 16: Blocks role escalation, rotates & invalidates sessions on password change and logout, and blocks cross-site CSRF', async () => {
    const alice1 = request.agent(app);
    const regRes = await alice1.post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Vault$ecure91!',
      confirmPassword: 'Vault$ecure91!',
      role: 'admin',
    });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.role).toBe('user');

    // CSRF protection rejects cross-site Origin / Sec-Fetch-Site
    const csrfRes = await alice1
      .post('/api/auth/logout')
      .set('Origin', 'https://evil-attacker.com');
    expect(csrfRes.status).toBe(403);

    const fetchSiteRes = await alice1
      .patch('/api/profile')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ name: 'Pwned' });
    expect(fetchSiteRes.status).toBe(403);

    // Role modification blocked on PATCH /api/profile
    expect((await alice1.patch('/api/profile').send({ role: 'admin' })).status).toBe(403);

    // Second active session
    const alice2 = request.agent(app);
    await alice2.post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Vault$ecure91!',
    });

    const oldCookie1 = regRes.headers['set-cookie']![0].split(';')[0];

    // Password change rotates alice1's session token AND revokes alice2
    const pwRes = await alice1.post('/api/profile/password').send({
      currentPassword: 'Vault$ecure91!',
      newPassword: 'Vault$ecure92!',
      confirmPassword: 'Vault$ecure92!',
    });
    expect(pwRes.status).toBe(200);
    expect(pwRes.body.revokedOtherSessions).toBe(1);

    // Old alice1 cookie & alice2 session are both dead; rotated alice1 session works
    expect((await request(app).get('/api/auth/me').set('Cookie', oldCookie1)).status).toBe(401);
    expect((await alice2.get('/api/auth/me')).status).toBe(401);
    expect((await alice1.get('/api/auth/me')).status).toBe(200);

    // Logout invalidates the rotated session
    const rotatedCookie = pwRes.headers['set-cookie']![0].split(';')[0];
    expect((await alice1.post('/api/auth/logout')).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', rotatedCookie)).status).toBe(401);
  });

  it('Tests 17 & 18: Password reset enforces non-enumeration, expiration, single-use, policy, and invalidates all sessions', async () => {
    const alice = request.agent(app);
    await alice.post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@reset.com',
      password: 'Vault$ecure91!',
      confirmPassword: 'Vault$ecure91!',
    });

    // Unknown email returns identical 200 without creating any token
    const unknownReset = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'unknown@reset.com' });
    expect(unknownReset.status).toBe(200);
    expect(capturedResetTokens).toHaveLength(0);

    // Real user gets a 256-bit cryptographically random token (never returned in HTTP response!)
    const knownReset = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'alice@reset.com' });
    expect(knownReset.status).toBe(200);
    expect(knownReset.body.message).toBe(unknownReset.body.message);
    expect(JSON.stringify(knownReset.body)).not.toContain('token');
    expect(capturedResetTokens).toHaveLength(1);

    const token1 = capturedResetTokens[0].token;
    expect(token1.length).toBeGreaterThanOrEqual(64);

    // Weak password during reset is rejected without consuming the token
    const weakReset = await request(app).post('/api/auth/reset-password').send({
      token: token1,
      newPassword: 'weak',
      confirmPassword: 'weak',
    });
    expect(weakReset.status).toBe(400);

    // Valid strong password succeeds and invalidates existing sessions
    const okReset = await request(app).post('/api/auth/reset-password').send({
      token: token1,
      newPassword: 'Vault$ecure99!',
      confirmPassword: 'Vault$ecure99!',
    });
    expect(okReset.status).toBe(200);
    expect((await alice.get('/api/auth/me')).status).toBe(401);

    // TEST 18: Reusing the same reset token is rejected
    const replayReset = await request(app).post('/api/auth/reset-password').send({
      token: token1,
      newPassword: 'Vault$ecure100!',
      confirmPassword: 'Vault$ecure100!',
    });
    expect(replayReset.status).toBe(400);

    // TEST 17: Expired reset token is rejected
    await request(app).post('/api/auth/forgot-password').send({ email: 'alice@reset.com' });
    expect(capturedResetTokens).toHaveLength(2);
    const token2 = capturedResetTokens[1].token;
    const token2Hash = hashSessionToken(token2);
    await db.execute("UPDATE password_reset_tokens SET expires_at = '2020-01-01T00:00:00.000Z' WHERE token_hash = $1", [
      token2Hash,
    ]);

    const expiredReset = await request(app).post('/api/auth/reset-password').send({
      token: token2,
      newPassword: 'Vault$ecure101!',
      confirmPassword: 'Vault$ecure101!',
    });
    expect(expiredReset.status).toBe(400);

    // Ensure hashPassword works directly too
    expect((await hashPassword('Vault$ecure99!')).startsWith('argon2id$')).toBe(true);
  });
});
