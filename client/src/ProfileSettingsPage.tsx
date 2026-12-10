import { useEffect, useState, type FormEvent } from 'react';
import {
  Eye,
  EyeOff,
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
import { PasswordPolicyChecklist } from './components/PasswordPolicyChecklist';
import { ProfileCard } from './components/ProfileCard';
import { LoadingSkeleton, PageHeader, StatCard } from './components/ui';
import { evaluatePassword } from './utils/passwordPolicy';

interface ProfileSettingsPageProps {
  mode: 'profile' | 'settings';
  user: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

type SettingsTab = 'general' | 'profile' | 'security' | 'password' | 'sessions' | 'privacy';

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
  onNotify,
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
  const [showCurPw, setShowCurPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfPw, setShowConfPw] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const newPwEval = evaluatePassword(newPassword, { email: user.email, name: user.name });
  const newPwMismatch = confirmNewPassword.length > 0 && newPassword !== confirmNewPassword;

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
    setSavingName(true);
    try {
      const res = await api.updateProfile({ name: fullName });
      onUserUpdated(res.user);
      setEditingProfile(false);
      onNotify('Profile updated successfully.');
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

    if (!newPwEval.allValid) {
      setError('New password does not satisfy all security requirements');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match');
      return;
    }

    setChangingPassword(true);
    try {
      const res = await api.changePassword({
        currentPassword,
        newPassword,
        confirmPassword: confirmNewPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify(`Password updated. ${res.revokedOtherSessions} other active session(s) revoked.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to change password');
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleRevokeSession(publicId: string) {
    setError(null);
    try {
      await api.revokeSession(publicId);
      onNotify('Session revoked immediately.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke session');
    }
  }

  async function handleRevokeOthers() {
    setError(null);
    try {
      const res = await api.revokeOtherSessions();
      onNotify(`Revoked ${res.revokedCount} other active session(s).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to revoke sessions');
    }
  }

  return (
    <div>
      <PageHeader
        title={mode === 'profile' ? 'User Security Profile' : 'Account & Security Settings'}
        description={
          mode === 'profile'
            ? 'Enterprise identity overview, vault metrics, and recent account activity.'
            : 'Manage general preferences, password credentials, active sessions, and privacy controls.'
        }
        actions={
          <button type="button" className="obs-btn obs-btn-danger" onClick={onLogout}>
            <LogOut size={15} />
            Sign Out
          </button>
        }
      />

      {error && (
        <div className="obs-alert obs-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading || !profile ? (
        <div className="obs-card">
          <LoadingSkeleton rows={4} />
        </div>
      ) : mode === 'profile' ? (
        <>
          <ProfileCard
            profile={profile}
            editing={editingProfile}
            onToggleEdit={() => setEditingProfile((v) => !v)}
          />

          <div
            className="obs-stats-grid"
            style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
          >
            <StatCard label="Owned Documents" value={profile.stats.ownedDocuments} />
            <StatCard label="Shared With Me" value={profile.stats.sharedWithMeDocuments} />
            <StatCard label="Shared By Me" value={profile.stats.sharedByMeDocuments} />
          </div>

          <div className="obs-two-col">
            <div className="obs-card">
              <div className="obs-section-head">
                <h2>Profile Details</h2>
              </div>
              {editingProfile ? (
                <form onSubmit={handleSaveName} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="obs-field">
                    <label htmlFor="profile-name">Full Name</label>
                    <input
                      id="profile-name"
                      className="obs-input"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div className="obs-field">
                    <label>Email Address (read-only)</label>
                    <input className="obs-input" type="email" value={profile.user.email} disabled />
                  </div>
                  <button type="submit" className="obs-btn obs-btn-primary" disabled={savingName}>
                    {savingName ? 'Saving...' : 'Save Profile'}
                  </button>
                </form>
              ) : (
                <div className="obs-table-wrap">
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
                          <span className="obs-badge obs-badge-violet">{profile.user.role}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Status</th>
                        <td>
                          <span className="obs-badge obs-badge-success">{profile.user.status}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Created (UTC)</th>
                        <td className="obs-mono">{profile.user.created_at}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="obs-card">
              <div className="obs-section-head">
                <h2>Recent Account Activity</h2>
              </div>
              {profile.recentActivity.length === 0 ? (
                <div className="obs-muted">No recent activity found.</div>
              ) : (
                <div className="obs-table-wrap">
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
                          <td className="obs-mono">#{e.seq}</td>
                          <td>
                            <span className="obs-badge obs-badge-sky">{e.action}</span>
                          </td>
                          <td className="obs-mono obs-muted">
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
        <div className="obs-settings-layout">
          <div className="obs-card" style={{ padding: 10 }}>
            <nav className="obs-nav-group" aria-label="Settings sections">
              <button
                type="button"
                className={`obs-nav-item ${settingsTab === 'general' ? 'active' : ''}`}
                onClick={() => setSettingsTab('general')}
              >
                <Settings size={16} />
                General Settings
              </button>
              <button
                type="button"
                className={`obs-nav-item ${settingsTab === 'profile' ? 'active' : ''}`}
                onClick={() => setSettingsTab('profile')}
              >
                <Info size={16} />
                Profile Information
              </button>
              <button
                type="button"
                className={`obs-nav-item ${settingsTab === 'security' ? 'active' : ''}`}
                onClick={() => setSettingsTab('security')}
              >
                <ShieldCheck size={16} />
                Account Security
              </button>
              <button
                type="button"
                className={`obs-nav-item ${settingsTab === 'password' ? 'active' : ''}`}
                onClick={() => setSettingsTab('password')}
              >
                <KeyRound size={16} />
                Change Password
              </button>
              <button
                type="button"
                className={`obs-nav-item ${settingsTab === 'sessions' ? 'active' : ''}`}
                onClick={() => setSettingsTab('sessions')}
              >
                <Laptop size={16} />
                Active Sessions ({sessions.length})
              </button>
              <button
                type="button"
                className={`obs-nav-item ${settingsTab === 'privacy' ? 'active' : ''}`}
                onClick={() => setSettingsTab('privacy')}
              >
                <UserIcon size={16} />
                Privacy Information
              </button>
            </nav>
          </div>

          <div>
            {settingsTab === 'general' && (
              <div className="obs-card">
                <div className="obs-section-head">
                  <h2>General Settings</h2>
                </div>
                <form onSubmit={handleSaveName} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="obs-field">
                    <label htmlFor="settings-name">Display Name</label>
                    <input
                      id="settings-name"
                      className="obs-input"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </div>
                  <div className="obs-field">
                    <label>Email Address</label>
                    <input className="obs-input" type="email" value={profile.user.email} disabled />
                  </div>
                  <div>
                    <button type="submit" className="obs-btn obs-btn-primary" disabled={savingName}>
                      {savingName ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {settingsTab === 'profile' && (
              <div className="obs-card">
                <div className="obs-section-head">
                  <h2>Profile Information</h2>
                </div>
                <div className="obs-table-wrap">
                  <table>
                    <tbody>
                      <tr>
                        <th>Account ID</th>
                        <td className="obs-mono">{profile.user.id}</td>
                      </tr>
                      <tr>
                        <th>Full Name</th>
                        <td>{profile.user.name}</td>
                      </tr>
                      <tr>
                        <th>Email</th>
                        <td>{profile.user.email}</td>
                      </tr>
                      <tr>
                        <th>Role (Server-Enforced)</th>
                        <td>
                          <span className="obs-badge obs-badge-violet">{profile.user.role}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Account Status</th>
                        <td>
                          <span className="obs-badge obs-badge-success">{profile.user.status}</span>
                        </td>
                      </tr>
                      <tr>
                        <th>Created (UTC)</th>
                        <td className="obs-mono">{profile.user.created_at}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {settingsTab === 'security' && (
              <div className="obs-card">
                <div className="obs-section-head">
                  <h2>Account Security Architecture</h2>
                </div>
                <div className="obs-timeline">
                  <div className="obs-timeline-item">
                    <ShieldCheck size={18} color="#22C55E" />
                    <div>
                      <strong>Server-Side Session Hashing</strong>
                      <div className="obs-muted" style={{ fontSize: '0.8rem' }}>
                        Cookies carry opaque 256-bit random tokens while the database stores only their SHA-256 digest.
                      </div>
                    </div>
                  </div>
                  <div className="obs-timeline-item">
                    <Lock size={18} color="#8B5CF6" />
                    <div>
                      <strong>Strict Role Protection</strong>
                      <div className="obs-muted" style={{ fontSize: '0.8rem' }}>
                        Role escalation via profile updates or registration payloads is explicitly refused (`403 Forbidden`).
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {settingsTab === 'password' && (
              <div className="obs-card">
                <div className="obs-section-head">
                  <div>
                    <h2>Change Password</h2>
                    <div className="obs-muted">
                      Requires current password verification and revokes all other active sessions.
                    </div>
                  </div>
                </div>
                <form onSubmit={handleChangePassword} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="obs-field">
                    <label htmlFor="cur-pw">Current Password</label>
                    <div className="obs-eye-wrap">
                      <input
                        id="cur-pw"
                        className="obs-input"
                        type={showCurPw ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="obs-eye-btn"
                        aria-label={showCurPw ? 'Hide current password' : 'Show current password'}
                        onClick={() => setShowCurPw((v) => !v)}
                      >
                        {showCurPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                  <div className="obs-field">
                    <label htmlFor="new-pw">New Password (8–128 characters)</label>
                    <div className="obs-eye-wrap">
                      <input
                        id="new-pw"
                        className="obs-input"
                        type={showNewPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="obs-eye-btn"
                        aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                        onClick={() => setShowNewPw((v) => !v)}
                      >
                        {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <PasswordPolicyChecklist password={newPassword} evaluation={newPwEval} />
                  </div>
                  <div className="obs-field">
                    <label htmlFor="conf-pw">Confirm New Password</label>
                    <div className="obs-eye-wrap">
                      <input
                        id="conf-pw"
                        className="obs-input"
                        type={showConfPw ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="obs-eye-btn"
                        aria-label={showConfPw ? 'Hide confirm password' : 'Show confirm password'}
                        onClick={() => setShowConfPw((v) => !v)}
                      >
                        {showConfPw ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    {newPwMismatch && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--danger)', fontWeight: 600 }}>
                        New passwords do not match
                      </div>
                    )}
                  </div>
                  <div>
                    <button
                      type="submit"
                      className="obs-btn obs-btn-primary"
                      disabled={
                        changingPassword ||
                        !currentPassword ||
                        !newPwEval.allValid ||
                        newPassword !== confirmNewPassword
                      }
                    >
                      <Lock size={14} />
                      {changingPassword ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {settingsTab === 'sessions' && (
              <div className="obs-card">
                <div className="obs-section-head">
                  <div>
                    <h2>Active Server-Side Sessions</h2>
                    <div className="obs-muted">
                      Stored hashed (<span className="obs-mono">SHA-256</span>) on the backend with{' '}
                      <span className="obs-mono">HttpOnly</span> cookies.
                    </div>
                  </div>
                  {sessions.length > 1 && (
                    <button type="button" className="obs-btn obs-btn-sm obs-btn-danger" onClick={handleRevokeOthers}>
                      Revoke All Other Sessions
                    </button>
                  )}
                </div>

                <div className="obs-table-wrap">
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
                              {s.is_current && <span className="obs-badge obs-badge-success">Current</span>}
                            </div>
                            <div className="obs-muted obs-mono" title={s.user_agent} style={{ fontSize: '0.73rem' }}>
                              ID: {s.id.slice(0, 8)}...
                            </div>
                          </td>
                          <td className="obs-mono">{s.ip_address}</td>
                          <td className="obs-muted">{new Date(s.created_at).toLocaleString()}</td>
                          <td className="obs-muted">{new Date(s.expires_at).toLocaleDateString()}</td>
                          <td>
                            {s.is_current ? (
                              <span className="obs-muted">Active</span>
                            ) : (
                              <button
                                type="button"
                                className="obs-btn obs-btn-sm obs-btn-danger"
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
              <div className="obs-card">
                <div className="obs-section-head">
                  <h2>Privacy Information</h2>
                </div>
                <ul
                  style={{
                    margin: 0,
                    paddingLeft: 18,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    color: 'var(--muted)',
                    fontSize: '0.88rem',
                  }}
                >
                  <li>
                    <strong style={{ color: 'var(--text)' }}>Private by Default:</strong> Uploaded files reside
                    in database blob storage (<span className="obs-mono">document_blobs</span>) with zero public
                    static URLs.
                  </li>
                  <li>
                    <strong style={{ color: 'var(--text)' }}>Zero-Cache Delivery:</strong> View and download
                    responses return <span className="obs-mono">Cache-Control: no-store, private</span> so revoked
                    documents cannot be reloaded from browser caches.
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
