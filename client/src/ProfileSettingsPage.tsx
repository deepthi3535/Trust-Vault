import { useEffect, useState, type FormEvent } from 'react';
import {
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { api, ApiError, type ProfileData, type SessionInfo, type User } from './api';

interface ProfileSettingsPageProps {
  mode: 'profile' | 'settings';
  user: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
}

type SettingsTab = 'account' | 'security' | 'sessions' | 'privacy';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function summarizeUserAgent(ua: string): string {
  if (!ua || ua === 'unknown') return 'Unknown client';
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
      ? 'Chrome'
      : ua.includes('Firefox/')
        ? 'Firefox'
        : ua.includes('Safari/')
          ? 'Safari'
          : ua.includes('curl')
            ? 'cURL / CLI'
            : 'Browser';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS')
      ? 'macOS'
      : ua.includes('Android')
        ? 'Android'
        : ua.includes('iPhone') || ua.includes('iPad')
          ? 'iOS'
          : ua.includes('Linux')
            ? 'Linux'
            : 'Device';
  return `${browser} on ${os}`;
}

export function ProfileSettingsPage({
  mode,
  user,
  onUserUpdated,
  onLogout,
}: ProfileSettingsPageProps) {
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('account');
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const [fullName, setFullName] = useState(user.name);
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [profileRes, sessionsRes] = await Promise.all([api.getProfile(), api.getSessions()]);
      setProfile(profileRes);
      setSessions(sessionsRes.sessions);
      setFullName(profileRes.user.name);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load profile data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [mode]);

  async function handleSaveName(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSavingName(true);
    try {
      const res = await api.updateProfile({ name: fullName });
      onUserUpdated(res.user);
      setSuccess('Profile name updated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update profile');
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSuccess(
        `Password updated successfully. ${res.revokedOtherSessions} other active session(s) were revoked.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to change password');
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleRevokeSession(publicId: string) {
    setError(null);
    setSuccess(null);
    try {
      await api.revokeSession(publicId);
      setSuccess('Session revoked immediately.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke session');
    }
  }

  async function handleRevokeOthers() {
    setError(null);
    setSuccess(null);
    try {
      const res = await api.revokeOtherSessions();
      setSuccess(`Revoked ${res.revokedCount} other active session(s).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke sessions');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{mode === 'profile' ? 'User Profile' : 'Account & Security Settings'}</h1>
          <p className="page-subtitle">
            {mode === 'profile'
              ? 'Your identity, document ownership metrics, and recent security activity.'
              : 'Manage personal details, password credentials, active sessions, and privacy controls.'}
          </p>
        </div>
        <button type="button" className="btn btn-danger" onClick={onLogout}>
          <LogOut size={15} />
          Sign Out
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="alert alert-success" role="status">
          {success}
        </div>
      )}

      {loading || !profile ? (
        <div className="card">
          <div className="skeleton" style={{ height: 96 }} />
        </div>
      ) : mode === 'profile' ? (
        <>
          <div className="hero-banner-card" style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
              <span className="avatar avatar-lg">{getInitials(profile.user.name)}</span>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{profile.user.name}</h2>
                  <span className="badge badge-info">{profile.user.role}</span>
                  <span className="badge badge-download">{profile.user.status}</span>
                </div>
                <div className="muted" style={{ marginTop: 4 }}>
                  {profile.user.email}
                </div>
                <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                  Member since {new Date(profile.user.created_at).toLocaleDateString()} · Account ID{' '}
                  <span className="mono">{profile.user.id.slice(0, 8)}...</span>
                </div>
              </div>
            </div>
          </div>

          <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <div className="stat-card stat-card-indigo">
              <div>
                <div className="stat-label">Documents Owned</div>
                <div className="stat-value">{profile.stats.ownedDocuments}</div>
              </div>
            </div>
            <div className="stat-card stat-card-emerald">
              <div>
                <div className="stat-label">Shared with Me</div>
                <div className="stat-value">{profile.stats.sharedWithMeDocuments}</div>
              </div>
            </div>
            <div className="stat-card stat-card-violet">
              <div>
                <div className="stat-label">Shared by Me</div>
                <div className="stat-value">{profile.stats.sharedByMeDocuments}</div>
              </div>
            </div>
          </div>

          <div className="two-col-grid">
            <div className="card">
              <div className="section-header">
                <h2>Update Display Name</h2>
              </div>
              <form onSubmit={handleSaveName} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="field">
                  <label htmlFor="profile-name">Full name</label>
                  <input
                    id="profile-name"
                    className="input"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Email address (read-only)</label>
                  <input className="input" type="email" value={profile.user.email} disabled />
                </div>
                <button type="submit" className="btn btn-primary" disabled={savingName}>
                  {savingName ? 'Saving...' : 'Save profile'}
                </button>
              </form>
            </div>

            <div className="card">
              <div className="section-header">
                <h2>Recent Account Activity</h2>
              </div>
              {profile.recentActivity.length === 0 ? (
                <div className="muted">No recent activity found.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Action</th>
                        <th>Time (UTC)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.recentActivity.map((e) => (
                        <tr key={e.id}>
                          <td className="mono">#{e.seq}</td>
                          <td>
                            <span className="badge badge-info">{e.action}</span>
                          </td>
                          <td className="mono muted">
                            {new Date(e.created_at).toISOString().replace('T', ' ').slice(0, 19)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="settings-layout">
          <div className="card" style={{ padding: 10 }}>
            <nav className="nav-group" aria-label="Settings sections">
              <button
                type="button"
                className={`nav-item ${settingsTab === 'account' ? 'active' : ''}`}
                onClick={() => setSettingsTab('account')}
              >
                <UserIcon size={16} />
                Account
              </button>
              <button
                type="button"
                className={`nav-item ${settingsTab === 'security' ? 'active' : ''}`}
                onClick={() => setSettingsTab('security')}
              >
                <KeyRound size={16} />
                Password
              </button>
              <button
                type="button"
                className={`nav-item ${settingsTab === 'sessions' ? 'active' : ''}`}
                onClick={() => setSettingsTab('sessions')}
              >
                <Laptop size={16} />
                Sessions ({sessions.length})
              </button>
              <button
                type="button"
                className={`nav-item ${settingsTab === 'privacy' ? 'active' : ''}`}
                onClick={() => setSettingsTab('privacy')}
              >
                <ShieldCheck size={16} />
                Privacy & Storage
              </button>
            </nav>
          </div>

          <div>
            {settingsTab === 'account' && (
              <div className="card">
                <div className="section-header">
                  <h2>Account Information & Profile</h2>
                </div>
                <form onSubmit={handleSaveName} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="field">
                    <label htmlFor="settings-name">Full name</label>
                    <input
                      id="settings-name"
                      className="input"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label>Email</label>
                    <input className="input" type="email" value={profile.user.email} disabled />
                  </div>
                  <div className="two-col-grid">
                    <div className="field">
                      <label>Account Role</label>
                      <input className="input" type="text" value={profile.user.role} disabled />
                    </div>
                    <div className="field">
                      <label>Status</label>
                      <input className="input" type="text" value={profile.user.status} disabled />
                    </div>
                  </div>
                  <div className="field">
                    <label>Created At (UTC)</label>
                    <input className="input mono" type="text" value={profile.user.created_at} disabled />
                  </div>
                  <div>
                    <button type="submit" className="btn btn-primary" disabled={savingName}>
                      {savingName ? 'Saving...' : 'Update Account'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {settingsTab === 'security' && (
              <div className="card">
                <div className="section-header">
                  <div>
                    <h2>Password Management</h2>
                    <div className="muted">
                      Changing your password automatically revokes all other active sessions.
                    </div>
                  </div>
                </div>
                <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="field">
                    <label htmlFor="cur-pw">Current password</label>
                    <input
                      id="cur-pw"
                      className="input"
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="new-pw">New password (min 8 chars)</label>
                    <input
                      id="new-pw"
                      className="input"
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="conf-pw">Confirm new password</label>
                    <input
                      id="conf-pw"
                      className="input"
                      type="password"
                      required
                      minLength={8}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                    />
                  </div>
                  <div>
                    <button type="submit" className="btn btn-primary" disabled={changingPassword}>
                      <Lock size={14} />
                      {changingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {settingsTab === 'sessions' && (
              <div className="card">
                <div className="section-header">
                  <div>
                    <h2>Active Server-Side Sessions</h2>
                    <div className="muted">
                      Sessions are stored hashed (<span className="mono">SHA-256</span>) on the server with{' '}
                      <span className="mono">HttpOnly</span> cookies.
                    </div>
                  </div>
                  {sessions.length > 1 && (
                    <button type="button" className="btn btn-sm btn-danger" onClick={handleRevokeOthers}>
                      Revoke All Other Sessions
                    </button>
                  )}
                </div>

                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Session / Client</th>
                        <th>IP Address</th>
                        <th>Started</th>
                        <th>Expires</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sessions.map((s) => (
                        <tr key={s.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <span style={{ fontWeight: 600 }}>{summarizeUserAgent(s.user_agent)}</span>
                              {s.is_current && <span className="badge badge-download">Current</span>}
                            </div>
                            <div className="muted mono" title={s.user_agent} style={{ fontSize: '0.73rem' }}>
                              ID: {s.id.slice(0, 8)}...
                            </div>
                          </td>
                          <td className="mono">{s.ip_address}</td>
                          <td className="muted">{new Date(s.created_at).toLocaleString()}</td>
                          <td className="muted">{new Date(s.expires_at).toLocaleDateString()}</td>
                          <td>
                            {s.is_current ? (
                              <span className="muted">Active</span>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                onClick={() => handleRevokeSession(s.id)}
                              >
                                <Trash2 size={13} />
                                Revoke
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {settingsTab === 'privacy' && (
              <div className="card">
                <div className="section-header">
                  <h2>Privacy & Zero-Trust Architecture</h2>
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    color: 'var(--muted)',
                    fontSize: '0.9rem',
                  }}
                >
                  <li>
                    <strong style={{ color: 'var(--text)' }}>Private by Default:</strong> Uploaded files are
                    stored in database blob storage (<span className="mono">document_blobs</span>) and never
                    exposed at public URLs.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text)' }}>No Client-Side Trust:</strong> Every view,
                    download, share, revoke, and delete request re-evaluates your live database permissions on
                    the backend.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text)' }}>Zero-Cache Delivery:</strong> Document streams send{' '}
                    <span className="mono">Cache-Control: no-store, private</span> so revoked documents cannot be
                    reloaded from browser caches.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text)' }}>Tamper-Evident Audit:</strong> All security actions
                    are SHA-256 hash-chained and protected by append-only database triggers.
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
