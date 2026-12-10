import { useEffect, useState } from 'react';
import {
  ArrowRight,
  FileText,
  FolderLock,
  History,
  Lock,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { api, ApiError, type DashboardData, type User } from './api';

export type NavRoute = 'dashboard' | 'documents' | 'shared' | 'audit' | 'profile' | 'settings';

interface DashboardPageProps {
  user: User;
  onNavigate: (route: NavRoute) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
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
      <div className="hero-banner-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span className="avatar avatar-lg">{getInitials(user.name)}</span>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 className="page-title" style={{ fontSize: '1.45rem' }}>
                Welcome back, {user.name}
              </h1>
              <span className="badge badge-info">{user.role}</span>
            </div>
            <p className="page-subtitle">
              {user.email} · Server-enforced document permissions & real-time audit monitoring.
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('documents')}>
            <Upload size={15} />
            Upload Document
          </button>
          <button type="button" className="btn" onClick={() => onNavigate('audit')}>
            <History size={15} />
            Audit Trail
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="stats-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="stat-card">
              <div style={{ flex: 1 }}>
                <div className="skeleton" style={{ width: '55%', marginBottom: 10 }} />
                <div className="skeleton" style={{ width: '35%', height: 28 }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className={`alert ${data.auditStatus.valid ? 'alert-success' : 'alert-error'}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {data.auditStatus.valid ? <ShieldCheck size={20} /> : <ShieldAlert size={20} />}
              <div>
                <strong>
                  {data.auditStatus.valid
                    ? 'Security Posture: Audit Chain Verified'
                    : `Audit Chain Tampering Detected at #${data.auditStatus.brokenAtSeq}`}
                </strong>
                <div style={{ fontSize: '0.82rem', opacity: 0.9 }}>
                  {data.auditStatus.valid
                    ? `${data.auditStatus.totalEntries} immutable audit entries · Zero-Trust enforcement active`
                    : data.auditStatus.reason}
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => onNavigate('audit')}>
              Inspect Trail
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="stats-grid">
            <div className="stat-card stat-card-indigo">
              <div>
                <div className="stat-label">Total Accessible</div>
                <div className="stat-value">{data.stats.totalDocuments}</div>
                <div className="stat-caption">Owned & shared files</div>
              </div>
              <span className="stat-icon" style={{ background: '#eef2ff', color: '#4f46e5' }}>
                <FileText size={20} />
              </span>
            </div>

            <div className="stat-card stat-card-sky">
              <div>
                <div className="stat-label">Owned by Me</div>
                <div className="stat-value">{data.stats.ownedDocuments}</div>
                <div className="stat-caption">Private vault storage</div>
              </div>
              <span className="stat-icon" style={{ background: '#e0f2fe', color: '#0284c7' }}>
                <FolderLock size={20} />
              </span>
            </div>

            <div className="stat-card stat-card-emerald">
              <div>
                <div className="stat-label">Shared with Me</div>
                <div className="stat-value">{data.stats.sharedWithMeDocuments}</div>
                <div className="stat-caption">Active peer grants</div>
              </div>
              <span className="stat-icon" style={{ background: '#dcfce7', color: '#059669' }}>
                <Share2 size={20} />
              </span>
            </div>

            <div className="stat-card stat-card-violet">
              <div>
                <div className="stat-label">Active Shares</div>
                <div className="stat-value">{data.stats.activeSharesGranted}</div>
                <div className="stat-caption">Revocable any time</div>
              </div>
              <span className="stat-icon" style={{ background: '#f3e8ff', color: '#7c3aed' }}>
                <Users size={20} />
              </span>
            </div>
          </div>

          <div className="two-col-grid">
            <div className="card">
              <div className="section-header">
                <h2>Recent Documents</h2>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('documents')}>
                  Manage all
                </button>
              </div>

              {data.recentDocuments.length === 0 ? (
                <div style={{ padding: '18px 0', textAlign: 'center' }}>
                  <div className="muted" style={{ marginBottom: 12 }}>
                    No documents in your vault yet.
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => onNavigate('documents')}
                  >
                    <Upload size={14} />
                    Upload First Document
                  </button>
                </div>
              ) : (
                <div className="table-wrap">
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
                              <FileText size={15} color="#4f46e5" />
                              <div>
                                <div style={{ fontWeight: 600 }}>{doc.title}</div>
                                <div className="muted mono">{doc.original_filename}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                doc.access === 'owner'
                                  ? 'badge-info'
                                  : doc.access === 'download'
                                    ? 'badge-download'
                                    : 'badge-view'
                              }`}
                            >
                              {doc.access === 'owner'
                                ? 'Owner'
                                : doc.access === 'download'
                                  ? 'Download'
                                  : 'View only'}
                            </span>
                          </td>
                          <td className="muted">{new Date(doc.timestamp).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="card">
              <div className="section-header">
                <h2>Recent Security Activity</h2>
                <button type="button" className="btn btn-sm" onClick={() => onNavigate('audit')}>
                  Full log
                </button>
              </div>

              {data.recentActivity.length === 0 ? (
                <div className="muted">No audit events recorded yet.</div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Action</th>
                        <th>Actor / Target</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recentActivity.map((entry) => (
                        <tr key={entry.id}>
                          <td className="mono">#{entry.seq}</td>
                          <td>
                            <span
                              className={`badge ${
                                entry.action === 'access_denied' || entry.action === 'delete'
                                  ? 'badge-danger'
                                  : entry.action === 'revoke'
                                    ? 'badge-view'
                                    : entry.action === 'share'
                                      ? 'badge-download'
                                      : 'badge-info'
                              }`}
                            >
                              {entry.action}
                            </span>
                          </td>
                          <td>
                            <div style={{ fontSize: '0.84rem', fontWeight: 500 }}>{entry.actor_email}</div>
                            {entry.document_title && (
                              <div className="muted" style={{ fontSize: '0.76rem' }}>
                                <Lock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                                {entry.document_title}
                              </div>
                            )}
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
      )}
    </div>
  );
}
