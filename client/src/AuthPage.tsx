import { useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { api, ApiError, type User } from './api';
import { ObsidianVisual } from './components/ObsidianVisual';
import { PasswordPolicyChecklist } from './components/PasswordPolicyChecklist';
import { evaluatePassword } from './utils/passwordPolicy';

interface AuthPageProps {
  initialMode?: 'login' | 'register';
  onAuthenticated: (user: User) => void;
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

  const evaluation = evaluatePassword(password, { email, name });
  const passwordsMismatch =
    mode === 'register' && confirmPassword.length > 0 && password !== confirmPassword;
  const canSubmitRegister =
    mode === 'register' &&
    name.trim().length > 0 &&
    email.trim().length > 0 &&
    evaluation.allValid &&
    password === confirmPassword;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (!evaluation.allValid) {
        setError('Please satisfy all password security requirements.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password, confirmPassword });
      setPassword('');
      setConfirmPassword('');
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="obs-auth-shell">
      <section className="obs-auth-left">
        <ObsidianVisual />
      </section>

      <section className="obs-auth-right">
        <AnimatePresence mode="wait">
          <motion.div
            key={mode}
            className="obs-auth-card"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            <div style={{ marginBottom: 22 }}>
              <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
                {mode === 'login' ? 'Sign In to TrustVault' : 'Create Security Profile'}
              </h2>
              <p className="obs-muted" style={{ margin: '6px 0 0' }}>
                {mode === 'login'
                  ? 'Enter your credentials to access your private document vault.'
                  : 'Uploaded documents remain private by default until shared.'}
              </p>
            </div>

            {error && (
              <div className="obs-alert obs-alert-error" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {mode === 'register' && (
                <div className="obs-field">
                  <label htmlFor="auth-name">Full Name</label>
                  <input
                    id="auth-name"
                    className="obs-input"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                  />
                </div>
              )}

              <div className="obs-field">
                <label htmlFor="auth-email">Email</label>
                <input
                  id="auth-email"
                  className="obs-input"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                />
              </div>

              <div className="obs-field">
                <label htmlFor="auth-password">Password</label>
                <div className="obs-eye-wrap">
                  <input
                    id="auth-password"
                    className="obs-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === 'login' ? 'Enter your password' : 'Strong password (8–128 chars)'
                    }
                  />
                  <button
                    type="button"
                    className="obs-eye-btn"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {mode === 'register' && (
                  <PasswordPolicyChecklist password={password} evaluation={evaluation} />
                )}
              </div>

              {mode === 'register' && (
                <div className="obs-field">
                  <label htmlFor="auth-confirm">Confirm Password</label>
                  <div className="obs-eye-wrap">
                    <input
                      id="auth-confirm"
                      className="obs-input"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                    />
                    <button
                      type="button"
                      className="obs-eye-btn"
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      onClick={() => setShowConfirm((v) => !v)}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {passwordsMismatch && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--danger)', fontWeight: 600 }}>
                      Passwords do not match
                    </div>
                  )}
                </div>
              )}

              <button
                className="obs-btn obs-btn-primary"
                type="submit"
                disabled={busy || (mode === 'register' && !canSubmitRegister)}
                style={{ marginTop: 8, padding: '12px 16px' }}
              >
                <Lock size={15} />
                {busy
                  ? mode === 'login'
                    ? 'Authenticating...'
                    : 'Creating Account...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>

            <div
              style={{
                marginTop: 20,
                paddingTop: 16,
                borderTop: '1px solid var(--border)',
                textAlign: 'center',
                fontSize: '0.86rem',
              }}
            >
              <span className="obs-muted">
                {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
              </span>
              <button
                type="button"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--accent)',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: '0.86rem',
                }}
                onClick={() => {
                  setError(null);
                  setPassword('');
                  setConfirmPassword('');
                  setMode(mode === 'login' ? 'register' : 'login');
                }}
              >
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </div>
          </motion.div>
        </AnimatePresence>
      </section>
    </div>
  );
}
