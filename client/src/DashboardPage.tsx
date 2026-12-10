import { useEffect, useState } from 'react';
import {
  ArrowRight,
  FileText,
  FolderLock,
  History,
  Lock,
  Share2,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { api, ApiError, type DashboardData, type User } from './api';
import {
  SecurityNodesFlow3D,
  SecurityVault3D,
  VerificationShield3D,
} from './components/Security3D';

export type NavRoute = 'dashboard' | 'documents' | 'shared' | 'audit' | 'profile' | 'settings';

interface DashboardPageProps {
  user: User;
  onNavigate: (route: NavRoute, options?: { openUpload?: boolean }) => void;
}

export function DashboardPage({ user, onNavigate }: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getDashboard()
      .then((res) => {
        if (!active) return;
        setData(res);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      {/* Hero Security Command Banner */}
      <section className="tv-hero-banner">
        <div>
          <div className="tv-auth-pill" style={{ marginBottom: 12 }}>
            <span className="tv-pulse-dot" />
            <span>Command Center · {user.name}</span>
          </div>
          <h1 className="tv-page-title" style={{ fontSize: 'clamp(1.5rem, 2.6vw, 2.05rem)' }}>
            Welcome to Your Secure Vault
          </h1>
          <p className="tv-muted" style={{ margin: '8px 0 18px', maxWidth: 520 }}>
            Monitor encrypted document access, grant or revoke permissions in real time, and verify
            the integrity of every security event.
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="tv-btn tv-btn-primary"
              onClick={() => onNavigate('documents', { openUpload: true })}
            >
              <Upload size={15} />
              Upload Document
            </button>
            <button type="button" className="tv-btn" onClick={() => onNavigate('audit')}>
              <History size={15} />
              View Audit Trail
            </button>
          </div>
        </div>

        <SecurityVault3D compact />
      </section>

      {error && (
        <div className="tv-alert tv-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="tv-stats-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="tv-stat-card">
              <div style={{ flex: 1 }}>
                <div className="tv-skeleton" style={{ width: '55%', marginBottom: 10 }} />
                <div className="tv-skeleton" style={{ width: '35%', height: 28 }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* Glowing Security Verification Panel */}
          <div
            className="tv-card"
            style={{
              marginBottom: 20,
              background: data.auditStatus.valid
                ? 'linear-gradient(135deg, #ffffff 0%, #edfcf4 60%, #e8fafe 100%)'
                : 'linear-gradient(135deg, #ffffff 0%, #fff1f3 100%)',
              borderColor: data.auditStatus.valid ? '#b7f0d3' : '#fac4cd',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 18,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <VerificationShield3D valid={data.auditStatus.valid} size={68} />
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '1.02rem' }}>
                    {data.auditStatus.valid
                      ? 'Audit Chain Verified & Zero-Trust Active'
                      : `Audit Chain Tampering Detected at #${data.auditStatus.brokenAtSeq}`}
                  </strong>
                  <span className={`tv-badge ${data.auditStatus.valid ? 'tv-badge-success' : 'tv-badge-danger'}`}>
                    {data.auditStatus.valid ? 'VERIFIED' : 'COMPROMISED'}
                  </span>
                </div>
                <div className="tv-muted" style={{ marginTop: 4 }}>
                  {data.auditStatus.valid
                    ? `${data.auditStatus.totalEntries} contiguous entries · Head SHA-256: ${data.auditStatus.headHash.slice(0, 16)}...`
                    : data.auditStatus.reason}
                </div>
                <div style={{ marginTop: 10 }}>
                  <SecurityNodesFlow3D />
                </div>
              </div>
            </div>

            <button type="button" className="tv-btn tv-btn-sm" onClick={() => onNavigate('audit')}>
              Security Intelligence
              <ArrowRight size={13} />
            </button>
          </div>

          {/* 4 Backend-Fetched KPI Stat Cards */}
          <div className="tv-stats-grid">
            <div className="tv-stat-card tv-stat-accent-violet">
              <div>
                <div className="tv-stat-label">Total Documents</div>
                <div className="tv-stat-value">{data.stats.totalDocuments}</div>
              </div>
              <span className="tv-stat-icon" style={{ background: '#f0ecff', color: '#7138e8' }}>
                <FileText size={20} />
              </span>
            </div>

            <div className="tv-stat-card tv-stat-accent-blue">
              <div>
                <div className="tv-stat-label">Owned by Me</div>
                <div className="tv-stat-value">{data.stats.ownedDocuments}</div>
              </div>
              <span className="tv-stat-icon" style={{ background: '#eaf3ff', color: '#328bff' }}>
                <FolderLock size={20} />
              </span>
            </div>

            <div className="tv-stat-card tv-stat-accent-cyan">
              <div>
                <div className="tv-stat-label">Shared With Me</div>
                <div className="tv-stat-value">{data.stats.sharedWithMeDocuments}</div>
              </div>
              <span className="tv-stat-icon" style={{ background: '#e8fafe', color: '#0e7490' }}>
                <Share2 size={20} />
              </span>
            </div>

            <div className="tv-stat-card tv-stat-accent-emerald">
              <div>
                <div className="tv-stat-label">Active Shares</div>
                <div className="tv-stat-value">{data.stats.activeSharesGranted}</div>
              </div>
              <span className="tv-stat-icon" style={{ background: '#e9fbf2', color: '#16a36a' }}>
                <Users size={20} />
              </span>
            </div>
          </div>

          {/* Recent Documents & Security Activity */}
          <div className="tv-two-col">
            <div className="tv-card">
              <div className="tv-section-header">
                <h2>Recent Documents</h2>
                <button type="button" className="tv-btn tv-btn-sm" onClick={() => onNavigate('documents')}>
                  Open Workspace
                </button>
              </div>

              {data.recentDocuments.length === 0 ? (
                <div style={{ padding: '18px 0', textAlign: 'center' }}>
                  <div className="tv-muted" style={{ marginBottom: 12 }}>
                    Your vault is empty. Upload your first confidential file.
                  </div>
                  <button
                    type="button"
                    className="tv-btn tv-btn-sm tv-btn-primary"
                    onClick={() => onNavigate('documents', { openUpload: true })}
                  >
                    <Upload size={14} />
                    Upload Document
                  </button>
                </div>
              ) : (
                <div className="tv-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Document</th>
                        <th>Access</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentDocuments.map((doc) => (
                        <tr key={`${doc.id}-${doc.access}`}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <FileText size={15} color="#7138e8" />
                              <div>
                                <div style={{ fontWeight: 600 }}>{doc.title}</div>
                                <div className="tv-muted tv-mono">{doc.original_filename}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              className={`tv-badge ${
                                doc.access === 'owner'
                                  ? 'tv-badge-success'
                                  : doc.access === 'download'
                                    ? 'tv-badge-violet'
                                    : 'tv-badge-blue'
                              }`}
                            >
                              {doc.access === 'owner'
                                ? 'Owner'
                                : doc.access === 'download'
                                  ? 'Download'
                                  : 'View Only'}
                            </span>
                          </td>
                          <td className="tv-muted">{new Date(doc.timestamp).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="tv-card">
              <div className="tv-section-header">
                <h2>Recent Security Activity</h2>
                <button type="button" className="tv-btn tv-btn-sm" onClick={() => onNavigate('audit')}>
                  Full Audit
                </button>
              </div>

              {data.recentActivity.length === 0 ? (
                <div className="tv-muted">No security activity recorded yet.</div>
              ) : (
                <div className="tv-timeline">
                  {data.recentActivity.slice(0, 5).map((entry) => (
                    <div key={entry.id} className="tv-timeline-item">
                      <span className="tv-mono tv-badge tv-badge-neutral">#{entry.seq}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span
                            className={`tv-badge ${
                              entry.action === 'access_denied' || entry.action === 'delete'
                                ? 'tv-badge-danger'
                                : entry.action === 'revoke'
                                  ? 'tv-badge-warning'
                                  : entry.action === 'share'
                                    ? 'tv-badge-violet'
                                    : 'tv-badge-blue'
                            }`}
                          >
                            {entry.action}
                          </span>
                          <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{entry.actor_email}</span>
                        </div>
                        {entry.document_title && (
                          <div className="tv-muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                            <Lock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                            {entry.document_title}
                          </div>
                        )}
                      </div>
                      <span className="tv-muted tv-mono" style={{ fontSize: '0.72rem' }}>
                        {new Date(entry.created_at).toISOString().slice(11, 19)}Z
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions Footer Strip */}
          <div className="tv-card" style={{ marginTop: 20, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={18} color="#7138e8" />
              <div>
                <strong>Quick Actions</strong>
                <div className="tv-muted" style={{ fontSize: '0.8rem' }}>
                  Jump straight to sharing controls, audit verification, or session management.
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="tv-btn tv-btn-sm" onClick={() => onNavigate('shared')}>
                Shared With Me
              </button>
              <button type="button" className="tv-btn tv-btn-sm" onClick={() => onNavigate('profile')}>
                Profile Overview
              </button>
              <button type="button" className="tv-btn tv-btn-sm" onClick={() => onNavigate('settings')}>
                Security Settings
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
