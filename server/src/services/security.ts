import crypto from 'node:crypto';
import type { Request } from 'express';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

const ARGON2_MEMORY = 65536; // 64 MiB
const ARGON2_PASSES = 3;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAGLEN = 32;

type Argon2Fn = (
  algorithm: 'argon2id' | 'argon2i' | 'argon2d',
  parameters: {
    message: string | Buffer;
    nonce: Buffer;
    parallelism: number;
    memory: number;
    passes: number;
    tagLength: number;
  },
  callback: (err: Error | null, derivedKey: Buffer) => void
) => void;

function getNativeArgon2(): Argon2Fn | null {
  const fn = (crypto as unknown as { argon2?: Argon2Fn }).argon2;
  return typeof fn === 'function' ? fn : null;
}

async function hashScrypt(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function hashPassword(password: string): Promise<string> {
  const argon2 = getNativeArgon2();
  if (!argon2) {
    return hashScrypt(password);
  }

  const nonce = crypto.randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    argon2(
      'argon2id',
      {
        message: password,
        nonce,
        parallelism: ARGON2_PARALLELISM,
        memory: ARGON2_MEMORY,
        passes: ARGON2_PASSES,
        tagLength: ARGON2_TAGLEN,
      },
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      }
    );
  });

  return `argon2id$m=${ARGON2_MEMORY},t=${ARGON2_PASSES},p=${ARGON2_PARALLELISM}$${nonce.toString('hex')}$${derived.toString('hex')}`;
}

export function needsPasswordRehash(storedHash: string): boolean {
  return getNativeArgon2() !== null && !storedHash.startsWith('argon2id$');
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');

  if (parts[0] === 'argon2id' && parts.length === 4) {
    const argon2 = getNativeArgon2();
    if (!argon2) return false;
    const [, paramStr, saltHex, hashHex] = parts;
    const mMatch = /m=(\d+)/.exec(paramStr);
    const tMatch = /t=(\d+)/.exec(paramStr);
    const pMatch = /p=(\d+)/.exec(paramStr);
    if (!mMatch || !tMatch || !pMatch) return false;

    const nonce = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    if (nonce.length === 0 || expected.length === 0) return false;

    const derived = await new Promise<Buffer>((resolve, reject) => {
      argon2(
        'argon2id',
        {
          message: password,
          nonce,
          parallelism: Number(pMatch[1]),
          memory: Number(mMatch[1]),
          passes: Number(tMatch[1]),
          tagLength: expected.length,
        },
        (err, key) => {
          if (err) reject(err);
          else resolve(key);
        }
      );
    });

    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  if (parts[0] === 'scrypt' && parts.length === 3) {
    const [, salt, hashHex] = parts;
    const expected = Buffer.from(hashHex, 'hex');
    if (expected.length === 0) return false;
    const derived = await new Promise<Buffer>((resolve, reject) => {
      crypto.scrypt(password, salt, expected.length, SCRYPT_PARAMS, (err, key) => {
        if (err) reject(err);
        else resolve(key);
      });
    });
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }

  return false;
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}
