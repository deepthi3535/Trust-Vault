import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api, ApiError, type User } from './api';

interface AuthPageProps {
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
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

  if (score <= 1) return { label: 'Weak', color: '#ef4444', pct: 25 };
  if (score <= 2) return { label: 'Fair', color: '#f59e0b', pct: 50 };
  if (score <= 3) return { label: 'Good', color: '#3b82f6', pct: 75 };
  return { label: 'Strong', color: '#10b981', pct: 100 };
}

export function AuthPage({ mode, onSwitchMode, onAuthenticated }: AuthPageProps) {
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
    <div className="auth-page">
      <div className="auth-header">
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <span className="brand-badge">
            <ShieldCheck size={19} />
          </span>
          <span className="brand-wordmark" style={{ fontSize: '1.35rem' }}>
            Docu<span className="brand-wordmark-accent">Shield</span>
          </span>
        </div>

        <h1>{mode === 'login' ? 'Welcome Back' : 'Create Your Account'}</h1>
        <p className="muted" style={{ margin: 0 }}>
          {mode === 'login'
            ? 'Sign in to access your encrypted vault and shared documents.'
            : 'Join DocuShield to share confidential documents with Zero-Trust control.'}
        </p>
      </div>

      <div className={`auth-card ${mode === 'register' ? 'auth-card-wide' : ''}`}>
        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 15 }}>
          {mode === 'register' ? (
            <div className="auth-two-col">
              <div className="field">
                <label htmlFor="auth-name">Full Name</label>
                <input
                  id="auth-name"
                  className="input"
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                />
              </div>

              <div className="field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  className="input"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="auth-email">Email</label>
              <input
                id="auth-email"
                className="input"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
              />
            </div>
          )}

          <div className={mode === 'register' ? 'auth-two-col' : ''}>
            <div className="field">
              <label htmlFor="auth-password">Password</label>
              <div className="input-with-btn">
                <input
                  id="auth-password"
                  className="input"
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
                  className="eye-btn"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {mode === 'register' && password.length > 0 && (
                <div>
                  <div className="strength-bar">
                    <div
                      className="strength-fill"
                      style={{ width: `${strength.pct}%`, background: strength.color }}
                    />
                  </div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 600, color: strength.color, marginTop: 3 }}>
                    Strength: {strength.label}
                  </div>
                </div>
              )}
            </div>

            {mode === 'register' && (
              <div className="field">
                <label htmlFor="auth-confirm">Confirm Password</label>
                <div className="input-with-btn">
                  <input
                    id="auth-confirm"
                    className="input"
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
                    className="eye-btn"
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    onClick={() => setShowConfirm((v) => !v)}
                  >
                    {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}
          </div>

          <button className="btn btn-primary" type="submit" disabled={busy} style={{ marginTop: 6, padding: '11px 16px' }}>
            <Lock size={15} />
            {busy
              ? mode === 'login'
                ? 'Signing In...'
                : 'Creating Account...'
              : mode === 'login'
                ? 'Login'
                : 'Create Account'}
          </button>
        </form>

        <div style={{ marginTop: 18, textAlign: 'center', fontSize: '0.88rem' }}>
          <span className="muted">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          </span>
          <button
            type="button"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--primary)',
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0,
              fontSize: '0.88rem',
            }}
            onClick={() => {
              setError(null);
              setConfirmPassword('');
              onSwitchMode(mode === 'login' ? 'register' : 'login');
            }}
          >
            {mode === 'login' ? 'Register here' : 'Login here'}
          </button>
        </div>
      </div>
    </div>
  );
}
