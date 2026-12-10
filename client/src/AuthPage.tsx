import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api, ApiError, type User } from './api';
import { SecurityNodesFlow3D, SecurityVault3D } from './components/Security3D';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
  onAuthenticated: (user: User) => void;
}

function getPasswordStrength(password: string): { label: string; color: string; pct: number } {
  if (!password) return { label: '', color: 'transparent', pct: 0 };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { label: 'Weak', color: '#E64F65', pct: 25 };
  if (score <= 2) return { label: 'Fair', color: '#F2A63B', pct: 50 };
  if (score <= 3) return { label: 'Good', color: '#328BFF', pct: 75 };
  return { label: 'Strong', color: '#16A36A', pct: 100 };
}

export function AuthPage({ initialMode = 'login', onAuthenticated }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const strength = getPasswordStrength(password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Passwords do not match');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters');
        return;
      }
    }

    setBusy(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password });
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tv-auth-shell">
      {/* Left 3D Futuristic Security Showcase */}
      <section className="tv-auth-left">
        <div className="tv-brand">
          <span className="tv-brand-icon">
            <ShieldCheck size={20} />
          </span>
          <span className="tv-brand-text">
            Trust<span className="tv-brand-accent">Vault</span>
          </span>
        </div>

        <div className="tv-auth-hero-copy">
          <div className="tv-auth-pill">
            <span className="tv-pulse-dot" />
            <span>Zero-Trust Security Studio</span>
          </div>
          <h1 className="tv-auth-headline">
            Your Data. <span>Your Control.</span>
          </h1>
          <p className="tv-auth-desc">
            Securely share confidential documents with intelligent zero-trust protection,
            immediate link revocation, and a tamper-evident SHA-256 audit chain.
          </p>
        </div>

        <SecurityVault3D />

        <SecurityNodesFlow3D />
      </section>

      {/* Right Glassmorphic Auth Form */}
      <section className="tv-auth-right">
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            className="tv-auth-card"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.22 }}
          >
            <div style={{ marginBottom: 20 }}>
              <h2 style={{ margin: 0, fontSize: '1.55rem', fontWeight: 800, letterSpacing: '-0.025em' }}>
                {mode === 'login' ? 'Welcome Back' : 'Create Your Vault Account'}
              </h2>
              <p className="tv-muted" style={{ margin: '6px 0 0' }}>
                {mode === 'login'
                  ? 'Authenticate with server-verified session credentials.'
                  : 'Documents you upload are private by default until explicitly shared.'}
              </p>
            </div>

            {error && (
              <div className="tv-alert tv-alert-error" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {mode === 'register' && (
                <div className="tv-field">
                  <label htmlFor="auth-name">Full Name</label>
                  <input
                    id="auth-name"
                    className="tv-input"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                  />
                </div>
              )}

              <div className="tv-field">
                <label htmlFor="auth-email">Email Address</label>
                <input
                  id="auth-email"
                  className="tv-input"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>

              <div className="tv-field">
                <label htmlFor="auth-password">Password</label>
                <div className="tv-eye-wrap">
                  <input
                    id="auth-password"
                    className="tv-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                  />
                  <button
                    type="button"
                    className="tv-eye-btn"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {mode === 'register' && password.length > 0 && (
                  <div>
                    <div className="tv-strength-bar">
                      <div
                        className="tv-strength-fill"
                        style={{ width: `${strength.pct}%`, background: strength.color }}
                      />
                    </div>
                    <div style={{ fontSize: '0.74rem', fontWeight: 700, color: strength.color, marginTop: 3 }}>
                      Password Strength: {strength.label}
                    </div>
                  </div>
                )}
              </div>

              {mode === 'register' && (
                <div className="tv-field">
                  <label htmlFor="auth-confirm">Confirm Password</label>
                  <div className="tv-eye-wrap">
                    <input
                      id="auth-confirm"
                      className="tv-input"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                    />
                    <button
                      type="button"
                      className="tv-eye-btn"
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      onClick={() => setShowConfirm((v) => !v)}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              )}

              <button
                className="tv-btn tv-btn-primary"
                type="submit"
                disabled={busy}
                style={{ marginTop: 6, padding: '12px 18px' }}
              >
                <Lock size={15} />
                {busy
                  ? mode === 'login'
                    ? 'Verifying Credentials...'
                    : 'Creating Vault Account...'
                  : mode === 'login'
                    ? 'Sign In to TrustVault'
                    : 'Create Account'}
              </button>
            </form>

            <div
              style={{
                marginTop: 20,
                paddingTop: 16,
                borderTop: '1px solid var(--border)',
                textAlign: 'center',
                fontSize: '0.88rem',
              }}
            >
              <span className="tv-muted">
                {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
              </span>
              <button
                type="button"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--violet)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: '0.88rem',
                }}
                onClick={() => {
                  setError(null);
                  setConfirmPassword('');
                  setMode(mode === 'login' ? 'register' : 'login');
                }}
              >
                {mode === 'login' ? 'Create account' : 'Sign in instead'}
              </button>
            </div>
          </motion.div>
        </AnimatePresence>
      </section>
    </div>
  );
}
