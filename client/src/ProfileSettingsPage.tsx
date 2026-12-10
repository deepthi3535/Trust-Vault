import { useEffect, useState, type FormEvent } from 'react';
import {
  Edit3,
  Info,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { api, ApiError, type ProfileData, type SessionInfo, type User } from './api';
import { ProfileSecurity3D } from './components/Security3D';

interface ProfileSettingsPageProps {
  mode: 'profile' | 'settings';
  user: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
}

type SettingsTab = 'general' | 'account' | 'security' | 'password' | 'sessions' | 'privacy';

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
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingProfile, setEditingProfile] = useState(false);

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
      setEditingProfile(false);
      setSuccess('Profile updated successfully.');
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
        `Password updated. ${res.revokedOtherSessions} other active session(s) were revoked.`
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
      <div className="tv-page-header">
        <div>
          <h1 className="tv-page-title">
            {mode === 'profile' ? 'User Security Profile' : 'Account & Security Settings'}
          </h1>
          <p className="tv-muted" style={{ margin: '4px 0 0' }}>
            {mode === 'profile'
              ? 'Cryptographic identity, vault ownership metrics, and recent security activity.'
              : 'Manage general details, password credentials, active sessions, and privacy controls.'}
          </p>
        </div>
        <button type="button" className="tv-btn tv-btn-danger" onClick={onLogout}>
          <LogOut size={15} />
          Sign Out
        </button>
      </div>

      {error && (
        <div className="tv-alert tv-alert-error" role="alert">
          {error}
        </div>
      )}
      {success && (
        <div className="tv-alert tv-alert-success" role="status">
          {success}
        </div>
      )}

      {loading || !profile ? (
        <div className="tv-card">
          <div className="tv-skeleton" style={{ height: 96 }} />
        </div>
      ) : mode === 'profile' ? (
        <>
          <div className="tv-hero-banner" style={{ gridTemplateColumns: '1fr auto', marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
              <ProfileSecurity3D initials={getInitials(profile.user.name)} />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{profile.user.name}</h2>
                  <span className="tv-badge tv-badge-violet">{profile.user.role}</span>
                  <span className="tv-badge tv-badge-success">{profile.user.status}</span>
                </div>
                <div className="tv-muted" style={{ marginTop: 4 }}>
                  {profile.user.email}
                </div>
                <div className="tv-muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                  Joined {new Date(profile.user.created_at).toLocaleDateString()} · ID{' '}
                  <span className="tv-mono">{profile.user.id.slice(0, 8)}...</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="tv-btn tv-btn-primary"
              onClick={() => setEditingProfile((v) => !v)}
            >
              <Edit3 size={15} />
              {editingProfile ? 'Cancel Edit' : 'Edit Profile'}
            </button>
          </div>

          <div className="tv-stats-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <div className="tv-stat-card tv-stat-accent-violet">
              <div>
                <div className="tv-stat-label">Owned Documents</div>
                <div className="tv-stat-value">{profile.stats.ownedDocuments}</div>
              </div>
            </div>
            <div className="tv-stat-card tv-stat-accent-cyan">
              <div>
                <div className="tv-stat-label">Shared With Me</div>
                <div className="tv-stat-value">{profile.stats.sharedWithMeDocuments}</div>
              </div>
            </div>
            <div className="tv-stat-card tv-stat-accent-emerald">
              <div>
                <div className="tv-stat-label">Shared By Me</div>
                <div className="tv-stat-value">{profile.stats.sharedByMeDocuments}</div>
              </div>
            </div>
          </div>

          <div className="tv-two-col">
            <div className="tv-card">
              <div className="tv-section-header">
                <h2>Profile Information</h2>
              </div>
              {editingProfile ? (
                <form onSubmit={handleSaveName} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="tv-field">
                    <label htmlFor="profile-name">Full Name</label>
                    <input
                      id="profile-name"
                      className="tv-input"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div className="tv-field">
                    <label>Email Address (read-only)</label>
                    <input className="tv-input" type="email" value={profile.user.email} disabled />
                  </div>
                  <button type="submit" className="tv-btn tv-btn-primary" disabled={savingName}>
                    {savingName ? 'Saving...' : 'Save Profile'}
                  </button>
                </form>
              ) : (
                <div className="tv-table-wrap">
                  <table>
                    <tbody>
                      <tr>
                        <th>Full Name</th>
                        <td>{profile.user.name}</td>
                      </tr>
                      <tr>
                        <th>Email</th>
                        <td>{profile.user.email}</td>
                      </tr>
                      <tr>
                        <th>Role</th>
                        <td>
                          <span className="tv-badge tv-badge-violet">{profile.user.role}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Status</th>
                        <td>
                          <span className="tv-badge tv-badge-success">{profile.user.status}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Created (UTC)</th>
                        <td className="tv-mono">{profile.user.created_at}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="tv-card">
              <div className="tv-section-header">
                <h2>Recent Account Activity</h2>
              </div>
              {profile.recentActivity.length === 0 ? (
                <div className="tv-muted">No recent activity found.</div>
              ) : (
                <div className="tv-table-wrap">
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
                          <td className="tv-mono">#{e.seq}</td>
                          <td>
                            <span className="tv-badge tv-badge-blue">{e.action}</span>
                          </td>
                          <td className="tv-mono tv-muted">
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
        <div className="tv-settings-layout">
          <div className="tv-card" style={{ padding: 10 }}>
            <nav className="tv-nav-list" aria-label="Settings sections">
              <button
                type="button"
                className={`tv-nav-btn ${settingsTab === 'general' ? 'active' : ''}`}
                onClick={() => setSettingsTab('general')}
              >
                <Settings size={16} />
                General
              </button>
              <button
                type="button"
                className={`tv-nav-btn ${settingsTab === 'account' ? 'active' : ''}`}
                onClick={() => setSettingsTab('account')}
              >
                <Info size={16} />
                Account Information
              </button>
              <button
                type="button"
                className={`tv-nav-btn ${settingsTab === 'security' ? 'active' : ''}`}
                onClick={() => setSettingsTab('security')}
              >
                <ShieldCheck size={16} />
                Security
              </button>
              <button
                type="button"
                className={`tv-nav-btn ${settingsTab === 'password' ? 'active' : ''}`}
                onClick={() => setSettingsTab('password')}
              >
                <KeyRound size={16} />
                Password
              </button>
              <button
                type="button"
                className={`tv-nav-btn ${settingsTab === 'sessions' ? 'active' : ''}`}
                onClick={() => setSettingsTab('sessions')}
              >
                <Laptop size={16} />
                Sessions ({sessions.length})
              </button>
              <button
                type="button"
                className={`tv-nav-btn ${settingsTab === 'privacy' ? 'active' : ''}`}
                onClick={() => setSettingsTab('privacy')}
              >
                <UserIcon size={16} />
                Privacy
              </button>
            </nav>
          </div>

          <div>
            {settingsTab === 'general' && (
              <div className="tv-card">
                <div className="tv-section-header">
                  <h2>General Profile Settings</h2>
                </div>
                <form onSubmit={handleSaveName} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="tv-field">
                    <label htmlFor="settings-name">Full Name</label>
                    <input
                      id="settings-name"
                      className="tv-input"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div className="tv-field">
                    <label>Email Address</label>
                    <input className="tv-input" type="email" value={profile.user.email} disabled />
                  </div>
                  <div>
                    <button type="submit" className="tv-btn tv-btn-primary" disabled={savingName}>
                      {savingName ? 'Saving...' : 'Update Display Name'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {settingsTab === 'account' && (
              <div className="tv-card">
                <div className="tv-section-header">
                  <h2>Account Information</h2>
                </div>
                <div className="tv-table-wrap">
                  <table>
                    <tbody>
                      <tr>
                        <th>Account ID</th>
                        <td className="tv-mono">{profile.user.id}</td>
                      </tr>
                      <tr>
                        <th>Email</th>
                        <td>{profile.user.email}</td>
                      </tr>
                      <tr>
                        <th>Role (Server-Locked)</th>
                        <td>
                          <span className="tv-badge tv-badge-violet">{profile.user.role}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Status</th>
                        <td>
                          <span className="tv-badge tv-badge-success">{profile.user.status}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Created At (UTC)</th>
                        <td className="tv-mono">{profile.user.created_at}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {settingsTab === 'security' && (
              <div className="tv-card">
                <div className="tv-section-header">
                  <h2>Zero-Trust Security Guarantees</h2>
                </div>
                <div className="tv-timeline">
                  <div className="tv-timeline-item">
                    <ShieldCheck size={18} color="#16A36A" />
                    <div>
                      <strong>Server-Side Session Hashing</strong>
                      <div className="tv-muted" style={{ fontSize: '0.82rem' }}>
                        Cookies store 256-bit opaque tokens while the database stores only their SHA-256 digest.
                      </div>
                    </div>
                  </div>
                  <div className="tv-timeline-item">
                    <Lock size={18} color="#7138E8" />
                    <div>
                      <strong>Role Escalation Locked</strong>
                      <div className="tv-muted" style={{ fontSize: '0.82rem' }}>
                        Users cannot elevate their account role through profile updates or registration payloads.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {settingsTab === 'password' && (
              <div className="tv-card">
                <div className="tv-section-header">
                  <div>
                    <h2>Change Password</h2>
                    <div className="tv-muted">
                      Requires current password verification and revokes all other active sessions.
                    </div>
                  </div>
                </div>
                <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="tv-field">
                    <label htmlFor="cur-pw">Current Password</label>
                    <input
                      id="cur-pw"
                      className="tv-input"
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </div>
                  <div className="tv-field">
                    <label htmlFor="new-pw">New Password (min 8 characters)</label>
                    <input
                      id="new-pw"
                      className="tv-input"
                      type="password"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="tv-field">
                    <label htmlFor="conf-pw">Confirm New Password</label>
                    <input
                      id="conf-pw"
                      className="tv-input"
                      type="password"
                      required
                      minLength={8}
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                    />
                  </div>
                  <div>
                    <button type="submit" className="tv-btn tv-btn-primary" disabled={changingPassword}>
                      <Lock size={14} />
                      {changingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {settingsTab === 'sessions' && (
              <div className="tv-card">
                <div className="tv-section-header">
                  <div>
                    <h2>Active Server-Side Sessions</h2>
                    <div className="tv-muted">
                      Stored hashed (<span className="tv-mono">SHA-256</span>) on the backend with{' '}
                      <span className="tv-mono">HttpOnly</span> cookies.
                    </div>
                  </div>
                  {sessions.length > 1 && (
                    <button type="button" className="tv-btn tv-btn-sm tv-btn-danger" onClick={handleRevokeOthers}>
                      Revoke All Other Sessions
                    </button>
                  )}
                </div>

                <div className="tv-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Client / Session</th>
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
                              {s.is_current && <span className="tv-badge tv-badge-success">Current</span>}
                            </div>
                            <div className="tv-muted tv-mono" title={s.user_agent} style={{ fontSize: '0.73rem' }}>
                              ID: {s.id.slice(0, 8)}...
                            </div>
                          </td>
                          <td className="tv-mono">{s.ip_address}</td>
                          <td className="tv-muted">{new Date(s.created_at).toLocaleString()}</td>
                          <td className="tv-muted">{new Date(s.expires_at).toLocaleDateString()}</td>
                          <td>
                            {s.is_current ? (
                              <span className="tv-muted">Active</span>
                            ) : (
                              <button
                                type="button"
                                className="tv-btn tv-btn-sm tv-btn-danger"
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
              <div className="tv-card">
                <div className="tv-section-header">
                  <h2>Privacy & Data Protection</h2>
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
                    <strong style={{ color: 'var(--text)' }}>Private by Default:</strong> Uploaded files reside
                    in database blob storage (<span className="tv-mono">document_blobs</span>) with zero public
                    static URLs.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text)' }}>Zero-Cache Delivery:</strong> View and download
                    responses return <span className="tv-mono">Cache-Control: no-store, private</span> so revoked
                    documents cannot be reloaded from caches.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text)' }}>Tamper-Evident Audit:</strong> Every action is
                    SHA-256 hash-chained and protected by database append-only triggers.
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
