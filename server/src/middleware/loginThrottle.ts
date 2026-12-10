interface AttemptRecord {
  failures: number;
  windowStart: number;
  lockedUntil: number;
}

export class LoginThrottle {
  private readonly attempts = new Map<string, AttemptRecord>();

  constructor(
    private readonly options: {
      maxFailures?: number;
      windowMs?: number;
      cooldownMs?: number;
      disabled?: boolean;
    } = {}
  ) {}

  private get maxFailures(): number {
    return this.options.maxFailures ?? 5;
  }

  private get windowMs(): number {
    return this.options.windowMs ?? 15 * 60 * 1000;
  }

  private get cooldownMs(): number {
    return this.options.cooldownMs ?? 60 * 1000;
  }

  checkBlocked(email: string): { blocked: boolean; retryAfterSec: number } {
    if (this.options.disabled || !email) {
      return { blocked: false, retryAfterSec: 0 };
    }
    const rec = this.attempts.get(email.toLowerCase());
    if (!rec) return { blocked: false, retryAfterSec: 0 };

    const now = Date.now();
    if (rec.lockedUntil > now) {
      return {
        blocked: true,
        retryAfterSec: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
      };
    }

    if (now - rec.windowStart > this.windowMs) {
      this.attempts.delete(email.toLowerCase());
    }
    return { blocked: false, retryAfterSec: 0 };
  }

  recordFailure(email: string): void {
    if (this.options.disabled || !email) return;
    const key = email.toLowerCase();
    const now = Date.now();
    const existing = this.attempts.get(key);

    if (!existing || now - existing.windowStart > this.windowMs) {
      this.attempts.set(key, { failures: 1, windowStart: now, lockedUntil: 0 });
      return;
    }

    const failures = existing.failures + 1;
    const lockedUntil = failures >= this.maxFailures ? now + this.cooldownMs : 0;
    this.attempts.set(key, {
      failures,
      windowStart: existing.windowStart,
      lockedUntil,
    });
  }

  recordSuccess(email: string): void {
    if (!email) return;
    this.attempts.delete(email.toLowerCase());
  }
}
