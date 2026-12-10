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

export interface PasswordEvaluation {
  minLength: boolean;
  maxLength: boolean;
  uppercase: boolean;
  lowercase: boolean;
  digit: boolean;
  special: boolean;
  noSpaces: boolean;
  notCommon: boolean;
  noPersonalInfo: boolean;
  allValid: boolean;
  strengthLabel: 'Weak' | 'Medium' | 'Strong' | 'Very Strong';
  strengthColor: string;
  strengthPct: number;
}

export function evaluatePassword(
  password: string,
  ctx: { email?: string; name?: string } = {}
): PasswordEvaluation {
  const minLength = password.length >= 8;
  const maxLength = password.length <= 128;
  const uppercase = /[A-Z]/.test(password);
  const lowercase = /[a-z]/.test(password);
  const digit = /[0-9]/.test(password);
  const special = /[!@#$%^&*_\-+=()[\]{}|:;,.?/~`<>\\]/.test(password);
  const noSpaces = password.length > 0 && !/\s/.test(password);

  const lower = password.toLowerCase();
  const stripped = lower.replace(/[^a-z0-9]/g, '').replace(/\d+$/, '');
  const notCommon =
    password.length > 0 &&
    !COMMON_WEAK_PASSWORDS.has(lower) &&
    !(stripped.length >= 4 && COMMON_WEAK_BASES.has(stripped));

  let noPersonalInfo = true;
  if (password.length > 0) {
    if (ctx.email) {
      const emailLower = ctx.email.trim().toLowerCase();
      const localPart = emailLower.split('@')[0] || '';
      if ((emailLower.length >= 3 && lower.includes(emailLower)) || (localPart.length >= 3 && lower.includes(localPart))) {
        noPersonalInfo = false;
      }
    }
    if (ctx.name) {
      const tokens = ctx.name
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length >= 3);
      if (tokens.some((t) => lower.includes(t))) {
        noPersonalInfo = false;
      }
    }
  }

  const allValid =
    minLength &&
    maxLength &&
    uppercase &&
    lowercase &&
    digit &&
    special &&
    noSpaces &&
    notCommon &&
    noPersonalInfo;

  let score = 0;
  if (minLength) score += 1;
  if (uppercase) score += 1;
  if (lowercase) score += 1;
  if (digit) score += 1;
  if (special) score += 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;

  if (!noSpaces || !notCommon || !noPersonalInfo || score <= 2) {
    return {
      minLength,
      maxLength,
      uppercase,
      lowercase,
      digit,
      special,
      noSpaces,
      notCommon,
      noPersonalInfo,
      allValid,
      strengthLabel: 'Weak',
      strengthColor: '#EF4444',
      strengthPct: password ? 25 : 0,
    };
  }
  if (score <= 4 || !allValid) {
    return {
      minLength,
      maxLength,
      uppercase,
      lowercase,
      digit,
      special,
      noSpaces,
      notCommon,
      noPersonalInfo,
      allValid,
      strengthLabel: 'Medium',
      strengthColor: '#F59E0B',
      strengthPct: 50,
    };
  }
  if (score <= 5) {
    return {
      minLength,
      maxLength,
      uppercase,
      lowercase,
      digit,
      special,
      noSpaces,
      notCommon,
      noPersonalInfo,
      allValid,
      strengthLabel: 'Strong',
      strengthColor: '#38BDF8',
      strengthPct: 75,
    };
  }
  return {
    minLength,
    maxLength,
    uppercase,
    lowercase,
    digit,
    special,
    noSpaces,
    notCommon,
    noPersonalInfo,
    allValid,
    strengthLabel: 'Very Strong',
    strengthColor: '#22C55E',
    strengthPct: 100,
  };
}
