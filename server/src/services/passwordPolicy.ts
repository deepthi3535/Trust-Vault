const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password123!',
  'password1!',
  'p@ssw0rd',
  'p@ssword1',
  'passw0rd',
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty',
  'qwerty123',
  'qwerty123!',
  'admin123',
  'admin@123',
  'admin123!',
  'administrator',
  'welcome1',
  'welcome1!',
  'welcome@123',
  'letmein',
  'letmein1!',
  'iloveyou',
  'abc123',
  'monkey',
  'dragon',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'changeme',
  'changeme1!',
  'trustvault',
  'trustvault1!',
  'test@123',
  'test@1234',
  'user@123',
]);

const COMMON_WEAK_BASES = new Set([
  'password',
  'passw0rd',
  'qwerty',
  'admin',
  'administrator',
  'welcome',
  'letmein',
  'iloveyou',
  'changeme',
  'trustvault',
  'football',
  'baseball',
  'dragon',
  'monkey',
  'sunshine',
  'princess',
  'abcdef',
  '123456',
  '12345678',
]);

export interface PasswordValidationContext {
  email?: string;
  name?: string;
}

export interface PasswordPolicyResult {
  valid: boolean;
  error: string | null;
}

export function isCommonWeakPassword(password: string): boolean {
  const lower = password.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    return true;
  }
  const stripped = lower.replace(/[^a-z0-9]/g, '').replace(/\d+$/, '');
  return stripped.length >= 4 && COMMON_WEAK_BASES.has(stripped);
}

export function validatePasswordPolicy(
  password: unknown,
  ctx: PasswordValidationContext = {}
): PasswordPolicyResult {
  if (typeof password !== 'string' || password.length === 0) {
    return { valid: false, error: 'Password is required' };
  }
  if (password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters' };
  }
  if (/\s/.test(password)) {
    return { valid: false, error: 'Password must not contain spaces or whitespace' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one uppercase letter (A-Z)' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one lowercase letter (a-z)' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, error: 'Password must contain at least one numerical digit (0-9)' };
  }
  if (!/[!@#$%^&*_\-+=()[\]{}|:;,.?/~`<>\\]/.test(password)) {
    return {
      valid: false,
      error: 'Password must contain at least one special character (e.g. ! @ # $ % ^ & * _ -)',
    };
  }
  if (isCommonWeakPassword(password)) {
    return { valid: false, error: 'Password is too common or easily guessed' };
  }

  const lowerPassword = password.toLowerCase();
  if (ctx.email) {
    const emailLower = ctx.email.trim().toLowerCase();
    const localPart = emailLower.split('@')[0] || '';
    if (emailLower.length >= 3 && lowerPassword.includes(emailLower)) {
      return { valid: false, error: 'Password must not contain your email address' };
    }
    if (localPart.length >= 3 && lowerPassword.includes(localPart)) {
      return { valid: false, error: 'Password must not contain your email username' };
    }
  }

  if (ctx.name) {
    const nameTokens = ctx.name
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);
    for (const token of nameTokens) {
      if (lowerPassword.includes(token)) {
        return { valid: false, error: 'Password must not contain your name' };
      }
    }
  }

  return { valid: true, error: null };
}
